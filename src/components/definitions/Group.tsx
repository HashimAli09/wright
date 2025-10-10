"use client";

import React, { useState, useEffect } from "react";
import { MoreVertical, Folder, FileText, Layers } from "lucide-react";
import { Group } from "../../domain/Types";

interface GroupContentProps {
  group: Group;
  onUpdate: (patch: Partial<Group>) => void;
  onDelete: () => void;
}

const GroupEditor: React.FC<GroupContentProps> = ({
  group,
  onUpdate,
  onDelete,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  // Close menu when clicking outside
  useEffect(() => {
    if (!menuOpen) return;
    
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('[data-menu]') && !target.closest('[data-menu-button]')) {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  // Count total mappings in this group (recursively)
  const countMappings = (children: any[]): number => {
    let count = 0;
    children.forEach(child => {
      if (child.type === 'mapping') {
        count++;
      } else if (child.type === 'group' && Array.isArray(child.children)) {
        count += countMappings(child.children);
      }
    });
    return count;
  };

  const totalMappings = countMappings(group.children || []);

  return (
    <div className="w-full text-gray-900 dark:text-gray-100 flex flex-col min-h-full">
      {/* Row 1: Title and Menu */}
      <div className="flex items-center justify-between pb-4 mb-6 border-b border-gray-200">
        {/* Title - Reduced size to match configuration title */}
        <div className="flex-1">
          <input
            type="text"
            className="w-full text-xl font-semibold text-gray-900 dark:text-gray-100 bg-transparent border-none outline-none placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none"
            value={group?.title || ""}
            onChange={(e) => onUpdate({ title: e.target.value })}
            placeholder="Enter group title"
          />
        </div>
        
        {/* Menu options */}
        <div className="relative">
          <button
            data-menu-button
            onClick={() => setMenuOpen(!menuOpen)}
            className="p-2 rounded hover:bg-gray-100 text-gray-600 hover:text-gray-900 transition-colors"
            title="More options"
          >
            <MoreVertical className="w-4 h-4" />
          </button>
          {menuOpen && (
            <div data-menu className="absolute right-0 top-full mt-1 w-32 bg-white border rounded shadow-lg z-50">
              <button
                onClick={() => {
                  setMenuOpen(false);
                  const confirmed = window.confirm(`Are you sure you want to delete group "${group.title || group.id}"?`);
                  if (confirmed) {
                    onDelete();
                  }
                }}
                className="w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-red-50 hover:text-red-700"
              >
                Delete
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Two-column layout */}
      <div className="flex gap-8 flex-1">
        {/* Column 1: Documentation (70% width) */}
        <div className="w-[70%] flex flex-col">
          {/* Tabs row */}
          <div className="border-b mb-4">
            <button className="px-3 py-1.5 text-sm rounded-t border-b-0 bg-white border-x border-t text-gray-900">
              Overview
            </button>
          </div>
          
          {/* Tab content */}
          <div className="flex-1">
            <textarea
              className="w-full text-gray-600 bg-transparent border-none outline-none placeholder:text-gray-400 focus:outline-none resize-none text-base leading-relaxed h-full hover:bg-gray-50 hover:border hover:border-gray-200 hover:rounded-md hover:px-3 hover:py-2 transition-all duration-200"
              value={group?.description || ""}
              onChange={(e) => onUpdate({ description: e.target.value })}
              placeholder="Make things easier for your teammates with a complete group description."
            />
          </div>
        </div>

        {/* Column 2: Stats (30% width) */}
        <div className="w-[30%]">
          <div className="space-y-3">
            {/* Statistics with monotone icons */}
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 border border-gray-200 rounded flex items-center justify-center">
                  <Folder className="w-4 h-4 text-gray-600" />
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-lg text-gray-700">
                    {group?.children?.filter(child => child.type === 'group').length || 0}
                  </span>
                  <span className="text-sm text-gray-500">
                    {group?.children?.filter(child => child.type === 'group').length === 1 ? 'group' : 'groups'}
                  </span>
                </div>
              </div>
              
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 border border-gray-200 rounded flex items-center justify-center">
                  <FileText className="w-4 h-4 text-gray-600" />
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-lg text-gray-700">{totalMappings}</span>
                  <span className="text-sm text-gray-500">
                    {totalMappings === 1 ? 'mapping' : 'mappings'}
                  </span>
                </div>
              </div>
              
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 border border-gray-200 rounded flex items-center justify-center">
                  <Layers className="w-4 h-4 text-gray-600" />
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-lg text-gray-700">{group?.children?.length || 0}</span>
                  <span className="text-sm text-gray-500">
                    {group?.children?.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GroupEditor;
