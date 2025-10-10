## UI/UX and Functionality Updates Summary

### BodyContent (Schema Raw/Preview)
- Added Raw/Preview toggle (default: Preview). Switching to Raw auto-prettifies content.
- Preview renders JSON Schema/XSD as a collapsible tree-table with infinite-width dividers (no zebra rows, no header).
- Field display: "fieldName:type" left-aligned (name in blue, type gray with reduced opacity); right side shows value or transform inputs.
- Collapse/expand for containers; visibility recomputes correctly. XML traversal fixed to include nested inline/referenced complex types and arrays.
- Default/transform behavior:
  - For transform-enabled previews, each row shows a merged control: [ path | expression ].
  - Path dropdown defaults to `#default` (gray-coded). Clearing the path reverts to `#default` on blur.
  - Objects/complex types: no inputs shown. Arrays: only the path dropdown is shown (no expression).
  - Expression highlights function names and supports long values with horizontal scrolling.
  - When path is `#default` in schema-edit mode, editing the expression updates the field default in the schema (JSON/XSD).
- Usability
  - Hover tooltip (bottom-left) shows full path/expression/default.
  - Buttons changed to small Raw/Preview pills (light selected state, no borders).

### Transform Source Options
- Transform dropdown options derive from the paired input schema:
  - JSON Schemas → JSON paths (e.g., `$.field.subfield`).
  - XML/XSD → element paths (e.g., `/Root/Child/Item`).

### Mapping Editor (Method/Path and Labels)
- Source/Target labels set to bold, consistent font.
- Merged HTTP method and path into a single inline control: `Label [ Method | Path… ]`.
  - Method segment narrow, fixed width; path fills remaining width.
  - Kept original comfortable height; increased font size for readability.
- Response HTTP status input height unchanged (as requested).

### Inputs Chip (Transformations Context)
- For transform-enabled editors, added an "inputs: [count]" chip next to the Transformations button.
- Hover shows resolved input role(s) using the requested notation:
  - Target Request editor: `src.req`
  - Source Response editor: `tar.res`

### Styling Tweaks
- Reduced dropdown width for transform path to 120px; expression min-width 150px, grows horizontally with scroll.
- Preview background matches Raw (light gray); removed beautify icon in favor of toggle.
- Table row dividers render fully across horizontal scroll.

### Notes / Future Hooks
- To persist per-row transform inputs as rules, expose a callback like `onTransformRowChange(keyPath, { input, expression })` and connect it to your mapping model.
- Inputs chip currently shows a single input per context; can be extended to multiple inputs with multiline hover.


