/* Материалы концепции внутри прототипа: «Кабинеты» (демонстрация регистрации и кабинетов), «Админка» и «Презентация» открываются поверх действующего сайта
   в одном окне; кабинеты открываются в той роли, в которой сейчас смотрят сайт («Смотреть как»). Адреса: site/index.htm#demo · #admin · #deck. Ничего не пишет и не отправляет. */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [].slice.call((r || document).querySelectorAll(s));
  const ov = $('#mat'), fr = $('#mat-f'), ttl = $('#mat-t'), openLink = $('#mat-open'); if (!ov || !fr) return;
  const who = () => { const b = $('.tb [data-who].on'); return b ? b.dataset.who : 'guest'; };
  const cab = () => ({guest: '#/', client: '#/cab/client/home', pro: '#/cab/pro/home', pro_pending: '#/cab/pro/home', pro_info: '#/cab/pro/home', clinic: '#/cab/clinic/home'}[who()] || '#/');
  const T = {
    demo: ['Кабинеты и регистрация · демонстрация', () => '../demo/index.htm' + cab()],
    admin: ['Админка · очередь заявок', () => '../demo/index.htm#/admin/queue'],
    deck: ['Презентация · концепция «Экосистема клиентов»', () => '../deck/index.htm']
  };
  let cur = '';
  function show(k) {
    const t = T[k]; if (!t) return; const u = t[1]();
    ttl.textContent = t[0]; openLink.href = u;
    if (cur !== k || (k === 'demo' && fr.dataset.u !== u)) { fr.src = u; fr.dataset.u = u; }
    cur = k; $$('.mat-tabs [data-mat]').forEach(b => b.classList.toggle('on', b.dataset.mat === k));
    ov.classList.add('on'); ov.setAttribute('aria-hidden', 'false'); document.body.classList.add('mat-on');
    try { history.replaceState(null, '', '#' + k); } catch (e) { /* — */ }
    setTimeout(() => { try { fr.focus(); } catch (e) { /* — */ } }, 60);
  }
  function hide() {
    ov.classList.remove('on'); ov.setAttribute('aria-hidden', 'true'); document.body.classList.remove('mat-on');
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* — */ }
  }
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-mat]'); if (b) { e.preventDefault(); show(b.dataset.mat); } });
  $('#mat-x').addEventListener('click', hide);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && ov.classList.contains('on')) hide(); });
  const fromHash = () => { const k = (location.hash || '').slice(1); if (T[k]) show(k); };
  window.addEventListener('hashchange', fromHash); fromHash();
})();
