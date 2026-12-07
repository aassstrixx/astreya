/* ASTREYA · концепция «Экосистема клиентов» — модель данных демонстрации: тестовые товары, правила «светофора», демо-реестр ЕГРЮЛ.
   Работает в браузере (window.ACM) и в Node (module.exports). Все данные тестовые: фактических данных Астреи у автора концепции нет.
   ВСЕ ПРАВИЛА ОДОБРЕНИЯ — в одном месте: функция evaluate() и таблицы ниже. Экономики и расчётов здесь нет сознательно. */
(function (root) {
  'use strict';

  /* ---------- тестовые товары (названия обобщённые, цены ВЫМЫШЛЕННЫЕ; картинки — упаковки-рендеры сайта) ---------- */
  const PRODUCTS = [
    {id: 'p1', name: 'Сыворотка-концентрат «Сияние»', sub: '30 мл · все типы кожи', img: 'pack-dropper', cat: 'serum', retail: 5000, pro: 3900, clinic: 3500, tag: 'Хит'},
    {id: 'p2', name: 'Крем барьерный восстанавливающий', sub: '50 мл · чувствительная кожа', img: 'pack-jar', cat: 'cream', retail: 3800, pro: 2950, clinic: 2650},
    {id: 'p3', name: 'Эмульсия очищающая мягкая', sub: '200 мл · ежедневный уход', img: 'pack-bottle', cat: 'clean', retail: 2100, pro: 1650, clinic: 1480},
    {id: 'p4', name: 'Пилинг протокольный мягкий', sub: '30 мл · кабинетный', img: 'pack-tube', cat: 'peel', retail: 4600, pro: 3600, clinic: 3250, proOnly: true},
    {id: 'p5', name: 'Маска альгинатная профессиональная', sub: '1 кг · для кабинета', img: 'pack-box', cat: 'mask', retail: 6900, pro: 5200, clinic: 4600, proOnly: true},
    {id: 'p6', name: 'Флюид солнцезащитный SPF 50', sub: '50 мл · ежедневно', img: 'pack-pump', cat: 'sun', retail: 3200, pro: 2500, clinic: 2250},
    {id: 'p7', name: 'Ампулы концентрированные', sub: '10 × 2 мл · курс', img: 'pack-dropper-noir', cat: 'serum', retail: 7400, pro: 5700, clinic: 5100, tag: 'Новинка'},
    {id: 'p8', name: 'Аппарат домашнего ухода', sub: '1 шт · гарантия', img: 'pack-device', cat: 'device', retail: 21000, pro: 17500, clinic: 15800}
  ];
  const CATS = {serum: 'Сыворотки', cream: 'Кремы', clean: 'Очищение', peel: 'Пилинги', mask: 'Маски', sun: 'SPF', device: 'Аппараты'};

  /* ---------- уровни цен: образец (условные значения; фиксированный отступ от розницы, без ступеней и расчётов заказа) ---------- */
  const LEVELS = {pro: 0.15, clinic: 0.20};
  /* ценовой уровень по статусу: профессиональные и оптовые цены — только после одобрения или в пробном доступе */
  const price = (p, who, status) => ((who === 'pro' || who === 'clinic') && (status === 'approved' || status === 'trial')) ? Math.round(p.retail * (1 - LEVELS[who]) / 10) * 10 : p.retail;
  /* совместимость: site/proto.js читает M.MODELS.B.pro / .clinic. Удалить, когда proto.js перейдёт на LEVELS. */
  const MODELS = {B: {pro: LEVELS.pro, clinic: LEVELS.clinic}};

  /* ---------- условия процесса (одно место для сроков и порогов; тексты демо и презентации берут отсюда) ---------- */
  const TERMS = {slaDays: 1, slaText: 'до 1 рабочего дня', trialDays: 30, retentionDays: 30, revalidate: 'раз в год', docsMax: 1};

  /* ---------- светофор ---------- */
  const ZONES = {
    green: {t: 'Зелёная', c: 'ok', d: 'Одобрено автоматически — очередь не нужна'},
    yellow: {t: 'Жёлтая', c: 'warn', d: 'Есть сомнение — менеджер отвечает ' + TERMS.slaText},
    red: {t: 'Красная', c: 'bad', d: 'Организация не найдена или ликвидирована — вежливый отказ с причиной'}
  };

  /* ---------- проверка ИНН (контрольная сумма) и демо-реестр ЕГРЮЛ ---------- */
  const innOk = s => {
    if (!/^\d{10}$|^\d{12}$/.test(s)) return false;
    const d = s.split('').map(Number), c = (w, n) => w.reduce((a, x, i) => a + x * d[i], 0) % 11 % 10 === d[n];
    return d.length === 10 ? c([2, 4, 10, 3, 5, 9, 4, 6, 8], 9) : c([7, 2, 4, 10, 3, 5, 9, 4, 6, 8], 10) && c([3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8], 11);
  };
  /* демо-ИНН: каждый даёт свою зону. Любой другой корректный ИНН — «не найден в ЕГРЮЛ» (красная зона). */
  const REGISTRY = {
    '7701234560': {name: 'ООО «Эталон» (тест)', addr: 'Москва, ул. Тестовая, 1', ogrn: '1027700123456', okved: '86.22', okvedT: 'Специальная врачебная практика', active: true, zone: 'green'},
    '7707123458': {name: 'ООО «Лотос Студио» (тест)', addr: 'Санкт-Петербург, Тестовый пр., 12', ogrn: '1037800123457', okved: '96.02', okvedT: 'Услуги парикмахерских и салонов красоты', active: true, zone: 'green'},
    '7804123453': {name: 'ООО «Альфа Эстетик» (тест)', addr: 'Казань, ул. Образцовая, 5', ogrn: '1051600123458', okved: '82.99', okvedT: 'Прочие вспомогательные услуги для бизнеса', active: true, zone: 'yellow'},
    '7710098762': {name: 'ООО «Рассвет» (тест)', addr: 'Москва, ул. Примерная, 8', ogrn: '1067700123459', okved: '96.02', okvedT: 'Услуги парикмахерских и салонов красоты', active: false, zone: 'red'}
  };
  const lookupInn = inn => !innOk(inn || '') ? {state: 'bad'} : REGISTRY[inn] ? Object.assign({state: REGISTRY[inn].active ? 'active' : 'closed'}, REGISTRY[inn]) : {state: 'notfound'};

  /* тип организации: документы только там, где обязательны по закону (медицинская организация → один файл, лицензия) */
  const ORG_CATS = {
    med: {t: 'Медицинская организация', s: 'есть лицензия на медицинскую деятельность', level: 'Оптовый прайс «Клиника»', docs: ['Лицензия на медицинскую деятельность'], okved: ['86.']},
    beauty: {t: 'Салон / студия красоты', s: 'косметологические и парикмахерские услуги', level: 'Профессиональный прайс', docs: [], okved: ['96.0', '93.1']},
    edu: {t: 'Учебный центр / сеть', s: 'обучение, франшиза, несколько точек', level: 'Индивидуальные условия — менеджер позвонит', docs: [], okved: ['85.']},
    other: {t: 'Магазин / реселлер', s: 'перепродажа, онлайн-торговля', level: 'Индивидуальные условия — менеджер позвонит', docs: [], okved: ['47.']}
  };
  const catByOkved = ok => { const k = Object.keys(ORG_CATS).find(c => ORG_CATS[c].okved.some(x => String(ok).startsWith(x))); return k || null; };

  /* слушатели обучения Астреи (демо-база): найден по телефону или e-mail → документ не нужен */
  const LISTENERS = [
    {c: 'anna.test@example.com', n: 'Анна Соколова', course: 'Протокол мягких пилингов · 2025'},
    {c: '+79000000001', n: 'Анна Соколова', course: 'Протокол мягких пилингов · 2025'},
    {c: 'olga.test@example.com', n: 'Ольга М.', course: 'Барьерная косметология · 2026'}
  ];
  const normC = s => { s = String(s || '').trim().toLowerCase(); return /@/.test(s) ? s : s.replace(/[^\d]/g, '').replace(/^8/, '7').replace(/^(\d)/, '+$1'); };
  const findListener = c => LISTENERS.find(l => normC(l.c) === normC(c)) || null;

  /* ---------- единая функция оценки заявки ----------
     Вход:  {type:'pro',    proof:'astreya'|'file'|'none', contact, file:'ok'|'name'|'unreadable'}
            {type:'clinic', inn, cat, license:null|'ok'|'unreadable'}
     Выход: {zone, status:'none'|'review'|'info'|'approved', trial, refuse, auto, reasons:[{k:'ok'|'warn'|'bad', t}], question, result:{h, p}} */
  const evaluate = app => {
    const R = (k, t) => ({k, t}), out = {zone: 'yellow', status: 'review', trial: false, refuse: false, auto: false, reasons: [], question: '', result: {}};
    if (app.type === 'pro') {
      if (app.proof === 'astreya') {
        const l = findListener(app.contact);
        if (l) { out.reasons.push(R('ok', 'Слушатель найден в базе обучения: ' + l.course), R('ok', 'Документ не требуется')); return Object.assign(out, {zone: 'green', status: 'approved', auto: true, result: {h: 'Одобрено сразу', p: 'Нашли вас в базе обучения Астреи — документ не нужен. Профессиональные цены открыты.'}}); }
        out.reasons.push(R('warn', 'Слушатель по этому контакту не найден')); return Object.assign(out, {zone: 'yellow', status: 'none', result: {h: 'Не нашли в базе обучения', p: 'Выберите другой способ: загрузите один файл или добавьте документ позже.'}});
      }
      if (app.proof === 'file') {
        const f = app.file || 'ok';
        out.reasons.push(R(f === 'unreadable' ? 'bad' : 'ok', f === 'unreadable' ? 'Файл не читается' : 'Файл читается'), R(f === 'name' ? 'warn' : f === 'unreadable' ? 'warn' : 'ok', f === 'name' ? 'ФИО в документе не совпало с профилем' : f === 'unreadable' ? 'ФИО проверить не удалось' : 'ФИО совпало с профилем'));
        if (f === 'ok') { out.trial = true; out.reasons.push(R('ok', 'Пробный профессиональный доступ — ' + TERMS.trialDays + ' дней')); return Object.assign(out, {result: {h: 'Пробный доступ открыт', p: 'Профессиональные цены уже доступны на ' + TERMS.trialDays + ' дней. Менеджер подтвердит статус ' + TERMS.slaText + '.'}}); }
        out.question = f === 'name' ? 'ФИО в документе отличается от профиля. Подтвердите, что документ ваш, или загрузите другой.' : 'Файл не читается. Загрузите, пожалуйста, скан или фото лучшего качества.';
        return Object.assign(out, {result: {h: 'Заявка на проверке', p: 'Есть вопрос к файлу — менеджер ответит ' + TERMS.slaText + '. До решения действуют розничные цены.'}});
      }
      return Object.assign(out, {zone: 'none', status: 'none', result: {h: 'Аккаунт создан', p: 'Пока розничные цены. Добавьте диплом или сертификат в кабинете в любой момент — заявка не потеряется.'}});
    }
    /* клиника */
    const r = lookupInn(app.inn), cat = ORG_CATS[app.cat || 'med'], k = r.state;
    if (k === 'notfound' || k === 'closed') {
      out.reasons.push(R('bad', k === 'closed' ? 'Организация ликвидирована (ЕГРЮЛ)' : 'ИНН не найден в ЕГРЮЛ'));
      return Object.assign(out, {zone: 'red', status: 'info', refuse: true, auto: true, question: k === 'closed' ? 'Организация числится ликвидированной.' : 'ИНН не найден в реестре.', result: {h: 'Пока без профессиональных цен', p: (k === 'closed' ? 'По ЕГРЮЛ организация ликвидирована.' : 'Такого ИНН нет в ЕГРЮЛ.') + ' Пока действуют розничные цены. Исправьте данные — повторная подача займёт один шаг.'}});
    }
    out.reasons.push(R('ok', 'ИНН действующий, данные подтянуты из ЕГРЮЛ'));
    const byOk = catByOkved(r.okved), match = byOk === (app.cat || 'med');
    out.reasons.push(R(match ? 'ok' : 'warn', 'ОКВЭД ' + r.okved + (match ? ' подходит к типу «' + cat.t + '»' : ' неоднозначен для типа «' + cat.t + '»')));
    if (app.cat === 'med' || !app.cat) {
      if (app.license === 'ok') out.reasons.push(R('ok', 'Лицензия загружена и читается'));
      else out.reasons.push(R('warn', app.license === 'unreadable' ? 'Лицензия не читается' : 'Лицензия не загружена'));
      if (match && app.license === 'ok') return Object.assign(out, {zone: 'green', status: 'approved', auto: true, result: {h: 'Одобрено сразу', p: 'ИНН действующий, лицензия на месте — оптовые условия открыты. Менеджер свяжется по закупкам.'}});
      out.question = app.license === 'unreadable' ? 'Лицензия не читается. Загрузите скан лучшего качества.' : 'Уточните вид деятельности организации.';
    } else if (app.cat === 'beauty') {
      out.reasons.push(R('ok', 'Документы не требуются: ЕГРЮЛ подтянулся автоматически'));
      if (match) return Object.assign(out, {zone: 'green', status: 'approved', auto: true, result: {h: 'Одобрено сразу', p: 'Данные из ЕГРЮЛ подтверждены, документы не нужны. Профессиональный прайс открыт.'}});
      out.question = 'ОКВЭД ' + r.okved + ' не говорит о косметологической деятельности. Чем занимается организация?';
    } else {
      out.reasons.push(R('warn', 'Индивидуальные условия — менеджер позвонит'));
      out.question = 'Расскажите об ожидаемых закупках — менеджер позвонит для согласования условий.';
    }
    return Object.assign(out, {result: {h: 'Заявка на проверке', p: 'Менеджер ответит ' + TERMS.slaText + '. До решения действуют розничные цены. Одна заявка, повторно подавать ничего не нужно.'}});
  };

  const api = {PRODUCTS, CATS, LEVELS, MODELS, price, TERMS, ZONES, innOk, REGISTRY, lookupInn, ORG_CATS, catByOkved, LISTENERS, findListener, evaluate};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ACM = api;
})(typeof window !== 'undefined' ? window : globalThis);
