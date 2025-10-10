"use client";

import MappingStudio from "@/components/MappingStudio";
import TopAppBar from "@/components/TopAppBar";

export default function Home() {
  return (
    <div className="h-screen bg-white dark:bg-[#1a1a1a] flex flex-col overflow-hidden">
      <TopAppBar onOpenSchemaImporter={() => {
        // This will be handled by MappingStudio
        const event = new CustomEvent('openSchemaImporter');
        window.dispatchEvent(event);
      }} />
      <div className="flex-1 min-h-0">
        <MappingStudio />
      </div>
    </div>
  );
}
