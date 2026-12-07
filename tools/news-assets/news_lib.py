"""Общая библиотека сцены «Новости» (Blender / Cycles): материалы, предметы комнаты, свет и камеры. Нужен bpy. Используют:
  news_wall.py   — стена с запечёнными тенями (предметы камере не видны, только тени и отражённый свет);
  news_still.py  — предметы крупно: ваза, шар и книги (кадры-импосторы под углами камеры), грани постамента (запечённые тени и AO), листья и тень постамента на полу.
Единицы: 1 ед. = 10 см (1 px плоскости сцены CSS = 0,5 мм = 0,005 ед.); раскладка — src/news-room.json (tools/news-assets/news_room_layout.py): x — вправо, y — к зрителю, z — вверх;
в Blender стена на y = 0 смотрит на −Y, зритель на −Y. Материалы процедурные (шум, Вороной, волны, bump, карты шероховатости) плюс CC0-паки из tools/showroom-assets/textures (штукатурка, травертин, мрамор, лён, бумага) — сеть для текстур не нужна."""
import bpy, bmesh, math, os, sys, json, random
import numpy as np
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'showroom-assets', 'news'))
import table_glass as TG                                   # общие узлы и травертин (импорт ничего не рисует)
N, nodes_of, link, math_, mix_, img_tex, noise_, smooth_ = TG.N, TG.nodes_of, TG.link, TG.math_, TG.mix_, TG.img_tex, TG.noise_, TG.smooth_
_f = lambda k, d: float(os.environ.get(k, d))
TEXD = os.path.join(ROOT, 'tools', 'showroom-assets', 'textures')
U = 200.0
L = json.load(open(os.path.join(ROOT, 'src', 'news-room.json'), encoding='utf-8'))
DX = _f('NW_DX', 0.0)
SH = L['shelf']


def P(x, y, z): return Vector((x / U + DX, -y / U, z / U))
def V(a): return Vector((a[0] / U, -a[1] / U, a[2] / U))


# ------------------------------------------------------------------ узлы
def pset(b, **kw):
    """Principled BSDF: имена входов отличаются между версиями Blender — берём первый существующий"""
    alias = {'spec': ('Specular IOR Level', 'Specular'), 'sss': ('Subsurface Weight', 'Subsurface'), 'sss_r': ('Subsurface Radius',), 'sss_s': ('Subsurface Scale',), 'coat': ('Coat Weight', 'Clearcoat'),
             'coat_r': ('Coat Roughness', 'Clearcoat Roughness'), 'trans': ('Transmission Weight', 'Transmission'), 'sheen': ('Sheen Weight', 'Sheen'), 'sheen_r': ('Sheen Roughness',),
             'aniso': ('Anisotropic',), 'aniso_rot': ('Anisotropic Rotation',), 'rough': ('Roughness',), 'metal': ('Metallic',), 'ior': ('IOR',), 'color': ('Base Color',), 'emit': ('Emission Strength',), 'emit_c': ('Emission Color',)}
    for k, v in kw.items():
        for nm in alias[k]:
            if nm in b.inputs:
                if isinstance(v, (int, float, tuple, list)): b.inputs[nm].default_value = v
                else: link_in(b, nm, v)
                break


def link_in(b, nm, sock): b.id_data.links.new(sock, b.inputs[nm])


def new_mat(name):
    m = bpy.data.materials.new(name); nt = nodes_of(m)
    out = N(nt, 'ShaderNodeOutputMaterial'); b = N(nt, 'ShaderNodeBsdfPrincipled'); link(nt, b.outputs['BSDF'], out.inputs['Surface']); return m, nt, b, out


def ramp(nt, fac, stops, interp='LINEAR'):
    """цветовая шкала: stops = [(позиция, (r, g, b))]"""
    n = nt.nodes.new('ShaderNodeValToRGB'); n.color_ramp.interpolation = interp
    el = n.color_ramp.elements
    while len(el) > len(stops): el.remove(el[-1])
    while len(el) < len(stops): el.new(.5)
    for e, (p, c) in zip(el, stops): e.position = p; e.color = (*c, 1.0)
    nt.links.new(fac, n.inputs['Fac']); return n.outputs['Color']


def map_range(nt, x, a0, a1, b0, b1, clamp=True):
    n = nt.nodes.new('ShaderNodeMapRange'); n.clamp = clamp
    for k, v in (('From Min', a0), ('From Max', a1), ('To Min', b0), ('To Max', b1)): n.inputs[k].default_value = v
    nt.links.new(x, n.inputs['Value']); return n.outputs['Result']


def bump(nt, h, strength, dist, normal=None):
    bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = strength; bp.inputs['Distance'].default_value = dist; link(nt, h, bp.inputs['Height'])
    if normal is not None: link(nt, normal, bp.inputs['Normal'])
    return bp.outputs['Normal']


def rgb_combine(nt, r, g, b):
    c = N(nt, 'ShaderNodeCombineColor'); [link(nt, x, c.inputs[i]) if not isinstance(x, (int, float)) else c.inputs[i].__setattr__('default_value', x) for i, x in enumerate((r, g, b))]; return c.outputs['Color']


def tint(nt, col, rgb, fac=1.0, blend='MULTIPLY'): return mix_(nt, col, (*rgb, 1.0), fac, blend=blend)


def tex_coord(nt): return N(nt, 'ShaderNodeTexCoord')


def sep_xyz(nt, vec):
    s = N(nt, 'ShaderNodeSeparateXYZ'); link(nt, vec, s.inputs[0]); return s.outputs['X'], s.outputs['Y'], s.outputs['Z']


