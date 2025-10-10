/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs'
import path from 'node:path'
import YAML from 'yaml'
import jsonata from 'jsonata'
import { DOMParser } from '@xmldom/xmldom'
// @ts-ignore - xpath doesn't have types
import xpath from 'xpath'

// Minimal runtime hooks skeleton for future engine
export type Mapping = any

export interface SourceRequest {
  protocol?: 'REST' | 'SOAP'
  method?: string
  path?: string
  headers?: Record<string, string>
  query?: Record<string, string | number | boolean>
  body?: any
  rawXml?: string
}

export interface HttpRequest {
  method: string
  url: string
  headers?: Record<string, string>
  body?: any
}

export interface HttpResponse<T = any> {
  status: number
  headers: Record<string, string>
  body: T
}

let cachedMappings: any | null = null
let cachedMtime = 0

export function loadMappings(): any {
  const mappingsPath = path.join(process.cwd(), 'mappings.yaml')
  const stat = fs.statSync(mappingsPath)
  if (!cachedMappings || stat.mtimeMs !== cachedMtime) {
    const text = fs.readFileSync(mappingsPath, 'utf-8')
    cachedMappings = YAML.parse(text)
    cachedMtime = stat.mtimeMs
  }
  return cachedMappings
}

function resolveSecret(ref?: string): string {
  if (!ref) return ''
  // Prefer SECRET_<REF>, else env[REF]
  const envKey = `SECRET_${ref}`
  if (process.env[envKey]) return String(process.env[envKey])
  if (process.env[ref]) return String(process.env[ref])
  return ''
}

function registerFunctions(expr: any, context: any) {
  // Dates/strings/math/helpers
  expr.registerFunction('toIsoString', function (args: any[]) {
    const v = args && args[0]
    if (v == null) return null
    try { return new Date(v as any).toISOString() } catch { return null }
  })
  expr.registerFunction('sum', function (args: any[]) {
    const arr = (args && args[0]) as any[]
    if (!Array.isArray(arr)) return 0
    return arr.reduce((a, b) => a + (Number(b) || 0), 0)
  })
  expr.registerFunction('avg', function (args: any[]) {
    const arr = (args && args[0]) as any[]
    if (!Array.isArray(arr) || arr.length === 0) return 0
    const s = arr.reduce((a, b) => a + (Number(b) || 0), 0)
    return s / arr.length
  })
  expr.registerFunction('min', function (args: any[]) {
    const arr = (args && args[0]) as any[]
    if (!Array.isArray(arr) || arr.length === 0) return null
    return Math.min(...arr.map((x: any) => Number(x)))
  })
  expr.registerFunction('max', function (args: any[]) {
    const arr = (args && args[0]) as any[]
    if (!Array.isArray(arr) || arr.length === 0) return null
    return Math.max(...arr.map((x: any) => Number(x)))
  })
  expr.registerFunction('coalesce', function (args: any[]) {
    for (const v of args) { if (v !== null && v !== undefined && !(typeof v === 'string' && v.length === 0)) return v }
    return null
  })
  expr.registerFunction('default', function (args: any[]) {
    const x = args?.[0]
    const def = args?.[1]
    if (x === null || x === undefined || (typeof x === 'string' && x.length === 0)) return def
    return x
  })
  expr.registerFunction('upper', (args: any[]) => args?.[0] == null ? null : String(args[0]).toUpperCase())
  expr.registerFunction('lower', (args: any[]) => args?.[0] == null ? null : String(args[0]).toLowerCase())
  expr.registerFunction('trim', (args: any[]) => args?.[0] == null ? null : String(args[0]).trim())
  expr.registerFunction('concat', (args: any[]) => args?.map((x: any) => x == null ? '' : String(x)).join(''))
  expr.registerFunction('substring', (args: any[]) => {
    const s = args?.[0] == null ? '' : String(args[0])
    const start = Number(args?.[1] || 0)
    const len = args?.[2] != null ? Number(args[2]) : undefined
    return len != null ? s.substring(start, start + len) : s.substring(start)
  })
  expr.registerFunction('replace', (args: any[]) => {
    const s = args?.[0] == null ? '' : String(args[0])
    const pat = String(args?.[1] || '')
    const repl = String(args?.[2] || '')
    try { return s.replace(new RegExp(pat, 'g'), repl) } catch { return s.split(pat).join(repl) }
  })
  expr.registerFunction('split', (args: any[]) => String(args?.[0] || '').split(String(args?.[1] || ',')))
  expr.registerFunction('join', (args: any[]) => Array.isArray(args?.[0]) ? (args[0] as any[]).join(String(args?.[1] || ',')) : '')
  expr.registerFunction('unique', (args: any[]) => Array.isArray(args?.[0]) ? Array.from(new Set(args[0] as any[])) : [])
  expr.registerFunction('sortBy', (args: any[]) => {
    const arr = Array.isArray(args?.[0]) ? [...(args[0] as any[])] : []
    const key = String(args?.[1] || '')
    const order = String(args?.[2] || 'asc')
    arr.sort((a: any, b: any) => {
      const av = a?.[key]; const bv = b?.[key]
      if (av === bv) return 0
      return (av > bv ? 1 : -1) * (order === 'desc' ? -1 : 1)
    })
    return arr
  })
  expr.registerFunction('map', (args: any[]) => {
    const arr = Array.isArray(args?.[0]) ? (args[0] as any[]) : []
    const prop = String(args?.[1] || '')
    return arr.map((x: any) => x?.[prop])
  })
  expr.registerFunction('filter', (args: any[]) => {
    const arr = Array.isArray(args?.[0]) ? (args[0] as any[]) : []
    const prop = String(args?.[1] || '')
    const val = args?.[2]
    return arr.filter((x: any) => x?.[prop] === val)
  })
  expr.registerFunction('reduce', (args: any[]) => {
    const arr = Array.isArray(args?.[0]) ? (args[0] as any[]) : []
    const init = args?.[1]
    const prop = String(args?.[2] || '')
    return arr.reduce((acc: any, x: any) => (acc + (Number(x?.[prop]) || 0)), init || 0)
  })
  expr.registerFunction('RSADecrypt', function () {
    return '[decrypted]'
  })
  expr.registerFunction('AESEncrypt', function () {
    return '[encrypted]'
  })
  // XPath helper: xpath("/path") -> string | array<string>
  expr.registerFunction('xpath', function (args: any[]) {
    try {
      const xp = String(args?.[0] || '')
      const dom = context?.dom
      const ns = context?.namespaces || {}
      if (!xp || !dom) return null
      const select = xpath.useNamespaces(ns)
      const nodes = select(xp, dom) as any
      const toText = (n: any) => (typeof n === 'string' ? n : (n?.textContent ?? n?.nodeValue ?? ''))
      if (Array.isArray(nodes)) {
        if (nodes.length === 0) return null
        const out = nodes.map(toText).filter((v) => v != null)
        return out.length <= 1 ? (out[0] ?? null) : out
      }
      return toText(nodes)
    } catch { return null }
  })
}

