"use client";

import React, { useCallback, useMemo, useState } from "react";
import { Plus, MoreVertical, ChevronRight, ChevronDown, Folder, FolderOpen, FileText, ChevronsDown, ChevronsUp } from "lucide-react";
import TreeNode from "./TreeNode";
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import yaml from 'js-yaml';
import { Group, Mapping } from '../domain/Types';

interface MappingDocument {
  version: number;
  root: Array<Group | Mapping>;
  templates?: any[];

  functions?: any[];
}

interface GroupsTreeViewProps {
  configPath: string;
  selectedId?: string | null;
  onSelectById?: (id: string) => void;
  // Controller instance passed from parent to share document state
  controller: {
    parsed: any;
    updateDoc: (mutate: (doc: any) => void) => void;
  };
}

const GroupsTreeView: React.FC<GroupsTreeViewProps> = ({ 
  configPath, 
  selectedId,
  onSelectById,
  controller
}) => {
  const [search, setSearch] = useState("");
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [fullDocument, setFullDocument] = useState<MappingDocument | null>(null);
  const [draggedItem, setDraggedItem] = useState<Group | Mapping | null>(null);
  const addMenuRef = React.useRef<HTMLDivElement>(null);
  const isInitialLoad = React.useRef(true);
  const hasLoadedInitialData = React.useRef(false);

  // Use the controller instance passed from parent instead of creating a new one
  const { parsed, updateDoc } = controller;

  // Debug logging for component lifecycle
  console.log('[GroupsTreeView] Component rendered with:', {
    configPath,
    selectedId,
    hasController: !!parsed,
    parsedRootLength: Array.isArray(parsed?.root) ? parsed.root.length : 'N/A'
  });

  // Configure drag and drop sensors
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  // Close add menu when clicking outside
  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(event.target as Node)) {
        setShowAddMenu(false);
      }
    };

    if (showAddMenu) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showAddMenu]);

  // Load initial document structure
  React.useEffect(() => {
    console.log('[GroupsTreeView] Loading config file:', configPath);
    
    // Use the API endpoint to load YAML config file
    fetch(`/api/file?path=${encodeURIComponent(configPath)}`)
      .then(res => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}: Failed to fetch file`);
        }
        return res.text();
      })
      .then(data => {
        const doc = yaml.load(data) as MappingDocument;
        console.log('[GroupsTreeView] Parsed document:', {
          hasRoot: !!doc?.root,
          rootType: typeof doc?.root,
          rootIsArray: Array.isArray(doc?.root),
          rootLength: Array.isArray(doc?.root) ? doc.root.length : 'N/A'
        });
        
        setFullDocument(doc);
        hasLoadedInitialData.current = true;
      })
      .catch((err) => {
        console.error('[GroupsTreeView] Error loading config:', err);
        hasLoadedInitialData.current = true;
      });
  }, [configPath]);

  // Filter tree by search - now using parsed.root directly
  const filtered = useMemo(() => {
    const tree = Array.isArray(parsed?.root) ? parsed.root : [];
    if (!search) return tree;
    
    const needle = search.toLowerCase();
    const filterItems = (items: any[]): any[] => {
      return items.reduce((acc, item) => {
        if (item.type === 'group') {
          const groupMatches = (item.id || '').toLowerCase().includes(needle);
          const filteredChildren = filterItems(item.children || []);
          if (groupMatches || filteredChildren.length > 0) {
            acc.push({ ...item, children: filteredChildren });
          }
        } else if (item.type === 'mapping') {
          try {
            const mappingString = JSON.stringify(item).toLowerCase();
            if (mappingString.includes(needle)) {
              acc.push(item);
            }
          } catch {}
        }
        return acc;
      }, []);
    };
    return filterItems(tree);
  }, [parsed?.root, search]);

  console.log('[GroupsTreeView] Rendered filtered tree:', filtered);

  // Generate unique ID
  const generateId = () => {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x8);
      return v.toString(16);
    });
  };

  // Find item and its parent in tree
  const findItemAndParent = (items: Array<Group | Mapping>, targetId: string, parent: Group | null = null): { item: Group | Mapping | null, parent: Group | null } => {
    for (const item of items) {
      if (item.id === targetId) {
        return { item, parent };
      }
      if (item.type === 'group' && item.children) {
        const result = findItemAndParent(item.children, targetId, item);
        if (result.item) {
          return result;
        }
      }
    }
    return { item: null, parent: null };
  };

  // Remove item from tree by ID
  const removeItemById = (items: Array<Group | Mapping>, targetId: string): Array<Group | Mapping> => {
    return items.reduce<Array<Group | Mapping>>((acc, item) => {
      if (item.id === targetId) {
        return acc; // Skip this item
      }
      if (item.type === 'group' && item.children) {
        return [...acc, { ...item, children: removeItemById(item.children, targetId) }];
      }
      return [...acc, item];
    }, []);
  };

  // Insert item at specific position in tree
  const insertItemAtPosition = (
    items: Array<Group | Mapping>, 
    targetId: string | null, 
    newItem: Group | Mapping, 
    position: 'before' | 'after' | 'inside'
  ): Array<Group | Mapping> => {
    if (!targetId) {
      return [...items, newItem];
    }

    const result: Array<Group | Mapping> = [];
    
    for (const item of items) {
      if (item.id === targetId) {
        if (position === 'before') {
          result.push(newItem, item);
        } else if (position === 'after') {
          result.push(item, newItem);
        } else if (position === 'inside' && item.type === 'group') {
          result.push({
            ...item,
            children: [...(item.children || []), newItem]
          });
        } else {
          result.push(item);
        }
      } else if (item.type === 'group' && Array.isArray(item.children)) {
        result.push({
          ...item,
          children: insertItemAtPosition(item.children, targetId, newItem, position)
        });
      } else {
        result.push(item);
      }
    }
    
    return result;
  };

  // Handle drag start
  const handleDragStart = (event: DragStartEvent) => {
    const draggedId = event.active.id as string;
    const tree = Array.isArray(parsed?.root) ? parsed.root : [];
    const draggedItem = findItemById(tree, draggedId);
    setDraggedItem(draggedItem);
  };

  // Handle drag over
  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;
    
    const draggedId = active.id as string;
    const overId = over.id as string;
    
    if (draggedId === overId) return;
    
    console.log('[GroupsTreeView] Drag over:', { draggedId, overId });
  };

  // Handle drag end
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    
    if (!over) {
      setDraggedItem(null);
      return;
    }
    
    const draggedId = active.id as string;
    const overId = over.id as string;
    
    if (draggedId === overId) {
      setDraggedItem(null);
      return;
    }
    
    console.log('[GroupsTreeView] Drag end:', { draggedId, overId });
    
    // Find the dragged item
    const tree = Array.isArray(parsed?.root) ? parsed.root : [];
    const draggedItem = findItemById(tree, draggedId);
    if (!draggedItem) {
      setDraggedItem(null);
      return;
    }
    
    // Find the target item
    const targetItem = findItemById(tree, overId);
    if (!targetItem) {
      setDraggedItem(null);
      return;
    }
    
    // Remove the dragged item from its current position
    const newTree = removeItemById(tree, draggedId);
    
    // Determine drop position
    let newTreeWithItem: Array<Group | Mapping>;
    
    if (targetItem.type === 'group') {
      // Drop inside the group
      newTreeWithItem = insertItemAtPosition(newTree, overId, draggedItem, 'inside');
      // Expand the target group to show the dropped item
      setExpandedGroups(prev => new Set([...prev, overId]));
    } else {
      // Drop after the target item
      newTreeWithItem = insertItemAtPosition(newTree, overId, draggedItem, 'after');
    }
    
    // Update the document through the controller
    updateDoc((doc: any) => {
      doc.root = newTreeWithItem;
    });
    
    setDraggedItem(null);
    
    console.log('[GroupsTreeView] Tree updated after drag and drop');
  };

  // Find item by ID in tree
  const findItemById = (items: Array<Group | Mapping>, targetId: string): Group | Mapping | null => {
    for (const item of items) {
      if (item.id === targetId) {
        return item;
      }
      if (item.type === 'group' && item.children) {
        const result = findItemById(item.children, targetId);
        if (result) {
          return result;
        }
      }
    }
    return null;
  };

  // Create new group
  const createNewGroup = (title: string = 'New Group'): Group => ({
    id: generateId(),
    type: 'group',
    title,
    description: '',
    children: []
  });

  // Create new mapping
  const createNewMapping = (title: string = 'New Mapping'): Mapping => ({
    id: generateId(),
    type: 'mapping',
    enabled: true,
    title,
    description: '',
    kind: 'REST-to-REST',
    source: {
      type: 'REST',
      method: 'POST' as String,
      path: '/source/path',
      request: {
        schema: {
          type: 'JSON',
          body: '{}'
        }
      },
      response: {
        id: generateId(),
        status: '',
        schema: {
          type: 'JSON',
          body: '{}'
        }
      }
    },
    targets: [
      {
        type: 'REST',
        method: 'POST' as String,
        path: '/target/path',
        request: {
          schema: {
            type: 'JSON',
            body: '{}'
          }
        },
        response: {
          id: generateId(),
          status: '200',
          schema: {
            type: 'JSON',
            body: '{}'
          }
        }
      }
    ]
  });

  // Add item to tree - now directly through the controller
  const addItem = (type: 'group' | 'mapping') => {
    const newItem = type === 'group' ? createNewGroup() : createNewMapping();
    
    console.log('[GroupsTreeView] Adding new item:', {
      type,
      newItemId: newItem.id,
      selectedId
    });
    
    // Update the document directly through the controller
    updateDoc((doc: any) => {
      if (!Array.isArray(doc.root)) {
        doc.root = [];
      }
      
      if (!selectedId) {
        // Add to root if nothing is selected
        doc.root.push(newItem);
      } else {
        // Find the selected item and add to it
        const addToSelected = (items: Array<Group | Mapping>): boolean => {
          for (const item of items) {
            if (item.id === selectedId) {
              if (item.type === 'group') {
                // Add to the selected group's children
                if (!Array.isArray(item.children)) {
                  item.children = [];
                }
                item.children.push(newItem);
                return true;
              }
            } else if (item.type === 'group' && Array.isArray(item.children)) {
              if (addToSelected(item.children)) {
                return true;
              }
            }
          }
          return false;
        };
        
        if (!addToSelected(doc.root)) {
          // If we couldn't add to a specific item, add to root
          doc.root.push(newItem);
        }
      }
    });
    
    setShowAddMenu(false);
    
    // Select the newly created item
    if (onSelectById) {
      onSelectById(newItem.id);
    }
    
    // Expand the parent group if we added to one
    if (selectedId) {
      setExpandedGroups(prev => new Set([...prev, selectedId]));
    }
  };

  // Duplicate a mapping by id - now directly through the controller
  const handleDuplicateMapping = (id: string) => {
    const duplicateMapping = (items: any[]): any[] => {
      return items.map(item => {
        if (item.id === id && item.type === 'mapping') {
          // Create a deep copy of the mapping with a new ID
          const duplicatedMapping = {
            ...JSON.parse(JSON.stringify(item)), // Deep copy
            id: generateId(),
            title: `${item.title} (Copy)`,
            enabled: true,
          };
          
          // Add the duplicated mapping right after the original
          return [item, duplicatedMapping];
        }
        if (item.type === 'group' && Array.isArray(item.children)) {
          const updatedChildren = duplicateMapping(item.children);
          // Flatten the result in case we have arrays from duplications
          const flattenedChildren = updatedChildren.flat();
          return { ...item, children: flattenedChildren };
        }
        return item;
      }).flat(); // Flatten the result to handle arrays from duplications
    };
    
    // Update the document through the controller
    updateDoc((doc: any) => {
      if (Array.isArray(doc.root)) {
        doc.root = duplicateMapping(doc.root);
      }
    });
  };

  // Delete an item (group or mapping) by id - now directly through the controller
  const handleDelete = (id: string, type: 'group' | 'mapping') => {
    const removeById = (items: any[]): any[] => {
      return items.reduce((acc, item) => {
        if (item.id === id) {
          // skip (delete) this item
          return acc;
        }
        if (item.type === 'group') {
          const updatedChildren = removeById(item.children || []);
          acc.push({ ...item, children: updatedChildren });
        } else {
          acc.push(item);
        }
        return acc;
      }, []);
    };
    
    // Update the document through the controller
    updateDoc((doc: any) => {
      if (Array.isArray(doc.root)) {
        doc.root = removeById(doc.root);
      }
    });

    // ensure the deleted group isn't left in expanded state
    setExpandedGroups(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) newSet.delete(id);
      return newSet;
    });

    // If parent component tracks selection by id, notify it if needed.
    if (onSelectById) {
      try {
        // If the deleted id was selected, clear selection by calling with empty string
        // (parent may ignore empty string). Adjust as needed by your parent implementation.
        onSelectById("");
      } catch {}
    }
  };

  // Toggle group expansion
  const toggleGroup = useCallback((groupId: string) => {
    setExpandedGroups(prev => {
      const newSet = new Set(prev);
      if (newSet.has(groupId)) {
        newSet.delete(groupId);
      } else {
        newSet.add(groupId);
      }
      return newSet;
    });
  }, []);

  // Expand all groups
  const expandAll = useCallback(() => {
    const getAllGroupIds = (items: Array<Group | Mapping>): string[] => {
      const ids: string[] = [];
      items.forEach(item => {
        if (item.type === 'group') {
          ids.push(item.id);
          if (item.children && Array.isArray(item.children)) {
            ids.push(...getAllGroupIds(item.children));
          }
        }
      });
      return ids;
    };

    const tree = Array.isArray(parsed?.root) ? parsed.root : [];
    const allGroupIds = getAllGroupIds(tree);
    setExpandedGroups(new Set(allGroupIds));
  }, [parsed?.root]);

  // Collapse all groups
  const collapseAll = useCallback(() => {
    setExpandedGroups(new Set());
  }, []);

  // Render tree recursively
  const renderTree = (items: Array<Group | Mapping>, level: number = 0): React.ReactNode => {
    return items.map((item: Group | Mapping) => (
      <TreeNode
        key={item.id}
        item={item}
        level={level}
        selectedId={selectedId}
        expandedGroups={expandedGroups}
        onToggle={toggleGroup}
        onSelectGroup={(id: string) => {
          console.log('🌳 GroupsTreeView: onSelectGroup callback triggered:', {
            groupId: id,
            hasOnSelectByIdCallback: !!onSelectById
          });
          if (onSelectById) {
            console.log('🌳 GroupsTreeView: Calling parent onSelectById with ID:', id);
            onSelectById(id);
          } else {
            console.warn('🌳 GroupsTreeView: No onSelectById callback provided for group:', id);
          }
        }}
        onDelete={handleDelete}
        onAddGroup={(parentId: string) => {
          console.log('🌳 GroupsTreeView: Adding group to parent:', parentId);
          // Set the parent as selected and add a group
          if (onSelectById) {
            onSelectById(parentId);
          }
          // Use setTimeout to ensure the selection is processed first
          setTimeout(() => addItem('group'), 0);
        }}
        onAddMapping={(parentId: string) => {
          console.log('🌳 GroupsTreeView: Adding mapping to parent:', parentId);
          // Set the parent as selected and add a mapping
          if (onSelectById) {
            onSelectById(parentId);
          }
          // Use setTimeout to ensure the selection is processed first
          setTimeout(() => addItem('mapping'), 0);
        }}
        onDuplicateMapping={handleDuplicateMapping}
      />
    ));
  };

  return (
    <div className="w-full h-full min-h-0 flex flex-col" ref={addMenuRef}>
      <div className="p-2 border-b flex items-center gap-2">
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search"
          className="flex-1 rounded px-2 py-1 text-sm text-gray-900 dark:text-gray-100 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-[rgb(52_52_52)]"
        />
        <div className="flex items-center gap-1">
          <button
            onClick={expandAll}
            className="p-1 rounded hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100"
            title="Expand all groups"
          >
            <ChevronsDown className="w-4 h-4" />
          </button>
          <button
            onClick={collapseAll}
            className="p-1 rounded hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100"
            title="Collapse all groups"
          >
            <ChevronsUp className="w-4 h-4" />
          </button>
          <div className="relative" ref={addMenuRef}>
            <button
              onClick={() => setShowAddMenu(!showAddMenu)}
              className="p-1 rounded hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100"
              title="Add new item"
            >
              <Plus className="w-4 h-4" />
            </button>
            {showAddMenu && (
              <div className="absolute right-0 top-full mt-1 bg-white dark:bg-gray-800 rounded shadow-lg z-10 min-w-32 border border-gray-200 dark:border-[rgb(52_52_52)]">
                <button
                  onClick={() => addItem('group')}
                  className="w-full text-left px-3 py-2 text-sm text-black dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  Add Group
                </button>
                <button
                  onClick={() => addItem('mapping')}
                  className="w-full text-left px-3 py-2 text-sm text-black dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  Add Mapping
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="flex-1 overflow-auto scrollbar-light min-w-0">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={filtered.map((item: Group | Mapping) => item.id)} strategy={verticalListSortingStrategy}>
            {filtered.length === 0 ? (
              <div className="text-sm text-gray-500 dark:text-gray-400 p-2">No mappings or groups</div>
            ) : (
              <div className="space-y-0.5 min-w-max">
                {renderTree(filtered)}
              </div>
            )}
          </SortableContext>
          
          <DragOverlay>
            {draggedItem ? (
              <div className="bg-white rounded shadow-lg p-2 opacity-80">
                <div className="flex items-center gap-2">
                  {draggedItem.type === 'group' ? (
                    <Folder className="w-5 h-5 text-blue-600" />
                  ) : (
                    <FileText className="w-5 h-5 text-green-600" />
                  )}
                  <span className="text-sm font-medium">{draggedItem.title || draggedItem.id}</span>
                </div>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>
    </div>
  );
};

export default GroupsTreeView;
