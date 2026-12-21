/**
 * dsh-usage-stats — Host half.
 *
 * Aggregates per-call token usage, timing and an estimated cost from three
 * local sources, then serves one JSON document to the browser tab:
 *
 * - DeepSeek Harness sessions, read through the persistence seam (`assistant/message`
 *   carries the provider usage and `step/start` / `assistant/chunk` carry timing).
 * - Codex CLI rollouts (`~/.codex/sessions/**`, zstd JSONL, `event_msg:token_count`).
 * - Claude Code sessions (`~/.claude/projects/**`, plain JSONL, `assistant.message.usage`).
 *
 * Parsed per-file digests are cached by (size, mtime) in a JSON ledger, so a
 * rescan only reads what changed. Nothing model-facing; no session writes.
 */

import { createReadStream, promises as fsp } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { createZstdDecompress } from 'node:zlib'

const ROUTE = '/dsh-usage-stats/data'
const LEDGER_VERSION = 2
const SOURCES = ['dsh', 'codex', 'claude']

/** CNY per 1M tokens: miss input, cached input, output. Longest prefix wins. */
const DEFAULT_PRICING = [
  ['deepseek', 2, 0.2, 8],
  ['claude-opus', 35.5, 3.55, 177.5],
  ['claude-sonnet', 21.3, 2.13, 106.5],
  ['claude-haiku', 7.1, 0.71, 35.5],
  ['codex-auto-review', 8.9, 0.89, 71],
  ['gpt-5', 8.9, 0.89, 71],
  ['gpt-4', 17.8, 1.78, 71],
  ['o3', 14, 1.4, 58],
  ['o4', 14, 1.4, 58],
]

function priceFor(model, overrides) {
  const key = typeof model === 'string' ? model.toLowerCase() : ''
  if (overrides !== undefined && overrides !== null) {
    for (const [name, price] of Object.entries(overrides)) {
      if (key.includes(String(name).toLowerCase()) && price !== null && typeof price === 'object') {
        return [Number(price.in) || 0, Number(price.cacheRead) || 0, Number(price.out) || 0]
      }
    }
  }
  for (const [prefix, miss, cached, out] of DEFAULT_PRICING) {
    if (key.startsWith(prefix) || key.includes(prefix)) return [miss, cached, out]
  }
  return [2, 0.2, 8]
}

/** One record: [ts, source, model, route, uncachedInput, cacheRead, cacheWrite, output, durationMs, ttftMs]. */
function record(ts, source, model, route, uncached, cacheRead, cacheWrite, output, durationMs, ttftMs) {
  return [ts, source, model ?? '', route ?? '', Math.max(0, uncached | 0), Math.max(0, cacheRead | 0), Math.max(0, cacheWrite | 0), Math.max(0, output | 0), durationMs ?? null, ttftMs ?? null]
}

/** Yield one parsed JSON object per line of a (possibly zstd) file. */
async function* jsonLines(file) {
  const compressed = /\.zst(d)?$/i.test(file)
  const raw = createReadStream(file)
  const input = compressed ? raw.pipe(createZstdDecompress()) : raw
  const rl = createInterface({ input, crlfDelay: Infinity })
  try {
    for await (const line of rl) {
      if (line === '' || line.charCodeAt(0) !== 123) continue
      try { yield JSON.parse(line) } catch { /* a torn tail or non-JSON line is skipped */ }
    }
  } finally {
    rl.close()
    if (compressed) raw.destroy()
  }
}

/** Recursively list files whose name matches, bounded by depth and count. */
async function listFiles(root, match, depth = 6, acc = []) {
  if (depth < 0 || acc.length > 6000) return acc
  let entries
  try { entries = await fsp.readdir(root, { withFileTypes: true }) } catch { return acc }
  for (const entry of entries) {
    const full = join(root, entry.name)
    if (entry.isDirectory()) await listFiles(full, match, depth - 1, acc)
    else if (match.test(entry.name)) acc.push(full)
    if (acc.length > 6000) break
  }
  return acc
}

/**
 * Codex rollout: one record per model call.
 *
 * Codex writes usage twice — a rich `token_usage_record` and the universal
 * `event_msg:token_count` — so the record wins and the matching token_count is
 * consumed from a small multiset (the pair can be 30 s apart, never adjacent).
 * Timing comes from the first emitted output item of the call.
 */
