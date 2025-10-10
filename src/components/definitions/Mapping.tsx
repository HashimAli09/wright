"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { MoreVertical, Code, CheckSquare, Square } from "lucide-react";
import { Transformations, Mapping, RequestItem as Request, ResponseItem } from "../../domain/Types";
// Removed RequestTypeToggle
import BodyContent, { BodyFormat } from "./BodyContent";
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
  const [isEditingTitle, setIsEditingTitle] = useState<boolean>(false);
  const [titleDraft, setTitleDraft] = useState<string>("");
  const measureRef = useRef<HTMLSpanElement | null>(null);
  const [titleInputWidth, setTitleInputWidth] = useState<number>(0);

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
          ? "bg-white dark:bg-gray-800 border-x border-t border-gray-200 dark:border-[rgb(52_52_52)] text-gray-900 dark:text-gray-100"
          : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
      }`}
      onClick={() => setTab(k)}
    >
      {label}
    </button>
  );

  const subTabBtn = (cur: SubTab, set: (t: SubTab) => void, k: SubTab, label: string) => (
    <button
      className={`px-2 py-1 text-xs border-b-2 ${cur === k ? "border-blue-600 dark:border-blue-400 text-gray-900 dark:text-gray-100" : "border-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:border-gray-300 dark:hover:border-gray-600"}`}
      onClick={() => set(k)}
      type="button"
    >
      {label}
    </button>
  );

  const sourceType = ((mapping?.source?.type as string) || "REST") as "SOAP" | "REST";
  const sourceFormat: BodyFormat = sourceType === "SOAP" ? "xml" : "json";
  const targetFormat: BodyFormat = "json";

  const schemaTypeToFormat = (t?: string | null): BodyFormat => (t === "XML" ? "xml" : "json");
  const formatToSchemaType = (f: BodyFormat): "JSON" | "XML" => (f === "xml" ? "XML" : "JSON");
  // Ensure a default title for new mappings
  useEffect(() => {
    if (!mapping) return;
    const cur = ((mapping.title as string) || "").trim();
    if (!cur) {
      onUpdate({ title: "New Mapping" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const commitTitleEdit = () => {
    const next = (titleDraft || "").trim() || "New Mapping";
    onUpdate({ title: next });
    setIsEditingTitle(false);
  };

  // Auto-size title input width based on content
  useEffect(() => {
    if (!isEditingTitle) return;
    if (measureRef.current) {
      const width = measureRef.current.offsetWidth + 4; // small padding buffer
      setTitleInputWidth(width);
    }
  }, [titleDraft, isEditingTitle]);

  // Helper to get request definition
  const getRequestDefinition = (section: 'source' | 'target'): Request => {
    const sectionObj: any = section === 'source' ? (mapping as any)?.source : ((mapping as any)?.targets?.[0] || {});
    const req = sectionObj?.request;
    return {
      ...req, // Preserve all existing fields including id, transformations, etc.
      schema: req?.schema,

    };
  };

  // Helper to update request definition
  const updateRequestDefinition = (section: 'source' | 'target', update: Partial<Request>) => {
    const path = section === 'source' ? ['source', 'request'] : ['targets', '0', 'request'];
    onUpdateNested(path as any, {
      ...getRequestDefinition(section),
      ...update
    });
  };

  // Single response per source/target
  const getResponseDefinition = (section: 'source' | 'target'): ResponseItem | null => {
    const sectionObj: any = section === 'source' ? ((mapping as any)?.source || {}) : (((mapping as any)?.targets?.[0]) || {});
    const direct: ResponseItem | undefined = sectionObj?.response as ResponseItem | undefined;
    if (direct) return direct;
    // Backward-compat: if legacy responses array exists, use the first one
    const legacyArr: any[] | undefined = Array.isArray(sectionObj?.responses) ? sectionObj.responses : undefined;
    if (legacyArr && legacyArr.length > 0) {
      const first = legacyArr[0] || {};
      return {
        id: typeof first.id === 'string' && first.id ? first.id : crypto.randomUUID(),
        status: typeof first.status === 'string' ? first.status : undefined,
        schema: first?.schema?.type ? first.schema : undefined,
        transformations: first?.transformations,
      } as ResponseItem;
    }
    return null;
  };

  const updateResponseDefinition = (section: 'source' | 'target', update: Partial<ResponseItem>) => {
    const current = getResponseDefinition(section);
    const next: ResponseItem = {
      id: current?.id || crypto.randomUUID(),
      status: current?.status || (section === 'target' ? '200' : ''),
      schema: current?.schema,
      transformations: current?.transformations,
      ...update,
    } as ResponseItem;
    const path = section === 'source' ? ['source', 'response'] : ['targets', '0', 'response'];
    onUpdateNested(path as any, next);
  };

  // State for response-transformations (target.response -> source.response)
  const [srcRespTransformOpen, setSrcRespTransformOpen] = useState<boolean>(false);

  const openSrcResponseTransformations = () => {
    const targetResp = getResponseDefinition('target');
    if (!targetResp || !targetResp.schema?.body || targetResp.schema.body.trim() === '{}' ) {
      alert('Target response has an empty or invalid schema. Please define it before setting up transformations.');
      return;
    }
    setSrcRespTransformOpen(true);
  };

  const currentSrcRespTransformations: Transformations | null = useMemo(() => {
    const srcResp = getResponseDefinition('source');
    const tgtResp = getResponseDefinition('target');
    if (!srcResp || !tgtResp) return null;
    if (!srcResp.transformations) {
      const defaultTransformations: Transformations = {
        inputId: srcResp.id,
        outputId: tgtResp.id,
        rules: [],
      };
      // Auto-save so dialog has them
      setTimeout(() => {
        updateResponseDefinition('source', { transformations: defaultTransformations });
      }, 0);
      return defaultTransformations;
    }
    return srcResp.transformations || null;
  }, [mapping]);

  const handleSaveSrcRespTransformations = (val: Transformations) => {
    updateResponseDefinition('source', { transformations: val });
    setSrcRespTransformOpen(false);
  };

  const openTransformations = () => {
    setTgtTransformOpen(true);
  };

  const currentTransformations: Transformations | null = (mapping as any)?.targets?.[0]?.request?.transformations || null;

  const handleSaveTransformations = (val: Transformations) => {
    onUpdateNested(["targets", "0", "request", "transformations"], val);
    setTgtTransformOpen(false);
  };

  const currentTitle = (((mapping?.title as string) || "").trim()) || "New Mapping";
  // Tooltip for input chips
  const [inputsHoverText, setInputsHoverText] = useState<string>("");
  const [inputsHoverVisible, setInputsHoverVisible] = useState<boolean>(false);
  // Simple field options generator for JSON Schema bodies used in inline preview transform inputs
  const getJsonSchemaFieldOptions = (schemaText?: string | null): string[] => {
    if (!schemaText) return [];
    try {
      const obj = JSON.parse(schemaText);
      const fields: string[] = [];
      const visit = (node: any, prefix: string = "$") => {
        if (!node || typeof node !== "object") return;
        if (node.type === "object" && node.properties && typeof node.properties === "object") {
          Object.keys(node.properties).forEach((key) => {
            const path = prefix === "$" ? `$.${key}` : `${prefix}.${key}`;
            const prop = node.properties[key];
            fields.push(path);
            visit(prop, path);
          });
        } else if (node.type === "array" && node.items) {
          // Only include the array field (already added by parent). Do not descend into items for top-level options.
          // Optionally, could add `${prefix}[*]` variants later if needed.
        }
      };
      visit(obj);
      return fields;
    } catch {
      return [];
    }
  };

  // XML/XSD field options for path suggestions
  const getXmlSchemaFieldOptions = (xsdText?: string | null): string[] => {
    if (!xsdText) return [];
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(xsdText, "application/xml");
      if (doc.getElementsByTagName("parsererror").length > 0) return [];
      const getAttr = (el: Element, name: string) => el.getAttribute(name) || el.getAttributeNS("", name);
      const localName = (s?: string | null) => (s || "").split(":").pop() || "";
      const schemaEl = doc.getElementsByTagName("schema")[0] || doc.documentElement;
      const firstEl = schemaEl.querySelector("element, xs\\:element") as Element | null;
      const paths: string[] = [];
      const visit = (el: Element, base: string) => {
        const tag = (el.localName || localName(el.tagName)).toLowerCase();
        if (tag === "element") {
          const nm = getAttr(el, "name") || localName(getAttr(el, "ref")) || "element";
          const cur = base ? `${base}/${nm}` : `/${nm}`;
          paths.push(cur);
          base = cur;
        }
        Array.from(el.children || []).forEach((c) => {
          const ct = (c.localName || localName(c.tagName)).toLowerCase();
          if (["element", "complextype", "sequence", "all", "choice"].includes(ct)) visit(c as Element, base);
        });
      };
      if (firstEl) visit(firstEl, "");
      return Array.from(new Set(paths));
    } catch {
      return [];
    }
  };


  // Display title exactly as-is without character masking
  const renderPrettyTitle = (title: string, textColorClass: string = "text-gray-900 dark:text-gray-100") => {
    const text = (title || "mapping");
    return (
      <div className={`text-lg font-semibold ${textColorClass}`}>{text}</div>
    );
  };

  return (
    <div className="w-full text-gray-900 dark:text-gray-100 flex flex-col min-h-full">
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
          
          {/* Title (double-click to edit) */}
          <div className="group flex items-center gap-2 relative" title="Double-click to edit title" onDoubleClick={() => {
            setTitleDraft(currentTitle);
            setIsEditingTitle(true);
          }}>
            {isEditingTitle ? (
              <input
                className={`text-lg font-semibold bg-transparent outline-none border-none focus:outline-none focus:ring-0 p-0 m-0 ${mapping?.enabled === false ? 'text-gray-500 dark:text-gray-400' : 'text-gray-900 dark:text-gray-100'}`}
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={commitTitleEdit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTitleEdit();
                  if (e.key === 'Escape') setIsEditingTitle(false);
                }}
                style={{ width: `${Math.max(titleInputWidth, 8)}px` }}
                autoFocus
              />
            ) : (
              renderPrettyTitle(currentTitle, mapping?.enabled === false ? 'text-gray-500 dark:text-gray-400' : 'text-gray-900 dark:text-gray-100')
            )}
            {/* hidden measurer for input width */}
            {isEditingTitle && (
              <span
                ref={measureRef}
                className="text-lg font-semibold absolute -z-50 opacity-0 whitespace-pre"
              >
                {titleDraft || " "}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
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

      {/* Row 2: Full width content */}
      <div className="flex-1">
        {/* Tabs row */}
        <div className="border-b border-gray-200 dark:border-[rgb(52_52_52)] mb-4 flex gap-1">
          {tabBtn("docs", "Documentation")}
          {tabBtn("mapping", "Mapping")}
        </div>
        
        {/* Tab content */}
        <div className="flex-1">
          {tab === "docs" && (
            <div className="h-full">
              <textarea
                className="w-full h-full text-gray-600 bg-transparent border-none outline-none placeholder:text-gray-400 focus:outline-none resize-none text-base leading-relaxed"
                value={mapping?.description || ""}
                onChange={(e) => onUpdate({ description: e.target.value })}
                placeholder="Make things easier for your teammates with a complete mapping description."
              />
            </div>
          )}

          {tab === "mapping" && (
            <div className="space-y-3 flex-1 flex flex-col">
        <div className="grid grid-cols-2 gap-6 flex-1 min-h-0">
            {/* Source section */}
            <div className="flex flex-col min-h-0">
              <div className="flex items-center justify-between mb-2">
                <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">Source</div>
                <div className="flex items-stretch flex-1 ml-2">
                  <div className="shrink-0 w-[84px]">
                    <HttpMethodSelect
                      value={(mapping?.source?.method as string) || ""}
                      onChange={(v) => onUpdateNested(["source", "request", "method"], v)}
                      className="rounded-l rounded-r-none h-9 text-sm font-mono"
                    />
                  </div>
                  <div className="self-stretch w-px bg-gray-200 dark:bg-[rgb(52_52_52)]" />
                  <input
                    className="flex-1 min-w-0 border border-gray-300 dark:border-gray-600 rounded-r rounded-l-none border-l-0 px-2 h-9 text-sm font-mono text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 bg-white dark:bg-gray-800"
                    value={(mapping?.source?.path as string) || ""}
                    onChange={(e) => onUpdateNested(["source", "path"], e.target.value)}
                    placeholder={sourceType === "SOAP" ? "https://service/soap-endpoint" : "/api/resource"}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 items-end gap-x-3 gap-y-2" />

              {/* Source tabs */}
              <div className="mt-3 flex-1 flex flex-col min-h-0">
                <div className="mb-2 flex gap-3 text-xs">
                  {subTabBtn(srcSubTab, setSrcSubTab, "request", "Request")}
                  {subTabBtn(srcSubTab, setSrcSubTab, "responses", "Response")}
                </div>
                <div className="flex-1 min-h-0">
                  {srcSubTab === "request" ? (
                    <>
                      <BodyContent
                        format={schemaTypeToFormat(getRequestDefinition('source').schema?.type as any)}
                        value={getRequestDefinition('source').schema?.body || (sourceFormat === "json" ? "{}" : "<request/>")}
                        onChange={(v) => updateRequestDefinition('source', { 
                          schema: { 
                            type: formatToSchemaType(schemaTypeToFormat(getRequestDefinition('source').schema?.type as any)), 
                            body: v 
                          } 
                        })}
                        placeholder={sourceFormat === "json" ? "{\n  \"field\": \"value\"\n}" : "<Envelope>...</Envelope>"}
                        validateAsSchema
                        onSchemaTypeChange={(next) => {
                          const current = getRequestDefinition('source').schema || { type: formatToSchemaType(sourceFormat), body: '' };
                          updateRequestDefinition('source', { schema: { ...current, type: formatToSchemaType(next) } });
                        }}
                        extraActions={null}
                      />
                    </>
                  ) : (
                    <div className="flex flex-col gap-3 h-full">
                      <BodyContent
                        format={schemaTypeToFormat(getResponseDefinition('source')?.schema?.type as any)}
                        value={getResponseDefinition('source')?.schema?.body || (sourceFormat === 'json' ? '{}' : '<response/>')}
                        onChange={(v) => updateResponseDefinition('source', {
                          schema: {
                            type: formatToSchemaType(schemaTypeToFormat(getResponseDefinition('source')?.schema?.type as any)),
                            body: v,
                          }
                        })}
                        placeholder={sourceFormat === 'json' ? "{\n  \"message\": \"ok\"\n}" : '<response/>'}
                        validateAsSchema
                        onSchemaTypeChange={(next) => {
                          const cur = getResponseDefinition('source')?.schema || { type: formatToSchemaType(sourceFormat), body: '' };
                          updateResponseDefinition('source', { schema: { ...cur, type: formatToSchemaType(next) } });
                        }}
                        leftActions={
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              className="border border-gray-200 dark:border-[rgb(52_52_52)] rounded px-1.5 py-1 text-sm w-12 text-center bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                              value={(getResponseDefinition('source')?.status || '') as string}
                              onChange={(e) => updateResponseDefinition('source', { status: e.target.value })}
                              placeholder="200"
                            />
                          </div>
                        }
                        allowTransformInputs
                        transformSourceOptions={
                          (schemaTypeToFormat(getResponseDefinition('target')?.schema?.type as any) === 'json')
                            ? getJsonSchemaFieldOptions(getResponseDefinition('target')?.schema?.body || null)
                            : getXmlSchemaFieldOptions(getResponseDefinition('target')?.schema?.body || null)
                        }
                        extraActions={
                          <div className="flex items-center gap-2">
                            {(() => {
                              // Source Response editor takes input from target.response
                              const labels: string[] = ["tar.res"];
                              return (
                                <div
                                  className="text-xs text-gray-700 dark:text-gray-300 px-2 py-1 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800"
                                  onMouseEnter={() => { setInputsHoverText(labels.join("\n")); setInputsHoverVisible(true); }}
                                  onMouseLeave={() => setInputsHoverVisible(false)}
                                >
                                  inputs: [{labels.length}]
                                </div>
                              );
                            })()}
                            <button
                              type="button"
                              className="p-1.5 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                              onClick={openSrcResponseTransformations}
                              title="Transformations"
                            >
                              <Code className="w-4 h-4" />
                            </button>
                          </div>
                        }
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Target section */}
            <div className="pl-6 border-l border-gray-200 dark:border-[rgb(52_52_52)] flex flex-col min-h-0">
              <div className="flex items-center justify-between mb-2">
                <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">Target</div>
                <div className="flex items-stretch flex-1 ml-2">
                  <div className="shrink-0 w-[84px]">
                    <HttpMethodSelect
                      value={((mapping as any)?.targets?.[0]?.method as string) || ""}
                      onChange={(v) => onUpdateNested(["targets", "0", "request", "method"], v)}
                      className="rounded-l rounded-r-none h-9 text-sm font-mono"
                    />
                  </div>
                  <div className="self-stretch w-px bg-gray-200 dark:bg-[rgb(52_52_52)]" />
                  <input
                    className="flex-1 min-w-0 border border-gray-300 dark:border-gray-600 rounded-r rounded-l-none border-l-0 px-2 h-9 text-sm font-mono text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 bg-white dark:bg-gray-800"
                    value={((mapping as any)?.targets?.[0]?.path as string) || ""}
                    onChange={(e) => onUpdateNested(["targets", "0", "path"], e.target.value)}
                    placeholder="/api/resource"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 items-end gap-x-3 gap-y-1" />

              {/* Target tabs */}
              <div className="mt-3 flex-1 flex flex-col min-h-0">
                <div className="mb-2 flex gap-3 text-xs">
                  {subTabBtn(tgtSubTab, setTgtSubTab, "request", "Request")}
                  {subTabBtn(tgtSubTab, setTgtSubTab, "responses", "Response")}
                </div>
                <div className="flex-1 min-h-0">
                  {tgtSubTab === "request" ? (
                    <>
                      <BodyContent
                        format={schemaTypeToFormat(getRequestDefinition('target').schema?.type as any)}
                        value={getRequestDefinition('target').schema?.body || "{}"}
                        onChange={(v) => updateRequestDefinition('target', { 
                          schema: { 
                            type: formatToSchemaType(schemaTypeToFormat(getRequestDefinition('target').schema?.type as any)), 
                            body: v 
                          } 
                        })}
                        placeholder={`{\n  \"id\": 123\n}`}
                        validateAsSchema
                        allowTransformInputs
                        transformSourceOptions={
                          (schemaTypeToFormat(getRequestDefinition('source').schema?.type as any) === 'json')
                            ? getJsonSchemaFieldOptions(getRequestDefinition('source').schema?.body || null)
                            : getXmlSchemaFieldOptions(getRequestDefinition('source').schema?.body || null)
                        }
                        onSchemaTypeChange={(next) => {
                          const cur = getRequestDefinition('target').schema || { type: "JSON", body: '' };
                          updateRequestDefinition('target', { schema: { ...cur, type: formatToSchemaType(next) } });
                        }}
                        extraActions={
                          <div className="flex items-center gap-2">
                            {(() => {
                              // Target Request editor takes input from source.request
                              const labels: string[] = ["src.req"];
                              return (
                                <div
                                  className="text-xs text-gray-700 dark:text-gray-300 px-2 py-1 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800"
                                  onMouseEnter={() => { setInputsHoverText(labels.join("\n")); setInputsHoverVisible(true); }}
                                  onMouseLeave={() => setInputsHoverVisible(false)}
                                >
                                  inputs: [{labels.length}]
                                </div>
                              );
                            })()}
                            <button
                              type="button"
                              className="p-1.5 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                              onClick={openTransformations}
                              title="Transformations"
                            >
                              <Code className="w-4 h-4" />
                            </button>
                          </div>
                        }
                      />
                    </>
                  ) : (
                    <div className="flex flex-col gap-3 h-full">
                      <BodyContent
                        format={schemaTypeToFormat(getResponseDefinition('target')?.schema?.type as any)}
                        value={getResponseDefinition('target')?.schema?.body || '{}' }
                        onChange={(v) => updateResponseDefinition('target', {
                          schema: {
                            type: formatToSchemaType(schemaTypeToFormat(getResponseDefinition('target')?.schema?.type as any)),
                            body: v,
                          }
                        })}
                        placeholder={`{\n  \"result\": \"ok\"\n}`}
                        validateAsSchema
                        onSchemaTypeChange={(next) => {
                          const cur = getResponseDefinition('target')?.schema || { type: 'JSON', body: '' };
                          updateResponseDefinition('target', { schema: { ...cur, type: formatToSchemaType(next) } });
                        }}
                        leftActions={
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              className="border border-gray-200 dark:border-[rgb(52_52_52)] rounded px-1.5 py-1 text-sm w-12 text-center bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                              value={(getResponseDefinition('target')?.status || '') as string}
                              onChange={(e) => updateResponseDefinition('target', { status: e.target.value })}
                              placeholder="200"
                            />
                          </div>
                        }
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

          {/* Source Response Transformations Modal (Target -> Source) */}
          {srcRespTransformOpen && (
            <TransformationsDialog
              open={srcRespTransformOpen}
              value={currentSrcRespTransformations}
              onCancel={() => setSrcRespTransformOpen(false)}
              onSave={handleSaveSrcRespTransformations}
              sourceSchema={getResponseDefinition('target')?.schema?.body || null}
              targetSchema={getResponseDefinition('source')?.schema?.body || null}
              sourceFormat={targetFormat}
              targetFormat={sourceFormat}
            />
          )}
              </div>
            )}
        </div>
      </div>
      
      {/* Bottom-left tooltip for input chips */}
      <div 
        className={`fixed bottom-4 left-4 px-3 py-2 bg-gray-800 text-white text-sm rounded shadow-lg transition-opacity duration-200 pointer-events-none z-[99999] ${inputsHoverVisible ? 'opacity-100' : 'opacity-0'}`}
        style={{ maxWidth: '50vw', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}
      >
        {inputsHoverText}
      </div>
    </div>
  );
};

export default MappingEditor;
