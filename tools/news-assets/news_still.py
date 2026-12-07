#!/usr/bin/env python3
"""Предметы комнаты за столом («Новости») крупным планом, Blender / Cycles (нужен bpy). Режимы (первый аргумент):

  cluster OUT_DIR   ваза + шар + стопка книг с ляссе — кадры-импосторы под углами камеры CSS (rx = 54, 49, … 24°; угол взгляда над полом = 90° − rx): ортогональный вид, прозрачный фон,
                    без постамента, стены и пола (они в кадре не видны, но дают свет и тени на предметы). Кадр кладётся на ВЕРТИКАЛЬНУЮ плоскость y = y₀ (она проходит через ось вазы),
                    а CSS растягивает его по вертикали на 1/cos(угол) — тот же приём, что у стены: ошибка возникает только от глубины предмета (≤ 13 см) и между кадрами не заметна.
  plinth OUT_DIR    грани постамента (юг, запад, верх) с запечёнными тенями предметов, контактом с полом и бликами фасок; тень постамента на полу (RGBA).
  leaves OUT_DIR    атлас листьев (5 форм) с жилками, SSS и градиентом.
  cap OUT_DIR       верх золотого диска под стеклом: латунь, браширование, фаска.
Переменные: NS_RS (пикселей рендера на 1 px сцены, 1.3), NS_SPP (сэмплов), NS_RX (список углов через запятую), NS_ONLY (одна деталь для пробы).
Раскладка — src/news-room.json (news_room_layout.py), свет и экспозиция — как у стены (news_wall.py): кадры стыкуются по свету и тени."""
import bpy, math, os, sys, json
import numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import news_lib as NL
import news_plant as NP
from news_lib import _f, U, L, DX, SH, P

MODE = sys.argv[1] if len(sys.argv) > 1 else 'cluster'
OUTD = os.path.abspath(sys.argv[2]) if len(sys.argv) > 2 else '/tmp/news_still'; os.makedirs(OUTD, exist_ok=True)
RS = _f('NS_RS', 1.3); SPP = int(_f('NS_SPP', 64))
RXS = [float(v) for v in os.environ.get('NS_RX', '54,49,44,39,34,29,24').split(',')]


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True); return bpy.context.scene


def room_environment(sc, wall=True, floor=True):
    """стена, пол и постамент нужны предметам как источники отражённого света и теней; камере они не видны"""
    objs = []
    if wall:
        bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 6)); wl = bpy.context.object; wl.name = 'wall'; wl.scale = (60, 12, 1); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        wl.rotation_euler = (math.pi / 2, 0, 0); wl.data.materials.append(NL.mat_plaster()); objs.append(wl)
    if floor:
        bpy.ops.mesh.primitive_plane_add(size=1, location=(0, -20, 0)); fl = bpy.context.object; fl.name = 'floor'; fl.scale = (80, 40, 1); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        fl.data.materials.append(NL.mat_travertine('nw_floor_trav', albedo=(.74, .64, .50), seed=2, box=False)); objs.append(fl)
    return objs


def project_bounds(objs, view_dir, target):
    """габариты объектов в плоскости кадра ортогональной камеры: (x_min, x_max, v_min, v_max), v — вверх по кадру"""
    vd = Vector(view_dir).normalized(); up = Vector((0, 0, 1)) - vd * vd.z; up.normalize(); rt = vd.cross(up).normalized()
    xs, vs = [], []
    dg = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        if o.type != 'MESH': continue
        oe = o.evaluated_get(dg); me = oe.to_mesh()
        for v in me.vertices:
            w = oe.matrix_world @ v.co; d = w - Vector(target); xs.append(d.dot(rt)); vs.append(d.dot(up))
        oe.to_mesh_clear()
    return min(xs), max(xs), min(vs), max(vs)


def render(path):
    bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True)


