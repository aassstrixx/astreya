#!/usr/bin/env node
/* Замер «Performance Refactoring v2» (docs/PERFORMANCE-V2.md): порядок запуска двух WebGL-движков, загрузка кадров, декодирование, видеопамять.
   ВАЖНО: это эмуляция, а не слабое железо — headless Chromium, программный GL (SwiftShader), замедление ЦП через CDP (--cpu) и ограничение сети (--net).
   Числа сравнимы между собой (до/после на одной машине), но не равны ощущениям на реальном ноутбуке.

   Запуск: NODE_PATH=$(npm root -g) node tools/perf/v2-bench.js [--label=имя] [--q="tier=high&diag=1"] [--cpu=1] [--net=none|slow] [--idle=14] [--journey=1] [--warm=1]
                                                                 [--w=1280 --h=720] [--grid=0.3] [--root=каталог сайта (для сравнения «до»)] [--mem=8 --cores=8 --gpu="строка видеокарты"] [--out=файл.json] [--scroll=1200] [--flags=lose,nobitmap]
     --idle     секунд покоя после готовности героя (без прокрутки): смотрим, что запускается само (второй движок не должен — только по положению/простою)
     --journey  1 — после покоя прокрутить зал → журнал (листание) → вернуться к залу; фиксируем кадры и готовность пролёта к моменту прихода
     --warm     1 — сначала прогрев HTTP-кэша (первый заход), замер — «повторное открытие с кэшем»
     --flags    lose — после покоя вызвать WEBGL_lose_context у холста героя и пролёта и восстановить; nobitmap — createImageBitmap = undefined
   Сервер: HTTP/2 (tools/jar-bench/h2-server.js), как у хостинга. Вывод: сводка в консоль и JSON (по умолчанию в каталог замеров сессии). */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
let pw; for (const p of ['playwright', '/opt/node22/lib/node_modules/playwright']) { try { pw = require(p); break; } catch (e) { /* — */ } }
if (!pw) { console.error('Playwright не найден (NODE_PATH=$(npm root -g))'); process.exit(1); }
const {start} = require('../jar-bench/h2-server.js');
const ROOT = path.join(__dirname, '..', '..');
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const O = {label: arg('label', 'run'), q: arg('q', 'diag=1'), cpu: +arg('cpu', 1), net: arg('net', 'none'), idle: +arg('idle', 14), journey: arg('journey', '0') === '1', warm: arg('warm', '0') === '1',
  w: +arg('w', 1280), h: +arg('h', 720), scroll: +arg('scroll', 1200), flags: arg('flags', ''), port: +arg('port', 8151), out: arg('out', ''), page: arg('page', 'index.html'), mem: +arg('mem', 0), cores: +arg('cores', 0), gpu: arg('gpu', ''), grid: +arg('grid', 0), root: arg('root', ''), device: arg('device', ''), safari: arg('safari', '0') === '1'};

