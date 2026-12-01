# Changelog

All notable changes to `dsh-usage-stats`. Versions follow semver and every
release is tagged in git.

## 0.2.0 — 2026-12-01

Dashboard release: the tab becomes a real statistics surface.

- Added **today** and **last-24-hour** KPI cards next to the range totals.
- Added range chips (今天 / 近 24 小时 / 近 7 天 / 近 30 天 / 全部) and a custom
  date range (`from` / `to` date inputs).
- Replaced the bar chart with a **smooth area chart** (tokens / requests / cost
  toggle, hourly buckets under 36 h, daily beyond, hover readout with value,
  cost and request count).
- Added **provider** and **model** filters, with counts in each option.
- Added a **provider quota strip**: 5 h / week / month remaining percentages and
  reset countdowns, read from each provider's usage endpoint
  (`providers[].endpoint` + `providers[].apiKeyRef`).
- Added a `provider` column to the request log.
- Host: the report route now takes `from`/`to`/`source`/`provider`/`model`
  instead of `days`, returns `today`, `last24h`, `series`, `facets` and
  `quota`, and reuses one 60 s quota cache.
- Open-source packaging: README, LICENSE, CHANGELOG, npm-ready manifest.

## 0.1.0 — 2026-12-01

First working release.

- Host aggregator over three local sources: DeepSeek Harness sessions (through
  the persistence seam), Codex CLI rollouts (zstd JSONL, with `token_usage_record`
  / `token_count` de-duplication) and Claude Code sessions (per-`message.id`
  grouping of streaming rows).
- Per-file digest cache keyed by `size + mtime` at
  `~/.dsh/usage-stats/ledger.json`.
- `用量 / Usage` conversation view with KPI cards, a daily bar chart and the
  per-request log (tokens, cache hit, estimated cost, speed, first token, total).
- Range (7 / 30 / all), source filter, manual refresh.
