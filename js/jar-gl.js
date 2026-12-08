/* jar-gl.js — «камера по глубине»: WebGL2-отрисовка кадров зала первого экрана (js/jar.js, секция #arch-story).
   Кадры сцены (Blender, tools/jar-render) — это отдельные снимки через равные промежутки пути камеры. Раньше между ними картинки просто смешивались: при движении предметы
   раздваивались, картинка «дребезжала», а чтобы было легче, в движении показывался более мягкий набор кадров. Теперь к каждому кадру прилагается карта глубины, а положение камеры
   в любой точке прокрутки известно (дорожка камеры из hall_story.py → camtrack). Для текущего положения p берутся два соседних кадра, каждый «перепроецируется» на камеру p (сетка точек,
   смещённых по глубине), и они сливаются: резкие кромки, никакого двоения, движение камеры непрерывное — как будто сцену снимают в реальном времени, а не листают картинки.
   В покое берётся один ближайший кадр — пиксель в пиксель; растянутые («резиновые») треугольники на открывшихся местах отбрасываются, их место занимает второй кадр.
   Файл только рисует; загрузкой кадров и пружиной плейхеда занимается jar.js. */
(function () {
  'use strict';
  const A = (window.Astreya = window.Astreya || {});

  const VS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uDepth;
uniform ivec2 uGrid;      // число ячеек сетки
uniform ivec2 uDSize;     // размер карты глубины, px
uniform vec2 uDisp;       // диапазон обратной глубины 1/z (м⁻¹)
uniform vec3 uSP, uSF, uSR, uSU; uniform float uSL;   // камера кадра: положение, вперёд, вправо, вверх, фокусное (мм)
uniform vec3 uTP, uTF, uTR, uTU; uniform float uTL;   // текущая камера
uniform vec2 uAsp;        // размеры кадра в долях большей стороны: ландшафт (1, 1/a), портрет (a, 1)
uniform vec2 uCover;      // растяжение кадра до заполнения холста (cover)
uniform vec2 uNF;         // ближняя / дальняя плоскости
out vec2 vUv; out vec3 vW;
void main() {
  int gw = uGrid.x + 1;
  ivec2 ij = ivec2(gl_VertexID % gw, gl_VertexID / gw);
  vec2 uv = vec2(ij) / vec2(uGrid);
  ivec2 tc = min(ivec2(uv * vec2(uDSize)), uDSize - 1);
  vec4 d = texelFetch(uDepth, tc, 0) * 255.0;
  float v = (d.r * 256.0 + d.g) / 65535.0;
  float disp = max(uDisp.x + v * (uDisp.y - uDisp.x), 0.02);
  float z = 1.0 / disp;
  float S = 36.0 / uSL * z;
  vec3 P = uSP + uSF * z + uSR * ((uv.x - 0.5) * S * uAsp.x) + uSU * ((0.5 - uv.y) * S * uAsp.y);
  vec3 q = P - uTP;
  float zt = dot(q, uTF), xt = dot(q, uTR), yt = dot(q, uTU);
  float k = 2.0 * uTL / 36.0;
  float zc = max(zt, 0.02);
  float a = (uNF.y + uNF.x) / (uNF.y - uNF.x), b = -2.0 * uNF.y * uNF.x / (uNF.y - uNF.x);
  /* деление на глубину делаем сами (w = 1): тогда uv и глубина интерполируются по экрану линейно — иначе у кромок, где соседние точки сетки лежат на разной глубине, пиксели берутся не из своих мест */
  gl_Position = vec4(vec2(xt * k / uAsp.x, yt * k / uAsp.y) * uCover / zc, (a * zc + b) / zc, 1.0);
  vUv = uv; vW = P;
}`;

  const FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uColor;
uniform sampler2D uDepth; uniform ivec2 uDSize; uniform vec2 uDisp;
uniform float uEdge;      // относительный скачок глубины между соседними точками карты, с которого пиксель считается кромкой (его цвет — смесь переднего и заднего плана)
uniform vec2 uTexSize;
uniform float uExpect;    // сколько пикселей кадра приходится на пиксель экрана (по площади) при неизменной камере
uniform float uStretch;   // треугольники, растянутые сильнее (площадь на экране больше в 1/uStretch раз), считаются «резиновыми»
uniform vec4 uJ;          // живая тень баночки: центр (м) и радиус (м) сплюснутого шара-заместителя
uniform vec3 uJS;         // x — сила тени (0 — тень уже запечена в кадр), y — полувысота / радиус, z — сила затемнения у касания
uniform vec3 uCamP;       // положение камеры (для ориентации нормали)
uniform vec3 uSP, uSF, uSR, uSU; uniform float uSL;   // камера кадра (как в вершинном шейдере)
uniform vec3 uTP, uTF, uTR, uTU; uniform float uTL;   // текущая камера
uniform vec2 uAsp, uCover, uNF, uRes;
uniform float uRM;        // число шагов поиска пересечения у кромок (0 — уточнение выключено)
in vec2 vUv; in vec3 vW;
out vec4 o;
/* мягкая тень шара радиуса R в начале координат на точку ro по лучу rd к источнику (Иниго Килес: физически правдоподобный вариант): k — резкость границы (чем больше, тем резче) */
float sphSh(vec3 ro, vec3 rd, float R, float k) {
  float b = dot(ro, rd), c = dot(ro, ro) - R * R, h = b * b - c;
  float d = sqrt(max(0.0, R * R - h)) - R;
  float t = -b - sqrt(max(h, 0.0));
  return t < 0.0 ? 1.0 : smoothstep(0.0, 1.0, 2.5 * k * d / max(t, 1e-4));
}
const vec3 LSUN = vec3(-0.40, -0.86, 0.30) * 0.9407;     // к солнцу (в сцене лучи идут по (0,40; 0,86; −0,30))
const vec3 LWIN = vec3(-1.9, -1.7, 1.0);                  // тёплое окно слева — большой мягкий источник
float zAt(ivec2 tc) {
  vec4 d = texelFetch(uDepth, clamp(tc, ivec2(0), uDSize - 1), 0) * 255.0;
  return 1.0 / max(uDisp.x + (d.r * 256.0 + d.g) / 65535.0 * (uDisp.y - uDisp.x), 0.02);
}
vec3 jarShade() {
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  if (dot(n, uCamP - vW) < 0.0) n = -n;
  if (uJS.x <= 0.0) return vec3(1.0);
  vec3 q = vec3(1.0, 1.0, 1.0 / max(uJS.y, 0.2));              // шар-заместитель: баночка приплюснута — растягиваем мир по высоте
  vec3 ro = (vW - uJ.xyz) * q;
  float sun = 1.0 - sphSh(ro, normalize(LSUN * q), uJ.w, 12.0);
  float win = 1.0 - sphSh(ro, normalize((LWIN - vW) * q), uJ.w, 1.5);
  vec3 dv = uJ.xyz - vW; float d2 = max(dot(dv, dv), uJ.w * uJ.w);
  float ao = clamp(dot(n, dv * inversesqrt(d2)), 0.0, 1.0) * 0.8 * uJ.w * uJ.w / d2;      // затемнение у касания: чем ближе поверхность к баночке и чем прямее смотрит на неё, тем темнее
  /* цвет тени взят из тени, которую рисовал Blender (кадры 0…48 версии со «вшитой» тенью): прямой свет выключен, остаётся тёплое заполнение — красный темнеет меньше всего */
  return clamp(vec3(1.0) - uJS.x * (0.30 * sun * vec3(0.53, 0.77, 1.0) + (0.15 * win + uJS.z * ao) * vec3(0.9, 1.0, 1.06)), 0.0, 1.0);
}
/* где точка мира P видна на кадре: обратное к вершинному шейдеру; zs — её глубина в камере кадра */
vec2 srcUv(vec3 P, out float zs) {
  vec3 q = P - uSP; zs = dot(q, uSF);
  float S = 36.0 / uSL * max(zs, 0.02);
  return vec2(0.5 + dot(q, uSR) / (S * uAsp.x), 0.5 - dot(q, uSU) / (S * uAsp.y));
}
/* глубина кадра в точке uv. Раньше — ближайший тексель карты (960×540 на кадр 1920×1080): силуэт, найденный по лучу, шёл ступеньками в один тексель (2 px кадра) — «зубчики» на диагональных кромках плит.
   Теперь: на гладкой поверхности — билинейная глубина; на скачке глубины (два слоя: предмет и то, что за ним) — граница слоёв проходит по нулевой линии билинейно интерполированной «разности с серединой»
   (как контур в marching squares), поэтому диагональная кромка получается прямой, а не лесенкой; сама глубина по обе стороны остаётся точной (ближний или дальний слой, без смеси). */
float zOfUv(vec2 uv) {
  vec2 p = clamp(uv, vec2(0.0), vec2(0.99999)) * vec2(uDSize) - 0.5;
  ivec2 i0 = ivec2(floor(p)); vec2 f = p - vec2(i0);
  float z00 = zAt(i0), z10 = zAt(i0 + ivec2(1, 0)), z01 = zAt(i0 + ivec2(0, 1)), z11 = zAt(i0 + ivec2(1, 1));
  float zlo = min(min(z00, z10), min(z01, z11)), zhi = max(max(z00, z10), max(z01, z11));
  if (zhi - zlo <= uEdge * zlo) return mix(mix(z00, z10, f.x), mix(z01, z11, f.x), f.y);
  float md = 0.5 * (zlo + zhi);
  float sg = mix(mix(z00 - md, z10 - md, f.x), mix(z01 - md, z11 - md, f.x), f.y);
  return sg < 0.0 ? zlo : zhi;
}
void main() {
  vec3 shade = jarShade();
  vec2 gx = dFdx(vUv * uTexSize), gy = dFdy(vUv * uTexSize);
  float det = abs(gx.x * gy.y - gx.y * gy.x);
  vec2 dUx = dFdx(vUv), dUy = dFdy(vUv);                       // для выборки цвета в неоднородной ветке (textureGrad): уровень детализации по сетке, а не по уточнённой точке
  bool bad = det < uExpect * uStretch;
  ivec2 tc = ivec2(vUv * vec2(uDSize));
  float z0 = zAt(tc), zmn = z0, zmx = z0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { float zz = zAt(tc + ivec2(i, j)); zmn = min(zmn, zz); zmx = max(zmx, zz); }
  bool edge = (zmx - zmn) > uEdge * z0;                      // рядом (в 1 текселе карты глубины, с диагоналями) скачок глубины — кромка предмета
  vec2 uvc = vUv; float zdepth = gl_FragCoord.z;
  if (edge && uRM > 0.5) {
    /* Кромка. Сетка режет кадр на ячейки 2×2 пикселя, и силуэт по ней идёт ступеньками, а полоса вдоль него выбрасывалась целиком. Вместо этого для пикселя ищем настоящее пересечение его луча
       с картой глубины кадра: идём вдоль луча от ближнего к дальнему, смотрим, где он заходит «за» видимую в кадре поверхность, и уточняем деление пополам. Силуэт получается по пикселям,
       а если луч уходит за край предмета (открывшееся место, которого кадр не видел) — пиксель отбрасывается, его закроет второй кадр. */
    vec2 ndc = gl_FragCoord.xy / uRes * 2.0 - 1.0;
    float kk = 2.0 * uTL / 36.0;
    vec3 dv = uTF + uTR * (ndc.x * uAsp.x / (kk * uCover.x)) + uTU * (ndc.y * uAsp.y / (kk * uCover.y));
    float dc = length(uTP - uSP) * 1.2 + 0.03;                  // глубина в камере кадра и в текущей камере отличается не больше, чем на сдвиг камеры
    float zlo = max(zmn - dc, 0.05), zhi = zmx + dc;
    float dhi = 1.0 / zlo, dlo = 1.0 / zhi;                      // ищем равномерно по обратной глубине: у ближних предметов шаг мельче
    int NS = int(uRM);
    float tA = zlo, tB = zhi; bool found = false;
    for (int k = 0; k <= 64; k++) {
      if (k > NS) break;
      float zt = 1.0 / (dhi + (dlo - dhi) * (float(k) / float(NS)));
      float zsP; vec2 uvk = srcUv(uTP + dv * zt, zsP);
      if (zsP >= zOfUv(uvk)) { tB = zt; found = true; break; }
      tA = zt;
    }
    bool okh = false;
    if (found) {
      for (int k = 0; k < 6; k++) {
        float tm = 0.5 * (tA + tB); float zsP; vec2 uvk = srcUv(uTP + dv * tm, zsP);
        if (zsP >= zOfUv(uvk)) tB = tm; else tA = tm;
      }
      float zsH; vec2 uvh = srcUv(uTP + dv * tB, zsH);
      float zS = zOfUv(uvh);
      okh = abs(zsH - zS) < 0.045 * zS + 0.01;                    // луч вошёл в поверхность, а не прошёл далеко за краем предмета
      if (okh) {                                                   // дальняя сторона кромки: тексель, рядом с которым (в 1 текселе) стоит предмет заметно ближе, — его цвет пополам с цветом ближнего (ореол): такой пиксель не берём, его даст второй кадр
        ivec2 th = ivec2(floor(clamp(uvh, vec2(0.0), vec2(0.99999)) * vec2(uDSize)));
        float zn = zS;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) zn = min(zn, zAt(th + ivec2(i, j)));
        if (zS > zn * (1.0 + uEdge)) okh = false;
      }
      if (okh) {
        uvc = uvh; float a = (uNF.y + uNF.x) / (uNF.y - uNF.x), b = -2.0 * uNF.y * uNF.x / (uNF.y - uNF.x);
        zdepth = ((a * tB + b) / tB) * 0.5 + 0.5; bad = false;
      }
    }
    if (!okh) bad = true;
  } else bad = bad || edge;
  o = vec4(textureGrad(uColor, uvc, dUx, dUy).rgb * shade, 1.0);
  gl_FragDepth = bad ? 0.99995 : zdepth;
}`;

  /* заполнитель: где камера смотрит за край кадра или открывается место, не видимое ни одному из двух кадров, показывается сам кадр, повёрнутый на текущую камеру (как бесконечно далёкий фон);
     глубина у него самая дальняя, поэтому любая настоящая точка кадра его перекрывает */
  const FS_BK = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D uColor;
uniform vec2 uRes, uAsp, uCover;
uniform vec3 uSF, uSR, uSU; uniform float uSL;
uniform vec3 uTF, uTR, uTU; uniform float uTL;
out vec4 o;
void main() {
  vec2 n = gl_FragCoord.xy / uRes * 2.0 - 1.0;
  float kt = 2.0 * uTL / 36.0, ks = 2.0 * uSL / 36.0;
  vec3 d = uTF + uTR * (n.x * uAsp.x / (kt * uCover.x)) + uTU * (n.y * uAsp.y / (kt * uCover.y));
  float zs = max(dot(d, uSF), 1e-3);
  vec2 nd = vec2(dot(d, uSR) / zs * ks / uAsp.x, dot(d, uSU) / zs * ks / uAsp.y);
  o = vec4(texture(uColor, vec2(nd.x * 0.5 + 0.5, 0.5 - nd.y * 0.5)).rgb, 1.0);
  gl_FragDepth = 0.99998;
}`;

  const VS_Q = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

  const FS_Q = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D uCA, uCB, uDA, uDB;
uniform vec2 uRes, uNF;
uniform float uT;
out vec4 o;
int pr(float d) { return d < 0.9999 ? 2 : (d < 0.99997 ? 1 : (d < 1.0 ? 0 : -1)); }      // 2 — настоящая точка, 1 — «резиновая», 0 — заполнитель, −1 — пусто
float lin(float d) { float zn = d * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - zn * (uNF.y - uNF.x)); }
/* кромка силуэта: рядом (в 2 пикселях) меняется вид точки (настоящая / «резиновая» / заполнитель) или глубина скачет — тут ступеньки карты глубины, их сглаживает следующий проход */
float edgeAt(vec2 uv, float dA0, float dB0) {
  vec2 px = 1.0 / uRes;
  int a0 = pr(dA0), b0 = pr(dB0);
  float zA0 = lin(dA0), zB0 = lin(dB0);
  for (int i = 0; i < 4; i++) {
    vec2 o2 = (i == 0 ? vec2(2.0, 0.0) : i == 1 ? vec2(-2.0, 0.0) : i == 2 ? vec2(0.0, 2.0) : vec2(0.0, -2.0)) * px;
    float eA = texture(uDA, uv + o2).r, eB = texture(uDB, uv + o2).r;
    if (pr(eA) != a0 || pr(eB) != b0) return 1.0;
    if (a0 == 2 && abs(lin(eA) - zA0) > 0.04 * zA0) return 1.0;
    if (b0 == 2 && abs(lin(eB) - zB0) > 0.04 * zB0) return 1.0;
  }
  return 0.0;
}
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float dA = texture(uDA, uv).r, dB = texture(uDB, uv).r;
  vec3 cA = texture(uCA, uv).rgb, cB = texture(uCB, uv).rgb;
  int pA = pr(dA), pB = pr(dB);
  vec3 c;
  if (pA == 2 && pB == 2) {
    float zA = lin(dA), zB = lin(dB);
    c = abs(zA - zB) < 0.012 + 0.02 * min(zA, zB) ? mix(cA, cB, uT) : (zA < zB ? cA : cB);
  } else if (pA > pB) c = cA;
  else if (pB > pA) c = cB;
  else c = mix(cA, cB, uT);
  o = vec4(c, edgeAt(uv, dA, dB));
}`;

  /* живой каменный шар: рисуется поверх готового кадра зала (в кадрах его нет — только запечённые тень, отсвет и отражение в полу). Для каждого пикселя луч камеры пересекается со сферой;
     если она ближе, чем то, что видно в зале (по картам глубины двух слоёв), пиксель — шар: цвет и нормали берутся из двух развёрток Blender (sphere-a / sphere-n: тот же камень, что запечён в тени),
     свет считается на лету: сам вращается, от курсора поворачивается и «скользит» свет по порам. Края — аналитическое сглаживание по расстоянию луча до сферы (в покое FXAA не включается) */
  const FS_S = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D uTex, uDA, uDB, uSA, uSN;
uniform vec2 uRes, uNF, uAsp, uCover;
uniform vec3 uCP, uCF, uCR, uCU; uniform float uCL;
uniform vec4 uSph;          // центр шара (м) и радиус (м)
uniform mat3 uSM;           // поворот шара: объект → мир
uniform vec2 uCur;          // курсор −1…1 (x вправо, y вниз): сдвигает свет
uniform vec3 uTune;         // x — яркость, y — насыщенность, z — сила блика
uniform vec4 uTune2;        // x — рассеянный свет, y — прямой свет, z — отсвет от пола, w — мягкость терминатора
out vec4 o;
int pr(float d) { return d < 0.9999 ? 2 : (d < 0.99997 ? 1 : (d < 1.0 ? 0 : -1)); }
float lin(float d) { float zn = d * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - zn * (uNF.y - uNF.x)); }
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec4 baseT = texture(uTex, uv); vec3 base = baseT.rgb; float ea = baseT.a;       // альфа — флаг кромки (для сглаживания)
  vec2 n = uv * 2.0 - 1.0;
  float kt = 2.0 * uCL / 36.0;
  vec3 dr = uCF + uCR * (n.x * uAsp.x / (kt * uCover.x)) + uCU * (n.y * uAsp.y / (kt * uCover.y));
  float dl = length(dr); vec3 d = dr / dl;
  vec3 oc = uCP - uSph.xyz;
  float b = dot(oc, d), c2 = dot(oc, oc), R = uSph.w;
  float dc = sqrt(max(c2 - b * b, 0.0));                       // расстояние от центра шара до луча
  float t0 = -b - sqrt(max(R * R - dc * dc, 0.0));
  float zs = t0 * dot(d, uCF);                                  // глубина вдоль оси камеры — как в картах глубины
  float pxw = max(t0, 0.1) * 2.0 * uAsp.y / (kt * uCover.y * uRes.y) / dl;   // размер пикселя на глубине шара, м
  float cov = clamp((R - dc) / pxw + 0.5, 0.0, 1.0);
  if (cov <= 0.0 || b > 0.0 || t0 <= 0.0) { o = vec4(base, ea); return; }
  float dA = texture(uDA, uv).r, dB = texture(uDB, uv).r;
  float zh = 1e9;
  if (pr(dA) == 2) zh = min(zh, lin(dA));
  if (pr(dB) == 2) zh = min(zh, lin(dB));
  if (zh < zs - 0.02) { o = vec4(base, ea); return; }          // перед шаром стоит другой предмет зала (в кадрах шар запечён: его собственная глубина равна zs и шар не перекрывает)
  vec3 P = uCP + d * t0;
  vec3 N = normalize(P - uSph.xyz);
  vec3 ob = transpose(uSM) * N;                                  // направление в осях шара (z — полюс)
  vec2 tuv = vec2(atan(ob.y, ob.x) * 0.15915494 + 0.5, asin(clamp(ob.z, -1.0, 1.0)) * 0.31830989 + 0.5);
  vec3 al = pow(texture(uSA, tuv).rgb, vec3(2.2));
  vec3 nm = texture(uSN, tuv).rgb * 2.0 - 1.0;
  vec3 T = normalize(cross(vec3(0.0, 0.0, 1.0), ob + vec3(1e-4, 0.0, 0.0))); vec3 B = cross(ob, T);
  vec3 nb = normalize(uSM * normalize(T * nm.x + B * nm.y + ob * nm.z));
  /* свет в осях экрана (x вправо, y вверх, z на зрителя), как у прежнего шара: сверху-слева-спереди; курсор сдвигает его */
  vec3 Ls = normalize(vec3(-0.40 + uCur.x * 0.40, 0.34 - uCur.y * 0.26, 0.86));
  vec3 L = normalize(uCR * Ls.x + uCU * Ls.y - uCF * Ls.z);
  vec3 up = vec3(0.0, 0.0, 1.0);
  float dg = dot(N, L), dn = dot(nb, L);
  float w = clamp((mix(dg, dn, 0.72) + uTune2.w) / (1.0 + uTune2.w), 0.0, 1.0);
  float key = pow(w, 1.15);
  float ny = dot(N, uCU);
  float bnc = 0.22 * pow(max(dot(N, normalize(-up * 0.80 + uCR * 0.30 - uCF * 0.45)), 0.0), 0.85);
  vec3 col = al * ((uTune2.x + 0.10 * ny) * vec3(0.99, 0.95, 0.91) + key * uTune2.y * vec3(1.0, 0.96, 0.90) + bnc * uTune2.z * vec3(1.0, 0.82, 0.62));
  col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))), uTune.y);
  col *= (0.90 + 0.10 * clamp(dot(N, -uCF), 0.0, 1.0)) * uTune.x;
  vec3 h = normalize(L - d); col += vec3(1.0, 0.95, 0.88) * pow(max(dot(nb, h), 0.0), 26.0) * uTune.z * key;
  col = col / (1.0 + 0.10 * col);
  col = pow(col, vec3(1.0 / 2.2));
  o = vec4(mix(base, col, cov), ea);
}`;

  /* лёгкое сглаживание кромок (FXAA): только на резких границах — в движении у перепроецированных кромок ступеньки по сетке; в покое показывается ровный кадр и сглаживание не нужно */
  const AAT = [0.035, 0.14], SHARP = 0.25;      // SHARP — сила адаптивной резкости (замеры: мелкий рисунок камня заметно чётче, ореолов нет)
  const FS_AA = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D uTex; uniform vec2 uRes; uniform vec2 uAAT;      // порог контраста кромки: абсолютный и доля от яркости
uniform float uMode;                                               // 1 — сглаживание кромок (в движении) и резкость, 0 — только резкость (в покое)
uniform float uSharp;                                              // сила адаптивной резкости (CAS), 0…1
out vec4 o;
float lm(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
/* адаптивная резкость (FidelityFX CAS): подчёркивает мелкий рисунок камня и кромок, не давая ореолов на контрастных границах и не усиливая то, что и так на пределе */
vec3 cas(vec3 c, vec2 uv, vec2 px) {
  if (uSharp <= 0.0) return c;
  vec3 b = texture(uTex, uv + vec2(0.0, -1.0) * px).rgb, d = texture(uTex, uv + vec2(-1.0, 0.0) * px).rgb, f = texture(uTex, uv + vec2(1.0, 0.0) * px).rgb, h = texture(uTex, uv + vec2(0.0, 1.0) * px).rgb;
  vec3 mn = min(min(min(d, c), min(f, b)), h), mx = max(max(max(d, c), max(f, b)), h);
  vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3(1e-4)), 0.0, 1.0));
  vec3 w = amp * (-1.0 / mix(8.0, 5.0, uSharp));
  return clamp((b * w + d * w + f * w + h * w + c) / (1.0 + 4.0 * w), 0.0, 1.0);
}
void main() {
  vec2 px = 1.0 / uRes, uv = gl_FragCoord.xy * px;
  vec4 sM = texture(uTex, uv); vec3 cM = sM.rgb;
  if (uMode < 0.5) { o = vec4(cas(cM, uv, px), 1.0); return; }
  bool onEdge = sM.a > 0.5;                                           // кромка силуэта: ступеньки в 1–2 px глубины сглаживаем вдоль кромки (направленно), а не размытием — детали рядом с кромкой остаются чёткими
  vec3 cNW = texture(uTex, uv + vec2(-1.0, 1.0) * px).rgb, cNE = texture(uTex, uv + vec2(1.0, 1.0) * px).rgb;
  vec3 cSW = texture(uTex, uv + vec2(-1.0, -1.0) * px).rgb, cSE = texture(uTex, uv + vec2(1.0, -1.0) * px).rgb;
  float lM = lm(cM), lNW = lm(cNW), lNE = lm(cNE), lSW = lm(cSW), lSE = lm(cSE);
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  if (!onEdge && lMax - lMin < max(uAAT.x, lMax * uAAT.y)) { o = vec4(cas(cM, uv, px), 1.0); return; }
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
  float red = max((lNW + lNE + lSW + lSE) * 0.25 * 0.125, 1.0 / 128.0);
  float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
  dir = clamp(dir * rcp, vec2(-6.0), vec2(6.0)) * px;
  vec3 a = 0.5 * (texture(uTex, uv + dir * (1.0 / 3.0 - 0.5)).rgb + texture(uTex, uv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 b = a * 0.5 + 0.25 * (texture(uTex, uv + dir * -0.5).rgb + texture(uTex, uv + dir * 0.5).rgb);
  float lB = lm(b);
  o = vec4(lB < lMin || lB > lMax ? a : b, 1.0);
}`;

  /* ШЕЙДЕРЫ: компиляция и сборка запускаются сразу для всех программ, а результат проверяется позже (progsWait → progFinish).
     Раньше каждая программа проверялась сразу после сборки (getShaderParameter/getProgramParameter ждут драйвер): на Windows/ANGLE 16 программ двух движков
     (зал + баночка, герой + пролёт) держали главный поток ≈ 250 мс при старте и ещё ≈ 50 мс при подъёме пролёта (журнал ?diag=1 владельца: loaf 677 мс «jar.js», Response.json.then 46 мс).
     Расширение KHR_parallel_shader_compile (его надо запросить ДО сборки) переводит сборку в параллельные потоки браузера; пока она идёт, страница живёт и прокручивается.
     Пока программа не принята (o.done), рисование не вызывается — draw возвращает «нечего показывать», как и до прихода кадров. Без расширения (Safari, старые браузеры) всё идёт как раньше, синхронно. */
  const IDXC = {w: 0, h: 0, a: null};          // кэш индексов сетки зала (см. buildGrid)
  function progBegin(gl, vs, fs) {
    try { gl.getExtension('KHR_parallel_shader_compile'); } catch (e) { /* — */ }
    const v = gl.createShader(gl.VERTEX_SHADER), f = gl.createShader(gl.FRAGMENT_SHADER), p = gl.createProgram();
    gl.shaderSource(v, vs); gl.compileShader(v); gl.shaderSource(f, fs); gl.compileShader(f);
    gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
    return {p, u: {}, v, f, done: false};
  }
  function progFinish(gl, o) {
    if (o.done) return o;
    if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) {
      if (!gl.getShaderParameter(o.v, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(o.v));
      if (!gl.getShaderParameter(o.f, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(o.f));
      throw new Error('link: ' + gl.getProgramInfoLog(o.p));
    }
    const n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(o.p, i); o.u[info.name] = gl.getUniformLocation(o.p, info.name); }
    o.done = true; return o;
  }
  /* ждём, пока браузер соберёт все программы (опрос COMPLETION_STATUS_KHR без блокировки); без расширения или при потере контекста — сразу */
  function progsWait(gl, list) {
    let ext = null; try { ext = gl.getExtension('KHR_parallel_shader_compile'); } catch (e) { ext = null; }
    if (!ext) return Promise.resolve();
    /* Третий проход (журнал владельца с физического ноутбука: «loaf 165–184 мс | jar-gl.js tick» при запуске второго движка во время прокрутки). Опрос готовности — синхронный запрос к процессу видеокарты:
       если она занята (рисует героя), главный поток ждёт её очереди. Раньше каждый опрос (раз в 6 мс) спрашивал ВСЕ программы подряд. Теперь: один запрос на опрос (спрашиваем только первую ещё не готовую,
       готовые не трогаем), интервал растёт 6 → 80 мс, пока идёт прокрутка — не чаще раза в 80 мс (компиляция идёт в фоне сама, лишний опрос лишь задерживает кадры). */
    return new Promise(res => {
      const t0 = Date.now(); let i = 0, n = 0;
      const tick = () => {
        let ok = true;
        try {
          if (gl.isContextLost()) return res();
          while (i < list.length && gl.getProgramParameter(list[i].p, ext.COMPLETION_STATUS_KHR)) i++;
          ok = i >= list.length;
        } catch (e) { return res(); }
        if (ok || Date.now() - t0 > 20000) return res();
        const sc = window.Astreya && window.Astreya.perf && window.Astreya.perf.scrolling && window.Astreya.perf.scrolling();
        setTimeout(tick, Math.max(sc ? 80 : 0, Math.min(80, 6 + n++ * 6)));
      };
      tick();
    });
  }
  const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  /* камера по дорожке: p → положение, оси (вперёд, вправо, вверх), фокусное. Дорожка плотная (591 отсчёт), между ними — линейно */
  function camTrack(tr) {
    const M = tr.p.length;
    function at(p, out) {
      const x = clamp(p, 0, 1) * (M - 1), i = Math.min(M - 2, Math.floor(x)), t = x - i;
      const pa = tr.pos[i], pb = tr.pos[i + 1], ta = tr.tgt[i], tb = tr.tgt[i + 1];
      const pos = [pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t, pa[2] + (pb[2] - pa[2]) * t];
      const tgt = [ta[0] + (tb[0] - ta[0]) * t, ta[1] + (tb[1] - ta[1]) * t, ta[2] + (tb[2] - ta[2]) * t];
      const f = norm([tgt[0] - pos[0], tgt[1] - pos[1], tgt[2] - pos[2]]);
      let upv = [0, 0, 1];                                                         // «верх» кадра: у дорожки пролёта к журналу (взгляд сверху вниз) он задан в каждом отсчёте — из вертикали его не вывести
      if (tr.up) { const ua = tr.up[i], ub = tr.up[i + 1]; upv = [ua[0] + (ub[0] - ua[0]) * t, ua[1] + (ub[1] - ua[1]) * t, ua[2] + (ub[2] - ua[2]) * t]; }
      const r = norm(cross(f, upv)), u = cross(r, f);
      const ja = tr.jar[i], jb = tr.jar[i + 1];
      const o = out || {};
      o.pos = pos; o.f = f; o.r = r; o.u = u; o.lens = tr.lens[i] + (tr.lens[i + 1] - tr.lens[i]) * t;
      o.jar = [ja[0] + (jb[0] - ja[0]) * t, ja[1] + (jb[1] - ja[1]) * t, ja[2] + (jb[2] - ja[2]) * t];
      o.yaw = tr.yaw[i] + (tr.yaw[i + 1] - tr.yaw[i]) * t;
      o.glow = tr.glow ? tr.glow[i] + (tr.glow[i + 1] - tr.glow[i]) * t : 0;
      return o;
    }
    /* вид: та же поза, но камера отодвинута назад вдоль оси взгляда на tr.back[i] (tools/jar-render/fly_soft.py). Позы КЛЮЧЕЙ берутся из at() — кадры нарисованы по исходной дорожке,
       а текущий кадр перепроецируется в вид: так ближний край книги в конце пролёта не раздувается и не откатывается («выпрыгивание вперёд»). Нет tr.back — вид совпадает с at() */
    function view(p, out) {
      const o = at(p, out);
      if (!tr.back) return o;
      const x = clamp(p, 0, 1) * (M - 1), i = Math.min(M - 2, Math.floor(x)), t = x - i, b = tr.back[i] + (tr.back[i + 1] - tr.back[i]) * t;
      if (b) { o.pos[0] -= o.f[0] * b; o.pos[1] -= o.f[1] * b; o.pos[2] -= o.f[2] * b; }
      return o;
    }
    return {at, view, M, raw: tr};
  }

  /* баночку на заставке нужно держать ровно по центру экрана: сдвигаем её вдоль оси «вверх» камеры (глубина не меняется — на экране это чистый сдвиг вверх на dv высоты кадра) */
  function liftJar(cam, dv, asp1, cz) {
    if (!dv) return;
    const q = [cam.jar[0] - cam.pos[0], cam.jar[1] - cam.pos[1], cam.jar[2] + cz - cam.pos[2]];
    const d = dv * 36 / cam.lens * (q[0] * cam.f[0] + q[1] * cam.f[1] + q[2] * cam.f[2]) * asp1;
    cam.jar[0] += cam.u[0] * d; cam.jar[1] += cam.u[1] * d; cam.jar[2] += cam.u[2] * d;
  }

  /* cfg: {portrait, track (дорожка камеры), phi (положения кадров по сценарию), grid: [w, h] — число ячеек сетки, stretch}
     возвращает null, если WebGL2 недоступен */
  function createHall(cv, cfg) {
    let gl = null;
    try {
      gl = cv.getContext('webgl2', {alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!cfg.preserve});
    } catch (e) { gl = null; }
    if (!gl) return null;
    let P0, P1, P2, P3, P4 = null;
    try { P1 = progBegin(gl, VS, FS); P2 = progBegin(gl, VS_Q, FS_Q); P3 = progBegin(gl, VS_Q, FS_AA); P0 = progBegin(gl, VS_Q, FS_BK); } catch (e) { console.warn('jar-gl:', e.message); return null; }
    if (cfg.sphere) { try { P4 = progBegin(gl, VS_Q, FS_S); } catch (e) { console.warn('jar-gl (sphere):', e.message); P4 = null; } }      // шар — необязательная часть: нет шейдера — кадры без него
    const progOk = () => P1.done && P2.done && P3.done && P0.done;
    /* промис: true — все программы приняты (можно рисовать), false — шейдеры не собрались (тот же исход, что раньше давал null из createHall); шар принимается отдельно */
    function progs() {
      return progsWait(gl, P4 ? [P1, P2, P3, P0, P4] : [P1, P2, P3, P0]).then(() => {
        try { [P1, P2, P3, P0].forEach(o => progFinish(gl, o)); } catch (e) { console.warn('jar-gl:', e.message); return false; }
        if (P4) { try { progFinish(gl, P4); } catch (e) { console.warn('jar-gl (sphere):', e.message); P4 = null; } }
        return true;
      });
    }
    const track = camTrack(cfg.track), Phi = cfg.phi, N = Phi.length, portrait = !!cfg.portrait;
    const asp = portrait ? [cfg.frameAspect || 9 / 16, 1] : [1, 1 / (cfg.frameAspect || 16 / 9)];
    const fAspect = cfg.frameAspect || (portrait ? 9 / 16 : 16 / 9);
    const NF = [0.1, 40], disp = cfg.track.dispRange || [0.08, 4];
    const keys = new Array(N).fill(null), lows = new Array(N).fill(null);        // keys — полноразмерные кадры рядом с положением; lows — уменьшенные копии всех кадров (всегда в видеопамяти: при быстрой прокрутке рядом всегда есть кадр)
    let gridK = 1, W = 0, H = 0, gw = 0, gh = 0, ibo = null, nIdx = 0, fb = [null, null], comp = null, comp2 = null, dead = false;
    const sph = {a: null, n: null, ready: false, m: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), cur: [0, 0], tune: cfg.sphereTune || [1.0, 0.45, 0.05], tune2: cfg.sphereTune2 || [0.45, 0.60, 0.9, 0.5]};     // живой шар: текстуры, поворот, курсор, настройки яркости
    let lastP = null;                                                                  // что было нарисовано последним (для перерисовки одного шара без перерисовки зала)
    const camL = {pos: [0, 0, 0], f: [0, 1, 0], r: [1, 0, 0], u: [0, 0, 1], lens: 36};
    const vao = gl.createVertexArray();

    function mkTex(filter, wrap) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? gl.NEAREST : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap || gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap || gl.CLAMP_TO_EDGE);
      return t;
    }
    function buildGrid(w, h) {
      if (w === gw && h === gh) return;
      gw = w; gh = h;
      /* индексы сетки (960×540 ячеек ≈ 12 МБ) строятся один раз на страницу: движок героя и движок пролёта берут один и тот же массив (раньше второй строил его заново при подъёме пролёта ≈ 30–55 мс) */
      let idx = IDXC.a && IDXC.w === gw && IDXC.h === gh ? IDXC.a : null, n = gw * gh * 6;
      if (!idx) {
        idx = new Uint32Array(n); n = 0;
        for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
          const a = j * (gw + 1) + i, b = a + 1, c = a + gw + 1, d = c + 1;
          idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d;
        }
        IDXC.w = gw; IDXC.h = gh; IDXC.a = idx;
      }
      nIdx = n;
      gl.bindVertexArray(vao);
      if (ibo) gl.deleteBuffer(ibo);
      ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
    }
    function mkFB() {
      const color = mkTex(gl.NEAREST), depth = mkTex(gl.NEAREST);
      gl.bindTexture(gl.TEXTURE_2D, color); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindTexture(gl.TEXTURE_2D, depth); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, W, H, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return {f, color, depth};
    }
    function setSize(w, h) {
      w = Math.max(2, w | 0); h = Math.max(2, h | 0);
      if (w === W && h === H) return;
      W = w; H = h;
      if (cv.width !== W) cv.width = W; if (cv.height !== H) cv.height = H;
      fb.forEach(f => { if (f) { gl.deleteFramebuffer(f.f); gl.deleteTexture(f.color); gl.deleteTexture(f.depth); } });
      fb = [mkFB(), mkFB()];
      if (comp) { gl.deleteFramebuffer(comp.f); gl.deleteTexture(comp.color); }
      if (comp2) { gl.deleteFramebuffer(comp2.f); gl.deleteTexture(comp2.color); comp2 = null; }
      if (P4) { const color = mkTex(gl.LINEAR); gl.bindTexture(gl.TEXTURE_2D, color); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); comp2 = {f, color}; }
      { const color = mkTex(gl.LINEAR); gl.bindTexture(gl.TEXTURE_2D, color); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); comp = {f, color}; }
      const g = cfg.grid || [480, 270], f = gridK;
      buildGrid(Math.max(30, Math.round(g[0] * f)), Math.max(20, Math.round(g[1] * f)));
    }
    /* слабая видеокарта: сетка вдвое реже (кромки чуть грубее, зато втрое меньше вершин) */
    function setGridScale(f) { gridK = f; const g = cfg.grid || [480, 270]; buildGrid(Math.max(30, Math.round(g[0] * f)), Math.max(20, Math.round(g[1] * f))); }

    /* кадр k: цвет и глубина (ImageBitmap / <img> / canvas) */
    function setKey(k, colorSrc, depthSrc, cw, ch, dw, dh) {
      dropKey(k);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      /* уменьшенные копии (mip) нужны, только если холст заметно мельче кадра (окно меньше 1920 px): иначе они лишь занимают память и время загрузки */
      const mip = W > 0 && W < 0.72 * (cw || colorSrc.width || colorSrc.naturalWidth);
      const c = mkTex(mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR), d = mkTex(gl.NEAREST);
      gl.bindTexture(gl.TEXTURE_2D, c); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, colorSrc); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindTexture(gl.TEXTURE_2D, d); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, depthSrc);
      keys[k] = {c, d, cw: cw || colorSrc.width || colorSrc.naturalWidth, ch: ch || colorSrc.height || colorSrc.naturalHeight, dw: dw || depthSrc.width || depthSrc.naturalWidth, dh: dh || depthSrc.height || depthSrc.naturalHeight};
    }
    function dropKey(k) { const e = keys[k]; if (!e) return; gl.deleteTexture(e.c); if (!e.shared) gl.deleteTexture(e.d); keys[k] = null; }      // shared — глубина принадлежит уменьшенной копии (одна и та же карта), её не удаляем
    const hasKey = k => !!keys[k];
    /* уменьшенная копия кадра k (цвет и глубина целыми пикселями, без мип-уровней): держится всегда; когда полного кадра нет, зал рисуется по ней — быстрая прокрутка не показывает ни «зубцов», ни скачков назад */
    function setLow(k, colorSrc, depthSrc, cw, ch, dw, dh) {
      dropLow(k);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      const c = mkTex(gl.LINEAR), d = mkTex(gl.NEAREST);
      gl.bindTexture(gl.TEXTURE_2D, c); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, colorSrc);
      gl.bindTexture(gl.TEXTURE_2D, d); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, depthSrc);
      lows[k] = {c, d, cw: cw || colorSrc.width, ch: ch || colorSrc.height, dw: dw || depthSrc.width, dh: dh || depthSrc.height};
    }
    function dropLow(k) { const e = lows[k]; if (!e) return; gl.deleteTexture(e.c); if (!(keys[k] && keys[k].d === e.d)) gl.deleteTexture(e.d); lows[k] = null; }
    /* полный кадр, у которого глубина та же, что у уменьшенной копии (карта глубины и так хранится в натуральном размере): грузим и держим в видеопамяти только цвет — вдвое меньше работы на кадр */
    function setKeyShared(k, colorSrc, cw, ch) {
      const lw = lows[k]; if (!lw) return false;
      dropKey(k);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      const mip = W > 0 && W < 0.72 * (cw || colorSrc.width);
      const c = mkTex(mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.bindTexture(gl.TEXTURE_2D, c); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, colorSrc); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
      keys[k] = {c, d: lw.d, shared: true, cw: cw || colorSrc.width, ch: ch || colorSrc.height, dw: lw.dw, dh: lw.dh};
      return true;
    }
    const hasLow = k => !!lows[k];
    const has = k => !!(keys[k] || lows[k]);

    const camS = {}, camT = {};
    let refOv = -1;                                                                  // регулятор нагрузки (js/jar.js) может временно уменьшить число шагов уточнения кромок (−1 — как в настройке)
    const refineN = () => { const o = window.__ASTREYA_GL_REFINE; return o !== undefined ? +o : refOv >= 0 ? refOv : (cfg.refine === undefined ? (portrait ? 14 : 20) : cfg.refine); };          // число шагов поиска пересечения на кромках (0 — прежний режим); __ASTREYA_GL_REFINE — только для сравнений
    const jScale = (cfg.track.jarScale || 0.02), jCz = (cfg.track.jarCenterZ || 0.057);
    function layer(i, k, t, sh) {
      const e = keys[k] || lows[k]; track.at(Phi[k], camS);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb[i].f); gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0); gl.clearDepth(1.0); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.disable(gl.BLEND);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      { const b = P0.u; gl.useProgram(P0.p);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, e.c); gl.uniform1i(b.uColor, 0);
        gl.uniform2f(b.uRes, W, H); gl.uniform2f(b.uAsp, asp[0], asp[1]); const cb = W / H; gl.uniform2f(b.uCover, Math.max(1, fAspect / cb), Math.max(1, cb / fAspect));
        gl.uniform3fv(b.uSF, camS.f); gl.uniform3fv(b.uSR, camS.r); gl.uniform3fv(b.uSU, camS.u); gl.uniform1f(b.uSL, camS.lens);
        gl.uniform3fv(b.uTF, camT.f); gl.uniform3fv(b.uTR, camT.r); gl.uniform3fv(b.uTU, camT.u); gl.uniform1f(b.uTL, camT.lens);
        gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); }
      gl.useProgram(P1.p); const u = P1.u;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, e.c); gl.uniform1i(u.uColor, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, e.d); gl.uniform1i(u.uDepth, 1);
      gl.uniform2i(u.uGrid, gw, gh); gl.uniform2i(u.uDSize, e.dw, e.dh); gl.uniform2f(u.uDisp, disp[0], disp[1]);
      gl.uniform3fv(u.uSP, camS.pos); gl.uniform3fv(u.uSF, camS.f); gl.uniform3fv(u.uSR, camS.r); gl.uniform3fv(u.uSU, camS.u); gl.uniform1f(u.uSL, camS.lens);
      gl.uniform3fv(u.uTP, camT.pos); gl.uniform3fv(u.uTF, camT.f); gl.uniform3fv(u.uTR, camT.r); gl.uniform3fv(u.uTU, camT.u); gl.uniform1f(u.uTL, camT.lens);
      gl.uniform2f(u.uAsp, asp[0], asp[1]);
      const ca = W / H;
      gl.uniform2f(u.uCover, Math.max(1, fAspect / ca), Math.max(1, ca / fAspect));
      gl.uniform2f(u.uNF, NF[0], NF[1]);
      gl.uniform2f(u.uTexSize, e.cw, e.ch);
      const sc = Math.max(W / e.cw, H / e.ch);                      // во сколько раз кадр растянут на холсте (cover)
      gl.uniform1f(u.uExpect, 1 / (sc * sc));
      gl.uniform1f(u.uStretch, cfg.stretch || 0.22);
      { const jk = sh.jk, R = 3.65 * jScale * jk, Hz = jCz * jk; let on = (cfg.shadowFrom === undefined || k < cfg.shadowFrom) ? (cfg.shadowAmount === undefined ? 1 : cfg.shadowAmount) : 0;
        if (on && cfg.veil) { const t = 1 - k / Math.max(1, cfg.veil * (N - 1)); if (t > 0) on *= 1 - (cfg.veilCut || 0) * t * t * (3 - 2 * t); }      // на кадрах под светлой завесой тень слабее: резкие края тени по геометрии не должны проявлять то, что завеса скрывает
        gl.uniform4f(u.uJ, camT.jar[0], camT.jar[1], camT.jar[2] + jCz, R); gl.uniform3f(u.uJS, on, Hz / R, cfg.contact === undefined ? 0.42 : cfg.contact); gl.uniform3fv(u.uCamP, camT.pos); }
      gl.uniform2i(u.uDSize, e.dw, e.dh); gl.uniform2f(u.uDisp, disp[0], disp[1]); gl.uniform1f(u.uEdge, cfg.edge === undefined ? 0.08 : cfg.edge);
      gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uRM, refineN());
      gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_INT, 0); gl.bindVertexArray(null);
    }

    /* шар: поверх готового кадра зала (comp), с учётом глубины обоих слоёв; target — холст (null) или промежуточный буфер для сглаживания */
    function paintSphere(target, f1) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, W, H); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      gl.useProgram(P4.p); const u = P4.u;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, comp.color); gl.uniform1i(u.uTex, 0);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, fb[0].depth); gl.uniform1i(u.uDA, 2);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, fb[f1].depth); gl.uniform1i(u.uDB, 3);
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, sph.a); gl.uniform1i(u.uSA, 4);
      gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, sph.n); gl.uniform1i(u.uSN, 5);
      gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uNF, NF[0], NF[1]); gl.uniform2f(u.uAsp, asp[0], asp[1]);
      const cb = W / H; gl.uniform2f(u.uCover, Math.max(1, fAspect / cb), Math.max(1, cb / fAspect));
      gl.uniform3fv(u.uCP, camL.pos); gl.uniform3fv(u.uCF, camL.f); gl.uniform3fv(u.uCR, camL.r); gl.uniform3fv(u.uCU, camL.u); gl.uniform1f(u.uCL, camL.lens);
      gl.uniform4f(u.uSph, cfg.sphere.c[0], cfg.sphere.c[1], cfg.sphere.c[2], cfg.sphere.r);
      gl.uniformMatrix3fv(u.uSM, false, sph.m); gl.uniform2f(u.uCur, sph.cur[0], sph.cur[1]); gl.uniform3fv(u.uTune, sph.tune); gl.uniform4fv(u.uTune2, sph.tune2);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function presentAA(tex) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(P3.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(P3.u.uTex, 0); gl.uniform2f(P3.u.uRes, W, H);
      gl.uniform2f(P3.u.uAAT, AAT[0], AAT[1]); gl.uniform1f(P3.u.uMode, lastP && lastP.useAA ? 1 : 0); gl.uniform1f(P3.u.uSharp, SHARP);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    /* только шар (зал не перерисовывается): положение шара/свет изменились, а камера стоит — дёшево (один проход) */
    function drawSphere() {
      if (dead || !W || !progOk() || !lastP || !lastP.sphereOn || !P4 || !P4.done || !sph.ready) return false;
      gl.bindVertexArray(vao);
      paintSphere(comp2.f, lastP.f1);
      presentAA(comp2.color);
      gl.bindVertexArray(null);
      return true;
    }
    function setSphereTex(a, n) {
      if (!P4 || dead) return false;
      const mk2 = img => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const ext = gl.getExtension('EXT_texture_filter_anisotropic'); if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 4);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); return t; };
      if (sph.a) gl.deleteTexture(sph.a); if (sph.n) gl.deleteTexture(sph.n);
      sph.a = mk2(a); sph.n = mk2(n); sph.ready = true;
      return true;
    }
    /* поворот шара (3×3, по столбцам; объект → мир), курсор (−1…1) для света */
    function setSphere(m, cx, cy) { if (m) sph.m.set(m); sph.cur[0] = cx || 0; sph.cur[1] = cy || 0; }

    /* какое положение реально рисовать для p. Если нужных кадров рядом ещё нет (быстрая прокрутка, кадры только догружаются), перепроецировать далёкие кадры нельзя: из-за огромного
       сдвига камеры получаются размазанные тёмные «пятна» (заполнитель тянет края кадра). Тогда показываем ближайший загруженный кадр как есть — чистая картинка, пока рядом не развернутся нужные */
    function plan(p) {
      if (dead || !W) return p;
      p = clamp(p, 0, 1);
      let lo = 0, hi = N - 1;
      if (p <= Phi[0]) { hi = 0; } else if (p >= Phi[N - 1]) { lo = N - 1; } else { while (hi - lo > 1) { const m = (lo + hi) >> 1; if (Phi[m] <= p) lo = m; else hi = m; } }
      const nxt = Math.min(N - 1, lo + 1);
      const u = lo + (nxt > lo ? clamp((p - Phi[lo]) / (Phi[nxt] - Phi[lo]), 0, 1) : 0);
      let a = lo, b = nxt;
      while (a >= 0 && !has(a)) a--;
      while (b < N && !has(b)) b++;
      const dA = a >= 0 ? u - a : 1e9, dB = b < N ? b - u : 1e9;
      if (dA > 1e8 && dB > 1e8) return p;
      if ((dA <= 2.001 && dB <= 2.001) || Math.min(dA, dB) <= 1.2) return p;
      return Phi[dA <= dB ? a : b];
    }

    /* рисует вид для положения p; rest ∈ [0,1] — «покой»: 1 — только ближайший кадр (пиксель в пиксель), 0 — плавное слияние двух.
       Возвращает {ka, kb, t} или null, если нужных кадров ещё нет */
    function draw(p, rest, aa, opt) {
      if (dead || !W || !progOk()) return null;
      const sh = {jk: (opt && opt.jk) || 1, lift: (opt && opt.lift) || 0};
      p = clamp(p, 0, 1);
      let lo = 0, hi = N - 1;
      if (p <= Phi[0]) { hi = 0; } else if (p >= Phi[N - 1]) { lo = N - 1; } else { while (hi - lo > 1) { const m = (lo + hi) >> 1; if (Phi[m] <= p) lo = m; else hi = m; } }
      let ka = lo, kb = Math.min(N - 1, lo + 1);
      if (!has(ka) || !has(kb)) {                                     // нужных кадров нет — ближайшие загруженные по обе стороны
        let a = lo, b = Math.min(N - 1, lo + 1);
        while (a >= 0 && !has(a)) a--;
        while (b < N && !has(b)) b++;
        ka = a >= 0 ? a : -1; kb = b < N ? b : -1;
        if (ka < 0 && kb < 0) return null;
        if (ka < 0) ka = kb; if (kb < 0) kb = ka;
      }
      let t = ka === kb ? 0 : clamp((p - Phi[ka]) / (Phi[kb] - Phi[ka]), 0, 1);
      const r = clamp(rest || 0, 0, 1);
      t = t * (1 - r) + (t < 0.5 ? 0 : 1) * r;
      (track.view || track.at)(p, camT); liftJar(camT, sh.lift, asp[1], jCz);
      const single = ka === kb || t <= 0.0005 || t >= 0.9995;
      const one = ka === kb ? ka : t <= 0.0005 ? ka : kb;
      const f1 = single ? 0 : 1;                                                 // кадр один (покой на кадре): второй слой не рисуем
      if (single) { layer(0, one, 0, sh); t = 0; } else { layer(0, ka, t, sh); layer(1, kb, t, sh); }
      const useAA = !!aa && !single, sphereOn = !!(P4 && sph.ready && comp2);
      gl.bindFramebuffer(gl.FRAMEBUFFER, comp.f); gl.viewport(0, 0, W, H); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      gl.useProgram(P2.p); const u = P2.u;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fb[0].color); gl.uniform1i(u.uCA, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fb[f1].color); gl.uniform1i(u.uCB, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, fb[0].depth); gl.uniform1i(u.uDA, 2);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, fb[f1].depth); gl.uniform1i(u.uDB, 3);
      gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uNF, NF[0], NF[1]); gl.uniform1f(u.uT, cfg.smoothBlend ? t * t * (3 - 2 * t) : t);          // пролёт: вес второго кадра идёт «ступенькой» (кубическая кривая): ближний ключ дольше держит картинку, дальний с его перепроекционной ошибкой (двоение краёв у близких предметов) не подмешивается раньше времени, на стыке ключей вес без излома
      gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3);
      for (const k of ['pos', 'f', 'r', 'u']) camL[k] = camT[k].slice(); camL.lens = camT.lens;
      lastP = {f1, useAA, sphereOn};
      lastP.useAA = useAA;
      if (sphereOn) paintSphere(comp2.f, f1);
      presentAA(sphereOn ? comp2.color : comp.color);
      gl.bindVertexArray(null);
      return {ka, kb, t: single ? (one === kb && ka !== kb ? 1 : 0) : t, single};
    }
    function destroy(keepContext) {
      dead = true;
      for (let k = 0; k < N; k++) { dropKey(k); dropLow(k); }
      fb.forEach(f => { if (f) { gl.deleteFramebuffer(f.f); gl.deleteTexture(f.color); gl.deleteTexture(f.depth); } });
      if (comp) { gl.deleteFramebuffer(comp.f); gl.deleteTexture(comp.color); }
      if (comp2) { gl.deleteFramebuffer(comp2.f); gl.deleteTexture(comp2.color); }
      if (sph.a) gl.deleteTexture(sph.a); if (sph.n) gl.deleteTexture(sph.n);
      if (ibo) gl.deleteBuffer(ibo); [P0, P1, P2, P3, P4].forEach(q => q && gl.deleteProgram(q.p));
      if (!keepContext) { try { const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); } catch (e) { /* — */ } }
    }
    return {gl, progs, setSize, setRefine(n) { refOv = n; }, setKey, setKeyShared, dropKey, hasKey, adoptDepth(k) { const e = keys[k]; if (e) e.shared = false; }, setLow, dropLow, hasLow, plan, draw, drawSphere, setSphereTex, setSphere, destroy, setGridScale, get sphereReady() { return !!(P4 && sph.ready); }, get hasSphere() { return !!P4; }, camAt: p => track.at(p, {}), keys, get size() { return [W, H]; }};
  }


  /* ---------------------------------------------------------------- баночка: спрайт без этикетки + этикетка в реальном времени ----------------------------------------------------------------
     Спрайт баночки (Blender, слой «jar», этикетка выключена) выровнен по положению баночки в мире и по текущей камере; надписи этикетки рисуются поверх по настоящей геометрии:
     для каждого пикселя спрайта луч камеры пересекается с цилиндром корпуса (радиус 3,65 см, этикетка по высоте 0,9…3,2 см), по точке попадания берётся маска надписей label.png,
     а поворот баночки — это просто угол в формуле. Поэтому вращение плавное при любом положении прокрутки, а надписи резкие на любом размере (маска 4096 px по окружности). */
  const VS_J = `#version 300 es
precision highp float;
uniform vec4 uRect;            // куда рисовать спрайт: левый верхний угол и размер в долях кадра
uniform float uShear;          // наклон оси баночки относительно кадра спрайта: верх сдвигается по горизонтали на uShear долей высоты рамки (в долях ширины кадра)
out vec2 vUv; out vec2 vFr;
void main() {
  vec2 c = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
  vUv = c;
  vFr = uRect.xy + uRect.zw * c;
  vFr.x += uShear * (1.0 - c.y) * uRect.w;
  gl_Position = vec4(vFr.x * 2.0 - 1.0, 1.0 - vFr.y * 2.0, 0.0, 1.0);
}`;

  const FS_J = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D uSprite; uniform sampler2D uLabel;