/* Инструментарий страницы (ставится до скриптов сайта; одинаков для «до» и «после»): контексты WebGL по ролям, текстуры, ImageBitmap, Blob, кадры, долгие задачи, куча */
const INIT = `(() => {
  const P = window.__pf = {ev: [], ctx: [], tex: {}, bmp: {made: 0, closed: 0, peak: 0, byRole: {}}, blob: {hero: {n: 0, b: 0}, fly: {n: 0, b: 0}}, fr: [], lt: [], heap: [], prog: {}, glms: {}, glcalls: []};
  const now = () => performance.now(), mark = (n, d) => P.ev.push([Math.round(now()), n, d === undefined ? '' : d]); window.__mark = mark;
  const O = ${JSON.stringify({mem: O.mem, cores: O.cores, gpu: O.gpu, flags: O.flags, grid: O.grid, safari: O.safari})};
  if (O.grid) window.__ASTREYA_GL_GRID = O.grid;
  if (O.safari) { /* признаки Safari/iOS: нет deviceMemory, видеокарта «Apple GPU», нет requestIdleCallback */ try { Object.defineProperty(navigator, 'deviceMemory', {get: () => undefined}); Object.defineProperty(navigator, 'platform', {get: () => 'iPhone'}); } catch (e) {} window.requestIdleCallback = undefined; window.cancelIdleCallback = undefined; if (!O.gpu) O.gpu = 'Apple GPU'; if (!O.cores) O.cores = 6; }
  if (O.mem) try { Object.defineProperty(navigator, 'deviceMemory', {get: () => O.mem}); } catch (e) {}
  if (O.cores) try { Object.defineProperty(navigator, 'hardwareConcurrency', {get: () => O.cores}); } catch (e) {}
  const roles = new WeakMap(), texB = new WeakMap(), bound = new WeakMap();
  const roleOf = c => !c.isConnected ? 'probe' : c.closest('#house-reader') ? 'fly' : c.closest('#arch-story') ? 'hero' : 'other';
  const T = r => P.tex[r] || (P.tex[r] = {live: 0, peak: 0, bytes: 0, peakBytes: 0, ups: 0});
  const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t) {
    const tc = now(), g = gc.apply(this, arguments);
    if (g && /webgl/.test(t) && !roles.has(g)) { const r = roleOf(this); roles.set(g, r); P.ctx.push([Math.round(tc), r, t, Math.round(now() - tc)]); mark('ctx:' + r, t); P.lastCtx = P.lastCtx || {}; P.lastCtx[r] = this; (P.glByRole = P.glByRole || {})[r] = g; }
    return g;
  };
  if (O.gpu) { const gp = WebGL2RenderingContext.prototype.getParameter, gp1 = WebGLRenderingContext.prototype.getParameter;
    const fake = function (orig) { return function (p) { return p === 0x9246 ? O.gpu : orig.apply(this, arguments); }; };   // UNMASKED_RENDERER_WEBGL
    WebGL2RenderingContext.prototype.getParameter = fake(gp); WebGLRenderingContext.prototype.getParameter = fake(gp1); }
  for (const G of [WebGL2RenderingContext]) {
    const P0 = G.prototype, cT = P0.createTexture, dT = P0.deleteTexture, bT = P0.bindTexture, tI = P0.texImage2D, lp = P0.linkProgram;
    P0.createTexture = function () { const t = cT.apply(this, arguments), r = roles.get(this) || 'other', s = T(r); s.live++; if (s.live > s.peak) s.peak = s.live; return t; };
    P0.deleteTexture = function (t) { const r = roles.get(this) || 'other', s = T(r); if (t) { s.live--; s.bytes -= texB.get(t) || 0; texB.delete(t); } return dT.apply(this, arguments); };
    P0.bindTexture = function (tg, t) { bound.set(this, t); return bT.apply(this, arguments); };
    P0.texImage2D = function () {
      const a = arguments, r = roles.get(this) || 'other', s = T(r); let w = 0, h = 0;
      if (a.length >= 9) { w = a[3]; h = a[4]; } else if (a[5] && a[5].width) { w = a[5].width; h = a[5].height; }
      if (a[1] === 0 && w && h) { const t = bound.get(this); if (t) { const b = Math.round(w * h * 4 * 1.33); s.bytes += b - (texB.get(t) || 0); texB.set(t, b); if (s.bytes > s.peakBytes) s.peakBytes = s.bytes; s.ups++; } }
      return tI.apply(this, arguments);
    };
    P0.linkProgram = function () { const r = roles.get(this) || 'other'; P.prog[r] = (P.prog[r] || 0) + 1; return lp.apply(this, arguments); };
    /* время главного потока, потраченное в вызовах GL (синхронные: заливка текстур, сборка шейдеров): по ролям; записи ≥ 4 мс — со временем (для окон) */
    ['texImage2D', 'generateMipmap', 'linkProgram', 'compileShader', 'getProgramParameter', 'getShaderParameter'].forEach(n => {
      const o = P0[n]; P0[n] = function () { const t = performance.now(); try { return o.apply(this, arguments); } finally { const d = performance.now() - t, r = roles.get(this) || 'other', g = P.glms[r] || (P.glms[r] = {total: 0}); g[n] = (g[n] || 0) + d; g.total += d; if (d >= 4 && P.glcalls.length < 600) P.glcalls.push([Math.round(t), r, n, Math.round(d)]); } };
    });
  }
  const cib = window.createImageBitmap;
  if (O.flags.indexOf('nobitmap') >= 0) { window.createImageBitmap = undefined; }
  else if (cib) {
    let live = 0;
    window.createImageBitmap = function () { P.bmp.made++; live++; if (live > P.bmp.peak) P.bmp.peak = live; return cib.apply(this, arguments); };
    const cl = ImageBitmap.prototype.close, seen = new WeakSet();
    ImageBitmap.prototype.close = function () { if (!seen.has(this)) { seen.add(this); P.bmp.closed++; live--; } return cl.apply(this, arguments); };
  }
  const rb = Response.prototype.blob;
  Response.prototype.blob = function () { const u = this.url || ''; return rb.apply(this, arguments).then(b => { const m = /house-hall\\/([a-z]+)\\//.exec(u); if (m) { const r = /^(ff|fz|fj|ffm|fzm|fjm)$/.test(m[1]) ? 'fly' : /^(d|zd|j|m|zm|jm)$/.test(m[1]) ? 'hero' : null; if (r) { P.blob[r].n++; P.blob[r].b += b.size; } } return b; }); };
  /* кадры страницы с самого начала */
  let last = 0; const f = t => { if (last) P.fr.push([Math.round(t), +(t - last).toFixed(1)]); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
  try { new PerformanceObserver(l => l.getEntries().forEach(e => P.lt.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({type: 'longtask', buffered: true}); } catch (e) {}
  setInterval(() => { try { P.heap.push([Math.round(now()), performance.memory.usedJSHeapSize]); } catch (e) {} }, 1000);
  try { localStorage.setItem('astreya:consent', JSON.stringify({v: 1, a: false, t: Date.now()})); } catch (e) {}
})();`;

