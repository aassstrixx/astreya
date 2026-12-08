/* astreya-performance.js — общий диспетчер ресурсов главной (docs/PERFORMANCE-V2.md, этап 6).
   Зачем. На главной работают сразу четыре потребителя: основная сцена героя (WebGL-движок #1), пролёт камеры к журналу (WebGL-движок #2), журнал (≈130 картинок, 3D-листы)
   и фоновая загрузка. Раньше они стартовали каждый по своему таймеру (3 с, 2,5 с, 5 с после открытия страницы) и в самый неудачный момент делили один поток: вступление, проявление баночки и первая
   прокрутка героя шли рывками на слабых компьютерах. Теперь порядок задаёт одно место.

   Приоритеты (меньше число — важнее):
     1  основная анимация и видимая сцена          — это сами движки (jar.js): диспетчер их не ставит в очередь, а только знает их состояние и не мешает им
     2  кадры для ближайшего движения героя        — тоже внутри движка (pickNext/pumpDecode); пока они в работе (зонд A.perf.probe('hero')), задачи 3–5 ждут
     3  подготовка перехода (пролёт: данные, затем графика) — задачи house.js
     4  изображения ближайших страниц журнала       — задачи house.js
     5  остальное фоновое (дальние кадры, дальние страницы)
   Правила:
     • пока идёт вступление (заставка/шторка/проявление баночки) и пока основная сцена не нарисовала первый кадр, фоновые задачи 3–5 не запускаются (лёгкие, «только сеть» — ждут лишь первого кадра героя);
     • при активной прокрутке (последние 220 мс) фон уступает главной сцене: задачи ждут её остановки (кроме лёгких: сеть прокрутке не мешает);
     • задачи 4–5 ждут, пока основная сцена догрузит кадры из сети (у задач 3 есть свои ограничения параллелизма — см. jar.js → CFG);
     • задача идёт в свободное время (requestIdleCallback, запасной вариант — setTimeout), по возможности пачкой, пока в кадре остаётся запас;
     • постоянного цикла нет: пока очередь пуста, ничего не запланировано; если задачи есть, но им нельзя, проверка идёт всё реже (250 → 1000 мс), а сигналы (set) будят очередь сразу;
     • страховка: если основная сцена так и не показалась за STALL мс (нет WebGL, ошибка), условия «вступление / сцена» не соблюдаются — фон не должен простаивать вечно.
   Что должен делать «срочный» код (пользователь уже подъехал к журналу): не ставить задачу в очередь, а вызвать действие напрямую (house.js → prepareFly(true)): диспетчер для фона, а не для необходимого.
   API: A.perf.task(fn, {id, prio, needs, step, light}) → {cancel(), pending}; A.perf.set(ключ|объект, значение) — состояние от движков; A.perf.probe(имя, fn) — зонд нагрузки; A.perf.can(prio) → '' | причина; A.perf.idle(fn, timeout);
        A.perf.intro(мс) — вступление идёт ещё столько; A.perf.state() — снимок для проверок и ?diag=1. */
