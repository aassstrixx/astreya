/* Демонстрация: три личных кабинета (клиент, косметолог, клиника). Только тестовые данные. */
(function () {
  'use strict';
  const D = window.D, {M, $, $$, esc, ic, rub} = D, V = D.V, P = id => M.PRODUCTS.find(p => p.id === id);

  const NAV = {
    client: [['home', 'Главная', 'home'], ['catalog', 'Каталог', 'box'], ['orders', 'Заявки и закупки', 'list'], ['fav', 'Избранное', 'heart'], ['care', 'Мой уход', 'leaf'], ['offers', 'Предложения', 'gift'], ['notes', 'Уведомления', 'bell'], ['profile', 'Профиль', 'user'], ['settings', 'Настройки', 'cog']],
    pro: [['home', 'Главная', 'home'], ['catalog', 'Каталог', 'box'], ['orders', 'Заявки и закупки', 'list'], ['fav', 'Избранное', 'heart'], ['library', 'Библиотека и обучение', 'book'], ['protocols', 'Подбор протоколов', 'leaf'], ['offers', 'Предложения', 'gift'], ['notes', 'Уведомления', 'bell'], ['profile', 'Профиль', 'user'], ['settings', 'Настройки', 'cog']],
    clinic: [['home', 'Главная', 'home'], ['catalog', 'Каталог', 'box'], ['orders', 'Заявки и закупки', 'list'], ['fav', 'Избранное', 'heart'], ['procure', 'Закупки и КП', 'brief'], ['manager', 'Менеджер', 'chat'], ['offers', 'Предложения', 'gift'], ['notes', 'Уведомления', 'bell'], ['profile', 'Профиль', 'user'], ['settings', 'Настройки', 'cog']]
  };
  const PROF = {
    client: {name: 'Мария Лебедева', sub: 'Клиент · с марта 2026', img: 'house/room-finder.webp', pos: '40% 58%', tag: 'Тестовый профиль'},
    pro: {name: 'Анна Соколова', sub: 'Косметолог · Москва', img: 'house/room-expertise.webp', pos: '55% 58%', tag: 'Тестовый профиль'},
    clinic: {name: 'Клиника «Эталон»', sub: 'Организация · Москва · договор Т-014', img: 'house/room-academy.webp', pos: '50% 60%', tag: 'Тестовый профиль'}
  };
  const stat = who => who === 'client' ? '<span class="badge ok">Подтверждено · e-mail и телефон</span>' : `<span class="badge ${D.STATUS[D.S.st[who]].c}">${D.STATUS[D.S.st[who]].t}</span>`;
  const kpi = (l, v, s) => `<div class="kpi"><span>${l}</span><b>${v}</b>${s ? `<small>${s}</small>` : ''}</div>`;
  const ok = who => who === 'client' || D.S.st[who] === 'approved';
  const lines = l => l.map(([id, q]) => ({p: P(id), q}));
  const sumOf = (l, who) => { const st = who === 'client' ? 'approved' : D.S.st[who]; return M.calcOrder(lines(l), who, st, D.S.model); };

  /* ---------- оболочка ---------- */
  V.cab = a => {
    const who = ['client', 'pro', 'clinic'].includes(a[0]) ? a[0] : 'client', tab = a[1] || 'home';
    D.S.who = who; document.body.dataset.who = who;
    const pr = PROF[who], nav = NAV[who], fn = TAB[tab] || TAB.home;
    return `<div class="cab wrap">
      <aside class="cab-nav">
        <div class="cab-me"><span class="avatar big">${pr.name[0]}</span><div><b>${pr.name}</b><small>${pr.sub}</small></div></div>
        <div class="cab-st">${stat(who)}</div>
        <nav>${nav.map(([k, t, i]) => `<a href="#/cab/${who}/${k}" class="${k === tab ? 'on' : ''}">${ic(i)}<span>${t}</span>${k === 'notes' ? `<i class="cnt">${D.S.notes}</i>` : ''}</a>`).join('')}</nav>
        <div class="cab-pr"><span class="tiny mut">Прайс в этом кабинете</span><b>${who === 'client' ? 'Розничный' : ok(who) ? (who === 'pro' ? 'Профессиональный' : 'Оптовый') : 'Розничный (до подтверждения)'}</b></div>
        <button class="btn gold sm cab-stella" data-act="stella">${ic('chat')}Спросить Стеллу</button>
      </aside>
      <div class="cab-main">
        <div class="cab-hero"><img src="${D.img(pr.img)}" alt="" style="object-position:${pr.pos}"><i></i></div>
        <div class="cab-body" data-tab="${tab}">${fn(who)}</div>
      </div></div>`;
  };

  const TAB = {};
  const head = (eb, t, s) => `<header class="tab-h"><span class="eyebrow">${eb}</span><h2>${t}</h2>${s ? `<p class="mut">${s}</p>` : ''}</header>`;

  /* ---------- главная ---------- */
  TAB.home = who => {
    const pr = PROF[who], st = D.S.st[who];
    if (who === 'client') return `${head('Личный кабинет', 'Здравствуйте, Мария', 'Всё для ухода и повторных покупок — в одном месте.')}
      <div class="kpis">${kpi('Заказов', 3, 'последний — 12 ноября')}${kpi('Баллы', '1 240', '≈ 1 240 ₽ к следующему заказу')}${kpi('Избранное', D.S.fav.client.length, 'товаров')}</div>
      <div class="two-col"><div class="card pad"><h3>Стелла советует</h3><p class="mut small">Учитывает ваши заказы и предпочтения — вы разрешили это при регистрации.</p><div class="mini-row">${['p2', 'p6'].map(id => mini(id, 'client')).join('')}</div><button class="btn ghost sm" data-act="stella">Обсудить со Стеллой</button></div>
        <div class="card pad"><h3>Повторить последнюю заявку</h3><p class="mut small">№ 2041 · 12 ноября · сыворотка и эмульсия</p><p class="big">${rub(sumOf([['p1', 1], ['p3', 1]], 'client').total)}</p><button class="btn sm" data-act="repeat" data-id="p1:1,p3:1">Повторить в 1 клик</button></div></div>
      <div class="card pad plate-g"><span class="badge">Персональное</span><h3>Скидка 10% на уход за кожей после лета</h3><p class="mut">Действует до 15 декабря · только для вашего аккаунта · не суммируется с бонусными баллами.</p></div>`;
    if (who === 'pro') return `${head('Кабинет специалиста', 'Здравствуйте, Анна', ok('pro') ? 'Профессиональные условия открыты.' : 'Профессиональные цены откроются после подтверждения статуса.')}
      ${verifyCard('pro')}
      <div class="kpis">${kpi('Проф. заказов за год', ok('pro') ? 7 : '—', ok('pro') ? 'на 168 400 ₽' : 'до подтверждения')}${kpi('Экономия к рознице', ok('pro') ? rub(38400) : '—', ok('pro') ? 'за 12 месяцев' : '')}${kpi('Уровень клуба', ok('pro') ? 'Эксперт' : '—', ok('pro') ? 'до «Партнёр» — 62%' : '')}</div>
      ${ok('pro') ? '<div class="prog"><i style="width:62%"></i></div>' : ''}
      <div class="two-col"><div class="card pad"><h3>Ближайший семинар</h3><p class="mut small">Протокол мягких пилингов · Москва · 17 декабря · осталось 6 мест</p><button class="btn sm" data-act="evt">Записаться (демо)</button></div>
        <div class="card pad"><h3>Подбор протокола</h3><p class="mut small">Выберите задачу клиента — получите сочетание продуктов с обоснованием.</p><a class="btn ghost sm" href="#/cab/pro/protocols">Открыть подбор</a></div></div>
      <div class="card pad"><h3>Для специалиста</h3><div class="mini-row">${['p4', 'p5', 'p1'].map(id => mini(id, 'pro')).join('')}</div></div>`;
    return `${head('Кабинет организации', 'Клиника «Эталон»', ok('clinic') ? 'Оптовый прайс и условия договора Т-014.' : 'Оптовые условия откроются после проверки организации.')}
      ${verifyCard('clinic')}
      <div class="kpis">${kpi('Закуплено за квартал', ok('clinic') ? rub(412000) : '—', ok('clinic') ? '6 заказов' : '')}${kpi('Ступень по объёму', ok('clinic') ? '−15%' : '—', ok('clinic') ? 'порог 300 000 ₽ пройден' : '')}${kpi('Бюджет квартала', ok('clinic') ? '82%' : '—', ok('clinic') ? 'из 500 000 ₽ по плану' : '')}</div>
      <div class="two-col"><div class="card pad mgr"><span class="avatar big">Д</span><div><h3>Дмитрий К. — ваш менеджер</h3><p class="mut small">Пн–Пт, 10:00–18:00 · отвечает в течение часа</p><a class="btn ghost sm" href="#/cab/clinic/manager">Написать менеджеру</a></div></div>
        <div class="card pad"><h3>Повторить закупку</h3><p class="mut small">Шаблон «Кабинет, ежемесячно» · 9 позиций</p><p class="big">${rub(sumOf([['p1', 12], ['p2', 10], ['p4', 8], ['p5', 4]], 'clinic').total)}</p><button class="btn sm" data-act="repeat" data-id="p1:12,p2:10,p4:8,p5:4">В закупку</button></div></div>`;
  };
  const mini = (id, who) => { const p = P(id), v = who === 'client' ? 'client' : who; const u = D.unit(p, who, ok(who) ? 'approved' : 'x'); return `<div class="mini"><img src="${D.pack(p.img)}" alt=""><span><b>${p.name}</b><small>${rub(u)}</small></span></div>`; };
  const verifyCard = who => {
    const st = D.S.st[who]; if (st === 'approved') return `<div class="card pad verify ok"><span class="badge ok">${ic('shield')}${who === 'pro' ? 'Подтверждённый специалист' : 'Проверенная организация'}</span><p class="mut small">Документы действительны до 14 сентября 2027 · напоминание придёт за 30 дней · <a href="#/status/${who}">история проверки</a></p></div>`;
    return `<div class="card pad verify ${D.STATUS[st].c}"><span class="badge ${D.STATUS[st].c}">${D.STATUS[st].t}</span><p class="mut small">${st === 'info' ? 'Нужно уточнить документы.' : st === 'rejected' ? 'Можно подать заявку повторно.' : 'Проверка — до 2–3 рабочих дней.'} До решения действуют розничные цены. <a href="#/status/${who}">Подробнее о статусе →</a></p></div>`;
  };

  /* ---------- каталог и черновик заказа ---------- */
  D.draftHTML = () => {
    const who = D.S.who === 'client' ? 'client' : D.S.who, st = who === 'client' ? 'approved' : D.S.st[who];
    const ids = Object.keys(D.S.draft).filter(k => D.S.draft[k] > 0); const m = M.MODELS[D.S.model];
    if (D.S.sent) return `<h4>Заявка отправлена (демо)</h4><ol class="after"><li><b>Менеджер подтверждает</b> состав и цену в рабочее время</li><li><b>КП или счёт</b> — в кабинет и на почту</li><li><b>Отгрузка</b> — статус в разделе «Заявки и закупки»</li></ol><p class="small mut">Точные условия подтверждает менеджер — как и сейчас на сайте.</p><button class="btn ghost sm" data-act="clear">Новая заявка</button>`;
    if (!ids.length) return `<h4>Заявка менеджеру (черновик)</h4><p class="mut small">Добавьте товары — расчёт покажет цену вашего уровня, скидку за объём и экономию. Цену фиксирует менеджер при подтверждении.</p>`;
    const ls = ids.map(id => ({p: P(id), q: D.S.draft[id]})), c = M.calcOrder(ls, who, st, D.S.model);
    return `<h4>Заявка менеджеру (черновик)</h4><ul class="dl">${ls.map(l => `<li><span>${l.p.name}</span><span class="qty"><button data-act="qty" data-id="${l.p.id}:-1">−</button><b>${l.q}</b><button data-act="qty" data-id="${l.p.id}:1">+</button></span><em>${rub(D.unit(l.p, who, st) * l.q)}</em></li>`).join('')}</ul>
      <dl class="calc"><div><dt>По розничным ценам</dt><dd>${rub(c.retail)}</dd></div>${c.eligible ? `<div><dt>Ваш уровень, −${Math.round(c.statusPct * 100)}%</dt><dd>${rub(-(c.retail * c.statusPct))}</dd></div>` : ''}${c.volPct ? `<div><dt>За объём, −${Math.round(c.volPct * 100)}%</dt><dd>добавлено</dd></div>` : ''}${c.capped ? '<div class="warnt"><dt>Достигнут потолок скидки (порог маржи)</dt><dd></dd></div>' : ''}<div class="tot"><dt>Итого</dt><dd>${rub(c.total)}</dd></div>${c.save > 0 ? `<div class="okt"><dt>Экономия</dt><dd>${rub(c.save)}</dd></div>` : ''}</dl>
      ${c.belowMin ? `<p class="small warnt">Минимальная сумма заказа для вашего уровня — ${rub(c.min)}.</p>` : ''}
      <div class="draft-btn"><button class="btn" data-act="submit">Отправить заявку менеджеру (демо)</button><button class="btn ghost sm" data-act="clear">Очистить</button></div>`;
  };
  D.paintDraft = () => { const e = $('#draft'); if (e) e.innerHTML = D.draftHTML(); };
  TAB.catalog = who => {
    const v = D.view(), cat = D.S.cat || 'all', list = M.PRODUCTS.filter(p => (cat === 'all' || p.cat === cat) && (!p.proOnly || who !== 'client'));
    return `${head('Каталог', who === 'client' ? 'Каталог' : who === 'pro' ? 'Профессиональный каталог' : 'Каталог для закупок', 'Одни и те же товары — цены и условия зависят от вашего статуса.')}
      <div class="bar"><div class="chips">${['all', ...Object.keys(M.CATS)].map(k => `<button class="chip${cat === k ? ' on' : ''}" data-act="cat2" data-id="${k}">${k === 'all' ? 'Все' : M.CATS[k]}</button>`).join('')}</div>
        ${who === 'client' ? '' : `<div class="seg sm" title="Демо: вариант ценовой модели"><span>Модель</span>${['A', 'B', 'C'].map(k => `<button class="${D.S.model === k ? 'on' : ''}" data-act="model" data-id="${k}">${k}</button>`).join('')}</div>`}</div>
      <div class="cat-grid"><div class="pgrid">${list.map(p => D.priceCard(p, v)).join('')}</div><aside class="draft card pad" id="draft">${D.draftHTML()}</aside></div>`;
  };

  /* ---------- заказы / избранное ---------- */
  const ORD = {
    client: [['№ 2041', '12 ноября 2026', [['p1', 1], ['p3', 1]], 'Доставлен'], ['№ 1988', '2 октября 2026', [['p2', 1]], 'Доставлен'], ['№ 1810', '9 июня 2026', [['p7', 1], ['p6', 1]], 'Доставлен']],
    pro: [['ПР-1187', '21 ноября 2026', [['p4', 4], ['p5', 2]], 'Отгрузка'], ['ПР-1102', '30 октября 2026', [['p1', 6], ['p2', 4]], 'Доставлен'], ['ПР-0991', '12 сентября 2026', [['p7', 5]], 'Доставлен']],
    clinic: [['ЗК-0317', '24 ноября 2026', [['p1', 12], ['p2', 10], ['p4', 8], ['p5', 4]], 'Счёт выставлен'], ['ЗК-0288', '29 октября 2026', [['p1', 10], ['p3', 20], ['p6', 12]], 'Доставлен'], ['ЗК-0240', '1 октября 2026', [['p8', 3], ['p7', 10]], 'Доставлен']]
  };
  TAB.orders = who => `${head('История', who === 'clinic' ? 'Закупки: заявки, КП, счета' : 'Заявки и заказы', 'Заявка → подтверждение менеджером → КП или счёт → отгрузка — так же, как работает сайт сейчас, но с историей в кабинете.')}
    <div class="card"><table class="t"><thead><tr><th>Номер</th><th>Дата</th><th>Состав</th><th class="r">Сумма</th><th>Статус</th><th></th></tr></thead><tbody>${ORD[who].map(([n, d, l, s]) => `<tr><td><b>${n}</b></td><td>${d}</td><td class="small">${l.map(([id, q]) => P(id).name.split(' ').slice(0, 2).join(' ') + ' × ' + q).join(', ')}</td><td class="r"><b>${rub(sumOf(l, who).total)}</b></td><td><span class="badge ${s === 'Доставлен' ? 'ok' : 'warn'}">${s}</span></td><td class="r"><button class="btn ghost sm" data-act="repeat" data-id="${l.map(([i, q]) => i + ':' + q).join(',')}">${ic('repeat')}Повторить</button></td></tr>`).join('')}</tbody></table></div>
    <p class="small mut">Суммы пересчитаны по ценам вашего текущего уровня и выбранной демо-модели (${D.S.model}).</p>`;
  TAB.fav = who => { const l = D.S.fav[who] || []; return `${head('Избранное', 'Избранные товары')}${l.length ? `<div class="pgrid">${l.map(id => D.priceCard(P(id), D.view())).join('')}</div>` : '<div class="card pad"><p class="mut">Пока пусто. Нажмите сердечко на карточке товара.</p></div>'}`; };

  /* ---------- предложения / уведомления ---------- */
  const OFFERS = {
    client: [['Персональное', 'Скидка 10% на уход после лета', 'До 15 декабря · только вам'], ['Бонусы', 'Двойные баллы за повторный заказ', 'На сыворотки и кремы'], ['Подарок', 'Мини-формат при заказе от 6 000 ₽', 'Из истории ваших покупок']],
    pro: [['Для специалистов', 'Набор для кабинета −7% к проф. цене', 'Комплект «Пилинг + барьер» от 3 наборов'], ['Обучение', 'Семинар «Мягкие пилинги» — для клуба бесплатно', 'Москва, 17 декабря, осталось 6 мест'], ['Уровень клуба', 'До «Партнёр» осталось 62% объёма', 'Закупки от 400 000 ₽ за полугодие']],
    clinic: [['Коммерческое предложение', 'КП № 41 на 480 000 ₽ — ожидает вашего решения', 'Действует до 10 декабря'], ['Объём', 'Следующая ступень скидки — от 500 000 ₽ в квартал', 'Сейчас пройдено 82%'], ['Договор', 'Продление условий Т-014 на 2027 год', 'Менеджер подготовит проект']]
  };
  TAB.offers = who => `${head('Предложения', who === 'pro' ? 'Предложения для специалистов' : who === 'clinic' ? 'Коммерческие предложения' : 'Персональные предложения', who === 'client' ? 'Формируются из ваших заказов и предпочтений.' : 'Видны только подтверждённым пользователям — гость и клиент их не видят.')}
    ${!ok(who) && who !== 'client' ? lockNote(who) : ''}<div class="offers ${!ok(who) && who !== 'client' ? 'dim' : ''}">${OFFERS[who].map(([b, t, s]) => `<article class="card pad offer"><span class="badge">${b}</span><h3>${t}</h3><p class="mut small">${s}</p><button class="btn ghost sm" data-act="quote">${who === 'clinic' ? 'Обсудить с менеджером' : 'Подробнее'}</button></article>`).join('')}</div>`;
  const lockNote = who => `<div class="card pad verify warn"><span class="badge warn">${ic('lock')}Закрыто до подтверждения</span><p class="mut small">Раздел откроется после одобрения заявки. <a href="#/status/${who}">Статус заявки →</a></p></div>`;
  const NOTES = {
    client: [['Заказ № 2041 доставлен', '12 ноября', 'ok'], ['Сыворотка скоро закончится — повторить заказ?', 'вчера', 'info'], ['Персональная скидка 10% действует до 15 декабря', '2 дня назад', 'warn']],
    pro: [['Статус «Подтверждённый специалист» активен', 'сегодня', 'ok'], ['Сертификат повышения квалификации истекает через 30 дней — обновите документ', 'сегодня', 'warn'], ['Новый протокол в библиотеке: «Барьерное восстановление»', '3 дня назад', 'info']],
    clinic: [['КП № 41 готово — ознакомьтесь', 'сегодня', 'info'], ['Заказ ЗК-0317 в сборке, отгрузка завтра', 'сегодня', 'ok'], ['Выписка ЕГРЮЛ: срок актуальности — через 60 дней', '5 дней назад', 'warn']]
  };
  TAB.notes = who => { D.S.notes = 0; return `${head('Уведомления', 'Уведомления')}<div class="card"><ul class="notes">${NOTES[who].map(([t, d, k]) => `<li><span class="badge ${k}">${k === 'ok' ? 'готово' : k === 'warn' ? 'важно' : 'инфо'}</span><span>${t}</span><em>${d}</em></li>`).join('')}</ul></div><p class="small mut">Каналы: кабинет, e-mail, SMS — настраиваются в разделе «Настройки».</p>`; };

  /* ---------- профиль / настройки ---------- */
  TAB.profile = who => {
    const rows = {
      client: [['Имя', 'Мария Лебедева'], ['E-mail', 'maria.test@example.com'], ['Телефон', '+7 900 000-00-00'], ['Город доставки', 'Москва'], ['Тип кожи (для Стеллы)', 'Нормальная, склонная к сухости']],
      pro: [['Имя', 'Анна Соколова'], ['Специализация', 'Косметолог-эстетист'], ['Город', 'Москва'], ['Стаж', '7 лет'], ['Место работы', 'Кабинет «Лаборатория кожи»'], ['E-mail', 'anna.test@example.com']],
      clinic: [['Организация', 'ООО «Эталон» (тестовая)'], ['ИНН', '7701234560'], ['Категория', 'Медицинская организация · лицензия'], ['Ответственный за закупки', 'Ирина Петрова'], ['Адрес поставки', 'Москва, ул. Тестовая, 1'], ['Договор', 'Т-014 до 31.12.2027']]
    }[who];
    return `${head('Профиль', who === 'clinic' ? 'Профиль организации' : 'Мои данные')}<div class="two-col"><div class="card pad"><dl class="dd">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl><button class="btn ghost sm" data-act="quote">Изменить данные (демо)</button></div>
      ${who === 'client' ? `<div class="card pad"><h3>Согласия</h3><ul class="check-sum"><li>${ic('check')}Обработка персональных данных</li><li>${ic('check')}Учёт заказов в советах Стеллы</li><li>${ic('x')}Персональные предложения по почте — выключено</li></ul></div>`
        : `<div class="card pad"><h3>Документы статуса</h3><ul class="docs">${(who === 'pro' ? ['Диплом о переподготовке', 'Сертификат повышения квалификации'] : ['Выписка ЕГРЮЛ', 'Лицензия на мед. деятельность']).map((t, i) => `<li>${ic('file')}<span>${t}</span><span class="badge ${i ? 'warn' : 'ok'}">${i ? 'до 14.09.2027' : 'бессрочно'}</span></li>`).join('')}</ul><button class="btn ghost sm" data-act="quote">Обновить документ (демо)</button><p class="small mut">${ic('lock')}Файлы видят только сотрудники проверки. Удаление — по запросу.</p></div>`}</div>`;
  };
  TAB.settings = who => `${head('Настройки', 'Настройки и безопасность')}<div class="two-col"><div class="card pad"><h3>Уведомления</h3>${tgl('Статус заказа — e-mail', 1)}${tgl('Статус заказа — SMS', 0)}${tgl(who === 'client' ? 'Персональные предложения' : 'Спецпредложения и обучение', who !== 'client')}${tgl('Напоминание о повторном заказе', 1)}</div>
    <div class="card pad"><h3>Безопасность</h3>${tgl('Вход по коду из SMS', 1)}${tgl(who === 'client' ? 'Второй фактор (по желанию)' : 'Второй фактор — обязателен', 1)}<p class="small mut">Активные сеансы: этот браузер · Москва. ${who === 'client' ? '' : 'Передача доступа третьим лицам запрещена условиями программы; необычная активность блокирует профессиональные цены до проверки.'}</p>${who === 'client' ? '' : `<p class="small">${ic('lock')}Кто видит ваши документы: только проверяющие сотрудники.</p>`}<button class="btn ghost sm" data-act="quote">Удалить аккаунт (демо)</button></div></div>`;
  const tgl = (t, on) => `<label class="tgl"><span>${t}</span><input type="checkbox" ${on ? 'checked' : ''}><i></i></label>`;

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
    <div class="card pad ${!ok(who) ? 'dim' : ''}"><h3>Комплект: ${k}</h3><ol class="proto">${set.map(([id, why], i) => `<li><span class="n">${i + 1}</span><img src="${D.pack(P(id).img)}" alt=""><span><b>${P(id).name}</b><small>${why}</small></span><em>${rub(D.unit(P(id), 'pro', D.S.st.pro))}</em></li>`).join('')}</ol>
      <button class="btn" data-act="repeat" data-id="${set.map(([id]) => id + ':1').join(',')}">Добавить комплект в заказ</button><p class="small mut">Рекомендации — справочные; решение о процедуре принимает специалист. Не является медицинским назначением.</p></div>`; };

  TAB.procure = who => `${head('Закупки', 'Закупки и коммерческие предложения', 'Управление повторными закупками, КП и бюджетом.')}${!ok(who) ? lockNote(who) : ''}<div class="${!ok(who) ? 'dim' : ''}">
    <div class="two-col"><div class="card pad"><h3>Шаблоны закупок</h3><ul class="notes"><li><span>Кабинет, ежемесячно</span><em>${rub(sumOf([['p1', 12], ['p2', 10], ['p4', 8], ['p5', 4]], 'clinic').total)} <button class="btn sm" data-act="repeat" data-id="p1:12,p2:10,p4:8,p5:4">Повторить</button></em></li><li><span>Домашний уход, квартал</span><em>${rub(sumOf([['p3', 20], ['p6', 12], ['p7', 8]], 'clinic').total)} <button class="btn sm" data-act="repeat" data-id="p3:20,p6:12,p7:8">Повторить</button></em></li></ul></div>
      <div class="card pad"><h3>Бюджет квартала</h3><p class="mut small">Закуплено 412 000 ₽ из 500 000 ₽ по плану</p><div class="prog"><i style="width:82%"></i></div><p class="small mut">До следующей ступени скидки (−15% → индивидуальные условия) — от 500 000 ₽.</p></div></div>
    <div class="card pad"><h3>Коммерческие предложения</h3><table class="t"><thead><tr><th>№</th><th>Сумма</th><th>Действует до</th><th>Статус</th><th></th></tr></thead><tbody><tr><td>КП № 41</td><td>480 000 ₽</td><td>10 декабря</td><td><span class="badge warn">ждёт решения</span></td><td class="r"><button class="btn sm" data-act="quote">Принять (демо)</button></td></tr><tr><td>КП № 33</td><td>260 000 ₽</td><td>1 ноября</td><td><span class="badge ok">принято</span></td><td></td></tr></tbody></table></div>
    <div class="card pad"><h3>Индивидуальные условия</h3><div class="two"><label class="fld"><span>Ожидаемый объём в квартал</span><select><option>до 300 000 ₽</option><option>300–500 тыс. ₽</option><option>более 500 тыс. ₽</option></select></label><label class="fld"><span>Что обсудить</span><input placeholder="Отсрочка, график поставок…"></label></div><button class="btn" data-act="quote">Запросить условия у менеджера (демо)</button></div></div>`;
  TAB.manager = who => `${head('Персональный менеджер', 'Дмитрий К.', 'Один ответственный за ваши закупки, КП и договор.')}
    <div class="two-col"><div class="card pad chat-m"><div class="bub in">Здравствуйте! Подготовил КП № 41 с учётом объёма за квартал.</div><div class="bub out">Спасибо. Можно добавить аппараты и согласовать отсрочку?</div><div class="bub in">Да, отсрочка 14 дней предусмотрена договором. Аппараты добавлю до вечера.</div><div class="bub-in-f"><input placeholder="Сообщение менеджеру…" readonly><button class="btn sm" data-act="quote">Отправить</button></div></div>
    <div class="card pad"><h3>Ваши условия</h3><dl class="dd"><div><dt>Прайс</dt><dd>Оптовый «Клиника»</dd></div><div><dt>Мин. заказ</dt><dd>${rub(M.MODELS[D.S.model].min.clinic)}</dd></div><div><dt>Отсрочка</dt><dd>14 дней</dd></div><div><dt>Договор</dt><dd>Т-014 до 31.12.2027</dd></div></dl></div></div>`;

  /* ---------- действия кабинета ---------- */
  D.acts.cat2 = t => { D.S.cat = t.dataset.id; D.render(); };
  D.acts.model = t => { D.S.model = t.dataset.id; D.render(); };
  D.acts.qty = t => { const [id, d] = t.dataset.id.split(':'); D.S.draft[id] = Math.max(0, (D.S.draft[id] || 0) + +d); D.paintDraft(); };
  D.acts.clear = () => { D.S.draft = {}; D.S.sent = false; D.paintDraft(); };
  D.acts.submit = () => { if (!Object.keys(D.S.draft).some(k => D.S.draft[k] > 0)) { D.toast('Добавьте хотя бы один товар', 'info'); return; } D.S.sent = true; D.paintDraft(); D.toast('Демонстрация: заявка никуда не отправляется', 'info'); };
  D.acts.evt = () => D.toast('Демонстрация: запись на событие не оформляется', 'info');
  D.acts.proto = t => { D.S.proto = t.dataset.id; D.render(); };
  D.acts.repeat = t => { String(t.dataset.id).split(',').forEach(x => { const [i, q] = x.split(':'); D.S.draft[i] = (D.S.draft[i] || 0) + +q; }); D.toast('Позиции добавлены в черновик'); D.go('#/cab/' + D.S.who + '/catalog'); };
  D.acts.stella = () => D.drawer && D.drawer('open');
})();