const stat = (a) => { if (!a.length) return {n: 0}; const s = a.slice().sort((x, y) => x - y), n = s.length, q = p => s[Math.min(n - 1, Math.floor(n * p))]; return {n, fps: +(1000 / (a.reduce((x, y) => x + y, 0) / n)).toFixed(1), p50: q(.5), p95: q(.95), max: s[n - 1], over33: s.filter(x => x > 33).length, over100: s.filter(x => x > 100).length}; };
const rss = () => { try { return Math.round(+cp.execSync("ps -eo rss=,args= | grep -E 'chrom|headless_shell' | grep -v grep | awk '{s+=$1} END{print s}'").toString().trim() / 1024); } catch (e) { return -1; } };

(async () => {
  const srv = await start(O.root || ROOT, O.port);
  const b = await pw.chromium.launch({args: [...srv.args, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--disable-background-timer-throttling', '--disable-renderer-backgrounding']});
  const dsc = O.device ? Object.assign({}, pw.devices[O.device]) : null; if (dsc) delete dsc.defaultBrowserType;          // iPhone-дескриптор Playwright (UA, экран, DPR 3, касания) — эмуляция в Chromium
  const ctx = await b.newContext(dsc ? Object.assign(dsc, {locale: 'ru-RU', ignoreHTTPSErrors: true}) : {viewport: {width: O.w, height: O.h}, locale: 'ru-RU', ignoreHTTPSErrors: true});
  const R = {label: O.label, opts: O, note: 'ЭМУЛЯЦИЯ: headless Chromium, программный GL (SwiftShader), ЦП замедлен в ' + O.cpu + '×, сеть: ' + O.net + '. Не слабое железо.'};
  const url = srv.url + '/' + O.page + (O.q ? '?' + O.q : '');
  const open = async (tag) => {
    const p = await ctx.newPage(), cdp = await ctx.newCDPSession(p), errs = [];
    await p.addInitScript(INIT);
    p.on('pageerror', e => errs.push(String(e.message || e).slice(0, 160))); p.on('console', m => { if (m.type() === 'error' && !/fonts\.|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 160)); });
    await p.route(/^https:\/\/fonts\./, r => r.abort()); await p.route('**/api/assistant/status', r => r.fulfill({status: 200, contentType: 'application/json', body: '{"ai":false}'}));
    if (O.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', {rate: O.cpu});
    if (O.net === 'slow') { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', {offline: false, latency: 80, downloadThroughput: 4 * 125000, uploadThroughput: 1 * 125000}); }       // ≈ 4 Мбит/с, 80 мс
    p._cdp = cdp; p._errs = errs; return p;
  };
  const ev = (p) => p.evaluate(() => window.__pf);
  const WIN = (fr, a, b) => fr.filter(x => x[0] >= a && x[0] < b).map(x => x[1]);
  const dump = async (p, win) => {
    const pf = await ev(p), out = {ctx: pf.ctx, prog: pf.prog, events: pf.ev.filter(e => !/^ctx:/.test(e[1])), tex: pf.tex, bmp: pf.bmp, blob: pf.blob, glms: pf.glms, glcalls: pf.glcalls, longtasks: {n: pf.lt.length, total: pf.lt.reduce((s, x) => s + x[1], 0), over200: pf.lt.filter(x => x[1] > 200).length, list: pf.lt.slice(0, 400)}, heapMB: pf.heap.length ? +(Math.max(...pf.heap.map(h => h[1])) / 1048576).toFixed(1) : null, heapEndMB: pf.heap.length ? +(pf.heap[pf.heap.length - 1][1] / 1048576).toFixed(1) : null};
    out.frames = {}; for (const [k, [a, b]] of Object.entries(win)) out.frames[k] = stat(WIN(pf.fr, a, b));
    return out;
  };
  const jarState = (p) => p.evaluate(() => { const A = window.Astreya, h = A.jar && A.jar.arch, f = A.jar && A.jar.fly, s = h && h.state && h.state(), t = f && f.state && f.state(); return {tier: A.tier, lite: !!A.lite, hero: s ? {loaded: s.loaded, N: s.N, gl: s.gl, resident: s.resident, lows: s.lows, resScale: s.resScale, first: s.firstDrawn} : null, fly: t && t.N ? {loaded: t.loaded, N: t.N, gl: t.gl, resident: t.resident, first: t.firstDrawn, gate: t.gate} : (t ? {} : null)}; }).catch(() => null);

  if (O.warm) { const w = await open('warm'); await w.goto(url, {waitUntil: 'load'}); await w.waitForTimeout(16000); await w.close(); }
  const rss0 = rss();
  const p = await open('main');
  const tNav = Date.now();
  await p.goto(url, {waitUntil: 'commit'});
  /* когда страница «показана»: html.ready (заставка ушла) и первый кадр героя */
  const tReady = await p.waitForFunction(() => document.documentElement.classList.contains('ready') ? performance.now() : 0, null, {timeout: 90000, polling: 100}).then(h => h.jsonValue()).catch(() => 0);
  const tFirst = await p.waitForFunction(() => { const A = window.Astreya, h = A && A.jar && A.jar.arch, s = h && h.state && h.state(); return s && s.firstDrawn ? performance.now() : 0; }, null, {timeout: 90000, polling: 100}).then(h => h.jsonValue()).catch(() => 0);
  R.firstPaint = await p.evaluate(() => { const e = performance.getEntriesByType('paint'); return e.map(x => [x.name, Math.round(x.startTime)]); });
  R.tReadyMs = Math.round(tReady); R.tHeroFirstDrawMs = Math.round(tFirst);
  await p.evaluate(() => window.__mark('bench:ready'));
  const t0 = await p.evaluate(() => performance.now());
  /* покой: ничего не трогаем */
  const samples = [];
  for (let i = 0; i < O.idle; i++) { await p.waitForTimeout(1000); samples.push([i + 1, await jarState(p)]); }
  R.idleSamples = samples.filter((x, i) => i % 3 === 2 || i === samples.length - 1).map(x => [x[0], x[1] && x[1].hero && x[1].hero.loaded + '/' + x[1].hero.N, x[1] && x[1].fly && (x[1].fly.N ? x[1].fly.loaded + '/' + x[1].fly.N + ' gl=' + x[1].fly.gl + ' res=' + x[1].fly.resident : 'нет'), x[1] && x[1].fly && x[1].fly.gate]);
  const tIdleEnd = await p.evaluate(() => performance.now());
  R.afterIdle = await dump(p, {intro: [0, t0], idle: [t0, tIdleEnd]});
  R.afterIdle.state = await jarState(p);
  R.afterIdle.canvasPx = await p.evaluate(() => { const c = (s) => { const e = document.querySelector(s); return e ? e.width * e.height : 0; }; const d = window.Astreya.device; return {hero: c('#arch-story .js-cv'), fly: c('#house-reader .js-cv'), dpr: window.devicePixelRatio, cls: d && d.pclass, ios: d && d.ios, tier: window.Astreya.tier}; });
  { const lt = R.afterIdle.longtasks.list, a0 = R.tHeroFirstDrawMs, b0 = a0 + O.idle * 1000, w = lt.filter(x => x[0] >= a0 - 200 && x[0] < b0);
    R.idleLT = {fromMs: a0, toMs: b0, n: w.length, totalMs: w.reduce((s, x) => s + x[1], 0), maxMs: w.reduce((m, x) => Math.max(m, x[1]), 0), over200: w.filter(x => x[1] > 200).length, over1000: w.filter(x => x[1] > 1000).length};
    const fl = R.afterIdle.ctx.find(c => c[1] === 'fly'); R.flyCtxAfterFirstDrawMs = fl ? fl[0] - a0 : null;
    const gw = R.afterIdle.glcalls.filter(c => c[0] >= a0 - 200 && c[0] < b0), by = {}; gw.forEach(c => { by[c[1]] = (by[c[1]] || 0) + c[3]; }); R.idleGLms = by; }          // мс главного потока в тяжёлых (≥ 4 мс) вызовах GL по ролям за окно покоя
  R.afterIdle.rssMB = rss(); R.rssBeforeMB = rss0;
  R.afterIdle.reqs = await p.evaluate(() => { const r = performance.getEntriesByType('resource').filter(e => /house-hall\//.test(e.name)), g = e => /\/(ff|fz|fj|ffm|fzm|fjm)\//.test(e.name) ? 'fly' : 'hero'; const o = {hero: {n: 0, kb: 0, first: 0}, fly: {n: 0, kb: 0, first: 0}}; r.forEach(e => { const k = g(e); o[k].n++; o[k].kb += Math.round((e.encodedBodySize || 0) / 1024); if (!o[k].first || e.startTime < o[k].first) o[k].first = Math.round(e.startTime); }); return o; });

  if (O.flags.indexOf('lose') >= 0) {
    const info = await p.evaluate(async () => {
      const out = {}; const pf = window.__pf;
      for (const r of ['hero', 'fly']) { const c = pf.lastCtx && pf.lastCtx[r]; if (!c) { out[r] = 'нет холста'; continue; } const g = pf.glByRole[r], e = g.getExtension('WEBGL_lose_context'); if (!e) { out[r] = 'нет расширения'; continue; } e.loseContext(); await new Promise(res => setTimeout(res, 400)); const lost = g.isContextLost(); e.restoreContext(); await new Promise(res => setTimeout(res, 1800)); out[r] = {lost, ctxNow: pf.ctx.filter(x => x[1] === r).length}; }
      return out;
    });
    R.loseContext = info; await p.waitForTimeout(2500); R.loseContext.after = await jarState(p);
    await p.screenshot({path: path.join(path.dirname(O.out || '/tmp/x'), O.label + '-after-lose.png')}).catch(() => {});
  }

  if (O.journey) {
    const J = {};
    const box = () => p.evaluate(() => { const r = document.getElementById('house-reader'); if (!r) return null; const b = r.getBoundingClientRect(), st = r.firstElementChild; return {top: Math.round(b.top + scrollY), h: r.offsetHeight, vh: innerHeight, tot: Math.round(r.offsetHeight - innerHeight)}; });
    const bx = await box(); J.box = bx;
    const scrollTo = (y, speed) => p.evaluate(([y1, sp]) => new Promise(res => { const y0 = scrollY, d = y1 - y0, dur = Math.abs(d) / sp * 1000, t0 = performance.now(); const f = t => { const k = Math.min(1, (t - t0) / dur); window.scrollTo({top: y0 + d * k, behavior: 'instant'}); if (k < 1) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); }), [y, speed]);
    const snap = async (name) => { J[name] = await p.evaluate(() => { const A = window.Astreya, rs = A.house && A.house.readerState ? A.house.readerState() : null, r = document.getElementById('house-reader'); return {y: Math.round(scrollY), fly: rs && rs.fly, t: rs && +rs.t.toFixed(3), why: r && r.getAttribute('data-fly-why'), live: r && r.classList.contains('is-live'), now: Math.round(performance.now())}; }); };
    const win = {};
    let a = await p.evaluate(() => performance.now());
    /* 1) зал: прокрутка героя до его конца (путь героя ≈ 400 vh) */
    const heroEnd = await p.evaluate(() => Math.round(Astreya.heroBase ? Astreya.heroBase() : 0));
    await scrollTo(Math.round(heroEnd * 0.5), O.scroll); await snap('midHero');
    await scrollTo(heroEnd, O.scroll); await snap('heroEnd');
    let b2 = await p.evaluate(() => performance.now()); win.hero = [a, b2];
    /* 2) подъезд к журналу и вход (пролёт камеры) */
    await scrollTo(bx.top, O.scroll); await snap('readerTop');
    await scrollTo(bx.top + Math.round(bx.tot * 0.3), O.scroll * 0.7); await snap('fly30');
    let c = await p.evaluate(() => performance.now()); win.toReader = [b2, c];
    await p.screenshot({path: path.join(path.dirname(O.out || '/tmp/x'), O.label + '-fly30.png')}).catch(() => {});
    /* 3) листание журнала */
    await scrollTo(bx.top + Math.round(bx.tot * 0.55), O.scroll * 0.5); await p.waitForTimeout(800); await snap('mag55');
    await p.screenshot({path: path.join(path.dirname(O.out || '/tmp/x'), O.label + '-mag55.png')}).catch(() => {});
    await scrollTo(bx.top + Math.round(bx.tot * 0.85), O.scroll * 0.5); await p.waitForTimeout(600); await snap('mag85');
    let d2 = await p.evaluate(() => performance.now()); win.magazine = [c, d2];
    /* 4) возврат к залу */
    await scrollTo(heroEnd, O.scroll * 2); await p.waitForTimeout(1200); await snap('backHall');
    await p.screenshot({path: path.join(path.dirname(O.out || '/tmp/x'), O.label + '-back.png')}).catch(() => {});
    await scrollTo(0, O.scroll * 2.5); await p.waitForTimeout(1500); await snap('top');
    let e2 = await p.evaluate(() => performance.now()); win.back = [d2, e2];
    J.dump = await dump(p, win); J.dump.state = await jarState(p); J.rssMB = rss();
    R.journey = J;
  }
  R.errors = p._errs.slice(0, 8);
  R.counters = null;
  await b.close(); srv.close();
  const outf = O.out || path.join('/tmp', O.label + '.json'); fs.writeFileSync(outf, JSON.stringify(R, null, 1));
  const ai = R.afterIdle;
  console.log(`[${O.label}] q=${O.q} cpu×${O.cpu} net=${O.net} | html.ready ${R.tReadyMs} мс, первый кадр героя ${R.tHeroFirstDrawMs} мс`);
  console.log('  контексты WebGL (мс, роль):', ai.ctx.map(c => c[0] + ' ' + c[1]).join(' | '), '| программ:', JSON.stringify(ai.prog));
  console.log('  долгие задачи (≥50 мс) за ' + O.idle + ' с покоя после первого кадра героя:', JSON.stringify(R.idleLT), '| второй движок создан через', R.flyCtxAfterFirstDrawMs, 'мс после первого кадра героя (null — не создавался)');
  console.log('  мс главного потока в тяжёлых вызовах GL за окно покоя (по ролям):', JSON.stringify(R.idleGLms), '| всего за запуск:', JSON.stringify(Object.fromEntries(Object.entries(R.afterIdle.glms).map(([k, v]) => [k, Math.round(v.total)]))));
  console.log('  холст героя/пролёта (пикселей):', JSON.stringify(R.afterIdle.canvasPx));
  console.log('  события:', ai.events.filter(e => /bench|fly|warm|gate|tier/.test(e[1])).slice(0, 12).map(e => e.join(':')).join(' | '));
  console.log('  вступление 0–' + Math.round(t0) + ' мс: ', JSON.stringify(ai.frames.intro), '\n  покой: ', JSON.stringify(ai.frames.idle));
  console.log('  запросы кадров:', JSON.stringify(ai.reqs), '| Blob:', JSON.stringify(ai.blob), '| ImageBitmap:', JSON.stringify(ai.bmp), '\n  текстуры:', JSON.stringify(ai.tex), '| куча МБ (пик/конец):', ai.heapMB, ai.heapEndMB, '| RSS браузера МБ:', ai.rssMB);
  console.log('  покой по секундам (герой / пролёт):', JSON.stringify(R.idleSamples));
  if (R.journey) { const J = R.journey; console.log('  путь: ', JSON.stringify(Object.fromEntries(['midHero', 'heroEnd', 'readerTop', 'fly30', 'mag55', 'mag85', 'backHall', 'top'].map(k => [k, J[k] && {y: J[k].y, t: J[k].t, fly: J[k].fly && (J[k].fly.loaded + '/' + J[k].fly.n + ' drawn=' + J[k].fly.drawn), why: J[k].why}])))); for (const [k, v] of Object.entries(J.dump.frames)) console.log('   кадры ' + k + ':', JSON.stringify(v)); console.log('   итог: текстуры', JSON.stringify(J.dump.tex), 'Blob', JSON.stringify(J.dump.blob), 'bmp', JSON.stringify(J.dump.bmp), 'куча', J.dump.heapMB, 'RSS', J.rssMB); }
  if (R.loseContext) console.log('  потеря контекста:', JSON.stringify(R.loseContext));
  console.log('  ошибки:', JSON.stringify(R.errors));
})().catch(e => { console.error(e); process.exit(1); });
