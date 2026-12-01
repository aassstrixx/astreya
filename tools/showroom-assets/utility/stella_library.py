#!/usr/bin/env python3
"""«Кабинет Стеллы» — фон страницы «Старт со Стеллой» (assets/utility/stella-bg.webp): консультационный кабинет-шоурум профессиональной косметологии в языке всего сайта (как assets/house/room-editorial.webp), реалистичный рендер.
Симметричная фронтальная композиция: стена из крупноформатного травертина (плиты 1,2 × 0,6 м, тонкие швы), арка-ниша из сплошного камня с латунной линией по своду, LED-линией и зеркалом в латунной раме, по бокам арки две одинаковые стеклянные витрины
(светлый дуб, сатиновые стёкла-полки с латунной окантовкой, подсветка под каждой полкой; на каждой полке группа упаковок tools/showroom-assets/packs.py без надписей и один предмет — жемчужный шар, ваза с веточкой, полотенца с тёмно-синей лентой; глубокий синий
микроцемент только на задниках части ячеек), низкий круглый стол из слоистого травертина с консультационным набором, два строгих кресла (латунные трубы, дубовые накладки, ткань слоновой кости с тёмно-синим кантом, стёганая спинка), один фикус у окна, штора;
мягкое дневное солнце через переплёт окна за кадром (пятна света) и тени пальмовых листьев на камне; пол — полированный травертин с мягким отражением. Текстуры — пак CC0 tools/showroom-assets/textures. Материалы и свет — как у остальных сцен (auditorium/, realism.py).

  python3 stella_library.py render OUT.png [--res 2880x1620] [--samples 80] [--threads 4] [--strips 6] [--crop x0,x1,y0,y1]   # Blender (bpy 5), Cycles CPU + OIDN; y в --crop — от низа кадра
  python3 stella_library.py finish RAW.png [--a 3.3] [--b 15.8] [--lc 1.0] [--out assets/utility/stella-bg.webp]              # тон по квантилям кадров сайта, regrade_site.py, WebP <= 450 КБ
Переменные: STELLA_EXPO (экспозиция), STELLA_SUN, STELLA_WINL, STELLA_WINR, STELLA_FRONT, STELLA_FLOORFILL, STELLA_LED, STELLA_NICHE, STELLA_HAZE, STELLA_FSTOP (0 — без DOF), STELLA_LENS, STELLA_CAMZ, STELLA_WIN, STELLA_SCREEN."""
import bpy, bmesh, math, os, random, subprocess, sys
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__)); SA = os.path.join(HERE, '..'); ROOT = os.path.abspath(os.path.join(SA, '..', '..'))
sys.path.insert(0, os.path.join(SA, 'auditorium')); sys.path.insert(0, SA)
import scene as S
import academy_auditorium as AA
import realism as RL

D = 2.6                                   # y задней стены
lin, link = AA.lin, AA.link
def E(n, d): return float(os.environ.get(n, d))


# ═════════════════════════════════════════════════════════════ узлы материалов
class NB:
    """мелкий конструктор нодов: math/mix/noise возвращают сокеты, числа и цвета подставляются как значения"""
    def __init__(s, m):
        m.use_nodes = True; s.m = m; s.nt = m.node_tree; s.N = s.nt.nodes; s.L = s.nt.links
    def n(s, t, **kw):
        nd = s.N.new(t)
        for k, v in kw.items(): setattr(nd, k, v)
        return nd
    def put(s, nd, i, v):
        if v is None: return
        if isinstance(v, bpy.types.NodeSocket): s.L.new(v, nd.inputs[i])
        else:
            if isinstance(v, (tuple, list)) and len(v) == 3: v = (*v, 1.0)
            nd.inputs[i].default_value = v
    def math(s, op, a, b=None, c=None):
        nd = s.n('ShaderNodeMath', operation=op); s.put(nd, 0, a); s.put(nd, 1, b); s.put(nd, 2, c); return nd.outputs[0]
    def mix(s, fac, a, b, blend='MIX'):
        nd = s.n('ShaderNodeMixRGB', blend_type=blend); s.put(nd, 0, fac); s.put(nd, 1, a); s.put(nd, 2, b); return nd.outputs[0]
    def noise(s, vec, scale, detail=4, rough=.55):
        nd = s.n('ShaderNodeTexNoise'); nd.inputs['Scale'].default_value = scale; nd.inputs['Detail'].default_value = detail; nd.inputs['Roughness'].default_value = rough
        s.L.new(vec, nd.inputs['Vector']); return nd.outputs['Fac']
    def bump(s, h, strength, dist, b):
        nd = s.n('ShaderNodeBump'); nd.inputs['Strength'].default_value = strength; nd.inputs['Distance'].default_value = dist; s.L.new(h, nd.inputs['Height'])
        if b.inputs['Normal'].links: s.L.new(b.inputs['Normal'].links[0].from_socket, nd.inputs['Normal'])
        s.L.new(nd.outputs['Normal'], b.inputs['Normal'])
    def sep(s, vec):
        nd = s.n('ShaderNodeSeparateXYZ'); s.L.new(vec, nd.inputs[0]); return nd.outputs['X'], nd.outputs['Y'], nd.outputs['Z']
    def bsdf(s): return next(n for n in s.N if n.bl_idname == 'ShaderNodeBsdfPrincipled')


def pbr(name, slug, tile=1.2, tint=None, rough=None, rmul=1.0, coat=0.0, bump=.4, rot=(0, 0, 0), sheen=0.0, metal=None, sat=1.0, val=1.0, flat=0.0, flat_col='#eadfca', nmap=True):
    """материал из пака CC0: box-проекция в координатах объекта (все крупные объекты имеют начало в 0), rot — поворот рисунка (волокна дуба вдоль нужной оси)"""
    m = bpy.data.materials.new(name); nb = NB(m); b = nb.bsdf(); N, L = nb.N, nb.L
    tc = nb.n('ShaderNodeTexCoord'); mp = nb.n('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / tile,) * 3; mp.inputs['Rotation'].default_value = rot; L.new(tc.outputs['Object'], mp.inputs['Vector'])
    def img(fn, cs):
        p = os.path.join(AA.TEX, slug, fn)
        if not os.path.exists(p): return None
        t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(p); t.image.colorspace_settings.name = cs; t.projection = 'BOX'; t.projection_blend = .2; L.new(mp.outputs[0], t.inputs['Vector']); return t
    c = img('color.jpg', 'sRGB')
    if c:
        col = nb.mix(1.0, c.outputs['Color'], lin(tint), 'MULTIPLY') if tint else c.outputs['Color']
        if sat != 1.0 or val != 1.0:
            hs = nb.n('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = sat; hs.inputs['Value'].default_value = val; L.new(col, hs.inputs['Color']); col = hs.outputs['Color']
        if flat: col = nb.mix(flat, col, lin(flat_col))
        L.new(col, b.inputs['Base Color'])
    if rough is None:
        r = img('rough.jpg', 'Non-Color')
        if r: L.new(nb.math('MULTIPLY', r.outputs['Color'], rmul) if rmul != 1.0 else r.outputs['Color'], b.inputs['Roughness'])
    else: AA._set(b, rough, 'Roughness')
    n = img('normal.jpg', 'Non-Color') if nmap else None
    if n:
        nm = nb.n('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = bump; L.new(n.outputs['Color'], nm.inputs['Color']); L.new(nm.outputs['Normal'], b.inputs['Normal'])
    if metal is not None: AA._set(b, metal, 'Metallic')
    if coat: AA._set(b, coat, 'Coat Weight', 'Clearcoat'); AA._set(b, .06, 'Coat Roughness', 'Clearcoat Roughness')
    if sheen: AA._set(b, sheen, 'Sheen Weight', 'Sheen'); AA._set(b, .5, 'Sheen Roughness')
    return m


def seams(m, w=1.2, h=.6, mortar=.005):
    """швы плит пола и разный тон плит"""
    nb = NB(m); b = nb.bsdf(); tc = nb.n('ShaderNodeTexCoord'); br = nb.n('ShaderNodeTexBrick'); br.offset = .5
    for k, v in (('Scale', 1.0), ('Brick Width', w), ('Row Height', h), ('Mortar Size', mortar), ('Mortar Smooth', .5)): br.inputs[k].default_value = v
    br.inputs['Color1'].default_value = (1, 1, 1, 1); br.inputs['Color2'].default_value = (.972, .955, .93, 1); br.inputs['Mortar'].default_value = (.74, .72, .68, 1)
    nb.L.new(tc.outputs['Object'], br.inputs['Vector']); src = b.inputs['Base Color']
    c1 = src.links[0].from_socket if src.links else None
    nb.L.new(nb.mix(1.0, c1 if c1 else tuple(src.default_value[:3]), br.outputs['Color'], 'MULTIPLY'), src)
    return m


# ═════════════════════════════════════════════════════════════ геометрия
def prism(name, pts, y0, y1, mat=None, bev=0.0):
    """призма: контур (x, z) по оси Y"""
    bm = bmesh.new(); vs = [bm.verts.new((x, y0, z)) for x, z in pts]; f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f]); nv = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, y1 - y0, 0), verts=nv); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if mat: me.materials.append(mat)
    ob = link(bpy.data.objects.new(name, me))
    if bev: b = ob.modifiers.new('bev', 'BEVEL'); b.width = bev; b.segments = 3; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(35)
    return ob


