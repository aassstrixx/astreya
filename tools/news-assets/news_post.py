#!/usr/bin/env python3
"""Постобработка рендеров страницы «Новости» (news_wall.py, news_still.py) → assets/news/*.webp. Цвет — тот же приём, что у пола и стола (table_glass_post.grade, Lab к целевым гаммы сайта):
средние для сдвига берутся ОДИН раз из кадра стены (tools/news-assets/news_grade_ref.json), все остальные детали (ваза, книги, постамент, листья) получают тот же сдвиг — тона стены и вещей согласованы.

  python3 tools/news-assets/news_post.py wall  raw_L.png raw_S.png [--hunits 8.5] [--hunits-s 7]   # стена: wall-l.webp (DPR 2), wall.webp (DPR 1), wall-m.webp (телефон)
  python3 tools/news-assets/news_post.py still DIR PREFIX      # кадры ваза+шар+книги (still_rxNN.png, still_meta.json) → PREFIX-NN.webp (PREFIX: still-d / still-m) + src/news-still-PREFIX.json
  python3 tools/news-assets/news_post.py plinth DIR            # грани постамента и тень на полу → plinth-s/w/t.webp, plinth-floor.webp
  python3 tools/news-assets/news_post.py leaves DIR            # атлас листьев (3 тона) → leaves.webp, кора → bark.webp
Файл кодируется ОДИН раз из 16-битного рендера (16 бит → float → Lab → одно масштабирование Lanczos → мягкая нерезкая маска → микрошум → WebP): без промежуточных сжатий. Качество не ниже q74 (цель по весу — в заголовках функций)."""
import os, sys, io, json
import numpy as np, cv2
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'showroom-assets', 'news'))
os.environ.setdefault('PG_L', '77.0'); os.environ.setdefault('PG_B', '12.0'); os.environ.setdefault('PG_A', '2.0')
sys.argv_saved = sys.argv; sys.argv = [sys.argv[0]]
import table_glass_post as PG
sys.argv = sys.argv_saved
OUT = os.environ.get('NP_OUT', os.path.join(ROOT, 'assets', 'news')); REF = os.path.join(HERE, 'news_grade_ref.json')
_f = lambda k, d: float(os.environ.get(k, d))


def load_rgba(path):
    im = cv2.imread(path, cv2.IMREAD_UNCHANGED); sc = 65535.0 if im.dtype == np.uint16 else 255.0
    rgb = im[..., 2::-1].astype(np.float32) / sc; a = (im[..., 3].astype(np.float32) / sc) if im.shape[2] == 4 else None
    return rgb, a


def ref_lit(raw):
    lab = PG.lab_of(raw); m = lab[..., 0] > 35; return dict(L=float(lab[..., 0][m].mean()), a=float(lab[..., 1][m].mean()), b=float(lab[..., 2][m].mean()))


def get_ref(raw=None):
    if raw is not None:
        r = ref_lit(raw); json.dump(r, open(REF, 'w')); return r
    return json.load(open(REF))


def smooth(x, e0, e1):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)


def fill_enclosed(g):
    """за постаментом, книгами и вазой стена закрыта ими вплотную — в рендере там почти чёрно (свет не доходит), а в кадре видны лишь края этих мест: заливаем их тоном окружающей тени (inpaint на 1/4), а не плоским серым"""
    lab = PG.lab_of(g); m = (lab[..., 0] < _f('NP_FILL_L', 30)).astype(np.uint8)
    if m.sum() < 500: return g
    m = cv2.dilate(cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)), np.ones((15, 15), np.uint8)); sc = 4
    small = cv2.resize((np.clip(g, 0, 1) * 255).astype(np.uint8), None, fx=1 / sc, fy=1 / sc, interpolation=cv2.INTER_AREA); ms = cv2.resize(m, (small.shape[1], small.shape[0]), interpolation=cv2.INTER_NEAREST)
    up = cv2.resize(cv2.inpaint(small, ms, 6, cv2.INPAINT_TELEA), (g.shape[1], g.shape[0]), interpolation=cv2.INTER_CUBIC).astype(np.float32) / 255.0
    w = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 6)[..., None]; return g * (1 - w) + up * w