uniform float uW;              // вес спрайта (смешивание двух соседних кадров)
uniform vec2 uAsp;             // размеры кадра в долях большей стороны
uniform vec3 uCP, uCF, uCR, uCU; uniform float uCL;      // камера
uniform vec3 uJar; uniform float uYaw, uScale;             // основание баночки, поворот (рад), метров в сантиметре модели
uniform float uInk;            // насколько чернила темнят корпус на полном покрытии (множитель яркости)
uniform float uInkOn;
uniform vec2 uBias;            // смещение уровня мип-карт (спрайт, этикетка): меньше нуля — чётче, но больше риск мерцания кромок
uniform vec4 uHK;              // рамка спрайта в кадре, с которого он снят (кадр зала), долями кадра
uniform float uFz;             // 1 — пролёт: надпись ложится в системе кадра спрайта (камера и баночка — как в кадре зала), поэтому не искажается при полёте камеры
in vec2 vUv; in vec2 vFr;
out vec4 o;
const float R = 3.65, ZMIN = 0.5, ZMAX = 3.35, H = 3.6, TAU = 6.28318530718;
void main() {
  vec4 s = texture(uSprite, vUv, uBias.x);
  vec3 c = s.rgb;
  if (uInkOn > 0.5 && s.a > 0.002) {
    vec2 n = (uFz > 0.5 ? uHK.xy + vUv * uHK.zw : vFr) - 0.5;
    float k = 36.0 / uCL;
    vec3 d = normalize(uCF + uCR * (n.x * k * uAsp.x) + uCU * (-n.y * k * uAsp.y));
    vec2 oc = uCP.xy - uJar.xy;
    float r = R * uScale;
    float a = dot(d.xy, d.xy), b = 2.0 * dot(oc, d.xy), cc = dot(oc, oc) - r * r;
    float disc = b * b - 4.0 * a * cc;
    if (disc > 0.0 && a > 1e-8) {
      float t = (-b - sqrt(disc)) / (2.0 * a);
      vec3 hit = uCP + d * t;
      float zl = (hit.z - uJar.z) / uScale;
      if (zl > ZMIN && zl < ZMAX) {
        float th = atan(hit.y - uJar.y, hit.x - uJar.x) - uYaw;
        float u = fract(th / TAU);
        float ink = texture(uLabel, vec2(u, 1.0 - zl / H), uBias.y).r;
        c *= mix(1.0, uInk, ink);
      }
    }
  }
  o = vec4(c, s.a) * uW;
}`;

  /* мягкая тень «парящей» баночки на заставке: тёмное размытое пятно под ней (рисуется ПОД спрайтом — только там, где баночка ещё не закрыла пиксель) — без неё баночка на ровном молочном фоне выглядит вырезанной картинкой */
  const FS_G = `#version 300 es
