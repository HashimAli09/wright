"use client";

import React, { useMemo, useRef, useEffect, useState } from "react";
import { Trash2, Plus } from "lucide-react";
import mappingFunctions from "../../res/mapping-functions.yaml";

export type RuleMode = "body" | "header";

interface TransformationRuleItemProps {
  mode: RuleMode;
  input: string;
  output: string;
  transform?: string;
  onChange: (patch: { input?: string; output?: string; transform?: string; listMappings?: ListMapping[] }) => void;
  onRemove: () => void;
  sourceOptions?: string[];
  targetOptions?: string[];
  // New props for type inference
  sourceSchema?: string | null;
  targetSchema?: string | null;
  sourceFormat?: "json" | "xml";
  targetFormat?: "json" | "xml";
  // Callback to report type validation status
  onValidationChange?: (isValid: boolean) => void;
  // List mapping support
  listMappings?: ListMapping[];
}

export interface ListMapping {
  sourceField: string;
  targetField: string;
  transform?: string;
}

// Type mapping from schema types to display types
type InferredType = "string" | "number" | "integer" | "boolean" | "array" | "object" | "any" | "date";

const fnNames: string[] = Array.isArray((mappingFunctions as any)?.functions)
  ? (mappingFunctions as any).functions.map((f: any) => String(f?.name || "")).filter(Boolean)
  : [];

// Get function definition with types
const getFunctionDef = (name: string) => {
  const functions = (mappingFunctions as any)?.functions || [];
  return functions.find((f: any) => f?.name === name);
};

