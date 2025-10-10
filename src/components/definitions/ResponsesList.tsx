"use client";

import React, { useCallback, useMemo, useState, useEffect } from "react";
import { X, ChevronDown, ChevronRight, MoreHorizontal, Copy, Trash2 } from "lucide-react";
import BodyContent, { BodyFormat } from "./BodyContent";
import ResponseItemEditor from "./ResponseItemEditor";
import type { SchemaDefinition, ResponseItem } from "../../domain/Types";

// Accepts: 200, 404, 20X, 2XX, XXX, X, 00, * (case-insensitive)
function isValidStatus(val: string) {
  if (!val) return false;
  // Accept 3 digits (e.g., 200, 404)
  if (/^\d{3}$/.test(val)) return true;
  // Accept 2 digits (e.g., 00, 01, 99)
  if (/^\d{2}$/.test(val)) return true;
  // Accept single asterisk for "all"
  if (val === "*") return true;
  // Accept patterns like 2XX, 20X, XXX, X (case-insensitive)
  if (/^\d{2}[xX]$/.test(val)) return true;
  if (/^\d[xX]{2}$/.test(val)) return true;
  if (/^[xX]{3}$/.test(val)) return true;
  if (/^[xX]$/.test(val)) return true;
  return false;
}

interface ResponsesListProps {
  title?: string;
  format: BodyFormat;
  response: ResponseItem | null;
  onChange: (response: ResponseItem) => void;
  // Optional schema used to validate the response body instance (when mode === 'instance').
  schema?: string;
  // Edit mode: 'instance' edits body; 'schema' edits schema.
  mode?: "instance" | "schema";
  // Optional renderer for extra actions
  renderExtraActions?: React.ReactNode;
  // Read-only mode
  readOnly?: boolean;
}

const ResponsesList: React.FC<ResponsesListProps> = ({
  title = "Responses",
  format,
  response,
  onChange,
  schema,
  mode = "instance",
  renderExtraActions,
  readOnly = false,
}) => {
  console.log('📊 ResponsesList RENDER - response:', response);

  
  const [isOpen, setIsOpen] = useState<boolean>(true);
  const [openMenu, setOpenMenu] = useState<boolean>(false);

  // Wrapper function to log onChange calls
  const loggedOnChange = useCallback((newResponse: ResponseItem) => {
    console.log('📤 ONCHANGE CALLED');
    console.log('Previous response:', response);
    console.log('New response:', newResponse);
    console.log('📤 Calling parent onChange with new response');
    onChange(newResponse);
    console.log('📤 Parent onChange completed');
  }, [onChange, response]);

  const current = response ?? { id: crypto.randomUUID(), status: '', schema: undefined } as ResponseItem;

  const defaultSchema = useCallback((): SchemaDefinition => {
    if (format === "json") return {
      type: "JSON",
      body: "{\n  \"type\": \"object\"\n}"
    };
    return {
      type: "XML", 
      body: "<schema xmlns=\"http://www.w3.org/2001/XMLSchema\"></schema>"
    };
  }, [format]);

  const ensureResponse = useCallback(() => {
    const newItem: ResponseItem = {
      id: current.id || crypto.randomUUID(),
      status: current.status || (format === 'json' ? '200' : ''),
      schema: current.schema || defaultSchema(),
    };
    loggedOnChange(newItem);
  }, [current, defaultSchema, format, loggedOnChange]);

  const updateId = useCallback((id: string) => {
    const next = { ...current, id } as ResponseItem;
    loggedOnChange(next);
  }, [current, loggedOnChange]);

  const updateStatus = useCallback((status: string) => {
    const next = { ...current, status } as ResponseItem;
    loggedOnChange(next);
  }, [current, loggedOnChange]);

  const updateSchemaField = useCallback(
    (sc: string) => {
      console.log('[ResponsesList] updateSchemaField called with schema:', sc);
      console.log('[ResponsesList] Current response:', current);
      console.log('[ResponsesList] Current schema of response:', current?.schema);
      
      const next = { ...current } as ResponseItem;
      const schemaType = format === "json" ? "JSON" : "XML";
      
      console.log('[ResponsesList] Creating new schema object:', { type: schemaType, body: sc });
      
      next.schema = { type: schemaType, body: sc };
      
      console.log('[ResponsesList] Updated response:', next);
      console.log('[ResponsesList] New schema in updated response:', next?.schema);
      console.log('[ResponsesList] Calling loggedOnChange with:', next);
      
      loggedOnChange(next);
      
      console.log('[ResponsesList] updateSchemaField completed');
    },
    [current, loggedOnChange, format]
  );







  const clearResponse = useCallback(() => {
    const next = { id: crypto.randomUUID(), status: '', schema: undefined } as ResponseItem;
    loggedOnChange(next);
  }, [loggedOnChange]);

  const duplicate = useCallback(() => {
    const newId = crypto.randomUUID();
    const duplicatedItem: ResponseItem = { ...(current as ResponseItem), id: newId };
    loggedOnChange(duplicatedItem);
    setOpenMenu(false);
  }, [current, loggedOnChange]);

  const toggleOpen = useCallback(() => setIsOpen((o) => !o), []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (openMenu) {
        const target = event.target as Element;
        if (!target.closest('[data-menu-container]')) {
          setOpenMenu(false);
        }
      }
    };
    if (openMenu) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [openMenu]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="font-medium text-gray-900">{title}</div>
      </div>
      <div className="border rounded">
        <div className="p-2 flex items-center gap-3">
          <button
            type="button"
            onClick={toggleOpen}
            className="p-1 rounded hover:bg-gray-100 flex-shrink-0"
            aria-label={isOpen ? "Collapse" : "Expand"}
          >
            {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-700 whitespace-nowrap">Status</label>
            <input
              type="text"
              className={`border rounded px-2 py-1 text-sm w-24`}
              value={current.status || ''}
              onChange={(e) => updateStatus(e.target.value)}
              placeholder="e.g. 200"
              disabled={readOnly}
            />
          </div>
          {!readOnly && (
            <div className="relative flex-shrink-0" data-menu-container>
              <button
                type="button"
                className="p-1 text-gray-600 rounded hover:bg-gray-100"
                onClick={() => setOpenMenu(!openMenu)}
                title="More options"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
              {openMenu && (
                <div className="absolute right-0 top-8 bg-white border border-gray-200 rounded shadow-lg z-10 min-w-32">
                  <button
                    type="button"
                    className="w-full px-3 py-2 text-left text-sm hover:bg-gray-50 flex items-center gap-2"
                    onClick={duplicate}
                  >
                    <Copy className="w-3 h-3" />
                    Duplicate
                  </button>
                  <button
                    type="button"
                    className="w-full px-3 py-2 text-left text-sm hover:bg-gray-50 text-red-600 flex items-center gap-2"
                    onClick={clearResponse}
                  >
                    <Trash2 className="w-3 h-3" />
                    Clear
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
        {isOpen && (
          <div className="p-2 border-t">
            <ResponseItemEditor
              format={format}
              mode={mode}
              item={current}
              onChange={(content: string) => updateSchemaField(content)}
              schema={schema}
              extraActions={renderExtraActions}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default ResponsesList;
