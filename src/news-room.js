/* Вещи в комнате за столом (страница «Новости»): постамент из травертина, ваза с ветками эвкалипта, шар, стопка из трёх книг с камнем. Всё — рендер Blender / Cycles с настоящими материалами
   (tools/news-assets/news_lib.py, news_plant.py, news_still.py, news_post.py): глазурованная керамика с настоящей полостью горловины, полированный мрамор, переплёты (лён, кожа, золотые рёбра корешка, потёртые
   края), травертин с порами и фасками; растение — настоящая геометрия (≈ 190 листьев с V-сечением, дугой, волнистым краем, жилками, восковым налётом и просветом; конусные ветви с коленями, развилками и корой).
   Устройство сцены (оси как в CSS: x — вправо, y — к зрителю, z — вверх; единицы — px сцены, 1 px = 0,5 мм):

   • ПОСТАМЕНТ — три настоящие грани (юг, запад, верх) в пространстве, на них запечены свет, тени предметов (на верхней), контакт с полом и блики фасок: поверхность одна и та же при любом наклоне камеры;
   • ВАЗА + РАСТЕНИЕ + ШАР + КНИГИ — кадры-импосторы (news_still.py cluster): те же предметы, отрисованные Blender'ом под углами камеры rx = 54, 49, … 24°, на вертикальной плоскости y = target;
     плоскость пересекает верх постамента, поэтому кадры живут в своей камере-двойнике .np-cam-sc, рисуемой ПОСЛЕ стены и постамента: ничего не отсекается, а передний край горловины закрывает основания стеблей;
     js/news-paper.js (applyCam → blendStill) по текущему rx показывает два соседних загруженных кадра (нижний целиком, верхний с нарастающей непрозрачностью); первый кадр — в разметке с fetchpriority=high,
     остальные догружаются после загрузки страницы. Параллакс между растением и вазой — от самого рендера под каждый угол (листья реально сдвигаются относительно друг друга), ошибка — только от глубины предмета (≤ 13 см);
   • тень постамента на полу — отдельная плоскость в камере пола (рисуется под стеной и вещами); тени вещей и ветки на стене запечены в стену из той же геометрии (news_wall.py).
   Плоскости лежат в 3D-контексте камер-двойников (см. css/news-table.css); без JS вещи тоже на месте (сцена скрыта вместе с миром). */
const R = require('./news-room.json');
const ST = require('./news-still-d.json');                         // кадры-импосторы: angles, размеры, смещения (создаёт tools/news-assets/news_post.py still)
const [LX, LY, LZ] = R.light;
const f = v => +(+v).toFixed(2);
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = a => Math.hypot(a[0], a[1], a[2]), nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const PET = .22;                                                    // длина черешка в долях длины пластины листа (tools/news-assets/news_room_layout.py, news_lib.py)
const AMB = .46, lam = n => AMB + (1 - AMB) * Math.max(0, dot(n, [LX, LY, LZ]));
const Y0 = 1;                                                       // постамент и растение отступают от плоскости стены (y = 0) на px: плоскости, лежащие на плоскости стены, сортировщик глубины режет

/* плоский элемент в пространстве: P — угол (левый верх), A — ребро по x (длина = ширина), B — по y (длина = высота); нормаль лица = A × B */
function quad(P, A, B, cls, style = '', inner = '', tag = 'i', attrs = '') {
  const w = len(A), h = len(B), a = mul(A, 1 / w), b = mul(B, 1 / h), n = nrm(cross(a, b));
  const open = `<${tag} class="${cls}"${attrs} style="width:${f(w)}px;height:${f(h)}px;transform:matrix3d(${[...a, 0, ...b, 0, ...n, 0, ...P, 1].map(f).join(',')});${style}">`;
  return tag === 'img' ? open : open + inner + `</${tag}>`;
}

/* постамент: юг, запад, верх; глубина d, высота th (от пола до верха), ширина w */
function plinthHTML() {
  const s = R.shelf, w = s.x1 - s.x0, d = s.d - 2 * Y0, h = s.th, top = s.top;
  return quad([s.x0, s.d - Y0, top], [w, 0, 0], [0, 0, -h], 'nr-f nr-pl nr-ps') + quad([s.x0, Y0, top], [0, d, 0], [0, 0, -h], 'nr-f nr-pl nr-pw') + quad([s.x0, Y0, top], [w, 0, 0], [0, d, 0], 'nr-f nr-pl nr-pt');
}

/* кадры ваза+растение+шар+книги: плоскость y = ось кадра, кадр растянут по вертикали на 1/cos(угол взгляда) (ортогональный вид → проекция на вертикальную плоскость), центр кадра — в точке target.
   Первый кадр (rx 54°) — в разметке, с fetchpriority=high: он же стоит при стартовом наклоне и в статичном режиме; остальные — data-src, js/news-paper.js догружает их после загрузки страницы; на телефоне и планшете (≤ 860 px) кадры 49°, 39° и 29° (data-lite) убираются — остаются 54°, 44°, 34°, 24° (кадры телефона крупнее: вес тот же) */