def arch_pts(cx, rx, zs, z0, n=32):
    pts = [(cx - rx, z0), (cx - rx, zs)]
    for i in range(1, n): a = math.pi * i / n; pts.append((cx - rx * math.cos(a), zs + rx * math.sin(a)))
    return pts + [(cx + rx, zs), (cx + rx, z0)]


def boolean(ob, cutter, op='DIFFERENCE'):
    m = ob.modifiers.new('bl', 'BOOLEAN'); m.operation = op; m.object = cutter; m.solver = 'EXACT'
    bpy.context.view_layer.update(); ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = bpy.data.meshes.new_from_object(ev)
    ob.modifiers.remove(m); old = ob.data; ob.data = me; bpy.data.meshes.remove(old); bpy.data.objects.remove(cutter, do_unlink=True)
    return ob


def arch_ring(name, cx, r_in, r_out, zs, y0, y1, mat, bev=.003):
    o = prism(name, arch_pts(cx, r_out, zs, 0.0), y0, y1, mat, 0.0); c = prism('c', arch_pts(cx, r_in, zs, -.1), y0 - .05, y1 + .05)
    boolean(o, c); b = o.modifiers.new('bev', 'BEVEL'); b.width = bev; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(35); return o


def lathe(name, prof, mat, x=0.0, y=0.0, z=0.0, seg=72, sc=1.0, smooth=True):
    """тело вращения вокруг вертикали; prof — [(r, z)] снизу вверх по наружной стенке и обратно внутрь (повтор точки = резкое ребро)"""
    bm = bmesh.new(); rings = []
    for r, zz in prof:
        if r * sc < 1e-6: rings.append([bm.verts.new((x, y, z + zz * sc))] * seg)
        else: rings.append([bm.verts.new((x + r * sc * math.cos(2 * math.pi * j / seg), y + r * sc * math.sin(2 * math.pi * j / seg), z + zz * sc)) for j in range(seg)])
    for i in range(len(prof) - 1):
        for j in range(seg):
            j1 = (j + 1) % seg; q = [rings[i][j], rings[i][j1], rings[i + 1][j1], rings[i + 1][j]]; u = []
            for v in q:
                if not u or u[-1] is not v: u.append(v)
            if len(u) > 1 and u[0] is u[-1]: u.pop()
            if len(u) >= 3:
                try: f = bm.faces.new(u); f.smooth = smooth
                except ValueError: pass
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if mat: me.materials.append(mat)
    return link(bpy.data.objects.new(name, me))


def cr(pts, per=6):
    """Catmull-Rom по контрольным точкам профиля"""
    P = [pts[0]] + list(pts) + [pts[-1]]; out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(per):
            t = k / per; t2 = t * t; t3 = t2 * t
            out.append(tuple(.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3) for j in range(2)))
    return out + [pts[-1]]


def disc_prof(r, z0, z1, b=.004):
    pr = [(0, z0), (r - b, z0), (r - b, z0)]
    pr += [(r - b + b * math.sin(t), z0 + b * (1 - math.cos(t))) for t in (.4, .8, 1.2)] + [(r, z0 + b), (r, z0 + b)]
    pr += [(r, z1 - b), (r, z1 - b)] + [(r - b + b * math.cos(t), z1 - b + b * math.sin(t)) for t in (.4, .8, 1.2)] + [(r - b, z1), (r - b, z1), (0, z1)]
    return pr


def disc(name, mat, cx, cy, r, z0, z1, b=.004, seg=96): return lathe(name, disc_prof(r, z0, z1, b), mat, cx, cy, 0, seg)


# ═════════════════════════════════════════════════════════════ материалы
def make_materials():
    M = {}
    M['wall'] = AA.weather(pbr('st_wall', 'plaster-light-smooth', tile=1.5, tint='#e6d4b4', rough=.82, bump=.3, val=1.0), color_var=.09, cscale=.4, bump=.05, bscale=420)
    M['inner'] = AA.weather(pbr('st_inner', 'plaster-light-smooth', tile=1.5, tint='#fbf4e4', rough=.8, bump=.2), color_var=.03, cscale=.7)
    M['floor'] = seams(AA.weather(pbr('st_floor', 'travertine-ivory', tile=3.0, tint='#fff6e6', rough=.14, coat=.5, bump=.14, sat=.55, val=1.35, flat=.65, flat_col='#f2e6cf'), color_var=.04, cscale=.4, rvar=.08, rscale=.35, rstretch=.6))
    M['trav'] = AA.weather(pbr('st_trav', 'travertine-ivory', tile=.9, tint='#fff6e8', rough=.30, coat=.2, bump=.3, sat=.5, val=1.1), color_var=.04, cscale=.8)
    M['trav_c'] = AA.weather(pbr('st_trav_c', 'travertine-ivory', tile=.9, tint='#fff6e8', rough=.30, coat=.2, bump=0, sat=.5, val=1.1, nmap=False), color_var=.04, cscale=.8, bump=.04, bscale=500)
    M['trav_c2'] = AA.weather(pbr('st_trav_c2', 'travertine-ivory', tile=.6, tint='#f6e8d2', rough=.34, coat=.15, bump=0, sat=.55, val=1.05, nmap=False), color_var=.05, cscale=1.2, bump=.04, bscale=500)
    M['trav_h'] = AA.weather(pbr('st_trav_h', 'travertine-ivory', tile=.6, tint='#fbf0de', rough=.34, coat=.15, bump=.35, sat=.55, val=1.05), color_var=.05, cscale=1.2)
    M['wood_h'] = AA.weather(pbr('st_oak_h', 'oak-light', tile=.55, tint='#eed7b2', rough=.40, coat=.18, bump=.55, sat=.85), color_var=.06, cscale=2.0)
    M['wood_v'] = AA.weather(pbr('st_oak_v', 'oak-light', tile=.55, tint='#eed7b2', rough=.40, coat=.18, bump=.55, rot=(0, math.pi / 2, 0), sat=.85), color_var=.06, cscale=2.0)
    M['wood_back'] = AA.weather(pbr('st_oak_back', 'oak-light', tile=.8, tint='#d9b88a', rough=.5, bump=.4), color_var=.05, cscale=1.5)
    M['brass'] = AA.flat('st_brass', '#dcb978', rough=.28, metal=1.0)
    M['bark'] = AA.flat('st_bark', '#4b3b2c', rough=.8)
    M['pages'] = pages_mat()
    M['soil'] = AA.flat('st_soil', '#2a2119', rough=.95)
    M['gobo'] = AA.flat('st_gobo', '#1a1a1a', rough=1.0)
    return M


def pages_mat(axis='x', period=.0030, name='st_pages'):
    """торец блока страниц: тонкие полосы листов (вдоль оси axis), лёгкая желтизна у каждой книги, шероховатая бумага"""
    m = bpy.data.materials.new(name); nb = NB(m); b = nb.bsdf(); tc = nb.n('ShaderNodeTexCoord'); oi = nb.n('ShaderNodeObjectInfo')
    x, y, z = nb.sep(tc.outputs['Object']); s = nb.math('SINE', nb.math('MULTIPLY', x if axis == 'x' else z, 2 * math.pi / period))
    tone = nb.math('MULTIPLY_ADD', s, .03, .94); nz = nb.noise(tc.outputs['Object'], 120, 4); yel = nb.math('MULTIPLY_ADD', oi.outputs['Random'], .07, .93)
    col = nb.mix(1.0, (.93, .89, .79), nb.math('MULTIPLY', nb.math('MULTIPLY', tone, nb.math('MULTIPLY_ADD', nz, .14, .90)), yel), 'MULTIPLY')
    nb.L.new(col, b.inputs['Base Color']); AA._set(b, .86, 'Roughness'); nb.bump(nb.math('ADD', s, nb.math('MULTIPLY', nz, 2.0)), .35, .0004, b); return m


