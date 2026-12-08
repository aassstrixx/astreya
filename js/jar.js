/* jar.js — первый экран главной: закреплённая сцена со скролл-анимацией (секция #arch-story, data/redesign.json → jar.arch).
   Секция в несколько экранов высотой, внутри — закреплённая сцена (sticky). Положение прокрутки внутри секции (0…1) — это положение камеры на заранее отрендеренном пути (Blender, tools/jar-render/hall_story.py):
   вниз — вперёд, вверх — обратная перемотка. Камера «наезд с отъездом» от крупной баночки по центру (заставка с полоской «Листайте») к готовому кадру; баночка раскручивается, уходит на подиум и встаёт там одна,
   затем поверх встаёт герой (заголовок, кнопки, панель «Почему выбирают Астрею?»).

   Как рисуется (js/jar-gl.js, WebGL2) — и почему картинка не «дребезжит» и не мылится в движении:
   • зал — ключевые кадры (60 штук, 1920×1080 / 900×1600) с картами глубины; для любого положения прокрутки два соседних кадра перепроецируются на камеру этого положения (дорожка камеры из Blender)
     и сливаются. Никакого смешивания «картинка в картинку»: предметы не раздваиваются, кромки резкие, камера движется непрерывно, а не шагает от кадра к кадру. Набор кадров один, без «лёгких»
     уровней: в движении тот же резкий кадр, что и в покое;
   • в покое сцена стоит там, где остановили прокрутку (к ближайшему ключевому кадру её не подтягивает: это «подталкивало» баночку сразу после остановки; резкость между ключами — 95–100 % от резкости на самом кадре);
   • баночка — отдельный слой (canvas .ar-jar-cv, второй WebGL-контекст): спрайт баночки без этикетки (Blender) ставится по настоящей проекции её центра на камеру, а надписи этикетки рисуются поверх
     по геометрии цилиндра — баночка вращается плавно при любом положении прокрутки, не шагает от спрайта к спрайту и не ползёт относительно фона;
   • каменный шар — часть кадров зала (запечён из того же камня, что и гора); на сайте от него остаётся только положение в готовом кадре — вокруг него встают орбиты логотипов (jar.arch.sphere);
   • движение ведёт «пружина» с критическим затуханием: нет рывка на старте и мягкая остановка без «щелчка»; в цикле нет чтения вёрстки, CSS-переменные пишутся только при изменении;
   • загрузка: первый кадр, его глубина и спрайт — сразу; остальное «от грубого к тонкому» с окном впереди по ходу движения; в видеопамяти держатся ближайшие к положению кадры (остальные —
     в виде сжатых файлов и разворачиваются по требованию); слабое устройство: регулятор нагрузки уменьшает холст.
   Сцена показывается при любых настройках устройства («уменьшить движение», экономия трафика) — по решению заказчика; без JS или без WebGL2 её нет (остаётся прежний герой).
   Интерфейс от прогресса p: --cue («Листайте» и виньетка гаснут с первой прокруткой), --h1…--h3 (герой), классы body.arch-hide / arch-nav / arch-top / arch-live (шапка уходит на время кино,
   возвращается к финалу; кнопки героя нажимаются, только когда видны). Файл загружается только на главной и только пока jar.enabled = true (data/redesign.json). */
