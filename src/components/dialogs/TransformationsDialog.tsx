"use client";

import React, { useEffect, useMemo, useState, useCallback } from "react";
import { Plus, X } from "lucide-react";
import TransformationRuleItemEditor, { type ListMapping } from "../definitions/TransformationRuleItem";
import mappingFunctions from "../../res/mapping-functions.yaml";
import { type Transformations, type TransformationRule } from "../../domain/Types";

interface TransformationsDialogProps {
  open: boolean;
  value?: Transformations | null;
  onCancel: () => void;
  onSave: (val: Transformations) => void;
  sourceSchema?: string | null;
  targetSchema?: string | null;
  sourceFormat?: "json" | "xml";
  targetFormat?: "json" | "xml";
}

// Helper to convert TransformationRule[] to editor state (with correct types)
const toEditorRule = (r: TransformationRule): TransformationRule => ({
  input: r.input || "",
  output: r.output ?? "",
  transform: r.transform ?? "$",
  // For editor state, listMappings must be TransformationRule[] (not ListMapping[])
  listMappings: Array.isArray(r.listMappings)
    ? r.listMappings.map((lm: any) => ({
        input: lm.input ?? lm.sourceField ?? "",
        output: lm.output ?? lm.targetField ?? "",
        transform: lm.transform ?? "$",
        listMappings: []
      }))
    : []
});

// When passing listMappings to TransformationRuleItemEditor, convert to ListMapping[]
const toListMappings = (arr?: TransformationRule[] | ListMapping[]): ListMapping[] => {
  if (!Array.isArray(arr)) return [];
  return arr.map((lm: any) => ({
    sourceField: lm.sourceField ?? lm.input ?? "",
    targetField: lm.targetField ?? lm.output ?? "",
    transform: lm.transform ?? "$"
  }));
};

