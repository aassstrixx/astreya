/* Демонстрация: шлюз выбора категории, вход, три упрощённых сценария регистрации (по 3 шага), экран статуса, «навигатор статуса». Только тестовые данные. */
(function () {
  'use strict';
  const D = window.D, {M, $, $$, esc, ic, rub} = D, V = D.V;

  const TYPES = {
    client: {t: 'Клиент', sub: 'Личный уход и повторные покупки', img: 'house/room-finder.webp', pos: '40% 60%',
      pts: ['Вход за минуту: контакт и код — кабинет сразу', 'История заказов и «повторить в 1 клик»', 'Избранное и подсказки Стеллы', 'Позже в том же аккаунте можно стать косметологом или добавить клинику'], price: 'Розничные цены', who: 'не требуется — только код из SMS или письма'},
    pro: {t: 'Косметолог', sub: 'Профессиональные условия для специалиста', img: 'house/room-expertise.webp', pos: '55% 60%',
      pts: ['Профессиональная цена после проверки — до 1 рабочего дня', 'Учились в Астрее — документ не нужен, одобрим сразу', 'Либо один файл: диплом или сертификат', 'Библиотека протоколов, обучение и события'], price: 'Профессиональный прайс', who: 'один из трёх способов, не больше одного файла'},
    clinic: {t: 'Клиника', sub: 'Закупки организации: прайс, договор, менеджер', img: 'house/room-academy.webp', pos: '50% 62%',
      pts: ['Введите ИНН — название, адрес и вид деятельности подтянутся сами', 'Оптовый прайс и условия закупки', 'Сотрудников можно пригласить по телефону — без их документов', 'Персональный менеджер'], price: 'Оптовый прайс', who: 'лицензия — только для медицинской организации'}
  };
  D.TYPES = TYPES;

  /* ---------- шлюз ---------- */
  V.home = () => `
  <section class="gate">
    <div class="gate-bg" aria-hidden="true"><img src="${D.img('utility/salon-wide.webp')}" alt=""></div>
    <div class="wrap gate-in">
      <span class="eyebrow">Аккаунт Астреи · концепция</span>
      <h1>Один аккаунт — до трёх ролей и один понятный&nbsp;статус</h1>
      <p class="lead">Покупатель, косметолог и клиника видят один каталог — с разными условиями. Регистрация — три шага и не больше одного файла, ответ — ${M.TERMS.slaText}. Роль можно добавить позже, без новой регистрации.</p>
      <div class="gate-cta"><a class="btn" href="#/signup/client">Создать аккаунт</a><a class="btn ghost" href="#/login">Войти</a></div>
    </div>
  </section>
  <section class="wrap sec">
    <header class="sec-h"><span class="eyebrow">Шаг 1 · тип аккаунта</span><h2>Как вы работаете с Астреей?</h2></header>
    <div class="types">${Object.entries(TYPES).map(([k, t]) => `
      <article class="type card">
        <div class="type-arch"><img src="${D.img(t.img)}" alt="" style="object-position:${t.pos}"><span class="badge navy">${t.price}</span></div>
        <div class="type-b"><h3>${t.t}</h3><p class="mut">${t.sub}</p>
          <ul class="ticks">${t.pts.map(p => `<li>${ic('check')}${p}</li>`).join('')}</ul>
          <p class="tiny mut type-who">${ic('shield')}Подтверждение: ${t.who}</p>
          <div class="type-cta"><a class="btn" href="#/signup/${k}">Создать аккаунт</a><a class="btn ghost" href="#/login/${k}">Войти</a></div></div>
      </article>`).join('')}</div>
  </section>
  <section class="wrap sec">
    <header class="sec-h"><span class="eyebrow">Что видит посетитель без аккаунта</span><h2>Один товар — разные условия</h2></header>
    <div class="guest-row">
      <div>${D.priceCard(M.PRODUCTS[0], 'guest')}</div>
      <div class="plate pad guest-tip"><h3>Гость видит розницу и понятный путь</h3>
        <p class="mut">Без аккаунта сайт ничего не скрывает: цена розничная, а профессионалам честно объяснено, как получить свои условия. Профессиональные и оптовые цены не публикуются в открытом доступе — они открываются только после подтверждения статуса.</p>
        <div class="gate-cta"><a class="btn gold" href="#/prices">Смотреть 4 состояния карточки</a><a class="btn ghost" href="#/stella">Stella по категориям</a></div></div>
    </div>
  </section>`;

  /* ---------- вход ---------- */
  const PERSONAS = {client: {n: 'Мария Л.', d: 'maria.test@example.com', i: 'Клиент с марта 2026 · 3 заказа · можно добавить роль косметолога или клиники', a: 'maria'},
    pro: {n: 'Анна С.', d: 'anna.test@example.com', i: 'Клиент + косметолог · статус «Одобрено» (можно переключить на экране статуса)', a: 'anna'},
    clinic: {n: 'Клиника «Эталон» (тест)', d: 'purchase.test@example.com', i: 'Организация · владелец · два сотрудника · договор', a: 'etalon'}};
  V.login = a => {
    const k = PERSONAS[a[0]] ? a[0] : 'client'; const p = PERSONAS[k];
    return `<section class="wrap narrow sec">
      <header class="sec-h"><span class="eyebrow">Вход</span><h2>Войти в аккаунт</h2><p class="mut">Демонстрация: пароли не проверяются. Выберите тестовый профиль.</p></header>
      <div class="tabs">${Object.keys(PERSONAS).map(x => `<a class="tab${x === k ? ' on' : ''}" href="#/login/${x}">${TYPES[x].t}</a>`).join('')}</div>
      <div class="card pad login">
        <label class="fld"><span>E-mail или телефон</span><input value="${p.d}" readonly></label>
        <label class="fld"><span>Код из SMS или письма</span><input value="000000" readonly></label>
        <p class="small mut">${ic('lock')}В рабочей версии: код из SMS или письма; для организаций — дополнительное подтверждение входа.</p>
        <div class="who-line"><span class="avatar">${p.n[0]}</span><div><b>${p.n}</b><br><span class="small mut">${p.i}</span></div></div>
        <button class="btn" data-act="login" data-id="${k}">Войти как ${TYPES[k].t.toLowerCase()}</button>
        <p class="small mut">Нет аккаунта? <a href="#/signup/${k}">Создать аккаунт</a></p></div></section>`;
  };
  D.acts.login = t => { const k = t.dataset.id; D.S.acct = PERSONAS[k].a; D.S.who = k; D.go('#/cab/' + k + '/home'); };

  /* ---------- сценарии регистрации: везде 3 шага ---------- */
  const STEPS = {client: ['Контакт', 'Код', 'Готово'], pro: ['Контакт и код', 'Профиль', 'Подтверждение'], clinic: ['ИНН', 'Контактное лицо', 'Документы']};
  const SPECS = ['Косметолог-эстетист', 'Врач-косметолог', 'Дерматолог', 'Мастер аппаратной косметологии'];
  const METHODS = [
    ['astreya', 'Учился в Астрее / у бренда', 'Найдём вас в базе обучения по телефону или e-mail — документ не нужен', 'Одобрим сразу'],
    ['file', 'Один файл: диплом или сертификат', 'Любой документ о квалификации — справки, договоры и ИП больше не нужны', 'Пробный доступ ' + M.TERMS.trialDays + ' дней сразу'],
    ['none', 'Документа пока нет', 'Розничные цены; файл можно добавить позже в кабинете', 'Заявка не потеряется']
  ];
  const FILEQ = {pro: [['ok', 'Читается, ФИО совпало'], ['name', 'ФИО не совпало'], ['unreadable', 'Не читается']], clinic: [['ok', 'Читается'], ['unreadable', 'Не читается']]};
  const DEMO_INN = [['7701234560', 'клиника · зелёная'], ['7707123458', 'салон · зелёная'], ['7804123453', 'ОКВЭД неясен · жёлтая'], ['7710098762', 'ликвидирована · красная']];

  const newFlow = (type, become) => {
    const A = D.A(), d = {mode: 'email', cat: 'med', pd: false, mail: false, proof: null, file: '', license: null, spec: SPECS[0]};
    if (become) { d.c = A.contact; d.n = type === 'clinic' ? (A.person || A.name) : A.name; d.city = A.city; d.ph = A.phone; d.pd = true; d.sent = true; }
    return {type, step: become && type === 'pro' ? 1 : 0, d, become: !!become, res: null, retry: false};
  };
  D.newFlow = newFlow;
  const syncReg = d => {
    const inn = d.inn || ''; if (!M.innOk(inn)) { d.reg = null; d.regFor = ''; return; }
    const r = M.lookupInn(inn); d.reg = r;
    if (d.regFor !== inn) { d.regFor = inn; if (r.name) { d.org = r.name; d.addr = r.addr; d.ogrn = r.ogrn; d.okved = r.okved; if (!d.catTouched) d.cat = M.catByOkved(r.okved) || 'beauty'; } }
  };
  const canNext = F => {
    const d = F.d, i = F.step;
    if (F.type === 'client') return i === 0 ? (d.c || '').length > 4 && !!d.pd : true;
    if (F.type === 'pro') { if (i === 0) return (d.c || '').length > 4 && !!d.sent; if (i === 1) return (d.n || '').length > 2 && (d.city || '').length > 1; return !!d.pd && !!d.proof && (d.proof === 'astreya' ? !!M.findListener(d.c) : d.proof === 'file' ? !!d.file : true); }
    if (F.retry || i === 0) return M.innOk(d.inn || '') && (d.org || '').length > 2;
    if (i === 1) return (d.n || '').length > 2 && (d.ph || '').length > 5;
    return !!d.pd && (d.cat !== 'med' || !!d.license);
  };
  const stepper = (type, i) => `<ol class="stepper">${STEPS[type].map((s, n) => `<li class="${n < i ? 'done' : n === i ? 'cur' : ''}"><i>${n < i ? ic('check') : n + 1}</i><span>${s}</span></li>`).join('')}</ol>`;
  const fld = (k, label, ph, d, extra) => `<label class="fld"><span>${label}</span><input data-f="${k}" value="${esc(d[k] || '')}" placeholder="${ph || ''}" ${extra || ''}></label>`;
  const chk = (k, d, txt) => `<label class="chk"><input type="checkbox" data-f="${k}" ${d[k] ? 'checked' : ''}><span>${txt}</span></label>`;
  /* «светофор» в интерфейсе: три лампы, активная — зона текущей заявки, ниже — что проверено */
  const light = ev => `<div class="light z-${ev.zone}"><div class="lamps" aria-hidden="true"><i class="g"></i><i class="y"></i><i class="r"></i></div><div class="light-t"><b>${ev.zone === 'none' ? 'Без проверки' : M.ZONES[ev.zone].t + ' зона'}</b><span>${ev.zone === 'none' ? 'Профессиональные цены откроются, когда вы добавите файл.' : M.ZONES[ev.zone].d}</span>${ev.reasons.length ? `<ul>${ev.reasons.map(r => `<li class="${r.k}">${r.t}</li>`).join('')}</ul>` : ''}</div></div>`;
  const attach = (list, d, key, what, sub) => `<div class="slots"><button type="button" class="slot${d[key] ? ' on' : ''}" data-act="attach" data-id="${key}"><span class="slot-i">${d[key] ? ic('check') : ic('up')}</span><span class="slot-t"><b>${what}</b><small>${d[key] ? 'файл-демо.pdf · тестовый файл' : sub}</small></span><span class="slot-b">${d[key] ? 'Убрать' : 'Прикрепить (демо)'}</span></button></div>
    ${d[key] ? `<div class="demo-sw"><span>Демо: что покажет автопроверка</span>${list.map(([k, t]) => `<button type="button" class="chip${d[key] === k ? ' on' : ''}" data-act="fileq" data-id="${key}:${k}">${t}</button>`).join('')}</div>` : ''}
    <p class="small mut">${ic('lock')}Файл виден только проверяющему, удаляется через ${M.TERMS.retentionDays} дней после решения; остаётся отметка «проверено, дата, кем». В демонстрации ничего не загружается.</p>`;
  const done = (cls, icon, t, s, extra) => `<div class="done"><span class="done-i ${cls}">${ic(icon)}</span><h3>${t}</h3><p class="mut">${s}</p>${extra}</div>`;

  const proApp = d => ({type: 'pro', proof: d.proof, contact: d.c, file: d.file || 'ok'});
  const clApp = d => ({type: 'clinic', inn: d.inn, cat: d.cat, license: d.cat === 'med' ? (d.license || null) : null});

  V.signup = a => {
    const type = TYPES[a[0]] ? a[0] : 'client';
    if (!D.S.flow || D.S.flow.type !== type) D.S.flow = newFlow(type, false);
    const F = D.S.flow, d = F.d, i = F.step, T = TYPES[type];
    if (type === 'clinic') syncReg(d);
    let body = '', nextLbl = 'Далее', hideNav = false;
    if (F.res) { body = resultView(F); hideNav = true; }
    else if (type === 'client') {
      if (i === 0) body = `<h3>Как с вами связаться?</h3><div class="seg"><button class="${d.mode === 'email' ? 'on' : ''}" data-act="mode" data-id="email">E-mail</button><button class="${d.mode === 'phone' ? 'on' : ''}" data-act="mode" data-id="phone">Телефон</button></div>${d.mode === 'email' ? fld('c', 'E-mail', 'name@example.com', d) : fld('c', 'Телефон', '+7 ___ ___-__-__', d)}
        ${chk('pd', d, 'Согласен на обработку персональных данных')}<p class="small mut">Больше ничего не нужно: адрес, предпочтения и рассылки спросим позже — при первом заказе или в профиле.</p>`;
      if (i === 1) body = `<h3>Введите код подтверждения</h3><div class="code">${'000000'.split('').map(c => `<i>${c}</i>`).join('')}</div><p class="small mut">Демонстрация: код подставлен автоматически. В рабочей версии — SMS или письмо, повторная отправка через 60 секунд.</p>`;
      if (i === 2) { hideNav = true; body = done('', 'check', 'Аккаунт создан', 'Вы увидите розничные цены, историю заказов и подсказки Стеллы. Профессиональные условия для частных клиентов не нужны; если вы косметолог или у вас клиника — роль добавляется в кабинете в два клика, без новой регистрации.', '<button class="btn gold" data-act="enter">Открыть кабинет клиента</button>'); }
      nextLbl = i === 0 ? 'Получить код' : 'Подтвердить';
    } else if (type === 'pro') {
      if (i === 0) body = `<h3>Как с вами связаться?</h3><div class="seg"><button class="${d.mode === 'email' ? 'on' : ''}" data-act="mode" data-id="email">E-mail</button><button class="${d.mode === 'phone' ? 'on' : ''}" data-act="mode" data-id="phone">Телефон</button></div>${d.mode === 'email' ? fld('c', 'E-mail', 'anna.test@example.com', d) : fld('c', 'Телефон', '+7 ___ ___-__-__', d)}
        ${d.sent ? `<div class="code">${'000000'.split('').map(c => `<i>${c}</i>`).join('')}</div><p class="small mut">Демонстрация: код подставлен автоматически.</p>` : `<div class="flow-nav"><button class="btn gold" data-act="sendcode" ${(d.c || '').length > 4 ? '' : 'disabled'}>Получить код</button></div>`}
        <p class="small mut">Демо: в базе слушателей Астреи есть контакты <b>anna.test@example.com</b> и <b>+7 900 000-00-01</b> — для них подтверждение без документа.</p>`;
      if (i === 1) body = `<h3>Профиль специалиста</h3>${F.become ? '<p class="small mut">Имя и город взяты из вашего аккаунта — проверьте и выберите специализацию.</p>' : ''}<div class="two">${fld('n', 'Имя и фамилия', 'Анна Соколова', d)}${fld('city', 'Город', 'Москва', d)}</div><label class="fld" style="margin-top:14px"><span>Специализация</span><select data-f="spec">${SPECS.map(s => `<option${d.spec === s ? ' selected' : ''}>${s}</option>`).join('')}</select></label>
        <details class="opt"><summary>Стаж и место работы — по желанию</summary><div class="two">${fld('exp', 'Стаж, лет', '5', d)}${fld('place', 'Место работы', 'Кабинет / клиника / салон', d)}</div></details>`;
      if (i === 2) {
        const ev = d.proof && (d.proof !== 'astreya' || M.findListener(d.c)) && (d.proof !== 'file' || d.file) ? M.evaluate(proApp(d)) : null, lst = M.findListener(d.c);
        body = `<h3>Подтверждение квалификации</h3><p class="mut">Выберите один способ — документов больше одного не потребуется.</p>
          <div class="cats methods">${METHODS.map(([k, t, s, r]) => `<button type="button" class="cat${d.proof === k ? ' on' : ''}" data-act="proof" data-id="${k}"><b>${t}</b><small>${s}</small><em>${r}</em></button>`).join('')}</div>
          ${d.proof === 'astreya' ? (lst ? `<div class="meter ok"><div class="meter-t"><b>Нашли вас в базе обучения</b><span>${lst.n} · ${lst.course}</span></div></div>` : `<div class="meter warn"><div class="meter-t"><b>По контакту «${esc(d.c || '')}» слушатель не найден</b><span>Выберите другой способ — «один файл» или «документа пока нет».</span></div></div>`) : ''}
          ${d.proof === 'file' ? attach(FILEQ.pro, d, 'file', 'Диплом или сертификат', 'PDF или фото — один файл') : ''}
          ${d.proof === 'none' ? '<div class="meter warn"><div class="meter-t"><b>Без документа — розничные цены</b><span>Файл можно добавить позже в кабинете, заявка не потеряется.</span></div></div>' : ''}
          ${ev ? light(ev) : ''}
          ${chk('pd', d, 'Согласен на обработку данных; сведения достоверны')}${chk('mail', d, 'Присылать новости и предложения (необязательно)')}`;
        nextLbl = d.proof === 'astreya' ? 'Подтвердить и войти' : d.proof === 'none' ? 'Продолжить без документа' : 'Отправить';
      }
    } else {
      if (F.retry) body = `<h3>Исправьте ИНН и подайте заново</h3><p class="mut">Остальные данные сохранены — повторная подача занимает один шаг.</p>${innBlock(d)}`;
      else if (i === 0) body = `<h3>ИНН организации</h3><p class="mut">Название, адрес, ОГРН и вид деятельности подтянутся из ЕГРЮЛ — вам останется подтвердить.</p>${innBlock(d)}
        <details class="opt"><summary>Сайт и ожидаемый объём — по желанию</summary><div class="two">${fld('site', 'Сайт организации', 'https://example.test', d)}<label class="fld"><span>Ожидаемый объём закупок</span><select data-f="vol"><option>пока не знаем</option><option>небольшой</option><option>средний</option><option>крупный</option></select></label></div></details>`;
      if (i === 1 && !F.retry) body = `<h3>Контактное лицо</h3><div class="two">${fld('n', 'Имя и фамилия', 'Ирина Петрова', d)}${fld('ph', 'Телефон', '+7 ___ ___-__-__', d)}</div>
        <h4 class="mt">Тип организации${d.okved ? ' <small class="mut">· предзаполнен по ОКВЭД ' + d.okved + '</small>' : ''}</h4><div class="cats">${Object.entries(M.ORG_CATS).map(([k, c]) => `<button type="button" class="cat${d.cat === k ? ' on' : ''}" data-act="cat" data-id="${k}"><b>${c.t}</b><small>${c.s}</small><em>${c.level}</em></button>`).join('')}</div>`;
      if (i === 2 && !F.retry) {
        const ev = M.evaluate(clApp(d)), med = d.cat === 'med';
        body = `<h3>Документы</h3>${med ? `<p class="mut">Для медицинской организации по закону нужен <b>один файл — лицензия</b>. Больше ничего.</p>${attach(FILEQ.clinic, d, 'license', 'Лицензия на медицинскую деятельность', 'PDF или фото — один файл')}` : `<div class="meter ok"><div class="meter-t"><b>Документы не нужны</b><span>${M.ORG_CATS[d.cat].t}: выписку из ЕГРЮЛ мы подтянули сами. Устав, договор и квалификацию сотрудников не запрашиваем.${d.cat === 'edu' || d.cat === 'other' ? ' Менеджер позвонит, чтобы согласовать индивидуальные условия.' : ''}</span></div></div>`}
          ${light(ev)}${chk('pd', d, 'Согласен на обработку данных; сведения достоверны')}${chk('mail', d, 'Присылать новости и предложения (необязательно)')}`;
        nextLbl = 'Отправить';
      }
      if (F.retry) nextLbl = 'Подать повторно';
    }
    const all = F.res || F.retry ? STEPS[type].length : i;
    const head = F.become ? `<span class="eyebrow">Добавить роль · ${T.t}</span><h2>${type === 'pro' ? 'Стать косметологом' : 'Добавить клинику'} — без новой регистрации</h2><p class="mut">Профиль и контакты аккаунта «${esc(D.A().name)}» используются повторно: остаётся подтвердить роль.</p>`
      : `<span class="eyebrow">Регистрация · ${T.t}</span><h2>Создать аккаунт: ${T.t.toLowerCase()}</h2>`;
    return `<section class="wrap narrow sec"><header class="sec-h">${head}</header>
      ${F.become ? '' : `<div class="tabs">${Object.keys(TYPES).map(x => `<a class="tab${x === type ? ' on' : ''}" href="#/signup/${x}" data-act="reset">${TYPES[x].t}</a>`).join('')}</div>`}
      <div class="card pad flow">${type === 'client' ? '' : `<p class="flow-note">${ic('book')}Было: 4 шага и 3–4 документа. Стало: <b>3 шага и не больше одного файла</b> — часто совсем без файла. Ответ — ${M.TERMS.slaText}.</p>`}${F.retry ? '' : stepper(type, all)}<div class="flow-body">${body}</div>
        ${hideNav ? '' : `<div class="flow-nav">${i && !F.retry && !(F.become && i === 1 && type === 'pro') ? '<button class="btn ghost" data-act="back">Назад</button>' : '<span></span>'}<button class="btn" data-act="next" ${canNext(F) ? '' : 'disabled'}>${nextLbl}</button></div>`}</div></section>`;
  };
  const innBlock = d => {
    const r = d.reg, inn = d.inn || '';
    const hint = !inn ? 'Введите ИНН или выберите тестовый ниже' : !M.innOk(inn) ? (inn.length >= 10 ? 'Контрольная сумма ИНН не сходится — проверьте цифры' : 'Введите 10 или 12 цифр') : r.state === 'active' ? 'ИНН действующий — данные подтянуты из ЕГРЮЛ' : r.state === 'closed' ? 'Организация ликвидирована по данным ЕГРЮЛ' : 'Такого ИНН нет в ЕГРЮЛ (демо)';
    const cls = !inn ? 'mut' : r && r.state === 'active' ? 'okt' : 'badt';
    return `${fld('inn', 'ИНН', '7701234560', d, 'inputmode="numeric" maxlength="12" autocomplete="off"')}<p class="small ${cls}" id="innhint">${hint}</p>
      <div class="chips demo-inn"><span class="small mut">Демо-ИНН:</span>${DEMO_INN.map(([k, t]) => `<button type="button" class="chip${inn === k ? ' on' : ''}" data-act="inn" data-id="${k}">${k} · ${t}</button>`).join('')}</div>
      ${r && r.state !== 'bad' ? `<div class="reg ${r.state === 'active' ? '' : 'bad'}"><div class="reg-h">${ic(r.state === 'active' ? 'check' : 'x')}<b>${r.state === 'active' ? 'Нашли в ЕГРЮЛ — проверьте и подтвердите' : r.state === 'closed' ? 'Организация ликвидирована' : 'ИНН не найден в ЕГРЮЛ'}</b></div>
        <div class="two">${fld('org', 'Название', 'ООО «Название»', d)}${fld('addr', 'Юридический адрес', 'Город, улица, дом', d)}</div>
        ${r.state === 'notfound' ? '' : `<dl class="dd"><div><dt>ОГРН</dt><dd>${r.ogrn}</dd></div><div><dt>Вид деятельности (ОКВЭД)</dt><dd>${r.okved} · ${r.okvedT}</dd></div></dl>`}
        ${r.state === 'active' ? '' : '<p class="small warnt">В демонстрации можно продолжить: заявка получит красную зону и вежливый отказ с причиной.</p>'}</div>` : ''}`;
  };
  const resultView = F => {
    const {ev} = F.res, T = TYPES[F.type];
    if (ev.zone === 'green') return done('', 'check', ev.result.h, ev.result.p, '<p class="small okt">Зелёная зона: решение принято автоматически, менеджер не нужен. Уведомление отправлено.</p><button class="btn gold" data-act="enter">Открыть кабинет</button>');
    if (ev.zone === 'red') return done('bad', 'x', ev.result.h, ev.result.p, `<div class="flow-nav"><button class="btn gold" data-act="retry">Исправить и подать повторно — 1 шаг</button><button class="btn ghost" data-act="enter">Продолжить с розничными ценами</button></div>`);
    if (ev.zone === 'none') return done('info', 'user', ev.result.h, ev.result.p, '<div class="flow-nav"><button class="btn gold" data-act="enter">Открыть кабинет</button><button class="btn ghost" data-act="status">Добавить документ позже</button></div>');
    return done('warn', 'clock', ev.result.h, ev.result.p, `<ol class="after"><li><b>Менеджер отвечает ${M.TERMS.slaText}</b> — уведомление придёт на контакт и в кабинет</li><li><b>Если что-то неясно</b> — вы получите один вопрос; заявку заново подавать не нужно</li><li><b>Файл</b> удаляется через ${M.TERMS.retentionDays} дней после решения</li></ol><button class="btn gold" data-act="status">Перейти к статусу заявки</button>`);
  };

  /* поведение формы */
  const rerender = () => D.render();
  D.acts.reset = () => { D.S.flow = null; };
  D.acts.next = () => {
    const F = D.S.flow, i = F.step;
    if (F.type === 'client' && i === 1) { const id = 'u' + (++D.S.nUser); D.S.accts[id] = {id, name: 'Новый клиент', contact: F.d.c, phone: F.d.mode === 'phone' ? F.d.c : '', city: '', roles: ['client'], st: {}, reason: {}, trial: {}, valid: {}, app: {}, team: [], orders: [], addr: '', consent: {pd: 1, stella: 0, mail: 0}}; D.S.acct = id; D.S.who = 'client'; F.step = 2; rerender(); return; }
    if (F.type !== 'client' && (F.retry || i === 2)) { D.submitFlow(); return; }
    F.step++; rerender();
  };
  D.acts.back = () => { D.S.flow.step--; rerender(); };
  D.acts.mode = t => { D.S.flow.d.mode = t.dataset.id; rerender(); };
  D.acts.sendcode = () => { D.S.flow.d.sent = true; rerender(); };
  D.acts.cat = t => { const d = D.S.flow.d; d.cat = t.dataset.id; d.catTouched = true; rerender(); };
  D.acts.proof = t => { D.S.flow.d.proof = t.dataset.id; rerender(); };
  D.acts.attach = t => { if (D.route().name === 'status') { const A = D.A(); A._f = A._f ? '' : 'ok'; D.render(); return; } const d = D.S.flow.d, k = t.dataset.id; d[k] = d[k] ? (k === 'license' ? null : '') : 'ok'; rerender(); };
  D.acts.fileq = t => { const [k, v] = t.dataset.id.split(':'); if (D.route().name === 'status') { D.A()._f = v; D.render(); return; } D.S.flow.d[k] = v; rerender(); };
  D.acts.inn = t => { const d = D.S.flow.d; d.inn = t.dataset.id; d.catTouched = false; rerender(); };
  D.acts.enter = () => { const F = D.S.flow; D.S.who = F ? F.type : 'client'; D.S.flow = null; D.go('#/cab/' + D.S.who + '/home'); };
  D.acts.status = () => { const F = D.S.flow, t = F ? F.type : (D.S.who === 'clinic' ? 'clinic' : 'pro'); D.S.who = t; D.S.flow = null; D.go('#/status/' + t); };
  D.acts.retry = () => { const F = D.S.flow; F.res = null; F.retry = true; F.step = 0; F.d.inn = ''; F.d.regFor = ''; rerender(); };

  D.submitFlow = () => {
    const F = D.S.flow, d = F.d, type = F.type; let acct;
    if (F.become) acct = D.A();
    else {
      const id = 'u' + (++D.S.nUser);
      acct = D.S.accts[id] = {id, name: type === 'pro' ? d.n : d.org, contact: type === 'pro' ? d.c : '', phone: type === 'clinic' ? d.ph : (d.mode === 'phone' ? d.c : ''), city: type === 'pro' ? d.city : String(d.addr || '').split(',')[0], roles: type === 'pro' ? ['client', 'pro'] : ['clinic'], st: {}, reason: {}, trial: {}, valid: {}, app: {}, team: [], orders: [], addr: type === 'clinic' ? d.addr : '', consent: {pd: 1, stella: 0, mail: d.mail ? 1 : 0}};
      D.S.acct = id;
    }
    if (!acct.roles.includes(type)) acct.roles.push(type);
    if (type === 'pro') { acct.spec = d.spec; if (F.become) { acct.name = d.n || acct.name; acct.city = d.city || acct.city; } }
    if (type === 'clinic') { acct.org = {name: d.org, inn: d.inn, addr: d.addr, ogrn: d.ogrn, okved: d.okved, cat: d.cat, site: d.site || ''}; acct.person = d.n || acct.person; acct.phone = acct.phone || d.ph; acct.team = acct.team || []; if (!acct.addr) acct.addr = d.addr; }
    const app = type === 'pro' ? proApp(d) : clApp(d), ev = M.evaluate(app);
    if (ev.zone === 'none') { acct.st.pro = 'none'; acct.app.pro = null; }
    else D.applyEval(acct, type, app, ev, {name: type === 'pro' ? acct.name : d.org, city: type === 'pro' ? acct.city : String(d.addr || '').split(',')[0]});
    F.res = {ev}; D.render();
  };

  document.addEventListener('input', e => {
    const f = e.target.closest('[data-f]'); if (!f || !D.S.flow) return; const F = D.S.flow, d = F.d, k = f.dataset.f;
    d[k] = f.type === 'checkbox' ? f.checked : f.value;
    if (F.type === 'clinic' && k === 'inn') {
      const before = d.regFor; syncReg(d);
      if (d.regFor !== before || (M.innOk(d.inn || '') && !d.reg)) { rerender(); return; }
      const h = D.$('#innhint'); if (h) { const v = d.inn || ''; h.className = 'small ' + (!v ? 'mut' : M.innOk(v) ? 'okt' : 'badt'); h.textContent = !v ? 'Введите ИНН или выберите тестовый ниже' : M.innOk(v) ? '' : (v.length >= 10 ? 'Контрольная сумма ИНН не сходится — проверьте цифры' : 'Введите 10 или 12 цифр'); }
    }
    const nx = D.$('[data-act="next"]'); if (nx) nx.disabled = !canNext(F);
    const sc = D.$('[data-act="sendcode"]'); if (sc) sc.disabled = (d.c || '').length <= 4;
  });
  document.addEventListener('change', e => { const f = e.target.closest('select[data-f]'); if (f && D.S.flow) D.S.flow.d[f.dataset.f] = f.value; });

  /* ---------- «навигатор статуса»: ровно одно следующее действие ---------- */
  D.next = role => {
    const A = D.A(), st = D.st(role), r = A.reason[role] || {}, nm = role === 'pro' ? 'профессиональных' : 'оптовых';
    if (role === 'client') return {h: 'Повторить любимое', p: 'Ваш последний заказ № 2041 — сыворотка и эмульсия. Повторю его в один шаг.', btn: 'Повторить заказ № 2041', act: 'repeat1', id: 'p1:1,p3:1'};
    if (st === 'none') return {h: 'Добавьте один файл', p: 'Пока действуют розничные цены. Достаточно одного диплома или сертификата — и ' + nm + ' цены откроются ' + M.TERMS.slaText + '.', btn: 'Добавить документ', href: '#/status/' + role};
    if (st === 'review') return {h: A.trial[role] ? 'Пробный доступ открыт' : 'Ничего делать не нужно', p: A.trial[role] ? 'Профессиональные цены уже доступны на ' + M.TERMS.trialDays + ' дней. Менеджер подтвердит статус ' + M.TERMS.slaText + '.' : 'Менеджер смотрит заявку и ответит ' + M.TERMS.slaText + '. До решения действуют розничные цены.', btn: 'Статус заявки', href: '#/status/' + role};
    if (st === 'info') return r.kind === 'refuse' ? {h: 'Подайте заявку повторно', p: (r.text || 'Не удалось подтвердить данные.') + ' Это займёт один шаг.', btn: 'Подать повторно', act: 'resub'} : {h: 'Ответьте на один вопрос', p: (r.text || 'Менеджеру нужно уточнение.') + ' Заявку заново подавать не нужно.', btn: 'Ответить на вопрос', href: '#/status/' + role};
    return {h: 'Всё в порядке', p: 'Профессиональные условия открыты. Следующий шаг — повторный заказ из истории в один клик.', btn: 'Открыть заказы', href: '#/cab/' + role + '/orders'};
  };
  D.navCard = role => { const n = D.next(role); return `<div class="card pad nav-st"><span class="badge navy">${ic('star')}Stella · следующий шаг</span><h3>${n.h}</h3><p class="mut small">${n.p}</p>${n.href ? `<a class="btn sm" href="${n.href}">${n.btn}</a>` : `<button class="btn sm" data-act="${n.act}" ${n.id ? `data-id="${n.id}"` : ''}>${n.btn}</button>`}<p class="tiny mut">Stella объясняет, что дальше и почему. Решения по заявке принимает менеджер.</p></div>`; };

  /* ---------- статус проверки ---------- */
  const TXT = {
    none: {h: 'Пока розничные цены', p: 'Профессиональные цены откроются, когда вы добавите один файл. Заявка не потеряется.', mail: ['Добавьте документ', 'Чтобы открыть профессиональные цены, загрузите диплом или сертификат — достаточно одного файла.']},
    review: {h: 'Заявка на проверке', p: 'Менеджер ответит ' + M.TERMS.slaText + '. До решения вы видите розничные цены.', mail: ['Заявка принята', 'Мы получили вашу заявку. Ответ придёт в этом письме и в личном кабинете — ' + M.TERMS.slaText + '.']},
    clarify: {h: 'Нужно уточнить', p: 'Менеджеру нужен один ответ — заявку заново подавать не нужно.', mail: ['Нужно уточнить одну деталь', 'Ответьте на вопрос в кабинете — остальные данные уже приняты.']},
    refuse: {h: 'Пока без профессиональных цен', p: 'Подтвердить статус не удалось. Розничные цены действуют, повторная подача займёт один шаг.', mail: ['Пока без профессиональных цен', 'Мы не смогли подтвердить данные по заявке. Причина указана в кабинете. Исправить и подать повторно можно в один шаг.']},
    approved: {h: 'Статус подтверждён', p: 'Профессиональные условия открыты. Раз в год — один клик «Подтвердить, что всё без изменений».', mail: ['Статус подтверждён', 'Профессиональные цены и спецпредложения доступны в кабинете. Раз в год достаточно одного клика, чтобы подтвердить, что ничего не изменилось.']}
  };
  V.status = a => {
    const who = a[0] === 'clinic' ? 'clinic' : 'pro'; D.S.who = who; D.ensureRole(who);
    const A = D.A(), st = D.st(who), r = A.reason[who] || {}, key = st === 'info' ? (r.kind === 'refuse' ? 'refuse' : 'clarify') : st, tx = TXT[key], T = TYPES[who], rec = D.APPS.find(x => x.id === A.app[who]);
    const zone = rec ? rec.zone : st === 'approved' ? 'green' : 'none', docs = rec && rec.docs && rec.docs.length ? rec.docs : [];
    const steps = [['Заявка отправлена', st === 'none' ? 0 : 1], ['Автопроверка: ' + (who === 'clinic' ? 'ИНН и ЕГРЮЛ' : 'база обучения и файл'), st === 'none' ? 0 : 1], ['Светофор: ' + (zone === 'none' ? 'ожидает файла' : M.ZONES[zone].t.toLowerCase() + ' зона'), st === 'none' ? 0 : 1], ['Решение менеджера' + (zone === 'green' ? ' · не требуется' : ''), st === 'approved' || st === 'info' && key === 'refuse' ? 1 : st === 'review' ? 0.5 : st === 'info' ? 0.5 : 0]];
    const action = st === 'none' ? `<div class="stat-act"><h4>Добавить один файл</h4>${who === 'pro' ? attach(FILEQ.pro, {file: A._f || ''}, 'file', 'Диплом или сертификат', 'PDF или фото — один файл') : '<p class="mut small">Клиникам файл нужен только при медицинской деятельности (лицензия).</p>'}${who === 'pro' ? `<button class="btn" data-act="senddoc" ${A._f ? '' : 'disabled'}>Отправить на проверку</button>` : '<a class="btn" href="#/signup/clinic">Подать заявку</a>'}</div>`
      : st === 'info' && key === 'clarify' ? `<div class="stat-act q"><h4>Вопрос менеджера</h4><p>${esc(r.text || 'Нужно уточнить данные.')}</p><textarea id="ans" rows="2" placeholder="Ваш ответ (по желанию)"></textarea><button class="btn" data-act="clarify">Отправить ответ (демо)</button></div>`
      : st === 'info' ? `<div class="stat-act q"><h4>Причина</h4><p>${esc(r.text || '')}</p><button class="btn" data-act="resub">Исправить и подать повторно — 1 шаг</button></div>`
      : st === 'approved' ? `<div class="stat-act"><h4>Ежегодное подтверждение</h4><p class="mut small">Действует до <b>${A.valid[who] || D.date(300, true)}</b>. Раз в год — один клик, повторная загрузка нужна только при смене статуса.</p><button class="btn gold" data-act="reconfirm">Подтвердить, что всё без изменений</button></div>`
      : `<div class="stat-act"><h4>Что делать</h4><p class="mut small">Ничего: менеджер ответит ${M.TERMS.slaText}. Мы напишем, как только статус изменится.</p></div>`;
    return `<section class="wrap sec"><header class="sec-h"><span class="eyebrow">Проверка статуса · ${T.t}</span><h2>${tx.h}</h2><p class="mut">${tx.p}${r.text && st === 'info' && key === 'clarify' ? '' : ''}</p></header>
    <div class="demo-sw"><span>Демо: переключить статус заявки</span>${[['review', 'На проверке'], ['info', 'Нужно уточнить'], ['refuse', 'Пока без проф. цен'], ['approved', 'Одобрено'], ['none', 'Не подано']].map(([s, l]) => `<button class="chip${key === s || (s === 'info' && key === 'clarify') ? ' on' : ''}" data-act="setst" data-id="${who}:${s}">${l}</button>`).join('')}</div>
    <div class="status-grid">
      <div class="card pad"><ol class="tl">${steps.map(([t, v], i) => `<li class="${v === 1 ? 'done' : v ? 'cur' : ''}"><i>${v === 1 ? ic('check') : i + 1}</i><div><b>${t}</b><span class="small mut">${v === 1 ? 'выполнено' : v ? 'в работе' : 'ожидает'}</span></div></li>`).join('')}</ol>
        <h4>Документы <small class="mut">· не больше одного</small></h4>${docs.length ? `<ul class="docs">${docs.map(x => `<li>${ic('file')}<span>${x.t}</span><span class="badge ${x.k === 'ok' ? 'ok' : x.k === 'unreadable' ? 'bad' : 'warn'}">${x.k === 'ok' ? 'читается' : x.k === 'unreadable' ? 'не читается' : 'ФИО не совпало'}</span></li>`).join('')}</ul>` : '<ul class="docs"><li>' + ic('check') + '<span>Документ не потребовался — подтверждено без файла</span><span class="badge ok">ок</span></li></ul>'}
        <p class="small mut">${ic('lock')}Файл удаляется через ${M.TERMS.retentionDays} дней после решения; остаётся отметка «проверено, дата, кем».</p>
        ${action}
        <div class="flow-nav"><span></span><span class="row-btns">${st === 'approved' ? `<a class="btn gold" href="#/cab/${who}/home">Открыть кабинет</a>` : ''}<a class="btn ghost" href="#/cab/${who}/notes">Уведомления</a></span></div></div>
      <aside class="mail"><div class="mail-h"><i></i><i></i><i></i><span>Так выглядит уведомление</span></div><div class="mail-b"><b>${tx.mail[0]}</b><p>${tx.mail[1]}</p><p class="tiny mut">Письмо и сообщение в кабинете · данные обработаны по 152-ФЗ</p></div>
        <div class="mail-n"><b>Что видит пользователь</b><p>${st === 'approved' || (st === 'review' && A.trial[who]) ? 'Профессиональные цены и условия' + (A.trial[who] && st === 'review' ? ' (пробный доступ ' + M.TERMS.trialDays + ' дней).' : '.') : 'Розничные цены — они видны всегда. В рабочей версии профессиональный прайс не попадает в код страницы до одобрения.'}</p></div></aside>
    </div></section>`;
  };
  D.acts.setst = t => {
    const [w, s] = t.dataset.id.split(':'), A = D.A();
    if (s === 'refuse') { A.st[w] = 'info'; A.reason[w] = {kind: 'refuse', text: w === 'clinic' ? 'ИНН не найден в ЕГРЮЛ.' : 'Не удалось подтвердить квалификацию по файлу.'}; A.trial[w] = false; }
    else if (s === 'info') { A.st[w] = 'info'; A.reason[w] = {kind: 'clarify', text: w === 'clinic' ? 'Лицензия не читается. Загрузите, пожалуйста, скан лучшего качества.' : 'ФИО в документе отличается от профиля. Подтвердите, что документ ваш, или загрузите другой.'}; A.trial[w] = false; }
    else { A.st[w] = s; A.reason[w] = null; if (s !== 'review') A.trial[w] = false; if (s === 'approved' && !A.valid[w]) A.valid[w] = D.date(365, true); }
    D.render();
  };
  D.acts.clarify = () => {
    const w = D.S.who === 'clinic' ? 'clinic' : 'pro', A = D.A(), rec = D.APPS.find(x => x.id === A.app[w]);
    A.st[w] = 'review'; A.reason[w] = null;
    if (rec) { rec.status = 'review'; rec.question = ''; rec.decided = false; rec.history.push({t: D.date(0) + ', ' + D.time(), by: A.name, x: 'Ответил на вопрос менеджера (заявка не подавалась заново)'}); }
    D.S.notes += 1; D.toast('Ответ отправлен — менеджер посмотрит ' + M.TERMS.slaText); D.render();
  };
  D.acts.senddoc = () => {
    const A = D.A(), f = A._f || 'ok'; const app = {type: 'pro', proof: 'file', contact: A.contact, file: f}, ev = M.evaluate(app);
    D.applyEval(A, 'pro', app, ev, {name: A.name, city: A.city}); A._f = ''; D.toast(ev.trial ? 'Пробный доступ открыт на ' + M.TERMS.trialDays + ' дней' : 'Файл принят — менеджер ответит ' + M.TERMS.slaText); D.render();
  };
  D.acts.reconfirm = () => { const A = D.A(), w = D.S.who === 'clinic' ? 'clinic' : 'pro'; A.valid[w] = D.date(365, true); D.toast('Спасибо! Подтверждено до ' + A.valid[w] + ' — без загрузки документов', 'ok'); D.render(); };
  D.acts.resub = () => {
    const w = D.S.who === 'clinic' ? 'clinic' : 'pro', A = D.A();
    if (w === 'clinic') { const o = A.org || {}, F = D.S.flow = newFlow('clinic', true); F.retry = true; F.d.inn = ''; F.d.org = o.name; F.d.addr = o.addr; F.d.cat = o.cat || 'med'; F.d.license = null; D.go('#/signup/clinic'); }
    else { A._f = ''; A.st.pro = 'none'; A.reason.pro = null; D.go('#/status/pro'); }
  };
})();
