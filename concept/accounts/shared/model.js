/* ASTREYA · концепция «Экосистема клиентов» — модель данных демонстрации и экономики.
   Работает в браузере (window.ACM) и в Node (module.exports). ВСЕ ЧИСЛА УСЛОВНЫЕ: фактических данных Астреи у автора концепции нет,
   каждое допущение выведено в презентации и в docs/04-ECONOMICS-ROADMAP.md и должно быть заменено цифрами компании. Экономика считается в относительных единицах — без прогнозов в рублях (см. блок «экономическая модель»). */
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

  /* ---------- три модели цен (демонстрация) ---------- */
  /* действующая модель сайта: цен нет, скидка за объём — 5 / 10 / 15 % от 50 / 150 / 300 тыс. ₽ (страница «Партнёрам», data/site.json → discounts), точные условия подтверждает менеджер */
  const CURRENT_TIERS = [{from: 50000, pct: 5}, {from: 150000, pct: 10}, {from: 300000, pct: 15}];
  const MODELS = {
    A: {name: 'Модель A · «Три прайса»', note: 'Фиксированные уровни: профессиональный и оптовый прайс — постоянные отступы от розницы. Проще всего объяснить и обслуживать.',
        pro: 0.22, clinic: 0.30, tiers: [], stack: 'Скидки по объёму не применяются — цена зависит только от статуса.', min: {client: 0, pro: 0, clinic: 30000}},
    B: {name: 'Модель B · «Статус + объём»', note: 'Сохраняет действующие пороги сайта (50 / 150 / 300 тыс. ₽ → 5 / 10 / 15 %) и добавляет уровень статуса. Ближе всего к текущей модели.',
        pro: 0.15, clinic: 0.20, tiers: [{from: 50000, pct: 5}, {from: 150000, pct: 10}, {from: 300000, pct: 15}],
        stack: 'Не суммируются: применяется БОЛЬШАЯ из скидок «статус» и «объём»? — нет: статус + объём складываются, но итог не ниже порога маржи (−38 % от розницы).', floor: 0.38, min: {client: 0, pro: 15000, clinic: 50000}},
    C: {name: 'Модель C · «Договорная»', note: 'Профессиональный уровень — по ступеням клуба («Практик → Эксперт → Партнёр»), клиники — индивидуальные условия по договору от годового оборота.',
        pro: 0.18, clinic: 0.28, tiers: [{from: 100000, pct: 3}, {from: 250000, pct: 6}], club: [{name: 'Практик', from: 0, extra: 0}, {name: 'Эксперт', from: 150000, extra: 0.03}, {name: 'Партнёр', from: 400000, extra: 0.06}],
        stack: 'Клубная ступень и объём складываются в пределах потолка −40 % от розницы; договорные условия клиник — отдельно, вручную менеджером.', floor: 0.40, min: {client: 0, pro: 10000, clinic: 80000}}
  };
  MODELS.B.stack = 'Статус и объём складываются, но суммарная скидка к рознице не выше −38 % (порог маржи); акции и промокоды не суммируются со ступенями.';

  /* цена позиции для категории (demo) */
  const price = (p, who, status) => {
    if (who === 'pro' && status === 'approved') return p.pro;
    if (who === 'clinic' && status === 'approved') return p.clinic;
    return p.retail;
  };
  /* расчёт заказа по модели: сумма по розничным ценам → цена статуса → скидка за объём (по сумме после статуса) */
  const calcOrder = (lines, who, status, mk) => {
    const m = MODELS[mk]; let retail = 0; lines.forEach(l => { retail += l.p.retail * l.q; });
    const eligible = (who === 'pro' || who === 'clinic') && status === 'approved';
    const statusPct = eligible ? m[who] : 0;
    let sum = retail * (1 - statusPct), volPct = 0;
    if (eligible) { (m.tiers || []).forEach(t => { if (sum >= t.from) volPct = t.pct / 100; }); }
    let total = sum * (1 - volPct);
    const floor = m.floor ? retail * (1 - m.floor) : 0;
    const capped = eligible && floor && total < floor; if (capped) total = floor;
    const min = m.min[who] || 0;
    return {retail, total: Math.round(total), save: Math.round(retail - total), statusPct, volPct, capped, min, belowMin: eligible && retail > 0 && total < min, eligible};
  };

  /* ---------- экономическая модель (УСЛОВНАЯ, БЕЗ СУММ В РУБЛЯХ) ----------
     Денежные величины заданы не в рублях, а в «заказах»: 1 ед. = средний заказ косметолога в базовом сценарии. Так модель считает отношения (окупаемость, возврат вложений, чувствительность),
     но не содержит прогнозов выручки, затрат и прибыли в рублях. Результаты показываются индексом: стоимость разработки рекомендуемого пакета в базовом сценарии (D0) = 100.
     Чтобы получить рубли, нужно умножить на фактический средний заказ — этого шага в концепции нет сознательно. */
  const SC = {
    cons: {name: 'Консервативный',
      pro: {acc: [35, 70, 105], active: .30, orders: 3, aov: 0.8, incr: .25, margin: .33, cut: .08, ret: .02},
      clinic: {acc: [5, 10, 15], active: .55, orders: 4, aov: 2.75, incr: .30, margin: .29, cut: .10, ret: .03},
      client: {acc: [250, 550, 850], active: .12, orders: 2, aov: 0.1375, incr: .55, margin: .45, cut: 0, ret: .01},
      minSaved: 20, devFull: 225, devRec: 150, runFull: 55, runRec: 40},
    base: {name: 'Базовый',
      pro: {acc: [120, 260, 420], active: .40, orders: 4, aov: 1, incr: .40, margin: .35, cut: .08, ret: .06},
      clinic: {acc: [12, 26, 40], active: .60, orders: 6, aov: 4, incr: .38, margin: .30, cut: .10, ret: .08},
      client: {acc: [700, 1500, 2400], active: .15, orders: 2.5, aov: 0.1625, incr: .50, margin: .45, cut: 0, ret: .03},
      minSaved: 30, devFull: 200, devRec: 137.5, runFull: 50, runRec: 37.5},
    opt: {name: 'Оптимистичный',
      pro: {acc: [160, 360, 600], active: .45, orders: 4.5, aov: 1.1, incr: .48, margin: .36, cut: .07, ret: .10},
      clinic: {acc: [16, 36, 60], active: .65, orders: 6.5, aov: 4.5, incr: .45, margin: .31, cut: .09, ret: .12},
      client: {acc: [1000, 2200, 3600], active: .17, orders: 3, aov: 0.175, incr: .45, margin: .46, cut: 0, ret: .05},
      minSaved: 40, devFull: 187.5, devRec: 125, runFull: 47.5, runRec: 35}
  };
  const HOURLY = 0.0225;       // стоимость часа менеджера в тех же единицах (доля среднего заказа косметолога); заменить фактом
  const D0 = () => SC.base.devRec;           // точка отсчёта индекса: разработка рекомендуемого пакета в базовом сценарии = 100
  const idx = v => v / D0() * 100;

  const seg = (s, y) => {
    const prev = y ? s.acc[y - 1] : 0, avg = (prev + s.acc[y]) / 2, act = avg * s.active, orders = act * s.orders, rev = orders * s.aov;
    const revNew = rev * s.incr, revCann = rev - revNew;
    const gpRet = revCann * s.ret * (s.margin + s.cut);       // удержание «своих» клиентов (LTV): сохранённая выручка по прежней марже
    return {avg, act, orders, rev, revNew, revCann, gpNew: revNew * s.margin, gpLoss: revCann * s.cut, gpRet, gp: revNew * s.margin - revCann * s.cut + gpRet};
  };
  /* package: 'full' (три категории) или 'rec' (рекомендуемый: профи + клиники, «клиент» — лёгкий вход без личного прайса) */
  const econ = (key, pack) => {
    const s = SC[key], keys = pack === 'rec' ? ['pro', 'clinic'] : ['pro', 'clinic', 'client'];
    const dev = pack === 'rec' ? s.devRec : s.devFull, run = pack === 'rec' ? s.runRec : s.runFull, years = [];
    let cum = -dev, payback = null;
    for (let y = 0; y < 3; y++) {
      let rev = 0, revNew = 0, gp = 0, orders = 0; const bySeg = {};
      keys.forEach(k => { const r = seg(s[k], y); bySeg[k] = r; rev += r.rev; revNew += r.revNew; gp += r.gp; orders += (k === 'client' ? 0 : r.orders); });
      const eff = orders * (s.minSaved / 60) * HOURLY;      // экономия времени менеджеров
      const costs = run * (y === 0 ? 1.15 : y === 1 ? 1.0 : 1.05);       // в первый год нагрузка выше (ручная проверка)
      const net = gp + eff - costs; const prevCum = cum; cum += net;
      if (payback === null && cum >= 0) payback = y + (-prevCum) / net;          // в долях года
      years.push({y: y + 1, rev, revNew, gp, eff, costs, net, cum, bySeg});
    }
    const n3 = years[2].net; if (payback === null && n3 > 0) payback = 3 + (-cum) / n3;       // дальше года 3 — по уровню третьего года (оценка)
    return {key, name: s.name, pack, dev, run, years, payback, ret3: (years[2].cum + dev) / dev * 100};
  };
  /* то же, но в индексе (разработка базового рекомендуемого пакета = 100): рублей нет */
  const econIdx = (key, pack) => { const e = econ(key, pack); return {key, name: e.name, pack, payback: e.payback, ret3: e.ret3, dev: idx(e.dev), run: idx(e.run), years: e.years.map(y => ({y: y.y, net: idx(y.net), cum: idx(y.cum)}))}; };
  /* вердикт по окупаемости — словами */
  const verdict = e => !e.payback ? 'не окупается' : e.payback <= 2.5 ? 'окупается быстро' : e.payback <= 4 ? 'окупается за горизонт планирования' : 'окупается поздно';

  /* чувствительность базового сценария (проценты и кратности, без сумм) */
  const bisect = (set, lo, hi, pack) => { const bak = JSON.parse(JSON.stringify(SC.base)); const f = () => econ('base', pack).years[2].cum; let r; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; set(m, bak); if (f() < 0) lo = m; else hi = m; } r = hi; Object.keys(bak).forEach(k => { SC.base[k] = JSON.parse(JSON.stringify(bak[k])); }); return r; };
  const breakEvenIncr = pack => bisect((x) => { ['pro', 'clinic', 'client'].forEach(k => { SC.base[k].incr = x; }); }, 0, 1, pack);
  const breakEvenActive = pack => bisect((k, bak) => { ['pro', 'clinic', 'client'].forEach(q => { SC.base[q].active = bak[q].active * k; }); }, .2, 6, pack);
  const withBase = (mut, pack) => { const bak = JSON.parse(JSON.stringify(SC.base)); mut(SC.base); const e = econ('base', pack); Object.keys(bak).forEach(k => { SC.base[k] = JSON.parse(JSON.stringify(bak[k])); }); return {...e, ci: idx(e.years[2].cum)}; };
  /* «торнадо»: как меняется накопленный итог за 3 года (индекс), если одно допущение хуже / лучше на 20 % (остальное — как в базовом); для затрат «хуже» — это рост */
  const tornado = pack => {
    const base = idx(econ('base', pack).years[2].cum), mulAll = (f, k) => ['pro', 'clinic', 'client'].forEach(q => { SC.base[q][f] *= k; });
    const rows = [
      ['Доля «нового» оборота', k => mulAll('incr', k), 0], ['Маржа при профессиональном прайсе', k => mulAll('margin', k), 0], ['Число активных профессионалов', k => mulAll('active', k), 0],
      ['Частота заказов', k => mulAll('orders', k), 0], ['Размер заказа', k => mulAll('aov', k), 0], ['Стоимость разработки', k => { SC.base.devRec *= k; SC.base.devFull *= k; }, 1],
      ['Затраты на содержание', k => { SC.base.runRec *= k; SC.base.runFull *= k; }, 1], ['Снижение цены «для своих»', k => { ['pro', 'clinic'].forEach(q => { SC.base[q].cut *= k; }); }, 1]];
    return {base, rows: rows.map(([name, fn, cost]) => ({name, minus: withBase(() => fn(cost ? 1.2 : 0.8), pack).ci - base, plus: withBase(() => fn(cost ? 0.8 : 1.2), pack).ci - base}))};
  };

  const nowTotal = (retail) => { let pct = 0; CURRENT_TIERS.forEach(t => { if (retail >= t.from) pct = t.pct; }); return {total: Math.round(retail * (1 - pct / 100)), pct}; };
  const api = {CURRENT_TIERS, nowTotal, PRODUCTS, CATS, MODELS, price, calcOrder, SC, econ, econIdx, idx, verdict, HOURLY, breakEvenIncr, breakEvenActive, withBase, tornado};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ACM = api;
})(typeof window !== 'undefined' ? window : globalThis);