def light_falloff(g, hunits):
    """тон по высоте и ширине: у пола затенение угла (−9 %), выше ровно, у верха +2 %; слева (окно) светлее, справа темнее (±3 %); нижний порог L = 44 (под вещами рендер почти чёрный, эти места закрыты ими)"""
    h, w = g.shape[:2]; z = (1 - (np.arange(h, dtype=np.float32) + .5) / h) * hunits; x = (np.arange(w, dtype=np.float32) + .5) / w
    mz = .90 + .10 * smooth(z, 0.0, 5.0) + .045 * smooth(z, 3.0, hunits - .5); mx = 1.07 - .15 * smooth(x, 0.0, 1.0) ** .9
    g = fill_enclosed(g); lab = PG.lab_of(g); lab[..., 0] = np.clip(np.maximum(lab[..., 0], 38.0) * (mz[:, None] * mx[None, :]), 0, 100)
    return np.clip(cv2.cvtColor(lab, cv2.COLOR_LAB2RGB), 0, 1)


def encode(im, name, lim_kb, qs=(88, 86, 84, 82, 80, 78, 76, 74), alpha=False, sharp=True, noise=.35, seed=9):
    """im — PIL (RGB/RGBA); подбирает качество сверху вниз до веса lim_kb; печатает вес и PSNR/SSIM"""
    rng = np.random.default_rng(seed)
    if im.mode == 'RGB' and noise:
        arr = np.asarray(im).astype(np.float32) + rng.normal(0, noise, (im.height, im.width, 1)).astype(np.float32); im = Image.fromarray(np.clip(arr + .5, 0, 255).astype(np.uint8))
    best = None
    for q in qs:
        buf = io.BytesIO(); im.save(buf, 'WEBP', quality=q, method=6, alpha_quality=92 if alpha else 100, sns_strength=int(_f('PG_SNS', 70)), filter_strength=int(_f('PG_FILT', 30)), filter_sharpness=0, segments=4, exact=False)
        kb = len(buf.getvalue()) / 1024; best = (q, buf.getvalue(), kb)
        if kb <= lim_kb: break
    q, data, kb = best; os.makedirs(OUT, exist_ok=True); open(os.path.join(OUT, name), 'wb').write(data)
    dec = Image.open(io.BytesIO(data)).convert('RGB'); ps, ss = PG.psnr_ssim(im.convert('RGB'), dec)
    print('%-18s %dx%d  q%d  %.0f КБ (цель ≤ %d)  PSNR %.1f дБ  SSIM %.4f' % (name, im.width, im.height, q, kb, lim_kb, ps, ss)); return kb


def to_pil_rgb(g, w, h, pct=40):
    im = Image.fromarray((np.clip(g, 0, 1) * 255 + .5).astype(np.uint8))
    if im.size != (w, h): im = im.resize((w, h), Image.LANCZOS)
    return im.filter(ImageFilter.UnsharpMask(radius=1.0, percent=pct, threshold=2))


def to_pil_rgba(g, a, w, h, pct=30):
    rgb = (np.clip(g, 0, 1) * 255 + .5).astype(np.uint8); al = (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8); im = Image.fromarray(np.dstack([rgb, al]), 'RGBA')
    if im.size != (w, h): im = im.resize((w, h), Image.LANCZOS)
    r, gg, b, aa = im.split(); rgb_im = Image.merge('RGB', (r, gg, b)).filter(ImageFilter.UnsharpMask(radius=1.0, percent=pct, threshold=2)); r, gg, b = rgb_im.split(); return Image.merge('RGBA', (r, gg, b, aa))


def premul_fix(rgb, a):
    """цвет под прозрачным и на краях (после шумодава) тянем из внутренних пикселей: без тёмной каймы при масштабировании"""
    m = (a > .02).astype(np.uint8); k = cv2.dilate(m, np.ones((3, 3), np.uint8)); out = rgb.copy()
    for _ in range(3):
        blur = cv2.blur(out * m[..., None], (5, 5)); w_ = cv2.blur(m.astype(np.float32), (5, 5)) + 1e-4; fill = blur / w_[..., None]
        out = np.where((m[..., None] == 0) & (k[..., None] > 0), fill, out); m = np.maximum(m, k); k = cv2.dilate(m, np.ones((3, 3), np.uint8))
    return out


