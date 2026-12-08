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
    const dsc = o.device ? Object.assign({}, pw.devices[o.device]) : null; if (dsc) delete dsc.defaultBrowserType;          // iPhone-дескрипторы Playwright: UA, экран, DPR 3, касания (WebKit здесь нет — это эмуляция в Chromium)
    const ctx = await b.newContext(dsc ? Object.assign(dsc, {locale: 'ru-RU', ignoreHTTPSErrors: true}) : {viewport: o.phone ? {width: 390, height: 844} : {width: 1280, height: 720}, locale: 'ru-RU', ignoreHTTPSErrors: true, isMobile: !!o.phone, hasTouch: !!o.phone, deviceScaleFactor: o.phone ? 2 : 1});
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
      ['Intel Iris Xe, 8 потоков, 8 ГБ → не выше mid', {gpu: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x000046A6) Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 8, mem: 8}, {rich: false, gpuKind: 'integrated', tier: 'mid'}],
      ['Intel UHD, 8 потоков, 8 ГБ → low (замер владельца на физическом ноутбуке)', {gpu: 'ANGLE (Intel, Intel(R) UHD Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 8, mem: 8}, {rich: false, gpuKind: 'integrated', tier: 'low'}],
      ['Intel UHD 630, 12 потоков, 16 ГБ → low', {gpu: 'ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 12, mem: 8}, {rich: false, tier: 'low'}],
      ['Intel HD Graphics 4600 → low', {gpu: 'ANGLE (Intel, Intel(R) HD Graphics 4600 Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 8, mem: 8}, {rich: false, tier: 'low'}],
      ['Mesa Intel UHD (Linux) → low', {gpu: 'Mesa Intel(R) UHD Graphics 620 (KBL GT2)', cores: 8, mem: 8}, {rich: false, tier: 'low'}],
      ['Intel Iris Plus → не выше mid', {gpu: 'ANGLE (Intel, Intel(R) Iris(R) Plus Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 8, mem: 8}, {rich: false, tier: 'mid'}],
      ['AMD Radeon Vega 8 Graphics → не выше mid', {gpu: 'ANGLE (AMD, AMD Radeon(TM) Vega 8 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 8, mem: 8}, {rich: false, gpuKind: 'integrated', tier: 'mid'}],
      ['Intel UHD, 4 потока → класс low', {gpu: 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 4, mem: 8}, {rich: false, tier: 'low'}],
      ['AMD Radeon Graphics (Ryzen), 16 потоков → не выше mid', {gpu: 'ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 16, mem: 8}, {rich: false, gpuKind: 'integrated', tier: 'mid'}],
      ['Apple M1 (сильная встроенная графика) → high без режима «все кадры»', {gpu: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', cores: 8, mem: 8}, {rich: false, gpuKind: 'integrated', tier: 'high'}],
      ['GeForce MX450 (начальная) → не выше mid', {gpu: 'ANGLE (NVIDIA, NVIDIA GeForce MX450 Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 8, mem: 8}, {rich: false, gpuKind: 'integrated', tier: 'mid'}],
      ['Intel Arc Graphics (встроенная, Core Ultra) → не выше mid', {gpu: 'ANGLE (Intel, Intel(R) Arc(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', cores: 16, mem: 8}, {rich: false, gpuKind: 'integrated', tier: 'mid'}],
      ['мобильная Mali / Adreno (телефон, 8 ГБ)', {gpu: 'Mali-G78', cores: 8, mem: 8, phone: true}, {rich: false, gpuKind: 'mobile'}],
      ['неизвестная графика (пустая строка), 8 потоков, 8 ГБ → high без «все кадры» (дальше — измерительная адаптация)', {gpu: '', cores: 8, mem: 8}, {rich: false, gpuKind: 'unknown', tier: 'high'}],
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
    /* телефоны, iPhone/iPad, Android (PERFORMANCE-V2, телефоны): класс по памяти и надёжности; iOS распознаётся по UA и по «iPad под видом Mac» */
    const UA_IP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1', UA_IPAD_DESK = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15', UA_AND = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36', UA_CRIOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0 Mobile/15E148 Safari/604.1';
    const IP = {ua: UA_IP, platform: 'iPhone', touch: 5, phone: true, gpu: 'Apple GPU', mem: 0};
    const PC = [
      ['iPhone 15 (393×852, 6 потоков, память неизвестна) → mid', Object.assign({}, IP, {sw: 393, sh: 852, cores: 6}), {ios: true, pclass: 'mid', rich: false, gpuKind: 'mobile'}],
      ['iPhone 12 mini (375×812) → mid', Object.assign({}, IP, {sw: 375, sh: 812, cores: 6}), {ios: true, pclass: 'mid'}],
      ['iPhone 8 / SE (375×667) → low', Object.assign({}, IP, {sw: 375, sh: 667, cores: 2}), {ios: true, pclass: 'low'}],
      ['iPhone 8 Plus (414×736) → low', Object.assign({}, IP, {sw: 414, sh: 736, cores: 4}), {ios: true, pclass: 'low'}],
      ['iPhone с урезанным hardwareConcurrency = 2 → low', Object.assign({}, IP, {sw: 393, sh: 852, cores: 2}), {pclass: 'low'}],
      ['Chrome на iPhone (CriOS) — тоже iOS', Object.assign({}, IP, {ua: UA_CRIOS, sw: 393, sh: 852, cores: 6}), {ios: true, pclass: 'mid'}],
      ['iPhone после сбоя вкладки (A.lite) → low', Object.assign({}, IP, {sw: 393, sh: 852, cores: 6, lite: true}), {pclass: 'low'}],
      ['iPhone ?tier=high → high (принудительно)', Object.assign({}, IP, {sw: 393, sh: 852, cores: 6, search: '?tier=high'}), {pclass: 'high'}],
      ['iPhone ?tier=low → low', Object.assign({}, IP, {sw: 393, sh: 852, cores: 6, search: '?tier=low'}), {pclass: 'low'}],
      ['iPad «как Mac» (UA Macintosh, MacIntel, касания) → iOS, класс mid, не мощный', {ua: UA_IPAD_DESK, platform: 'MacIntel', touch: 5, phone: false, sw: 820, sh: 1180, cores: 8, mem: 0, gpu: 'Apple GPU'}, {ios: true, tier: 'mid', pclass: 'mid', rich: false}],
      ['Mac (Safari, без касаний) — не iOS', {ua: UA_IPAD_DESK, platform: 'MacIntel', touch: 0, phone: false, sw: 1440, sh: 900, cores: 8, mem: 0, gpu: 'Apple M1'}, {ios: false, tier: 'high', rich: false}],
      ['Android Pixel, 8 ГБ, 8 потоков → high', {ua: UA_AND, platform: 'Linux armv81', touch: 5, phone: true, sw: 412, sh: 915, cores: 8, mem: 8, gpu: 'Mali-G715'}, {ios: false, pclass: 'high', rich: false}],
      ['Android, 4 ГБ → mid', {ua: UA_AND, platform: 'Linux armv81', touch: 5, phone: true, sw: 412, sh: 915, cores: 8, mem: 4, gpu: 'Adreno'}, {pclass: 'mid'}],
      ['Android, 2 ГБ → low', {ua: UA_AND, platform: 'Linux armv81', touch: 5, phone: true, sw: 360, sh: 800, cores: 8, mem: 2, gpu: 'Mali'}, {pclass: 'low'}],
      ['Android, память неизвестна, 8 потоков → mid', {ua: UA_AND, platform: 'Linux armv81', touch: 5, phone: true, sw: 412, sh: 915, cores: 8, mem: 0, gpu: ''}, {pclass: 'mid'}],
      ['Android, память неизвестна, 4 потока → low', {ua: UA_AND, platform: 'Linux armv81', touch: 5, phone: true, sw: 412, sh: 915, cores: 4, mem: 0, gpu: ''}, {pclass: 'low'}],
      ['ПК (RTX 3060) — класс телефонных наборов берёт от tier', {ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124', platform: 'Win32', touch: 0, phone: false, sw: 1920, sh: 1080, cores: 12, mem: 8, gpu: 'NVIDIA GeForce RTX 3060'}, {ios: false, pclass: 'high', rich: true}]
    ];
    const p2 = await open('tier=low&diag=1'); await wf(p2, () => window.Astreya && window.Astreya.deviceProfile, null, 60000);
    for (const [name, inp, exp] of PC) {
      const r = await p2.evaluate(i => { const d = window.Astreya.deviceProfile(Object.assign({search: ''}, i, {noRich: (!!i.phone || /iPhone|iPad/.test(i.ua || '')) && !/tier=high/.test(i.search || '')})); return {tier: d.tier, rich: d.rich, gpuKind: d.gpuKind, ios: d.ios, pclass: d.pclass, why: d.pwhy}; }, inp);
      t(Object.entries(exp).every(([k, v]) => r[k] === v), 'телефон/iOS: ' + name, r);
    }
    await p2._ctx.close();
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
    const snap1 = await p.evaluate(() => { const f = window.Astreya.jar.fly, o = window.__pf; return {g: f.gates(), fly: o.ctx.filter(c => c[1] === 'fly').length, prog: o.prog.fly || 0, tex: o.tex.fly || 0}; });
    t(dataOn && snap1.g.gl === false, 'простой: ступень «данные» (предзагрузка Blob) включилась сама, ступень «графика» — нет', snap1);
    t(snap1.g.cmp || (snap1.fly === 0 && !snap1.prog && !snap1.tex), 'предзагрузка данных не создаёт контекст WebGL, не собирает шейдеры, не создаёт текстуры пролёта (пока не началась «компиляция»)', snap1);
    // ступень «компиляция»: контекст и шейдеры второго движка — в тихое окно после вступления, пока пользователь не двигается; текстур и разворачивания ключей нет
    const cmpOn = await wf(p, () => window.Astreya.jar.fly.gates().cmp, null, 60000);
    await p.waitForTimeout(2500);
    const snap2 = await p.evaluate(() => { const f = window.Astreya.jar.fly, o = window.__pf, st = f.state(); return {g: f.gates(), fly: o.ctx.filter(c => c[1] === 'fly').length, prog: o.prog.fly || 0, tex: o.tex.fly || 0, res: st.resident, drawn: !!st.firstDrawn, prep: window.Astreya.house.readerState().prep.log.map(e => e.stage)}; });
    t(cmpOn && snap2.g.gl === false && snap2.fly >= 1 && snap2.prog >= 1 && snap2.tex <= 8 && snap2.res === 0 && !snap2.drawn, 'тихое окно после вступления: контекст и шейдеры второго движка готовы («компиляция»), ключей в видеопамяти 0 (только технические текстуры-заглушки: ' + snap2.tex + '), кадров не рисует', snap2);
    t(snap2.prep.indexOf('компиляция') >= 0 && snap2.prep.indexOf('графика') < 0 && snap2.g.data, 'порядок подготовки: данные → компиляция; «графика» ещё не включена', snap2.prep);
    const c2 = await pf(p), s2 = await p.evaluate(() => window.Astreya.jar.fly.state());
    t(s2.loaded > 0 && s2.resident === 0, 'данные грузятся без разворачивания: ключей получено ' + s2.loaded + '/' + s2.N + ', в видеопамяти 0, таймера на запуск графики нет', {loaded: s2.loaded, resident: s2.resident, ctx: c2.ctx});
    t(await p.evaluate(() => (window.Astreya.jarNet || {}).fly <= 4), 'предзагрузка: запросов одновременно не больше CFG.preload (mid: 4)', await p.evaluate(() => window.Astreya.jarNet));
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
    t(m2.srcImgs >= m1.srcImgs && m2.srcImgs > m0.srcImgs && m2.decoded <= m2.srcImgs, 'фоном (приоритет 5) остальные листы получают src; раскодировано не больше, чем загружено: ' + m2.decoded + ' / ' + m2.srcImgs, m2);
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
    const bx = await box(p); await scrollTo(p, Math.round(bx.top * 0.5), 900); await wf(p, () => window.Astreya.house.readerState().prep.gl, null, 25000);
    const r = await rs(p);
    t(r.prep.gl, 'телефон: на 50 % пути пролёт подготовлен', r.prep);
    t(p._errs.length === 0, 'телефон: ошибок в консоли нет', p._errs);
    await p._ctx.close();
  }

  {
    /* iPhone (ЭМУЛЯЦИЯ в Chromium: дескриптор iPhone 15 из Playwright — UA, экран 393×852, DPR 3, касания; признаки Safari подменены: нет deviceMemory, видеокарта «Apple GPU», нет requestIdleCallback). Настоящего iPhone и WebKit здесь нет */
    const SAFARI = `Object.defineProperty(navigator, 'deviceMemory', {get: () => undefined}); Object.defineProperty(navigator, 'hardwareConcurrency', {get: () => 6}); Object.defineProperty(navigator, 'platform', {get: () => 'iPhone'});
      for (const G of [WebGL2RenderingContext, WebGLRenderingContext]) { const gp = G.prototype.getParameter; G.prototype.getParameter = function (q) { return q === 0x9246 ? 'Apple GPU' : gp.apply(this, arguments); }; }
      window.requestIdleCallback = undefined; window.cancelIdleCallback = undefined;`;
    const info = p => p.evaluate(() => { const A = window.Astreya, d = A.device, cv = document.querySelector('#arch-story .js-cv'); return {ios: d.ios, pclass: d.pclass, why: d.pwhy, rich: d.rich, mem: d.mem, kind: d.gpuKind, ric: typeof window.requestIdleCallback, dpr: window.devicePixelRatio, px: cv.width * cv.height, w: cv.width, h: cv.height}; });
    const p = await open('diag=1', {device: 'iPhone 15', init: SAFARI}); await heroDrawn(p); await p.waitForTimeout(3500);
    const st = await info(p), g0 = await gates(p), c0 = await pf(p);
    t(st.ios && st.pclass === 'mid' && !st.rich && st.mem === null && st.kind === 'mobile' && st.ric === 'undefined', 'iPhone (эмуляция): iOS распознан, память неизвестна, видеокарта «мобильная», requestIdleCallback нет → класс mid, не «мощный»', st);
    t(st.dpr === 3 && st.px <= 0.9e6 * 1.03 && st.px >= 0.6e6, 'iPhone, DPR 3: канвас героя ' + st.w + '×' + st.h + ' = ' + (st.px / 1e6).toFixed(2) + ' млн пикселей — в бюджете класса (0,9 млн), а не экран × 9 (≈ 3 млн)', st);
    t(g0 && g0.gl === false && !c0.ctx.some(c => c[1] === 'fly') && !c0.prog.fly, 'iPhone: после загрузки второй движок не запущен (ни контекста, ни шейдеров)', {g0});
    const dataOn = await wf(p, () => { const f = window.Astreya.jar.fly; return !!(f && f.gates && f.gates().data); }, null, 60000);
    t(dataOn, 'iPhone: без requestIdleCallback диспетчер всё равно доходит до задач (запасной механизм): данные пролёта предзагружаются без WebGL');
    const c1 = await pf(p);
    t(!c1.ctx.some(c => c[1] === 'fly') && !(c1.tex.fly > 0), 'iPhone: предзагрузка не создаёт контекст и текстуры пролёта', c1);
    const bx = await box(p); await scrollTo(p, Math.round(bx.top * 0.5), 900); await wf(p, () => window.Astreya.house.readerState().prep.gl, null, 25000);
    const r = await rs(p);
    t(r.prep.gl && r.prep.log.some(e => e.stage === 'графика') && !p._errs.length, 'iPhone: на 50 % пути пролёт подготовлен по положению, ошибок нет', {log: r.prep.log.map(e => e.stage + ':' + e.why), errs: p._errs});
    await p._ctx.close();
    for (const [q, name, max, cls] of [['diag=1&tier=low', 'iPhone ?tier=low', 0.76e6, 'low'], ['diag=1&perf=px:600000', 'iPhone ?perf=px:600000', 0.62e6, 'mid'], ['diag=1&lite=1', 'iPhone после сбоя (?lite=1)', 0.72e6, 'low']]) {
      const pp = await open(q, {device: 'iPhone 15', init: SAFARI}); await heroDrawn(pp);
      const s2 = await info(pp);
      t(s2.pclass === cls && s2.px <= max * 1.03, name + ': класс ' + cls + ', канвас ' + (s2.px / 1e6).toFixed(2) + ' млн пикселей ≤ ' + (max / 1e6).toFixed(2), s2);
      await pp._ctx.close();
    }
  }

  {
    /* ===== третий проход: измерительная адаптация класса, память класса, частота экрана ===== */
    const RTX = `for (const G of [WebGL2RenderingContext, WebGLRenderingContext]) { const gp = G.prototype.getParameter; G.prototype.getParameter = function (q) { return q === 0x9246 ? 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)' : gp.apply(this, arguments); }; }
      Object.defineProperty(navigator, 'hardwareConcurrency', {get: () => 12}); Object.defineProperty(navigator, 'deviceMemory', {get: () => 8});`;
    const ctx = await b.newContext({viewport: {width: 1280, height: 720}, locale: 'ru-RU', ignoreHTTPSErrors: true});
    await ctx.addInitScript(INIT); await ctx.addInitScript(RTX);
    const mk = async q => { const pg = await ctx.newPage(); pg._errs = []; pg.on('pageerror', e => pg._errs.push(String(e.message).slice(0, 160))); await pg.route(/^https:\/\/fonts\./, r => r.abort()); await pg.route('**/api/assistant/status', r => r.fulfill({status: 200, contentType: 'application/json', body: '{"ai":false}'})); await pg.goto(srv.url + '/index.html?' + q, {waitUntil: 'commit'}); return pg; };
    const ti = pg => pg.evaluate(() => ({tier: window.Astreya.tier, forced: window.Astreya.device.forced, why: window.Astreya.device.why.join(' '), mem: (() => { try { return JSON.parse(localStorage.getItem('astreya-tier')); } catch (e) { return null; } })(), dem: window.Astreya.device.demoted || []}));
    // 1) медленная сцена (программный GL при подменённой RTX): первые секунды дают p95 кадра больше порога — класс high → mid без перезагрузки
    let pg = await mk('diag=1&tierreset=1'); await heroDrawn(pg);
    const t0 = await ti(pg);
    t(t0.tier === 'high' && !t0.forced, 'адаптация: видеокарта RTX (подмена), 12 потоков, 8 ГБ — автоматически high', t0);
    const dem = await wf(pg, () => window.Astreya.tier !== 'high', null, 40000);
    const t1 = await ti(pg);
    t(dem && t1.tier === 'mid' && t1.dem.length === 1 && /первые секунды/.test(t1.dem[0]), 'адаптация: по p95 кадров первых секунд класс понижен high → mid (без перезагрузки, одна ступень)', t1);
    t(t1.mem && t1.mem.t === 'mid', 'адаптация: результат записан в localStorage (astreya-tier) для повторного открытия', t1.mem);
    t(!pg._errs.length, 'адаптация: ошибок в консоли нет', pg._errs);
    await pg.close();
    // 2) повторное открытие в том же профиле браузера: сразу mid («память»); принудительный ?tier=high память не читает и не пишет
    pg = await mk('diag=1'); await wf(pg, () => window.Astreya && window.Astreya.device, null, 30000);
    const t2 = await ti(pg);
    t(t2.tier === 'mid' && /память: mid/.test(t2.why), 'повторное открытие: класс mid берётся из памяти сразу (причина «память: mid»)', t2);
    await pg.close();
    pg = await mk('diag=1&tier=high'); await heroDrawn(pg); await pg.waitForTimeout(8000);
    const t3 = await ti(pg);
    t(t3.tier === 'high' && t3.forced && !t3.dem.length && t3.mem && t3.mem.t === 'mid', 'принудительный ?tier=high: память не читается, класс не понижается за 8 с медленных кадров, память не затёрта', t3);
    await pg.close();
    pg = await mk('diag=1&tierreset=1'); await wf(pg, () => window.Astreya && window.Astreya.device, null, 30000);
    const t4 = await pg.evaluate(() => ({tier: window.Astreya.tier, mem: localStorage.getItem('astreya-tier')}));
    t(t4.tier === 'high' && t4.mem === null, '?tierreset=1 стирает память класса', t4);
    await pg.close();
    // 3) частота экрана: из памяти; бюджет регулятора от неё
    await ctx.addInitScript(() => { try { localStorage.setItem('astreya-disp', JSON.stringify({ms: 33.1, at: Date.now()})); } catch (e) {} });
    pg = await mk('diag=1&tier=mid'); await wf(pg, () => window.Astreya && window.Astreya.dispBudget, null, 30000);
    const d1 = await pg.evaluate(() => { const A = window.Astreya, o = {known: A.dispKnown, slow: A.dispSlow, ms: A.dispMs, b: A.dispBudget()}; A.dispKnown = true; A.dispSlow = false; o.bFast = A.dispBudget(); A.dispKnown = false; A.dispGuess = true; o.bGuess = A.dispBudget(); return o; });
    t(d1.known && d1.slow && d1.b >= 33 && d1.bFast === 16.67 && d1.bGuess === 33.3, 'частота экрана: из памяти (экран ≈ 30 Гц) цель регулятора ≈ 33 мс, у быстрого экрана 16,7 мс, у «ровных 33 мс» до замера — 33 мс', d1);
    const q1 = await pg.evaluate(() => ({ok: typeof window.Astreya.perf.quiet === 'function', scr: window.Astreya.perf.scrolling()}));
    t(q1.ok && q1.scr === false, 'диспетчер: quiet() / scrolling() доступны для замера частоты экрана', q1);
    await pg.close(); await ctx.close();
  }

  {
    /* ===== третий проход: замер частоты экрана (экран ≈ 30 Гц и быстрый) и «герой не виден — не рисует» ===== */
    for (const [ms, slow] of [[33.3, true], [16.7, false]]) {
      const ctx = await b.newContext({viewport: {width: 1280, height: 720}, locale: 'ru-RU', ignoreHTTPSErrors: true});
      await ctx.addInitScript(INIT);
      await ctx.addInitScript('(() => { window.requestAnimationFrame = cb => setTimeout(() => cb(performance.now()), ' + ms + '); })();');          // экран с интервалом кадра ms (подмена requestAnimationFrame)
      const pg = await ctx.newPage(); pg._errs = []; pg.on('pageerror', e => pg._errs.push(String(e.message).slice(0, 160)));
      await pg.route(/^https:\/\/fonts\./, r => r.abort()); await pg.route('**/api/assistant/status', r => r.fulfill({status: 200, contentType: 'application/json', body: '{"ai":false}'}));
      await pg.goto(srv.url + '/index.html?tier=mid&diag=1&disp=0', {waitUntil: 'commit'});
      await wf(pg, () => window.Astreya && window.Astreya.perf, null, 60000);
      await pg.evaluate(() => { window.Astreya.perf.quiet = () => true; });          // «тишина» подтверждаем сами: в программном GL страница никогда не бывает тихой
      const ok = await wf(pg, () => window.Astreya.dispKnown, null, 60000);
      const r = await pg.evaluate(() => ({known: window.Astreya.dispKnown, slow: window.Astreya.dispSlow, ms: window.Astreya.dispMs, b: window.Astreya.dispBudget(), mem: localStorage.getItem('astreya-disp')}));
      t(ok && r.slow === slow && (slow ? r.ms >= 28 && r.b >= 33 && !!r.mem : r.ms < 24 && r.b === 16.67), 'частота экрана: подмена интервала кадра ' + ms + ' мс → ' + (slow ? 'экран ≈ 30 Гц (цель регулятора ≈ 33 мс, результат записан)' : 'быстрый экран (цель 16,7 мс)'), r);
      await ctx.close();
    }
    const ctx2 = await b.newContext({viewport: {width: 1280, height: 720}, locale: 'ru-RU', ignoreHTTPSErrors: true});
    await ctx2.addInitScript(INIT);
    const pg = await ctx2.newPage(); pg._errs = []; pg.on('pageerror', e => pg._errs.push(String(e.message).slice(0, 160)));
    await pg.route(/^https:\/\/fonts\./, r => r.abort()); await pg.route('**/api/assistant/status', r => r.fulfill({status: 200, contentType: 'application/json', body: '{"ai":false}'}));
    await pg.goto(srv.url + '/index.html?tier=mid&diag=1', {waitUntil: 'commit'}); await heroDrawn(pg);
    const bx = await box(pg);
    const g0 = await pg.evaluate(() => window.Astreya.heroGone === true);
    await pg.evaluate(y => window.scrollTo({top: y, behavior: 'instant'}), bx.top + Math.round(bx.tot * 0.35));
    await wf(pg, () => window.Astreya.flyDrawn === true, null, 40000);
    for (let i = 0; i < 4; i++) { await pg.waitForTimeout(500); await pg.evaluate(() => window.scrollBy(0, 2)); }          // живой пользователь не стоит неподвижно: события прокрутки доводят затухание героя
    const gone = await wf(pg, () => window.Astreya.heroGone === true, null, 30000);
    await pg.evaluate(() => window.Astreya.house.hall());
    const back = await wf(pg, () => window.Astreya.heroGone === false && window.Astreya.jar.arch.ready(), null, 40000);
    t(!g0 && gone && back && !pg._errs.length, 'герой не виден (журнал закрыл сцену) — его движок не рисует и не льёт текстуры (heroGone); вернулись к залу — герой снова готов, ошибок нет', {g0, gone, back, errs: pg._errs});
    await ctx2.close();
  }

  await b.close(); srv.close();
  console.log('\n' + (bad.length ? 'ПРОВАЛОВ: ' + bad.length + '\n  - ' + bad.join('\n  - ') : 'Всё в порядке') + '\nПроверок пройдено: ' + ok);
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
