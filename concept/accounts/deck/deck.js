/* ASTREYA · презентация — движок: сборка слайдов, масштаб, навигация, обзор, ленивые живые экраны демонстрации, расчёт графиков из модели. */
(function () {
  'use strict';
  const M = window.ACM, rub = n => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ') + ' ₽', ix = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(Math.round(n));      // индекс со знаком (рублей в экономике нет)
  const DK = window.DK = {slides: [], rub, ix, M};

  DK.add = (sec, title, body, o) => { o = o || {}; DK.slides.push({sec, title, body, o}); };
  /* живой экран демонстрации: iframe грузится, когда слайд открыт */
  DK.fr = (hash, w, h, label) => {
    const s = w / 1440, ih = Math.round((h - 30) / s);
    return `<div class="fr" style="width:${w}px;height:${h}px"><div class="fr-b"><i></i><i></i><i></i><span>${label || 'Демонстрация · живой экран'}</span></div><div class="fr-in" style="transform:scale(${s})"><iframe data-src="../demo/index.htm?embed=1#/${hash}" width="1440" height="${ih}" title="Демонстрация"></iframe></div></div>`;
  };
  DK.score = n => `<span class="score">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'f' : ''}"></i>`).join('')}</span>`;
  DK.bars = (rows, mx, c) => rows.map(([l, v]) => `<div class="hb2"><span>${l}</span><div><i style="width:${v / mx * 100}%;background:${c || 'var(--navy)'}"></i></div><b>${v}</b></div>`).join('');

  /* график накопленного итога по раскладам (индекс: разработка базового рекомендуемого пакета = 100; рублей нет) */
  DK.cumChart = pack => {
    const sc = ['cons', 'base', 'opt'], col = {cons: '#8a6c33', base: '#16294f', opt: '#2f7a55'}, ev = sc.map(k => M.econIdx(k, pack));
    const mx = Math.max(...ev.flatMap(e => e.years.map(y => Math.abs(y.cum)))), H = 150, zero = H + 24, T = H * 2 + 48;
    const bar = (v, c) => {
      const h = Math.max(3, Math.abs(v) / mx * H), lab = DK.ix(v);
      const pos = v >= 0 ? `bottom:${zero}px;border-radius:10px 10px 0 0` : `top:${zero}px;border-radius:0 0 10px 10px`;
      const lp = v >= 0 ? 'bottom:100%;padding-bottom:6px' : 'top:100%;padding-top:6px';
      return `<div style="position:relative;width:64px;height:${T}px"><div style="position:absolute;left:0;width:64px;height:${h}px;background:${c};${pos}"><b style="position:absolute;left:50%;transform:translateX(-50%);font:700 15px/1 var(--sans);white-space:nowrap;${lp}">${lab}</b></div></div>`;
    };
    return `<div style="position:relative;display:flex;height:${T}px"><div style="position:absolute;left:0;right:0;top:${zero}px;height:2px;background:var(--line)"></div>${[0, 1, 2].map(y => `<div style="flex:1;display:flex;gap:8px;justify-content:center">${ev.map((e, i) => bar(e.years[y].cum, col[sc[i]])).join('')}</div>`).join('')}</div>
      <div style="display:flex">${['Год 1', 'Год 2', 'Год 3'].map(t => `<span style="flex:1;text-align:center;font:700 14px/1 var(--sans);letter-spacing:.14em;text-transform:uppercase;color:var(--mut2)">${t}</span>`).join('')}</div>
      <div class="lg">${sc.map(k => `<span><i style="background:${col[k]}"></i>${M.SC[k].name}</span>`).join('')}</div><p class="small" style="margin-top:6px">Накопленный итог с учётом разработки, индекс (разработка рекомендуемого пакета в базовом раскладе = 100). Ниже нуля — вложения ещё не вернулись.</p>`;
  };
  /* «торнадо»: как меняется итог за 3 года, если одно допущение хуже или лучше на 20 % */
  DK.tornado = pack => {
    const t = M.tornado(pack), rows = t.rows.slice().sort((a, b) => Math.abs(b.plus) - Math.abs(a.plus)), mx = Math.max(...rows.map(r => Math.max(Math.abs(r.minus), Math.abs(r.plus))));
    const bar = (v, left) => { const w = Math.abs(v) / mx * 100; return `<div style="flex:1;display:flex;${left ? 'justify-content:flex-end' : ''}"><i style="display:block;width:${w}%;height:20px;border-radius:${left ? '8px 0 0 8px' : '0 8px 8px 0'};background:${v < 0 ? '#a04b3f' : '#2f7a55'}"></i></div>`; };
    return `<div style="display:grid;gap:9px">${rows.map(r => `<div style="display:grid;grid-template-columns:330px 58px 1fr 1fr 58px;gap:10px;align-items:center;font:600 16.5px/1.2 var(--sans)"><span>${r.name}</span><b style="text-align:right;color:#a04b3f">${DK.ix(r.minus)}</b>${bar(r.minus, true)}${bar(r.plus, false)}<b style="color:#2f7a55">${DK.ix(r.plus)}</b></div>`).join('')}</div><p class="small" style="margin-top:10px">Изменение накопленного итога за 3 года, пункты индекса (база: ${DK.ix(t.base)}), если допущение хуже / лучше на 20 % при прочих равных.</p>`;
  };
  /* точка безубыточности по доле «нового» оборота и по числу активных (базовый расклад) */
  DK.breakEven = pack => M.breakEvenIncr(pack);
  DK.breakEvenActive = pack => M.breakEvenActive(pack);

  /* ---------- сборка и навигация ---------- */
  DK.boot = () => {
    const st = document.getElementById('stage'); let cur = 0;
    st.innerHTML = DK.slides.map((s, i) => `<section class="slide ${s.o.cls || ''}" data-i="${i}"><div class="tr">${s.sec}</div><div class="pn">${String(i + 1).padStart(2, '0')} / ${String(DK.slides.length).padStart(2, '0')}</div>${s.title ? `<h2>${s.title}</h2>` : ''}${s.body}${s.o.ft ? `<div class="ft">${s.o.ft}</div>` : ''}</section>`).join('');
    const el = Array.from(st.children), pb = document.querySelector('#nav .pb i'), cnt = document.querySelector('#nav .cnt');
    const fit = () => { const k = Math.min(innerWidth / 1920, (innerHeight - 40) / 1080); st.style.transform = `scale(${k}) translate(-50%,-50%)`; st.style.left = '50%'; st.style.top = `calc(50% - 20px)`; };
    const go = n => {
      cur = Math.max(0, Math.min(el.length - 1, n)); el.forEach((e, i) => e.classList.toggle('on', i === cur));
      el[cur].querySelectorAll('iframe[data-src]').forEach(f => { f.src = f.dataset.src; f.removeAttribute('data-src'); });
      pb.style.width = ((cur + 1) / el.length * 100) + '%'; cnt.textContent = (cur + 1) + ' / ' + el.length; history.replaceState(null, '', '#' + (cur + 1));
    };
    fit(); addEventListener('resize', fit);
    const ov = document.getElementById('ov'); ov.innerHTML = DK.slides.map((s, i) => `<button data-n="${i}"><b>${String(i + 1).padStart(2, '0')} · ${s.sec}</b>${(s.title || 'Титул').replace(/<[^>]+>/g, '')}</button>`).join('');
    ov.addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (b) { go(+b.dataset.n); ov.classList.remove('on'); } });
    document.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { go(cur + 1); e.preventDefault(); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { go(cur - 1); e.preventDefault(); }
      else if (e.key === 'Home') go(0); else if (e.key === 'End') go(el.length - 1);
      else if (e.key === 'g' || e.key === 'G' || e.key === 'Escape') ov.classList.toggle('on', e.key !== 'Escape' && !ov.classList.contains('on'));
      else if (e.key === 'f' || e.key === 'F') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); }
    });
    document.getElementById('prev').onclick = () => go(cur - 1); document.getElementById('next').onclick = () => go(cur + 1); document.getElementById('grid').onclick = () => ov.classList.toggle('on');
    let sx = 0; document.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, {passive: true}); document.addEventListener('touchend', e => { const d = e.changedTouches[0].clientX - sx; if (Math.abs(d) > 60) go(cur + (d < 0 ? 1 : -1)); });
    const start = parseInt((location.hash || '').slice(1), 10); go(start ? start - 1 : 0);
    if (/[?&]print=1/.test(location.search)) el.forEach(e => e.querySelectorAll('iframe[data-src]').forEach(f => { f.src = f.dataset.src; }));
  };
})();
