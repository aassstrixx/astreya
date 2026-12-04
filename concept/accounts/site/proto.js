/* ASTREYA · прототип «Вход и ценники на действующем сайте».
   Действующий сайт открыт в iframe БЕЗ ИЗМЕНЕНИЙ; этот скрипт (из папки концепции) после загрузки каждой страницы накладывает слой:
   иконка входа в шапке и всплывающее окно, ценники в карточках и на странице товара, полоса над каталогом, сценарии регистрации (демонстрация),
   и подключает Stella к сценарию: настоящий чат сайта получает ответы про вход, цены, документы и статус с учётом категории пользователя.
   Файлы сайта не правятся; все цены и аккаунты — тестовые. */
(() => {
  'use strict';
  const M = window.ACM, SITE = '../../../';
  const $ = s => document.querySelector(s), $$ = s => Array.from(document.querySelectorAll(s));
  const frame = $('#site'), mf = $('#mf');
  const rub = n => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ') + ' ₽';
  const store = {get: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* без хранилища работает в памяти */ } }};

  /* ---------- категории (тестовые профили) ---------- */
  const PERS = {
    guest: {kind: 'guest', t: 'Гость'},
    client: {kind: 'client', t: 'Клиент', name: 'Мария Л.', ini: 'М'},
    pro_pending: {kind: 'pro', pending: true, t: 'Косметолог · заявка на рассмотрении', name: 'Анна С.', ini: 'А'},
    pro: {kind: 'pro', t: 'Косметолог · подтверждён', name: 'Анна С.', ini: 'А'},
    clinic_pending: {kind: 'clinic', pending: true, t: 'Клиника · заявка на рассмотрении', name: 'Клиника «Эталон»', ini: 'К'},
    clinic: {kind: 'clinic', t: 'Клиника · проверена', name: 'Клиника «Эталон»', ini: 'К'}
  };
  let who = store.get('cn:who'); if (!PERS[who]) who = 'guest';
  const per = () => PERS[who];
  const OPT = {guestPrices: store.get('cn:gp') !== '0'};
  const MODEL = M.MODELS.B;

  /* ---------- тестовые цены: детерминированно из id и вида товара (на сайте цен нет) ---------- */
  const RANGE = {serum: [4200, 6800], cream: [3200, 5400], ampoule: [5600, 9200], sun: [2600, 3900], care: [2800, 4600], prep: [4800, 7800], decor: [1900, 3200], program: [12000, 24000], gel: [2400, 3600], hair: [1900, 3300], peel: [3800, 6200], cleanse: [1800, 2800], device: [24000, 38000]};
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  let PROD = {};
  const retailOf = p => { const r = RANGE[p.kind] || [3000, 5000]; return Math.round((r[0] + (hash(p.id) % 1000) / 1000 * (r[1] - r[0])) / 100) * 100; };
  const loaded = fetch(SITE + 'data/products.json').then(r => r.json()).then(list => { list.forEach(p => { PROD[p.id] = {id: p.id, name: p.name, brand: p.brand, kind: p.kind, retail: retailOf(p)}; }); }).catch(() => {});
  const approvedPro = () => per().kind === 'pro' && !per().pending, approvedClinic = () => per().kind === 'clinic' && !per().pending;
  const unit = p => approvedPro() ? Math.round(p.retail * (1 - MODEL.pro) / 10) * 10 : approvedClinic() ? Math.round(p.retail * (1 - MODEL.clinic) / 10) * 10 : p.retail;

  /* ---------- иконки ---------- */
  const SV = d => `<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">${d}</svg>`;
  const I = {
    user: '<svg class="ic" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle cx="10" cy="7" r="3.2"/><path d="M3.8 16.5a6.2 6.2 0 0 1 12.4 0"/></svg>',
    lock: SV('<rect x="4.5" y="9" width="11" height="8" rx="2"/><path d="M7 9V6.5a3 3 0 0 1 6 0V9"/>'), clock: SV('<circle cx="10" cy="10" r="7"/><path d="M10 6v4.2l2.8 1.6"/>'), tag: SV('<path d="M3 10.5V3.5h7l7 7-7 7z"/><circle cx="7" cy="7" r="1"/>'),
    chat: SV('<path d="M17 10a6.5 6.5 0 0 1-9.4 5.8L3.5 17l1.1-3.9A6.5 6.5 0 1 1 17 10z"/>'), x: SV('<path d="M5 5l10 10M15 5L5 15"/>'),
    star: SV('<path d="m10 2.5 2.2 4.5 4.9.7-3.6 3.4.9 4.9L10 13.6l-4.4 2.4.9-4.9L2.9 7.7 7.8 7z"/>'),
    cli: SV('<rect x="3" y="6.5" width="14" height="10" rx="2"/><path d="M7.5 6.5v-2h5v2M10 9.5v4M8 11.5h4"/>'), cap: SV('<path d="M2 8l8-4 8 4-8 4zM5.5 10v3.5c0 1 2 2 4.5 2s4.5-1 4.5-2V10"/>'), arrow: '→'
  };
  const TYPES = {
    client: {t: 'Клиент', s: 'Личный уход, история заказов, повтор в 1 клик', ic: I.user.replace(' class="ic"', '')},
    pro: {t: 'Косметолог', s: 'Профессиональный прайс после проверки диплома или сертификата', ic: I.cap},
    clinic: {t: 'Клиника', s: 'Оптовый прайс, договор и персональный менеджер', ic: I.cli}
  };

  /* ---------- ценник ----------
     mode: без значения — полный (список, страница товара, карточка и быстрый просмотр);
           'compact' — 1–2 строки для карусели «Рекомендуем» (в карточке почти нет места);
           'panel'   — подсказка при наведении на товар витрины (без дополнительных условий) */
  const priceBlock = (id, mode) => {
    const p = PROD[id]; if (!p) return null; const k = per().kind, u = unit(p), pend = !!per().pending, compact = mode === 'compact', full = !mode;
    const head = t => compact ? '' : `<div class="cn-h"><span class="cn-l">${t}</span><span class="cn-demo">ДЕМО</span></div>`;
    const show = OPT.guestPrices || k === 'client' || approvedPro() || approvedClinic();
    let cls = '', html = '';
    if (k === 'guest' || pend) {
      cls = pend ? 'pend' : 'guest';
      const tip = pend ? 'Профессиональная цена — после проверки статуса' : 'Цены для специалистов и клиник — после входа';
      const txt = compact ? (pend ? 'на проверке' : 'профцена после входа') : mode === 'panel' ? (pend ? 'профцена — после проверки' : 'профцена — после входа') : tip;
      const note = `<button class="cn-note z3" type="button" data-cn="${pend ? 'status' : 'acc'}" title="${tip}">${pend ? I.clock : I.lock}${txt}</button>`;
      html = `${head(show ? 'Розница' : 'Цена')}<div class="cn-r">${show ? `<b>${rub(p.retail)}</b>` : '<b class="ask">по запросу</b>'}</div>${note}`;
    } else if (k === 'client') {
      cls = 'client'; html = `${head('Ваша цена')}<div class="cn-r"><b>${rub(p.retail)}</b></div>${full ? `<span class="cn-note">${I.star}+${Math.round(p.retail * .03)} баллов за заявку</span>` : ''}`;
    } else if (k === 'pro') {
      cls = 'pro'; html = `${head('Профессиональная цена')}<div class="cn-r"><b>${rub(u)}</b><s>${rub(p.retail)}</s></div><span class="cn-save">${compact ? '−' + Math.round(MODEL.pro * 100) + ' % · экономия ' + rub(p.retail - u) : 'Экономия ' + rub(p.retail - u) + ' · −' + Math.round(MODEL.pro * 100) + ' %'}</span>${full ? `<span class="cn-note">${I.tag}Ступени за объём: от 50 тыс. ₽ — ещё −5 %</span>` : ''}`;
    } else {
      cls = 'clinic'; html = `${head('Оптовая цена')}<div class="cn-r"><b>${rub(u)}</b><s>${rub(p.retail)}</s></div><span class="cn-save">${compact ? '−' + Math.round(MODEL.clinic * 100) + ' % · экономия ' + rub(p.retail - u) : 'Экономия ' + rub(p.retail - u) + ' · −' + Math.round(MODEL.clinic * 100) + ' %'}</span>${full ? `<span class="cn-note">${I.tag}Мин. заказ ${rub(MODEL.min.clinic)} · КП и договор — у менеджера</span>` : ''}`;
    }
    return {cls, html};
  };

  /* ---------- слой на странице сайта ---------- */
  let win = null, doc = null;
  const CSS_URL = new URL('overlay.css', location.href).href;
  function ensureCss() { if (doc.getElementById('cn-css')) return; const l = doc.createElement('link'); l.id = 'cn-css'; l.rel = 'stylesheet'; l.href = CSS_URL; doc.head.appendChild(l); }

  function decorate() {
    if (!doc || !doc.body) return; ensureCss();
    // 1) иконка входа
    const cta = doc.querySelector('.hdr-cta');
    if (cta) {
      let b = cta.querySelector('.cn-acc');
      if (!b) { b = doc.createElement('button'); b.type = 'button'; b.setAttribute('data-cn', 'acc'); b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false'); const ref = cta.querySelector('.hdr-partner') || cta.querySelector('.burger'); cta.insertBefore(b, ref); }
      const p = per(), guest = p.kind === 'guest';
      b.className = 'icon-btn cn-acc ' + (guest ? 'is-guest' : 'is-in');
      b.setAttribute('aria-label', guest ? 'Войти или создать аккаунт' : 'Аккаунт: ' + p.t); b.title = guest ? 'Войти или создать аккаунт' : p.t;
      b.innerHTML = guest ? I.user : `${p.ini}<i class="cn-st ${p.pending ? 'w' : ''}"></i>`;
    }
    // 2) ценники в карточках и на странице товара
    doc.querySelectorAll('.pcard[data-id] .pb').forEach(pb => {
      const id = pb.closest('.pcard').getAttribute('data-id'), pr = priceBlock(id); if (!pr) return;
      let el = pb.querySelector(':scope > .cn-price');
      if (!el) { el = doc.createElement('div'); const pf = pb.querySelector('.pf'); pb.insertBefore(el, pf); }
      el.className = 'cn-price ' + pr.cls; el.innerHTML = pr.html;
    });
    doc.querySelectorAll('.shw-pc[data-id] .shw-pc-b').forEach(pb => {
      const id = pb.closest('.shw-pc').getAttribute('data-id'), pr = priceBlock(id, 'compact'); if (!pr) return;
      let el = pb.querySelector(':scope > .cn-price');
      if (!el) { el = doc.createElement('div'); pb.insertBefore(el, pb.querySelector('.shw-ask')); }
      el.className = 'cn-price compact ' + pr.cls; el.innerHTML = pr.html;
      pb.closest('.shw-pc').classList.add('cn-has');
    });
    const pp = doc.querySelector('.p-page[data-product]');
    if (pp) {
      const id = pp.getAttribute('data-product'), pr = priceBlock(id), host = pp.querySelector('.dt-plaque .lead') || pp.querySelector('.p-info .lead');
      if (pr && host) { let el = pp.querySelector('.cn-price.big'); if (!el) { el = doc.createElement('div'); host.insertAdjacentElement('afterend', el); } el.className = 'cn-price big ' + pr.cls; el.innerHTML = pr.html; }
    }
    observePanels(); decoratePanels();
    // 3) полоса над каталогом: сразу под первым экраном (внутри раскрывающегося списка она была бы скрыта)
    const rest = doc.querySelector('.shw-rest'); const old = doc.querySelector('.cn-strip');
    if (rest && doc.body.getAttribute('data-page') === 'catalog') {
      const s = stripHTML(), key = s ? who + (OPT.guestPrices ? '1' : '0') : '';
      if (!s) { if (old) old.remove(); }
      else if (!old || old.getAttribute('data-k') !== key) { if (old) old.remove(); const d = doc.createElement('div'); d.className = 'cn-strip ' + s.cls; d.setAttribute('data-k', key); d.innerHTML = s.html; rest.insertBefore(d, rest.firstChild); }
    } else if (old) old.remove();
    wire();
  }
  /* ---------- цены на товарах витрины: подсказка при наведении, карточка после нажатия, быстрый просмотр ---------- */
  function putPrice(host, id, mode, place) {
    const pr = priceBlock(id, mode); let el = host.querySelector('.cn-price[data-cn-m="' + (mode || 'full') + '"]');
    if (!pr) { if (el) el.remove(); return; }
    if (!el) { el = doc.createElement('div'); el.setAttribute('data-cn-m', mode || 'full'); place(el); }
    el.className = 'cn-price ' + (mode || 'full') + ' ' + pr.cls; el.setAttribute('data-id', id); el.innerHTML = pr.html;
  }
  function decoratePanels() {
    if (!doc || !doc.body) return;
    const tip = doc.querySelector('.shw-tip');
    if (tip && tip._id && tip.querySelector('.t-d')) putPrice(tip, tip._id, 'panel', el => tip.insertBefore(el, tip.querySelector('.t-tg')));
    const card = doc.querySelector('.shw-card');
    if (card && card._id && card.querySelector('.c-d')) putPrice(card, card._id, null, el => card.querySelector('.c-d').insertAdjacentElement('afterend', el));
    const qv = doc.querySelector('.qv-info');
    if (qv && qv.querySelector('.qv-d')) { const b = qv.querySelector('[data-id]'), id = b && b.getAttribute('data-id'); if (id) putPrice(qv, id, null, el => qv.querySelector('.qv-d').insertAdjacentElement('afterend', el)); }
  }
  function observePanels() {
    if (!win.MutationObserver) return;
    [doc.querySelector('.shw-tip'), doc.querySelector('.shw-card')].forEach(n => { if (n && !n.__cnObs) { n.__cnObs = true; new win.MutationObserver(decoratePanels).observe(n, {childList: true}); } });
    if (!doc.__cnQv) { doc.__cnQv = true; new win.MutationObserver(ms => { if (ms.some(m => Array.prototype.some.call(m.addedNodes, n => n.nodeType === 1 && (n.matches('.qv-info') || n.querySelector('.qv-info'))))) decoratePanels(); }).observe(doc.body, {childList: true, subtree: true}); }
  }
  function stripHTML() {
    const p = per(), x = `<button class="cn-x" type="button" data-cn="strip-close" aria-label="Скрыть">${I.x}</button>`;
    if (p.kind === 'guest') {
      if (store.get('cn:strip') === '1') return null;
      return {cls: '', html: `<span class="cn-sic">${I.lock.replace('<svg', '<svg')}</span><div class="cn-tx"><b>Вы косметолог или представляете клинику?</b><small>Войдите — увидите профессиональную или оптовую цену. Запрос информации по-прежнему работает без аккаунта.</small></div><div class="cn-bt"><button class="cn-btn" type="button" data-cn="acc">Войти или создать аккаунт</button><button class="cn-btn g" type="button" data-cn="ask" data-q="Помоги выбрать тип аккаунта">${I.chat}Спросить Стеллу</button></div>${x}`};
    }
    if (p.pending) return {cls: 'w', html: `<span class="cn-sic">${I.clock}</span><div class="cn-tx"><b>Заявка на рассмотрении</b><small>Пока действуют розничные цены. Профессиональные откроются сразу после проверки — до 2–3 рабочих дней.</small></div><div class="cn-bt"><button class="cn-btn g" type="button" data-cn="status">Статус заявки</button><button class="cn-btn g" type="button" data-cn="ask" data-q="Что с моей заявкой?">${I.chat}Спросить Стеллу</button></div>`};
    if (p.kind === 'client') return {cls: '', html: `<span class="cn-sic">${I.star}</span><div class="cn-tx"><b>Вы вошли как клиент</b><small>Розничные цены, бонусы и повтор заказа. Профессиональные цены — для подтверждённых специалистов.</small></div><div class="cn-bt"><button class="cn-btn g" type="button" data-cn="cabinet">Мои заявки</button></div>`};
    return {cls: 'ok', html: `<span class="cn-sic">${I.star}</span><div class="cn-tx"><b>${p.kind === 'pro' ? 'Профессиональные цены включены' : 'Оптовые цены включены'}</b><small>${p.kind === 'pro' ? 'Подтверждённый специалист · ступени за объём 5 / 10 / 15 %' : 'Проверенная организация · персональный менеджер и КП'}</small></div><div class="cn-bt"><button class="cn-btn g" type="button" data-cn="cabinet">Кабинет</button><button class="cn-btn g" type="button" data-cn="ask" data-q="Какая у меня цена?">${I.chat}Спросить Стеллу</button></div>`};
  }

  /* ---------- всплывающее окно входа ---------- */
  function popHTML() {
    const p = per(), asst = `<button class="cn-stella" type="button" data-cn="ask" data-q="Помоги выбрать тип аккаунта">${I.chat}<span>Не уверены, что выбрать? Спросите Стеллу</span></button>`;
    if (p.kind === 'guest') {
      return `<h3>Войти или создать аккаунт</h3><p class="cn-sub">Условия и цены зависят от вашего статуса. Запрос информации работает и без аккаунта.</p>
        <div class="cn-pop-sep">Создать аккаунт</div>
        ${Object.entries(TYPES).map(([k, t]) => `<button class="cn-row" type="button" data-cn="signup:${k}"><span class="cn-ic">${t.ic}</span><span><b>${t.t}</b><small>${t.s}</small></span><i class="cn-go">→</i></button>`).join('')}
        <div class="cn-pop-sep">Уже есть аккаунт</div>
        <div class="cn-chips"><button class="cn-chip" type="button" data-cn="login:client">Войти как клиент</button><button class="cn-chip" type="button" data-cn="login:pro">как косметолог</button><button class="cn-chip" type="button" data-cn="login:clinic">как клиника</button></div>${asst}`;
    }
    const lvl = approvedPro() ? `Вам доступен <b>профессиональный прайс</b>: −${Math.round(MODEL.pro * 100)} % от розницы и ступени за объём.` : approvedClinic() ? `Вам доступен <b>оптовый прайс</b>: −${Math.round(MODEL.clinic * 100)} % от розницы, КП и договор.` : p.pending ? 'Пока действуют <b>розничные цены</b>. Профессиональные откроются после проверки.' : 'Вам доступны <b>розничные цены</b>, бонусы и повтор заказа.';
    return `<div class="cn-me"><span class="cn-av">${p.ini}</span><div><b>${p.name}</b><span class="cn-badge ${p.pending ? 'w' : ''}">${p.pending ? 'На рассмотрении' : p.kind === 'client' ? 'Контакт подтверждён' : 'Статус подтверждён'}</span></div></div><div class="cn-lvl">${lvl}</div>
      <button class="cn-row" type="button" data-cn="cabinet"><span class="cn-ic">${I.user.replace(' class="ic"', '')}</span><span><b>Личный кабинет</b><small>Заявки, избранное, предложения</small></span><i class="cn-go">→</i></button>
      ${p.kind !== 'client' ? `<button class="cn-row" type="button" data-cn="status"><span class="cn-ic">${I.clock}</span><span><b>Статус и документы</b><small>${p.pending ? 'Проверка заявки' : 'Срок действия и обновление'}</small></span><i class="cn-go">→</i></button>` : ''}
      <button class="cn-stella" type="button" data-cn="ask" data-q="${p.pending ? 'Что с моей заявкой?' : 'Что мне доступно в аккаунте?'}">${I.chat}<span>Спросить Стеллу о моих условиях</span></button>
      <div class="cn-pop-sep">Аккаунт</div><div class="cn-chips"><button class="cn-chip" type="button" data-cn="logout">Выйти</button></div>`;
  }
  function popEl() { let el = doc.getElementById('cn-pop'); if (!el) { el = doc.createElement('div'); el.id = 'cn-pop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Вход и аккаунт'); doc.body.appendChild(el); } return el; }
  function openPop() {
    const b = doc.querySelector('.cn-acc'); if (!b) return; const el = popEl(); el.innerHTML = popHTML();
    const r = b.getBoundingClientRect(); el.style.top = Math.round(r.bottom + 10) + 'px'; el.style.right = Math.max(12, Math.round(win.innerWidth - r.right)) + 'px'; el.style.left = '';
    requestAnimationFrame(() => el.classList.add('on')); b.setAttribute('aria-expanded', 'true');
  }
  function closePop() { const el = doc && doc.getElementById('cn-pop'); if (el) el.classList.remove('on'); const b = doc && doc.querySelector('.cn-acc'); if (b) b.setAttribute('aria-expanded', 'false'); }
  const popOpen = () => { const el = doc && doc.getElementById('cn-pop'); return !!(el && el.classList.contains('on')); };

  /* ---------- сценарии (демонстрация в окне поверх сайта) ---------- */
  let modalKind = '', poll = 0;
  const mapDemo = S => !S ? null : S.who === 'client' ? 'client' : S.who === 'pro' ? (S.st.pro === 'approved' ? 'pro' : 'pro_pending') : S.who === 'clinic' ? (S.st.clinic === 'approved' ? 'clinic' : 'clinic_pending') : null;
  function pushToDemo() {
    const w = mf.contentWindow; if (!w || !w.D) return; const k = per().kind;
    if (k === 'pro') w.D.S.st.pro = per().pending ? 'review' : 'approved'; if (k === 'clinic') w.D.S.st.clinic = per().pending ? 'review' : 'approved'; if (k !== 'guest') w.D.S.who = k;
    w.D.render();
  }
  function openModal(hash, title, kind) {
    closePop(); modalKind = kind; $('#mt').textContent = title; $('#modal').classList.add('on'); $('#modal').setAttribute('aria-hidden', 'false');
    mf.onload = () => { if (modalKind !== 'signup') pushToDemo(); };
    mf.src = '../demo/index.htm?embed=1#/' + hash; clearInterval(poll); poll = setInterval(syncFromDemo, 400);
  }
  function closeModal() { $('#modal').classList.remove('on'); $('#modal').setAttribute('aria-hidden', 'true'); clearInterval(poll); setTimeout(() => { mf.src = 'about:blank'; }, 350); modalKind = ''; }
  function syncFromDemo() {
    try {
      const w = mf.contentWindow, S = w && w.D && w.D.S, np = mapDemo(S); if (!np || np === who) return;
      const was = who; setPersona(np, true);
      if (modalKind === 'signup' && was === 'guest') { toast('Аккаунт создан · ' + per().t); setTimeout(closeModal, 900); }
    } catch (e) { /* окно ещё загружается */ }
  }

  /* ---------- действия ---------- */
  const H = {
    acc: () => popOpen() ? closePop() : openPop(),
    ask: (arg, t) => { closePop(); try { win.Astreya.stella.ask(t.getAttribute('data-q')); } catch (e) { toast('Stella недоступна на этой странице'); } },
    signup: type => openModal('signup/' + type, 'Создать аккаунт · ' + TYPES[type].t, 'signup'),
    login: key => { setPersona(key); closePop(); toast('Вы вошли: ' + per().t); },
    logout: () => { setPersona('guest'); closePop(); toast('Вы вышли из аккаунта'); },
    cabinet: () => openModal('cab/' + (per().kind === 'guest' ? 'client' : per().kind) + '/home', 'Личный кабинет · ' + per().t, 'cabinet'),
    status: () => openModal('status/' + (per().kind === 'clinic' ? 'clinic' : 'pro'), 'Статус заявки · ' + per().t, 'status'),
    'strip-close': () => { store.set('cn:strip', '1'); const s = doc.querySelector('.cn-strip'); if (s) s.remove(); },
    prices: () => { const c = doc.querySelector('.cn-price'); if (c) { c.scrollIntoView({behavior: 'smooth', block: 'center'}); const card = c.closest('.pcard') || c; card.classList.add('cn-flash'); setTimeout(() => card.classList.remove('cn-flash'), 1700); } }
  };
  function wire() {
    if (doc.__cn) return; doc.__cn = true;
    doc.addEventListener('click', e => {
      const t = e.target.closest('[data-cn]');
      if (t) { e.preventDefault(); e.stopPropagation(); const [a, arg] = t.getAttribute('data-cn').split(':'); if (H[a]) H[a](arg, t); return; }
      if (popOpen() && !e.target.closest('#cn-pop') && !e.target.closest('.cn-acc') && !e.target.closest('[data-cn="ask"]')) closePop();
    }, true);
    doc.addEventListener('keydown', e => { if (e.key === 'Escape' && popOpen()) { closePop(); const b = doc.querySelector('.cn-acc'); if (b) b.focus(); } });
  }

  /* ---------- Stella: ответы про вход, цены, документы и статус внутри настоящего чата сайта ---------- */
  const R = (text, o) => Object.assign({text, text2: '', intent: 'concept', topic: 'concept', chips: [], cards: [], events: [], links: [], actions: [], steps: [], sure: true}, o || {});
  const A = (act, l, q) => ({act, l, q: q || ''});
  const RX = {status: /(заявк[аеуи]?.{0,25}(статус|рассмотр|провер|одобр))|что с (моей )?заявк|статус (заявк|аккаунт|провер)/i, docs: /документ|диплом|сертификат|ЕГРЮЛ|лиценз/i, account: /аккаунт|кабинет|войти|вход\b|регистр|зарегистр|логин|тип аккаунта|что мне доступно/i, price: /цен|стоим|прайс|скидк|сколько стоит|дорог/i};
  function findProduct(text) { const t = text.toLowerCase(); let best = null; Object.values(PROD).forEach(p => { const n = (p.name || '').toLowerCase(); if (n.length >= 4 && t.indexOf(n) >= 0 && (!best || n.length > best.name.length)) best = p; }); return best; }
  function conceptReply(text) {
    const p = per(), k = p.kind, g = k === 'guest';
    const prod = findProduct(text);
    if (prod && RX.price.test(text)) {
      const u = unit(prod), card = [prod.id];
      const line = approvedPro() || approvedClinic() ? `${prod.name}: розница ${rub(prod.retail)}, для вас ${rub(u)} — экономия ${rub(prod.retail - u)} (−${Math.round((1 - u / prod.retail) * 100)} %). От 50 тыс. ₽ в заявке — ещё ступени за объём.` : OPT.guestPrices || k === 'client' ? `${prod.name}: розничная цена ${rub(prod.retail)} (демонстрационная). ${p.pending ? 'Профессиональная цена откроется после проверки заявки.' : g ? 'Косметологам и клиникам после подтверждения статуса — профессиональные условия.' : ''}` : `${prod.name}: цена по запросу — условия подтверждает менеджер.`;
      return R(line, {cards: card, actions: g ? [A('concept-signup', 'Создать аккаунт косметолога', 'pro')] : [A('concept-prices', 'Показать цены в каталоге')]});
    }
    if (RX.status.test(text)) {
      if (g || k === 'client') return R('Статус бывает только у косметологов и клиник: их заявки проверяет администратор. Если вы специалист — создайте аккаунт, приложите диплом или сертификат с подтверждением практики.', {actions: [A('concept-signup', 'Создать аккаунт косметолога', 'pro'), A('concept-signup', 'Создать аккаунт клиники', 'clinic')]});
      if (p.pending) return R('Ваша заявка на рассмотрении: проверка занимает до 2–3 рабочих дней. До решения действуют розничные цены. Как только статус изменится, придёт письмо и сообщение в кабинете.', {actions: [A('concept-status', 'Открыть статус заявки')], chips: ['Какие документы нужны?']});
      return R('Статус подтверждён — профессиональные условия открыты. Документы можно обновлять; напоминание придёт за 30 дней до окончания срока.', {actions: [A('concept-status', 'Статус и документы')]});
    }
    if (RX.docs.test(text) && !prod) {
      return R(k === 'clinic' || k === 'guest' && /клиник|организ/i.test(text) ? 'Для клиники достаточно выписки из ЕГРЮЛ и лицензии на медицинскую деятельность. Салон без лицензии получает профессиональный уровень, а учебному центру или сети условия согласует менеджер.' : 'Косметологу достаточно диплома о профильном образовании или переподготовке. Либо сертификат повышения квалификации вместе с подтверждением практики. Не нужно загружать всё сразу.', {actions: g ? [A('concept-signup', 'Создать аккаунт косметолога', 'pro'), A('concept-signup', 'Создать аккаунт клиники', 'clinic')] : [A('concept-status', 'Статус и документы')]});
    }
    if (RX.account.test(text) || (g && RX.price.test(text) && /(профессиональн|косметолог|клиник|оптов)/i.test(text))) {
      if (g) return R('Аккаунт нужен, чтобы видеть свои условия: подтверждённым косметологам и клиникам открываются профессиональный и оптовый прайс. Запрос информации по-прежнему работает без аккаунта. Скажите, кто вы — я подскажу, как создать нужный.', {actions: [A('concept-signup', 'Я косметолог', 'pro'), A('concept-signup', 'Я представляю клинику', 'clinic'), A('concept-signup', 'Покупаю для себя', 'client'), A('concept-login', 'Войти как тестовый косметолог', 'pro')], chips: ['Какие документы нужны?']});
      const tail = approvedPro() ? 'Вам доступен профессиональный прайс и ступени за объём.' : approvedClinic() ? 'Вам доступен оптовый прайс, КП и персональный менеджер.' : p.pending ? 'Пока действуют розничные цены, профессиональные откроются после проверки.' : 'Вам доступны розничные цены, бонусы и повтор заказа.';
      return R(`Вы вошли как ${p.t.toLowerCase()}. ${tail}`, {actions: [A('concept-cabinet', 'Личный кабинет'), A('concept-prices', 'Показать мои цены')]});
    }
    if (RX.price.test(text)) {
      if (g) return R(OPT.guestPrices ? 'На карточках показаны демонстрационные розничные цены. Профессиональные и оптовые условия открываются только после подтверждения статуса. Скидка за объём — 5, 10 и 15 % от 50, 150 и 300 тыс. ₽; точные условия подтверждает менеджер.' : 'Цены на сайте не публикуются: условия подтверждает менеджер. Подтверждённым косметологам и клиникам прайс открывается в аккаунте, скидка за объём — до 15 %.', {actions: [A('concept-signup', 'Создать аккаунт', 'pro'), A('concept-prices', 'Показать цены в каталоге')]});
      if (k === 'client') return R('Вам доступны розничные цены и бонусы за заявки. Профессиональные цены — для подтверждённых специалистов.', {actions: [A('concept-prices', 'Показать цены в каталоге')]});
      if (p.pending) return R('Пока действуют розничные цены: заявка на рассмотрении. Профессиональная цена откроется сразу после одобрения.', {actions: [A('concept-status', 'Статус заявки')]});
      return R(approvedPro() ? `Для вас действует профессиональный прайс: −${Math.round(MODEL.pro * 100)} % от розницы. От 50 тыс. ₽ в заявке добавляются ступени: 5 %, от 150 тыс. — 10 %, от 300 тыс. — 15 %. Итог не ниже −38 % от розницы.` : `Для вас действует оптовый прайс: −${Math.round(MODEL.clinic * 100)} % от розницы, минимальная сумма ${rub(MODEL.min.clinic)}. Индивидуальные условия и КП обсуждает персональный менеджер.`, {actions: [A('concept-prices', 'Показать мои цены')]});
    }
    return null;
  }
  const STARTERS = {guest: ['Как получить профессиональные цены?', 'Помоги выбрать тип аккаунта'], client: ['Что мне доступно в аккаунте?'], pro_pending: ['Что с моей заявкой?', 'Какие документы нужны?'], pro: ['Какая у меня цена?', 'Что мне доступно в аккаунте?'], clinic_pending: ['Что с моей заявкой?', 'Какие документы нужны?'], clinic: ['Какая у меня цена?', 'Что мне доступно в аккаунте?']};
  function installStella() {
    const S = win && win.Astreya; if (!S || !S.brain || S.brain.__cn) return; S.brain.__cn = true;
    const orig = S.brain.createBrain;
    S.brain.createBrain = function () {
      const b = orig.apply(this, arguments), r0 = b.reply, s0 = b.starters;
      b.reply = function (text) { try { const c = conceptReply(String(text || '')); if (c) return c; } catch (e) { /* штатный ответ */ } return r0.apply(this, arguments); };
      b.starters = function () { const base = s0.apply(this, arguments) || [], mine = STARTERS[who] || []; return mine.concat(base.filter(x => mine.indexOf(x) < 0)).slice(0, 6); };
      return b;
    };
    S.actions = S.actions || {};
    S.actions['concept-signup'] = t => H.signup(t.getAttribute('data-q') || 'pro');
    S.actions['concept-login'] = t => H.login(t.getAttribute('data-q') || 'pro');
    S.actions['concept-cabinet'] = () => H.cabinet();
    S.actions['concept-status'] = () => H.status();
    S.actions['concept-prices'] = () => { try { S.actions['asst-close'] && S.actions['asst-close'](); } catch (e) { /* чат уже закрыт */ } H.prices(); };
  }
  /* при смене категории чат начинается заново без служебного сообщения сайта «Диалог очищен» */
  const resetStella = () => { try { const S = win.Astreya; if (S.stella.state().interacted && S.actions['asst-reset']) { const t = S.toast; S.toast = () => {}; try { S.actions['asst-reset'](); } finally { S.toast = t; } } } catch (e) { /* чата ещё нет */ } };

  /* ---------- подключение к странице сайта ---------- */
  function attach() {
    try { win = frame.contentWindow; doc = frame.contentDocument; if (!doc || !doc.body) return; } catch (e) { return; }
    doc.__cn = false; installStella(); loaded.then(() => { decorate(); });
    const S = win.Astreya; if (S && !S.__cnInit) { S.__cnInit = true; const prev = S.initPage; S.initPage = function () { const r = prev && prev.apply(this, arguments); setTimeout(decorate, 60); return r; }; }
    const grid = doc.getElementById('cat-grid');
    if (grid && win.MutationObserver) { let tm = 0; new win.MutationObserver(() => { clearTimeout(tm); tm = setTimeout(decorate, 80); }).observe(grid, {childList: true}); }
    [400, 1500, 3500].forEach(ms => setTimeout(() => { if (doc === frame.contentDocument) decorate(); }, ms));
  }
  frame.addEventListener('load', attach);

  /* ---------- панель управления прототипом ---------- */
  function setPersona(key, fromDemo) {
    who = key; store.set('cn:who', key); $$('[data-who]').forEach(b => b.classList.toggle('on', b.dataset.who === key));
    decorate(); if (popOpen()) openPop(); resetStella();
    if (!fromDemo && $('#modal').classList.contains('on')) pushToDemo();
  }
  function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); }
  $$('[data-who]').forEach(b => b.addEventListener('click', () => { setPersona(b.dataset.who); }));
  $$('[data-go]').forEach(b => b.addEventListener('click', () => { frame.src = SITE + b.dataset.go; }));
  $('#gp').checked = OPT.guestPrices; $('#gp').addEventListener('change', e => { OPT.guestPrices = e.target.checked; store.set('cn:gp', OPT.guestPrices ? '1' : '0'); decorate(); });
  $('#dev').addEventListener('click', e => { document.body.classList.toggle('m'); e.target.classList.toggle('on'); e.target.textContent = document.body.classList.contains('m') ? 'Компьютер' : 'Телефон'; setTimeout(decorate, 450); });
  $('#reset').addEventListener('click', () => { store.set('cn:strip', '0'); setPersona('guest'); });
  $('#mx').addEventListener('click', closeModal); $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
  const why = on => { $('#whym').classList.toggle('on', on); $('#whym').setAttribute('aria-hidden', String(!on)); };
  $('#why').addEventListener('click', () => why(true)); $('#whyx').addEventListener('click', () => why(false)); $('#whym').addEventListener('click', e => { if (e.target.id === 'whym') why(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeModal(); why(false); } });
  $$('[data-who]').forEach(b => b.classList.toggle('on', b.dataset.who === who));
  window.CNProto = {setPersona, decorate, per: () => ({who, kind: per().kind})};
})();
