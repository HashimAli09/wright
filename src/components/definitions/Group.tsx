"use client";

import React, { useState, useEffect } from "react";
import { MoreVertical, Folder } from "lucide-react";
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
    <div className="w-full text-gray-900 flex flex-col min-h-full">
      {/* Header with title and delete action */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
            <Folder className="w-5 h-5 text-blue-600" />
          </div>
        </div>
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

      {/* Content */}
      <div className="space-y-6">
        {/* Title Field */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Title
          </label>
          <input
            type="text"
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            value={group?.title || ""}
            onChange={(e) => onUpdate({ title: e.target.value })}
            placeholder="Enter group title"
          />
        </div>

        {/* Description Field */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Description
          </label>
          <textarea
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent min-h-24 resize-vertical"
            value={group?.description || ""}
            onChange={(e) => onUpdate({ description: e.target.value })}
            placeholder="Enter group description"
            rows={4}
          />
        </div>

        {/* Group Info */}
        <div className="bg-gray-50 rounded-lg p-4">
          <h3 className="text-sm font-medium text-gray-700 mb-2">Group Information</h3>
          <div className="space-y-1 text-sm text-gray-600">
            <div className="flex justify-between">
              <span>ID:</span>
              <span className="font-mono">{group?.id}</span>
            </div>
            <div className="flex justify-between">
              <span>Type:</span>
              <span className="font-mono">{group?.type}</span>
            </div>
            <div className="flex justify-between">
              <span>Total Mappings:</span>
              <span className="font-semibold text-blue-600">{totalMappings} mappings</span>
            </div>
            <div className="flex justify-between">
              <span>Children:</span>
              <span>{group?.children?.length || 0} items</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GroupEditor;