// Parse transformation expression to highlight function names
const parseTransformExpression = (expression: string): { text: string; isFunction: boolean }[] => {
  if (!expression) return [];
  
  // Simple parser to identify function names
  const tokens: { text: string; isFunction: boolean }[] = [];
  const functionPattern = /([a-zA-Z_]\w*)\s*\(/g;
  let lastIndex = 0;
  let match;
  
  while ((match = functionPattern.exec(expression)) !== null) {
    // Add text before function
    if (match.index > lastIndex) {
      tokens.push({
        text: expression.slice(lastIndex, match.index),
        isFunction: false
      });
    }
    
    // Add function name (check if it's a valid function)
    const funcName = match[1];
    const isValidFunction = fnNames.includes(funcName);
    tokens.push({
      text: funcName,
      isFunction: isValidFunction
    });
    
    lastIndex = match.index + funcName.length;
  }
  
  // Add remaining text
  if (lastIndex < expression.length) {
    tokens.push({
      text: expression.slice(lastIndex),
      isFunction: false
    });
  }
  
  return tokens;
};

// Resolve $ in transformation to actual field path
const resolveTransformation = (transform: string, sourceValue: string): string => {
  if (!transform || !sourceValue) return transform || "";
  return transform.replace(/\$/g, sourceValue);
};

// Infer type from schema and field path
const inferFieldType = (
  fieldPath: string, 
  schema: string | null, 
  format: "json" | "xml" = "json"
): InferredType => {
  console.log('inferFieldType called with:', { fieldPath, schema: schema ? 'present' : 'null', format });
  if (!fieldPath || !schema) {
    console.log('inferFieldType: Missing fieldPath or schema, returning "any"');
    return "any";
  }
  
  try {
    if (format === "json") {
      const schemaObj = JSON.parse(schema);
      const isSchemaLike = (o: any) => typeof o === 'object' && (o?.$schema || o?.type || o?.properties || o?.items);
      
      // Handle JSONPath like $.field.subfield, .field.subfield, or $/field
      const pathParts = fieldPath.replace(/^\$?[\/.]?/, "").split(/[\/.]/).filter(Boolean);
      console.log('inferFieldType: pathParts:', pathParts);
      
      if (isSchemaLike(schemaObj)) {
        let current = schemaObj;
        for (const part of pathParts) {
          if (!part) continue;
          const arrayMatch = part.match(/^(.+?)\[.*\]$/);
          if (arrayMatch) {
            const fieldName = arrayMatch[1];
            if (current?.properties?.[fieldName]) {
              current = current.properties[fieldName];
              if (current?.items) {
                current = current.items;
              }
            } else {
              console.log('inferFieldType: Array field not found in schema:', fieldName);
              return "any";
            }
          } else {
            if (current?.properties?.[part]) {
              current = current.properties[part];
            } else {
              console.log('inferFieldType: Field not found in schema:', part);
              return "any";
            }
          }
        }
        
        let type = current?.type;
        if (Array.isArray(type)) {
          type = type[0];
        }
        
        console.log('inferFieldType: Final type for', fieldPath, ':', type);
        
        if (type === "string") {
          const format = current?.format;
          if (format === "date" || format === "date-time") {
            return "date";
          }
        }
        
        switch (type) {
          case "string":
          case "number":
          case "integer":
          case "boolean":
          case "array":
          case "object":
            return type as InferredType;
          case "null":
            return "any";
          default: return "any";
        }
      } else {
        // Treat as JSON instance
        let currentVal: any = schemaObj;
        for (const part of pathParts) {
          if (!part) continue;
          const arrayMatch = part.match(/^(.+?)\[.*\]$/);
          if (arrayMatch) {
            const fieldName = arrayMatch[1];
            if (currentVal && typeof currentVal === 'object' && fieldName in currentVal) {
              currentVal = (currentVal as any)[fieldName];
              if (Array.isArray(currentVal)) {
                currentVal = currentVal[0];
              } else {
                return "any";
              }
            } else {
              return "any";
            }
          } else {
            if (currentVal && typeof currentVal === 'object' && part in currentVal) {
              currentVal = (currentVal as any)[part];
            } else {
              return "any";
            }
          }
        }
        
        if (Array.isArray(currentVal)) return "array";
        if (currentVal === null || currentVal === undefined) return "any";
        const t = typeof currentVal;
        if (t === "string") {
          const s = String(currentVal);
          if (/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+\-]\d{2}:?\d{2})?)?$/.test(s)) return "date";
          return "string";
        }
        if (t === "number") return Number.isInteger(currentVal) ? "integer" : "number";
        if (t === "boolean") return "boolean";
        if (t === "object") return "object";
        return "any";
      }
    } else {
      // For XML/XSD, parse the actual schema to get proper type definitions
      console.log('inferFieldType: Parsing XML/XSD schema for field:', fieldPath);
      
      // Extract element name from path (remove leading /)
      const elementName = fieldPath.replace(/^\/+/, "").split("/").pop();
      console.log('inferFieldType: Looking for element:', elementName);
      
      if (!elementName) {
        console.log('inferFieldType: No element name found, returning string');
        return "string";
      }
      
      try {
        // Parse XSD schema to find the element type
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(schema, "application/xml");
        
        // Check for parsing errors
        const parseError = xmlDoc.querySelector("parsererror");
        if (parseError) {
          console.log('inferFieldType: XML parsing error:', parseError.textContent);
          return "string";
        }
        
        // Find the element definition
        const elements = xmlDoc.querySelectorAll("element");
        console.log('inferFieldType: Found', elements.length, 'elements in schema');
        
        for (const element of elements) {
          const name = element.getAttribute("name");
          const type = element.getAttribute("type");
          console.log('inferFieldType: Checking element:', name, 'with type:', type);
          
          if (name === elementName) {
            console.log('inferFieldType: Found matching element with type:', type);
            
            if (type) {
              // Map XSD types to our InferredType
              const xsdType = type.replace(/^xs:/, "");
              switch (xsdType) {
                case "string":
                  return "string";
                case "int":
                case "integer":
                case "long":
                case "short":
                case "byte":
                  return "integer";
                case "decimal":
                case "double":
                case "float":
                  return "number";
                case "boolean":
                  return "boolean";
                case "date":
                case "dateTime":
                case "time":
                  return "date";
                default:
                  console.log('inferFieldType: Unknown XSD type:', xsdType, 'defaulting to string');
                  return "string";
              }
            }
          }
        }
        
        console.log('inferFieldType: Element not found in schema, using fallback pattern matching');
        
        // Fallback to pattern matching only if schema parsing fails
        const lowerPath = fieldPath.toLowerCase();
        if (lowerPath.includes("date") || lowerPath.includes("time") || lowerPath.includes("timestamp")) {
          return "date";
        }
        if (lowerPath.includes("count") || lowerPath.includes("amount") || lowerPath.includes("price") || 
            lowerPath.includes("total") || lowerPath.includes("sum")) {
          return "number";
        }
        if (lowerPath.includes("id") && lowerPath.match(/id$/)) {
          return "integer";
        }
        if (lowerPath.includes("flag") || lowerPath.includes("enabled") || lowerPath.includes("active")) {
          return "boolean";
        }
        if (lowerPath.includes("list") || lowerPath.includes("array") || fieldPath.includes("[*]")) {
          return "array";
        }
        
        return "string"; // Default for XML
        
      } catch (error) {
        console.log('inferFieldType: Error parsing XSD schema:', error);
        return "string";
      }
    }
  } catch (error) {
    console.log('inferFieldType: Error parsing schema:', error);
    return "any";
  }
};