# ═════════════════════════════════════════════════════════════ сцена: оболочка, арка, стеллажи


# ═════════════════════════════════════════════════════════════ декор, растения
DM = {}; BARK = None; OLV = []; FIC = []


def sphere(name, r, x, y, z, mat, seg=64):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=r, location=(x, y, z)); ob = bpy.context.object; ob.name = name; bpy.ops.object.shade_smooth(); ob.data.materials.append(mat); return ob


def torus(name, R, r, loc, rot, mat):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=48, minor_segments=12, location=loc, rotation=rot); ob = bpy.context.object; ob.name = name; bpy.ops.object.shade_smooth(); ob.data.materials.append(mat); return ob


def vase_prof(ctrl, wall=.004):
    r0 = ctrl[0][0]; lip = ctrl[-1]; mid = ctrl[len(ctrl) // 2]
    return [(0, 0), (r0, 0), (r0, 0)] + cr(ctrl, 5) + [(lip[0] - wall, lip[1]), (lip[0] - wall, lip[1]), (ctrl[-2][0] - wall, ctrl[-2][1]), (mid[0] - wall, mid[1]), (ctrl[1][0] * .8, ctrl[1][1] + .01), (0, ctrl[1][1] + .008)]


VASE1 = [(.05, 0), (.075, .05), (.085, .12), (.07, .20), (.036, .27), (.03, .30), (.04, .32)]
VASE2 = [(.045, 0), (.07, .04), (.078, .10), (.06, .17), (.034, .21), (.038, .23)]


def olive_leaves():
    ma = RL.leaf_material('olive_leafA', (.05, .085, .035), (.16, .23, .075)); mb = RL.leaf_material('olive_leafB', (.085, .125, .05), (.23, .30, .105), under=True); out = []
    for m in (ma, mb): out.extend(RL.leaf_variants(.07, .0105, 4, 'olive', (m,)))
    return out


def ficus_leaves():
    ma = RL.leaf_material('ficus_a', (.03, .07, .025), (.10, .20, .05)); mb = RL.leaf_material('ficus_b', (.05, .09, .03), (.14, .25, .07), under=True); out = []
    for m in (ma, mb): out.extend(RL.leaf_variants(.15, .065, 3, 'ficus', (m,)))
    return out


def twig(rnd, leaves, pts, count, r0, r1, k=1.0):
    cu = bpy.data.curves.new('tw', 'CURVE'); cu.dimensions = '3D'; sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, q in enumerate(pts): sp.points[i].co = (q[0], q[1], q[2], 1); sp.points[i].radius = r0 + (r1 - r0) * i / max(1, len(pts) - 1)
    cu.bevel_depth = 1.0; cu.bevel_resolution = 2; cu.use_fill_caps = True; cu.materials.append(BARK); link(bpy.data.objects.new('tw', cu))
    def at(t):
        f = t * (len(pts) - 1); i = min(int(f), len(pts) - 2); return pts[i].lerp(pts[i + 1], f - i)
    for i in range(1, count + 1):
        t = i / (count + 1) * .94 + .06; pos = at(t); d = (at(min(1, t + .03)) - pos).normalized()
        for dv in RL.pair_dirs(d, i, rnd, spread=1.0, up=.20, droop=.24):
            lf = link(bpy.data.objects.new('lf', rnd.choice(leaves))); lf.scale = ((1.15 - .40 * t) * (.74 + rnd.random() * .56) * k,) * 3; RL.orient(lf, dv, rnd, .8, RL.tint_for(t, rnd)); lf.location = pos
    return at


def tree(x, y, z0, H, rnd, leaves, nbr=8, cnt=26, k=1.0, r0=.012, spread=1.0):
    base = Vector((x, y, z0)); top = Vector((x + rnd.uniform(-.06, .06), y + rnd.uniform(-.06, .06), z0 + H))
    at = twig(rnd, leaves, [base, base.lerp(top, .33) + Vector((.03, 0, 0)), base.lerp(top, .66) + Vector((-.03, .02, 0)), top], cnt, r0, r0 * .35, k)
    for j in range(nbr):
        t = .30 + .62 * (j + .5) / nbr; P = at(t); az = rnd.uniform(0, 6.283); L = H * rnd.uniform(.22, .36) * (1.15 - .55 * t) * spread; d = Vector((math.cos(az) * .85, math.sin(az) * .85, .5)).normalized()
        twig(rnd, leaves, [P, P + d * L * .5 + Vector((0, 0, .04)), P + d * L + Vector((0, 0, -.04 * L / .3))], max(5, int(cnt * .7)), r0 * .45, .003, k)


def pot(x, y, r, h, mat, z=0.0):
    prof = [(r * .68, 0), (r * .68, 0)] + cr([(r * .70, .004), (r * .9, h * .4), (r, h * .85), (r * 1.02, h)], 4) + [(r * .94, h), (r * .94, h), (r * .93, h * .9), (0, h * .9)]
    lathe('pot', prof, mat, x, y, z); lathe('soil', [(0, h * .84), (r * .93, h * .86), (r * .93, h * .87), (0, h * .89)], DM_SOIL, x, y, z)


def it_vase(prof, mat): return lambda M, x, y, z: lathe('vase', vase_prof(prof), DM[mat], x, y, z)


def it_sphere(M, x, y, z):
    disc('stand', M['trav'], x, y, .048, z, z + .028, .003, 64); sphere('pearl', .055, x, y, z + .028 + .054, DM['pearl'])


def it_olive_vase(M, x, y, z):
    lathe('vase', vase_prof(VASE1), DM['cream'], x, y, z); rnd = random.Random(int(x * 100))
    for j in range(3):
        az = rnd.uniform(0, 6.28); d = Vector((math.cos(az) * .45, math.sin(az) * .45, 1)).normalized(); P = Vector((x, y, z + .30)); L = rnd.uniform(.38, .55)
        twig(rnd, OLV, [P, P + d * L * .4, P + d * L * .75 + Vector((0, 0, .03)), P + d * L + Vector((math.cos(az) * .06, math.sin(az) * .06, -.04))], 20, .005, .0025, .85)


def it_plant(M, x, y, z):
    rnd = random.Random(int(x * 1000)); pot(x, y, .048, .09, DM['terra'] if x < 0 else DM['cream'], z); tree(x, y, z + .085, .17, rnd, OLV, nbr=4, cnt=8, k=.55, r0=.004, spread=.9)


def it_bowl(M, x, y, z): lathe('bowl', [(0, 0), (.04, 0), (.04, 0)] + cr([(.04, .002), (.07, .012), (.098, .036), (.104, .05)], 4) + [(.101, .05), (.095, .036), (.066, .014), (.036, .006), (0, .006)], M['brass'], x, y, z, 64)


DM_SOIL = None


# ═════════════════════════════════════════════════════════════ мебель, ковёр, стол


def open_book(M, x, y, z):
    pt = page_top_mat(y); pe = pages_mat('z', .0016, 'ob_edge'); w, dd, hh, nx, ny = .195, .22, .014, 24, 2; hz = lambda u: hh * (1 - .55 * (1 - u) ** 2.5) * (1 - .06 * u * u)
    for s in (-1, 1):
        bm = bmesh.new(); T = [[bm.verts.new((x + s * (.004 + w * i / nx), y - dd / 2 + dd * j / ny, z + .004 + hz(i / nx))) for j in range(ny + 1)] for i in range(nx + 1)]
        Bv = [[bm.verts.new((v.co.x, v.co.y, z + .004)) for v in col] for col in T]
        def F(vs, mi, sm=False): f = bm.faces.new(vs); f.material_index = mi; f.smooth = sm
        for i in range(nx):
            for j in range(ny):
                F([T[i][j], T[i + 1][j], T[i + 1][j + 1], T[i][j + 1]], 0, True); F([Bv[i][j], Bv[i][j + 1], Bv[i + 1][j + 1], Bv[i + 1][j]], 1)
            F([T[i][0], Bv[i][0], Bv[i + 1][0], T[i + 1][0]], 1); F([T[i][ny], T[i + 1][ny], Bv[i + 1][ny], Bv[i][ny]], 1)
        for j in range(ny): F([T[nx][j], T[nx][j + 1], Bv[nx][j + 1], Bv[nx][j]], 1); F([T[0][j], Bv[0][j], Bv[0][j + 1], T[0][j + 1]], 1)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); me = bpy.data.meshes.new('pages'); bm.to_mesh(me); bm.free(); me.materials.append(pt); me.materials.append(pe); link(bpy.data.objects.new('pages', me))
        AA.box('cover', DM['navy'], min(x, x + s * (w + .007)), max(x, x + s * (w + .007)), y - dd / 2 - .003, y + dd / 2 + .003, z, z + .004, .0015)
    AA.box('spine', DM['navy'], x - .004, x + .004, y - dd / 2 - .003, y + dd / 2 + .003, z, z + .0045, .001)


