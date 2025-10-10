"use client";

import React, { useCallback, useMemo, useState, useEffect } from "react";
import { X, ChevronDown, ChevronRight, Plus, MoreHorizontal, Copy, Trash2 } from "lucide-react";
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
  responses: ResponseItem[];
  onChange: (list: ResponseItem[]) => void;
  defaultId?: string; // non-removable id
  idOptions?: string[];
  enforceUniqueIds?: boolean;
  // Optional schema used to validate each response body instance (when mode === 'instance').
  schema?: string;
  // Edit mode: 'instance' edits body; 'schema' edits schema per item.
  mode?: "instance" | "schema";
  // Optional renderer for extra actions, given the response index and item
  renderExtraActions?: (idx: number, item: ResponseItem) => React.ReactNode;

  // For source responses: validate that code matches exactly one of the target response codes
  validateCodeAgainstTargets?: string[];
  // Read-only mode
  readOnly?: boolean;
}

const ResponsesList: React.FC<ResponsesListProps> = ({
  title = "Responses",
  format,
  responses,
  onChange,
  defaultId = "default",
  idOptions,
  enforceUniqueIds = true,
  schema,
  mode = "instance",
  renderExtraActions,

  validateCodeAgainstTargets,
  readOnly = false,
}) => {
  console.log('📊 ResponsesList RENDER - responses:', responses);
  console.log('📊 ResponsesList RENDER - responses count:', responses.length);

  
  // Track collapsed state by response id for stability across reorders
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({});
  // Track which response menu is open
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const keyFor = (idx: number) => responses[idx]?.id ?? String(idx);

  const usedIds = useMemo(() => new Set(responses.map((r) => r.id)), [responses]);

  // Wrapper function to log onChange calls
  const loggedOnChange = useCallback((newResponses: ResponseItem[]) => {
    console.log('📤 ONCHANGE CALLED');
    console.log('Previous responses:', responses);
    console.log('New responses:', newResponses);
    console.log('Previous count:', responses.length);
    console.log('New count:', newResponses.length);
    
    // Log detailed changes
    newResponses.forEach((resp, idx) => {
      const oldResp = responses[idx];
      if (oldResp) {
        if (oldResp.schema?.body !== resp.schema?.body) {
          console.log(`📝 Response ${idx} (${resp.id}) schema changed:`);
          console.log('  Old schema:', oldResp.schema?.body);
          console.log('  New schema:', resp.schema?.body);
          console.log('  Old schema type:', oldResp.schema?.type);
          console.log('  New schema type:', resp.schema?.type);
        }

      } else {
        console.log(`📝 New response ${idx} (${resp.id}) added:`, resp);
      }
    });
    
    console.log('📤 Calling parent onChange with new responses');
    onChange(newResponses);
    console.log('📤 Parent onChange completed');
  }, [onChange, responses]);

  const computeAvailableIds = useCallback(
    (currentIdx: number) => {
      if (!idOptions) return [] as string[];
      if (!enforceUniqueIds) return idOptions;
      return idOptions.filter((id) => {
        const selectedElsewhere = responses.some((r, i) => i !== currentIdx && r.id === id);
        return !selectedElsewhere || responses[currentIdx]?.id === id; // allow current selection
      });
    },
    [idOptions, enforceUniqueIds, responses]
  );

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

  const addResponse = useCallback(() => {
    // Always generate proper UUID for ID, set appropriate defaults for code and status
    const newId = crypto.randomUUID();
    const defaultCode = validateCodeAgainstTargets ? "" : (format === "json" ? "200" : "ok");
    const defaultStatus = validateCodeAgainstTargets ? "" : (format === "json" ? "200" : "200");
    
    const newItem: ResponseItem = {
      id: newId,        // ✅ Always UUID
      code: defaultCode, // ✅ Default code (e.g., "200")
      status: defaultStatus, // ✅ Default status (e.g., "200")
      schema: defaultSchema(),
      template: undefined
    };
    
    const next = [newItem, ...responses];
    loggedOnChange(next);
    // Open by id (stable key)
    setOpenMap((prev) => ({ ...prev, [newItem.id]: true }));
  }, [responses, loggedOnChange, format, defaultSchema, validateCodeAgainstTargets]);

  const updateId = useCallback(
    (idx: number, id: string) => {
      const prevId = responses[idx]?.id;
      const next = responses.slice();
      next[idx] = { ...next[idx], id };
      loggedOnChange(next);
      // Preserve open state when id changes
      setOpenMap((prev) => {
        const copy = { ...prev } as Record<string, boolean>;
        if (prevId && prevId !== id && prev[prevId]) {
          delete copy[prevId];
          copy[id] = true;
        }
        return copy;
      });
    },
    [responses, loggedOnChange]
  );

  const updateStatus = useCallback(
    (idx: number, status: string) => {
      const next = responses.slice();
      next[idx] = { ...next[idx], status };
      loggedOnChange(next);
    },
    [responses, loggedOnChange]
  );

  const updateSchemaField = useCallback(
    (idx: number, sc: string) => {
      console.log('[ResponsesList] updateSchemaField called with idx:', idx, 'schema:', sc);
      console.log('[ResponsesList] Current responses:', responses);
      console.log('[ResponsesList] Response to update:', responses[idx]);
      console.log('[ResponsesList] Current schema of response:', responses[idx]?.schema);
      
      const next = responses.slice();
      const currentSchema = next[idx]?.schema;
      const schemaType = format === "json" ? "JSON" : "XML";
      
      console.log('[ResponsesList] Creating new schema object:', { type: schemaType, body: sc });
      
      next[idx] = { 
        ...next[idx], 
        schema: {
          type: schemaType,
          body: sc
        }
      };
      
      console.log('[ResponsesList] Updated response:', next[idx]);
      console.log('[ResponsesList] New schema in updated response:', next[idx]?.schema);
      console.log('[ResponsesList] Calling loggedOnChange with:', next);
      
      loggedOnChange(next);
      
      console.log('[ResponsesList] updateSchemaField completed');
    },
    [responses, loggedOnChange, format]
  );







  const remove = useCallback(
    (idx: number) => {
      console.log('🗑️ DELETE OPERATION STARTED');
      console.log('Delete index:', idx);
      console.log('Current responses before delete:', responses);
      console.log('Total responses before delete:', responses.length);
      
      const r = responses[idx];
      if (!r) {
        console.log('❌ DELETE FAILED: No response found at index', idx);
        return;
      }
      
      console.log('Deleting response:', r);
      
      // Remove the defaultId restriction since we no longer auto-add defaults
      const next = responses.slice();
      next.splice(idx, 1);
      
      console.log('Responses after delete operation:', next);
      console.log('Total responses after delete:', next.length);
      
      loggedOnChange(next);
      
      console.log('🗑️ loggedOnChange called with updated responses');
      
      setOpenMap((prev) => {
        const copy = { ...prev };
        delete copy[r.id];
        console.log('Updated openMap after delete:', copy);
        return copy;
      });
      
      console.log('🗑️ DELETE OPERATION COMPLETED');
    },
    [responses, loggedOnChange]
  );

  const duplicate = useCallback(
    (idx: number) => {
      console.log('📋 DUPLICATE OPERATION STARTED');
      console.log('Duplicate index:', idx);
      console.log('Current responses before duplicate:', responses);
      console.log('Total responses before duplicate:', responses.length);
      console.log('Used IDs:', usedIds);
      
      const r = responses[idx];
      if (!r) {
        console.log('❌ DUPLICATE FAILED: No response found at index', idx);
        return;
      }
      
      console.log('Duplicating response:', r);
      
      // Generate a unique UUID for the duplicated response
      const newId = crypto.randomUUID();
      
      console.log('Generated new UUID for duplicate:', newId);
      
      // Create a copy with the schema, but without transformations (duplicates should start fresh)
      const duplicatedItem: ResponseItem = {
        id: newId,
        code: r.code,
        status: r.status,
        schema: r.schema ? { ...r.schema } : undefined, // Copy schema if it exists
        // Intentionally exclude transformations - duplicates should start fresh with no transformations
      };
      
      console.log('Created duplicated item:', duplicatedItem);
      
      const next = [...responses];
      next.splice(idx + 1, 0, duplicatedItem); // Insert after the original
      
      console.log('Responses after duplicate operation:', next);
      console.log('Total responses after duplicate:', next.length);
      
      loggedOnChange(next);
      
      console.log('📋 loggedOnChange called with updated responses');
      
      // Open the duplicated item
      setOpenMap((prev) => {
        const newOpenMap = { ...prev, [newId]: true };
        console.log('Updated openMap after duplicate:', newOpenMap);
        return newOpenMap;
      });
      setOpenMenuId(null); // Close menu after action
      
      console.log('📋 DUPLICATE OPERATION COMPLETED');
    },
    [responses, loggedOnChange, usedIds]
  );

  const toggleOpen = useCallback((idx: number) => {
    const k = keyFor(idx);
    setOpenMap((prev) => ({ ...prev, [k]: !prev[k] }));
  }, [responses]);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (openMenuId) {
        const target = event.target as Element;
        // Check if click is outside the menu container
        if (!target.closest('[data-menu-container]')) {
          setOpenMenuId(null);
        }
      }
    };

    if (openMenuId) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [openMenuId]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="font-medium text-gray-900">{title}</div>
        {!readOnly && (
          <button
            type="button"
            className="px-2 py-1 text-sm bg-gray-200 rounded hover:bg-gray-300 inline-flex items-center gap-1"
            onClick={addResponse}
            title="Add response"
          >
            <Plus className="w-4 h-4" /> Add
          </button>
        )}
      </div>
      {responses.length === 0 && (
        <div className="text-sm text-gray-500">No responses yet.</div>
      )}
      <div className="space-y-3">
        {responses.map((r, idx) => {
          const isOpen = !!openMap[r.id];
          const availableIds = computeAvailableIds(idx);
          // Validate status
          const statusValue = r.status || '';
          const statusValid = isValidStatus(statusValue);
          
          // Validate code against target responses if validateCodeAgainstTargets is provided
          // Special rule: "*" in target responses does NOT make "*" valid for source responses
          const codeValid = validateCodeAgainstTargets ? 
            (r.code !== "*" && validateCodeAgainstTargets.includes(r.code)) : 
            true;
          
          return (
            <div key={`${r.id}-${idx}`} className="border rounded">
              {/* Header row */}
              <div className="p-2 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => toggleOpen(idx)}
                  className="p-1 rounded hover:bg-gray-100 flex-shrink-0"
                  aria-label={isOpen ? "Collapse" : "Expand"}
                >
                  {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                </button>

                {/* DEBUG: Print the code value for this response */}
                <div className="flex items-center gap-2 flex-1">
                  <label className="text-sm text-gray-700 whitespace-nowrap">
                    {validateCodeAgainstTargets ? "From Code" : "Code"}
                  </label>
                  <input
                    className="border rounded px-2 py-1 text-sm text-gray-900 flex-1 min-w-0"
                    value={r.code || ""}
                    onChange={(e) => {
                      // DEBUG: Print new code value on change
                      console.log('Code changed for idx', idx, ':', e.target.value);
                      const next = responses.slice();
                      next[idx] = { ...next[idx], code: e.target.value };
                      loggedOnChange(next);
                    }}
                    placeholder={validateCodeAgainstTargets ? "Enter Response Code of any Target Response" : "Response code"}
                    disabled={readOnly}
                  />
                </div>

                {/* Status Section */}
                <div className="flex items-center gap-2">
                  <label className="text-sm text-gray-700 whitespace-nowrap">Status</label>
                  <input
                    type="text"
                    className={`border rounded px-2 py-1 text-sm w-24 ${statusValid ? '' : 'border-red-500'}`}
                    value={statusValue}
                    onChange={(e) => updateStatus(idx, e.target.value)}
                    placeholder="e.g. 200, 00, *, 2XX"
                    disabled={readOnly}
                  />
                </div>

                {/* Menu Button */}
                {!readOnly && (
                  <div className="relative flex-shrink-0" data-menu-container>
                    <button
                      type="button"
                      className="p-1 text-gray-600 rounded hover:bg-gray-100"
                      onClick={() => setOpenMenuId(openMenuId === r.id ? null : r.id)}
                      title="More options"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                    
                    {/* Dropdown Menu */}
                    {openMenuId === r.id && (
                      <div className="absolute right-0 top-8 bg-white border border-gray-200 rounded shadow-lg z-10 min-w-32">
                        <button
                          type="button"
                          className="w-full px-3 py-2 text-left text-sm hover:bg-gray-50 flex items-center gap-2"
                          onClick={() => {
                            console.log('🔄 DUPLICATE BUTTON CLICKED for index:', idx);
                            console.log('Response to duplicate:', responses[idx]);
                            duplicate(idx);
                            setOpenMenuId(null);
                          }}
                        >
                          <Copy className="w-3 h-3" />
                          Duplicate
                        </button>

                        <button
                          type="button"
                          className="w-full px-3 py-2 text-left text-sm hover:bg-gray-50 text-red-600 flex items-center gap-2"
                          onClick={() => {
                            console.log('🗑️ DELETE BUTTON CLICKED for index:', idx);
                            console.log('Response to delete:', responses[idx]);
                            remove(idx);
                            setOpenMenuId(null);
                          }}
                        >
                          <Trash2 className="w-3 h-3" />
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Validation Messages Row */}
              {((validateCodeAgainstTargets && !codeValid) || !statusValid) && (
                <div className="px-2 pb-2 flex flex-wrap gap-4">
                  {validateCodeAgainstTargets && !codeValid && (
                    <span className="text-xs text-red-500">
                      Must exactly match a target response code (excludes "*")
                    </span>
                  )}
                  {!statusValid && (
                    <span className="text-xs text-red-500">Invalid status code</span>
                  )}
                </div>
              )}

              {isOpen && (
                <div className="p-2 border-t">
                  <ResponseItemEditor
                    format={format}
                    mode={mode}
                    item={r}
                    onChange={(content: string) => updateSchemaField(idx, content)}
                    schema={schema}
                    extraActions={renderExtraActions ? renderExtraActions(idx, r) : undefined}

                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ResponsesList;