async function readCodexFile(file, routeHint) {
  const records = []
  let model = 'codex'
  let route = routeHint ?? ''
  let previousTs = null
  let call = null
  const pending = new Map()

  const num = value => (typeof value === 'number' && Number.isFinite(value) ? value : 0)
  const tuple = usage => `${usage.input}|${usage.cacheRead}|${usage.output}|${usage.reasoning}`
  const normalize = usage => {
    const input = num(usage.input_tokens)
    const cacheRead = num(usage.cached_input_tokens)
    const cacheWrite = num(usage.cache_write_input_tokens)
    const output = num(usage.output_tokens)
    const reasoning = num(usage.reasoning_output_tokens)
    const declared = num(usage.total_tokens)
    const total = declared > 0 ? declared : input + output
    return {
      input,
      cacheRead,
      cacheWrite,
      output,
      reasoning,
      uncached: Math.max(0, total - output - cacheRead - cacheWrite),
    }
  }
  const remember = (usage, ts) => {
    const key = tuple(usage)
    const list = pending.get(key) ?? []
    list.push(ts)
    pending.set(key, list)
    if (pending.size > 512) {
      for (const [entryKey, times] of pending) {
        const kept = times.filter(time => Math.abs(ts - time) <= 120000)
        if (kept.length === 0) pending.delete(entryKey)
        else pending.set(entryKey, kept)
      }
    }
  }
  const claim = usage => {
    const key = tuple(usage)
    const list = pending.get(key)
    if (list === undefined || list.length === 0) return false
    list.shift()
    if (list.length === 0) pending.delete(key)
    return true
  }
  const openCall = () => {
    if (call === null) call = { start: previousTs, first: null }
    return call
  }
  const emit = (ts, usage) => {
    const started = call !== null ? call.start : null
    const first = call !== null ? call.first : null
    records.push(record(
      ts,
      'codex',
      model,
      route,
      usage.uncached,
      usage.cacheRead,
      usage.cacheWrite,
      usage.output,
      started !== null ? Math.max(0, ts - started) : null,
      started !== null && first !== null ? Math.max(0, first - started) : null,
    ))
    call = null
  }

  for await (const obj of jsonLines(file)) {
    const ts = typeof obj.timestamp === 'string' ? Date.parse(obj.timestamp) : null
    const payload = obj.payload !== null && typeof obj.payload === 'object' ? obj.payload : {}
    const sub = payload.type

    if (obj.type === 'turn_context') {
      if (typeof payload.model === 'string') model = payload.model
      call = null
      if (Number.isFinite(ts)) previousTs = ts
      continue
    }
    if (obj.type === 'session_meta') {
      const provenance = payload.base_instructions?.provenance?.model
      if (typeof payload.model === 'string') model = payload.model
      else if (typeof provenance === 'string' && model === 'codex') model = provenance
      if (typeof payload.model_provider === 'string' && payload.model_provider !== '' && route === '') route = payload.model_provider
      if (Number.isFinite(ts)) previousTs = ts
      continue
    }
    if (obj.type === 'event_msg' && sub === 'task_started') {
      call = null
      if (Number.isFinite(ts)) previousTs = ts
      continue
    }
    if (obj.type === 'event_msg' && sub === 'thread_settings_applied') {
      const settings = payload.thread_settings
      if (settings !== null && typeof settings === 'object' && typeof settings.model === 'string' && model === 'codex') model = settings.model
      if (Number.isFinite(ts)) previousTs = ts
      continue
    }
    if (obj.type === 'event_msg' && sub === 'item_completed') {
      const item = payload.item ?? {}
      const startedAt = typeof payload.started_at_ms === 'number' ? payload.started_at_ms : null
      if (startedAt !== null && (item.type === 'Reasoning' || item.type === 'AgentMessage')) {
        const current = openCall()
        if (current.first === null) current.first = startedAt
      }
      if (Number.isFinite(ts)) previousTs = ts
      continue
    }
    if (obj.type === 'response_item' && (sub === 'reasoning' || sub === 'message' || sub === 'function_call' || sub === 'custom_tool_call')) {
      if (sub !== 'function_call' && sub !== 'custom_tool_call') {
        const current = openCall()
        if (current.first === null && Number.isFinite(ts)) current.first = ts
      }
      if (Number.isFinite(ts)) previousTs = ts
      continue
    }
    if (obj.type === 'token_usage_record' && payload.usage !== null && typeof payload.usage === 'object') {
      const usage = normalize(payload.usage)
      if (usage.input || usage.cacheRead || usage.output || usage.reasoning) {
        remember(usage, ts)
        emit(ts, usage)
      }
      if (Number.isFinite(ts)) previousTs = ts
      continue
    }
    if (obj.type === 'event_msg' && sub === 'token_count') {
      const last = payload.info?.last_token_usage
      if (last !== null && typeof last === 'object') {
        const usage = normalize(last)
        if ((usage.input || usage.cacheRead || usage.output || usage.reasoning) && !claim(usage) && Number.isFinite(ts)) {
          emit(ts, usage)
        }
      }
      if (Number.isFinite(ts)) previousTs = ts
      continue
    }
    if (Number.isFinite(ts)) previousTs = ts
  }
  return records
}