# ═════════════════════════════════════════════════════════════ свет, камера, сборка
def setup(w, h, spp, threads=2):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; S.settings(sc, w, h, spp)
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Punchy'; sc.view_settings.exposure = E('STELLA_EXPO', -.65)
    sc.render.image_settings.color_mode = 'RGB'; sc.render.image_settings.color_depth = '8'; sc.render.dither_intensity = 1.0; sc.render.threads_mode = 'FIXED'; sc.render.threads = threads
    cy = sc.cycles; cy.max_bounces = 7; cy.diffuse_bounces = 4; cy.glossy_bounces = 4; cy.transmission_bounces = 6; cy.volume_bounces = 1; cy.sample_clamp_indirect = 4.0; cy.sample_clamp_direct = 0
    cy.use_adaptive_sampling = True; cy.adaptive_threshold = E('STELLA_ADAPT', .02); cy.adaptive_min_samples = 16; cy.denoiser = 'OPENIMAGEDENOISE'; cy.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    cy.denoising_prefilter = 'ACCURATE'; cy.filter_width = 1.0
    try: cy.denoising_quality = 'HIGH'
    except Exception: pass
    return sc


def render_strips(sc, out, n, ov=64):
    from PIL import Image
    W_, H_ = sc.render.resolution_x, sc.render.resolution_y; parts = []; sc.render.use_border = True; sc.render.use_crop_to_border = False
    for i in range(n):
        a_, b_ = round(W_ * i / n), round(W_ * (i + 1) / n); x0, x1 = max(0, a_ - ov), min(W_, b_ + ov); f = out.replace('.png', '_t%d.png' % i)
        if not os.path.exists(f):
            sc.render.border_min_x = x0 / W_; sc.render.border_max_x = x1 / W_; sc.render.border_min_y = 0.0; sc.render.border_max_y = 1.0
            sc.render.filepath = f.replace('.png', '_tmp.png'); bpy.ops.render.render(write_still=True); os.replace(f.replace('.png', '_tmp.png'), f); print('полоса %d/%d готова' % (i + 1, n), flush=True)
        parts.append((a_, b_, f))
    im = Image.new('RGB', (W_, H_))
    for a_, b_, f in parts: im.paste(Image.open(f).convert('RGB').crop((a_, 0, b_, H_)), (a_, 0))
    im.save(out); sc.render.use_border = False; print('собрано', out, flush=True)


SITE_Q = (.5, 5, 25, 50, 75, 95, 99.5); SITE_L = (10.0, 26.0, 40.0, 55.0, 68.0, 83.0, 86.5)       # квантили яркости L кадров сайта: белая точка ≈ 86 (чисто-белого нет), мягкая чёрная точка ≈ 10


