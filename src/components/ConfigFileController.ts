import { useCallback, useMemo } from "react";
import * as YAML from "yaml";
import { ErrorObject } from "ajv";
import { Analytics } from "../domain/DerivedTypes";
import { Document,  Mapping } from "../domain/Types";

export interface OpenFile {
  path: string;
  name: string;
  content: string;
  isDirty?: boolean;
  isValid?: boolean | null;
  errors?: any[] | null;
}

export class ConfigFileController {
  private file: OpenFile;
  private onContentChange: (content: string) => void;
  private documentState: Document; // Current document state - single source of truth
  private subscribers: Set<(doc: Document) => void> = new Set();

  constructor(file: OpenFile, onContentChange: (content: string) => void) {
    this.file = file;
    this.onContentChange = onContentChange;
    this.documentState = this.parseDocument();
  }

  // Parse document from file content
  private parseDocument(): Document {
    try {
      const doc: any = YAML.parse(this.file.content || '{}') || {};
      return doc as Document;
    } catch (e) {
      console.error('📊 PARSING: Error parsing document:', e);
      // Return an empty Document structure on error
      return {
        version: 1,
        root: []
      };
    }
  }

  // Subscribe to document changes
  subscribe(callback: (doc: Document) => void): () => void {
    this.subscribers.add(callback);
    callback(this.documentState); // Initial call with current state
    
    return () => this.subscribers.delete(callback);
  }

  // Notify all subscribers of document changes
  private notifySubscribers() {
    this.subscribers.forEach(callback => callback(this.documentState));
  }

  // Update document atomically - this is the ONLY way to modify document state
  updateDocument(mutate: (doc: Document) => void): void {
    console.log('📝 MAPPING EDITOR: updateDoc called');
    console.log('📝 MAPPING EDITOR: Document before mutation:', {
      hasRoot: 'root' in this.documentState,
      rootType: typeof this.documentState.root,
      rootIsArray: Array.isArray(this.documentState.root),
      rootLength: Array.isArray(this.documentState.root) ? this.documentState.root.length : 'N/A'
    });
    
    // Create a deep copy of current state
    const newDoc = JSON.parse(JSON.stringify(this.documentState));
    
    // Apply mutation to the copy
    mutate(newDoc);
    
    // Update internal state
    this.documentState = newDoc;
    
    console.log('📝 MAPPING EDITOR: Document after mutation:', {
      hasRoot: 'root' in this.documentState,
      rootType: typeof this.documentState.root,
      rootIsArray: Array.isArray(this.documentState.root),
      rootLength: Array.isArray(this.documentState.root) ? this.documentState.root.length : 'N/A'
    });
    
    // Convert to YAML and notify file system
    const content = YAML.stringify(newDoc);
    this.onContentChange(content);
    
    // Notify all subscribers of the change
    this.notifySubscribers();
  }

  // Get current document state (synchronous) - always returns the latest state
  getDocument(): Document {
    return this.documentState;
  }

  // Update file content and refresh document state (for external file changes)
  updateFileContent(newContent: string): void {
    this.file = { ...this.file, content: newContent };
    this.documentState = this.parseDocument();
    this.notifySubscribers();
  }

  // Analytics computation
  getAnalytics(): Analytics {
    try {
      // Use current document state instead of parsing file content
      const doc = this.documentState;
      
      // Extract mappings from the hierarchical structure
      const flattenChildren = (children: Array<any>): Mapping[] => {
        const result: Mapping[] = [];
        children.forEach((child: any) => {
          if (child && typeof child === 'object') {
            if (child.type === 'group' && Array.isArray(child.children)) {
              // It's a group, recurse into children
              result.push(...flattenChildren(child.children));
            } else if (child.type === 'mapping') {
              // It's a mapping, add it to results
              result.push(child as Mapping);
            }
          }
        });
        return result;
      };

      let mappings: Mapping[] = [];
      
      // Handle both possible root structures using helper
      const children = this.getDocumentChildren(doc);
      if (children) {
        mappings = flattenChildren(children);
      }

      const mappingsCount = mappings.length;
      const endpoints = new Set<string>();
      let enabledCount = 0;
      
      for (let i = 0; i < mappings.length; i++) {
        const m = mappings[i] || {};
        enabledCount++; // Count all mappings since enabled property is not in the schema
        const method = (m?.source as any)?.request?.method;
        const path = m?.source?.path;
        const isSoap = String((m as any)?.source?.type || m?.kind || '').toLowerCase().includes('soap');
        if (!isSoap && method && path) {
          endpoints.add(`${method} ${path}`);
        } else if (isSoap) {
          const action = (m as any)?.source?.soapAction;
          const endpoint = (m as any)?.source?.path;
          endpoints.add(`SOAP ${endpoint || ''} ${action || ''}`.trim());
        } else if (m?.source?.path) {
          endpoints.add(m.source.path);
        }
      }
      
      const endpointsCount = endpoints.size;
      const coveragePct = mappingsCount > 0 ? Math.round((enabledCount / mappingsCount) * 100) : 0;
      
      return { mappingsCount, endpointsCount, coveragePct };
    } catch {
      return { 
        mappingsCount: 0, 
        endpointsCount: 0, 
        coveragePct: 0 
      };
    }
  }

