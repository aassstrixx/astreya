/* ASTREYA · демонстрация «Экосистема клиентов» — ядро: состояние, маршрутизация, общие компоненты.
   Всё — тестовые данные; ничего не отправляется, не сохраняется на сервере и не подключается к действующему сайту. */
(function () {
  'use strict';
  const M = window.ACM;
  const D = window.D = {M, V: {}};
  const SITE = '../../../';                                   // корень действующего сайта (только чтение картинок)
  D.img = f => SITE + 'assets/' + f;
  D.pack = (n, s) => SITE + 'assets/showroom/' + n + (s === false ? '' : '-s') + '.webp';
  D.rub = n => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ') + ' ₽';
  D.$ = (s, r) => (r || document).querySelector(s);
  D.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  D.esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  /* «сегодня» в демонстрации фиксировано, чтобы сроки (30 дней хранения, год до подтверждения) выглядели одинаково */
  const MON = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  D.today = new Date(2026, 11, 7, 10, 0);
  D.date = (days, full) => { const d = new Date(D.today.getTime() + days * 864e5); return d.getDate() + ' ' + MON[d.getMonth()] + (full ? ' ' + d.getFullYear() : ''); };
  D.time = () => D.today.toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'});

  /* ---------- состояние ---------- */
  /* Один аккаунт — несколько ролей: роли и статусы хранятся в аккаунте, а не в «кабинете».
     st[role]: none | review | info | approved (три статуса пользователя + «ещё не подавал»);
     reason[role]: {kind: 'clarify' | 'refuse', text} — при info; trial[role]: пробный профессиональный доступ при review. */
  D.S = {
    who: 'guest',                                              // роль, в которой смотрим: guest | client | pro | clinic | admin
    acct: 'maria',
    accts: {
      maria: {id: 'maria', name: 'Мария Лебедева', contact: 'maria.test@example.com', phone: '+7 900 000-00-00', city: 'Москва', roles: ['client'], st: {}, reason: {}, trial: {}, valid: {}, app: {}, team: [], orders: [], addr: 'Москва, ул. Тестовая, 2', consent: {pd: 1, stella: 1, mail: 0}},
      anna: {id: 'anna', name: 'Анна Соколова', contact: 'anna.test@example.com', phone: '+7 900 000-00-01', city: 'Москва', roles: ['client', 'pro'], st: {pro: 'approved'}, reason: {}, trial: {}, valid: {pro: '14 сентября 2027'}, app: {pro: 'A-1031'}, team: [], orders: [], addr: 'Москва, ул. Образцовая, 7', consent: {pd: 1, stella: 1, mail: 0}},
      etalon: {id: 'etalon', name: 'Клиника «Эталон»', person: 'Ирина Петрова', contact: 'purchase.test@example.com', phone: '+7 900 000-00-02', city: 'Москва', roles: ['clinic'], st: {clinic: 'approved'}, reason: {}, trial: {}, valid: {clinic: '29 октября 2027'}, app: {clinic: 'C-2007'}, orders: [], addr: 'Москва, ул. Тестовая, 1', consent: {pd: 1, stella: 0, mail: 0},
        team: [{n: 'Елена Власова', ph: '+7 900 111-22-33', st: 'active'}, {n: 'Павел Дмитриев', ph: '+7 900 111-22-44', st: 'active'}, {n: '', ph: '+7 900 111-22-55', st: 'invited'}]}
    },
    sent: false, draft: {}, checkout: false, fav: {client: ['p1', 'p3', 'p7'], pro: ['p4', 'p5', 'p1'], clinic: ['p5', 'p8', 'p2']},
    flow: null, adminSel: 'A-1043', adminLog: [], notes: 2, nUser: 0
  };
  D.DEFAULT = {client: 'maria', pro: 'anna', clinic: 'etalon'};
  D.A = () => D.S.accts[D.S.acct];
  D.st = r => r === 'client' ? 'approved' : (D.A().st[r] || 'none');
  /* уровень цены, который сейчас открыт: approved | trial | none */
  D.pst = r => { if (r === 'client') return 'none'; if (r === 'staff') r = 'clinic'; const A = D.A(), s = A.st[r]; return s === 'approved' ? 'approved' : (s === 'review' && A.trial[r]) ? 'trial' : 'none'; };
  D.ok = r => D.pst(r) !== 'none';
  D.ensureRole = r => { if (!D.A().roles.includes(r)) D.S.acct = D.DEFAULT[r]; };
  D.refused = r => D.st(r) === 'info' && (D.A().reason[r] || {}).kind === 'refuse';

  /* подписи статусов пользователя */
  D.STATUS = {
    none: {t: 'Не подано', c: ''}, review: {t: 'На проверке', c: 'warn'}, info: {t: 'Нужно уточнить', c: 'info'},
    approved: {t: 'Одобрено', c: 'ok'}
  };
  D.stLabel = r => D.refused(r) ? {t: 'Пока без профессиональных цен', c: 'bad'} : D.STATUS[D.st(r)];
  /* бейдж в шапке сайта и в кабинете: «Розница» / «На проверке» / «Профессиональный» (+ «Нужно уточнить») */
  D.badge = w => {
    if (w === 'guest') return {t: 'Розница', c: ''};
    if (w === 'client') return {t: 'Розница', c: ''};
    if (w === 'admin') return null;
    if (w === 'staff') return {t: 'Условия клиники', c: 'ok'};
    const st = D.st(w);
    if (st === 'approved') return {t: 'Профессиональный', c: 'ok'};
    if (st === 'review') return {t: 'На проверке' + (D.A().trial[w] ? ' · пробный доступ' : ''), c: 'warn'};
    if (st === 'info') return D.refused(w) ? {t: 'Розница', c: ''} : {t: 'Нужно уточнить', c: 'info'};
    return {t: 'Розница', c: ''};
  };
  D.WHO = {guest: 'Гость', client: 'Клиент', pro: 'Косметолог', clinic: 'Клиника', admin: 'Администратор', staff: 'Специалист клиники'};

  /* иконки (линейные, как на сайте) */
  const IC = {
    home: 'M3 11l9-8 9 8M5 10v10h14V10', box: 'M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8', list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
    heart: 'M12 21s-8-5.2-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 10c0 5.8-8 11-8 11z', gift: 'M3 9h18v4H3zM5 13v8h14v-8M12 9v12M12 9c-3 0-4-4-1.5-4S12 9 12 9zM12 9c3 0 4-4 1.5-4S12 9 12 9z',
    bell: 'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4', user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0', cog: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l2-1-2-4-2 1a7 7 0 00-2-1l-.5-2h-4L10 7a7 7 0 00-2 1L6 7 4 11l2 1a7 7 0 000 2l-2 1 2 4 2-1a7 7 0 002 1l.5 2h4L14 19a7 7 0 002-1l2 1 2-4-2-1a7 7 0 000-2z',
    leaf: 'M5 19c0-9 5-14 15-14 0 10-5 15-14 15zM5 19l7-7', book: 'M4 5a2 2 0 012-2h12v16H6a2 2 0 00-2 2zM4 19a2 2 0 012-2h12', cap: 'M2 9l10-5 10 5-10 5zM6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5',
    brief: 'M3 8h18v12H3zM9 8V5h6v3', chat: 'M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z', doc: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
    check: 'M5 12l5 5 9-10', lock: 'M6 11h12v10H6zM8 11V8a4 4 0 018 0v3', up: 'M12 16V4M7 9l5-5 5 5M5 20h14', arrow: 'M5 12h14M13 6l6 6-6 6', clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2',
    chart: 'M4 20V10M10 20V4M16 20v-8M22 20H2', tag: 'M3 12V3h9l9 9-9 9zM7.5 7.5h.01', users: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2 20a7 7 0 0114 0M17 4a3.5 3.5 0 010 7M22 20a7 7 0 00-4-6', star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
    repeat: 'M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z', file: 'M6 3h9l4 4v14H6zM14 3v5h5',
    swap: 'M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7', phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z'
  };
  D.ic = (n, cls) => `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[n] || IC.doc}"/></svg>`;

  /* ---------- цены ---------- */
  /* цена позиции для роли: профессиональная/оптовая — только при открытом доступе (approved/trial), иначе розница */
  D.unit = (p, who) => M.price(p, who === 'staff' ? 'clinic' : who, D.pst(who));
  D.sum = (lines, who) => lines.reduce((s, l) => s + D.unit(l.p, who) * l.q, 0);
  /* вид карточки: guest | client | pro | pro-pending | clinic | clinic-pending */
  D.view = () => {
    const w = D.S.who;
    if (w === 'staff') return 'clinic';
    if (w === 'pro' || w === 'clinic') return D.ok(w) ? w : w + '-pending';
    return w === 'client' ? 'client' : 'guest';
  };
  D.priceCard = (p, v, o) => {
    o = o || {};
    if (v === 'now') return `<article class="pcard now"><div class="pc-top"><span class="badge">Сейчас на сайте</span><span></span></div><div class="pc-img"><img src="${D.pack(p.img)}" alt="" loading="lazy"></div><h4>${p.name}</h4><p class="pc-sub">${p.sub}</p><div class="pc-price"><span class="pc-lbl">Цена</span><div class="pc-row"><b class="ask">по запросу</b></div></div><p class="pc-note">${D.ic('chat')}Цены на сайте не публикуются: условия подтверждает менеджер после заявки.</p><div class="pc-cta"><button class="btn ghost sm" data-act="quote">Запросить информацию</button></div><i class="pc-demo">СЕЙЧАС</i></article>`;
    const who = v.split('-')[0], appr = (v === 'pro' || v === 'clinic'), trial = appr && o.trial !== undefined ? o.trial : (appr && D.pst(who) === 'trial' && D.S.who === who);
    const u = appr ? M.price(p, who, 'approved') : p.retail, save = p.retail - u, pct = Math.round(save / p.retail * 100);
    const lbl = {guest: 'Розница', client: 'Ваша цена', pro: 'Профессиональная цена', clinic: 'Оптовая цена', 'pro-pending': 'Розница', 'clinic-pending': 'Розница'}[v];
    let top = '', note = '', cta = '';
    if (v === 'guest') { note = `<p class="pc-note">${D.ic('lock')}Профессиональная цена открывается после подтверждения статуса — розница видна всегда.</p>`; cta = `<a class="btn ghost sm" href="#/login">Войти и увидеть свои условия</a>`; }
    if (v === 'client') { note = `<p class="pc-note">${D.ic('gift')}Бонусы за заказ: <b>+${Math.round(p.retail * .03)} баллов</b> · повторный заказ в 1 клик</p>`; cta = `<button class="btn sm" data-act="add" data-id="${p.id}">В заказ</button>`; }
    if (v === 'pro') { top = trial ? `<span class="badge warn">${D.ic('clock')}Пробный доступ</span>` : `<span class="badge navy">${D.ic('shield')}Подтверждён</span>`; note = `<p class="pc-note">${D.ic('tag')}${trial ? 'Пробный профессиональный доступ — менеджер подтвердит статус ' + M.TERMS.slaText + '.' : 'Ваш статус подтверждён — профессиональная цена открыта.'}</p>`; cta = `<button class="btn sm" data-act="add" data-id="${p.id}">В заказ</button>`; }
    if (v === 'clinic') { top = `<span class="badge navy">${D.ic('brief')}Оптовый прайс</span>`; note = `<p class="pc-note">${D.ic('doc')}Условия клиники · сотрудникам — те же цены · договор и отсрочка — через менеджера</p>`; cta = `<button class="btn sm" data-act="add" data-id="${p.id}">В закупку</button> <button class="btn ghost sm" data-act="quote">Запросить КП</button>`; }
    if (v.endsWith('-pending')) {
      const st = o.st || D.st(who), lab = o.st ? D.STATUS[st] : D.stLabel(who); top = `<span class="badge ${lab.c}">${lab.t}</span>`;
      note = `<p class="pc-note">${D.ic('clock')}Ваша ${who === 'pro' ? 'профессиональная' : 'оптовая'} цена откроется после проверки (${M.TERMS.slaText}). Розничная цена действует уже сейчас.</p>`; cta = `<a class="btn ghost sm" href="#/status/${who}">Статус заявки</a>`;
    }
    const fav = (D.S.fav[D.S.who] || []).includes(p.id);
    return `<article class="pcard ${v}" data-id="${p.id}">
      <div class="pc-top">${top || '<span></span>'}${o.fav === false ? '' : `<button class="pc-fav${fav ? ' on' : ''}" data-act="fav" data-id="${p.id}" aria-label="В избранное">${D.ic('heart')}</button>`}</div>
      <div class="pc-img"><img src="${D.pack(p.img)}" alt="" loading="lazy"></div>
      <h4>${p.name}</h4><p class="pc-sub">${p.sub}${p.proOnly ? ' · <b>только для специалистов</b>' : ''}</p>
      <div class="pc-price"><span class="pc-lbl">${lbl}</span><div class="pc-row"><b>${D.rub(u)}</b>${appr ? `<s>${D.rub(p.retail)}</s>` : ''}</div>
        ${appr ? `<span class="pc-save">Выгода ${D.rub(save)} · −${pct}% от розницы</span>` : ''}</div>
      ${note}<div class="pc-cta">${cta}</div><i class="pc-demo">ДЕМО</i></article>`;
  };

  /* ---------- заявки (светофор): общий список для пользователя и админки ---------- */
  D.APPS = [];
  D.nextId = type => (type === 'pro' ? 'A-' : 'C-') + (1060 + (D.S.nUser += 1) + (type === 'pro' ? 0 : 960));
  /* создать/обновить заявку по итогам evaluate() и применить результат к аккаунту */
  D.applyEval = (acct, role, app, ev, extra) => {
    let rec = acct.app[role] && D.APPS.find(x => x.id === acct.app[role] && !x.decided && !x.seed);
    const when = D.date(0) + ', ' + D.time();
    if (!rec) {
      rec = Object.assign({id: D.nextId(role), type: role, name: acct.name, city: acct.city, date: D.date(0), link: {acct: acct.id, role}, history: [], docs: []}, extra || {});
      D.APPS.push(rec);
    }
    Object.assign(rec, {zone: ev.zone, auto: ev.auto, reasons: ev.reasons, question: ev.question, trial: ev.trial, refuse: ev.refuse, app, decided: ev.zone === 'green', status: ev.status});
    if (app.file) rec.docs = [{t: role === 'pro' ? 'Диплом или сертификат' : 'Лицензия на медицинскую деятельность', k: app.file}];
    else if (app.license) rec.docs = [{t: 'Лицензия на медицинскую деятельность', k: app.license}];
    rec.history.push({t: when, by: ev.auto ? 'Система' : 'Автопроверка', x: ev.zone === 'green' ? 'Автоматически одобрено — зелёная зона' : ev.zone === 'red' ? 'Автоматический отказ с причиной — красная зона' : 'Передано менеджеру — жёлтая зона'});
    acct.app[role] = rec.id; acct.st[role] = ev.status; acct.trial[role] = !!ev.trial;
    acct.reason[role] = ev.status === 'info' ? {kind: ev.refuse ? 'refuse' : 'clarify', text: ev.question} : null;
    if (ev.status === 'approved') acct.valid[role] = D.date(365, true);
    D.S.notes += 1;
    return rec;
  };

  /* ---------- маршрутизация ---------- */
  const view = D.$('#view');
  D.go = h => { if (location.hash === h) D.render(); else location.hash = h; };
  D.toast = (t, kind) => {
    const el = D.$('#toast'); el.className = 'toast on ' + (kind || ''); el.textContent = t; clearTimeout(D.toast.t); D.toast.t = setTimeout(() => el.classList.remove('on'), 2800);
  };
  const route = () => {
    const h = (location.hash || '#/').replace(/^#\/?/, ''), a = h.split('/').filter(Boolean);
    return {name: a[0] || 'home', a: a.slice(1)};
  };
  D.route = route;
  D.render = () => {
    const r = route(); const fn = D.V[r.name] || D.V.home;
    // права доступа демонстрации: кабинеты видят только «вошедшие»; админка — только администратор (в демо — переключатель)
    view.innerHTML = fn(r.a) || '';
    document.body.dataset.route = r.name; document.body.dataset.who = D.S.who;
    D.syncBar(); if (D.lastHash !== location.hash) window.scrollTo({top: 0}); D.lastHash = location.hash; D.bind && D.bind(r);
    document.body.classList.remove('drawer-open'); D.drawer && D.drawer('close');
  };
  D.syncBar = () => {
    D.$$('[data-who-btn]').forEach(b => b.classList.toggle('on', b.dataset.whoBtn === D.S.who));
    const r = route(); D.$$('.hd-nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#/' + r.name));
    const hb = D.$('#hd-st'), b = D.badge(D.S.who);
    if (hb) { hb.hidden = !b; if (b) { hb.className = 'badge ' + b.c; hb.innerHTML = `<span class="hd-st-l">Статус</span>${b.t}`; hb.title = 'Статус аккаунта в этой роли: от него зависят цены'; } }
  };
  D.setWho = w => {
    D.S.who = w;
    if (w === 'client' || w === 'pro' || w === 'clinic') D.ensureRole(w);
    D.go(w === 'guest' ? '#/' : w === 'admin' ? '#/admin/queue' : '#/cab/' + w + '/home');
  };

  /* ---------- общие клики ---------- */
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-who-btn]'); if (b) { D.setWho(b.dataset.whoBtn); return; }
    const t = e.target.closest('[data-act]'); if (!t) return;
    const act = t.dataset.act, id = t.dataset.id;
    if (act === 'fav') { const l = D.S.fav[D.S.who] || (D.S.fav[D.S.who] = []), i = l.indexOf(id); if (i < 0) l.push(id); else l.splice(i, 1); t.classList.toggle('on', i < 0); D.toast(i < 0 ? 'Добавлено в избранное' : 'Убрано из избранного'); if (route().a[1] === 'fav') D.render(); return; }
    if (act === 'add') { D.S.draft[id] = (D.S.draft[id] || 0) + 1; D.S.sent = false; D.toast('Добавлено в черновик заказа'); D.paintDraft && D.paintDraft(); return; }
    if (act === 'quote') { D.toast('Демонстрация: запрос менеджеру не отправляется', 'info'); return; }
    if (D.acts && D.acts[act]) D.acts[act](t, e);
  });
  window.addEventListener('hashchange', D.render);
  D.acts = {};
  D.boot = () => D.render();
})();
