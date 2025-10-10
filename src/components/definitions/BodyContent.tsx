"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Wand2 } from "lucide-react";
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
}

const BodyContent: React.FC<BodyContentProps> = ({ 
  format, 
  value, 
  onChange, 
  placeholder, 
  schema, 
  validateAsSchema = false, 
  extraActions
}) => {
  // Pretty formatters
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

  return (
    <div className="space-y-2 h-full flex flex-col">
      <div className="flex items-center justify-between shrink-0">
        <div className="text-sm text-gray-600">
          {format === "xml" ? (
            validateAsSchema ? (
              <div className="flex items-center gap-2">
                <a
                  href="https://www.w3.org/TR/xmlschema-1/"
                  target="_blank"
                  rel="noreferrer noopener"
                  className="underline hover:text-gray-800"
                >
                  XML Schema Definition (XSD)
                </a>
              </div>
            ) : (
              <a
                href="https://www.w3.org/TR/xml/"
                target="_blank"
                rel="noreferrer noopener"
                className="underline hover:text-gray-800"
              >
                XML instance
              </a>
            )
          ) : (
            validateAsSchema ? (
              <div className="flex items-center gap-2">
                <a
                  href="https://json-schema.org/"
                  target="_blank"
                  rel="noreferrer noopener"
                  className="underline hover:text-gray-800"
                >
                  JSON Schema
                </a>
              </div>
            ) : (
              <a
                href="https://www.json.org/json-en.html"
                target="_blank"
                rel="noreferrer noopener"
                className="underline hover:text-gray-800"
              >
                JSON
              </a>
            )
          )}
        </div>
        <div className="flex items-center gap-2">
          {(format === "json" || format === "xml") && (
            <button 
              className="p-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded" 
              onClick={onPretty} 
              type="button"
              title="Pretty format"
            >
              <Wand2 className="w-4 h-4" />
            </button>
          )}
          {extraActions}
        </div>
      </div>

      <div className="relative w-full h-full min-h-[12rem] flex-1 font-mono text-sm">
        {/* Highlight layer */}
        <pre
          ref={preRef}
          className="absolute inset-0 m-0 overflow-auto whitespace-pre-wrap break-words rounded border px-2 py-1 text-gray-900 bg-gray-50 pointer-events-none"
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

      {/* Visible validation message */}
      {validationError && (
        <div className="text-xs text-amber-700">{validationError}</div>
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
