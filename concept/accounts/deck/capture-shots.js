/* Снимает экраны демонстрации (demo/index.htm) по shots-spec.json и сохраняет координаты элементов для нумерованных пояснений в презентации.
   Запуск: node concept/accounts/deck/capture-shots.js [адрес_сервера]   (нужен Playwright и запущенный `python3 -m http.server 8124` в корне репозитория) */
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path');
const BASE = process.argv[2] || 'http://127.0.0.1:8124', OUT = path.join(__dirname, 'shots');
const spec = JSON.parse(fs.readFileSync(path.join(__dirname, 'shots-spec.json'), 'utf8'));
(async () => {
  const b = await chromium.launch(); const marks = {}; const errs = [];
  for (const sc of spec) {
    const ctx = await b.newContext({viewport: {width: 1440, height: sc.h || 860}, deviceScaleFactor: 1, locale: 'ru-RU'});
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(sc.name + ': ' + e.message));
    await p.goto(BASE + '/concept/accounts/demo/index.htm?embed=1#/', {waitUntil: 'load'}); await p.waitForTimeout(500);
    if (sc.pre) { await p.evaluate(h => { location.hash = h; }, sc.pre); await p.waitForTimeout(300); }
    await p.evaluate(h => { location.hash = h; }, sc.hash); await p.waitForTimeout(700);
    for (const st of sc.steps || []) {
      if (st.click) await p.click(st.click); if (st.fill) await p.fill(st.fill[0], st.fill[1]); if (st.eval) await p.evaluate(st.eval); await p.waitForTimeout(st.wait || 120);
    }
    if (sc.scroll) { await p.evaluate(y => window.scrollTo(0, y), sc.scroll); await p.waitForTimeout(250); }
    await p.waitForTimeout(500);
    marks[sc.name] = [];
    for (const sel of sc.sels || []) marks[sc.name].push(await p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return {x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height)}; }, sel));
    await p.screenshot({path: path.join(OUT, sc.name + '.jpg'), type: 'jpeg', quality: 88});
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'markers.json'), JSON.stringify({heights: Object.fromEntries(spec.map(s => [s.name, s.h || 860])), marks}, null, 1));
  const miss = Object.entries(marks).flatMap(([k, v]) => v.map((m, i) => m ? null : k + '#' + i).filter(Boolean));
  console.log('снято', spec.length, 'экранов; нет элемента:', miss.length ? miss.join(', ') : '—'); console.log(errs.length ? errs.join('\n') : 'ошибок JS нет');
  await b.close();
})();