(function () {
  'use strict';
  const A = window.Astreya || {};
  /* Защита от цикла падений: iOS убивает вкладку по нехватке памяти и тут же перезагружает её (после нескольких раз — страница «Возникла повторяющаяся проблема»).
     Пока вкладка на экране, в sessionStorage лежит «идёт» (run); при уходе со страницы или в фон — «закончено». Если при загрузке осталось «идёт» — прошлая загрузка оборвалась на экране:
     включаем облегчённый режим на всю сессию (A.lite): пролёт остаётся, но кадры — окном (по 1 с каждой стороны) вместо всех 49, у героя окно кадров минимальное и холст меньше; память вдвое меньше, траектория та же.
     ?lite=1 включает режим для проверки, ?lite=0 снимает. */
  (function guard() {
    let lite = false;
    try {
      const ss = window.sessionStorage, q = /[?&]lite=([01])/.exec(location.search), st = JSON.parse(ss.getItem('astreya-boot') || 'null') || {};
      lite = ss.getItem('astreya-lite') === '1';
      A.crashed = !!(st.run && Date.now() - (st.t || 0) < 600000);          // прошлая загрузка оборвалась на экране (читает журнал вылетов ниже: к этому моменту «идёт» уже перезаписано)
      let nc = +(ss.getItem('astreya-crashes') || 0); if (A.crashed) { nc++; ss.setItem('astreya-crashes', String(nc)); }
      if (!lite && A.crashed) lite = true;
      /* второй обрыв подряд: анимацию на этом устройстве не тянем — статичный зал и лента страниц (без WebGL, цикл падений «повторно возникла проблема» невозможен). ?nogl=1 включает режим, ?nogl=0 снимает.
         Счётчик обнуляется, если страница продержалась на экране 45 с без обрыва */
      const qn = /[?&]nogl=([01])/.exec(location.search); A.nogl = qn ? qn[1] === '1' : nc >= 2; A.crashN = nc;
      if (qn && qn[1] === '0') { ss.removeItem('astreya-crashes'); A.nogl = false; }
      if (A.nogl) { const rd = document.querySelector('.house-reader'); if (rd) { rd.removeAttribute('data-m'); rd.removeAttribute('data-fly'); } }          // читалка без пролёта: прежняя лента страниц (js/house.js читает эти атрибуты при старте)
      setTimeout(() => { try { if (document.visibilityState === 'visible') ss.removeItem('astreya-crashes'); } catch (e) { /* — */ } }, 45000);
      if (q) lite = q[1] === '1';
      if (lite) ss.setItem('astreya-lite', '1'); else ss.removeItem('astreya-lite');
      const mark = run => { try { ss.setItem('astreya-boot', JSON.stringify({run, t: Date.now()})); } catch (e) { /* — */ } };
      mark(document.visibilityState !== 'hidden');
      document.addEventListener('visibilitychange', () => mark(document.visibilityState === 'visible'));
      window.addEventListener('pagehide', () => mark(false));
    } catch (e) { /* без sessionStorage — защиты нет */ }
    A.lite = lite;
  })();
  /* Журнал для разбора вылетов: короткая лента последних действий (тапы, свайпы, позиции прокрутки, состояние движков, потеря контекста WebGL) в sessionStorage. Если вкладка оборвалась на экране
     (то же условие, что у облегчённого режима), лента прошлого запуска переезжает в localStorage (astreya:crashlog, последние 3 вылета) и уходит событием crash_prev. Показать: адрес с ?diag=1 —
     вверху страницы появляется текст (журнал вылетов и текущего запуска), его можно сфотографировать или скопировать. На работу страницы не влияет: запись — раз в 0,4 с, до 70 строк. */
  (function diag() {
    let ss = null, ls = null; try { ss = window.sessionStorage; ls = window.localStorage; } catch (e) { /* — */ }
    const KEY = 'astreya-bc', CL = 'astreya:crashlog', t0 = performance.now();
    let buf = [], crashed = false;
    try {
      crashed = !!A.crashed;
      const prev = JSON.parse(ss.getItem(KEY) || '[]');
      if (crashed && prev.length && ls) { const l = JSON.parse(ls.getItem(CL) || '[]'); l.push({at: new Date().toISOString(), ev: prev.slice(-70)}); ls.setItem(CL, JSON.stringify(l.slice(-3))); if (A.track) A.track('crash_prev', {last: JSON.stringify(prev.slice(-6)).slice(0, 400)}); }
    } catch (e) { /* — */ }
    let ft = 0;
    const flush = () => { ft = 0; try { ss && ss.setItem(KEY, JSON.stringify(buf)); } catch (e) { /* — */ } };
    const bc = A.bc = (tag, d) => { buf.push([Math.round((performance.now() - t0) / 100) / 10, tag, d === undefined ? '' : String(d).slice(0, 48)]); if (buf.length > 70) buf.splice(0, buf.length - 70); if (!ft) ft = setTimeout(flush, 400); };
    bc('boot', [innerWidth + 'x' + innerHeight, 'dpr' + (window.devicePixelRatio || 1), 'dm' + (navigator.deviceMemory || '?'), A.lite ? 'lite' : 'full', crashed ? 'after-crash' : ''].join(' '));
    document.addEventListener('visibilitychange', () => { bc('vis', document.visibilityState); flush(); });
    window.addEventListener('pagehide', () => { bc('pagehide'); flush(); });
    window.addEventListener('error', e => bc('err', (e.message || '') + ' ' + ((e.filename || '').split('/').pop()) + ':' + (e.lineno || '')));
    const lab = el => { const e = el && el.closest && el.closest('button,a,[data-act],.leaf,.hr-stage,canvas,input'); return e ? (e.tagName.toLowerCase() + (e.id ? '#' + e.id : e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : '') + (e.getAttribute('data-act') ? '[' + e.getAttribute('data-act') + ']' : '')) : (el && el.tagName ? el.tagName.toLowerCase() : '?'); };
    document.addEventListener('click', e => bc('tap', lab(e.target)), true);
    let tx = 0, ty = 0, tt = 0;
    document.addEventListener('touchstart', e => { const t = e.touches[0]; if (t) { tx = t.clientX; ty = t.clientY; tt = performance.now(); } }, {passive: true, capture: true});
    document.addEventListener('touchend', e => { const t = e.changedTouches[0]; if (!t) return; const dx = Math.round(t.clientX - tx), dy = Math.round(t.clientY - ty); if (Math.abs(dx) > 40 || Math.abs(dy) > 40) bc('swipe', dx + ',' + dy + ' ' + Math.round(performance.now() - tt) + 'ms ' + lab(e.target)); }, {passive: true, capture: true});
    let sT = 0;
    window.addEventListener('scroll', () => {
      const n = performance.now(); if (n - sT < 600) return; sT = n;
      let r = ''; try { const j = A.jar, a = j && j.arch && j.arch.state && j.arch.state(), f = j && j.fly && j.fly.state && j.fly.state(); r = ' h' + (a ? a.resident + '/' + a.lows : '-') + ' f' + (f ? f.resident + '/' + f.lows : '-'); } catch (e) { /* — */ }
      bc('y', Math.round(window.pageYOffset) + r);
    }, {passive: true});
    {
      const show = () => {
        if (document.getElementById('astreya-diag')) return;
        const pre = document.createElement('pre'); pre.id = 'astreya-diag';
        pre.style.cssText = 'position:fixed;left:0;right:0;top:0;max-height:62vh;overflow:auto;margin:0;padding:8px 10px;z-index:2147483647;background:rgba(0,0,0,.86);color:#9fe;font:10px/1.35 ui-monospace,Menlo,monospace;white-space:pre-wrap;word-break:break-all';
        const fmt = ev => ev.map(r => r.join(' ')).join('\n');
        const render = () => { let o = 'Астрея · журнал · ' + (A.lite ? 'облегчённый' : 'полный') + '\n'; try { const l = JSON.parse(ls.getItem(CL) || '[]'); o += l.length ? 'ВЫЛЕТЫ (' + l.length + '):\n' + l.map(c => '— ' + c.at + '\n' + fmt(c.ev.slice(-30))).join('\n') + '\n' : 'вылетов не записано\n'; } catch (e) { /* — */ } pre.textContent = o + 'ТЕКУЩИЙ ЗАПУСК:\n' + fmt(buf.slice(-40)); };
        render(); const x = document.createElement('button'); x.textContent = 'закрыть'; x.style.cssText = 'position:sticky;float:right;top:0;font:11px sans-serif'; x.onclick = () => { clearInterval(iv); pre.remove(); }; pre.prepend(x);
        const iv = setInterval(() => { const sc = pre.scrollTop; render(); pre.prepend(x); pre.scrollTop = sc; }, 1500); document.body.appendChild(pre);
      };
      const diagOn = /[?&]diag=1/.test(location.search);
      if (diagOn) { if (document.body) show(); else document.addEventListener('DOMContentLoaded', show); }
      /* после обрыва вкладки — короткая плашка внизу: страница перезапустилась, включён облегчённый режим (или без анимации); «Отчёт» открывает журнал (его можно сфотографировать и прислать) */
      if (crashed && !diagOn) {
        const toast = () => {
          if (!document.body) return;
          const t = document.createElement('div'); t.setAttribute('role', 'status');
          t.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:2147483000;display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 12px;border-radius:14px;background:rgba(11,26,51,.92);color:#fff;font:13px/1.3 system-ui,-apple-system,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3)';
          const m = document.createElement('span'); m.textContent = A.nogl ? 'Страница перезапустилась. Включён режим без анимации.' : 'Страница перезапустилась. Включён облегчённый режим.';
          const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Отчёт'; b.style.cssText = 'flex:none;border:0;border-radius:10px;padding:7px 11px;font:600 12px system-ui,sans-serif;background:#f4ecda;color:#0b1a33';
          b.onclick = () => { t.remove(); show(); };
          t.append(m, b); document.body.appendChild(t); setTimeout(() => t.remove(), 14000);
        };
        if (document.body) setTimeout(toast, 1500); else document.addEventListener('DOMContentLoaded', () => setTimeout(toast, 1500));
      }
    }
  })();
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  /* «хвост» сцены героя: на телефоне читалка наезжает на конец сцены не на 100lvh, а на 100lvh + хвост (css/house.css), и сцена героя стоит на месте, пока её холсты гаснут над кадром пролёта.
     Раньше сцена уезжала вверх в тот же момент, а холсты сдвигались обратно из JS (--hy): на iOS прокрутка идёт мимо главного потока, сдвиг запаздывал, и поверх кадра пролёта на 1–3 кадра
     висел второй, смещённый слой (двойное изображение — «шторка»). Хвост меряется по вёрстке: конец закреплённой сцены минус верх читалки (на ПК — 0) */
  function heroTail(root, stage) {
    const rd = document.getElementById('house-reader'); if (!rd || !root.classList.contains('is-house')) return 0;
    const sy = window.scrollY || window.pageYOffset || 0, st = stage || root.firstElementChild;
    const end = root.getBoundingClientRect().top + sy + root.offsetHeight - (st ? st.clientHeight : innerHeight), rt = rd.getBoundingClientRect().top + sy;
    return clamp(Math.round(end - rt), 0, root.offsetHeight);
  }
  const ease = x => x * x * (3 - 2 * x);
  const pad = i => String(i).padStart(3, '0');
  const portraitMQ = window.matchMedia('(max-aspect-ratio: 11/10)');
  const OMEGA = 24;           // жёсткость пружины, 1/с: отставание при равномерной прокрутке ≈ 2/OMEGA ≈ 0,08 с, остановка (до 2 %) ≈ 0,25 с
  const IDLE_TAIL = 150;      // мс после остановки прокрутки, пока цикл ещё идёт (пружина доводит кадр до точного положения)
  const FAST_ON = 30, FAST_OFF = 12;   // ключевых кадров в секунду: быстрее FAST_ON — «взмах»: тяжёлые полные кадры не разворачиваем и не грузим в видеопамять (их уже не успеть, а загрузка гасит кадры анимации), картинка идёт по уменьшенным копиям; медленнее FAST_OFF — снова обычная работа
  const FAST_ON_PF = 30, FAST_OFF_PF = 12;   // пролёт на телефоне: при обычной прокрутке пальцем (≈ 15–20 ключей/с) кадры остаются полными, копии — только на настоящем взмахе
  const FAST_ON_P = 9, FAST_OFF_P = 3;   // то же для телефона (портретный кадр): взмах начинается уже при ≈ 9 ключах в секунду — обычная прокрутка пальцем идёт по уменьшенным копиям, полные кадры подтягиваются, когда движение замедлилось (каждая загрузка полного кадра в видеопамять на iPhone — 10–30 мс главного потока, т. е. пропущенные кадры)
  const UP_GAP_P = 70, UP_GAP_LOW = 40, UP_GAP_F = 34;          // UP_GAP_F — пролёт: окно ±8 должно обновляться быстрее, чем камера его съедает (≈ 29 ключей/с)        // мс: на телефоне в движении загрузка в видеопамять — не чаще одной за этот промежуток (полный кадр / уменьшенная копия во «взмахе»): раньше копии всех кадров пролёта грузились по одной за каждый кадр анимации ровно во время первого пролёта
  const GOV_PHONE = false;    // регулятор нагрузки на телефоне выключен: с 73f86cc он на деле не работал (см. ниже), и весь телефонный профиль (холст ≈ 1 млн пикселей, окно ключей, копии) проверен именно так; слабые телефоны страхует A.lite, а не падающее разрешение
  const MOVING = 0.04;        // ключевых кадров в секунду: быстрее — идёт движение (включается сглаживание кромок)
  /* КЛАСС УСТРОЙСТВА (ПК и ноутбуки; телефон идёт своим профилем). Раньше сайт одинаково работал на мощном ПК с экраном 144 Гц и на слабом ноутбуке с 60 Гц: холст до 2,1 млн пикселей, шесть тяжёлых кадров в очереди загрузки, тот же порог «взмаха».
     high — как прежде; mid — встроенная графика, ≤ 4 ядер или ≤ 4 ГБ памяти: холст ≤ 1,6 млн пикселей, окно ключей ±4, загрузка кадров в видеопамять в движении не чаще раза в UP_GAP_W мс, «взмах» (картинка по уменьшенным копиям) раньше;
     low — программный рендер или Intel HD/UHD при ≤ 4 ядрах: холст ≤ 1,1 млн, окно ±3, кромки в 7 шагов с самого начала. Дальше регулятор нагрузки подстраивает уже по факту кадров (и для mid/low может опускаться ниже 0,8).
     ?tier=high|mid|low — принудительно (проверка на своём компьютере); ?diag=1 показывает класс и причину. */
  /* ОДИН пробный контекст WebGL2 на всю страницу: видеокарта (для класса устройства) и наличие WebGL2. Раньше при старте создавались два одноразовых контекста (оценка класса и проверка glOk) —
     каждое создание контекста на Windows/ANGLE стоит десятки миллисекунд главного потока (журнал ?diag=1 владельца: loaf 677 мс на старте, из них 258 мс «блок» в jar.js) */
  let probeRes = null;
  function glProbe() {
    if (probeRes) return probeRes;
    probeRes = {ok: false, gpu: ''};
    try {
      const c = document.createElement('canvas'); let g = c.getContext('webgl2'); probeRes.ok = !!g; if (!g) g = c.getContext('webgl');
      const e = g && g.getExtension('WEBGL_debug_renderer_info'); probeRes.gpu = e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL) || '') : '';
      const l = g && g.getExtension('WEBGL_lose_context'); if (l) l.loseContext();
    } catch (e) { /* — */ }
    return probeRes;
  }
  /* ПРОФИЛЬ УСТРОЙСТВА (PERFORMANCE-V2, этап 3). Раньше «мощное устройство» (RICH, а с ним и хранение всех 49 ключей пролёта в видеопамяти, ≈ 0,5–1 ГБ) определялось в том числе через deviceMemory ≥ 8, но браузер
     не показывает больше 8, и «8» говорят и ноутбуки со встроенной графикой, и флагманские телефоны. Теперь четыре независимые величины:
       cpu    — вычислительная производительность: по числу логических процессоров (weak ≤ 4, mid 5–7, strong ≥ 8);
       gpu    — тип графического адаптера по строке WEBGL_debug_renderer_info: discrete / integrated / mobile / software / unknown (по умолчанию — unknown: неизвестное считается небезопасным);
       mem    — доступная информация о памяти: deviceMemory (null — браузер не сообщает: Safari, Firefox);
       vramMB — допустимая нагрузка на видеопамять = бюджет текстур страницы; из него следует режим хранения кадров (allres: все ключи пролёта лежат целиком — только с бюджетом ≥ 1000 МБ).
     Intel Iris Xe / UHD / HD, AMD Radeon Graphics / Vega, Apple, мобильные Mali / Adreno / Apple GPU, программный рендер и неизвестная графика НЕ считаются дискретными: для них — окно кадров (RES), а не все 49.
     Класс tier (high/mid/low: размер холста, окно, пороги) определяется как раньше — он настроен по замерам владельца на ноутбуке Intel UHD; изменился только допуск к режиму «все кадры целиком».
     Принудительно (?tier=high|mid|low) — как раньше: ?tier=high включает и режим «все кадры» (если память ≥ 8 ГБ), чтобы его можно было проверить на своём компьютере. */
  function gpuKind(g) {
    g = String(g || ''); if (!g) return 'unknown';
    if (/swiftshader|llvmpipe|softpipe|lavapipe|software|microsoft basic|basic render/i.test(g)) return 'software';
    if (/mali|adreno|powervr|videocore|tegra|xclipse|immortalis|maleoon|apple gpu|qualcomm|snapdragon/i.test(g)) return 'mobile';
    if (/geforce\s*(mx|gt\s?\d)|quadro\s*(nvs|p?[1-4]\d{2}\b)/i.test(g)) return 'integrated';                                // видеокарты начального уровня (MX, GT 7xx/10xx): ведут себя как встроенная графика
    if (/nvidia|geforce|quadro|titan|tesla|rtx|gtx/i.test(g)) return 'discrete';
    if (/radeon\s*(\(tm\)\s*)?(rx|pro|vii|r[579]\b|hd\s?\d{4})|firepro|amd.*\b(rx|w[5-7]\d{3})\b|radeon\s*\(tm\)\s*rx/i.test(g)) return 'discrete';
    if (/intel.*\barc\b.*\b[ab]\d{3}\b/i.test(g)) return 'discrete';                                                           // Arc A/B-серии; «Intel Arc Graphics» без номера — встроенная графика Core Ultra
    if (/intel|uhd|iris|hd graphics|vega|radeon|apple|ati\b|amd/i.test(g)) return 'integrated';
    return 'unknown';
  }
  /* iOS / iPadOS: в Safari нет deviceMemory, тип видеокарты скрыт («Apple GPU» или пусто), hardwareConcurrency бывает урезан, а вкладку система убивает по памяти (см. защиту от цикла падений выше). iPad в режиме «сайт для компьютера» называет себя Mac (MacIntel) —
     его выдаёт только сенсорный экран (maxTouchPoints > 1). */
  function isIOS(ua, platform, touch) { return /iPhone|iPad|iPod/.test(ua || '') || (platform === 'MacIntel' && touch > 1); }
  /* КЛАСС ТЕЛЕФОНА (PERFORMANCE-V2, телефоны): строится от памяти и надёжности, а не от скорости. Память iPhone неизвестна, поэтому по умолчанию — консервативный mid; «low» — старые экраны (iPhone ≤ 8 с 2–3 ГБ: длинная сторона ≤ 736 пикселей) и ≤ 2 потока;
     «high» автоматически только там, где память сообщается и велика (Android Chrome: deviceMemory ≥ 6 и ≥ 6 потоков); iPhone «high» только по ?tier=high. После сбоя вкладки (A.lite) — low. */
  function phoneClass(inp, ios) {
    const sw = inp.sw || 0, sh = inp.sh || 0, maxS = Math.max(sw, sh), cores = inp.cores || 0, mem = inp.mem || null;
    if (inp.lite) return ['low', 'после сбоя вкладки'];
    if (ios) {
      if (cores && cores <= 2) return ['low', 'iOS, ≤ 2 потока'];
      if (maxS && maxS <= 736) return ['low', 'iOS, экран ≤ 736 px (iPhone ≤ 8: 2–3 ГБ)'];
      return ['mid', 'iOS: память неизвестна — осторожно'];
    }
    if (mem !== null) { if (mem <= 3) return ['low', 'память ≤ 3 ГБ']; if (mem >= 6 && (!cores || cores >= 6)) return ['high', 'память ≥ 6 ГБ, ≥ 6 потоков']; return ['mid', 'память ' + mem + ' ГБ']; }
    if (cores && cores <= 4) return ['low', 'память неизвестна, ≤ 4 потока'];
    return ['mid', 'память неизвестна'];
  }
  function deviceProfile(inp) {
    const why = [], q = /[?&]tier=(high|mid|low)\b/.exec(inp.search || ''), cores = inp.cores || 4, mem = inp.mem || null, gpu = inp.gpu || '';
    const ios = isIOS(inp.ua, inp.platform, inp.touch);
    const kind = gpuKind(gpu), cpu = cores <= 4 ? 'weak' : cores < 8 ? 'mid' : 'strong';
    let tier = 'high', forced = false;
    if (q) { tier = q[1]; forced = true; why.push('?tier'); }
    else if (inp.phone) why.push('телефон');          // телефон идёт своим профилем (PHONE / портретный кадр): класс tier ему не нужен, свой класс — pclass (ниже)
    else if (ios) { tier = 'mid'; why.push('iPadOS: память неизвестна — класс mid'); }          // iPad: канвас и окно как у mid, пока не доказано обратное (?tier=high)
    else {
      /* КЛАСС ПО ВИДЕОКАРТЕ (третий проход, замеры владельца на физическом слабом ноутбуке: Intel UHD Graphics, 8 потоков, 8 ГБ, экран ≈ 30 Гц). Раньше «встроенная графика при ≥ 6 потоках и ≥ 8 ГБ» считалась high (по более раннему замеру) —
         на этом ноутбуке в классе high кадры были 20–27 к/с, p95 67–267 мс, а в low — стабильно 29–30 к/с (потолок экрана). Число потоков и ОЗУ не говорят о мощности видеокарты, поэтому:
           • программный рендер и Intel UHD / HD Graphics (кроме Iris Xe, Arc) — low при любом числе потоков и памяти;
           • остальная встроенная и мобильная графика (Iris Xe, Arc встроенная, Radeon Graphics, Vega, MX, Mali, Adreno…) — не выше mid;
           • high — дискретная видеокарта, Apple (Apple Silicon, Safari прячет строку: «Apple GPU») и неизвестная графика (оптимистично: дальше работает измерительная адаптация, она понижает класс по фактическим кадрам). */
      const soft = kind === 'software', weakIntel = /intel/i.test(gpu) && /hd graphics|uhd/i.test(gpu), apple = /apple/i.test(gpu), igpu = (kind === 'integrated' || kind === 'mobile') && !apple;
      why.push('cores' + cores, 'mem' + (mem || '?'), gpu.slice(0, 40) || 'gpu?');
      if (soft || weakIntel) tier = 'low';
      else if (cores <= 4 || (mem !== null && mem <= 4) || igpu) tier = 'mid';
    }
    /* память измерительной адаптации (см. demoteTier): прошлый заход понизил класс по фактическим кадрам — начинаем сразу с него (не выше записанного); принудительный ?tier=, телефон и iPad память не читают */
    if (!forced && !inp.phone && !ios && inp.memo && inp.memo.t && ['high', 'mid', 'low'].indexOf(inp.memo.t) > ['high', 'mid', 'low'].indexOf(tier)) { tier = inp.memo.t; why.push('память: ' + inp.memo.t); }
    /* допустимая нагрузка на видеопамять, МБ: дискретная видеокарта при ≥ 8 ГБ ОЗУ и ≥ 6 потоках — 1100; без этих условий — 500; встроенная — 380 (260 при малой/неизвестной памяти); мобильная, программная и неизвестная — 260 */
    let vramMB = kind === 'discrete' ? (mem !== null && mem >= 8 && cores >= 6 ? 1100 : 500) : kind === 'integrated' ? (mem !== null && mem >= 8 ? 380 : 260) : 260;
    if (forced && tier === 'high') vramMB = (mem || 4) >= 8 ? 1100 : 500;          // ?tier=high — проверка режима «все кадры» на любом компьютере (как раньше: при памяти ≥ 8 ГБ)
    if (tier !== 'high' && vramMB > 500) vramMB = 500;                                    // класс mid/low никогда не держит все кадры
    let pclass, pwhy = '';
    if (forced) { pclass = tier; pwhy = '?tier'; }
    else if (inp.phone || ios) { const r = phoneClass(inp, ios); pclass = r[0]; pwhy = r[1]; }
    else pclass = tier;                                                                   // узкое окно на компьютере берёт телефонные наборы кадров: класс как у компьютера
    return {tier, forced, cpu, cores, gpuKind: kind, gpu, mem, vramMB, rich: tier === 'high' && vramMB >= 1000 && !inp.noRich, ios, phone: !!inp.phone, pclass, pwhy, why};
  }
  A.deviceProfile = deviceProfile;          // чистая функция: для проверок (tools/check-perf-v2.js) и разбора
  const DEV = (() => {
    const phone = (() => { try { return matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 520; } catch (e) { return false; } })();
    let memo = null; try { if (/[?&]tierreset=1\b/.test(location.search)) localStorage.removeItem('astreya-tier'); else { const m = JSON.parse(localStorage.getItem('astreya-tier') || 'null'); if (m && Date.now() - m.at < 432e5) memo = m; } } catch (e) { /* — */ }
    try { return deviceProfile({memo, search: location.search, cores: navigator.hardwareConcurrency, mem: navigator.deviceMemory, gpu: glProbe().gpu, phone, ua: navigator.userAgent, platform: navigator.platform, touch: navigator.maxTouchPoints, sw: screen.width, sh: screen.height, dpr: window.devicePixelRatio, lite: !!A.lite, noRich: (phone || isIOS(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)) && !/[?&]tier=high\b/.test(location.search)}); }          // телефон: мобильная графика не бывает «мощной» (раньше флагман с 8 ГБ получал все 49 ключей в видеопамяти — страницы убивались iOS/Android по памяти)
    catch (e) { return {tier: 'high', forced: false, cpu: 'mid', cores: 4, gpuKind: 'unknown', gpu: '', mem: null, vramMB: 260, rich: false, ios: false, phone: false, pclass: 'mid', pwhy: 'ошибка определения', why: ['ошибка определения']}; }
  })();
  let TIER = DEV.tier;                       // let: измерительная адаптация может понизить класс на ходу (demoteTier); всё, что от него зависит, читает его в момент использования
  const TIER_WHY = DEV.why;
  A.tier = TIER; A.device = DEV;
  /* запись журнала обрезается до 48 знаков: сначала то, что применено (класс, тип видеокарты, бюджет видеопамяти, режим), потом причины и видеокарта отдельными строками */
  if (A.bc) { A.bc('tier', TIER + (DEV.forced ? ' (?tier)' : '') + ' · ' + DEV.gpuKind + ' · vram' + DEV.vramMB + ' · ' + (DEV.rich ? 'ALLRES' : 'окно')); A.bc('why', TIER_WHY.join(' ')); A.bc('gpu', DEV.gpu || 'неизвестна'); if (DEV.phone || DEV.ios) A.bc('phone', (DEV.ios ? 'iOS ' : '') + 'класс ' + DEV.pclass + ': ' + DEV.pwhy); }
  let WEAK = TIER !== 'high';               // ПК и ноутбуки класса mid/low
  /* ЧАСТОТА ЭКРАНА (третий проход). Журнал владельца с физического слабого ноутбука: «hz кадр экрана 32,6–33 мс» — экран (или режим питания браузера) отдаёт ≈ 30 кадров/с. Регулятор нагрузки при этом считал каждый кадр «медленным»
     (бюджет 16,7 мс, порог 23 мс) и сразу опускал холст героя и пролёта до дна 0,62 («gov hero по памяти 0.62 e7», «gov fly по памяти 0.62 e7») — качество падало зря: кадры 33 мс и были потолком экрана.
     Замер теперь честный и тихий: раунд по 40 кадров requestAnimationFrame идёт, только когда страница ничего не делает (диспетчер: прокрутки и вступления нет, герой дорисован и не разворачивает кадры), а не по таймеру
     (под нагрузкой интервал растёт и не говорит про экран); берём 25-й процентиль интервалов (одиночные «догоняющие» короткие кадры после зависания его не портят). Раунд с 25-м процентилем ≥ 28 мс — «медленный»;
     два таких раунда подряд — экран ≈ 30 Гц (A.dispSlow, A.dispMs): цель регулятора и пороги адаптации класса считаются от этого интервала. Раунд с < 24 мс — экран быстрый, замер окончен. Результат помнится сутки (localStorage astreya-disp):
     экран не меняется между заходами, повторное открытие начинается уже с верной целью. Пока частота неизвестна, кадры, идущие ровно по ≈ 33 мс (≥ 75 % последних 40 в движении), считаются потолком экрана, а не лагом (A.dispGuess). */
  (function probeDisplay() {
    A.dispSlow = false; A.dispMs = 0; A.dispKnown = false;
    try { const m = JSON.parse(localStorage.getItem('astreya-disp') || 'null'); if (m && m.ms > 0 && Date.now() - m.at < 864e5 && !/[?&]disp=0\b/.test(location.search)) { A.dispMs = m.ms; A.dispSlow = m.ms >= 28; A.dispKnown = true; if (A.bc) A.bc('hz', 'из памяти ' + m.ms + ' мс' + (A.dispSlow ? ' (экран ≈ 30 Гц)' : '')); return; } } catch (e) { /* — */ }
    let slowRounds = 0, tries = 0; const t0 = performance.now(), q25 = a => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length * 0.25)]; };
    const save = () => { try { localStorage.setItem('astreya-disp', JSON.stringify({ms: A.dispMs, at: Date.now()})); } catch (e) { /* — */ } };
    const quiet = () => document.visibilityState === 'visible' && (!A.perf || !A.perf.quiet || A.perf.quiet(700));
    const later = d => setTimeout(round, d);
    function round() {
      if (A.dispKnown) return;
      if (performance.now() - t0 > 60000) { A.dispKnown = true; return; }             // так и не было тишины за минуту: экран считаем быстрым (как раньше), не гадаем
      if (!quiet()) return later(1500);
      const a = []; let last = 0;
      const f = t => {
        if (!quiet() && a.length < 40) { return later(1500); }                           // посреди раунда началась работа — раунд не считается
        if (last) a.push(t - last); last = t;
        if (a.length < 40) return requestAnimationFrame(f);
        tries++; const q = q25(a), ms = Math.round(q * 10) / 10;
        if (A.bc) A.bc('hz', 'кадр экрана ' + ms + ' мс (раунд ' + tries + ')');
        if (ms < 24) { A.dispMs = ms; A.dispSlow = false; A.dispKnown = true; save(); return; }
        slowRounds++; A.dispMs = ms;
        if (slowRounds >= 2) { A.dispSlow = true; A.dispKnown = true; if (A.bc) A.bc('hz', 'экран ≈ 30 Гц: цель регулятора 33 мс'); save(); return; }
        later(2500);
      };
      requestAnimationFrame(f);
    }
    A.dispProbe = () => later(0);                       // для проверок: запустить раунд сейчас
    later(2500);
  })();
  /* цель кадра для регулятора и порогов адаптации: измеренный интервал экрана (≈ 30 Гц → 33 мс), иначе 16,7 мс */
  /* ИЗМЕРИТЕЛЬНАЯ АДАПТАЦИЯ КЛАССА (третий проход, п. 2). Автоопределение по строке видеокарты ошибается (неизвестная графика, Safari, драйвер, режим питания): класс должен поправляться по фактическим кадрам, без перезагрузки.
       • Первые секунды: окно с 1,5 до 4,5 с после первого кадра героя (стартовые блокировки позади, вступление ещё играет): если 95-й процентиль кадра > порога или ≥ 25 % кадров дольше порога — класс на ступень ниже (high → mid → low).
         Порог — от измеренной частоты экрана: max(40 мс, 1,4 × цель), то есть на экране 30 Гц кадры по 33 мс «лагом» не считаются.
       • В движении: регулятор нагрузки дошёл до дна (холст и кромки на минимуме), а кадры всё ещё дольше цели в 2 × govSlow кадров подряд — тоже ступень вниз.
       • Класс понижается ТОЛЬКО вниз и не чаще раза за решение; новые значения (бюджет холста, окно ключей, лимиты) вступают в силу на следующем движении (стартовый масштаб applyLearned), а не посреди текущего: раннее решение при активной прокрутке ждёт покоя.
       • Результат — в localStorage astreya-tier на 12 часов: повторное открытие сразу начинается с нужного класса (deviceProfile читает память). ?tier=… принудителен и память не читает и не пишет; ?tierreset=1 — стереть память.
       • Не касается телефона и iPad (у них свой класс — pclass) и режима «все кадры» (RICH — по типу видеокарты). */
  const TIER_ORDER = ['high', 'mid', 'low'];
  function demoteTier(why, atRest, n) {
    if (DEV.forced || PHONE || DEV.ios) return false;
    const i = TIER_ORDER.indexOf(TIER); if (i < 0 || i >= TIER_ORDER.length - 1) return false;
    if (atRest && A.perf && A.perf.scrolling && A.perf.scrolling() && (n || 0) < 24) { setTimeout(() => demoteTier(why, true, (n || 0) + 1), 500); return true; }          // идёт прокрутка — применим в покое
    const from = TIER; TIER = TIER_ORDER[i + 1]; WEAK = true; RES[0] = TIER === 'low' ? 3 : 4; A.tier = TIER; DEV.tier = TIER; (DEV.demoted = DEV.demoted || []).push(from + ' → ' + TIER + ': ' + why);
    try { localStorage.setItem('astreya-tier', JSON.stringify({t: TIER, at: Date.now(), why})); } catch (e) { /* — */ }
    if (A.bc) { A.bc('tier', from + ' → ' + TIER + ' (измерение)'); A.bc('why', why); }
    ctrls.forEach(c => { try { c.retune && c.retune(); } catch (e) { /* — */ } });
    return true;
  }
  let tierWatchOn = false;
  function tierWatch() {
    if (tierWatchOn || DEV.forced || PHONE || DEV.ios || TIER === 'low') return; tierWatchOn = true;
    const t0 = performance.now(), a = []; let last = 0, hiddenSeen = false;
    const f = t => {
      const el = t - t0;
      if (document.hidden) hiddenSeen = true;
      if (last && el >= 1500 && el <= 4500 && !document.hidden) a.push(t - last);
      last = t;
      if (el < 4600) return requestAnimationFrame(f);
      if (hiddenSeen) { if (A.bc) A.bc('watch', 'вкладка пряталась — решение не принимаем'); return; }
      const b = dispBudget(), thr = Math.max(40, b * 1.4);
      if (a.length < 20) {                                                          // за 3 с меньше 20 кадров — это уже средний кадр дольше 150 мс: страница не успевает, даже не набрав выборки
        const mean = 3000 / Math.max(1, a.length); if (A.bc) A.bc('watch', 'кадров в окне ' + a.length + ' (средний ≈ ' + Math.round(mean) + ' мс)');
        if (mean > thr) demoteTier('первые секунды: всего ' + a.length + ' кадров за 3 с (средний ≈ ' + Math.round(mean) + ' мс при цели ' + Math.round(b) + ' мс)', true);
        return;
      }
      const s = a.slice().sort((x, y) => x - y), p95 = s[Math.floor(s.length * 0.95)], share = a.filter(x => x > thr).length / a.length;
      if (A.bc) A.bc('watch', 'p95 ' + Math.round(p95) + ' мс, дольше ' + Math.round(thr) + ' мс: ' + Math.round(share * 100) + ' %');
      if (p95 > thr || share >= 0.25) demoteTier('первые секунды: p95 кадра ' + Math.round(p95) + ' мс при цели ' + Math.round(b) + ' мс, доля кадров дольше ' + Math.round(thr) + ' мс — ' + Math.round(share * 100) + ' %', true);
    };
    requestAnimationFrame(f);
  }
  const dispBudget = () => A.dispKnown ? (A.dispSlow ? Math.max(28, A.dispMs || 33.3) : 16.67) : (A.dispGuess ? 33.3 : 16.67);
  A.dispBudget = dispBudget; A.demoteTier = demoteTier;          // для проверок (tools/check-perf-v2.js)
  const TIER_PX = {high: 2.1e6, mid: 1.6e6, low: 1.1e6};       // пикселей на холсте героя
  const UP_GAP_FW = 60;      // мощный ПК: пролёт, пока листают героя — одна заливка ключа не чаще раза в 60 мс (49 ключей ≈ 3 с вместо пачки за 0,7 с)
  const UP_GAP_H = 18;       // мощный ПК: в движении тяжёлая заливка в видеопамять — не чаще раза в 18 мс (раньше — в каждом кадре: на первом заходе, пока ключи ещё заливаются, это давало рваные кадры и на 144 Гц)
  const UP_GAP_W = 50, FAST_ON_W = 16, FAST_OFF_W = 6;      // слабый ПК: загрузка в видеопамять в движении — не чаще раза в 50 мс; «взмах» начинается с 16 ключей/с (на мощном — с 30)
  /* НАСТРОЙКА ПАРАЛЛЕЛИЗМА И СТАРТОВОГО КАЧЕСТВА — один объект (PERFORMANCE-V2, этапы 4 и 7). Числа — стартовые, для испытаний на реальных компьютерах; менять здесь, а не по коду.
       lanes     — сетевых запросов одновременно у движка (раньше 14 на ПК и 8 на телефоне при HTTP/2: на слабом ноутбуке десятки ответов разом = десятки Blob и разворачиваний в одном потоке);
       decoders  — одновременных разворачиваний ключа в ImageBitmap → текстуру (раньше 3 на ПК и 2 на телефоне); lowDec — то же для уменьшенных копий (малы, идут в стороне);
       preload   — запросов, пока второй движок только предзагружает данные (без WebGL): пока основная сцена ещё что-то качает — половина (но не меньше 1), как только пользователь подъехал (срочная подготовка) — все; upq — сколько развёрнутых кадров ждут заливки в видеопамять
                   (больше — копятся ImageBitmap и память);
       res       — стартовый масштаб холста, который включается с началом движения (в покое холст по-прежнему полный: restoreQ возвращает 1,0); edge — шаги уточнения кромок (1 — сразу 7);
       govSlow   — сколько подряд медленных кадров движения нужно регулятору нагрузки, чтобы шагнуть ниже (раньше везде 24 — на слабом ноутбуке это ≈ 1,5 с рывков до первой реакции).
     ?perf=lanes:6,dec:2,low:1,pre:3,upq:4,res:0.85,gov:12 — переопределение для замеров (только для текущего профиля; телефон дополнительно hwin / fwin — окна героя и пролёта, px — пикселей холста, stride — копии через N ключей). */
  const CFG = {
    pc: {high: {lanes: 8, decoders: 3, lowDec: 2, preload: 4, upq: 6, res: 1, edge: 0, govSlow: 24},
         mid:  {lanes: 4, decoders: 2, lowDec: 1, preload: 4, upq: 3, res: 0.9, edge: 0, govSlow: 16},
         low:  {lanes: 4, decoders: 1, lowDec: 1, preload: 4, upq: 2, res: 0.82, edge: 1, govSlow: 12}},
    /* ТЕЛЕФОНЫ И ПЛАНШЕТЫ (портретный набор кадров). Класс — DEV.pclass (deviceProfile → phoneClass): от памяти и надёжности, не от скорости (iOS убивает вкладку по памяти; у iPhone память неизвестна → по умолчанию mid).
       Раньше для всех телефонов: 8 запросов, 2 разворачивания, холст ≤ 1,0 млн пикселей, окно героя ±3 и пролёта ±8. Теперь (запросы режем слабо: сжатые файлы — всего ≈ 18 МБ Blob и память не едят, а узкие «полосы» в замере задерживали данные пролёта; память держат окна, копии, разворачивания, очередь заливки и бюджет холста):
       heroWin / flyWin — окно полных ключей героя / пролёта в видеопамяти (по обе стороны от положения); px — бюджет пикселей холста (итог при любом DPR: на DPR 3 канвас = px, а не экран × 9);
       stride — уменьшенные копии героя через столько ключей (3 — реже: меньше видеопамяти). Регулятор нагрузки на телефоне выключен (GOV_PHONE), поэтому снижение разрешения — статическое, по классу (px), без скачков в движении; после сбоя вкладки (A.lite) значения ещё ниже. */
    ph: {high: {lanes: 8, decoders: 2, lowDec: 1, preload: 4, upq: 2, heroWin: 3, flyWin: 8, px: 1.0e6, stride: 2, res: 1, edge: 0, govSlow: 12},
         mid:  {lanes: 6, decoders: 2, lowDec: 1, preload: 4, upq: 2, heroWin: 3, flyWin: 6, px: 0.9e6, stride: 2, res: 1, edge: 0, govSlow: 12},
         low:  {lanes: 4, decoders: 1, lowDec: 1, preload: 3, upq: 1, heroWin: 2, flyWin: 4, px: 0.75e6, stride: 3, res: 1, edge: 0, govSlow: 12}},
    grow: {start: 3, step: 4, everyMs: 220}                                                                // пролёт после активации: окно ключей в видеопамяти растёт от ±3 шагами по 4 (раз в 220 мс простоя), а не заливается разом
  };
  (function () { const m = /[?&]perf=([\w:.,]+)/.exec(location.search); if (!m) return; const o = {}; m[1].split(',').forEach(kv => { const a = kv.split(':'); o[a[0]] = parseFloat(a[1]); });
    const set = (c, k, n) => { if (isFinite(o[n])) c[k] = o[n]; }; [CFG.pc[TIER], CFG.ph[DEV.pclass || 'mid']].forEach(c => { set(c, 'heroWin', 'hwin'); set(c, 'flyWin', 'fwin'); set(c, 'px', 'px'); set(c, 'stride', 'stride'); set(c, 'lanes', 'lanes'); set(c, 'decoders', 'dec'); set(c, 'lowDec', 'low'); set(c, 'preload', 'pre'); set(c, 'upq', 'upq'); set(c, 'res', 'res'); set(c, 'govSlow', 'gov'); }); })();
  const PROF = portrait => portrait ? CFG.ph[DEV.pclass || 'mid'] : CFG.pc[TIER];
  const RES = [TIER === 'low' ? 3 : TIER === 'mid' ? 4 : 5, A.lite ? 1 : CFG.ph[DEV.pclass || 'mid'].heroWin];         // сколько ключевых кадров по обе стороны от положения держим в видеопамяти: [компьютер, телефон]
  const K1 = 12;                              // телефон, пролёт: столько первых ключей грузится и во время прокрутки героя, остальные — в паузах (и сразу, как читалка входит в сцену)
  /* уменьшенные копии всех кадров (всегда в видеопамяти; во взмах картинка идёт по ним): ширина цвета, высота цвета, ширина и высота глубины (0 — глубина в натуральном размере: тогда полный кадр берёт её же и держит только цвет), ширина спрайта баночки.
     Они должны быть почти неотличимы от полных кадров (мелкие копии давали «мыло» и ступеньки на кромках): на мощных устройствах (≥ 8 ГБ памяти) цвет 1280×720 и глубина целиком (≈ 350 МБ), иначе 960×540 и глубина 640×360 (≈ 180 МБ); телефон — 450×800 / 540×960 */
  /* «Мощное устройство» (RICH): режим «ключи целиком + крупные уменьшенные копии» только по профилю DEV (дискретная видеокарта и достаточный бюджет видеопамяти; см. deviceProfile выше). Раньше — любое с deviceMemory ≥ 8,
     и «8» говорили слабые ноутбуки со встроенной графикой (диагностика владельца: Intel UHD, dm8): для них включались копии героя 1280×720 с глубиной целиком (≈ 350 МБ) и ВСЕ 49 ключей пролёта в видеопамяти
     (≈ 500 МБ; в журнале «f49» уже на 15-й секунде) — на первом заходе всё это заливалось в видеопамять во время прокрутки: рваная картинка. Для остальных — окно ключей, копии 960×540 и глубина 640×360. */
  const RICH = DEV.rich;
  const PHONE = (() => { try { return matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 520; } catch (e) { return false; } })();          // телефон (в том числе повёрнутый набок): холст не больше портретного бюджета — ориентация экрана не должна удваивать видеопамять
  const LOWSZ = [RICH ? [1280, 720, 0, 0, 640] : [960, 540, 640, 360, 480], RICH ? [540, 960, 0, 0, 480] : [300, 533, 300, 533, 360]];      // телефон: на 8 ГБ — цвет 540×960 и вся глубина (≈ 210 МБ), иначе 450×800 и глубина 300×533 (≈ 125 МБ)
  let ctrl = null, ctrls = [];       // ctrls — все сцены страницы (на главной одна: #arch-story), ctrl — она же

  function glOk() { return glProbe().ok; }       // WebGL2 есть? (проверка на отдельном холсте — холсты сцены остаются нетронутыми)

  function create(root) {
    const FLY = root.hasAttribute('data-fly');
    const FLYBAKE = FLY && root.hasAttribute('data-fly-bake');            // баночка запечена в ключи пролёта (tools/jar-render/bake_jar.py): как камень на фоне, живой спрайт не рисуем               // второй экземпляр на странице-доме: пролёт камеры от зала к журналу (ключи пролёта вместо кадров героя); положение берёт у читалки (A.flyP), а не из прокрутки секции
    const stage = root.querySelector('.js-stage') || root.querySelector('.hr-stage');
    const cv = root.querySelector('.js-cv');
    const jcv = root.querySelector('.ar-jar-cv'), world = root.querySelector('.ar-world');
    const ds = root.dataset, NH = +ds.n || 1, ext = ds.ext || 'webp', ver = ds.v ? '?v=' + ds.v : '';
    /* вид заставки (data/redesign.json → jar.arch.look): размер баночки на старте и живая тень (кадры до shadow.from тени не содержат — её рисует сайт по текущему положению баночки) */
    let look = {}; try { look = JSON.parse(ds.look || '{}') || {}; } catch (e) { look = {}; }
    const LS = look.scale || {}, LSH = look.shadow || null, LG = look.ground || null, LH = look.halo || null;
    const heroOff = () => { if (!FLY && A.perf) A.perf.set('noHero', true); };          // героя не будет (нет WebGL, ошибка, режим без анимации): диспетчер (js/astreya-performance.js) больше не ждёт его первого кадра
    const dead0 = () => { root.classList.add('jar-off'); heroOff(); return {root, complete: () => true, destroy() {}, state: () => ({})}; };
    if (A.nogl) { root.setAttribute('data-fly-why', 'режим без анимации (после падений вкладки / ?nogl=1)'); return dead0(); }
    if (!A.ArchGL || !stage || !cv || !jcv || typeof fetch !== 'function' || typeof createImageBitmap !== 'function' || !glOk() || (FLY && portraitMQ.matches && !root.hasAttribute('data-m'))) {
      if (FLY) root.setAttribute('data-fly-why', !A.ArchGL ? 'нет jar-gl.js' : (!stage || !cv || !jcv) ? 'нет холстов в читалке' : typeof createImageBitmap !== 'function' ? 'нет createImageBitmap' : !glOk() ? 'нет WebGL2' : 'узкое окно (высота больше ширины): пролёт только на широком экране');         // для ?flydebug (js/house.js)
      return dead0();
    }
    const nums = s => String(s || '').split(',').filter(x => x !== '').map(Number);
    const fm0 = FLY && !!ds.m && portraitMQ.matches;                                 // пролёт на телефоне: свой набор (портретные ключи, глубина, дорожка, расписание)
    let Phi = nums(fm0 && ds.pm ? ds.pm : ds.p);
    if (Phi.length !== NH || Phi.some(isNaN)) { Phi = []; for (let i = 0; i < NH; i++) Phi.push(NH > 1 ? i / (NH - 1) : 0); }
    const jsonOf = t => { try { const a = JSON.parse(t || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
    const JR = [jsonOf(ds.jr), jsonOf(ds.jrm)];                                     // рамки баночки по кадрам (доли кадра: x, y, w, h) — [компьютер, телефон]
    const isPortrait = () => FLY ? fm0 : portraitMQ.matches;                          // пролёт: портретный набор только если он есть в данных (иначе пролёт — только широкий экран)
    const KS = (NH - 1) / Math.max(1e-6, Phi[NH - 1] - Phi[0]);                        // ключевых кадров на единицу пути (у героя ключи по всему пути 0…1, у пролёта — на его части)
    const urlOf = p => (A.assetUrlRaw ? A.assetUrlRaw(p) : A.assetUrl ? A.assetUrl(p) : p) + ver;
    const canFetch = true;
    const PRESERVE = !!window.__ASTREYA_GL_PRESERVE;                                // проверки читают пиксели холстов
    /* диспетчер ресурсов (js/astreya-performance.js): герой — приоритет 1–2. Пока вступление и первый кадр героя не прошли, а запросы и разворачивания героя в работе, фоновые задачи (второй движок, страницы журнала) ждут */
    if (!FLY) A.heroGone = false;
    if (!FLY && A.perf) { A.perf.set({noHero: false, heroDrawn: false, intro: true}); A.perf.probe('hero', () => dead ? {net: 0, up: 0} : {net: inflight, up: decN + decL + upQ.length}); }

    /* ---- состояние ---- */
    let W = 0, H = 0, JW = 0, JH = 0, dead = false, firstDrawn = false, jarShown = false, running = false, last = 0, dirty = true, started = false;
    let cp = 0, vp = 0, pT = 0, pPrev = -1, lastMove = 0, paintedP = -2, rzTimer = 0;
    let sTop = 0, sTot = 1, sH = 1, yNow = 0, sTail = 0;
    const born = performance.now();
    let hall = null, jar = null, track = null, set = '', gen = 0, labelReady = false, lastDraw = null, resScale = 1;
    let flyCam = null;                                                              // дорожка камеры пролёта (для живой книги: js/house.js проецирует углы журнала камерой, которой нарисован кадр)
    let lastJarOk = null, dtEma = 16.7, minDt = 16.7, slowRun = 0, govChanges = 0, govEdge = false;
    const perfRing = new Float32Array(240); let perfN = 0;
    const dtRing = new Float32Array(40); let drI = 0;
    /* пролёт на телефоне — как на ПК: все ключи лежат в видеопамяти целиком (900×1600 + глубина ≈ 7 МБ на ключ, ≈ 350 МБ на 49), без «быстрого режима» по уменьшенным копиям: картинка в движении такая же чёткая, как в покое.
       Герой, пока журнал открыт, свою видеопамять отдаёт (trim). После падения вкладки (A.lite) — прежнее окно кадров + копии: память вдвое меньше, пролёт тот же */
    const FULL = /[?&]full=1/.test(location.search);                                // ?full=1 — все ключи пролёта в видеопамяти (по умолчанию на телефоне — широкое окно, см. winR)
    const PHALL = FLY && fm0 && !A.lite && !RICH && FULL, ALLRES = FLY && (RICH || PHALL);
    /* ALLRES: на мощном устройстве (≥ 8 ГБ) и на телефоне (PHALL) все ключи пролёта лежат в видеопамяти целиком — уменьшенных копий и быстрого режима нет */
    /* ДВА НЕЗАВИСИМЫХ ЭТАПА (PERFORMANCE-V2, этап 2). Раньше у пролёта был один затвор gate: openGate() разом создавал контекст WebGL, собирал шейдеры и запускал загрузку 49 ключей — и всё это в момент,
       выбранный таймером. Теперь:
         dataGate — «разрешена загрузка данных» (self.preload): только fetch → Blob (ключи цвета/глубины, спрайт, дорожка камеры, метка, текстуры шара); НИКАКОГО WebGL, шейдеров и разворачивания в картинки;
                    порядок — сначала начальный и конечный ключи, затем от грубого к тонкому по всему пути; параллелизм ограничен (CFG.preload), пока основная сцена ещё качает кадры — вдвое меньше;
         glGate   — «графический движок готов» (self.activate): контекст WebGL, шейдеры, разворачивание ближайших ключей, окно ключей в видеопамяти растёт постепенно (growR). Предзагрузка активацию не блокирует:
                    она не держит ни очередь, ни главный поток (никаких разворачиваний), а общие данные (дорожка камеры, метка) берутся из того же запроса.
       Герой (не пролёт) открыт целиком сразу. Совместимость: self.warm() = preload + activate (так вызывали раньше). */
    let dirSign = 1, dataGate = !FLY, glGate = !FLY, cmpGate = !FLY, dataUrgent = false;          // dataUrgent — данные запросил не простой, а положение пользователя (он подъезжает): основная сцена уступает сеть
    let growR = FLY ? CFG.grow.start : 1e9, growT = 0;                                  // пролёт: окно ключей, которое разрешено разворачивать (растёт после активации, см. pumpDecode)

    /* ---- живой шар: вращается сам (≈ 7,5°/с, 60 fps) только в статике — на финальном экране героя с текстом (cp ≥ 0,995); на курсор не реагирует; во всей скролл-анимации (и когда её остановили посередине) стоит на месте: раньше вращение продолжалось на паузах и баночка подлагивала от лишних проходов шара (js/jar-gl.js рисует его поверх кадра зала с учётом глубины) ---- */
    const reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce) and (min-width: 100000px)');
    const sph = {yaw: 0.6, pitch: -0.12, hx: 0, hy: 0, lx: 0, ly: 0, sy: -1, raf: 0, last: 0, view: false, fed: false};
    const SPH_IDLE = 0.13;                                                   // ≈ 7,5°/с — собственное вращение
    let lastScrollT = 0;
    let quiet = 99;                                                          // сколько кадров подряд страница не двигалась
    const scrolling = () => performance.now() - lastScrollT < 380 || quiet < 4;          // (и по кадрам: на медленном устройстве кадр бывает дольше 0,4 с)           // идёт прокрутка (скролл-анимация): шар стоит на месте и не вращается
    function sphMat() {                                                      // объект → мир: сначала вращение вокруг вертикали (полюс шара стоит вертикально), затем наклон
      const y = sph.yaw, p = sph.pitch, cy = Math.cos(y), sy = Math.sin(y), cp_ = Math.cos(p), sp_ = Math.sin(p);
      return [cy, sy * cp_, sy * sp_,   -sy, cy * cp_, cy * sp_,   0, -sp_, cp_];      // Rx(p)·Rz(y), по столбцам
    }
    function sphPush() { if (hall) hall.setSphere(sphMat(), sph.lx, sph.ly); }
    /* шаг по времени кадра (60 fps: dt — реальное время между кадрами, всё считается по нему, а не по числу кадров). От курсора шар не зависит — ни поворота, ни света (по решению заказчика) */
    function sphStep(dt) { sph.yaw += SPH_IDLE * dt; A.sphYaw = sph.yaw; sphPush(); }
    function sphWanted() { return !FLY && !!hall && hall.sphereReady && sph.view && !document.hidden && cp >= 0.995 && !A.sphereHold && !reduceMQ.matches && !root.classList.contains('rd-live') && !document.documentElement.classList.contains('anim-off'); }
    function sphLoop(t) {
      sph.raf = 0;
      if (!sphWanted() || dead) { sph.last = 0; return; }
      { const sy = window.pageYOffset; if (sy !== sph.sy) { sph.sy = sy; lastScrollT = performance.now(); quiet = 0; } else if (quiet < 99) quiet++; }          // страница сдвинулась в этом кадре — шар не двигается (не ждём события scroll)
      if (scrolling()) sph.last = 0;                                           // прокрутка: шар неподвижен (пока она идёт); после остановки продолжает с того же места
      else {
        const gap = isPortrait() ? 33 : 0;                                    // ПК — каждый кадр экрана (60 fps), телефон — через кадр
        if (!sph.last || t - sph.last >= gap) {
          const dt = sph.last ? Math.min(0.05, (t - sph.last) / 1000) : 0.0167; sph.last = t;
          sphStep(dt);
          if (!running) hall.drawSphere();                                    // зал стоит — перерисовываем один шар; идёт прокрутка — шар нарисует обычный цикл
        }
      }
      sph.raf = requestAnimationFrame(sphLoop);
    }

    function sphStart() { if (!sph.raf && sphWanted()) { sph.last = 0; sph.raf = requestAnimationFrame(sphLoop); } }
    function loadSphere() {                                                  // текстуры шара (цвет и нормали): после первых кадров, с низким приоритетом
      if (!hall || !hall.hasSphere || !ds.sa || !ds.sn) return;
      const g = gen;
      sphBlobs()
        .then(bs => Promise.all(bs.map(b => createImageBitmap(b, (isPortrait() && !RICH) ? {premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: 1024, resizeQuality: 'high'} : {premultiplyAlpha: 'none', colorSpaceConversion: 'none'}))))
        .then(([a, n]) => { if (g === gen && hall && !dead && hall.setSphereTex(a, n)) { sphPush(); dirty = true; schedule(); sphStart(); } try { a.close(); n.close(); } catch (e) { /* — */ } })
        .catch(() => {});
    }
    document.addEventListener('visibilitychange', sphStart);

    /* ---- общие небольшие данные: дорожка камеры, метка, текстуры шара. Берутся один раз (предзагрузка пролёта кладёт их заранее), повторный разбор (потеря контекста, активация) идёт из того же запроса ---- */
    const aux = {cam: {}, lbl: null, sph: null};
    const camJson = key => aux.cam[key] || (aux.cam[key] = fetch(urlOf(key === 'm' ? ds.camm : ds.cam)).then(r => { if (!r.ok) throw new Error('cam'); return r.json(); }).catch(e => { aux.cam[key] = null; throw e; }));
    const lblBlob = () => aux.lbl || (aux.lbl = fetch(urlOf(ds.lbl)).then(r => { if (!r.ok) throw new Error('lbl'); return r.blob(); }).catch(e => { aux.lbl = null; throw e; }));
    const sphBlobs = () => aux.sph || (aux.sph = Promise.all([fetch(urlOf(ds.sa), {priority: 'low'}).then(r => r.blob()), fetch(urlOf(ds.sn), {priority: 'low'}).then(r => r.blob())]).catch(e => { aux.sph = null; throw e; }));

    /* ---- данные ключевых кадров: сжатые файлы (Blob) всегда, текстуры — только рядом с положением ---- */
    const blobs = {c: new Array(NH).fill(null), z: new Array(NH).fill(null), j: new Array(NH).fill(null)};
    const busy = {c: new Uint8Array(NH), z: new Uint8Array(NH), j: new Uint8Array(NH)};
    const resident = new Uint8Array(NH), resJ = new Uint8Array(NH), decoding = new Uint8Array(NH * 2);
    const lowDone = new Uint8Array(NH), lowJDone = new Uint8Array(NH), lowBusy = new Uint8Array(NH * 2);       // уменьшенные копии: 1 — в видеопамяти, 2 — не получилось (браузер не умеет сжимать при разворачивании)
    let decL = 0, shownP = -1, lastCp = 0, lowOnlyF = false, trimmed = false, fast = false, lowN = 0, lowJN = 0, cpTick = 0;
    const upQ = [], upN = {full: 0, low: 0};                                                          // загрузки в видеопамять идут по одной-две за кадр: несколько больших текстур сразу — это подвисание
    let inflight = 0, decN = 0, loadedKeys = 0, pin = null;                  // pin — диапазон кадров, которые держим в видеопамяти независимо от положения (для проверок и точных замеров)
    const pinned = k => !!pin && k >= pin[0] && k <= pin[1];
    const ctz = (i, n) => { if (!i || i === n - 1) return 99; let c = 0; while (!(i & 1)) { i >>= 1; c++; } return c; };
    const hier = Array.from({length: NH}, (_, i) => i).sort((a, b) => ctz(b, NH) - ctz(a, NH) || a - b);   // «от грубого к тонкому»
    let hierPos = 0;
    function locate(p) {                          // положение на сценарии → пара кадров и доля между ними
      if (p <= Phi[0]) return {k: 0, t: 0};
      if (p >= Phi[NH - 1]) return {k: Math.max(0, NH - 2), t: 1};
      let lo = 0, hi = NH - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (Phi[m] <= p) lo = m; else hi = m; }
      return {k: lo, t: (p - Phi[lo]) / (Phi[lo + 1] - Phi[lo])};
    }
    const kNear = p => { const l = locate(p); return l.t >= 0.5 ? Math.min(NH - 1, l.k + 1) : l.k; };
    const dirOf = () => (isPortrait() ? 'm' : 'd');
    const urls = (key, i) => key === 'c' ? urlOf((dirOf() === 'm' ? ds.m : ds.d) + pad(i) + '.' + ext) : key === 'z' ? urlOf((dirOf() === 'm' ? ds.zm : ds.zd) + pad(i) + '.' + (ds.zx || 'webp')) : urlOf((dirOf() === 'm' ? ds.jm : ds.jd) + pad(i) + '.' + (ds.jx || 'webp'));
    const keyDone = k => !!(blobs.c[k] && blobs.z[k]);

    /* что грузить следующим: первый кадр → пара у положения → окно впереди по ходу движения → остальное от грубого к тонкому */
    function pickNext() {
      const need = k => { for (const key of ['c', 'z', 'j']) { if (FLY && key === 'j' && k > 0) continue; if (!busy[key][k]) return key; } return null; };               // пролёт: баночка — один спрайт (ключ 0, тот же, что на главной), остальные не нужны
      const tryK = k => { if (k < 0 || k >= NH) return null; const key = need(k); return key ? {key, k} : null; };
      let r;
      if ((r = tryK(0))) return r;
      if (FLY && (r = tryK(NH - 1))) return r;                                  // пролёту нужны оба конца дорожки сразу: даже с двумя ключами камера летит (перепроекцией), остальные ключи добавляют точности
      if (FLY && !glGate && pT <= 0) { while (hierPos < NH) { const k = hier[hierPos]; if ((r = tryK(k))) return r; hierPos++; } return null; }          // предзагрузка данных (графики ещё нет): после концов — весь путь от грубого к тонкому (середина, четверти, …): камера уже летит по редким ключам, остальные уточняют; «вокруг положения» — когда пролёт включён
      const l = locate(cp), kc = kNear(cp);
      if ((r = tryK(l.k)) || (r = tryK(Math.min(NH - 1, l.k + 1)))) return r;
      for (let d = 1; d <= 6; d++) { if ((r = tryK(kc + dirSign * d)) || (r = tryK(kc - dirSign * d))) return r; }
      while (hierPos < NH) { const k = hier[hierPos]; if ((r = tryK(k))) return r; hierPos++; }
      return null;
    }
    /* сколько запросов можно держать сейчас: у героя и у включённого пролёта — CFG.lanes; у пролёта, который только предзагружает данные, — CFG.preload (а пока герой ещё качает свои кадры — вдвое меньше) */
    const net = () => { (A.jarNet || (A.jarNet = {hero: 0, fly: 0}))[FLY ? 'fly' : 'hero'] = inflight; };
    const lanesNow = () => { const c = PROF(isPortrait()); if (!FLY || glGate) return c.lanes; return A.jarNet && A.jarNet.hero > 0 && !dataUrgent ? Math.max(1, c.preload >> 1) : c.preload; };
    function pump() {
      if (dead || !canFetch || !dataGate) return;
      const lanes = lanesNow();
      while (inflight < lanes) {
        const j = pickNext(); if (!j) return;
        const {key, k} = j, g = gen;
        busy[key][k] = 1; inflight++; net();
        fetch(urls(key, k), {priority: k === 0 || Math.abs(k - kNear(cp)) < 3 || (FLY && (k === NH - 1 || pT > 0)) ? 'high' : 'low'}).then(r => { if (!r.ok) throw new Error('http'); return r.blob(); })
          .then(b => { if (g !== gen) return; blobs[key][k] = b; busy[key][k] = 2; inflight--; net(); if (key === 'c') { loadedKeys++; if (loadedKeys === NH && A.bc) A.bc('keys', (FLY ? 'fly ' : 'hero ') + NH + ' ключей за ' + Math.round((performance.now() - born) / 100) / 10 + ' с'); } dirty = true; schedule(); pumpDecode(); pump(); if (!FLY && !inflight && A.perf) A.perf.kick(); })
          .catch(() => { if (g !== gen) return; busy[key][k] = 3; inflight--; net(); pump(); });
      }
    }
    async function bmp(blob, premul) {
      try { return await createImageBitmap(blob, {premultiplyAlpha: premul ? 'premultiply' : 'none', colorSpaceConversion: 'none'}); }
      catch (e) { const u = URL.createObjectURL(blob); try { const im = new Image(); im.src = u; await im.decode(); return im; } finally { setTimeout(() => URL.revokeObjectURL(u), 3000); } }
    }
    /* то же, но сразу в нужном размере (меньше памяти и работы): null — браузер размер не применил или не справился */
    async function bmpR(blob, premul, w, h, q) {
      try {
        const o = {premultiplyAlpha: premul ? 'premultiply' : 'none', colorSpaceConversion: 'none'}; if (w) { o.resizeQuality = q; o.resizeWidth = w; } if (h) o.resizeHeight = h;
        const b = await createImageBitmap(blob, o);
        if (b.width > (w || 1e9) * 1.5) { try { b.close(); } catch (e) { /* — */ } return null; }
        return b;
      } catch (e) { return null; }
    }
    const closeB = b => { try { b && b.close && b.close(); } catch (e) { /* — */ } };
    /* телефон (герой и пролёт): у уменьшенных копий глубина натуральная (450×800, общая с полным кадром): с глубиной 300×533 на кромках дивана, плит и журнала в движении были видны
       ступеньки-квадраты (видео заказчика). Цена — +0,8 МБ на кадр (≈ +90 МБ на оба движка), но память отдаётся (trim), когда читатель далеко от движка */
    const lowSz = () => { const L = LOWSZ[isPortrait() ? 1 : 0]; return isPortrait() && !RICH ? [L[0], L[1], 0, 0, L[4]] : L; };
    /* телефон: полный кадр разворачиваем сразу в ширину холста (744 px при бюджете 1,2 млн пикселей), а не в натуральные 900: на экране он всё равно показывается 1:1 с холстом,
       а в видеопамяти занимает на треть меньше (цвет 3,9 МБ вместо 5,8 МБ; на 49 ключей пролёта ≈ −90 МБ). 0 — натуральный размер (ПК, мощные устройства, браузер размер не применил) */
    let WF = 0;
    const keyW = () => (isPortrait() && !RICH && WF > 0) ? Math.min(900, Math.max(560, Math.round(WF))) : 0;
    const bmpJ = blob => (isPortrait() && !RICH) ? bmpR(blob, true, 800, 0, 'medium').then(b => b || bmp(blob, true)) : bmp(blob, true);          // спрайт баночки на телефоне — 800 px
    const bmpKey = blob => { const w = keyW(); return w && w < 880 ? bmpR(blob, false, w, 0, 'medium').then(b => b || bmp(blob, false)) : bmp(blob, false); };
    function decodeLow(k, sprite) {
      const L = lowSz(), g = gen, bi = sprite ? NH + k : k;
      lowBusy[bi] = 1; decL++;
      (sprite ? bmpR(blobs.j[k], true, L[4], 0, 'medium').then(s => [s]) : Promise.all([bmpR(blobs.c[k], false, L[0], L[1], 'medium'), bmpR(blobs.z[k], false, L[2], L[3], 'pixelated')])).then(a => {
        const ok = a.every(Boolean);
        if (g !== gen || !ok || dead || trimmed) { if (!ok && g === gen) (sprite ? lowJDone : lowDone)[k] = 2; if (g === gen) lowBusy[bi] = 0; a.forEach(closeB); return; }
        pushUp(() => {                                                       // busy снимается только после загрузки в видеопамять: иначе пока она в очереди, тот же кадр разворачивался бы снова и снова
          if (g === gen) lowBusy[bi] = 0;
          if (g === gen && !dead && !trimmed && (sprite ? jar : hall)) { if (sprite) { jar.setSpriteLow(k, a[0]); if (lowJDone[k] !== 1) lowJN++; lowJDone[k] = 1; } else if (PHALL && resident[k]) { lowDone[k] = 3; } else { hall.setLow(k, a[0], a[1], a[0].width, a[0].height, a[1].width, a[1].height); if (lowDone[k] !== 1) lowN++; lowDone[k] = 1; } dirty = true; }
          a.forEach(closeB);
        }, true);
      }).catch(() => { if (g === gen) { (sprite ? lowJDone : lowDone)[k] = 2; lowBusy[bi] = 0; } }).then(() => { decL--; pumpDecode(); });
    }
    /* копии (lows) на телефоне — через ключ (в облегчённом режиме через два): в движении картинка идёт по ним, а между соседними копиями кадры перепроецируются (plan: разрыв до 3 ключей допустим); память копий вдвое меньше */
    const lowStride = () => (isPortrait() && !RICH) ? (A.lite ? 3 : PROF(true).stride) : (WEAK ? 2 : 1);          // слабый ПК/ноутбук: копии через ключ, как на телефоне (вдвое меньше заливки в видеопамять на первом заходе)
    const lowWanted = k => { const st = lowStride(); return st === 1 || k % st === 0 || k === NH - 1; };
    let lowTgtS = 0, lowTgtV = NH;
    const lowTgt = () => { const st = lowStride(); if (st !== lowTgtS) { lowTgtS = st; lowTgtV = 0; for (let k = 0; k < NH; k++) if (lowWanted(k)) lowTgtV++; } return lowTgtV; };
    function pumpLows() {
      const LD = PROF(isPortrait()).lowDec;
      if ((ALLRES && !PHALL && !FLY) || decL >= LD || !hall || !firstDrawn || trimmed || holding()) return;          // (пролёт на мощном ПК: копии нужны, пока полные 49 ключей ещё заливаются — страховка первой прокрутки)                  // пролёт на мощном устройстве держит в видеопамяти все ключи целиком — уменьшенные копии ему не нужны
      const u = locate(cp), c = u.k + u.t;
      if (PHALL && pT <= 0) return;
      if (FLY && pT <= 0 && !A.flyNear) return;                          // пролёт: копии нужны, когда герой подъехал к концу (A.flyNear) — раньше они лишь занимают видеопамять рядом с героем
      if (upQ.length >= UPQ_MAX() + 8) return;                                    // (копии малы — очередь полных ключей их не задерживает) пролёт на телефоне: пока герой на экране, копии не нужны (полные ключи подгрузятся в паузе)
      for (let d = 0; d < (PHALL ? 8 : NH) && decL < LD; d++) {          // PHALL: копии — только страховка на ±8 ключей вокруг положения, пока полные ещё грузятся
        for (const k of [Math.round(c) + dirSign * d, Math.round(c) - dirSign * d]) {
          if (k < 0 || k >= NH || decL >= LD) continue;
          if (!lowDone[k] && !lowBusy[k] && keyDone(k) && lowWanted(k) && !(ALLRES && !PHALL && resident[k])) { if (PHALL && resident[k]) lowDone[k] = 3; else decodeLow(k, false); }          // PHALL: полный кадр уже лежит — копия не нужна
          else if (jar && !lowJDone[k] && !lowBusy[NH + k] && blobs.j[k]) decodeLow(k, true);
        }
      }
    }
    let upTimer = 0;
    const upk = (k, f) => { f.k = k; return f; };                                  // метка «какому ключу принадлежит заливка»: очередь берёт ближайшую к положению, а не по порядку готовности
    function pushUp(f, low) {                                                     // в очередь на загрузку в видеопамять; запасной таймер — на случай, когда кадры анимации не идут (вкладка в фоне)
      if (low) f.low = true; upQ.push(f); schedule();
      if (!upTimer) upTimer = setTimeout(function again() { upTimer = 0; flushUploads(8); if (upQ.length) upTimer = setTimeout(again, 250); }, 250);
    }
    let lastUp = 0, slowUpUntil = 0;
    let upAgg = {n: 0, sum: 0, max: 0, t: 0};
    /* какую заливку делать первой: ближайшую к положению (уменьшенные копии — с поправкой в 3 ключа: они малы и закрывают разрывы). По порядку готовности при быстрой прокрутке первой могла уйти заливка уже далёкого ключа */
    function nearUp() {
      if (upQ.length < 2) return 0;
      const c = kNear(cp); let bi = 0, bd = 1e9;
      for (let i = 0; i < upQ.length; i++) { const f = upQ[i], d = f.k === undefined ? 0 : Math.abs(f.k - c) - (f.low ? 3 : 0); if (d < bd) { bd = d; bi = i; } }
      return bi;
    }
    function flushUploads(budget) {
      if (!upQ.length) return;
      const t0 = performance.now();
      do {
        const i = fast ? upQ.findIndex(f => f.low) : nearUp();                      // во взмах тяжёлые загрузки ждут (в очереди их мало: новые не запускаются), уменьшенные копии идут
        if (i < 0) break;
        const f = upQ.splice(i, 1)[0]; if (f.low) upN.low++; else upN.full++; lastUp = performance.now(); try { f(); } catch (e) { /* — */ }
        const dj = performance.now() - lastUp; if (dj > 30) slowUpUntil = performance.now() + 5000; upAgg.n++; upAgg.sum += dj; if (dj > upAgg.max) upAgg.max = dj;
      } while (upQ.length && performance.now() - t0 < budget);
      if (upAgg.n && performance.now() - upAgg.t > 1000) { A.bc && A.bc('up', (FLY ? 'fly ' : 'hero ') + 'n' + upAgg.n + ' Σ' + Math.round(upAgg.sum) + ' макс' + Math.round(upAgg.max) + 'мс'); upAgg = {n: 0, sum: 0, max: 0, t: performance.now()}; }          // сводка в журнал (?diag=1): сколько заливок в видеопамять за секунду и сколько основной поток на них потратил
      if (upQ.length < UPQ_MAX()) setTimeout(pumpDecode, 0);                          // очередь разгрузилась — разворачиваем следующие кадры
    }

    /* развёртывание файлов в текстуры: нужные кадры рядом с положением, дальние выгружаем */
    const UPQ_MAX = () => PROF(isPortrait()).upq;         // не больше стольких развёрнутых кадров ждут загрузки в видеопамять: дальше новые не разворачиваем (иначе на быстром телефоне очередь растёт до сотен МБ)
    const winR = () => { if (!isPortrait()) return RES[0]; return FLY ? (A.lite ? 3 : PROF(true).flyWin) : RES[1]; };          // сколько полных ключей по обе стороны от положения держим в видеопамяти
    function pumpDecode() {
      if (dead || !hall || trimmed || (FLY && !glGate)) return;
      pumpLows();
      if (fast) return;
      const Rcap = ALLRES ? NH : winR(), R = Math.min(Rcap, growR), l = locate(cp);          // пролёт: окно растёт постепенно (growR), а не заливается разом после активации
      const need = [];
      for (let d = 0; d <= R; d++) { for (const k of [l.k + d, l.k + 1 - d]) if (k >= 0 && k < NH && need.indexOf(k) < 0) need.push(k); }
      need.sort((a, b) => Math.abs(a - (l.k + l.t)) - Math.abs(b - (l.k + l.t)));
      if (pin) for (let k = pin[0]; k <= pin[1]; k++) if (need.indexOf(k) < 0) need.push(k);
      const holdFar = FLY && PHALL && pT <= 0 && (scrolling() || !A.flyNear);          // герой ещё листают пальцем или он ещё далеко от конца (A.flyNear — js/house.js): дальше первых K1 ключей пролёта не разворачиваем и не грузим в видеопамять — сделаем это в паузе (onScroll → wakeT), иначе каждый кадр скролла героя делит поток с загрузкой 49 ключей
      for (const k of need) {
        if (decN >= PROF(isPortrait()).decoders || lowOnlyF) break;
        if (upQ.length + decN >= UPQ_MAX() + 1) break;
        if (holdFar && k >= K1) continue;
        if (holding() && k !== l.k && k !== l.k + 1) continue;                          // проявление идёт: только пара кадров у положения, остальное — после
        if (!resident[k] && keyDone(k) && !decoding[k]) {
          decoding[k] = 1; decN++; const g = gen;
          const shared = lowDone[k] === 1 && !lowSz()[2];                 // глубина уменьшенной копии — натуральная: второй раз её не разворачиваем
          Promise.all([bmpKey(blobs.c[k]), shared ? null : bmp(blobs.z[k], false)]).then(([c, z]) => {
            if (g === gen && hall && !dead) pushUp(upk(k, () => {
              if (g === gen) decoding[k] = 0;
              if (g === gen && hall && !dead && !trimmed) { if (shared && hall.hasLow(k)) hall.setKeyShared(k, c, c.width, c.height); else if (z) hall.setKey(k, c, z, c.width, c.height, z.width, z.height); else { closeB(c); return; } resident[k] = 1; dirty = true; if (PHALL && hall.hasLow(k)) { hall.adoptDepth(k); hall.dropLow(k); if (lowDone[k] === 1) lowN--; lowDone[k] = 3; } }          // PHALL: цвет копии больше не нужен (полный кадр лежит), глубину забирает полный кадр
              closeB(c); closeB(z);
            }));
            else { if (g === gen) decoding[k] = 0; closeB(c); closeB(z); }
          }).catch(() => { if (g === gen) decoding[k] = 0; }).then(() => { decN--; pumpDecode(); evict(); });
        } else if (!resJ[k] && blobs.j[k] && jar && !decoding[NH + k]) {
          decoding[NH + k] = 1; decN++; const g = gen;
          bmpJ(blobs.j[k]).then(s => { if (g === gen && jar && !dead) pushUp(upk(k, () => { if (g === gen) decoding[NH + k] = 0; if (g === gen && jar && !dead && !trimmed) { jar.setSprite(k, s); resJ[k] = 1; dirty = true; } closeB(s); })); else { if (g === gen) decoding[NH + k] = 0; closeB(s); } })
            .catch(() => { if (g === gen) decoding[NH + k] = 0; }).then(() => { decN--; pumpDecode(); });
        }
      }
      /* пролёт после активации: окно ключей растёт шагами (CFG.grow), только когда всё доступное в текущем окне уже в видеопамяти и ничего не разворачивается — без пачек заливок, которые рвали кадры героя и первый вход в журнал */
      if (FLY && growR < Rcap && !growT && decN === 0 && upQ.length === 0 && !lowOnlyF && !need.some(k => (!resident[k] && keyDone(k)) || (!resJ[k] && blobs.j[k] && jar))) {
        growT = setTimeout(() => { growT = 0; if (dead || trimmed) return; growR = Math.min(Rcap, growR + CFG.grow.step); pumpDecode(); }, CFG.grow.everyMs);
      }
    }
    function evict() {                                                // дальше окна — выгружаем текстуры (файлы остаются в памяти и разворачиваются снова по требованию)
      if (!hall || fast || ALLRES || trimmed) return;
      const R = winR(), l = locate(cp), c = l.k + l.t;
      const ka = lastDraw ? lastDraw.ka : -1, kb = lastDraw ? lastDraw.kb : -1;       // кадры, по которым нарисовано то, что на экране сейчас, не выгружаем: иначе при нехватке новых картинка скачет назад к чужому кадру
      for (let k = 0; k < NH; k++) {
        if (k === ka || k === kb) continue;
        if (resident[k] && Math.abs(k - c) > R + 3 && !pinned(k)) { hall.dropKey(k); resident[k] = 0; }
        if (resJ[k] && Math.abs(k - c) > R + 3 && k !== 0 && !pinned(k)) { jar && jar.dropSprite(k); resJ[k] = 0; }
      }
    }

    /* ---- инициализация WebGL (после загрузки дорожки камеры) ---- */
    async function initGL() {
      const key = dirOf();
      const tr = await camJson(key);
      if (dead || key !== dirOf()) return;
      track = tr; if (FLY) flyCam = A.ArchGL.camTrack(tr);
      const fa = key === 'm' ? 9 / 16 : 16 / 9;
      const h0 = A.ArchGL.createHall(cv, {track: tr, sphere: tr.sphere3d && ds.sa && ds.sn ? {c: tr.sphere3d.slice(0, 3), r: tr.sphere3d[3]} : null, phi: Phi, portrait: key === 'm', frameAspect: fa, grid: (key === 'm' ? [300, 533] : [960, 540]).map(v => Math.max(60, Math.round(v * (window.__ASTREYA_GL_GRID || 1)))), stretch: 0.4, smoothBlend: FLY, preserve: PRESERVE,
        shadowFrom: LSH ? +(LSH.from && typeof LSH.from === 'object' ? LSH.from[key === 'm' ? 'mobile' : 'desktop'] : LSH.from) || 0 : 0, shadowAmount: LSH && LSH.amount !== undefined ? +LSH.amount : 1, contact: LSH && LSH.contact !== undefined ? +LSH.contact : 0.42,
        veil: LSH && +LSH.veil || 0, veilCut: LSH && +LSH.veilCut || 0});
      const rects = JR[key === 'm' ? 1 : 0];
      const j0 = rects.length === NH ? A.ArchGL.createJar(jcv, {track: tr, phi: Phi, rects, portrait: key === 'm', frameAspect: fa, ink: +ds.ink || 0.43, preserve: PRESERVE}) : null;
      if (!h0) { root.classList.add('jar-off'); heroOff(); if (FLY) root.setAttribute('data-fly-why', 'createHall вернул null (WebGL2 / шейдеры)'); dead = true; return; }
      /* шейдеры зала и баночки собираются параллельно в потоках браузера (jar-gl.js → progBegin): страница не стоит на них ≈ 250 мс при старте и ≈ 50 мс при подъёме пролёта.
         hall/jar объявляются движку только после приёмки программ — до этого к ним никто не обращается */
      const [okH, okJ] = await Promise.all([h0.progs(), j0 ? j0.progs() : true]);
      if (dead || key !== dirOf()) { try { h0.destroy(); j0 && j0.destroy(); } catch (e) { /* — */ } return; }
      if (!okH) { root.classList.add('jar-off'); heroOff(); if (FLY) root.setAttribute('data-fly-why', 'createHall вернул null (WebGL2 / шейдеры)'); dead = true; try { h0.destroy(); j0 && j0.destroy(); } catch (e) { /* — */ } return; }
      hall = h0; jar = okJ ? j0 : null;
      hall.setSize(W, H); JW = JH = 0; sizeJar();
      tailDone = false; if (!FLY || glGate) finishGL();          // пролёт, которому разрешена только компиляция (prepare), текстуры шара и метку не трогает: их возьмёт finishGL при activate
      cv.addEventListener('webglcontextlost', e => { e.preventDefault(); A.bc && A.bc('ctxlost', FLY ? 'fly' : 'hero'); hall = null; jar = null; resident.fill(0); resJ.fill(0); lowDone.fill(0); lowJDone.fill(0); lowBusy.fill(0); decL = 0; upQ.length = 0; shownP = -1; fast = false; lowN = lowJN = 0; }, false);
      cv.addEventListener('webglcontextrestored', () => { if (!dead) initGL().catch(() => {}); }, false);
      if (!FLY || glGate) { pumpDecode(); schedule(); }
    }
    /* вторая половина запуска графики (после того как контекст и шейдеры готовы): текстуры шара и метка баночки; идемпотентна на один экземпляр зала (после потери контекста initGL сбрасывает tailDone) */
    let tailDone = false;
    async function finishGL() {
      if (tailDone || !hall) return; tailDone = true;
      loadSphere();
      if (jar && ds.lbl && !FLYBAKE) { try { const lb = await lblBlob(), b = await bmp(lb, false); if (jar) { jar.setLabel(b); labelReady = true; dirty = true; schedule(); } } catch (e) { /* — */ } }
    }

    /* ---- размер холстов ---- */
    function sizeCanvas() {
      const w = stage.clientWidth || innerWidth, h = stage.clientHeight || innerHeight;
      /* пикселей на холсте — не больше, чем в самом кадре (1920×1080 ≈ 2,1 млн): больше деталей на экране всё равно не появится; при слабом устройстве регулятор нагрузки снижает ещё (resScale) */
      const dpr = Math.min(window.devicePixelRatio || 1, 2), s = Math.min(dpr, Math.sqrt((isPortrait() || PHONE ? (A.lite ? 7e5 : PROF(true).px) : (A.lite ? Math.min(TIER_PX[TIER], 1.1e6) : TIER_PX[TIER])) / Math.max(1, w * h))) * resScale;          // телефон: ≈ 1,2 млн пикселей — слабые видеокарты не тянут больше; сетка реже, кромки решаются поточечно (jar-gl.js)
      const nw = trimmed && !FLY ? 2 : Math.round(w * s), nh = trimmed && !FLY ? 2 : Math.round(h * s);          // герой погас — его холст не держим в полном размере
      if (nw > 8) WF = nw;                                                              // ширина «живого» холста (когда герой погас, он 2×2): по ней выбирается размер разворачиваемых кадров
      if (hall && (nw !== W || nh !== H)) { W = nw; H = nh; hall.setSize(W, H); }
      else if (!hall) { W = nw; H = nh; }
      sizeJar();
      dirty = true;
    }
    /* баночка: отдельный холст по размеру «мира» сцены (рамка кадра 16:9 или 9:16): спрайт отрендерен с передискретизацией, поэтому на Retina он резкий; пикселей — с запасом (до 6,5 млн) */
    function sizeJar() {
      if (!jar || !world) return;
      const w = world.clientWidth, h = world.clientHeight; if (!w || !h) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2), s = Math.min(dpr, Math.sqrt(6.5e6 / (w * h)));
      /* пролёт с запечённой баночкой: холст баночки ничего не рисует (нужна лишь проекция jar.proj для живой книги) — делаем его крошечным; раньше на телефоне он был 3314×1864 (6,2 млн пикселей) и
         кадр за кадром собирался композитором поверх всего: пролёт шёл с ~25 кадров/с, а память росла на ~50 МБ */
      const nw = (trimmed || FLYBAKE) ? 2 : Math.round(w * s), nh = (trimmed || FLYBAKE) ? 2 : Math.round(h * s);
      if (nw !== JW || nh !== JH) { JW = nw; JH = nh; jar.setSize(JW, JH); dirty = true; }
    }

    /* во сколько раз баночка меньше натуральной: пока баночка раскручивается и идёт на камеру (до p=from) — уменьшена (ПК/телефон); когда она уходит к подиуму и камера отъезжает (видимый размер и так падает вдвое-втрое), от p=from до p=to плавно возвращается к натуральной — размер на экране при этом только убывает */
    function jarK(p) {
      const k0 = isPortrait() ? (LS.mobile || 1) : (LS.desktop || 1);
      if (k0 >= 1) return 1;
      const a = LS.from === undefined ? 0.46 : +LS.from, b = LS.to === undefined ? 0.62 : +LS.to, x = clamp((p - a) / (b - a), 0, 1);
      return k0 + (1 - k0) * x * x * (3 - 2 * x);
    }

    /* на заставке баночка стоит ровно по центру экрана (в кадре она чуть ниже); сдвиг вверх сходит на нет за первые 40 % пути (liftFrom…liftTo) — дальше баночка идёт по своему пути */
    function jarLift(p) {
      const por = isPortrait(), r = JR[por ? 1 : 0][0], k0 = por ? (LS.mobile || 1) : (LS.desktop || 1), cy = look.center && look.center[por ? 1 : 0];     // cy — где на самом деле (по прозрачности спрайта) центр баночки в первом кадре
      if (!r || k0 >= 1) return 0;
      const a = LS.liftFrom === undefined ? 0.1 : +LS.liftFrom, b = LS.liftTo === undefined ? 0.4 : +LS.liftTo, x = clamp((p - a) / (b - a), 0, 1);
      return ((cy || (r[1] + r[3] / 2)) - 0.5) * (1 - x * x * (3 - 2 * x));        // положительное — вверх
    }

    /* сила мягкой тени под парящей баночкой: на заставке (look.ground.amount), сходит на нет, когда баночка уходит со своего места — дальше её тень рисует зал (живая тень) */
    function jarGround(p) {
      if (!LG || !LG.amount) return 0;
      const a = LG.from === undefined ? 0.1 : +LG.from, b = LG.to === undefined ? 0.4 : +LG.to, x = clamp((p - a) / (b - a), 0, 1);
      return +LG.amount * (1 - x * x * (3 - 2 * x));
    }

    /* свечение вокруг баночки: на заставке (look.halo.amount), сходит на нет вместе с мягкой тенью — дальше баночка уже в зале и подсвечена самой сценой */
    function jarHalo(p) {
      if (!LH || !LH.amount) return 0;
      const a = LH.from === undefined ? 0.1 : +LH.from, b = LH.to === undefined ? 0.4 : +LH.to, x = clamp((p - a) / (b - a), 0, 1);
      return +LH.amount * (1 - x * x * (3 - 2 * x));
    }

    /* ---- шторка и заставка: показ сцены ждёт, пока они начнут подниматься ----
       Страница подменяется и сцена инициализируется, пока полосы шторки ещё закрыты (js/motion.js: go → initPage, затем 'in' → 'out'), а при первой загрузке — под заставкой. Анимация проявления
       (css/home-arch.css: arBg, arJar, arJarFade), запущенная в этот момент, отыгрывала за шторкой — отсюда «то видно плавное появление баночки, то нет». Теперь классы показа ставятся, когда шторки/заставки
       уже нет под рукой (с запасом 240 мс на подъём первых полос). Страховка: не дольше 4 с. Пролёт (FLY) — читалка внутри страницы, шторки там нет: сразу. */
    /* Пока играет проявление (≈ 2,2 с после того, как шторка поднялась) и посетитель не начал листать, фоновая подгрузка (уменьшенные копии всех кадров, дальние ключи, спрайты) стоит:
       текстуры 1920×1080 + мипы, загруженные пачкой в этот момент, занимали основной поток ровно тогда, когда поднимаются полосы шторки и баночка проявляется — «в начале подлагивает».
       Первая пара кадров и спрайт нужны для самого показа и грузятся как раньше; с первой прокрутки (|Δp| > 0,004) ожидание снимается сразу. */
    let holdUntil = 0, holdP = 0;
    const holding = () => holdUntil > 0 && !FLY && performance.now() < holdUntil && Math.abs(pT - holdP) < 0.004 && !fast;
    function startHold() { holdUntil = performance.now() + 2200; holdP = pT; setTimeout(() => { if (!dead) pumpDecode(); }, 2260); if (!FLY && A.perf) A.perf.intro(2600); }          // вступление (проявление баночки) идёт ещё ≈ 2,6 с: диспетчер не пускает фон (второй движок, страницы журнала) до его конца
    function unveiled(fn, immediate) {
      const veil = document.getElementById('curtain'), veiled = () => !!document.getElementById('splash') || !!(veil && (veil.classList.contains('in') || veil.classList.contains('instant')));
      if (immediate || !veiled()) { fn(); if (!immediate) startHold(); return; }
      let done = false, mo = null, poll = 0;
      const fin = () => { if (done) return; done = true; if (mo) mo.disconnect(); clearInterval(poll); setTimeout(() => { fn(); startHold(); }, 240); };
      const check = () => { if (!veiled()) fin(); };
      if (veil && window.MutationObserver) { mo = new MutationObserver(check); mo.observe(veil, {attributes: true, attributeFilter: ['class']}); }
      poll = setInterval(check, 150); setTimeout(fin, 4000);
    }

    /* ---- отрисовка ---- */
    function paint(now) {
      if (!hall) return false;
      const speed = Math.abs(vp) * KS;
      let pc = hall.plan(cp);                                                      // рисуем это положение: обычно cp. Если рядом нет ни полных кадров, ни уменьшенных копий (страница только открыта), — ближайший загруженный кадр как есть
      /* пока кадров рядом нет, картинка не должна идти против прокрутки: «ближайший» кадр бывает позади только что показанного — тогда остаёмся на показанном (оно ещё рисуется чисто) */
      if (pc !== cp && shownP >= 0) { const mv = cp - lastCp; if (((mv > 0 && pc < shownP) || (mv < 0 && pc > shownP)) && hall.plan(shownP) === shownP) pc = shownP; }
      lastCp = cp; shownP = pc;
      const jk = FLY ? 1 : jarK(pc), lift = FLY ? 0 : jarLift(pc), ground = FLY ? 0 : jarGround(pc), halo = FLY ? 0 : jarHalo(pc);
      if (FLY && typeof A.sphYaw === 'number') sph.yaw = A.sphYaw;                // шар стоит так же, как он стоял на последнем экране героя (там он вращался сам)
      sphPush();
      const pair = hall.draw(pc, 0, !window.__ASTREYA_NOAA, {jk, lift});                          // сглаживание кромок — всегда, когда кадр строится перепроекцией (между ключами): раньше только в движении, а в покое сцену подтягивало к ключу (без перепроекции); теперь покой бывает между ключами, и без сглаживания кромки по глубине шли «лесенкой»
      if (!pair) return false;
      lastDraw = {ka: pair.ka, kb: pair.kb, t: pair.t, single: !!pair.single};
      if (!firstDrawn) { firstDrawn = true; if (!FLY && !isPortrait()) tierWatch(); if (A.bc) A.bc('draw', (FLY ? 'fly ' : 'hero ') + 'первый кадр на ' + Math.round((performance.now() - born) / 100) / 10 + ' с (ключей ' + loadedKeys + '/' + NH + ')'); if (!FLY && A.perf) A.perf.set('heroDrawn', true); const intro = cp < 0.02 && !FLY; unveiled(() => { if (intro) root.classList.add('ar-intro'); root.classList.add('ready'); }, FLY); }
      if (jar) {
        const ok = jar.draw(pc, pair, {jk, lift, ground, halo, fixed: FLY ? 0 : -1, base: FLY, skip: FLYBAKE}); lastJarOk = ok;
        if (FLY && A.flyOnDraw && flyCam && jar.proj) { try { A.flyOnDraw(pc, flyCam.view(pc), jar.proj); } catch (e) { /* — */ } }       // живая книга встаёт по той же камере, что и кадр
        if (ok && !jarShown) { jarShown = true; const intro = cp < 0.02 && !FLY; unveiled(() => { root.classList.add(intro ? 'ar-intro' : 'ar-soft'); root.classList.add('jar-ready'); }, FLY); }          // баночка проявляется ВСЕГДА (не только на заставке) и только когда её уже видно: раньше анимация отыгрывала за закрытой шторкой — посетитель видел то плавный выход, то готовую баночку
      }
      return true;
    }

    /* ---- запись CSS-переменных только при изменении значения ---- */
    function setv(el, name, val) {
      const key = '_' + name;
      if (el[key] === val) return;
      el[key] = val; el.style.setProperty(name, val);
    }

    /* ---- интерфейс сцены от прогресса p (0…1) ---- */
    const archSt = {hide: false, nav: false, live: false, top: false};
    function ui(p, inView) {
      const st = (a, b) => ease(clamp((p - a) / (b - a), 0, 1));
      setv(stage, '--cue', (1 - clamp(p / 0.03, 0, 1)).toFixed(3));           // «Листайте» и виньетка заставки гаснут с первой прокруткой
      setv(stage, '--h1', st(0.62, 0.76).toFixed(3));                         // подпись и заголовок — когда камера почти закончила отъезд
      setv(stage, '--h2', st(0.70, 0.82).toFixed(3));                         // текст, кнопки, орбиты логотипов
      setv(stage, '--h3', st(0.78, 0.90).toFixed(3));                         // панель «Почему выбирают Астрею?»
      const hide = inView && p > 0.02 && p < 0.76, nav = inView && p >= 0.76 && yNow < sTop + sTot + innerHeight * 0.55, live = p > 0.8,
        top = inView && (p <= 0.02 || (p >= 0.76 && yNow < sTop + sTot + innerHeight * 0.1));      // шапка прозрачная на заставке и пока герой стоит на месте; возвращается с героем и остаётся, пока он не ушёл больше чем наполовину
      if (hide !== archSt.hide) { archSt.hide = hide; document.body.classList.toggle('arch-hide', hide); }       // пока идёт кино — шапки нет
      if (nav !== archSt.nav) { archSt.nav = nav; document.body.classList.toggle('arch-nav', nav); }             // с появлением героя шапка возвращается (даже при прокрутке вниз); в конце пути — обычное поведение сайта
      if (top !== archSt.top) { archSt.top = top; document.body.classList.toggle('arch-top', top); }
      if (live !== archSt.live) { archSt.live = live; stage.classList.toggle('ar-live', live); document.body.classList.toggle('arch-live', live); document.dispatchEvent(new CustomEvent('astreya:arch', {detail: live})); }                  // кнопки героя нажимаются, только когда видны
    }

    /* ---- границы сцены измеряются один раз (и при изменении размера) — в цикле вёрстку не читаем ---- */
    function measureStatic() {
      const sy = window.scrollY || window.pageYOffset || 0;
      const r = root.getBoundingClientRect(); sTop = r.top + sy; sH = root.offsetHeight; sTail = FLY ? 0 : heroTail(root, stage); sTot = Math.max(1, sH - stage.clientHeight - sTail);          // хвост: сцена героя ещё стоит на месте, пока гаснут её холсты (телефон, css/house.css), — прогресс героя считается без него
    }

    /* ---- цикл: прокрутка → цель; пружина ведёт текущее положение к цели; в покое цель — ближайший ключевой кадр ---- */
    function schedule() { if (!running && !dead) { running = true; last = 0; requestAnimationFrame(tick); } }
    function tick(t) {
      if (dead) { running = false; return; }
      const w0 = performance.now();
      const dtRaw = last ? t - last : 0, dt = last ? clamp(dtRaw / 1000, 0.001, 0.35) : 0.016; last = t;          // пружина считается точным решением — устойчива при любом шаге; потолок лишь не даёт сцене «прыгнуть» после долгого простоя вкладки
      const y = window.scrollY || window.pageYOffset || 0, vh = innerHeight; yNow = y;
      pT = FLY ? clamp(A.flyP ? A.flyP() : 0, 0, 1) : clamp((y - sTop) / sTot, 0, 1);          // пролёт: путь задаёт читалка (js/house.js), а не прокрутка секции
      /* страница открыта посреди сцены (восстановление прокрутки после перезагрузки) — без «разгона» с нуля */
      if (!started || (w0 - born < 900 && Math.abs(pT - cp) > 0.08)) { started = true; cp = pT; vp = 0; pPrev = pT; lastMove = t; }
      if (Math.abs(pT - pPrev) > 1e-6) { pPrev = pT; lastMove = t; }
      /* цель пружины — то, куда показывает прокрутка. «Примагничивания» к ближайшему ключевому кадру в покое нет: оно подтягивало сцену на полкадра сразу после остановки (баночку «подталкивало»),
         а резкость между ключами та же (замер: лапласиан между кадрами 95–100 % от резкости на самом кадре) */
      const target = pT;
      // критически затухающая пружина (точное решение на шаг dt): x'' = −2ω x' − ω² (x − цель)
      /* пролёт, последние 6 % пути к залу: пружина жёстче (до ×4 у самого зала). Герой с «живой» баночкой уже стоит на месте и проявляется поверх кадра пролёта; кадр пролёта доезжал по обычной пружине
         ещё ≈ 4–5 кадров (≈ 80 мс), и баночка героя «обгоняла» фон на 6–9 px — в записи заказчика это дёрганье баночки при возврате на главный экран (замер по кадрам: баночка 1 кадр смещена
         относительно подиума и тут же возвращается, фон дотягивает 4 кадра). Жёсткость меняется непрерывно, без скачка скорости; вдали от зала пружина прежняя. */
      const om = FLY && target < 0.06 ? OMEGA * (1 + 3 * (1 - target / 0.06)) : OMEGA;
      const e = Math.exp(-om * dt);
      let d = cp - target, c = vp + om * d;
      cp = target + (d + c * dt) * e; vp = (vp - om * c * dt) * e;
      if (Math.abs(cp - target) < 2e-6 && Math.abs(vp) < 1e-4) { cp = target; vp = 0; }
      cp = clamp(cp, 0, 1);
      if (Math.abs(vp) > 1e-3) dirSign = vp > 0 ? 1 : -1;
      { const spd = Math.max(Math.abs(vp), Math.abs(cp - cpTick) / dt) * KS; cpTick = cp;      // скорость: и пружины, и реально пройденное за кадр (при редких кадрах скорость пружины к концу шага уже мала)                                   // «взмах»: пока он идёт, полные кадры не разворачиваем и не грузим (уменьшенных копий хватает)
        const por = isPortrait(), fOn = por ? (FLY ? FAST_ON_PF : FAST_ON_P) : (WEAK && !FLY ? FAST_ON_W : FAST_ON), fOff = por ? (FLY ? FAST_OFF_PF : FAST_OFF_P) : (WEAK && !FLY ? FAST_OFF_W : FAST_OFF);         // пролёт на ПК без быстрого режима (все ключи рядом), на телефоне он есть и в пролёте
        if ((!FLY || (por && !PHALL)) && !fast && spd > fOn && lowN >= lowTgt() * 0.9 && (!jar || lowJN >= NH * 0.9)) fast = true;
        else if (fast && spd < fOff) { fast = false; pumpDecode(); } }
      const inView = y + vh > sTop && y < sTop + sH;
      if (inView !== sph.view) sph.view = inView;
      if (!FLY && A.sphereHold && cp < 0.99) A.sphereHold = false;                  // после возврата из журнала шар стоит; когда посетитель уходит с экрана героя вверх, вращение в статике снова разрешено
      if (inView && !sph.raf) sphStart();                                    // шар вращается сам, даже если курсор не двигают (цикл запускается, как только герой в кадре и сцена дошла до зала)
      /* регулятор нагрузки: кадры идут дольше бюджета — холст чуть меньше (не чаще раза в 1,5 с) */
      if (inView && Math.abs(vp) * KS > MOVING && dtRaw > 0) {
        applyLearned();
        const dtc = Math.min(dtRaw, 80); minDt = Math.max(5, Math.min(minDt + 0.004, dtc));
        dtRing[drI++ % 40] = dtc; if (drI >= 40 && !A.dispKnown) { let n33 = 0; for (let i = 0; i < 40; i++) if (dtRing[i] >= 29 && dtRing[i] <= 38) n33++; A.dispGuess = n33 >= 30; }          // частота экрана ещё не измерена: кадры, идущие ровно по ≈ 33 мс, — потолок экрана 30 Гц, а не лаг
        if (!isPortrait() || GOV_PHONE) dtEma += (dtc - dtEma) * 0.15;          // (эта строка попала в комментарий в 73f86cc — среднее время кадра застыло на 16,7 мс; на экране ≥ 90 Гц порог оказывался ниже, и регулятор срезал холст и сетку при первой же прокрутке героя: «мыло» и зубчики на кромках)
        const base = isPortrait() ? 16.67 : dispBudget();         // цель — 60 кадров/с при любой частоте экрана (раньше на ПК цель равнялась кадру экрана: на 120–144 Гц любой кадр дольше 8–10 мс считался медленным); дисплей на 30 к/с — 33 мс
        const other = A.jarBusy && A.jarBusy[FLY ? 'hero' : 'fly'];          // соседний движок сейчас грузит кадры (пролёт начинает грузиться на 40 % героя): кадры героя в это время дольше не из-за его холста — их не считаем
        if (other) slowRun = 0; else if (dtEma > base * 1.35 + 0.5) slowRun++; else slowRun = 0;
        /* Ступени регулятора (ПК): 1) дешёвое и незаметное — шаги уточнения кромок 20 → 7; 2) холст 0,9; 3) холст 0,8 — ниже не опускаем (раньше шло до 0,65: на записи заказчика текстуры «мылились», а кромки плит шли
           зубчиками именно из-за сниженного холста в движении). Телефон — как было (0,8 → 0,65; регулятор там выключен, GOV_PHONE). */
        const floorR = WEAK ? 0.62 : 0.8;          // мощный ПК не опускаем ниже 0,8 (ниже — «мыло» и зубчики на кромках, замечание владельца); слабый ПК/ноутбук с 60 Гц, который и при 0,8 не тянет 60 к/с, — до 0,62: плавность важнее резкости в движении (в покое холст снова полный)
        if (slowRun >= PROF(isPortrait()).govSlow && now() - lastGov > 1500 && (isPortrait() ? resScale > 0.6 : (!govEdge || resScale > floorR + 1e-6))) {
          if (isPortrait()) resScale = resScale > 0.8 ? 0.8 : 0.65;
          else if (!govEdge) { govEdge = true; if (hall && hall.setRefine) hall.setRefine(7); }
          else resScale = resScale > 0.9 ? 0.9 : resScale > 0.8 ? 0.8 : resScale > 0.72 ? 0.72 : floorR;
          govChanges++; A.bc && A.bc('gov', (FLY ? 'fly ' : 'hero ') + resScale + (govEdge ? ' e7' : '') + ' dt' + Math.round(dtEma)); slowRun = 0; lastGov = now(); learn(); sizeCanvas(); armRestore();
        } else if (!isPortrait() && !PHONE && govEdge && resScale <= floorR + 1e-6 && slowRun >= PROF(false).govSlow * 2 && now() - lastGov > 3000 && demoteTier('движение: кадры дольше цели ' + Math.round(base) + ' мс при минимальном холсте (dt ' + Math.round(dtEma) + ' мс)')) { slowRun = 0; lastGov = now(); }          // холст и кромки уже на минимуме, а кадры всё ещё медленные — класс ступенью ниже
        // сетку не режем: на ней держатся кромки (на половинной — пилообразные), а нагрузку даёт в основном число пикселей холста
      }
      /* ГЕРОЙ НЕ ВИДЕН (журнал уже закрыл сцену: house.js → A.heroGone, третий проход, п. 5): его кадры не рисуем и фоновые заливки его текстур не делаем — два движка не конкурируют за видеокарту во время пролёта и листания.
         Вернулись к залу — house.js вызывает poke(), всё догоняется. */
      const hid = !FLY && A.heroGone === true;
      if (upQ.length && !hid) {
        /* пролёт на мощном ПК держит в видеопамяти все 49 ключей (≈ 500 МБ): по журналу владельца они заливались пачкой за 0,7 с (f24 → f49) в момент первой прокрутки героя — рваные кадры в начале. Пока герой ещё листают
           (пролёт не начался, pT = 0), ключи пролёта заливаются по одному не чаще раза в UP_GAP_FW мс; в паузе прокрутки — как раньше, быстро */
        const heroPhase = FLY && !PHALL && ALLRES && pT <= 0;
        const mv = Math.abs(vp) * KS > MOVING || (FLY && (PHALL || heroPhase) && scrolling());
        const gap = fast ? UP_GAP_LOW : heroPhase ? UP_GAP_FW : FLY ? UP_GAP_F : isPortrait() ? UP_GAP_P : WEAK ? UP_GAP_W : UP_GAP_H;
        const starve = mv && !WEAK && !fast && hall && !resident[kNear(cp)];          // мощный ПК: у положения нет полного ключа (быстрая первая прокрутка) — картинка идёт по ближайшему и рвётся; пауза между заливками здесь вредна
        if (!mv || starve || performance.now() - lastUp >= (performance.now() < slowUpUntil ? Math.max(gap, 150) : gap)) flushUploads(mv ? (starve ? 7 : 2.5) : 8);          // одна заливка длилась > 30 мс (видеокарта занята, драйвер ждёт её очередь): 5 с реже — не чаще раза в 150 мс
      }          // телефон: в движении тяжёлая загрузка не чаще раза в UP_GAP_P мс (иначе каждый кадр с хвостом)                // по одной-две тяжёлые текстуры за кадр; в покое — быстрее
      if ((inView || !firstDrawn) && hall && !hid && (!FLY || glGate) && (dirty || Math.abs(cp - paintedP) > 1e-7)) {
        if (paint(t)) { paintedP = cp; dirty = false; } else dirty = true;
      }
      if (inView && hall) { pumpDecode(); }
      if (!FLY) ui(cp, inView);
      if (FLY && !glGate && (A.flyWarm || pT > 0)) openGL();              // читалка подошла (или разрешила заранее) — пролёт поднимается; страховка: house.js включает его раньше (по положению пользователя)
      (A.jarBusy || (A.jarBusy = {hero: false, fly: false}))[FLY ? 'fly' : 'hero'] = !!(FLY && (decN > 0 || upQ.length > 0 || inflight > 0));          // для регулятора героя: пролёт сейчас грузит кадры
      perfRing[perfN++ % perfRing.length] = performance.now() - w0;
      if (cp !== target || vp !== 0 || (upQ.length && !hid) || (dirty && !firstDrawn && (!FLY || glGate)) || (inView && (t - lastMove <= IDLE_TAIL || Math.abs(target - cp) > 1e-7))) requestAnimationFrame(tick); else running = false;
    }
    let lastGov = -1e9, restoreT = 0;
    const now = () => performance.now();
    /* Память регулятора: что он уже выбрал для этого компьютера (холст и шаги кромок), запоминается на сессию (sessionStorage) и 10 минут. Без неё в покое холст возвращается к полному, и в каждой новой прокрутке
       слабый ноутбук снова начинал с полного размера и ~24 медленных кадров, пока регулятор опять не снижал (рывки в начале каждого жеста). Теперь в начале движения холст сразу такой, как выбрано; в покое — по-прежнему полный.
       Стартовые значения классов — CFG (этап 7 PERFORMANCE-V2, см. ниже). */
    const GOV_KEY = 'astreya-gov', govTtl = () => TIER === 'low' ? 288e5 : 600000;
    let learned = null;
    try { const j = JSON.parse(window.sessionStorage.getItem(GOV_KEY) || 'null'); if (j && Date.now() - j.t < govTtl()) learned = j; } catch (e) { /* — */ }
    /* СТАРТОВЫЙ МАСШТАБ (PERFORMANCE-V2, этап 7). Раньше сниженный холст появлялся только после серии из 24 медленных кадров (на слабом ноутбуке — полторы секунды рывков в начале первого жеста), а у класса low стартовал с 0,9.
       Теперь класс задаёт безопасный масштаб заранее (CFG.pc[tier].res / edge: high 1,0, mid 0,9, low 0,82 + кромки в 7 шагов), и он включается с НАЧАЛОМ движения (applyLearned). В покое холст полный (restoreQ возвращает 1,0 через ≈ 1,4 с без движения):
       заставка и все остановки — в полной резкости. Во время движения качество ступенями не чаще раза в 1,5 с (шаги 0,9 → 0,8 → 0,72 → пол) и только вниз; вверх — лишь в покое. Опыт самого регулятора (learned: сессия, 10 мин / 8 ч у low) главнее — берётся более осторожное из двух. */
    const startLf = () => { const c = CFG.pc[TIER]; return c.res < 1 || c.edge ? {r: c.res, e: c.edge ? 1 : 0, t: 0} : null; };
    const lrn = () => { const startL = startLf(), L = learned && Date.now() - learned.t <= govTtl() ? learned : null; return L && startL ? {r: Math.min(L.r, startL.r), e: L.e || startL.e} : (L || startL); };
    const learn = () => { if (isPortrait()) return; learned = {r: resScale, e: govEdge ? 1 : 0, t: Date.now()}; try { window.sessionStorage.setItem(GOV_KEY, JSON.stringify(learned)); } catch (e) { /* — */ } };
    const applyLearned = () => {
      const L = lrn();
      if (isPortrait() || !L || (resScale <= L.r + 1e-6 && (govEdge || !L.e))) return;
      resScale = Math.min(resScale, L.r); if (L.e && !govEdge) { govEdge = true; if (hall && hall.setRefine) hall.setRefine(7); }
      slowRun = 0; lastGov = now(); A.bc && A.bc('gov', (FLY ? 'fly ' : 'hero ') + (learned ? 'по памяти ' : 'старт ') + resScale + (govEdge ? ' e7' : '')); sizeCanvas(); armRestore();
    };
    /* качество возвращается, когда сцена остановилась: регулятор снижает холст при долгих кадрах (загрузка кадров, чужая вкладка, тяжёлая страница), но в покое кадры не считаются, а картинка должна быть
       резкой — через ≈ 1,4 с без движения холст снова полный. Если в движении опять будет медленно, регулятор снизит снова (не раньше, чем через 1,5 с и 24 медленных кадра) */
    const restoreQ = () => {
      restoreT = 0; if (dead || !hall || (resScale >= 1 && !govEdge)) return;
      if (now() - lastScrollT < 1100 || Math.abs(vp) > 1e-3 || fast) { restoreT = setTimeout(restoreQ, 600); return; }
      resScale = 1; if (govEdge) { govEdge = false; if (hall && hall.setRefine) hall.setRefine(-1); } slowRun = 0; lastGov = now(); A.bc && A.bc('gov', (FLY ? 'fly ' : 'hero ') + 'вернул 1'); sizeCanvas(); schedule();
    };
    const armRestore = () => { clearTimeout(restoreT); restoreT = setTimeout(restoreQ, 1400); };

    let wakeT = 0;
    const onScroll = () => { lastScrollT = performance.now(); quiet = 0; schedule(); if (FLY && PHALL) { clearTimeout(wakeT); wakeT = setTimeout(() => { if (!dead && hall && !trimmed && !scrolling()) { pumpDecode(); schedule(); } }, 420); } };          // пауза в прокрутке — догружаем отложенные ключи пролёта
    const onResize = () => { clearTimeout(rzTimer); rzTimer = setTimeout(() => { measureStatic(); sizeCanvas(); schedule(); }, 120); schedule(); };
    /* поменялась ориентация экрана (телефон ↔ компьютер): другой набор кадров, другая дорожка камеры — данные загружаем заново, холсты остаются теми же */
    const onMQ = () => {
      if (dead || FLY || set === dirOf()) return;
      gen++; set = dirOf(); inflight = 0; decN = 0; hierPos = 0; loadedKeys = 0; labelReady = false;
      for (const k in blobs) blobs[k].fill(null); for (const k in busy) busy[k].fill(0);
      resident.fill(0); resJ.fill(0); decoding.fill(0); lowDone.fill(0); lowJDone.fill(0); lowBusy.fill(0); decL = 0; upQ.length = 0; shownP = -1; fast = false; lowN = lowJN = 0;
      if (hall) hall.destroy(true); if (jar) jar.destroy(true); hall = jar = null; W = H = JW = JH = 0;
      measureStatic(); sizeCanvas(); pump(); initGL().then(() => { if (!dead) { pumpDecode(); schedule(); } }).catch(() => { root.classList.add('jar-off'); heroOff(); dead = true; }); schedule();
    };
    addEventListener('scroll', onScroll, {passive: true});
    addEventListener('resize', onResize);
    /* размер сцены может поменяться и без события resize (встроенные браузеры мессенджеров, панели браузера) — следим за самой сценой */
    let ro = null;
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(() => { if (dead) return; measureStatic(); sizeCanvas(); schedule(); }); ro.observe(stage); if (world) ro.observe(world); }
    portraitMQ.addEventListener && portraitMQ.addEventListener('change', onMQ);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!dead) { measureStatic(); schedule(); } });
    const onLoad = () => { if (dead) return; measureStatic(); pump(); schedule(); };
    addEventListener('load', onLoad);

    function destroyGL() {
      gen++; upQ.length = 0; clearTimeout(upTimer); upTimer = 0; clearTimeout(growT); growT = 0; clearTimeout(rzTimer); if (ro) ro.disconnect();
      removeEventListener('scroll', onScroll); removeEventListener('resize', onResize); removeEventListener('load', onLoad);
      document.removeEventListener('visibilitychange', sphStart); if (sph.raf) cancelAnimationFrame(sph.raf); sph.raf = 0;
      portraitMQ.removeEventListener && portraitMQ.removeEventListener('change', onMQ);
      if (hall) hall.destroy(false); if (jar) jar.destroy(false); hall = jar = null;
      if (!FLY) document.body.classList.remove('arch-hide', 'arch-nav', 'arch-live', 'arch-top');
    }

    set = dirOf();
    measureStatic();
    sizeCanvas();
    let booted = false;
    const boot = () => { if (booted) return Promise.resolve(); booted = true; return initGL().then(() => { if (!dead && (!FLY || glGate)) { pumpDecode(); schedule(); } }).catch(e => { root.classList.add('jar-off'); heroOff(); if (FLY) root.setAttribute('data-fly-why', 'ошибка запуска: ' + (e && e.message || e)); dead = true; }); };
    /* этап A: данные (без WebGL). Дорожка камеры, метка и текстуры шара — заранее, они малы; затем ключи (pump) */
    function openData(urgent) {
      if (urgent) dataUrgent = true;
      if (dataGate) return; dataGate = true; A.bc && A.bc('fly', 'данные');
      if (FLY) { camJson(dirOf()).catch(() => {}); if (ds.lbl && !FLYBAKE) lblBlob().catch(() => {}); if (ds.sa && ds.sn) sphBlobs().catch(() => {}); }
      pump();
    }
    /* этап B: графика (контекст WebGL, шейдеры, разворачивание ближайших ключей); данные, если их ещё не просили, просим теперь; идущая предзагрузка ему не мешает */
    /* этап B0, «компиляция» (prepare): контекст WebGL и шейдеры пролёта — в тихое окно после вступления, пока пользователь не двигается; текстуры, шар, метка и разворачивание ключей не трогаются (их включает activate).
       Третий проход: сборка шейдеров и приёмка программ (progFinish: запросы к видеокарте) раньше шли в момент прокрутки к журналу (loaf 165–184 мс «jar-gl.js tick» в журнале владельца) */
    function openCompile() { if (cmpGate || glGate) return; cmpGate = true; A.bc && A.bc('fly', 'компиляция (без текстур)'); if (!dataGate) openData(); boot(); }
    function openGL() { if (glGate) return; glGate = true; A.bc && A.bc('fly', 'графика'); if (!dataGate) openData(); if (booted) { if (hall) { finishGL(); pumpDecode(); schedule(); } } else boot(); pump(); schedule(); }          // пролёт поднимается (контексты WebGL, шейдеры), только когда читалка его позвала: страница при открытии не платит за вторую сцену
    pump(); if (!FLY) boot();
    schedule();
    const uOf = () => { const l = locate(cp); return l.k + l.t; };
    const self = {
      root,
      /* для проверок: держать кадры a…b в видеопамяти и дождаться, пока они развернутся (все — и зал, и спрайты) */
      prefetch(a, b) { pin = [Math.max(0, a), Math.min(NH - 1, b)]; return new Promise(res => { const t = setInterval(() => { let ok = !!hall; for (let k = pin[0]; k <= pin[1]; k++) if (!resident[k] || (!resJ[k] && !(FLY && k > 0))) ok = false; if (ok || dead) { clearInterval(t); res(ok); } else pumpDecode(); }, 80); }); },
      unpin() { pin = null; },
      govForce(k) { resScale = k; sizeCanvas(); armRestore(); schedule(); },          // для проверок: как если бы регулятор нагрузки снизил холст до k; через ≈ 1,4 с покоя он должен вернуться к полному
      /* для проверок: только уменьшенные копии (полные кадры и спрайты выгружены и не разворачиваются) — так выглядит прокрутка, пока рядом нет полных кадров */
      lowOnly(on) { lowOnlyF = !!on; if (on && hall) { for (let k = 0; k < NH; k++) { if (resident[k]) { hall.dropKey(k); resident[k] = 0; } if (resJ[k] && jar) { jar.dropSprite(k); resJ[k] = 0; } } } dirty = true; schedule(); },
      retune() { dirty = true; schedule(); },
      poke() { dirty = true; schedule(); },          // герой снова виден (house.js): догнать отложенные заливки и кадр          // класс понижен (demoteTier): следующее движение применит новые значения (startLf → applyLearned → sizeCanvas)
      fly: FLY, prepare() { if (FLY) openCompile(); }, preload(urgent) { if (FLY) { openData(urgent); if (urgent) pump(); } }, activate() { if (FLY) openGL(); }, warm() { if (FLY) openGL(); }, gates: () => ({data: dataGate, cmp: cmpGate, gl: glGate, ready: !!hall && firstDrawn, loaded: loadedKeys, n: NH}),          // preload — этап A (данные, без WebGL), activate — этап B (графика), warm — оба, как раньше
      /* телефон: пока читатель далеко от этого движка (герой — когда он погас, пролёт — когда журнал уже открыт), его видеопамять отдаётся: полные кадры, уменьшенные копии, спрайты, холсты в 2×2.
         Пролёт оставляет последний кадр целиком и три последних уменьшенных (подложка под журналом). trim(false) — всё разворачивается снова от положения (первыми — ближайшие кадры); ready() — можно ли нарисовать текущее положение */
      shrink(n) {                                                                      // вернулись выше конца героя: ключи пролёта дальше первых n (и их копии) отдаём — на подъезде к концу героя они развернутся снова
        if (!FLY || trimmed || !hall) return false; let any = 0;
        for (let k = n; k < NH; k++) { if (resident[k]) { hall.dropKey(k); resident[k] = 0; any++; } if (lowDone[k] === 1) { hall.dropLow(k); lowDone[k] = 0; lowN--; } }
        if (any) { A.bc && A.bc('shrink', any); dirty = true; } return any > 0;
      },
      trim(on) {
        on = !!on; if (on === trimmed) return; trimmed = on; A.bc && A.bc('trim', (FLY ? 'fly ' : 'hero ') + (on ? 'вкл' : 'выкл'));
        if (on) {
          fast = false; flushUploads(1e9);                                              // очередь отрабатывает вхолостую (при trimmed она только закрывает ImageBitmap и снимает отметки «разворачивается»)
          const keep = k => FLY ? k >= NH - 3 : (k >= NH - 3 || (NH - 1 - k) % 3 === 0);          // герой оставляет копии каждого 3-го кадра (так любое положение рисуется: plan() терпит промежутки до 2 кадров с каждой стороны) и трёх последних: быстрый возврат к герою показывает верный, пусть и мягкий кадр зала, а не пустую подложку, пока полные кадры разворачиваются (≈ +11 МБ видеопамяти)
          if (hall) for (let k = 0; k < NH; k++) {
            if (resident[k] && !(FLY && k === NH - 1)) { hall.dropKey(k); resident[k] = 0; }
            if (lowDone[k] === 1 && !keep(k)) { hall.dropLow(k); lowDone[k] = 0; lowN--; }
          }
          if (jar) for (let k = 0; k < NH; k++) {
            if (resJ[k]) { jar.dropSprite(k); resJ[k] = 0; }
            if (lowJDone[k] === 1 && !(FLY || keep(k))) { jar.dropSpriteLow(k); lowJDone[k] = 0; lowJN--; }
          }
          if (!FLY) { sizeCanvas(); sizeJar(); }
        } else { sizeCanvas(); sizeJar(); dirty = true; schedule(); pumpDecode(); }
      },
      ready() { return !!hall && !trimmed && firstDrawn && hall.plan(cp) === cp; },
      lastReady() { return !!hall && !!resident[NH - 1]; },          // последний ключ пролёта уже лежит в видеопамяти: только тогда можно выгружать остальные (trim оставляет его подложкой под журналом; не успел загрузиться — на экране остался бы кадр зала)
      jump(p, moving) { cp = pT = p; cpTick = p; pPrev = p; vp = moving ? 0.05 : 0; started = true; lastMove = performance.now(); flushUploads(1e9); if (hall) paint(performance.now()); vp = 0; if (!FLY) ui(p, true); },      // moving — для проверок: нарисовать так, как рисуется в движении (со сглаживанием кромок)
      state() {
        const ring = Array.prototype.slice.call(perfRing, 0, Math.min(perfN, perfRing.length)).sort((a, b) => a - b);
        let res = 0, resj = 0, lo = 0, loj = 0; for (let k = 0; k < NH; k++) { res += resident[k]; resj += resJ[k]; lo += lowDone[k] === 1 ? 1 : 0; loj += lowJDone[k] === 1 ? 1 : 0; }
        return {p: cp, pTarget: pT, u: uOf(), N: NH, loaded: loadedKeys, set, gl: !!hall, drawn: lastDraw, firstDrawn, resident: res, residentJar: resj, lows: lo, lowSprites: loj, resScale, tier: TIER, learned, dispMs: A.dispMs, dispSlow: A.dispSlow, govChanges, fast, up: {full: upN.full, low: upN.low, queued: upQ.length}, rest: vp === 0 && Math.abs(cp - pT) < 1e-5,
          jar: {loaded: blobs.j.filter(Boolean).length, n: NH, shown: jarShown, sprites: resj, label: labelReady},
          sphere: {ready: !!(hall && hall.sphereReady), yaw: sph.yaw, cur: [sph.hx, sph.hy], running: !!sph.raf, still: scrolling()}, jarOk: lastJarOk, fastNow: fast, trimmed,
          gate: {data: dataGate, cmp: cmpGate, gl: glGate}, grow: growR, net: inflight, decoding: decN, size: [W, H, JW, JH], perf: {n: perfN, mean: ring.length ? ring.reduce((s, v) => s + v, 0) / ring.length : 0, p95: ring.length ? ring[Math.floor(ring.length * 0.95)] : 0, max: ring.length ? ring[ring.length - 1] : 0}};
      },
      destroy() { dead = true; destroyGL(); for (const k in blobs) blobs[k].fill(null); }
    };
    self.complete = () => loadedKeys >= NH && blobs.z.every(Boolean) && (FLY ? !!blobs.j[0] : blobs.j.every(Boolean));
    return self;
  }

  function init() {
    const roots = Array.prototype.slice.call(document.querySelectorAll('.jar-story'));
    if (ctrls.length === roots.length && ctrls.every((c, i) => c.root === roots[i])) return;
    ctrls.forEach(c => c.destroy()); ctrls = [];
    roots.forEach(root => { try { ctrls.push(create(root)); } catch (e) { root.classList.add('jar-off'); } });
    ctrl = ctrls[0] || null;
  }
  A.heroTail = () => { const ar = document.getElementById('arch-story'); return ar ? heroTail(ar, ar.firstElementChild) : 0; };
  window.Astreya = A; A.jar = {init, get ctrl() { return ctrl; }, get ctrls() { return ctrls; }, get arch() { return ctrl; }, get fly() { return ctrls.find(c => c.fly) || null; }};
  /* где в документе «покой» героя (его верх под шапкой): от этой прокрутки считается уход текста героя (js/motion.js). Сцена есть — это конец её закреплённой части
     (кадры доиграли, текст и панель на месте); нет сцены (выключена, нет WebGL) — верх запасного героя под шапкой */
  A.heroBase = function () {
    const ar = document.getElementById('arch-story');
    if (ar && ar.offsetHeight) {
      const st = ar.firstElementChild, y = ar.getBoundingClientRect().top + scrollY + 0.97 * Math.max(0, ar.offsetHeight - (st ? st.clientHeight : innerHeight) - heroTail(ar, st));
      return Math.max(0, Math.round(y));
    }
    return 0;
  };

  /* подключаемся к инициализации страницы: при первой загрузке и после подмены содержимого (переходы между страницами) */
  const prev = A.initPage;
  A.initPage = function (r) { if (prev) prev.apply(this, arguments); init(); };
  if (document.readyState !== 'loading') init(); else document.addEventListener('DOMContentLoaded', init);
})();
