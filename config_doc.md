# Adapter Configuration File Documentation

## Overview

The adapter configuration file is a YAML-based specification that defines how to transform data between different API formats (e.g., SOAP to REST, XML to JSON). This document describes the complete structure and provides examples for creating adapter configurations.

## File Structure

```yaml
version: 1
root:
  - id: root-group
    type: group
    title: root
    children: []
functions: []

```

## Core Components

### 1. Version
- **Field**: `version`
- **Type**: `integer`
- **Description**: Configuration file version (currently 1)
- **Required**: Yes

### 2. Root Configuration
- **Field**: `root`
- **Type**: `array`
- **Description**: Array of root-level groups containing the adapter mappings
- **Required**: Yes

### 3. Functions
- **Field**: `functions`
- **Type**: `array`
- **Description**: Array of transformation functions available for use in mappings
- **Required**: No



## Group Structure

Groups are organizational containers that can hold other groups or mappings.

```yaml
- id: group-id
  type: group
  title: "Group Title"
  children: []
```

### Group Properties
- **id**: Unique identifier for the group
- **type**: Must be "group"
- **title**: Human-readable name for the group
- **children**: Array of child groups or mappings

## Mapping Structure

Mappings define the actual data transformation rules between source and target systems.

```yaml
- id: mapping-id
  type: mapping
  title: "Mapping Title"
  description: "Mapping description"
  kind: "SOAP-to-REST"
  source: {}
  target: {}
```

### Mapping Properties
- **id**: Unique identifier for the mapping
- **type**: Must be "mapping"
- **title**: Human-readable name for the mapping
- **description**: Detailed description of what the mapping does
- **kind**: Type of transformation (e.g., "SOAP-to-REST", "REST-to-REST")
- **source**: Source system configuration
- **target**: Target system configuration

## Source Configuration

The source configuration defines the input system's characteristics.

```yaml
source:
  type: "SOAP" | "REST"
  method: "GET" | "POST" | "PUT" | "DELETE"
  soapAction: "namespace:action"  # Only for SOAP
  path: "api/endpoint"
  request: {}
  responses: []
```

### Source Properties
- **type**: Protocol type ("SOAP" or "REST")
- **method**: HTTP method
- **soapAction**: SOAP action (required for SOAP type)
- **path**: API endpoint path
- **request**: Request schema definition
- **responses**: Array of possible response schemas

## Target Configuration

The target configuration defines the output system's characteristics.

```yaml
target:
  type: "REST"
  method: "POST"
  path: "api/v1/endpoint"
  request: {}
  responses: []
  transformations: {}
```

### Target Properties
- **type**: Protocol type (typically "REST")
- **method**: HTTP method
- **path**: API endpoint path
- **request**: Request schema definition
- **responses**: Array of possible response schemas
- **transformations**: Data transformation rules

## Schema Definitions

Schemas define the structure of requests and responses.

```yaml
schema:
  type: "XML" | "JSON"
  body: "schema-content"
```

### Schema Properties
- **type**: Data format ("XML" or "JSON")
- **body**: The actual schema content (XML Schema or JSON Schema)

## Transformation Rules

Transformations define how data flows from source to target.

```yaml
transformations:
  inputId: "source-request-id"
  outputId: "target-request-id"
  headerRules: []
  bodyRules: []
```

### Transformation Properties
- **inputId**: ID of the source request schema
- **outputId**: ID of the target request schema
- **headerRules**: Array of header transformation rules
- **bodyRules**: Array of body transformation rules

### Body Rules Structure

```yaml
bodyRules:
  - input: "/source/path"
    output: ".target.path"
    transform: "transformation-function($)"
```

#### Body Rule Properties
- **input**: XPath or JSONPath to source data
- **output**: JSONPath to target data
- **transform**: Transformation function to apply (use `$` for input value)

## Function Definitions

Functions define reusable transformation logic.

```yaml
functions:
  - id: "function-id"
    title: "Function Title"
    name: "functionName"
    signature: "functionName(param)"
    description: "Function description"
    inputType: "string"
    outputType: "string"
```

### Function Properties
- **id**: Unique identifier for the function
- **title**: Human-readable name
- **name**: Function name used in transformations
- **signature**: Function signature with parameters
- **description**: What the function does
- **inputType**: Expected input data type
- **outputType**: Expected output data type

