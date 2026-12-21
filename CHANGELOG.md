# Changelog

All notable changes to `dsh-usage-stats`. Versions follow semver and every
release is tagged in git.

## 0.12.0 鈥?2026-12-21

Pagination buttons were inheriting the page container's own class.

- The pager buttons used `class="dsus-page"`, the same class as the page root
  (`flex:1 1 0; width:100%; overflow:hidden; 鈥), so every number/arrow was
  stretched into a full-width flex column 鈥?the grey slivers and the white
  鈥?鈥?box that spanned the row. Buttons now use `dsus-pg` (inline-flex,
  26脳24, centred) and the root keeps `dsus-page`.
- The pager is a card of its own (`bg-layer-1`, 0.5 px border, 12 px radius,
  4 px gaps) matching the table, so it no longer reads as an unstyled strip
  that changes shade with the hovered surface.

## 0.11.0 鈥?2026-12-21

Pagination where the list ends; no dead space.

- Moved the page controls from the log header to a row **below the table**
  (`绗?1 / 20 椤?路 鈥?1 2 鈥?20 鈥?路 姣忛〉 20 鏉), so scrolling to the bottom lands
  on the pager like a list should. The header keeps the count line.
- Bottom padding of the scroll area dropped from 196 px to 16 px: the view area
  already ends above the composer, so the 196 px was pure dead space.

## 0.10.0 鈥?2026-12-21

The scroll box the app expects.

- Replaced the `height:100% + overflow` page (which blanked the tab: the host's
  resize handling aborted the render) with the pattern the bundled Trajectory
  view uses: the root is `flex:1 1 0; min-height:0; overflow:hidden` and an
  inner pane takes `flex:1; min-height:0; overflow-y:auto`.
- Opening the tab now resets that inner pane to the top (`scrollTop = 0`), so it
  no longer starts mid-page after a reload or tab switch.
- The log renders all 20 rows of the current page in the scroll flow; the
  196 px bottom padding keeps the last rows and pager above the pinned
  composer.

## 0.9.0 鈥?2026-12-21

Scroll the whole log under a pinned composer.

- The usage page is its own scroll area again (inside the view area the host
  sizes to the space above the overlay composer), with ~200 px bottom padding so
  the last rows and the pager clear the composer.
- The request table no longer has an inner 200 px scroll box: all 20 rows of a
  page render in the page flow, so scrolling shows the full steps instead of a
  two-row window.
- The composer stays pinned by the host while the page scrolls underneath.

## 0.8.0 鈥?2026-12-21

Range-consistent KPIs and today's spend beside the composer.

- The KPI row now follows the selected range only: one spend card labelled for
  that range (浠婃棩娑堣€?/ 杩?24 灏忔椂娑堣€?/ 杩?7 澶╂秷鑰?/ 杩?30 澶╂秷鑰?/ 鍏ㄩ儴娑堣€?/
  鍖洪棿娑堣€?, then requests, tokens, cache-hit rate and output speed. The fixed
  鈥渢oday鈥?and 鈥渓ast 24 h鈥?cards are gone, so a 7-day view no longer mixes in
  today's numbers.
- Opening the Usage tab scrolls the view back to the top instead of starting
  where the chat left off.
- New **浠婃棩娑堣垂** chip next to the context meter under the composer, fed by a
  lightweight `?summary=1` host response (today + last 24 h only) and refreshed
  every 60 s and on window focus.

## 0.7.0 鈥?2026-12-02

Fits the view without a nested scroller.

- The page no longer sets its own height or scroll: it flows inside the view,
  which removes the `ResizeObserver` loop that could abort the first paint and
  leave the tab half-drawn.
- The trend chart is 140 px and the request table 200 px, so the cards, quota,
  chart and log all sit above the composer.
- Pagination moved into the log header (`鍏?N 鏉?路 绗?1 / 20 椤?鈥?1 2 鈥?20 鈥?路
  姣忛〉 20 鏉), so the controls stay visible even when the table scrolls.

## 0.6.0 鈥?2026-12-02

Layout hardening.

- Sections no longer shrink inside the view flex column, so the request log can
  no longer collapse to zero height (that is why the rows disappeared while the
  pager stayed visible).
- The page keeps its own scroll area with a stable scrollbar gutter, which stops
  the resize loop that could abort the first paint and leave the tab blank.
- An error boundary wraps the tab: a render failure now shows the stack instead
  of an empty panel.

## 0.5.0 鈥?2026-12-02

Reading a long list without a spreadsheet.

- The trend tooltip now shows **only the metric you selected** 鈥?tokens, requests
  or cost 鈥?instead of all three at once.
- The request log is **paginated**: 20 rows per page by default (20 / 50 / 100),
  numbered pages with ellipses, previous/next, and a 鈥滃叡 N 鏉★紝宸茶浇鍏ユ渶杩?M 鏉♀€?  header so the sample size is never implied.
- The page no longer scrolls itself inside the view; that nested scroller made
  the renderer abort the first paint (a `ResizeObserver` loop), which is why the
  tab could come up blank. The table keeps its own 420 px scroll area.

## 0.4.0 鈥?2026-12-02

Filter correctness and provenance.

- **The today and last-24-hour cards now follow the source, provider and model
  filters.** Picking Codex shows Codex's spend for today, not everybody's; only
  the range chips (浠婂ぉ / 24 h / 7 d / 30 d / all) leave those two cards alone.
- The Harness source is labelled **DeepSeek Harness**, so another harness can sit
  beside it without ambiguity.
- Every request row carries its provenance: hover the source cell to see the
  session id (Harness) or the rollout / transcript filename (Codex, Claude), so a
  surprising row can be traced back to the log it came from.
- Ledger entries store that `ref`, so provenance survives rescans.

## 0.3.0 鈥?2026-12-01

Provider identity and price sync.

- **A provider is now the route a call actually went through**, not the model
  vendor: Harness logs its route id (`opencode-go`), Codex its `base_url` host
  (a local proxy, a relay, 鈥?, Claude Code its `ANTHROPIC_BASE_URL` host. Each
  is labelled through `providers[].routes`, `providerHosts`, `routeLabels`, and
  finally `modelRoutes`; a call with no route shows as 鏈爣娉?instead of being
  attributed to the model vendor.
- **Daily price sync** from `models.dev` (`pricingUrl`, `pricingRefreshHours`,
  `usdToCny`), cached in the ledger with the model count exposed in the tab. An
  explicit `pricing` entry still wins, because a relay's price is not list price.
- Ledger schema v2 (records carry the route); the first scan after upgrading
  rebuilds it.
- The tab shows the price source and date next to the scan time.

## 0.2.0 鈥?2026-12-01

Dashboard release: the tab becomes a real statistics surface.

- Added **today** and **last-24-hour** KPI cards next to the range totals.
- Added range chips (浠婂ぉ / 杩?24 灏忔椂 / 杩?7 澶?/ 杩?30 澶?/ 鍏ㄩ儴) and a custom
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

## 0.1.0 鈥?2026-12-01

First working release.

- Host aggregator over three local sources: DeepSeek Harness sessions (through
  the persistence seam), Codex CLI rollouts (zstd JSONL, with `token_usage_record`
  / `token_count` de-duplication) and Claude Code sessions (per-`message.id`
  grouping of streaming rows).
- Per-file digest cache keyed by `size + mtime` at
  `~/.dsh/usage-stats/ledger.json`.
- `鐢ㄩ噺 / Usage` conversation view with KPI cards, a daily bar chart and the
  per-request log (tokens, cache hit, estimated cost, speed, first token, total).
- Range (7 / 30 / all), source filter, manual refresh.
