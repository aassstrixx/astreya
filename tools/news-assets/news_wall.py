#!/usr/bin/env python3
"""Стена за столом для страницы «Новости» (news.html, css/news-table.css → .np-wall): штукатурная стена с травертиновым плинтусом, полкой и тремя вещами на ней.
Заменяет «дымку» (плоский цвет и молочный градиент), в которую раньше уходил дальний край пола: за столом настоящее помещение, а линия «стена — пол» — настоящий плинтус.

Сцена (Blender / Cycles, CPU, OIDN), масштаб как у пола и стола: 1 ед. = 10 см, 1 px плоскости = 0,5 мм (0,005 ед.). Стена — плоскость 6000×2400 px (30×12 ед. = 3,0×1,2 м);
в CSS-3D сцене она стоит вертикально на северной кромке пола, на 1000 px севернее оси стола, а камера CSS наклонена на 54° (взгляд сверху под 36° к горизонту).
Поэтому кадр — ортогональный вид под ТЕМ ЖЕ углом 36° сверху (видны верх полки, горловина вазы, верх стопки), а постобработка растягивает кадр по вертикали на 1/cos 36° (в рендере высота кадра = 12·cos 36° ед.):
точки самой стены ложатся ровно как при виде спереди, а то, что стоит перед стеной (полка, вещи), при стартовом наклоне камеры выглядит так, как должно. Перспективу и наклон дальше делает CSS.
  • штукатурка: пак CC0 plaster-warm-wall (гладкая тёплая штукатурка, тонкие стыки панелей через ≈ 70 см) + фактура шпателя plaster-light-trowel вполсилы (неровности и облака, но не «бетон»);
  • плинтус: травертин (тот же материал, что у пола и ножки стола — tools/showroom-assets/news/table_glass.py, stone_mat), высота 12 см, выступает на 12 мм, фаска по верхней кромке;
  • полка: плита травертина глубиной 20 см на высоте 30 см от пола; на ней — стопка журналов (без текста: кремовые и тёмно-синие обложки), керамическая ваза с веткой (ветка — тот же рисунок, что у растения в зале главной,
    assets/showroom/layer-plant.webp, как карточка с прозрачностью: даёт настоящую тень листьев) и каменный шар. Вещи стоят справа (на экране — справа от заголовка и от газеты): слева ваза с веткой, правее стопка журналов, у края — шар;
  • свет — тот же, что в кадре пола: окно слева сверху (прямоугольный источник) + узкое «солнце» с тем же направлением (чёткие тени) + мягкий свет неба; свет идёт слева-спереди под скользящим углом:
    фактура читается, тени полки, вазы и листьев падают вправо-вниз — длинные и мягкие, как в зале главной (assets/house-hall/poster-d.webp);
  • пол перед стеной в кадре не виден (камера смотрит вдоль него), но даёт отражённый свет и затенение у плинтуса. Падение света от верха к низу — в постобработке (news_wall_post.py).

Запуск (нужен bpy; 4000×1600, 96 сэмплов ≈ 9–10 мин на 4 ядрах):
  python3 tools/news-assets/news_wall.py /tmp/news_wall_raw.png                                   # 16-битный PNG, компоновка для ПК
  NW_DX=-4 NW_W=1600 NW_SPP=64 python3 tools/news-assets/news_wall.py /tmp/news_wall_raw_m.png    # компоновка для телефона: вещи сдвинуты влево (на узком экране видна только середина стены)
  python3 tools/news-assets/news_wall_post.py /tmp/news_wall_raw.png /tmp/news_wall_raw_m.png     # цвет (как у пола) + assets/news/wall.webp и wall-m.webp
Быстрый пробный кадр: NW_W=1000 NW_SPP=24. Переменные: NW_W (ширина, 4000), NW_SPP (сэмплов, 96), NW_EXP (экспозиция, −0,4), NW_KEY / NW_SUN / NW_SKY (окно, солнце, небо), NW_AZ (угол света от нормали стены, 52°),
NW_EL (угол света над горизонтом, 28°), NW_DX (сдвиг полки и вещей по стене, ед.), NW_SZ (высота полки, ед., 3,0), NW_CAM (угол взгляда сверху, 36°; 90 — вид строго спереди), NW_GOBO=1 (добавить тень «дальней» ветки), NW_THREADS (4)."""
import bpy, math, os, sys
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'showroom-assets', 'news'))
import table_glass as TG                                   # общие узлы и травертин пола (импорт ничего не рисует)
N, nodes_of, link, math_, mix_, img_tex, noise_, smooth_ = TG.N, TG.nodes_of, TG.link, TG.math_, TG.mix_, TG.img_tex, TG.noise_, TG.smooth_
_f = lambda k, d: float(os.environ.get(k, d))
OUT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else '/tmp/news_wall_raw.png'
TMP = os.environ.get('NW_TMP', '/tmp'); os.makedirs(TMP, exist_ok=True)
WALL_W, WALL_H = 30.0, 12.0                                # ед.: 6000×2400 px плоскости
RW = int(_f('NW_W', 4000)); SPP = int(_f('NW_SPP', 96))
CAM_EL = math.radians(_f('NW_CAM', 0.0))                   # угол взгляда сверху (0 — строго спереди; предметов в кадре нет, только стена и их тени)
RH = int(round(RW * WALL_H * math.cos(CAM_EL) / WALL_W))   # высота кадра = проекция стены (12 ед.) под углом: 12·cos(36°); до 2400 px плоскости её растягивает постобработка (1/cos)
DX = _f('NW_DX', 0.0); SHELF_Z = _f('NW_SZ', 2.6); K = _f('NW_K', .88)          # K — размер вещей (1 = 25-см ваза)
TEXD = os.path.join(ROOT, 'tools', 'showroom-assets', 'textures')


