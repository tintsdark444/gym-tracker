// Gym tracker: log the days you train. Month in dots: each day is a dot, trained days in coral.
const GOAL = 4;                       // gym days per week
const P = (light, dark) => ({ light, dark });
const CORAL = "#FF6B4F", INKC = "#F3F4F6";

// dates and counts, from start.js as they are
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const count = (n, one, many = one + "s") => n + " " + (+n === 1 ? one : many);
const daysFrom = (first, n) => Array.from({ length: n }, (_, i) => first + i);
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
const weekOf = (day, firstWeekday = 0) => daysFrom(day - (partsOf(day).weekday - firstWeekday + 7) % 7, 7);
const monthGrid = (year, month, firstWeekday = 0) => { const first = weekOf(dayAt(year, month, 1), firstWeekday)[0], weeks = Math.ceil((dayAt(year, month + 1, 1) - first) / 7); return Array.from({ length: weeks }, (_, w) => daysFrom(first + w * 7, 7).map(day => ({ day, n: partsOf(day).n, inMonth: partsOf(day).month === (month + 11) % 12 + 1 }))); };
const weekdayLabels = (locale, firstWeekday = 0, width = "narrow") => daysFrom(3 + firstWeekday, 7).map(day => sayDay(day, locale, { weekday: width }));
const streak = (markOf, today) => { if (markOf(today) === false) return 0; let n = 0; for (let day = markOf(today) ? today : today - 1; markOf(day) && n < 3660; day--) n++; return n; };
const bestStreak = (markOf, first, today) => { let best = 0, run = 0; for (let day = first; day <= today; day++) { run = markOf(day) ? run + 1 : 0; best = Math.max(best, run); } return best; };
const share = (part, whole) => (!(whole > 0) || !(part > 0) ? 0 : part >= whole ? 100 : Math.min(Math.max(Math.round(part / whole * 100), 1), 99));

// from parts.js, as it is
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o }), pill = (label, color, { icon, font = 15, ...o }) => HStack({ spacing: 6, clip: "capsule", ...o }, icon ? Icon(icon, { font: 17, weight: "semibold", color }) : null, t(label, font, "semibold", { color, padding: { trailing: icon ? 4 : 0 } }));
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    main: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ground, { height: 40, padding: { horizontal: 16 }, background: ink, ...o, hidden: undefined })),
    quiet: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ink, { height: 32, padding: { horizontal: 12 }, border: { color: { color: ink, opacity: 0.2 }, width: 1 }, ...o, hidden: undefined })),
    hero: (label, value, font = 34, o = {}) => VStack({ align: "leading", spacing: 2 }, t(label, 15, "regular", { color: gray }), t(value, font, "bold", { contentTransition: "numericText", accentable: true, ...o })),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };

const { t, second, main, quiet, hero, root, ground } = system({ ground: "#0B0C0E", well: "#18191D", ink: INKC, gray: "#F3F4F6B3", accent: CORAL, muted: "#F3F4F68C" });
const FUTURE = "#F3F4F608";

// weekly streak: Mon–Sun weeks in a row that reached GOAL. This week counts once it is met; an unfinished week never breaks it.
function weekly(mark, week0, first) {
  const met = ws => daysFrom(ws, 7).filter(mark).length >= GOAL, weekMet = met(week0);
  let cur = weekMet ? 1 : 0, best = 0, run = 0;
  for (let ws = week0 - 7, n = 0; n < 520 && met(ws); ws -= 7, n++) cur++;
  if (first != null) for (let ws = weekOf(first, 1)[0]; ws <= week0; ws += 7) { if (met(ws)) best = Math.max(best, ++run); else if (ws < week0) run = 0; }
  return { cur, best, weekMet };
}

function stats(ctx) {
  const s = ctx.state, today = dayOf(ctx.now, ctx.timeZone), mark = d => !!s.days[d];
  const keys = Object.keys(s.days).map(Number).filter(d => d <= today).sort((a, b) => a - b);
  const week = weekOf(today, 1), p = partsOf(today);
  const monthDone = daysFrom(today - p.n + 1, p.n).filter(mark).length, wk = weekly(mark, week[0], keys[0]);
  return { today, mark, total: keys.length, first: keys[0], cur: streak(d => mark(d) || undefined, today), best: keys.length ? bestStreak(mark, keys[0], today) : 0,
    wcur: wk.cur, wbest: wk.best, weekMet: wk.weekMet,
    week, weekDone: week.filter(mark).length, monthDone, pct: share(monthDone, p.n), elapsed: p.n, p, doneToday: mark(today) };
}

