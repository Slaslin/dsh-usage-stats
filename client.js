/**
 * dsh-usage-stats — Client half.
 *
 * The `usage` Conversation View tab: KPI cards (today, last 24 h, range),
 * provider quota, a smooth trend chart, and the per-call log for DeepSeek
 * Harness, Codex CLI and Claude Code.
 *
 * Data comes from the Host half at /dsh-usage-stats/data.
 */

window.__ModuleLoader__.load({
  id: '@tian12317/dsh-usage-stats',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useMemo, useRef, useState } = React;

    const NS = 'usage-stats';    const DATA_PATH = '/dsh-usage-stats/data';
    const HOUR = 3600000;
    const DAY = 86400000;

    const DICTS = {
      en: {
        'tab.label': 'Usage',
        'page.title': 'Usage statistics',
        'page.refresh': 'Refresh',
        'page.scanning': 'Scanning {phase}…',
        'page.scanned': 'Scanned {time}',
        'pricing.synced': 'Prices: models.dev · {time}',
        'pricing.builtin': 'Prices: built-in table',
        'provider.unknown': 'Unlabelled',
        'range.today': 'Today',
        'range.24h': '24 h',
        'range.7d': '7 days',
        'range.30d': '30 days',
        'range.all': 'All time',
        'range.from': 'From',
        'range.to': 'To',
        'source.all': 'All',
        'source.dsh': 'DeepSeek Harness',
        'source.codex': 'Codex',
        'source.claude': 'Claude Code',
        'filter.provider': 'Provider',
        'filter.model': 'Model',
        'filter.all': 'All',
        'kpi.today': 'Today',
        'kpi.24h': 'Last 24 h',
        'kpi.cost': 'Estimated cost',
        'cost.today': 'Today spend',
        'cost.24h': 'Last 24 h spend',
        'cost.7d': 'Last 7 days spend',
        'cost.30d': 'Last 30 days spend',
        'cost.all': 'All-time spend',
        'cost.custom': 'Range spend',
        'dock.today': 'Today {cost}',
        'dock.todayTitle': "Today's estimated spend across DeepSeek Harness, Codex CLI and Claude Code",
        'kpi.calls': 'Requests',
        'kpi.tokens': 'Tokens',
        'kpi.cacheHit': 'Cache hit',
        'kpi.speed': 'Output speed',
        'quota.title': 'Quota',
        'quota.rolling': '5 h',
        'quota.weekly': 'Week',
        'quota.monthly': 'Month',
        'quota.left': '{percent}% left',
        'quota.reset': '{time} left',
        'quota.soon': 'resetting',
        'quota.missing': 'no API key',
        'quota.failed': 'unavailable',
        'trend.title': 'Usage trend',
        'trend.tokens': 'Tokens',
        'trend.calls': 'Requests',
        'trend.cost': 'Cost',
        'table.title': 'Request log',
        'table.time': 'Time',
        'table.source': 'App',
        'table.model': 'Model',
        'table.provider': 'Provider',
        'table.input': 'New input',
        'table.output': 'Output',
        'table.cacheRead': 'Cache read',
        'table.hit': 'Hit rate',
        'table.cost': 'Cost',
        'table.speed': 'Speed',
        'table.ttft': 'First token',
        'table.duration': 'Total',
        'table.empty': 'No requests in this range.',
        'table.total': '{count} requests',
        'table.capped': '{count} of {total} requests loaded',
        'table.pageOf': 'Page {page} / {pages}',
        'table.prev': 'Previous page',
        'table.next': 'Next page',
        'table.perPage': 'Rows per page',
        'table.perPageOption': '{size} / page',
        'state.loading': 'Reading local session logs…',
        'state.error': 'Could not read usage data: {message}',
        'unit.perSecond': '{value} tok/s',
        'unit.seconds': '{value}s',
        'unit.ms': '{value}ms',
      },
      zh: {
        'tab.label': '用量',
        'page.title': '用量统计',
        'page.refresh': '刷新',
        'page.scanning': '正在扫描 {phase}…',
        'page.scanned': '扫描于 {time}',
        'pricing.synced': '价格：models.dev · {time}',
        'pricing.builtin': '价格：内置价目表',
        'provider.unknown': '未标注',
        'range.today': '今天',
        'range.24h': '近 24 小时',
        'range.7d': '近 7 天',
        'range.30d': '近 30 天',
        'range.all': '全部',
        'range.from': '从',
        'range.to': '至',
        'source.all': '全部',
        'source.dsh': 'DeepSeek Harness',
        'source.codex': 'Codex',
        'source.claude': 'Claude Code',
        'filter.provider': '供应商',
        'filter.model': '模型',
        'filter.all': '全部',
        'kpi.today': '今日消耗',
        'kpi.24h': '近 24 小时',
        'kpi.cost': '总成本（估算）',
        'cost.today': '今日消耗',
        'cost.24h': '近 24 小时消耗',
        'cost.7d': '近 7 天消耗',
        'cost.30d': '近 30 天消耗',
        'cost.all': '全部消耗',
        'cost.custom': '区间消耗',
        'dock.today': '今日消费 {cost}',
        'dock.todayTitle': '今日 DeepSeek Harness / Codex CLI / Claude Code 的估算总花费',
        'kpi.calls': '总请求数',
        'kpi.tokens': '真实消耗 Tokens',
        'kpi.cacheHit': '缓存命中率',
        'kpi.speed': '输出速度',
        'quota.title': '额度',
        'quota.rolling': '5 小时',
        'quota.weekly': '本周',
        'quota.monthly': '本月',
        'quota.left': '剩余 {percent}%',
        'quota.reset': '{time} 后重置',
        'quota.soon': '即将重置',
        'quota.missing': '未配置密钥',
        'quota.failed': '不可用',
        'trend.title': '使用趋势',
        'trend.tokens': 'Tokens',
        'trend.calls': '请求',
        'trend.cost': '成本',
        'table.title': '请求日志',
        'table.time': '时间',
        'table.source': '应用',
        'table.model': '模型',
        'table.provider': '供应商',
        'table.input': '新增输入',
        'table.output': '输出',
        'table.cacheRead': '缓存命中',
        'table.hit': '命中率',
        'table.cost': '成本',
        'table.speed': '速度',
        'table.ttft': '首字',
        'table.duration': '总耗时',
        'table.empty': '这个时间范围还没有请求记录。',
        'table.total': '共 {count} 条',
        'table.capped': '共 {total} 条，已载入最近 {count} 条',
        'table.pageOf': '第 {page} / {pages} 页',
        'table.prev': '上一页',
        'table.next': '下一页',
        'table.perPage': '每页条数',
        'table.perPageOption': '每页 {size} 条',
        'state.loading': '正在读取本地会话日志…',
        'state.error': '读取用量数据失败：{message}',
        'unit.perSecond': '{value} tok/s',
        'unit.seconds': '{value}s',
        'unit.ms': '{value}ms',
      },
    };

    function activeLanguage() {
      const lang = (document.documentElement.lang || navigator.language || 'en').toLowerCase();
      return lang.startsWith('zh') ? 'zh' : 'en';
    }

    function makeTranslate(props) {
      const dict = DICTS[activeLanguage()];
      return (key, params) => {
        const seat = props && typeof props.t === 'function' ? props.t : undefined;
        if (seat !== undefined) {
          try {
            const out = seat(key, params);
            if (typeof out === 'string' && out !== '' && out !== key) return out;
          } catch { /* fall through */ }
        }
        let text = dict[key] ?? DICTS.en[key] ?? key;
        if (params !== undefined && params !== null) {
          for (const [name, value] of Object.entries(params)) text = text.split(`{${name}}`).join(String(value));
        }
        return text;
      };
    }

    const locale = activeLanguage() === 'zh' ? 'zh-CN' : 'en-US';

    function formatTokens(value) {
      if (!Number.isFinite(value)) return '—';
      if (value >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
      if (value >= 1e6) return `${(value / 1e6).toFixed(1)}M`;
      if (value >= 1e4) return `${(value / 1e3).toFixed(1)}K`;
      return new Intl.NumberFormat(locale).format(Math.round(value));
    }

    function formatCost(value) {
      if (!Number.isFinite(value)) return '—';
      if (value > 0 && value < 0.01) return '¥<0.01';
      return `¥${value.toFixed(2)}`;
    }

    function formatClock(ts) {
      try {
        return new Date(ts).toLocaleString(locale, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
      } catch {
        return new Date(ts).toISOString().slice(5, 16).replace('T', ' ');
      }
    }

    function formatDay(ts) {
      try {
        return new Date(ts).toLocaleDateString(locale, { month: '2-digit', day: '2-digit' });
      } catch {
        return new Date(ts).toISOString().slice(5, 10);
      }
    }

    function formatHour(ts) {
      try {
        return new Date(ts).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
      } catch {
        return new Date(ts).toISOString().slice(11, 16);
      }
    }

    function formatCountdown(ms) {
      if (!Number.isFinite(ms) || ms <= 0) return null;
      const minutes = Math.floor(ms / 60000);
      if (minutes < 60) return `${Math.max(1, minutes)}m`;
      const hours = Math.floor(minutes / 60);
      if (hours < 24) return `${hours}h${minutes % 60 > 0 ? `${minutes % 60}m` : ''}`;
      return `${Math.floor(hours / 24)}d${hours % 24 > 0 ? `${hours % 24}h` : ''}`;
    }

    function formatMs(ms, t) {
      if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
      if (ms < 1000) return t('unit.ms', { value: Math.round(ms) });
      return t('unit.seconds', { value: (ms / 1000).toFixed(1) });
    }

    const SOURCE_TONE = {
      dsh: 'var(--dsw-alias-state-business-primary)',
      codex: 'var(--dsw-alias-label-tertiary)',
      claude: 'var(--dsw-alias-state-warn-primary)',
    };

    const RANGES = [
      { id: 'today', key: 'range.today' },
      { id: '24h', key: 'range.24h' },
      { id: '7d', key: 'range.7d' },
      { id: '30d', key: 'range.30d' },
      { id: 'all', key: 'range.all' },
    ];

    function rangeBounds(id, custom) {
      const now = Date.now();
      if (id === 'custom') return { from: custom.from, to: custom.to };
      if (id === 'today') {
        const start = new Date(now);
        start.setHours(0, 0, 0, 0);
        return { from: start.getTime(), to: now };
      }
      if (id === '24h') return { from: now - DAY, to: now };
      if (id === '7d') return { from: now - 7 * DAY, to: now };
      if (id === '30d') return { from: now - 30 * DAY, to: now };
      return { from: 0, to: now };
    }

    const STYLES = `
.dsus-page { display: flex; flex-direction: column; box-sizing: border-box;
  flex: 1 1 0; min-height: 0; width: 100%; overflow: hidden;
  color: var(--dsw-alias-label-secondary);
  --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2);
  --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2); }
.dsus-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden;
  display: flex; flex-direction: column; gap: 10px; box-sizing: border-box;
  padding: 12px 20px 16px; }
.dsus-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; flex: 0 0 auto; }
.dsus-title { font-size: 15px; font-weight: 600; color: var(--dsw-alias-label-primary); margin-right: 2px; }
.dsus-group { display: inline-flex; align-items: center; gap: 2px; padding: 2px;
  border-radius: 9px; background: var(--dsw-alias-bg-layer-2); }
.dsus-chip { padding: 3px 9px; border: 0; border-radius: 7px; background: transparent;
  color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer; white-space: nowrap; }
.dsus-chip[aria-pressed='true'] { background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary); box-shadow: 0 0 0 0.5px var(--dsw-alias-border-l2); }
.dsus-chip:hover { color: var(--dsw-alias-label-primary); }
.dsus-select { height: 26px; padding: 0 6px; border-radius: 7px; font: inherit; font-size: 12px;
  border: 0.5px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary); max-width: 190px; }
.dsus-date { height: 26px; padding: 0 6px; border-radius: 7px; font: inherit; font-size: 12px;
  border: 0.5px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary); }
.dsus-ghost { padding: 4px 10px; border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 8px; background: transparent; color: var(--dsw-alias-label-secondary);
  font: inherit; font-size: 12px; cursor: pointer; }
.dsus-ghost:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dsus-note { font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.dsus-spacer { margin-left: auto; }
.dsus-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; flex: 0 0 auto; }
.dsus-card { border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 12px;
  padding: 10px 13px; background: var(--dsw-alias-bg-layer-1); min-width: 0; }
.dsus-cardLabel { font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.dsus-cardValue { font-size: 21px; line-height: 28px; color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dsus-cardSub { font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.dsus-quota { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; flex: 0 0 auto;
  border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 12px; padding: 9px 13px;
  background: var(--dsw-alias-bg-layer-1); }
.dsus-quotaTitle { font-size: 12px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.dsus-quotaName { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsus-quotaWin { display: inline-flex; align-items: baseline; gap: 6px; padding: 2px 9px;
  border-radius: 999px; background: var(--dsw-alias-bg-layer-2); font-size: 12px;
  font-variant-numeric: tabular-nums; }
.dsus-quotaWin b { font-weight: 500; color: var(--dsw-alias-label-primary); }
.dsus-quotaWin span { color: var(--dsw-alias-label-tertiary); font-size: 11px; }
.dsus-panel { border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1); padding: 12px 14px 10px; flex: 0 0 auto; }
.dsus-panelHead { display: flex; align-items: center; justify-content: space-between; gap: 12px;
  margin-bottom: 6px; flex: 0 0 auto; }
.dsus-panelTitle { font-size: 12px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.dsus-chartWrap { position: relative; }
.dsus-chart { display: block; width: 100%; height: 140px; }
.dsus-chart text { fill: var(--dsw-alias-label-tertiary); font-size: 10px; }
.dsus-tip { position: absolute; pointer-events: none; z-index: 2; padding: 6px 9px;
  border-radius: 8px; background: var(--dsw-alias-tooltip-bg, rgba(20,22,26,.92));
  color: var(--dsw-alias-tooltip-label, #fff); font-size: 11px; line-height: 16px;
  white-space: nowrap; transform: translate(-50%, -100%); }
.dsus-tableWrap { border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1); overflow-x: auto; overflow-y: visible;
  flex: 0 0 auto; }
.dsus-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.dsus-table th { position: sticky; top: 0; z-index: 1; background: var(--dsw-alias-bg-layer-1);
  text-align: left; font-weight: 500; color: var(--dsw-alias-label-tertiary);
  padding: 9px 10px; border-bottom: 0.5px solid var(--dsw-alias-border-l2); white-space: nowrap; }
.dsus-table td { padding: 7px 10px; border-bottom: 0.5px solid var(--dsw-alias-border-l2);
  color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.dsus-table tr:last-child td { border-bottom: 0; }
.dsus-num { text-align: right; font-variant-numeric: tabular-nums; }
.dsus-model { max-width: 190px; overflow: hidden; text-overflow: ellipsis; }
.dsus-src { display: inline-flex; align-items: center; gap: 5px; }
.dsus-srcDot { width: 7px; height: 7px; border-radius: 50%; }
.dsus-pager { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; flex: 0 0 auto;
  box-sizing: border-box; padding: 6px 10px; border: 0.5px solid var(--dsw-alias-border-l1);
  border-radius: 12px; background: var(--dsw-alias-bg-layer-1); }
.dsus-pg { display: inline-flex; align-items: center; justify-content: center;
  min-width: 26px; height: 24px; padding: 0 6px; border: 0.5px solid transparent;
  border-radius: 6px; background: transparent; color: var(--dsw-alias-label-secondary);
  font: inherit; font-size: 12px; font-variant-numeric: tabular-nums; cursor: pointer; }
.dsus-pg:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dsus-pg[aria-current='page'] { background: var(--dsw-alias-bg-layer-2);
  border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); }
.dsus-pg:disabled { opacity: 0.4; cursor: default; }
.dsus-empty { padding: 30px 10px; text-align: center; color: var(--dsw-alias-label-tertiary); font-size: 12px; }
.dsus-err { color: var(--dsw-alias-state-error-primary); }
`;

    /** Monotone cubic path through evenly spaced points (no overshoot). */
    function smoothPath(points) {
      if (points.length === 0) return '';
      if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
      const d = [`M ${points[0].x} ${points[0].y}`];
      for (let i = 0; i < points.length - 1; i += 1) {
        const p0 = points[i - 1] ?? points[i];
        const p1 = points[i];
        const p2 = points[i + 1];
        const p3 = points[i + 2] ?? p2;
        const c1x = p1.x + (p2.x - p0.x) / 6;
        const c1y = p1.y + (p2.y - p0.y) / 6;
        const c2x = p2.x - (p3.x - p1.x) / 6;
        const c2y = p2.y - (p3.y - p1.y) / 6;
        d.push(`C ${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`);
      }
      return d.join(' ');
    }

    function TrendChart({ series, metric, hourly, t }) {
      const [hover, setHover] = useState(null);
      const wrapRef = useRef(null);
      const width = 1000;
      const height = 150;
      const padLeft = 46;
      const padRight = 12;
      const padTop = 12;
      const padBottom = 22;
      if (series.length === 0) return h('div', { className: 'dsus-empty' }, t('table.empty'));

      const valueOf = entry => (metric === 'cost' ? entry.cost : metric === 'calls' ? entry.calls : entry.tokens);
      const values = series.map(valueOf);
      const max = Math.max(...values, metric === 'cost' ? 0.01 : 1);
      const innerW = width - padLeft - padRight;
      const innerH = height - padTop - padBottom;
      const step = series.length > 1 ? innerW / (series.length - 1) : 0;
      const points = series.map((entry, index) => ({
        x: padLeft + (series.length > 1 ? index * step : innerW / 2),
        y: padTop + innerH - (valueOf(entry) / max) * innerH,
        entry,
      }));
      const line = smoothPath(points);
      const area = `${line} L ${points[points.length - 1].x} ${padTop + innerH} L ${points[0].x} ${padTop + innerH} Z`;
      const labelOf = ts => (hourly ? formatHour(ts) : formatDay(ts));
      const formatValue = value => (metric === 'cost' ? formatCost(value) : metric === 'calls' ? String(Math.round(value)) : formatTokens(value));
      const ticks = [0, 0.5, 1].map(fraction => ({
        value: max * fraction,
        y: padTop + innerH - innerH * fraction,
      }));
      const labelEvery = Math.max(1, Math.ceil(series.length / 6));

      const onMove = event => {
        const wrap = wrapRef.current;
        if (wrap === null) return;
        const rect = wrap.getBoundingClientRect();
        const x = ((event.clientX - rect.left) / rect.width) * width;
        if (x < padLeft - 4 || x > width - padRight + 4) { setHover(null); return }
        const index = series.length > 1
          ? Math.min(series.length - 1, Math.max(0, Math.round((x - padLeft) / step)))
          : 0;
        setHover(index);
      };

      const active = hover !== null ? points[hover] : null;

      return h('div', { className: 'dsus-chartWrap', ref: wrapRef, onMouseMove: onMove, onMouseLeave: () => setHover(null) },
        h('svg', { className: 'dsus-chart', viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: 'none', role: 'img' },
          h('defs', {},
            h('linearGradient', { id: 'dsusFill', x1: '0', y1: '0', x2: '0', y2: '1' },
              h('stop', { offset: '0%', stopColor: 'var(--dsw-alias-state-business-primary)', stopOpacity: 0.28 }),
              h('stop', { offset: '100%', stopColor: 'var(--dsw-alias-state-business-primary)', stopOpacity: 0.02 }))),
          ticks.map(tick => h('g', { key: tick.y },
            h('line', {
              x1: padLeft, x2: width - padRight, y1: tick.y, y2: tick.y,
              stroke: 'var(--dsw-alias-border-l2)', strokeWidth: 0.5, strokeDasharray: '3 4',
            }),
            h('text', { x: padLeft - 8, y: tick.y + 3, textAnchor: 'end' }, formatValue(tick.value)))),
          h('path', { d: area, fill: 'url(#dsusFill)', stroke: 'none' }),
          h('path', { d: line, fill: 'none', stroke: 'var(--dsw-alias-state-business-primary)', strokeWidth: 2, strokeLinecap: 'round' }),
          points.map((point, index) => (index % labelEvery === 0
            ? h('text', { key: point.entry.ts, x: point.x, y: height - 6, textAnchor: 'middle' }, labelOf(point.entry.ts))
            : null)),
          active !== null ? h('g', {},
            h('line', {
              x1: active.x, x2: active.x, y1: padTop, y2: padTop + innerH,
              stroke: 'var(--dsw-alias-border-l3)', strokeWidth: 1, strokeDasharray: '3 3',
            }),
            h('circle', { cx: active.x, cy: active.y, r: 4, fill: 'var(--dsw-alias-state-business-primary)', stroke: 'var(--dsw-alias-bg-layer-1)', strokeWidth: 1.5 })) : null),
        active !== null
          ? h('div', {
            className: 'dsus-tip',
            style: {
              left: `${(active.x / width) * 100}%`,
              top: `${(active.y / height) * 100 - 2}%`,
            },
          }, `${labelOf(active.entry.ts)} · ${formatValue(valueOf(active.entry))}`)
          : null);
    }

    function KpiCard({ label, value, sub }) {
      return h('div', { className: 'dsus-card' },
        h('div', { className: 'dsus-cardLabel' }, label),
        h('div', { className: 'dsus-cardValue', title: value }, value),
        sub !== undefined ? h('div', { className: 'dsus-cardSub' }, sub) : null);
    }

    function SourceDot({ source }) {
      return h('span', { className: 'dsus-src' },
        h('span', { className: 'dsus-srcDot', style: { background: SOURCE_TONE[source] ?? 'currentColor' } }),
        source === 'dsh' ? 'DeepSeek Harness' : source === 'codex' ? 'Codex' : 'Claude');
    }

    function QuotaStrip({ quota, t, tick }) {
      if (!Array.isArray(quota) || quota.length === 0) return null;
      return h('div', { className: 'dsus-quota' },
        h('span', { className: 'dsus-quotaTitle' }, t('quota.title')),
        quota.map(provider => h('span', { key: provider.id, style: { display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
          h('span', { className: 'dsus-quotaName' }, provider.label),
          provider.ok === true
            ? provider.windows.map(window => {
              const at = window.resetsAt ? Date.parse(window.resetsAt) : NaN;
              const left = Number.isFinite(at) ? formatCountdown(at - tick) : null;
              return h('span', { key: window.id, className: 'dsus-quotaWin' },
                h('span', {}, t(`quota.${window.id}`)),
                h('b', {}, t('quota.left', { percent: Math.round(window.remainingPercent) })),
                left !== null ? h('span', {}, t('quota.reset', { time: left })) : null);
            })
            : h('span', { className: 'dsus-quotaWin' },
              h('span', {}, provider.error === 'missing-credential' ? t('quota.missing') : t('quota.failed'))))));
    }

    function UsageView(props) {
      const t = useMemo(() => makeTranslate(props), [props]);
      const [range, setRange] = useState('7d');
      const [custom, setCustom] = useState(() => {
        const now = Date.now();
        return {
          from: new Date(now - 7 * DAY).toISOString().slice(0, 10),
          to: new Date(now).toISOString().slice(0, 10),
        };
      });
      const [source, setSource] = useState('all');
      const [provider, setProvider] = useState('all');
      const [model, setModel] = useState('all');
      const [metric, setMetric] = useState('tokens');
      const [data, setData] = useState(null);
      const [error, setError] = useState(null);
      const [nonce, setNonce] = useState(0);
      const [tick, setTick] = useState(() => Date.now());
      const [page, setPage] = useState(1);
      const [pageSize, setPageSize] = useState(20);
      const rootRef = useRef(null);
      const scrollRef = useRef(null);
      const scrolledTopRef = useRef(false);

      // Land at the top: the browser or the shared view may keep the scroll
      // position of the conversation, so reset our own scroll box once.
      useEffect(() => {
        if (scrolledTopRef.current) return;
        if (scrollRef.current !== null && scrollRef.current !== undefined) {
          scrollRef.current.scrollTop = 0;
          scrolledTopRef.current = true;
          return;
        }
        let node = rootRef.current;
        while (node !== null && node !== undefined) {
          const style = typeof getComputedStyle === 'function' ? getComputedStyle(node) : null;
          const scrollable = style !== null && /(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1;
          if (scrollable) {
            node.scrollTop = 0;
            scrolledTopRef.current = true;
            break;
          }
          node = node.parentElement;
        }
      }, [data]);

      useEffect(() => {
        const timer = setInterval(() => setTick(Date.now()), 30000);
        return () => clearInterval(timer);
      }, []);

      const query = useMemo(() => {
        const bounds = rangeBounds(range, {
          from: Date.parse(`${custom.from}T00:00:00`) || 0,
          to: Date.parse(`${custom.to}T23:59:59.999`) || Date.now(),
        });
        const params = new URLSearchParams({
          from: String(bounds.from),
          to: String(bounds.to),
          source,
          provider,
          model,
        });
        return params.toString();
      }, [range, custom, source, provider, model]);

      useEffect(() => {
        let cancelled = false;
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        setError(null);
        fetch(`${DATA_PATH}?${query}`, {
          headers: { accept: 'application/json' },
          cache: 'no-store',
          signal: controller ? controller.signal : undefined,
        })
          .then(response => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
          .then(payload => { if (!cancelled) { setData(payload); setPage(1); } })
          .catch(cause => { if (!cancelled && cause.name !== 'AbortError') setError(cause.message); });
        return () => { cancelled = true; if (controller) controller.abort(); };
      }, [query, nonce]);

      const kpis = data && data.kpis ? data.kpis : null;
      const today = data && data.today ? data.today : null;
      const last24h = data && data.last24h ? data.last24h : null;
      const steps = data && Array.isArray(data.steps) ? data.steps : [];
      const series = data && Array.isArray(data.series) ? data.series : [];
      const facets = data && data.facets ? data.facets : { providers: [], models: [] };
      const scanning = data !== null && data.scanning === true;
      const progress = data && data.progress ? data.progress : null;
      const hourly = data && data.range ? data.range.hourly === true : false;
      const stepsTotal = data && Number.isFinite(data.stepsTotal) ? data.stepsTotal : steps.length;
      const pageCount = Math.max(1, Math.ceil(steps.length / pageSize));
      const currentPage = Math.min(Math.max(1, page), pageCount);
      const pageSteps = steps.slice((currentPage - 1) * pageSize, currentPage * pageSize);
      const pageNumbers = (() => {
        const out = []
        for (let index = 1; index <= pageCount; index += 1) {
          if (index === 1 || index === pageCount || Math.abs(index - currentPage) <= 1) out.push(index)
          else if (out[out.length - 1] !== -1) out.push(-1)
        }
        return out
      })();

      const setRangeAndReset = next => {
        setRange(next);
        setProvider('all');
        setModel('all');
      };

      const pickCustom = (which, value) => {
        setCustom(current => ({ ...current, [which]: value }));
        setRange('custom');
      };

      return h('div', { className: 'dsus-page', ref: rootRef },
        h('style', { key: 'style' }, STYLES),
        h('div', { className: 'dsus-scroll', ref: scrollRef },
        h('div', { className: 'dsus-bar' },
          h('span', { className: 'dsus-title' }, t('page.title')),
          h('span', { className: 'dsus-group', role: 'group' },
            RANGES.map(entry => h('button', {
              key: entry.id,
              type: 'button',
              className: 'dsus-chip',
              'aria-pressed': range === entry.id,
              onClick: () => setRangeAndReset(entry.id),
            }, t(entry.key)))),
          h('input', {
            className: 'dsus-date',
            type: 'date',
            value: custom.from,
            'aria-label': t('range.from'),
            onChange: event => pickCustom('from', event.target.value),
          }),
          h('input', {
            className: 'dsus-date',
            type: 'date',
            value: custom.to,
            'aria-label': t('range.to'),
            onChange: event => pickCustom('to', event.target.value),
          }),
          h('span', { className: 'dsus-group', role: 'group' },
            ['all', 'dsh', 'codex', 'claude'].map(id => h('button', {
              key: id,
              type: 'button',
              className: 'dsus-chip',
              'aria-pressed': source === id,
              onClick: () => setSource(id),
            }, t(`source.${id}`)))),
          h('select', {
            className: 'dsus-select',
            value: provider,
            'aria-label': t('filter.provider'),
            onChange: event => { setProvider(event.target.value); setModel('all'); },
          },
          h('option', { value: 'all' }, `${t('filter.provider')}：${t('filter.all')}`),
          facets.providers.map(entry => h('option', { key: entry.id, value: entry.id }, `${entry.id === 'unknown' ? t('provider.unknown') : entry.id} (${entry.count})`))),
          h('select', {
            className: 'dsus-select',
            value: model,
            'aria-label': t('filter.model'),
            onChange: event => setModel(event.target.value),
          },
          h('option', { value: 'all' }, `${t('filter.model')}：${t('filter.all')}`),
          facets.models.map(entry => h('option', { key: entry.id, value: entry.id }, `${entry.id} (${entry.count})`))),
          h('span', { className: 'dsus-spacer' }),
          h('span', { className: 'dsus-note' },
            data && data.pricing
              ? (data.pricing.source === 'models.dev'
                ? t('pricing.synced', { time: formatDay(data.pricing.at) })
                : t('pricing.builtin'))
              : ''),
          h('span', { className: 'dsus-note' },
            scanning
              ? t('page.scanning', { phase: progress ? `${progress.phase} ${progress.done}/${progress.total}` : '…' })
              : data && data.scannedAt ? t('page.scanned', { time: formatClock(data.scannedAt) }) : ''),
          h('button', { type: 'button', className: 'dsus-ghost', onClick: () => setNonce(value => value + 1) }, t('page.refresh'))),
        error !== null ? h('div', { className: 'dsus-note dsus-err' }, t('state.error', { message: error })) : null,
        data === null
          ? h('div', { className: 'dsus-empty' }, t('state.loading'))
          : h(React.Fragment, null,
            h('div', { className: 'dsus-cards' },
              h(KpiCard, {
                label: t(`cost.${range}`),
                value: formatCost(kpis.cost),
                sub: `${new Intl.NumberFormat(locale).format(kpis.calls)} · ${formatTokens(kpis.tokens)}`,
              }),
              h(KpiCard, { label: t('kpi.calls'), value: new Intl.NumberFormat(locale).format(kpis.calls) }),
              h(KpiCard, { label: t('kpi.tokens'), value: formatTokens(kpis.tokens), sub: `${t('table.output')} ${formatTokens(kpis.outputTokens)}` }),
              h(KpiCard, {
                label: t('kpi.cacheHit'),
                value: kpis.cacheHit === null ? '—' : `${kpis.cacheHit.toFixed(1)}%`,
              }),
              h(KpiCard, {
                label: t('kpi.speed'),
                value: kpis.speed === null ? '—' : t('unit.perSecond', { value: Math.round(kpis.speed) }),
              })),
            h(QuotaStrip, { quota: data.quota, t, tick }),
            h('div', { className: 'dsus-panel' },
              h('div', { className: 'dsus-panelHead' },
                h('span', { className: 'dsus-panelTitle' }, t('trend.title')),
                h('span', { className: 'dsus-group', role: 'group' },
                  ['tokens', 'calls', 'cost'].map(id => h('button', {
                    key: id,
                    type: 'button',
                    className: 'dsus-chip',
                    'aria-pressed': metric === id,
                    onClick: () => setMetric(id),
                  }, t(`trend.${id}`))))),
              h(TrendChart, { series, metric, hourly, t })),
            h('div', { className: 'dsus-panelHead' },
              h('span', { className: 'dsus-panelTitle' }, t('table.title')),
              h('span', { className: 'dsus-note' },
                steps.length >= stepsTotal
                  ? t('table.total', { count: stepsTotal })
                  : t('table.capped', { count: steps.length, total: stepsTotal }))),
            h('div', { className: 'dsus-tableWrap' },
              steps.length === 0
                ? h('div', { className: 'dsus-empty' }, t('table.empty'))
                : h('table', { className: 'dsus-table' },
                  h('thead', {}, h('tr', {},
                    h('th', {}, t('table.time')),
                    h('th', {}, t('table.source')),
                    h('th', {}, t('table.model')),
                    h('th', {}, t('table.provider')),
                    h('th', { className: 'dsus-num' }, t('table.input')),
                    h('th', { className: 'dsus-num' }, t('table.output')),
                    h('th', { className: 'dsus-num' }, t('table.cacheRead')),
                    h('th', { className: 'dsus-num' }, t('table.hit')),
                    h('th', { className: 'dsus-num' }, t('table.cost')),
                    h('th', { className: 'dsus-num' }, t('table.speed')),
                    h('th', { className: 'dsus-num' }, t('table.ttft')),
                    h('th', { className: 'dsus-num' }, t('table.duration')))),
                  h('tbody', {}, pageSteps.map((step, index) => {
                    const prompt = step.input + step.cacheRead + step.cacheWrite;
                    const hit = prompt > 0 ? (step.cacheRead / prompt) * 100 : null;
                    const speed = step.duration !== null && step.duration > 0 && step.output > 0
                      ? step.output / (step.duration / 1000)
                      : null;
                    return h('tr', { key: `${step.ts}-${index}` },
                      h('td', {}, formatClock(step.ts)),
                      h('td', { title: typeof step.ref === 'string' ? step.ref : undefined }, h(SourceDot, { source: step.source })),
                      h('td', { className: 'dsus-model', title: step.model }, step.model || '—'),
                      h('td', {}, step.provider === 'unknown' || step.provider === '' ? t('provider.unknown') : step.provider),
                      h('td', { className: 'dsus-num' }, formatTokens(step.input)),
                      h('td', { className: 'dsus-num' }, formatTokens(step.output)),
                      h('td', { className: 'dsus-num' }, formatTokens(step.cacheRead)),
                      h('td', { className: 'dsus-num' }, hit === null ? '—' : `${hit.toFixed(1)}%`),
                      h('td', { className: 'dsus-num' }, formatCost(step.cost)),
                      h('td', { className: 'dsus-num' }, speed === null ? '—' : t('unit.perSecond', { value: Math.round(speed) })),
                      h('td', { className: 'dsus-num' }, formatMs(step.ttft, t)),
                      h('td', { className: 'dsus-num' }, formatMs(step.duration, t)));
                  })))),
            steps.length > 0
              ? h('div', { className: 'dsus-pager' },
                h('span', { className: 'dsus-note' }, t('table.pageOf', { page: currentPage, pages: pageCount })),
                h('span', { className: 'dsus-spacer' }),
                h('button', {
                  type: 'button',
                  className: 'dsus-pg',
                  'aria-label': t('table.prev'),
                  disabled: currentPage <= 1,
                  onClick: () => setPage(currentPage - 1),
                }, '‹'),
                pageNumbers.map((number, index) => (number === -1
                  ? h('span', { key: `gap-${index}`, className: 'dsus-note' }, '…')
                  : h('button', {
                    key: number,
                    type: 'button',
                    className: 'dsus-pg',
                    'aria-current': number === currentPage ? 'page' : undefined,
                    onClick: () => setPage(number),
                  }, String(number)))),
                h('button', {
                  type: 'button',
                  className: 'dsus-pg',
                  'aria-label': t('table.next'),
                  disabled: currentPage >= pageCount,
                  onClick: () => setPage(currentPage + 1),
                }, '›'),
                h('select', {
                  className: 'dsus-select',
                  value: pageSize,
                  'aria-label': t('table.perPage'),
                  onChange: event => { setPageSize(Number(event.target.value)); setPage(1); },
                }, [20, 50, 100].map(size => h('option', { key: size, value: size }, t('table.perPageOption', { size })))))
              : null)));
    }
    function useTodaySpend() {
      const [today, setToday] = useState(null)
      useEffect(() => {
        let cancelled = false
        const load = () => {
          fetch(`${DATA_PATH}?summary=1`, { headers: { accept: 'application/json' }, cache: 'no-store' })
            .then(response => (response.ok ? response.json() : null))
            .then(payload => { if (!cancelled && payload && payload.ok === true && payload.today) setToday(payload.today) })
            .catch(() => { /* keep the last reading */ })
        }
        load()
        const timer = setInterval(load, 60000)
        const onFocus = () => load()
        if (typeof window !== 'undefined') window.addEventListener('focus', onFocus)
        return () => {
          cancelled = true
          clearInterval(timer)
          if (typeof window !== 'undefined') window.removeEventListener('focus', onFocus)
        }
      }, [])
      return today
    }

    /** Today's estimated spend beside the composer's context meter. */
    function TodaySpend(props) {
      const t = useMemo(() => makeTranslate(props), [props])
      const today = useTodaySpend()
      if (today === null || !Number.isFinite(today.cost)) return null
      return h('span', {
        title: t('dock.todayTitle'),
        style: {
          display: 'inline-flex', alignItems: 'center', gap: '4px',
          fontSize: '11px', lineHeight: '16px', color: 'var(--dsw-alias-label-tertiary)',
          fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
        },
      }, t('dock.today', { cost: formatCost(today.cost) }))
    }

    class ViewErrorBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }

      static getDerivedStateFromError(error) {
        return { error }
      }

      render() {
        if (this.state.error !== null) {
          return h('pre', {
            style: {
              margin: '16px', padding: '12px', borderRadius: '8px',
              background: '#2b1414', color: '#ffb4b4', font: '12px/1.5 monospace',
              whiteSpace: 'pre-wrap', overflow: 'auto', maxHeight: '70vh',
            },
          }, `usage-stats render error\n${this.state.error && (this.state.error.stack || this.state.error.message || this.state.error)}`)
        }
        return this.props.children
      }
    }

    function UsageTab(props) {
      return h(ViewErrorBoundary, null, h(UsageView, props))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        try {
          ctx.effect(() => ctx.locale.register(NS, { en: DICTS.en, zh: DICTS.zh }), 'usage-stats: locale');
        } catch (error) {
          console.warn('usage-stats: locale registration failed', error);
        }
        ctx.slots.inject('conversation.view', () => ctx.slots.register({
          name: 'conversation.view',
          id: 'usage',
          order: 40,
          label: activeLanguage() === 'zh' ? '用量' : 'Usage',
          locale: NS,
        }, UsageTab));
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'usage-today',
          order: 10,
          locale: NS,
        }, TodaySpend));
      },
    };
  },
});