(function () {
  'use strict';
  const A = window.Astreya = window.Astreya || {};
  if (A.perf) return;
  const now = () => performance.now();
  const QUIET = 220;                 // мс без прокрутки — прокрутка закончилась
  const STALL = 30000;               // мс: после этого срока условия «вступление» и «сцена не нарисована» больше не держат фон
  const t0 = now();
  const S = {
    intro: false,                    // вступление идёт (true ставит движок героя при создании; снимает intro(мс) после того, как шторка поднялась)
    introUntil: 0,                   // …и ещё до этого момента (performance.now)
    heroDrawn: false,                // герой нарисовал первый кадр
    noHero: false,                   // героя не будет (нет WebGL, ошибка, режим без анимации): ждать нечего
    heroOff: false,                  // читалка уже на экране вместо героя (журнал в закреплённой сцене): работа героя больше не видимая сцена и фон не задерживает (house.js → setLive)
    lastScroll: -1e9,
    hidden: !!document.hidden
  };
  const probes = {};                 // зонды: A.perf.probe('hero', () => ({net, up})) — движок отдаёт число запросов и разворачиваний в работе; читаются только когда в очереди есть задачи (устаревшего значения не бывает)
  const Q = [];                      // очередь задач: {id, prio, fn, needs, step, seq, tAdd}
  let seq = 0, timer = 0, armed = 0, tok = 0, backoff = 250, ran = 0, wakes = 0;

  const veiled = () => { const sp = document.getElementById('splash'), v = document.getElementById('curtain'); return !!sp || !!(v && (v.classList.contains('in') || v.classList.contains('instant'))); };
  /* можно ли сейчас фоновой работе приоритета prio: '' — можно, иначе причина отказа */
  function can(prio, light) {
    if (S.hidden) return 'hidden';
    const stalled = now() - t0 > STALL;
    /* лёгкая задача (light) — только сеть, без работы главного потока (предзагрузка данных второго движка): ей достаточно, чтобы герой уже показал первый кадр; вступление и прокрутка ей не мешают
       (запросов мало — CFG.preload, а то, что пользователь подъедет к журналу раньше, чем придут данные, хуже нескольких фоновых запросов) */
    if (!stalled && !S.noHero) {
      if (!light && (S.intro || now() < S.introUntil || veiled())) return 'intro';
      if (!S.heroDrawn) return 'hero';
    }
    if (!light && now() - S.lastScroll < QUIET) return 'scroll';
    const h = probes.hero && !S.heroOff ? probes.hero() : null;
    if (h) { if (prio >= 3 && !light && h.up > 0 && !stalled) return 'heroWork'; if (prio >= 4 && h.net > 0 && !stalled) return 'heroNet'; }
    return '';
  }
  /* свободное время: requestIdleCallback; без него (Safari) — короткий таймер, а «запас времени» считаем сами (≈ 8 мс от начала вызова) */
  function idle(fn, timeout) {
    if (typeof window.requestIdleCallback === 'function') return window.requestIdleCallback(fn, {timeout: timeout || 800});
    return setTimeout(() => { const s = now(); fn({didTimeout: false, timeRemaining: () => Math.max(0, 8 - (now() - s))}); }, 40);
  }
  /* одно отложенное пробуждение очереди; повторный вызов отменяет прежнее (токен tok: устаревший таймер или простой молча отбрасываются) */
  function arm(delay) {
    if (!Q.length || S.hidden) return;
    const my = ++tok; armed = 1; clearTimeout(timer);
    timer = setTimeout(() => { if (my === tok) idle(dl => { if (my === tok) run(dl); }, 800); }, delay || 0);
  }
  function run(dl) {
    armed = 0;
    if (!Q.length) return;
    const left = () => dl && dl.timeRemaining ? dl.timeRemaining() : 8;
    let did = 0, blocked = '', gated = false;
    for (let guard = 0; guard < 6 && Q.length; guard++) {
      Q.sort((a, b) => a.prio - b.prio || a.seq - b.seq);
      let q = null;                                                                   // needs() может снять задачу (cancel) или поставить новую — выбираем по копии очереди
      for (const c of Q.slice()) {
        if (c.dead) continue;
        const r = can(c.prio, c.light); if (r) { gated = true; if (!blocked || r === 'scroll') blocked = r; continue; }
        if (c.needs) { let okn = false; try { okn = !!c.needs(); } catch (e) { okn = false; } if (!okn) { if (!blocked) blocked = 'needs'; continue; } }
        q = c; break;
      }
      const j = q ? Q.indexOf(q) : -1;
      if (j < 0) break;
      if (did && left() < 6 && !(dl && dl.didTimeout)) { arm(16); return; }        // запаса времени не осталось: остальное — в следующий свободный промежуток
      Q.splice(j, 1); did++; ran++;
      let more = false; try { more = q.fn(dl) === true && q.step; } catch (e) { more = false; }
      if (more && !q.dead) { q.seq = ++seq; Q.push(q); }
    }
    if (!Q.length) { backoff = 250; return; }
    /* остались задачи, которым сейчас нельзя: прокрутка — проверим, когда она остановится; остальное — всё реже (сигналы set() будят очередь сразу) */
    if (did) backoff = 250;
    else backoff = Math.min(1000, Math.round(backoff * 1.6));
    arm(blocked === 'scroll' ? Math.max(30, QUIET - (now() - S.lastScroll) + 20) : did ? 16 : gated ? backoff : 3000);          // условия самих задач (needs) меняются событиями (kick) — страховочная проверка редкая
  }
  const kick = () => { if (!Q.length) return; wakes++; backoff = 250; arm(0); };

  window.addEventListener('scroll', () => { S.lastScroll = now(); }, {passive: true});          // только метка времени: ни работы, ни планирования в обработчике
  document.addEventListener('visibilitychange', () => { S.hidden = !!document.hidden; if (!S.hidden) kick(); });

  A.perf = {
    P: {SCENE: 1, NEAR: 2, TRANSITION: 3, PAGES: 4, BG: 5},
    can, idle, kick, veiled,
    scrolling: () => now() - S.lastScroll < QUIET,                     // идёт прокрутка (дёшево: без снимка состояния)
    /* «страница ничего не делает»: нет прокрутки ms мс, вступление прошло, герой дорисован и не разворачивает кадры; '' — тихо (для честного замера частоты экрана) */
    quiet(ms) { if (S.hidden || now() - S.lastScroll < (ms || 700) || S.intro || now() < S.introUntil || veiled()) return false; if (!S.heroDrawn && !S.noHero) return false; const h = probes.hero && !S.heroOff ? probes.hero() : null; return !(h && (h.up > 0 || h.net > 0)); },
    probe(name, fn) { probes[name] = fn; },
    /* фоновая задача. light — задача лёгкая для главного потока (только сеть: предзагрузка данных): её не задерживает работа героя по разворачиванию кадров. fn(deadline) выполняется, когда can(prio) пусто и needs() (если есть) истинно; вернула true и step — поставится снова (шаг за шагом). Задача с тем же id заменяет прежнюю */
    task(fn, o) {
      o = o || {}; const prio = o.prio || 5;
      if (o.id) for (let i = Q.length - 1; i >= 0; i--) if (Q[i].id === o.id) { Q[i].dead = true; Q.splice(i, 1); }
      const q = {id: o.id || '', prio, fn, needs: o.needs, step: !!o.step, light: !!o.light, seq: ++seq, dead: false};
      Q.push(q); arm(0);
      return {cancel() { q.dead = true; const i = Q.indexOf(q); if (i >= 0) Q.splice(i, 1); }, get pending() { return Q.indexOf(q) >= 0; }};
    },
    cancel(id) { for (let i = Q.length - 1; i >= 0; i--) if (Q[i].id === id) { Q[i].dead = true; Q.splice(i, 1); } },
    /* состояние от движков: set('heroNet', 3) или set({heroDrawn: true, intro: false}); очередь будится, когда что-то освободилось */
    set(k, v) {
      const o = typeof k === 'object' ? k : {[k]: v}; let freed = false;
      for (const n in o) { const prev = S[n], nv = o[n]; if (prev === nv) continue; S[n] = nv; if (n === 'heroDrawn' || n === 'noHero' || n === 'heroOff' ? !!nv : !nv) freed = true; }          // будим очередь, когда что-то освободилось: сцена показана, героя не будет, вступление закончилось
      if (freed && Q.length) kick();
    },
    /* вступление идёт ещё ms миллисекунд (вызывает движок героя, когда шторка поднялась и началось проявление) */
    intro(ms) { S.intro = false; S.introUntil = now() + ms; if (Q.length) arm(Math.max(0, ms) + 30); },
    state() { return {intro: S.intro || now() < S.introUntil || veiled(), heroDrawn: S.heroDrawn, noHero: S.noHero, heroOff: S.heroOff, hero: probes.hero ? probes.hero() : null, scrolling: now() - S.lastScroll < QUIET, hidden: S.hidden, queue: Q.map(q => q.id + ':' + q.prio), gate: {3: can(3), 4: can(4), 5: can(5)}, ran, wakes, armed: !!armed}; }
  };
})();
