"use client";

import React, { useCallback, useMemo, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogActions } from "@mui/material";
import BodyContent, { BodyFormat } from "../definitions/BodyContent";

interface SchemaConverterProps {
  open: boolean;
  onClose: () => void;
  onSave: (schema: string) => void;
}

// Generate JSON Schema from a JSON instance
const generateJsonSchema = (jsonInstance: any): string => {
  const generateSchemaForValue = (value: any): any => {
    if (value === null) {
      return { type: "null" };
    }
    
    if (Array.isArray(value)) {
      if (value.length === 0) {
        return { type: "array", items: {} };
      }
      // Generate schema for first item as template
      const itemSchema = generateSchemaForValue(value[0]);
      return { type: "array", items: itemSchema };
    }
    
    if (typeof value === "object") {
      const properties: Record<string, any> = {};
      const required: string[] = [];
      
      for (const [key, val] of Object.entries(value)) {
        properties[key] = generateSchemaForValue(val);
        if (val !== null && val !== undefined) {
          required.push(key);
        }
      }
      
      return {
        type: "object",
        properties,
        required: required.length > 0 ? required : undefined
      };
    }
    
    if (typeof value === "string") {
      return { type: "string", default: value };
    }
    
    if (typeof value === "number") {
      return Number.isInteger(value) ? { type: "integer", default: value } : { type: "number", default: value };
    }
    
    if (typeof value === "boolean") {
      return { type: "boolean", default: value };
    }
    
    return {};
  };

  const schema = {
    "$schema": "http://json-schema.org/draft-07/schema#",
    ...generateSchemaForValue(jsonInstance)
  };
  
  return JSON.stringify(schema, null, 2);
};

