# Usage statistics

A **用量 / Usage** tab beside the conversation views: one row per model call
across the three CLIs this machine actually runs, with the figures the request
cost you in tokens, time, and (estimated) money.

## What it shows

- **KPI cards** — today's spend, the last 24 hours, and the selected range's
  estimated cost, request count, token volume, cache-hit rate and mean output
  speed.
- **Provider quota** — for each configured provider, the 5-hour / weekly /
  monthly remaining percentage and its reset countdown, read from that
  provider's own usage endpoint.
- **Trend chart** — a smooth area chart with a Tokens / Requests / Cost toggle.
  Buckets are hourly when the range is 36 hours or less and daily otherwise;
  hovering shows that bucket's value, cost and request count.
- **Filters** — 今天 / 近 24 小时 / 近 7 天 / 近 30 天 / 全部, a custom
  `from`–`to` date range, source (全部 / Harness / Codex / Claude Code), provider
  and model. Provider and model options carry their request counts.
- **Request log** — the newest 400 calls: time, app, model, provider, new input,
  output, cache read, hit rate, estimated cost, output speed, first token, total
  time.

## Where the numbers come from

| Source | Files | Per-call usage | Timing |
| --- | --- | --- | --- |
| DeepSeek Harness | `~/.dsh/sessions/**` through the session-persistence seam | `assistant/message.usage` (`inputTokens`, `cacheReadTokens`, `cacheWriteTokens`, `outputTokens`) | `step/start` → `assistant/message`; first token from the message's retained timed stream |
| Codex CLI | `~/.codex/sessions/**/*.jsonl[.zst]` | `token_usage_record.usage`, falling back to `event_msg:token_count.info.last_token_usage`; the duplicate surface is removed by a usage-tuple match | request dispatch → usage record; first token from `item_completed.started_at_ms` of the first output item |
| Claude Code | `~/.claude/projects/**/*.jsonl` | `assistant.message.usage` (`input_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens`, `output_tokens`) | previous log line → first/last assistant line of the call |

Normalization rules that matter:

- Claude writes one call as several `assistant` lines (one per content block);
  the unfinished blocks carry zero usage, so lines are grouped by `message.id`
  and the row with the largest token total wins. `<synthetic>` rows are skipped.
- Codex can log usage twice; the rich record is emitted and the matching
  `token_count` is consumed, with a 120 s tolerance (the pair can be far apart).
- Codex `input_tokens` may or may not include the cached part depending on the
  CLI generation, so uncached input is derived as
  `total − output − cacheRead − cacheWrite`.
- Token totals are `uncached input + cache read + cache write + output`, i.e. the
  volume actually billed, not the context size.
- Cache-hit rate is `cache read / (uncached + cache read + cache write)`.

## Provider identity

A provider is the **route the call went through**, which each CLI records in its
own way:

| Source | Route source | Example |
| --- | --- | --- |
| Harness | `request/header.config.provider` | `opencode-go` |
| Codex CLI | `[model_providers.*] base_url` in `~/.codex/config.toml` (falling back to `session_meta.model_provider`) | `127.0.0.1:15721` |
| Claude Code | `env.ANTHROPIC_BASE_URL` in `~/.claude/settings.json` | `linkai.pics` |

Labels resolve in this order, and a call that matches none is shown as 未标注
rather than being credited to the model vendor:

1. `providers[].routes` — a quota provider claiming that route id
2. `routeLabels` — raw route id → label
3. `providerHosts` — base-URL host → label
4. `providers[].models` — model glob when the log carried no route
5. `modelRoutes` — explicit `{ match, provider }` rules

Because a relay can serve `deepseek-*` or `claude-*` under its own base URL, the
model name never decides the provider on its own.

## Pricing

`models.dev` is fetched at most once per `pricingRefreshHours` (default 24) and
cached in the ledger; the tab shows the source and the date. Resolution order
for one model:

1. `pricing` — an explicit entry, CNY per 1M, substring-matched. This is the
   operator saying what the route actually charges.
2. the synced `models.dev` table (USD list price × `usdToCny`)
3. the built-in family table below

| Model family | miss input | cached input | output |
| --- | --- | --- | --- |
| `deepseek*` | 2 | 0.2 | 8 |
| `claude-opus*` | 35.5 | 3.55 | 177.5 |
| `claude-sonnet*` | 21.3 | 2.13 | 106.5 |
| `claude-haiku*` | 7.1 | 0.71 | 35.5 |
| `gpt-5*`, `codex-auto-review` | 8.9 | 0.89 | 71 |

## Provider quota

Each entry in `providers` is one quota probe:

```yaml
providers:
  - id: opencode-go
    label: OpenCode Go
    endpoint: https://opencode.ai/zen/go/v1/usage
    apiKeyRef: OPENCODE_GO_API_KEY
```

The endpoint must answer the shape OpenCode Go uses:

```json
{ "usage": { "rolling": { "percent": 4, "resetsAt": "…" },
             "weekly":  { "percent": 7, "resetsAt": "…" },
             "monthly": { "percent": 12, "resetsAt": "…" } } }
```

`percent` is the **used** share; remaining is derived. A relay that exposes the
same route joins the strip by adding one entry. Readings are cached for 60 s,
and a provider without a resolvable key shows 未配置密钥 instead of disappearing.

## Cost is an estimate

Prices resolve per model (see Pricing above): an explicit `pricing` entry wins,
then the daily `models.dev` table, then the built-in family table. The Claude
rows in the built-in table were fitted from Claude Code's own `cost-state`
snapshots on this machine (residual 0 at $5 / $25 / $0.50 per 1M), which is what
a relay may charge even though list price differs. Treat the card as a
comparison, never as a bill.

## Caching and rescanning

Parsed per-file digests live in `~/.dsh/usage-stats/ledger.json`, keyed by the
file's `size` + `mtimeMs`, so a rescan only re-reads files that changed. The
cold scan of ~0.9 GB of Codex rollouts plus 220 MB of Claude sessions takes a
few seconds; warm rescans are a `stat` per file. Deleting the ledger forces a
full rebuild.

## Configuration

`cordis.patch.yml`:

| Field | Default | Meaning |
| --- | --- | --- |
| `dshSessionsDir` | `<home>/.dsh/sessions` | Harness sessions (read through persistence, so the path is informational). |
| `codexSessionsDir` | `~/.codex/sessions` | Codex rollout root. |
| `claudeProjectsDir` | `~/.claude/projects` | Claude Code project root. |
| `refreshSeconds` | `180` | Minimum interval between scans. |
| `maxSteps` | `400` | Rows sent to the browser. |
| `pricing` | `{}` | Per-family CNY/1M overrides. |
| `providers` | `[]` | Quota probes (endpoint + credential reference). |

## Limits

- **Estimated cost**, not a bill: subscription plans (Claude Max, Codex plans,
  OpenCode Go) are priced per token here, so a flat-rate month still shows a
  nominal cost.
- **Claude first-token** is the gap from the previous log line to the call's first
  assistant line, which includes client queueing; it is a proxy, not provider
  TTFT. Claude has no per-request duration field.
- **Harness first-token** comes from the message's retained timed stream; when a
  step's stream was compacted, the figure is the earliest retained chunk.
- Sessions are read read-only; nothing is written into any CLI's own directory.
- Rows are capped by `maxSteps` (newest first); the KPIs and the chart always
  cover the whole range, not just the visible rows.
- The custom date range is inclusive of both days, in the browser's time zone.