def finish(raw, a=3.3, b=15.8, lc=1.0, out=None, limit=450 * 1024):
    """тон — по квантилям кадров сайта (SITE_Q → SITE_L: белая точка L ≈ 86,5, чёрная ≈ 10), цвет — regrade_site.py (a ≈ 3,3, b ≈ 15,8 — hue ≈ 78°, как у room-*), затем лёгкая резкость и WebP <= 450 КБ"""
    import numpy as np, cv2
    from PIL import Image, ImageFilter
    out = out or os.path.join(ROOT, 'assets', 'utility', 'stella-bg.webp'); tmp = os.path.join(os.path.dirname(os.path.abspath(raw)), 'stella_fin.png')
    rgb = np.asarray(Image.open(raw).convert('RGB')); lab = cv2.cvtColor(rgb.astype(np.float32) / 255, cv2.COLOR_RGB2LAB); L = lab[..., 0]
    q = np.percentile(L, SITE_Q); xs = [0.0] + [float(v) for v in q] + [100.0]; ys = [1.5] + list(SITE_L) + [89.0]
    for k in range(1, len(xs)):
        if xs[k] <= xs[k - 1]: xs[k] = xs[k - 1] + 1e-3
    L2 = np.interp(L, xs, ys); m = L2.mean(); lab[..., 0] = np.clip(m + (L2 - m) * lc, 0, 100)
    Image.fromarray((np.clip(cv2.cvtColor(lab, cv2.COLOR_LAB2RGB), 0, 1) * 255 + .5).astype(np.uint8)).save(tmp)
    rg = os.path.join(SA, 'regrade_site.py'); subprocess.run([sys.executable, rg, tmp, '--stats'], check=True); subprocess.run([sys.executable, rg, tmp, '--a', str(a), '--b', str(b)], check=True)
    im = Image.open(tmp).convert('RGB').filter(ImageFilter.UnsharpMask(radius=1.0, percent=30, threshold=2))
    for q_ in (88, 84, 80, 76, 72, 68, 64, 60, 56, 52):
        im.save(out, 'WEBP', quality=q_, method=6)
        if os.path.getsize(out) <= limit: break
    print('%s  %dx%d  q%d  %d КБ' % (out, im.width, im.height, q_, os.path.getsize(out) // 1024)); im.save(os.path.join(os.path.dirname(os.path.abspath(raw)), 'stella_final.png'))


def arg(name, d=None):
    a = sys.argv; return a[a.index(name) + 1] if name in a else d


def main():
    mode = sys.argv[1]
    if mode == 'finish':
        finish(os.path.abspath(sys.argv[2]), float(arg('--a', 3.3)), float(arg('--b', 15.8)), float(arg('--lc', 1.0)), arg('--out')); return
    out = os.path.abspath(sys.argv[2]); w, h = (int(v) for v in arg('--res', '2880x1620').lower().split('x')); spp = int(arg('--samples', 96)); strips = int(arg('--strips', 1))
    sc = setup(w, h, spp, int(arg('--threads', 2))); build(); lights(); camera()
    if arg('--crop'):
        x0, x1, y0, y1 = (float(v) for v in arg('--crop').split(',')); sc.render.use_border = True; sc.render.use_crop_to_border = True
        sc.render.border_min_x, sc.render.border_max_x, sc.render.border_min_y, sc.render.border_max_y = x0, x1, y0, y1
    if strips > 1: render_strips(sc, out, strips)
    else: sc.render.filepath = out; bpy.ops.render.render(write_still=True)
    print('готово', out, flush=True)


# ═════════════════════════════════════════════════════════════ материалы декора и свет полок
import packs as PK
PKM = None; PKT = {}


def ramp(nb, fac, stops, const=True):
    r = nb.n('ShaderNodeValToRGB'); e = r.color_ramp.elements; r.color_ramp.interpolation = 'CONSTANT' if const else 'LINEAR'
    e[0].position, e[0].color = stops[0][0], (*lin(stops[0][1]), 1); e[1].position, e[1].color = stops[-1][0], (*lin(stops[-1][1]), 1)
    for p, c in stops[1:-1]: el = e.new(p); el.color = (*lin(c), 1)
    nb.L.new(fac, r.inputs['Fac']); return r.outputs['Color']


def screen_mat():
    """экран планшета: тёмное стекло, на нём светящееся кольцо-«анализ» и полосы (без текста)"""
    m = bpy.data.materials.new('d_screen'); nb = NB(m); b = nb.bsdf(); tc = nb.n('ShaderNodeTexCoord'); u, v, z = nb.sep(tc.outputs['Object']); mx = nb.math('MULTIPLY', u, .233); my = nb.math('MULTIPLY', v, .158)
    r = nb.math('SQRT', nb.math('ADD', nb.math('POWER', mx, 2), nb.math('POWER', nb.math('SUBTRACT', my, -.01), 2))); ring = nb.math('LESS_THAN', nb.math('ABSOLUTE', nb.math('SUBTRACT', r, .042)), .0032)
    bar = nb.math('MULTIPLY', nb.math('MULTIPLY', nb.math('GREATER_THAN', mx, .07), nb.math('LESS_THAN', mx, .108)), nb.math('LESS_THAN', nb.math('ABSOLUTE', nb.math('SUBTRACT', nb.math('FRACT', nb.math('MULTIPLY', my, 36)), .5)), .12))
    dot = nb.math('LESS_THAN', nb.math('ADD', nb.math('POWER', nb.math('SUBTRACT', mx, 0), 2), nb.math('POWER', nb.math('SUBTRACT', my, -.01), 2)), .0000025)
    ui = nb.math('MAXIMUM', nb.math('MAXIMUM', ring, bar), dot); AA._set(b, (.012, .014, .02, 1), 'Base Color'); AA._set(b, .05, 'Roughness'); AA._set(b, E('STELLA_SCREEN', 1.5), 'Emission Strength')
    nb.L.new(nb.mix(ui, lin('#161310'), lin('#e8cf9c')), b.inputs['Emission Color']); return m


def decor_mats():
    def cer(n, h, rough=.3, coat=.25, var=.035): return AA.weather(AA.flat(n, h, rough=rough, coat=coat), color_var=var, cscale=4.0)
    DM.update(cream=cer('d_cream', '#ebe2d0'), sage=cer('d_sage', '#97a58b', .34), terra=cer('d_terra', '#b5694c', .66, 0, .06), white=cer('d_white', '#f1ede4', .24, .35, .02),
              slate=cer('d_slate', '#7a8fa4', .36), sand=AA.flat('d_sand', '#d9c49a', rough=.9), glass=AA.glass('d_glass', '#f4fbf8', .02), glass_sh=AA.glass('d_gsh', '#e0efe9', .012),
              amber=AA.glass('d_amber', '#e2a857', .01), water=AA.glass('d_water', '#f6fbff', .0), navy=AA.flat('d_navy', '#2b4166', rough=.6), alu=AA.flat('d_alu', '#cfcfcb', rough=.32, metal=.9),
              mirror=AA.flat('d_mirror', '#d9cfbd', rough=.035, metal=1.0), led=AA.led('d_led', (1.0, .80, .52), E('STELLA_LED', 8.0)), lightbox=AA.led('d_lbox', (1.0, .93, .82), E('STELLA_LBOX', 8.0)),
              screen=screen_mat())
    
    DM['pearl'] = AA.flat('d_pearl', '#f4efe6', rough=.12, coat=1.0); b = DM['pearl'].node_tree.nodes['Principled BSDF']; AA._set(b, 380.0, 'Thin Film Thickness'); AA._set(b, 1.45, 'Thin Film IOR')
    return DM


# ═════════════════════════════════════════════════════════════ упаковки (шаблон строится один раз, дальше — связанные копии)
FOOT = dict(bottle=.062, pump=.056, dropper=.040, jar=.082, tube=.047, box=.064)


def pack(kind, brand, x, y, z, rot=0.0, k=1.0, lie=False):
    key = (kind, brand)
    if key not in PKT:
        objs, _ = PK.build(kind, False, PKM, brand)
        for o in objs: bpy.context.collection.objects.unlink(o)
        PKT[key] = objs
    g = bpy.data.objects.new('pk_' + kind, None); link(g); g.location = (x, y, z); g.rotation_euler = (0, math.radians(90) if lie else 0, math.radians(rot)); g.scale = (k,) * 3
    for o in PKT[key]: c = o.copy(); c.parent = g; link(c)
    return g


# ═════════════════════════════════════════════════════════════ оболочка, арка с зеркалом, стеллажи-витрины
BOARDS = (.10, .42, .74, 1.06, 1.38); BT = (.025, .012, .012, .012, .025); SY0, SY1 = D - .34, D - .02


def fill_row(rnd, xa, xb, zb, y, mix, brands, nodrop=False):
    x = xa + .02; kinds = [k for k in mix if not (nodrop and k == 'dropper')]; wts = [mix[k] for k in kinds]; n_tube = 0
    while True:
        kind = rnd.choices(kinds, wts)[0]; br = rnd.choice(brands); n = rnd.choice((1, 2, 2, 3, 3, 4)); k = rnd.uniform(.98, 1.08)
        if kind == 'tube':
            if n_tube >= 3: continue
            n_tube += 1
        for i in range(n):
            w = FOOT[kind] * k
            if x + w > xb - .02: return x
            pack(kind, br, x + w / 2, y + rnd.uniform(-.012, .012), zb, rnd.uniform(-8, 8) if kind != 'box' else rnd.uniform(0, 1), k); x += w + rnd.uniform(.010, .022)
        x += rnd.choice((0, 0, .02, .05))


def it_vase(prof, mat): return lambda M, x, y, z: lathe('vase', vase_prof(prof), DM[mat], x, y, z)


ITEMS = dict(vase1w=it_vase(VASE1, 'cream'), vase2=it_vase(VASE2, 'sage'), sphere=it_sphere, olive_vase=it_olive_vase, plant=it_plant, bowl=it_bowl)


# ═════════════════════════════════════════════════════════════ консультационный стол, кресла, табурет, лайтбокс
def page_top_mat(cy):
    m = bpy.data.materials.new('ob_top'); nb = NB(m); b = nb.bsdf(); tc = nb.n('ShaderNodeTexCoord'); x, y, z = nb.sep(tc.outputs['Object']); ax = nb.math('ABSOLUTE', x)
    ln = nb.math('LESS_THAN', nb.math('FRACT', nb.math('DIVIDE', y, .0058)), .34); wd = nb.math('GREATER_THAN', nb.noise(tc.outputs['Object'], 170.0, 1, .5), .44)
    rect = nb.math('MULTIPLY', nb.math('MULTIPLY', nb.math('GREATER_THAN', x, .024), nb.math('LESS_THAN', x, .182)), nb.math('LESS_THAN', nb.math('ABSOLUTE', nb.math('SUBTRACT', y, cy)), .088))
    txt = nb.math('MULTIPLY', nb.math('MULTIPLY', ln, wd), rect); shade = nb.math('MULTIPLY_ADD', nb.math('MINIMUM', nb.math('DIVIDE', ax, .07), 1.0), .28, .72)
    c = nb.mix(nb.math('MULTIPLY', txt, .55), lin('#f2ede1'), lin('#4f4c48'))
    gx = nb.math('DIVIDE', nb.math('ADD', x, .18), .052); gy = nb.math('DIVIDE', nb.math('SUBTRACT', y, cy - .075), .075); fx = nb.math('FRACT', gx); fy = nb.math('FRACT', gy)       # цветовые образцы на левой странице
    cell = nb.math('MULTIPLY', nb.math('MULTIPLY', nb.math('GREATER_THAN', fx, .1), nb.math('LESS_THAN', fx, .9)), nb.math('MULTIPLY', nb.math('GREATER_THAN', fy, .12), nb.math('LESS_THAN', fy, .88)))
    area = nb.math('MULTIPLY', nb.math('MULTIPLY', nb.math('GREATER_THAN', x, -.182), nb.math('LESS_THAN', x, -.026)), nb.math('MULTIPLY', nb.math('GREATER_THAN', gy, 0), nb.math('LESS_THAN', gy, 2)))
    idx = nb.math('ADD', nb.math('FLOOR', gx), nb.math('MULTIPLY', nb.math('FLOOR', gy), 3)); sw = ramp(nb, nb.math('FRACT', nb.math('MULTIPLY_ADD', idx, .37, .13)),
        [(0, '#e8d3c4'), (.17, '#d7b9a0'), (.34, '#c99690'), (.5, '#a98b7c'), (.67, '#e6cfa9'), (.84, '#efe3d2')]); c = nb.mix(nb.math('MULTIPLY', cell, area), c, sw)
    nb.L.new(nb.mix(1.0, c, shade, 'MULTIPLY'), b.inputs['Base Color']); AA._set(b, .8, 'Roughness'); return m


def local_box(name, mat, w, d, h, loc, rot=(0, 0, 0)):
    b = AA.box(name, mat, -.5, .5, -.5, .5, 0, 1, 0); b.scale = (w, d, h); b.location = loc; b.rotation_euler = rot; return b


def tray(x, y, z, w, d, yaw, nam):
    root = bpy.data.objects.new(nam, None); link(root); root.location = (x, y, z); root.rotation_euler = (0, 0, math.radians(yaw))
    AA.box('tray', DM['white'], -w / 2, w / 2, -d / 2, d / 2, 0, .007, .0025).parent = root
    for a, b_, c, e in ((-w / 2, w / 2, -d / 2, -d / 2 + .004), (-w / 2, w / 2, d / 2 - .004, d / 2), (-w / 2, -w / 2 + .004, -d / 2, d / 2), (w / 2 - .004, w / 2, -d / 2, d / 2)): AA.box('rim', DM_BRASS, a, b_, c, e, .007, .0125, .0008).parent = root
    return root


def ampoule(x, y, z):
    lathe('amp', [(0, 0), (.0085, 0), (.0085, .036), (.0036, .050), (.0036, .063), (.0001, .065)], DM['glass'], x, y, z, 24); lathe('amp_l', [(0, .004), (.0072, .004), (.0072, .033), (.003, .043), (0, .043)], DM['amber'], x, y, z, 24)


def table_set(M, cx=0.0, cy=1.0):
    global DM_BRASS
    DM_BRASS = M['brass']
    for i, (z0, z1, r) in enumerate(((0, .09, .150), (.09, .18, .145), (.18, .27, .152))): disc('ped%d' % i, M['trav_c'] if i != 1 else M['trav_c2'], cx, cy, r, z0 + .001 * i, z1, .003)
    disc('top', M['trav'], cx, cy, .46, .27, .305, .006); zt = .305
    open_book(M, cx - .14, cy + .14, zt)                                                                                                        # раскрытый каталог с цветовыми образцами
    tb = local_box('tab', DM['alu'], .245, .170, .008, (cx - .09, cy - .13, zt), (math.radians(-2), 0, math.radians(7))); local_box('tab_s', DM['screen'], .233, .158, .0004, (cx - .09, cy - .13, zt + .0082), (math.radians(-2), 0, math.radians(7)))
    tray(cx + .19, cy - .10, zt, .30, .17, -8, 'tray1')
    for i in range(8):
        a = math.radians(-8); lx = -.119 + i * .034; ampoule(cx + .19 + lx * math.cos(a), cy - .10 + lx * math.sin(a), zt + .007)
    tray(cx + .22, cy + .10, zt, .22, .12, 4, 'tray2'); pack('dropper', 'dermatime', cx + .13, cy + .115, zt + .007 + .017 * .8, -4, .8, True); pack('dropper', 'endocare', cx + .13, cy + .085, zt + .007 + .017 * .8, 3, .8, True)


# ═════════════════════════════════════════════════════════════ «Кабинет Стеллы» в языке сайта: травертиновая стена с плитами, арка-ниша с зеркалом, две стеклянные витрины, консультационный стол и два строгих кресла
CAMX = -0.30                                              # камера смотрит строго вдоль +y (вертикали параллельны), смещена влево: слева витрина, в центре арка, справа окно
ARX, ARR, ARZ = -0.86, .50, 1.34                          # арка-ниша с зеркалом: центр x, полуширина, высота пят
UL = (-3.30, -1.56); UR = (-.16, 1.58)                    # витрины слева и справа от арки (симметрично относительно неё)
VZ = (.10, .52, .90, 1.28, 1.66, 2.04, 2.40); VT = (.03, .012, .012, .012, .012, .012, .03)       # дубовое основание, пять стеклянных полок, дубовая крыша
VSY0, VSY1 = D - .36, D - .02                             # глубина витрины
SUND = Vector((.62, .66, -.36)).normalized()              # направление солнца (то же в lights())
FIC2 = []


def lib_mats(M):
    M['twall'] = slabs(AA.weather(pbr('st_twall', 'travertine-ivory', tile=1.2, tint='#f0dfc0', rough=.62, bump=.5, sat=.8, val=.90), color_var=.05, cscale=.7), 1.2, .6, .0035)
    M['navy_mc'] = AA.weather(AA.flat('st_navy_mc', '#15243d', rough=.84), color_var=.06, cscale=3.0, bump=.05, bscale=260)                     # глубокий синий матовый микроцемент (задники витрин)
    M['chair_f'] = RL.fabric_linen('st_chair_lin', (.80, .70, .52), 2.0); M['chair_p'] = AA.flat('st_chair_pipe', '#1b2b48', rough=.7); M['brass_s'] = AA.flat('st_brass_s', '#c6ad80', rough=.36, metal=1.0)
    M['cell'] = AA.weather(pbr('st_cell', 'plaster-light-smooth', tile=1.5, tint='#ecdcc0', rough=.8, bump=.2, val=.95), color_var=.04, cscale=.7)
    DM['towel'] = AA.weather(AA.flat('d_towel', '#efe6d2', rough=.95, sheen=.5), color_var=.03, cscale=6.0)
    DM['navy'] = AA.flat('d_navy2', '#1d2d4b', rough=.6); DM['glass_sh'] = AA.glass('d_gsh2', '#f2eadb', .05); DM['glass'] = AA.glass('d_glass2', '#f6f0e4', .02)
    DM['sage'] = AA.weather(AA.flat('d_sand2', '#d3c4a6', rough=.34, coat=.25), color_var=.035, cscale=4.0); DM['terra'] = AA.weather(AA.flat('d_terra2', '#b47a5c', rough=.66), color_var=.05, cscale=4.0)
    M['floor'].node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value = .38
    return M


def slabs(m, w=1.2, h=.6, mortar=.0035):
    """плиты облицовки на стене (в плоскости x–z): тонкие швы, плита чуть светлее/темнее соседней"""
    nb = NB(m); b = nb.bsdf(); tc = nb.n('ShaderNodeTexCoord'); x, y, z = nb.sep(tc.outputs['Object']); cm = nb.n('ShaderNodeCombineXYZ'); nb.L.new(x, cm.inputs['X']); nb.L.new(z, cm.inputs['Y'])
    br = nb.n('ShaderNodeTexBrick'); br.offset = .5
    for k, v in (('Scale', 1.0), ('Brick Width', w), ('Row Height', h), ('Mortar Size', mortar), ('Mortar Smooth', .4)): br.inputs[k].default_value = v
    br.inputs['Color1'].default_value = (1, 1, 1, 1); br.inputs['Color2'].default_value = (.95, .935, .905, 1); br.inputs['Mortar'].default_value = (.46, .42, .36, 1)
    nb.L.new(cm.outputs[0], br.inputs['Vector']); src = b.inputs['Base Color']; c1 = src.links[0].from_socket if src.links else tuple(src.default_value[:3])
    nb.L.new(nb.mix(1.0, c1, br.outputs['Color'], 'MULTIPLY'), src); return m


def shell3(M):
    AA.box('floor', M['floor'], -9, 9, -9, D + 3, -.3, 0, 0)
    back = AA.box('back', M['twall'], -4.6, 4.6, D, D + .35, -.1, 3.5, 0); rin = ARR - .003
    boolean(back, prism('cut', arch_pts(ARX, rin, ARZ, -.2), D - .05, D + .14)); back.data.materials.append(M['inner'])
    for pl in back.data.polygons:
        c = pl.center
        if abs(c.x - ARX) <= rin + .004 and c.z <= ARZ + ARR + .004 and D + .005 < c.y < D + .135: pl.material_index = 1
    for x0, x1 in ((-4.6, ARX - ARR - .06), (ARX + ARR + .06, 4.6)): AA.box('skirt', M['trav'], x0, x1, D - .026, D, 0, .09, .004)
    AA.box('cornice', M['inner'], -4.6, 4.6, D - .10, D, 2.80, 3.02, .012); AA.box('cornice2', M['inner'], -4.6, 4.6, D - .05, D, 2.74, 2.80, .006)
    arch_ring('frame', ARX, ARR, ARR + .06, ARZ, D - .035, D + .004, M['trav'], .004)                                                                    # каменная рама арки
    arch_ring('brass_in', ARX, ARR, ARR + .007, ARZ, D - .039, D - .031, M['brass'], .0012)                                                              # тонкая латунная линия по кромке
    led = AA.led('st_niche_led', (1.0, .80, .55), E('STELLA_NICHE', 3.0)); arch_ring('niche_led', ARX, ARR - .02, ARR - .006, ARZ, D + .004, D + .016, led, 0.0).visible_shadow = False
    prism('mirror', arch_pts(ARX, ARR - .02, ARZ, .045), D + .118, D + .128, DM['mirror'])
    arch_ring('mirror_frame', ARX, ARR - .02, ARR - .006, ARZ, D + .104, D + .134, M['brass'], .001)                                                      # латунная рама зеркала


def vitrine(M, x0, x1, navy):
    """стеклянная витрина: дубовые стойки и крыша, сатиновые стёкла-полки с латунной окантовкой, подсветка под каждой полкой, глубокий синий задник в части ячеек"""
    top = VZ[-1] + VT[-1]; xm = (x0 + x1) / 2
    for xa, xb in ((x0, x0 + .03), (xm - .015, xm + .015), (x1 - .03, x1)): AA.box('post', M['wood_v'], xa, xb, VSY0, VSY1, 0, top, .0035)
    for i, (z, t) in enumerate(zip(VZ, VT)):
        if t > .02: AA.box('board', M['wood_h'], x0 + .027, x1 - .027, VSY0, VSY1, z, z + t, .0035)
        else: AA.box('glass', DM['glass_sh'], x0 + .027, x1 - .027, VSY0 + .004, VSY1, z, z + t, .0015); AA.box('apron', M['brass'], x0 + .03, x1 - .03, VSY0, VSY0 + .004, z - .010, z + t + .004, .0012)
        if i > 0: AA.box('led', DM['led'], x0 + .03, x1 - .03, VSY0 + .012, VSY0 + .026, z - .007, z - .001, 0).visible_shadow = False
    AA.box('toe', M['wood_h'], x0 + .03, x1 - .03, VSY0 + .02, VSY0 + .032, 0, VZ[0], .002)
    for r in range(6):
        for c, (xa, xb) in enumerate(((x0 + .03, xm - .015), (xm + .015, x1 - .03))): AA.box('back', M['navy_mc'] if (r, c) in navy else M['cell'], xa, xb, VSY1, VSY1 + .006, VZ[r] + VT[r], VZ[r + 1], 0)
    for xa, xb in ((x0 + .027, x0 + .03), (x1 - .03, x1 - .027)): AA.box('trim', M['brass'], xa, xb, VSY0 - .001, VSY0 + .008, VZ[0] + VT[0], VZ[-1], 0)


OBJ = ('sphere', 'olive_vase', 'towels')                  # предметы по рядам снизу вверх: шар, ваза с веточкой, полотенца — и снова


def fill_vitrine(M, x0, x1, seed, flip=False):
    """ритм витрины: на каждой полке одна группа упаковок и один предмет, в соседних ячейках и рядах — шахматный порядок; низ и верх — высокие флаконы/баночки по очереди; между группами воздух"""
    MIX = (dict(pump=3, bottle=3, dropper=2), dict(jar=5, box=3, tube=1)); BR = ('dermatime', 'eva', 'biretix', 'endocare', 'iraltone', 'keenwell'); rnd = random.Random(seed); xm = (x0 + x1) / 2
    for r in range(6):
        zb = VZ[r] + VT[r]
        for c, (xa, xb) in enumerate(((x0 + .04, xm - .02), (xm + .02, x1 - .04))):
            w = xb - xa; side = (r + c + (1 if flip else 0)) % 2; pa, pb, ox = ((xa + .08 * w, xa + .56 * w, xa + .80 * w) if side == 0 else (xa + .44 * w, xa + .92 * w, xa + .20 * w))
            fill_row(random.Random(seed * 13 + r * 31 + c * 7), pa + .02, pb, zb, VSY0 + .205, MIX[r % 2], BR); fill_row(rnd, pa, pb, zb, VSY0 + .105, MIX[r % 2], BR); ITEMS[OBJ[r % 3]](M, ox, VSY0 + .16, zb)


def it_towels(M, x, yy, z):
    """стопка белых полотенец, перехваченная тёмно-синей лентой"""
    rnd = random.Random(int(abs(x) * 311) + 2); t = 0.0
    for i in range(3): hh = .046; AA.box('towel', DM['towel'], x - .095 + rnd.uniform(-.004, .004), x + .095 + rnd.uniform(-.004, .004), yy - .07, yy + .07, z + t, z + t + hh, .014); t += hh + .001
    AA.box('tband', DM['navy'], x - .014, x + .014, yy - .0725, yy + .0725, z, z + t, .003)


def rod(name, p0, p1, r, mat, seg=28, parent=None):
    """латунная труба между двумя точками (не вертикальная)"""
    p0, p1 = Vector(p0), Vector(p1); d = p1 - p0; h = d.length / 2
    ob = lathe(name, [(0, -h), (r, -h), (r, -h), (r, h), (r, h), (0, h)], mat, 0, 0, 0, seg); ob.location = (p0 + p1) / 2; ob.rotation_mode = 'QUATERNION'; ob.rotation_quaternion = d.to_track_quat('Z', 'Y')
    if parent: ob.parent = parent
    return ob


def chair(M, x, y, yaw):
    """строгое консультационное кресло (в метрах): каркас из латунных труб — передние ножки продолжены до подлокотников, задние отклонены назад и несут спинку; дубовые накладки на подлокотниках;
    сиденье — плотная ткань с «шапкой», прогибом и кантом тёмно-синего цвета по шву; спинка из четырёх стёганых валов (канальная стёжка); латунные «башмаки» на ножках"""
    root = bpy.data.objects.new('chair', None); link(root); root.location = (x, y, 0); root.rotation_euler = (0, 0, math.radians(yaw)); br = M['brass_s']; f = M['chair_f']; W2, Dd = .27, .25; kr = .06 / .85
    for sx in (-1, 1):
        lathe('fleg', [(0, 0), (.0125, 0), (.0125, 0), (.0115, .62), (.0115, .62), (0, .62)], br, sx * W2, -Dd, 0, 28).parent = root                                  # передняя ножка → опора подлокотника
        rod('rleg', (sx * W2, Dd - .005, 0), (sx * W2, Dd - .005 + .06, .85), .0115, br, 28, root)                                                                    # задняя ножка → стойка спинки
        for fy in (-Dd, Dd - .005): disc('foot', br, sx * W2, fy, .0145, 0, .011, .003, 24).parent = root
        zr = .385; ye = Dd - .005 + kr * zr; rod('rail_s', (sx * W2, -Dd, zr), (sx * W2, ye, zr), .0105, br, 24, root)
        AA.box('arm', M['wood_h'], sx * W2 - .028, sx * W2 + .028, -Dd - .035, Dd + .045, .62, .646, .011).parent = root                                                # дубовая накладка подлокотника
    rod('rail_f', (-W2, -Dd, .385), (W2, -Dd, .385), .0105, br, 24, root); rod('rail_b', (-W2, Dd - .005 + kr * .385, .385), (W2, Dd - .005 + kr * .385, .385), .0105, br, 24, root)
    rod('rail_t', (-W2, Dd + .055, .85), (W2, Dd + .055, .85), .0115, br, 28, root)                                                                                    # верхняя перекладина спинки
    RL.cushion('seat', f, .535, .50, .10, (0, 0, .43), parent=root, r=.03, rz=.04, crown=.022, crown_b=.15, belly=.010, sag=.004, wrinkle=.0012, groove=.0010, seed=2, n=32)
    pz = .468; px, py = .258, .241                                                                                                                                     # кант по шву верха и боковины сиденья
    for p0, p1 in (((-px, -py, pz), (px, -py, pz)), ((-px, py, pz), (px, py, pz)), ((-px, -py, pz), (-px, py, pz)), ((px, -py, pz), (px, py, pz))): rod('pipe', p0, p1, .0042, M['chair_p'], 12, root)
    for i, xc in enumerate((-.1905, -.0635, .0635, .1905)):
        RL.cushion('chan', f, .127, .07, .39, (xc, Dd + .041 - .0115 - .035 - .005, .655), rot=(math.radians(-4), 0, 0), parent=root, r=.028, rz=.05, crown=.014, belly=.016, wrinkle=.0012, groove=.0016, seed=10 + i, n=26)




def leaf_shadow(S, L_=1.2, k=5.0, seed=3):
    """тень пальмовой ветви на камне, как на фоновых кадрах сайта: невидимая ветка между солнцем и стеной (камера и отражения её не видят, тень падает)"""
    before = set(bpy.data.objects); C = Vector(S) - SUND * 1.5; ex = SUND.cross(Vector((0, 0, 1))).normalized(); ey = ex.cross(SUND).normalized(); rnd = random.Random(seed)
    pts = [C - ex * L_ * .5 - ey * L_ * .10, C - ex * L_ * .16 + ey * L_ * .13, C + ex * L_ * .18 + ey * L_ * .12, C + ex * L_ * .5 - ey * L_ * .08]
    twig(rnd, OLV, pts, 34, .004, .002, k)
    for o in set(bpy.data.objects) - before: o.visible_camera = False; o.visible_glossy = False; o.visible_diffuse = False; o.visible_transmission = False


def plants(M):
    pot(2.30, 2.04, .20, .38, DM['white']); tree(2.30, 2.04, .36, 1.55, random.Random(17), FIC2, nbr=9, cnt=13, k=1.0, r0=.017, spread=1.1)                      # один высокий фикус у окна


def build():
    global BARK, DM_SOIL, DM_GOBO, OLV, FIC, FIC2, PKM
    ITEMS.update(towels=it_towels); M = make_materials(); decor_mats(); lib_mats(M); BARK = M['bark']; DM_SOIL = M['soil']; DM_GOBO = M['gobo']; OLV = olive_leaves(); FIC = ficus_leaves(); FIC2 = ficus_big_leaves(); PKM = PK.M()
    shell3(M); vitrine(M, *UL, navy={(1, 0), (3, 1), (5, 0)}); fill_vitrine(M, *UL, 11); vitrine(M, *UR, navy={(1, 1), (3, 0), (5, 1)}); fill_vitrine(M, *UR, 23, True)
    table_set(M, ARX, 1.40); chair(M, ARX - .98, 1.52, 62); chair(M, ARX + .98, 1.52, -62); plants(M); window_curtain(M); leaf_shadow((-.55, D, 2.35), 1.6, 7.0); leaf_shadow((1.30, D, 2.40), 1.4, 6.0, 5)
    print('сцена: объектов %d' % len(bpy.data.objects), flush=True)




def window_curtain(M):
    x0, x1, z0, z1 = 2.36, 2.98, .12, 2.55; AA.box('win', AA.led('st_win', (1.0, .96, .88), E('STELLA_WIN', 7.0)), x0, x1, D - .012, D - .004, z0, z1, 0)
    for xa, xb, za, zb in ((x0 - .035, x0, z0 - .035, z1 + .035), (x1, x1 + .035, z0 - .035, z1 + .035), (x0, x1, z0 - .035, z0), (x0, x1, z1, z1 + .035), (x0, x1, 1.28, 1.31), (x0 + (x1 - x0) / 2 - .012, x0 + (x1 - x0) / 2 + .012, z0, z1)): AA.box('wf', M['inner'], xa, xb, D - .03, D - .002, za, zb, .002)
    m = bpy.data.materials.new('curtain'); nb = NB(m); b = nb.bsdf(); AA._set(b, (.95, .91, .83, 1), 'Base Color'); AA._set(b, .92, 'Roughness'); tr = nb.n('ShaderNodeBsdfTranslucent'); tr.inputs['Color'].default_value = (.95, .88, .75, 1)
    mx = nb.n('ShaderNodeMixShader'); mx.inputs['Fac'].default_value = .6; out = next(n for n in nb.N if n.type == 'OUTPUT_MATERIAL'); nb.L.new(b.outputs['BSDF'], mx.inputs[1]); nb.L.new(tr.outputs['BSDF'], mx.inputs[2]); nb.L.new(mx.outputs['Shader'], out.inputs['Surface'])
    bm = bmesh.new(); nx = 110; xa = 2.16; wd = 1.10
    cols = [[bm.verts.new((xa + wd * i / nx, D - .075 - .026 * math.sin(2 * math.pi * (wd * i / nx) / .088 + .4), zz)) for zz in (.0, 1.3, 2.62)] for i in range(nx + 1)]
    for i in range(nx):
        for j in range(2): f = bm.faces.new([cols[i][j], cols[i + 1][j], cols[i + 1][j + 1], cols[i][j + 1]]); f.smooth = True
    me = bpy.data.meshes.new('curtain'); bm.to_mesh(me); bm.free(); me.materials.append(m); link(bpy.data.objects.new('curtain', me))
    AA.box('rod_c', M['brass'], 2.10, 3.30, D - .09, D - .075, 2.62, 2.645, .006)


def ficus_big_leaves():
    ma = RL.leaf_material('fig_a', (.03, .07, .025), (.10, .20, .05)); mb = RL.leaf_material('fig_b', (.05, .09, .03), (.14, .25, .07), under=True); out = []
    for m in (ma, mb): out.extend(RL.leaf_variants(.25, .115, 3, 'ficus', (m,)))
    return out


def lights():
    d = Vector((.62, .66, -.36)).normalized(); center = Vector((-1.5, 2.0, 2.1))
    sn = bpy.data.lights.new('sun', 'SUN'); sn.energy = E('STELLA_SUN', 44.0); sn.angle = math.radians(E('STELLA_SUNANG', 2.4)); sn.color = (1.0, .92, .78)
    so = bpy.data.objects.new('sun', sn); link(so); so.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    def area(nm, loc, aim, size, size_y, energy, col):
        a = bpy.data.lights.new(nm, 'AREA'); a.shape = 'RECTANGLE'; a.size = size; a.size_y = size_y; a.energy = energy; a.color = col; o = link(bpy.data.objects.new(nm, a)); o.location = loc
        o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
    area('fill', (CAMX + .5, -3.2, 1.7), (CAMX, 1.5, 1.0), 3.0, 2.0, E('STELLA_FILL', 40.0), (1.0, .95, .88)).visible_camera = False
    area('floor_fill', (CAMX, .6, 3.3), (CAMX, .6, 0.0), 6.0, 4.0, E('STELLA_FLOORFILL', 700.0), (1.0, .93, .82)).visible_camera = False                                       # верхний мягкий свет: пол светлее стен, как у кадров room-*
    area('win_l', (-4.8, -2.4, 2.1), (-1.2, 1.6, 1.1), 2.4, 2.6, E('STELLA_WINL', 240.0), (1.0, .95, .86)).visible_camera = False                         # окно слева-спереди (за кадром): мягкий дневной свет, отражение в зеркале и полу
    area('win_r', (2.55, D - .25, 1.5), (1.2, 1.0, 1.0), .6, 2.0, E('STELLA_WINR', 160.0), (1.0, .94, .84)).visible_camera = False                          # свет из окна справа
    w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (.96, .93, .88, 1); w.node_tree.nodes['Background'].inputs['Strength'].default_value = E('STELLA_WORLD', .10); bpy.context.scene.world = w
    cm = AA.led('ceil', (1.0, .93, .80), E('STELLA_CEIL', .8)); ce = AA.box('ceil', cm, -9, 9, -9, 8, 3.4, 3.41, 0); ce.visible_camera = False; ce.visible_shadow = False
    fw = AA.box('frontwall', AA.led('frontwall', (1.0, .93, .82), E('STELLA_FRONT', .8)), -9, 9, -3.3, -3.29, -.3, 3.4, 0); fw.visible_camera = False; fw.visible_shadow = False                  # тёплая стена за камерой: отражается в зеркале и полу
    t = center - d * 7.0; ex = d.cross(Vector((0, 0, 1))).normalized(); ey = ex.cross(d).normalized(); gm = DM_GOBO
    def bar(u0, v0, u1, v1):
        b = AA.box('gobo', gm, -.5, .5, -.5, .5, -.5, .5, 0); b.scale = (abs(u1 - u0), .05, abs(v1 - v0)); b.location = t + ex * ((u0 + u1) / 2) + ey * ((v0 + v1) / 2)
        b.rotation_euler = Matrix((ex, d, ey)).transposed().to_euler(); b.visible_camera = False; b.visible_glossy = False; b.visible_transmission = False
    U, V = 1.5, 1.05
    for u in (-U, -U / 3, U / 3, U): bar(u - .05, -V, u + .05, V)
    for v in (-V, 0, V): bar(-U, v - .05, U, v + .05)
    bar(-U - 4, V, U + 4, V + 4); bar(-U - 4, -V - 4, U + 4, -V); bar(-U - 4, -V, -U, V); bar(U, -V, U + 4, V)
    hz = E('STELLA_HAZE', .010)
    if hz > 0:
        m = bpy.data.materials.new('haze'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); vs = nt.nodes.new('ShaderNodeVolumeScatter'); vs.inputs['Density'].default_value = hz; vs.inputs['Anisotropy'].default_value = .55; vs.inputs['Color'].default_value = (1.0, .96, .88, 1)
        o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(vs.outputs[0], o.inputs['Volume']); hb = AA.box('haze', m, -4.4, 4.4, -2.0, D - .002, .002, 2.7, 0); hb.visible_shadow = False


def camera():
    cd = bpy.data.cameras.new('Cam'); cd.sensor_width = 36; cd.lens = E('STELLA_LENS', 28); cd.shift_y = E('STELLA_SHIFT', .016); cd.dof.use_dof = E('STELLA_FSTOP', 5.6) > 0; cd.dof.focus_distance = E('STELLA_FOCUS', 4.2); cd.dof.aperture_fstop = max(.5, E('STELLA_FSTOP', 5.6))
    c = bpy.data.objects.new('Camera', cd); link(c); bpy.context.scene.camera = c; c.location = Vector((CAMX, -2.2, E('STELLA_CAMZ', 1.10))); c.rotation_euler = (math.pi / 2, 0, 0)




if __name__ == '__main__':
    main()