# ------------------------------------------------------------------ материалы
def mat_plaster():
    """известковая (венецианская) штукатурка: пак CC0 + мазки шпателя (дуги) + микрозерно + разводы и пятна + шёлковый блеск с вариацией шероховатости"""
    m, nt, b, out = new_mat('nw_plaster'); tc = tex_coord(nt)

    def mapping(tile, ox=0.0, oy=0.0, sx=1.0, sy=1.0):
        mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (sx / tile, sy / tile, 1.0); mp.inputs['Location'].default_value = (ox, oy, 0.0); link(nt, tc.outputs['Object'], mp.inputs['Vector']); return mp.outputs['Vector']
    vw = mapping(_f('NW_TILE_W', 28.0), .11, .2); vt = mapping(_f('NW_TILE_T', 30.0), .35, .30)
    base = img_tex(nt, os.path.join(TEXD, 'plaster-warm-wall', 'color.jpg'), 'sRGB', vw)
    trow = img_tex(nt, os.path.join(TEXD, 'plaster-light-trowel', 'color.jpg'), 'sRGB', vt)
    warm = mix_(nt, base.outputs['Color'], (1.0, .90, .76, 1.0), 1.0, blend='MULTIPLY')
    mott = mix_(nt, (1.0, 1.0, 1.0, 1.0), trow.outputs['Color'], _f('NW_MOTTLE', .75))
    col = mix_(nt, warm, mott, 1.0, blend='MULTIPLY')
    # разводы: две крупные волны цвета с искажением (рука шпателя неровно впитала цвет) и редкие светлые «облака» известки
    wob = noise_(nt, tc.outputs['Object'], .16, 4, .55, 2.2); wob2 = noise_(nt, tc.outputs['Object'], .5, 5, .6, 1.2)
    cl = rgb_combine(nt, math_(nt, 'ADD', .955, math_(nt, 'MULTIPLY', wob, .09)), math_(nt, 'ADD', .955, math_(nt, 'MULTIPLY', wob, .08)), math_(nt, 'ADD', .95, math_(nt, 'MULTIPLY', wob, .075)))
    col = mix_(nt, col, cl, 1.0, blend='MULTIPLY')
    cl2 = rgb_combine(nt, math_(nt, 'ADD', .975, math_(nt, 'MULTIPLY', wob2, .05)), math_(nt, 'ADD', .975, math_(nt, 'MULTIPLY', wob2, .05)), math_(nt, 'ADD', .975, math_(nt, 'MULTIPLY', wob2, .06)))
    col = mix_(nt, col, cl2, 1.0, blend='MULTIPLY')
    grain = noise_(nt, tc.outputs['Object'], 900.0, 2, .5)                                         # микрозерно в цвете
    gk = rgb_combine(nt, math_(nt, 'ADD', .975, math_(nt, 'MULTIPLY', grain, .05)), math_(nt, 'ADD', .975, math_(nt, 'MULTIPLY', grain, .05)), math_(nt, 'ADD', .975, math_(nt, 'MULTIPLY', grain, .05)))
    col = mix_(nt, col, gk, 1.0, blend='MULTIPLY'); link(nt, col, b.inputs['Base Color'])
    # рельеф: нормали пака + высота шпателя + дуги мазков (Wave с искажением) + микрозерно
    nm = img_tex(nt, os.path.join(TEXD, 'plaster-warm-wall', 'normal.jpg'), 'Non-Color', vw)
    nn = N(nt, 'ShaderNodeNormalMap'); nn.inputs['Strength'].default_value = _f('NW_NORM', .5); link(nt, nm.outputs['Color'], nn.inputs['Color'])
    dsp = img_tex(nt, os.path.join(TEXD, 'plaster-light-trowel', 'disp.jpg'), 'Non-Color', vt)
    mps = N(nt, 'ShaderNodeMapping'); mps.inputs['Rotation'].default_value = (0, 0, math.radians(28)); mps.inputs['Scale'].default_value = (.9, 1.0, 1.0); link(nt, tc.outputs['Object'], mps.inputs['Vector'])
    wv = N(nt, 'ShaderNodeTexWave'); wv.wave_type = 'BANDS'; wv.bands_direction = 'X'; wv.wave_profile = 'SIN'
    wv.inputs['Scale'].default_value = _f('NW_STROKE_S', 2.6); wv.inputs['Distortion'].default_value = 9.0; wv.inputs['Detail'].default_value = 4.0; wv.inputs['Detail Scale'].default_value = 1.6; wv.inputs['Detail Roughness'].default_value = .62
    link(nt, mps.outputs[0], wv.inputs['Vector'])
    strokes = math_(nt, 'MULTIPLY', wv.outputs['Fac'], smooth_(nt, noise_(nt, tc.outputs['Object'], .4, 3), .35, .65))     # мазки видны пятнами, а не по всей стене
    h = math_(nt, 'ADD', math_(nt, 'ADD', math_(nt, 'MULTIPLY', noise_(nt, tc.outputs['Object'], 60.0, 5, .55), .25), math_(nt, 'MULTIPLY', strokes, .5)), math_(nt, 'MULTIPLY', grain, .35))
    n1 = bump(nt, h, _f('NW_BUMP', .55), .012, nn.outputs['Normal'])
    n2 = bump(nt, dsp.outputs['Color'], .5, .012, n1)
    link(nt, n2, b.inputs['Normal'])
    rgh = math_(nt, 'ADD', .52, math_(nt, 'MULTIPLY', math_(nt, 'ADD', math_(nt, 'MULTIPLY', strokes, .6), math_(nt, 'MULTIPLY', noise_(nt, tc.outputs['Object'], 1.2, 4), .5)), .22))
    pset(b, rough=rgh, spec=.55, coat=.06, coat_r=.35)                                             # шёлковая лощёная известь: лёгкий блеск, различный по мазкам
    return m


def mat_travertine(name='nw_trav', albedo=(.80, .72, .60), seed=3, box=True):
    return TG.stone_mat(name, joints=False, albedo=albedo, chroma=.62, honed=.36, seed=seed, box=box)


