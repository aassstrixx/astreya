/* Вещи в комнате за столом (страница «Новости»): полка, плинтус, стопка журналов, ваза, шар, ветка с листьями — НАСТОЯЩИЕ трёхмерные объекты CSS-3D, а не картинка на стене.
   Каждая грань — плоский элемент, поставленный в пространстве матрицей matrix3d (начало P и два ребра A, B в px сцены; оси как в CSS: x — вправо, y — к зрителю, z — вверх), поэтому при спуске камеры
   ближние и дальние предметы смещаются по-разному (настоящий параллакс), у каждого видны свои грани, а не нарисованное. Раскладка — src/news-room.json (tools/news-assets/news_room_layout.py), та же,
   что в рендере тени на стене (tools/news-assets/news_wall.py): тени вещей на штукатурке запечены в assets/news/wall.webp (тень лежит на плоскости стены), а сами вещи тени на себе и на полке получают здесь.
   Свет — тот же, что в рендерах: слева-спереди-сверху, вектор к свету в json → light. Каждая грань красится по закону Ламберта (n·l) с мягким рассеянным светом; у ваз и шара градиент вдоль грани даёт гладкий переход.
   Стили граней — css/news-table.css (.nr-*). Всё здесь — статический HTML: без JS вещи тоже на месте (сцена скрыта вместе с миром, см. css). */
const R = require('./news-room.json');
const [LX, LY, LZ] = R.light;
const f = v => +(+v).toFixed(2);
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = a => Math.hypot(a[0], a[1], a[2]), nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const PET = .22;                                                                     // длина черешка в долях длины пластины листа (как в tools/news-assets/news_room_layout.py)
const AMB = .46;                                                                     // доля рассеянного света (тени на вещах не чёрные)
const lam = n => AMB + (1 - AMB) * Math.max(0, dot(n, [LX, LY, LZ]));
const rgb = (c, k) => `rgb(${Math.round(Math.min(255, c[0] * k))},${Math.round(Math.min(255, c[1] * k))},${Math.round(Math.min(255, c[2] * k))})`;
/* плоский элемент в пространстве: P — угол (левый верх элемента), A — ребро вдоль элемента по x (длина = ширина), B — ребро вдоль y (длина = высота); нормаль лица = A × B */
function quad(P, A, B, cls, style = '', inner = '') {
  const w = len(A), h = len(B), a = mul(A, 1 / w), b = mul(B, 1 / h), n = nrm(cross(a, b));
  return `<i class="${cls}" style="width:${f(w)}px;height:${f(h)}px;transform:matrix3d(${[...a, 0, ...b, 0, ...n, 0, ...P, 1].map(f).join(',')});${style}">${inner}</i>`;
}
const PAL = {navy: [9, 19, 41], paper: [204, 184, 143], terra: [133, 77, 51], ivory: [219, 209, 184], sand: [158, 128, 92]};
const TRAV = (sh, ox, oy) => `background-position:${f(ox)}px ${f(oy)}px;--sh:${f(1 - sh)}`;   // травертин (пол из assets/news/floor.webp в масштабе сцены) и затемнение грани

