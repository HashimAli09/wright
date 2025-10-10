"use client";

import React, { useEffect, useMemo, useState } from "react";
import { MoreVertical, Code, Flag, CheckSquare, Square } from "lucide-react";
import { Transformations, Mapping, RequestItem as Request, ResponseItem, SchemaDefinition } from "../../domain/Types";
import RequestTypeToggle, { RequestType } from "./RequestTypeToggle";
import BodyContent, { BodyFormat } from "./BodyContent";
import ResponsesList from "./ResponsesList";
import TransformationsDialog from "../dialogs/TransformationsDialog";

import HttpMethodSelect from "./HttpMethodSelect";

interface MappingProps {
  mapping: Mapping;
  onUpdate: (patch: Partial<Mapping>) => void;
  onUpdateNested: (pathArr: string[], value: unknown) => void;
  onDelete: () => void;
}

type TabKey = "docs" | "mapping";

type SubTab = "request" | "responses";

const MappingEditor: React.FC<MappingProps> = ({
  mapping,
  onUpdate,
  onUpdateNested,
  onDelete,
}) => {
  const [tab, setTab] = useState<TabKey>("mapping");
  const [srcSubTab, setSrcSubTab] = useState<SubTab>("request");
  const [tgtSubTab, setTgtSubTab] = useState<SubTab>("request");
  const [tgtTransformOpen, setTgtTransformOpen] = useState(false);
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


  const tabBtn = (k: TabKey, label: string) => (
    <button
      className={`px-3 py-1.5 text-sm rounded-t border-b-0 ${
        tab === k
          ? "bg-white border-x border-t text-gray-900"
          : "text-gray-600 hover:text-gray-900"
      }`}
      onClick={() => setTab(k)}
    >
      {label}
    </button>
  );

  const subTabBtn = (cur: SubTab, set: (t: SubTab) => void, k: SubTab, label: string) => (
    <button
      className={`px-2 py-1 text-xs rounded-t ${cur === k ? "bg-white border-x border-t text-gray-900" : "text-gray-600 hover:text-gray-900"}`}
      onClick={() => set(k)}
      type="button"
    >
      {label}
    </button>
  );

  const sourceType: RequestType = (mapping?.source?.type as RequestType) || "REST";
  const sourceFormat: BodyFormat = sourceType === "SOAP" ? "xml" : "json";
  const targetFormat: BodyFormat = "json";

  // Helpers to derive action/endpoint names
  const getSoapAction = (raw: string) => {
    const action = (raw || "").split("/").pop() || "";
    return action.includes(":") ? action.split(":")[1] : action;
  };
  const pathToToken = (raw: string) => {
    let path = raw || "";
    try {
      if (/^https?:\/\//i.test(raw)) {
        const u = new URL(raw);
        path = u.pathname || "/";
      }
    } catch {}
    // strip query and leading/trailing slashes, collapse multiples
    path = (path.split("?")[0] || "").replace(/\/+/g, "/");
    path = path.replace(/^\/+|\/+$/g, "");
    const token = path.replace(/\s+/g, "_").split("/").join("_");
    return token;
  };

  const computeSourceEndpoint = (): string => {
    if (sourceType === "SOAP") {
      const rawSoap = ((mapping as any)?.source?.soapAction as string) || "";
      return getSoapAction(rawSoap);
    }
    const raw = (mapping?.source?.path as string) || "";
    return pathToToken(raw);
  };
  const computeTargetEndpoint = (): string => {
    const raw = (mapping?.target?.path as string) || "";
    return pathToToken(raw);
  };

  const computedTitle = useMemo(() => {
    const src = computeSourceEndpoint();
    const tgt = computeTargetEndpoint();
    const s = (src || "Source").trim().replace(/\s+/g, "_");
    const t = (tgt || "Target").trim().replace(/\s+/g, "_");
    return `${s}_To_${t}`;
  }, [mapping?.source?.path, (mapping as any)?.source?.soapAction, mapping?.target?.path, sourceType]);

  // Keep mapping.title auto-synced when paths change
  useEffect(() => {
    if (!mapping) return;
    const cur = (mapping.title as string) || "";
    const base = computedTitle;
    const re = new RegExp(`^${base}(?:_[0-9]+)?$`);
    if (!re.test(cur)) {
      onUpdate({ title: base });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [computedTitle]);

  // Helper to get request definition
  const getRequestDefinition = (section: 'source' | 'target'): Request => {
    const req = (mapping as any)?.[section]?.request;
    return {
      ...req, // Preserve all existing fields including id, transformations, etc.
      schema: req?.schema,

    };
  };

  // Helper to update request definition
  const updateRequestDefinition = (section: 'source' | 'target', update: Partial<Request>) => {
    onUpdateNested([section, 'request'], {
      ...getRequestDefinition(section),
      ...update
    });
  };

  const coerceResponses = (input: unknown, defFormat: BodyFormat): ResponseItem[] => {
    const arr = Array.isArray(input) ? (input as any[]) : [];
    const list: ResponseItem[] = arr.map((r: any, idx: number) => {
      // Generate proper UUID if ID is missing or invalid
      const id = typeof r?.id === "string" && r.id.trim() !== "" ? r.id : crypto.randomUUID();
      const code = typeof r?.code === "string" ? r.code : undefined;
      const status = typeof r?.status === "string" ? r.status : String(r?.status || "200");
      const schema = r?.schema?.type ? r.schema : null;
      // Preserve transformations if they exist
      const transformations = r?.transformations || undefined;
      return { id, code, status, schema, transformations } as ResponseItem;
    });
    return list;
  };

  const srcResponses: ResponseItem[] = useMemo(() => coerceResponses((mapping as any)?.source?.responses, sourceFormat), [mapping, sourceFormat]);
  const tgtResponses: ResponseItem[] = useMemo(() => coerceResponses((mapping as any)?.target?.responses, targetFormat), [mapping]);
  

  
  const targetResponseCodes = useMemo(() => tgtResponses.map(r => r.code), [tgtResponses]);

  // State for per-response response-transformations (target -> source)
  const [srcRespTransformOpen, setSrcRespTransformOpen] = useState<null | number>(null);

  // Helper to open dialog for a given source response index
  const openSrcResponseTransformations = (idx: number) => {
    const srcItem = srcResponses[idx];
    if (!srcItem) {
      console.warn('[Mapping] Source response item not found for index:', idx);
      return;
    }
    
    const srcCode = srcItem.code;
    
    // Check if there's a target response with matching code
    const targetItem = tgtResponses.find(r => r.code === srcCode);
    if (!targetItem) {
      alert(`No target response found with matching code '${srcCode}'. Please create a target response with code '${srcCode}' before setting up transformations.`);
      return;
    }
    
    // Check if the target response has a valid schema
    if (!targetItem.schema?.body || targetItem.schema.body.trim() === '{}') {
      alert(`Target response with code '${srcCode}' has an empty or invalid schema. Please define the schema before setting up transformations.`);
      return;
    }
    
    setSrcRespTransformOpen(idx);
  };

  const currentSrcRespTransformations: Transformations | null = useMemo(() => {
    const idx = srcRespTransformOpen;
    if (idx == null) return null;
    const list = (mapping as any)?.source?.responses as any[] | undefined;
    const item = Array.isArray(list) ? list[idx] : undefined;
    
    // If no transformations object exists, create one with auto-resolved IDs
    if (!item?.transformations) {
      const srcCode = item?.code;
      if (srcCode) {
        // Find target response with matching code
        const targetItem = tgtResponses.find(r => r.code === srcCode);
        if (targetItem) {
          // Create default transformations object with auto-resolved IDs
          const defaultTransformations: Transformations = {
            inputId: item.id, // Current source response ID
            outputId: targetItem.id, // Matching target response ID
            headerRules: [],
            bodyRules: []
          };
          
          // Auto-save the transformations to the source response
          setTimeout(() => {
            const updatedList = Array.isArray(list) ? [...list] : [];
            const updatedItem = { ...item, transformations: defaultTransformations };
            updatedList[idx] = updatedItem;
            onUpdateNested(["source", "responses"], updatedList);
          }, 0);
          
          // Return the default transformations immediately so the dialog has them
          return defaultTransformations;
        }
      }
    }
    
    return (item && item.transformations) || null;
  }, [mapping, srcRespTransformOpen, tgtResponses, onUpdateNested]);



  const handleSaveSrcRespTransformations = (val: Transformations) => {
    const idx = srcRespTransformOpen;
    if (idx == null) return;
    // Write back to source.responses[idx].transformations
    const list = Array.isArray((mapping as any)?.source?.responses) ? ([...(mapping as any).source.responses] as any[]) : [];
    while (list.length <= idx) {
      list.push({ 
        id: crypto.randomUUID(), 
        body: sourceFormat === 'json' ? '{}' : '<response/>' 
      });
    }
    const nextItem = { ...(list[idx] || {}), transformations: val };
    list[idx] = nextItem;
    onUpdateNested(["source", "responses"], list);
    setSrcRespTransformOpen(null);
  };

  const openTransformations = () => {
    setTgtTransformOpen(true);
  };

  const currentTransformations: Transformations | null = (mapping as any)?.target?.request?.transformations || null;

  const handleSaveTransformations = (val: Transformations) => {
    onUpdateNested(["target", "request", "transformations"], val);
    setTgtTransformOpen(false);
  };

  // Pretty display of title with underscores as spaces and grey "To"
  const renderPrettyTitle = (title: string, textColorClass: string = "text-gray-900") => {
    const parts = (title || "").split("_").filter(Boolean);
    if (parts.length === 0) return <span className={`text-lg font-semibold ${textColorClass}`}>mapping</span>;
    return (
      <div className={`text-lg font-semibold ${textColorClass}`}>
        {parts.map((p, i) => (
          <span key={`${p}-${i}`} className={p === "To" ? "text-gray-500" : undefined}>
            {p}
            {i < parts.length - 1 ? " " : ""}
          </span>
        ))}
      </div>
    );
  };

  return (
    <div className="w-full text-gray-900 flex flex-col min-h-full">
      {/* Title with auto ID and delete action */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          {/* Enable/Disable checkbox */}
          <button
            onClick={() => onUpdate({ enabled: !(mapping?.enabled !== false) })}
            className="p-1 rounded hover:bg-gray-100 transition-colors text-gray-600 hover:text-gray-900"
            title={mapping?.enabled !== false ? 'Disable mapping' : 'Enable mapping'}
          >
            {mapping?.enabled !== false ? (
              <CheckSquare className="w-4 h-4 text-green-600" />
            ) : (
              <Square className="w-4 h-4 text-gray-400" />
            )}
          </button>
          
          {/* Non-editable, auto-generated title */}
          <div className="group flex items-center gap-2">
            {renderPrettyTitle((mapping?.title as string) || computedTitle, mapping?.enabled === false ? 'text-gray-500' : 'text-gray-900')}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* Flag button */}
          <button
            onClick={() => onUpdate({ flagged: !(mapping?.flagged as boolean) })}
            className={`p-2 rounded hover:bg-gray-100 transition-colors ${
              mapping?.flagged ? 'text-orange-500 hover:text-orange-600' : 'text-gray-400 hover:text-gray-600'
            }`}
            title={mapping?.flagged ? 'Unflag mapping' : 'Flag mapping'}
          >
            <Flag className={`w-4 h-4 ${mapping?.flagged ? 'fill-current' : ''}`} />
          </button>
          
                    {/* Menu button */}
          <div className="relative">
            <button
              data-menu-button
              onClick={() => setMenuOpen(!menuOpen)}
              className="p-2 rounded hover:bg-gray-100 text-gray-600 hover:text-gray-900"
              title="More options"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {menuOpen && (
              <div data-menu className="absolute right-0 top-full mt-1 w-32 bg-white border rounded shadow-lg z-50">
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete();
                  }}
                  className="w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-red-50 hover:text-red-700"
                >
                  Delete
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b mb-3 flex gap-1">
        {tabBtn("docs", "Documentation")}
        {tabBtn("mapping", "Mapping")}
      </div>

      {/* Tab content */}
      {tab === "docs" && (
        <div className="space-y-2">
          <label className="block">
            <span className="text-gray-800">Description</span>
            <textarea
              className="mt-1 w-full border rounded px-2 py-1 min-h-24 text-gray-900 placeholder:text-gray-400"
              value={mapping?.description || ""}
              onChange={(e) => onUpdate({ description: e.target.value })}
            />
          </label>
        </div>
      )}

      {tab === "mapping" && (
        <div className="space-y-3 flex-1 flex flex-col">
          <div className="grid grid-cols-2 gap-6 flex-1 min-h-0">
            {/* Source section */}
            <div className="flex flex-col min-h-0">
              <div className="flex items-center justify-between mb-2">
                <div className="font-semibold text-gray-900">Source</div>
                <RequestTypeToggle
                  value={sourceType}
                  onChange={(v) => onUpdateNested(["source", "type"], v)}
                />
              </div>

              <div className="grid grid-cols-[auto,1fr] items-end gap-x-3 gap-y-2">
                <div>
                  <HttpMethodSelect
                    value={(mapping?.source?.method as string) || ""}
                    onChange={(v) => onUpdateNested(["source", "request", "method"], v)}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-gray-800 text-sm whitespace-nowrap">Path</div>
                  <input
                    className="flex-1 border rounded px-2 py-1 text-gray-900 placeholder:text-gray-400"
                    value={(mapping?.source?.path as string) || ""}
                    onChange={(e) => onUpdateNested(["source", "path"], e.target.value)}
                    placeholder={sourceType === "SOAP" ? "https://service/soap-endpoint" : "/api/resource"}
                  />
                </div>
                {sourceType === "SOAP" && (
                  <div className="col-start-2 flex items-center gap-2">
                    <div className="text-gray-800 text-sm whitespace-nowrap">Action</div>
                    <input
                      className="flex-1 border rounded px-2 py-1 text-gray-900 placeholder:text-gray-400"
                      value={((mapping as any)?.source?.soapAction as string) || ""}
                      onChange={(e) => onUpdateNested(["source", "soapAction"], e.target.value)}
                      placeholder="urn:SomeAction"
                    />
                  </div>
                )}
              </div>

              {/* Source tabs */}
              <div className="mt-3 flex-1 flex flex-col min-h-0">
                <div className="border-b mb-2 flex gap-1 text-xs">
                  {subTabBtn(srcSubTab, setSrcSubTab, "request", "Request")}
                  {subTabBtn(srcSubTab, setSrcSubTab, "responses", "Responses")}
                </div>
                <div className="flex-1 min-h-0">
                  {srcSubTab === "request" ? (
                    <>
                      <BodyContent
                        format={sourceFormat}
                        value={getRequestDefinition('source').schema?.body || (sourceFormat === "json" ? "{}" : "<request/>")}
                        onChange={(v) => updateRequestDefinition('source', { 
                          schema: { 
                            type: sourceFormat === "json" ? "JSON" : "XML", 
                            body: v 
                          } 
                        })}
                        placeholder={sourceFormat === "json" ? "{\n  \"field\": \"value\"\n}" : "<Envelope>...</Envelope>"}
                        validateAsSchema
                        extraActions={null}
                      />

                    </>
                  ) : (
                    <div className="flex flex-col gap-3 h-full">
                      {/* Source responses area: schemas only */}
                      <ResponsesList
                        title="Source Response Schemas (per ID)"
                        format={sourceFormat}
                        responses={srcResponses}
                        onChange={(list) => {
                          onUpdateNested(["source", "responses"], list);
                        }}
                        mode="schema"

                        // For source responses, we need to validate codes against target response codes
                        validateCodeAgainstTargets={targetResponseCodes}
                        renderExtraActions={(idx) => (
                          <button
                            type="button"
                            className="p-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded"
                            onClick={() => openSrcResponseTransformations(idx)}
                            title="Transformations"
                          >
                            <Code className="w-4 h-4" />
                          </button>
                        )}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Target section */}
            <div className="pl-6 border-l flex flex-col min-h-0">
              <div className="flex items-center justify-between mb-2">
                <div className="font-semibold text-gray-900">Target</div>
                <div className="text-xs text-gray-600">REST</div>
              </div>

              <div className="grid grid-cols-[auto,1fr] items-end gap-x-3 gap-y-1">
                <div>
                  <HttpMethodSelect
                    value={(mapping?.target?.method as string) || ""}
                    onChange={(v) => onUpdateNested(["target", "request", "method"], v)}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-gray-800 text-sm whitespace-nowrap">Path</div>
                  <input
                    className="flex-1 border rounded px-2 py-1 text-gray-900 placeholder:text-gray-400"
                    value={(mapping?.target?.path as string) || ""}
                    onChange={(e) => onUpdateNested(["target", "path"], e.target.value)}
                  />
                </div>
              </div>

              {/* Target tabs */}
              <div className="mt-3 flex-1 flex flex-col min-h-0">
                <div className="border-b mb-2 flex gap-1 text-xs">
                  {subTabBtn(tgtSubTab, setTgtSubTab, "request", "Request")}
                  {subTabBtn(tgtSubTab, setTgtSubTab, "responses", "Responses")}
                </div>
                <div className="flex-1 min-h-0">
                  {tgtSubTab === "request" ? (
                    <>
                      <BodyContent
                        format={targetFormat}
                        value={getRequestDefinition('target').schema?.body || "{}"}
                        onChange={(v) => updateRequestDefinition('target', { 
                          schema: { 
                            type: "JSON", 
                            body: v 
                          } 
                        })}
                        placeholder={`{\n  \"id\": 123\n}`}
                        validateAsSchema
                        extraActions={
                          <button
                            type="button"
                            className="p-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded"
                            onClick={openTransformations}
                            title="Transformations"
                          >
                            <Code className="w-4 h-4" />
                          </button>
                        }
                      />

                    </>
                  ) : (
                    <div className="flex flex-col gap-3 h-full">
                      {/* Target responses area: schemas only */}
                      <ResponsesList
                        title="Target Response Schemas (per ID)"
                        format={targetFormat}
                        responses={tgtResponses}
                        onChange={(list) => {
                          onUpdateNested(["target", "responses"], list);
                        }}
                        mode="schema"

                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Transformations Modal */}
          {tgtTransformOpen && (
            <TransformationsDialog
              open={tgtTransformOpen}
              value={currentTransformations}
              onCancel={() => setTgtTransformOpen(false)}
              onSave={handleSaveTransformations}
              sourceSchema={getRequestDefinition('source').schema?.body || null}
              targetSchema={getRequestDefinition('target').schema?.body || null}
              sourceFormat={sourceFormat}
              targetFormat={targetFormat}
            />
          )}

          {/* Source Responses Transformations Modal (Target -> Source) */}
          {srcRespTransformOpen != null && (
            <TransformationsDialog
              open={srcRespTransformOpen != null}
              value={currentSrcRespTransformations}
              onCancel={() => setSrcRespTransformOpen(null)}
              onSave={handleSaveSrcRespTransformations}
              // Input schema comes from the corresponding Target response schema for the same ID
              sourceSchema={(
                (() => {
                  const idx = srcRespTransformOpen as number;
                  const srcItem = srcResponses[idx];
                  if (!srcItem) {
                    console.warn('[Mapping] Source response item not found for index:', idx);
                    return null;
                  }
                  const srcCode = srcItem.code;
                  
                  // Find target response by CODE, not by ID
                  const targetItem = tgtResponses.find(r => r.code === srcCode);
                  if (!targetItem) {
                    return null;
                  }
                  
                  // Use schema body since schema is now an object
                  const schemaStr = targetItem.schema?.body;
                  if (!schemaStr || typeof schemaStr !== 'string') {
                    return null;
                  }
                  
                  const trimmedSchema = schemaStr.trim();
                  if (!trimmedSchema || trimmedSchema === '{}') {
                    return null;
                  }
                  
                  return trimmedSchema;
                })()
              )}
              targetSchema={srcResponses[srcRespTransformOpen]?.schema?.body || null}
              sourceFormat={targetFormat}
              targetFormat={sourceFormat}
            />
          )}
        </div>
      )}
    </div>
  );
};

export default MappingEditor;
