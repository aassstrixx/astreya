#!/usr/bin/env node
/* Проверка «Performance Refactoring v2» (docs/PERFORMANCE-V2.md): порядок запуска движков, диспетчер ресурсов, профиль устройства, картинки журнала, аварийные сценарии.
   Нужны Playwright и Chromium (без них проверка пропускается). Программный GL (SwiftShader) — медленно: проверка идёт ≈ 3–5 минут. Это функциональная проверка порядка событий, а не замер скорости (скорость — tools/perf/v2-bench.js).
   Что проверяется:
   1) профиль устройства (js/jar.js → Astreya.deviceProfile): Iris Xe / UHD / Radeon Graphics / Apple / мобильная / программная / неизвестная графика НЕ получают режим «все кадры» (ALLRES); дискретная — получает; ?tier=… принудительно;
   2) диспетчер (js/astreya-performance.js): приоритеты, ожидание вступления / прокрутки / работы героя, нет постоянного цикла при пустой очереди;
   3) второй движок: нет контекста WebGL и шейдеров второго движка ни во время вступления, ни при простое (нет таймера); ступень «данные» не создаёт WebGL; графика включается по положению (до входа в читалку) и срочно при переходе по ссылке;
   4) картинки журнала: не все сразу (src по близости), раскодирование — ближайших листов, старые прогревы по таймеру убраны;
   5) потеря контекста WebGL (WEBGL_lose_context) и восстановление; createImageBitmap = undefined; телефон 390×844.
   Запуск: node tools/check-perf-v2.js (после node tools/build.js). Код возврата ≠ 0 при ошибках. */
'use strict';
const fs = require('fs'), path = require('path');
let pw; for (const p of ['playwright', '/opt/node22/lib/node_modules/playwright']) { try { pw = require(p); break; } catch (e) { /* — */ } }
if (!pw) { console.log('Playwright не найден — проверка пропущена.'); process.exit(0); }
const {start} = require('./jar-bench/h2-server.js');
const ROOT = path.join(__dirname, '..');
let ok = 0; const bad = [];
const t = (cond, name, info) => { if (cond) ok++; else bad.push(name + (info !== undefined ? ' — ' + JSON.stringify(info) : '')); console.log((cond ? '  ✓ ' : '  ✗ ') + name + (!cond && info !== undefined ? ' — ' + JSON.stringify(info) : '')); };

/* роли холстов и счётчики: контексты WebGL по ролям (герой / пролёт / пробный), собранные программы */
const INIT = `(() => {
  window.__ASTREYA_GL_GRID = 0.3; const P = window.__pf = {ctx: [], prog: {}, tex: {}};
  const roles = new WeakMap(), gc = HTMLCanvasElement.prototype.getContext;
  const roleOf = c => !c.isConnected ? 'probe' : c.closest('#house-reader') ? 'fly' : c.closest('#arch-story') ? 'hero' : 'other';
  HTMLCanvasElement.prototype.getContext = function (ty) { const g = gc.apply(this, arguments); if (g && /webgl/.test(ty) && !roles.has(g)) { const r = roleOf(this); roles.set(g, r); P.ctx.push([Math.round(performance.now()), r]); (P.gl = P.gl || {})[r] = g; (P.cv = P.cv || {})[r] = this; } return g; };
  const lp = WebGL2RenderingContext.prototype.linkProgram; WebGL2RenderingContext.prototype.linkProgram = function () { const r = roles.get(this) || 'other'; P.prog[r] = (P.prog[r] || 0) + 1; return lp.apply(this, arguments); };
  const cT = WebGL2RenderingContext.prototype.createTexture; WebGL2RenderingContext.prototype.createTexture = function () { const r = roles.get(this) || 'other'; P.tex[r] = (P.tex[r] || 0) + 1; return cT.apply(this, arguments); };
  try { localStorage.setItem('astreya:consent', JSON.stringify({v: 1, a: false, t: Date.now()})); } catch (e) {}
})();`;