def mat_ceramic():
    """глазурованная керамика: слоновая кость, блеск с вариацией шероховатости, лёгкий SSS на тонких краях, ручные следы круга и редкие крапинки"""
    m, nt, b, out = new_mat('nw_ceramic'); tc = tex_coord(nt); x, y, z = sep_xyz(nt, tc.outputs['Object'])
    tone = noise_(nt, tc.outputs['Object'], 6.0, 4, .5, .6)
    col = rgb_combine(nt, math_(nt, 'ADD', .64, math_(nt, 'MULTIPLY', tone, .05)), math_(nt, 'ADD', .59, math_(nt, 'MULTIPLY', tone, .05)), math_(nt, 'ADD', .50, math_(nt, 'MULTIPLY', tone, .05)))
    sp = N(nt, 'ShaderNodeTexVoronoi'); sp.inputs['Scale'].default_value = 180.0; sp.inputs['Randomness'].default_value = 1.0; link(nt, tc.outputs['Object'], sp.inputs['Vector'])
    fleck = math_(nt, 'MULTIPLY', smooth_(nt, math_(nt, 'SUBTRACT', 1.0, sp.outputs['Distance']), .90, .96), smooth_(nt, noise_(nt, tc.outputs['Object'], 3.0, 2), .55, .75))
    col = mix_(nt, col, (.35, .26, .17, 1.0), math_(nt, 'MULTIPLY', fleck, .55)); link(nt, col, b.inputs['Base Color'])
    wv = N(nt, 'ShaderNodeTexWave'); wv.wave_type = 'BANDS'; wv.bands_direction = 'Z'; wv.inputs['Scale'].default_value = 14.0; wv.inputs['Distortion'].default_value = 1.4; wv.inputs['Detail'].default_value = 2.0; link(nt, tc.outputs['Object'], wv.inputs['Vector'])
    h = math_(nt, 'ADD', math_(nt, 'MULTIPLY', wv.outputs['Fac'], .5), math_(nt, 'MULTIPLY', noise_(nt, tc.outputs['Object'], 40.0, 4), .25))
    link(nt, bump(nt, h, .05, .01), b.inputs['Normal'])
    pset(b, rough=math_(nt, 'ADD', .24, math_(nt, 'MULTIPLY', noise_(nt, tc.outputs['Object'], 9.0, 3), .14)), spec=.6, coat=.32, coat_r=.06, sss=.16, sss_r=(.9, .6, .4), sss_s=.02)
    return m


def mat_marble():
    """полированный мрамор с жилами (пак CC0 marble-beige-veined, проекция коробкой)"""
    m, nt, b, out = new_mat('nw_marble'); tc = tex_coord(nt)
    mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / _f('NW_MARB', 1.6),) * 3; link(nt, tc.outputs['Object'], mp.inputs['Vector'])
    ct = img_tex(nt, os.path.join(TEXD, 'marble-beige-veined', 'color.jpg'), 'sRGB', mp.outputs['Vector'], box=True)
    col = mix_(nt, ct.outputs['Color'], (.97, .93, .85, 1.0), 1.0, blend='MULTIPLY'); link(nt, col, b.inputs['Base Color'])
    pset(b, rough=math_(nt, 'ADD', .06, math_(nt, 'MULTIPLY', noise_(nt, tc.outputs['Object'], 5.0, 3), .10)), spec=.7, coat=.5, coat_r=.03, sss=.18, sss_r=(.9, .7, .5), sss_s=.04)
    return m


