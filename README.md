# Wright - Service-to-Service Mapping Configuration Builder

A comprehensive web application for building and managing adapter service mapping configurations between different API systems (SOAP, REST). This utility enables developers to create, edit, and validate complex transformation mappings with a visual interface and real-time validation.

## Overview

The Wright application is designed to simplify the creation of adapter service configurations that transform data between different API formats and protocols. It provides an intuitive interface for defining:

- **Service Mappings**: Transformations between SOAP and REST APIs, or REST-to-REST
- **Schema Definitions**: Request/response schemas in XML (XSD) and JSON formats
- **Transformation Rules**: Field-level mappings with built-in transformation functions
- **Template Management**: Reusable schema templates for common patterns
- **Validation**: Real-time schema validation and compliance checking

## Core Concepts

### Document Structure

The mapping configuration follows a hierarchical structure:

```yaml
version: 1
root: # Root group containing all mappings
  - type: group
    title: "Service Group"
    children:
      - type: mapping
        kind: "SOAP-to-REST"
        source: # Source API definition
        target: # Target API definition
        transformations: # Field mapping rules
```

### Mapping Types

- **SOAP-to-REST**: Transform SOAP web service calls to REST API endpoints
- **REST-to-REST**: Transform between different REST API formats

### Enable/Disable System

- **Mapping Toggle**: Enable or disable mappings with a checkbox
- **Visual Feedback**: Disabled mappings show reduced opacity in tree view
- **Default State**: New mappings are enabled by default

### Schema Support

- **XML Schemas**: XSD definitions for SOAP services
- **JSON Schemas**: JSON Schema for REST APIs
- **Templates**: Reusable schema patterns with placeholder substitution

### Functions Management

- **Centralized Functions**: All transformation functions are defined in `src/res/mapping-functions.yaml`
- **No Duplication**: Functions are no longer duplicated in individual mapping files
- **Easy Maintenance**: Update functions in one place to apply across all mappings
- **Runtime Loading**: Functions are loaded at runtime from the centralized file

### Transformation System

- **Field Mapping**: Direct field-to-field transformations
- **Function Library**: Built-in transformation functions (encryption, formatting, etc.) managed separately in `mapping-functions.yaml`
- **Path Expressions**: XPath for XML, JSONPath for JSON
- **List Mappings**: Array element transformations with horizontal layout and visual flow indicators

## Architecture

### Directory Structure

```
wright/
├── src/
│   ├── app/                    # Next.js app router
│   │   ├── api/               # Server-side API endpoints
│   │   │   ├── file/          # File CRUD operations
│   │   │   ├── files/         # File listing
│   │   │   ├── mappings/      # Mapping file operations
│   │   │   └── schemas/       # Schema loading
│   │   ├── globals.css        # Global styles
│   │   ├── layout.tsx         # Root layout component
│   │   └── page.tsx           # Main page
│   ├── components/
│   │   ├── definitions/       # Core mapping components
│   │   │   ├── Mapping.tsx    # Main mapping editor
│   │   │   ├── Group.tsx      # Group management
│   │   │   ├── Transformations.tsx # Transformation rules
│   │   │   ├── SchemaDefinition.tsx # Schema editors
│   │   │   └── ...            # Other definition components
│   │   ├── dialogs/           # Modal dialogs
│   │   ├── MappingStudio.tsx  # Main application orchestrator
│   │   ├── FilesList.tsx      # File management
│   │   └── TopBar.tsx         # Application header
│   ├── domain/                # Type definitions
│   │   ├── Types.ts           # Core interfaces
│   │   └── DerivedTypes.ts    # Extended types
│   ├── lib/                   # Utilities
│   ├── res/                   # Resources
│   │   └── mapping-functions.yaml # Built-in functions
│   └── schemas/               # JSON schemas
│       └── adapter-mapping.schema.json # Configuration schema
├── workspace/                 # User mapping files
└── scripts/                   # Utility scripts
```

### Key Components

#### MappingStudio.tsx
- **Main Application**: Coordinates all components and manages application state
- **File Management**: Handles multiple open files with tabbed interface
- **Validation**: Real-time schema validation and error reporting

#### Mapping.tsx
- **Mapping Editor**: Comprehensive interface for editing mapping configurations
- **Schema Management**: XML/JSON schema editing with template support
- **Transformation Rules**: Visual editor for field mappings and transformations
 - **Title Editing**: Mapping titles are user-defined. Double-click the title to edit. New mappings default to "New Mapping".

#### Transformations.tsx
- **Rule Management**: Header and body transformation rules
- **Function Integration**: Built-in transformation function support
- **Validation**: Type checking and path validation

### Type System

The application uses TypeScript interfaces defined in `src/domain/Types.ts`:

- **Document**: Root configuration container
- **Group**: Hierarchical organization of mappings
- **Mapping**: Individual service transformation definition
- **Transformations**: Field-level mapping rules
- **SchemaDefinition**: Request/response schema definitions
- **FunctionDefinition**: Available transformation functions
- **ResponseItem**: Single response per side; includes `id`, optional `status`, `schema`, and `transformations` (no `code`)

## Features

### Core Functionality

- **Visual Mapping Editor**: Intuitive interface for creating service mappings
- **Schema Management**: Support for XML (XSD) and JSON schemas
- **Template System**: Reusable schema patterns with placeholder substitution
- **Real-time Validation**: JSON Schema validation with immediate feedback
- **Function Library**: Built-in transformation functions for common operations
- **Enable/Disable**: Toggle mapping functionality with visual feedback

### Transformation Functions

The system includes a comprehensive library of transformation functions:

- **Data Manipulation**: `upper()`, `lower()`, `trim()`, `concat()`
- **Mathematical**: `sum()`, `avg()`, `min()`, `max()`
- **Array Operations**: `map()`, `filter()`, `reduce()`, `unique()`
- **String Processing**: `substring()`, `replace()`, `split()`, `join()`
- **Encryption**: `RSADecrypt()`, `AESEncrypt()`
- **Date Handling**: `toIsoString()`
- **Conditional**: `coalesce()`, `default()`

### List Mapping System

Advanced array transformation capabilities for complex data structures:

- **Horizontal Layout**: Clean, intuitive interface with visual flow indicators
- **Field Mapping**: Map individual array element fields with transformation rules
- **Visual Flow**: Arrow indicators showing data transformation direction
- **Nested Validation**: Type checking for array element transformations
- **Auto-detection**: Automatically detects list-to-list transformations
- **Schema Inference**: Extracts array item schemas for field suggestions

#### List Mapping Example

```yaml
transformations:
  bodyRules:
    - input: "$.users[*]"
      output: "$.customers[*]"
      listMappings:
        - sourceField: ".id"
          targetField: ".customerId"
          transform: "toString($)"
        - sourceField: ".name"
          targetField: ".fullName"
          transform: "upper($)"
        - sourceField: ".email"
          targetField: ".contactEmail"
          transform: "lower($)"
```

### Schema Templates

Reusable schema patterns that can be applied to multiple mappings:

- **Request Wrappers**: Common request envelope patterns
- **Response Wrappers**: Standard response structures
- **Placeholder Support**: Dynamic content substitution

## Usage

### Creating a New Mapping

1. **Open the Application**: Navigate to the main interface
2. **Create File**: Use the "New" button to create a mapping configuration
3. **Define Structure**: Set up groups and mappings in the hierarchical structure
4. **Set Title**: New mappings start as "New Mapping"; double-click the title to rename
5. **Configure Source**: Define the source API (SOAP or REST)
6. **Configure Target**: Define the target API format
7. **Set Transformations**: Define field-level mapping rules
8. **Validate**: Check schema compliance and transformation validity

### Mapping Configuration Example

```yaml
version: 1
root:
  - id: "user-mapping"
    type: "mapping"
    title: "User Profile Transformation"
    kind: "SOAP-to-REST"
    source:
      type: "SOAP"
      soapAction: "tem:GetUserProfile"
      path: "/user-service"
      request:
        schema:
          type: "XML"
          body: "<xs:schema>...</xs:schema>"
      response:
        id: "<uuid>"
        status: ""
        schema:
          type: "XML"
          body: "<xs:schema>...</xs:schema>"
    target:
      type: "REST"
      method: "POST"
      path: "/api/users"
      request:
        schema:
          type: "JSON"
          body: '{"$schema": "http://json-schema.org/draft-07/schema#", ...}'
      response:
        id: "<uuid>"
        status: "200"
        schema:
          type: "JSON"
          body: '{"type":"object"}'
    transformations:
      inputId: "source-request-id"
      outputId: "target-request-id"
      bodyRules:
        - input: "/UserName"
          output: "$.username"
        - input: "/Email"
          output: "$.email"
          transform: "lower($)"
```

### Schema Templates

Templates provide reusable patterns for common API structures:

```yaml
templates:
  - id: "standard-response"
    title: "Standard API Response"
    schema:
      type: "JSON"
      body: |
        {
          "success": true,
          "data": {{PAYLOAD_PLACEHOLDER}},
          "message": "Operation completed successfully"
        }
    placeholderPath: "$.data"
```

## API Endpoints

- `GET /api/files` - List available mapping files
- `GET /api/file?path=...` - Read file content
- `PUT /api/file?path=...` - Save file content
- `POST /api/file` - Create new file
- `DELETE /api/file?path=...` - Delete file
- `GET /api/schemas` - Load schema files
- `GET/POST /api/mappings` - Mapping operations

## Technology Stack

- **Frontend**: Next.js 15, React 18, TypeScript
- **Styling**: Tailwind CSS with custom design system
- **Validation**: JSON Schema validation (AJV)
- **File Processing**: YAML parsing and generation
- **UI Components**: Lucide React icons, custom form components
- **Development**: ESLint, PostCSS, TypeScript strict mode

## Getting Started

### Prerequisites

- Node.js 18+
- npm or yarn

### Installation

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```

4. Open [http://localhost:3001](http://localhost:3001) in your browser

### First Steps

1. **Create a Mapping File**: Use the "New" button to create your first configuration
2. **Define Groups**: Organize your mappings into logical groups
3. **Add Mappings**: Create individual service transformations
4. **Configure Schemas**: Define request/response formats
5. **Set Transformations**: Map fields and apply transformations
6. **Validate**: Check your configuration for errors

## Development

### Project Structure

- **Component Architecture**: Modular React components with clear separation of concerns
- **Type Safety**: Comprehensive TypeScript interfaces for all data structures
- **State Management**: React hooks for local state and prop drilling for shared state
- **Validation**: Real-time schema validation using JSON Schema

### Adding New Features

- **New Transformation Functions**: Add to `src/res/mapping-functions.yaml`
- **Component Extensions**: Extend existing components in `src/components/definitions/`
- **Type Extensions**: Update interfaces in `src/domain/Types.ts`
- **Schema Validation**: Modify `src/schemas/adapter-mapping.schema.json`

### Testing

The application includes validation scripts and schema compliance checking:

```bash
# Validate mapping files
npm run validate

# Check schema compliance
npm run schema-check
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Ensure all tests pass
5. Submit a pull request

## License

This project is licensed under the MIT License.
