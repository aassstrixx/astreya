/* news-paper.js — интерактивная газета (страница «Новости», разметка — src/pages/news.js, стили — css/news-paper.css и css/news-table.css).
   Поведение газеты — то же, что у журнала на главной (js/house.js); справа от каждого пункта — откуда он:
   1. Сцена закреплена; прокрутка вниз — пролёт камеры к газете на столе (наклон rotateX, приближение), и обложка откидывается ВСЛЕД ЗА ПРОКРУТКОЙ (не по порогу, не пружиной по щелчку). Дальше прокрутка листает: положение прокрутки = «сколько листов
      перевёрнуто» (P), каждый лист поворачивается вслед за ней, а посередине каждого разворота (окно покоя WIN) страница стоит неподвижно и читается (house.js: pOf, WIN). Прокрутка страницы не блокируется:
      колесо листает по одному развороту за жест (house.js: glide + разбор жеста колеса), у первого и последнего разворота колесо — обычная прокрутка (назад к камере / вниз к архиву); полоса прокрутки, клавиши и касание — обычная прокрутка,
      а если остановились посередине поворота, лист доворачивается до ближайшего разворота сам (house.js: snapCheck). Выход вниз: после последнего разворота сцена ≈ 70 vh растворяется в цвет «Архива выпуска» и только потом уезжает (house.js: .hr-exit).
   2. Органы управления: «Назад/Далее», индикатор страницы (aria-live), точки, оглавление, клавиши ← → PageUp PageDown Home End (внутри газеты; ← → работают, пока газета на экране), Esc (оглавление и статья), адреса #s3 / #a-n4 / #read-n4 /
      ?cat= и, как у журнала, #newspaper/N. Кнопки, точки, оглавление, клавиши и ссылки не листают «пружиной» — они ведут прокрутку к нужному развороту тем же плавным ходом (glide), лист поворачивается тем же способом, что и от колеса.
      Невидимые страницы закрыты от фокуса и читалок (inert + aria-hidden), как у журнала.
   3. Своё, чего у журнала нет, сохранено поверх: лист можно взять мышью/пальцем и вести (кромка следует за рукой; пружина по реальному времени кадра, изгиб из полос NS, тень на соседних страницах), отлип уголка на наведении, фильтр по категории,
      чтение статьи поверх газеты (возврат на тот же разворот), подписка (прежняя форма и обработчик).
   4. Телефон и узкое окно: одна страница, свайп; длинное прокручивается внутри страницы; обложка откидывается от прокрутки входа, страницы — свайпом/кнопками (как у журнала на телефоне; запрета прокрутки вниз, как там, нет).
      Системное «уменьшить движение» и автоматический «лёгкий режим» анимацию не отключают (как у журнала: решение владельца); без CSS-3D остаётся список-архив (data-np-fallback), без JS — страницы подряд (css/news-paper.css).
   5. Все слушатели window снимаются, когда страницу подменили (переход без перезагрузки): при каждой смене страницы (Astreya.initPage), как off[] у house.js. */
