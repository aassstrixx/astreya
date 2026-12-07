#!/usr/bin/env node
/* Проверка страницы «Новости» (интерактивная газета на каменном столе) и страниц статей в браузере: нужны Playwright и Chromium (без них проверка пропускается).
   Газета: вход (камера опускается от прокрутки, прокрутка не блокируется, «Открыть газету»), содержание из data/news.json (все материалы, тексты, ссылки, «до 15%»),
   листание кнопками / клавишами / точками / перетаскиванием (мышь, касание), «живой» лист (изгиб, тень на нижнем листе, пружина без выхода за 0…1), отлип уголка,
   ход листов от прокрутки, как у журнала на главной (обложка и каждый лист поворачиваются вслед за прокруткой, посередине разворота страница стоит; колесо — один разворот за жест, у краёв — обычная прокрутка;
   доворот после остановки посередине; выход — растворение сцены; клавиши PageUp/PageDown/Home/End; #newspaper/N; inert у невидимых страниц; снятие слушателей при переходе без перезагрузки),
   фильтры, оглавление, ссылки вида #s3 / #a-n4 / #read-n4 / ?cat=, статья поверх газеты и возврат на тот же разворот, подписка (форма уходит), Стелла (asst-chip / asst-open),
   телефон 390 (одна страница, свайп, без горизонтальной прокрутки), «меньше движения» (кроссфейд, без пружины), без JS (архив списком), страницы статей (бумага на камне, действия те же).
   Запуск: node tools/check-news.js (после node tools/build.js). Код возврата ≠ 0 при ошибках. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
let pw; for (const p of ['playwright', '/opt/node22/lib/node_modules/playwright']) { try { pw = require(p); break; } catch (e) {} }
if (!pw) { console.log('Playwright не найден — проверка пропущена.'); process.exit(0); }
const ROOT = path.join(__dirname, '..'), CHROME = process.env.CHROMIUM || ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find(p => fs.existsSync(p));
const MIME = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml'};
const NEWS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/news.json'), 'utf8')).items, SITE = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/site.json'), 'utf8'));
const CATS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/news.json'), 'utf8')).categories;
const MAXPCT = Math.max(...SITE.discounts.map(d => d.pct));
let FC = null; try { FC = require('./fixed-clock.js'); } catch (e) {}
let ok = 0, bad = [];
const t = (cond, name, info) => { if (cond) ok++; else bad.push(name + (info !== undefined ? ' — ' + JSON.stringify(info) : '')); };
const norm = s => String(s || '').replace(/[\s  ]+/g, ' ').trim();

(async () => {
  const srv = http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end('нет'); return; } r.writeHead(200, {'content-type': MIME[path.extname(f)] || 'application/octet-stream'}); r.end(d); }); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const b = await pw.chromium.launch(Object.assign({args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader']}, CHROME ? {executablePath: CHROME} : {}));
  const leads = [];
  const open = async (url, w, h, o = {}) => {
    const ctx = await b.newContext(Object.assign({viewport: {width: w, height: h}, locale: 'ru-RU'}, o.ctx || {})); await ctx.route(/^https:\/\/fonts\./, r => r.abort());
    if (FC) await FC.install(ctx);
    await ctx.addInitScript(() => { try { localStorage.setItem('astreya:consent', JSON.stringify({v: 1, a: false, t: Date.now()})); sessionStorage.setItem('astreya:splash', '1'); } catch (e) {} });
    const p = await ctx.newPage(), errs = []; p.setDefaultTimeout(9000); p.on('pageerror', e => errs.push(String(e.message || e).slice(0, 200))); p.on('console', m => { if (m.type() === 'error' && !/fonts\.|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 200)); });
    await p.route('**/api/assistant/status', r => r.fulfill({status: 200, contentType: 'application/json', body: '{"ai":false}'}));
    await p.route('**/api/lead', r => { try { leads.push(JSON.parse(r.request().postData() || '{}')); } catch (e) {} r.fulfill({status: 200, contentType: 'application/json', body: '{"ok":true}'}); });
    await p.goto(base + '/' + url); await p.waitForSelector('html.ready', {timeout: 20000}).catch(() => {}); await p.waitForTimeout(1500); p._errs = errs; return p;
  };
  const st = p => p.evaluate(() => window.Astreya && window.Astreya.news ? window.Astreya.news.state() : null);
  const settle = async p => { await p.waitForTimeout(60); await p.waitForFunction(() => !window.Astreya.news.state().moving, null, {timeout: 6000}).catch(() => {}); await p.waitForTimeout(120); };
  const noOverflow = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  const toOpen = async p => { await p.evaluate(() => document.querySelector('[data-np-skip]').click()); await p.waitForFunction(() => { const s = window.Astreya.news.state(); return s.p >= .999 && s.cur >= 1; }, null, {timeout: 9000}).catch(() => {}); await settle(p); };
  const scrollP = (p, k) => p.evaluate(k => { const r = document.querySelector('[data-np-stage]').getBoundingClientRect(), root = document.querySelector('[data-np]'), cs = getComputedStyle(root);
    window.scrollTo({top: Math.round(r.top + pageYOffset - (parseFloat(cs.getPropertyValue('--np-hh')) || 84) + (parseFloat(cs.getPropertyValue('--np-intro')) || 1) * k), behavior: 'instant'}); }, k);
  const geom = p => p.evaluate(() => { const k = document.querySelector('[data-np-book]').getBoundingClientRect(), s = window.Astreya.news.state(); return {l: k.left, t: k.top, w: k.width, h: k.height, pw: s.pw}; });
  const drag = async (p, from, to, steps = 8, hold = false) => { await p.mouse.move(from[0], from[1]); await p.mouse.down(); await p.mouse.move(from[0] + (to[0] > from[0] ? 12 : -12), from[1]); await p.mouse.move(to[0], to[1], {steps}); if (!hold) await p.mouse.up(); };
  const swipe = (p, dx) => p.evaluate(dx => { const bk = document.querySelector('[data-np-book]'), r = bk.getBoundingClientRect(), y = r.top + r.height * .45, x0 = r.left + r.width * (dx < 0 ? .8 : .2);
    const ev = (ty, x, tg) => tg.dispatchEvent(new PointerEvent(ty, {pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0, buttons: 1}));
    ev('pointerdown', x0, bk); for (let i = 1; i <= 8; i++) ev('pointermove', x0 + dx * i / 8, window); ev('pointerup', x0 + dx, window); }, dx);

  /* ================= ДЕСКТОП 1440 ================= */
  let p = await open('news.html', 1440, 900);
  t(await p.evaluate(() => document.body.dataset.page === 'news' && !!document.querySelector('.np[data-np]') && document.querySelectorAll('h1').length === 1), 'новости: страница v2 (.np), один заголовок первого уровня');
  const data = await p.evaluate(() => JSON.parse(document.getElementById('np-data').textContent));
  t(Object.keys(data.arts).length === NEWS.length && NEWS.every(n => data.arts[n.id] && data.arts[n.id].title === n.title && data.arts[n.id].date === n.date), 'газета: все ' + NEWS.length + ' материалов из data/news.json (названия, даты)');
  t(NEWS.every(n => data.arts[n.id].body.length === n.body.length && n.body.every((x, i) => /\{\{/.test(x) ? data.arts[n.id].body[i].includes(MAXPCT + '%') : data.arts[n.id].body[i] === x)), 'газета: тексты материалов — как в данных (все абзацы; пороги скидки подставлены из site.json)');
  t(await p.evaluate(ids => ids.every(id => document.querySelector('[data-np-pages] .np-art[data-id="' + id + '"]') || document.querySelector('.np-toc [data-np-open="' + id + '"]')), NEWS.map(n => n.id)), 'газета: каждый материал есть в разметке газеты или в оглавлении');
  t(await p.evaluate(m => { const a = document.querySelector('.np-fig-pct'), c = document.querySelector('.np-poster a[href*="partners.html#calc"]'), s = [...document.querySelectorAll('.np-poster a')].some(x => /partners\.html/.test(x.getAttribute('href')) && /партн/i.test(x.textContent));
    return !!a && new RegExp('до ' + m).test(a.getAttribute('aria-label')) && a.textContent.replace(/\D/g, '') === String(m) && !!c && s; }, MAXPCT), 'акция: «до ' + MAXPCT + '%» из данных, ссылки на partners.html#calc и «Стать партнёром»');
  t(await p.evaluate(() => !document.querySelector('.np [data-act="asst-chip"], .np [data-act="asst-open"], .np-hint, .np-stella, .np-ov-st') && !document.querySelector('.np [id*="chat"], .np iframe')), 'Стелла убрана из газеты (по просьбе владельца): ни подсказки внизу, ни блоков на страницах; общий помощник сайта остаётся отдельно');
  /* вход */
  let s = await st(p);
  t(s && s.mode === 'spread' && s.p === 0 && s.cur === 0, 'вход: сверху камера высоко, газета закрыта (обложка)', s);
  t(await p.evaluate(() => { const c = document.querySelector('[data-np-cam]'); return c.classList.contains('is-moving') && /54/.test(c.style.getPropertyValue('--rx')) && getComputedStyle(document.querySelector('[data-np-skip]')).display !== 'none'; }), 'вход: наклон камеры 54° и кнопка «Открыть газету»');
  t(await p.evaluate(() => { const r = document.querySelector('.np-pg[data-pg="0"]').getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width * .5, r.top + r.height * .45); return !!e && !!e.closest('.np-pg[data-pg="0"]'); }), 'обложка лежит сверху стопки (порядок листов)');
  const y0 = await p.evaluate(() => pageYOffset); await p.mouse.move(700, 500); await p.mouse.wheel(0, 260); await p.waitForFunction(y => pageYOffset > y + 100, y0, {timeout: 3000}).catch(() => {}); await p.waitForTimeout(150);
  const s1 = await st(p), y1 = await p.evaluate(() => pageYOffset);
  t(y1 > y0 + 100 && s1.p > 0.05 && s1.p < .9, 'вход: прокрутка колесом не блокируется, камера опускается (p растёт)', {y0, y1, p: s1.p});
  const frames = []; for (const k of [.1, .3, .5, .7, .9]) { await scrollP(p, k); await p.waitForFunction(k => Math.abs(window.Astreya.news.state().p - k) < .06, k, {timeout: 6000}).catch(() => {}); await p.waitForTimeout(260); frames.push(await p.evaluate(() => { const c = document.querySelector('[data-np-cam]'); return parseFloat(c.style.getPropertyValue('--rx') || '0'); })); }
  t(frames.every((v, i) => i === 0 || v < frames[i - 1]) && frames[0] > 35 && frames[4] < 12, 'вход: угол камеры плавно уменьшается по фазам входа', frames);
  await scrollP(p, 0); await p.waitForTimeout(600);
  await toOpen(p); s = await st(p);
  t(s.p >= .999 && s.cur === 1 && await p.evaluate(() => document.querySelector('[data-np]').classList.contains('is-open') && document.querySelector('[data-np-cam]').classList.contains('is-flat')), '«Открыть газету»: камера над газетой, обложка откинулась — разворот 2–3', s);
  t(await p.evaluate(() => { const bk = document.querySelector('[data-np-book]').getBoundingClientRect(), e = document.elementFromPoint(bk.left + bk.width * .75, bk.top + bk.height * .5); return !!e && !!e.closest('.np-pg[data-pg="2"]'); }), 'разворот 2–3: сверху нужные страницы (стопка не перепутана)');
  /* листание */
  await p.click('[data-np-step="1"]'); await settle(p); s = await st(p);
  t(s.cur === 2 && /4–5/.test(await p.textContent('[data-np-pgtxt]')), 'листание: «Далее» → разворот 4–5, индикатор обновился', s);
  await p.click('[data-np-step="-1"]'); await settle(p); t((await st(p)).cur === 1, 'листание: «Назад» возвращает разворот');
  await p.keyboard.press('ArrowRight'); await settle(p); const k1 = (await st(p)).cur; await p.keyboard.press('ArrowRight'); await settle(p); const k2 = (await st(p)).cur; await p.keyboard.press('ArrowLeft'); await settle(p);
  t(k1 === 2 && k2 === 3 && (await st(p)).cur === 2, 'листание: клавиши ← →', {k1, k2});
  await p.click('[data-np-dot="5"]'); await settle(p); s = await st(p);
  t(s.cur === 5 && s.f.slice(0, 5).every(x => x === 1) && s.f[5] === 0, 'листание: точки страниц — несколько листов подряд «веером», состояние точное', s);
  await p.click('[data-np-dot="1"]'); await settle(p);
  /* «живой» лист: перетаскивание */
  let g = await geom(p), sx = g.l + g.w / 2, yy = g.t + g.h * .55, x0 = sx + .85 * g.pw;
  await drag(p, [x0, yy], [sx + .85 * g.pw * Math.cos(Math.PI * .3), yy], 6, true); await p.waitForTimeout(250);
  const live = await p.evaluate(() => { const L = [...document.querySelectorAll('.np-leaf')].find(l => l.classList.contains('is-bend')); if (!L) return null;
    const m = /rotateY\(([-\d.]+)deg\)/.exec(L.style.transform), sh = [...document.querySelectorAll('.np-shade')].map(e => +getComputedStyle(e).opacity), segs = L.querySelectorAll('.np-st').length;
    const rel = [...L.querySelectorAll('.np-st')].slice(1).map(e => (/rotateY\(([-\d.]+)deg\)/.exec(e.style.transform) || [0, 0])[1]).map(Number);
    return {ang: m && +m[1], shade: Math.max(...sh), segs, bent: rel.some(x => Math.abs(x) > .3), z: /translateZ/.test(L.style.transform)}; });
  t(live && live.ang < -40 && live.ang > -70 && live.segs >= 8 && live.bent && live.shade > .1 && live.z, 'лист в руке: поворот ≈ 54°, изгиб из полос, тень на нижнем листе, смещение по Z', live);
  await p.mouse.up(); await settle(p); s = await st(p);
  t(s.cur === 1 && s.f[1] === 0, 'короткое «надкусывание» листа: отпустили — лист вернулся на место', s);
  await drag(p, [x0, yy], [sx - .6 * g.pw, yy], 8); await settle(p); s = await st(p);
  t(s.cur === 2 && s.f[1] === 1 && s.f[2] === 0, 'перетаскивание за корешок: страница перевернулась, стопки точные', s);
  await drag(p, [sx - .85 * g.pw, yy], [sx + .6 * g.pw, yy], 8); await settle(p); t((await st(p)).cur === 1, 'перетаскивание назад: страница вернулась');
  await p.evaluate(() => { window.__fmax = 0; window.__fmin = 0; const l = () => { const f = window.Astreya.news.state().f; f.forEach(x => { window.__fmax = Math.max(window.__fmax, x); window.__fmin = Math.min(window.__fmin, x); }); if (!window.__fdone) requestAnimationFrame(l); }; requestAnimationFrame(l); });
  await p.click('[data-np-step="1"]'); await settle(p); await p.click('[data-np-step="-1"]'); await settle(p);
  const fm = await p.evaluate(() => { window.__fdone = 1; return [window.__fmin, window.__fmax]; });
  t(fm[0] >= -1e-6 && fm[1] <= 1 + 1e-6, 'физика: лист не проходит сквозь стопку (угол остаётся в пределах 0…180°)', fm);
  /* отлип уголка */
  await p.mouse.move(g.l + g.w - 16, g.t + g.h - 30, {steps: 4}); await p.waitForTimeout(700);
  t(await p.evaluate(() => document.querySelectorAll('.np-leaf.is-bend').length >= 1 && document.querySelector('[data-np]').classList.contains('is-grab')), 'уголок: при наведении кромка листа отлипает, курсор «берёт»');
  await p.mouse.move(g.l + g.w * .5, g.t + 5); await p.waitForTimeout(700); await settle(p);
  t(await p.evaluate(() => document.querySelectorAll('.np-leaf.is-bend').length === 0), 'уголок: увели курсор — лист лёг обратно (без полос, текст резкий)');
  /* фильтры */
  const cnt = c => NEWS.filter(n => c === 'all' || n.category === c).length;
  for (const c of CATS.map(x => x.id)) {
    await p.click('.np-hud-top [data-np-cat="' + c + '"]'); await p.waitForTimeout(500);
    const r = await p.evaluate(c => ({on: document.querySelector('[data-np-cat="' + c + '"]').getAttribute('aria-pressed'), status: !document.querySelector('[data-np-status]').hidden, ai: [...document.querySelectorAll('.np-ai')].filter(e => e.offsetParent).length, dim: document.querySelectorAll('.np-pg .np-art:not([data-cat="' + c + '"])').length > 0}), c);
    t(r.on === 'true' && r.status && r.ai === cnt(c), 'фильтр «' + c + '»: кнопка нажата, статус, в архиве ' + cnt(c) + ' материал(ов)', r);
  }
  await p.click('.np-hud-top [data-np-cat="sale"]'); await settle(p); s = await st(p);
  t(Math.ceil(s.cur) >= 1 && data.arts.n1.sp === s.cur, 'фильтр «Акции»: газета сама открыла разворот с акцией', {cur: s.cur, sp: data.arts.n1.sp});
  await p.click('.np-hud-top [data-np-cat="all"]'); await p.waitForTimeout(300);
  t(await p.evaluate(() => [...document.querySelectorAll('.np-ai')].filter(e => e.offsetParent).length === 9 && document.querySelector('[data-np-status]').hidden), 'фильтр «Все»: сброс');
  /* оглавление */
  await p.evaluate(() => document.querySelector('.np-tocbtn').click()); await p.waitForTimeout(300);
  t(await p.evaluate(() => !document.querySelector('[data-np-toc]').hidden && document.querySelector('.np-tocbtn').getAttribute('aria-expanded') === 'true' && document.querySelectorAll('[data-np-toc] li').length === 9), 'оглавление: открывается, 9 материалов');
  await p.click('[data-np-toc] [data-np-jump="n4"]'); await settle(p); s = await st(p);
  t(s.cur === data.arts.n4.sp && await p.evaluate(() => document.querySelector('[data-np-toc]').hidden), 'оглавление: пункт открывает нужный разворот (n4) и закрывается', s);
  await p.evaluate(() => document.querySelector('.np-tocbtn').click()); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  t(await p.evaluate(() => document.querySelector('[data-np-toc]').hidden), 'оглавление: Esc закрывает');
  /* статья поверх газеты */
  const cur0 = (await st(p)).cur; await p.evaluate(() => document.querySelector('.np-pg:not([hidden]) [data-np-open="n4"]') && 0);
  await p.evaluate(() => window.Astreya.news.openArticle('n4')); await p.waitForTimeout(700);
  const ov = await p.evaluate(() => { const o = document.querySelector('[data-np-ov]'), d = o.querySelector('[role="dialog"]'); return {vis: !o.hidden, h: (o.querySelector('h2') || {}).textContent, paras: o.querySelectorAll('.np-ov-body p').length, modal: d && d.getAttribute('aria-modal'), hash: location.hash, cta: !!o.querySelector('.np-ov-act .np-btn'), page: !!o.querySelector('a[href*="news/"]')}; });
  t(ov.vis && ov.h === data.arts.n4.title && ov.paras === data.arts.n4.body.length && ov.modal === 'true' && ov.hash === '#read-n4' && ov.cta && ov.page, 'статья поверх газеты: окно, заголовок и все абзацы из данных, #read-n4, действие и «Отдельной страницей»', ov);
  await p.keyboard.press('Escape'); await p.waitForTimeout(600);
  t(await p.evaluate(() => document.querySelector('[data-np-ov]').hidden) && (await st(p)).cur === cur0, 'статья: Esc — возврат на тот же разворот', {cur0, now: (await st(p)).cur});
  await p.evaluate(() => window.Astreya.news.go(5, {instant: true})); await settle(p);
  await p.evaluate(() => window.Astreya.news.openArticle('n9')); await p.waitForTimeout(600); await p.evaluate(() => document.querySelector('[data-np-ov] [data-np-back]').click()); await p.waitForTimeout(600); await settle(p);
  t(await p.evaluate(() => document.querySelector('[data-np-ov]').hidden) && (await st(p)).cur === data.arts.n9.sp, 'статья: «К газете» показывает разворот, где она напечатана', {cur: (await st(p)).cur, sp: data.arts.n9.sp});
  /* все материалы: действия окна = действия страницы статьи */
  const cmp = await p.evaluate(async arts => { const out = []; for (const id of Object.keys(arts)) { const a = arts[id], html = await (await fetch(a.url)).text(), d = new DOMParser().parseFromString(html, 'text/html'), b = d.querySelector('.na-cta a.btn-fill'), u = x => x && new URL(x, new URL(a.url, location.href)).href;
      out.push({id, same: a.cta ? !!b && new URL(a.cta.href, location.href).href === u(b.getAttribute('href')) : !b, h1: (d.querySelector('h1') || {}).textContent === a.title, sheet: !!d.querySelector('.na-sheet'), band: !!d.querySelector('.cta-band')}); } return out; }, data.arts);
  t(cmp.length === 9 && cmp.every(x => x.same && x.h1 && x.sheet && x.band), 'статьи: 9 отдельных страниц (бумага .na-sheet, прежний заголовок и призыв), главное действие = действию в газете', cmp.filter(x => !(x.same && x.h1 && x.sheet && x.band)));
  /* подписка */
  await p.evaluate(() => window.Astreya.news.go(5, {instant: true})); await settle(p);
  await p.fill('.np-coupon [name=email]', 'news-test@example.com'); await p.check('.np-coupon [name=agree]'); await p.click('.np-coupon button[type=submit]'); await p.waitForTimeout(900);
  t(leads.some(l => /news-test@example\.com/.test(JSON.stringify(l))) && await p.evaluate(() => !!document.querySelector('.np-coupon .ok')), 'подписка: форма уходит (запрос на /api/lead), на купоне — подтверждение', leads.slice(-1));
  /* Стелла убрана из газеты; шапка прозрачная над столом */
  await p.evaluate(() => window.Astreya.news.go(1, {instant: true})); await settle(p);
  t(await p.evaluate(() => !document.querySelector('.np-poster [data-act="asst-chip"]') && !document.querySelector('.np-hint')), 'Стелла: на странице акции нет блока «Спросите Стеллу», внизу нет подсказки');
  t(await p.evaluate(() => { const h = document.querySelector('.hdr'), cs = getComputedStyle(h); return cs.backgroundColor === 'rgba(0, 0, 0, 0)' || cs.backgroundColor === 'transparent'; }), 'шапка над столом прозрачная (белой полосы нет)');
  t(await noOverflow(p), 'новости 1440: нет горизонтальной прокрутки');
  t(p._errs.length === 0, 'новости 1440: нет ошибок консоли', p._errs); await p.context().close();

  /* ----- ссылки на разворот ----- */
  for (const [url, want, name] of [['news.html#s3', s => s.cur === 3 && s.p >= .999, '#s3'], ['news.html#a-n4', s => s.cur === 3, '#a-n4'], ['news.html#a-n3', s => s.cur === 2, '#a-n3'], ['news.html#s6', s => s.cur === 6, '#s6 (оборот)']]) {
    p = await open(url, 1440, 900); await settle(p); s = await st(p); t(want(s), 'адрес ' + name + ': открывает нужный разворот', s); await p.context().close();
  }
  p = await open('news.html#read-n3', 1440, 900); await p.waitForTimeout(600);
  t(await p.evaluate(() => !document.querySelector('[data-np-ov]').hidden && /EVA/.test(document.querySelector('[data-np-ov] h2').textContent)) && (await st(p)).cur === data.arts.n3.sp, 'адрес #read-n3: статья открыта поверх своего разворота', await st(p)); await p.context().close();
  p = await open('news.html?cat=edu', 1440, 900); await settle(p); s = await st(p);
  t(s.filter === 'edu' && await p.evaluate(() => [...document.querySelectorAll('.np-ai')].filter(e => e.offsetParent).length === 2), 'адрес ?cat=edu: фильтр включён, в архиве 2 материала', s); await p.context().close();

  /* ================= ХОД ЛИСТОВ ОТ ПРОКРУТКИ — КАК У ЖУРНАЛА (js/house.js) ================= */
  p = await open('news.html', 1440, 900); await p.evaluate(() => { window.__NP_SNAP = false; });             // без доворота: проверяем точные промежуточные положения
  /* фон вместо дымки: стена и пол — настоящие <img> (первый кадр без lazy и с fetchpriority), молочной подложки нет, сцена не прозрачна к цвету «молока» */
  const bg = await p.evaluate(() => { const w = document.querySelector('.np-wall'), f = document.querySelector('.np-floor'), v = getComputedStyle(document.querySelector('.np-sticky'), '::before').content; return {wall: !!w && w.getAttribute('fetchpriority') === 'high' && !w.hasAttribute('loading') && w.complete && w.naturalWidth >= 2400 && /wall\.webp/.test(w.currentSrc) && !!w.closest('.np-cam-bg'), floor: !!f && f.getAttribute('fetchpriority') === 'high' && !f.hasAttribute('loading') && f.complete && f.naturalWidth >= 2400, veil: v, cams: document.querySelectorAll('.np-cam-bg, [data-np-cam]').length}; });
  t(bg.wall && bg.floor && (bg.veil === 'none' || bg.veil === 'normal') && bg.cams === 2, 'фон: стена (wall.webp ≥ 2400 px) и пол — <img> без lazy и с fetchpriority=high, молочной подложки (::before) нет, у стены своя камера-двойник', bg);
  t(await p.evaluate(() => { const a = document.querySelector('[data-np-cam]').style.cssText, cs = [...document.querySelectorAll('[data-np-cams]')]; return cs.length === 5 && cs.every(c => c.style.cssText === a) && /--rx/.test(a) && !!document.querySelector('[data-np-cambg]'); }), 'фон: камеры-двойники (пол, стена и постамент, ваза с книгами, колонна, стекло) получают те же наклон и сдвиг, что камера газеты (шва между стеной и полом нет при любом положении прокрутки)');
  const cs0 = await p.evaluate(() => { const n = window.Astreya.news, i = n.state().intro, y = Math.round(n.scrollFor(1) - i + i * .4); window.scrollTo({top: y, behavior: 'instant'}); return y; }); await p.waitForTimeout(400);
  t(await p.evaluate(() => { const a = document.querySelector('[data-np-cam]').style.cssText, cs = [...document.querySelectorAll('[data-np-cams]')]; return cs.every(c => c.style.cssText === a) && /--rx:\s*[1-9]/.test(a); }), 'фон: на полпути камеры все пять камер-двойников стоят под одним углом (--rx, --tz, --ty совпадают)', cs0);
  /* комната — настоящие объёмные предметы (грани в пространстве), а не рисунок на стене; золотой диск — круглое тело с толщиной в обоих режимах (np-lo и полном) */
  const rm = await p.evaluate(() => { const g = document.querySelector('[data-np-cambg] .np-wg'), fs = g ? [...g.querySelectorAll('.nr-f')] : []; return {n: fs.length, mx: fs.every(e => /^matrix3d\(/.test(e.style.transform)), parts: ['.nr-ps', '.nr-pw', '.nr-pt', '.nr-lf', '.nr-st'].every(q => !!g.querySelector(q)) && !!document.querySelector('.np-cam-sc .nr-sc'), zs: new Set(fs.map(e => e.style.transform.split(',')[14])).size, tex: ['.nr-ps', '.nr-pw', '.nr-pt', '.nr-lf', '.nr-st'].every(q => /assets\/news\//.test(getComputedStyle(g.querySelector(q)).backgroundImage))}; });
  t(rm.n >= 80 && rm.mx && rm.parts && rm.tex && rm.zs > 20, 'комната: постамент (3 грани), кадры вазы/шара/книг, ветка со стеблями и листьями — ' + rm.n + ' плоскостей в пространстве (matrix3d), на разной глубине; текстуры — рендер Blender', rm);
  /* растение — одно тело: у каждого листа основание черешка лежит на стебле, стебли выходят из горловины вазы, всё в одной группе с вазой (листьев «в воздухе» нет); стебель виден (не срезан как обратная грань) */
  const RM = require(path.join(ROOT, 'src/news-room.json')), v3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dt3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], ln3 = a => Math.hypot(a[0], a[1], a[2]);
  const segDist = (pt, st) => { const c0 = [st.p[0] + st.a[0] / 2, st.p[1] + st.a[1] / 2, st.p[2] + st.a[2] / 2], b = st.b, w = v3(pt, c0), k = Math.max(0, Math.min(1, dt3(w, b) / dt3(b, b))); return ln3(v3(w, [b[0] * k, b[1] * k, b[2] * k])); };
  const orph = RM.leaves.filter(l => Math.min(...RM.stems.map(st => segDist(l.st, st))) > 3 || Math.abs(ln3(v3([l.p[0] + l.a[0] / 2 + l.b[0] * 0, l.p[1] + l.a[1] / 2, l.p[2] + l.a[2] / 2], l.st)) - ln3(l.b) * .22) > 3);
  t(RM.leaves.length >= 40 && orph.length === 0 && RM.stems.length >= 20, 'растение: у каждого из ' + RM.leaves.length + ' листьев черешок (22 % длины листа) начинается на стебле — «висящих» листьев нет; стеблей ' + RM.stems.length, {orph: orph.length});
  const vz = RM.vase.prof[RM.vase.prof.length - 1][1] + RM.shelf.top, st0 = RM.stems.filter((_, i) => i % 4 === 0), far = st0.filter(st => Math.hypot(st.p[0] + st.a[0] / 2 - RM.vase.x, st.p[1] - RM.vase.y) > RM.vase.prof[RM.vase.prof.length - 1][0] || st.p[2] > vz);
  t(st0.length === 5 && far.length === 0, 'растение: 5 стеблей начинаются внутри горловины вазы (ниже её среза, в пределах её радиуса)', {n: st0.length, far: far.length});
  const pl = await p.evaluate(() => { const g = document.querySelector('[data-np-cambg] .np-wg'), st = [...g.querySelectorAll('.nr-st')], lf = [...g.querySelectorAll('.nr-lf')], cs = e => getComputedStyle(e); return {st: st.length, lf: lf.length, bf: st.every(e => cs(e).backfaceVisibility === 'visible') && lf.every(e => cs(e).backfaceVisibility === 'visible'), tex: st.every(e => /bark\.webp/.test(cs(e).backgroundImage)) && lf.every(e => /leaves\.webp/.test(cs(e).backgroundImage)), sameGroup: !!document.querySelector('.np-cam-sc .nr-sc') && g.querySelectorAll('.nr-lf').length > 0, order: [...document.querySelectorAll('[data-np-world] > .np-cam')].map(e => e.className.split(' ').find(c => /^np-cam-/.test(c)) || 'main').join('>')}; });
  t(pl.st >= 20 && pl.lf >= 30 && pl.bf && pl.tex && pl.sameGroup && pl.order === 'np-cam-fl>np-cam-bg>np-cam-sc>np-cam-ped>np-cam-gl>main', 'растение и ваза — в одной группе (одна камера); стебли с корой и листья (атлас с жилками) видны с обеих сторон; порядок камер: пол < стена и вещи < колонна < стекло < газета (постамент стоит на полу и закрывает его)', pl);
  /* кадры вазы/шара/книг: у стартового наклона виден первый кадр, на полпути — два соседних (нижний целиком, верхний с нарастающей непрозрачностью), у лежащей камеры слой скрыт */
  await scrollP(p, 0); await p.waitForFunction(() => window.Astreya.news.state().p < .02, null, {timeout: 6000}).catch(() => {}); await p.waitForTimeout(300);
  const fr0 = await p.evaluate(() => [...document.querySelectorAll('.nr-sc')].map(e => [+e.dataset.rx, +getComputedStyle(e).opacity]));
  t(fr0.length >= 4 && fr0[0][0] === 54 && fr0[0][1] === 1 && fr0.slice(1).every(x => x[1] === 0) && fr0.every((x, i) => i === 0 || x[0] < fr0[i - 1][0]), 'кадры вазы, шара и книг: ' + fr0.length + ' углов от rx 54°; на старте виден только первый', fr0);
  await scrollP(p, .3); await p.waitForFunction(() => Math.abs(window.Astreya.news.state().p - .3) < .06, null, {timeout: 6000}).catch(() => {}); await p.waitForTimeout(300);
  const fr1 = await p.evaluate(() => { const rx = parseFloat(document.querySelector('[data-np-cam]').style.getPropertyValue('--rx')), o = [...document.querySelectorAll('.nr-sc')].map(e => [+e.dataset.rx, +getComputedStyle(e).opacity]); return {rx, o}; });
  const full = fr1.o.filter(x => x[1] === 1), part = fr1.o.filter(x => x[1] > 0 && x[1] < 1), hi = fr1.o.filter(x => x[1] > 0);
  t(hi.length <= 2 && full.length >= 1 && (part.length === 0 || (part.length === 1 && part[0][0] < full[0][0] && Math.abs(part[0][1] - (full[0][0] - fr1.rx) / (full[0][0] - part[0][0])) < .05)), 'кадры вазы, шара и книг: на полпути камеры (rx ' + fr1.rx.toFixed(1) + '°) виден нижний кадр целиком и следующий с долей непрозрачности, равной положению между углами', fr1);
  const disc = []; for (const lo of [true, false]) { await p.evaluate(lo => document.querySelector('[data-np]').classList.toggle('np-lo', lo), lo); await p.waitForTimeout(250);
    disc.push(await p.evaluate(() => { const v = s => { const e = document.querySelector(s); return e ? getComputedStyle(e).display : 'none'; }, vis = q => [...document.querySelectorAll(q)].filter(e => getComputedStyle(e).display !== 'none').length, tier = k => { const bs = [...document.querySelectorAll('.np-ped b')]; return bs.length > 100 && bs.every(b => getComputedStyle(b.children[0]).backgroundImage.includes('ped')); }; return {cap: v('.np-pcap'), plinth: v('.np-ppl'), facets: vis('.np-cu'), tiers: [0, 1, 2].every(tier), flat: !!document.querySelector('.np-leg')}; })); }
  t(disc.every(d => d.cap !== 'none' && d.plinth !== 'none' && d.facets >= 40 && d.tiers && !d.flat), 'колонна и золотой диск — объём в обоих режимах (np-lo и полном): три яруса призмы из граней (воротник, ствол, плинт; в лёгком режиме облегчённый набор), крышка и диск плинта; плоской «полосы» нет', disc);
  const sAt = s => p.evaluate(s => { const n = window.Astreya.news, y = Math.round(n.scrollFor(1) - n.state().intro + s); window.scrollTo({top: y, behavior: 'instant'}); return y; }, s);       // s — сколько прокручено в сцене
  const iv = await p.evaluate(() => { const x = window.Astreya.news.state(); return {intro: x.intro, step: x.stepPx, flip: x.flip, hold: x.hold, exit: x.exit}; });
  const sm = x => x * x * (3 - 2 * x), cvr = k => sm(Math.min(1, Math.max(0, (k - .40) / .52))), fq = q => sm(Math.min(1, Math.max(0, (q - .14) / .72)));
  const reach = P => p.waitForFunction(P => Math.abs(window.Astreya.news.state().P - P) < .012, P, {timeout: 6000}).catch(() => {});          // прокрутка дошла до цели и пересчитана (P — число перевёрнутых листов)
  const fl = []; for (const k of [.2, .5, .66, .8, 1]) { await sAt(iv.intro * k); await reach(cvr(k)); await settle(p); await p.waitForFunction(q => Math.abs(window.Astreya.news.state().f[0] - q) < .04, cvr(k), {timeout: 5000}).catch(() => {}); fl.push([k, (await st(p)).f[0]]); }
  t(fl.every(([k, f]) => Math.abs(f - cvr(k)) < .06) && fl[0][1] === 0 && fl[4][1] === 1, 'ход от прокрутки: обложка откидывается вслед за камерой (не по порогу): угол следует за положением прокрутки', fl);
  await sAt(iv.intro); await p.waitForTimeout(500);
  const fq1 = []; for (const q of [.05, .3, .5, .7, .95]) { await sAt(iv.intro + q * iv.step); await reach(1 + fq(q)); await settle(p); await p.waitForFunction(v => Math.abs(window.Astreya.news.state().f[1] - v) < .04, fq(q), {timeout: 5000}).catch(() => {}); fq1.push([q, (await st(p)).f[1]]); }
  t(fq1.every(([q, f]) => Math.abs(f - fq(q)) < .05) && fq1[0][1] === 0 && fq1[4][1] === 1, 'ход от прокрутки: лист поворачивается вслед за прокруткой; в середине разворота (окно покоя 14 %) лист стоит неподвижно', fq1);
  await sAt(iv.intro + 1.5 * iv.step); await reach(2.5); await settle(p); s = await st(p);
  t(Math.abs(s.f[2] - .5) < .05 && s.f[1] === 1 && s.f[3] === 0 && s.cur >= 2, 'ход от прокрутки: следующий лист — после первого, предыдущий лежит, остальные не тронуты', s);
  t(await p.evaluate(() => { const g = window.Astreya.news.state(); return g.hold > 0 && g.exit > 300 && document.querySelector('[data-np-stage]').offsetHeight >= g.intro + g.flip + g.hold + g.exit + innerHeight - 2; }), 'сцена: высота = вход + листание + выдержка + выход (прокрутка ничем не заблокирована, сцена кончается)', iv);
  /* колесо: один жест — один разворот; у краёв — обычная прокрутка */
  await p.evaluate(() => { window.__NP_SNAP = true; window.__wdp = []; document.addEventListener('wheel', e => window.__wdp.push(e.defaultPrevented), {passive: true}); });
  await p.evaluate(() => window.Astreya.news.go(1, {instant: true})); await settle(p); await p.mouse.move(720, 450);
  await p.mouse.wheel(0, -120); await p.waitForTimeout(250);
  t(await p.evaluate(() => window.__wdp[window.__wdp.length - 1] === false), 'колесо: у первого разворота «вверх» не перехватывается — обычная прокрутка назад к камере');
  await p.evaluate(() => window.Astreya.news.go(1, {instant: true})); await settle(p); await p.waitForTimeout(400);
  for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, 100); await p.waitForTimeout(25); }
  await p.waitForTimeout(200); t(await p.evaluate(() => window.__wdp.slice(-4).every(Boolean)), 'колесо внутри листания перехватывается (preventDefault), прокрутку ведёт плавный ход');
  await settle(p); s = await st(p); t(s.cur === 2 && s.f[1] === 1 && s.f[2] === 0, 'колесо: серия щелчков одного жеста — ровно один разворот (разворот 4–5)', s);
  await p.waitForTimeout(350); await p.mouse.wheel(0, 100); await settle(p); s = await st(p); t(s.cur === 3, 'колесо: следующий жест после паузы — ещё один разворот', s);
  await p.waitForTimeout(350); await p.mouse.wheel(0, -100); await settle(p); s = await st(p); t(s.cur === 2, 'колесо: «вверх» листает назад', s);
  t(await p.evaluate(() => Math.abs(pageYOffset - window.Astreya.news.scrollFor(2)) <= 3), 'колесо: прокрутка встала ровно на разворот (то же положение, что у кнопки «Далее»)');
  await p.evaluate(() => window.Astreya.news.go(6, {instant: true})); await settle(p); await p.waitForTimeout(300); const y6 = await p.evaluate(() => pageYOffset);
  await p.mouse.wheel(0, 140); await p.waitForTimeout(900);
  t(await p.evaluate(() => window.__wdp[window.__wdp.length - 1] === false) && await p.evaluate(y => pageYOffset > y + 20, y6) && (await st(p)).cur === 6, 'колесо: у последнего разворота «вниз» не перехватывается — прокрутка идёт к выходу, страница не «залипает»', {y6, y: await p.evaluate(() => pageYOffset)});
  /* доворот после остановки посередине поворота */
  await p.evaluate(() => window.Astreya.news.go(1, {instant: true})); await settle(p); await p.waitForTimeout(450);          // событие прокрутки от прыжка должно дойти до страницы раньше следующей прокрутки: иначе оба прыжка сольются в одно событие и направление (вперёд) определится по старому положению
  await p.evaluate(q => { const n = window.Astreya.news, x = n.state(); window.scrollTo({top: Math.round(n.scrollFor(1) + q * x.stepPx), behavior: 'instant'}); }, .5);
  await p.waitForTimeout(250); const mid = (await st(p)).P; await p.waitForTimeout(2800); await settle(p); s = await st(p);
  t(mid > 1.2 && mid < 1.95 && s.cur === 2 && s.f.every(x => x === 0 || x === 1) && await p.evaluate(() => Math.abs(pageYOffset - window.Astreya.news.scrollFor(2)) <= 3), 'доворот: прокрутка остановилась посередине поворота — лист сам доворачивается до разворота, прокрутка встаёт на него', {mid, cur: s.cur, f: s.f});
  /* выход: сцена растворяется в цвет архива, потом уезжает; кнопки под ней неактивны */
  const ex = []; for (const k of [0, .5, 1]) { await p.evaluate(k => { const n = window.Astreya.news, x = n.state(); window.scrollTo({top: Math.round(n.scrollFor(1) + (x.flip + x.hold) + k * x.exit), behavior: 'instant'}); }, k); await p.waitForTimeout(350); ex.push(await p.evaluate(() => ({o: +getComputedStyle(document.querySelector('[data-np-exit]')).opacity, off: document.querySelector('[data-np]').classList.contains('is-exit'), pe: getComputedStyle(document.querySelector('.np-nb')).pointerEvents, sticky: Math.round(document.querySelector('[data-np-sticky]').getBoundingClientRect().top)}))); }
  t(ex[0].o < .05 && ex[1].o > .3 && ex[1].o < .7 && ex[2].o > .97 && ex[2].off && ex[2].pe === 'none' && !ex[0].off, 'выход: после последнего разворота сцена плавно растворяется в цвет архива (не резкая кромка), под растворённой сценой кнопки неактивны', ex);
  await p.evaluate(() => window.scrollTo({top: document.documentElement.scrollHeight, behavior: 'instant'})); await p.waitForTimeout(300);
  t(await p.evaluate(() => { const a = document.querySelector('.np-arch'); return !!a && a.getBoundingClientRect().height > 100 && document.documentElement.scrollWidth <= innerWidth + 1; }), 'выход: дальше — обычная страница с архивом и подпиской, прокрутка до конца работает');
  /* клавиатура и адреса */
  await p.evaluate(() => window.Astreya.news.go(2, {instant: true})); await settle(p); await p.focus('[data-np-step="1"]');
  await p.keyboard.press('PageDown'); await settle(p); const kk1 = (await st(p)).cur; await p.keyboard.press('PageUp'); await settle(p); const kk2 = (await st(p)).cur;
  await p.keyboard.press('End'); await settle(p); const kk3 = (await st(p)).cur; await p.keyboard.press('Home'); await settle(p); const kk4 = (await st(p)).cur;
  t(kk1 === 3 && kk2 === 2 && kk3 === 6 && kk4 === 1, 'клавиатура внутри газеты (как у журнала): PageDown/PageUp листают, End — последний разворот, Home — первый', {kk1, kk2, kk3, kk4});
  await p.evaluate(() => { document.documentElement.classList.add('lite'); }); await p.click('[data-np-step="1"]'); await settle(p);
  t((await st(p)).cur === 2, 'лёгкий режим (html.lite): листание работает так же (как у журнала лёгкий режим пролёт и листание не отключает)');
  await p.evaluate(() => window.Astreya.news.go(3, {instant: true})); await settle(p);
  const inr = await p.evaluate(() => { const open = [...document.querySelectorAll('.np-face')].filter(f => !f.inert && f.getAttribute('aria-hidden') !== 'true'); return {n: open.length, pg: open.map(f => (f.querySelector('.np-pg') || {dataset: {}}).dataset.pg).sort(), hid: [...document.querySelectorAll('.np-face')].filter(f => f.inert).every(f => f.getAttribute('aria-hidden') === 'true')}; });
  t(inr.n === 2 && inr.pg.join() === '5,6' && inr.hid, 'доступность: на развороте 6–7 (страницы 5 и 6 по порядку) закрыты от фокуса и читалок (inert + aria-hidden) все остальные страницы', inr);
  t(await p.evaluate(() => { const d = document.querySelector('.np-dots .is-on'); return !!d && d.getAttribute('aria-current') === 'step' && document.querySelector('[data-np-pgtxt]').getAttribute('aria-live') === 'polite' && document.querySelector('[data-np-book]').getAttribute('role') === 'group'; }), 'доступность: текущая точка aria-current, индикатор страницы — aria-live, у газеты роль и подпись');
  /* переход без перезагрузки: слушатели газеты снимаются */
  await p.evaluate(() => window.Astreya.news.go(2, {instant: true})); await settle(p);
  await p.evaluate(() => { const a = document.querySelector('.hdr a[href$="catalog.html"]'); a && a.click(); }); await p.waitForFunction(() => document.body.dataset.page === 'catalog', null, {timeout: 12000}).catch(() => {}); await p.waitForTimeout(800);
  await p.evaluate(() => { document.body.dispatchEvent(new WheelEvent('wheel', {deltaY: 120, cancelable: true, bubbles: true})); window.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight'})); window.scrollTo(0, 300); }); await p.waitForTimeout(500);
  t(await p.evaluate(() => document.body.dataset.page === 'catalog' && !document.querySelector('[data-np]') && !document.documentElement.classList.contains('np-past')) && p._errs.length === 0, 'переход без перезагрузки: газета снята, слушатели отписаны (колесо, клавиши и прокрутка на другой странице не вызывают ошибок)', {errs: p._errs, page: await p.evaluate(() => document.body.dataset.page)});
  await p.context().close();
  /* адрес вида #newspaper/N (как #magazine/N у журнала) */
  for (const [url, want, name] of [['news.html#newspaper/3', 3, '#newspaper/3'], ['news.html#newspaper', 1, '#newspaper'], ['news.html#magazine/2', 2, '#magazine/2']]) {
    p = await open(url, 1440, 900); await settle(p); s = await st(p); t(s.cur === want && s.p >= .999, 'адрес ' + name + ': открывает нужный разворот (формат как у журнала)', s); await p.context().close();
  }

  /* ================= ПЛАНШЕТ 1024 ================= */
  p = await open('news.html', 1024, 768); await toOpen(p); s = await st(p);
  t(await noOverflow(p) && s.cur >= 1, 'новости 1024: газета открывается, нет горизонтальной прокрутки', s); t(p._errs.length === 0, 'новости 1024: нет ошибок консоли', p._errs); await p.context().close();

  /* ================= ТЕЛЕФОН 390 ================= */
  p = await open('news.html', 390, 844, {ctx: {hasTouch: true, isMobile: true, deviceScaleFactor: 2}});
  s = await st(p); t(s.mode === 'single' && await noOverflow(p), 'телефон: одна страница на экран, без горизонтальной прокрутки', s);
  t(await p.evaluate(() => /wall-m\.webp/.test(document.querySelector('.np-wall').currentSrc) && /floor-m\.webp/.test(document.querySelector('.np-floor').currentSrc)), 'телефон: стена и пол — лёгкие версии (wall-m, floor-m)');
  await p.evaluate(() => document.querySelector('[data-np-skip]').click()); await p.waitForFunction(() => window.Astreya.news.state().p >= .999, null, {timeout: 9000}).catch(() => {}); await settle(p); s = await st(p);
  t(s.p >= .999 && s.cur === 1, 'телефон: «Открыть газету» → первая страница обложки откинута', s);
  await swipe(p, -170); await settle(p); const m1 = (await st(p)).cur; await swipe(p, 170); await settle(p); const m2 = (await st(p)).cur;
  t(m1 === 2 && m2 === 1, 'телефон: свайп влево — следующая страница, вправо — предыдущая', {m1, m2});
  const nb = await p.evaluate(() => [...document.querySelectorAll('.np-nav .np-nb')].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), r.right <= innerWidth]; }));
  t(nb.length === 2 && nb.every(x => x[0] >= 44 && x[1] >= 44 && x[2]), 'телефон: кнопки «Назад/Далее» ≥ 44 px и в пределах экрана', nb);
  await p.tap('[data-np-step="1"]'); await settle(p); t((await st(p)).cur === 2, 'телефон: «Далее» листает');
  await p.evaluate(() => window.Astreya.news.go(10, {instant: true})); await settle(p);
  t(await p.evaluate(() => { const c = document.querySelector('.np-coupon'), pg = c.closest('.np-pg'); return !!c && pg.scrollHeight >= 0 && c.getBoundingClientRect().width <= innerWidth; }), 'телефон: страница подписки помещается по ширине');
  await p.fill('.np-coupon [name=email]', 'mobile-news@example.com'); await p.check('.np-coupon [name=agree]'); await p.evaluate(() => document.querySelector('.np-coupon button[type=submit]').click()); await p.waitForTimeout(900);
  t(leads.some(l => /mobile-news@example\.com/.test(JSON.stringify(l))), 'телефон: подписка уходит');
  await p.evaluate(() => window.Astreya.news.openArticle('n1')); await p.waitForTimeout(600);
  t(await p.evaluate(() => { const sh = document.querySelector('.np-ov-sheet').getBoundingClientRect(); return sh.width <= innerWidth + 1 && sh.height <= innerHeight + 1 && sh.left >= -1; }), 'телефон: статья поверх газеты помещается в экран');
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  await p.tap('.np-hud-top [data-np-cat="edu"]'); await p.waitForTimeout(500);
  t(await p.evaluate(() => document.querySelector('[data-np-cat="edu"]').getAttribute('aria-pressed') === 'true'), 'телефон: фильтр переключается касанием');
  t(await noOverflow(p), 'телефон: после работы нет горизонтальной прокрутки'); t(p._errs.length === 0, 'телефон: нет ошибок консоли', p._errs); await p.context().close();

  /* ================= «МЕНЬШЕ ДВИЖЕНИЯ» ================= */
  p = await open('news.html', 1440, 900, {ctx: {reducedMotion: 'reduce'}}); s = await st(p);
  t(s.p === 0 && s.cur === 0 && !(await p.evaluate(() => document.querySelector('[data-np]').hasAttribute('data-np-static'))) && await p.evaluate(() => getComputedStyle(document.querySelector('[data-np-skip]').closest('.np-intro')).opacity === '1'), 'системное «меньше движения» игнорируется (по просьбе владельца): газета встречает закрытой, вход с кнопкой «Открыть газету» работает как у всех', s);
  await p.evaluate(() => document.querySelector('[data-np-step="1"]').click()); await p.waitForFunction(() => window.Astreya.news.state().p > .05, null, {timeout: 6000}).catch(() => {}); s = await st(p);
  const fade = await p.evaluate(() => document.querySelector('[data-np-book]').getAnimations().length);
  const bent = await p.waitForFunction(() => window.Astreya.news.state().bend >= 1, null, {timeout: 6000}).then(() => true).catch(() => false);
  t(s.moving && s.p > .05 && bent, 'системное «меньше движения» игнорируется: камера опускается, обложка откидывается с изгибом, как обычно (ход от прокрутки)', {s, fade, bent});
  t(!(await p.$('[data-np-nomotion], .np-nomotion, button:has-text("Без анимации")')), '«меньше движения»: кнопки «Без анимации» нет'); t(p._errs.length === 0, '«меньше движения»: нет ошибок консоли', p._errs); await p.context().close();

  /* ================= БЕЗ JS: страницы газеты подряд, ниже архив списком (как у журнала: страницы идут подряд обычными блоками) ================= */
  p = await open('news.html', 1440, 900, {ctx: {javaScriptEnabled: false}});
  const nj = await p.evaluate(() => ({pages: [...document.querySelectorAll('.np-pg')].filter(e => e.offsetParent && e.getBoundingClientRect().height > 300).length, world: getComputedStyle(document.querySelector('.np-world')).display, items: [...document.querySelectorAll('.np-ai')].filter(e => e.offsetParent).length, links: [...document.querySelectorAll('.np-ai h3 a')].every(a => /^(\.\/)?news\/[\w-]+\.html$/.test(a.getAttribute('href'))), t: [...document.querySelectorAll('.np-ai h3')].map(h => h.textContent.trim()), anc: ['s0', 's1', 's3', 's6'].every(id => !!document.getElementById(id))}));
  t(nj.pages === 12 && nj.world === 'none' && nj.anc && nj.items === 9 && nj.links && NEWS.every(n => nj.t.includes(n.title)), 'без JS: 12 страниц газеты подряд обычными листами (сцены и кнопок нет), якоря #s0…#s6, ниже читаемый список всех 9 материалов со ссылками на страницы статей', nj);
  t(await noOverflow(p), 'без JS: нет горизонтальной прокрутки'); await p.context().close();
  p = await open('news.html#s3', 1440, 900, {ctx: {javaScriptEnabled: false}});
  t(await p.evaluate(() => { const r = document.querySelector('.np-pg[data-pg="5"]').getBoundingClientRect(); return pageYOffset > 500 && r.top > -40 && r.top < 200; }), 'без JS: ссылка news.html#s3 ведёт на нужный разворот (страницу 6)'); await p.context().close();

  /* ================= СТРАНИЦЫ СТАТЕЙ ================= */
  for (const [w, h, touch] of [[1440, 900, false], [390, 844, true]]) {
    p = await open('news/' + NEWS.find(n => n.id === 'n1').slug + '.html', w, h, touch ? {ctx: {hasTouch: true, isMobile: true}} : {});
    const a = await p.evaluate(() => { const sh = document.querySelector('.na-sheet'), r = sh.getBoundingClientRect(), im = document.querySelector('.na-cover'); return {h1: document.querySelectorAll('h1').length, crumbs: !!document.querySelector('.crumbs'), fits: r.left >= 0 && r.right <= innerWidth + 1, stone: getComputedStyle(document.querySelector('.na-stone')).backgroundImage.includes('table-s'), paper: getComputedStyle(sh).backgroundImage.includes('paper'), cta: !!document.querySelector('.na-cta .btn-fill'), band: !!document.querySelector('.cta-band'), rel: document.querySelectorAll('.na-more .newscard, .na-more .card').length >= 3, sib: !!document.querySelector('.na-sib a'), imgOk: !im || im.getBoundingClientRect().height < innerHeight * 1.2}; });
    t(a.h1 === 1 && a.crumbs && a.fits && a.stone && a.paper && a.cta && a.band && a.rel && a.sib && a.imgOk, 'статья ' + w + ': бумага на камне, крошки, действие, «Читайте также», соседние, завершающий призыв', a);
    await p.evaluate(() => window.scrollTo(0, 500)); await p.waitForTimeout(500);
    t(await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('[data-na-prog]')).transform.split(',')[0].replace('matrix(', '')) > 0), 'статья ' + w + ': полоса прогресса чтения растёт');
    t(await noOverflow(p) && p._errs.length === 0, 'статья ' + w + ': нет горизонтальной прокрутки и ошибок консоли', p._errs); await p.context().close();
  }
  p = await open('news/' + NEWS.find(n => n.id === 'n3').slug + '.html', 1440, 900);
  t(await p.evaluate(() => !!document.querySelector('.na-pk .np-pk') && !!document.querySelector('.na-cta a[href*="product"], .na-cta a.btn-fill')), 'статья-новинка: упаковки в кадре и главное действие (товар)'); await p.context().close();

  await b.close(); srv.close();
  console.log('check-news: ' + ok + '/' + (ok + bad.length) + ' проверок пройдено');
  if (bad.length) { bad.forEach(x => console.log('  ✗ ' + x)); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
