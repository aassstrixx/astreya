/* Демонстрация: четыре состояния карточки цены и светофор, Stella (навигатор статуса), административная проверка (очередь жёлтых и красных, журнал). Только тестовые данные. */
(function () {
  'use strict';
  const D = window.D, {M, $, $$, esc, ic, rub} = D, V = D.V, P = id => M.PRODUCTS.find(p => p.id === id);
  const zb = z => `<span class="badge ${M.ZONES[z].c}">${M.ZONES[z].t}</span>`;

  /* ---------- цены: состояния карточки + светофор ---------- */
  V.prices = () => {
    const p = P('p1');
    const states = [['Сейчас на сайте', 'now', 'Цен нет — условия у менеджера'], ['Не авторизован', 'guest', 'Видит розницу и приглашение войти'], ['Клиент', 'client', 'Розница, бонусы, повтор заказа'], ['Косметолог · подтверждён', 'pro', 'Профессиональная цена открыта'], ['Клиника · проверена', 'clinic', 'Оптовая цена открыта']];
    const pend = [['Косметолог · на проверке', 'pro-pending'], ['Клиника · на проверке', 'clinic-pending']];
    const Z = [['green', 'Учился в Астрее · клиника с лицензией · салон с подходящим ОКВЭД', 'Одобрено автоматически, очередь не нужна'], ['yellow', 'Файл нечитаем · ФИО не совпало · ОКВЭД неоднозначен · учебный центр', 'Менеджер ' + M.TERMS.slaText + '; один вопрос «что уточнить»'], ['red', 'ИНН не найден или организация ликвидирована', 'Вежливый отказ с причиной «Пока без профессиональных цен» + повторная подача в один шаг']];
    return `<section class="wrap sec"><header class="sec-h"><span class="eyebrow">Персональное ценообразование</span><h2>Один товар — четыре состояния карточки</h2><p class="mut">Слева — как карточка работает сегодня (цен на сайте нет). Правее — состояния концепции. Цены условные. Розница видна всегда; профессиональная цена — после проверки. В рабочей версии профессиональные и оптовые значения не попадут в страницу, пока статус не подтверждён.</p></header>
      <div class="states">${states.map(([t, v, s]) => `<div class="state"><span class="state-h">${t}</span><small>${s}</small>${D.priceCard(p, v, {fav: false})}</div>`).join('')}</div>
      <h3 class="sub-h">До подтверждения статуса</h3><div class="states two">${pend.map(([t, v]) => `<div class="state"><span class="state-h">${t}</span>${D.priceCard(p, v, {fav: false, st: 'review'})}</div>`).join('')}
        <div class="plate pad state-tip"><h4>Почему так</h4><p class="mut small">Заявка ещё не одобрена — человек видит розницу и понятное объяснение: «ваша цена откроется после проверки». Это снижает риск «обещанной» цены, которую потом придётся отменять.</p></div></div>
      <header class="sec-h"><span class="eyebrow">Одобрение без общей очереди</span><h2>Светофор: три зоны</h2><p class="mut">Правила — в одном месте (<code>shared/model.js → evaluate</code>). Менеджер видит только жёлтые и красные заявки; зелёные — в журнале. Статусов у пользователя три: <b>На проверке → Одобрено / Нужно уточнить</b>.</p></header>
      <div class="three-col">${Z.map(([z, when, res]) => `<div class="card pad zone-c z-${z}"><h3>${zb(z)}</h3><p class="small mut">Когда</p><p>${when}</p><p class="small mut">Что происходит</p><p><b>${res}</b></p></div>`).join('')}</div>
      <div class="card pad"><h3>Что видит пользователь на каждом статусе</h3><div class="chips"><span class="badge">Розница · пока не подавал</span><span class="badge warn">На проверке</span><span class="badge info">Нужно уточнить</span><span class="badge ok">Профессиональный</span></div><p class="small mut">Бейдж статуса виден в шапке всегда; Stella подсказывает ровно одно следующее действие. <a href="#/status/pro">Посмотреть экран статуса →</a></p></div></section>`;
  };

  /* ---------- Stella ---------- */
  const ST = {
    guest: {hello: 'Здравствуйте! Я Стелла. Помогу выбрать уход и объясню, как получить профессиональные условия.', know: ['Каталог и описания товаров', 'Расписание семинаров', 'Правила получения профессионального статуса'], never: ['Не показываю профессиональные и оптовые цены без подтверждённого статуса', 'Не ставлю диагнозы и не назначаю лечение', 'Не выдумываю цены и сроки — уточняю у менеджера'],
      chips: [['Сколько это стоит?', 'Розничные цены видны в каталоге. Профессиональные и оптовые условия есть для подтверждённых косметологов и клиник — их показываю только после проверки статуса. Хотите, расскажу, как подтвердить статус?'], ['Как получить цены для косметологов?', 'Создайте аккаунт «Косметолог» — это три шага. Если вы учились в Астрее, документ не нужен; иначе достаточно одного файла (диплом или сертификата). Ответ — ' + M.TERMS.slaText + '.'], ['Подберите уход для сухой кожи', 'Для сухой кожи обычно сочетают мягкое очищение, барьерный крем и SPF. Это общая подсказка, не назначение. Войдите — и я учту ваши заказы и предпочтения.']]},
    client: {hello: 'Здравствуйте! Я вижу, что вам нравится сыворотка «Сияние» — спрашивайте о заказах и уходе.', know: ['Ваши заказы и избранное (если вы разрешили)', 'Напоминания о повторе', 'Персональные акции'], never: ['Не раскрываю профессиональные цены', 'Не даю медицинских советов', 'Не использую ваши данные без согласия'],
      chips: [['Что подойдёт к моей сыворотке?', 'К сыворотке «Сияние» обычно добавляют барьерный крем и ежедневный SPF. Крем вы брали в октябре — он закончится примерно через 3 недели. Добавить в избранное?'], ['Повторить мой последний заказ', 'Заказ № 2041: сыворотка и эмульсия. Нажмите «Повторить» в «Заказах» — оформлю в один шаг, менеджер подтвердит.'], ['Я косметолог — что делать?', 'Регистрироваться заново не нужно: в кабинете откройте «Добавить роль» → «Я косметолог». Профиль подставится, останется подтвердить квалификацию.']]},
    pro: {hello: 'Добрый день! Я помогу с протоколами, заказами и статусом.', know: ['Ваш статус и профессиональный прайс', 'Библиотека протоколов и обучение', 'Расписание событий'], never: ['Не заменяю решение специалиста: рекомендации справочные', 'Не принимаю решений по заявке — это делает менеджер', 'Не передаю документы и данные клиентов'],
      chips: [['Как сочетать пилинг и барьерный крем?', 'Справочно: после мягкого пилинга 7–10 дней — барьерный крем, очищение без ПАВ и SPF 50. Комплект собрала в «Подборе протоколов». Решение о процедуре — за вами.'], ['Что с моей заявкой?', ''], ['Когда ближайший семинар?', '17 декабря в Москве — «Протокол мягких пилингов», осталось 6 мест. Для участников клуба — бесплатно. Записать вас?']]},
    clinic: {hello: 'Добрый день! Помогу с закупкой, сотрудниками и статусом организации.', know: ['Оптовый прайс и история закупок', 'Шаблоны повторных закупок', 'Сотрудники клиники и приглашения'], never: ['Не меняю условия договора — это решает менеджер', 'Не принимаю решений по заявке — это делает менеджер', 'Не раскрываю данные организации'],
      chips: [['Повторить прошлую закупку', 'Шаблон «Кабинет, ежемесячно» — в «Закупках и повторе». Нажмите «Повторить» — заказ создастся сразу, менеджер подтвердит.'], ['Как добавить сотрудника?', 'Раздел «Сотрудники» → телефон → «Пригласить». Сотрудник получает условия клиники без собственных документов.'], ['Что с моей заявкой?', '']]}
  };
  const stellaHTML = who => {
    const k = who === 'staff' ? 'clinic' : who, s = ST[k] || ST.guest, nv = (k === 'pro' || k === 'clinic') ? D.next(k) : null;
    const navTxt = nv ? `<b>${nv.h}.</b> ${nv.p}${nv.href ? ` <a class="btn sm" href="${nv.href}">${nv.btn}</a>` : ` <button class="btn sm" data-act="${nv.act}">${nv.btn}</button>`}` : '';
    return `<div class="stella"><div class="st-h"><span class="st-av">${ic('star')}</span><div><b>Стелла</b><small>Навигатор статуса · режим: ${D.WHO[who] || 'Гость'}</small></div></div>
    <div class="st-log" id="stlog"><div class="bub in">${s.hello}</div>${nv ? `<div class="bub in nav">${navTxt}</div>` : ''}</div><div class="st-chips">${s.chips.map(([q], i) => `<button class="chip" data-act="stq" data-id="${k}:${i}">${q}</button>`).join('')}</div>
    <details class="st-scope"><summary>Что Стелла знает и чего не делает</summary><div class="st-two"><div><b>Знает</b><ul>${s.know.map(x => `<li>${x}</li>`).join('')}</ul></div><div><b>Не делает</b><ul>${s.never.map(x => `<li>${x}</li>`).join('')}</ul></div></div></details></div>`;
  };
  D.acts.stq = t => {
    const [w, i] = t.dataset.id.split(':'), s = ST[w], log = $('#stlog'); if (!log) return;
    const nv = (w === 'pro' || w === 'clinic') ? D.next(w) : null;
    const ans = s.chips[i][1] || (nv ? nv.h + '. ' + nv.p : 'Уточню у менеджера.');
    log.insertAdjacentHTML('beforeend', `<div class="bub out">${s.chips[i][0]}</div><div class="bub in typing"><i></i><i></i><i></i></div>`); log.scrollTop = 1e5;
    setTimeout(() => { const ty = $('.typing', log); if (ty) { ty.classList.remove('typing'); ty.innerHTML = ans; } log.scrollTop = 1e5; }, 650);
  };
  V.stella = () => {
    const w = ['guest', 'client', 'pro', 'clinic'].includes(D.S.who) ? D.S.who : D.S.who === 'staff' ? 'clinic' : 'guest';
    return `<section class="wrap sec"><header class="sec-h"><span class="eyebrow">Stella · навигатор статуса</span><h2>Одна Стелла — четыре режима</h2><p class="mut">Stella объясняет, что дальше и почему, и предлагает ровно одно следующее действие. Решения по заявке она не принимает. Правила безопасности общие: без диагнозов, без выдуманных цен, без раскрытия чужих условий. Демонстрационные реплики.</p></header>
      <div class="tabs">${['guest', 'client', 'pro', 'clinic'].map(x => `<button class="tab${x === w ? ' on' : ''}" data-act="stw" data-id="${x}">${D.WHO[x]}</button>`).join('')}</div>
      <div class="stella-wrap card">${stellaHTML(w)}</div></section>`;
  };
  D.acts.stw = t => { D.S.who = t.dataset.id; if (t.dataset.id !== 'guest') D.ensureRole(t.dataset.id); D.render(); };
  D.drawer = a => {
    const el = $('#drawer'); if (!el) return;
    if (a === 'close') { el.classList.remove('on'); return; }
    const w = ['guest', 'client', 'pro', 'clinic', 'staff'].includes(D.S.who) ? D.S.who : 'guest';
    el.innerHTML = `<button class="dr-x" data-act="drx" aria-label="Закрыть">${ic('x')}</button>${stellaHTML(w)}`; el.classList.add('on');
  };
  D.acts.drx = () => D.drawer('close');

  /* ---------- администратор: очередь только жёлтых и красных; зелёные — в журнале ---------- */
  const mk = (id, type, name, city, ago, app, o) => {
    const ev = M.evaluate(app), when = D.date(-ago) + ', 10:' + (10 + ago * 3);
    const rec = Object.assign({id, type, name, city, date: D.date(-ago), zone: ev.zone, auto: ev.auto, reasons: ev.reasons, question: ev.question, refuse: ev.refuse, trial: ev.trial, status: ev.status, app, seed: true, decided: ev.zone === 'green', docs: [], history: [{t: when, by: ev.auto ? 'Система' : 'Автопроверка', x: ev.zone === 'green' ? 'Автоматически одобрено — зелёная зона' : ev.zone === 'red' ? 'Автоматический отказ с причиной — красная зона' : 'Передано менеджеру — жёлтая зона'}]}, o || {});
    if (app.file) rec.docs = [{t: 'Диплом или сертификат', k: app.file}]; if (app.license) rec.docs = [{t: 'Лицензия на медицинскую деятельность', k: app.license}];
    D.APPS.push(rec); return rec;
  };
  const seedApps = () => {
    mk('A-1043', 'pro', 'Елена Т.', 'Казань', 0, {type: 'pro', proof: 'file', contact: 'elena.test@example.com', file: 'name'});
    mk('A-1045', 'pro', 'Светлана К.', 'Новосибирск', 1, {type: 'pro', proof: 'file', contact: 'sv.test@example.com', file: 'unreadable'});
    mk('C-2008', 'clinic', 'ООО «Альфа Эстетик»', 'Казань', 0, {type: 'clinic', inn: '7804123453', cat: 'beauty'});
    mk('C-2011', 'clinic', 'Школа красоты «Практика»', 'Москва', 1, {type: 'clinic', inn: '7707123458', cat: 'edu'});
    mk('C-2010', 'clinic', 'ООО «Рассвет»', 'Москва', 2, {type: 'clinic', inn: '7710098762', cat: 'beauty'});
    mk('A-1031', 'pro', 'Анна Соколова', 'Москва', 20, {type: 'pro', proof: 'astreya', contact: 'anna.test@example.com'}, {link: {acct: 'anna', role: 'pro'}});
    mk('A-1044', 'pro', 'Ольга М.', 'Ростов-на-Дону', 5, {type: 'pro', proof: 'astreya', contact: 'olga.test@example.com'});
    mk('C-2007', 'clinic', 'Клиника «Эталон»', 'Москва', 30, {type: 'clinic', inn: '7701234560', cat: 'med', license: 'ok'}, {link: {acct: 'etalon', role: 'clinic'}});
    const t = mk('C-2009', 'clinic', 'ООО «ТоргКосмо»', 'Москва', 9, {type: 'clinic', inn: '7804123453', cat: 'other'}, {decided: true, status: 'info', refuse: true});
    t.history.push({t: D.date(-8) + ', 11:20', by: 'Менеджер Дмитрий К.', x: 'Отказ: «Пока без профессиональных цен» — перепродажа без профильной деятельности; повторная подача в один шаг доступна'});
  };
  seedApps();
  const queue = () => D.APPS.filter(x => x.zone !== 'green' && x.zone !== 'none' && !x.decided);
  D.queue = queue;
  const TABS = [['queue', 'Очередь', 'list'], ['journal', 'Журнал решений', 'doc'], ['prices', 'Цены по категориям', 'tag'], ['discounts', 'Скидки', 'gift'], ['terms', 'Индивидуальные условия', 'brief'], ['docs', 'Подтверждения и файлы', 'shield'], ['analytics', 'Аналитика', 'chart'], ['integration', 'Интеграция', 'cog']];
  V.admin = a => {
    D.S.who = 'admin'; const tab = TABS.some(t => t[0] === a[0]) ? a[0] : 'queue'; let b = '';
    if (tab === 'queue') b = adminQueue(); if (tab === 'journal') b = adminJournal(); if (tab === 'prices') b = adminPrices(); if (tab === 'discounts') b = adminDiscounts(); if (tab === 'terms') b = adminTerms();
    if (tab === 'docs') b = adminDocs(); if (tab === 'analytics') b = adminAnalytics(); if (tab === 'integration') b = adminIntegration();
    return `<div class="cab wrap adm"><aside class="cab-nav"><div class="cab-me"><span class="avatar big">М</span><div><b>Проверяющий</b><small>Администратор · демо-доступ</small></div></div><div class="cab-st"><span class="badge navy">Раздел концепции · текущую админку не меняет</span></div>
      <nav>${TABS.map(([k, t, i]) => `<a href="#/admin/${k}" class="${k === tab ? 'on' : ''}">${ic(i)}<span>${t}</span>${k === 'queue' ? `<i class="cnt">${queue().length}</i>` : ''}</a>`).join('')}</nav></aside>
      <div class="cab-main"><div class="cab-body">${b}</div></div></div>`;
  };
  const adminQueue = () => {
    const q = queue(), greens = D.APPS.filter(x => x.zone === 'green').length;
    const cur = q.find(x => x.id === D.S.adminSel) || q[0];
    const head = `<header class="tab-h"><span class="eyebrow">Проверка заявок</span><h2>Очередь заявок</h2><p class="mut">Здесь только <b>жёлтые</b> и <b>красные</b> заявки. Зелёные (${greens}) одобряются автоматически — они в <a href="#/admin/journal">журнале решений</a>. Решение меняет кабинет тестового пользователя. Срок ответа — ${M.TERMS.slaText}.</p></header>`;
    if (!cur) return head + `<div class="card pad empty"><h3>Очередь пуста</h3><p class="mut">Все заявки решены автоматически или менеджером. Новая заявка из регистрации (жёлтая или красная) появится здесь.</p><a class="btn sm" href="#/admin/journal">Открыть журнал решений</a></div>`;
    return `${head}<div class="adm-grid"><div class="card"><table class="t"><thead><tr><th>№</th><th>Кто</th><th>Зона</th><th>Подана</th><th>Что смотреть</th></tr></thead><tbody>${q.map(x => `<tr class="row${x.id === cur.id ? ' on' : ''}" data-act="asel" data-id="${x.id}"><td>${x.id}</td><td><b>${esc(x.name)}</b><br><span class="badge">${x.type === 'pro' ? 'Косметолог' : 'Клиника'}</span></td><td>${zb(x.zone)}</td><td>${x.date}</td><td class="small">${esc(x.question || '—')}</td></tr>`).join('')}</tbody></table></div>
      <div class="card pad adm-d"><h3>${esc(cur.name)}</h3><p class="mut small">${cur.id} · ${esc(cur.city || '—')} · подана ${cur.date} · ${cur.type === 'pro' ? 'профессиональный статус' : 'оптовые условия организации'} · ${zb(cur.zone)}${cur.trial ? ' <span class="badge info">пробный доступ открыт</span>' : ''}</p>
        <h4>Автопроверка</h4><ul class="autos">${cur.reasons.map(r => `<li><span class="badge ${r.k}">${r.k === 'ok' ? 'ок' : r.k === 'warn' ? 'внимание' : 'нет'}</span>${r.t}</li>`).join('')}</ul>
        <h4>Документ <small class="mut">· не больше одного</small></h4>${cur.docs.length ? `<ul class="docs">${cur.docs.map(d => `<li>${ic('file')}<span>${d.t}</span><button class="btn ghost sm" data-act="quote">Открыть (демо)</button></li>`).join('')}</ul><p class="small mut">${ic('lock')}Файл удалится через ${M.TERMS.retentionDays} дней после решения (${D.date(M.TERMS.retentionDays)}); останется отметка «проверено, дата, кем».</p>` : `<p class="mut small">Документа нет — и он не требуется для этого типа.</p>`}
        <h4>Решение</h4><textarea id="cmt" rows="2" placeholder="Что уточнить или причина отказа — попадёт в уведомление">${esc(cur.question || '')}</textarea>
        <div class="dec3"><button class="btn" data-act="decide" data-id="approved">Одобрить</button><button class="btn ghost" data-act="decide" data-id="info">Уточнить</button><button class="btn ghost bad" data-act="decide" data-id="refuse">Отказать</button></div>
        <h4>История заявки</h4><ul class="log">${cur.history.slice().reverse().map(l => `<li><b>${l.t}</b> · ${esc(l.by)}: ${esc(l.x)}</li>`).join('')}</ul></div></div>`;
  };
  D.acts.asel = t => { D.S.adminSel = t.dataset.id; D.render(); };
  D.acts.decide = t => {
    const q = queue(), cur = q.find(x => x.id === D.S.adminSel) || q[0]; if (!cur) return;
    const kind = t.dataset.id, cmt = (($('#cmt') || {}).value || '').trim(), L = D.S.accts[cur.link && cur.link.acct], role = cur.link && cur.link.role;
    const txt = kind === 'approved' ? 'Одобрено' + (cmt ? ' · «' + cmt + '»' : '') : kind === 'info' ? 'Нужно уточнить: «' + (cmt || cur.question || 'уточните данные') + '»' : 'Отказ: «Пока без профессиональных цен» — «' + (cmt || cur.question || 'не удалось подтвердить') + '»';
    cur.decided = true; cur.status = kind === 'approved' ? 'approved' : 'info'; cur.refuse = kind === 'refuse';
    cur.history.push({t: D.date(0) + ', ' + D.time(), by: 'Менеджер (вы)', x: txt});
    if (L && role) {
      if (kind === 'approved') { L.st[role] = 'approved'; L.reason[role] = null; L.trial[role] = false; L.valid[role] = D.date(365, true); }
      else { L.st[role] = 'info'; L.trial[role] = false; L.reason[role] = {kind: kind === 'refuse' ? 'refuse' : 'clarify', text: cmt || cur.question || 'Нужно уточнить данные.'}; }
      D.S.notes += 1;
    }
    D.S.adminSel = ''; D.toast('Решение записано' + (L ? ' — кабинет «' + L.name + '» изменился' : ''), 'ok'); D.render();
  };
  const adminJournal = () => {
    const f = D.S.jf || 'all', rows = D.APPS.filter(x => x.zone !== 'none').filter(x => f === 'all' || (f === 'green' ? x.zone === 'green' : x.zone !== 'green' && x.decided));
    return `<header class="tab-h"><span class="eyebrow">Журнал решений</span><h2>Кто, когда, что решил</h2><p class="mut">Зелёные заявки одобряются автоматически и видны только здесь. История каждой заявки сохраняется; файлы удаляются через ${M.TERMS.retentionDays} дней после решения, остаётся отметка.</p></header>
      <div class="chips">${[['all', 'Все'], ['green', 'Зелёные (авто)'], ['mgr', 'Решения менеджера']].map(([k, t]) => `<button class="chip${f === k ? ' on' : ''}" data-act="jf" data-id="${k}">${t}</button>`).join('')}</div>
      <div class="card"><table class="t"><thead><tr><th>№</th><th>Кто</th><th>Зона</th><th>Итог</th><th>Кем</th><th>Когда</th></tr></thead><tbody>${rows.length ? rows.map(x => { const l = x.history[x.history.length - 1]; return `<tr><td>${x.id}</td><td><b>${esc(x.name)}</b><br><span class="badge">${x.type === 'pro' ? 'Косметолог' : 'Клиника'}</span></td><td>${zb(x.zone)}</td><td class="small">${esc(l.x)}</td><td class="small">${esc(l.by)}</td><td class="small">${l.t}</td></tr>`; }).join('') : '<tr><td colspan="6" class="mut">В этом разделе пока ничего нет.</td></tr>'}</tbody></table></div>`;
  };
  D.acts.jf = t => { D.S.jf = t.dataset.id; D.render(); };

  const adminPrices = () => `<header class="tab-h"><span class="eyebrow">Цены по категориям</span><h2>Прайс-матрица</h2><p class="mut">Розничная цена правится вручную; профессиональный и оптовый уровни — фиксированные отступы от розницы (условные: −${Math.round(M.LEVELS.pro * 100)}% и −${Math.round(M.LEVELS.clinic * 100)}%). Розница видна всем, остальные цены выдаются только при одобренном статусе.</p></header>
    <div class="card"><table class="t"><thead><tr><th>Товар</th><th class="r">Розница</th><th class="r">Косметолог</th><th class="r">Клиника</th><th>Видна</th></tr></thead><tbody>${M.PRODUCTS.map(p => `<tr><td><b>${p.name}</b><br><span class="small mut">${p.sub}</span></td><td class="r"><b>${rub(p.retail)}</b></td><td class="r">${rub(M.price(p, 'pro', 'approved'))}</td><td class="r">${rub(M.price(p, 'clinic', 'approved'))}</td><td><span class="badge ok">всем</span> <span class="badge navy">после одобрения</span></td></tr>`).join('')}</tbody></table></div>
    <div class="card pad"><h4>Правила</h4><ul class="ticks"><li>${ic('check')}Профессиональная и оптовая цены не попадают в код страницы до одобрения</li><li>${ic('check')}Пробный доступ (${M.TERMS.trialDays} дней) открывает профессиональную цену, пока менеджер подтверждает статус</li><li>${ic('check')}Любое изменение прайса попадает в историю (кто, когда, было → стало)</li></ul></div>`;
  const adminDiscounts = () => `<header class="tab-h"><span class="eyebrow">Скидки</span><h2>Скидки и акции</h2><p class="mut">Действующие скидки за объём на странице «Партнёрам» не меняются. Концепция добавляет только статус: цена статуса — отправная точка, итоговые условия подтверждает менеджер.</p></header>
    <div class="card pad"><h4>Правила</h4><ul class="ticks"><li>${ic('lock')}Цена статуса и скидка за объём не суммируются автоматически — менеджер подтверждает итог</li><li>${ic('lock')}Акции помечаются знаком «акция» и не меняют статус пользователя</li><li>${ic('lock')}Сотрудники клиники получают условия клиники без отдельных скидок</li></ul></div>`;
  const adminTerms = () => `<header class="tab-h"><span class="eyebrow">Индивидуальные условия</span><h2>Договоры и персональные условия</h2></header><div class="card"><table class="t"><thead><tr><th>Организация</th><th>Условия</th><th>Менеджер</th><th>Действует до</th><th>Статус</th></tr></thead><tbody>
    <tr><td><b>Клиника «Эталон»</b></td><td>Оптовый прайс, отсрочка 14 дней</td><td>Дмитрий К.</td><td>31.12.2027</td><td><span class="badge ok">действует</span></td></tr>
    <tr><td><b>Школа красоты «Практика»</b></td><td>Индивидуальные условия — менеджер позвонит</td><td>Анна В.</td><td>—</td><td><span class="badge warn">на согласовании</span></td></tr>
    <tr><td><b>Учебный центр «Академия»</b></td><td>Индивидуальные условия по договору</td><td>Дмитрий К.</td><td>31.03.2027</td><td><span class="badge ok">действует</span></td></tr></tbody></table></div><p class="small mut">Персональные условия видит только менеджер и владелец аккаунта; изменения фиксируются в истории.</p>`;
  const adminDocs = () => `<header class="tab-h"><span class="eyebrow">Подтверждения и файлы</span><h2>Раз в год — один клик</h2><p class="mut">Вместо напоминаний и льготного периода: раз в год пользователь нажимает «Подтвердить, что всё без изменений». Повторная загрузка нужна только при смене статуса. Файлы хранятся ${M.TERMS.retentionDays} дней после решения.</p></header>
    <div class="card"><table class="t"><thead><tr><th>Кто</th><th>Роль</th><th>Подтверждено до</th><th>Следующий шаг</th></tr></thead><tbody>
    <tr><td>Анна С.</td><td>Косметолог</td><td>14.09.2027</td><td><span class="badge ok">один клик у пользователя</span></td></tr><tr><td>Клиника «Эталон»</td><td>Клиника</td><td>29.10.2027</td><td><span class="badge ok">один клик у пользователя</span></td></tr>
    <tr><td>Ольга М.</td><td>Косметолог</td><td>${D.date(335, true)}</td><td><span class="badge">не требуется</span></td></tr></tbody></table></div>
    <div class="card pad"><h4>Файлы к удалению</h4><table class="t"><thead><tr><th>Заявка</th><th>Файл</th><th>Решение</th><th>Удалится</th></tr></thead><tbody>${D.APPS.filter(x => x.docs.length && x.decided).map(x => `<tr><td>${x.id}</td><td>${x.docs[0].t}</td><td>${x.history[x.history.length - 1].t}</td><td>через ${M.TERMS.retentionDays} дн. после решения</td></tr>`).join('') || '<tr><td colspan="4" class="mut">Файлов на хранении нет — документы были не нужны.</td></tr>'}</tbody></table>
      <ul class="ticks"><li>${ic('lock')}Шифрование файлов, доступ по ролям, журнал открытий</li><li>${ic('clock')}Файл удаляется через ${M.TERMS.retentionDays} дней после решения; остаётся отметка «проверено, дата, кем»</li></ul></div>`;
  const bar = (l, v, mx, c, suf) => `<div class="hb"><span>${l}</span><div><i style="width:${v / mx * 100}%;background:${c || 'var(--navy)'}"></i></div><b>${v}${suf || ''}</b></div>`;
  const adminAnalytics = () => `<header class="tab-h"><span class="eyebrow">Аналитика (тестовые числа)</span><h2>Светофор и скорость решений</h2><p class="mut">Целевые ориентиры — «уточнить по факту», не прогноз.</p></header>
    <div class="three-col">${[['Заявки по зонам', [['Зелёная (авто)', 62, '#2f7a55'], ['Жёлтая (менеджер)', 31, '#a8741a'], ['Красная (отказ)', 7, '#a23b3b']], '%', 'Цель: доля автоодобрений растёт'],
      ['Срок решения', [['Сразу (зелёные)', 62, '#2f7a55'], ['В течение дня', 33, 'var(--navy)'], ['Дольше дня', 5, '#a23b3b']], '%', 'Цель: ' + M.TERMS.slaText],
      ['Качество заявок', [['С первого захода', 81, 'var(--navy)'], ['Нужно уточнить', 14, '#2d5c9a'], ['Повторная подача', 5, '#8a6c33']], '%', 'Цель: меньше уточнений']].map(([t, rows, suf, note]) => `<div class="card pad"><h4>${t}</h4>${rows.map(([l, v, c]) => bar(l, v, 100, c, suf)).join('')}<p class="small mut">${note}</p></div>`).join('')}</div>
    <div class="card pad"><h4>Нагрузка и повторные заказы</h4><div class="stack"><i style="width:62%;background:#2f7a55">Зелёные 62%</i><i style="width:31%;background:#a8741a">Жёлтые 31%</i><i style="width:7%;background:#a23b3b">7%</i></div><p class="small mut">В очереди менеджера — только жёлтые и красные: примерно 6 заявок в день на менеджера. Доля повторных заказов из кабинета — 38% (тест). Цели Метрики: <code>register_start</code>, <code>status_approved</code>, <code>repeat_order</code>.</p></div>`;
  const adminIntegration = () => `<header class="tab-h"><span class="eyebrow">Что уже есть и что нужно построить</span><h2>Интеграция с текущей админкой</h2><p class="mut">Основание — docs/ADMIN.md и server/: роли «администратор / менеджер / редактор», 2FA, раздел «Заявки» со статусами и историей, история и откат версий.</p></header>
    <div class="two-col"><div class="card pad"><h4>${ic('check')}Можно встроить в действующую админку</h4><ul class="ticks">${['Очередь на базе раздела «Заявки»: теперь только жёлтые и красные', 'Роль «проверяющий» рядом с «менеджер» и «редактор»', 'Журнал решений: кто, когда, что — как история заявок', 'История и откат версий — для прайс-настроек', 'Цели Метрики — раздел «Интеграции»'].map(x => `<li>${ic('check')}${x}</li>`).join('')}</ul></div>
      <div class="card pad"><h4>${ic('cog')}Нужна отдельная разработка</h4><ul class="ticks">${['Учётные записи покупателей и роли аккаунта (клиент / косметолог / клиника / сотрудник)', 'Сервис ЕГРЮЛ по ИНН и база слушателей Астреи', 'Хранилище файлов со сроком 30 дней и отметкой «проверено»', 'Правила светофора (одно место в коде) и уведомления по статусам', 'Выдача профессиональных цен только сервером', 'Юридический пакет: согласия и политика хранения'].map(x => `<li>${ic('cog')}${x}</li>`).join('')}</ul></div></div>`;
})();