def mode_cluster():
    sc = clear(); NL.build_lights(sc); env = room_environment(sc); plinth = NL.build_plinth(NL.mat_travertine('nw_plinth', seed=4))
    vase = NL.build_vase(NL.mat_ceramic()); ball = NL.build_ball(NL.mat_marble()); books = NL.build_books(); peb = NL.build_pebble(); plant = NP.build_plant()
    still = [vase, ball, peb] + plant + books
    NL.hide_from_camera(env + [plinth])
    # центр кадра — точка на вертикальной плоскости y = 310 px (между осью вазы и стопкой книг): тут же в CSS стоит карточка
    TXo, TYp, TZo = _f('NS_TX', 250), _f('NS_TY', 300), _f('NS_TZ', 180)
    T = P(L['vase']['x'] + TXo, TYp, SH['top'] + TZo)
    meta = {'target': [L['vase']['x'] + TXo, TYp, SH['top'] + TZo], 'rs': RS, 'frames': []}
    only = os.environ.get('NS_ONLY')
    for rx in RXS:
        e = math.radians(90 - rx); vd = Vector((0, math.cos(e), -math.sin(e)))
        x0, x1, v0, v1 = project_bounds([o for o in still if o.type == 'MESH'], vd, T); pad = .10
        wu, hu = (x1 - x0) + 2 * pad, (v1 - v0) + 2 * pad; cxu, cvu = (x0 + x1) / 2, (v0 + v1) / 2
        up = (Vector((0, 0, 1)) - vd * vd.z).normalized(); rt = vd.cross(up).normalized()
        tgt = Vector(T) + rt * cxu + up * cvu
        W, H = int(round(wu * U * RS)), int(round(hu * U * RS)); W += W % 2; H += H % 2
        sc.render.resolution_x = W; sc.render.resolution_y = H
        for c in [o for o in bpy.data.objects if o.type == 'CAMERA']: bpy.data.objects.remove(c)
        NL.ortho_camera(sc, tgt, vd, wu); NL.render_settings(sc, W, H, SPP, transparent=True)
        out = os.path.join(OUTD, 'still_rx%02d.png' % rx); render(out)
        meta['frames'].append({'rx': rx, 'file': os.path.basename(out), 'w': W, 'h': H, 'cx': cxu, 'cv': cvu, 'wu': wu, 'hu': hu})
        print('кадр rx=%d  %dx%d' % (rx, W, H))
        if only: break
    json.dump(meta, open(os.path.join(OUTD, 'still_meta.json'), 'w'), indent=1)


def mode_preview():
    """проба: вся композиция целиком (стена, постамент, предметы, растение) одним кадром под углом rx — для оценки материалов глазами"""
    sc = clear(); NL.build_lights(sc); env = room_environment(sc); plinth = NL.build_plinth(NL.mat_travertine('nw_plinth', seed=4))
    NL.build_vase(NL.mat_ceramic()); NL.build_ball(NL.mat_marble()); NL.build_books(); NL.build_pebble(); NP.build_plant()
    rx = float(os.environ.get('NS_PRX', 54)); e = math.radians(90 - rx); vd = Vector((0, math.cos(e), -math.sin(e)))
    wu = _f('NS_PW', 14.0); T = P(L['vase']['x'] + _f('NS_TX', 330), 300, _f('NS_TZ', 650))
    W = int(wu * U * RS); H = int(_f('NS_PH', 11.0) * U * RS)
    NL.ortho_camera(sc, T, vd, wu); NL.render_settings(sc, W, H, SPP)
    render(os.path.join(OUTD, 'preview.png'))


def casters(sc):
    """всё, что стоит на постаменте (и растение): камере не видно, но отбрасывает тени на постамент, стену и пол"""
    objs = [NL.build_vase(NL.mat_ceramic()), NL.build_ball(NL.mat_marble()), NL.build_pebble()] + NL.build_books() + NP.build_plant()
    NL.hide_from_camera(objs); return objs


