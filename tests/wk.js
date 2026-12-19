const src = require('fs').readFileSync(require('path').join(__dirname, '../widget/widget.js'), 'utf8');
const helpers = src.slice(0, src.indexOf('// from parts.js'));
const wfn = src.slice(src.indexOf('function weekly'), src.indexOf('function stats'));
const run = new Function(helpers + wfn + `
const k = s => dayOf(s), set = a => { const o = {}; a.forEach(s => o[k(s)] = 1); return d => !!o[d]; };
const range = (a, n) => daysFrom(k(a), n);
const t = (keys, today) => { const m = set(keys); const first = keys.map(k).sort((x,y)=>x-y)[0]; const r = weekly(m, weekOf(k(today),1)[0], first); return [r.cur, r.best, r.weekMet]; };
const tr = (days, today) => { const o = {}; days.forEach(d => o[d] = 1); const r = weekly(d => !!o[d], weekOf(k(today),1)[0], Math.min(...days)); return [r.cur, r.best]; };
const wk = ['2026-11-23','2026-11-24','2026-11-26','2026-11-28','2026-11-30','2026-12-01','2026-12-03','2026-12-06','2026-12-07','2026-12-09','2026-12-11','2026-12-13','2026-12-14','2026-12-16'];
return {
  A: t(wk, '2026-12-19'), B: t(wk.concat(['2026-12-17','2026-12-18']), '2026-12-19'),
  C: t(wk.filter(x => x !== '2026-12-03'), '2026-12-19').slice(0,2), D: t(wk, '2026-12-21').slice(0,2),
  E: tr(range('2026-12-28', 7), '2027-01-11'), empty: t([], '2026-12-19') };`);
const r = run(), want = { A: [3,3,false], B: [4,4,true], C: [1,1], D: [0,3], E: [0,1], empty: [0,0,false] };
let bad = 0; for (const x in want) { const ok = JSON.stringify(r[x]) === JSON.stringify(want[x]); if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + x + ' ' + JSON.stringify(r[x])); }
console.log(bad ? bad + ' FAILED' : 'ALL PASSED');