  // Helper for hierarchical structure - find mapping in children
  findMappingInChildren(children: any[], targetId: string): { parent: any[]; index: number; container: any } | null {
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (!child) continue;
      if (child.type === 'mapping' && child.id === targetId) {
        return { parent: children, index: i, container: child };
      }
      if (child.type === 'group' && Array.isArray(child.children)) {
        const res = this.findMappingInChildren(child.children, targetId);
        if (res) return res;
      }
    }
    return null;
  }

  // Collect all mapping IDs from hierarchical structure
  collectAllMappingIds(children: any[]): Set<string> {
    const ids = new Set<string>();
    const walk = (arr: any[]) => {
      for (const child of arr) {
        if (!child) continue;
        if (child.type === 'mapping' && child.id) ids.add(child.id);
        if (child.type === 'group' && Array.isArray(child.children)) walk(child.children);
      }
    };
    walk(children);
    return ids;
  }

  // Helper to get the correct children array based on document structure
  private getDocumentChildren(doc: any): any[] | null {
    if (Array.isArray(doc?.root)) {
      return doc.root;
    } else if (doc?.root && Array.isArray(doc.root.children)) {
      return doc.root.children;
    }
    return null;
  }

  // Update a specific mapping by ID
  updateMapping(selectedId: string, selectedIdx: number | null, patch: Partial<Mapping>): void {
    if (!selectedId) return;
    
    this.updateDocument((doc: any) => {
      // Helper function to find and update mapping in the hierarchical structure
      const findAndUpdateMapping = (children: any[]): boolean => {
        for (let i = 0; i < children.length; i++) {
          const child = children[i];
          if (!child) continue;
          
          if (child.type === 'mapping' && child.id === selectedId) {
            // Found the mapping, apply the patch
            const cur = child as Mapping;
            
            // Unique ID enforcement across hierarchy
            if (typeof patch.id === 'string' && patch.id) {
              const desired = patch.id;
              const children = this.getDocumentChildren(doc);
              const allIds = children ? this.collectAllMappingIds(children) : new Set<string>();
              allIds.delete(cur.id as string);
              const base = desired.replace(/_\d+$/, '');
              let candidate = desired;
              let n = 2;
              while (allIds.has(candidate)) {
                candidate = `${base}_${n++}`;
              }
              patch = { ...patch, id: candidate };
            }
            
            children[i] = { ...cur, ...patch };
            return true;
          }
          
          if (child.type === 'group' && Array.isArray(child.children)) {
            if (findAndUpdateMapping(child.children)) {
              return true;
            }
          }
        }
        return false;
      };

      // Handle both possible root structures using helper
      const children = this.getDocumentChildren(doc);
      if (children) {
        if (!findAndUpdateMapping(children)) {
          console.warn('🔧 updateMapping: Could not locate mapping in hierarchy for id:', selectedId);
        }
      } else {
        console.warn('🔧 updateMapping: No valid hierarchical structure found');
      }
    });
  }

  // Update nested properties in a mapping
  updateMappingNested(selectedId: string, selectedIdx: number | null, pathArr: string[], value: unknown): void {
    console.log('🔧 UPDATE NESTED CALLED');
    console.log('Path:', pathArr);
    console.log('Value:', value);
    console.log('Selected ID:', selectedId);
    
    if (!selectedId) return;
    
    this.updateDocument((doc: any) => {
      console.log('🔧 Document structure check:', {
        hasRoot: 'root' in doc,
        rootIsArray: Array.isArray(doc.root),
        docKeys: Object.keys(doc)
      });
      
      // Helper function to find and update mapping in the hierarchical structure
      const findAndUpdateNested = (children: any[]): boolean => {
        for (let i = 0; i < children.length; i++) {
          const child = children[i];
          if (!child) continue;
          
          if (child.type === 'mapping' && child.id === selectedId) {
            // Found the mapping, apply the nested update
            console.log('🔧 Located mapping before update:', child);
            
            let ref: Record<string, unknown> = child as unknown as Record<string, unknown>;
            for (let j = 0; j < pathArr.length - 1; j++) {
              const k = pathArr[j];
              ref[k] = ref[k] ?? {};
              ref = ref[k] as Record<string, unknown>;
            }
            (ref as any)[pathArr[pathArr.length - 1]] = value;
            
            console.log('🔧 Located mapping after update:', child);
            console.log('📦 Updated mapping full object:', child);
            return true;
          }
          
          if (child.type === 'group' && Array.isArray(child.children)) {
            if (findAndUpdateNested(child.children)) {
              return true;
            }
          }
        }
        return false;
      };

      // Handle both possible root structures using helper
      const children = this.getDocumentChildren(doc);
      if (children) {
        if (!findAndUpdateNested(children)) {
          console.warn('🔧 updateMappingNested: Could not locate mapping in hierarchy for id:', selectedId);
        }
      } else {
        console.log('🔧 ❌ No valid hierarchical structure found');
      }
    });
  }

  // Delete a mapping by ID
  deleteMapping(mappingId: string): void {
    if (!confirm('Delete this mapping?')) return;
    this.updateDocument((doc: any) => {
      // Helper function to find and delete mapping in the hierarchical structure
      const findAndDeleteMapping = (children: any[]): boolean => {
        for (let i = 0; i < children.length; i++) {
          const child = children[i];
          if (!child) continue;
          
          if (child.type === 'mapping' && child.id === mappingId) {
            // Found the mapping, remove it
            console.log('🗑️ Deleting mapping with id:', mappingId);
            children.splice(i, 1);
            return true;
          }
          
          if (child.type === 'group' && Array.isArray(child.children)) {
            if (findAndDeleteMapping(child.children)) {
              return true;
            }
          }
        }
        return false;
      };

      // Handle both possible root structures using helper
      const children = this.getDocumentChildren(doc);
      if (children) {
        if (!findAndDeleteMapping(children)) {
          console.warn('🗑️ deleteMapping: Could not locate mapping in hierarchy for id:', mappingId);
        }
      } else {
        console.log('🗑️ ❌ No valid hierarchical structure found');
      }
    });
  }

  // Save document without functions (functions are managed separately)
  saveWithMappingFunctions(): string {
    const doc = { ...this.documentState };
    // Functions are no longer included in the config file
    // They are managed separately in mapping-functions.yaml
    return YAML.stringify(doc);
  }




}