def mat_cloth(kind):
    """переплётные материалы: navy — лён (пак), ivory/sand — плотная ткань, terra — кожа (зерно + поры), paper — крафт"""
    m, nt, b, out = new_mat('nw_book_' + kind); tc = tex_coord(nt)
    def tile(s): mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / s,) * 3; link(nt, tc.outputs['Object'], mp.inputs['Vector']); return mp.outputs['Vector']
    if kind == 'terra':                                                                           # кожа: зерно и поры
        vo = N(nt, 'ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 520.0; vo.feature = 'F1'; link(nt, tc.outputs['Object'], vo.inputs['Vector'])
        gr = math_(nt, 'MULTIPLY', smooth_(nt, vo.outputs['Distance'], .15, .85), 1.0)
        col = ramp(nt, math_(nt, 'ADD', math_(nt, 'MULTIPLY', noise_(nt, tc.outputs['Object'], 8.0, 4), .6), math_(nt, 'MULTIPLY', gr, .4)), [(0, (.34, .16, .09)), (1, (.55, .29, .17))])
        link(nt, col, b.inputs['Base Color']); link(nt, bump(nt, math_(nt, 'ADD', math_(nt, 'MULTIPLY', gr, .6), math_(nt, 'MULTIPLY', noise_(nt, tc.outputs['Object'], 300.0, 3), .4)), .6, .008), b.inputs['Normal'])
        pset(b, rough=.42, spec=.5, coat=.18, coat_r=.3, sheen=.2)
        return m
    pack = {'navy': 'linen-blue-ph', 'ivory': 'linen-cream-weave', 'sand': 'linen-cream-weave', 'paper': 'paper-kraft'}[kind]
    sc = {'navy': 3.0, 'ivory': 4.0, 'sand': 4.0, 'paper': 3.0}[kind]
    ct = img_tex(nt, os.path.join(TEXD, pack, 'color.jpg'), 'sRGB', tile(sc))
    tn = {'navy': (.12, .17, .30), 'ivory': (.97, .95, .88), 'sand': (.75, .62, .45), 'paper': (1.0, .96, .86)}[kind]
    lum = N(nt, 'ShaderNodeRGBToBW'); link(nt, ct.outputs['Color'], lum.inputs['Color'])
    base = {'navy': (.045, .08, .17), 'ivory': (.84, .80, .70), 'sand': (.62, .50, .35), 'paper': (.80, .70, .52)}[kind]
    col = mix_(nt, (*base, 1.0), ct.outputs['Color'], .5 if kind != 'navy' else .25, blend='MIX')
    col = mix_(nt, col, (*tn, 1.0), 1.0, blend='MULTIPLY' if kind in ('ivory', 'sand', 'paper') else 'MIX')
    if kind == 'navy': col = mix_(nt, (*base, 1.0), ramp(nt, lum.outputs['Val'], [(0, (.003, .007, .022)), (1, (.014, .027, .075))]), .8)
    link(nt, col, b.inputs['Base Color'])
    nm = img_tex(nt, os.path.join(TEXD, pack, 'normal.jpg'), 'Non-Color', tile(sc)); nn = N(nt, 'ShaderNodeNormalMap'); nn.inputs['Strength'].default_value = .35; link(nt, nm.outputs['Color'], nn.inputs['Color'])
    link(nt, nn.outputs['Normal'], b.inputs['Normal'])
    pset(b, rough=.62 if kind != 'paper' else .78, spec=.35, sheen=.35 if kind != 'paper' else 0.0, sheen_r=.5)
    return m


def mat_edge_wear(m, light=(.80, .72, .55), amount=.8):
    """потёртые края: по маске скоса (Bevel) цвет светлеет, шероховатость растёт"""
    nt = m.node_tree; b = [n for n in nt.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled'][0]
    bv = N(nt, 'ShaderNodeBevel'); bv.inputs['Radius'].default_value = .006; bv.samples = 6
    geo = N(nt, 'ShaderNodeNewGeometry'); dt = N(nt, 'ShaderNodeVectorMath', operation='DOT_PRODUCT'); link(nt, bv.outputs['Normal'], dt.inputs[0]); link(nt, geo.outputs['Normal'], dt.inputs[1])
    edge = smooth_(nt, math_(nt, 'SUBTRACT', 1.0, dt.outputs['Value']), .004, .05)
    wear = math_(nt, 'MULTIPLY', math_(nt, 'MULTIPLY', edge, smooth_(nt, noise_(nt, N(nt, 'ShaderNodeTexCoord').outputs['Object'], 30.0, 4), .35, .6)), amount)
    src = [l.from_socket for l in nt.links if l.to_socket == b.inputs['Base Color']]
    cur = src[0] if src else (b.inputs['Base Color'].default_value)
    link(nt, mix_(nt, cur, (*light, 1.0), wear), b.inputs['Base Color'])


def mat_paper_edge():
    """срез страниц: бумага с тонкими линиями листов (bump по высоте) и неровностью"""
    m, nt, b, out = new_mat('nw_pages'); tc = tex_coord(nt); x, y, z = sep_xyz(nt, tc.outputs['Object'])
    lines = N(nt, 'ShaderNodeTexWave'); lines.wave_type = 'BANDS'; lines.bands_direction = 'Z'; lines.inputs['Scale'].default_value = 520.0; lines.inputs['Distortion'].default_value = 2.0; lines.inputs['Detail'].default_value = 1.0; link(nt, tc.outputs['Object'], lines.inputs['Vector'])
    uneven = noise_(nt, tc.outputs['Object'], 14.0, 4)
    col = mix_(nt, (.90, .86, .76, 1.0), (.74, .68, .55, 1.0), math_(nt, 'MULTIPLY', math_(nt, 'ADD', lines.outputs['Fac'], uneven), .5)); link(nt, col, b.inputs['Base Color'])
    link(nt, bump(nt, math_(nt, 'ADD', math_(nt, 'MULTIPLY', lines.outputs['Fac'], .6), math_(nt, 'MULTIPLY', uneven, .4)), .5, .004), b.inputs['Normal'])
    pset(b, rough=.8, spec=.2, sss=.1, sss_r=(.9, .7, .45), sss_s=.01)
    return m


def mat_gold_line():
    m, nt, b, out = new_mat('nw_goldline'); pset(b, color=(.80, .60, .26, 1.0), metal=1.0, rough=.32); return m


def mat_ribbon():
    m, nt, b, out = new_mat('nw_ribbon'); pset(b, color=(.40, .28, .10, 1.0), rough=.35, sheen=.8, sheen_r=.3, spec=.5); return m


def mat_leaf():
    """лист: градиент от основания к кончику + вариация оттенка по листу, центральная и боковые жилки (светлее, рельефом), матово-сатиновый блеск, просвечиваемость (SSS + translucent)"""
    m, nt, b, out = new_mat('nw_leaf')
    uv = N(nt, 'ShaderNodeUVMap'); uv.uv_map = 'UVMap'; sx, sy, sz = sep_xyz(nt, uv.outputs['UV'])
    rnd = N(nt, 'ShaderNodeAttribute'); rnd.attribute_type = 'GEOMETRY'; rnd.attribute_name = 'lr'
    t = sy; s = math_(nt, 'ABSOLUTE', math_(nt, 'SUBTRACT', math_(nt, 'MULTIPLY', sx, 2.0), 1.0))                                                 # t — вдоль листа, s — от центральной жилки (0…1)
    # боковые жилки: полосы под углом к центральной, густота растёт к основанию
    side = math_(nt, 'ABSOLUTE', math_(nt, 'SINE', math_(nt, 'MULTIPLY', math_(nt, 'SUBTRACT', math_(nt, 'MULTIPLY', t, 26.0), math_(nt, 'MULTIPLY', s, 11.0)), 1.0)))
    side = smooth_(nt, side, .80, .98)
    sidew = math_(nt, 'MULTIPLY', side, smooth_(nt, s, .06, .35))
    mid = math_(nt, 'SUBTRACT', 1.0, smooth_(nt, s, .018, .055))                                                                                  # центральная жилка
    veins = math_(nt, 'MAXIMUM', math_(nt, 'MULTIPLY', sidew, .55), mid)
    g = ramp(nt, math_(nt, 'ADD', math_(nt, 'MULTIPLY', t, .8), math_(nt, 'MULTIPLY', rnd.outputs['Fac'], .35)), [(0, (.010, .036, .008)), (.55, (.022, .070, .014)), (1, (.050, .112, .024))])
    hv = mix_(nt, g, (.10, .13, .025, 1.0), math_(nt, 'MULTIPLY', rnd.outputs['Fac'], .30), blend='MIX')                                              # часть листьев желтее
    col = mix_(nt, hv, (.10, .18, .05, 1.0), math_(nt, 'MULTIPLY', veins, .5))                                                                    # жилки светлее
    edge = smooth_(nt, s, .85, 1.0); col = mix_(nt, col, (.10, .20, .05, 1.0), math_(nt, 'MULTIPLY', edge, .3))                                      # край чуть темнее и насыщеннее
    mott = noise_(nt, N(nt, 'ShaderNodeTexCoord').outputs['Object'], 14.0, 2, .5, .4); col = mix_(nt, col, rgb_combine(nt, .88, .96, .84), math_(nt, 'MULTIPLY', mott, .22), blend='MULTIPLY')
    link(nt, col, b.inputs['Base Color'])
    link(nt, bump(nt, math_(nt, 'SUBTRACT', math_(nt, 'MULTIPLY', veins, 1.0), math_(nt, 'MULTIPLY', mott, .25)), .35, .005), b.inputs['Normal'])
    pset(b, rough=.5, spec=.35, sheen=.2, sheen_r=.5, sss=.12, sss_r=(.7, 1.0, .25), sss_s=.02)
    # просвечиваемость: часть света проходит сквозь тонкий лист (Translucent) — на просвет лист светлее и жёлто-зеленее
    tr = N(nt, 'ShaderNodeBsdfTranslucent'); tr.inputs['Color'].default_value = (.16, .30, .05, 1.0)
    mx = N(nt, 'ShaderNodeMixShader'); mx.inputs['Fac'].default_value = .12
    for l in list(nt.links):
        if l.to_node == out: nt.links.remove(l)
    link(nt, b.outputs['BSDF'], mx.inputs[1]); link(nt, tr.outputs['BSDF'], mx.inputs[2]); link(nt, mx.outputs['Shader'], out.inputs['Surface'])
    return m


def mat_bark():
    """стебель: тёмно-оливково-коричневая кора, продольные борозды, светлые чечевички, более светлый узел у основания листа"""
    m, nt, b, out = new_mat('nw_bark'); tc = tex_coord(nt)
    mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (60.0, 60.0, 4.0); link(nt, tc.outputs['Object'], mp.inputs['Vector'])
    st = noise_(nt, mp.outputs[0], 1.0, 5, .6); len_ = noise_(nt, tc.outputs['Object'], 25.0, 3)
    col = ramp(nt, math_(nt, 'ADD', math_(nt, 'MULTIPLY', st, .7), math_(nt, 'MULTIPLY', len_, .3)), [(0, (.06, .045, .025)), (.5, (.13, .10, .05)), (1, (.22, .17, .09))])
    link(nt, col, b.inputs['Base Color']); link(nt, bump(nt, st, .8, .004), b.inputs['Normal']); pset(b, rough=.7, spec=.25)
    return m


def mat_brass():
    """латунь: браширование по окружности (микроцарапины концентрическими кольцами), анизотропный блик (касательная — вдоль колец), фаска, френель; лёгкие пятна окисления"""
    m, nt, b, out = new_mat('nw_brass'); tc = tex_coord(nt)
    rad = N(nt, 'ShaderNodeVectorMath', operation='LENGTH'); sep = N(nt, 'ShaderNodeSeparateXYZ'); link(nt, tc.outputs['Object'], sep.inputs[0])
    xy = N(nt, 'ShaderNodeCombineXYZ'); link(nt, sep.outputs['X'], xy.inputs['X']); link(nt, sep.outputs['Y'], xy.inputs['Y']); link(nt, xy.outputs[0], rad.inputs[0]); r = rad.outputs['Value']
    ring = N(nt, 'ShaderNodeTexNoise'); ring.inputs['Detail'].default_value = 3.0; ring.inputs['Roughness'].default_value = .6
    rv = N(nt, 'ShaderNodeCombineXYZ'); rz = math_(nt, 'ADD', r, math_(nt, 'ABSOLUTE', sep.outputs['Z'])); link(nt, math_(nt, 'MULTIPLY', rz, 700.0), rv.inputs['X']); link(nt, math_(nt, 'MULTIPLY', rz, 2.0), rv.inputs['Y'])      # кольца: на верхней плоскости меняется радиус, на боковой — высота; link(nt, rv.outputs[0], ring.inputs['Vector'])
    br = ring.outputs['Fac']; patch = noise_(nt, tc.outputs['Object'], 1.3, 4, .6)
    col = ramp(nt, math_(nt, 'ADD', math_(nt, 'MULTIPLY', br, .7), math_(nt, 'MULTIPLY', patch, .5)), [(0, (.55, .36, .12)), (1, (.88, .68, .30))]); link(nt, col, b.inputs['Base Color'])
    link(nt, bump(nt, br, .30, .0025), b.inputs['Normal'])
    tg = N(nt, 'ShaderNodeTangent'); tg.direction_type = 'RADIAL'; tg.axis = 'Z'; link(nt, tg.outputs['Tangent'], b.inputs['Tangent'])
    pset(b, metal=1.0, rough=math_(nt, 'ADD', .30, math_(nt, 'MULTIPLY', br, .10)), aniso=.75, aniso_rot=0.0, spec=.6)
    return m


# ------------------------------------------------------------------ геометрия
PET = .22                                                                                       # длина черешка в долях длины пластины листа (как в news_room_layout.py и src/news-room.js)


def finish(o, mat, smooth=True, subsurf=0, bevel=0.0, seg=3):
    o.data.materials.clear(); o.data.materials.append(mat)
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
    if bevel:
        bv = o.modifiers.new('bev', 'BEVEL'); bv.width = bevel; bv.segments = seg; bv.limit_method = 'ANGLE'; bv.angle_limit = math.radians(35)
    if subsurf:
        ss = o.modifiers.new('ss', 'SUBSURF'); ss.levels = subsurf; ss.render_levels = subsurf
    return o


def mesh_obj(name, bm, loc=(0, 0, 0)):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.location = loc; return o


def box_obj(name, size, loc, rot=0.0, bevel=0.0, seg=3, mat=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.object; o.name = name; o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.rotation_euler = (0, 0, math.radians(rot))
    if mat is not None: finish(o, mat, smooth=False, bevel=bevel, seg=seg)
    return o


def lathe_obj(name, prof, segs, loc, mat, subsurf=1):
    """тело вращения по профилю [(r, z)] (ед.), гладкое затенение; профиль можно замкнуть через ось"""
    bm = bmesh.new(); rings = []
    for r, z in prof:
        ring = []
        for k in range(segs): a = 2 * math.pi * k / segs; ring.append(bm.verts.new((r * math.cos(a), r * math.sin(a), z)))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for k in range(segs):
            try: bm.faces.new((rings[i][k], rings[i][(k + 1) % segs], rings[i + 1][(k + 1) % segs], rings[i + 1][k]))
            except ValueError: pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); o = mesh_obj(name, bm, loc); finish(o, mat, True, subsurf); return o


def spline(points, n=64):
    """Catmull-Rom по точкам профиля → гладкая кривая (n точек)"""
    pts = [np.array(p, float) for p in points]; pts = [pts[0]] + pts + [pts[-1]]; out = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[i + 1], pts[i + 2]; m = max(2, int(n / (len(points) - 1)))
        for j in range(m):
            t = j / m; out.append(.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(pts[-2]); return out


def build_vase(mat):
    v = L['vase']; prof = [(r / U, h / U) for r, h in v['prof']]                                  # внешний профиль от низа к горлу
    pts = [(0.0, 0.0)] + prof; sm = spline(pts, 90); top_r, top_h = prof[-1]
    # кромка горловины: скругление радиусом 0,35 мм… (≈ 3,5 мм) и стенка внутрь
    t = .045
    lip = [(top_r - t * (1 - math.cos(a)) , top_h + t * math.sin(a)) for a in np.linspace(0, math.pi, 8)]
    inner = [(top_r - 2 * t, top_h - .08), (top_r - 2 * t, top_h - .6), (top_r * .6, top_h - 1.1), (.0, top_h - 1.2)]
    profile = [tuple(p) for p in sm] + lip + inner
    return lathe_obj('vase', profile, 128, P(v['x'], v['y'], SH['top']), mat, subsurf=1)


def build_ball(mat):
    b = L['ball']; r = b['r'] / U
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=96, ring_count=48, location=P(b['x'], b['y'], SH['top'] + b['r'])); o = bpy.context.object; o.name = 'ball'
    bpy.ops.object.shade_smooth(); o.data.materials.clear(); o.data.materials.append(mat); return o


def mat_frame_emboss(m, w, d, inset=.10, lw=.012, depth=1.0, gold=False):
    """тиснение рамкой на верхней крышке: канавка вдоль прямоугольника (bump), цвет в канавке чуть темнее (или золотая фольга)"""
    nt = m.node_tree; b = [n for n in nt.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled'][0]; tc = tex_coord(nt); x, y, z = sep_xyz(nt, tc.outputs['Object'])
    ax = math_(nt, 'SUBTRACT', math_(nt, 'ABSOLUTE', x), w / 2 - inset); ay = math_(nt, 'SUBTRACT', math_(nt, 'ABSOLUTE', y), d / 2 - inset)
    dist = math_(nt, 'ABSOLUTE', math_(nt, 'MAXIMUM', ax, ay)); groove = math_(nt, 'SUBTRACT', 1.0, smooth_(nt, dist, lw * .25, lw))
    top = smooth_(nt, z, .0, .0001)
    g2 = math_(nt, 'MULTIPLY', groove, top)
    nrm = [l.from_socket for l in nt.links if l.to_socket == b.inputs['Normal']]
    link(nt, bump(nt, math_(nt, 'MULTIPLY', g2, -1.0), depth, .004, nrm[0] if nrm else None), b.inputs['Normal'])
    src = [l.from_socket for l in nt.links if l.to_socket == b.inputs['Base Color']]; cur = src[0] if src else b.inputs['Base Color'].default_value
    link(nt, mix_(nt, cur, (.78, .58, .26, 1.0) if gold else (0.0, 0.0, 0.0, 1.0), math_(nt, 'MULTIPLY', g2, .85 if gold else .25)), b.inputs['Base Color'])


def build_books():
    """стопка книг корешками к зрителю: у каждой — два картонных переплёта, блок страниц (срез с линиями листов), скруглённый корешок (ткань/кожа) с золотыми рёбрами и панелью без текста, на верхней — тиснение рамкой; потёртые края"""
    pages = mat_paper_edge(); gold = mat_gold_line(); objs = []
    for k, b in enumerate(L['books']):
        w, d, h = b['w'] / U, b['d'] / U, b['h'] / U; cx, cy, z0 = b['x'] / U + DX, -b['y'] / U, b['z'] / U; rot = math.radians(-b['rot'])
        light = (.84, .78, .64) if b['c'] != 'navy' else (.34, .38, .50)
        m = mat_cloth(b['c']); mat_edge_wear(m, light=light, amount=.7)
        mt = mat_cloth(b['c']); mat_edge_wear(mt, light=light, amount=.7)
        if k == len(L['books']) - 1: mat_frame_emboss(mt, w, d, .12, .014, 1.2)
        bd = .018; sp = .06; parts = []
        def add(name, size, off, mt_, bevel=.0, seg=2):
            o = box_obj('bk%d_%s' % (k, name), size, (0, 0, 0), 0, bevel, seg, mt_); o.location = off; parts.append(o); return o
        add('bot', (w, d, bd), (0, 0, bd / 2), m, .005)
        add('top', (w, d, bd), (0, 0, h - bd / 2), mt, .005)
        add('blk', (w - .05, d - sp - .03, h - 2 * bd - .006), (0, sp / 2 - .004, h / 2), pages)
        add('spine', (w, sp, h), (0, -(d / 2 - sp / 2), h / 2), m, h * .42, 4)
        ys = -(d / 2) - .002
        for bx in (-.36, -.12, .12, .36):
            add('rib', (.016, sp * .9, h * .96), (bx * w, ys + sp * .4, h / 2), gold, .005, 2)
        add('lab', (w * .20, .004, h * .5), (0, ys + .001, h / 2), gold, .0015, 2)
        emp = bpy.data.objects.new('book%d' % k, None); bpy.context.scene.collection.objects.link(emp); emp.location = (cx, cy, z0); emp.rotation_euler = (0, 0, rot)
        for o in parts: o.parent = emp
        objs += parts
    return objs


def build_ribbon(mat):
    """ляссе: закладка лежит на верхней крышке и свисает по корешку, чуть изогнута"""
    bk = L['books'][-1]; w, d, h = bk['w'] / U, bk['d'] / U, bk['h'] / U; x0 = bk['x'] / U + DX + .30; yS = -bk['y'] / U - d / 2; z0 = bk['z'] / U + h
    bm = bmesh.new(); n = 18; wd = .05; rows = []
    for i in range(n + 1):
        t = i / n
        if t < .52: y = yS + .5 - t / .52 * .5; z = z0 + .006
        else: u = (t - .52) / .48; y = yS - .012 * math.sin(u * 3); z = z0 + .006 - u ** 1.3 * .30 + math.sin(u * 9) * .003
        xx = x0 + math.sin(t * 4) * .008; rows.append((bm.verts.new((xx - wd / 2, y, z)), bm.verts.new((xx + wd / 2, y, z))))
    for i in range(n):
        try: bm.faces.new((rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]))
        except ValueError: pass
    o = mesh_obj('ribbon', bm); finish(o, mat, True, 1); return o


def build_plinth(mat):
    x0, x1, d, top = SH['x0'] / U + DX, SH['x1'] / U + DX, SH['d'] / U, SH['top'] / U
    o = box_obj('plinth', ((x1 - x0), d - .01, top), (((x0 + x1) / 2), -(d / 2 + .005), top / 2), 0, _f('NW_PBEV', .045), 3, mat); return o


def tube(bm, pts, radii, seg=6):
    rings = []
    for i, (p, r) in enumerate(zip(pts, radii)):
        tan = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); a = tan.cross(Vector((0, 0, 1)))
        if a.length < .01: a = tan.cross(Vector((1, 0, 0)))
        a.normalize(); bb = tan.cross(a).normalized(); ring = []
        for k in range(seg): th = 2 * math.pi * k / seg; ring.append(bm.verts.new(p + a * (r * math.cos(th)) + bb * (r * math.sin(th))))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for k in range(seg): bm.faces.new((rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]))