def plaster_mat():
    m = bpy.data.materials.new('nw_plaster'); nt = nodes_of(m)
    out = N(nt, 'ShaderNodeOutputMaterial'); b = N(nt, 'ShaderNodeBsdfPrincipled'); link(nt, b.outputs['BSDF'], out.inputs['Surface'])
    tc = N(nt, 'ShaderNodeTexCoord')

    def mapping(tile, ox=0.0, oy=0.0):
        mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / tile, 1 / tile, 1.0); mp.inputs['Location'].default_value = (ox, oy, 0.0); link(nt, tc.outputs['Object'], mp.inputs['Vector']); return mp.outputs['Vector']
    vw = mapping(_f('NW_TILE_W', 28.0), .11, .2)                                              # гладкая штукатурка: стыки панелей через ≈ 70 см
    vt = mapping(_f('NW_TILE_T', 30.0), .35, .30)                                             # шпатель: одна плитка на всю стену
    base = img_tex(nt, os.path.join(TEXD, 'plaster-warm-wall', 'color.jpg'), 'sRGB', vw)
    trow = img_tex(nt, os.path.join(TEXD, 'plaster-light-trowel', 'color.jpg'), 'sRGB', vt)
    warm = mix_(nt, base.outputs['Color'], (1.0, .90, .76, 1.0), 1.0, blend='MULTIPLY')       # тёплый песочный тон поверх серо-бежевого пака
    mott = mix_(nt, (1.0, 1.0, 1.0, 1.0), trow.outputs['Color'], _f('NW_MOTTLE', .65))        # фактура шпателя вполсилы: пятна и мазки, но не «бетон»
    col = mix_(nt, warm, mott, 1.0, blend='MULTIPLY')
    cloud = noise_(nt, tc.outputs['Object'], .22, 3, .55)                                   # крупные облака: ручная штукатурка неровно впитала цвет (±6 %)
    cl = N(nt, 'ShaderNodeCombineColor'); [link(nt, math_(nt, 'ADD', .94, math_(nt, 'MULTIPLY', cloud, .12)), cl.inputs[i]) for i in range(3)]
    col = mix_(nt, col, cl.outputs['Color'], 1.0, blend='MULTIPLY')
    link(nt, col, b.inputs['Base Color'])
    nm = img_tex(nt, os.path.join(TEXD, 'plaster-warm-wall', 'normal.jpg'), 'Non-Color', vw)
    nn = N(nt, 'ShaderNodeNormalMap'); nn.inputs['Strength'].default_value = _f('NW_NORM', .4); link(nt, nm.outputs['Color'], nn.inputs['Color'])
    dsp = img_tex(nt, os.path.join(TEXD, 'plaster-light-trowel', 'disp.jpg'), 'Non-Color', vt)
    bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = _f('NW_BUMP', .7); bp.inputs['Distance'].default_value = .012; link(nt, dsp.outputs['Color'], bp.inputs['Height']); link(nt, nn.outputs['Normal'], bp.inputs['Normal'])
    link(nt, bp.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = .68
    for kk, vv in (('Specular IOR Level', .35), ('Specular', .35)):
        if kk in b.inputs: b.inputs[kk].default_value = vv
    return m


def floor_mat():
    m = bpy.data.materials.new('nw_floor'); nt = nodes_of(m)
    out = N(nt, 'ShaderNodeOutputMaterial'); b = N(nt, 'ShaderNodeBsdfPrincipled'); link(nt, b.outputs['BSDF'], out.inputs['Surface'])
    b.inputs['Base Color'].default_value = (.74, .64, .50, 1); b.inputs['Roughness'].default_value = .5; return m


def simple(name, rgb, rough=.6, spec=.4):
    m = bpy.data.materials.new(name); nt = nodes_of(m); out = N(nt, 'ShaderNodeOutputMaterial'); b = N(nt, 'ShaderNodeBsdfPrincipled'); link(nt, b.outputs['BSDF'], out.inputs['Surface'])
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough
    for kk in ('Specular IOR Level', 'Specular'):
        if kk in b.inputs: b.inputs[kk].default_value = spec
    return m


def box(name, size, loc, mat, rot=0.0, bevel=.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.object; o.name = name; o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.rotation_euler = (0, 0, math.radians(rot)); o.data.materials.append(mat)
    if bevel:
        bv = o.modifiers.new('bev', 'BEVEL'); bv.width = bevel; bv.segments = 2; bv.limit_method = 'ANGLE'
    return o


def _egg(n=14):
    """контур листа — тот же, что у листьев в CSS (border-radius: 50% / 70% 70% 30% 30%: от основания (y = 0) вытянутая половина эллипса высотой .7, к кончику — .3): точки в долях ширины и длины"""
    pts = []
    for k in range(n + 1):                                                   # правая сторона от основания к кончику
        fy = k / n * 1.0; hw = .5 * math.sqrt(max(0, 1 - ((.7 - fy) / .7) ** 2)) if fy <= .7 else .5 * math.sqrt(max(0, 1 - ((fy - .7) / .3) ** 2)); pts.append((.5 + hw, fy))
    left = [(1 - x, y) for x, y in reversed(pts[1:-1])]
    return pts + left
LEAF = _egg()


def build_room(sc):
    """полка, книги, ваза, шар, ветка: раскладка — src/news-room.json (tools/news-assets/news_room_layout.py), в px сцены; здесь — единицы (÷200), ось y зеркальная (стена на y = 0 смотрит на −Y).
    Сами вещи на странице — настоящие объекты CSS-3D (src/pages/news.js), поэтому для камеры они здесь невидимы (NW_OBJ=hidden, по умолчанию): рендер даёт только стену с ИХ ТЕНЯМИ и светом — тень лежит на плоскости стены, как и должна."""
    import json
    L = json.load(open(os.path.join(ROOT, 'src', 'news-room.json'), encoding='utf-8')); U = 200.0
    hidden = os.environ.get('NW_OBJ', 'hidden') == 'hidden'
    objs = []
    def P(x, y, z): return Vector((x / U + DX, -y / U, z / U))
    sh = L['shelf']; shelf_m = TG.stone_mat('nw_shelf', joints=False, albedo=(.78, .69, .56), chroma=.62, honed=.40, box=True)
    objs.append(box('shelf', ((sh['x1'] - sh['x0']) / U, sh['d'] / U, sh['th'] / U), P((sh['x0'] + sh['x1']) / 2, sh['d'] / 2, sh['top'] - sh['th'] / 2), shelf_m, bevel=.03))
    cols = {'navy': (.035, .075, .16), 'paper': (.80, .72, .56), 'terra': (.52, .30, .20), 'ivory': (.86, .82, .72), 'sand': (.62, .50, .36)}
    for k, b in enumerate(L['books']):
        objs.append(box('mag%d' % k, (b['w'] / U, b['d'] / U, b['h'] / U), P(b['x'], b['y'], b['z'] + b['h'] / 2), simple('nw_b' + b['c'], cols[b['c']], .7, .3), b['rot'], .004))
    v = L['vase']; prof = [(0, 0)] + [(r / U, z / U) for r, z in v['prof']] + [(0, v['prof'][-1][1] / U)]
    vo = TG.lathe('vase', prof, 96, simple('nw_vase', (.84, .79, .70), .46, .45)); vo.location = P(v['x'], v['y'], v['z']); objs.append(vo)
    bl = L['ball']; bpy.ops.mesh.primitive_uv_sphere_add(radius=bl['r'] / U, segments=64, ring_count=32, location=P(bl['x'], bl['y'], bl['z'] + bl['r'])); sp = bpy.context.object; sp.name = 'ball'; bpy.ops.object.shade_smooth(); sp.data.materials.append(simple('nw_ball', (.84, .76, .64), .5, .3)); objs.append(sp)
    # листья и стебли: один меш из плоских многоугольников
    import bmesh
    me = bpy.data.meshes.new('leaves'); bm = bmesh.new()
    def vec(a): return Vector((a[0] / U, -a[1] / U, a[2] / U))
    for lf in L['leaves']:
        p0, A, B = vec(lf['p']), vec(lf['a']), vec(lf['b']); pts = [bm.verts.new(P(0, 0, 0) * 0 + Vector((p0.x + DX, p0.y, p0.z)) + A * fx + B * fy) for fx, fy in LEAF]
        bm.faces.new(pts)
    for st in L['stems'] + L.get('petioles', []):                            # стебли и черешки — тонкие ленты (тень тонкой ветки на стене)
        p0, A, B = vec(st['p']), vec(st['a']), vec(st['b']); q = [p0, p0 + A, p0 + A + B, p0 + B]; bm.faces.new([bm.verts.new(Vector((c.x + DX, c.y, c.z))) for c in q])
    bm.to_mesh(me); bm.free(); lo = bpy.data.objects.new('leaves', me); sc.collection.objects.link(lo); lo.data.materials.append(simple('nw_leafm', (.30, .40, .18), .6, .3)); objs.append(lo)
    if hidden:
        for o in objs: o.visible_camera = False                                             # тень остаётся, сам предмет камере не виден


def build(sc):
    pm = plaster_mat()
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, WALL_H / 2)); wl = bpy.context.object; wl.name = 'wall'
    wl.scale = (WALL_W, WALL_H, 1); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); wl.rotation_euler = (math.pi / 2, 0, 0); wl.data.materials.append(pm)
    # плинтус: 12 см высотой, выступает на 12 мм; травертин — как у пола
    SKH, SKT = _f('NW_SK', 1.2), .12
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -SKT / 2, SKH / 2)); sk = bpy.context.object; sk.name = 'skirting'; sk.scale = (WALL_W, SKT, SKH)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bv = sk.modifiers.new('bev', 'BEVEL'); bv.width = .025; bv.segments = 3; bv.limit_method = 'ANGLE'
    sk.data.materials.append(TG.stone_mat('nw_skirt', joints=False, albedo=(.70, .60, .47), chroma=.62, honed=.40, box=True))
    if os.environ.get('NW_OBJ', 'hidden') == 'hidden': sk.visible_camera = False       # плинтус на странице — отдельный объём (CSS-3D), в стене остаётся только его тень
    build_room(sc)
    # пол перед стеной: в кадре не виден (камера смотрит вдоль него), но отражает свет на низ стены и затеняет у плинтуса
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, -20, 0)); fl = bpy.context.object; fl.name = 'floor'; fl.scale = (80, 40, 1); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    fl.data.materials.append(floor_mat()); fl.visible_camera = False
    # ---- свет: идёт слева-спереди-сверху; стена смотрит на −Y
    az, el = math.radians(_f('NW_AZ', 52.0)), math.radians(_f('NW_EL', 28.0))
    d = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), -math.sin(el))).normalized()      # направление света (от источника к стене)
    T0 = Vector((_f('NW_TX', -4.0), 0.0, 5.0)); Lp = T0 - d * _f('NW_LD', 11.0)
    key = bpy.data.lights.new('key', 'AREA'); key.shape = 'RECTANGLE'; key.size = 7.0; key.size_y = 9.5; key.energy = _f('NW_KEY', 2000.0); key.color = (1.0, .92, .80)
    ko = bpy.data.objects.new('key', key); sc.collection.objects.link(ko); ko.location = Lp; ko.rotation_euler = (T0 - Lp).to_track_quat('-Z', 'Y').to_euler(); ko.visible_camera = False
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = _f('NW_SUN', 9.0); sun.angle = math.radians(1.3); sun.color = (1.0, .93, .82)
    so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so); so.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    # слабый заполняющий свет справа (отражённый от противоположной стены): тени не чёрные
    rf = bpy.data.lights.new('rim', 'AREA'); rf.shape = 'RECTANGLE'; rf.size = 16; rf.size_y = 10; rf.energy = _f('NW_RIM', 2300.0); rf.color = (.93, .94, 1.0)
    ro = bpy.data.objects.new('rim', rf); sc.collection.objects.link(ro); ro.location = Vector((22, -26, 9)); ro.rotation_euler = (Vector((0, 0, 5)) - ro.location).to_track_quat('-Z', 'Y').to_euler(); ro.visible_camera = False
    w = bpy.data.worlds.new('w'); w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (1.0, .975, .94, 1); bg.inputs['Strength'].default_value = _f('NW_SKY', .36); sc.world = w
    # ---- тень «дальней» ветки (необязательно): растение за кадром слева
    if _f('NW_GOBO', 0.0) > 0:
        lp = TG.leaf_alpha_png(os.path.join(TMP, 'nw_leaf.png'))
        lm = bpy.data.materials.new('nw_leaf'); nt = nodes_of(lm); out = N(nt, 'ShaderNodeOutputMaterial'); pb = N(nt, 'ShaderNodeBsdfPrincipled'); link(nt, pb.outputs['BSDF'], out.inputs['Surface'])
        tx = img_tex(nt, lp, 'Non-Color', N(nt, 'ShaderNodeTexCoord').outputs['UV'], 'Linear'); link(nt, tx.outputs['Alpha'], pb.inputs['Alpha'])
        S = Vector((_f('NW_LX', 1.0), 0.0, _f('NW_LZ', 7.5))); pos = S - d * _f('NW_LH', 16.0)
        bpy.ops.mesh.primitive_plane_add(size=1, location=pos); lf = bpy.context.object; lf.name = 'leaves'; lf.scale = (_f('NW_LW', 6.0), _f('NW_LW', 6.0) * 853 / 1589, 1)
        lf.rotation_euler = (-d).to_track_quat('Z', 'Y').to_euler(); lf.rotation_euler.rotate_axis('Z', math.radians(_f('NW_LR', 160.0))); lf.data.materials.append(lm)
        lf.visible_camera = False; lf.visible_diffuse = False; lf.visible_glossy = False; lf.visible_transmission = False; lf.visible_volume_scatter = False
    # ---- камера: ортогонально, под углом CAM_EL сверху; кадр по высоте = проекция стены, постобработка растягивает его по вертикали на 1/cos: точки стены ложатся как при виде спереди
    cd = bpy.data.cameras.new('cam'); cd.type = 'ORTHO'; cd.ortho_scale = WALL_W; cd.sensor_fit = 'HORIZONTAL'
    co = bpy.data.objects.new('cam', cd); sc.collection.objects.link(co)
    fwd = Vector((0, math.cos(CAM_EL), -math.sin(CAM_EL)))                                   # куда смотрит камера: вдоль +Y и вниз на CAM_EL
    co.location = Vector((0, 0, WALL_H / 2)) - fwd * 30.0; co.rotation_euler = (math.pi / 2 - CAM_EL, 0, 0); sc.camera = co


