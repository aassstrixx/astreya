/* Демонстрация: личные кабинеты (клиент, косметолог, клиника, специалист клиники), роли аккаунта, команда клиники. Только тестовые данные. */
(function () {
  'use strict';
  const D = window.D, {M, $, $$, esc, ic, rub} = D, V = D.V, P = id => M.PRODUCTS.find(p => p.id === id);

  const NAV = {
    client: [['home', 'Главная', 'home'], ['catalog', 'Каталог', 'box'], ['orders', 'Заказы и повтор', 'list'], ['fav', 'Избранное', 'heart'], ['care', 'Мой уход', 'leaf'], ['offers', 'Предложения', 'gift'], ['become', 'Добавить роль', 'swap'], ['notes', 'Уведомления', 'bell'], ['profile', 'Профиль', 'user'], ['settings', 'Настройки', 'cog']],
    pro: [['home', 'Главная', 'home'], ['catalog', 'Каталог', 'box'], ['orders', 'Заказы и повтор', 'list'], ['fav', 'Избранное', 'heart'], ['library', 'Библиотека и обучение', 'book'], ['protocols', 'Подбор протоколов', 'leaf'], ['offers', 'Предложения', 'gift'], ['notes', 'Уведомления', 'bell'], ['profile', 'Профиль', 'user'], ['settings', 'Настройки', 'cog']],
    clinic: [['home', 'Главная', 'home'], ['catalog', 'Каталог', 'box'], ['orders', 'Закупки и повтор', 'list'], ['fav', 'Избранное', 'heart'], ['team', 'Сотрудники', 'users'], ['procure', 'Закупки и КП', 'brief'], ['manager', 'Менеджер', 'chat'], ['offers', 'Предложения', 'gift'], ['notes', 'Уведомления', 'bell'], ['profile', 'Профиль', 'user'], ['settings', 'Настройки', 'cog']],
    staff: [['home', 'Главная', 'home'], ['catalog', 'Каталог', 'box'], ['orders', 'Заказы и повтор', 'list'], ['fav', 'Избранное', 'heart']]
  };
  const IMG = {client: ['house/room-finder.webp', '40% 58%'], pro: ['house/room-expertise.webp', '55% 58%'], clinic: ['house/room-academy.webp', '50% 60%'], staff: ['house/room-academy.webp', '50% 60%']};
  const first = n => String(n).split(' ')[0];
  const orgName = A => A.org ? A.org.name.replace(/ \(тест\)/, '') : A.name;
  const prof = who => {
    const A = D.A();
    if (who === 'clinic') return {name: A.id === 'etalon' ? 'Клиника «Эталон»' : orgName(A), sub: 'Организация · ' + (A.city || 'Москва') + (A.id === 'etalon' ? ' · договор Т-014' : ''), role: 'владелец'};
    if (who === 'staff') return {name: 'Елена Власова', sub: 'Специалист клиники «Эталон»', role: 'сотрудник'};
    if (who === 'pro') return {name: A.name, sub: 'Косметолог · ' + (A.city || '—'), role: 'косметолог'};
    return {name: A.name, sub: 'Клиент' + (A.id === 'maria' ? ' · с марта 2026' : ''), role: 'клиент'};
  };
  const ok = who => who === 'client' || who === 'staff' || D.ok(who);
  const kpi = (l, v, s) => `<div class="kpi"><span>${l}</span><b>${v}</b>${s ? `<small>${s}</small>` : ''}</div>`;
  const lines = l => l.map(([id, q]) => ({p: P(id), q}));
  const priceRole = who => who === 'staff' ? 'clinic' : who;
  const sumOf = (l, who) => D.sum(lines(l), priceRole(who));
  const roleLabel = {client: 'Клиент', pro: 'Косметолог', clinic: 'Клиника'};

  /* ---------- оболочка ---------- */
  V.cab = a => {
    const who = ['client', 'pro', 'clinic', 'staff'].includes(a[0]) ? a[0] : 'client', tab = a[1] || 'home';
    D.S.who = who; document.body.dataset.who = who;
    if (who === 'staff') D.S.acct = 'etalon'; else D.ensureRole(who);
    const A = D.A(), pr = prof(who), nav = NAV[who], fn = TAB[tab] || TAB.home, im = IMG[who];
    const b = D.badge(who), pl = who === 'client' ? 'Розничный' : who === 'staff' ? 'Оптовый · условия клиники' : ok(who) ? (who === 'pro' ? 'Профессиональный' : 'Оптовый') + (D.pst(who) === 'trial' ? ' (пробный)' : '') : 'Розничный (до подтверждения)';
    return `<div class="cab wrap">
      <aside class="cab-nav">
        <div class="cab-me"><span class="avatar big">${pr.name[0]}</span><div><b>${pr.name}</b><small>${pr.sub}</small></div></div>
        <div class="cab-st"><span class="badge ${b.c}">${b.t}</span></div>
        ${A.roles.length > 1 && who !== 'staff' ? `<div class="cab-roles"><span class="tiny mut">Роли этого аккаунта</span><div class="chips">${A.roles.map(r => `<a class="chip${r === who ? ' on' : ''}" href="#/cab/${r}/home">${roleLabel[r]}</a>`).join('')}</div></div>` : ''}
        <nav>${nav.map(([k, t, i]) => `<a href="#/cab/${who}/${k}" class="${k === tab ? 'on' : ''}">${ic(i)}<span>${t}</span>${k === 'notes' ? `<i class="cnt">${D.S.notes}</i>` : ''}</a>`).join('')}</nav>
        <div class="cab-pr"><span class="tiny mut">Прайс в этом кабинете</span><b>${pl}</b></div>
        <button class="btn gold sm cab-stella" data-act="stella">${ic('chat')}Спросить Стеллу</button>
      </aside>
      <div class="cab-main">
        <div class="cab-hero"><img src="${D.img(im[0])}" alt="" style="object-position:${im[1]}"><i></i></div>
        <div class="cab-body" data-tab="${tab}">${fn(who)}</div>
      </div></div>`;
  };

  const TAB = {};
  const head = (eb, t, s) => `<header class="tab-h"><span class="eyebrow">${eb}</span><h2>${t}</h2>${s ? `<p class="mut">${s}</p>` : ''}</header>`;
  const empty = (t, s, btn, href) => `<div class="card pad empty"><h3>${t}</h3><p class="mut">${s}</p><a class="btn sm" href="${href}">${btn}</a></div>`;
  const hist = who => D.A().id === 'maria' || D.A().id === 'anna' || D.A().id === 'etalon';

  /* ---------- главная ---------- */
  TAB.home = who => {
    const A = D.A(), st = D.st(who);
    if (who === 'client') return `${head('Личный кабинет', 'Здравствуйте, ' + first(A.name), 'Всё для ухода и повторных покупок — в одном месте.')}
      <div class="kpis">${kpi('Заказов', hist() ? 3 + A.orders.length : A.orders.length, hist() ? 'последний — 12 ноября' : 'пока нет')}${kpi('Баллы', hist() ? '1 240' : '0', 'за заказы начисляются автоматически')}${kpi('Избранное', D.S.fav.client.length, 'товаров')}</div>
      ${D.navCard('client')}
      <div class="two-col"><div class="card pad"><h3>Стелла советует</h3><p class="mut small">Учитывает ваши заказы и предпочтения — если вы это разрешили при первом заказе или в профиле.</p><div class="mini-row">${['p2', 'p6'].map(id => mini(id, 'client')).join('')}</div><button class="btn ghost sm" data-act="stella">Обсудить со Стеллой</button></div>
        ${A.roles.includes('pro') && A.roles.includes('clinic') ? '' : `<div class="card pad plate-g"><span class="badge">Один аккаунт</span><h3>Работаете в косметологии?</h3><p class="mut">Добавьте роль в пару кликов — профиль и контакты уже есть, регистрироваться заново не нужно.</p><a class="btn gold sm" href="#/cab/client/become">Добавить роль</a></div>`}</div>`;
    if (who === 'pro') return `${head('Кабинет специалиста', 'Здравствуйте, ' + first(A.name), ok('pro') ? 'Профессиональные условия открыты.' : 'Профессиональные цены откроются после проверки.')}
      ${verifyCard('pro')}${D.navCard('pro')}
      <div class="kpis">${kpi('Заказов за год', hist() && st === 'approved' ? 7 : A.orders.length, hist() && st === 'approved' ? 'последний — 21 ноября' : 'пока нет')}${kpi('Статус', D.badge('pro').t, st === 'approved' ? 'до ' + (A.valid.pro || '—') : M.TERMS.slaText)}${kpi('Ближайший семинар', '17 декабря', 'Москва · осталось 6 мест')}</div>
      <div class="two-col"><div class="card pad"><h3>Ближайший семинар</h3><p class="mut small">Протокол мягких пилингов · Москва · 17 декабря · осталось 6 мест</p><button class="btn sm" data-act="evt">Записаться (демо)</button></div>
        <div class="card pad"><h3>Подбор протокола</h3><p class="mut small">Выберите задачу клиента — получите сочетание продуктов с обоснованием.</p><a class="btn ghost sm" href="#/cab/pro/protocols">Открыть подбор</a></div></div>
      <div class="card pad"><h3>Для специалиста</h3><div class="mini-row">${['p4', 'p5', 'p1'].map(id => mini(id, 'pro')).join('')}</div></div>`;
    if (who === 'staff') return `${head('Кабинет специалиста клиники', 'Здравствуйте, Елена', 'Вы работаете по условиям клиники «Эталон» — собственных документов не требуется.')}
      <div class="card pad verify ok"><span class="badge ok">${ic('users')}Специалист клиники</span><p class="mut small">Цены и условия — клиники «Эталон». Договор, документы организации и список сотрудников вам не показываются. <a href="#/cab/clinic/team">← к владельцу клиники</a></p></div>
      <div class="card pad"><h3>Закупки для кабинета</h3><div class="mini-row">${['p4', 'p5', 'p1'].map(id => mini(id, 'staff')).join('')}</div><a class="btn sm" href="#/cab/staff/catalog">Открыть каталог</a></div>`;
    const O = A.org || {};
    return `${head('Кабинет организации', orgName(A), ok('clinic') ? 'Оптовый прайс и условия клиники.' : 'Оптовые условия откроются после проверки организации.')}
      ${verifyCard('clinic')}${D.navCard('clinic')}
      <div class="kpis">${kpi('Закупок за квартал', hist() && st === 'approved' ? 6 : A.orders.length, hist() && st === 'approved' ? 'последняя — 24 ноября' : 'пока нет')}${kpi('Сотрудники', (A.team || []).filter(x => x.st === 'active').length, (A.team || []).filter(x => x.st === 'invited').length + ' ждут приглашения')}${kpi('Тип организации', O.cat ? M.ORG_CATS[O.cat].t.split(' ')[0] : 'Медицинская', O.inn ? 'ИНН ' + O.inn : '')}</div>
      <div class="two-col"><div class="card pad mgr"><span class="avatar big">Д</span><div><h3>Дмитрий К. — ваш менеджер</h3><p class="mut small">Пн–Пт, 10:00–18:00 · отвечает в течение часа</p><a class="btn ghost sm" href="#/cab/clinic/manager">Написать менеджеру</a></div></div>
        <div class="card pad"><h3>Сотрудники клиники</h3><p class="mut small">Приглашайте по телефону — сотрудники получают условия клиники без своих документов.</p><a class="btn ghost sm" href="#/cab/clinic/team">Управлять командой</a></div></div>
      ${hist() ? `<div class="card pad"><h3>Повторить закупку</h3><p class="mut small">Шаблон «Кабинет, ежемесячно» · 4 позиции</p><p class="big">${rub(sumOf([['p1', 12], ['p2', 10], ['p4', 8], ['p5', 4]], 'clinic'))}</p><button class="btn sm" data-act="repeat" data-id="p1:12,p2:10,p4:8,p5:4">Повторить в 1 клик</button></div>` : ''}`;
  };
  const mini = (id, who) => { const p = P(id), u = D.unit(p, priceRole(who)); return `<div class="mini"><img src="${D.pack(p.img)}" alt=""><span><b>${p.name}</b><small>${rub(u)}</small></span></div>`; };
  const verifyCard = who => {
    const A = D.A(), st = D.st(who), lab = D.stLabel(who), r = A.reason[who] || {};
    if (st === 'approved') return `<div class="card pad verify ok"><span class="badge ok">${ic('shield')}${who === 'pro' ? 'Подтверждённый специалист' : 'Проверенная организация'}</span><p class="mut small">Подтверждено до ${A.valid[who] || D.date(300, true)} · раз в год — один клик · <a href="#/status/${who}">история проверки</a></p><button class="btn ghost sm" data-act="reconfirm">Подтвердить, что всё без изменений</button></div>`;
    const txt = st === 'info' ? (r.text || 'Нужно уточнить данные.') : st === 'none' ? 'Добавьте один файл — и профессиональные цены откроются ' + M.TERMS.slaText + '.' : (A.trial[who] ? 'Пробный доступ ' + M.TERMS.trialDays + ' дней открыт — менеджер подтвердит ' + M.TERMS.slaText + '.' : 'Проверка — ' + M.TERMS.slaText + '.');
    return `<div class="card pad verify ${st === 'none' ? '' : lab.c}"><span class="badge ${lab.c}">${st === 'none' ? 'Розница' : lab.t}</span><p class="mut small">${txt} ${D.refused(who) || st === 'none' || st === 'info' ? '' : 'До решения действуют розничные цены.'} <a href="#/status/${who}">Подробнее о статусе →</a></p></div>`;
  };

  /* ---------- каталог и черновик заказа ---------- */
  D.draftHTML = () => {
    const who = D.S.who, A = D.A(), ids = Object.keys(D.S.draft).filter(k => D.S.draft[k] > 0);
    if (D.S.sent) return `<h4>Заявка отправлена (демо)</h4><ol class="after"><li><b>Менеджер подтверждает</b> состав и цену в рабочее время</li><li><b>Счёт</b> — в кабинет и на почту</li><li><b>Отгрузка</b> — статус в разделе «Заказы»</li></ol><p class="small mut">Точные условия подтверждает менеджер — как и сейчас на сайте.</p><button class="btn ghost sm" data-act="clear">Новая заявка</button>`;
    if (!ids.length) return `<h4>Заявка менеджеру (черновик)</h4><p class="mut small">Добавьте товары — внизу появится состав. Цену фиксирует менеджер при подтверждении.</p>`;
    const ls = ids.map(id => ({p: P(id), q: D.S.draft[id]})), pr = priceRole(who);
    const list = `<ul class="dl">${ls.map(l => `<li><span>${l.p.name}</span><span class="qty"><button data-act="qty" data-id="${l.p.id}:-1" aria-label="Меньше">−</button><b>${l.q}</b><button data-act="qty" data-id="${l.p.id}:1" aria-label="Больше">+</button></span><em>${rub(D.unit(l.p, pr) * l.q)}</em></li>`).join('')}</ul><dl class="calc"><div class="tot"><dt>Итого</dt><dd>${rub(D.sum(ls, pr))}</dd></div></dl>`;
    if (D.S.checkout) return `<h4>Куда доставить?</h4><p class="small mut">Это первый заказ — спросим только то, что нужно. Остальное — позже, в профиле.</p><label class="fld"><span>Адрес доставки</span><input id="addr" value="${esc(A.addr || '')}" placeholder="Город, улица, дом"></label><label class="chk"><input type="checkbox" id="c-stella"><span>Разрешить Стелле учитывать мои заказы в советах (необязательно)</span></label><label class="chk"><input type="checkbox" id="c-mail"><span>Присылать предложения (необязательно, не отмечено)</span></label><div class="draft-btn"><button class="btn" data-act="confirm">Подтвердить заказ (демо)</button><button class="btn ghost sm" data-act="clear">Очистить</button></div>`;
    return `<h4>Заявка менеджеру (черновик)</h4>${list}<div class="draft-btn"><button class="btn" data-act="submit">Отправить заявку менеджеру (демо)</button><button class="btn ghost sm" data-act="clear">Очистить</button></div>`;
  };
  D.paintDraft = () => { const e = $('#draft'); if (e) e.innerHTML = D.draftHTML(); };
  TAB.catalog = who => {
    const v = D.view(), cat = D.S.cat || 'all', list = M.PRODUCTS.filter(p => (cat === 'all' || p.cat === cat) && (!p.proOnly || who !== 'client'));
    return `${head('Каталог', who === 'client' ? 'Каталог' : who === 'pro' ? 'Профессиональный каталог' : 'Каталог для закупок', 'Одни и те же товары — цены и условия зависят от вашего статуса. Розничная цена видна всегда.')}
      <div class="bar"><div class="chips">${['all', ...Object.keys(M.CATS)].map(k => `<button class="chip${cat === k ? ' on' : ''}" data-act="cat2" data-id="${k}">${k === 'all' ? 'Все' : M.CATS[k]}</button>`).join('')}</div></div>
      <div class="cat-grid"><div class="pgrid">${list.map(p => D.priceCard(p, v)).join('')}</div><aside class="draft card pad" id="draft">${D.draftHTML()}</aside></div>`;
  };

  /* ---------- заказы (повтор в один шаг) / избранное ---------- */
  const ORD = {
    client: [['№ 2041', '12 ноября 2026', [['p1', 1], ['p3', 1]], 'Доставлен'], ['№ 1988', '2 октября 2026', [['p2', 1]], 'Доставлен'], ['№ 1810', '9 июня 2026', [['p7', 1], ['p6', 1]], 'Доставлен']],
    pro: [['ПР-1187', '21 ноября 2026', [['p4', 4], ['p5', 2]], 'Отгрузка'], ['ПР-1102', '30 октября 2026', [['p1', 6], ['p2', 4]], 'Доставлен'], ['ПР-0991', '12 сентября 2026', [['p7', 5]], 'Доставлен']],
    clinic: [['ЗК-0317', '24 ноября 2026', [['p1', 12], ['p2', 10], ['p4', 8], ['p5', 4]], 'Счёт выставлен'], ['ЗК-0288', '29 октября 2026', [['p1', 10], ['p3', 20], ['p6', 12]], 'Доставлен'], ['ЗК-0240', '1 октября 2026', [['p8', 3], ['p7', 10]], 'Доставлен']]
  };
  TAB.orders = who => {
    const A = D.A(), key = who === 'staff' ? 'clinic' : who, rows = A.orders.filter(o => o.role === key).map(o => [o.n, o.d, o.l, o.s, true]).concat(hist() && ok(who) ? ORD[key] : (hist() && who === 'client' ? ORD.client : []));
    const h = head('История', key === 'clinic' ? 'Закупки: история и повтор' : 'Заказы и повтор', 'Любой прошлый заказ — повторить одним нажатием: позиции и цены вашего уровня подставятся сами, менеджер подтвердит.');
    if (!rows.length) return h + empty('Заказов пока нет', 'Первый заказ — из каталога. После него здесь появится кнопка «Повторить».', 'Открыть каталог', '#/cab/' + who + '/catalog');
    return `${h}<div class="card"><table class="t"><thead><tr><th>Номер</th><th>Дата</th><th>Состав</th><th class="r">Сумма</th><th>Статус</th><th></th></tr></thead><tbody>${rows.map(([n, d, l, s, fresh]) => `<tr${fresh ? ' class="fresh"' : ''}><td><b>${n}</b></td><td>${d}</td><td class="small">${l.map(([id, q]) => P(id).name.split(' ').slice(0, 2).join(' ') + ' × ' + q).join(', ')}</td><td class="r"><b>${rub(sumOf(l, who))}</b></td><td><span class="badge ${s === 'Доставлен' ? 'ok' : 'warn'}">${s}</span></td><td class="r"><button class="btn ghost sm" data-act="repeat" data-id="${l.map(([i, q]) => i + ':' + q).join(',')}">${ic('repeat')}Повторить</button></td></tr>`).join('')}</tbody></table></div>
    <p class="small mut">Суммы пересчитаны по ценам вашего текущего уровня.</p>`;
  };
  TAB.fav = who => { const l = D.S.fav[priceRole(who) === 'clinic' ? 'clinic' : who] || []; return `${head('Избранное', 'Избранные товары')}${l.length ? `<div class="pgrid">${l.map(id => D.priceCard(P(id), D.view())).join('')}</div>` : empty('Пока пусто', 'Нажмите сердечко на карточке товара — он появится здесь.', 'Открыть каталог', '#/cab/' + who + '/catalog')}`; };

  /* ---------- предложения / уведомления ---------- */
  const OFFERS = {
    client: [['Персональное', 'Скидка 10% на уход после лета', 'До 15 декабря · только вам'], ['Бонусы', 'Двойные баллы за повторный заказ', 'На сыворотки и кремы'], ['Подарок', 'Мини-формат при первом заказе в декабре', 'Из истории ваших покупок']],
    pro: [['Для специалистов', 'Набор для кабинета «Пилинг + барьер»', 'Комплект со специальной ценой — условия у менеджера'], ['Обучение', 'Семинар «Мягкие пилинги» — для клуба бесплатно', 'Москва, 17 декабря, осталось 6 мест'], ['Для клуба', 'Закрытая библиотека протоколов', 'Открыта подтверждённым специалистам']],
    clinic: [['Коммерческое предложение', 'КП № 41 ожидает вашего решения', 'Действует до 20 декабря'], ['Сотрудники', 'Пригласите специалистов клиники', 'Условия клиники — без их документов'], ['Договор', 'Продление условий Т-014 на 2027 год', 'Менеджер подготовит проект']]
  };
  const lockNote = who => `<div class="card pad verify warn"><span class="badge warn">${ic('lock')}Откроется после проверки</span><p class="mut small">Раздел откроется после одобрения заявки. <a href="#/status/${who}">Статус заявки →</a></p></div>`;
  TAB.offers = who => { const k = priceRole(who); return `${head('Предложения', k === 'pro' ? 'Предложения для специалистов' : k === 'clinic' ? 'Предложения для организации' : 'Персональные предложения', k === 'client' ? 'Формируются из ваших заказов и предпочтений.' : 'Видны только подтверждённым пользователям — гость и клиент их не видят.')}
    ${!ok(who) ? lockNote(who) : ''}<div class="offers ${!ok(who) ? 'dim' : ''}">${OFFERS[k].map(([b, t, s]) => `<article class="card pad offer"><span class="badge">${b}</span><h3>${t}</h3><p class="mut small">${s}</p><button class="btn ghost sm" data-act="quote">${k === 'clinic' ? 'Обсудить с менеджером' : 'Подробнее'}</button></article>`).join('')}</div>`; };
  const NOTES = {
    client: [['Заказ № 2041 доставлен', '12 ноября', 'ok'], ['Сыворотка скоро закончится — повторить заказ в один шаг?', 'вчера', 'info'], ['Персональная скидка 10% действует до 15 декабря', '2 дня назад', 'warn']],
    pro: [['Статус «Профессиональный» подтверждён', 'сегодня', 'ok'], ['Раз в год достаточно одного клика: «Подтвердить, что всё без изменений»', 'сегодня', 'info'], ['Новый протокол в библиотеке: «Барьерное восстановление»', '3 дня назад', 'info']],
    clinic: [['КП № 41 готово — ознакомьтесь', 'сегодня', 'info'], ['Заказ ЗК-0317 в сборке, отгрузка завтра', 'сегодня', 'ok'], ['Файл лицензии удалён через ' + M.TERMS.retentionDays + ' дней после проверки — остаётся отметка «проверено»', '5 дней назад', 'info']]
  };
  TAB.notes = who => { D.S.notes = 0; return `${head('Уведомления', 'Уведомления')}<div class="card"><ul class="notes">${NOTES[priceRole(who) === 'clinic' ? 'clinic' : who === 'staff' ? 'client' : who].map(([t, d, k]) => `<li><span class="badge ${k}">${k === 'ok' ? 'готово' : k === 'warn' ? 'важно' : 'инфо'}</span><span>${t}</span><em>${d}</em></li>`).join('')}</ul></div><p class="small mut">Каналы: кабинет, e-mail, SMS — настраиваются в разделе «Настройки».</p>`; };

  /* ---------- профиль / настройки ---------- */
  TAB.profile = who => {
    const A = D.A(), O = A.org || {};
    const rows = {
      client: [['Имя', A.name], ['E-mail', A.contact || '—'], ['Телефон', A.phone || '—'], ['Адрес доставки', A.addr || 'спросим при первом заказе'], ['Тип кожи (для Стеллы)', A.id === 'maria' ? 'Нормальная, склонная к сухости' : 'не указан']],
      pro: [['Имя', A.name], ['Специализация', A.spec || 'Косметолог-эстетист'], ['Город', A.city || '—'], ['E-mail', A.contact || '—'], ['Стаж и место работы', 'не обязательно']],
      clinic: [['Организация', O.name || 'ООО «Эталон» (тестовая)'], ['ИНН', O.inn || '7701234560'], ['ОГРН', O.ogrn || '1027700123456'], ['Тип организации', M.ORG_CATS[O.cat || 'med'].t], ['Контактное лицо', A.person || '—'], ['Телефон', A.phone || '—']]
    }[priceRole(who) === 'clinic' ? 'clinic' : who === 'staff' ? 'client' : who];
    const k = priceRole(who);
    return `${head('Профиль', k === 'clinic' ? 'Профиль организации' : 'Мои данные')}<div class="two-col"><div class="card pad"><dl class="dd">${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl><button class="btn ghost sm" data-act="quote">Изменить данные (демо)</button></div>
      ${k === 'client' ? `<div class="card pad"><h3>Согласия</h3><ul class="check-sum"><li>${ic('check')}Обработка персональных данных</li><li>${ic(A.consent.stella ? 'check' : 'x')}Учёт заказов в советах Стеллы${A.consent.stella ? '' : ' — выключено'}</li><li>${ic(A.consent.mail ? 'check' : 'x')}Персональные предложения по почте${A.consent.mail ? '' : ' — выключено'}</li></ul><p class="small mut">Адрес, предпочтения и рассылки спрашиваем не при регистрации, а при первом заказе.</p></div>`
        : `<div class="card pad"><h3>Подтверждение статуса</h3><ul class="docs"><li>${ic('shield')}<span>${D.stLabel(k).t}</span><span class="badge ${D.stLabel(k).c}">${A.valid[k] ? 'до ' + A.valid[k] : '—'}</span></li></ul><p class="small mut">Раз в год — один клик «Подтвердить, что всё без изменений»; повторная загрузка нужна только при смене статуса.</p><div class="row-btns"><button class="btn ghost sm" data-act="reconfirm">Подтвердить, что всё без изменений</button><a class="btn ghost sm" href="#/status/${k}">История проверки</a></div><p class="small mut">${ic('lock')}Файл виден только проверяющему и удаляется через ${M.TERMS.retentionDays} дней после решения; остаётся отметка «проверено, дата, кем».</p></div>`}</div>`;
  };
  const tgl = (t, on) => `<label class="tgl"><span>${t}</span><input type="checkbox" ${on ? 'checked' : ''}><i></i></label>`;
  TAB.settings = who => `${head('Настройки', 'Настройки и безопасность')}<div class="two-col"><div class="card pad"><h3>Уведомления</h3>${tgl('Статус заказа — e-mail', 1)}${tgl('Статус заказа — SMS', 0)}${tgl(who === 'client' ? 'Персональные предложения' : 'Спецпредложения и обучение', who !== 'client' && who !== 'staff')}${tgl('Напоминание о повторном заказе', 1)}</div>
    <div class="card pad"><h3>Безопасность</h3>${tgl('Вход по коду из SMS', 1)}<p class="small mut">Активные сеансы: этот браузер · Москва. ${who === 'client' || who === 'staff' ? '' : 'Передача доступа третьим лицам запрещена условиями программы; сотрудников клиники приглашайте в разделе «Сотрудники».'}</p><button class="btn ghost sm" data-act="quote">Удалить аккаунт (демо)</button></div></div>`;

  /* ---------- один аккаунт — несколько ролей ---------- */
  TAB.become = () => {
    const A = D.A();
    const card = (r, t, lead, pts, btn) => { const has = A.roles.includes(r), lab = D.stLabel(r); return `<article class="card pad role-c"><span class="badge navy">${ic(r === 'pro' ? 'user' : 'brief')}${has ? 'Роль добавлена' : 'Новая роль'}</span><h3>${t}</h3><p class="mut">${lead}</p><ul class="ticks">${pts.map(x => `<li>${ic('check')}${x}</li>`).join('')}</ul>${has ? `<p class="small">Статус: <span class="badge ${lab.c}">${D.badge(r).t}</span></p><div class="row-btns"><a class="btn" href="#/cab/${r}/home">Открыть кабинет</a><a class="btn ghost" href="#/status/${r}">Статус</a></div>` : `<button class="btn gold" data-act="become" data-id="${r}">${btn}</button>`}</article>`; };
    return `${head('Один аккаунт — несколько ролей', 'Добавить роль', 'Профиль и контакты уже есть — повторно регистрироваться не нужно. Останется подтвердить роль.')}
      <div class="two-col">${card('pro', 'Я косметолог', 'Профессиональная цена и библиотека протоколов.', ['2 коротких шага вместо 3 — профиль подставлен', 'Один способ подтверждения: учились в Астрее, один файл или «документа пока нет»', 'Ответ — ' + M.TERMS.slaText], 'Я косметолог')}
      ${card('clinic', 'Моя клиника', 'Оптовый прайс и закупки организации.', ['Введите ИНН — название, адрес и ОКВЭД подтянутся сами', 'Файл нужен только медицинской организации — лицензия', 'Сотрудников можно пригласить по телефону'], 'Моя клиника')}</div>
      <div class="card pad"><h3>Как это работает</h3><ul class="check-sum"><li>${ic('check')}Один вход, один набор контактов; в шапке — переключатель ролей этого аккаунта</li><li>${ic('check')}Цена зависит от роли: розница всегда видна, профессиональная — после проверки</li><li>${ic('check')}Заказы и избранное каждой роли хранятся отдельно</li></ul></div>`;
  };
  D.acts.become = t => { const r = t.dataset.id; D.S.flow = D.newFlow(r, true); D.go('#/signup/' + r); };

  /* ---------- сотрудники клиники ---------- */
  TAB.team = () => {
    const A = D.A(), T = A.team || [];
    return `${head('Сотрудники клиники', 'Команда', 'Приглашайте специалистов по телефону. Они получают условия клиники без собственных документов — роль «специалист клиники».')}
      <div class="two-col"><div class="card"><ul class="notes team">${T.length ? T.map((m, i) => `<li><span class="avatar">${(m.n || '+')[0]}</span><span><b>${m.n || m.ph}</b><br><small class="mut">${m.n ? m.ph + ' · ' : ''}специалист клиники</small></span><em><span class="badge ${m.st === 'active' ? 'ok' : 'warn'}">${m.st === 'active' ? 'активен' : 'ждёт подтверждения'}</span> <button class="btn ghost sm" data-act="rmteam" data-id="${i}" aria-label="Убрать сотрудника">${ic('x')}</button></em></li>`).join('') : '<li class="mut">Пока никого нет — пригласите первого сотрудника.</li>'}</ul></div>
      <div class="card pad"><h3>Пригласить по телефону</h3><label class="fld"><span>Телефон сотрудника</span><input id="inv" placeholder="+7 ___ ___-__-__" inputmode="tel"></label><p class="small mut">Сотрудник получит SMS и войдёт по коду. Документы организации и договор ему не показываются.</p><button class="btn" data-act="invite">Отправить приглашение (демо)</button>
        <h4>Что видит сотрудник</h4><ul class="ticks"><li>${ic('check')}Каталог по ценам клиники</li><li>${ic('check')}Свои заказы и повтор в один шаг</li><li>${ic('x')}Документы, договор и список сотрудников — нет</li></ul><a class="btn ghost sm" href="#/cab/staff/home">Показать кабинет сотрудника</a></div></div>`;
  };
  D.acts.invite = () => { const el = $('#inv'), v = (el && el.value || '').trim(); if (v.replace(/\D/g, '').length < 10) { D.toast('Введите телефон полностью', 'info'); return; } D.A().team.push({n: '', ph: v, st: 'invited'}); D.toast('Приглашение отправлено на ' + v + ' (демо)', 'ok'); D.render(); };
  D.acts.rmteam = t => { D.A().team.splice(+t.dataset.id, 1); D.render(); };

  /* ---------- уникальные разделы ---------- */
  TAB.care = () => `${head('Мой уход', 'История ухода', 'Стелла учитывает это в рекомендациях — только если вы разрешили.')}
    <div class="two-col"><div class="card pad"><h3>Рутина</h3><ol class="rout"><li><b>Утро</b><span>Эмульсия очищающая → Сыворотка «Сияние» → SPF 50</span></li><li><b>Вечер</b><span>Эмульсия очищающая → Крем барьерный</span></li><li><b>Раз в неделю</b><span>Маска увлажняющая</span></li></ol></div>
    <div class="card pad"><h3>Напоминания о повторе</h3><ul class="notes"><li><span class="badge warn">≈ 9 дней</span><span>Сыворотка «Сияние»</span><em><button class="btn sm" data-act="repeat" data-id="p1:1">Повторить</button></em></li><li><span class="badge">≈ 3 недели</span><span>Крем барьерный</span><em></em></li></ul></div></div>
    <div class="card pad"><h3>Дневник кожи</h3><div class="chips"><span class="chip on">Сухость — меньше</span><span class="chip">Покраснения — без изменений</span><span class="chip on">Сияние — лучше</span></div><p class="small mut">Добавляйте заметки — рекомендации станут точнее. Демо: данные не сохраняются.</p></div>`;

  const LIB = [['Протокол «Барьерное восстановление»', 'Видео · 42 мин', 1], ['Мягкие пилинги: показания и ограничения', 'Статья · 12 мин', 1], ['Сочетание сывороток и масок в кабинете', 'Курс · 3 урока', 0], ['SPF после процедур: что говорить клиенту', 'Памятка · 5 мин', 1], ['Работа с чувствительной кожей', 'Курс · 5 уроков', 0], ['Аппаратные методики и домашний уход', 'Видео · 36 мин', 0]];
  TAB.library = who => `${head('Профессиональная библиотека', 'Библиотека и обучение', 'Материалы для подтверждённых специалистов: протоколы, курсы, события Астреи.')}${!ok(who) ? lockNote(who) : ''}
    <div class="lib ${!ok(who) ? 'dim' : ''}">${LIB.map(([t, s, free]) => `<article class="card pad lib-i"><span class="badge ${free ? 'ok' : ''}">${free ? 'Открыто' : 'Для клуба'}</span><h4>${t}</h4><p class="small mut">${s}</p></article>`).join('')}</div>
    <div class="card pad"><h3>События Астреи</h3><table class="t"><tbody><tr><td><b>17 декабря</b></td><td>Протокол мягких пилингов · Москва</td><td><span class="badge warn">6 мест</span></td><td class="r"><button class="btn ghost sm" data-act="evt">Записаться (демо)</button></td></tr><tr><td><b>14 января</b></td><td>Барьерная косметология · онлайн</td><td><span class="badge ok">есть места</span></td><td class="r"><button class="btn ghost sm" data-act="evt">Записаться (демо)</button></td></tr></tbody></table></div>`;
  const PROTO = {'Чувствительность': [['p3', 'Мягкое очищение без раздражения'], ['p2', 'Барьерный крем восстанавливает защитный слой'], ['p6', 'SPF — обязательная защита после процедуры']], 'Тусклый тон': [['p3', 'Бережное очищение'], ['p1', 'Сыворотка-концентрат для сияния'], ['p6', 'SPF фиксирует результат']], 'Постпилинговый уход': [['p2', 'Барьерное восстановление 7–10 дней'], ['p3', 'Очищение без ПАВ'], ['p6', 'SPF 50 ежедневно']]};
  TAB.protocols = who => { const k = D.S.proto || 'Чувствительность', set = PROTO[k]; return `${head('Подбор протоколов', 'Подбор сочетаний', 'Рекомендации Астреи для специалиста: сочетание продуктов с обоснованием.')}${!ok(who) ? lockNote(who) : ''}
    <div class="chips">${Object.keys(PROTO).map(x => `<button class="chip${x === k ? ' on' : ''}" data-act="proto" data-id="${x}">${x}</button>`).join('')}</div>
    <div class="card pad ${!ok(who) ? 'dim' : ''}"><h3>Комплект: ${k}</h3><ol class="proto">${set.map(([id, why], i) => `<li><span class="n">${i + 1}</span><img src="${D.pack(P(id).img)}" alt=""><span><b>${P(id).name}</b><small>${why}</small></span><em>${rub(D.unit(P(id), 'pro'))}</em></li>`).join('')}</ol>
      <button class="btn" data-act="addset" data-id="${set.map(([id]) => id + ':1').join(',')}">Добавить комплект в заказ</button><p class="small mut">Рекомендации — справочные; решение о процедуре принимает специалист. Не является медицинским назначением.</p></div>`; };

  TAB.procure = who => `${head('Закупки', 'Закупки и коммерческие предложения', 'Шаблоны повторных закупок и КП — в одном месте.')}${!ok(who) ? lockNote(who) : ''}<div class="${!ok(who) ? 'dim' : ''}">
    <div class="two-col"><div class="card pad"><h3>Шаблоны закупок</h3><ul class="notes"><li><span>Кабинет, ежемесячно</span><em>${rub(sumOf([['p1', 12], ['p2', 10], ['p4', 8], ['p5', 4]], 'clinic'))} <button class="btn sm" data-act="repeat" data-id="p1:12,p2:10,p4:8,p5:4">Повторить</button></em></li><li><span>Домашний уход, квартал</span><em>${rub(sumOf([['p3', 20], ['p6', 12], ['p7', 8]], 'clinic'))} <button class="btn sm" data-act="repeat" data-id="p3:20,p6:12,p7:8">Повторить</button></em></li></ul></div>
      <div class="card pad"><h3>Договор и условия</h3><p class="mut small">Договор Т-014 до 31.12.2027 · отсрочка и график поставок — через персонального менеджера.</p><a class="btn ghost sm" href="#/cab/clinic/manager">Написать менеджеру</a></div></div>
    <div class="card pad"><h3>Коммерческие предложения</h3><table class="t"><thead><tr><th>№</th><th>Действует до</th><th>Статус</th><th></th></tr></thead><tbody><tr><td>КП № 41</td><td>20 декабря</td><td><span class="badge warn">ждёт решения</span></td><td class="r"><button class="btn sm" data-act="quote">Принять (демо)</button></td></tr><tr><td>КП № 33</td><td>1 ноября</td><td><span class="badge ok">принято</span></td><td></td></tr></tbody></table></div></div>`;
  TAB.manager = () => `${head('Персональный менеджер', 'Дмитрий К.', 'Один ответственный за ваши закупки, КП и договор.')}
    <div class="two-col"><div class="card pad chat-m"><div class="bub in">Здравствуйте! Подготовил КП № 41 для вашей клиники.</div><div class="bub out">Спасибо. Можно добавить аппараты и согласовать отсрочку?</div><div class="bub in">Да, отсрочка 14 дней предусмотрена договором. Аппараты добавлю до вечера.</div><div class="bub-in-f"><input placeholder="Сообщение менеджеру…" readonly><button class="btn sm" data-act="quote">Отправить</button></div></div>
    <div class="card pad"><h3>Ваши условия</h3><dl class="dd"><div><dt>Прайс</dt><dd>Оптовый «Клиника»</dd></div><div><dt>Отсрочка</dt><dd>14 дней</dd></div><div><dt>Договор</dt><dd>Т-014 до 31.12.2027</dd></div><div><dt>Сотрудники</dt><dd>${(D.A().team || []).length} в команде</dd></div></dl></div></div>`;

  /* ---------- действия кабинета ---------- */
  D.acts.cat2 = t => { D.S.cat = t.dataset.id; D.render(); };
  D.acts.qty = t => { const [id, d] = t.dataset.id.split(':'); D.S.draft[id] = Math.max(0, (D.S.draft[id] || 0) + +d); D.paintDraft(); };
  D.acts.clear = () => { D.S.draft = {}; D.S.sent = false; D.S.checkout = false; D.paintDraft(); };
  D.acts.submit = () => {
    if (!Object.keys(D.S.draft).some(k => D.S.draft[k] > 0)) { D.toast('Добавьте хотя бы один товар', 'info'); return; }
    if (D.S.who === 'client' && !D.A().addr) { D.S.checkout = true; D.paintDraft(); return; }
    D.S.sent = true; D.paintDraft(); D.toast('Демонстрация: заявка никуда не отправляется', 'info');
  };
  D.acts.confirm = () => { const a = ($('#addr') || {}).value || ''; if (a.trim().length < 5) { D.toast('Укажите адрес доставки', 'info'); return; } const A = D.A(); A.addr = a.trim(); A.consent.stella = $('#c-stella').checked ? 1 : 0; A.consent.mail = $('#c-mail').checked ? 1 : 0; D.S.checkout = false; D.S.sent = true; D.paintDraft(); D.toast('Демонстрация: заказ оформлен, адрес сохранён в профиле', 'ok'); };
  D.acts.evt = () => D.toast('Демонстрация: запись на событие не оформляется', 'info');
  D.acts.proto = t => { D.S.proto = t.dataset.id; D.render(); };
  /* повтор из истории — один шаг: заказ сразу создаётся (менеджер подтвердит) */
  D.acts.repeat = t => {
    const A = D.A(), role = priceRole(D.S.who), l = String(t.dataset.id).split(',').map(x => { const [i, q] = x.split(':'); return [i, +q]; });
    A.orders.unshift({role, n: (role === 'client' ? '№ ' : role === 'pro' ? 'ПР-' : 'ЗК-') + (2100 + A.orders.length + 1), d: D.date(0, true), l, s: 'На подтверждении'});
    D.toast('Заказ повторён — менеджер подтвердит состав и цену', 'ok');
    if (D.route().a[1] === 'orders') D.render(); else D.go('#/cab/' + D.S.who + '/orders');
  };
  D.acts.repeat1 = D.acts.repeat;
  D.acts.addset = t => { String(t.dataset.id).split(',').forEach(x => { const [i, q] = x.split(':'); D.S.draft[i] = (D.S.draft[i] || 0) + +q; }); D.S.sent = false; D.toast('Комплект добавлен в черновик'); D.go('#/cab/' + D.S.who + '/catalog'); };
  D.acts.stella = () => D.drawer && D.drawer('open');
})();