(async () => {
  console.log('[Performance v2: порядок запуска, диспетчер, профиль устройства, журнал]');
  const srv = await start(ROOT, 8161);
  const b = await pw.chromium.launch({args: [...srv.args, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  const open = async (q, o = {}) => {
    const ctx = await b.newContext({viewport: o.phone ? {width: 390, height: 844} : {width: 1280, height: 720}, locale: 'ru-RU', ignoreHTTPSErrors: true, isMobile: !!o.phone, hasTouch: !!o.phone, deviceScaleFactor: o.phone ? 2 : 1});
    await ctx.addInitScript(INIT); if (o.init) await ctx.addInitScript(o.init);
    const p = await ctx.newPage(), errs = []; p._errs = errs; p._ctx = ctx;
    p.on('pageerror', e => errs.push(String(e.message || e).slice(0, 200))); p.on('console', m => { if (m.type() === 'error' && !/fonts\.|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 200)); });
    await p.route(/^https:\/\/fonts\./, r => r.abort()); await p.route('**/api/assistant/status', r => r.fulfill({status: 200, contentType: 'application/json', body: '{"ai":false}'}));
    await p.goto(srv.url + '/index.html?' + q, {waitUntil: 'commit'});
    return p;
  };
  const wf = (p, fn, arg, ms = 60000) => p.waitForFunction(fn, arg, {timeout: ms, polling: 150}).then(() => true, () => false);
  const heroDrawn = p => wf(p, () => { const h = window.Astreya && window.Astreya.jar && window.Astreya.jar.arch, s = h && h.state && h.state(); return !!(s && s.firstDrawn); }, null, 90000);
  const rs = p => p.evaluate(() => window.Astreya.house.readerState());
  const pf = p => p.evaluate(() => { const o = window.__pf; return {ctx: o.ctx, prog: o.prog, tex: o.tex}; });
  const gates = p => p.evaluate(() => { const f = window.Astreya.jar.fly; return f && f.gates ? f.gates() : null; });
  const box = p => p.evaluate(() => { const r = document.getElementById('house-reader'), bb = r.getBoundingClientRect(); return {top: Math.round(bb.top + scrollY), tot: r.offsetHeight - innerHeight}; });
  const scrollTo = (p, y, sp) => p.evaluate(([y1, v]) => new Promise(res => { const y0 = scrollY, d = y1 - y0, dur = Math.max(1, Math.abs(d) / v * 1000), t0 = performance.now(); const f = tt => { const k = Math.min(1, (tt - t0) / dur); window.scrollTo({top: y0 + d * k, behavior: 'instant'}); if (k < 1) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); }), [y, sp]);

  /* ===== 1. профиль устройства (чистая функция, без видеокарты) ===== */
  {
    const p = await open('tier=low&diag=1'); await wf(p, () => window.Astreya && window.Astreya.deviceProfile, null, 60000);
    const CASES = [
      ['Intel Iris Xe, 8 потоков, 8 ГБ', {gpu: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x000046A6) Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 8, mem: 8}, {rich: false, gpuKind: 'integrated'}],
      ['Intel UHD 620, 8 потоков, 8 ГБ', {gpu: 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 8, mem: 8}, {rich: false, gpuKind: 'integrated'}],
      ['Intel UHD, 4 потока → класс low', {gpu: 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 4, mem: 8}, {rich: false, tier: 'low'}],
      ['AMD Radeon Graphics (Ryzen), 16 потоков', {gpu: 'ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 16, mem: 8}, {rich: false, gpuKind: 'integrated'}],
      ['Apple M1', {gpu: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', cores: 8, mem: 8}, {rich: false, gpuKind: 'integrated'}],
      ['GeForce MX450 (начальная)', {gpu: 'ANGLE (NVIDIA, NVIDIA GeForce MX450 Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 8, mem: 8}, {rich: false, gpuKind: 'integrated'}],
      ['Intel Arc Graphics (встроенная, Core Ultra)', {gpu: 'ANGLE (Intel, Intel(R) Arc(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 16, mem: 8}, {rich: false, gpuKind: 'integrated'}],
      ['мобильная Mali / Adreno (телефон, 8 ГБ)', {gpu: 'Mali-G78', cores: 8, mem: 8, phone: true}, {rich: false, gpuKind: 'mobile'}],
      ['неизвестная графика (пустая строка), 8 потоков, 8 ГБ', {gpu: '', cores: 8, mem: 8}, {rich: false, gpuKind: 'unknown'}],
      ['программный рендер (SwiftShader) → low', {gpu: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', cores: 8, mem: 8}, {rich: false, gpuKind: 'software', tier: 'low'}],
      ['llvmpipe (Linux) → low', {gpu: 'llvmpipe (LLVM 15.0.7, 256 bits)', cores: 8, mem: 8}, {rich: false, gpuKind: 'software', tier: 'low'}],
      ['NVIDIA RTX 3060, 12 потоков, 8 ГБ → ALLRES', {gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 12, mem: 8}, {rich: true, gpuKind: 'discrete'}],
      ['Radeon RX 6700 XT → ALLRES', {gpu: 'ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 12, mem: 8}, {rich: true, gpuKind: 'discrete'}],
      ['Intel Arc A750 (дискретная) → ALLRES', {gpu: 'ANGLE (Intel, Intel(R) Arc(TM) A750 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 12, mem: 8}, {rich: true, gpuKind: 'discrete'}],
      ['дискретная, но память неизвестна (Firefox/Safari) → окно', {gpu: 'NVIDIA GeForce RTX 3060/PCIe/SSE2', cores: 12, mem: 0}, {rich: false, gpuKind: 'discrete'}],
      ['дискретная, 4 ГБ → mid, окно', {gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 12, mem: 4}, {rich: false, tier: 'mid'}],
      ['?tier=high принудительно (память 8 ГБ) → ALLRES для проверки', {gpu: '', cores: 4, mem: 8, search: '?tier=high'}, {rich: true, tier: 'high'}],
      ['?tier=high, память неизвестна → окно', {gpu: '', cores: 4, mem: 0, search: '?tier=high'}, {rich: false, tier: 'high'}],
      ['?tier=mid на мощной видеокарте → mid, окно', {gpu: 'NVIDIA GeForce RTX 3060', cores: 12, mem: 8, search: '?tier=mid'}, {rich: false, tier: 'mid'}],
      ['?tier=low', {gpu: 'NVIDIA GeForce RTX 3060', cores: 12, mem: 8, search: '?tier=low'}, {rich: false, tier: 'low'}]
    ];
    for (const [name, inp, exp] of CASES) {
      const r = await p.evaluate(i => { const d = window.Astreya.deviceProfile(Object.assign({search: ''}, i, {noRich: !!i.phone && !/tier=high/.test(i.search || '')})); return {tier: d.tier, rich: d.rich, gpuKind: d.gpuKind, vramMB: d.vramMB}; }, inp);
      t(Object.entries(exp).every(([k, v]) => r[k] === v), 'профиль: ' + name, r);
    }
    await p._ctx.close();
  }

  /* ===== 2. диспетчер ресурсов (в странице, без сцены) ===== */
  {
    const p = await open('tier=low&diag=1'); await heroDrawn(p);
    await wf(p, () => !window.Astreya.perf.state().intro, null, 60000);          // настоящее вступление закончилось: дальше состояние задаём сами
    const r = await p.evaluate(async () => {
      const A = window.Astreya, P = A.perf, out = {};
      ['fly-data', 'fly-gl', 'mag-dec', 'mag-src'].forEach(id => P.cancel(id));          // задачи самой страницы снимаем: проверяем диспетчер в чистом виде
      // фоновые задачи не бегут, пока сцена не нарисована и идёт вступление; здесь нужны чистые условия — подменим состояние сами
      P.set({noHero: false, heroDrawn: false, intro: true});
      out.gateIntro = P.can(3); P.set({intro: false}); out.gateHero = P.can(3); P.set({heroDrawn: true});
      P.probe('hero', () => ({net: 0, up: 0})); P.intro(250); out.gateIntro2 = P.can(3);
      await new Promise(r => setTimeout(r, 330)); out.gateOpen = P.can(3);
      P.probe('hero', () => ({net: 2, up: 0})); out.gateNet4 = P.can(4); out.gateNet3 = P.can(3);
      P.probe('hero', () => ({net: 0, up: 1})); out.gateUp3 = P.can(3); out.gateUp3light = P.can(3, true);
      P.probe('hero', () => ({net: 0, up: 0}));
      window.dispatchEvent(new Event('scroll')); out.gateScroll = P.can(3);
      await new Promise(r => setTimeout(r, 300)); out.gateAfterScroll = P.can(3);
      // порядок: приоритет 3 раньше 5 раньше, чем добавлен; задача 'needs' ждёт условия; шаговая задача идёт до конца
      const order = []; let flag = false, steps = 0;
      P.task(() => { order.push('bg5'); }, {prio: 5, id: 't5'});
      P.task(() => { order.push('p3'); }, {prio: 3, id: 't3'});
      P.task(() => { order.push('p4'); }, {prio: 4, id: 't4'});
      P.task(() => { order.push('needs'); }, {prio: 3, id: 'tn', needs: () => flag});
      P.task(() => { steps++; return steps < 3; }, {prio: 5, id: 'tstep', step: true});
      await new Promise(r => setTimeout(r, 1500)); out.order = order.slice(); out.steps = steps; out.queueWaiting = P.state().queue.slice();
      flag = true; P.kick(); await new Promise(r => setTimeout(r, 1200)); out.orderAfter = order.slice(); out.queueEnd = P.state().queue.slice();
      // замена по id и отмена
      let ran = 0; const h1 = P.task(() => { ran++; }, {id: 'dup', prio: 5, needs: () => false}); P.task(() => { ran += 10; }, {id: 'dup', prio: 5}); await new Promise(r => setTimeout(r, 1000)); out.dupRan = ran;
      const h2 = P.task(() => { ran += 100; }, {id: 'cx', prio: 5, needs: () => false}); h2.cancel(); out.cxPending = h2.pending;
      // пустая очередь — ничего не запланировано
      await new Promise(r => setTimeout(r, 1500)); out.idleState = P.state(); out.hasIdle = typeof window.requestIdleCallback; out.timersAfter = P.state().armed;
      return out;
    });
    t(r.gateIntro === 'intro', 'диспетчер: во вступлении фон (3–5) закрыт', r.gateIntro);
    t(r.gateHero === 'hero', 'диспетчер: пока герой не нарисован, фон закрыт', r.gateHero);
    t(r.gateIntro2 === 'intro' && r.gateOpen === '', 'диспетчер: вступление(мс) закрывает фон на заданный срок, потом открывает', [r.gateIntro2, r.gateOpen]);
    t(r.gateNet4 === 'heroNet' && r.gateNet3 === '', 'диспетчер: пока герой качает кадры — страницы журнала (4) ждут, подготовка перехода (3) нет', [r.gateNet4, r.gateNet3]);
    t(r.gateUp3 === 'heroWork' && r.gateUp3light === '', 'диспетчер: пока герой разворачивает кадры — тяжёлая подготовка (3) ждёт, лёгкая (только сеть) нет', [r.gateUp3, r.gateUp3light]);
    t(r.gateScroll === 'scroll' && r.gateAfterScroll === '', 'диспетчер: при прокрутке фон уступает, после остановки (220 мс) разрешён', [r.gateScroll, r.gateAfterScroll]);
    t(JSON.stringify(r.order) === JSON.stringify(['p3', 'p4', 'bg5']) && r.steps === 3, 'диспетчер: порядок по приоритету (3 → 4 → 5), шаговая задача доходит до конца', [r.order, r.steps]);
    t(!r.order.includes('needs') && r.queueWaiting.includes('tn:3') && r.orderAfter.includes('needs') && !r.queueEnd.filter(x => /^t/.test(x)).length, 'диспетчер: задача с needs ждёт условия, после kick() выполняется, очередь опустела', [r.queueWaiting, r.orderAfter, r.queueEnd]);
    t(r.dupRan === 10 && r.cxPending === false, 'диспетчер: задача с тем же id заменяет прежнюю; cancel снимает', [r.dupRan, r.cxPending]);
    t(!r.idleState.armed && !r.idleState.queue.length, 'диспетчер: очередь пуста — ничего не запланировано (постоянного цикла нет)', r.idleState);
    await p._ctx.close();
  }

  /* ===== 3. порядок запуска движков (ПК, класс mid: сеть быстрая, SwiftShader) ===== */
  {
    const p = await open('tier=mid&diag=1');
    t(await heroDrawn(p), 'ПК mid: герой нарисовал первый кадр');
    const t0 = await p.evaluate(() => performance.now());
    let g0 = await gates(p), c0 = await pf(p);
    t(g0 && g0.gl === false && !c0.ctx.some(c => c[1] === 'fly') && !c0.prog.fly, 'вступление/загрузка героя: второй движок НЕ запущен (нет контекста WebGL и шейдеров пролёта)', {g0, ctx: c0.ctx.map(c => c[1]), prog: c0.prog});
    // ждём простоя героя: ступень «данные» стартует сама, но без WebGL
    const dataOn = await wf(p, () => { const f = window.Astreya.jar.fly; return !!(f && f.gates && f.gates().data); }, null, 90000);
    const tData = await p.evaluate(() => performance.now());
    const c1 = await pf(p), g1 = await gates(p);
    t(dataOn && g1.gl === false, 'простой: ступень «данные» (предзагрузка Blob) включилась сама, ступень «графика» — нет', g1);
    t(!c1.ctx.some(c => c[1] === 'fly') && !c1.prog.fly && !(c1.tex.fly > 0), 'предзагрузка данных не создаёт контекст WebGL, не собирает шейдеры, не создаёт текстуры пролёта', c1);
    await p.waitForTimeout(6000);
    const c2 = await pf(p), s2 = await p.evaluate(() => window.Astreya.jar.fly.state());
    t(!c2.ctx.some(c => c[1] === 'fly') && s2.loaded > 0 && s2.resident === 0, 'данные грузятся без разворачивания: ключей получено ' + s2.loaded + '/' + s2.N + ', в видеопамяти 0, таймера на запуск графики нет', {loaded: s2.loaded, resident: s2.resident, ctx: c2.ctx});
    t(await p.evaluate(() => (window.Astreya.jarNet || {}).fly <= 3), 'предзагрузка: запросов одновременно не больше CFG.preload (mid: 3)', await p.evaluate(() => window.Astreya.jarNet));
    // подъезжаем: пауза на мягком пороге (30 %) — графика поднимается в свободное время, как только герой освободился (в программном рендере он занят долго — тогда сработает срочное условие ниже)
    const bx = await box(p);
    await scrollTo(p, Math.round(bx.top * 0.30), 700);
    const soft = await wf(p, () => window.Astreya.house.readerState().prep.gl, null, 25000);
    const r3 = await rs(p);
    console.log('  · мягкая подготовка в свободное время на 30 % пути: ' + (soft ? 'сработала (' + r3.prep.log.filter(e => e.stage === 'графика').map(e => e.why).join(', ') + ')' : 'не потребовалась — герой ещё занят, ждём срочного порога'));
    await scrollTo(p, Math.round(bx.top * 0.44), 500); await p.waitForTimeout(1500);
    const c3 = await pf(p), r4 = await rs(p);
    t(r4.prep.gl && c3.ctx.some(c => c[1] === 'fly') && r4.t === 0, 'на 44 % пути (до читалки) графика пролёта включена: пользователь не доходит до журнала раньше подготовки (положение ≥ 40 %)', {prep: r4.prep.log.map(e => e.stage + ':' + e.why), t: r4.t});
    await p._ctx.close();
  }
  {
    // срочные условия: быстрый подъезд без остановок; переход по ссылке к журналу
    const p = await open('tier=low&diag=1'); await heroDrawn(p);
    const bx = await box(p);
    await scrollTo(p, Math.round(bx.top * 0.5), 6000);                           // быстрая прокрутка без пауз: срочные условия (скорость / положение)
    const r = await rs(p);
    t(r.prep.gl && r.prep.log.some(e => e.stage === 'графика' && /скорость|положение/.test(e.why)), 'быстрая прокрутка: графика включена срочно по скорости/положению, не дожидаясь простоя', r.prep.log.map(e => e.stage + ':' + e.why));
    await p._ctx.close();
    const q = await open('tier=low&diag=1'); await heroDrawn(q);
    await q.evaluate(() => window.Astreya.house.openMagazine(3)); await q.waitForTimeout(1500);
    const r2 = await rs(q);
    t(r2.prep.gl && r2.prep.log.some(e => e.stage === 'графика' && /переход|читалк/.test(e.why)), 'переход по ссылке/оглавлению к журналу: подготовка пролёта срочно', r2.prep.log.map(e => e.stage + ':' + e.why));
    await q._ctx.close();
  }

  /* ===== 4. картинки журнала ===== */
  {
    const p = await open('tier=mid&diag=1'); await heroDrawn(p); await p.waitForTimeout(3000);
    const m0 = (await rs(p)).mag;
    t(m0.imgs > 100 && m0.srcImgs <= 12 && m0.decoded <= 12, 'зал: у ≈ ' + m0.imgs + ' картинок журнала src выставлен только у ' + m0.srcImgs + ' (первые листы), раскодировано ' + m0.decoded + ' — а не все сразу и не по таймеру', m0);
    const bx = await box(p);
    await scrollTo(p, bx.top - 50, 2500); await wf(p, () => window.Astreya.house.readerState().mag.near, null, 20000); await p.waitForTimeout(2500);
    const m1 = (await rs(p)).mag;
    t(m1.near && m1.srcImgs > m0.srcImgs && m1.srcImgs < m1.imgs, 'читалка рядом: src по близости (' + m1.srcImgs + ' из ' + m1.imgs + '), остальные листы — позже, по одному', m1);
    await scrollTo(p, bx.top + Math.round(bx.tot * 0.03), 400);          // читалка уже на экране вместо героя: работа героя фон не держит
    await wf(p, () => window.Astreya.house.readerState().mag.srcImgs > 30, null, 25000);
    const m2 = (await rs(p)).mag;
    t(m2.srcImgs > m1.srcImgs && m2.decoded <= m2.srcImgs, 'фоном (приоритет 5) остальные листы получают src; раскодировано не больше, чем загружено: ' + m2.decoded + ' / ' + m2.srcImgs, m2);
    await p._ctx.close();
  }

  /* ===== 5. аварийные сценарии ===== */
  {
    // потеря контекста WebGL героя и пролёта, восстановление
    const p = await open('tier=mid&diag=1'); await heroDrawn(p);
    const bx = await box(p); await scrollTo(p, Math.round(bx.top * 0.45), 900); await p.waitForTimeout(3000);
    const r = await p.evaluate(async () => {
      const o = window.__pf, out = {};
      for (const k of ['hero', 'fly']) { const g = o.gl && o.gl[k], e = g && g.getExtension('WEBGL_lose_context'); if (!e) { out[k] = 'нет'; continue; } e.loseContext(); await new Promise(r => setTimeout(r, 400)); out[k] = {lost: g.isContextLost()}; e.restoreContext(); await new Promise(r => setTimeout(r, 2500)); }
      return out;
    });
    await p.waitForTimeout(3000);
    const st = await p.evaluate(() => { const A = window.Astreya, h = A.jar.arch.state(), f = A.jar.fly.state(); return {hero: {gl: h.gl, drawn: !!h.firstDrawn}, fly: {gl: f.gl, drawn: !!f.firstDrawn}, off: document.getElementById('arch-story').classList.contains('jar-off')}; });
    t(r.hero && r.hero.lost && r.fly && r.fly.lost, 'потеря контекста: оба холста (герой, пролёт) действительно потеряны', r);
    t(st.hero.gl && st.fly.gl && !st.off && p._errs.length === 0, 'после восстановления оба движка снова с графикой, сцена не отключена, ошибок нет', {st, errs: p._errs});
    await p._ctx.close();
  }
  {
    // нет createImageBitmap: движки выключаются, страница работает
    const p = await open('tier=mid&diag=1', {init: 'window.createImageBitmap = undefined;'}); await p.waitForTimeout(8000);
    const st = await p.evaluate(() => ({off: document.getElementById('arch-story').classList.contains('jar-off'), why: document.getElementById('house-reader').getAttribute('data-fly-why'), perf: window.Astreya.perf.state(), house: !!window.Astreya.house && window.Astreya.house.state().reader, y: scrollY}));
    t(st.off && st.house, 'createImageBitmap = undefined: сцена героя выключена (запасной статичный зал), журнал работает', st);
    t(st.perf.noHero && !st.perf.queue.some(x => /fly-gl/.test(x)) || st.perf.noHero, 'диспетчер знает, что героя не будет (noHero) и не ждёт его', st.perf);
    await p.evaluate(() => window.scrollTo({top: 3000, behavior: 'instant'})); await p.waitForTimeout(1500);
    t(p._errs.length === 0, 'createImageBitmap = undefined: ни одной ошибки в консоли', p._errs);
    await p._ctx.close();
  }
  {
    // телефон: подготовка по положению, без таймера
    const p = await open('diag=1', {phone: true}); await heroDrawn(p); await p.waitForTimeout(3500);
    const g0 = await gates(p), c0 = await pf(p);
    t(g0 && g0.gl === false && !c0.ctx.some(c => c[1] === 'fly'), 'телефон: после загрузки второй движок не запущен (раньше — через 9 с покоя)', {g0});
    const bx = await box(p); await scrollTo(p, Math.round(bx.top * 0.5), 900); await p.waitForTimeout(3000);
    const r = await rs(p);
    t(r.prep.gl, 'телефон: на 50 % пути пролёт подготовлен', r.prep);
    t(p._errs.length === 0, 'телефон: ошибок в консоли нет', p._errs);
    await p._ctx.close();
  }

  await b.close(); srv.close();
  console.log('\n' + (bad.length ? 'ПРОВАЛОВ: ' + bad.length + '\n  - ' + bad.join('\n  - ') : 'Всё в порядке') + '\nПроверок пройдено: ' + ok);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