# ---------------------------------------------------------------- микрофактура стены
def micro_relief(g, k, seed=1):
    """шумоподавитель рендера сглаживает микрозерно штукатурки — стена выходила мягкой, «не в фокусе». Возвращаем резкость честным путём: фрактальная карта высот (зерно 0,4–25 мм, пятнами — там, где шпатель
    прошёл плотнее), освещённая тем же светом, что и сцена (слева-сверху): рельеф даёт тот же блеск/тень на микровыступах, что дал бы bump; k — размер пикселя в долях пикселя большого рендера (1,26 px/px сцены)"""
    h, w = g.shape[:2]; rng = np.random.default_rng(seed); H = np.zeros((h, w), np.float32)
    for sc, wt in ((1.0, .55), (1.8, .75), (3.4, 1.0), (7.0, .95), (15.0, .8), (34.0, .6)):
        sc = max(sc * k, 1.0); nh, nw = int(h / sc) + 3, int(w / sc) + 3
        n = cv2.resize(rng.standard_normal((nh, nw)).astype(np.float32), (w + int(2 * sc), h + int(2 * sc)), interpolation=cv2.INTER_CUBIC)[:h, :w]; H += wt * n
    patch = cv2.resize(rng.random((h // 140 + 3, w // 140 + 3)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC); patch = .55 + .75 * smooth(patch, .25, .75)
    H *= patch; H = cv2.GaussianBlur(H, (0, 0), .55 * max(k, .6)); gx = cv2.Sobel(H, cv2.CV_32F, 1, 0, ksize=3); gy = cv2.Sobel(H, cv2.CV_32F, 0, 1, ksize=3)
    S = (gx * .72 + gy * .52); S /= (np.abs(S).std() + 1e-6)
    lab = PG.lab_of(g); Lc = lab[..., 0]; amp = _f('NP_MICRO', .030)
    lab[..., 0] = np.clip(Lc * (1 + amp * np.tanh(S * .9) + .006 * rng.standard_normal((h, w)).astype(np.float32)), 0, 100)
    return np.clip(cv2.cvtColor(lab, cv2.COLOR_LAB2RGB), 0, 1)


# ---------------------------------------------------------------- стена
def cmd_wall(args):
    a = [x for x in args if not x.startswith('--')]; opt = {args[i]: args[i + 1] for i in range(len(args)) if args[i].startswith('--') and i + 1 < len(args)}
    hu, hus = float(opt.get('--hunits', 8.5)), float(opt.get('--hunits-s', 7.0))
    raw, _ = load_rgba(a[0]); print('сырой:', PG.stats(PG.lab_of(raw)), '%dx%d' % (raw.shape[1], raw.shape[0]))
    ref = get_ref(raw); g = light_falloff(PG.grade(raw, ref), hu); g = micro_relief(g, 1.0, 1); print('после:', PG.stats(PG.lab_of(g)))
    h, w = g.shape[:2]
    encode(to_pil_rgb(g, w, h, int(_f('NP_SHARP', 70))), 'wall-l.webp', int(_f('NP_LIM_L', 1100)), qs=(94, 92, 90, 88, 86, 84, 82, 80))
    w1 = int(round(w * _f('NP_M_SCALE', .7))); encode(to_pil_rgb(g, w1, int(round(h * w1 / w)), int(_f('NP_SHARP', 70))), 'wall.webp', int(_f('NP_LIM_M', 520)), qs=(94, 92, 90, 88, 86, 84, 82, 80))
    if len(a) > 1:
        rm, _ = load_rgba(a[1]); gm = light_falloff(PG.grade(rm, ref), hus); gm = micro_relief(gm, .9 / 1.26, 2); hm, wm = gm.shape[:2]; print('телефон:', PG.stats(PG.lab_of(gm)), '%dx%d' % (wm, hm))
        wm2 = int(_f('NP_S_W', 1700)); hm2 = int(round(hm * wm2 / wm)); encode(to_pil_rgb(gm, wm2, hm2, int(_f('NP_SHARP', 70))), 'wall-m.webp', int(_f('NP_LIM_S', 160)), qs=(90, 86, 82, 78, 74, 70, 66))


def grade_keep_green(rgb, ref):
    """цветокоррекция гаммы сайта (Lab → к целевым средним, тени к тёплому нейтралю) уводит зелёное в бежевое: у зелёных пикселей (a* < −1) оставляем исходные a, b (чуть теплее), берём только светлоту из выровненного кадра"""
    g = PG.grade(rgb, ref); lo = PG.lab_of(rgb); lg = PG.lab_of(g); m = np.maximum(smooth(-lo[..., 1], 1.0, 4.5), smooth(-lo[..., 2], .5, 5.0) * _f('NP_BLUE_K', .85))          # зелёное (a* < −1) и синее (b* < 0: переплёт-лён) цвет сохраняем
    out = lg.copy(); out[..., 1] = lg[..., 1] * (1 - m) + lo[..., 1] * m * _f('NP_GREEN_A', 1.10); out[..., 2] = lg[..., 2] * (1 - m) + (lo[..., 2] + _f('NP_GREEN_B', 1.5) * (lo[..., 2] > 0)) * m
    return np.clip(cv2.cvtColor(out, cv2.COLOR_LAB2RGB), 0, 1)


# ---------------------------------------------------------------- кадры ваза+шар+книги
def cmd_still(args):
    d, prefix = args[0], args[1]; meta = json.load(open(os.path.join(d, 'still_meta.json'))); ref = get_ref(); total = 0
    for fr in meta['frames']:
        rgb, al = load_rgba(os.path.join(d, fr['file'])); rgb = premul_fix(rgb, al); g = grade_keep_green(rgb, ref)
        k = encode(to_pil_rgba(g, al, fr['w'], fr['h']), '%s-%02d.webp' % (prefix, fr['rx']), int(_f('NP_LIM_F', 90)), alpha=True, noise=0); total += k
    if prefix == 'still-d': json.dump(meta, open(os.path.join(ROOT, 'src', 'news-%s.json' % prefix), 'w'), ensure_ascii=False, separators=(',', ':'))          # размеры плоскостей берутся из кадров ПК (кадры телефона — те же габариты в меньшем разрешении)
    print('кадров %d, всего %.0f КБ' % (len(meta['frames']), total))


# ---------------------------------------------------------------- постамент
def cmd_plinth(args):
    d = args[0]; ref = get_ref(); sfx = args[1] if len(args) > 1 else ''; k = .4 if sfx else 1.0
    for key, name, lim in (('south', 'plinth-s%s.webp' % sfx, int(150 * (k + .2))), ('west', 'plinth-w%s.webp' % sfx, int(70 * (k + .2))), ('top', 'plinth-t%s.webp' % sfx, int(150 * (k + .2)))):
        rgb, _ = load_rgba(os.path.join(d, 'plinth_%s.png' % key)); lab = PG.lab_of(rgb)
        if key == 'top':                                                                                 # чёрные следы под предметами (внутри них свет не доходит; их закрывают сами предметы) → заливка окружающим тоном
            mask = (lab[..., 0] < 9).astype(np.uint8); mask = cv2.dilate(mask, np.ones((7, 7), np.uint8))
            u8 = (np.clip(rgb, 0, 1) * 255).astype(np.uint8); u8 = cv2.inpaint(u8, mask, 9, cv2.INPAINT_TELEA); rgb = u8.astype(np.float32) / 255.0
        g = PG.grade(rgb, ref)
        if key in ('south', 'west'):                                                                     # контакт с полом: тёмная кромка внизу (≈ 6 см), мягкий спад
            h = g.shape[0]; y = (np.arange(h, dtype=np.float32) + .5); fall = np.clip((h - y) / (h * 0 + _f('NP_AO_PX', 120)), 0, 1); k = 1 - .30 * (1 - fall) ** 1.6
            g = g * k[:, None, None]
        encode(to_pil_rgb(g, g.shape[1], g.shape[0], 30), name, lim)
    if sfx: return
    rgb, al = load_rgba(os.path.join(d, 'plinth_floor.png')); a = cv2.GaussianBlur(al, (0, 0), 7) * _f('NP_FLOOR_A', .62)
    im = Image.fromarray(np.dstack([np.full(a.shape + (3,), (46, 34, 20), np.uint8), (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)]), 'RGBA'); encode(im, 'plinth-floor.webp', 40, alpha=True, noise=0)


# ---------------------------------------------------------------- листья и кора
def cmd_leaves(args):
    d = args[0]; rgb, al = load_rgba(os.path.join(d, 'leaves.png')); rgb = premul_fix(rgb, al); h, w = al.shape; rows = []
    # зелень не трогаем цветокоррекцией гаммы сайта (она уводит зелёное в хаки): только лёгкий подъём насыщенности и светлоты, чтобы лист читался на тёплой стене
    hsv = cv2.cvtColor(np.clip(rgb, 0, 1).astype(np.float32), cv2.COLOR_RGB2HSV); hsv[..., 1] = np.clip(hsv[..., 1] * _f('NP_LEAF_SAT', 1.25), 0, 1); hsv[..., 2] = np.clip(hsv[..., 2] * _f('NP_LEAF_V', 1.12), 0, 1); g = cv2.cvtColor(hsv, cv2.COLOR_HSV2RGB)
    for tone in (.80, 1.0, 1.20):
        rows.append(to_pil_rgba(np.clip(g * tone, 0, 1), al, w, h, 20))
    atlas = Image.new('RGBA', (w, h * 3)); [atlas.paste(r, (0, i * h)) for i, r in enumerate(rows)]
    encode(atlas, 'leaves.webp', 160, alpha=True, noise=0)
    encode(atlas.resize((w // 2, h * 3 // 2), Image.LANCZOS), 'leaves-m.webp', 40, alpha=True, noise=0)                  # телефон: вдвое меньше
    # кора стебля: 24 × 256 px (бесшовно по вертикали): цилиндрическая тень по ширине, продольные борозды, редкие светлые чечевички, узел-кольцо
    W, H = 24, 256; rng = np.random.default_rng(3); x = (np.arange(W) + .5) / W; cyl = (1 - np.abs(x * 2 - 1) ** 2.2) * .55 + .45
    st = cv2.GaussianBlur(rng.random((H, W)).astype(np.float32), (0, 0), sigmaX=.7, sigmaY=9.0); st = (st - st.min()) / (np.ptp(st) + 1e-6)
    base = np.array([.46, .38, .21]) * (.80 + .30 * st[..., None]) * (cyl[None, :, None] * .6 + .4)
    for _ in range(6): yy, xx = rng.integers(0, H), rng.integers(4, W - 4); base[max(0, yy - 1):yy + 2, xx - 1:xx + 2] *= 1.5
    base[120:126] *= .88; base[126:129] *= 1.12
    encode(Image.fromarray((np.clip(base, 0, 1) * 255).astype(np.uint8)), 'bark.webp', 8, noise=0)


def cmd_cap(args):
    d = args[0]; ref = get_ref(); rgb, al = load_rgba(os.path.join(d, 'cap.png')); rgb = premul_fix(rgb, al); g = PG.grade(rgb, ref)
    encode(to_pil_rgba(g, al, al.shape[1], al.shape[0], 25), 'leg-cap.webp', 80, qs=(92, 90, 88, 86, 84, 82, 80), alpha=True, noise=0)


def cmd_column(args):
    """колонна: кадр спереди → ped.webp (ПК) и ped-m.webp (телефон), верх плинта → leg-plinth.webp. Цилиндрическое затенение (слева светло, справа глуше, у силуэта темнее) добавляется по габариту каждой строки кадра:
    свет в сцене заполняется со всех сторон, и без него цилиндр читался бы плоским; контактное затемнение у пола — по нижним строкам"""
    d = args[0]; ref = get_ref(); rgb, al = load_rgba(os.path.join(d, 'column_front.png')); rgb = premul_fix(rgb, al); g = PG.grade(rgb, ref); h, w = al.shape
    m = al > .5; any_ = m.any(axis=1); xl = np.argmax(m, axis=1).astype(np.float32); xr = (w - 1 - np.argmax(m[:, ::-1], axis=1)).astype(np.float32); xc = (xl + xr) / 2; hw = np.maximum((xr - xl) / 2, 1.0)
    xn = (np.arange(w, dtype=np.float32)[None, :] - xc[:, None]) / hw[:, None]; t = np.clip((xn + 1) / 2, 0, 1)
    k = 1 - _f('NP_CYL_R', .40) * t ** 1.5 - _f('NP_CYL_E', .14) * np.abs(np.clip(xn, -1, 1)) ** 5; k = np.where(any_[:, None], k, 1.0)
    y = np.arange(h, dtype=np.float32)[:, None]; ao = 1 - .30 * np.clip(1 - (h - 1 - y) / _f('NP_COL_AO', 26), 0, 1) ** 1.5                            # у пола
    g = np.clip(g * (k * ao)[..., None] * _f('NP_COL_GAIN', .96), 0, 1)
    encode(to_pil_rgba(g, al, w, h, 25), 'ped.webp', int(_f('NP_LIM_P', 120)), alpha=True, noise=0)
    wm = int(round(w * .55)); encode(to_pil_rgba(g, al, wm, int(round(h * wm / w)), 25), 'ped-m.webp', int(_f('NP_LIM_PM', 40)), alpha=True, noise=0)
    rgb, al = load_rgba(os.path.join(d, 'plinth_disc.png')); lab = PG.lab_of(rgb); mask = (lab[..., 0] < 9).astype(np.uint8); mask = cv2.dilate(mask, np.ones((9, 9), np.uint8))
    u8 = (np.clip(rgb, 0, 1) * 255).astype(np.uint8); u8 = cv2.inpaint(u8, mask, 9, cv2.INPAINT_TELEA); g = PG.grade(u8.astype(np.float32) / 255.0, ref)
    encode(to_pil_rgba(g, al, al.shape[1], al.shape[0], 25), 'leg-plinth.webp', int(_f('NP_LIM_PL', 90)), alpha=True, noise=0)


def cmd_cards(args):
    """карточки (news_still.py cards): card-v / card-b / card-s .webp (ПК) и с суффиксом -m (телефон: --sfx -m); метаданные размещения — src/news-cards.json (только из кадров ПК).
    Цвет — grade_keep_green (зелёное и синее сохраняются, остальное — в гамму сайта). Лимиты веса: NP_LIM_V (ваза с растением), NP_LIM_B (книги), NP_LIM_S (шар)"""
    d = args[0]; sfx = args[1] if len(args) > 1 else ''; meta = json.load(open(os.path.join(d, 'cards_meta.json'))); ref = get_ref(); total = 0
    lim = {'v': _f('NP_LIM_V', 230), 'b': _f('NP_LIM_B', 70), 's': _f('NP_LIM_S', 30)}
    for c in meta['cards']:
        rgb, al = load_rgba(os.path.join(d, c['file'])); rgb = premul_fix(rgb, al); g = grade_keep_green(rgb, ref)
        total += encode(to_pil_rgba(g, al, c['w'], c['h'], 25), 'card-%s%s.webp' % (c['id'], sfx), int(lim[c['id']]), qs=(90, 88, 86, 84, 82, 80, 78), alpha=True, noise=0)
    if not sfx: json.dump(meta, open(os.path.join(ROOT, 'src', 'news-cards.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    print('карточек %d, всего %.0f КБ' % (len(meta['cards']), total))


if __name__ == '__main__':
    cmd = sys.argv[1]; {'wall': cmd_wall, 'still': cmd_still, 'plinth': cmd_plinth, 'leaves': cmd_leaves, 'cap': cmd_cap, 'column': cmd_column, 'cards': cmd_cards}[cmd](sys.argv[2:])