def mode_plinth():
    """грани постамента: юг, запад, верх (с тенями и бликами фасок) + тень постамента на полу (RGBA)"""
    sc = clear(); NL.build_lights(sc); env = room_environment(sc, wall=True, floor=True); casters(sc)
    pl = NL.build_plinth(NL.mat_travertine('nw_plinth', seed=4)); wl = [o for o in env if o.name == 'wall'][0]; wl.visible_camera = False
    fl = [o for o in env if o.name == 'floor'][0]; fl.visible_camera = False
    x0, x1, d, top = SH['x0'] / U + DX, SH['x1'] / U + DX, SH['d'] / U, SH['top'] / U; cx = (x0 + x1) / 2; w = x1 - x0
    jobs = {'south': ((0, 1, 0), (cx, -d, top / 2), w, w, top), 'west': ((1, 0, 0), (x0, -d / 2, top / 2), d, d, top), 'top': ((0, 0, -1), (cx, -d / 2, top), w, w, d)}
    for name, (vd, tgt, scale, wu, hu) in jobs.items():
        if os.environ.get('NS_ONLY') and os.environ['NS_ONLY'] != name: continue
        for c in [o for o in bpy.data.objects if o.type == 'CAMERA']: bpy.data.objects.remove(c)
        W, H = int(round(wu * U * RS)), int(round(hu * U * RS)); NL.ortho_camera(sc, tgt, vd, scale); NL.render_settings(sc, W, H, SPP)
        render(os.path.join(OUTD, 'plinth_%s.png' % name)); print('грань', name, W, H)
    if not os.environ.get('NS_ONLY') or os.environ['NS_ONLY'] == 'floor':
        pl.visible_camera = False; fl.visible_camera = True; fl.is_shadow_catcher = True
        gx0, gx1, gy0, gy1 = x0 - 3.0, x1 + 11.0, -(d + 3.0), 0.0
        for c in [o for o in bpy.data.objects if o.type == 'CAMERA']: bpy.data.objects.remove(c)
        rs = RS * .45; W, H = int(round((gx1 - gx0) * U * rs)), int(round((gy1 - gy0) * U * rs)); NL.ortho_camera(sc, ((gx0 + gx1) / 2, (gy0 + gy1) / 2, 0.0), (0, 0, -1), gx1 - gx0)
        NL.render_settings(sc, W, H, SPP, transparent=True); render(os.path.join(OUTD, 'plinth_floor.png')); print('тень на полу', W, H, 'x', [gx0, gx1], 'y', [gy0, gy1])


def mode_leaves():
    """атлас листьев: 5 форм, вид спереди, кончиком вниз (в CSS верх плоскости листа — у стебля): вверху черешок (18 % высоты), ниже пластина"""
    sc = clear(); NL.build_lights(sc); env = room_environment(sc); NL.hide_from_camera(env)
    ml = NL.mat_leaf(); bm = NL.bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); rnd = NL.random.Random(21); Ln = 1.2; pitch = .55; base_c = Vector((L['vase']['x'] / U + DX + 1.0, -L['vase']['y'] / U - .3, 5.0))
    ev, eu, en = Vector((1, 0, 0)), Vector((0, 0, -1)), Vector((0, -1, 0)); params = [(.34, .06, -.30, .02), (.40, -.08, .35, -.05), (.30, .10, .15, .08), (.37, .07, -.45, -.02), (.33, -.06, .40, .06)]
    faces = []
    for i, (wr, fold, tw, asym) in enumerate(params):
        base = base_c + Vector(((i - 2) * pitch, 0, 0)); fs = NL.add_leaf(bm, uvl, base, ev, eu, en, wr * Ln, Ln, fold, .03, tw, asym, i * 2.3, 9, 28); rr = (.15, .55, .85, .35, .7)[i]; faces += [(f, rr) for f in fs]          # оттенок — один на лист
    o = NL.mesh_obj('leafatlas', bm); NL.finish(o, ml, True); attr = o.data.attributes.new('lr', 'FLOAT', 'FACE')
    for fi, r in faces: attr.data[fi].value = r
    # черешки
    bm2 = NL.bmesh.new(); mb = NL.mat_bark()
    for i in range(5):
        base = base_c + Vector(((i - 2) * pitch, 0, 0)); NL.tube(bm2, [base - eu * NL.PET * Ln + Vector((0, 0, 0)), base - eu * NL.PET * Ln * .5, base], [.0085, .007, .006], 5)
    op = NL.mesh_obj('pet', bm2); NL.finish(op, mb, True)
    cw, chh = 136, 400; bladepx = chh / (1 + NL.PET) / 1.0                                  # высота пластины в px ячейки = 82 % высоты
    ppu = bladepx / Ln; scale = 5 * cw / ppu / 1.0                                          # ортомасштаб: ширина всех пяти ячеек
    cz = base_c.z - eu.z * 0 + (-Ln / 2) + (NL.PET * Ln / 2)                                # центр кадра по высоте: от верха черешка до кончика
    cam_t = Vector((base_c.x, base_c.y, base_c.z - Ln / 2 + NL.PET * Ln / 2))
    NL.ortho_camera(sc, cam_t, (0, 1, 0), 5 * cw / ppu); NL.render_settings(sc, 5 * cw, chh, SPP, transparent=True)
    render(os.path.join(OUTD, 'leaves.png')); print('листья', 5 * cw, chh)


