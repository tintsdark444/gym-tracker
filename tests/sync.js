const { chromium } = require('playwright');
const http = require('http'), fs = require('fs');
const html = fs.readFileSync(require('path').join(__dirname, '../web/index.html'));
const srv = http.createServer((q, r) => { r.setHeader('content-type','text/html'); r.end(html); }).listen(8766);
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
// shared "server" store lives in node; pages talk to it through exposed functions
const store = {}; let failWrites = false;
const mock = () => {
  const T = new Date(2026, 11, 19, 14).getTime(), D = Date;
  class FD extends D { constructor(...a) { super(...(a.length ? a : [T])); } static now() { return T; } } window.Date = FD;
  if (!window.__withDb) return;
  const M = () => window.__mode || '';
  const subs = [];
  const snapFor = path => window.__list(path).then(rows => ({ metadata: { fromCache: false }, docs: rows.map(([id, v]) => ({ id, exists: true, data: () => v })) }));
  const notify = () => subs.forEach(s => s());
  const db = {
    doc: p => ({
      set: async v => { if (M() === 'refuse') throw { code: 'invalid_argument', message: 'no write' }; await window.__set(p, v); notify(); },
      delete: async () => { if (M() === 'refuse') throw { code: 'invalid_argument', message: 'no write' }; await window.__del(p); notify(); },
      onSnapshot: (cb) => { const f = () => window.__get(p).then(v => cb({ exists: !!v, data: () => v })); subs.push(f); f(); return () => {}; }
    }),
    collection: p => ({ onSnapshot: (cb) => { const f = () => snapFor(p).then(cb); subs.push(f); f(); return () => {}; } })
  };
  window.claude = { use: async n => n === 'db' ? db : n === 'user' ? { id: async () => M() ? 'v1' : 'u1', can: async () => M() === 'viewer' ? false : M() === 'refuse' ? null : true } : null };
};
(async () => {
  const b = await chromium.launch();
  const mk = async (withDb, mode = '') => {
    const ctx = await b.newContext();
    await ctx.exposeFunction('__set', (p, v) => { if (failWrites) throw new Error('offline'); store[p] = v; });
    await ctx.exposeFunction('__del', p => { if (failWrites) throw new Error('offline'); delete store[p]; });
    await ctx.exposeFunction('__get', p => store[p] || null);
    await ctx.exposeFunction('__list', p => Object.entries(store).filter(([k]) => k.startsWith(p + '/') && k.split('/').length === p.split('/').length + 1).map(([k, v]) => [k.split('/').pop(), v]));
    await ctx.addInitScript(`window.__withDb=${withDb};window.__mode='${mode}';(${mock})()`);
    const p = await ctx.newPage(); await p.goto('http://localhost:8766/'); await p.waitForTimeout(300); return p;
  };
  const A = await mk(true);
  ok((await A.textContent('#sync')).includes('Synced'), 'device A synced');
  await A.click('#log'); await A.click('.d[data-k="2026-12-18"]'); await A.click('#gPlus');
  await A.waitForTimeout(200);
  const keys = Object.keys(store).sort();
  ok(keys.includes('data/users/u1/lists/workouts/2026-12-19') && keys.includes('data/users/u1/lists/workouts/2026-12-18'), 'workouts written to private user path');
  ok(store['data/users/u1/settings']?.goal === 5, 'goal saved to account');
  // device B, fresh localStorage
  const B = await mk(true);
  ok((await B.textContent('#sTotal')) === '2' && (await B.textContent('#gVal')) === '5 days' && (await B.textContent('#sCur')).startsWith('2'), 'fresh device B loads history from account');
  // offline edits on B then reconnect
  failWrites = true;
  await B.click('.d[data-k="2026-12-17"]'); await B.waitForTimeout(200);
  ok((await B.textContent('#sync')).includes('Offline') && (await B.textContent('#sTotal')) === '3', 'offline edit kept locally with warning');
  ok(!store['data/users/u1/lists/workouts/2026-12-17'], 'not yet on server');
  failWrites = false;
  await B.reload(); await B.waitForTimeout(400);
  ok(!!store['data/users/u1/lists/workouts/2026-12-17'] && (await B.textContent('#sTotal')) === '3' && (await B.textContent('#sync')).includes('Synced'), 'pending edit flushed on reconnect');
  // remove on B, reflected on A live
  await B.click('.d[data-k="2026-12-18"]'); await B.waitForTimeout(200); await A.reload(); await A.waitForTimeout(400);
  ok((await A.textContent('#sTotal')) === '2' && !(await A.$eval('.d[data-k="2026-12-18"]', e => e.classList.contains('on'))), 'removal reflected on device A');
  await A.waitForTimeout(600);
  ok(!(await A.textContent('#log')).includes('Log Workout') , 'A shows logged today');
  // view-only visitor the page knows about up front
  const before = Object.keys(store).length;
  const V = await mk(true, 'viewer');
  ok((await V.textContent('#sync')).includes('this device only'), 'viewer: says device only at load: ' + await V.textContent('#sync'));
  await V.click('#log'); await V.click('.d[data-k="2026-12-17"]'); await V.click('#gPlus'); await V.waitForTimeout(300);
  ok((await V.textContent('#sTotal')) === '2' && (await V.textContent('#sync')).includes('this device only') && !(await V.textContent('#sync')).includes('sync later'), 'viewer: logs locally, never "sync later"');
  ok(Object.keys(store).length === before, 'viewer: nothing written to the store');
  await V.reload(); await V.waitForTimeout(400);
  ok((await V.textContent('#sTotal')) === '2' && (await V.textContent('#gVal')) === '5 days', 'viewer: data kept after reload');
  ok((await V.evaluate(() => JSON.parse(localStorage.getItem('gym-tracker.v1')).pending.length)) === 0, 'viewer: no pending queue');
  // visitor whose writes the store refuses (access not known up front)
  const F = await mk(true, 'refuse');
  ok((await F.textContent('#sync')).includes('Synced'), 'refuse: looks normal before any save');
  await F.click('#log'); await F.waitForTimeout(300);
  ok((await F.textContent('#sync')).includes('this device only') && (await F.textContent('#sTotal')) === '1', 'refuse: first refused save switches to device only, keeps the log: ' + await F.textContent('#sync'));
  await F.click('.d[data-k="2026-12-16"]'); await F.waitForTimeout(300);
  ok((await F.textContent('#sTotal')) === '2' && (await F.textContent('#sync')).includes('this device only'), 'refuse: further logs stay local');
  await F.reload(); await F.waitForTimeout(400);
  ok((await F.textContent('#sTotal')) === '2', 'refuse: reload keeps local data (empty account copy does not wipe it)');
  ok(Object.keys(store).length === before, 'refuse: nothing written to the store');
  // the same visitor is later given access that can save: local workouts move into their account
  const ctxF = F.context();
  await ctxF.addInitScript(() => { window.__mode = 'upgraded'; });
  await F.reload(); await F.waitForTimeout(500);
  ok((await F.textContent('#sTotal')) === '2' && (await F.textContent('#sync')).includes('Synced'), 'upgrade: local workouts kept and synced: ' + await F.textContent('#sync'));
  ok(Object.keys(store).filter(k => k.startsWith('data/users/v1/lists/workouts/')).length === 2, 'upgrade: both workouts uploaded to the account');
  // no Claude runtime (GitHub Pages / local file)
  const N = await mk(false);
  await N.click('#log'); await N.waitForTimeout(200);
  ok((await N.textContent('#sync')) === 'Saved on this device' && (await N.evaluate(() => JSON.parse(localStorage.getItem('gym-tracker.v1')).pending.length)) === 0, 'no runtime: plain "Saved on this device", no pending queue');
  await b.close(); srv.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
})();