/**
 * Claude Code: one record per API call. One call is written as several
 * `assistant` lines (one per content block) that repeat `message.id`, and the
 * unfinished blocks carry zero usage — so rows are grouped by message id and
 * the row with the largest token total wins.
 */
async function readClaudeFile(file, routeHint) {
  const records = []
  let group = null
  let previousTs = null
  const route = routeHint ?? ''
  const flush = () => {
    if (group === null) return
    const last = group.last
    const duration = previousTs !== null && last !== null ? Math.max(0, last - previousTs) : null
    const ttft = previousTs !== null && group.first !== null ? Math.max(0, group.first - previousTs) : null
    if (group.ts !== null) {
      records.push(record(
        group.ts,
        'claude',
        group.model,
        route,
        group.uncached,
        group.cacheRead,
        group.cacheWrite,
        group.output,
        duration,
        ttft,
      ))
    }
    group = null
  }
  for await (const obj of jsonLines(file)) {
    const ts = typeof obj.timestamp === 'string' ? Date.parse(obj.timestamp) : null
    if (obj.type !== 'assistant') {
      if (Number.isFinite(ts)) previousTs = ts
      continue
    }
    const message = obj.message
    if (message === null || typeof message !== 'object') continue
    const usage = message.usage
    if (usage === undefined || usage === null) continue
    if (message.model === '<synthetic>') continue
    const id = typeof message.id === 'string' ? message.id : (typeof obj.uuid === 'string' ? obj.uuid : null)
    if (group === null || group.id !== id) {
      flush()
      group = {
        id,
        ts: Number.isFinite(ts) ? ts : null,
        first: Number.isFinite(ts) ? ts : null,
        last: Number.isFinite(ts) ? ts : null,
        score: -1,
        model: typeof obj.requestedModel === 'string' ? obj.requestedModel : (typeof message.model === 'string' ? message.model : 'claude'),
        uncached: 0,
        cacheRead: 0,
        cacheWrite: 0,
        output: 0,
      }
    }
    if (Number.isFinite(ts)) {
      if (group.first === null || ts < group.first) group.first = ts
      if (group.last === null || ts > group.last) group.last = ts
      if (group.ts === null) group.ts = ts
    }
    const uncached = Number(usage.input_tokens) || 0
    const cacheRead = Number(usage.cache_read_input_tokens) || 0
    const cacheWrite = (Number(usage.cache_creation_input_tokens) || 0)
      + (Number(usage.cache_creation?.ephemeral_1h_input_tokens) || 0)
      + (Number(usage.cache_creation?.ephemeral_5m_input_tokens) || 0)
    const output = Number(usage.output_tokens) || 0
    const score = uncached + cacheRead + cacheWrite + output
    if (score > group.score) {
      group.score = score
      group.uncached = uncached
      group.cacheRead = cacheRead
      group.cacheWrite = cacheWrite
      group.output = output
      if (typeof obj.requestedModel === 'string') group.model = obj.requestedModel
      else if (typeof message.model === 'string') group.model = message.model
    }
    if (Number.isFinite(ts)) previousTs = ts
  }
  flush()
  return records
}

/** DeepSeek Harness sessions through the persistence seam. */
async function readDshSession(persistence, id) {
  const handle = await persistence.open(id, 'read')
  try {
    const { events } = await handle.read()
    const records = []
    let model = 'deepseek'
    let provider = ''
    let stepStart = null
    let firstChunk = null
    for (const event of events) {
      const type = event.type
      if (type === 'request/header') {
        const config = event.data?.header?.config
        if (config !== null && typeof config === 'object') {
          if (typeof config.model === 'string') model = config.model
          if (typeof config.provider === 'string') provider = config.provider
        }
        continue
      }
      if (type === 'step/start') { stepStart = event.time; firstChunk = null; continue }
      if (type === 'assistant/chunk') { if (firstChunk === null) firstChunk = event.time; continue }
      if (type !== 'assistant/message') continue
      const usage = event.data?.usage
      if (usage === undefined || usage === null) continue
      const source = event.data?.message?.source
      if (source !== null && typeof source === 'object' && typeof source.model === 'string') model = source.model
      // The timed stream is embedded in the message; its first record is the
      // moment the provider started streaming, i.e. the first token.
      const stream = Array.isArray(event.data?.stream) ? event.data.stream : []
      const firstStreamTime = stream.length > 0 && Number.isFinite(stream[0]?.time) ? stream[0].time : firstChunk
      records.push(record(
        event.time,
        'dsh',
        model,
        provider,
        Number(usage.inputTokens) || 0,
        Number(usage.cacheReadTokens) || 0,
        Number(usage.cacheWriteTokens) || 0,
        Number(usage.outputTokens) || 0,
        stepStart !== null ? Math.max(0, event.time - stepStart) : null,
        stepStart !== null && firstStreamTime !== null ? Math.max(0, firstStreamTime - stepStart) : null,
      ))
      stepStart = null
      firstChunk = null
    }
    return { records, provider }
  } finally {
    await handle.close()
  }
}

