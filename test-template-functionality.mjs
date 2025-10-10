#!/usr/bin/env node

/**
 * Test script to verify template field functionality
 */

import fs from 'fs';
import yaml from 'js-yaml';

console.log('🧪 Testing Template Field Functionality');
console.log('=====================================');

// Load the sample mappings file
const mappingsPath = './workspace/sample-mappings.yaml';
if (!fs.existsSync(mappingsPath)) {
  console.error('❌ Sample mappings file not found:', mappingsPath);
  process.exit(1);
}

const mappingsContent = fs.readFileSync(mappingsPath, 'utf8');
const mappings = yaml.load(mappingsContent);

console.log('✅ Loaded sample mappings file');

// Test 1: Check if template field exists in schema
const schemaPath = './src/schemas/adapter-mapping.schema.json';
if (!fs.existsSync(schemaPath)) {
  console.error('❌ Schema file not found:', schemaPath);
  process.exit(1);
}

const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
const responseItemDefinition = schema.definitions?.ResponseItem;

if (!responseItemDefinition) {
  console.error('❌ ResponseItem definition not found in schema');
  process.exit(1);
}

const hasTemplateField = responseItemDefinition.properties?.template;
const hasSchemaTemplateField = responseItemDefinition.properties?.schemaTemplate;

console.log('📋 Schema Validation:');
console.log(`   template field: ${hasTemplateField ? '✅ Present' : '❌ Missing'}`);
console.log(`   schemaTemplate field: ${hasSchemaTemplateField ? '✅ Present' : '❌ Missing'}`);

if (!hasTemplateField) {
  console.error('❌ template field missing from ResponseItem schema');
  process.exit(1);
}

// Test 2: Check if templates exist in the mappings file
const templates = mappings.templates || [];
console.log('📚 Templates found:', templates.length);

templates.forEach((template, index) => {
  console.log(`   ${index + 1}. ${template.name} (${template.id})`);
  console.log(`      Description: ${template.description || 'No description'}`);
  console.log(`      Placeholder: ${template.placeholderPath}`);
});

// Test 3: Check for usage of template fields in mappings
let regularTemplateUsages = 0;
let schemaTemplateUsages = 0;

function scanForTemplateUsages(obj, path = '') {
  if (typeof obj !== 'object' || obj === null) return;
  
  if (Array.isArray(obj)) {
    obj.forEach((item, index) => scanForTemplateUsages(item, `${path}[${index}]`));
    return;
  }
  
  for (const [key, value] of Object.entries(obj)) {
    const currentPath = path ? `${path}.${key}` : key;
    
    if (key === 'template' && typeof value === 'string' && value.trim() !== '') {
      regularTemplateUsages++;
      console.log(`   📎 Regular template usage at ${currentPath}: ${value}`);
    }
    
    if (key === 'schemaTemplate' && typeof value === 'string' && value.trim() !== '') {
      schemaTemplateUsages++;
      console.log(`   🔗 Schema template usage at ${currentPath}: ${value}`);
    }
    
    scanForTemplateUsages(value, currentPath);
  }
}

console.log('🔍 Scanning for template field usage...');
scanForTemplateUsages(mappings);

console.log('📊 Template Usage Summary:');
console.log(`   Regular template usages: ${regularTemplateUsages}`);
console.log(`   Schema template usages: ${schemaTemplateUsages}`);

// Test 4: Validate that template IDs reference existing templates
const templateIds = new Set(templates.map(t => t.id));
let invalidReferences = 0;

function validateTemplateReferences(obj, path = '') {
  if (typeof obj !== 'object' || obj === null) return;
  
  if (Array.isArray(obj)) {
    obj.forEach((item, index) => validateTemplateReferences(item, `${path}[${index}]`));
    return;
  }
  
  for (const [key, value] of Object.entries(obj)) {
    const currentPath = path ? `${path}.${key}` : key;
    
    if ((key === 'template' || key === 'schemaTemplate') && typeof value === 'string' && value.trim() !== '') {
      if (!templateIds.has(value)) {
        console.log(`   ❌ Invalid template reference at ${currentPath}: ${value}`);
        invalidReferences++;
      } else {
        console.log(`   ✅ Valid template reference at ${currentPath}: ${value}`);
      }
    }
    
    validateTemplateReferences(value, currentPath);
  }
}

console.log('🔗 Validating template references...');
validateTemplateReferences(mappings);

if (invalidReferences > 0) {
  console.log(`❌ Found ${invalidReferences} invalid template reference(s)`);
} else {
  console.log('✅ All template references are valid');
}

// Final summary
console.log('\n🏁 Test Summary:');
console.log('================');
console.log(`✅ Schema has template field: ${hasTemplateField ? 'YES' : 'NO'}`);
console.log(`✅ Schema has schemaTemplate field: ${hasSchemaTemplateField ? 'YES' : 'NO'}`);
console.log(`📚 Templates defined: ${templates.length}`);
console.log(`📎 Regular template usages: ${regularTemplateUsages}`);
console.log(`🔗 Schema template usages: ${schemaTemplateUsages}`);
console.log(`❌ Invalid references: ${invalidReferences}`);

const overallSuccess = hasTemplateField && hasSchemaTemplateField && invalidReferences === 0;
console.log(`\n${overallSuccess ? '🎉' : '❌'} Overall test result: ${overallSuccess ? 'PASS' : 'FAIL'}`);

if (!overallSuccess) {
  process.exit(1);
}