async function evalExpression<T = any>(expression: string, context: any): Promise<T> {
  // Support pipe syntax: <expr> | fn()
  const pipeIdx = expression.indexOf('|')
  let exprStr = expression.trim()
  if (pipeIdx > -1) {
    const left = exprStr.slice(0, pipeIdx).trim()
    const right = exprStr.slice(pipeIdx + 1).trim()
    const call = right.endsWith(')') ? right : `${right}()`
    exprStr = `${call.replace('()', `(${left})`)}`
  }
  // Allow optional leading '=' for expressions
  if (exprStr.startsWith('=')) exprStr = exprStr.slice(1).trim()

  const expr = jsonata(exprStr)
  registerFunctions(expr, context)
  const out = expr.evaluate(context)
  return (out && typeof (out as any).then === 'function') ? await out : (out as T)
}

function isExpr(v: any): v is string {
  return typeof v === 'string' && (v.trim().startsWith('$.') || v.trim().startsWith('=') || v.includes('|') || v.startsWith('xpath('))
}

async function mapObject(template: any, context: any): Promise<any> {
  if (template == null) return template
  if (typeof template === 'string') {
    return isExpr(template) ? await evalExpression(template, context) : template
  }
  if (Array.isArray(template)) {
    const arr = [] as any[]
    for (const t of template) arr.push(await mapObject(t, context))
    return arr
  }
  if (typeof template === 'object') {
    const out: any = {}
    for (const [k, v] of Object.entries(template)) {
      out[k] = await mapObject(v as any, context)
    }
    return out
  }
  return template
}

