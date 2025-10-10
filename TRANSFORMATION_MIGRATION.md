## Transformation Mapping Migration — Discussion Summary

### Context
- We will remove `Transformations` and `TransformationRule` from `src/schemas/adapter-mapping.schema.json` and embed transformation metadata directly inside the request/response schemas.
- Goals per rule: capture input schema id, source field path, and transformation expression.

### JSON Schema proposal
- Use custom keywords that validators ignore (`x-*`).
- Per-scalar field: `x-transform` with `sourceSchemaId`, `sourcePath`, `expr`.
- For arrays: attach an `x-collection` to the target array and per-item `x-transform` on each item field.

```json
{
  "$id": "https://example.com/schemas/target-wallet-statement.json",
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "x-sourceSchemaId": "nova-wallet-statement-v1",
  "properties": {
    "Rrn": { "type": ["string","null"], "x-transform": { "sourcePath": "/reterivalReferenceNumber", "pathType": "json-pointer", "expr": "$" } },
    "ResponseCode": { "type": ["string","null"], "x-transform": { "sourcePath": "/responseCode", "pathType": "json-pointer", "expr": "mapCode($)" } },
    "ResponseDescription": { "type": ["string","null"], "x-transform": { "sourcePath": "/message", "pathType": "json-pointer", "expr": "$" } },
    "ResponseDateTime": { "type": ["string","null"], "x-transform": { "sourcePath": "/transactionDate", "pathType": "json-pointer", "expr": "$" } },

    "DigiWalletStatement": {
      "type": "array",
      "x-collection": { "sourcePath": "/payLoad", "pathType": "json-pointer" },
      "items": {
        "type": "object",
        "properties": {
          "id":    { "type": ["string","null"], "x-transform": { "sourcePath": "customerId",       "expr": "$" } },
          "code":  { "type": ["string","null"], "x-transform": { "sourcePath": "transactionCode",  "expr": "$" } },
          "name":  { "type": ["string","null"], "x-transform": { "sourcePath": "productName",      "expr": "$" } },
          "amount":{ "type": ["string","null"], "x-transform": { "sourcePath": "transactionAmount","expr": "$" } },
          "date":  { "type": ["string","null"], "x-transform": { "sourcePath": "transactionDate",  "expr": "$" } },
          "type":  { "type": ["string","null"], "x-transform": { "sourcePath": "type",             "expr": "$" } },
          "label": { "type": ["string","null"], "x-transform": { "sourcePath": "productName",      "expr": "$" } }
        },
        "required": []
      }
    }
  }
}
```

Notes
- `x-sourceSchemaId` can be set at the schema root to avoid repeating it on each field.
- `sourcePath` uses JSON Pointer for JSON inputs; for XML inputs set `pathType: "xpath"` and provide an XPath.

### XSD (XML Schema) proposal
- Use `xs:annotation/xs:appinfo` with a custom namespace (e.g., `map`), attached to target elements.
- For arrays, annotate the repeating container with `map:list` (source array path), and annotate child elements with `map:field`.

```xml
<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"
           xmlns:map="https://jsbl.com/ns/mapping"
           targetNamespace="https://example.com/ns/target"
           elementFormDefault="qualified">

  <xs:annotation>
    <xs:appinfo>
      <map:defaults sourceSchemaId="nova-wallet-statement-v1" pathType="json-pointer"/>
    </xs:appinfo>
  </xs:annotation>

  <xs:element name="Rrn" type="xs:string" minOccurs="0">
    <xs:annotation><xs:appinfo>
      <map:field sourcePath="/reterivalReferenceNumber" pathType="json-pointer" expr="$"/>
    </xs:appinfo></xs:annotation>
  </xs:element>

  <xs:element name="ResponseCode" type="xs:string" minOccurs="0">
    <xs:annotation><xs:appinfo>
      <map:field sourcePath="/responseCode" pathType="json-pointer" expr="mapCode($)"/>
    </xs:appinfo></xs:annotation>
  </xs:element>

  <xs:element name="DigiWalletStatement">
    <xs:annotation>
      <xs:appinfo>
        <map:list sourcePath="/payLoad" pathType="json-pointer"/>
      </xs:appinfo>
    </xs:annotation>
    <xs:complexType>
      <xs:sequence>
        <xs:element name="id" type="xs:string" minOccurs="0">
          <xs:annotation><xs:appinfo>
            <map:field sourcePath="customerId" expr="$"/>
          </xs:appinfo></xs:annotation>
        </xs:element>
        <xs:element name="code" type="xs:string" minOccurs="0">
          <xs:annotation><xs:appinfo>
            <map:field sourcePath="transactionCode" expr="$"/>
          </xs:appinfo></xs:annotation>
        </xs:element>
        <xs:element name="name" type="xs:string" minOccurs="0">
          <xs:annotation><xs:appinfo>
            <map:field sourcePath="productName" expr="$"/>
          </xs:appinfo></xs:annotation>
        </xs:element>
        <xs:element name="amount" type="xs:string" minOccurs="0">
          <xs:annotation><xs:appinfo>
            <map:field sourcePath="transactionAmount" expr="$"/>
          </xs:appinfo></xs:annotation>
        </xs:element>
        <xs:element name="date" type="xs:string" minOccurs="0">
          <xs:annotation><xs:appinfo>
            <map:field sourcePath="transactionDate" expr="$"/>
          </xs:appinfo></xs:annotation>
        </xs:element>
        <xs:element name="type" type="xs:string" minOccurs="0">
          <xs:annotation><xs:appinfo>
            <map:field sourcePath="type" expr="$"/>
          </xs:appinfo></xs:annotation>
        </xs:element>
        <xs:element name="label" type="xs:string" minOccurs="0">
          <xs:annotation><xs:appinfo>
            <map:field sourcePath="productName" expr="$"/>
          </xs:appinfo></xs:annotation>
        </xs:element>
      </xs:sequence>
    </xs:complexType>
  </xs:element>
  
</xs:schema>
```

### Array/list semantics
- One target array item is produced for each source item at `x-collection.sourcePath` (JSON) or `map:list@sourcePath` (XSD).
- Within `items.properties` (JSON) or within the repeated element’s children (XSD), `sourcePath` is relative to the current source item.

### Migration steps
- Remove `definitions.Transformations` and `definitions.TransformationRule` from `src/schemas/adapter-mapping.schema.json`.
- Keep `SchemaDefinition.body` unchanged; embed mapping metadata inside the schema body (JSON or XSD) using the keywords above.
- Update runtime to read `x-transform`/`x-collection` (JSON) and `map:*` (XSD) instead of `transformations.rules`.
- Update UI (e.g., `TransformationsDialog`, `BodyContent`) to edit annotations on the schema directly, not separate rule lists.

### Notes
- Custom keywords are ignored by standard validators, preserving schema validity.
- `pathType` supports `json-pointer` and `xpath` to address JSON or XML inputs, respectively.