def add_leaf(bm, uvl, base, ev, eu, en, W, Ln, fold, droop, twist, asym, phase=0, NU=9, NV=22):
    """лист-сетка: ширина по синусоиде (острый кончик, сужение к черешку), складка по центральной жилке, провисание и скрутка; UV: u поперёк, v вдоль (для жилок)"""
    grid = []
    for iv in range(NV + 1):
        t = iv / NV; hw = .5 * W * (math.sin(math.pi * (t ** .72)) ** .8) * (1 + .06 * math.sin(t * 5 + phase)) + 1e-5; row = []
        for iu in range(NU + 1):
            s = iu / NU * 2 - 1; sw = s * hw * (1 + asym * s); th = twist * t; cs, sn = math.cos(th), math.sin(th)
            ox = sw * cs; oz = sw * sn + fold * W * abs(s) * (math.sin(math.pi * min(1, t * 1.15)) ** .7)
            pos = base + eu * (t * Ln) + ev * ox + en * oz - Vector((0, 0, droop * Ln * t * t))
            row.append((bm.verts.new(pos), (iu / NU, t)))
        grid.append(row)
    out = []
    for iv in range(NV):
        for iu in range(NU):
            try: f = bm.faces.new((grid[iv][iu][0], grid[iv][iu + 1][0], grid[iv + 1][iu + 1][0], grid[iv + 1][iu][0]))
            except ValueError: continue
            f.smooth = True
            for lp, g in zip(f.loops, (grid[iv][iu][1], grid[iv][iu + 1][1], grid[iv + 1][iu + 1][1], grid[iv + 1][iu][1])): lp[uvl].uv = g
            out.append(len(bm.faces) - 1)                                                              # индекс по порядку создания
    return out


