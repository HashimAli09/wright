"use client";

import React, { useState } from "react";
import { ArrowRightLeft, Plus, X, Settings, Trash2 } from "lucide-react";
import TransformationRuleItemEditor, { type ListMapping } from "./TransformationRuleItem";

// Re-export the TransformationRule interface to match component expectations
export interface TransformationRule {
  input: string;
  output?: string | null;
  transform?: string | null;
  listMappings?: ListMapping[];
}

export interface Transformations {
  inputId: string;
  outputId: string;
  rules: TransformationRule[];
}

interface TransformationsProps {
  transformations: Transformations;
  onChange: (transformations: Transformations) => void;
  readOnly?: boolean;
  sourceOptions?: string[];
  targetOptions?: string[];
  sourceSchema?: string | null;
  targetSchema?: string | null;
  sourceFormat?: "json" | "xml";
  targetFormat?: "json" | "xml";
}

const TransformationsEditor: React.FC<TransformationsProps> = ({
  transformations,
  onChange,
  readOnly = false,
  sourceOptions = [],
  targetOptions = [],
  sourceSchema,
  targetSchema,
  sourceFormat = "json",
  targetFormat = "json",
}) => {
  const [activeTab, setActiveTab] = useState<"body">("body");

  const handleInputIdChange = (inputId: string) => {
    onChange({
      ...transformations,
      inputId,
    });
  };

  const handleOutputIdChange = (outputId: string) => {
    onChange({
      ...transformations,
      outputId,
    });
  };

  const handleBodyRulesChange = (rules: TransformationRule[]) => {
    onChange({
      ...transformations,
      rules,
    });
  };

  const addRule = () => {
    const newRule: TransformationRule = {
      input: "",
      output: "",
      transform: "$",
      listMappings: [],
    };
    handleBodyRulesChange([...(transformations.rules || []), newRule]);
  };

  const updateRule = (index: number, patch: Partial<TransformationRule>) => {
    const rules = transformations.rules || [];
    const updated = [...rules];
    updated[index] = { ...updated[index], ...patch };
    handleBodyRulesChange(updated);
  };

  const removeRule = (index: number) => {
    const rules = transformations.rules || [];
    const updated = rules.filter((_, i) => i !== index);
    handleBodyRulesChange(updated);
  };

  const currentRules = transformations.rules || [];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <ArrowRightLeft className="w-5 h-5 text-blue-500" />
        <h3 className="text-lg font-medium text-gray-900">Transformations</h3>
      </div>

      {/* Mapping IDs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-gray-50 rounded-lg">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Input ID
          </label>
          <input
            type="text"
            value={transformations.inputId}
            onChange={(e) => handleInputIdChange(e.target.value)}
            placeholder="source-request-id"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            disabled={readOnly}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Output ID
          </label>
          <input
            type="text"
            value={transformations.outputId}
            onChange={(e) => handleOutputIdChange(e.target.value)}
            placeholder="target-request-id"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            disabled={readOnly}
          />
        </div>
      </div>

      {/* No tabs: single rules list */}

      {/* Rules Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-md font-medium text-gray-900">Transformation Rules</h4>
          {!readOnly && (
            <button
              type="button"
              onClick={() => addRule()}
              className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded border border-gray-200 transition-colors focus:ring-2 focus:ring-gray-500"
            >
              <Plus className="w-4 h-4" />
              Add Rule
            </button>
          )}
        </div>

        {currentRules.length === 0 ? (
          <div className="text-center py-8 text-gray-500 border-2 border-dashed border-gray-200 rounded-lg">
            <Settings className="w-12 h-12 mx-auto mb-4 text-gray-300" />
            <p>No {activeTab} transformation rules yet.</p>
            {!readOnly && (
              <p className="text-sm mt-2">Click "Add Rule" to create one.</p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {currentRules.map((rule, index) => (
              <TransformationRuleItemEditor
                key={index}
                mode={"body"}
                input={rule.input}
                output={rule.output || ""}
                transform={rule.transform || "$"}
                listMappings={rule.listMappings || []}
                onChange={(patch) => updateRule(index, patch)}
                onRemove={() => removeRule(index)}
                sourceOptions={sourceOptions}
                targetOptions={targetOptions}
                sourceSchema={sourceSchema}
                targetSchema={targetSchema}
                sourceFormat={sourceFormat}
                targetFormat={targetFormat}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default TransformationsEditor;
export type { TransformationsProps };