function compilePathRegex(pattern: string) {
  const names: string[] = []
  const regex = pattern
    .replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')
    .replace(/\\\{(.*?)\\\}/g, (_m, p1) => {
      names.push(p1)
      return '([^/]+)'
    })
  return { re: new RegExp(`^${regex}$`), names }
}

function extractPathParams(pattern: string, actual: string): Record<string, string> | null {
  const { re, names } = compilePathRegex(pattern)
  const m = actual.match(re)
  if (!m) return null
  const params: Record<string, string> = {}
  names.forEach((n, i) => (params[n] = decodeURIComponent(m[i + 1])))
  return params
}

function resolveBaseUrl(baseUrlKey: string): string {
  // Env variable naming: MAPPINGS_BASEURLS as JSON or BASEURL_<KEY>
  const json = process.env.MAPPINGS_BASEURLS
  if (json) {
    try {
      const map = JSON.parse(json)
      if (map[baseUrlKey]) return String(map[baseUrlKey])
    } catch {}
  }
  const envKey = `BASEURL_${baseUrlKey}`
  if (process.env[envKey]) return String(process.env[envKey])
  return ''
}

export function selectMapping(src: SourceRequest): { mapping: Mapping; context: any } | null {
  const doc = loadMappings()
  const mappings: Mapping[] = doc?.mappings || []

  if (src.protocol === 'SOAP' || typeof src.rawXml === 'string') {
    const xml = src.rawXml || (typeof src.body === 'string' ? src.body : '')
    if (!xml) return null
    const dom = new DOMParser().parseFromString(xml, 'text/xml')
    for (const m of mappings) {
      if (m.kind !== 'soap-to-rest') continue
      const ns = m.source?.namespaces || {}
      const select = xpath.useNamespaces(ns)
      const node = select(m.source?.envelope?.bodyRootXPath, dom as any) as any
      if (node && ((Array.isArray(node) && node.length > 0) || (!Array.isArray(node) && node))) {
        const ctx = { src: { headers: src.headers || {}, xml }, dom, namespaces: ns }
        return { mapping: m, context: ctx }
      }
    }
    return null
  }

  // REST selection by method+path
  for (const m of mappings) {
    if (m.kind !== 'rest-to-rest') continue
    if (m.source?.method?.toUpperCase() !== (src.method || '').toUpperCase()) continue
    const params = extractPathParams(m.source?.path, src.path || '')
    if (params) {
      const ctx = { src: { headers: src.headers || {}, query: src.query || {}, body: src.body, path: params } }
      return { mapping: m, context: ctx }
    }
  }
  return null
}

async function httpInvoke(req: HttpRequest, options?: { timeoutMs?: number; retries?: { attempts?: number; backoffMs?: number } }): Promise<HttpResponse> {
  const attempts = Math.max(1, (options?.retries?.attempts ?? 0) + 1)
  const backoffMs = options?.retries?.backoffMs ?? 0
  let lastErr: any = null
  for (let i = 0; i < attempts; i++) {
    const controller = new AbortController()
    const t = options?.timeoutMs && options.timeoutMs > 0 ? setTimeout(() => controller.abort(), options.timeoutMs) : null
    try {
      const res = await fetch(req.url, {
        method: req.method,
        headers: req.headers as any,
        body: req.body && typeof req.body !== 'string' ? JSON.stringify(req.body) : (req.body as any),
        signal: controller.signal
      })
      const contentType = res.headers.get('content-type') || ''
      let body: any
      if (contentType.includes('application/json')) {
        try { body = await res.json() } catch { body = await res.text() }
      } else {
        body = await res.text()
      }
      const headers: Record<string, string> = {}
      res.headers.forEach((v, k) => (headers[k] = v))
      const httpResp: HttpResponse = { status: res.status, headers, body }
      // Retry only on 5xx
      if (res.status >= 500 && i < attempts - 1) {
        await new Promise(r => setTimeout(r, backoffMs))
        continue
      }
      if (t) clearTimeout(t)
      return httpResp
    } catch (e) {
      lastErr = e
      if (t) clearTimeout(t)
      if (i < attempts - 1) {
        await new Promise(r => setTimeout(r, backoffMs))
        continue
      }
      throw e
    }
  }
  throw lastErr
}

