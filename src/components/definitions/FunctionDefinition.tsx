"use client";

import React, { useState } from "react";
import { X, Plus, Code, FileText } from "lucide-react";
import { FunctionDefinition } from "../../domain/Types";

interface FunctionDefinitionProps {
  function: FunctionDefinition;
  onChange: (updatedFunction: FunctionDefinition) => void;
  onRemove?: () => void;
  readOnly?: boolean;
}

interface FunctionDefinitionListProps {
  functions: FunctionDefinition[];
  onChange: (functions: FunctionDefinition[]) => void;
  readOnly?: boolean;
}

const FunctionDefinitionEditor: React.FC<FunctionDefinitionProps> = ({
  function: func,
  onChange,
  onRemove,
  readOnly = false,
}) => {
  const handleFieldChange = (field: keyof FunctionDefinition, value: string | null) => {
    onChange({
      ...func,
      [field]: value,
    });
  };

  return (
    <div className="border rounded-lg p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Code className="w-4 h-4 text-blue-500" />
          <span className="font-medium text-gray-900">Function Definition</span>
        </div>
        {!readOnly && onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="p-1 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded"
            title="Remove function"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Function Name *
          </label>
          <input
            type="text"
            value={func.title}
            onChange={(e) => handleFieldChange("title", e.target.value)}
            placeholder="e.g., formatDate"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            disabled={readOnly}
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Signature *
          </label>
          <input
            type="text"
            value={func.signature}
            onChange={(e) => handleFieldChange("signature", e.target.value)}
            placeholder="e.g., formatDate(date: string, format: string): string"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            disabled={readOnly}
            required
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Description *
        </label>
        <textarea
          value={func.description}
          onChange={(e) => handleFieldChange("description", e.target.value)}
          placeholder="Describe what this function does..."
          rows={2}
          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          disabled={readOnly}
          required
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Input Type
          </label>
          <input
            type="text"
            value={func.inputType || ""}
            onChange={(e) => handleFieldChange("inputType", e.target.value || null)}
            placeholder="e.g., string, number, object"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            disabled={readOnly}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Output Type
          </label>
          <input
            type="text"
            value={func.outputType || ""}
            onChange={(e) => handleFieldChange("outputType", e.target.value || null)}
            placeholder="e.g., string, number, object"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            disabled={readOnly}
          />
        </div>
      </div>
    </div>
  );
};

const FunctionDefinitionList: React.FC<FunctionDefinitionListProps> = ({
  functions,
  onChange,
  readOnly = false,
}) => {
  const addFunction = () => {
    const newFunction: FunctionDefinition = {
      id: crypto.randomUUID(),
      title: "",
      signature: "",
      description: "",
      inputType: null,
      outputType: null,
    };
    onChange([...functions, newFunction]);
  };

  const updateFunction = (index: number, updatedFunction: FunctionDefinition) => {
    const updated = [...functions];
    updated[index] = updatedFunction;
    onChange(updated);
  };

  const removeFunction = (index: number) => {
    const updated = functions.filter((_, i) => i !== index);
    onChange(updated);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileText className="w-5 h-5 text-blue-500" />
          <h3 className="text-lg font-medium text-gray-900">Function Definitions</h3>
        </div>
        {!readOnly && (
          <button
            type="button"
            onClick={addFunction}
            className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded border border-gray-200 transition-colors focus:ring-2 focus:ring-gray-500"
          >
            <Plus className="w-4 h-4" />
            Add Function
          </button>
        )}
      </div>

      {functions.length === 0 ? (
        <div className="text-center py-8 text-gray-500">
          <Code className="w-12 h-12 mx-auto mb-4 text-gray-300" />
          <p>No function definitions yet.</p>
          {!readOnly && (
            <p className="text-sm mt-2">Click "Add Function" to create one.</p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {functions.map((func, index) => (
            <FunctionDefinitionEditor
              key={index}
              function={func}
              onChange={(updated) => updateFunction(index, updated)}
              onRemove={!readOnly ? () => removeFunction(index) : undefined}
              readOnly={readOnly}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default FunctionDefinitionEditor;
export { FunctionDefinitionList };
export type { FunctionDefinitionProps, FunctionDefinitionListProps };
