export interface Transformations {
  inputId: string;
  outputId: string;
  rules: TransformationRule[];
}

export interface TransformationRule {
  input: string;
  output?: string | null;
  transform?: string | null;
  listMappings?: TransformationRule[];
}



export interface SchemaDefinition {
  type: "XML" | "JSON";
  body: string;
}

export interface ResponseItem {
  id: string;
  status?: string;
  schema?: SchemaDefinition;
  transformations?: Transformations;
  [key: string]: any; // additionalProperties: true in schema
}

export interface RequestItem {
  schema: SchemaDefinition;
  transformations?: Transformations;
}

export interface Mapping {
  id: string;
  type?: "mapping";
  enabled?: boolean;
  title?: string;
  description?: string;
  kind: "SOAP-to-REST" | "REST-to-REST";
  source: {
    type?: "SOAP" | "REST";
    soapAction?: string;
    method: String,
    path?: string;
    request: RequestItem;
    response?: ResponseItem;
  };
  targets: Array<{
    type?: "SOAP" | "REST";
    soapAction?: string;
    method: String,
    path?: string;
    request: RequestItem;
    response?: ResponseItem;
  }>;
}

export interface Group {
  id: string;
  type: "group";
  title?: string;
  description?: string;
  children: (any | Group)[]; // Using any to avoid circular import with Mapping
}


export interface FunctionDefinition {
  id: string;
  title: string;
  signature: string;
  description: string;
  inputType: string | null;
  outputType: string | null;
}





export interface Document {
  version?: number;
  root: any[] | Group;
}