function buildUrl(baseUrl: string, pathTemplate: string, ctx: any, query?: Record<string, any>) {
  let p = pathTemplate
  p = p.replace(/\{\{\s*path\.(\w+)\s*\}\}/g, (_m, g1) => encodeURIComponent(ctx.src?.path?.[g1] ?? ctx.path?.[g1] ?? ''))
  let url = baseUrl.replace(/\/$/, '') + '/' + p.replace(/^\//, '')
  if (query && Object.keys(query).length) {
    const usp = new URLSearchParams()
    for (const [k, v] of Object.entries(query)) {
      if (v == null) continue
      usp.append(k, String(v))
    }
    url += (url.includes('?') ? '&' : '?') + usp.toString()
  }
  return url
}

function chooseStatusRule(byStatus: any, status: number): any | null {
  if (!byStatus) return null
  if (byStatus[String(status)]) return byStatus[String(status)]
  const hundreds = Math.floor(status / 100)
  const key = `${hundreds}xx`
  if (byStatus[key]) return byStatus[key]
  return null
}

async function toSoapXml(mapping: any, ctx: any): Promise<string> {
  const ns = mapping?.namespaces || {}
  const body = mapping?.body || {}
  const bodyName = body.name || 'Response'
  const elementsTemplate = body.elements || {}

  const nsAttrs = Object.entries(ns).map(([k, v]) => `xmlns:${k}="${v}"`).join(' ')

  const elementsEvaluated = await mapObject(elementsTemplate, ctx)
  const elts = Object.entries(elementsEvaluated)
    .map(([k, v]) => `<${k}>${v != null ? String(v) : ''}</${k}>`)
    .join('')

  return `<?xml version="1.0" encoding="UTF-8"?>\n<soap:Envelope ${nsAttrs}><soap:Body><${bodyName}>${elts}</${bodyName}></soap:Body></soap:Envelope>`
}

export async function executeMapping(mapping: Mapping, src: SourceRequest, baseOverrides?: Record<string, string>): Promise<HttpResponse> {
  // Build request context
  const ctx: any = {
    src: {
      protocol: src.protocol,
      method: src.method,
      path: (src as any).path || {},
      headers: src.headers || {},
      query: src.query || {},
      body: src.body,
      xml: src.rawXml
    },
    headers: src.headers || {},
    query: src.query || {},
    body: src.body,
    path: (src as any).path || {},
    status: 0,
    selectors: {},
    namespaces: mapping?.source?.namespaces || {}
  }

  // SOAP: parse DOM and compute selectors if provided
  if ((src.protocol === 'SOAP' || typeof src.rawXml === 'string') && mapping?.source?.envelope) {
    const xml = src.rawXml || (typeof src.body === 'string' ? src.body : '')
    if (xml) {
      ctx.dom = new DOMParser().parseFromString(xml, 'text/xml')
      const sels = mapping?.source?.selectors || {}
      for (const [key, selExpr] of Object.entries(sels)) {
        if (typeof selExpr === 'string') {
          if (selExpr.trim().startsWith('xpath(')) {
            // evaluate via jsonata function with DOM context
            ctx.selectors[key] = await evalExpression(selExpr, ctx)
          } else if (isExpr(selExpr)) {
            ctx.selectors[key] = await evalExpression(selExpr, ctx)
          } else {
            ctx.selectors[key] = selExpr
          }
        } else {
          ctx.selectors[key] = selExpr
        }
      }
    }
  }

  // Build target parts
  const baseUrlKey = mapping.target?.baseUrlKey
  const baseUrl = (baseOverrides && baseOverrides[baseUrlKey]) || resolveBaseUrl(baseUrlKey)
  const method = (mapping.target?.method || src.method || 'GET').toUpperCase()

  // Headers from requestMap
  const headers: Record<string, string> = {}
  const hdrMap = mapping.requestMap?.headers || {}
  ;(hdrMap.passThrough || []).forEach((h: string) => {
    const v = src.headers?.[h] || src.headers?.[h.toLowerCase()]
    if (v != null) headers[h] = String(v)
  })
  if (hdrMap.set) {
    for (const [k, v] of Object.entries(hdrMap.set)) {
      const val = typeof v === 'string' && isExpr(v) ? await evalExpression(v, ctx) : v
      if (val != null) headers[k] = String(val)
    }
  }
  // Headers from target.headers.set
  const tgtHdrSet = mapping.target?.headers?.set || {}
  for (const [k, v] of Object.entries(tgtHdrSet)) {
    const val = typeof v === 'string' && isExpr(v) ? await evalExpression(v, ctx) : v
    if (val != null) headers[k] = String(val)
  }

  // Security/auth
  const sec = mapping.security || {}
  if (sec.auth === 'bearer' && sec.tokenRef) {
    const token = resolveSecret(sec.tokenRef)
    if (token) headers['Authorization'] = `Bearer ${token}`
  } else if (sec.auth === 'basic' && sec.usernameRef && sec.passwordRef) {
    const u = resolveSecret(sec.usernameRef)
    const p = resolveSecret(sec.passwordRef)
    const basic = Buffer.from(`${u}:${p}`).toString('base64')
    headers['Authorization'] = `Basic ${basic}`
  }

  // Path params
  const pathParams: Record<string, any> = {}
  if (mapping.requestMap?.pathParams) {
    for (const [k, v] of Object.entries(mapping.requestMap.pathParams)) {
      pathParams[k] = typeof v === 'string' && isExpr(v) ? await evalExpression(v, ctx) : v
    }
  }
  ctx.path = { ...(src as any).path, ...pathParams }

  // Query
  const query: Record<string, any> = {}
  if (mapping.requestMap?.query) {
    for (const [k, v] of Object.entries(mapping.requestMap.query)) {
      query[k] = typeof v === 'string' && isExpr(v) ? await evalExpression(v, ctx) : v
    }
  }

  // Body
  let body: any = undefined
  if (mapping.requestMap?.body !== null && mapping.requestMap?.body !== undefined) {
    body = await mapObject(mapping.requestMap.body, ctx)
  }

  // Default content-type for JSON bodies if not already set
  if (body != null && typeof body === 'object' && !('content-type' in Object.keys(headers).reduce((a, k) => (a[k.toLowerCase()] = headers[k], a), {} as any))) {
    headers['Content-Type'] = headers['Content-Type'] || 'application/json'
  }

  const url = buildUrl(baseUrl, mapping.target?.path || '/', ctx, query)
  const req: HttpRequest = { method, url, headers, body }

  // Invoke
  let resp: HttpResponse
  if (!baseUrl) {
    // Dry-run if no base URL configured
    resp = { status: 200, headers: {}, body: { echo: true, url, method, headers, body } }
  } else {
    resp = await httpInvoke(req, { timeoutMs: mapping.target?.timeoutMs, retries: mapping.target?.retries })
  }
  ctx.status = resp.status
  ctx.body = resp.body

  // Response mapping
  const onResp = mapping.onResponse || {}
  let mapped: any = null

  if (onResp.byStatus) {
    const rule = chooseStatusRule(onResp.byStatus, resp.status)
    if (rule) {
      // Response headers mapping (set only)
      const outHeaders: Record<string, string> = {}
      if (rule.headers && typeof rule.headers === 'object') {
        const hs = rule.headers.set || rule.headers
        for (const [k, v] of Object.entries(hs)) {
          const val = typeof v === 'string' && isExpr(v) ? await evalExpression(v, ctx) : v
          if (val != null) outHeaders[k] = String(val)
        }
      }
      if (rule.body) {
        mapped = await mapObject(rule.body, ctx)
        return { status: resp.status, headers: outHeaders, body: mapped }
      }
      if (rule.error) {
        return { status: rule.error.status || 500, headers: outHeaders, body: rule.error }
      }
    }
  }

  if (onResp.byField) {
    const fieldExpr = onResp.byField.field as string
    const val = await evalExpression(fieldExpr, ctx)
    const caseRule = onResp.byField.cases?.[String(val)]
    if (caseRule) {
      if (caseRule.toSoap) {
        const xml = await toSoapXml(caseRule.toSoap, ctx)
        return { status: 200, headers: { 'content-type': 'text/xml' }, body: xml }
      }
      if (caseRule.body) {
        mapped = await mapObject(caseRule.body, ctx)
        return { status: 200, headers: {}, body: mapped }
      }
    } else if (onResp.byField.fallback) {
      if (onResp.byField.fallback.toSoap) {
        const xml = await toSoapXml(onResp.byField.fallback.toSoap, ctx)
        return { status: 200, headers: { 'content-type': 'text/xml' }, body: xml }
      }
      if (onResp.byField.fallback.body) {
        mapped = await mapObject(onResp.byField.fallback.body, ctx)
        return { status: 200, headers: {}, body: mapped }
      }
    }
  }

  if (onResp.fallback?.error) {
    return { status: onResp.fallback.error.status || 500, headers: {}, body: onResp.fallback.error }
  }

  return resp
}