// Hook for using the ConfigFileController
export function useConfigFileController(file: OpenFile, onContentChange: (content: string) => void) {
  const controller = useMemo(() => new ConfigFileController(file, onContentChange), [file, onContentChange]);

  const analytics = useMemo(() => controller.getAnalytics(), [controller, file.content]);
  
  const parsed = useMemo(() => controller.getDocument(), [controller, file.content]);

  const updateDoc = useCallback((mutate: (doc: Document) => void) => {
    controller.updateDocument(mutate);
  }, [controller]);

  const updateSelected = useCallback((selectedId: string, selectedIdx: number | null, patch: Partial<Mapping>) => {
    controller.updateMapping(selectedId, selectedIdx, patch);
  }, [controller]);

  const updateSelectedNested = useCallback((selectedId: string, selectedIdx: number | null, pathArr: string[], value: unknown) => {
    controller.updateMappingNested(selectedId, selectedIdx, pathArr, value);
  }, [controller]);

  const deleteMapping = useCallback((mappingId: string) => {
    controller.deleteMapping(mappingId);
  }, [controller]);

  const handleSave = useCallback(() => {
    return controller.saveWithMappingFunctions();
  }, [controller]);



  const findMappingInChildren = useCallback((children: any[], targetId: string) => {
    return controller.findMappingInChildren(children, targetId);
  }, [controller]);

  const collectAllMappingIds = useCallback((children: any[]) => {
    return controller.collectAllMappingIds(children);
  }, [controller]);

  return {
    analytics,
    parsed,
    updateDoc,
    updateSelected,
    updateSelectedNested,
    deleteMapping,
    handleSave,
    findMappingInChildren,
    collectAllMappingIds
  };
}
