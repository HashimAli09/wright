"use client";

import React, { useState } from "react";
import { Globe, Code, Settings } from "lucide-react";
import SchemaDefinitionEditor from "./SchemaDefinition";

import TransformationsEditor from "./Transformations";
import type { RequestItem, SchemaDefinition, Transformations } from "../../domain/Types";

interface RequestObjectProps {
  request: RequestItem;
  onChange: (request: RequestItem) => void;
  readOnly?: boolean;
}

const RequestObjectEditor: React.FC<RequestObjectProps> = ({
  request,
  onChange,
  readOnly = false,
}) => {
  const [activeTab, setActiveTab] = useState<"basic" | "schema" | "transformations">("basic");

  const handleFieldChange = (field: keyof RequestItem, value: any) => {
    onChange({
      ...request,
      [field]: value,
    });
  };

  const handleSchemaChange = (schema: SchemaDefinition) => {
    handleFieldChange("schema", schema);
  };

  const handleTransformationsChange = (transformations: Transformations) => {
    handleFieldChange("transformations", transformations);
  };



  const tabs = [
    { key: "basic" as const, label: "Basic Info", icon: Globe },
    { key: "schema" as const, label: "Schema", icon: Code },
    { key: "transformations" as const, label: "Transformations", icon: Settings },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Globe className="w-5 h-5 text-blue-500" />
        <h3 className="text-lg font-medium text-gray-900">Request Object</h3>
      </div>

      {/* Tab Navigation */}
      <div className="border-b border-gray-200">
        <div className="flex gap-4">
          {tabs.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`flex items-center gap-2 py-2 px-1 border-b-2 font-medium text-sm ${
                activeTab === key
                  ? "border-blue-500 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      <div className="pt-4">
        {activeTab === "basic" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Removed Request ID field since 'id' is not present in RequestItem */}
            </div>

          </div>
        )}

        {activeTab === "schema" && (
          <div>
            <SchemaDefinitionEditor
              schema={request.schema}
              onChange={handleSchemaChange}
              label="Request Schema"
              required
              readOnly={readOnly}
            />
          </div>
        )}

        {activeTab === "transformations" && (
          <div>
            {request.transformations ? (
              <TransformationsEditor
                transformations={request.transformations as any}
                onChange={handleTransformationsChange as any}
                readOnly={readOnly}
              />
            ) : (
              <div className="text-center py-8 text-gray-500">
                <Settings className="w-12 h-12 mx-auto mb-4 text-gray-300" />
                <p>No transformations configured.</p>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      const defaultTransformations: Transformations = {
                        inputId: "",
                        outputId: "",
                        rules: [],
                      };
                      handleTransformationsChange(defaultTransformations);
                    }}
                    className="mt-2 px-4 py-2 text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded border border-gray-200 transition-colors"
                  >
                    Add Transformations
                  </button>
                )}
              </div>
            )}
          </div>
        )}


      </div>
    </div>
  );
};

export default RequestObjectEditor;
export type { RequestObjectProps };
