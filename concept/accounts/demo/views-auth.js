/* Демонстрация: шлюз выбора категории, вход, три сценария регистрации, экран проверки статуса. Только тестовые данные. */
(function () {
  'use strict';
  const D = window.D, {M, $, $$, esc, ic, rub} = D, V = D.V;

  const TYPES = {
    client: {t: 'Клиент', sub: 'Личный уход и повторные покупки', img: 'house/room-finder.webp', pos: '40% 60%',
      pts: ['Регистрация по e-mail или телефону за минуту', 'История заказов и «повторить в 1 клик»', 'Избранное и персональные подсказки Стеллы', 'Личные акции и бонусы'], price: 'Розничные цены', who: 'для личного использования'},
    pro: {t: 'Косметолог', sub: 'Профессиональные условия для специалиста', img: 'house/room-expertise.webp', pos: '55% 60%',
      pts: ['Профессиональный прайс после подтверждения статуса', 'Профессиональные объёмы и спецпредложения', 'Библиотека протоколов, обучение и события', 'Подбор сочетаний продуктов'], price: 'Профессиональный прайс', who: 'диплом или документы о квалификации'},
    clinic: {t: 'Клиника', sub: 'Закупки организации: прайс, договор, менеджер', img: 'house/room-academy.webp', pos: '50% 62%',
      pts: ['Оптовый прайс и объёмные скидки', 'Персональный менеджер и коммерческие предложения', 'Повторные закупки по шаблонам', 'Индивидуальные условия по договору'], price: 'Оптовый прайс', who: 'проверка организации и документов'}
  };
  D.TYPES = TYPES;

  /* ---------- шлюз ---------- */
  V.home = () => `
  <section class="gate">
    <div class="gate-bg" aria-hidden="true"><img src="${D.img('utility/salon-wide.webp')}" alt=""></div>
    <div class="wrap gate-in">
      <span class="eyebrow">Аккаунт Астреи · концепция</span>
      <h1>Один вход — три разных&nbsp;кабинета</h1>
      <p class="lead">Покупатель, косметолог и клиника видят один и тот же каталог — но с разными условиями, документами, ценами и подсказками. Выберите, как вы работаете с Астреей.</p>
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
  const PERSONAS = {client: {n: 'Мария Л.', d: 'maria.test@example.com', i: 'Клиент с марта 2026 · 3 заказа'},
    pro: {n: 'Анна С.', d: 'anna.test@example.com', i: 'Косметолог · статус «Одобрено» (можно переключить в кабинете)'},
    clinic: {n: 'Клиника «Эталон» (тест)', d: 'purchase.test@example.com', i: 'Организация · договор · персональный менеджер'}};
  V.login = a => {
    const k = a[0] || 'client'; const p = PERSONAS[k];
    return `<section class="wrap narrow sec">
      <header class="sec-h"><span class="eyebrow">Вход</span><h2>Войти в аккаунт</h2><p class="mut">Демонстрация: пароли не проверяются. Выберите тестовый профиль.</p></header>
      <div class="tabs">${Object.keys(PERSONAS).map(x => `<a class="tab${x === k ? ' on' : ''}" href="#/login/${x}">${TYPES[x].t}</a>`).join('')}</div>
      <div class="card pad login">
        <label class="fld"><span>E-mail или телефон</span><input value="${p.d}" readonly></label>
        <label class="fld"><span>Пароль</span><input type="password" value="демонстрация" readonly></label>
        <p class="small mut">${ic('lock')}В рабочей версии: пароль или код из SMS/почты, второй фактор — для специалистов и организаций.</p>
        <div class="who-line"><span class="avatar">${p.n[0]}</span><div><b>${p.n}</b><br><span class="small mut">${p.i}</span></div></div>
        <button class="btn" data-act="login" data-id="${k}">Войти как ${TYPES[k].t.toLowerCase()}</button>
        <p class="small mut">Нет аккаунта? <a href="#/signup/${k}">Создать ${TYPES[k].t.toLowerCase()}а</a></p></div></section>`;
  };
  D.acts.login = t => { D.S.who = t.dataset.id; D.go('#/cab/' + t.dataset.id + '/home'); };

  /* ---------- сценарии регистрации ---------- */
  const STEPS = {client: ['Контакт', 'Подтверждение', 'Предпочтения', 'Готово'], pro: ['Профиль', 'Документы', 'Согласия', 'Отправлено'], clinic: ['Организация', 'Контактное лицо', 'Документы', 'Проверка']};
  const PRO_DOCS = [['diploma', 'Диплом о профильном образовании', 'медицинское / косметологическое образование'], ['retrain', 'Диплом о профессиональной переподготовке', 'по косметологии, эстетике'], ['cert', 'Сертификат о повышении квалификации', 'не старше 3 лет'], ['practice', 'Подтверждение практики', 'справка с места работы, договор, ИП/самозанятость'], ['brand', 'Сертификат семинара Астреи или бренда', 'пройденное обучение']];
  const CL_CATS = {med: ['Медицинская организация', 'есть лицензия на медицинскую деятельность', 'Клиника · оптовый прайс'], beauty: ['Салон / студия красоты', 'без медицинской лицензии', 'Профессиональный уровень (прайс косметолога)'], edu: ['Учебный центр / сеть', 'обучение, франшиза, несколько точек', 'Индивидуальные условия (ручной расчёт)'], other: ['Магазин / реселлер / иное', 'перепродажа, онлайн-торговля', 'Только запрос индивидуального предложения']};
  const CL_DOCS = [['egrul', 'Выписка из ЕГРЮЛ / ЕГРИП', 'не старше 30 дней'], ['license', 'Лицензия на медицинскую деятельность', 'для медицинских организаций'], ['staff', 'Подтверждение квалификации специалиста', 'диплом сотрудника-косметолога'], ['contract', 'Устав / договор о сотрудничестве', 'для сетей и учебных центров'], ['proof', 'Сайт или страница организации', 'ссылка, фото вывески — по желанию']];
  const innOk = s => {
    if (!/^\d{10}$|^\d{12}$/.test(s)) return false; const d = s.split('').map(Number), c = (w, n) => w.reduce((a, x, i) => a + x * d[i], 0) % 11 % 10 === d[n];
    return d.length === 10 ? c([2, 4, 10, 3, 5, 9, 4, 6, 8], 9) : c([7, 2, 4, 10, 3, 5, 9, 4, 6, 8], 10) && c([3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8], 11);
  };
  const proVerdict = d => {
    const h = k => (d.docs || []).includes(k);
    if (h('diploma') || h('retrain')) return {lvl: 'ok', pct: 100, t: 'Достаточно для проверки', s: 'Диплом (образование или переподготовка) закрывает требование сам по себе. Остальные документы — по желанию.'};
    if (h('cert') && h('practice')) return {lvl: 'ok', pct: 90, t: 'Достаточно для проверки', s: 'Сертификат повышения квалификации вместе с подтверждением практики. Администратор вправе запросить уточнение.'};
    if (h('brand') && h('practice')) return {lvl: 'warn', pct: 60, t: 'Пробный доступ на 90 дней', s: 'Семинар бренда и практика дают пробный профессиональный доступ. Полный статус — после диплома или сертификата.'};
    return {lvl: 'bad', pct: Math.min(40, (d.docs || []).length * 20), t: 'Пока недостаточно', s: 'Нужен диплом или переподготовка — либо сертификат вместе с подтверждением практики.'};
  };
  const clVerdict = d => {
    const h = k => (d.docs || []).includes(k), c = d.cat || 'med';
    if (!h('egrul')) return {lvl: 'bad', pct: 10, t: 'Не хватает выписки из ЕГРЮЛ', s: 'Выписка — обязательный документ для любой организации.'};
    if (c === 'med') return h('license') ? {lvl: 'ok', pct: 100, t: 'Достаточно для проверки', s: 'Выписка и лицензия — основание для оптового прайса «Клиника».'} : {lvl: 'bad', pct: 55, t: 'Нужна лицензия', s: 'Для медицинской организации оптовый прайс открывается только при наличии лицензии.'};
    if (c === 'beauty') return h('staff') ? {lvl: 'ok', pct: 90, t: 'Достаточно для проверки', s: 'Профессиональный уровень для салона. Оптовый прайс «Клиника» — только при лицензии.'} : {lvl: 'warn', pct: 60, t: 'Желательно подтвердить специалиста', s: 'Без подтверждения квалификации сотрудника доступ ограничен запросом индивидуальных условий.'};
    if (c === 'edu') return h('contract') ? {lvl: 'ok', pct: 90, t: 'Достаточно для проверки', s: 'Условия обсуждаются менеджером индивидуально — автоматического прайса не будет.'} : {lvl: 'warn', pct: 60, t: 'Приложите устав или договор', s: 'Для сетей и учебных центров это ускорит согласование.'};
    return {lvl: 'warn', pct: 50, t: 'Автоматических цен не будет', s: 'Организация не получает оптовый прайс сама по себе — только индивидуальное предложение.'};
  };
  D.verdict = {pro: proVerdict, clinic: clVerdict};

  const stepper = (type, i) => `<ol class="stepper">${STEPS[type].map((s, n) => `<li class="${n < i ? 'done' : n === i ? 'cur' : ''}"><i>${n < i ? ic('check') : n + 1}</i><span>${s}</span></li>`).join('')}</ol>`;
  const fld = (k, label, ph, d, extra) => `<label class="fld"><span>${label}</span><input data-f="${k}" value="${esc(d[k] || '')}" placeholder="${ph || ''}" ${extra || ''}></label>`;
  const meter = v => `<div class="meter ${v.lvl}"><div class="meter-bar"><i style="width:${v.pct}%"></i></div><div class="meter-t"><b>${v.t}</b><span>${v.s}</span></div></div>`;
  const slots = (list, d, type) => `<div class="slots">${list.map(([k, t, s]) => { const on = (d.docs || []).includes(k); return `<button type="button" class="slot${on ? ' on' : ''}" data-act="doc" data-id="${k}"><span class="slot-i">${on ? ic('check') : ic('up')}</span><span class="slot-t"><b>${t}</b><small>${on ? k + '-demo.pdf · тестовый файл' : s}</small></span><span class="slot-b">${on ? 'Убрать' : 'Прикрепить (демо)'}</span></button>`; }).join('')}</div>
    <p class="small mut">${ic('lock')}Файлы шифруются, доступны только сотрудникам проверки, хранятся ограниченный срок и удаляются по вашему запросу. В демонстрации ничего не загружается.</p>`;

  V.signup = a => {
    const type = TYPES[a[0]] ? a[0] : 'client';
    if (!D.S.flow || D.S.flow.type !== type) D.S.flow = {type, step: 0, d: {mode: 'email', cat: 'med', docs: []}};
    const F = D.S.flow, d = F.d, i = F.step, T = TYPES[type];
    let body = '', nextLbl = 'Далее', can = true;
    if (type === 'client') {
      if (i === 0) body = `<h3>Как с вами связаться?</h3><div class="seg"><button class="${d.mode === 'email' ? 'on' : ''}" data-act="mode" data-id="email">E-mail</button><button class="${d.mode === 'phone' ? 'on' : ''}" data-act="mode" data-id="phone">Телефон</button></div>${d.mode === 'email' ? fld('c', 'E-mail', 'name@example.com', d) : fld('c', 'Телефон', '+7 ___ ___-__-__', d)}<p class="small mut">Мы отправим одноразовый код. Пароль можно задать позже.</p>`;
      if (i === 1) body = `<h3>Введите код подтверждения</h3><div class="code">${'000000'.split('').map(c => `<i>${c}</i>`).join('')}</div><p class="small mut">Демонстрация: код подставлен автоматически. В рабочей версии — SMS или письмо, повторная отправка через 60 секунд.</p>`;
      if (i === 2) body = `<h3>Что для вас важно?</h3><div class="chips">${['Увлажнение', 'Сияние', 'Чувствительная кожа', 'Защита от солнца', 'Возрастной уход', 'Проблемная кожа'].map(c => `<button type="button" class="chip${(d.ch || []).includes(c) ? ' on' : ''}" data-act="chip" data-id="${c}">${c}</button>`).join('')}</div>
        <label class="chk"><input type="checkbox" data-f="pd" ${d.pd ? 'checked' : ''}><span>Я даю согласие на обработку персональных данных (обязательно)</span></label>
        <label class="chk"><input type="checkbox" data-f="stella" ${d.stella ? 'checked' : ''}><span>Разрешить Стелле учитывать мои заказы и предпочтения в советах</span></label>
        <label class="chk"><input type="checkbox" data-f="mail" ${d.mail ? 'checked' : ''}><span>Получать персональные предложения (необязательно, не отмечено заранее)</span></label>`;
      if (i === 3) body = done(type, 'Аккаунт создан', 'Вы увидите розничные цены, историю заказов, избранное и персональные подсказки Стеллы. Профессиональные цены для частных клиентов не предусмотрены.', 'Открыть кабинет клиента', 'enter');
      can = i === 0 ? (d.c || '').length > 4 : i === 2 ? !!d.pd : true; nextLbl = i === 2 ? 'Создать аккаунт' : i === 1 ? 'Подтвердить' : i === 0 ? 'Получить код' : '';
    }
    if (type === 'pro') {
      if (i === 0) body = `<h3>Профиль специалиста</h3><div class="two">${fld('n', 'Имя и фамилия', 'Анна Соколова (тест)', d)}${fld('city', 'Город', 'Москва', d)}</div><div class="two">${fld('c', 'E-mail или телефон', 'anna.test@example.com', d)}<label class="fld"><span>Специализация</span><select data-f="spec"><option>Косметолог-эстетист</option><option>Врач-косметолог</option><option>Дерматолог</option><option>Мастер аппаратной косметологии</option></select></label></div><div class="two">${fld('exp', 'Стаж, лет', '5', d)}${fld('place', 'Место работы', 'Кабинет / клиника / салон', d)}</div>`;
      if (i === 1) { const v = proVerdict(d); body = `<h3>Подтверждение квалификации</h3><p class="mut">Не нужно загружать всё сразу — достаточно одного из сочетаний:</p><ul class="rule"><li><b>Диплом</b> о профильном образовании <i>или</i> о переподготовке</li><li><b>Сертификат</b> повышения квалификации <i>+</i> подтверждение практики</li><li><b>Семинар Астреи</b> <i>+</i> подтверждение практики → пробный доступ 90 дней</li></ul>${slots(PRO_DOCS, d)}${meter(v)}`; can = v.lvl !== 'bad'; }
      if (i === 2) body = `<h3>Согласия и проверка</h3><ul class="check-sum"><li>${ic('doc')}Документов: <b>${(d.docs || []).length}</b> · ${proVerdict(d).t}</li><li>${ic('clock')}Срок проверки: до 2 рабочих дней · результат придёт письмом и в кабинете</li><li>${ic('eye')}До решения вы видите розничные цены</li></ul>
        <label class="chk"><input type="checkbox" data-f="pd" ${d.pd ? 'checked' : ''}><span>Согласен на обработку персональных данных и документов для проверки статуса</span></label>
        <label class="chk"><input type="checkbox" data-f="true" ${d.true ? 'checked' : ''}><span>Подтверждаю, что сведения достоверны; профессиональные цены не передаю третьим лицам</span></label>`;
      if (i === 3) body = done(type, 'Заявка отправлена', 'Администратор проверит документы. До решения профессиональные цены закрыты — вы видите розничные. Статус можно отслеживать в кабинете.', 'Перейти к статусу заявки', 'status');
      if (i !== 1) can = i === 0 ? (d.n || '').length > 2 && (d.c || '').length > 4 : i === 2 ? !!(d.pd && d.true) : true; nextLbl = i === 2 ? 'Отправить на проверку' : 'Далее';
    }
    if (type === 'clinic') {
      if (i === 0) { body = `<h3>Данные организации</h3><div class="cats">${Object.entries(CL_CATS).map(([k, c]) => `<button type="button" class="cat${d.cat === k ? ' on' : ''}" data-act="cat" data-id="${k}"><b>${c[0]}</b><small>${c[1]}</small><em>${c[2]}</em></button>`).join('')}</div>
        <div class="two">${fld('org', 'Название организации', 'ООО «Эталон» (тест)', d)}${fld('inn', 'ИНН', '7701234560', d, 'inputmode="numeric" maxlength="12"')}</div>
        <p class="small ${d.inn ? (innOk(d.inn) ? 'okt' : 'badt') : 'mut'}" id="innhint">${d.inn ? (innOk(d.inn) ? 'Контрольная сумма ИНН корректна (демо-проверка)' : 'Контрольная сумма ИНН не сходится — проверьте цифры') : 'Для проверки введите тестовый ИНН 7701234560'}</p>
        <div class="two">${fld('ogrn', 'ОГРН', '1027700000000', d)}${fld('site', 'Сайт или страница организации', 'https://example.test', d)}</div>${fld('addr', 'Юридический адрес', 'Москва, ул. Тестовая, 1', d)}`; can = (d.org || '').length > 2 && innOk(d.inn || ''); }
      if (i === 1) { body = `<h3>Ответственный за закупки</h3><div class="two">${fld('n', 'Контактное лицо', 'Ирина Петрова (тест)', d)}${fld('role', 'Должность', 'Руководитель закупок', d)}</div><div class="two">${fld('c', 'E-mail', 'purchase.test@example.com', d)}${fld('ph', 'Телефон', '+7 ___ ___-__-__', d)}</div><label class="fld"><span>Ожидаемый объём закупок в месяц</span><select data-f="vol"><option>до 50 000 ₽</option><option>50–150 тыс. ₽</option><option>150–300 тыс. ₽</option><option>более 300 тыс. ₽</option></select></label>`; can = (d.n || '').length > 2 && (d.c || '').length > 4; }
      if (i === 2) { const v = clVerdict(d); body = `<h3>Документы организации</h3><p class="mut">Категория: <b>${CL_CATS[d.cat][0]}</b> → ${CL_CATS[d.cat][2]}. Организация не получает медицинские или профессиональные условия автоматически: статус подтверждает администратор.</p>${slots(CL_DOCS, d)}${meter(v)}`; can = v.lvl !== 'bad'; }
      if (i === 3) body = done(type, 'Заявка организации отправлена', 'Проверка занимает до 3 рабочих дней: сверка ИНН и ЕГРЮЛ, документов и категории. Затем менеджер свяжется для согласования условий закупки.', 'Перейти к статусу заявки', 'status');
      nextLbl = i === 2 ? 'Отправить на проверку' : 'Далее';
    }
    const last = i === 3;
    return `<section class="wrap narrow sec"><header class="sec-h"><span class="eyebrow">Регистрация · ${T.t}</span><h2>Создать аккаунт: ${T.t.toLowerCase()}</h2></header>
      <div class="tabs">${Object.keys(TYPES).map(x => `<a class="tab${x === type ? ' on' : ''}" href="#/signup/${x}" data-act="reset">${TYPES[x].t}</a>`).join('')}</div>
      <div class="card pad flow">${type === 'client' ? '' : '<p class="flow-note">' + ic('book') + 'Сейчас: форма «Стать партнёром» → знакомство с менеджером → условия → старт. Концепция добавляет подтверждение статуса и открывает условия сразу после проверки.</p>'}${stepper(type, i)}<div class="flow-body">${body}</div>
        ${last ? '' : `<div class="flow-nav">${i ? '<button class="btn ghost" data-act="back">Назад</button>' : '<span></span>'}<button class="btn" data-act="next" ${can ? '' : 'disabled'}>${nextLbl}</button></div>`}</div></section>`;
  };
  const done = (type, t, s, btn, what) => `<div class="done"><span class="done-i">${ic('check')}</span><h3>${t}</h3><p class="mut">${s}</p><button class="btn gold" data-act="${what}">${btn}</button></div>`;

  /* поведение формы */
  D.acts.reset = () => { D.S.flow = null; };
  D.acts.next = () => { const F = D.S.flow; if (F.type === 'pro' && F.step === 2 || F.type === 'clinic' && F.step === 2) { D.S.st[F.type] = 'review'; D.S.notes += 1; } F.step++; D.render(); };
  D.acts.back = () => { D.S.flow.step--; D.render(); };
  D.acts.mode = t => { D.S.flow.d.mode = t.dataset.id; D.render(); };
  D.acts.chip = t => { const d = D.S.flow.d; d.ch = d.ch || []; const i = d.ch.indexOf(t.dataset.id); if (i < 0) d.ch.push(t.dataset.id); else d.ch.splice(i, 1); t.classList.toggle('on', i < 0); };
  D.acts.cat = t => { D.S.flow.d.cat = t.dataset.id; D.render(); };
  D.acts.doc = t => { const d = D.S.flow.d, id = t.dataset.id, i = d.docs.indexOf(id); if (i < 0) d.docs.push(id); else d.docs.splice(i, 1); D.render(); };
  D.acts.enter = () => { D.S.who = 'client'; D.S.flow = null; D.go('#/cab/client/home'); };
  D.acts.status = () => { const t = D.S.flow.type; D.S.who = t; D.S.flow = null; D.go('#/status/' + t); };
  document.addEventListener('input', e => {
    const f = e.target.closest('[data-f]'); if (!f || !D.S.flow) return; const d = D.S.flow.d, k = f.dataset.f;
    d[k] = f.type === 'checkbox' ? f.checked : f.value;
    const nx = D.$('[data-act="next"]');
    if (nx && D.S.flow.type === 'clinic' && D.S.flow.step === 0) { const ok = (d.org || '').length > 2 && innOk(d.inn || ''); nx.disabled = !ok; const h = D.$('#innhint'); if (h && d.inn) { h.className = 'small ' + (innOk(d.inn) ? 'okt' : 'badt'); h.textContent = innOk(d.inn) ? 'Контрольная сумма ИНН корректна (демо-проверка)' : 'Контрольная сумма ИНН не сходится — проверьте цифры'; } }
    else if (nx) { const F = D.S.flow, i = F.step; let ok = true;
      if (F.type === 'client') ok = i === 0 ? (d.c || '').length > 4 : i === 2 ? !!d.pd : true;
      if (F.type === 'pro') ok = i === 0 ? (d.n || '').length > 2 && (d.c || '').length > 4 : i === 2 ? !!(d.pd && d.true) : true;
      if (F.type === 'clinic') ok = i === 1 ? (d.n || '').length > 2 && (d.c || '').length > 4 : true;
      nx.disabled = !ok; }
  });

  /* ---------- статус проверки ---------- */
  const STAT_TXT = {
    review: {h: 'Заявка на рассмотрении', p: 'Администратор проверяет документы. Обычно это занимает до 2 рабочих дней. До решения вы видите розничные цены.', mail: ['Заявка принята', 'Мы получили ваши документы и проверяем их. Результат придёт в этом письме и в личном кабинете. Профессиональные цены откроются после одобрения.']},
    info: {h: 'Требуется дополнительная информация', p: 'Администратор просит уточнение: скан сертификата нечитаем. Загрузите документ лучшего качества — заявка вернётся в очередь.', mail: ['Нужно уточнение по заявке', 'Сертификат на скане не читается. Загрузите, пожалуйста, документ повторно. Остальные файлы приняты.']},
    approved: {h: 'Статус подтверждён', p: 'Профессиональные условия открыты. Документы можно обновлять; напоминание придёт за 30 дней до окончания срока актуальности.', mail: ['Статус подтверждён', 'Поздравляем: профессиональный прайс и спецпредложения доступны в кабинете. Документы хранятся ограниченный срок, доступ — только у сотрудников проверки.']},
    rejected: {h: 'Заявка отклонена', p: 'Документов недостаточно для подтверждения статуса. Вы можете подать заявку повторно с дополнительными документами. До этого действуют розничные цены.', mail: ['Решение по заявке', 'Подтвердить статус по присланным документам не удалось. Причина: нет подтверждения профильного образования. Вы можете подать заявку повторно.']},
    none: {h: 'Заявка не подана', p: 'Подайте заявку, чтобы получить профессиональные условия.', mail: ['', '']}
  };
  V.status = a => {
    const who = a[0] === 'clinic' ? 'clinic' : 'pro', st = D.S.st[who], tx = STAT_TXT[st], T = TYPES[who]; D.S.who = who;
    const steps = [['Заявка отправлена', 1], ['Автопроверка: ' + (who === 'clinic' ? 'ИНН и ЕГРЮЛ' : 'формат и читаемость файлов'), 1], ['Проверка администратором', st === 'review' || st === 'info' ? 0.5 : 1], ['Решение', st === 'approved' || st === 'rejected' ? 1 : 0]];
    return `<section class="wrap sec"><header class="sec-h"><span class="eyebrow">Проверка статуса · ${T.t}</span><h2>${tx.h}</h2><p class="mut">${tx.p}</p></header>
    <div class="demo-sw"><span>Демо: переключить статус заявки</span>${['review', 'info', 'approved', 'rejected'].map(s => `<button class="chip${st === s ? ' on' : ''}" data-act="setst" data-id="${who}:${s}">${D.STATUS[s].t}</button>`).join('')}</div>
    <div class="status-grid">
      <div class="card pad"><ol class="tl">${steps.map(([t, v], i) => `<li class="${v === 1 ? 'done' : v ? 'cur' : ''}"><i>${v === 1 ? ic('check') : i + 1}</i><div><b>${t}</b><span class="small mut">${v === 1 ? 'выполнено' : v ? 'в работе' : 'ожидает'}</span></div></li>`).join('')}</ol>
        <h4>Документы</h4><ul class="docs">${(who === 'pro' ? PRO_DOCS.slice(0, 3) : CL_DOCS.slice(0, 3)).map(([k, t], i) => `<li>${ic('file')}<span>${t}</span><span class="badge ${st === 'info' && i === 2 ? 'info' : st === 'rejected' ? 'bad' : st === 'review' ? 'warn' : 'ok'}">${st === 'info' && i === 2 ? 'заменить' : st === 'rejected' ? 'не принят' : st === 'review' ? 'на проверке' : 'принят'}</span></li>`).join('')}</ul>
        <div class="flow-nav">${st === 'info' ? '<button class="btn" data-act="supp">Дополнить документы</button>' : st === 'rejected' ? '<button class="btn" data-act="resub">Подать заново</button>' : st === 'approved' ? `<a class="btn gold" href="#/cab/${who}/home">Открыть кабинет</a>` : '<span class="small mut">Мы напишем, как только статус изменится.</span>'}<a class="btn ghost" href="#/cab/${who}/notes">Уведомления</a></div></div>
      <aside class="mail"><div class="mail-h"><i></i><i></i><i></i><span>Так выглядит уведомление</span></div><div class="mail-b"><b>${tx.mail[0]}</b><p>${tx.mail[1]}</p><p class="tiny mut">Письмо и сообщение в кабинете · данные обработаны по 152-ФЗ</p></div>
        <div class="mail-n"><b>Что видит пользователь до решения</b><p>${st === 'approved' ? 'Профессиональные цены и условия.' : 'Только розничные цены. В рабочей версии профессиональный прайс не показывается и не попадает в код страницы.'}</p></div></aside>
    </div></section>`;
  };
  D.acts.setst = t => { const [w, s] = t.dataset.id.split(':'); D.S.st[w] = s; D.render(); };
  D.acts.supp = () => { D.S.st[D.S.who === 'clinic' ? 'clinic' : 'pro'] = 'review'; D.toast('Демонстрация: документ дополнен, заявка вернулась на рассмотрение'); D.render(); };
  D.acts.resub = () => { D.S.flow = null; D.go('#/signup/' + (D.S.who === 'clinic' ? 'clinic' : 'pro')); };
})();
