import React, { useEffect } from "react";
import { ArrowLeft, PanelLeftClose, PanelLeftOpen, FileText, Settings, Save, FileUp, FileCode, Circle } from "lucide-react";

interface ContentTopBarProps {
  fileName: string;
  sidebarOpen: boolean;
  onClose: () => void;
  onToggleSidebar: () => void;
  onOpenSchemaImporter: () => void;
  onSave: () => void;
  onExport: () => void;
  isDirty: boolean;
}

const ContentTopBar: React.FC<ContentTopBarProps> = ({
  fileName,
  sidebarOpen,
  onClose,
  onToggleSidebar,
  onOpenSchemaImporter,
  onSave,
  onExport,
  isDirty,
}) => {
  // Debug logging for isDirty prop
  console.log('[TopBar] Render with isDirty:', {
    fileName,
    isDirty,
    saveButtonDisabled: !isDirty
  });

  // Keyboard shortcut support for Command+S (save)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Check if Command (Mac) or Ctrl (Windows/Linux) is pressed
      if ((event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey) {
        if (event.key.toLowerCase() === 's') {
          event.preventDefault();
          if (isDirty) {
            console.log('[TopBar] Command+S shortcut triggered - saving document');
            onSave();
          }
        }
      }
    };

    // Add event listener
    document.addEventListener('keydown', handleKeyDown);

    // Cleanup
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onSave, isDirty]);

  return (
    <div className="flex items-center justify-between mb-3">
      <div className="flex items-center gap-2">
        <button
          onClick={onClose}
          className="flex items-center space-x-2 px-2.5 py-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="flex items-center gap-2">
            {fileName}
            {isDirty && (
              <Circle className="w-2 h-2 fill-orange-500 text-orange-500" />
            )}
          </span>
        </button>
        <button
          onClick={onToggleSidebar}
          className="ml-2 p-1.5 rounded hover:bg-gray-100 text-gray-600"
          title={sidebarOpen ? "Collapse list" : "Expand list"}
        >
          {sidebarOpen ? <PanelLeftClose className="w-5 h-5" /> : <PanelLeftOpen className="w-5 h-5" />}
        </button>
      </div>
      <div className="flex items-center space-x-2">
        <button
          onClick={onOpenSchemaImporter}
          className="p-2 text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded border border-gray-200 transition-colors"
          title="Schema Converter - Convert between JSON and XML schemas"
        >
          <FileCode className="w-4 h-4" />
        </button>
        <button
          onClick={onExport}
          className="p-2 text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded border border-gray-200 transition-colors"
          title="Export complete file"
        >
          <FileUp className="w-4 h-4" />
        </button>
        <button
          onClick={onSave}
          disabled={!isDirty}
          className="p-2 text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded border border-gray-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent"
          title={`Save changes ${isDirty ? '(⌘+S)' : ''}`}
        >
          <Save className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default ContentTopBar;
