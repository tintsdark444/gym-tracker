const { chromium } = require('playwright');
const http = require('http'), fs = require('fs');
const html = fs.readFileSync(require('path').join(__dirname, '../web/index.html'));
const srv = http.createServer((q, r) => { r.setHeader('content-type','text/html'); r.end(html); }).listen(8765);
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } });
  // freeze clock at 2026-12-19 14:00 local
  await ctx.addInitScript(() => {
    const T = new Date(2026, 11, 19, 14, 0, 0).getTime(), D = Date;
    class FD extends D { constructor(...a) { super(...(a.length ? a : [T])); } static now() { return T; } }
    window.Date = FD;
  });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/');
  const txt = s => p.textContent(s);
  ok((await txt('#sTotal')) === '0', 'empty state total 0');
  ok((await txt('#log')).includes('Log Workout'), 'log button idle');
  // log today
  await p.click('#log');
  ok((await txt('#sTotal')) === '1', 'log -> total 1');
  ok((await txt('#log')).includes('Logged today'), 'button shows logged');
  ok(await p.$eval('.d[data-k="2026-12-19"]', e => e.classList.contains('on')), 'today highlighted on calendar');
  ok((await txt('#toastMsg')).includes('logged'), 'toast shown');
  // undo
  await p.click('#undo');
  ok((await txt('#sTotal')) === '0', 'undo removes');
  await p.click('#log');
  // add past days 15..18 -> streak 5 (15-19)
  for (const d of [15,16,17,18]) await p.click(`.d[data-k="2026-12-${d}"]`);
  ok((await txt('#sCur')).startsWith('5'), 'current streak 5: ' + await txt('#sCur'));
  ok((await txt('#sCurNote')) === 'Best 5 days', 'longest 5');
  ok((await txt('#sWk')).startsWith('1') && (await txt('#sWkNote')) === 'Best 1 week', 'weekly streak 1 (this week met): ' + await txt('#sWk') + ' / ' + await txt('#sWkNote'));
  ok((await txt('#sWeek')).startsWith('5'), 'week (Mon14-Sun20) = 5: ' + await txt('#sWeek'));
  ok((await txt('#sPct')) === '26%', 'month 5/19=26%: ' + await txt('#sPct'));
  // edit: remove 17 -> current 2, best 2... (18,19) and (15,16)
  await p.click('.d[data-k="2026-12-17"]');
  ok((await txt('#sCur')).startsWith('2') && (await txt('#sCurNote')) === 'Best 2 days', 'remove middle day splits streak');
  ok((await txt('#sWk')).startsWith('1'), 'week still met with 4 days');
  await p.click('#undo');
  ok((await txt('#sCur')).startsWith('5'), 'undo restores streak');
  // future disabled
  ok(await p.$eval('.d[data-k="2026-12-20"]', e => e.disabled), 'future day disabled');
  // nav back to November, add 28-30 -> longest 3? continuous with Dec? Nov30 then Dec1 not logged.
  await p.click('#prev');
  ok((await txt('#calTitle')).includes('November'), 'prev month nav');
  for (const d of [1,2,3,4,5,6,7]) await p.click(`.d[data-k="2026-11-0${d}"]`);
  ok((await txt('#sCurNote')) === 'Best 7 days', 'longest 7 from November');
  ok((await txt('#sCur')).startsWith('5'), 'current still 5');
  ok((await txt('#calSum')).includes('7 workouts · 23%'), 'Nov summary: ' + await txt('#calSum'));
  await p.click('#next'); await p.click('#next');
  ok((await txt('#calTitle')).includes('January 2027') && await p.$eval('.d[data-k="2027-01-05"]', e => e.disabled), 'next into Jan 2027, all disabled');
  ok(!(await p.isHidden('#todayBtn')), 'Today button shown off-month');
  await p.click('#todayBtn');
  ok((await txt('#calTitle')).includes('December 2026'), 'Today button returns');
  // goal
  await p.click('#gPlus'); ok((await txt('#gVal')) === '5 days', 'goal +');
  for (let i=0;i<2;i++) await p.click("#gPlus");
  ok((await txt('#gVal')) === '7 days' && await p.$eval('#gPlus', e=>e.disabled), 'goal capped at 7');
  for (let i=0;i<3;i++) await p.click('#gMinus');
  ok((await txt('#wkOf')) === 'of 4 days', 'goal back to 4');
  ok((await txt('#wkmsg')).includes('beaten by 1'), 'week msg: ' + await txt('#wkmsg'));
  // persistence
  await p.reload();
  ok((await txt('#sTotal')) === '12' && (await txt('#sCur')).startsWith('5') && (await txt('#gVal')) === '4 days', 'reload keeps data, total ' + await txt('#sTotal'));
  const ls = await p.evaluate(() => JSON.parse(localStorage.getItem('gym-tracker.v1')));
  ok(Object.keys(ls.days).length === 12, 'localStorage has 12 unique days');
  // streak alive via yesterday only
  await p.click('#log'); // remove today
  ok((await txt('#sCur')).startsWith('4'), 'streak alive from yesterday: ' + await txt('#sCur'));
  await p.click('#log');
  const heat = await p.evaluate(() => { const h = document.getElementById('heat'), c = [...h.children];
    return { n: c.length, cols: getComputedStyle(h).gridTemplateColumns.split(' ').length, now: c.findIndex(e => e.classList.contains('now')),
      rowOfNow: Math.round((c.find(e => e.classList.contains('now')).getBoundingClientRect().top - c[0].getBoundingClientRect().top)), lastTop: Math.round(c[c.length-1].getBoundingClientRect().top - c[0].getBoundingClientRect().top),
      firstRowSameTop: c.slice(0, 28).every(e => Math.abs(e.getBoundingClientRect().top - c[0].getBoundingClientRect().top) < 1) }; });
  ok(heat.n === 168 && heat.cols === 28 && heat.firstRowSameTop, 'consistency grid: 24 weeks, 28 days per row, first row horizontal ' + JSON.stringify(heat));
  ok(heat.now === 166 && heat.rowOfNow === heat.lastTop, 'today (Sat) is second to last, on the bottom row');
  await p.screenshot({ path: require('path').join(require('os').tmpdir(), 'desk.png'), fullPage: true });

  // unit tests of computeStats incl. DST, month/year edges
  const r = await p.evaluate(() => {
    const { computeStats: cs, keyOf, parseKey, addDays } = window.__gymTest;
    const range = (a, n) => Array.from({ length: n }, (_, i) => keyOf(addDays(parseKey(a), i)));
    const out = {};
    out.dstSpring = cs(new Set(range('2026-03-26', 7)), parseKey('2026-04-01'), 4).cur; // crosses Mar 29 EU / Mar 8 US
    out.dstFall = cs(new Set(range('2026-10-30', 5)), parseKey('2026-11-03'), 4).cur;
    out.us = cs(new Set(range('2026-03-05', 6)), parseKey('2026-03-10'), 4).cur;
    out.year = cs(new Set(range('2026-12-29', 5)), parseKey('2027-01-02'), 4);
    out.broken = cs(new Set(['2026-12-10','2026-12-11']), parseKey('2026-12-19'), 4).cur;
    out.leap = cs(new Set(range('2028-02-27', 4)), parseKey('2028-03-01'), 4).cur;
    // weekly: weeks of Nov 23, Nov 30, Dec 7 have 4 days each; this week (Dec 14) has 2 so far
    const wk = ['2026-11-23','2026-11-24','2026-11-26','2026-11-28','2026-11-30','2026-12-01','2026-12-03','2026-12-06','2026-12-07','2026-12-09','2026-12-11','2026-12-13','2026-12-14','2026-12-16'];
    const a = cs(new Set(wk), parseKey('2026-12-19'), 4); out.wA = [a.wcur, a.wbest, a.weekMet];
    const b = cs(new Set(wk.concat(['2026-12-17','2026-12-18'])), parseKey('2026-12-19'), 4); out.wB = [b.wcur, b.wbest, b.weekMet];
    const c = cs(new Set(wk.filter(k => k !== '2026-12-03')), parseKey('2026-12-19'), 4); out.wC = [c.wcur, c.wbest];   // week of Nov 30 drops to 3
    const d = cs(new Set(wk), parseKey('2026-12-21'), 4); out.wD = [d.wcur, d.wbest];   // next Monday: last week ended with 2 -> broken
    const e = cs(new Set(range('2026-12-28', 7)), parseKey('2027-01-11'), 4); out.wE = [e.wcur, e.wbest];   // across new year, then empty week
    const g = cs(new Set(wk), parseKey('2026-12-19'), 5); out.wG = [g.wcur, g.wbest];   // goal 5: no week met
    return out;
  });
  ok(r.dstSpring === 7 && r.dstFall === 5 && r.us === 6, 'DST-crossing streaks ' + JSON.stringify(r));
  ok(r.year.cur === 5 && r.year.week === 5 && r.year.month === 2, 'year boundary: week Mon Dec28..; month Jan=2');
  ok(r.broken === 0 && r.leap === 4, 'old streak = 0 current; leap day');
  ok(JSON.stringify(r.wA) === '[3,3,false]', 'weekly: unfinished week does not break: ' + JSON.stringify(r.wA));
  ok(JSON.stringify(r.wB) === '[4,4,true]', 'weekly: this week counts once met: ' + JSON.stringify(r.wB));
  ok(JSON.stringify(r.wC) === '[1,1]', 'weekly: a missed week resets: ' + JSON.stringify(r.wC));
  ok(JSON.stringify(r.wD) === '[0,3]', 'weekly: broken after a short week ends, best kept: ' + JSON.stringify(r.wD));
  ok(JSON.stringify(r.wE) === '[0,1]', 'weekly: across new year: ' + JSON.stringify(r.wE));
  ok(JSON.stringify(r.wG) === '[0,0]', 'weekly: uses the goal: ' + JSON.stringify(r.wG));

  // mobile
  const m = await b.newPage({ viewport: { width: 390, height: 844 } });
  await m.goto('http://localhost:8765/');
  const sw = await m.evaluate(() => document.documentElement.scrollWidth);
  ok(sw <= 390, 'no horizontal scroll at 390px: ' + sw);
  await m.screenshot({ path: require('path').join(require('os').tmpdir(), 'mobile.png'), fullPage: true });
  ok(errs.length === 0, 'no page errors ' + errs.join(';'));
  await b.close(); srv.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
})();