(function () {
  'use strict';
  const AT = (k, d) => window.Astreya.T(k, d);          // подписи интерфейса: правка заказчика (js/data.js → texts) или исходный текст
  const A = window.Astreya; if (!A) return;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [].slice.call((r || document).querySelectorAll(s));
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const easeIO = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const sm = x => x * x * (3 - 2 * x);                                                // smoothstep — как ease в house.js
  const eSoft = x => .5 * x + .5 * x * x * (3 - 2 * x);                              // листание: почти равномерно — лист успевает повернуться на виду (house.js)
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  const NS = 9, OMEGA = 10.6, ZETA = 1.05;                // полос на лист; частота и затухание пружины листа: чуть выше критического — лист подходит к месту плавно, без отскока (≈ 0,8 с на полный поворот); пружина догоняет прокрутку и ведёт лист в руке
  const NLEAF = 6, NPAGE = 12;
  const WIN = [.14, .86];                                 // окно поворота внутри отрезка одного разворота (остальное — страница стоит и читается): те же числа, что у журнала (house.js)
  const COVER = [.40, .92];                               // доли входа (0 — камера высоко, 1 — над газетой), между которыми обложка откидывается вслед за прокруткой
  const GESTURE_GAP = 130;                                // жест колеса — серия событий с паузами меньше 130 мс (house.js)
  let inst = null;

  function create(root) {
    const ac = new AbortController(), sig = {signal: ac.signal};
    const stage = $('[data-np-stage]', root), sticky = $('[data-np-sticky]', root), cam = $('[data-np-cam]', root), cams = $$('[data-np-cams]', root).concat([cam]), rig2 = $('[data-np-rig2]', root), rig = $('[data-np-rig]', root), book = $('[data-np-book]', root), shdC = $('[data-np-shd="c"]', root), shdO = $('[data-np-shd="o"]', root), exitEl = $('[data-np-exit]', root);
    const pageEls = $$('.np-pg', $('[data-np-pages]', root)).sort((a, b) => +a.dataset.pg - +b.dataset.pg);
    const data = JSON.parse($('#np-data').textContent);
    const reduced = matchMedia('(prefers-reduced-motion: reduce) and (min-width: 100000px)').matches;      // системная настройка «уменьшить движение» не отключает ни пролёт, ни листание (как у журнала: решение владельца)
    const S = {mode: 'spread', pw: 500, ph: 676, p: reduced ? 1 : 0, P: 0, s: 0, cur: 0, hh: 84, filter: 'all', ov: null, drag: null, hand: false, moving: false, introDist: 1, stepPx: 400, flipDist: 0, holdDist: 0, exitDist: 0, hash: ''};
    let leaves = [], edgeL, edgeR, sfL, sfR, raf = 0, last = 0, scrollRaf = 0, idleT = 0, snapT = 0, hashT = 0, glideRaf = 0, goal = null, glideDir = 0, sdir = 0, sY = window.pageYOffset, alive = true;
    if (reduced) root.setAttribute('data-np-static', '');
    /* стол: объёмная подставка (≈ 47 слоёв) и торец стекла (36 плоскостей) — только там, где кадры при движении камеры быстрые; иначе плоская ножка и кольцо у диска (np-lo). Анимации остаются все. Замер: первые 30 кадров движения камеры, медиана дольше 30 мс */
    (function tableGuard() {
      let gpu = ''; try { const c = document.createElement('canvas'), g = c.getContext('webgl'), e = g && g.getExtension('WEBGL_debug_renderer_info'); gpu = e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL) || '') : ''; const l = g && g.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); } catch (e) { /* — */ }
      const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 8;
      if (/swiftshader|llvmpipe|softpipe|software|microsoft basic/i.test(gpu) || (/intel/i.test(gpu) && /hd graphics|uhd/i.test(gpu)) || cores < 6 || mem <= 4) { root.classList.add('np-lo'); return; }          // слабая видеокарта: сразу плоская ножка (на встроенной Intel и в программном рендере объёмная подставка заметно дороже)
      let a = [], last = 0, tries = 0, on = false;
      const f = t => {
        if (!alive || !root.isConnected) return;
        if (last && cam.classList.contains('is-moving')) a.push(t - last);
        last = t;
        if (a.length >= 30) { a.sort((x, y) => x - y); if (a[15] > 30) root.classList.add('np-lo'); return; }
        if (tries++ < 900) requestAnimationFrame(f);
      };
      const go = () => { if (on) return; on = true; window.removeEventListener('scroll', go); requestAnimationFrame(f); };
      window.addEventListener('scroll', go, {passive: true, signal: ac.signal});
    })();

    /* ---------- геометрия ---------- */
    function measure() {
      const hdr = $('.hdr'); S.hh = hdr ? Math.round(hdr.getBoundingClientRect().height) || 84 : 84;
      root.style.setProperty('--np-hh', S.hh + 'px');
      const vw = window.innerWidth, vh = window.innerHeight, H = vh - S.hh;
      let mode = vw < 860 || vw / H < 1.05 ? 'single' : 'spread', pw, ph;
      if (mode === 'spread') { pw = Math.min((vw - 56) / 2, (H - 150) * .74); ph = pw / .74; if (pw < 395) mode = 'single'; }
      if (mode === 'single') { ph = Math.max(300, H - 150); pw = Math.min(vw - 28, 540, ph * .86); }
      const was = S.mode; S.mode = mode; S.pw = Math.round(pw); S.ph = Math.round(ph);
      root.dataset.mode = mode;
      book.style.setProperty('--pw', S.pw + 'px'); book.style.setProperty('--ph', S.ph + 'px'); rigSet('--pw', S.pw + 'px'); rigSet('--ph', S.ph + 'px');
      if (mode === 'spread') book.style.fontSize = (S.pw * .0255).toFixed(2) + 'px'; else book.style.fontSize = '';
      S.introDist = reduced ? 0 : Math.max(240, Math.round(vh * 1.5));
      root.style.setProperty('--np-intro', S.introDist + 'px');
      /* листание от прокрутки: после входа сцена продлевается на (разворотов − 1) шагов прокрутки; один шаг — полэкрана (окно покоя WIN — 28 % шага, остальное — поворот листа);
         за последним разворотом — короткая выдержка (последняя страница не «уезжает» от дрожи пальца), затем выход: сцена растворяется в цвет архива (EXIT: ПК ≈ 70 vh, телефон ≈ 50 vh — как у журнала) */
      S.stepPx = Math.max(240, Math.round(vh * .5));
      S.flipDist = mode === 'spread' && !reduced ? (NLEAF - 1) * S.stepPx : 0;
      S.holdDist = reduced ? 0 : Math.round(vh * (mode === 'spread' ? .25 : .8));
      S.exitDist = reduced ? 0 : Math.round(vh * (mode === 'spread' ? .7 : .5));
      root.style.setProperty('--np-flip', (S.flipDist + S.holdDist) + 'px');
      root.style.setProperty('--np-exit', S.exitDist + 'px');
      return was !== mode;
    }
    const scrolled = () => S.mode === 'spread' && !reduced && S.flipDist > 0;           // листает ли прокрутка (ПК); на телефоне — свайп и кнопки

    /* ---------- листы ---------- */
    const stepsMax = () => S.mode === 'spread' ? NLEAF : NPAGE;                        // состояний 0 … stepsMax (число перевёрнутых листов)
    const nLeaves = () => S.mode === 'spread' ? NLEAF : NPAGE;
    function mkFace(cls, pg) {
      const f = el('div', 'np-face ' + cls);
      if (pg) f.appendChild(pg);
      const fold = el('i', 'np-fold'), sh = el('i', 'np-shade'); f.appendChild(fold); f.appendChild(sh);
      f._sh = sh; return f;
    }
    function build() {
      leaves.forEach(L => L.el.remove()); [edgeL, edgeR, sfL, sfR].forEach(e => e && e.remove());
      leaves = [];
      pageEls.forEach(p => p.remove());                                                // страницы переезжают из листов в листы: сначала освобождаем
      const n = nLeaves();
      for (let k = 0; k < n; k++) {
        const L = {k, el: el('div', 'np-leaf'), f: 0, v: 0, tf: 0, peel: 0, tp: 0, startAt: 0, drag: false, strips: null, rest: false, key: ''};
        if (S.mode === 'spread') { L.front = mkFace('np-fa', pageEls[2 * k]); L.back = mkFace('np-bk', pageEls[2 * k + 1]); }
        else { L.front = mkFace('np-fa', pageEls[k]); L.back = mkFace('np-bk', null); L.back.classList.add('np-blank'); }
        L.el.appendChild(L.front); L.el.appendChild(L.back);
        book.appendChild(L.el); leaves.push(L);
      }
      edgeL = el('i', 'np-edge l'); edgeR = el('i', 'np-edge r'); book.appendChild(edgeL); book.appendChild(edgeR);
      sfL = el('i', 'np-pile l'); sfR = el('i', 'np-pile r'); book.appendChild(sfL); book.appendChild(sfR);         // южные торцы стопок: настоящие вертикальные плоскости с линиями листов (толщина = число листов в стопке × ZS)
      const flipped = S.cur;
      leaves.forEach(L => { L.tf = L.f = L.k < flipped ? 1 : 0; });
      syncInert(true); paintAll(true);
    }
    /* невидимые страницы закрыты от фокуса и читалок (inert + aria-hidden): справа читается лицо листа cur, слева — оборот листа cur−1 (house.js: setS/inertOf) */
    function setInert(f, on) {
      if (f._in === on) return; f._in = on;
      if ('inert' in f) f.inert = on; else $$('a,button,input,select,textarea', f).forEach(x => { if (on) x.setAttribute('tabindex', '-1'); else x.removeAttribute('tabindex'); });
      f.setAttribute('aria-hidden', on ? 'true' : 'false');
    }
    function syncInert(force) {
      leaves.forEach(L => {
        if (force) { L.front._in = L.back._in = undefined; }
        setInert(L.front, L.k !== S.cur); setInert(L.back, !(S.mode === 'spread' && L.k === S.cur - 1));
      });
    }
    function ensureStrips(L) {
      if (L.strips && L.stripsPw === S.pw) return L.strips;
      if (L.strips) L.strips.holder.remove();
      const holder = el('div', 'np-strips'); holder.setAttribute('aria-hidden', 'true'); holder.inert = true;
      const w = S.pw / NS, arr = []; let parent = holder;
      const clone = (src, off) => {
        const c = src.cloneNode(true); c.removeAttribute('id'); $$('[id]', c).forEach(e => e.removeAttribute('id')); $$('img', c).forEach(i => { i.loading = 'eager'; });
        $$('a,button,input,select,textarea', c).forEach(e => e.setAttribute('tabindex', '-1'));
        const wrap = el('div', 'np-cl'); wrap.style.left = off + 'px'; wrap.appendChild(c); return wrap;
      };
      const pgF = L.front.querySelector('.np-pg'), pgB = L.back.querySelector('.np-pg');
      for (let i = 0; i < NS; i++) {
        const st = el('div', 'np-st'); st.style.width = (w + 1.7) + "px"; if (i) st.style.left = w + 'px';
        const sf = el('div', 'np-sl np-sf'), sb = el('div', 'np-sl np-sb');
        if (pgF) sf.appendChild(clone(pgF, -i * w));
        if (pgB) sb.appendChild(clone(pgB, -(S.pw - (i + 1) * w)));
        const dkf = el('i', 'np-dk'), ltf = el('i', 'np-lt'), dkb = el('i', 'np-dk'), ltb = el('i', 'np-lt');
        sf.appendChild(dkf); sf.appendChild(ltf); sb.appendChild(dkb); sb.appendChild(ltb);
        st.appendChild(sf); st.appendChild(sb); parent.appendChild(st); parent = st;
        arr.push({st, dkf, ltf, dkb, ltb});
      }
      L.el.appendChild(holder); L.strips = {holder, arr}; L.stripsPw = S.pw; return L.strips;
    }
    function dropStrips(L) { if (L.strips) { L.strips.holder.remove(); L.strips = null; } L.el.classList.remove('is-bend'); }

    /* кривая изгиба: относительные углы полос (градусы), сумма углов — угол кромки относительно корешка */
    const W = (() => { const w = []; let s = 0; for (let i = 1; i < NS; i++) { const v = Math.pow(i, 1.35); w.push(v); s += v; } return w.map(v => v / s); })();
    const WP = (() => { const w = []; for (let i = 1; i < NS; i++) w.push(Math.pow(i / (NS - 1), 3.2)); return w; })();
    function bendStrips(L, th, f) {
      const g = ensureStrips(L); const s = Math.sin(Math.PI * clamp(f, 0, 1));
      const lag = -30 * clamp(L.v / 2.3, -1, 1) * s;                                // кромка отстаёт, пока лист летит (воздух)
      const lead = (L.drag ? 20 : 7) * s * (f < .5 ? 1 : -1);                       // рукой кромку тянут вперёд; в покое лёгкий прогиб
      const sgn = f < .5 ? 1 : -1, peel = L.peel * 13 * sgn;
      let abs = th;
      g.arr.forEach((o, i) => {
        let d = 0;
        if (i) d = clamp((lag + lead) * W[i - 1] + peel * WP[i - 1], -26, 26);
        abs += d;
        o.st.style.transform = i ? 'rotateY(' + (-d).toFixed(2) + 'deg)' : '';
        const a = clamp(abs, 0, 180) * Math.PI / 180, sa = Math.sin(a);
        let lt = 0, dk = 0;
        if (abs <= 90) lt = .24 * sa + Math.max(0, .24 * (1 - Math.abs(abs - 68) / 13)); else dk = .58 * Math.pow(sa, .9);
        let ltb = 0, dkb = 0;
        if (abs > 90) ltb = Math.max(0, .18 * (1 - Math.abs(abs - 122) / 16)); else dkb = .3 * sa;
        o.ltf.style.opacity = lt.toFixed(3); o.dkf.style.opacity = (abs <= 90 ? 0 : dk).toFixed(3); o.ltb.style.opacity = ltb.toFixed(3); o.dkb.style.opacity = (abs > 90 ? dkb : (.5 * sa)).toFixed(3);
      });
    }
    const ZS = 1.0, zOf = (L, f) => (f < .5 ? nLeaves() - L.k : L.k + 1) * ZS;
    let shaded = [];
    function paintLeaf(L, force) {
      const f = clamp(L.f, -.05, 1.05), th = f * 180;
      L.el.style.zIndex = (f < .5 ? nLeaves() - L.k : L.k + 1);                       // порядок стопок в покое: сверху — ближний к читателю лист
      const atRest = Math.abs(L.f - L.tf) < 1e-3 && !L.v && L.peel < .008 && !L.drag && (L.f === 0 || L.f === 1);
      const key = atRest ? 'r' + L.f : f.toFixed(4) + '|' + L.peel.toFixed(3) + '|' + L.v.toFixed(2);
      if (!force && key === L.key) return; L.key = key;
      if (atRest) {                                                                   // в покое: лист плоский, без полос и без смещения по Z — текст резкий
        if (L.strips) dropStrips(L);
        L.el.style.transform = L.f ? 'rotateY(-180deg)' : '';
      } else {
        L.el.style.transform = 'translateZ(' + zOf(L, f).toFixed(2) + 'px) rotateY(' + (-th).toFixed(3) + 'deg)';
        bendStrips(L, th, f); L.el.classList.add('is-bend');
      }
    }
    function paintAll(force) {
      leaves.forEach(L => paintLeaf(L, force));
      // видимые листы: два верхних на стопках + листья «в полёте» + соседние (чтобы под летящим листом уже было что показать)
      const r = leaves.filter(L => L.f >= .5).length;
      leaves.forEach(L => {
        const mv = L.f > .002 && L.f < .998 || L.peel > .008 || L.drag || Math.abs(L.f - L.tf) > .002;
        const show = mv || L.k === r - 1 || L.k === r || L.k === r + 1 || L.k === r - 2;
        L.el.classList.toggle('is-off', !show);
      });
      // тень от поднятого листа на соседние страницы
      shaded.forEach(f => { f._sh.style.opacity = 0; }); shaded = [];
      let m = null, ms = .02; leaves.forEach(L => { const s = Math.sin(Math.PI * clamp(L.f, 0, 1)); if (s > ms) { ms = s; m = L; } });
      if (m) {
        const th = clamp(m.f, 0, 1) * Math.PI, c = Math.cos(th), s = Math.sin(th), under = m.f < .5 ? leaves[m.k + 1] : leaves[m.k - 1];
        const face = under && (m.f < .5 ? under.front : under.back);
        if (face) { face._sh.style.setProperty('--sx', clamp(Math.abs(c) * 100 + 24 * s, 8, 100).toFixed(1) + '%'); face._sh.style.opacity = (Math.pow(s, 1.2) * .95).toFixed(3); shaded.push(face); }
        if (S.mode === 'spread') {                                                      // летящий лист закрывает свет и от противоположной страницы
          const opp = m.f < .5 ? leaves[m.k - 1] : leaves[m.k + 1], of = opp && (m.f < .5 ? opp.back : opp.front);
          if (of && of !== face) { of._sh.style.setProperty('--sx', '30%'); of._sh.style.opacity = (s * .18).toFixed(3); shaded.push(of); }
        }
      }
      // корешок и кромки стопок; книга сдвигается, пока обложка закрыта
      const n = leaves.length, f0 = clamp(leaves[0].f, 0, 1), fl = clamp(leaves[n - 1].f, 0, 1);
      if (S.mode === 'spread') {
        const bx = S.pw * (-.5 * (1 - f0) + .5 * fl);
        book.style.setProperty('--bx', bx.toFixed(1) + 'px');
        book.style.setProperty('--sl', (S.pw * (1 - f0)).toFixed(1) + 'px'); book.style.setProperty('--sr', (S.pw * fl).toFixed(1) + 'px');
        const nl = leaves.reduce((a, L) => a + clamp(L.f, 0, 1), 0);
        edgeL.style.setProperty('--e', Math.min(nl, 5) * 1.25 + 'px'); edgeR.style.setProperty('--e', Math.min(n - nl, 5) * 1.25 + 'px');
        edgeL.style.opacity = f0 > .03 ? 1 : 0; edgeR.style.opacity = fl < .97 ? 1 : 0;
      } else { book.style.setProperty('--bx', '0px'); book.style.setProperty('--sl', '0px'); book.style.setProperty('--sr', '0px'); }
      { const nlt = leaves.reduce((a, L) => a + clamp(L.f, 0, 1), 0), tr = (n - nlt) * ZS, tl = nlt * ZS; sfR.style.setProperty('--t', tr.toFixed(2) + 'px'); sfL.style.setProperty('--t', tl.toFixed(2) + 'px'); sfR.style.opacity = fl < .97 ? 1 : 0; sfL.style.opacity = S.mode === 'spread' && f0 > .03 ? 1 : 0; }
      // запечённая тень журнала на полу: закрытая — пока обложка закрыта, на последней странице и в режиме одной страницы; разворот — на остальных
      if (shdC) { const one = S.mode !== 'spread' || f0 < .5 || fl > .5; shdC.classList.toggle('is-on', one); shdO.classList.toggle('is-on', !one); }
    }

    /* ---------- физика: пружина по реальному времени кадра (догоняет цель, заданную прокруткой, и ведёт лист в руке) ---------- */
    function frame(ts) {
      raf = 0; if (!alive || !root.isConnected) return;
      const dt = clamp(last ? (ts - last) / 1000 : .016, 0, .05); last = ts;
      const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n; let moving = false;
      leaves.forEach(L => {
        if (L.drag) { moving = true; return; }
        if (ts < L.startAt) { moving = true; return; }
        for (let i = 0; i < n; i++) {
          const a = -OMEGA * OMEGA * (L.f - L.tf) - 2 * ZETA * OMEGA * L.v; L.v += a * h; L.f += L.v * h;
          if (L.f > 1) { L.f = 1; if (L.v > 0) L.v = 0; } else if (L.f < 0) { L.f = 0; if (L.v < 0) L.v = 0; }        // лист не проходит сквозь стопку: ложится на неё без отскока
        }
        if (Math.abs(L.f - L.tf) < .0006 && Math.abs(L.v) < .012) { L.f = L.tf; L.v = 0; } else moving = true;
        const pd = L.tp - L.peel; if (Math.abs(pd) > .003) { L.peel += pd * Math.min(1, dt * 9); moving = true; } else L.peel = L.tp;
      });
      paintAll(); S.moving = moving;
      if (moving) raf = requestAnimationFrame(frame); else { last = 0; settled(); }
    }
    const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
    function settled() { S.hand = false; paintAll(true); idleT = setTimeout(prebuild, 160); updateUI(); }
    function prebuild() {                                                              // полосы для соседних листов готовим заранее: первый кадр листания без задержки
      if (!alive || S.moving) return;
      const r = leaves.filter(L => L.f >= .5).length;
      [leaves[r - 1], leaves[r]].forEach(L => { if (L && !L.strips && !S.noBend) { const t = performance.now(); ensureStrips(L); L.el.classList.remove('is-bend'); if (performance.now() - t > 80) S.slow = true; } });
    }

    /* ---------- положение прокрутки ↔ состояние газеты (то же устройство, что readerT / pOf / yOfStop в house.js) ---------- */
    const stageTop = () => stage.getBoundingClientRect().top + window.pageYOffset;
    const scrollS = () => -stage.getBoundingClientRect().top;                         // на сколько прокручена сцена (0 — её верх у верха окна)
    const coverP = p => sm(clamp((p - COVER[0]) / (COVER[1] - COVER[0]), 0, 1));       // обложка откидывается вслед за камерой
    /* P — «сколько листов перевёрнуто»: 0 — закрыта, 1 — обложка откинута (разворот 2–3), … NLEAF — оборот; дробное — лист в движении; в середине каждого отрезка лист стоит */
    function leafP(s) {
      if (s < S.introDist) return coverP(S.introDist ? s / S.introDist : 1);
      if (!S.flipDist) return 1;
      const q = clamp((s - S.introDist) / S.stepPx, 0, NLEAF - 1), j = Math.min(NLEAF - 2, Math.floor(q)), u = q - j;
      return 1 + j + sm(clamp((u - WIN[0]) / (WIN[1] - WIN[0]), 0, 1));
    }
    /* прокрутка, при которой состояние v стоит ровно: 0 — обложка (камера на треть пути, газета закрыта), 1 — разворот 2–3 сразу после входа, дальше по шагу */
    const sFor = v => v <= 0 ? Math.round(S.introDist * .3) : (scrolled() ? S.introDist + (v - 1) * S.stepPx : S.introDist);
    const yFor = v => Math.round(stageTop() + sFor(v));
    const jump = y => window.scrollTo({top: Math.round(y), behavior: 'instant'});     // «instant» — мимо html{scroll-behavior:smooth}

    /* ---------- вход и ход листов от прокрутки ---------- */
    /* камера: наклон, приближение и сдвиг ведёт прокрутка. Сцена разложена на камеры-двойники с теми же переменными (.np-cam: пол, стена и вещи, колонна, стекло, газета) — отдельные 3D-контексты в порядке рисования: пол < стена и вещи (стоят на полу) < колонна < стекло < газета.
       Плоскости разных групп не пересекаются при сортировке по глубине (в Chrome пересечение у кромки пола стирало кусок пола, а сотня пересекающихся плоскостей в одном контексте делала кадр в разы дороже); проекция у всех одна и та же при любом положении камеры */
    const camSet = (k, v) => cams.forEach(c => c.style.setProperty(k, v)), camClr = k => cams.forEach(c => c.style.removeProperty(k)), camCls = (a, b) => cams.forEach(c => { c.classList.add(a); c.classList.remove(b); });
    const rigSet = (k, v) => { rig.style.setProperty(k, v); if (rig2) rig2.style.setProperty(k, v); }, rigClr = k => { rig.style.removeProperty(k); if (rig2) rig2.style.removeProperty(k); };
    /* кадры «ваза + шар + книги» (Blender, углы rx = 54, 49, … 24°): по текущему наклону камеры нижний из двух соседних кадров показан целиком, верхний — с нарастающей непрозрачностью (без провала плотности при стыке) */
    const sFr = $$('.nr-sc', root).map(el => [+el.dataset.rx, el]).sort((a, b) => b[0] - a[0]); let sFrK = '';
    function blendStill(rx) {
      if (!sFr.length) return; let j = sFr.length - 1, f = 0;
      if (rx >= sFr[0][0]) j = -1; else if (rx > sFr[sFr.length - 1][0]) { j = 0; while (j + 1 < sFr.length && sFr[j + 1][0] >= rx) j++; f = (sFr[j][0] - rx) / (sFr[j][0] - sFr[j + 1][0]); }
      const o = sFr.map((_, i) => j < 0 ? (i ? 0 : 1) : j >= sFr.length - 1 && f === 0 ? (i === sFr.length - 1 ? 1 : 0) : i === j ? 1 : i === j + 1 ? +f.toFixed(3) : 0), k = o.join(',');
      if (k === sFrK) return; sFrK = k; sFr.forEach(([, el], i) => { el.style.opacity = o[i]; });
    }
    function applyCam(p) {
      const e = easeIO(clamp(p, 0, 1)); blendStill(p >= .999 ? 0 : lerp(54, 0, e));
      if (p >= .999) { camCls('is-flat', 'is-moving'); camClr('--rx'); camClr('--tz'); camClr('--ty'); rigClr('--rgz'); rigClr('--rgx'); rigClr('--rgy'); }
      else {
        camCls('is-moving', 'is-flat');
        camSet('--rx', lerp(54, 0, e).toFixed(2) + 'deg'); camSet('--tz', lerp(-170, 0, e).toFixed(1) + 'px'); camSet('--ty', lerp(70, 0, e).toFixed(1) + 'px');
        rigSet('--rgz', lerp(-4.2, 0, e).toFixed(2) + 'deg'); rigSet('--rgx', lerp(S.mode === 'single' ? 0 : S.pw * .2, 0, e).toFixed(1) + 'px'); rigSet('--rgy', lerp(-S.ph * .13, 0, e).toFixed(1) + 'px');
      }
      root.style.setProperty('--np-tf', clamp((.4 - p) / .22, 0, 1).toFixed(3)); /* заголовок гаснет по мере подъёма газеты, не наезжая на неё */
      const open = p >= .5; if (open !== root.classList.contains('is-open')) root.classList.toggle('is-open', open);
    }
    function progress() {
      if (reduced || !S.introDist) return 1;
      return clamp(scrollS() / S.introDist, 0, 1);
    }
    /* выход: после последнего разворота (и выдержки) сцена растворяется в цвет «Архива выпуска» (--np-exit-c), потом уезжает вверх; пока она растворена, кнопки под ней нажимать нельзя (.is-exit) */
    let lastXo = -1;
    function exitFade(s) {
      if (!exitEl || !S.exitDist) return;
      const xo = sm(clamp((s - S.introDist - S.flipDist - S.holdDist) / S.exitDist, 0, 1));
      if (Math.abs(xo - lastXo) < .004 && xo !== 0 && xo !== 1) return; lastXo = xo;
      exitEl.style.opacity = xo.toFixed(3); const ex = xo > .4; if (ex !== root.classList.contains('is-exit')) root.classList.toggle('is-exit', ex);
    }
    /* лист и камера — функция прокрутки. instant — без пружины (адрес, возврат на страницу, смена размера) */
    function drive(s, instant) {
      if (S.hand || S.drag) return;                                                    // лист в руке или доворачивается после отпускания — прокрутка его не перебивает
      if (!scrolled() && (S.cur > 1 || !S.introDist || s >= S.introDist)) return;      // телефон: от прокрутки откидывается только обложка во время входа; страницы — свайпом и кнопками
      const P = leafP(s); S.P = P; let ch = false;
      leaves.forEach(L => { const t = clamp(P - L.k, 0, 1); if (L.tf !== t) { L.tf = t; ch = true; } L.startAt = 0; if (instant) { L.f = t; L.v = 0; L.peel = L.tp = 0; } });
      const cur = Math.round(P); if (cur !== S.cur) { S.cur = cur; curChanged(); }
      if (instant) { paintAll(true); S.moving = false; updateUI(); } else if (ch) kick();
    }
    function tick(force, instant) {
      if (!alive) return; if (!root.isConnected) { destroy(); return; }
      const s = scrollS(); S.s = s; exitFade(s);
      const p = reduced || !S.introDist ? 1 : clamp(s / S.introDist, 0, 1);
      if (force || Math.abs(p - S.p) >= .0005 || (p !== S.p && (p === 0 || p === 1))) { S.p = p; applyCam(p); }
      drive(s, instant);
    }
    function curChanged() { updateUI(); syncInert(); hashSoon(); }
    function hashSoon() { clearTimeout(hashT); hashT = setTimeout(() => { if (alive) writeHash(); }, 280); }

    /* ---------- автоматический плавный ход: «Далее/Назад», точки, оглавление, клавиши, ссылки, «Открыть газету» (house.js: glide) ----------
       Страницу ведёт одна кривая (rAF, по реальному времени кадра); камера и листы считаются от прокрутки так же, как при колесе, — лист поворачивается тем же способом */
    const eIO = easeIO;                                                                // долгий ход: мягкий старт и мягкая остановка
    function glideStop() { if (glideRaf) { cancelAnimationFrame(glideRaf); glideRaf = 0; } goal = null; }
    function glide(y, g, o) {
      o = o || {}; if (A.motion && A.motion.cancelSmooth) A.motion.cancelSmooth();
      const mx = Math.max(0, document.documentElement.scrollHeight - window.innerHeight); y = Math.round(clamp(y, 0, mx));
      const y0 = window.pageYOffset, dist = y - y0; if (glideRaf) { cancelAnimationFrame(glideRaf); glideRaf = 0; }
      if (Math.abs(dist) < 2) { goal = null; tick(true); return; }
      const far = Math.abs(dist) > window.innerHeight * 1.2, dur = o.dur ? o.dur : clamp(1050 + Math.abs(dist) / window.innerHeight * 330, 1200, 4200), ease = o.ease ? o.ease : far ? eIO : eSoft; let t0 = 0;
      goal = g === undefined ? null : g; glideDir = goal === null ? 0 : Math.sign(goal - S.cur);
      const fr = ts => {
        glideRaf = 0; if (!alive) return; if (!t0) t0 = ts; const k = clamp((ts - t0) / dur, 0, 1);
        window.scrollTo({top: y0 + dist * ease(k), behavior: 'instant'}); tick();
        if (k < 1) glideRaf = requestAnimationFrame(fr); else { goal = null; window.scrollTo({top: y, behavior: 'instant'}); tick(true); }
      };
      glideRaf = requestAnimationFrame(fr);
    }
    /* вести страницу так, чтобы газета встала на состояние v (как toState в house.js) */
    function toState(v, o) {
      o = o || {}; S.hand = false; const y = yFor(v);
      if (o.instant || reduced) { glideStop(); jump(y); tick(true, true); } else glide(y, v);
    }
    /* переход на состояние s (0 … stepsMax). ПК — ведёт прокрутка (лист поворачивается вслед за ней); телефон — листы летят по очереди «веером» */
    function go(s, o) {
      o = o || {}; s = clamp(Math.round(s), 0, stepsMax()); if (S.ov && !o.keepOv) closeOv(true);
      if (scrolled()) { toState(s, o); if (!o.noHash) hashSoon(); return; }
      const from = S.cur; S.cur = s; S.hand = false;
      const inst = o.instant || reduced;
      const fwd = s > from, ks = leaves.filter(L => (L.k < s ? 1 : 0) !== L.tf).sort((a, b) => fwd ? a.k - b.k : b.k - a.k);
      const now = performance.now();
      leaves.forEach(L => { const t = L.k < s ? 1 : 0; if (inst) { L.f = L.tf = t; L.v = 0; L.peel = L.tp = 0; L.startAt = 0; } else { L.tp = 0; } });
      ks.forEach((L, i) => { L.tf = L.k < s ? 1 : 0; if (!inst) L.startAt = now + i * 110; });
      if (inst) { paintAll(true); fade(); } else { if (ks.length) S.moving = true; kick(); }
      syncInert();
      if (!o.noHash) writeHash();
      updateUI();
    }
    function fade() {                                                                  // «меньше движения»: смена страницы — растворением
      if (!reduced || !book.animate) return;
      try { book.animate([{opacity: .25}, {opacity: 1}], {duration: 240, easing: 'ease-out'}); } catch (e) {}
    }
    const spreadOf = cur => S.mode === 'spread' ? cur : (cur + 1) >> 1;                 // номер разворота (0 — обложка)
    const curFromSpread = sp => S.mode === 'spread' ? sp : (sp === 0 ? 0 : 2 * sp - 1);
    const goSpread = (sp, o) => go(curFromSpread(sp), o);
    const step = d => { const base = goal !== null ? goal : S.cur, t = base + d; if (t < 0 || t > stepsMax()) return; go(t); };
    /* камера над газетой (после входа): адреса, статья из архива, поиск по разделу */
    const toStageEnd = () => { glideStop(); jump(yFor(Math.max(1, S.cur))); tick(true, true); };
    const scrollToOpen = ms => { if (scrolled()) { go(Math.max(1, S.cur)); return; } glide(yFor(Math.max(1, S.cur)), undefined, {dur: ms || 1500}); };
    /* прокрутка остановилась посередине поворота (инерция, полоса прокрутки, касание) — лист доворачивается до ближайшего разворота сам, как при «Далее»: страница не «застревает» на полустранице (house.js: snapCheck) */
    function snapCheck() {
      if (!alive || glideRaf || S.hand || S.drag || S.ov || !scrolled() || window.__NP_SNAP === false) return;          // __NP_SNAP === false — только для проверок точных промежуточных положений
      const s = scrollS(); if (s < 1 || s > S.introDist + S.flipDist + 1) return;
      const P = leafP(s), v = clamp(sdir > 0 ? Math.ceil(P - .03) : sdir < 0 ? Math.floor(P + .03) : Math.round(P), 0, NLEAF);        // листок, оставленный посреди поворота, доворачивается туда, куда его вели: назад он не уходит
      if (Math.abs(P - v) > .03) go(v);
    }

    /* ---------- рука: перетаскивание листа, кромка следует за указателем ---------- */
    const spineX = () => { const r = book.getBoundingClientRect(); return S.mode === 'spread' ? r.left + r.width / 2 : r.left; };
    function pageZone(e) {                                                             // что под указателем: {dir: +1 вперёд / -1 назад, ux: доля от корешка, zone: у угла?}
      const r = book.getBoundingClientRect(), x = e.clientX, y = e.clientY;
      if (x < r.left - 2 || x > r.right + 2 || y < r.top || y > r.bottom) return null;
      if (S.mode === 'single') return {dir: 1, ux: (x - r.left) / r.width, corner: x > r.right - r.width * .2 && y > r.bottom - r.height * .3};
      const mid = r.left + r.width / 2, right = x >= mid;
      return {dir: right ? 1 : -1, ux: right ? (x - mid) / (r.width / 2) : (mid - x) / (r.width / 2), corner: (right ? x > r.right - r.width * .09 : x < r.left + r.width * .09) && y > r.top + r.height * .55};
    }
    const leafFor = dir => leaves[dir > 0 ? S.cur : S.cur - 1];
    function onDown(e) {
      if (e.button || S.ov || S.drag) return;
      if (e.target.closest('a,button,input,select,textarea,summary,label,[data-act]')) return;
      const z = pageZone(e); if (!z) return;
      S.drag = {id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, started: false, z, samples: [[e.timeStamp, e.clientX]], touch: e.pointerType === 'touch'};
    }
    function dragF(d, x) {
      if (S.mode === 'spread') {
        const g = clamp(d.g, .42, 1), c = clamp((x - spineX()) / (g * S.pw), -1, 1); return Math.acos(c) / Math.PI;
      }
      const dx = x - d.x0; return d.dir > 0 ? clamp(-dx / (S.pw * .85), 0, 1) : clamp(1 - dx / (S.pw * .85), 0, 1);
    }
    function onMove(e) {
      const d = S.drag;
      if (!d) { hoverPeel(e); return; }
      if (e.pointerId !== d.id) return;
      const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
      if (!d.started) {
        if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
        const dir = S.mode === 'single' ? (dx < 0 ? 1 : -1) : d.z.dir;
        const ok = Math.abs(dx) > Math.abs(dy) * 1.15 && ((S.mode === 'single') || (d.z.dir > 0 ? dx < 0 : dx > 0)) && (dir > 0 ? S.cur < stepsMax() : S.cur > 0);
        if (!ok) { if (Math.abs(dy) > 10 || d.touch) S.drag = null; return; }
        d.started = true; d.dir = dir; d.L = leafFor(dir); d.g = S.mode === 'spread' ? (dir > 0 ? (d.x0 - spineX()) / S.pw : (spineX() - d.x0) / S.pw) : 1;
        glideStop(); S.hand = true;                                                   // рука забирает лист: прокрутка и автоход его больше не ведут
        d.L.drag = true; d.L.tp = 0; d.L.startAt = 0; try { book.setPointerCapture(e.pointerId); } catch (er) {}
        root.classList.add('is-drag'); kick();
      }
      const L = d.L, f = dragF(d, e.clientX); L.v = (f - L.f) / Math.max(.008, (e.timeStamp - (d.samples[d.samples.length - 1][0])) / 1000) * .35 + L.v * .65; L.f = f;
      d.samples.push([e.timeStamp, e.clientX]); if (d.samples.length > 5) d.samples.shift(); d.f = f; paintAll(); e.preventDefault();
    }
    function onUp(e) {
      const d = S.drag; if (!d || (e && e.pointerId !== d.id)) return; S.drag = null; root.classList.remove('is-drag');
      if (!d.started) return;
      d.moved = true; setTimeout(() => { d.moved = false; }, 0); S.justDragged = true; setTimeout(() => { S.justDragged = false; }, 60);
      const L = d.L, sm_ = d.samples, a = sm_[0], b = sm_[sm_.length - 1]; let vx = b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) * 1000 : 0;
      if (e && e.timeStamp - b[0] > 90) vx = 0;                                       // рука остановилась перед отпусканием — скорости нет, решает положение листа             // px/с
      const vf = clamp((d.dir > 0 ? -vx : vx) / (S.pw * .85), -6, 6);                  // доля поворота в секунду «вперёд» относительно листа
      const flip = d.dir > 0 ? (L.f > .5 && vf > -.6) || vf > 1.1 : (L.f < .5 && vf > -.6) || vf > 1.1;
      L.drag = false;
      L.v = d.dir > 0 ? clamp(vf, -6, 6) : clamp(-vf, -6, 6);
      const to = d.dir > 0 ? (flip ? S.cur + 1 : S.cur) : (flip ? S.cur - 1 : S.cur);
      S.cur = clamp(to, 0, stepsMax()); S.hand = true;                                 // пружина доворачивает лист; прокрутка подхватит его, когда он встанет (settled)
      leaves.forEach(X => { if (X !== L) X.tf = X.k < S.cur ? 1 : 0; }); L.tf = L.k < S.cur ? 1 : 0; if (L.tf === 1) L.v = Math.abs(L.v) * (L.v < 0 ? 0 : 1); else L.v = -Math.abs(L.v) * (L.v > 0 ? 0 : 1);
      if (scrolled() && S.p >= .9) { const y = yFor(S.cur); if (Math.abs(y - window.pageYOffset) > 2) jump(y); }    // прокрутка встаёт на тот же разворот, чтобы колесо не «перелистало» обратно
      syncInert(); writeHash(); kick(); updateUI();
    }
    function hoverPeel(e) {                                                            // у нижнего угла страницы кромка приподнимается: «можно взять»
      if (e.pointerType !== 'mouse' || S.ov || S.drag || reduced) return;
      const z = pageZone(e); let target = null;
      if (z && z.corner) { const dir = z.dir; if (dir > 0 ? S.cur < stepsMax() : S.cur > 0) target = leafFor(dir); }
      let ch = false; leaves.forEach(L => { const t = L === target ? .75 : 0; if (L.tp !== t && !L.drag) { L.tp = t; ch = true; } });
      if (ch) kick(); root.classList.toggle('is-grab', !!(z && (z.corner || z.ux > .6)) && !!target);
    }
    function onClick(e) {
      if (S.justDragged) { e.preventDefault(); e.stopPropagation(); return; }
      if (e.target.closest('a,button,input,select,textarea,summary,label,[data-act]')) return;
      const z = pageZone(e); if (z && z.corner && !S.ov) step(z.dir);                   // щелчок по углу страницы — перевернуть
    }

    /* ---------- фильтр, оглавление, статус ---------- */
    const spreadsOf = cat => { const out = []; Object.keys(data.arts).forEach(id => { const a = data.arts[id]; if ((cat === 'all' || a.cat === cat) && a.sp && out.indexOf(a.sp) < 0) out.push(a.sp); }); return out.sort((x, y) => x - y); };
    function setFilter(cat, o) {
      o = o || {}; S.filter = cat; root.dataset.filter = cat;
      $$('[data-np-cat]', root).forEach(b => { const on = b.dataset.npCat === cat; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      const st = $('[data-np-status]', root), arts = Object.keys(data.arts).filter(id => cat === 'all' || data.arts[id].cat === cat), sps = spreadsOf(cat);
      $('[data-np-empty]', root).hidden = arts.length > 0;
      if (cat === 'all') st.hidden = true;
      else {
        const name = ($('[data-np-cat="' + cat + '"]', root) || {}).firstChild; const nm = name ? name.textContent : cat;
        st.innerHTML = esc('«' + nm + '»: ' + arts.length + ' ' + (arts.length === 1 ? 'материал' : arts.length < 5 ? 'материала' : 'материалов')) + (sps.length ? ' · ' + sps.map(sp => '<button type="button" data-np-sp="' + sp + '">стр. ' + (2 * sp) + '–' + (2 * sp + 1) + '</button>').join(' ') : '') + ' <button type="button" data-np-cat="all">' + AT('ui.x_news.k1', 'Сбросить') + '</button>';
        st.hidden = false;
      }
      if (!o.keep && cat !== 'all' && sps.length && sps.indexOf(spreadOf(S.cur)) < 0 && !(S.mode === 'single' && sps.indexOf(spreadOf(S.cur)) >= 0)) goSpread(sps.filter(x => x >= spreadOf(S.cur))[0] || sps[0], {noHash: false});
      if (o.hash !== false) writeHash();
    }
    function jumpTo(id, o) {
      const a = data.arts[id]; if (!a) return; o = o || {};
      if (!a.sp) { openArticle(id); return; }
      const sp = a.sp, was = spreadOf(S.cur);
      if (!scrolled() && S.p < .98) toStageEnd();
      goSpread(sp, {instant: o.instant});
      setTimeout(() => { $$('.np-art[data-id="' + id + '"]', book).forEach(x => { x.classList.remove('is-pulse'); void x.offsetWidth; x.classList.add('is-pulse'); }); }, o.instant ? 50 : (was === sp ? 30 : 1300));
    }

    /* ---------- интерфейс: индикатор, точки ---------- */
    const dots = $('[data-np-dots]', root), pgtxt = $('[data-np-pgtxt]', root);
    function rebuildDots() {
      dots.innerHTML = ''; const n = S.mode === 'spread' ? NLEAF + 1 : NPAGE;
      for (let i = 0; i < n; i++) { const b = el('button'); b.type = 'button'; b.dataset.npDot = i; b.setAttribute('aria-label', S.mode === 'spread' ? (i === 0 ? AT('ui.x_news.k2', 'Обложка') : i === NLEAF ? AT('ui.x_news.k3', 'Оборот, страница 12') : 'Страницы ' + (2 * i) + '–' + (2 * i + 1)) : 'Страница ' + (i + 1)); const li = el('li'); li.appendChild(b); dots.appendChild(li); }
    }
    function pageLabel() {
      if (S.mode === 'single') return 'Страница ' + (S.cur + 1) + ' из ' + NPAGE;
      if (S.cur === 0) return AT('ui.x_news.k2', 'Обложка'); if (S.cur === NLEAF) return AT('ui.x_news.k4', 'Оборот · стр. 12');
      return 'Стр. ' + (2 * S.cur) + '–' + (2 * S.cur + 1) + ' из ' + NPAGE;
    }
    function updateUI() {
      const t = pageLabel(); if (pgtxt.textContent !== t) pgtxt.textContent = t;
      $$('button', dots).forEach(b => { const on = +b.dataset.npDot === S.cur; b.classList.toggle('is-on', on); if (on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
      const pv = $('[data-np-step="-1"]', root), nx = $('[data-np-step="1"]', root), ae = document.activeElement; pv.disabled = S.cur <= 0; nx.disabled = S.cur >= stepsMax();
      if (nx.disabled && ae === nx) { try { pv.focus({preventScroll: true}); } catch (e) {} } else if (pv.disabled && ae === pv) { try { nx.focus({preventScroll: true}); } catch (e) {} }          // кнопка, на которой стоял фокус, стала недоступной (край газеты) — фокус переходит к соседней: клавиши внутри газеты продолжают работать
    }
    function writeHash() {
      let h = '';
      if (S.cur > 0 && (S.p >= .98 || S.cur > 1)) h = '#s' + spreadOf(S.cur);
      if (S.ov) h = '#read-' + S.ov;
      if (h === S.hash) return; S.hash = h;
      try { history.replaceState(history.state, '', location.pathname + location.search + h); } catch (e) {}
    }

    /* ---------- чтение статьи поверх газеты ---------- */
    const ov = $('[data-np-ov]', root); let ovOpener = null;
    function ovHTML(a) {
      const rel = a.rel || {};
      return '<div class="np-ov-sheet" role="dialog" aria-modal="true" aria-labelledby="np-ov-t" tabindex="-1">' +
        '<button class="np-ov-x" type="button" data-np-close aria-label="' + AT('ui.x_explore.k7', 'Закрыть') + '"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
        '<div class="np-ov-mast"><span>АСТРЕЯ</span><span>' + esc(a.dateText) + '</span></div>' +
        '<div class="np-meta"><span class="np-tag"><i></i>' + esc(a.catName) + '</span></div>' +
        '<h2 id="np-ov-t">' + esc(a.title) + '</h2><p class="np-ov-dek">' + esc(a.excerpt) + '</p>' +
        '<div class="np-ov-body">' + a.body.map(p => '<p>' + esc(p) + '</p>').join('') + '</div>' +
        '<div class="np-ov-act">' + (a.cta ? '<a class="np-btn" href="' + esc(a.cta.href) + '" ' + a.cta.attrs + '>' + esc(a.cta.label) + ' <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>' : '') +
        (a.sp ? '<button class="np-lnk" type="button" data-np-back>К газете · стр. ' + esc(a.pg) + '</button>' : '<button class="np-lnk" type="button" data-np-close>' + AT('ui.news.k1', AT('ui.news.k1', 'К газете')) + '</button>') +
        '<a class="np-lnk" href="' + esc(a.url) + '" data-track="news_open_page">' + AT('ui.news.k2', AT('ui.news.k2', 'Отдельной страницей')) + '</a></div>' +
        ((rel.products && rel.products.length) ? '<div class="np-ov-rel"><div><h3>' + AT('ui.news.k3', AT('ui.news.k3', 'Товары по теме')) + '</h3><ul>' + rel.products.map(p => '<li><a href="' + esc(p.href) + '">' + esc(p.name) + '<small>' + esc(p.brand) + '</small></a></li>').join('') + '</ul></div></div>' : '') +
        ((rel.events && rel.events.length) ? '<div class="np-ov-rel"><div><h3>' + AT('ui.news.k4', AT('ui.news.k4', 'Мероприятия по теме')) + '</h3><ul>' + rel.events.map(e => '<li><a href="' + esc(e.href) + '">' + esc(e.title) + '<small>' + esc(e.date) + ' · ' + esc(e.city) + '</small></a></li>').join('') + '</ul></div></div>' : '') +
        '</div>';
    }
    function openArticle(id, opener) {
      const a = data.arts[id]; if (!a) return; if (S.ov) closeOv(true);
      glideStop();
      ovOpener = opener || document.activeElement; S.ov = id; ov.innerHTML = ovHTML(a); ov.hidden = false;
      const sheet = $('.np-ov-sheet', ov); if (opener && opener.getBoundingClientRect) { const r = opener.getBoundingClientRect(); sheet.style.setProperty('--ox', (r.left + r.width / 2) / window.innerWidth * 100 + '%'); sheet.style.setProperty('--oy', (r.top + r.height / 2) / window.innerHeight * 100 + '%'); }
      requestAnimationFrame(() => { ov.classList.add('is-in'); try { sheet.focus({preventScroll: true}); } catch (e) {} });
      document.body.classList.add('np-reading'); writeHash();
      if (A.track) A.track('news_read', {id});
    }
    function closeOv(quick) {
      if (!S.ov) return; const id = S.ov; S.ov = null; ov.classList.remove('is-in');
      const done = () => { ov.hidden = true; ov.innerHTML = ''; document.body.classList.remove('np-reading'); };
      if (quick || reduced) done(); else setTimeout(done, 380);
      if (ovOpener && ovOpener.focus && ovOpener.isConnected) { try { ovOpener.focus({preventScroll: true}); } catch (e) {} }
      writeHash();
    }

    /* ---------- события ---------- */
    root.addEventListener('click', e => {
      const t = e.target;
      const open = t.closest('[data-np-open]');
      if (open && !(e.metaKey || e.ctrlKey || e.shiftKey || e.button)) {
        const jump = open.hasAttribute('data-np-jump');
        e.preventDefault(); if (jump) { toc(false); jumpTo(open.dataset.npOpen); } else openArticle(open.dataset.npOpen, open); return;
      }
      const show = t.closest('[data-np-show]'); if (show) { e.preventDefault(); jumpTo(show.dataset.npShow); return; }
      const st = t.closest('[data-np-step]'); if (st) { step(+st.dataset.npStep); return; }
      const dot = t.closest('[data-np-dot]'); if (dot) { go(+dot.dataset.npDot); return; }
      const cat = t.closest('[data-np-cat]'); if (cat) { setFilter(cat.dataset.npCat); return; }
      const sp = t.closest('[data-np-sp]'); if (sp) { goSpread(+sp.dataset.npSp); return; }
      const g0 = t.closest('[data-np-go]'); if (g0) { go(+g0.dataset.npGo); return; }
      if (t.closest('[data-np-skip]')) { scrollToOpen(); return; }
      if (t.closest('[data-np-tocbtn]')) { toc(); return; }
      if (t.closest('[data-np-back]')) { const id = S.ov; closeOv(); if (id) jumpTo(id); return; }
      if (t.closest('[data-np-close]') || t === ov) { closeOv(); return; }
    }, sig);
    root.addEventListener('click', onClick, {capture: true, signal: ac.signal});
    function toc(force) { const p = $('[data-np-toc]', root), b = $('.np-tocbtn', root), open = force === undefined ? p.hidden : force; p.hidden = !open; b.setAttribute('aria-expanded', open ? 'true' : 'false'); }
    book.addEventListener('pointerdown', onDown, sig);
    window.addEventListener('pointermove', e => { if (!root.isConnected) { destroy(); return; } onMove(e); }, {signal: ac.signal, passive: false});
    window.addEventListener('pointerup', onUp, sig); window.addEventListener('pointercancel', onUp, sig);
    book.addEventListener('pointerleave', () => { if (!S.drag && leaves.some(L => L.tp)) { leaves.forEach(L => { L.tp = 0; }); kick(); } }, sig);
    function onScroll() {
      const yy = window.pageYOffset; if (Math.abs(yy - sY) > 1) sdir = yy > sY ? 1 : -1; sY = yy;
      if (!scrollRaf) scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; tick(); });
      clearTimeout(snapT); snapT = setTimeout(snapCheck, 170);
    }
    window.addEventListener('scroll', onScroll, {signal: ac.signal, passive: true});
    /* шапка прозрачная, пока на экране стол; когда сцена ушла вверх — обычная (html.np-past) */
    const hdrMode = () => document.documentElement.classList.toggle('np-past', stage.getBoundingClientRect().bottom < S.hh + 10);
    window.addEventListener('scroll', hdrMode, {signal: ac.signal, passive: true}); window.addEventListener('resize', hdrMode, {signal: ac.signal}); hdrMode();
    window.addEventListener('resize', () => { if (!root.isConnected) { destroy(); return; } clearTimeout(S.rt); S.rt = setTimeout(relayout, 120); }, sig);
    /* колесо в газете ведёт листы вслед за рукой тем же ходом, что «Далее»/«Назад» (house.js: жест колеса): один жест — один разворот; жест — серия событий с паузами меньше 130 мс (щелчки подряд, инерция трекпада);
       пока лист идёт, события гасятся; следующий разворот — после паузы и после остановки листа; смена направления — всегда новый жест (хвост инерции знак не меняет). Край газеты (первый разворот вверх, последний вниз), камера
       на входе, выход и всё, что вне диапазона листания, — обычная прокрутка: колесо не перехватывается, страница не «залипает» */
    const wg = {t: 0, fired: false, dir: 0, rc: 0};
    window.addEventListener('wheel', e => {
      if (!alive) return; if (!root.isConnected) { destroy(); return; }
      if (e.ctrlKey || e.defaultPrevented || !scrolled() || S.ov || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (e.target.closest && e.target.closest('.np-toc, .np-ov')) return;            // над оглавлением и статьёй колесо принадлежит им
      const s = scrollS(); if (s < S.introDist - 2 || s > S.introDist + S.flipDist + 2) return;
      let dy = e.deltaY; if (e.deltaMode === 1) dy *= 34; else if (e.deltaMode === 2) dy *= window.innerHeight;
      if (!dy) return;
      const dir = dy > 0 ? 1 : -1, base = goal !== null ? goal : S.cur, now = performance.now();
      if ((dir > 0 && base >= NLEAF) || (dir < 0 && base <= 1)) return;                // край газеты — обычная прокрутка (вверх с первого разворота — назад к камере)
      if (Math.abs(dy) < 3) {                                                          // хвост инерции трекпада — шум: пока жест или лист идёт, гасим, в покое не трогаем
        if (glideRaf || now - wg.t < 450) { e.preventDefault(); e.__npStep = true; }
        return;
      }
      e.preventDefault(); e.__npStep = true;
      if (A.motion && A.motion.cancelSmooth) A.motion.cancelSmooth();
      const fresh = now - wg.t > GESTURE_GAP;
      const opp = wg.dir !== 0 && dir !== wg.dir; wg.rc = opp ? wg.rc + 1 : 0;
      const rev = opp && !fresh && (Math.abs(dy) >= 6 || wg.rc >= 2);                  // «вверх» после «вниз» — это рука, а не хвост: листаем назад сразу, от текущей цели
      if (fresh || rev) { wg.fired = false; wg.dir = dir; wg.rc = 0; } else if (!wg.dir) wg.dir = dir;
      wg.t = now;
      if (wg.fired && !fresh && !rev) return;                                          // этот жест уже листнул разворот
      if (glideRaf && (glideDir === 0 || dir === glideDir)) return;                    // лист идёт в ту же сторону — ждём его конца; в обратную — разворачиваем сразу
      wg.fired = true; step(dir);
    }, {capture: true, passive: false, signal: ac.signal});
    window.addEventListener('wheel', e => { if (!e.__npStep) glideStop(); }, {passive: true, signal: ac.signal});          // рука на колесе — автоход уступает (кроме колеса, которым листают: оно само запускает следующий ход)
    window.addEventListener('touchstart', glideStop, {passive: true, signal: ac.signal});
    window.addEventListener('pointerdown', e => { if (e.target === document.documentElement) glideStop(); }, sig);        // полоса прокрутки
    /* клавиши: ← → — пока газета на экране; PageUp/PageDown/Home/End — внутри газеты (как у журнала: ←/→/PageUp/PageDown листают, Home — первый разворот, End — последний); Esc — оглавление и статья.
       Клавиши прокрутки вне газеты прерывают автоход */
    window.addEventListener('keydown', e => {
      if (!root.isConnected) { destroy(); return; }
      if (glideRaf && /^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End| )$/.test(e.key) && !(e.target && e.target.closest && e.target.closest('[data-np]'))) glideStop();
      if (e.key === 'Escape') { if (S.ov) { e.preventDefault(); closeOv(); } else if (!$('[data-np-toc]', root).hidden) { toc(false); $('.np-tocbtn', root).focus(); } return; }
      if (S.ov || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const t = e.target; if (t && t.closest && t.closest('input,textarea,select,[contenteditable],.np-toc')) return;
      const inside = !!(t && t.closest && t.closest('[data-np]')) && t !== document.body;
      const arrows = e.key === 'ArrowLeft' || e.key === 'ArrowRight', paging = /^(PageUp|PageDown|Home|End)$/.test(e.key);
      if (!arrows && !(paging && inside)) return;
      const r = stage.getBoundingClientRect(); if (arrows && !inside && (S.p < .9 || r.bottom < window.innerHeight * .35 || r.top > window.innerHeight * .5)) return;      // газета должна быть на экране
      e.preventDefault();
      if (e.key === 'ArrowRight' || e.key === 'PageDown') step(1);
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') step(-1);
      else if (e.key === 'Home') go(S.mode === 'spread' ? 1 : 0);
      else go(stepsMax());
    }, sig);
    window.addEventListener('hashchange', () => { if (root.isConnected) applyHash(true); }, sig);
    window.addEventListener('popstate', () => { if (root.isConnected) applyHash(true); }, sig);
    ov.addEventListener('keydown', e => {                                                // фокус не выходит из чтения
      if (e.key !== 'Tab') return; const f = $$('a[href],button:not([disabled])', ov).filter(x => x.offsetParent !== null); if (!f.length) return;
      const a = f[0], b = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
    }, sig);

    /* ---------- адрес: #s3 · #a-n4 · #read-n4 · #newspaper/N (как #magazine/N у журнала) · ?cat= ---------- */
    function applyHash(live) {
      const h = location.hash || ''; let m;
      if ((m = /^#read-(\w+)$/.exec(h)) && data.arts[m[1]]) { const a = data.arts[m[1]]; if (a.sp) goSpread(a.sp, {instant: true, noHash: true}); else if (S.p < 1) toStageEnd(); if (S.ov !== m[1]) openArticle(m[1]); return true; }
      if ((m = /^#a-(\w+)$/.exec(h)) && data.arts[m[1]]) { jumpTo(m[1], {instant: !live}); return true; }
      if ((m = /^#s(\d)$/.exec(h)) && +m[1] <= NLEAF) { goSpread(+m[1], {instant: !live, noHash: true}); S.hash = h; return true; }
      if ((m = /^#(?:newspaper|magazine)(?:\/(\d+))?$/.exec(h))) { const v = clamp(m[1] === undefined ? 1 : parseInt(m[1], 10), 0, NLEAF); goSpread(v, {instant: !live}); return true; }
      return false;
    }

    /* автоподгонка текста: страница сама меряет своё содержимое и, если оно не помещается над колонтитулом (врезка налезает на текст, колонки обрезаны),
       уменьшает шрифт страницы шагами по 3 % (--fit, не ниже 0,8) — текст всегда как можно крупнее, но ничего не вылезает и не «уезжает» */
    function fitPages() {
      if (!alive) return;
      $$('.np-pg', book).forEach(pg => {
        const foot = pg.querySelector('.np-foot');
        if (S.mode !== 'spread' || !foot) { pg.style.removeProperty('--fit'); return; }
        const absTop = e0 => { let y = 0, e = e0; while (e && e !== pg) { y += e.offsetTop; e = e.offsetParent; } return y; };
        const over = () => {
          const lim = foot.offsetTop - 2; let worst = -1e9;
          pg.querySelectorAll('p,h1,h2,h3,li,figure,img,a.np-btn,a.np-lnk,.np-brief,table,blockquote,form,.np-big,.np-fig-pct').forEach(e => { if (!foot.contains(e)) worst = Math.max(worst, absTop(e) + e.offsetHeight); });
          if (worst > lim + 1) return true;
          if ($$('.np-cols', pg).some(c => c.scrollWidth > c.clientWidth + 2)) return true;
          if ($$('.np-art,.np-col,.np-expert,.np-poster,.np-coupon,.np-back,.np-sm', pg).some(c => c.scrollHeight > c.clientHeight + 1)) return true;       // блок не вмещает своё содержимое — оно налезает на соседний
          const br = pg.querySelector('.np-brief');
          return !!br && $$('.np-art,.np-body,.np-act,.np-plist', pg).some(e => !br.contains(e) && !e.contains(br) && absTop(e) + e.offsetHeight > absTop(br) + 1);
        };
        let fit = 1; pg.style.setProperty('--fit', '1');
        for (let i = 0; i < 8 && fit > .8 && over(); i++) { fit = +(fit - .03).toFixed(2); pg.style.setProperty('--fit', String(fit)); }
      });
      leaves.forEach(L => { if (L.strips) dropStrips(L); });
    }

    function relayout() {
      if (!alive) return;
      const keep = S.cur, rest = !glideRaf && !S.hand && leaves.every(L => L.f === 0 || L.f === 1), wasScrolled = scrolled(), changed = measure();
      if (changed) { const sp = S.mode === 'spread' ? (S.cur + 1) >> 1 : S.cur; S.cur = S.mode === 'spread' ? clamp(sp, 0, NLEAF) : (sp === 0 ? 0 : 2 * sp - 1); build(); rebuildDots(); }
      else { leaves.forEach(L => { if (L.strips) dropStrips(L); }); paintAll(true); }
      fitPages();
      if (scrolled() && rest && !changed && wasScrolled && keep >= 1 && S.p >= .999) { const y = yFor(keep); if (Math.abs(y - window.pageYOffset) > 2) jump(y); }      // высота окна изменилась — шаг прокрутки другой: остаёмся на том же развороте
      S.p = progress(); applyCam(S.p); tick(true, true); updateUI();
    }
    function destroy() {
      alive = false; ac.abort(); cancelAnimationFrame(raf); cancelAnimationFrame(glideRaf); cancelAnimationFrame(scrollRaf); clearTimeout(idleT); clearTimeout(S.rt); clearTimeout(snapT); clearTimeout(hashT);
      document.body.classList.remove('np-reading'); document.documentElement.classList.remove('np-past'); if (inst && inst.root === root) inst = null;
    }

    /* ---------- старт ---------- */
    measure(); build(); rebuildDots(); fitPages();
    const cat0 = new URLSearchParams(location.search).get('cat');
    const hashed = applyHash(false);
    S.p = progress(); applyCam(S.p); tick(true, true);
    if (!scrolled() && S.cur === 0 && S.p >= .999 && !hashed) go(1, {noHash: true, instant: true});          // телефон/без входа: камера уже над газетой — обложка откинута
    if (cat0 && $('[data-np-cat="' + cat0 + '"]', root)) setFilter(cat0, {keep: false, hash: false}); else setFilter('all', {hash: false});
    updateUI(); syncInert(true);
    const lazy = () => { if (!alive) return; fitPages(); paintAll(true); };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(lazy);
    return {root, destroy, go, goSpread, step, setFilter, openArticle, closeOv, state: () => ({sdir, mode: S.mode, cur: S.cur, p: S.p, P: S.P, s: S.s, filter: S.filter, ov: S.ov, pw: S.pw, ph: S.ph, moving: S.moving || !!glideRaf, glide: !!glideRaf, stepPx: S.stepPx, intro: S.introDist, flip: S.flipDist, hold: S.holdDist, exit: S.exitDist, bend: leaves.filter(L => L.el.classList.contains('is-bend')).length, f: leaves.map(L => +L.f.toFixed(3))}), leaves: () => leaves, relayout, scrollFor: yFor};
  }

  function init() {
    if (inst) { inst.destroy(); inst = null; }
    const root = $('[data-np]'); if (!root) return;
    const ok = window.CSS && CSS.supports && CSS.supports('transform-style', 'preserve-3d') && CSS.supports('backface-visibility', 'hidden') && $('#np-data');
    if (!ok) { root.setAttribute('data-np-fallback', ''); return; }
    inst = create(root); A.news = inst;
  }
  const prev = A.pages.news; A.pages.news = function (r) { if ($('[data-np]')) init(); else if (prev) prev(r); };
  /* переход без перезагрузки подменяет страницу, а скрипт остаётся: при каждой смене страницы снимаем слушатели прошлой газеты (как off[] у house.js) */
  const prevInit = A.initPage; A.initPage = function () { const r = prevInit ? prevInit.apply(this, arguments) : undefined; if (inst && !inst.root.isConnected) { inst.destroy(); inst = null; } return r; };
  if (document.body && document.body.getAttribute('data-page') === 'news' && A.initDone) init();
})();