## Response Mappings

Response mappings define how to handle different response scenarios.

```yaml
responses:
  - id: "response-id"
    code: "response-code"
    status: "http-status"
    schema: {}
```

### Response Properties
- **id**: Unique identifier for the response
- **code**: Business response code
- **status**: HTTP status code
- **schema**: Response schema definition

## Complete Example

Here's a complete example based on the sample mappings:

```yaml
version: 1
root:
  - id: root-group
    type: group
    title: root
    children:
      - id: 7b8c9d0e-1f2a-3b4c-5d6e-7f8a9b0c1d2e
        type: group
        title: mb-jsblintegration.ermispk
        children:
          - id: 2e8c4a7b-9f1d-4c3e-8b2a-7d6e5c4b3a2f
            type: mapping
            title: ZindigiLoginAuthenticationRequest_To_account_v1_customeraccount_login
            description: Map user profile data from Nova to ZBox
            kind: SOAP-to-REST
            source:
              type: SOAP
              method: POST
              soapAction: tem:ZindigiLoginAuthenticationRequest
              path: js-blb-integration-tunnel
              request:
                id: abd7e539-624c-4f69-8706-80416d2a43c3
                schema:
                  type: XML
                  body: |
                    <xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema">
                      <!-- XML Schema content -->
                    </xs:schema>
              responses:
                - id: 7e2a1c2d-3e4f-5a6b-b7e8-c7a22e4d4f7a
                  code: "013042"
                  status: "200"
                  schema:
                    type: XML
                    body: |
                      <!-- Response XML Schema -->
            target:
              type: REST
              method: POST
              path: account/v1/customeraccount/login
              request:
                id: 7c9e2b1a-4f6d-8c3e-9a2e-1b2a3c4d5e6f
                schema:
                  type: JSON
                  body: |
                    {
                      "$schema": "http://json-schema.org/draft-07/schema#",
                      "type": "object"
                      <!-- JSON Schema content -->
                    }
              transformations:
                inputId: abd7e539-624c-4f69-8706-80416d2a43c3
                outputId: 7c9e2b1a-4f6d-8c3e-9a2e-1b2a3c4d5e6f
                headerRules: []
                bodyRules:
                  - input: /MobileNumber
                    output: .data.payLoad.mobileNumber
                    transform: $
                  - input: /PIN
                    output: .data.payLoad.pin
                    transform: AESEncrypt(RSADecrypt($))
              responses:
                - id: "200"
                  code: "015014"
                  status: "400"
                  schema:
                    type: JSON
                    body: |
                      <!-- Response JSON Schema -->
functions:
  - id: 550e8400-e29b-41d4-a716-446655440001
    title: RSA Decrypt Function
    name: RSADecrypt
    signature: RSADecrypt(cipherText)
    description: Decrypt with RSA (keyed in runtime)
    inputType: string
    outputType: string
  - id: 550e8400-e29b-41d4-a716-446655440002
    title: AES Encrypt Function
    name: AESEncrypt
    signature: AESEncrypt(plainText)
    description: Encrypt with AES (keyed in runtime)
    inputType: string
    outputType: string

```

## Best Practices

1. **Unique IDs**: Ensure all IDs are unique across the configuration
2. **Descriptive Titles**: Use clear, descriptive titles for groups and mappings
3. **Schema Validation**: Validate XML and JSON schemas before deployment
4. **Function Reusability**: Create reusable functions for common transformations
5. **Error Handling**: Define appropriate error handling strategies
6. **Documentation**: Provide clear descriptions for complex mappings
7. **Testing**: Test transformations with sample data before production use

## Validation Rules

- All required fields must be present
- IDs must be unique across the entire configuration
- Schema types must be valid ("XML" or "JSON")
- HTTP methods must be valid ("GET", "POST", "PUT", "DELETE")
- Transformation paths must reference valid schema IDs
- Function names in transformations must exist in the functions array

## Extension Points

The configuration format is designed to be extensible:
- Additional protocol types can be added
- New transformation function types can be introduced
- Custom metadata fields can be added to any component
- Version compatibility ensures backward compatibility







