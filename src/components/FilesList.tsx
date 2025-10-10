"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FilePlus, MoreVertical, Upload, FileText, FolderOpen } from "lucide-react";
import * as Papa from "papaparse";
import * as YAML from "yaml";
import { Dialog } from "@headlessui/react";

interface ListedFile {
  path: string;
  size?: number;
  mtimeMs?: number;
}

interface FileManagerProps {
  onOpenFile: (filePath: string) => void;
}

const FileManager: React.FC<FileManagerProps> = ({ onOpenFile }) => {
  const [files, setFiles] = useState<ListedFile[]>([]);
  const [csvImporting, setCsvImporting] = useState<boolean>(false);
  const [errorDialog, setErrorDialog] = useState<string | null>(null);
  const [errorDialogOpen, setErrorDialogOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [menuOpen, setMenuOpen] = useState<string | null>(null);

  // Load files from workspace directory
  useEffect(() => {
    const loadFiles = async () => {
      try {
        const filesRes = await fetch("/api/files");
        if (filesRes.ok) {
          const data = await filesRes.json();
          setFiles(data.files || []);
        }
      } catch (error) {
        console.error("Failed to load files:", error);
      }
    };
    loadFiles();
  }, []);

  const onNewFile = useCallback(async () => {
    const name = prompt("Enter new file name (e.g., my-mappings.yaml)")?.trim();
    if (!name) return;
    
    // Ensure .yaml extension
    const fileName = name.endsWith('.yaml') || name.endsWith('.yml') 
      ? name 
      : `${name}.yaml`;
    
    // Load functions from mapping-functions.yaml
    let functions = [];
    try {
      const functionsRes = await fetch("/api/file?path=src/res/mapping-functions.yaml");
      if (functionsRes.ok) {
        const functionsData = await functionsRes.json();
        const functionsContent = YAML.parse(functionsData.content);
        functions = functionsContent.functions || [];
      }
    } catch (error) {
      console.warn("Failed to load mapping functions, using empty array:", error);
    }
    
    const template = `version: 1
root:
  - id: root-group
    type: group
    title: root
    children: []
functions: ${YAML.stringify(functions)}

`;

    try {
      const res = await fetch("/api/file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          path: `workspace/${fileName}`, 
          content: template, 
          overwrite: false 
        }),
      });
      
      if (!res.ok) {
        const errorData = await res.json();
        alert(errorData.error || "Failed to create file");
        return;
      }
      
      const data = await res.json();
      setFiles((prev) => [...prev, { path: data.path }]);
      onOpenFile(data.path);
    } catch (e) {
      console.error("Create file error", e);
      alert("Failed to create file");
    }
  }, [onOpenFile]);

  const onDeleteFile = useCallback(async (relPath: string) => {
    if (!confirm(`Delete ${relPath}?`)) return;
    
    try {
      const res = await fetch(`/api/file?path=${encodeURIComponent(relPath)}`, {
        method: "DELETE",
      });
      
      if (res.ok) {
        setFiles((prev) => prev.filter((f) => f.path !== relPath));
      } else {
        alert("Failed to delete file");
      }
    } catch (e) {
      console.error("Delete failed", e);
      alert("Failed to delete file");
    }
  }, []);

  const onOpenConfigFile = useCallback(async () => {
    try {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".yaml,.yml";
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) {
          return;
        }
        
        try {
          const content = await file.text();
          
          // Validate YAML content
          try {
            YAML.parse(content);
          } catch (err: any) {
            setErrorMessage(`YAML parsing error: ${err.message}`);
            setErrorDialogOpen(true);
            return;
          }
          
          // Create a copy in workspace with original filename preserved
          const originalName = file.name;
          const fileName = originalName.endsWith('.yaml') || originalName.endsWith('.yml') 
            ? originalName 
            : `${originalName}.yaml`;
          
          // Save to workspace directory
          const res = await fetch("/api/file", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ 
              path: `workspace/${fileName}`, 
              content, 
              overwrite: true // Allow overwriting to handle re-opening same file
            }),
          });
          
          if (res.ok) {
            const data = await res.json();
            setFiles((prev) => {
              // Remove existing file with same path if it exists
              const filtered = prev.filter((f) => f.path !== data.path);
              return [...filtered, { path: data.path }];
            });
            onOpenFile(data.path);
          } else {
            const errorData = await res.json();
            alert(errorData.error || "Failed to open file");
          }
        } catch (error) {
          console.error("Failed to read file", error);
          alert("Failed to read the selected file");
        }
      };
      input.click();
    } catch (e) {
      console.error('Open file failed', e);
      alert("Failed to open file picker");
    }
  }, [onOpenFile]);

  const onImportCsv = useCallback(async () => {
    setCsvImporting(true);
    try {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".csv";
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) {
          setCsvImporting(false);
          return;
        }
        
        Papa.parse(file, {
          header: true,
          skipEmptyLines: true,
          complete: async (results) => {
            const rows = results.data as Record<string, string>[];
            const doc: { version: number; root: any[] } = { 
              version: 1, 
              root: [
                {
                  id: "root-group",
                  type: "group",
                  title: "root",
                  children: []
                }
              ]
            };
            
            rows.forEach((row: Record<string, string>, idx: number) => {
              const endpoint = (row.endpoint || `/endpoint-${idx + 1}`).toString();
              const id = endpoint
                .replace(/[^a-zA-Z0-9]+/g, '-')
                .replace(/^-+|-+$/g, '') || `mapping-${idx + 1}`;
              
              const bodyMap: Record<string, unknown> = {};
              Object.entries(row).forEach(([key, value]) => {
                if (key === 'endpoint') return;
                if (!value) return;
                if (key.startsWith('nova_') && typeof value === 'string' && value.startsWith('zbox_')) {
                  const novaName = key.replace(/^nova_/, '');
                  const zboxName = (value as string).replace(/^zbox_/, '');
                  (bodyMap as Record<string, unknown>)[novaName] = `$.body.${zboxName}`;
                }
              });
              
              const mapping = {
                id,
                type: "mapping",
                enabled: true,
                title: id,
                description: `Auto-generated from CSV for ${endpoint}`,
                kind: 'SOAP-to-REST',
                source: { 
                  type: 'SOAP',
                  method: 'POST', 
                  path: endpoint 
                },
                target: { 
                  type: 'REST',
                  method: 'POST', 
                  path: '/TBD', 
                  timeoutMs: 5000 
                },
                requestMap: { 
                  headers: { passThrough: ['X-Trace-Id'] }, 
                  body: null 
                },
                onResponse: { 
                  byStatus: { '200': { body: bodyMap } } 
                }
              };
              
              doc.root[0].children.push(mapping);
            });

            const content = YAML.stringify(doc);
            const fileName = `mappings-from-${new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')}.yaml`;
            
            try {
              const res = await fetch("/api/file", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ 
                  path: `workspace/${fileName}`, 
                  content, 
                  overwrite: false 
                }),
              });
              
              if (res.ok) {
                const data = await res.json();
                setFiles((prev) => [...prev, { path: data.path }]);
                onOpenFile(data.path);
              } else {
                alert("Failed to save imported file");
              }
            } catch (error) {
              console.error("Failed to save imported CSV", error);
              alert("Failed to save imported file");
            }
            
            setCsvImporting(false);
          },
          error: (error) => {
            console.error("CSV parse error", error);
            alert("Failed to parse CSV file");
            setCsvImporting(false);
          }
        });
      };
      input.click();
    } catch (e) {
      console.error('CSV import failed', e);
      setCsvImporting(false);
    }
  }, [onOpenFile]);

  const handleOpenFile = useCallback(async (filePath: string) => {
    try {
      const res = await fetch(`/api/file?path=${encodeURIComponent(filePath)}`);
      if (!res.ok) throw new Error("Failed to fetch file");
      const contentType = res.headers.get("content-type") || "";
      let content: string;
      if (contentType.includes("application/json")) {
        const data = await res.json();
        content = data.content;
      } else {
        content = await res.text();
      }
      try {
        YAML.parse(content); // Throws if invalid
        onOpenFile(filePath);
      } catch (err: any) {
        setErrorMessage(`YAML parsing error: ${err.message}`);
        setErrorDialogOpen(true);
      }
    } catch (err: any) {
      setErrorMessage(`File load error: ${err.message}`);
      setErrorDialogOpen(true);
    }
  }, [onOpenFile]);

  const workspaceFiles = files.filter(f => f.path.startsWith('workspace/'));

  // Helper function to remove .yaml extension from display
  const getDisplayName = (filePath: string) => {
    const name = filePath.replace('workspace/', '');
    return name.replace(/\.ya?ml$/i, '');
  };

  // Close menu when clicking outside
  useEffect(() => {
    if (!menuOpen) return;
    const handler = (ev: MouseEvent) => {
      const target = ev.target as Node | null;
      if (!target) return;
      const targetElement = target as HTMLElement;
      if (targetElement.closest('[data-menu]') || targetElement.closest('[data-menu-button]')) return;
      setMenuOpen(null);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [menuOpen]);

  return (
    <div className="bg-white dark:bg-gray-800 p-4 rounded-lg shadow-sm w-[50vw] h-[40vh] flex flex-col overflow-hidden fixed inset-0 m-auto">
      <div className="flex items-center justify-between mb-3 shrink-0">
        <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">Mapping Files</h2>
        <div className="flex space-x-2">
          <button
            onClick={onNewFile}
            className="flex items-center space-x-1 px-2.5 py-1.5 text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded border border-gray-200 transition-colors"
          >
            <FilePlus className="w-4 h-4" />
            <span>New</span>
          </button>
          <button
            onClick={onOpenConfigFile}
            className="flex items-center space-x-1 px-2.5 py-1.5 text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded border border-gray-200 transition-colors"
          >
            <FolderOpen className="w-4 h-4" />
            <span>Open</span>
          </button>
          <button
            onClick={onImportCsv}
            disabled={csvImporting}
            className="flex items-center space-x-1 px-2.5 py-1.5 text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded border border-gray-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent"
          >
            <Upload className="w-4 h-4" />
            <span>{csvImporting ? 'Importing...' : 'Import CSV'}</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {workspaceFiles.length === 0 ? (
          <div className="p-3 text-gray-700 text-center text-sm">
            No mapping files found. Create a new file to get started.
          </div>
        ) : (
          <div className="divide-y">
            {workspaceFiles.map((file) => (
              <div
                key={file.path}
                className="flex items-center justify-between p-2.5 hover:bg-gray-50"
              >
                <div
                  className="flex items-center space-x-2 cursor-pointer flex-1"
                  onClick={() => handleOpenFile(file.path)}
                >
                  <FileText className="w-4 h-4 text-gray-600" />
                  <span className="text-sm font-medium text-gray-900 dark:text-gray-100 hover:text-blue-600">
                    {getDisplayName(file.path)}
                  </span>
                </div>
                <div className="relative">
                  <button
                    data-menu-button
                    onClick={() => setMenuOpen(menuOpen === file.path ? null : file.path)}
                    className="p-1 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded"
                    aria-label="More options"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  {menuOpen === file.path && (
                    <div data-menu className="absolute right-0 top-full mt-1 w-32 bg-white dark:bg-gray-700 border rounded shadow-lg z-50">
                      <button
                        onClick={() => {
                          setMenuOpen(null);
                          onDeleteFile(file.path);
                        }}
                        className="w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-red-50 hover:text-red-700"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        {errorDialog && (
          <div className="fixed inset-0 flex items-center justify-center z-50">
            <div className="bg-white border border-red-400 rounded-lg shadow-lg p-6 max-w-lg w-full">
              <div className="text-red-700 font-semibold mb-2">Error</div>
              <pre className="text-sm text-gray-800 whitespace-pre-wrap mb-4">{errorDialog}</pre>
              <button
                className="px-4 py-2 text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded border border-gray-200 transition-colors"
                onClick={() => setErrorDialog(null)}
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
      {/* Error Dialog */}
      <Dialog open={errorDialogOpen} onClose={() => setErrorDialogOpen(false)} className="fixed inset-0 z-50 flex items-center justify-center">
        <div className="fixed inset-0 bg-black opacity-30" />
        <div className="bg-white rounded-lg shadow-lg p-6 max-w-md mx-auto z-10">
          <Dialog.Title className="text-lg font-semibold mb-2">YAML Parsing Error</Dialog.Title>
          <Dialog.Description className="mb-4 text-sm text-red-700">
            {errorMessage}
          </Dialog.Description>
          <button
            onClick={() => setErrorDialogOpen(false)}
            className="px-4 py-2 text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded border border-gray-200 transition-colors"
          >
            Close
          </button>
        </div>
      </Dialog>
    </div>
  );
};

export default FileManager;