function stillHTML(u) {
  const T = ST.target, e = [];
  [...ST.frames].sort((a, b) => b.rx - a.rx).forEach((fr, i) => {
    const ca = Math.cos((90 - fr.rx) * Math.PI / 180), w = fr.wu * 200, h = fr.hu * 200 / ca, cx = T[0] + fr.cx * 200, cz = T[2] + fr.cv * 200 / ca;
    const lite = [49, 39, 29].includes(fr.rx), src = k => u(`assets/news/still-${k}-${String(fr.rx).padStart(2, '0')}.webp`), pos = quad([cx - w / 2, T[1], cz + h / 2], [w, 0, 0], [0, 0, -h], 'nr-f nr-sc', `opacity:${i ? 0 : 1}`, '', 'img', ` data-rx="${fr.rx}"${lite ? ' data-lite="0"' : ''} ${i ? `data-src="${src('d')}"` : `src="${src('d')}"`} alt="" width="${fr.w}" height="${fr.h}" decoding="async"${i ? '' : ' fetchpriority="high"'}`);
    e.push(`<picture class="np-pic"><source media="(max-width:860px)" ${i ? 'data-srcset' : 'srcset'}="${src('m')}">${pos}</picture>`);
  });
  return e.join('');
}

/* тень постамента на полу (RGBA от tools/news-assets/news_still.py plinth): область x ∈ [x₀−30 см, x₁+110 см], от стены до 30 см перед постаментом */
function floorHTML() {
  const s = R.shelf, gx0 = s.x0 - 600, gx1 = s.x1 + 2200, gy1 = s.d + 600;
  return quad([gx0, 0, .5], [gx1 - gx0, 0, 0], [0, gy1, 0], 'nr-f nr-fs');
}
/* КОЛОННА под столом — призма из граней по кругу (воротник — 64 грани по 5,6°, ствол и плинт — по 40 по 9°; с юга видны ±84°), три яруса на одной оси: воротник из латуни R 300 (z −44 … −104), ствол из травертина R 244 (−104 … −970), плинт R 320 (−970 … −1000, на полу).
   Текстура — ОДИН кадр Blender (assets/news/ped.webp, tools/news-assets/news_still.py column): колонна спереди, 1,3 px рендера на px сцены, от пола (z −1000) до уровня газеты (0). Грань с азимутом θ берёт тот срез кадра,
   который виден с юга именно под этим азимутом: x = R·sin θ, растянут на 1/cos θ (сама грань сожмётся на cos θ) — свет окна слева падает по кругу непрерывно, швов между гранями нет. Диски сверху — .np-pcap (латунь) и .np-ppl (плинт). */
function pedHTML() {
  /* два набора граней: .lh — подробный (воротник 64, ствол и плинт по 40; 67 слоёв) и .ll — облегчённый для слабых устройств (np-lo / html.lite: воротник 48, ствол 24, плинт 20; 43 слоя). Объём и текстура те же, меняется число слоёв. */
  const IW = 680, IH = 1000, T = [[300, -44, -104, 64, 48], [244, -104, -970, 40, 24], [320, -970, -1000, 40, 20]], e = [];       // [R, z верха, z низа, граней (подробно), граней (легко)]
  T.forEach(([R, zt, zb, Nh, Nl]) => [[Nh, 'lh'], [Nl, 'll']].forEach(([N, cl]) => {
    const D = 2 * Math.PI / N, w = 2 * R * Math.sin(D / 2) + 1.2, ap = R * Math.cos(D / 2), h = zt - zb + 1, K = Math.floor(84 / (360 / N));
    for (let i = -K; i <= K; i++) {
      const th = i * D, c = Math.cos(th), s = Math.sin(th), sx = 1 / c, xi = -R * s;
      e.push(`<b style="transform:rotateZ(${f(i * 360 / N)}deg)"><i class="np-cu ${cl}" style="left:${f(-w / 2)}px;top:${f(ap)}px;width:${f(w)}px;height:${h}px;transform:translateZ(${zt}px) rotateX(-90deg);background-size:${f(IW * sx)}px ${IH}px;background-position:${f(w / 2 - (IW / 2 + xi) * sx)}px ${zt}px"></i></b>`);
    }
  }));
  return `<span class="np-ped">${e.join('')}<i class="np-pcap"></i><i class="np-ppl"></i></span>`;
}
function roomHTML() { return plinthHTML(); }
module.exports = {roomHTML, floorHTML, stillHTML, pedHTML};
