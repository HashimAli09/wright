"use client";

import React, { useState } from "react";
import { FileCode, FileText, X } from "lucide-react";

export interface SchemaDefinition {
  type: "XML" | "JSON";
  body: string;
}

interface SchemaDefinitionProps {
  schema: SchemaDefinition;
  onChange: (schema: SchemaDefinition) => void;
  label?: string;
  required?: boolean;
  readOnly?: boolean;
}

const SchemaDefinitionEditor: React.FC<SchemaDefinitionProps> = ({
  schema,
  onChange,
  label = "Schema Definition",
  required = false,
  readOnly = false,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const handleTypeChange = (type: "XML" | "JSON") => {
    const defaultBody = type === "JSON" 
      ? "{\n  \"type\": \"object\",\n  \"properties\": {}\n}"
      : "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<xs:schema xmlns:xs=\"http://www.w3.org/2001/XMLSchema\">\n</xs:schema>";
    
    onChange({
      type,
      body: schema.body || defaultBody,
    });
  };

  const handleBodyChange = (body: string) => {
    onChange({
      ...schema,
      body,
    });
  };

  const getIcon = () => {
    return schema.type === "JSON" ? FileCode : FileText;
  };

  const Icon = getIcon();

  return (
    <div className="border rounded-lg">
      <div 
        className="flex items-center justify-between p-3 cursor-pointer hover:bg-gray-50"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center gap-2">
          <Icon className={`w-4 h-4 ${schema.type === "JSON" ? "text-blue-500" : "text-orange-500"}`} />
          <span className="font-medium text-gray-900">
            {label}
            {required && <span className="text-red-500 ml-1">*</span>}
          </span>
          <span className="text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded">
            {schema.type}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-500">
            {schema.body ? `${schema.body.split('\n').length} lines` : "Empty"}
          </span>
          <svg
            className={`w-4 h-4 text-gray-400 transition-transform ${isExpanded ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </div>

      {isExpanded && (
        <div className="border-t p-4 space-y-4">
          {!readOnly && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Schema Type
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleTypeChange("JSON")}
                  className={`px-3 py-2 text-sm border rounded-md ${
                    schema.type === "JSON"
                      ? "bg-blue-50 border-blue-200 text-blue-700"
                      : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  <FileCode className="w-4 h-4 inline mr-1" />
                  JSON Schema
                </button>
                <button
                  type="button"
                  onClick={() => handleTypeChange("XML")}
                  className={`px-3 py-2 text-sm border rounded-md ${
                    schema.type === "XML"
                      ? "bg-orange-50 border-orange-200 text-orange-700"
                      : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  <FileText className="w-4 h-4 inline mr-1" />
                  XML Schema
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Schema Content
              {required && <span className="text-red-500 ml-1">*</span>}
            </label>
            <textarea
              value={schema.body}
              onChange={(e) => handleBodyChange(e.target.value)}
              placeholder={
                schema.type === "JSON"
                  ? "{\n  \"type\": \"object\",\n  \"properties\": {\n    \"example\": {\n      \"type\": \"string\"\n    }\n  }\n}"
                  : "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<xs:schema xmlns:xs=\"http://www.w3.org/2001/XMLSchema\">\n  <xs:element name=\"example\" type=\"xs:string\"/>\n</xs:schema>"
              }
              rows={12}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-mono text-sm"
              disabled={readOnly}
            />
          </div>

          {schema.body && (
            <div className="text-xs text-gray-500">
              Characters: {schema.body.length} | Lines: {schema.body.split('\n').length}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default SchemaDefinitionEditor;
export type { SchemaDefinitionProps };