// the month as dots: trained = coral, rest = faint, to come = fainter, outside the month = blank
const monthDots = (ctx, st, o = {}) => {
  const cells = monthGrid(st.p.year, st.p.month, 1).flat();
  return Dots({ data: cells.map(c => !c.inMonth ? null : c.day > st.today ? FUTURE : st.mark(c.day) ? 1 : 0), columns: 7, gap: 0.3, shape: "circle", color: CORAL,
    today: cells.findIndex(c => c.day === st.today), label: count(st.monthDone, "workout") + " this month", ...o });
};
// the last n weeks, Monday on top
const weeksDots = (st, n, o = {}) => {
  const first = st.week[0] - 7 * (n - 1);
  return Dots({ data: daysFrom(first, n * 7).map(d => d > st.today ? FUTURE : st.mark(d) ? 1 : 0), rows: 7, gap: 0.3, shape: "rounded", color: CORAL,
    today: st.today - first, label: "Last " + n + " weeks", maxWidth: "infinity", ...o });
};
const weekLine = st => st.weekDone >= GOAL ? "Week goal reached" : st.weekDone + " of " + GOAL + " this week";
const weekStreak = st => st.wcur ? st.wcur + "-week streak" : "No streak yet";
const figure = (label, value) => VStack({ align: "leading", spacing: 4, maxWidth: "infinity", frameAlign: "leading" }, second(label, 13), t(value, 15, "semibold", { contentTransition: "numericText" }));
const figures = st => HStack({ spacing: 8, maxWidth: "infinity" },
  figure("Weekly streak", count(st.wcur, "week")), figure("Best weekly", count(st.wbest, "week")), figure("Daily streak", count(st.cur, "day")));

// the main slot: Log workout, or done with its undo inside. Same place and height in both states.
const logRow = (st, h, label = "Log workout", done = "Done today", margin = { horizontal: -4, bottom: -4 }) => HStack({ spacing: 8, maxWidth: "infinity", margin },
  st.doneToday
    ? HStack({ spacing: 6, height: h, maxWidth: "infinity", padding: { leading: 4 } }, Icon("check-circle", { font: 17, style: "fill", color: CORAL, effect: { value: st.total } }), t(done, 15, "semibold", { color: CORAL }), Spacer({ minLength: 4 }),
        Button({ action: "undo" }, Icon("arrow-bend-up-left", { label: "Undo today's workout", font: 17, weight: "semibold", color: INKC, width: h, height: h, border: { color: "#F3F4F633", width: 1 }, clip: "circle" })))
    : main(label, "log", {}, { icon: "plus", height: h, padding: { horizontal: 12 }, maxWidth: "infinity" }));
const yBtn = st => { const on = st.mark(st.today - 1);
  return Button({ action: "yesterday" }, HStack({ spacing: 6, height: 40, padding: { horizontal: 12 }, border: { color: "#F3F4F633", width: 1 }, clip: "capsule" },
    Icon(on ? "check" : "plus", { font: 17, weight: "semibold", color: on ? CORAL : INKC, label: on ? "Done" : "Not done" }), t("Yesterday", 15, "semibold", { padding: { trailing: 4 } }))); };