def build_plant(m_leaf, m_bark):  # noqa: E302
    """растение из той же раскладки, что и CSS: стебли — трубки по ломаным (по 4 отрезка на ветку, кора), черешки, листья — сетка с изгибом по центральной жилке, провисанием и скруткой"""
    rnd = random.Random(5)
    # стебли
    bm = bmesh.new(); st = L['stems']
    for bi in range(len(st) // 4):
        seg = st[bi * 4: bi * 4 + 4]
        # полилиния: начало отрезка k = p_k + a/2, конец = начало + b
        pl = [V([seg[0]['p'][0] + seg[0]['a'][0] / 2, seg[0]['p'][1] + seg[0]['a'][1] / 2, seg[0]['p'][2] + seg[0]['a'][2] / 2])]
        for s in seg: pl.append(pl[-1] + Vector((s['b'][0] / U, -s['b'][1] / U, s['b'][2] / U)))
        # подробнее: Catmull-Rom по вершинам, радиус от 2,6 мм до 1,3 мм, лёгкое вздутие на каждом шаге (узлы)
        sp = [np.array(p) for p in pl]; dense = spline([tuple(p) for p in sp], 40); pts3 = [Vector(p) for p in dense]
        rad = []
        for i in range(len(pts3)): t = i / (len(pts3) - 1); rr = (.026 - .013 * t) * (1 + .22 * max(0, math.cos(t * 4 * 2 * math.pi) ** 24)); rad.append(rr)
        tube(bm, pts3, rad)
    o = mesh_obj('stems', bm); finish(o, m_bark, True)
    # черешки
    bm = bmesh.new()
    for pt in L['petioles']:
        c = V([pt['p'][0] + pt['a'][0] / 2, pt['p'][1] + pt['a'][1] / 2, pt['p'][2] + pt['a'][2] / 2]); e = c + Vector((pt['b'][0] / U, -pt['b'][1] / U, pt['b'][2] / U))
        tube(bm, [c, (c + e) / 2 + Vector((0, 0, -.004)), e], [.0085, .007, .006], 5)
    op = mesh_obj('petioles', bm); finish(op, m_bark, True)
    # листья
    bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); faces_rand = []
    for li, lf in enumerate(L['leaves']):
        a = Vector((lf['a'][0], -lf['a'][1], lf['a'][2])) / U; b = Vector((lf['b'][0], -lf['b'][1], lf['b'][2])) / U; base = V(lf['p']) + a / 2
        eu = b.normalized(); ev = a.normalized(); en = ev.cross(eu).normalized()
        if en.y > 0: en = -en                                                                          # лицевая сторона — к зрителю (−Y)
        fs = add_leaf(bm, uvl, base, ev, eu, en, a.length, b.length, (.10 + .06 * rnd.random()) * (1 if lf['h'] > 0 else -1), .03 + .05 * rnd.random(), rnd.uniform(-.55, .55), rnd.uniform(-.1, .1), li)
        faces_rand += [(fi, lf['h'] * .5 + .5) for fi in fs]
    ol = mesh_obj('leaves', bm); finish(ol, m_leaf, True)
    me = ol.data; attr = me.attributes.new('lr', 'FLOAT', 'FACE')
    for fi, r in faces_rand:
        if fi < len(attr.data): attr.data[fi].value = r
    return [o, op, ol]