function emptyLedger() {
  return { version: LEDGER_VERSION, files: {}, dsh: {}, pricing: null }
}

/** Simple `*` glob match against a lowercase model id. */
function globMatches(pattern, value) {
  if (typeof pattern !== 'string' || pattern === '') return false
  const escaped = pattern.toLowerCase().replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')
  try { return new RegExp(`^${escaped}$`).test(value) } catch { return false }
}

/** Host (and port) of a base URL, used as the route identity. */
function hostOf(url) {
  try { return new URL(url).host } catch { return String(url) }
}

/**
 * Build the reader: one cached ledger, one scan at a time, served as a snapshot.
 * @param ctx - plugin context carrying persistence and webServer.
 * @param config - bundle configuration.
 */
function createReader(ctx, config) {
  const home = process.env.DSH_HOME ?? join(homedir(), '.dsh')
  const dshDir = config?.dshSessionsDir ?? join(home, 'sessions')
  const codexDir = config?.codexSessionsDir ?? join(homedir(), '.codex', 'sessions')
  const claudeDir = config?.claudeProjectsDir ?? join(homedir(), '.claude', 'projects')
  const ledgerPath = join(home, 'usage-stats', 'ledger.json')
  const refreshMs = Math.max(30, Number(config?.refreshSeconds) || 180) * 1000
  const maxSteps = Math.max(20, Number(config?.maxSteps) || 400)
  const pricing = config?.pricing ?? {}
  const pricingUrl = config?.pricingUrl === undefined ? 'https://models.dev/api.json' : config.pricingUrl
  const pricingRefreshMs = Math.max(1, Number(config?.pricingRefreshHours) || 24) * 3600000
  const usdToCny = Number(config?.usdToCny) || 7.1
  const routeLabels = config?.routeLabels ?? {}
  const providerHosts = config?.providerHosts ?? {}
  const modelRoutes = Array.isArray(config?.modelRoutes) ? config.modelRoutes : []
  const quotaProviders = Array.isArray(config?.providers) ? config.providers : []

  const state = {
    ledger: emptyLedger(),
    loaded: false,
    loading: null,
    scannedAt: 0,
    progress: null,
    error: null,
    dshDebug: null,
    pricingAt: 0,
    pricingTable: null,
    pricingError: null,
    priceMemo: new Map(),
    routeHints: { codex: '', claude: '' },
  }

  async function loadLedger() {
    if (state.loaded) return
    state.loaded = true
    try {
      const text = await fsp.readFile(ledgerPath, 'utf8')
      const parsed = JSON.parse(text)
      if (parsed !== null && typeof parsed === 'object' && parsed.version === LEDGER_VERSION) {
        state.ledger = { version: LEDGER_VERSION, files: parsed.files ?? {}, dsh: parsed.dsh ?? {}, pricing: parsed.pricing ?? null }
        const pricingCache = parsed.pricing
        if (pricingCache !== null && typeof pricingCache === 'object' && typeof pricingCache.table === 'object') {
          state.pricingTable = pricingCache.table
          state.pricingAt = Number(pricingCache.at) || 0
        }
      }
    } catch { /* first run or unreadable ledger: start empty */ }
  }

  async function saveLedger() {
    try {
      await fsp.mkdir(dirname(ledgerPath), { recursive: true })
      state.ledger.pricing = state.pricingTable === null ? null : { at: state.pricingAt, table: state.pricingTable }
      const text = JSON.stringify(state.ledger)
      const temp = `${ledgerPath}.${process.pid}.tmp`
      await fsp.writeFile(temp, text, 'utf8')
      await fsp.rename(temp, ledgerPath)
    } catch (error) {
      ctx.logger?.warn?.('usage-stats: ledger write failed', error)
    }
  }

  /** Read each CLI's own base URL so a call's provider is the route it used. */
  async function refreshRouteHints() {
    const hints = { codex: '', claude: '' }
    try {
      const text = await fsp.readFile(join(homedir(), '.claude', 'settings.json'), 'utf8')
      const settings = JSON.parse(text)
      const base = settings?.env?.ANTHROPIC_BASE_URL
      if (typeof base === 'string' && base !== '') hints.claude = hostOf(base)
    } catch { /* no Claude settings */ }
    try {
      const text = await fsp.readFile(join(homedir(), '.codex', 'config.toml'), 'utf8')
      const match = /base_url\s*=\s*"([^"]+)"/.exec(text)
      if (match !== null) hints.codex = hostOf(match[1])
    } catch { /* no Codex config */ }
    state.routeHints = hints
  }

  /** Refresh the synced price table at most once per `pricingRefreshHours`. */
  async function refreshPricing() {
    if (pricingUrl === null || pricingUrl === '') return
    if (state.pricingTable !== null && Date.now() - state.pricingAt < pricingRefreshMs) return
    try {
      const response = await fetch(pricingUrl, { signal: AbortSignal.timeout(30000) })
      if (!response.ok) { state.pricingError = `HTTP ${response.status}`; return }
      const body = await response.json()
      const table = {}
      for (const provider of Object.values(body ?? {})) {
        const models = provider?.models
        if (models === null || typeof models !== 'object') continue
        for (const [id, entry] of Object.entries(models)) {
          const cost = entry?.cost
          if (cost === null || typeof cost !== 'object') continue
          const input = Number(cost.input)
          const output = Number(cost.output)
          if (!Number.isFinite(input) || !Number.isFinite(output)) continue
          const cacheRead = Number(cost.cache_read)
          table[String(id).toLowerCase()] = {
            in: Math.round(input * usdToCny * 1000) / 1000,
            cacheRead: Math.round((Number.isFinite(cacheRead) ? cacheRead : input * 0.1) * usdToCny * 1000) / 1000,
            out: Math.round(output * usdToCny * 1000) / 1000,
          }
        }
      }
      if (Object.keys(table).length > 0) {
        state.pricingTable = table
        state.pricingAt = Date.now()
        state.pricingError = null
        state.priceMemo.clear()
        await saveLedger()
      }
    } catch (error) {
      state.pricingError = String(error?.message ?? error)
    }
  }

  /** Price for one model: explicit config override → synced table → built-in family table. */
  function resolvePrice(model) {
    const key = String(model ?? '').toLowerCase()
    const memo = state.priceMemo
    if (memo.has(key)) return memo.get(key)
    let resolved
    // An explicit `pricing` entry always wins: it is the operator saying what
    // this route actually charges, which list price cannot know.
    for (const [name, price] of Object.entries(pricing)) {
      if (key.includes(String(name).toLowerCase()) && price !== null && typeof price === 'object') {
        resolved = { in: Number(price.in) || 0, cacheRead: Number(price.cacheRead) || 0, out: Number(price.out) || 0 }
        break
      }
    }
    const table = state.pricingTable
    if (resolved === undefined && table !== null && key !== '') {
      if (table[key] !== undefined) resolved = table[key]
      else {
        let best = null
        for (const [id, price] of Object.entries(table)) {
          if (id.length >= 4 && key.startsWith(id) && (best === null || id.length > best.id.length)) best = { id, price }
        }
        if (best !== null) resolved = best.price
      }
    }
    if (resolved === undefined) {
      const [miss, cached, out] = priceFor(key, pricing)
      resolved = { in: miss, cacheRead: cached, out }
    }
    memo.set(key, resolved)
    return resolved
  }

  /** Display label for the provider a call went through. */
  function labelFor(route, model) {
    const raw = typeof route === 'string' ? route : ''
    if (raw !== '') {
      for (const provider of quotaProviders) {
        if (Array.isArray(provider?.routes) && provider.routes.includes(raw)) return provider.label ?? provider.id ?? raw
      }
      if (routeLabels[raw] !== undefined) return String(routeLabels[raw])
      if (providerHosts[raw] !== undefined) return String(providerHosts[raw])
      return raw
    }
    const key = String(model ?? '').toLowerCase()
    for (const provider of quotaProviders) {
      for (const glob of Array.isArray(provider?.models) ? provider.models : []) {
        if (globMatches(glob, key)) return provider.label ?? provider.id ?? ''
      }
    }
    for (const rule of modelRoutes) {
      if (globMatches(String(rule?.match ?? ''), key)) return String(rule.provider ?? '')
    }
    return ''
  }

  async function scanFiles(source, root, match, reader, progress) {
    const files = await listFiles(root, match)
    const cache = state.ledger.files
    const seen = new Set()
    let parsed = 0
    for (const file of files) {
      seen.add(file)
      let stat
      try { stat = await fsp.stat(file) } catch { continue }
      const hit = cache[file]
      if (hit !== undefined && hit.size === stat.size && hit.mtimeMs === stat.mtimeMs) continue
      progress.done += 1
      let records = []
      try { records = await reader(file) } catch { records = [] }
      cache[file] = { size: stat.size, mtimeMs: stat.mtimeMs, ref: file.split(/[\\/]/).pop(), records }
      parsed += 1
      if (parsed % 8 === 0) progress.phase = `${source} ${progress.done}/${progress.total}`
    }
    for (const file of Object.keys(cache)) {
      if (file.startsWith(root) && !seen.has(file)) delete cache[file]
    }
    progress.phase = source
  }

  async function scanDsh(progress) {
    const persistence = ctx.sessionPersistence
    if (persistence === undefined || persistence === null) {
      state.dshDebug = { reason: 'no-persistence' }
      return
    }
    let metas = []
    try { metas = await persistence.list() } catch (error) {
      state.dshDebug = { reason: 'list-failed', message: String(error?.message ?? error) }
      return
    }
    const debug = { listed: Array.isArray(metas) ? metas.length : -1, opened: 0, failed: 0, firstError: null, sampleKeys: null }
    state.dshDebug = debug
    progress.total += Array.isArray(metas) ? metas.length : 0
    const cache = state.ledger.dsh
    const seen = new Set()
    for (const meta of Array.isArray(metas) ? metas : []) {
      const id = meta?.id ?? meta?.sessionId ?? meta?.header?.id
      if (typeof id !== 'string') {
        if (debug.sampleKeys === null && meta !== null && typeof meta === 'object') debug.sampleKeys = Object.keys(meta)
        continue
      }
      seen.add(id)
      const stamp = `${meta.revision ?? meta.header?.revision ?? ''}:${meta.sizeBytes ?? ''}:${meta.eventCount ?? ''}`
      const hit = cache[id]
      if (hit !== undefined && hit.stamp === stamp) continue
      progress.done += 1
      try {
        const { records } = await readDshSession(persistence, id)
        cache[id] = { stamp, ref: id, records }
        debug.opened += 1
      } catch (error) {
        cache[id] = { stamp, ref: id, records: [] }
        debug.failed += 1
        if (debug.firstError === null) debug.firstError = String(error?.message ?? error)
      }
    }
    for (const id of Object.keys(cache)) if (!seen.has(id)) delete cache[id]
    progress.phase = 'dsh'
  }

  async function scanOnce() {
    await loadLedger()
    await refreshRouteHints()
    void refreshPricing()
    const progress = { phase: 'start', done: 0, total: 0 }
    state.progress = progress
    try {
      const codexFiles = await listFiles(codexDir, /\.jsonl(\.zst|\.zstd)?$/i)
      const claudeFiles = await listFiles(claudeDir, /\.jsonl$/i)
      progress.total = codexFiles.length + claudeFiles.length
      const codexHint = state.routeHints.codex
      const claudeHint = state.routeHints.claude
      await scanFiles('codex', codexDir, /\.jsonl(\.zst|\.zstd)?$/i, file => readCodexFile(file, codexHint), progress)
      await scanFiles('claude', claudeDir, /\.jsonl$/i, file => readClaudeFile(file, claudeHint), progress)
      await scanDsh(progress)
      state.scannedAt = Date.now()
      state.error = null
      await saveLedger()
    } catch (error) {
      state.error = error instanceof Error ? error.message : String(error)
    } finally {
      state.progress = null
    }
  }

  function scan() {
    if (state.loading !== null) return state.loading
    state.loading = scanOnce().finally(() => { state.loading = null })
    return state.loading
  }

  function ensureFresh() {
    const stale = Date.now() - state.scannedAt > refreshMs
    if (!stale && state.scannedAt !== 0) return Promise.resolve()
    return scan()
  }

  /**
   * Every cached record as `{ record, ref }`, where `ref` identifies the file or
   * session it was read from so any row can be traced back to its log.
   */
  function allRecords() {
    const out = []
    for (const [file, entry] of Object.entries(state.ledger.files)) {
      if (!Array.isArray(entry.records)) continue
      const ref = entry.ref ?? file.split(/[\\/]/).pop()
      for (const record of entry.records) out.push({ record, ref })
    }
    for (const [id, entry] of Object.entries(state.ledger.dsh)) {
      if (!Array.isArray(entry.records)) continue
      const ref = entry.ref ?? id
      for (const record of entry.records) out.push({ record, ref })
    }
    return out
  }

  /** Quota probes declared in the bundle config (endpoint + credential ref). */
  const quotaCache = { at: 0, value: null }

  async function fetchQuota() {
    if (quotaProviders.length === 0) return []
    if (quotaCache.value !== null && Date.now() - quotaCache.at < 60000) return quotaCache.value
    const results = []
    for (const provider of quotaProviders) {
      const label = provider?.label ?? provider?.id ?? 'provider'
      const endpoint = typeof provider?.endpoint === 'string' ? provider.endpoint : null
      const ref = typeof provider?.apiKeyRef === 'string' ? provider.apiKeyRef : null
      if (endpoint === null) { results.push({ id: provider?.id ?? label, label, ok: false, error: 'no-endpoint', windows: [] }); continue }
      let key = ref !== null ? (process.env[ref] ?? null) : null
      if (key === null && ref !== null && ctx.credentials !== undefined && ctx.credentials !== null) {
        try { key = (await ctx.credentials.resolve(ref))?.value ?? null } catch { key = null }
      }
      if (key === null) { results.push({ id: provider?.id ?? label, label, ok: false, error: 'missing-credential', windows: [] }); continue }
      try {
        const response = await fetch(endpoint, {
          headers: { authorization: `Bearer ${key}`, accept: 'application/json' },
          signal: AbortSignal.timeout(10000),
        })
        if (!response.ok) { results.push({ id: provider?.id ?? label, label, ok: false, error: `http-${response.status}`, windows: [] }); continue }
        const body = await response.json()
        const usage = body?.usage ?? body?.data ?? body
        const windows = []
        for (const [id, keys] of [['rolling', ['rolling', 'fiveHour', 'five_hour']], ['weekly', ['weekly', 'week']], ['monthly', ['monthly', 'month']]]) {
          let entry
          for (const name of keys) if (usage?.[name] !== undefined) { entry = usage[name]; break }
          if (entry === undefined || entry === null) continue
          const used = Number(entry.percent)
          if (!Number.isFinite(used)) continue
          windows.push({ id, usedPercent: used, remainingPercent: Math.max(0, 100 - used), resetsAt: entry.resetsAt ?? entry.resetAt ?? null, status: entry.status ?? null })
        }
        results.push({ id: provider?.id ?? label, label, ok: windows.length > 0, error: windows.length > 0 ? null : 'no-windows', windows })
      } catch (error) {
        results.push({ id: provider?.id ?? label, label, ok: false, error: String(error?.message ?? error), windows: [] })
      }
    }
    quotaCache.value = results
    quotaCache.at = Date.now()
    return results
  }

  function report(query) {
    const now = Date.now()
    const from = Number.isFinite(query.from) ? query.from : 0
    const to = Number.isFinite(query.to) ? query.to : now
    const hourly = to - from > 0 && to - from <= 36 * 3600000
    const source = query.source ?? 'all'
    const modelFilter = query.model ?? 'all'
    const providerFilter = query.provider ?? 'all'

    const steps = []
    const buckets = new Map()
    const bySource = new Map(SOURCES.map(id => [id, 0]))
    const facetProviders = new Map()
    const facetModels = new Map()
    let cost = 0
    let calls = 0
    let tokens = 0
    let cacheRead = 0
    let promptTokens = 0
    let outputTokens = 0
    let timedMs = 0
    let timedOutput = 0
    let todayCost = 0
    let todayCalls = 0
    let todayTokens = 0
    let dayCost = 0
    let dayCalls = 0
    let dayTokens = 0

    const midnight = new Date(now)
    midnight.setHours(0, 0, 0, 0)
    const dayStart = midnight.getTime()
    const dayAgo = now - 86400000

    for (const { record, ref } of allRecords()) {
      const [ts, src, model, route, uncached, cached, cacheWrite, output, duration, ttft] = record
      if (source !== 'all' && src !== source) continue
      const provider = labelFor(route, model) || 'unknown'
      facetProviders.set(provider, (facetProviders.get(provider) ?? 0) + 1)
      facetModels.set(model || 'unknown', (facetModels.get(model || 'unknown') ?? 0) + 1)
      if (modelFilter !== 'all' && (model || 'unknown') !== modelFilter) continue
      if (providerFilter !== 'all' && provider !== providerFilter) continue
      const price = resolvePrice(model)
      const callCost = (uncached * price.in + cached * price.cacheRead + cacheWrite * price.in + output * price.out) / 1e6
      const callTokens = uncached + cached + cacheWrite + output
      // The today / last-24-hour cards follow the same source, provider and
      // model filters as everything else; only the range chips leave them alone.
      if (ts >= dayStart) { todayCost += callCost; todayCalls += 1; todayTokens += callTokens }
      if (ts >= dayAgo) { dayCost += callCost; dayCalls += 1; dayTokens += callTokens }
      if (ts < from || ts > to) continue
      bySource.set(src, (bySource.get(src) ?? 0) + 1)
      cost += callCost
      calls += 1
      tokens += callTokens
      cacheRead += cached
      promptTokens += uncached + cached + cacheWrite
      outputTokens += output
      if (duration !== null && output > 0) { timedMs += duration; timedOutput += output }
      const bucketStart = hourly
        ? Math.floor(ts / 3600000) * 3600000
        : new Date(ts).setHours(0, 0, 0, 0)
      const bucket = buckets.get(bucketStart) ?? { ts: bucketStart, tokens: 0, cost: 0, calls: 0 }
      bucket.tokens += callTokens
      bucket.cost += callCost
      bucket.calls += 1
      buckets.set(bucketStart, bucket)
      steps.push({ ts, source: src, model, provider, ref, input: uncached, cacheRead: cached, cacheWrite, output, cost: callCost, duration, ttft: ttft ?? null })
    }
    steps.sort((a, b) => b.ts - a.ts)
    const series = [...buckets.values()].sort((a, b) => a.ts - b.ts)
    return {
      ok: true,
      generatedAt: now,
      scannedAt: state.scannedAt,
      range: { from, to, hourly },
      filters: { source, provider: providerFilter, model: modelFilter },
      kpis: {
        cost,
        calls,
        tokens,
        cacheHit: promptTokens > 0 ? (cacheRead / promptTokens) * 100 : null,
        outputTokens,
        speed: timedMs > 0 ? timedOutput / (timedMs / 1000) : null,
      },
      today: { cost: todayCost, calls: todayCalls, tokens: todayTokens },
      last24h: { cost: dayCost, calls: dayCalls, tokens: dayTokens },
      series,
      steps: steps.slice(0, maxSteps),
      stepsTotal: steps.length,
      sources: SOURCES.map(id => ({ id, calls: bySource.get(id) ?? 0 })),
      facets: {
        providers: [...facetProviders.entries()].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count),
        models: [...facetModels.entries()].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count).slice(0, 60),
      },
      pricing: {
        source: state.pricingTable === null ? 'builtin' : 'models.dev',
        at: state.pricingAt,
        error: state.pricingError,
        models: state.pricingTable === null ? 0 : Object.keys(state.pricingTable).length,
      },
      routes: state.routeHints,
      scanning: state.loading !== null,
      progress: state.progress,
      error: state.error,
    }
  }

  /** Lightweight today / last-24h totals for the composer chip. */
  function summary() {
    const now = Date.now()
    const midnight = new Date(now)
    midnight.setHours(0, 0, 0, 0)
    const dayStart = midnight.getTime()
    const dayAgo = now - 86400000
    let todayCost = 0, todayCalls = 0, todayTokens = 0
    let dayCost = 0, dayCalls = 0, dayTokens = 0
    for (const { record } of allRecords()) {
      const [ts, , model, , uncached, cached, cacheWrite, output] = record
      const price = resolvePrice(model)
      const callCost = (uncached * price.in + cached * price.cacheRead + cacheWrite * price.in + output * price.out) / 1e6
      const callTokens = uncached + cached + cacheWrite + output
      if (ts >= dayStart) { todayCost += callCost; todayCalls += 1; todayTokens += callTokens }
      if (ts >= dayAgo) { dayCost += callCost; dayCalls += 1; dayTokens += callTokens }
    }
    return {
      ok: true,
      generatedAt: now,
      today: { cost: todayCost, calls: todayCalls, tokens: todayTokens },
      last24h: { cost: dayCost, calls: dayCalls, tokens: dayTokens },
    }
  }

  return { ensureFresh, report, scan, state, fetchQuota, summary }
}