// Check if a field is a list/array type
const isListField = (
  fieldPath: string, 
  schema: string | null, 
  format: "json" | "xml" = "json"
): boolean => {
  const fieldType = inferFieldType(fieldPath, schema, format);
  const isArray = fieldType === "array";
  console.log('isListField check:', { fieldPath, fieldType, isArray, schema: schema ? 'present' : 'null' });
  return isArray;
};

// Extract list item schema for a given array field
const getListItemSchema = (
  fieldPath: string, 
  schema: string | null, 
  format: "json" | "xml" = "json"
): string | null => {
  console.log('getListItemSchema called with:', { fieldPath, schema: schema?.substring(0, 100) + '...', format });
  if (!fieldPath || !schema) {
    console.log('getListItemSchema: Missing fieldPath or schema, returning null');
    return null;
  }
  
  try {
    if (format === "json") {
      const schemaObj = JSON.parse(schema);
      const isSchemaLike = (o: any) => typeof o === 'object' && (o?.$schema || o?.type || o?.properties || o?.items);
      
      const pathParts = fieldPath.replace(/^\$?[\/.]?/, "").split(/[\/.]/).filter(Boolean);
      console.log('getListItemSchema: pathParts:', pathParts);
      let current: any = schemaObj;
      
      if (isSchemaLike(schemaObj)) {
        for (const part of pathParts) {
          if (!part) continue;
          const arrayMatch = part.match(/^(.+?)\[.*\]$/);
          if (arrayMatch) {
            const fieldName = arrayMatch[1];
            if (current?.properties?.[fieldName]) {
              current = current.properties[fieldName];
              if (current?.items) {
                current = current.items;
              }
            } else {
              console.log('getListItemSchema: Array field not found in schema:', fieldName);
              return null;
            }
          } else {
            if (current?.properties?.[part]) {
              current = current.properties[part];
            } else {
              console.log('getListItemSchema: Field not found in schema:', part);
              return null;
            }
          }
        }
        
        if (current?.type === "array") {
          if (current?.items) {
            const itemSchema = JSON.stringify(current.items);
            console.log('getListItemSchema: Found array with items schema:', itemSchema);
            return itemSchema;
          } else {
            const genericSchema = JSON.stringify({
              type: "object",
              properties: {}
            });
            console.log('getListItemSchema: Array without items schema, returning generic schema:', genericSchema);
            return genericSchema;
          }
        }
        
        console.log('getListItemSchema: Field is not an array, returning null. Current type:', current?.type);
        return null;
      } else {
        // Treat as JSON instance
        let currentVal: any = schemaObj;
        for (const part of pathParts) {
          if (!part) continue;
          const arrayMatch = part.match(/^(.+?)\[.*\]$/);
          if (arrayMatch) {
            const fieldName = arrayMatch[1];
            if (currentVal && typeof currentVal === 'object' && fieldName in currentVal) {
              currentVal = (currentVal as any)[fieldName];
              if (Array.isArray(currentVal)) {
                // We want the array value itself; leave as array and break
                break;
              } else {
                return null;
              }
            } else {
              return null;
            }
          } else {
            if (currentVal && typeof currentVal === 'object' && part in currentVal) {
              currentVal = (currentVal as any)[part];
            } else {
              return null;
            }
          }
        }
        
        if (!Array.isArray(currentVal)) {
          console.log('getListItemSchema (instance): Not an array at path');
          return null;
        }
        
        const sample = currentVal[0];
        const generateSchemaForValue = (val: any): any => {
          if (val === null || val === undefined) return { type: "null" };
          if (Array.isArray(val)) {
            return { type: "array", items: val.length ? generateSchemaForValue(val[0]) : {} };
          }
          if (typeof val === 'object') {
            const props: Record<string, any> = {};
            Object.keys(val).forEach((k) => {
              props[k] = generateSchemaForValue(val[k]);
            });
            return { type: "object", properties: props };
          }
          if (typeof val === 'string') return { type: "string" };
          if (typeof val === 'number') return { type: Number.isInteger(val) ? "integer" : "number" };
          if (typeof val === 'boolean') return { type: "boolean" };
          return { type: "string" };
        };
        const itemSchemaObj = generateSchemaForValue(sample ?? {});
        const itemSchemaStr = JSON.stringify(itemSchemaObj);
        console.log('getListItemSchema (instance): Generated item schema:', itemSchemaStr);
        return itemSchemaStr;
      }
    }
  } catch (error) {
    console.log('getListItemSchema: Error parsing schema:', error);
    return null;
  }
  
  return null;
};

