"use client";

import React, { useMemo, useState, useCallback } from "react";
import { Mapping, Group } from "../domain/Types";
import { FileText, Settings } from "lucide-react";

import MappingEditor from "./definitions/Mapping";
import GroupEditor from "./definitions/Group";
import GroupsTreeView from "./GroupsTreeView";
import ContentTopBar from "./TopBar";
import { useConfigFileController, OpenFile } from "./ConfigFileController";
import yaml from 'js-yaml';

export type { OpenFile } from "./ConfigFileController";

interface MappingDocument {
  version: number;
  root: Array<Group | Mapping>;
  functions?: any[];
}

interface DocumentEditorProps {
  file: OpenFile;
  onSave: (content: string) => void;
  onClose: () => void;
  onContentChange: (content: string) => void;
  onOpenSchemaImporter: () => void;
}

const DocumentEditor: React.FC<DocumentEditorProps> = ({ 
  file, 
  onSave, 
  onClose, 
  onContentChange,
  onOpenSchemaImporter
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);

  // Debug logging for component lifecycle
  console.log('[ConfigRoot] Component rendered with:', {
    fileName: file.name,
    fileIsDirty: file.isDirty,
    fileContentLength: file.content?.length,
    selectedId
  });

  // Use the controller hook for all document operations - this is now the single source of truth
  const {
    analytics,
    parsed, // This is the observable document state from the controller
    updateSelected,
    updateSelectedNested,
    deleteMapping,
    handleSave,
    updateDoc
  } = useConfigFileController(file, onContentChange);

  // Export function that allows user to save file to destination
  const handleExport = useCallback(() => {
    try {
      // Create a copy of the parsed document
      const exportData = { ...parsed };
      
      // Convert to YAML string
      const yamlContent = yaml.dump(exportData, {
        indent: 2,
        lineWidth: 120
      });
      
      // Create a blob with the YAML content
      const blob = new Blob([yamlContent], { type: 'text/yaml' });
      
      // Create a download link
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      
      // Set filename (remove .yaml extension if present and add -exported.yaml)
      const baseName = file.name.replace(/\.yaml?$/i, '');
      link.download = `${baseName}-exported.yaml`;
      
      // Trigger download
      document.body.appendChild(link);
      link.click();
      
      // Cleanup
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      
      console.log('📁 File exported successfully');
    } catch (error) {
      console.error('📁 Export failed:', error);
      alert('Export failed. Please try again.');
    }
  }, [parsed, file.name]);

  // Get the selected item (group or mapping) by ID - now directly from parsed document
  const selectedItem = useMemo(() => {
    console.log('[ConfigRoot] selectedItem useMemo triggered with:', {
      selectedId,
      hasParsedRoot: !!parsed.root,
      parsedRootType: typeof parsed.root,
      parsedRootIsArray: Array.isArray(parsed.root)
    });
    
    if (!selectedId) {
      console.log('[ConfigRoot] No selectedId, returning null');
      return null;
    }
    
    console.log('[ConfigRoot] Searching for selected item:', {
      selectedId,
      hasParsedRoot: !!parsed.root,
      parsedRootType: typeof parsed.root,
      parsedRootIsArray: Array.isArray(parsed.root)
    });
    
    // Helper function to find item in hierarchical structure
    const findItem = (children: any[]): any => {
      console.log('[ConfigRoot] Searching in children array:', {
        childrenLength: children.length,
        childrenIds: children.map(child => ({ id: child.id, type: child.type, title: child.title }))
      });
      
      for (const child of children) {
        if (child && typeof child === 'object') {
          if (child.id === selectedId) {
            console.log('[ConfigRoot] Found item by ID:', {
              id: child.id,
              type: child.type,
              title: child.title
            });
            return child;
          }
          if (child.type === 'group' && Array.isArray(child.children)) {
            console.log('[ConfigRoot] Recursively searching in group:', {
              groupId: child.id,
              groupTitle: child.title,
              childrenLength: child.children.length
            });
            const found = findItem(child.children);
            if (found) return found;
          }
        }
      }
      return null;
    };

    // Search directly in the parsed document structure (single source of truth)
    if (Array.isArray(parsed.root)) {
      console.log('[ConfigRoot] Searching in parsed.root array');
      const foundInParsed = findItem(parsed.root);
      if (foundInParsed) {
        console.log('[ConfigRoot] Found selected item in parsed.root:', {
          selectedId,
          foundItem: { id: foundInParsed.id, type: foundInParsed.type, title: foundInParsed.title }
        });
        return foundInParsed;
      }
    } else if (parsed.root && Array.isArray(parsed.root.children)) {
      console.log('[ConfigRoot] Searching in parsed.root.children');
      const foundInParsed = findItem(parsed.root.children);
      if (foundInParsed) {
        console.log('[ConfigRoot] Found selected item in parsed.root.children:', {
          selectedId,
          foundItem: { id: foundInParsed.id, type: foundInParsed.type, title: foundInParsed.title }
        });
        return foundInParsed;
      }
    }

    console.warn('[ConfigRoot] Could not find selected item:', {
      selectedId,
      hasParsedRoot: !!parsed.root,
      parsedRootType: typeof parsed.root,
      parsedRootIsArray: Array.isArray(parsed.root)
    });
    return null;
  }, [selectedId, parsed.root]);

  // Get the selected mapping by ID (for backward compatibility)
  const mappings = useMemo(() => {
    // Flatten all mappings from the hierarchy
    if (Array.isArray(parsed.root)) {
      // root is an array of groups/mappings
      const flatten = (children: any[]): Mapping[] => {
        const result: Mapping[] = [];
        children.forEach((child: any) => {
          if (child && typeof child === 'object') {
            if (child.type === 'group' && Array.isArray(child.children)) {
              result.push(...flatten(child.children));
            } else if (child.type === 'mapping') {
              result.push(child as Mapping);
            }
          }
        });
        return result;
      };
      return flatten(parsed.root);
    } else if (parsed.root && Array.isArray(parsed.root.children)) {
      // root is a group object
      const flatten = (children: any[]): Mapping[] => {
        const result: Mapping[] = [];
        children.forEach((child: any) => {
          if (child && typeof child === 'object') {
            if (child.type === 'group' && Array.isArray(child.children)) {
              result.push(...flatten(child.children));
            } else if (child.type === 'mapping') {
              result.push(child as Mapping);
            }
          }
        });
        return result;
      };
      return flatten(parsed.root.children);
    }
    return [];
  }, [parsed.root]);

  const selectedMapping = useMemo(() => {
    if (!selectedId) return null;
    return mappings.find(mapping => mapping.id === selectedId) || null;
  }, [selectedId, mappings]);

  // Get the index of the selected mapping for legacy structure compatibility
  const selectedIdx = useMemo(() => {
    if (!selectedId) return null;
    const index = mappings.findIndex(mapping => mapping.id === selectedId);
    return index >= 0 ? index : null;
  }, [selectedId, mappings]);

  const handleUpdateSelected = (patch: Partial<Mapping>) => {
    updateSelected(selectedId!, selectedIdx, patch);
  };

  const handleUpdateSelectedNested = (pathArr: string[], value: unknown) => {
    updateSelectedNested(selectedId!, selectedIdx, pathArr, value);
  };

  const handleSaveClick = () => {
    // Use the controller's save method
    const content = handleSave();
    onSave(content);
  };

  const deleteCurrent = () => {
    if (selectedMapping) {
      deleteMapping(selectedMapping.id);
      setSelectedId(null);
    }
  };

  // Handle group updates - now directly through the controller
  const handleGroupUpdate = (patch: Partial<Group>) => {
    if (!selectedItem || selectedItem.type !== 'group') return;
    
    // Update the group directly through the controller
    updateDoc((doc: any) => {
      const updateGroupInDoc = (children: any[]): boolean => {
        for (let i = 0; i < children.length; i++) {
          const child = children[i];
          if (child.id === selectedItem.id) {
            Object.assign(child, patch);
            return true;
          }
          if (child.type === 'group' && Array.isArray(child.children)) {
            if (updateGroupInDoc(child.children)) {
              return true;
            }
          }
        }
        return false;
      };

      // Update in the root structure
      if (Array.isArray(doc.root)) {
        updateGroupInDoc(doc.root);
      } else if (doc.root && Array.isArray(doc.root.children)) {
        updateGroupInDoc(doc.root.children);
      }
    });
  };

  // Handle group deletion - now directly through the controller
  const handleGroupDelete = () => {
    if (!selectedItem || selectedItem.type !== 'group') return;
    
    // Remove the group directly through the controller
    updateDoc((doc: any) => {
      const removeGroupFromDoc = (children: any[]): boolean => {
        for (let i = 0; i < children.length; i++) {
          const child = children[i];
          if (child.id === selectedItem.id) {
            children.splice(i, 1);
            return true;
          }
          if (child.type === 'group' && Array.isArray(child.children)) {
            if (removeGroupFromDoc(child.children)) {
              return true;
            }
          }
        }
        return false;
      };

      // Remove from the root structure
      if (Array.isArray(doc.root)) {
        removeGroupFromDoc(doc.root);
      } else if (doc.root && Array.isArray(doc.root.children)) {
        removeGroupFromDoc(doc.root.children);
      }
    });

    setSelectedId(null);
  };

  return (
    <div className="w-full h-full flex border border-gray-200 dark:border-[rgb(52_52_52)]">
      {/* Column 1: Side Panel */}
      <div className="w-auto h-full flex flex-col border-r border-gray-200 dark:border-[rgb(52_52_52)]">
        {/* Row 1: Title */}
        <div className="w-full h-auto p-2 border-b border-gray-200 dark:border-[rgb(52_52_52)]">
          <ContentTopBar
            fileName={file.name}
            isDirty={file.isDirty || false}
          />
        </div>

        {/* Row 2: Nav Bar + Content Area */}
        <div className="w-full flex-1 min-h-0 flex">
          {/* Column 1: Nav Bar */}
          <div className="w-12 h-full border-r border-gray-200 dark:border-[rgb(52_52_52)] flex flex-col">
            <button className="p-3 text-gray-600 hover:text-gray-900 hover:bg-gray-100 dark:text-gray-300 dark:hover:text-gray-100 dark:hover:bg-gray-700 border-b border-gray-200 dark:border-[rgb(52_52_52)]">
              <FileText className="w-5 h-5" />
            </button>
            <button className="p-3 text-gray-600 hover:text-gray-900 hover:bg-gray-100 dark:text-gray-300 dark:hover:text-gray-100 dark:hover:bg-gray-700">
              <Settings className="w-5 h-5" />
            </button>
          </div>

          {/* Column 2: Content Area (Nodes Tree View) */}
          <div className="flex-1 h-full min-h-0">
            {sidebarOpen && (
              <GroupsTreeView
                configPath={file.path}
                selectedId={selectedId}
                onSelectById={(id: string) => {
                  console.log('[ConfigRoot] onSelectById called with ID:', id);
                  setSelectedId(id);
                }}
                // Pass the controller instance so GroupsTreeView can work with the same document
                controller={{ 
                  parsed: parsed || { root: [], functions: [] }, 
                  updateDoc: updateDoc || (() => {}) 
                }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Column 2: Editor View */}
      <div className="flex-1 h-full min-h-0 overflow-auto scrollbar-light">
            {(() => {
              console.log('[ConfigRoot] Rendering content panel with:', {
                selectedId,
                selectedItem: selectedItem ? { id: selectedItem.id, type: selectedItem.type, title: selectedItem.title } : null,
                hasSelectedItem: !!selectedItem,
                selectedItemType: selectedItem?.type
              });
              
              if (selectedItem) {
                if (selectedItem.type === 'group') {
                  const isRootGroup = selectedItem.id === 'root-group';
                  console.log('[ConfigRoot] Rendering GroupEditor for group:', {
                    id: selectedItem.id,
                    title: selectedItem.title,
                    childrenLength: selectedItem.children?.length,
                    isRootGroup
                  });
                  
                  if (isRootGroup) {
                    // Show read-only view for root group
                    return (
                      <div className="p-3 space-y-4">
                        <div className="border-b pb-4">
                          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Root Group</h2>
                          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                            This is the root container for all groups and mappings. It cannot be edited or deleted.
                          </p>
                        </div>
                        
                        <div className="space-y-3">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Title
                            </label>
                            <input
                              type="text"
                              value="Root"
                              disabled
                              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-gray-500 bg-gray-100 cursor-not-allowed"
                            />
                          </div>
                          
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Description
                            </label>
                            <textarea
                              value="Root container for the mapping configuration"
                              disabled
                              rows={3}
                              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-gray-500 bg-gray-100 cursor-not-allowed resize-none"
                            />
                          </div>
                          
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                              Children Count
                            </label>
                            <div className="w-full border border-gray-300 rounded-lg px-3 py-2 text-gray-700 bg-gray-50">
                              {selectedItem.children?.length || 0} items
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  } else {
                    // Show normal editor for non-root groups
                    return (
                      <div className="p-3">
                        <GroupEditor
                          group={selectedItem}
                          onUpdate={handleGroupUpdate}
                          onDelete={handleGroupDelete}
                        />
                      </div>
                    );
                  }
                } else {
                  console.log('[ConfigRoot] Rendering MappingEditor for mapping:', {
                    id: selectedItem.id,
                    title: selectedItem.title
                  });
                  return (
                    <div className="p-3">
                      <MappingEditor
                        mapping={selectedItem}
                        onUpdate={handleUpdateSelected}
                        onUpdateNested={handleUpdateSelectedNested}
                        onDelete={deleteCurrent}
                      />
                    </div>
                  );
                }
              } else {
                console.log('[ConfigRoot] No selectedItem, showing placeholder message');
                return (
                  <div className="h-full flex items-center justify-center text-gray-500 p-3">
                    Select a mapping or group from the left to view and edit its details.
                  </div>
                );
              }
            })()}
      </div>

    </div>
  );
};

export default DocumentEditor;