export const inject = ['webServer', 'sessionPersistence', 'credentials']

export function apply(ctx, config) {
  const reader = createReader(ctx, config)

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: ROUTE,
    handler(req, res) {
      const url = new URL(req.url ?? '/', 'http://localhost')
      const number = name => {
        const raw = url.searchParams.get(name)
        const value = raw === null ? NaN : Number(raw)
        return Number.isFinite(value) ? value : undefined
      }
      const query = {
        from: number('from'),
        to: number('to'),
        source: url.searchParams.get('source') ?? 'all',
        provider: url.searchParams.get('provider') ?? 'all',
        model: url.searchParams.get('model') ?? 'all',
      }
      const force = url.searchParams.get('force') === '1'
      const summaryOnly = url.searchParams.get('summary') === '1'
      const work = force ? reader.scan() : reader.ensureFresh()
      work.then(async () => {
        const payload = summaryOnly ? reader.summary() : reader.report(query)
        if (!summaryOnly) payload.quota = await reader.fetchQuota()
        const body = JSON.stringify(payload)
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': Buffer.byteLength(body) })
        res.end(body)
      }, error => {
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({ ok: false, error: String(error?.message ?? error) }))
      })
    },
  }), 'usage-stats: route')

  // Warm the cache once so the first tab open is not a cold scan.
  ctx.effect(() => {
    const timer = setTimeout(() => { void reader.ensureFresh() }, 3000)
    if (typeof timer.unref === 'function') timer.unref()
    return () => clearTimeout(timer)
  }, 'usage-stats: warm scan')
}