widget = {
  layout: 2,
  initialState: { days: {} },
  refreshMinutes: 720,
  timeline(ctx) { return midnights(ctx.now); },
  actions: {
    log(ctx) { const d = dayOf(ctx.now, ctx.timeZone); if (!ctx.state.days[d]) ctx.state.days = { ...ctx.state.days, [d]: 1 }; },
    undo(ctx) { const d = dayOf(ctx.now, ctx.timeZone), days = { ...ctx.state.days }; delete days[d]; ctx.state.days = days; },
    yesterday(ctx) { const d = dayOf(ctx.now, ctx.timeZone) - 1, days = { ...ctx.state.days }; if (days[d]) delete days[d]; else days[d] = 1; ctx.state.days = days; },
  },
  leftOut: { small: ["yesterday"], medium: ["yesterday"] },
  render(ctx) {
    const f = ctx.family, st = stats(ctx), W = ctx.width, H = ctx.height;
    const card = { ...root, spacing: 0, align: "leading" }, gap = (m = 8) => Spacer({ minLength: m });

    if (f === "small") return VStack(card,
      hero("Gym visits", st.total, 34),
      gap(6), Dots({ data: st.week.map(d => d > st.today ? FUTURE : st.mark(d) ? 1 : 0), columns: 7, gap: 0.5, color: CORAL, today: st.today - st.week[0], label: weekLine(st), maxWidth: "infinity" }),
      gap(8), logRow(st, 36, "Log today", "Done"));

    if (f === "medium") {
      const side = 128;
      return HStack({ ...card, spacing: 20, align: "top" },
        VStack({ align: "leading", spacing: 0, ...FULL },
          hero("Gym visits", st.total, 28), second(weekStreak(st), 15, { padding: { top: 4 } }), gap(8), logRow(st, 36, "Log workout", "Done")),
        VStack({ align: "leading", spacing: 4, width: side, maxHeight: "infinity", frameAlign: "top" },
          second("Week " + st.weekDone + " of " + GOAL, 15), monthDots(ctx, st, { width: side })));
    }

    const big = f === "extraLarge", wide = f === "extraWide";
    const head = HStack({ spacing: 8, align: "bottom", maxWidth: "infinity" }, hero("Gym visits", st.total, 48), Spacer(),
      VStack({ align: "trailing", spacing: 4, padding: { bottom: 8 } }, second(weekLine(st), 15), second(st.pct + "% this month", 15)));
    const heat = n => VStack({ spacing: 4, maxWidth: "infinity" }, weeksDots(st, n),
      HStack({ maxWidth: "infinity" }, second("Last " + n + " weeks", 13), Spacer(), second(count(daysFrom(st.week[0] - 7 * (n - 1), n * 7).filter(st.mark).length, "workout"), 13)));
    const buttons = HStack({ spacing: 8, maxWidth: "infinity", margin: { horizontal: -4, bottom: -4 } }, logRow(st, 40, "Log workout", "Done", {}), yBtn(st));
    const labels = w => HStack({ spacing: 0, width: w }, weekdayLabels(ctx.locale, 1).map(l => second(l, 13, { maxWidth: "infinity" })));
    const month = (w, title = true) => VStack({ align: "leading", spacing: 6 },
      title ? HStack({ width: w }, t(sayDay(st.today, ctx.locale, { month: "long", year: "numeric" }), 15, "semibold"), Spacer(), second(count(st.monthDone, "workout"), 13)) : null,
      labels(w), monthDots(ctx, st, { width: w }));

    if (wide) {
      const col = (W - 40 - 32) / 2, mw = Math.min(col, Math.floor((H - 40 - 52) / 7.5 * 8.8));
      return HStack({ ...card, spacing: 32, align: "top" },
        VStack({ align: "leading", spacing: 0, width: col, maxHeight: "infinity" }, head, gap(16), figures(st), gap(16), heat(26), gap(16), buttons),
        VStack({ align: "leading", spacing: 0, width: col, maxHeight: "infinity" }, month(mw), Spacer()));
    }
    if (big) {
      const mw = 176, inMonth = partsOf(dayAt(st.p.year, st.p.month + 1, 0)).n;
      return VStack(card, head, gap(16), figures(st), gap(16),
        HStack({ spacing: 20, align: "top", maxWidth: "infinity" }, month(mw, false),
          VStack({ align: "leading", spacing: 12, maxWidth: "infinity" },
            t(sayDay(st.today, ctx.locale, { month: "long" }), 17, "semibold"),
            figure("Trained", count(st.monthDone, "day")), figure("Rest days", count(st.elapsed - st.monthDone, "day")), figure("Days left", count(inMonth - st.elapsed, "day")))),
        gap(16), heat(26), gap(16), buttons);
    }
    return VStack(card, head, gap(16), figures(st), gap(16), heat(26), gap(16), buttons);
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const st = stats(ctx); return Gauge({ value: Math.min(st.weekDone, GOAL), min: 0, max: GOAL, valueLabel: String(st.weekDone), label: "Gym", style: "circularCapacity" }); },
    rectangular: ctx => { const st = stats(ctx); return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
      Text(st.doneToday ? "Gym · done today" : "Gym", { font: 15, weight: "semibold", lineLimit: 1 }),
      Text(weekLine(st), { font: 15, lineLimit: 1, minScale: 0.6 }),
      Text(st.wcur ? weekStreak(st) : count(st.total, "visit"), { font: 15, lineLimit: 1, color: "secondary" })); },
    inline: ctx => { const st = stats(ctx); return Text("Gym " + st.weekDone + " of " + GOAL + " this week"); },
  },
  control: ctx => { const st = stats(ctx); return { title: "Log workout", value: st.doneToday ? "Done today" : st.weekDone + " this week", icon: "barbell", action: "log" }; },
};
