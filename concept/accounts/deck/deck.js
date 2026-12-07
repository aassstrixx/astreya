/* ASTREYA · презентация — движок: сборка слайдов, масштаб, навигация, обзор, ленивые живые экраны демонстрации. Экономики и расчётов в презентации нет. */
(function () {
  'use strict';
  const DK = window.DK = {slides: []};

  DK.add = (sec, title, body, o) => { o = o || {}; DK.slides.push({sec, title, body, o}); };
  /* живой экран демонстрации: iframe грузится, когда слайд открыт */
  DK.fr = (hash, w, h, label) => {
    const s = w / 1440, ih = Math.round((h - 30) / s);
    return `<div class="fr" style="width:${w}px;height:${h}px"><div class="fr-b"><i></i><i></i><i></i><span>${label || 'Демонстрация · живой экран'}</span></div><div class="fr-in" style="transform:scale(${s})"><iframe data-src="../demo/index.htm?embed=1#/${hash}" width="1440" height="${ih}" title="Демонстрация"></iframe></div></div>`;
  };
  DK.score = n => `<span class="score">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'f' : ''}"></i>`).join('')}</span>`;
  DK.bars = (rows, mx, c) => rows.map(([l, v]) => `<div class="hb2"><span>${l}</span><div><i style="width:${v / mx * 100}%;background:${c || 'var(--navy)'}"></i></div><b>${v}</b></div>`).join('');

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
