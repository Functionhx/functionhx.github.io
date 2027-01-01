(function initializeContrailCard() {
  "use strict";

  // 首页 AI 编程用量卡片。样式与算法照搬 Contrail dashboard 的 StatsPanel 和 ActivityHeatmap
  // （Functionhx/contrail: dashboard/src/ui/dashboard/components/），只取 token 数量，不显示花费。

  const card = document.querySelector("[data-contrail-card]");
  if (!card) return;

  const base = card.getAttribute("data-contrail-base");
  const scroller = card.querySelector("[data-contrail-heatmap]");
  const grid = card.querySelector("[data-contrail-grid]");
  const tooltip = card.querySelector("[data-contrail-tooltip]");
  const views = card.querySelector("[data-contrail-views]");

  // 与 ActivityHeatmap.jsx 相同的基准：52 周、12px 格子、3px 间距、26px 星期标签列，每周从周日开始。
  // 格子的实际大小由 fitHeatmap 按卡片宽度算；缩到 9px 仍放不下 52 周时才横向滚动。
  const WEEKS = 52;
  const CELL_SIZE = 12;
  const MIN_CELL_SIZE = 9;
  const CELL_GAP = 3;
  const LABEL_WIDTH = 26;
  const DAY_LABELS = ["日", "一", "二", "三", "四", "五", "六"];
  const MONTH_LABELS = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];

  const field = (name) => card.querySelector(`[data-contrail-field="${name}"]`);
  const setField = (name, value) => {
    const node = field(name);
    if (node) node.textContent = value;
  };

  // lib/format.ts 的 formatCompactNumber：一位小数、去掉末尾 0，进位时换下一个单位（999.96M → 1B）。
  function formatCompact(value) {
    const abs = Math.abs(Number(value) || 0);
    if (abs < 1000) return String(Math.round(abs));
    const withSuffix = (number, suffix) => `${Number(number.toFixed(1))}${suffix}`;
    const withCarry = (number, suffix, nextSuffix) => {
      const rounded = Number(number.toFixed(1));
      return rounded >= 1000 ? withSuffix(rounded / 1000, nextSuffix) : `${rounded}${suffix}`;
    };
    if (abs >= 1e12) return withSuffix(abs / 1e12, "T");
    if (abs >= 1e9) return withCarry(abs / 1e9, "B", "T");
    if (abs >= 1e6) return withCarry(abs / 1e6, "M", "B");
    return withCarry(abs / 1e3, "K", "M");
  }

  // 数据按 UTC+8 记日，「今天」也按上海时间算。
  const todayKey = () =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

  const parseDay = (day) => new Date(`${day}T00:00:00Z`);
  const formatDay = (date) => date.toISOString().slice(0, 10);
  const addDays = (date, days) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days));
  const diffDays = (a, b) => Math.floor((b.getTime() - a.getTime()) / 86400000);

  async function fetchJson(name) {
    const response = await fetch(new URL(`data/${name}`, base), { cache: "no-cache" });
    if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
    return response.json();
  }

  // 与 Contrail 页面相同：把每台机器的 data/<host>.json 按日相加，token 取含缓存的总量。
  async function loadDays() {
    const hosts = await fetchJson("hosts.json");
    const files = await Promise.all(hosts.map((host) => fetchJson(`${host}.json`)));
    const byDay = new Map();
    for (const file of files) {
      for (const day of file.days || []) {
        const entry = byDay.get(day.date) || { tokens: 0, models: {} };
        for (const row of day.rows || []) {
          const tokens = row.tokensInclCache || 0;
          entry.tokens += tokens;
          entry.models[row.model] = (entry.models[row.model] || 0) + tokens;
        }
        byDay.set(day.date, entry);
      }
    }
    return byDay;
  }

  // lib/activity-heatmap.ts 的 quantile：线性插值后取整。
  function quantile(sorted, q) {
    if (!sorted.length) return 0;
    const position = (sorted.length - 1) * q;
    const lower = Math.floor(position);
    const left = sorted[lower];
    const right = sorted[Math.min(sorted.length - 1, lower + 1)];
    return Math.round(left + (right - left) * (position - lower));
  }

  // 档位按全部历史统一划分：切换年份时，同一种颜色代表同样的用量，新年头几天也不会忽深忽浅。
  function createLevels(byDay, lastDay) {
    const values = [...byDay]
      .filter(([day, entry]) => day <= lastDay && entry.tokens > 0)
      .map(([, entry]) => entry.tokens)
      .sort((a, b) => a - b);
    const limits = [0.5, 0.75, 0.9].map((q) => quantile(values, q));
    return (value) => (value > 0 ? 1 + limits.filter((limit) => value > limit).length : 0);
  }

  // year 为空时是截止 lastDay 的最近 52 周；否则是该年 1 月 1 日到 12 月 31 日，还没到的日子只画空格。
  function buildHeatmap(byDay, lastDay, levelFor, year) {
    const end = year ? parseDay(`${year}-12-31`) : parseDay(lastDay);
    const endWeekStart = addDays(end, -end.getUTCDay());
    const first = year ? parseDay(`${year}-01-01`) : addDays(endWeekStart, -7 * (WEEKS - 1));
    const start = addDays(first, -first.getUTCDay());
    const totalDays = diffDays(start, end) + 1;

    const weeks = [];
    for (let w = 0; w < Math.ceil(totalDays / 7); w += 1) {
      const week = [];
      for (let d = 0; d < 7; d += 1) {
        const date = addDays(start, w * 7 + d);
        if (date < first || date > end) {
          week.push(null);
          continue;
        }
        const day = formatDay(date);
        const entry = byDay.get(day);
        const pending = day > lastDay;
        const value = pending ? 0 : entry?.tokens || 0;
        week.push({ day, value, pending, models: entry?.models || null, level: levelFor(value) });
      }
      weeks.push(week);
    }
    const focusWeek = Math.min(Math.max(Math.floor(diffDays(start, parseDay(lastDay)) / 7), 0), weeks.length - 1);

    // buildMonthMarkers：最近 12 个月的 1 号落在哪一周，就把月份标在那一列。
    const markers = [];
    const used = new Set();
    for (let i = 11; i >= 0; i -= 1) {
      const month = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - i, 1));
      const index = Math.floor(diffDays(start, month) / 7);
      if (index < 0 || index >= weeks.length || used.has(index)) continue;
      used.add(index);
      markers.push({ label: MONTH_LABELS[month.getUTCMonth()], index });
    }
    return { weeks, markers, focusWeek };
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function renderHeatmap({ weeks, markers, focusWeek }) {
    const months = element("div", "usage-heatmap-months");
    months.append(element("span"));
    for (const marker of markers) {
      const label = element("span", "", marker.label);
      label.dataset.week = String(marker.index);
      label.style.gridColumnStart = String(marker.index + 2);
      // 月份落在最后一列时向左对齐，免得文字撑出一段多余的横向滚动。
      if (marker.index === weeks.length - 1) label.style.justifySelf = "end";
      months.append(label);
    }

    const body = element("div", "usage-heatmap-grid");
    const days = element("div", "usage-heatmap-days");
    DAY_LABELS.forEach((label) => days.append(element("span", "", label)));
    const cells = element("div", "usage-heatmap-cells");
    weeks.forEach((week) =>
      week.forEach((cell) => {
        // 年初第一周缺的几天要占位，否则后面的格子会整体错行。
        if (!cell) {
          cells.append(element("span"));
          return;
        }
        const node = element("span", "usage-cell");
        if (cell.pending) {
          node.dataset.pending = "";
          cells.append(node);
          return;
        }
        node.dataset.level = String(cell.level);
        node.addEventListener("mouseenter", () => showTooltip(node, cell));
        node.addEventListener("mouseleave", hideTooltip);
        cells.append(node);
      })
    );
    body.append(days, cells);
    grid.replaceChildren(months, body);

    weekCount = weeks.length;
    fittedWidth = 0;
    fitHeatmap();
    // 窄屏放不下一整年时，停在最近有数据的那几周。
    scroller.scrollLeft = Math.max(0, (focusWeek + 1 - visibleWeeks) * step);
    syncMonths();
  }

  let step = CELL_SIZE + CELL_GAP;
  let fittedWidth = 0;
  let weekCount = WEEKS;
  let visibleWeeks = WEEKS;

  // 让可见区域正好是整数列：余下的零头并进星期标签列，左右两侧都不会露出半个格子。
  function fitHeatmap() {
    const count = weekCount;
    const width = scroller.clientWidth;
    if (!width || width === fittedWidth) return;
    // 第一次、以及原本停在最右时，都停在最近几周（与 Contrail 一样）；否则留在正在看的那一周。
    const atEnd = !fittedWidth || scroller.scrollLeft + fittedWidth >= scroller.scrollWidth - 2;
    const firstWeek = Math.round(scroller.scrollLeft / step);
    fittedWidth = width;

    // 高分屏按 0.5px 取整：1/3px 这类尺寸乘上 52 列会累积出误差。
    const ratio = window.devicePixelRatio >= 2 ? 2 : 1;
    const sizeFor = (columns) => Math.floor(((width - LABEL_WIDTH) / columns - CELL_GAP) * ratio) / ratio;
    const visible = sizeFor(count) >= MIN_CELL_SIZE ? count : Math.max(1, Math.floor((width - LABEL_WIDTH) / (CELL_SIZE + CELL_GAP)));
    visibleWeeks = visible;
    const size = sizeFor(visible);
    step = size + CELL_GAP;
    const labelWidth = width - visible * step;

    grid.style.setProperty("--usage-cell-size", `${size}px`);
    grid.style.setProperty("--usage-columns", `${labelWidth}px repeat(${count}, ${size}px)`);
    grid.style.minWidth = `${labelWidth + count * step}px`;
    scroller.scrollLeft = atEnd ? scroller.scrollWidth : firstWeek * step;
    syncMonths();
  }

  // 已经滚到星期标签下面的月份整个隐藏，不留半个「月」字。
  function syncMonths() {
    grid.querySelectorAll("[data-week]").forEach((label) => {
      label.style.visibility = Number(label.dataset.week) * step < scroller.scrollLeft - 1 ? "hidden" : "";
    });
  }

  // 悬停提示照搬 ActivityHeatmap 的 2D tooltip：日期 + Level 徽标、当天 token、按模型拆分。
  function showTooltip(anchor, cell) {
    if (!tooltip) return;
    const header = element("div", "usage-tooltip-header");
    const level = element("span", "usage-tooltip-level", `活跃度 L${cell.level}`);
    level.dataset.level = String(cell.level);
    header.append(element("span", "usage-tooltip-day", cell.day), level);

    const amount = element("div", "usage-tooltip-amount");
    amount.append(element("strong", "", formatCompact(cell.value)), element("span", "", "tokens"));
    tooltip.replaceChildren(header, amount);

    const models = Object.entries(cell.models || {})
      .filter(([, value]) => value > 0)
      .sort((a, b) => b[1] - a[1]);
    if (models.length) {
      const list = element("div", "usage-tooltip-models");
      list.append(element("div", "usage-tooltip-caption", "当日模型分布"));
      for (const [name, value] of models) {
        const percent = Math.round((value / (cell.value || 1)) * 100);
        const row = element("div", "usage-tooltip-model");
        const line = element("div", "usage-tooltip-model-line");
        const figures = element("span", "usage-tooltip-model-figures");
        figures.append(element("b", "", formatCompact(value)), element("small", "", `${percent}%`));
        line.append(element("span", "usage-tooltip-model-name", name), figures);
        const bar = element("div", "usage-tooltip-bar");
        const fill = element("i");
        fill.style.width = `${percent}%`;
        bar.append(fill);
        row.append(line, bar);
        list.append(row);
      }
      tooltip.append(list);
    }

    tooltip.hidden = false;
    const cardBox = card.getBoundingClientRect();
    const cellBox = anchor.getBoundingClientRect();
    const tipBox = tooltip.getBoundingClientRect();
    const center = cellBox.left + cellBox.width / 2 - cardBox.left;
    const left = Math.min(Math.max(center - tipBox.width / 2, 0), cardBox.width - tipBox.width);
    const above = cellBox.top - cardBox.top - tipBox.height - 10;
    const top = above >= 0 ? above : cellBox.bottom - cardBox.top + 10;
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  }

  function hideTooltip() {
    if (tooltip) tooltip.hidden = true;
  }

  function render(byDay) {
    // 各机器每天发布一次，当天的用量要到第二天才完整：热力图和「近 30 天」都截止到昨天。
    const today = formatDay(addDays(parseDay(todayKey()), -1));
    const sumBetween = (from, to) => {
      let sum = 0;
      for (const [day, entry] of byDay) if (day >= from && day <= to) sum += entry.tokens;
      return sum;
    };
    setField("total", formatCompact(sumBetween("", today)));
    const started = [...byDay.keys()].filter((day) => byDay.get(day).tokens > 0).sort()[0];
    if (started) setField("started", started);

    const levelFor = createLevels(byDay, today);
    const last30d = sumBetween(formatDay(addDays(parseDay(today), -29)), today);
    const showView = (year) => {
      hideTooltip();
      const amount = year ? sumBetween(`${year}-01-01`, today < `${year}-12-31` ? today : `${year}-12-31`) : last30d;
      setField("heading", year ? `${year} 年活跃记录` : `过去 ${WEEKS} 周活跃记录`);
      setField("period-label", year ? `${year} 年` : "近 30 天");
      setField("period", formatCompact(amount));
      setField("status", year && !amount ? `${year} 年还没有记录，当天的用量要到次日才显示。` : "");
      renderHeatmap(buildHeatmap(byDay, today, levelFor, year));
    };

    // 年份从北京时间的今年排到最早有记录的那年，每年元旦自动多出一个。
    const thisYear = Number(todayKey().slice(0, 4));
    const firstYear = started ? Number(started.slice(0, 4)) : thisYear;
    const years = [null];
    for (let year = thisYear; year >= firstYear; year -= 1) years.push(year);
    const buttons = years.map((year) => {
      const button = element("button", "", year ? String(year) : "过去一年");
      button.type = "button";
      button.setAttribute("aria-pressed", String(!year));
      button.addEventListener("click", () => {
        buttons.forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
        showView(year);
      });
      return button;
    });
    views?.replaceChildren(...buttons);

    showView(null);
    scroller.addEventListener("scroll", syncMonths, { passive: true });
    if ("ResizeObserver" in window) new ResizeObserver(fitHeatmap).observe(scroller);
    card.setAttribute("data-contrail-state", "ready");
  }

  function start() {
    card.setAttribute("data-contrail-state", "loading");
    loadDays()
      .then(render)
      .catch(() => {
        card.setAttribute("data-contrail-state", "error");
        setField("status", "暂时读不到用量数据，可以直接打开详情页查看。");
      });
  }

  // 首页首屏不为这张卡片发请求：接近视口时再加载数据。
  if (!("IntersectionObserver" in window)) {
    start();
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      start();
    },
    { rootMargin: "400px 0px" }
  );
  observer.observe(card);
})();
