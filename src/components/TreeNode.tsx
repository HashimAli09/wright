import React from "react";
import { Folder, ChevronDown, ChevronRight, MoreVertical, Flag } from "lucide-react";
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

interface TreeNodeProps {
  item: any; // Group | Mapping
  level?: number;
  selectedId?: string | null;
  expanded?: boolean;
  onToggle?: (id: string) => void;
  onSelectGroup?: (id: string) => void;
  expandedGroups?: Set<string>;
  onDelete?: (id: string, type: 'group' | 'mapping') => void;
  onAddGroup?: (parentId: string) => void;
  onAddMapping?: (parentId: string) => void;
  onDuplicateMapping?: (id: string) => void;
}

const TreeNode: React.FC<TreeNodeProps> = ({
  item,
  level = 0,
  selectedId,
  expanded,
  onToggle,
  onSelectGroup,
  expandedGroups,
  onDelete,
  onAddGroup,
  onAddMapping,
  onDuplicateMapping,
}) => {
  // Helper function to count flagged mappings in a group
  const countFlaggedMappings = (group: any): number => {
    if (!group.children || !Array.isArray(group.children)) return 0;
    
    let count = 0;
    for (const child of group.children) {
      if (child.type === "mapping" && child.flagged) {
        count++;
      } else if (child.type === "group") {
        count += countFlaggedMappings(child);
      }
    }
    return count;
  };
  const [menuOpen, setMenuOpen] = React.useState(false);
  // Use unique IDs for each node's menu to prevent conflicts
  const menuId = `menu-${item.id}`;
  const buttonId = `button-${item.id}`;

  // Make the node draggable and droppable
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: item.id,
    data: {
      type: item.type,
      item: item,
    },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  // Debug logging for menu state changes
  React.useEffect(() => {
    console.log(`🌳 TreeNode [${item.id}]: Menu state changed to:`, menuOpen, {
      itemId: item.id,
      itemType: item.type,
      menuId,
      buttonId
    });
  }, [menuOpen, item.id, item.type, menuId, buttonId]);

  // Close menu when clicking outside
  React.useEffect(() => {
    if (!menuOpen) return;
    const handler = (ev: MouseEvent) => {
      const target = ev.target as Node | null;
      if (!target) return;
      const targetElement = target as HTMLElement;
      if (targetElement.closest(`#${menuId}`) || targetElement.closest(`#${buttonId}`)) return;
      console.log(`🌳 TreeNode [${item.id}]: Clicking outside, closing menu`);
      setMenuOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [menuOpen, menuId, buttonId, item.id]);

  const handleDelete = (id: string, type: 'group' | 'mapping') => {
    if (!onDelete) {
      console.warn('🌳 TreeNode: No onDelete callback provided for', id);
      setMenuOpen(false);
      return;
    }
    const confirmed = window.confirm(`Are you sure you want to delete ${type} "${item.title || id}"?`);
    if (confirmed) {
      onDelete(id, type);
    }
    setMenuOpen(false);
  };

  const handleAddGroup = (parentId: string) => {
    if (!onAddGroup) {
      console.warn('🌳 TreeNode: No onAddGroup callback provided for', parentId);
      setMenuOpen(false);
      return;
    }
    console.log('🌳 TreeNode: Adding group to parent:', parentId);
    onAddGroup(parentId);
    setMenuOpen(false);
  };

  const handleAddMapping = (parentId: string) => {
    if (!onAddMapping) {
      console.warn('🌳 TreeNode: No onAddMapping callback provided for', parentId);
      setMenuOpen(false);
      return;
    }
    console.log('🌳 TreeNode: Adding mapping to parent:', parentId);
    onAddMapping(parentId);
    setMenuOpen(false);
  };

  const handleDuplicateMapping = (id: string) => {
    if (!onDuplicateMapping) {
      console.warn('🌳 TreeNode: No onDuplicateMapping callback provided for', id);
      setMenuOpen(false);
      return;
    }
    console.log('🌳 TreeNode: Duplicating mapping:', id);
    onDuplicateMapping(id);
    setMenuOpen(false);
  };

  const handleMenuToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    const newMenuState = !menuOpen;
    console.log(`🌳 TreeNode [${item.id}]: Menu button clicked, toggling menu from ${menuOpen} to ${newMenuState}`, {
      itemId: item.id,
      itemType: item.type,
      menuId,
      buttonId
    });
    setMenuOpen(newMenuState);
  };

  if (item.type === "group") {
    const isExpanded = expandedGroups?.has(item.id);
    const isSelected = selectedId === item.id;
    const isRootGroup = item.id === 'root-group'; // Check if this is the root group
    
    return (
      <div 
        ref={setNodeRef}
        style={{ ...style, marginLeft: level * 16 }}
        {...attributes}
        {...listeners}
        className={`${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        <div 
          className={`flex items-center cursor-pointer px-2 py-1 rounded text-xs ${isSelected ? "bg-blue-100 border border-blue-300" : "hover:bg-gray-50"} ${isDragging ? 'opacity-50' : ''} ${isRootGroup ? 'bg-gray-100 border border-gray-200' : ''}`}
          onClick={(e: React.MouseEvent) => {
            // ignore clicks that originate from the menu area
            const el = e.target as HTMLElement;
            if (el.closest(`#${menuId}`) || el.closest(`#${buttonId}`)) return;

            e.stopPropagation();
            console.log('🌳 TreeNode: Group clicked:', {
              id: item.id,
              title: item.title,
              type: item.type,
              isRootGroup,
              hasCallback: !!onSelectGroup
            });
            
            // Toggle expansion on single click
            if (onToggle) {
              onToggle(item.id);
            }
            
            if (onSelectGroup) {
              console.log('🌳 TreeNode: Calling onSelectGroup with ID:', item.id);
              onSelectGroup(item.id);
            } else {
              console.warn('🌳 TreeNode: No onSelectGroup callback provided for group:', item.id);
            }
          }}
        >
          <button 
            onClick={(e) => {
              e.stopPropagation();
              onToggle && onToggle(item.id);
            }}
            className="p-0.5"
          >
            {isExpanded ? <ChevronDown className="w-3 h-3 text-black" /> : <ChevronRight className="w-3 h-4 text-black" />}
          </button>
          <Folder className={`w-3 h-3 ${isRootGroup ? 'text-gray-500' : 'text-black'}`} />
          <span className={`ml-1 font-medium text-xs truncate ${isRootGroup ? 'text-gray-600 italic' : 'text-black'}`}>
            {isRootGroup ? 'Root' : (item.title || item.id)}
          </span>

          <div className="ml-auto flex items-center gap-1">
            {/* Flag count display for all groups */}
            {(() => {
              const flaggedCount = countFlaggedMappings(item);
              if (flaggedCount > 0) {
                return (
                  <div className="flex items-center gap-1 px-1.5 py-0.5 bg-orange-100 rounded text-xs text-orange-700">
                    <Flag className="w-3 h-3 fill-current" />
                    <span>{flaggedCount}</span>
                  </div>
                );
              }
              return null;
            })()}
            
            {/* Only show menu for non-root groups */}
            {!isRootGroup && (
              <>
                <button
                  id={buttonId}
                  data-menu-button
                  onClick={handleMenuToggle}
                  className="p-0.5 menu-button"
                  aria-label="More"
                >
                  <MoreVertical className="w-3 h-3 text-black" />
                </button>
                {menuOpen && (
                  <div id={menuId} data-menu className="absolute right-0 mt-1 w-40 bg-white border rounded shadow z-50">
                    <button
                      className="w-full text-left px-2 py-1 hover:bg-blue-50 text-blue-600 hover:text-blue-700 border-b border-gray-100"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAddGroup(item.id);
                      }}
                    >
                      Add Group
                    </button>
                    <button
                      className="w-full text-left px-2 py-1 hover:bg-green-50 text-green-600 hover:text-green-700 border-b border-gray-100"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAddMapping(item.id);
                      }}
                    >
                      Add Mapping
                    </button>
                    <button
                      className="w-full text-left px-2 py-1 hover:bg-orange-50 text-orange-600 hover:text-orange-700"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(item.id, 'group');
                      }}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        {isExpanded && item.children && (
          <div>
            {item.children.map((child: any) => (
              <TreeNode
                key={child.id}
                item={child}
                level={level + 1}
                selectedId={selectedId}
                expandedGroups={expandedGroups}
                onToggle={onToggle}
                onSelectGroup={onSelectGroup}
                onDelete={onDelete}
                onAddGroup={onAddGroup}
                onAddMapping={onAddMapping}
                onDuplicateMapping={onDuplicateMapping}
              />
            ))}
          </div>
        )}
      </div>
    );
  } else if (item.type === "mapping") {
    const method = (item?.source as any)?.request?.method || "";
    const methodColors: Record<string, string> = {
      GET: "text-green-600",
      POST: "text-blue-600",
      PUT: "text-yellow-600",
      DELETE: "text-red-600",
      PATCH: "text-purple-600",
    };
    const methodColor = methodColors[method.toUpperCase()] || "text-gray-600";
    const mappingId = item.id;
    const isSelected = selectedId === mappingId;
    return (
      <div
        ref={setNodeRef}
        style={{ ...style, marginLeft: level * 16 }}
        {...attributes}
        {...listeners}
        className={`px-2 py-1 rounded cursor-grab text-xs ${isSelected ? "bg-blue-100 border border-blue-300" : "hover:bg-gray-50"} ${isDragging ? 'opacity-50 cursor-grabbing' : ''} ${item.enabled === false ? 'opacity-40' : ''}`}
        onClick={(e: React.MouseEvent) => {
          const el = e.target as HTMLElement;
          if (el.closest(`#${menuId}`) || el.closest(`#${buttonId}`)) return;

          e.stopPropagation();
          console.log('🌳 TreeNode: Mapping clicked:', {
            id: mappingId,
            title: item.title,
            type: item.type
          });
          if (onSelectGroup) {
            console.log('🌳 TreeNode: Calling onSelectGroup with mapping ID:', mappingId);
            onSelectGroup(mappingId);
          } else {
            console.warn('🌳 TreeNode: No onSelectGroup callback for mapping:', mappingId);
          }
        }}
      >
        <div className="flex items-center gap-2">
          {/* Flag indicator for mapping */}
          {item.flagged && (
            <Flag className="w-3 h-3 text-orange-500 fill-current" />
          )}
          
          <span className={`font-medium shrink-0 ${methodColor} text-xs`}>{method}</span>
          <span className={`font-medium text-xs truncate ${item.enabled === false ? 'text-gray-500' : 'text-black'}`} style={{ maxWidth: "220px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {item.title}
          </span>

          <div className="ml-auto relative flex-shrink-0">
            <button
              id={buttonId}
              data-menu-button
              onClick={handleMenuToggle}
              className="p-0.5 menu-button"
              aria-label="More"
            >
              <MoreVertical className="w-3 h-3 text-black" />
            </button>
            {menuOpen && (
              <div 
                id={menuId} 
                data-menu 
                className="absolute right-0 top-full mt-1 w-32 bg-white border rounded shadow z-50"
                style={{ minWidth: '128px' }}
              >
                <button
                  className="w-full text-left px-2 py-1 hover:bg-blue-50 text-blue-600 hover:text-blue-700 border-b border-gray-100"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDuplicateMapping(mappingId);
                  }}
                >
                  Duplicate
                </button>
                <button
                  className="w-full text-left px-2 py-1 hover:bg-orange-50 text-orange-600 hover:text-orange-700"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(mappingId, 'mapping');
                  }}
                >
                  Delete
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }
  return null;
};

export default TreeNode;
