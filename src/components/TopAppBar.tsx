"use client";

import React from "react";
import { Settings, Home, FileCode } from "lucide-react";
import DarkModeToggle from "./DarkModeToggle";

interface TopAppBarProps {
  onHomeClick?: () => void;
  onOpenSchemaImporter?: () => void;
}

const TopAppBar: React.FC<TopAppBarProps> = ({ onHomeClick, onOpenSchemaImporter }) => {
  const handleHomeClick = () => {
    if (onHomeClick) {
      onHomeClick();
    } else {
      // Default behavior: reload to go back to file selection
      window.location.reload();
    }
  };
  return (
    <div className="w-full h-12 bg-white dark:bg-[#1a1a1a] flex items-center justify-between px-4 shadow-sm">
      {/* Left side - Home button and File text (will eventually have dropdown) */}
      <div className="flex items-center gap-4">
        <button
          onClick={handleHomeClick}
          className="p-2 text-gray-700 hover:text-gray-900 hover:bg-gray-100 dark:text-gray-300 dark:hover:text-gray-100 dark:hover:bg-gray-700 rounded transition-colors"
          title="Home - File Selection"
        >
          <Home className="w-4 h-4" />
        </button>
        <span className="text-sm font-medium text-gray-700 dark:text-gray-300 cursor-pointer hover:text-gray-900 dark:hover:text-gray-100 transition-colors">
          File
        </span>
      </div>

      {/* Right side - Converter, Settings and Theme buttons */}
      <div className="flex items-center space-x-2">
        <button
          onClick={onOpenSchemaImporter}
          className="p-2 text-gray-700 hover:text-gray-900 hover:bg-gray-100 dark:text-gray-300 dark:hover:text-gray-100 dark:hover:bg-gray-700 rounded transition-colors"
          title="Schema Converter - Convert between JSON and XML schemas"
        >
          <FileCode className="w-4 h-4" />
        </button>
        <DarkModeToggle />
        <button
          className="p-2 text-gray-700 hover:text-gray-900 hover:bg-gray-100 dark:text-gray-300 dark:hover:text-gray-100 dark:hover:bg-gray-700 rounded transition-colors"
          title="Settings"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default TopAppBar;