# ------------------------------------------------------------------ свет, мир, настройки
def build_lights(sc):
    az, el = math.radians(_f('NW_AZ', 52.0)), math.radians(_f('NW_EL', 28.0))
    d = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), -math.sin(el))).normalized()
    T0 = Vector((_f('NW_TX', -4.0), 0.0, 5.0)); Lp = T0 - d * _f('NW_LD', 11.0)
    key = bpy.data.lights.new('key', 'AREA'); key.shape = 'RECTANGLE'; key.size = _f('NW_KS', 7.0); key.size_y = _f('NW_KSY', 9.5); key.energy = _f('NW_KEY', 2000.0); key.color = (1.0, .92, .80)
    ko = bpy.data.objects.new('key', key); sc.collection.objects.link(ko); ko.location = Lp; ko.rotation_euler = (T0 - Lp).to_track_quat('-Z', 'Y').to_euler(); ko.visible_camera = False
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = _f('NW_SUN', 9.0); sun.angle = math.radians(_f('NW_SUNA', 1.3)); sun.color = (1.0, .93, .82)
    so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so); so.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    rf = bpy.data.lights.new('rim', 'AREA'); rf.shape = 'RECTANGLE'; rf.size = 16; rf.size_y = 10; rf.energy = _f('NW_RIM', 2300.0); rf.color = (.93, .94, 1.0)
    ro = bpy.data.objects.new('rim', rf); sc.collection.objects.link(ro); ro.location = Vector((22, -26, 9)); ro.rotation_euler = (Vector((0, 0, 5)) - ro.location).to_track_quat('-Z', 'Y').to_euler(); ro.visible_camera = False
    w = bpy.data.worlds.new('w'); w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']; bg.inputs['Strength'].default_value = _f('NW_SKY', .36)
    # для диффузного света небо ровное (как у стены), для отражений (латунь, глазурь, мрамор, стекло) — градиент: светлый верх с окном, тёмный низ
    tcw = N(nt, 'ShaderNodeTexCoord'); sz = N(nt, 'ShaderNodeSeparateXYZ'); link(nt, tcw.outputs['Generated'], sz.inputs[0])
    refl = ramp(nt, map_range(nt, sz.outputs['Z'], -1.0, 1.0, 0.0, 1.0), [(0, (.10, .08, .06)), (.45, (.55, .50, .42)), (.75, (1.2, 1.1, .95)), (1, (2.2, 2.0, 1.7))])
    lp = N(nt, 'ShaderNodeLightPath')
    mx = mix_(nt, (1.0, .975, .94, 1.0), refl, lp.outputs['Is Glossy Ray']); link(nt, mx, bg.inputs['Color']); sc.world = w