/* коробка: центр основания C, ширина w (вдоль x̂), глубина d (вдоль ŷ), высота h, поворот rot° вокруг вертикали; граней три — южная (к зрителю), верхняя и западная (с востока вещи правее оси стола не видны) */
function box(C, w, d, h, rot, kind) {
  const r = rot * Math.PI / 180, xh = [Math.cos(r), Math.sin(r), 0], yh = [-Math.sin(r), Math.cos(r), 0], zh = [0, 0, 1], out = [];
  const corner = (sx, sy, z) => add(add(add(C, mul(xh, sx * w / 2)), mul(yh, sy * d / 2)), mul(zh, z));
  const top = corner(-1, -1, h), south = corner(-1, 1, h), west = corner(-1, -1, h);
  out.push(['top', top, mul(xh, w), mul(yh, d), nrm(zh)], ['south', south, mul(xh, w), [0, 0, -h], yh], ['west', west, mul(yh, d), [0, 0, -h], mul(xh, -1)]);
  return out.map(([k, P, A, B, n]) => [kind, k, P, A, B, lam(n)]);
}
function shelfHTML() {
  /* постамент из травертина стоит НА ПОЛУ (высота th = от пола до верха, не парящая полка); три видимые грани, каждая — кусок текстуры пола в масштабе сцены (светлый участок, без тёмной кромки снимка) */
  const s = R.shelf, w = s.x1 - s.x0, d = s.d, h = s.th, top = s.top, e = [];
  const faces = box([(s.x0 + s.x1) / 2, 1 + (d - 2) / 2, top - h], w, d - 2, h, 0, 'sh');      // задняя кромка в 2 px от стены: плоскости, лежащие кромкой на плоскости стены, сортировщик глубины режет и теряет куски (у плинтуса так пропадала верхняя грань)
  faces.forEach(([, k, P, A, B, sh]) => e.push(quad(P, A, B, 'nr-f nr-tr', k === 'top' ? TRAV(sh, -(P[0] + 3000), -(1300 + P[1])) : k === 'south' ? TRAV(sh, -(P[0] + 3000), -1500) : TRAV(sh, -(2600 + P[1]), -1500))));
  // плинтус: южная и верхняя грани по всей стене (6000 px), нарезаны на куски по 1000 px — длинные плоскости браузер обрезает по краю экрана; верхняя грань отступает от стены на 2 px (см. полку)
  const sk = R.skirt;
  for (let X0 = -3000; X0 < 3000; X0 += 1000) {
    e.push(quad([X0, sk.d, sk.h], [1002, 0, 0], [0, 0, -sk.h], 'nr-f nr-tr', TRAV(lam([0, 1, 0]), -X0 - 3000, 1200 + 0)), quad([X0, 2, sk.h], [1002, 0, 0], [0, sk.d - 2, 0], 'nr-f nr-tr', TRAV(lam([0, 0, 1]), -X0 - 3000, 1260)));
  }
  return e.join('');
}
function booksHTML() {
  const e = [];
  R.books.forEach(b => {
    const col = PAL[b.c];
    box([b.x, b.y, b.z], b.w, b.d, b.h, b.rot, 'bk').forEach(([, k, P, A, B, sh]) => {
      if (k === 'top') e.push(quad(P, A, B, 'nr-f', `background:${rgb(col, sh * 1.12)}`));
      else { const c = rgb(col, sh), pg = rgb([226, 216, 190], sh); e.push(quad(P, A, B, 'nr-f nr-pg', `background:linear-gradient(${c} 0 2px,transparent 2px calc(100% - 2px),${c} calc(100% - 2px)),repeating-linear-gradient(180deg,rgba(110,92,62,.5) 0 1px,transparent 1px 3px),${pg}`)); }
    });
  });
  return e.join('');
}
/* тело вращения: профиль [[r, z], …] (от низа), N граней по кругу, показываем те, что смотрят к зрителю (θ от 0° до 250°: 90° — на юг, 180° — на запад); грань между двумя кольцами — трапеция */
function lathe(cx, cy, z0, prof, N, col, spec) {
  const e = [], TWO = Math.PI * 2;
  for (let k = 0; k < N; k++) {
    const t0 = TWO * k / N, t1 = TWO * (k + 1) / N, tm = (t0 + t1) / 2;
    if (tm < Math.PI * .12 || tm > Math.PI * 1.38) continue;          // от востока через юг до запада: камера смотрит на предметы справа от оси стола слева-спереди, грани с севера и востока не видны
    for (let j = 0; j < prof.length - 1; j++) {
      const [r0, h0] = prof[j], [r1, h1] = prof[j + 1], rr = (r, t, z) => [cx + r * Math.cos(t), cy + r * Math.sin(t), z0 + z];
      if ((r0 < .5 && r1 < .5) || Math.abs(h1 - h0) < .5) continue;                                  // нулевая высота (днище вазы — снизу не видно): плоскость вырождена, matrix3d получался бы NaN
      const b0 = rr(r0, t0, h0), b1 = rr(r0, t1, h0), u0 = rr(r1, t0, h1), u1 = rr(r1, t1, h1);          // низ слева/справа, верх слева/справа
      const wB = len(sub(b1, b0)), wT = len(sub(u1, u0)); if (wB < 1 || wT < 1) continue;                    // грань-«веер» у полюса (ширина 0): плоскость вырождена (matrix3d был бы NaN); полюс закрыт задней плоскостью-кругом
      const w = Math.max(wB, wT), mB = mul(add(b0, b1), .5), mT = mul(add(u0, u1), .5);
      const tdir = nrm(sub(b1, b0)), B = sub(mB, mT); let P = sub(mT, mul(tdir, w / 2)), A = mul(tdir, w), flip = false;
      if (dot(cross(A, B), [Math.cos(tm), Math.sin(tm), 0]) < 0) { P = add(P, A); A = mul(A, -1); flip = true; }                // нормаль — наружу
      const seg = i => { const [ra, ha] = prof[Math.max(0, i)], [rb, hb] = prof[Math.min(prof.length - 1, i + 1)], l2 = Math.hypot(rb - ra, hb - ha) || 1; return [(hb - ha) / l2, -(rb - ra) / l2]; };
      const ringN = i => { const a = seg(i - 1), b = seg(i); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };            // нормаль в кольце i в плоскости (r, z): среднее двух соседних отрезков профиля — переход между поясами гладкий
      const n0 = ringN(j), n1 = ringN(j + 1), nr = (n0[0] + n1[0]) / 2, nz = (n0[1] + n1[1]) / 2, nl = Math.hypot(nr, nz) || 1;
      const nAt = t => [Math.cos(t) * nr / nl, Math.sin(t) * nr / nl, nz / nl];
      const left = flip ? t1 : t0, right = flip ? t0 : t1, sL = lam(nAt(left)) * spec, sR = lam(nAt(right)) * spec;
      const grow = (v, d) => mul(v, (len(v) + d) / len(v));                                  // грань чуть больше (на 1 px по краям): швы между гранями не просвечивают
      e.push(quad(sub(P, add(mul(nrm(A), .5), mul(nrm(B), .5))), grow(A, 1), grow(B, 1), 'nr-f nr-lv', `background:linear-gradient(90deg,${rgb(col, sL)},${rgb(col, (sL + sR) / 2 * 1.04)} 50%,${rgb(col, sR)})`));
    }
  }
  return e.join('');
}
/* «сердцевина» тела вращения: плоский силуэт профиля в плоскости оси (за гранями). Грани у самого края силуэта камера видит под скользящим углом — если какая-то из них отсечена, вместо стены в просвете остаётся тон предмета */
function core(cx, cy, z0, prof, col) {
  const R = Math.max(...prof.map(p => p[0])), H = prof[prof.length - 1][1], L = prof.map(([r, h]) => `${f((R - r) / (2 * R) * 100)}% ${f((H - h) / H * 100)}%`), Rg = prof.slice().reverse().map(([r, h]) => `${f((R + r) / (2 * R) * 100)}% ${f((H - h) / H * 100)}%`);
  return quad([cx - R, cy, z0 + H], [2 * R, 0, 0], [0, 0, -H], 'nr-f nr-lv', `clip-path:polygon(${L.join(',')},${Rg.join(',')});background:linear-gradient(90deg,${rgb(col, lam([-1, 0, 0]) * .96)},${rgb(col, lam([-.7, .7, 0]) * .96)} 45%,${rgb(col, lam([.5, .8, 0]) * .9)})`);
}
function vaseHTML() {
  const v = R.vase, pf = [[0, 0], ...v.prof], pick = [0, 2, 4, 5, 6, 8, 11, 12].filter(i => i < pf.length).map(i => pf[i]);
  const top = v.prof[v.prof.length - 1], r = top[0] * 1.02;
  const mouth = quad([v.x - r, v.y - r, v.z + top[1] + .5], [2 * r, 0, 0], [0, 2 * r, 0], 'nr-f nr-mouth', '');     // горловина: тёмное отверстие в светлом ободке
  return core(v.x, v.y, v.z, pick.filter(p => p[0] > 0), [232, 224, 204]) + lathe(v.x, v.y, v.z, pick, 16, [232, 224, 204], 1.0) + mouth;
}
function ballHTML() {
  const b = R.ball, pr = [], M = 5; for (let i = 0; i <= M; i++) { const p = Math.PI * i / M; pr.push([b.r * Math.sin(p), b.r * (1 - Math.cos(p))]); }
  const disc = quad([b.x - b.r, b.y, b.z + 2 * b.r], [2 * b.r, 0, 0], [0, 0, -2 * b.r], 'nr-f nr-lv', `border-radius:50%;background:radial-gradient(circle at 35% 38%,${rgb([218, 200, 168], lam([-.7, .5, .5]))},${rgb([218, 200, 168], lam([.6, .6, .1]) * .9)})`);
  return disc + lathe(b.x, b.y, b.z, pr, 12, [218, 200, 168], 1.0);
}
function plantHTML() {
  /* Растение — одно тело: 5 стеблей из горловины вазы (по 4 прямых отрезка по кривой, тоньше к концу) и листья на черешках; у каждого листа основание черешка лежит на стебле (layout: 'st'), черешок — часть самого листа (::before, см. css).
     Всё в одной группе .np-wg вместе с вазой: двигается как единое целое, листьев «в воздухе» нет. Лента стебля смотрит на зрителя с обеих сторон (backface-visibility: visible). */
  const e = [];
  R.stems.forEach(st => e.push(quad(st.p, st.a, st.b, 'nr-f nr-st', '')));
  R.leaves.forEach((l, i) => {
    const n = nrm(cross(l.a, l.b)), sh = lam(dot(n, [LX, LY, LZ]) >= 0 ? n : mul(n, -1)), g = [64 + l.h * 14, 94 + l.h * 12, 46 + l.h * 8];
    e.push(quad(sub(l.p, mul(l.b, PET)), l.a, mul(l.b, 1 + PET), 'nr-f nr-lf' + (i % 2 ? ' nr-x' : '') + (l.p[2] + l.b[2] / 2 > 1200 ? ' nr-tp' : ''), `--lg:linear-gradient(90deg,transparent 48%,rgba(255,255,255,.22) 50%,transparent 52%),linear-gradient(${rgb(g, sh * 1.18)},${rgb(g, sh * .86)})`));      // плоскость листа = черешок (верхние 18 %) + пластина (::before): всё внутри рамки элемента — то, что за её краем, браузер не рисует
  });
  return e.join('');
}
/* мягкие тени и контакты на верхней грани полки (на стену тень запечена): от вещей к востоку и вглубь — вдоль горизонтальной составляющей света */
function decalsHTML() {
  const s = R.shelf, z = s.top + .6, dir = nrm([-LX, -LY, 0]), ang = Math.atan2(dir[1], dir[0]), e = [];
  const one = (x, y, rx, ln, op) => {                                                // эллипс-тень: начало в точке (x, y), вытянута вдоль dir на ln
    const a = [Math.cos(ang) * ln, Math.sin(ang) * ln, 0], b = [-Math.sin(ang) * rx * 2, Math.cos(ang) * rx * 2, 0];
    e.push(quad(sub([x, y, z], mul(b, .5)), a, b, 'nr-f nr-dc', `background:radial-gradient(ellipse 100% 50% at 0% 50%,rgba(40,28,12,${op}),rgba(40,28,12,${op * .55}) 40%,transparent 100%)`));
  };
  const v = R.vase, bl = R.ball, bk = R.books[0];
  one(v.x, v.y, 175, 360, .5); one(bl.x, bl.y, 105, 210, .46); one(bk.x, bk.y, 150, 150, .4);
  const ao = (x, y, r) => e.push(quad([x - r, y - r, z + .3], [2 * r, 0, 0], [0, 2 * r, 0], 'nr-f nr-dc', 'background:radial-gradient(closest-side,rgba(30,20,8,.55),rgba(30,20,8,.25) 60%,transparent)'));
  ao(v.x, v.y, 150); ao(bl.x, bl.y, 120); ao(bk.x, bk.y, bk.w * .62);
  return e.join('');
}
/* вещи на полу: контактная тень и падающая тень постамента (камера-двойник пола — рисуется под стеной и вещами, поэтому постамент стоит на полу и закрывает его) */
function floorHTML() {
  const s = R.shelf, d = s.d, w = s.x1 - s.x0, ang = Math.atan2(-LY, -LX), len = Math.min(1, s.top / 520) * 520, dx = f(Math.cos(ang) * len), dy = f(Math.sin(ang) * len);
  return quad([s.x0, 0, .5], [w, 0, 0], [0, d, 0], 'nr-f nr-fs', `box-shadow:0 0 36px 16px rgba(36,26,12,.34),${dx}px ${dy}px 110px 6px rgba(36,26,12,.26)`);
}
function roomHTML() { return shelfHTML() + decalsHTML() + booksHTML() + vaseHTML() + ballHTML() + plantHTML(); }
module.exports = {roomHTML, floorHTML};
