"use client";

import React, { useCallback, useMemo, useState, useEffect } from "react";
import * as YAML from "yaml";
// Switch to Ajv 2020-12 for mapping schema validation
import Ajv2020, { ErrorObject } from "ajv/dist/2020";
import addFormats from "ajv-formats";
import FileManager from "./FilesList";
import DocumentEditor, { type OpenFile } from "./ConfigRoot";
import SchemaConverter from "./dialogs/SchemaConverter";
// Use local schema from src/schemas
import mappingSchema from "@/schemas/adapter-mapping.schema.json";

// Removed remote SchemaFile loading; schema is imported locally

const MappingStudio: React.FC = () => {
  const [openFiles, setOpenFiles] = useState<OpenFile[]>([]);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [schemaImporterOpen, setSchemaImporterOpen] = useState(false);

  // Listen for schema importer events from TopAppBar
  useEffect(() => {
    const handleOpenSchemaImporter = () => {
      setSchemaImporterOpen(true);
    };

    window.addEventListener('openSchemaImporter', handleOpenSchemaImporter);
    return () => {
      window.removeEventListener('openSchemaImporter', handleOpenSchemaImporter);
    };
  }, []);

  // Resolve schema once from local import
  const schemaObj = useMemo(() => {
    try {
      return mappingSchema as any;
    } catch {
      return null;
    }
  }, []);

  const validateContent = useCallback((content: string): { ok: boolean | null; errors: ErrorObject[] | null } => {
    if (!schemaObj) return { ok: null, errors: null };
    try {
      const doc = YAML.parse(content || "{}");
      // Use Ajv 2020 to honor $schema: 2020-12 in adapter-mapping.schema.json
      const ajv = new Ajv2020({ allErrors: true, strict: false });
      addFormats(ajv);
      const validate = ajv.compile(schemaObj);
      const ok = !!validate(doc);
      return { ok, errors: ok ? null : (validate.errors || null) };
    } catch (e: unknown) {
      const errorMessage = e instanceof Error ? e.message : "YAML parse error";
      return {
        ok: false,
        errors: [{
          instancePath: "",
          keyword: "yaml",
          params: {},
          schemaPath: "",
          message: errorMessage
        } as ErrorObject]
      };
    }
  }, [schemaObj]);

  const onOpenFile = useCallback(async (filePath: string) => {
    try {
      const res = await fetch(`/api/file?path=${encodeURIComponent(filePath)}`);
      if (!res.ok) {
        console.error("Failed to open file");
        return;
      }
      
      const text = await res.text();
      const name = filePath.split("/").pop() || filePath;
      const { ok, errors } = validateContent(text);
      
      setOpenFiles((prev) => {
        const exists = prev.find((f) => f.path === filePath);
        if (exists) {
          return prev.map((f) => 
            f.path === filePath 
              ? { ...f, content: text, isDirty: false, isValid: ok, errors } 
              : f
          );
        }
        return [...prev, { 
          path: filePath, 
          name, 
          content: text, 
          isDirty: false, 
          isValid: ok, 
          errors 
        }];
      });
      setActivePath(filePath);
    } catch (e) {
      console.error("Failed to open file", e);
    }
  }, [validateContent]);

  const onCloseTab = useCallback((filePath: string) => {
    setOpenFiles((prev) => prev.filter((f) => f.path !== filePath));
    setActivePath((prev) => {
      if (prev === filePath) {
        const remaining = openFiles.filter((f) => f.path !== filePath);
        return remaining.length > 0 ? remaining[0].path : null;
      }
      return prev;
    });
  }, [openFiles]);

  const onSaveFile = useCallback(async (content: string) => {
    const activeFile = openFiles.find((f) => f.path === activePath);
    if (!activeFile) return;
    
    try {
      const res = await fetch(`/api/file?path=${encodeURIComponent(activeFile.path)}`, {
        method: "PUT",
        headers: { "Content-Type": "text/plain" },
        body: content,
      });
      
      if (res.ok) {
        setOpenFiles((prev) =>
          prev.map((f) =>
            f.path === activeFile.path ? { ...f, isDirty: false } : f
          )
        );
      } else {
        console.error("Failed to save file");
      }
    } catch (e) {
      console.error("Failed to save file", e);
    }
  }, [openFiles, activePath]);

  const onContentChange = useCallback((content: string) => {
    const activeFile = openFiles.find((f) => f.path === activePath);
    if (!activeFile) return;
    
    const { ok, errors } = validateContent(content);
    setOpenFiles((prev) =>
      prev.map((f) =>
        f.path === activeFile.path
          ? { ...f, content, isDirty: true, isValid: ok, errors }
          : f
      )
    );
  }, [openFiles, activePath, validateContent]);

  const activeFile = useMemo(() => 
    openFiles.find((f) => f.path === activePath) || null, 
    [openFiles, activePath]
  );

  return (
    <div className="w-full h-full">
      {/* Show File Manager if no active file */}
      {!activeFile && (
        <>
          <FileManager onOpenFile={onOpenFile} />
        </>
      )}

      {/* Show Mapping Editor if there's an active file */}
      {activeFile && (
        <DocumentEditor
          file={activeFile}
          onSave={onSaveFile}
          onClose={() => setActivePath(null)}
          onContentChange={onContentChange}
          onOpenSchemaImporter={() => setSchemaImporterOpen(true)}
        />
      )}

      {/* Schema Converter Dialog */}
      <SchemaConverter
        open={schemaImporterOpen}
        onClose={() => setSchemaImporterOpen(false)}
        onSave={(schema: string) => {
          console.log('[MappingStudio] Schema converted:', schema);
          // For now, just log the schema - you can implement the logic to add it to the document later
          setSchemaImporterOpen(false);
        }}
      />
    </div>
  );
};

export default MappingStudio;