// Get field options from a schema (for top-level field selection)
const getFieldOptionsFromSchema = (schema: string | null, includeArrayItems: boolean = false): string[] => {
  console.log('getFieldOptionsFromSchema called with schema:', schema?.substring(0, 100) + '...');
  if (!schema) return [];
  
  try {
    const schemaObj = JSON.parse(schema);
    const fields: string[] = [];
    
    const collectFields = (obj: any, prefix: string = "$") => {
      if (obj?.properties) {
        Object.keys(obj.properties).forEach(key => {
          const fieldPath = prefix === "$" ? `$.${key}` : `${prefix}.${key}`;
          const prop = obj.properties[key];
          
          if (prop?.type === "object" && prop?.properties) {
            // Add the object field itself
            fields.push(fieldPath);
            // Recursively collect nested fields
            collectFields(prop, fieldPath);
          } else if (prop?.type === "array") {
            // For arrays, add ONLY the array field itself (without [*])
            fields.push(fieldPath);
            // DON'T add nested array items to top-level dropdown unless explicitly requested
            // This prevents things like $.items[*].productId from appearing in main dropdown
          } else {
            // Regular fields
            fields.push(fieldPath);
          }
        });
      }
    };
    
    collectFields(schemaObj);
    console.log('getFieldOptionsFromSchema generated top-level fields:', fields);
    return fields;
  } catch {
    console.log('Error parsing schema in getFieldOptionsFromSchema');
    return [];
  }
};

