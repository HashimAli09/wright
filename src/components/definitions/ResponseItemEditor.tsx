"use client";

import React, { useMemo, useCallback } from "react";

import BodyContent, { BodyFormat } from "./BodyContent";

import type { ResponseItem } from "../../domain/Types";

interface ResponseItemEditorProps {
  format: BodyFormat;
  mode: "instance" | "schema";
  item: ResponseItem;
  // For instance mode: onChange receives updated body string.
  // For schema mode: onChange receives updated schema string.
  onChange: (content: string) => void;
  // Optional global schema to validate against when mode === 'instance' and item.schema is empty
  schema?: string;
  // Optional extra actions to show next to the editor (e.g., Transformations)
  extraActions?: React.ReactNode;
  // Callback to auto-create missing transformations
  onAutoCreateTransformations?: (responseId: string, responseCode: string) => void;
}

const ResponseItemEditor: React.FC<ResponseItemEditorProps> = ({ 
  format, 
  mode, 
  item, 
  onChange, 
  schema, 
  extraActions,
  onAutoCreateTransformations,
}) => {
  const effectiveSchema = useMemo(() => {
    if (mode === "instance") return item.schema?.body || schema;
    return undefined; // when editing schema, validateAsSchema handles validation
  }, [mode, item.schema, schema]);

  // Helper function to auto-resolve transformations
  const autoResolveTransformations = useCallback(() => {
    if (!item.transformations && onAutoCreateTransformations) {
      onAutoCreateTransformations(item.id, item.code);
    }
  }, [item.id, item.code, item.transformations, onAutoCreateTransformations]);

  // Auto-resolve transformations when component mounts or item changes
  React.useEffect(() => {
    autoResolveTransformations();
  }, [autoResolveTransformations]);



  if (mode === "schema") {
    const value = item.schema?.body || (format === "json" ? "{\n  \"type\": \"object\"\n}" : "<schema xmlns=\"http://www.w3.org/2001/XMLSchema\"></schema>");

    return (
      <>
        <BodyContent
          format={format}
          value={value}
          onChange={(v) => {
            console.log('[ResponseItemEditor] onChange called with:', v);
            console.log('[ResponseItemEditor] Previous value was:', value);
            onChange(v);
          }}
          placeholder={format === "json" ? "{\n  \"type\": \"object\"\n}" : "<schema xmlns=\"http://www.w3.org/2001/XMLSchema\">...</schema>"}
          validateAsSchema
          extraActions={extraActions}
        />

      </>
    );
  }

  // instance mode
  return (
    <BodyContent
      format={format}
      value=""
      onChange={onChange}
      placeholder={format === "json" ? "{\n  \"message\": \"ok\"\n}" : "<response/>"}
      schema={effectiveSchema}
    />
  );
};

export default ResponseItemEditor;
export type { ResponseItem };