precision highp float;
uniform float uA;
in vec2 vUv;
out vec4 o;
void main() {
  vec2 d = (vUv - 0.5) * 2.0;
  float r = length(d);
  float a = uA * exp(-3.4 * r * r) * (1.0 - smoothstep(0.62, 1.0, r));
  o = vec4(vec3(0.30, 0.21, 0.14) * a, a);
}`;

  /* мягкое тёплое свечение вокруг баночки на заставке (рисуется ПОД спрайтом и только там, где баночка не закрывает фон): баночка не «тонет» в бежевом, у неё есть светлый ореол */
  const FS_H = `#version 300 es
precision highp float;
uniform float uA;
in vec2 vUv;
out vec4 o;
void main() {
  vec2 d = (vUv - 0.5) * 2.0;
  float r = length(d);
  float a = uA * exp(-2.6 * r * r) * (1.0 - smoothstep(0.7, 1.0, r));
  o = vec4(vec3(1.0, 0.972, 0.905) * a, a);
}`;

  function createJar(cv, cfg) {
    let gl = null;
    try { gl = cv.getContext('webgl2', {alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!cfg.preserve}); } catch (e) { gl = null; }
    if (!gl) return null;
    let PJ, PG, PH;
    try { PJ = progBegin(gl, VS_J, FS_J); PG = progBegin(gl, VS_J, FS_G); PH = progBegin(gl, VS_J, FS_H); } catch (e) { console.warn('jar-gl (jar):', e.message); return null; }
    const progs = () => progsWait(gl, [PJ, PG, PH]).then(() => { try { [PJ, PG, PH].forEach(o => progFinish(gl, o)); return true; } catch (e) { console.warn('jar-gl (jar):', e.message); return false; } });
    const track = cfg.track.at ? cfg.track : camTrack(cfg.track), Phi = cfg.phi, N = Phi.length, portrait = !!cfg.portrait;
    const fAspect = cfg.frameAspect || (portrait ? 9 / 16 : 16 / 9);
    const asp = portrait ? [fAspect, 1] : [1, 1 / fAspect];
    const rects = cfg.rects, raw = track.raw, scale = raw.jarScale || 0.02, cz = raw.jarCenterZ || 0.057;
    const BIAS = cfg.bias || [-0.6, -0.4];                                           // спрайт и этикетка читаются чуть резче (замеры: края круче на ≈20 %, мерцания кромок в движении нет)
    const sprites = new Array(N).fill(null), lowSp = new Array(N).fill(null);        // lowSp — уменьшенные копии всех спрайтов (всегда в видеопамяти, как lows у зала)
    const spr = k => sprites[k] || lowSp[k];
    let label = null, W = 0, H = 0, dead = false;
    const vao = gl.createVertexArray();
    const mk = (filter) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    function setSize(w, h) { w = Math.max(2, w | 0); h = Math.max(2, h | 0); if (w === W && h === H) return; W = w; H = h; if (cv.width !== W) cv.width = W; if (cv.height !== H) cv.height = H; }
    function setSprite(k, src) {
      dropSprite(k);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      const t = mk(gl.LINEAR_MIPMAP_LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
      sprites[k] = t;
    }
    function dropSprite(k) { if (sprites[k]) { gl.deleteTexture(sprites[k]); sprites[k] = null; } }
    function setSpriteLow(k, src) {
      dropSpriteLow(k);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      const t = mk(gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
      lowSp[k] = t;
    }
    function dropSpriteLow(k) { if (lowSp[k]) { gl.deleteTexture(lowSp[k]); lowSp[k] = null; } }
    const hasSpriteLow = k => !!lowSp[k];
    function setLabel(src) {
      if (label) gl.deleteTexture(label);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      label = mk(gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
      const ext = gl.getExtension('EXT_texture_filter_anisotropic'); if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    }
    const hasSprite = k => !!sprites[k];

    function proj(cam, P) {            // точка мира → доли кадра (x вправо, y вниз) и глубина
      const q = [P[0] - cam.pos[0], P[1] - cam.pos[1], P[2] - cam.pos[2]];
      const zt = q[0] * cam.f[0] + q[1] * cam.f[1] + q[2] * cam.f[2];
      const xt = q[0] * cam.r[0] + q[1] * cam.r[1] + q[2] * cam.r[2], yt = q[0] * cam.u[0] + q[1] * cam.u[1] + q[2] * cam.u[2];
      const S = 36 / cam.lens * zt;
      return {u: 0.5 + xt / (S * asp[0]), v: 0.5 - yt / (S * asp[1]), z: zt};
    }
    const camP = {}, camK = {};
    const center = cam => [cam.jar[0], cam.jar[1], cam.jar[2] + cz];
    /* где рисовать спрайт кадра k при камере p (общий случай — заставка): рамка переносится так, чтобы центр баночки встал на проекцию её настоящего центра, а размер изменился во столько же раз, во сколько изменился бы размер самой баночки */
    function place(k, cp, jk) {
      track.at(Phi[k], camK);
      const ck = proj(camK, center(camK)), cc = proj(cp, center(cp));
      const rho = (cp.lens / cc.z) / (camK.lens / ck.z), r = rects[k];            // jk — во сколько раз баночка уменьшена на заставке (см. js/jar.js)
      const cx = r[0] + r[2] / 2, cy = r[1] + r[3] / 2;
      let w = r[2] * rho, h = r[3] * rho, x = cc.u + (cx - ck.u) * rho - w / 2, y = cc.v + (cy - ck.v) * rho - h / 2;
      if (jk && jk !== 1) {                                                                       // уменьшение вокруг центра баночки на экране (в заставке она парит), как если бы она стала меньше физически
        x = cc.u + (x - cc.u) * jk; y = cc.v + (y - cc.v) * jk; w *= jk; h *= jk;
      }
      return [x, y, w, h];
    }
    /* Пролёт: баночка — спрайт кадра зала, жёстко привязанный к подиуму. Рамку спрайта переносим по настоящим экранным границам баночки при камере p: левый и правый край на высоте центра, низ — ближняя кромка основания,
       верх — дальняя кромка крышки (всё считается по размерам баночки, поэтому при взгляде сверху и у края кадра спрайт растягивается и по ширине, и по высоте ровно так, как «растёт» настоящая баночка).
       Проверено по настоящим рендерам баночки на ключах пролёта: границы совпадают с точностью до 0,3–4 % (прежнее положение «по центру» давало до 12 %: баночка висела над подиумом, а тёмный провал в нём оставался открытым). */
    function ext(cam) {
      const dx = cam.pos[0] - cam.jar[0], dy = cam.pos[1] - cam.jar[1], d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, sx = -uy, sy = ux, Rj = 3.65 * scale, j = cam.jar, zc = j[2] + cz;
      const L = proj(cam, [j[0] - Rj * sx, j[1] - Rj * sy, zc]), Rr = proj(cam, [j[0] + Rj * sx, j[1] + Rj * sy, zc]), B = proj(cam, [j[0] + Rj * ux, j[1] + Rj * uy, j[2]]), T = proj(cam, [j[0] - Rj * ux, j[1] - Rj * uy, j[2] + 2 * cz]);
      return {l: Math.min(L.u, Rr.u), r: Math.max(L.u, Rr.u), b: B.v, t: T.v};
    }
    /* наклон оси баночки на экране: tan угла между осью (центр основания → центр крышки) и вертикалью кадра, в одинаковых единицах по обеим осям */
    function axisTan(cam) {
      const j = cam.jar, B = proj(cam, [j[0], j[1], j[2]]), T = proj(cam, [j[0], j[1], j[2] + 2 * cz]);
      return ((T.u - B.u) * asp[0]) / (((B.v - T.v) * asp[1]) || 1e-6);
    }
    /* спрайт снят при камере ключа k: ось в нём наклонена на tk; при текущей камере она наклонена на tc. Разницу добираем сдвигом верха (shear) — иначе при повороте камеры баночка стоит «прямо», а подиум и стол уходят в перспективу */
    function shearFor(k, cp) {
      track.at(Phi[k], camK); const tk = axisTan(camK), tc = axisTan(cp), d = (tc - tk) / (1 + tc * tk);
      return d * asp[1] / asp[0];
    }
    function placeFrozen(k, cp) {
      track.at(Phi[k], camK); const ek = ext(camK), ec = ext(cp), r = rects[k];
      const sx = (ec.r - ec.l) / (ek.r - ek.l), sy = (ec.b - ec.t) / (ek.b - ek.t);
      return [ec.l + (r[0] - ek.l) * sx, ec.t + (r[1] - ek.t) * sy, r[2] * sx, r[3] * sy];
    }
    /* рисует баночку для положения p; pair = {ka, kb, t} из hall.draw (те же кадры и доля), чтобы баночка и зал смешивались одинаково */
    function draw(p, pair, opt) {
      if (dead || !W || !PJ.done || !PG.done || !PH.done) return false;
      opt = opt || {};
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (!pair) return false;
      if (opt.skip) return true;                                                  // баночка запечена в ключи пролёта: холст очищен, рисовать нечего (положение для живой книги даёт proj)
      let ka = pair.ka, kb = pair.kb, t = pair.t;
      if (opt.fixed >= 0) { ka = kb = opt.fixed; t = 0; }                       // один спрайт на весь путь (пролёт: тот же спрайт, что у героя; камера лишь переносит и масштабирует его)
      if (!spr(ka) && !spr(kb)) {                       // нужных спрайтов ещё нет — ближайший загруженный
        let best = -1, bd = 1e9;
        for (let k = 0; k < N; k++) if (spr(k)) { const d = Math.abs(Phi[k] - p); if (d < bd) { bd = d; best = k; } }
        if (best < 0) return false;
        ka = kb = best; t = 0;
      } else if (!spr(ka)) { ka = kb; t = 0; } else if (!spr(kb)) { kb = ka; t = 0; }
      (track.view || track.at)(p, camP); liftJar(camP, opt.lift, asp[1], cz);
      gl.useProgram(PJ.p); const u = PJ.u;
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.DEPTH_TEST);
      gl.uniform2f(u.uAsp, asp[0], asp[1]);
      gl.uniform3fv(u.uCP, camP.pos); gl.uniform3fv(u.uCF, camP.f); gl.uniform3fv(u.uCR, camP.r); gl.uniform3fv(u.uCU, camP.u); gl.uniform1f(u.uCL, camP.lens);
      const jk = opt.jk || 1;
      gl.uniform3f(u.uJar, camP.jar[0], camP.jar[1], camP.jar[2] + cz * (1 - jk)); gl.uniform1f(u.uYaw, camP.yaw * Math.PI / 180); gl.uniform1f(u.uScale, scale * jk);       // баночка уменьшена вокруг своего центра (в заставке она парит в воздухе): основание поднимается
      gl.uniform1f(u.uInk, opt.ink || cfg.ink || 0.43); gl.uniform1f(u.uInkOn, label && opt.label !== false ? 1 : 0);
      gl.uniform2f(u.uBias, BIAS[0], BIAS[1]);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, label || spr(ka)); gl.uniform1i(u.uLabel, 1);
      gl.bindVertexArray(vao);
      const items = ka === kb ? [[ka, 1]] : [[ka, 1 - t], [kb, t]];
      for (const [k, w] of items) {
        if (w <= 0.0005) continue;
        let rc;
        if (opt.base) {                                                                          // пролёт: рамка по настоящим границам баночки, надпись — в системе кадра спрайта (камера и положение баночки как в кадре зала): не искажается и не «плывёт»
          rc = placeFrozen(k, camP);
          gl.uniform3fv(u.uCP, camK.pos); gl.uniform3fv(u.uCF, camK.f); gl.uniform3fv(u.uCR, camK.r); gl.uniform3fv(u.uCU, camK.u); gl.uniform1f(u.uCL, camK.lens);
          gl.uniform3f(u.uJar, camK.jar[0], camK.jar[1], camK.jar[2]); gl.uniform1f(u.uYaw, camK.yaw * Math.PI / 180);
          const hk = rects[k]; gl.uniform4f(u.uHK, hk[0], hk[1], hk[2], hk[3]); gl.uniform1f(u.uFz, 1);
        } else { rc = place(k, camP, jk); gl.uniform1f(u.uFz, 0); }
        gl.uniform4f(u.uRect, rc[0], rc[1], rc[2], rc[3]); gl.uniform1f(u.uW, w); gl.uniform1f(u.uShear, opt.base ? shearFor(k, camP) : 0);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, spr(k)); gl.uniform1i(u.uSprite, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (opt.ground > 0.002) {                                                                // размеры и положение — по настоящим размерам баночки (не по рамке спрайта: она «дышит» при повороте)
        const cc = proj(camP, center(camP)), S = 36 / camP.lens * cc.z, Rj = 3.65 * scale * jk / S, bj = cz * jk / (S * asp[1]);
        const wu = 2.24 * Rj / asp[0], hv = 0.19 * wu * fAspect, cx = cc.u + 0.07 * wu, cy = cc.v + bj + 0.24 * bj + hv / 2;
        gl.useProgram(PG.p); gl.blendFuncSeparate(gl.ONE_MINUS_DST_ALPHA, gl.ONE, gl.ONE_MINUS_DST_ALPHA, gl.ONE);
        gl.uniform4f(PG.u.uRect, cx - wu / 2, cy - hv / 2, wu, hv); gl.uniform1f(PG.u.uA, opt.ground);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (opt.halo > 0.002) {                                                                  // свечение: круг вокруг баночки, в 2,4 раза шире её корпуса
        const cc = proj(camP, center(camP)), S = 36 / camP.lens * cc.z, Rj = 3.65 * scale * jk / S;
        const wu = 4.8 * Rj / asp[0], hv = wu * fAspect * 0.82;
        gl.useProgram(PH.p); gl.blendFuncSeparate(gl.ONE_MINUS_DST_ALPHA, gl.ONE, gl.ONE_MINUS_DST_ALPHA, gl.ONE);
        gl.uniform4f(PH.u.uRect, cc.u - wu / 2, cc.v - hv / 2, wu, hv); gl.uniform1f(PH.u.uA, opt.halo);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.bindVertexArray(null); gl.disable(gl.BLEND);
      return true;
    }
    function destroy(keepContext) { dead = true; for (let k = 0; k < N; k++) { dropSprite(k); dropSpriteLow(k); } if (label) gl.deleteTexture(label); gl.deleteProgram(PJ.p); gl.deleteProgram(PG.p); gl.deleteProgram(PH.p); if (!keepContext) { try { const e = gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); } catch (er) { /* — */ } } }
    return {gl, progs, setSize, setSprite, dropSprite, hasSprite, setSpriteLow, dropSpriteLow, hasSpriteLow, setLabel, draw, destroy, place, proj};
  }

  A.ArchGL = {createHall, createJar, camTrack};
})();