// Get field options specifically for nested list item mapping
const getListItemFieldOptions = (schema: string | null): string[] => {
  console.log('getListItemFieldOptions called with schema:', schema);
  if (!schema) {
    console.log('No schema provided, returning empty array');
    return [];
  }
  
  try {
    const schemaObj = JSON.parse(schema);
    const fields: string[] = [];
    
    // Special handling for empty/generic schemas
    if (!schemaObj?.properties || Object.keys(schemaObj.properties).length === 0) {
      // Return common field patterns that users might want to use
      const fallbackFields = [
        ".id", ".name", ".value", ".code", ".description", 
        ".title", ".label", ".type", ".status", ".amount",
        ".price", ".quantity", ".date", ".created", ".updated"
      ];
      console.log('Empty/generic schema, returning fallback fields:', fallbackFields);
      return fallbackFields;
    }
    
    // Use the existing logic for schemas with defined properties
    const collectFields = (obj: any, prefix: string = "") => {
      if (obj?.properties) {
        Object.keys(obj.properties).forEach(key => {
          const fieldPath = prefix ? `${prefix}.${key}` : `.${key}`;
          const prop = obj.properties[key];
          
          if (prop?.type === "object" && prop?.properties) {
            // Add the object field itself
            fields.push(fieldPath);
            // Recursively collect nested fields
            collectFields(prop, fieldPath);
          } else if (prop?.type === "array") {
            // For arrays, add the array field itself (without [*])
            fields.push(fieldPath);
          } else {
            // Regular fields
            fields.push(fieldPath);
          }
        });
      }
    };
    
    collectFields(schemaObj);
    console.log('Schema with properties, generated fields:', fields);
    return fields;
  } catch {
    // Fallback to common field patterns
    const fallbackFields = [
      ".id", ".name", ".value", ".code", ".description", 
      ".title", ".label", ".type", ".status", ".amount",
      ".price", ".quantity", ".date", ".created", ".updated"
    ];
    console.log('Error parsing schema, returning fallback fields:', fallbackFields);
    return fallbackFields;
  }
};

// Format type for display
const formatTypeDisplay = (type: InferredType): string => {
  switch (type) {
    case "integer": return "Int";
    case "number": return "Number";
    case "string": return "String";
    case "boolean": return "Bool";
    case "array": return "Array";
    case "object": return "Object";
    case "date": return "Date";
    default: return "Any";
  }
};

