import React from "react";
import { Circle } from "lucide-react";

interface ContentTopBarProps {
  fileName: string;
  isDirty: boolean;
}

const ContentTopBar: React.FC<ContentTopBarProps> = ({
  fileName,
  isDirty,
}) => {
  // Debug logging for isDirty prop
  console.log('[TopBar] Render with isDirty:', {
    fileName,
    isDirty
  });

  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        <span className="flex items-center gap-2 px-2.5 py-1.5 text-gray-600 dark:text-gray-300">
          <span className="font-bold">
            {fileName.replace(/\.yaml?$/i, '')}
          </span>
          {isDirty && (
            <Circle className="w-2 h-2 fill-orange-500 text-orange-500" />
          )}
        </span>
      </div>
    </div>
  );
};

export default ContentTopBar;