const TransformationsDialog: React.FC<TransformationsDialogProps> = ({ open, value, onCancel, onSave, sourceSchema, targetSchema, sourceFormat = "xml", targetFormat = "json" }) => {
  const [rules, setRules] = useState<Array<TransformationRule>>([]);
  const [isFunctionsOpen, setIsFunctionsOpen] = useState<boolean>(false);
  
  const [rulesValidation, setRulesValidation] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (!open) return;
    const v = value || {};
    setRules(Array.isArray((v as any).rules)
      ? (v as any).rules.map(toEditorRule)
      : []
    );
    setRulesValidation({});
  }, [open, value]);

  const sourceFieldOptions = useMemo(() => {
    if (!open) return [] as string[];
    
    if (!sourceSchema || typeof sourceSchema !== 'string') {
      return [] as string[];
    }
    
    const text = sourceSchema.trim();
    if (!text || text === '{}') {
      return [] as string[];
    }

    try {
      if (sourceFormat === "json") {
        const obj = JSON.parse(text);
        const out: string[] = [];
        const isSchemaLike = (o: any) => typeof o === 'object' && (o.$schema || o.type || o.properties || o.items);

        if (isSchemaLike(obj)) {
          const walkSchema = (node: any, path: string) => {
            if (!node || typeof node !== "object") return;
            const type = Array.isArray(node.type) ? node.type[0] : node.type;
            if (type === "object" || node.properties) {
              const props = node.properties || {};
              Object.keys(props).forEach((k) => walkSchema(props[k], path + "." + k));
            } else if (type === "array" || node.items) {
              out.push(path);
              walkSchema(node.items, path + "[*]");
            } else {
              out.push(path);
            }
          };
          walkSchema(obj, "");
        } else {
          const walkInstance = (node: any, path: string) => {
            if (Array.isArray(node)) {
              if (path) out.push(path);
              if (node.length > 0) {
                walkInstance(node[0], path + "[*]");
              }
              return;
            }
            if (node && typeof node === 'object') {
              Object.keys(node).forEach((k) => {
                const next = path ? `${path}.${k}` : `.${k}`;
                walkInstance(node[k], next);
              });
            } else {
              if (path) out.push(path);
            }
          };
          walkInstance(obj, "");
        }
        return Array.from(new Set(out.filter(Boolean)));
      }
    } catch {}

    try {
      const parser = new (window as any).DOMParser();
      const doc = parser.parseFromString(text, "application/xml");
      const errs = doc.getElementsByTagName("parsererror");
      if (errs && errs.length > 0) {
        const tagNames = Array.from(new Set(Array.from(text.matchAll(/<([A-Za-z_][\w\-.:]*)/g)).map((m: RegExpMatchArray) => m[1].replace(/^.*:/, ""))));
        return tagNames.map((t) => `/${t}`);
      }
      const out: string[] = [];
      const local = (el: Element) => (el as any).localName || el.tagName.replace(/^.*:/, "");
      const root = doc.documentElement;
      if (!root) return [];

      if (local(root) === "schema") {
        const schemaEl: Element = root;
        const children = Array.from(schemaEl.children) as Element[];
        const topElements = children.filter((e) => local(e) === "element");

        const findGlobalComplexType = (name: string | null): Element | null => {
          if (!name) return null;
          const localName = name.includes(":") ? name.split(":").pop()! : name;
          for (const child of Array.from(schemaEl.children) as Element[]) {
            if (local(child) === "complexType" && child.getAttribute("name") === localName) {
              return child;
            }
          }
          return null;
        };

        const walkXsdElement = (el: Element, basePath: string, includeSelf = true) => {
          const name = el.getAttribute("name");
          if (!name) return;
          const occurs = (el.getAttribute("maxOccurs") || "1").toLowerCase();
          const seg = occurs !== "1" ? `${name}[*]` : name;
          const selfPath = includeSelf ? (basePath ? `${basePath}/${seg}` : `/${seg}`) : (basePath || '');

          let complex: Element | null = null;
                      for (const c of Array.from(el.children) as Element[]) {
              if (local(c) === "complexType") { 
                complex = c; 
                break; 
              }
            }
          if (!complex) {
            const typeName = el.getAttribute("type");
            if (typeName) {
              complex = findGlobalComplexType(typeName);
            }
          }

          if (complex) {
            let container: Element | null = null;
            for (const c of Array.from(complex.children) as Element[]) {
              const ln = local(c);
              if (ln === "sequence" || ln === "all" || ln === "choice") { 
                container = c; 
                break; 
              }
            }
            if (container) {
              const childBase = includeSelf ? selfPath : (basePath || '');
              const childElements = Array.from(container.children) as Element[];
              for (const child of childElements) {
                if (local(child) === "element") {
                  walkXsdElement(child, childBase, true);
                }
              }
              return;
            }
          }
          if (includeSelf) {
            out.push(selfPath);
          } else {
            out.push(`${basePath || ''}/${seg}`);
          }
        };

        if (topElements.length) {
          for (const top of topElements) {
            walkXsdElement(top, "", false);
          }
        } else {
          out.push("$");
        }

        return Array.from(new Set(out));
      } else {
        const walkInstance = (el: Element, basePath: string) => {
          const childEls = Array.from(el.children) as Element[];
          const nextPath = basePath ? `${basePath}/${local(el)}` : `/${local(el)}`;
          if (childEls.length === 0) {
            out.push(nextPath);
          } else {
            childEls.forEach((c) => walkInstance(c, nextPath));
          }
        };
        walkInstance(root, "");
        return Array.from(new Set(out));
      }
    } catch (error) {
      const tagNames = Array.from(new Set(Array.from(text.matchAll(/<([A-Za-z_][\w\-.:]*)/g)).map((m: RegExpMatchArray) => m[1].replace(/^.*:/, ""))));
      return tagNames.map((t) => `/${t}`);
    }
  }, [open, sourceSchema, sourceFormat]);

  const targetFieldOptions = useMemo(() => {
    if (!open) return [] as string[];
    const text = (targetSchema || "").trim();
    if (!text) return [];
    try {
      if (targetFormat === "json") {
        const obj = JSON.parse(text);
        const out: string[] = [];
        const isSchemaLike = (o: any) => typeof o === 'object' && (o.$schema || o.type || o.properties || o.items);

        if (isSchemaLike(obj)) {
          const walkSchema = (node: any, path: string) => {
            if (!node || typeof node !== "object") return;
            const type = Array.isArray(node.type) ? node.type[0] : node.type;
            if (type === "object" || node.properties) {
              const props = node.properties || {};
              Object.keys(props).forEach((k) => walkSchema(props[k], path + "." + k));
            } else if (type === "array" || node.items) {
              out.push(path);
              walkSchema(node.items, path + "[*]");
            } else {
              out.push(path);
            }
          };
          walkSchema(obj, "");
        } else {
          const walkInstance = (node: any, path: string) => {
            if (Array.isArray(node)) {
              if (path) out.push(path);
              if (node.length > 0) {
                walkInstance(node[0], path + "[*]");
              }
              return;
            }
            if (node && typeof node === 'object') {
              Object.keys(node).forEach((k) => {
                const next = path ? `${path}.${k}` : `.${k}`;
                walkInstance(node[k], next);
              });
            } else {
              if (path) out.push(path);
            }
          };
          walkInstance(obj, "");
        }
        return Array.from(new Set(out.filter(Boolean)));
      }
    } catch {}

    try {
      const parser = new (window as any).DOMParser();
      const doc = parser.parseFromString(text, "application/xml");
      const errs = doc.getElementsByTagName("parsererror");
      if (errs && errs.length > 0) {
        const tagNames = Array.from(new Set(Array.from(text.matchAll(/<([A-Za-z_][\w\-.:]*)/g)).map((m: RegExpMatchArray) => m[1].replace(/^.*:/, ""))));
        return tagNames.map((t) => `/${t}`);
      }
      const out: string[] = [];
      const local = (el: Element) => (el as any).localName || el.tagName.replace(/^.*:/, "");
      const root = doc.documentElement;
      if (!root) return [];

      if (local(root) === "schema") {
        const schemaEl: Element = root;
        const children = Array.from(schemaEl.children) as Element[];
        const topElements = children.filter((e) => local(e) === "element");

        const findGlobalComplexType = (name: string | null): Element | null => {
          if (!name) return null;
          const localName = name.includes(":") ? name.split(":").pop()! : name;
          for (const child of Array.from(schemaEl.children) as Element[]) {
            if (local(child) === "complexType" && child.getAttribute("name") === localName) {
              return child;
            }
          }
          return null;
        };

        const walkXsdElement = (el: Element, basePath: string, includeSelf = true) => {
          const name = el.getAttribute("name");
          if (!name) return;
          const occurs = (el.getAttribute("maxOccurs") || "1").toLowerCase();
          const seg = occurs !== "1" ? `${name}[*]` : name;
          const selfPath = includeSelf ? (basePath ? `${basePath}/${seg}` : `/${seg}`) : (basePath || '');

          let complex: Element | null = null;
          for (const c of Array.from(el.children) as Element[]) {
            if (local(c) === "complexType") { complex = c; break; }
          }
          if (!complex) complex = findGlobalComplexType(el.getAttribute("type"));

          if (complex) {
            let container: Element | null = null;
            for (const c of Array.from(complex.children) as Element[]) {
              const ln = local(c);
              if (ln === "sequence" || ln === "all" || ln === "choice") { container = c; break; }
            }
            if (container) {
              const childBase = includeSelf ? selfPath : (basePath || '');
              for (const child of Array.from(container.children) as Element[]) {
                if (local(child) === "element") {
                  walkXsdElement(child, childBase, true);
                }
              }
              return;
            }
          }
          if (includeSelf) {
            out.push(selfPath);
          } else {
            out.push(`${basePath || ''}/${seg}`);
          }
        };

        if (topElements.length) {
          for (const top of topElements) {
            walkXsdElement(top, "", false);
          }
        } else {
          out.push("/");
        }

        return Array.from(new Set(out));
      } else {
        const walkInstance = (el: Element, basePath: string) => {
          const childEls = Array.from(el.children) as Element[];
          const nextPath = basePath ? `${basePath}/${local(el)}` : `/${local(el)}`;
          if (childEls.length === 0) {
            out.push(nextPath);
          } else {
            childEls.forEach((c) => walkInstance(c, nextPath));
          }
        };
        walkInstance(root, "");
        return Array.from(new Set(out));
      }
    } catch {
      const tagNames = Array.from(new Set(Array.from(text.matchAll(/<([A-Za-z_][\w\-.:]*)/g)).map((m: RegExpMatchArray) => m[1].replace(/^.*:/, ""))));
      return tagNames.map((t) => `/${t}`);
    }
  }, [open, targetSchema, targetFormat]);

  const allRulesValid = useMemo(() => {
    // If there's no valid source schema, transformations can't be valid
    if (!sourceSchema || sourceSchema.trim() === '{}' || sourceSchema.trim() === '') {
      return false;
    }
    
    const rulesValid = rules.every((_, idx) => 
      rulesValidation[idx] !== false
    );
    
    return rulesValid;
  }, [sourceSchema, rules, rulesValidation]);

  const handleBodyValidationChange = useCallback((index: number, isValid: boolean) => {
    setRulesValidation(prev => ({ ...prev, [index]: isValid }));
  }, []);

  const handleSave = () => {
    const inputId = (value as Transformations)?.inputId ?? "";
    const outputId = (value as Transformations)?.outputId ?? "";
    const payload = {
      inputId,
      outputId,
      rules: rules
        .filter(r => (r.input || '').trim() && (r.output || '').trim())
        .map(r => ({
          input: r.input.trim(),
          output: r.output?.trim() ?? "",
          ...(r.transform ? { transform: r.transform } : {}),
          ...(r.listMappings && r.listMappings.length > 0 ? { listMappings: r.listMappings } : {})
        })),
    } as unknown as Transformations;



    onSave(payload);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/30" onClick={onCancel} />
      <div className="relative bg-white dark:bg-gray-800 rounded shadow-xl w-[min(900px,95vw)] h-[80vh] flex flex-col">
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <div>
            <div className="font-semibold text-gray-900 dark:text-gray-100">Transformations</div>
            {(!sourceSchema || sourceSchema.trim() === '{}' || sourceSchema.trim() === '') && (
              <div className="text-xs text-gray-500 mt-1">
                Target response schema must be defined first
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              className="px-2 py-1 text-sm bg-gray-100 dark:bg-gray-700 rounded hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300"
              onClick={() => setIsFunctionsOpen(true)}
            >
              Functions
            </button>
            <button
              className="p-2 rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-black dark:text-gray-100"
              onClick={onCancel}
              title="Close"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>


        <div className="p-4 overflow-auto text-sm text-gray-700 dark:text-gray-300 space-y-6 flex-1">
          {/* Show warning if sourceSchema is empty */}
          {(!sourceSchema || sourceSchema.trim() === '{}' || sourceSchema.trim() === '') && (
            <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-700 rounded-md p-4">
              <div className="flex">
                <div className="flex-shrink-0">
                  <svg className="h-5 w-5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                </div>
                <div className="ml-3">
                  <h3 className="text-sm font-medium text-yellow-800 dark:text-yellow-200">
                    Target Response Schema Required
                  </h3>
                  <div className="mt-2 text-sm text-yellow-700 dark:text-yellow-300">
                    <p>
                      The target response schema is empty or invalid. You need to define the target response schema first before creating transformations.
                    </p>
                    <p className="mt-2">
                      <strong>Important:</strong> Transformations require a target response with the <strong>same response code</strong> as the source response.
                    </p>
                    <p className="mt-2">
                      <strong>Current target response:</strong> {sourceFormat === 'json' ? 'JSON' : 'XML'} format with empty schema
                    </p>
                    <p className="mt-2">
                      <strong>Expected:</strong> A valid {sourceFormat === 'json' ? 'JSON' : 'XML'} schema that defines the structure of the target response
                    </p>
                    <p className="mt-2">
                      <strong>Action required:</strong> Go to the target responses section and either:
                    </p>
                    <ul className="list-disc list-inside mt-1 ml-4">
                      <li>Create a new target response with the matching response code, or</li>
                      <li>Update the existing target response schema</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}
          
          {
            <div>
              <div className="space-y-2">
                {/* Show message if no source fields available */}
                {sourceFieldOptions.length === 0 && (
                  <div className="text-sm text-gray-500 dark:text-gray-400 italic text-center py-4">
                    No source fields available. The target response schema needs to be defined first.
                  </div>
                )}
                
                {rules.map((r, i) => (
                  <TransformationRuleItemEditor
                    key={i}
                    mode="body"
                    input={r.input}
                    output={r.output ?? ""}
                    transform={r.transform ?? "$"}
                    listMappings={toListMappings(r.listMappings)}
                    onChange={(patch) => {
                      setRules(prev => prev.map((x, idx) => idx === i ? toEditorRule({
                        ...x,
                        ...patch,
                        listMappings: patch.listMappings
                          ? patch.listMappings.map(lm => toEditorRule({
                              input: lm.sourceField ?? "",
                              output: lm.targetField ?? "",
                              transform: lm.transform ?? "$",
                              listMappings: []
                            }))
                          : x.listMappings,
                      }) : x));
                    }}
                    onRemove={() => setRules(prev => prev.filter((_, idx) => idx !== i))}
                    sourceOptions={sourceFieldOptions}
                    targetOptions={targetFieldOptions}
                    sourceSchema={sourceSchema}
                    targetSchema={targetSchema}
                    sourceFormat={sourceFormat}
                    targetFormat={targetFormat}
                    onValidationChange={(isValid) => handleBodyValidationChange(i, isValid)}
                  />
                ))}
                <button 
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-gray-200 dark:bg-gray-700 rounded hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300" 
                  onClick={() => setRules(prev => [...prev, { input: "", output: "", transform: "$", listMappings: [] }])}
                >
                  <Plus className="w-3 h-3" /> Add rule
                </button>
              </div>
            </div>
          }
        </div>

        {/* Functions Modal */}
        {isFunctionsOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center">
            <div className="absolute inset-0 bg-black/40" onClick={() => setIsFunctionsOpen(false)} />
            <div className="relative bg-white dark:bg-gray-800 rounded shadow-xl w-[min(700px,95vw)] h-[70vh] flex flex-col">
              <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                <div className="font-semibold text-gray-900 dark:text-gray-100">Available Functions</div>
                <button
                  className="p-2 rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400"
                  onClick={() => setIsFunctionsOpen(false)}
                  aria-label="Close Functions"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 overflow-auto text-sm text-gray-700 dark:text-gray-300 space-y-2">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {((mappingFunctions as any)?.functions || []).map((fn: any, idx: number) => (
                    <div key={idx} className="border border-gray-200 dark:border-gray-700 rounded p-2 bg-gray-50 dark:bg-gray-700">
                      <div className="font-mono text-blue-600 dark:text-blue-400 text-xs">{fn.signature}</div>
                      <div className="text-gray-800 dark:text-gray-200 text-sm font-medium">{fn.title || fn.name}</div>
                      <div className="text-gray-600 dark:text-gray-400 text-xs">{fn.description}</div>
                      {(fn.inputType || fn.outputType) && (
                        <div className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                          {fn.inputType ? `input: ${fn.inputType}` : ''}
                          {fn.inputType && fn.outputType ? ' • ' : ''}
                          {fn.outputType ? `output: ${fn.outputType}` : ''}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="px-4 py-3 border-t border-gray-200 dark:border-gray-700 flex items-center justify-end gap-2">
          <button
            className="px-3 py-1.5 text-sm bg-gray-200 dark:bg-gray-700 rounded hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            className={`px-3 py-1.5 text-sm rounded transition-colors ${
              allRulesValid 
                ? 'bg-gray-100 dark:bg-gray-600 text-gray-900 dark:text-gray-100 border border-gray-300 dark:border-gray-500' 
                : 'bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed'
            }`}
            onClick={handleSave}
            disabled={!allRulesValid}
            title={
              !sourceSchema || sourceSchema.trim() === '{}' || sourceSchema.trim() === '' 
                ? 'Target response schema must be defined first'
                : 'All transformation rules must be valid'
            }
          >
            {!sourceSchema || sourceSchema.trim() === '{}' || sourceSchema.trim() === '' 
              ? 'Schema Required' 
              : 'Save'
            }
          </button>
        </div>

        <datalist id="source-fields-list">
          {sourceFieldOptions.map((opt) => (
            <option key={opt} value={opt} />
          ))}
        </datalist>
        <datalist id="target-fields-list">
          {targetFieldOptions.map((opt) => (
            <option key={opt} value={opt} />
          ))}
        </datalist>
      </div>
    </div>
  );
};

export default TransformationsDialog;
