"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, FileText, Table as TableIcon, ChevronRight, ChevronDown } from "lucide-react";
import Ajv, { ErrorObject } from "ajv";

export type BodyFormat = "json" | "xml";

interface BodyContentProps {
  format: BodyFormat;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  // Optional schema string to validate instances against.
  // For format === "json", this should be a JSON Schema (as JSON string).
  // For format === "xml", this should be an XSD schema (as XML string).
  schema?: string;
  // When true, treat 'value' as a schema and validate its correctness.
  validateAsSchema?: boolean;
  // Optional extra actions to render on the right of the header next to Pretty.
  extraActions?: React.ReactNode;
  // Optional content to render on the left, before the label.
  leftActions?: React.ReactNode;
  // When true, preview mode will render editable fields for values instead of plain text
  allowTransformInputs?: boolean;
  // Optional list of source field options for transformation input path suggestions
  transformSourceOptions?: string[];
  // Optional schema type change handler (used when validateAsSchema is true)
  onSchemaTypeChange?: (next: BodyFormat) => void;
}

const BodyContent: React.FC<BodyContentProps> = ({ 
  format, 
  value, 
  onChange, 
  placeholder, 
  schema, 
  validateAsSchema = false, 
  extraActions,
  leftActions,
  allowTransformInputs = false,
  transformSourceOptions = [],
  onSchemaTypeChange,
}) => {
  // Raw/Preview toggle (default to preview for all uses)
  const [viewMode, setViewMode] = useState<"preview" | "raw">("preview");

  // Auto-pretty when entering Raw mode
  useEffect(() => {
    if (viewMode === "raw") {
      onPretty();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode]);

  // Pretty formatters (used when in Raw if user pastes minified)
  const onPretty = useCallback(() => {
    if (format === "json") {
      try {
        const parsed = JSON.parse(value || "null");
        onChange(JSON.stringify(parsed, null, 2));
      } catch {
        // ignore
      }
      return;
    }
    if (format === "xml") {
      const prettyXml = (raw: string) => {
        try {
          const parser = new DOMParser();
          const doc = parser.parseFromString(raw, "application/xml");
          if (doc.getElementsByTagName("parsererror").length > 0) return null;
          // Basic pretty print by inserting new lines and indentation
          let xml = raw.trim();
          xml = xml.replace(/>\s+</g, "><");
          xml = xml.replace(/</g, "\n<");
          const lines = xml.trim().split(/\n+/);
          const indentChar = "  ";
          let indent = 0;
          const formatted: string[] = [];
          for (const line of lines) {
            if (/^<\/.+>\s*$/.test(line)) indent = Math.max(indent - 1, 0);
            const pad = indentChar.repeat(indent);
            formatted.push(pad + line);
            if (/^<[^!?][^>]*>(?!.*<\/.+>)/.test(line) && !/\/>\s*$/.test(line)) indent += 1;
          }
          return formatted.join("\n");
        } catch {
          return null;
        }
      };
      const pretty = prettyXml(value);
      if (pretty != null) onChange(pretty);
    }
  }, [format, value, onChange]);

  // Compile JSON Schema (if provided for instance validation)
  const ajvValidate = useMemo(() => {
    if (format !== "json" || !schema || validateAsSchema) return null;
    try {
      const parsedSchema = JSON.parse(schema);
      const ajv = new Ajv({ allErrors: true, strict: false });
      return ajv.compile(parsedSchema);
    } catch {
      return null;
    }
  }, [format, schema, validateAsSchema]);

  const ajvErrorsToMessage = (errors: ErrorObject[] | null | undefined) => {
    if (!errors || errors.length === 0) return "";
    const top = errors.slice(0, 3).map((e) => {
      const instPath = e.instancePath || e.schemaPath || "";
      const msg = e.message || "Invalid";
      const params = e.params ? ` (${Object.values(e.params).join(", ")})` : "";
      return `${instPath}: ${msg}${params}`;
    });
    const more = errors.length > 3 ? ` …and ${errors.length - 3} more` : "";
    return top.join("; ") + more;
  };

  // Async XSD instance validation (if provided)
  const [xsdValidationMsg, setXsdValidationMsg] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setXsdValidationMsg(null);
      const xml = (value || "").trim();
      const xsd = (schema || "").trim();
      if (format !== "xml" || !xml || !xsd || validateAsSchema) return;
      try {
        const parser = new DOMParser();
        const sdoc = parser.parseFromString(xsd, "application/xml");
        if (sdoc.getElementsByTagName("parsererror").length > 0) {
          if (!cancelled) setXsdValidationMsg("Invalid XSD schema");
          return;
        }
        const mod: any = await import("xmllint-wasm");
        // Initialize if default export is a function
        const init = (mod && (mod.default || (mod as any))) as any;
        if (typeof init === "function") {
          try { await init(); } catch {}
        }
        const validateXML: any = (mod && (mod.validateXML || (globalThis as any).validateXML)) || null;
        if (!validateXML) {
          if (!cancelled) setXsdValidationMsg("XSD validation not available");
          return;
        }
        const res = await validateXML({ xml, schema: xsd });
        if (!cancelled) {
          if (res && (res.valid === false || (Array.isArray(res.errors) && res.errors.length))) {
            const errs: string[] = Array.isArray(res.errors) ? res.errors : [];
            const msg = `XSD validation failed: ${errs.slice(0, 3).join("; ")}${errs.length > 3 ? ` …and ${errs.length - 3} more` : ""}`;
            setXsdValidationMsg(msg);
          } else {
            setXsdValidationMsg(null);
          }
        }
      } catch {
        if (!cancelled) setXsdValidationMsg("XSD validation failed to run");
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [format, value, schema, validateAsSchema]);

  // Validation
  const validationError = useMemo(() => {
    const text = (value || "").trim();
    
    if (!text) return null;

    if (format === "json") {
      // Validate the JSON text first
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch (e) {
        return "Invalid JSON";
      }

      if (validateAsSchema) {
        try {
          const ajv = new Ajv({ strict: false, allErrors: true });
          ajv.compile(parsed as any); // will throw or set ajv.errors for invalid schema
          return null;
        } catch (e: any) {
          return `Invalid JSON Schema${e?.message ? ": " + e.message : ""}`;
        }
      }

      if (ajvValidate) {
        const ok = ajvValidate(parsed);
        if (!ok) {
          return `Schema validation failed: ${ajvErrorsToMessage(ajvValidate.errors)}`;
        }
      }
      return null;
    }

    // XML
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(text, "application/xml");
      
      // Check for parser errors
      const parserErrors = doc.getElementsByTagName("parsererror");
      if (parserErrors.length > 0) {
        return "Invalid XML";
      }

      if (validateAsSchema) {
        // Basic check: the XSD itself should be well-formed and have a schema root
        const rootTag = (doc.documentElement?.tagName || "").toLowerCase();
        
        if (!rootTag.includes("schema")) {
          return "Invalid XSD: root element must be <schema>";
        }
        
        return null;
      }

      // If XSD instance validation produced a message, surface it
      return xsdValidationMsg;
    } catch (e) {
      return "Invalid XML";
    }
  }, [format, value, ajvValidate, xsdValidationMsg, validateAsSchema]);

  // Syntax highlighting
  const escapeHtml = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  const highlightJson = (s: string) => {
    let html = escapeHtml(s);
    // Highlight JSON keys at line starts: "key":
    html = html.replace(/(^\s*)(".*?")(\s*:)/gm, (_m, a, b, c) => `${a}<span class=\"text-blue-600\">${b}</span>${c}`);
    // Also highlight keys after { or ,
    html = html.replace(/([\{,]\s*)(".*?")(\s*:)/g, (_m, a, b, c) => `${a}<span class=\"text-blue-600\">${b}</span>${c}`);
    // Highlight binding expressions {{...}}
    html = html.replace(/(\{\{.*?\}\})/g, '<span class="text-teal-700">$1</span>');
    // Highlight bracket fields [ ... ] (single line)
    html = html.replace(/(\[[^\]\n]*\])/g, '<span class="text-purple-600">$1</span>');
    return html;
  };

  const highlightXml = (s: string) => {
    let html = escapeHtml(s);
    // Highlight tag names in start and end tags
    html = html.replace(/&lt;\/?([A-Za-z_][\w.\-:]*)/g, (m, name) => m.replace(name, `<span class="text-blue-600">${name}</span>`));
    // Highlight binding expressions {{...}}
    html = html.replace(/(\{\{.*?\}\})/g, '<span class="text-teal-700">$1</span>');
    // Highlight bracket fields [ ... ]
    html = html.replace(/(\[[^\]\n]*\])/g, '<span class="text-purple-600">$1</span>');
    return html;
  };

  const highlighted = useMemo(() => {
    const text = value || "";
    if (format === "json") return highlightJson(text);
    return highlightXml(text);
  }, [format, value]);

  // Sync scroll between overlay and textarea
  const preRef = useRef<HTMLPreElement | null>(null);
  const taRef = useRef<HTMLTextAreaElement | null>(null);
  const onScroll = useCallback(() => {
    if (preRef.current && taRef.current) {
      preRef.current.scrollTop = taRef.current.scrollTop;
      preRef.current.scrollLeft = taRef.current.scrollLeft;
    }
  }, []);

  // ---------- Schema Preview helpers ----------
  type SchemaRow = {
    keyPath: string;
    name: string;
    type: string;
    required: boolean;
    description?: string;
    defaultValue?: any;
    depth: number;
    isContainer?: boolean;
  };

  const buildJsonSchemaRows = useCallback((root: any): SchemaRow[] => {
    const rows: SchemaRow[] = [];
    const walk = (schemaNode: any, path: string, name: string, required: boolean, depth: number) => {
      const nodeType = Array.isArray(schemaNode?.type) ? schemaNode.type.join("|") : (schemaNode?.type || "");
      const description = schemaNode?.description;
      const defaultValue = schemaNode?.default;
      const rowName = name || (path.split(".").pop() || "");
      const isObject = schemaNode && schemaNode.type === "object" && schemaNode.properties;
      const isArray = schemaNode && schemaNode.type === "array" && schemaNode.items;
      const displayType = isArray ? `${Array.isArray(schemaNode.items?.type) ? schemaNode.items.type.join("|") : (schemaNode.items?.type || "object")}[]` : nodeType;
      rows.push({ keyPath: path, name: rowName, type: displayType, required, description, defaultValue, depth, isContainer: Boolean(isObject || isArray) });

      if (schemaNode && schemaNode.type === "object" && schemaNode.properties) {
        const req: string[] = Array.isArray(schemaNode.required) ? schemaNode.required : [];
        for (const propName of Object.keys(schemaNode.properties)) {
          const child = schemaNode.properties[propName];
          walk(child, path ? `${path}.${propName}` : propName, propName, req.includes(propName), depth + 1);
        }
      }

      if (schemaNode && schemaNode.type === "array" && schemaNode.items) {
        const items = schemaNode.items;
        const childPath = path ? `${path}.__items__` : "__items__";
        walk(items, childPath, "[item]", true, depth + 1);
      }
    };

    walk(root, "root", root?.title || "root", true, 0);
    return rows;
  }, []);

  const buildXsdRows = useCallback((xsdText: string): SchemaRow[] => {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(xsdText, "application/xml");
      if (doc.getElementsByTagName("parsererror").length > 0) return [];

      const xsNSCandidates = [
        "http://www.w3.org/2001/XMLSchema",
        "http://www.w3.org/1999/XMLSchema",
      ];

      const schemaEl = Array.from(doc.getElementsByTagName("schema")).find(Boolean) ||
        Array.from(doc.getElementsByTagNameNS(xsNSCandidates[0], "schema")).find(Boolean) ||
        Array.from(doc.getElementsByTagNameNS(xsNSCandidates[1], "schema")).find(Boolean) ||
        doc.documentElement;

      const rows: SchemaRow[] = [];

      const getAttr = (el: Element, name: string) => el.getAttribute(name) || el.getAttributeNS("", name);
      const localName = (s?: string | null) => (s || "").split(":").pop() || "";
      const elLocalName = (el: Element) => (el.localName || el.tagName.split(":").pop() || "").toLowerCase();

      // Collect global complexTypes and elements by name
      const complexTypeMap: Record<string, Element> = {};
      const elementMap: Record<string, Element> = {};
      Array.from(doc.querySelectorAll("complexType, xs\\:complexType")).forEach((ct) => {
        const name = getAttr(ct as Element, "name");
        if (name) complexTypeMap[localName(name)] = ct as Element;
      });
      Array.from(doc.querySelectorAll("element, xs\\:element")).forEach((el) => {
        const name = getAttr(el as Element, "name");
        if (name) elementMap[localName(name)] = el as Element;
      });

      const resolveComplexType = (typeName?: string | null): Element | null => {
        if (!typeName) return null;
        const key = localName(typeName);
        return complexTypeMap[key] || null;
      };

      const resolveElement = (refName?: string | null): Element | null => {
        if (!refName) return null;
        const key = localName(refName);
        return elementMap[key] || null;
      };

      const hasNestedElement = (el: Element): boolean => {
        // Inline complexType or referenced complexType/element containing elements
        const inlineCt = Array.from(el.children || []).find((c) => elLocalName(c) === "complextype") as Element | undefined;
        if (inlineCt) {
          const q = inlineCt.querySelector("element, xs\\:element");
          if (q) return true;
        }
        const typeAttr = getAttr(el, "type");
        const refAttr = getAttr(el, "ref");
        const ct = resolveComplexType(typeAttr);
        if (ct && ct.querySelector("element, xs\\:element")) return true;
        const refEl = resolveElement(refAttr);
        if (refEl) return hasNestedElement(refEl);
        return Boolean(el.querySelector("element, xs\\:element"));
      };

      const walk = (el: Element, path: string, depth: number) => {
        const tag = elLocalName(el);
        const isElement = tag === "element";

        let currentPath = path;
        if (isElement) {
          const name = getAttr(el, "name") || localName(getAttr(el, "ref")) || "element";
          const typeAttr = getAttr(el, "type") || "";
          const def = getAttr(el, "default") || getAttr(el, "fixed") || undefined;
          const minOccurs = getAttr(el, "minOccurs");
          const maxOccurs = getAttr(el, "maxOccurs");
          const required = minOccurs ? Number(minOccurs) > 0 : true;
          const container = hasNestedElement(el);
          currentPath = path ? `${path}.${name}` : name;
          const type = typeAttr || (container ? "complex" : "element");
          const isArray = maxOccurs && (maxOccurs === "unbounded" || Number(maxOccurs) > 1);
          const rowType = isArray ? `${type}[]` : type;
          rows.push({ keyPath: currentPath, name, type: rowType, required, depth, description: undefined, defaultValue: def, isContainer: container });
        }

        // Dive into children for nested complexType/sequence
        const children = Array.from(el.children || []);
        let walked = false;
        for (const child of children) {
          const childTag = elLocalName(child);
          if (childTag === "element" || childTag === "complextype" || childTag === "sequence" || childTag === "all" || childTag === "choice") {
            walk(child as Element, currentPath, depth + (isElement ? 1 : 0));
            walked = true;
          }
        }

        // If no inline structure, try referenced complexType or ref element
        if (!walked && isElement) {
          const typeAttr = getAttr(el, "type");
          const refAttr = getAttr(el, "ref");
          const ct = resolveComplexType(typeAttr);
          if (ct) {
            walk(ct, currentPath, depth + 1);
            walked = true;
          }
          if (!walked && refAttr) {
            const refEl = resolveElement(refAttr);
            if (refEl) {
              walk(refEl, currentPath, depth + 1);
            }
          }
        }
      };

      if (schemaEl) {
        walk(schemaEl as Element, "", 0);
      }

      return rows;
    } catch {
      return [];
    }
  }, []);

  const schemaRows: SchemaRow[] | null = useMemo(() => {
    // Determine where to read schema from for preview
    // If editing a schema (validateAsSchema), preview the current value; otherwise, if a schema prop is provided, preview that.
    const textForPreview = (validateAsSchema ? value : (schema || "")).trim();
    if (!textForPreview) return null;
    if (format === "json") {
      try {
        const parsed = JSON.parse(textForPreview);
        return buildJsonSchemaRows(parsed);
      } catch {
        return null;
      }
    }
    // XML/XSD
    return buildXsdRows(textForPreview);
  }, [format, value, schema, validateAsSchema, buildJsonSchemaRows, buildXsdRows]);

  // Expanded state for preview tree
  const [expandedPaths, setExpandedPaths] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!schemaRows) {
      setExpandedPaths({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const r of schemaRows) {
      if (r.isContainer) next[r.keyPath] = true;
    }
    setExpandedPaths(next);
  }, [schemaRows]);

  const isRowVisible = useCallback((row: SchemaRow) => {
    const path = row.keyPath;
    if (!path) return true;
    const parts = path.split(".");
    let current = "";
    for (let i = 0; i < parts.length - 1; i++) {
      current = current ? `${current}.${parts[i]}` : parts[i];
      if (expandedPaths[current] === false) return false;
    }
    return true;
  }, [expandedPaths]);

  const visibleRows = useMemo(() => {
    if (!schemaRows) return null;
    return schemaRows.filter(isRowVisible);
  }, [schemaRows, isRowVisible, expandedPaths]);

  // ---------- Transform input pair (per-row) ----------
  const [rowTransforms, setRowTransforms] = useState<Record<string, { input: string; expression: string }>>({});
  useEffect(() => {
    if (!schemaRows) return;
    setRowTransforms((prev) => {
      const next = { ...prev };
      for (const r of schemaRows) {
        if (!next[r.keyPath]) {
          const defaultExpr = r.defaultValue === undefined
            ? ""
            : typeof r.defaultValue === "string"
              ? r.defaultValue
              : JSON.stringify(r.defaultValue);
          next[r.keyPath] = { input: "#default", expression: defaultExpr };
        }
      }
      return next;
    });
  }, [schemaRows]);

  const setRowInput = useCallback((keyPath: string, inputValue: string) => {
    setRowTransforms((prev) => {
      const existing = prev[keyPath] || { input: "", expression: "" };
      let nextExpr = existing.expression || "";
      if (inputValue && inputValue !== "#default" && nextExpr === "") {
        nextExpr = "$";
      }
      return { ...prev, [keyPath]: { input: inputValue, expression: nextExpr } };
    });
  }, []);

  const setRowExpression = useCallback((keyPath: string, exprValue: string) => {
    setRowTransforms((prev) => ({ ...prev, [keyPath]: { ...(prev[keyPath] || { input: "", expression: "" }), expression: exprValue } }));
  }, []);

  const parseTransformExpression = useCallback((expression: string): { text: string; isFunction: boolean }[] => {
    if (!expression) return [];
    const tokens: { text: string; isFunction: boolean }[] = [];
    const functionPattern = /([a-zA-Z_]\w*)\s*\(/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = functionPattern.exec(expression)) !== null) {
      if (match.index > lastIndex) {
        tokens.push({ text: expression.slice(lastIndex, match.index), isFunction: false });
      }
      const funcName = match[1];
      tokens.push({ text: funcName, isFunction: true });
      lastIndex = match.index + funcName.length;
    }
    if (lastIndex < expression.length) {
      tokens.push({ text: expression.slice(lastIndex), isFunction: false });
    }
    return tokens;
  }, []);

  // Helpers to update defaults in schema when editing in default mode
  const updateJsonSchemaDefault = useCallback((jsonText: string, keyPath: string, newDefault: string): string => {
    try {
      const obj = JSON.parse(jsonText);
      const parts = keyPath.split('.').filter(Boolean);
      // remove optional leading 'root'
      const idxStart = parts[0] === 'root' ? 1 : 0;
      let node: any = obj;
      for (let i = idxStart; i < parts.length; i++) {
        const seg = parts[i];
        if (seg === '__items__') {
          node = node?.items;
        } else {
          node = node?.properties?.[seg];
        }
        if (!node) break;
      }
      if (node && typeof node === 'object') {
        node.default = newDefault;
        return JSON.stringify(obj, null, 2);
      }
      return jsonText;
    } catch {
      return jsonText;
    }
  }, []);

  const updateXsdDefault = useCallback((xsdText: string, keyPath: string, newDefault: string): string => {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(xsdText, 'application/xml');
      if (doc.getElementsByTagName('parsererror').length > 0) return xsdText;
      const parts = keyPath.split('.').filter(Boolean);
      const startIdx = parts[0] === 'root' ? 1 : 0;
      const targetNames = parts.slice(startIdx);
      const elLocalName = (el: Element) => (el.localName || el.tagName.split(':').pop() || '').toLowerCase();
      const getAttr = (el: Element, name: string) => el.getAttribute(name) || el.getAttributeNS('', name);
      const setAttr = (el: Element, name: string, val: string) => el.setAttribute(name, val);

      const matchesElementName = (el: Element, name: string) => (getAttr(el, 'name') || '') === name;

      const walkFind = (el: Element, names: string[], depth: number): Element | null => {
        if (depth >= names.length) return el;
        const children = Array.from(el.querySelectorAll('element, xs\\:element')) as Element[];
        for (const child of children) {
          if (matchesElementName(child, names[depth])) {
            // Dive inside this element for next segment
            // Prefer inline complexType, else continue scanning under child
            const inlineCt = Array.from(child.children || []).find((c) => elLocalName(c) === 'complextype') as Element | undefined;
            if (inlineCt) {
              const found = walkFind(inlineCt, names, depth + 1);
              if (found) return found;
            }
            const found = walkFind(child, names, depth + 1);
            if (found) return found;
          }
        }
        return null;
      };

      const schemaEl = doc.getElementsByTagName('schema')[0] || doc.documentElement;
      const target = walkFind(schemaEl as Element, targetNames, 0);
      if (target) {
        setAttr(target, 'default', newDefault);
        const serializer = new XMLSerializer();
        return serializer.serializeToString(doc);
      }
      return xsdText;
    } catch {
      return xsdText;
    }
  }, []);

  // Hover tooltip (bottom-left) similar to TransformationRuleItem
  const [hoverText, setHoverText] = useState<string>("");
  const [hoverVisible, setHoverVisible] = useState<boolean>(false);
  const showHover = useCallback((text: string) => {
    setHoverText(text || "");
    setHoverVisible(true);
  }, []);
  const hideHover = useCallback(() => setHoverVisible(false), []);

  return (
    <div className="space-y-2 h-full flex flex-col">
      <div className="flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
          {leftActions}
          {validateAsSchema ? (
            <div className="flex items-center gap-2">
              <select
                className="px-1.5 py-1 text-xs border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200"
                value={format}
                onChange={(e) => onSchemaTypeChange && onSchemaTypeChange(e.target.value as BodyFormat)}
                title="Schema type"
              >
                <option value="json">JSON Schema</option>
                <option value="xml">XML Schema</option>
              </select>
            </div>
          ) : (
            format === "xml" ? (
              <a
                href="https://www.w3.org/TR/xml/"
                target="_blank"
                rel="noreferrer noopener"
                className="underline hover:text-gray-800 dark:hover:text-gray-200"
              >
                XML instance
              </a>
            ) : (
              <a
                href="https://www.json.org/json-en.html"
                target="_blank"
                rel="noreferrer noopener"
                className="underline hover:text-gray-800 dark:hover:text-gray-200"
              >
                JSON
              </a>
            )
          )}
        </div>

        {/* Bottom-left hover tooltip for full values */}
        <div 
          className={`fixed bottom-4 left-4 px-3 py-2 bg-gray-800 text-white text-sm rounded shadow-lg transition-opacity duration-200 pointer-events-none z-[99999] ${hoverVisible ? 'opacity-100' : 'opacity-0'}`}
          style={{ maxWidth: '50vw', wordBreak: 'break-word' }}
        >
          {hoverText}
        </div>
        <div className="flex items-center gap-2">
          {(format === "json" || format === "xml") && (
            <div className="flex items-center gap-1">
              <button
                className={`flex items-center gap-1 px-1.5 py-1 text-xs rounded ${viewMode === "preview" ? "bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-gray-100" : "text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"}`}
                onClick={() => setViewMode("preview")}
                type="button"
                title="Preview"
              >
                <TableIcon className="w-4 h-4" />
                Preview
              </button>
              <button
                className={`flex items-center gap-1 px-1.5 py-1 text-xs rounded ${viewMode === "raw" ? "bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-gray-100" : "text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"}`}
                onClick={() => setViewMode("raw")}
                type="button"
                title="Raw"
              >
                <FileText className="w-4 h-4" />
                Raw
              </button>
            </div>
          )}
          {extraActions}
        </div>
      </div>

      {viewMode === "raw" ? (
        <div className="relative w-full h-full min-h-[12rem] flex-1 font-mono text-sm">
          {/* Highlight layer */}
          <pre
            ref={preRef}
            className="absolute inset-0 m-0 overflow-auto whitespace-pre-wrap break-words rounded border border-gray-200 dark:border-[rgb(52_52_52)] px-2 py-1 text-gray-900 dark:text-gray-100 bg-gray-50 dark:bg-gray-800 pointer-events-none"
            aria-hidden="true"
          >
            <code dangerouslySetInnerHTML={{ __html: highlighted }} />
          </pre>

          {/* Textarea editor (transparent text to reveal highlight; caret visible) */}
          <textarea
            ref={taRef}
            className="relative w-full h-full min-h-[12rem] rounded px-2 py-1 text-transparent placeholder:text-gray-400 bg-transparent border-none outline-none focus:outline-none focus:ring-0 selection:bg-blue-200 selection:text-transparent"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onScroll={onScroll}
            spellCheck={false}
            placeholder={
              placeholder || (format === "json" ? "{ }" : "<root></root>")
            }
            style={{ caretColor: "#111827" }}
          />

          {/* Warning icon overlay */}
          {validationError && (
            <div className="absolute top-1.5 right-1.5" title={validationError}>
              <AlertTriangle className="w-4 h-4 text-amber-600 drop-shadow-[0_1px_1px_rgba(0,0,0,0.25)]" />
            </div>
          )}
        </div>
      ) : (
        <div className="relative w-full h-full min-h-[12rem] flex-1 text-xs">
          {!visibleRows && (
            <div className="w-full h-full min-h-[12rem] rounded border border-gray-200 dark:border-[rgb(52_52_52)] px-3 py-2 text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800">
              No schema available to preview.
            </div>
          )}
          {visibleRows && (
            <div className="overflow-auto rounded border border-gray-200 dark:border-[rgb(52_52_52)] bg-gray-50 dark:bg-gray-800">
              <div className="min-w-full text-left">
                {visibleRows.map((row, idx) => (
                  <div key={idx} className="flex items-stretch relative">
                    <div className="flex-1 px-3 py-1.5 flex items-center gap-1">
                      <div style={{ width: row.depth * 16 }} />
                      {row.isContainer ? (
                        <button
                          type="button"
                          className="p-0.5 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                          onClick={() => setExpandedPaths(prev => ({ ...prev, [row.keyPath]: !prev[row.keyPath] }))}
                          title={expandedPaths[row.keyPath] === false ? "Expand" : "Collapse"}
                        >
                          {expandedPaths[row.keyPath] === false ? (
                            <ChevronRight className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </button>
                      ) : (
                        <div className="w-4 h-4" />
                      )}
                      <span className="font-mono text-blue-600 dark:text-blue-400 text-xs">{row.name}</span>
                      <span className="font-mono text-gray-500 dark:text-gray-400 text-xs opacity-70">:{row.type || (format === "json" ? "" : "element")}</span>
                    </div>
                    <div className="px-3 py-1.5 flex items-center justify-end">
                      {allowTransformInputs ? (
                        (() => {
                          const isArray = (row.type || "").endsWith("[]");
                          const isObject = (row.type || "") === "object" || (format === "xml" && (row.type || "").startsWith("complex"));
                          if (isObject) {
                            return null;
                          }
                          if (isArray) {
                            return (
                              <div className="flex items-center overflow-x-auto max-w-full">
                                <div className="flex items-stretch border border-gray-200 dark:border-[rgb(52_52_52)] rounded bg-white dark:bg-gray-700 overflow-hidden">
                                  <input
                                    list="transform-source-options"
                                    className={`w-[120px] shrink-0 px-2 py-1 text-xs font-mono border-none outline-none bg-transparent ${((rowTransforms[row.keyPath]?.input || '') === '#default') ? 'text-gray-500' : ''}`}
                                    value={(rowTransforms[row.keyPath]?.input) || ""}
                                    onChange={(e) => setRowInput(row.keyPath, e.target.value)}
                                    onBlur={(e) => {
                                      const val = (rowTransforms[row.keyPath]?.input || "").trim();
                                      if (val === "") {
                                        setRowTransforms((prev) => ({
                                          ...prev,
                                          [row.keyPath]: { input: "#default", expression: prev[row.keyPath]?.expression || "" }
                                        }));
                                      }
                                    }}
                                    placeholder="source path or default"
                                    onMouseEnter={() => showHover(rowTransforms[row.keyPath]?.input || "")}
                                    onMouseLeave={hideHover}
                                  />
                                </div>
                              </div>
                            );
                          }
                          return (
                            <div className="flex items-center overflow-x-auto max-w-full">
                              <div className="flex items-stretch border rounded bg-white overflow-hidden">
                                <input
                                  list="transform-source-options"
                                  className={`w-[120px] shrink-0 px-2 py-1 text-xs font-mono border-none outline-none bg-transparent ${((rowTransforms[row.keyPath]?.input || '') === '#default') ? 'text-gray-500' : ''}`}
                                  value={(rowTransforms[row.keyPath]?.input) || ""}
                                  onChange={(e) => setRowInput(row.keyPath, e.target.value)}
                                  placeholder="source path or default"
                                  onMouseEnter={() => showHover(rowTransforms[row.keyPath]?.input || "")}
                                  onMouseLeave={hideHover}
                                />
                                <div className="w-px bg-gray-200" />
                                <input
                                  className="min-w-[150px] px-2 py-1 text-xs font-mono border-none outline-none bg-transparent"
                                  value={(rowTransforms[row.keyPath]?.expression) || ""}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setRowExpression(row.keyPath, val);
                                    // If path is '#default', update schema default immediately
                                    if ((rowTransforms[row.keyPath]?.input || '') === '#default') {
                                      if (validateAsSchema) {
                                        const updated = format === 'json'
                                          ? updateJsonSchemaDefault(value || '', row.keyPath, val)
                                          : updateXsdDefault(value || '', row.keyPath, val);
                                        onChange(updated);
                                      } else if (schema) {
                                        const updated = format === 'json'
                                          ? updateJsonSchemaDefault(schema, row.keyPath, val)
                                          : updateXsdDefault(schema, row.keyPath, val);
                                        // When editing instance with a schema prop, push updated schema back via onChange only if validateAsSchema, else ignore
                                      }
                                    }
                                  }}
                                  placeholder="$ or function($) or default value"
                                  onMouseEnter={() => showHover(rowTransforms[row.keyPath]?.expression || "")}
                                  onMouseLeave={hideHover}
                                />
                              </div>
                            </div>
                          );
                        })()
                      ) : (
                        <span className="text-xs text-gray-900 dark:text-gray-100 font-mono" onMouseEnter={() => showHover(
                          row.defaultValue === undefined
                            ? ""
                            : typeof row.defaultValue === "string"
                            ? row.defaultValue
                            : JSON.stringify(row.defaultValue)
                        )} onMouseLeave={hideHover}>
                          {row.defaultValue === undefined
                            ? ""
                            : typeof row.defaultValue === "string"
                            ? row.defaultValue
                            : JSON.stringify(row.defaultValue)}
                        </span>
                      )}
                    </div>
                    <div className="absolute bottom-0 left-0 right-0 h-px bg-gray-200 dark:bg-[rgb(52_52_52)] pointer-events-none" />
                  </div>
                ))}
                {/* datalist for source path suggestions */}
                <datalist id="transform-source-options">
                  {transformSourceOptions.map((opt) => (
                    <option key={opt} value={opt} />
                  ))}
                </datalist>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Visible validation message */}
      {viewMode === "raw" && validationError && (
        <div className="text-xs text-amber-700 dark:text-amber-400">{validationError}</div>
      )}

      <style jsx>{`
        textarea::selection {
          background: rgba(125, 211, 252, 0.35); /* tailwind sky-300 @ ~35% */
          color: #0f172a; /* slate-900 for readability */
        }
        pre::selection, code::selection {
          background: rgba(125, 211, 252, 0.35);
          color: #0f172a;
        }
      `}</style>
    </div>
  );
};

export default BodyContent;

// Fixed tooltip container at bottom-left of viewport (shared hover)
// Note: Placed outside component to avoid scrolling issues; component renders its content below