def mode_cap():
    """верх латунного диска под стеклом (R 300 px сцены, кадр 640 px): браширование по кругу, анизотропный блик, фаска; RGBA 960×960"""
    sc = clear(); NL.build_lights(sc); env = room_environment(sc); NL.hide_from_camera(env)
    R_, TH = 1.5, .10
    bpy.ops.mesh.primitive_cylinder_add(radius=R_, depth=TH, vertices=192, location=(4.5, -1.5, 0.0)); o = bpy.context.object; o.name = 'disc'
    bv = o.modifiers.new('bev', 'BEVEL'); bv.width = .028; bv.segments = 4; bv.limit_method = 'ANGLE'
    o.data.materials.append(NL.mat_brass()); [setattr(pp, 'use_smooth', True) for pp in o.data.polygons]
    # тонкая канавка-кольцо у края (токарная работа): врезка торцом
    bpy.ops.mesh.primitive_torus_add(major_radius=R_ * .93, minor_radius=.012, major_segments=192, minor_segments=12, location=(4.5, -1.5, TH / 2 - .004)); g = bpy.context.object; g.data.materials.append(NL.mat_brass())
    W = 960; NL.ortho_camera(sc, (4.5, -1.5, 0.0), (0, 0, -1), 640 / U); NL.render_settings(sc, W, W, SPP, transparent=True)
    render(os.path.join(OUTD, 'cap.png')); print('диск', W)


def mode_column():
    """колонна под столом одним кадром спереди (ортогонально, RGBA): плинт на полу, ствол из травертина (лёгкое утолщение, валик у основания и шейка под воротником), латунный воротник с фасками и брашированием.
    CSS (css/news-table.css, .np-cu) режет этот кадр на грани призмы: каждая грань берёт срез, который виден с юга под её азимутом — свет окна слева падает по кругу, затенение непрерывно. Кадр — от пола (z = −1000 px) до уровня газеты (0): 3,4 × 5,0 ед."""
    sc = clear(); NL.build_lights(sc); env = room_environment(sc, wall=True, floor=True); NL.hide_from_camera(env)
    cy = -5.0                                                                                       # ось стола на 1000 px (5 ед.) к зрителю от стены
    stone = NL.mat_travertine('nw_col', albedo=(.80, .72, .60), seed=6, box=True)
    prof = [(0.0, 0.0), (1.60, 0.0), (1.60, .11), (1.57, .15), (1.255, .15), (1.24, .19), (1.222, .26), (1.222, 4.25), (1.24, 4.33), (1.255, 4.40), (1.255, 4.48), (0.0, 4.48)]      # плинт R 320 px, ствол R 244 px (грани призмы в CSS — те же радиусы), у основания и под воротником — тонкие валики
    o = NL.lathe_obj('column', prof, 160, (0, cy, 0), stone, subsurf=1)
    brass = NL.mat_brass(); bpy.ops.mesh.primitive_cylinder_add(radius=1.5, depth=.30, vertices=192, location=(0, cy, 4.63)); c = bpy.context.object; c.name = 'collar'
    bv = c.modifiers.new('bev', 'BEVEL'); bv.width = .035; bv.segments = 4; bv.limit_method = 'ANGLE'; c.data.materials.append(brass); [setattr(pp, 'use_smooth', True) for pp in c.data.polygons]
    ww = 3.4; W = int(round(ww * U * RS)); H = int(round(5.0 * U * RS)); NL.ortho_camera(sc, (0, cy, 2.5), (0, 1, 0), ww); NL.render_settings(sc, W, H, SPP, transparent=True)
    render(os.path.join(OUTD, 'column_front.png')); print('колонна', W, H)
    # верх плинта (диск R 320 под стволом): вид сверху, ствол и воротник камере не видны, но дают тень
    c.visible_camera = False; o.visible_camera = True
    prof2 = [(0.0, 0.151), (1.40, 0.151), (1.40, 0.14), (1.56, .15), (1.60, .11), (1.60, 0.0)]
    bpy.data.objects.remove(o); o2 = NL.lathe_obj('plinth_top', prof2, 160, (0, cy, 0), stone, subsurf=1)
    tr = NL.lathe_obj('trunk_shadow', [(0, .15), (1.22, .15), (1.215, 1.5), (1.215, 4.4), (0, 4.4)], 96, (0, cy, 0), stone, subsurf=0); tr.visible_camera = False
    for cm in [x for x in bpy.data.objects if x.type == 'CAMERA']: bpy.data.objects.remove(cm)
    NL.ortho_camera(sc, (0, cy, .15), (0, 0, -1), 680 / U); NL.render_settings(sc, 884, 884, SPP, transparent=True); render(os.path.join(OUTD, 'plinth_disc.png')); print('диск плинта')


