/* ASTREYA · концепция «Экосистема клиентов» — модель данных демонстрации и экономики.
   Работает в браузере (window.ACM) и в Node (module.exports). ВСЕ ЧИСЛА УСЛОВНЫЕ: фактических данных Астреи у автора концепции нет,
   каждое допущение выведено в презентации и в docs/04-ECONOMICS-ROADMAP.md и должно быть заменено цифрами компании. */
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

  /* ---------- экономическая модель (УСЛОВНАЯ) ---------- */
  const SC = {
    cons: {name: 'Консервативный',
      pro: {acc: [35, 70, 105], active: .30, orders: 3, aov: 32000, incr: .25, margin: .33, cut: .08, ret: .02},
      clinic: {acc: [5, 10, 15], active: .55, orders: 4, aov: 110000, incr: .30, margin: .29, cut: .10, ret: .03},
      client: {acc: [250, 550, 850], active: .12, orders: 2, aov: 5500, incr: .55, margin: .45, cut: 0, ret: .01},
      minSaved: 20, devFull: 9.0e6, devRec: 6.0e6, runFull: 2.2e6, runRec: 1.6e6},
    base: {name: 'Базовый',
      pro: {acc: [120, 260, 420], active: .40, orders: 4, aov: 40000, incr: .40, margin: .35, cut: .08, ret: .06},
      clinic: {acc: [12, 26, 40], active: .60, orders: 6, aov: 160000, incr: .38, margin: .30, cut: .10, ret: .08},
      client: {acc: [700, 1500, 2400], active: .15, orders: 2.5, aov: 6500, incr: .50, margin: .45, cut: 0, ret: .03},
      minSaved: 30, devFull: 8.0e6, devRec: 5.5e6, runFull: 2.0e6, runRec: 1.5e6},
    opt: {name: 'Оптимистичный',
      pro: {acc: [160, 360, 600], active: .45, orders: 4.5, aov: 44000, incr: .48, margin: .36, cut: .07, ret: .10},
      clinic: {acc: [16, 36, 60], active: .65, orders: 6.5, aov: 180000, incr: .45, margin: .31, cut: .09, ret: .12},
      client: {acc: [1000, 2200, 3600], active: .17, orders: 3, aov: 7000, incr: .45, margin: .46, cut: 0, ret: .05},
      minSaved: 40, devFull: 7.5e6, devRec: 5.0e6, runFull: 1.9e6, runRec: 1.4e6}
  };
  const HOURLY = 900;          // условная стоимость часа менеджера, ₽
  const BASE_REVENUE = 120e6;  // условный годовой оборот компании по всем каналам, ₽ (ориентир для долей; заменить фактом)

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
      const eff = orders * (s.minSaved / 60) * HOURLY, growth = y ? 1 : 0.75;     // в первый год админ-нагрузка выше (ручная проверка)
      const costs = run * (y === 0 ? 1.15 : y === 1 ? 1.0 : 1.05);
      const net = gp + eff - costs; const prevCum = cum; cum += net;
      if (payback === null && cum >= 0) payback = y + (-prevCum) / net;          // в долях года
      years.push({y: y + 1, rev, revNew, gp, eff, costs, net, cum, bySeg});
    }
    const n3 = years[2].net; if (payback === null && n3 > 0) payback = 3 + (-cum) / n3;       // дальше года 3 — по уровню третьего года (оценка)
    return {key, name: s.name, pack, dev, run, years, payback, share3: years[2].revNew / BASE_REVENUE};
  };

  const nowTotal = (retail) => { let pct = 0; CURRENT_TIERS.forEach(t => { if (retail >= t.from) pct = t.pct; }); return {total: Math.round(retail * (1 - pct / 100)), pct}; };
  const api = {CURRENT_TIERS, nowTotal, PRODUCTS, CATS, MODELS, price, calcOrder, SC, econ, HOURLY, BASE_REVENUE};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ACM = api;
})(typeof window !== 'undefined' ? window : globalThis);