def settings(sc):
    r = sc.render; r.engine = 'CYCLES'; r.resolution_x = RW; r.resolution_y = RH; r.resolution_percentage = 100
    r.image_settings.file_format = 'PNG'; r.image_settings.color_depth = '16'; r.image_settings.color_mode = 'RGB'
    r.threads_mode = 'FIXED'; r.threads = int(_f('NW_THREADS', 4)); r.use_persistent_data = False
    cy = sc.cycles; cy.device = 'CPU'; cy.samples = SPP; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .006; cy.adaptive_min_samples = 24
    cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; cy.denoising_prefilter = 'ACCURATE'
    cy.max_bounces = 8; cy.diffuse_bounces = 4; cy.glossy_bounces = 4; cy.transmission_bounces = 4; cy.transparent_max_bounces = 16
    cy.sample_clamp_indirect = 6.0; cy.filter_width = 1.1
    vs = sc.view_settings; vs.view_transform = 'AgX'; vs.look = 'AgX - Medium High Contrast'; vs.exposure = _f('NW_EXP', -.4)
    if os.environ.get('NW_CROP'):
        x0, y0, x1, y1 = [float(v) for v in os.environ['NW_CROP'].split(',')]; r.use_border = True; r.use_crop_to_border = True
        r.border_min_x, r.border_max_x = x0, x1; r.border_min_y, r.border_max_y = 1 - y1, 1 - y0


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    build(sc); settings(sc); sc.render.filepath = OUT
    import time; t = time.time(); bpy.ops.render.render(write_still=True)
    print('готово: %s  %.0f с  %dx%d  %d spp' % (OUT, time.time() - t, RW, RH, SPP))


if __name__ == '__main__':
    main()
