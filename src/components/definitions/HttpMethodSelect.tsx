import React from "react";

const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;

const methodColor: Record<string, string> = {
  GET: "text-green-700",
  POST: "text-blue-700",
  PUT: "text-amber-700",
  PATCH: "text-yellow-700",
  DELETE: "text-red-700",
  HEAD: "text-gray-700",
  OPTIONS: "text-purple-700",
};

interface HttpMethodSelectProps {
  value: string;
  onChange: (v: string) => void;
  label?: string;
}

const HttpMethodSelect: React.FC<HttpMethodSelectProps> = ({ value, onChange }) => (
  <select
    className={`mt-1 border rounded px-2 py-1 w-28 ${methodColor[value] || "text-gray-900"}`}
    value={value || ""}
    onChange={(e) => onChange(e.target.value)}
  >
    <option value="" disabled>Select</option>
    {HTTP_METHODS.map((m) => (
      <option key={m} value={m}>{m}</option>
    ))}
  </select>
);

export default HttpMethodSelect;
