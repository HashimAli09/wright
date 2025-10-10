#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import YAML from 'yaml'
// Use Ajv 2020-12 to validate schemas with $schema: 2020-12
import Ajv2020 from 'ajv/dist/2020.js'
import addFormats from 'ajv-formats'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

function loadJson(filePath) {
  const data = fs.readFileSync(filePath, 'utf8')
  return JSON.parse(data)
}

function loadYaml(filePath) {
  const data = fs.readFileSync(filePath, 'utf8')
  return YAML.parse(data)
}

function printUsage() {
  console.error('Usage: npm run validate:mappings -- <mappings.yaml>')
}

async function main() {
  const fileArg = process.argv.slice(2)[0] || 'mappings.yaml'
  const workspace = process.cwd()
  const mappingsPath = path.isAbsolute(fileArg) ? fileArg : path.join(workspace, fileArg)
  const schemaPath = path.join(workspace, 'src', 'schemas', 'adapter-mapping.schema.json')

  if (!fs.existsSync(mappingsPath)) {
    console.error(`Mappings file not found: ${mappingsPath}`)
    printUsage()
    process.exit(1)
  }

  if (!fs.existsSync(schemaPath)) {
    console.error(`Schema file not found: ${schemaPath}`)
    process.exit(1)
  }

  const schema = loadJson(schemaPath)
  const mappings = loadYaml(mappingsPath)

  const ajv = new Ajv2020({ allErrors: true, strict: false })
  addFormats(ajv)
  const validate = ajv.compile(schema)
  const valid = validate(mappings)

  if (valid) {
    console.log('OK: mappings.yaml is valid')
    process.exit(0)
  } else {
    console.error('ERROR: mappings.yaml failed validation:')
    for (const err of validate.errors || []) {
      console.error(` - ${err.instancePath} ${err.message}`)
    }
    process.exit(2)
  }
}

main().catch((e) => {
  console.error('Validation failed with exception:', e)
  process.exit(3)
})
