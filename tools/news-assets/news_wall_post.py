#!/usr/bin/env python3
"""Постобработка стены за столом (news_wall.py) → assets/news/wall.webp (4000×1600) и wall-m.webp (1600×640).

  python3 tools/news-assets/news_wall_post.py сырой_пк.png [сырой_телефон.png] [--out DIR] [--png файл.png]

Сырой кадр — ортогональный вид под 36° сверху, высота кадра = 12·cos 36° ед. (4000×1295): здесь он растягивается по вертикали на 1/cos 36° до плоскости 6000×2400 px (4000×1600) — тем самым точки стены ложатся как при виде спереди,
а вещи на полке при стартовом наклоне камеры CSS (54°) выглядят так, как должны. Если дан второй кадр (компоновка для телефона: вещи сдвинуты влево, NW_DX=-4…-5), из него делается wall-m.webp, иначе wall-m — уменьшенный первый.
Цвет — тот же приём и те же целевые, что у пола и стола (tools/showroom-assets/news/table_glass_post.py → grade: Lab, a/b к целевым, яркость к L ≈ 74–78): стена и пол лежат в одной гамме сайта.
Падение света: стена темнее у пола (затенение угла стена — пол, ≈ −9 % на нижних 30 см, мягко сходит к 1 на высоте 50 см), к верху — на пару процентов светлее; слева (ближе к окну) чуть светлее, справа чуть темнее.
Файл кодируется ОДИН раз из 16-битного рендера (без промежуточных webp/jpeg): 16 бит → float → Lab → тон по высоте → одно масштабирование (Lanczos) → лёгкая нерезкая маска → микрошум против бандинга → WebP.
Качество не ниже q88 (цель: wall ≲ 1 МБ, wall-m ≲ 350 КБ; если не помещается — остаётся q88, вес больше)."""
import os, sys, io
import numpy as np, cv2
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'showroom-assets', 'news'))
a = sys.argv[1:]; opts = {}; pos = []; i = 0
while i < len(a):
    if a[i] in ('--out', '--png'): opts[a[i]] = a[i + 1]; i += 2
    else: pos.append(a[i]); i += 1
SRC = pos[0] if pos else '/tmp/news_wall_raw.png'; SRC_M = pos[1] if len(pos) > 1 else None; OUT = opts.get('--out', os.path.join(ROOT, 'assets', 'news'))
os.environ.setdefault('PG_L', '77.0'); os.environ.setdefault('PG_B', '12.0'); os.environ.setdefault('PG_A', '2.0')      # средняя светлота и тёплота кадра: стена чуть светлее и теплее пола у стола
sys.argv = [sys.argv[0]]
import table_glass_post as PG
_f = lambda k, d: float(os.environ.get(k, d))
WALL_H_UNITS = 12.0


def smooth(x, e0, e1):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)


def light_falloff(g):
    """тон по высоте и по ширине: у пола — затенение угла (−9 %), выше — ровно, у верха +2 %; слева (окно) светлее, справа темнее (±3 %). Умножение светлоты в Lab"""
    h, w = g.shape[:2]; z = (1 - (np.arange(h, dtype=np.float32) + .5) / h) * WALL_H_UNITS; x = (np.arange(w, dtype=np.float32) + .5) / w
    mz = .91 + .09 * smooth(z, 0.0, 5.0) + .02 * smooth(z, 4.0, 11.0); mx = 1.03 - .06 * smooth(x, 0.0, 1.0)
    lab = PG.lab_of(g); lab[..., 0] = np.clip(np.maximum(lab[..., 0], 44.0) * (mz[:, None] * mx[None, :]), 0, 100)          # под полкой и вещами стена в глухой тени (рендер там почти чёрный): ниже L = 44 не опускаем — эти места закрыты самими вещами, а из-за пятна «чёрных» пикселей кромка предмета не должна светиться
    return np.clip(cv2.cvtColor(lab, cv2.COLOR_LAB2RGB), 0, 1)


def ref_lit(raw):
    """средние Lab кадра по освещённым пикселям (L > 35): чёрные места под полкой и вещами (их всё равно закрывают сами вещи) не тянут тон к тёмному"""
    lab = PG.lab_of(raw); m = lab[..., 0] > 35; return dict(L=float(lab[..., 0][m].mean()), a=float(lab[..., 1][m].mean()), b=float(lab[..., 2][m].mean()))


def encode(g, name, w, h, lim, rng):
    im = PG.to_pil(g, w, h)                                                    # одно масштабирование (Lanczos): по высоте — ещё и растяжение 1/cos
    arr = np.asarray(im).astype(np.float32) + rng.normal(0, .35, (h, w, 1)).astype(np.float32); im = Image.fromarray(np.clip(arr + .5, 0, 255).astype(np.uint8))
    best = None
    for q in (94, 92, 90, 88):
        buf = io.BytesIO(); im.save(buf, 'WEBP', quality=q, method=6, sns_strength=int(_f('PG_SNS', 70)), filter_strength=int(_f('PG_FILT', 30)), filter_sharpness=0, segments=4, exact=False)
        kb = len(buf.getvalue()) / 1024; best = (q, buf.getvalue(), kb)
        if kb <= lim: break
    q, data, kb = best; os.makedirs(OUT, exist_ok=True); open(os.path.join(OUT, name), 'wb').write(data)
    dec = Image.open(io.BytesIO(data)).convert('RGB'); ps, ss = PG.psnr_ssim(im.convert('RGB'), dec)
    print('%-14s %dx%d  q%d  %.0f КБ (цель ≤ %d)  PSNR %.1f дБ  SSIM %.4f' % (name, w, h, q, kb, lim, ps, ss))


def main():
    rng = np.random.default_rng(9)
    raw = PG.load(SRC); print('сырой:', PG.stats(PG.lab_of(raw)), '%dx%d' % (raw.shape[1], raw.shape[0]))
    g = light_falloff(PG.grade(raw, ref_lit(raw))); print('после:', PG.stats(PG.lab_of(g)))
    if opts.get('--png'): cv2.imwrite(opts['--png'], (g[..., ::-1] * 255 + .5).astype(np.uint8))
    encode(g, 'wall.webp', 4000, 1600, 1000, rng)
    if SRC_M:
        rm = PG.load(SRC_M); gm = light_falloff(PG.grade(rm, ref_lit(rm))); print('телефон:', PG.stats(PG.lab_of(gm)), '%dx%d' % (rm.shape[1], rm.shape[0]))
    else: gm = g
    encode(gm, 'wall-m.webp', 1600, 640, 350, rng)


if __name__ == '__main__':
    main()
