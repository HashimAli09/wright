import React from "react";

const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;

const methodColor: Record<string, string> = {
  GET: "text-green-700 dark:text-green-400",
  POST: "text-blue-700 dark:text-blue-400",
  PUT: "text-amber-700 dark:text-amber-400",
  PATCH: "text-yellow-700 dark:text-yellow-400",
  DELETE: "text-red-700 dark:text-red-400",
  HEAD: "text-gray-700 dark:text-gray-400",
  OPTIONS: "text-purple-700 dark:text-purple-400",
};

interface HttpMethodSelectProps {
  value: string;
  onChange: (v: string) => void;
  label?: string;
  className?: string;
}

const HttpMethodSelect: React.FC<HttpMethodSelectProps> = ({ value, onChange, className }) => (
  <select
    className={`border border-gray-300 dark:border-gray-600 px-2 py-1 w-full bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 ${methodColor[value] || "text-gray-900 dark:text-gray-100"} ${className || "rounded"}`}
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