def render_settings(sc, w, h, spp, transparent=False, exposure=None):
    r = sc.render; r.engine = 'CYCLES'; r.resolution_x = w; r.resolution_y = h; r.resolution_percentage = 100
    r.image_settings.file_format = 'PNG'; r.image_settings.color_depth = '16'; r.image_settings.color_mode = 'RGBA' if transparent else 'RGB'; r.film_transparent = transparent
    r.threads_mode = 'FIXED'; r.threads = int(_f('NW_THREADS', 4)); r.use_persistent_data = False
    cy = sc.cycles; cy.device = 'CPU'; cy.samples = spp; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .006; cy.adaptive_min_samples = 24
    cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; cy.denoising_prefilter = 'ACCURATE'
    cy.max_bounces = 8; cy.diffuse_bounces = 4; cy.glossy_bounces = 4; cy.transmission_bounces = 4; cy.transparent_max_bounces = 16; cy.sample_clamp_indirect = 6.0; cy.filter_width = 1.1
    vs = sc.view_settings; vs.view_transform = 'AgX'; vs.look = 'AgX - Medium High Contrast'; vs.exposure = _f('NW_EXP', -.4) if exposure is None else exposure


def ortho_camera(sc, target, view_dir, scale, name='cam', dist=40.0):
    """ортогональная камера: смотрит вдоль view_dir (единичный вектор), в центре кадра — target, scale — ширина кадра в ед."""
    cd = bpy.data.cameras.new(name); cd.type = 'ORTHO'; cd.ortho_scale = scale; cd.sensor_fit = 'HORIZONTAL'; cd.clip_end = 400
    co = bpy.data.objects.new(name, cd); sc.collection.objects.link(co); vd = Vector(view_dir).normalized()
    co.location = Vector(target) - vd * dist
    co.rotation_euler = (0, 0, 0) if abs(vd.z) > .999 else vd.to_track_quat('-Z', 'Y').to_euler(); sc.camera = co; return co


def hide_from_camera(objs):
    for o in objs: o.visible_camera = False