def mode_cards():
    """три неподвижные карточки-импостора, каждая — ОДИН кадр на весь пролёт камеры: v — ваза с растением, b — стопка книг с камнем, s — шар. Кадр — ортогональный вид под углом камеры rx0 (NS_RX0, 48°),
    прозрачный фон; остальные предметы, постамент, стена и пол камере не видны, но дают тени и отражённый свет. Карточка стоит вертикально на оси предмета (плоскость y = ay) и вращается на странице вокруг
    линии основания (верх постамента) так, что её угол к камере не меняется (θ = rx0 − rx): предмет не съезжает по постаменту, не двоится и не меняет форму, пока камера спускается"""
    sc = clear(); NL.build_lights(sc); env = room_environment(sc); plinth = NL.build_plinth(NL.mat_travertine('nw_plinth', seed=4))
    vase = NL.build_vase(NL.mat_ceramic()); ball = NL.build_ball(NL.mat_marble()); books = NL.build_books(); peb = NL.build_pebble(); plant = NP.build_plant()
    groups = {'v': ([vase] + plant, L['vase']['x'], L['vase']['y']), 'b': (books + [peb], L['books'][0]['x'], L['books'][0]['y']), 's': ([ball], L['ball']['x'], L['ball']['y'])}
    allobjs = [o for g in groups.values() for o in g[0]]; NL.hide_from_camera(env + [plinth] + allobjs)
    rx0 = _f('NS_RX0', 48.0); TZo = _f('NS_TZ', 180); e = math.radians(90 - rx0); vd = Vector((0, math.cos(e), -math.sin(e))); only = os.environ.get('NS_ONLY')
    meta = {'rx0': rx0, 'ztop': SH['top'], 'tz': TZo, 'rs': RS, 'cards': []}
    up = (Vector((0, 0, 1)) - vd * vd.z).normalized(); rt = vd.cross(up).normalized()
    for cid, (objs, ax, ay) in groups.items():
        if only and only != cid: continue
        for o in allobjs: o.visible_camera = False
        for o in objs: o.visible_camera = True
        T = P(ax, ay, SH['top'] + TZo)
        x0, x1, v0, v1 = project_bounds([o for o in objs if o.type == 'MESH'], vd, T); pad = .06
        wu, hu = (x1 - x0) + 2 * pad, (v1 - v0) + 2 * pad; cxu, cvu = (x0 + x1) / 2, (v0 + v1) / 2; tgt = Vector(T) + rt * cxu + up * cvu
        W, H = int(round(wu * U * RS)), int(round(hu * U * RS)); W += W % 2; H += H % 2
        sc.render.resolution_x = W; sc.render.resolution_y = H
        for c in [o for o in bpy.data.objects if o.type == 'CAMERA']: bpy.data.objects.remove(c)
        NL.ortho_camera(sc, tgt, vd, wu); NL.render_settings(sc, W, H, SPP, transparent=True)
        out = os.path.join(OUTD, 'card_%s.png' % cid); render(out)
        meta['cards'].append({'id': cid, 'file': os.path.basename(out), 'w': W, 'h': H, 'ax': ax, 'ay': ay, 'cx': cxu, 'cv': cvu, 'wu': wu, 'hu': hu}); print('карточка %s  %dx%d' % (cid, W, H))
    json.dump(meta, open(os.path.join(OUTD, 'cards_meta.json'), 'w'), indent=1)


if __name__ == '__main__':
    {'cluster': mode_cluster, 'preview': mode_preview, 'plinth': mode_plinth, 'leaves': mode_leaves, 'cap': mode_cap, 'column': mode_column, 'cards': mode_cards}[MODE]()
