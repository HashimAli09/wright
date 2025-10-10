// filepath: /Users/hashim/hashline-workspace/wright/src/components/definitions/RequestTypeToggle.tsx
"use client";

import React from "react";

export type RequestType = "REST" | "SOAP";

interface RequestTypeToggleProps {
  value: RequestType;
  onChange: (v: RequestType) => void;
}

const RequestTypeToggle: React.FC<RequestTypeToggleProps> = ({ value, onChange }) => {
  return (
    <div className="inline-flex border rounded overflow-hidden text-sm">
      {(["REST", "SOAP"] as RequestType[]).map((t) => (
        <button
          key={t}
          className={`px-2 py-1 ${value === t ? "bg-gray-100 text-gray-900 border border-gray-300" : "bg-white text-gray-700 hover:bg-gray-50 border border-gray-200"}`}
          onClick={() => onChange(t)}
          type="button"
        >
          {t}
        </button>
      ))}
    </div>
  );
};

export default RequestTypeToggle;
