#!/usr/bin/env python3
"""Раскладка вещей на полке за столом (страница «Новости») → src/news-room.json — единый источник и для рендера стены (tools/news-assets/news_wall.py: тени вещей на штукатурке), и для самих вещей:
src/pages/news.js строит из этих чисел настоящие трёхмерные объекты (CSS-3D: полка, книги, ваза, шар, ветка с листьями), а не картинку на стене.

Единицы — px плоскости сцены (1 px = 0,5 мм; 200 px = 10 см), оси как в CSS: x — на восток (вправо), y — на юг (к зрителю, от стены), z — вверх; ось x = ось стола, y = 0 — плоскость стены, z = 0 — пол.
Запуск: python3 tools/news-assets/news_room_layout.py  (ничего не рендерит; результат детерминирован — seed фиксирован)."""
import json, math, os, random

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
U = 200.0; K = .80                                   # K — размер вещей (1 = ваза 25 см)
rnd = random.Random(11)
SHELF_Z = 2.6 * U                                    # верх постамента: 26 см от пола (U = 10 см)
shelf = {'x0': 3.0 * U, 'x1': 8.3 * U, 'd': 2.0 * U, 'top': SHELF_Z, 'th': SHELF_Z}      # цоколь-постамент из травертина: стоит на полу (th = высота: от пола до верха)

# стопка книг: (цвет, ширина, глубина, толщина, поворот°, сдвиг по x); без текста
BK = [('ivory', 2.05, 2.65, .22, 0.0, .00), ('terra', 2.0, 2.6, .17, 3.0, .08), ('sand', 1.95, 2.55, .15, -3.5, -.06), ('navy', 1.9, 2.5, .19, 2.0, .04)]      # снизу вверх: слоновая кость (ткань), терракота (кожа), песок (ткань), синий лён с тиснением; корешками к зрителю
books = []; z = SHELF_Z; cx = 5.75 * U; cy = 1.0 * U
for col, w, d, th, rot, ox in BK:
    books.append({'c': col, 'x': cx + ox * K * U, 'y': cy, 'z': z, 'w': w * K * U, 'd': d * K * U, 'h': th * K * U, 'rot': rot}); z += th * K * U

PROF = [(.5, 0), (.58, .05), (.82, .32), (1.0, .78), (1.04, 1.18), (.9, 1.62), (.62, 1.98), (.42, 2.24), (.38, 2.42), (.45, 2.52), (.40, 2.56)]
vase = {'x': 3.95 * U, 'y': cy, 'z': SHELF_Z, 'prof': [[r * K * U, h * K * U] for r, h in PROF]}
ball = {'x': 7.35 * U, 'y': cy, 'r': .62 * K * U, 'z': SHELF_Z}

# ветка: 5 тонких стеблей из горловины вазы (каждый — 4 прямых отрезка по кривой, к концу тоньше), на стеблях — листья на черешках: основание черешка лежит НА стебле, лист сидит на конце черешка,
# на конце каждого стебля — верхушечный лист. Ни одного листа без стебля: у каждого листа есть точка на стебле (st) и черешок (длина .22 от листа).
M = (vase['x'], vase['y'], SHELF_Z + vase['prof'][-1][1] - 24)       # стебли начинаются чуть ниже обреза горловины — выходят из отверстия
def add(a, b): return [a[i] + b[i] for i in range(3)]
def mul(a, k): return [x * k for x in a]
def norm(a): l = math.sqrt(sum(x * x for x in a)) or 1; return [x / l for x in a]
def cross(a, b): return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
leaves = []; stems = []; petioles = []
PET = .22                                                            # длина черешка в долях длины листа
for ang, ln, ty in [(-36, 520, .06), (-14, 650, .03), (5, 720, .0), (23, 620, .04), (42, 500, .08)]:
    a = math.radians(ang)
    def P(t): return add(M, [ln * (math.sin(a) * t * (1 + .25 * t)), ln * ty * t, ln * (math.cos(a) * t - .42 * t * t * abs(math.sin(a)))])
    NS = 4
    for k in range(NS):                                              # стебель: отрезки, сужаются к концу (≈ 5 мм у горловины → 2,5 мм у кончика)
        t0, t1 = k / NS, (k + 1) / NS; p0, p1 = P(t0), P(t1); th = 10 - 5 * t0
        stems.append({'p': [round(v, 1) for v in add(p0, [-th / 2, 0, 0])], 'a': [round(th, 1), 0, 0], 'b': [round(p1[i] - p0[i], 1) for i in range(3)]})
    ts = [.30 + .62 * j / 10 for j in range(11)] + [1.0]
    for i, t in enumerate(ts):
        base = P(t); tan = norm([P(min(1, t + .02))[i2] - P(max(0, t - .02))[i2] for i2 in range(3)])
        if t >= 1.0: u = tan                                         # верхушечный лист — продолжение стебля
        else:
            side = 1 if i % 2 == 0 else -1; out = mul(norm(cross(tan, [0, 1, 0])), side)
            u = norm(add(add(mul(tan, .62), mul(out, .7 + .2 * rnd.random())), [0, 0, .22]))
        nrm = norm([rnd.uniform(-.35, .35), .8 + .2 * rnd.random(), rnd.uniform(-.3, .3)])   # плоскость листа смотрит в основном на зрителя, у каждого — свой наклон
        v = norm(cross(nrm, u)); u = norm(cross(v, nrm))
        L = (120 - 50 * t) * (.85 + .3 * rnd.random()) * (1.1 if t >= 1.0 else 1); W = L * (.34 + .08 * rnd.random())
        o = add(base, mul(u, PET * L))                               # основание листа — на конце черешка
        leaves.append({'p': [round(o[j] - v[j] * W / 2, 1) for j in range(3)], 'a': [round(v[j] * W, 1) for j in range(3)], 'b': [round(u[j] * L, 1) for j in range(3)], 'h': round(rnd.uniform(-1, 1), 2), 'st': [round(c, 1) for c in base]})
        petioles.append({'p': [round(base[j] - v[j] * 1.5, 1) for j in range(3)], 'a': [round(v[j] * 3, 1) for j in range(3)], 'b': [round(u[j] * PET * L, 1) for j in range(3)]})
layout = {'shelf': shelf, 'books': books, 'vase': vase, 'ball': ball, 'leaves': leaves, 'stems': stems, 'petioles': petioles, 'skirt': {'h': 1.2 * U, 'd': 24.0}, 'wallY': 1000, 'light': [-.696, .544, .469]}
out = os.path.join(ROOT, 'src', 'news-room.json')
json.dump(layout, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('записано', out, '— книг', len(books), 'листьев', len(leaves), 'стеблей', len(stems), '%d байт' % os.path.getsize(out))