const TransformationRuleItemEditor: React.FC<TransformationRuleItemProps> = ({
  mode,
  input,
  output,
  transform = "$",
  onChange,
  onRemove,
  sourceOptions = [],
  targetOptions = [],
  sourceSchema,
  targetSchema,
  sourceFormat = "json",
  targetFormat = "xml",
  onValidationChange,
  listMappings = [],
}) => {
  // Debug: Log schemas at component level
  console.log('TransformationRuleItem props:', {
    mode,
    input,
    output,
    sourceSchema: sourceSchema ? 'PRESENT' : 'NULL',
    targetSchema: targetSchema ? 'PRESENT' : 'NULL',
    sourceFormat,
    targetFormat
  });

  // State for tooltip
  const [tooltipText, setTooltipText] = useState<string>("");
  const [tooltipVisible, setTooltipVisible] = useState<boolean>(false);

  // Check if this is a list-to-list transformation
  const isSourceList = useMemo(() => 
    isListField(input, sourceSchema || null, sourceFormat), 
    [input, sourceSchema, sourceFormat]
  );
  
  const isTargetList = useMemo(() => 
    isListField(output, targetSchema || null, targetFormat), 
    [output, targetSchema, targetFormat]
  );
  
  const isListTransformation = isSourceList && isTargetList;
  
  // Add logging for list transformation detection
  console.log('TransformationRuleItem render:', {
    input,
    output,
    isSourceList,
    isTargetList,
    isListTransformation,
    sourceSchema: sourceSchema?.substring(0, 100) + '...',
    targetSchema: targetSchema?.substring(0, 100) + '...'
  });
  
  // Get list item schemas
  const sourceItemSchema = useMemo(() => 
    isSourceList ? getListItemSchema(input, sourceSchema || null, sourceFormat) : null,
    [input, sourceSchema, sourceFormat, isSourceList]
  );
  
  const targetItemSchema = useMemo(() => 
    isTargetList ? getListItemSchema(output, targetSchema || null, targetFormat) : null,
    [output, targetSchema, targetFormat, isTargetList]
  );
  
  // Get field options for list item mapping
  const sourceItemFields = useMemo(() => {
    const fields = getListItemFieldOptions(sourceItemSchema);
    console.log('sourceItemFields generated:', fields);
    console.log('sourceItemSchema:', sourceItemSchema);
    return fields;
  }, [sourceItemSchema]);
  
  const targetItemFields = useMemo(() => {
    const fields = getListItemFieldOptions(targetItemSchema);
    console.log('targetItemFields generated:', fields);
    console.log('targetItemSchema:', targetItemSchema);
    return fields;
  }, [targetItemSchema]);
  
  // Type inference for non-list transformations
  const sourceType = useMemo(() => 
    inferFieldType(input, sourceSchema || null, sourceFormat), 
    [input, sourceSchema, sourceFormat]
  );
  
  const targetType = useMemo(() => 
    inferFieldType(output, targetSchema || null, targetFormat), 
    [output, targetSchema, targetFormat]
  );
  
  // For simplicity, assume transformation preserves type unless we can infer otherwise
  const transformedType = useMemo(() => {
    // Parse simple function calls from the transform expression
    const functionMatches = (transform || "").match(/([a-zA-Z_]\w*)\s*\(/g);
    if (functionMatches) {
      // Get the outermost function (first in the expression)
      const outerFuncName = functionMatches[0]?.replace(/\s*\($/, "");
      const fnDef = getFunctionDef(outerFuncName);
      if (fnDef?.outputType) {
        return fnDef.outputType as InferredType;
      }
    }
    return sourceType;
  }, [sourceType, transform]);
  
  const typesMatch = useMemo(() => 
    isListTransformation || 
    !transform || transform.trim() === "" || // Empty transform is always valid
    targetType === transformedType || 
    targetType === "any" || 
    transformedType === "any",
    [targetType, transformedType, isListTransformation, transform]
  );

  // Report validation status to parent - use ref to prevent infinite loops
  const prevTypesMatchRef = useRef<boolean | null>(null);
  useEffect(() => {
    if (onValidationChange && prevTypesMatchRef.current !== typesMatch) {
      prevTypesMatchRef.current = typesMatch;
      onValidationChange(typesMatch);
    }
  }, [typesMatch, onValidationChange]);

  // Parse transformation for syntax highlighting
  const transformTokens = useMemo(() => 
    parseTransformExpression(transform || ""), 
    [transform]
  );

  const sourceListId = sourceOptions.length > 0 ? "source-fields-list" : undefined;
  const targetListId = targetOptions.length > 0 ? "target-fields-list" : undefined;

  // Handle source field click/focus
  const handleSourceFieldClick = () => {
    console.log('=== SOURCE FIELD DROPDOWN OPTIONS ===');
    console.log('Source Format:', sourceFormat);
    console.log('Source Options Count:', sourceOptions.length);
    console.log('Source Options:', sourceOptions);
    console.log('=== END SOURCE FIELD OPTIONS ===');
  };

  // Handle input field change with auto-population of transform field
  const handleInputChange = (value: string) => {
    onChange({ input: value });
    
    // Auto-populate transform field with "$" if it's empty and this is not a list transformation
    // Only auto-populate if the field was previously empty (not just whitespace)
    if (value && !isListTransformation && (!transform || transform.trim() === "")) {
      onChange({ input: value, transform: "$" });
    }
  };

  // Handle target field click/focus
  const handleTargetFieldClick = () => {
    console.log('=== TARGET FIELD DROPDOWN OPTIONS ===');
    console.log('Target Format:', targetFormat);
    console.log('Target Options Count:', targetOptions.length);
    console.log('Target Options:', targetOptions);
    console.log('=== END TARGET FIELD OPTIONS ===');
  };

  // Suggestions for function names based on input
  const matchingFunctions = useMemo(() => {
    const q = (transform || "").trim();
    if (!q) return fnNames;
    const name = q.split(/\(|\s/)[0] || "";
    return fnNames.filter((f) => f.toLowerCase().includes(name.toLowerCase()));
  }, [transform]);

  // Handle transformation change
  const handleTransformChange = (value: string) => {
    onChange({ transform: value });
  };
  
  // Handle list mapping changes
  const handleListMappingChange = (index: number, field: keyof ListMapping, value: string) => {
    const newListMappings = [...listMappings];
    newListMappings[index] = { ...newListMappings[index], [field]: value };
    onChange({ listMappings: newListMappings });
  };
  
  const addListMapping = () => {
    const newListMappings = [...listMappings, { sourceField: "", targetField: "", transform: "$" }];
    onChange({ listMappings: newListMappings });
  };
  
  const removeListMapping = (index: number) => {
    const newListMappings = listMappings.filter((_, i) => i !== index);
    onChange({ listMappings: newListMappings });
  };

  // Tooltip handlers
  const showTooltip = (text: string) => {
    setTooltipText(text);
    setTooltipVisible(true);
  };

  const hideTooltip = () => {
    setTooltipVisible(false);
  };

  return (
    <>
      <div className="space-y-3">
        <div className="flex gap-2 items-center">
          {/* Source Field */}
          <div className="flex-1">
            <div className="relative group">
              <input
                className="w-full border rounded px-2 py-1 text-sm"
                value={input}
                list={sourceListId}
                placeholder={mode === "body" ? "Input" : "X-Source-Header"}
                onChange={(e) => handleInputChange(e.target.value)}
                onClick={handleSourceFieldClick}
                onFocus={handleSourceFieldClick}
                onMouseEnter={() => showTooltip(input || "No value")}
                onMouseLeave={hideTooltip}
              />
            </div>
          </div>
          
          {/* Transformation Field (hidden for list transformations) */}
          {!isListTransformation && (
            <div className="flex-1">
              <div className="relative group">
                <input
                  className="w-full border border-gray-200 dark:border-[rgb(52_52_52)] rounded px-2 py-1 text-sm font-mono bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                  value={transform || ""}
                  onChange={(e) => handleTransformChange(e.target.value)}
                  placeholder="$ or function($)"
                  list="function-suggestions"
                  style={{
                    background: 'transparent',
                    position: 'relative',
                    zIndex: 2
                  }}
                  onMouseEnter={() => showTooltip(transform || "No value")}
                  onMouseLeave={hideTooltip}
                />
                {/* Syntax highlighting overlay */}
                <div className="absolute inset-0 px-2 py-1 text-sm font-mono pointer-events-none overflow-hidden whitespace-nowrap" style={{ zIndex: 1 }}>
                  {transformTokens.map((token, idx) => (
                    <span
                      key={idx}
                      className={token.isFunction ? "text-blue-600 dark:text-blue-400 font-semibold" : "text-transparent"}
                    >
                      {token.text}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
          
          {/* Target Field */}
          <div className="flex-1">
            <div className="relative group">
              <input
                className="w-full border rounded px-2 py-1 text-sm"
                value={output}
                list={targetListId}
                placeholder={mode === "body" ? "Output" : "X-Target-Header"}
                onChange={(e) => onChange({ output: e.target.value })}
                onClick={handleTargetFieldClick}
                onFocus={handleTargetFieldClick}
                onMouseEnter={() => showTooltip(output || "No value")}
                onMouseLeave={hideTooltip}
              />
            </div>
          </div>
          
          {/* Remove Button - Small icon button */}
          <div className="flex-shrink-0">
            <button 
              className="p-1 text-red-600 rounded hover:bg-red-50 transition-colors duration-200" 
              onClick={onRemove}
              title="Remove rule"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* List Item Mapping Section */}
        {isListTransformation && (
          <div className="mt-3">
            <div className="flex items-center justify-end mb-3">
              <button
                onClick={addListMapping}
                className="flex items-center gap-1 px-2 py-1 text-xs text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded border border-gray-200 transition-colors"
              >
                <Plus className="w-3 h-3" />
                Add Field Mapping
              </button>
            </div>
            
            {listMappings.length === 0 && (
              <div className="text-xs text-gray-500 py-2 text-center">
                No field mappings defined. Click "Add Field Mapping" to start mapping list item fields.
              </div>
            )}
            
            <div className="space-y-3">
              {listMappings.map((mapping, index) => (
                <div key={index} className="flex items-center gap-3 px-3 py-1">
                  {/* Source Item Field */}
                  <div className="flex-1">
                    <input
                      className="w-full border rounded px-2 py-1 text-xs"
                      value={mapping.sourceField}
                      placeholder="Source field (e.g., .id)"
                      list="source-item-fields"
                      onChange={(e) => handleListMappingChange(index, 'sourceField', e.target.value)}
                    />
                  </div>
                  
                  {/* Transformation */}
                  <div className="flex-1">
                    <div className="relative">
                      <input
                        className="w-full border rounded px-2 py-1 text-xs font-mono"
                        value={mapping.transform || ""}
                        placeholder="Transform (e.g., $ or function($))"
                        onChange={(e) => handleListMappingChange(index, 'transform', e.target.value)}
                        style={{
                          background: 'transparent',
                          position: 'relative',
                          zIndex: 2
                        }}
                      />
                      {/* Syntax highlighting overlay */}
                      <div className="absolute inset-0 px-2 py-1 text-xs font-mono pointer-events-none overflow-hidden whitespace-nowrap" style={{ zIndex: 1 }}>
                        {parseTransformExpression(mapping.transform || "").map((token, idx) => (
                          <span
                            key={idx}
                            className={token.isFunction ? "text-blue-600 dark:text-blue-400 font-semibold" : "text-transparent"}
                          >
                            {token.text}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                  
                  {/* Target Item Field */}
                  <div className="flex-1">
                    <input
                      className="w-full border rounded px-2 py-1 text-xs"
                      value={mapping.targetField}
                      placeholder="Target field (e.g., .cityId)"
                      list="target-item-fields"
                      onChange={(e) => handleListMappingChange(index, 'targetField', e.target.value)}
                    />
                  </div>
                  
                  {/* Remove Button */}
                  <div className="flex-shrink-0">
                    <button
                      onClick={() => removeListMapping(index)}
                      className="p-1 text-red-600 rounded hover:bg-red-50 transition-colors"
                      title="Remove field mapping"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            
            {/* Datalists for item field suggestions */}
            <datalist id="source-item-fields">
              {sourceItemFields.map((field) => (
                <option key={field} value={field} />
              ))}
            </datalist>
            <datalist id="target-item-fields">
              {targetItemFields.map((field) => (
                <option key={field} value={field} />
              ))}
            </datalist>
          </div>
        )}

        {/* Type mismatch warning (for non-list transformations) */}
        {!typesMatch && !isListTransformation && (
          <div className="mt-2 p-2 bg-red-50 border border-red-200 rounded text-xs text-red-700">
            ⚠️ Type mismatch: {formatTypeDisplay(transformedType)} → {formatTypeDisplay(targetType)}
          </div>
        )}
        
        {/* Datalists for main field suggestions with improved width handling */}
        <datalist id={sourceListId} className="w-full">
          {sourceOptions.map((option) => (
            <option key={option} value={option} className="whitespace-normal break-words" />
          ))}
        </datalist>
        <datalist id={targetListId} className="w-full">
          {targetOptions.map((option) => (
            <option key={option} value={option} className="whitespace-normal break-words" />
          ))}
        </datalist>
      </div>

      {/* Datalist for function suggestions */}
      <datalist id="function-suggestions">
        {matchingFunctions.map((fn) => (
          <option key={fn} value={`${fn}($)`} />
        ))}
      </datalist>

      {/* Fixed tooltip container at bottom left of viewport */}
      <div 
        className={`fixed bottom-4 left-4 px-3 py-2 bg-gray-800 text-white text-sm rounded shadow-lg transition-opacity duration-200 pointer-events-none z-[99999] ${
          tooltipVisible ? 'opacity-100' : 'opacity-0'
        }`}
        style={{ maxWidth: '300px', wordBreak: 'break-word' }}
      >
        {tooltipText}
      </div>
    </>
  );
};

export default TransformationRuleItemEditor;
