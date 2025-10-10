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
  headerRules: TransformationRule[];
  bodyRules: TransformationRule[];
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
  const [activeTab, setActiveTab] = useState<"header" | "body">("body");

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

  const handleHeaderRulesChange = (headerRules: TransformationRule[]) => {
    onChange({
      ...transformations,
      headerRules,
    });
  };

  const handleBodyRulesChange = (bodyRules: TransformationRule[]) => {
    onChange({
      ...transformations,
      bodyRules,
    });
  };

  const addRule = (type: "header" | "body") => {
    const newRule: TransformationRule = {
      input: "",
      output: "",
      transform: "$",
      listMappings: [],
    };

    if (type === "header") {
      handleHeaderRulesChange([...transformations.headerRules, newRule]);
    } else {
      handleBodyRulesChange([...transformations.bodyRules, newRule]);
    }
  };

  const updateRule = (type: "header" | "body", index: number, patch: Partial<TransformationRule>) => {
    const rules = type === "header" ? transformations.headerRules : transformations.bodyRules;
    const updated = [...rules];
    updated[index] = { ...updated[index], ...patch };

    if (type === "header") {
      handleHeaderRulesChange(updated);
    } else {
      handleBodyRulesChange(updated);
    }
  };

  const removeRule = (type: "header" | "body", index: number) => {
    const rules = type === "header" ? transformations.headerRules : transformations.bodyRules;
    const updated = rules.filter((_, i) => i !== index);

    if (type === "header") {
      handleHeaderRulesChange(updated);
    } else {
      handleBodyRulesChange(updated);
    }
  };

  const currentRules = activeTab === "header" ? transformations.headerRules : transformations.bodyRules;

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

      {/* Tab Navigation */}
      <div className="border-b border-gray-200">
        <div className="flex gap-4">
          <button
            type="button"
            onClick={() => setActiveTab("header")}
            className={`py-2 px-1 border-b-2 font-medium text-sm ${
              activeTab === "header"
                ? "border-blue-500 text-blue-600"
                : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
            }`}
          >
            Header Rules ({transformations.headerRules.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("body")}
            className={`py-2 px-1 border-b-2 font-medium text-sm ${
              activeTab === "body"
                ? "border-blue-500 text-blue-600"
                : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
            }`}
          >
            Body Rules ({transformations.bodyRules.length})
          </button>
        </div>
      </div>

      {/* Rules Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-md font-medium text-gray-900">
            {activeTab === "header" ? "Header" : "Body"} Transformation Rules
          </h4>
          {!readOnly && (
            <button
              type="button"
              onClick={() => addRule(activeTab)}
              className="flex items-center gap-2 px-3 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:ring-2 focus:ring-blue-500"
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
                mode={activeTab}
                input={rule.input}
                output={rule.output || ""}
                transform={rule.transform || "$"}
                listMappings={rule.listMappings || []}
                onChange={(patch) => updateRule(activeTab, index, patch)}
                onRemove={() => removeRule(activeTab, index)}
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