// Generate XSD from XML instance
const generateXsdSchema = (xmlInstance: string): string => {
  try {
    console.log('[generateXsdSchema] Starting XML schema generation');
    console.log('[generateXsdSchema] Input XML:', xmlInstance);
    
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlInstance, "application/xml");
    
    console.log('[generateXsdSchema] Parsed DOM document:', doc);
    
    if (doc.getElementsByTagName("parsererror").length > 0) {
      const errorElement = doc.getElementsByTagName("parsererror")[0];
      const errorText = errorElement.textContent || "Invalid XML";
      console.error('[generateXsdSchema] XML parsing error:', errorText);
      throw new Error(`XML parsing error: ${errorText}`);
    }
    
    const rootElement = doc.documentElement;
    if (!rootElement) {
      console.error('[generateXsdSchema] No root element found');
      throw new Error("No root element found");
    }
    
    console.log('[generateXsdSchema] Root element:', rootElement.tagName);
    
    // Helper to get local name from element (strip namespace prefix)
    const getLocalName = (element: Element): string => {
      const tagName = element.tagName;
      const colonIndex = tagName.indexOf(':');
      return colonIndex > 0 ? tagName.substring(colonIndex + 1) : tagName;
    };

    // Helper to safely escape XML attribute values for inclusion in default="..."
    const escapeXmlAttr = (value: string): string =>
      value
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    
    // Check if this looks like a SOAP envelope and find business elements
    const isSoapEnvelope = rootElement.tagName.includes('Envelope');
    let businessElements: Element[] = [];
    
    console.log('[generateXsdSchema] Is SOAP envelope:', isSoapEnvelope);
    
    if (isSoapEnvelope) {
      // Find elements inside SOAP Body that aren't SOAP infrastructure
      const findBusinessElements = (element: Element) => {
        const localName = getLocalName(element);
        
        // If this is a Body element, look at its children
        if (localName === 'Body') {
          for (const child of Array.from(element.children)) {
            businessElements.push(child);
          }
        } else {
          // Continue searching in children
          for (const child of Array.from(element.children)) {
            findBusinessElements(child);
          }
        }
      };
      findBusinessElements(rootElement);
    } else {
      // For non-SOAP XML, the root element is the business element
      businessElements = [rootElement];
    }
    
    console.log('[generateXsdSchema] Business elements found:', businessElements.length);
    businessElements.forEach((el, idx) => {
      console.log(`[generateXsdSchema] Business element ${idx}:`, el.tagName);
    });
    
    const generateElementSchema = (element: Element, depth = 0): string => {
      const localName = getLocalName(element);
      const hasChildren = element.children.length > 0;
      const textContent = element.textContent?.trim() ?? "";
      const hasText = !!textContent && !hasChildren;
      const isEmpty = !hasChildren && !hasText;
      
      let schema = `${"  ".repeat(depth)}<xs:element name="${localName}"`;
      
      if (isEmpty) {
        // Empty element - make it optional
        schema += ` type="xs:string" minOccurs="0"/>`;
        return schema;
      }
      
      if (hasText && !hasChildren) {
        // Simple text content - use xs:string type directly with default from example
        const escaped = escapeXmlAttr(textContent);
        schema += ` type="xs:string" default="${escaped}"/>`;
        return schema;
      }
      
      // Complex element with children
      schema += ">\n";
      schema += `${"  ".repeat(depth + 1)}<xs:complexType>\n`;
      schema += `${"  ".repeat(depth + 2)}<xs:sequence>\n`;
      
      // Track unique child elements and their order
      const childElements = new Map<string, Element>();
      const childOrder: string[] = [];
      
      for (const child of Array.from(element.children)) {
        const childKey = child.tagName;
        if (!childElements.has(childKey)) {
          childElements.set(childKey, child);
          childOrder.push(childKey);
        }
      }
      
      for (const childKey of childOrder) {
        const childEl = childElements.get(childKey)!;
        schema += generateElementSchema(childEl, depth + 3) + "\n";
      }
      
      schema += `${"  ".repeat(depth + 2)}</xs:sequence>\n`;
      schema += `${"  ".repeat(depth + 1)}</xs:complexType>\n`;
      schema += `${"  ".repeat(depth)}</xs:element>`;
      
      return schema;
    };
    
    // Generate schema for business elements only
    let schemaContent = '';
    for (const businessEl of businessElements) {
      schemaContent += generateElementSchema(businessEl, 1);
      if (businessElements.length > 1) schemaContent += "\n";
    }
    
    const finalSchema = `<?xml version="1.0" encoding="UTF-8"?>
<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"
           targetNamespace="http://tempuri.org/"
           xmlns="http://tempuri.org/"
           elementFormDefault="unqualified">
${schemaContent}
</xs:schema>`;
    
    console.log('[generateXsdSchema] Final generated schema:', finalSchema);
    return finalSchema;
  } catch (error) {
    console.error('[generateXsdSchema] Error:', error);
    throw new Error(`Failed to generate XSD: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};

const SchemaConverter: React.FC<SchemaConverterProps> = ({
  open,
  onClose,
  onSave
}) => {
  const [conversionMode, setConversionMode] = useState<BodyFormat>("json");
  const [exampleInput, setExampleInput] = useState("");
  const [generatedSchema, setGeneratedSchema] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Validate the example input
  const isExampleValid = useMemo(() => {
    if (!exampleInput.trim()) return false;
    
    try {
      if (conversionMode === "json") {
        JSON.parse(exampleInput);
      } else {
        const parser = new DOMParser();
        const doc = parser.parseFromString(exampleInput, "application/xml");
        if (doc.getElementsByTagName("parsererror").length > 0) {
          return false;
        }
      }
      return true;
    } catch {
      return false;
    }
  }, [exampleInput, conversionMode]);

  // Generate schema from example
  const generateSchema = useCallback(() => {
    if (!isExampleValid) return;
    
    try {
      setError(null);
      let schema: string;
      
      if (conversionMode === "json") {
        const parsed = JSON.parse(exampleInput);
        schema = generateJsonSchema(parsed);
      } else {
        schema = generateXsdSchema(exampleInput);
      }
      
      console.log('[SchemaConverter] Generated schema:', schema);
      setGeneratedSchema(schema);
    } catch (err) {
      console.error('[SchemaConverter] Error generating schema:', err);
      setError(err instanceof Error ? err.message : "Failed to generate schema");
      setGeneratedSchema("");
    }
  }, [exampleInput, conversionMode, isExampleValid]);

  const handleClose = useCallback(() => {
    setExampleInput("");
    setGeneratedSchema("");
    setError(null);
    onClose();
  }, [onClose]);

  const formatLabel = conversionMode === "json" ? "JSON" : "XML";
  const schemaLabel = conversionMode === "json" ? "JSON Schema" : "XSD Schema";

  return (
    <Dialog 
      open={open} 
      onClose={handleClose} 
      maxWidth="xl" 
      fullWidth
      PaperProps={{
        style: { height: '80vh', maxHeight: '80vh' },
        className: 'bg-gray-50 dark:bg-gray-900'
      }}
    >
      <DialogTitle className="flex items-center justify-between bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center gap-4">
          <span>Schema Converter</span>
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-600 dark:text-gray-400">Mode:</span>
            <div className="flex bg-gray-200 dark:bg-gray-700 rounded-lg p-1">
              <button
                onClick={() => setConversionMode("json")}
                className={`px-3 py-1 text-sm rounded-md transition-colors ${
                  conversionMode === "json" 
                    ? "bg-white dark:bg-gray-600 text-blue-600 dark:text-blue-400 shadow-sm" 
                    : "text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
                }`}
              >
                JSON
              </button>
              <button
                onClick={() => setConversionMode("xml")}
                className={`px-3 py-1 text-sm rounded-md transition-colors ${
                  conversionMode === "xml" 
                    ? "bg-white dark:bg-gray-600 text-blue-600 dark:text-blue-400 shadow-sm" 
                    : "text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
                }`}
              >
                XML
              </button>
            </div>
          </div>
        </div>
        <button
          onClick={handleClose}
          className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200"
        >
          <X className="w-5 h-5" />
        </button>
      </DialogTitle>
      
      <DialogContent className="flex flex-col gap-4 p-4 bg-gray-50 dark:bg-gray-900">
        {/* Two-panel layout */}
        <div className="flex-1 flex gap-4 min-h-0">
          {/* Left panel - Example input */}
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-medium text-gray-900 dark:text-gray-100">{formatLabel} Example</h3>
              <div className="text-xs text-gray-500 dark:text-gray-400">
                {isExampleValid ? "✓ Valid" : "⚠ Invalid or empty"}
              </div>
            </div>
            
            <div className="flex-1 min-h-0">
              <BodyContent
                format={conversionMode}
                value={exampleInput}
                onChange={setExampleInput}
                placeholder={
                  conversionMode === "json" 
                    ? '{\n  "name": "John Doe",\n  "age": 30,\n  "active": true\n}' 
                    : '<person>\n  <name>John Doe</name>\n  <age>30</age>\n  <active>true</active>\n</person>'
                }
              />
            </div>
          </div>

          {/* Generate button */}
          <div className="flex flex-col justify-center">
            <button
              onClick={generateSchema}
              disabled={!isExampleValid}
              className="p-2 text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-200 dark:hover:bg-gray-700 rounded border border-gray-300 dark:border-gray-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              title={!isExampleValid ? "Please enter a valid example" : "Generate schema from example"}
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Right panel - Generated schema */}
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-medium text-gray-900 dark:text-gray-100">Generated {schemaLabel}</h3>
              <div className="text-xs text-gray-500 dark:text-gray-400">
                {generatedSchema ? "✓ Ready" : "Waiting..."}
              </div>
            </div>
            <div className="flex-1 min-h-0">
              <BodyContent
                format={conversionMode}
                value={generatedSchema}
                onChange={setGeneratedSchema} // Allow editing the generated schema
                validateAsSchema
                placeholder={`Generated ${schemaLabel} will appear here...`}
              />
            </div>
          </div>
        </div>

        {/* Error display */}
        {error && (
          <div className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-700 rounded px-3 py-2">
            {error}
          </div>
        )}
      </DialogContent>

    </Dialog>
  );
};

export default SchemaConverter;
