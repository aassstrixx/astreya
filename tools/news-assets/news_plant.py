"""Растение в вазе для страницы «Новости»: ветви эвкалипта (серебристо-зелёные округлые и овальные листья в супротивных парах), настоящая геометрия Blender — рендерится кадрами-импосторами
вместе с вазой (news_still.py cluster) и даёт тени на стене (news_wall.py). Генератор детерминирован (seed): тени на стене совпадают с кадрами.

  • ветви: 6 главных стеблей веером из горловины вазы (естественный разброс углов и длины), конусные (радиус 3 мм у основания → 0,8 мм на конце), с коленями (случайные изломы направления),
    дугой (кончики клонятся вниз и наружу) и развилками (1–2 боковых побега с собственными листьями); кора коричнево-серая с продольными бороздками и микрорельефом;
  • листья: 100–160 штук, у каждого свои размер (крупнее у основания, мельче у кончиков), угол, поворот (крен), поникание; поперечное сечение — V (жёлоб по средней жилке), продольная дуга,
    лёгкая волнистость края, скрутка; на узле — пара супротивных листьев (каждый следующий узел повёрнут на 90°), на конце — пара-«чашечка»;
  • материал листа: восковой налёт (серебристый на скользящих углах и с изнанки), жилки через рельеф, пятнышки, края с розовато-бурым оттенком у старых листьев, разброс тона (часть темнее),
    просвет от окна (SSS + прозрачность) — на просвет лист желтее и светлее.
Единицы — те же, что в news_lib (1 ед. = 10 см)."""
import bpy, bmesh, math, random, os
from mathutils import Vector, Matrix
import news_lib as NL
from news_lib import N, nodes_of, link, math_, mix_, noise_, smooth_, _f, pset, new_mat, ramp, map_range, bump, rgb_combine, sep_xyz, tex_coord, U, L, SH, P


def mat_euc():
    """эвкалиптовый лист: цвет по тону листа (lr: тёмные/светлые/старые), восковой налёт, жилки, пятнышки, изнанка светлее и холоднее, просвет"""
    m, nt, b, out = new_mat('nw_euc')
    uv = N(nt, 'ShaderNodeUVMap'); uv.uv_map = 'UVMap'; su, tv, _ = sep_xyz(nt, uv.outputs['UV'])
    rnd = N(nt, 'ShaderNodeAttribute'); rnd.attribute_type = 'GEOMETRY'; rnd.attribute_name = 'lr'; lr = rnd.outputs['Fac']
    s = math_(nt, 'ABSOLUTE', math_(nt, 'SUBTRACT', math_(nt, 'MULTIPLY', su, 2.0), 1.0)); t = tv
    obj = tex_coord(nt).outputs['Object']
    tone = ramp(nt, lr, [(0, (.034, .075, .044)), (.45, (.092, .160, .100)), (.8, (.170, .235, .165)), (1, (.140, .190, .120))])        # тёмный → тёплый серо-зелёный → серебристый
    wax = N(nt, 'ShaderNodeLayerWeight'); wax.inputs['Blend'].default_value = .35                                                       # восковой налёт заметнее на скользящих углах
    col = mix_(nt, tone, (.52, .60, .56, 1.0), math_(nt, 'MULTIPLY', math_(nt, 'SUBTRACT', 1.0, wax.outputs['Facing']), .42))
    cloud = noise_(nt, obj, 22.0, 4, .55, .8); col = mix_(nt, col, rgb_combine(nt, .86, .93, .85), math_(nt, 'MULTIPLY', cloud, .35), blend='MULTIPLY')         # неровный налёт: пятна светлее/темнее
    side = smooth_(nt, math_(nt, 'ABSOLUTE', math_(nt, 'SINE', math_(nt, 'MULTIPLY', math_(nt, 'SUBTRACT', math_(nt, 'MULTIPLY', t, 15.0), math_(nt, 'MULTIPLY', s, 6.0)), 1.0))), .86, .98)
    mid = math_(nt, 'SUBTRACT', 1.0, smooth_(nt, s, .016, .05)); veins = math_(nt, 'MAXIMUM', math_(nt, 'MULTIPLY', math_(nt, 'MULTIPLY', side, smooth_(nt, s, .05, .30)), .45), mid)
    col = mix_(nt, col, (.50, .56, .36, 1.0), math_(nt, 'MULTIPLY', veins, .55))                                                           # жилки светлее
    sp = N(nt, 'ShaderNodeTexVoronoi'); sp.inputs['Scale'].default_value = 120.0; link(nt, obj, sp.inputs['Vector'])
    spot = math_(nt, 'MULTIPLY', smooth_(nt, math_(nt, 'SUBTRACT', 1.0, sp.outputs['Distance']), .90, .97), smooth_(nt, noise_(nt, obj, 5.0, 2), .55, .75))
    col = mix_(nt, col, (.09, .06, .035, 1.0), math_(nt, 'MULTIPLY', spot, .55))                                                           # редкие тёмные пятнышки
    edge = math_(nt, 'MULTIPLY', smooth_(nt, s, .86, 1.0), smooth_(nt, noise_(nt, obj, 9.0, 3), .45, .8)); col = mix_(nt, col, (.34, .20, .15, 1.0), math_(nt, 'MULTIPLY', edge, .55))   # бурый край у части листьев
    bf = N(nt, 'ShaderNodeNewGeometry'); under = mix_(nt, col, (.50, .58, .54, 1.0), .55); col = mix_(nt, col, under, bf.outputs['Backfacing'])        # изнанка светлее и холоднее
    link(nt, col, b.inputs['Base Color'])
    h = math_(nt, 'ADD', math_(nt, 'MULTIPLY', veins, .6), math_(nt, 'MULTIPLY', noise_(nt, obj, 60.0, 4), .25)); link(nt, bump(nt, h, .45, .004), b.inputs['Normal'])
    pset(b, rough=math_(nt, 'ADD', .34, math_(nt, 'MULTIPLY', cloud, .18)), spec=.55, coat=.28, coat_r=.30, sheen=.35, sheen_r=.35, sss=.14, sss_r=(.55, 1.0, .35), sss_s=.02)
    tr = N(nt, 'ShaderNodeBsdfTranslucent'); tr.inputs['Color'].default_value = (.30, .40, .12, 1.0)
    mx = N(nt, 'ShaderNodeMixShader'); mx.inputs['Fac'].default_value = .20
    for lk in list(nt.links):
        if lk.to_node == out: nt.links.remove(lk)
    link(nt, b.outputs['BSDF'], mx.inputs[1]); link(nt, tr.outputs['BSDF'], mx.inputs[2]); link(nt, mx.outputs['Shader'], out.inputs['Surface'])
    return m


def mat_bark2():
    """ветка: коричнево-серая кора, продольные бороздки и чешуйки (шум, вытянутый вдоль ветви по UV), светлые чечевички, лёгкий блеск у молодых тонких веток"""
    m, nt, b, out = new_mat('nw_bark2')
    uv = N(nt, 'ShaderNodeUVMap'); uv.uv_map = 'UVMap'; mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (14.0, 1.4, 1.0); link(nt, uv.outputs['UV'], mp.inputs['Vector'])
    st = noise_(nt, mp.outputs[0], 3.0, 6, .62, .4); fine = noise_(nt, mp.outputs[0], 18.0, 4, .6)
    col = ramp(nt, math_(nt, 'ADD', math_(nt, 'MULTIPLY', st, .75), math_(nt, 'MULTIPLY', fine, .25)), [(0, (.050, .030, .022)), (.5, (.16, .10, .07)), (1, (.34, .26, .20))])
    link(nt, col, b.inputs['Base Color']); link(nt, bump(nt, math_(nt, 'ADD', st, math_(nt, 'MULTIPLY', fine, .5)), .9, .006), b.inputs['Normal']); pset(b, rough=.62, spec=.3)
    return m


def tube(bm, uvl, pts, radii, seg=6, v0=0.0):
    """трубка по ломаной (конусная), UV: u — по окружности, v — длина в ед.; возвращает длину"""
    rings = []; acc = v0; prev = None
    for i, (p, r) in enumerate(zip(pts, radii)):
        tan = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); a = tan.cross(Vector((0, 0, 1)))
        if a.length < .01: a = tan.cross(Vector((1, 0, 0)))
        a.normalize(); bb = tan.cross(a).normalized()
        if prev is not None: acc += (p - prev).length
        prev = p; ring = []
        for k in range(seg): th = 2 * math.pi * k / seg; ring.append(bm.verts.new(p + a * (r * math.cos(th)) + bb * (r * math.sin(th))))
        rings.append((ring, acc))
    for i in range(len(rings) - 1):
        (r0, v0_), (r1, v1_) = rings[i], rings[i + 1]
        for k in range(seg):
            f = bm.faces.new((r0[k], r0[(k + 1) % seg], r1[(k + 1) % seg], r1[k])); f.smooth = True
            for lp, (u, v) in zip(f.loops, ((k / seg, v0_), ((k + 1) / seg, v0_), ((k + 1) / seg, v1_), (k / seg, v1_))): lp[uvl].uv = (u, v)
    return acc


def add_leaf2(bm, uvl, base, eu, en0, W, Ln, fold, droop, arch, wave, twist, phase, NU=10, NV=24, shape=.6):
    """лист-сетка: контур — яйцевидный (самое широкое на 40 % длины, лёгкий носик), V-сечение по средней жилке, продольная дуга, поникание, волнистый край, скрутка"""
    eu = eu.normalized(); en = (en0 - eu * en0.dot(eu)).normalized(); ev = eu.cross(en).normalized(); grid = []
    for iv in range(NV + 1):
        t = iv / NV; hw = .5 * W * (math.sin(math.pi * t ** .756) ** shape) * (1 - .12 * max(0, t - .86) / .14) + 1e-5; row = []
        for iu in range(NU + 1):
            s = iu / NU * 2 - 1; th = twist * t; cs, sn = math.cos(th), math.sin(th); x = s * hw
            z = fold * W * abs(s) ** 1.15 * (math.sin(math.pi * min(1, t * 1.1)) ** .6) + arch * Ln * t * t + wave * W * math.sin(9 * t + phase + 2 * s) * abs(s) ** 2.2
            pos = base + eu * (t * Ln) + ev * (x * cs - z * sn * 0.0) + en * (z + x * sn) - Vector((0, 0, droop * Ln * t * t))
            row.append((bm.verts.new(pos), (iu / NU, t)))
        grid.append(row)
    out = []
    for iv in range(NV):
        for iu in range(NU):
            try: f = bm.faces.new((grid[iv][iu][0], grid[iv][iu + 1][0], grid[iv + 1][iu + 1][0], grid[iv + 1][iu][0]))
            except ValueError: continue
            f.smooth = True
            for lp, g in zip(f.loops, (grid[iv][iu][1], grid[iv][iu + 1][1], grid[iv + 1][iu + 1][1], grid[iv + 1][iu][1])): lp[uvl].uv = g
            out.append(len(bm.faces) - 1)
    return out


def rot_about(v, axis, ang): return Matrix.Rotation(ang, 3, axis.normalized()) @ v


def build_plant(m_leaf=None, m_bark=None):
    rnd = random.Random(int(_f('NP_PLANT_SEED', 7))); PH = _f('NP_PLANT_H', .86); NSTEM = int(_f('NP_PLANT_N', 6)); LS = _f('NP_LEAF_S', 1.0)
    m_leaf = m_leaf or mat_euc(); m_bark = m_bark or mat_bark2()
    v = L['vase']; M0 = P(v['x'], v['y'], SH['top'] + v['prof'][-1][1] - 60)
    bmS = bmesh.new(); uvS = bmS.loops.layers.uv.new('UVMap'); bmP = bmesh.new(); uvP = bmP.loops.layers.uv.new('UVMap'); bmL = bmesh.new(); uvL = bmL.loops.layers.uv.new('UVMap'); lrs = []; nleaf = [0]
    UP = Vector((0, 0, 1))

    def leaf(base, eu, size, tfrac, side_tilt=0.0):
        """один лист: размер крупнее у основания ветки, угол и крен случайные; поникание тем больше, чем лист длиннее"""
        Lh = size * (1.0 - .45 * tfrac) * rnd.uniform(.80, 1.22) * LS; ratio = rnd.uniform(.60, .96) * (1.0 - .12 * tfrac)
        ref = Vector((rnd.uniform(-.25, .25), -rnd.uniform(.15, .55), 1.0)); roll = rnd.uniform(-.7, .7)
        en = (ref - eu.normalized() * ref.dot(eu.normalized())).normalized(); en = rot_about(en, eu, roll + side_tilt)
        # на свету чуть темнее/светлее: lr — доля «возраста» (тёмные у основания и случайные старые), чуть светлее на кончиках
        lrv = min(1.0, max(0.0, .55 + .35 * (tfrac - .4) + rnd.uniform(-.38, .38)))
        fs = add_leaf2(bmL, uvL, base, eu, en, Lh * ratio, Lh, rnd.uniform(.05, .16) * (1 if rnd.random() < .85 else -1), rnd.uniform(.05, .30) * (Lh / .9), rnd.uniform(-.10, .06), rnd.uniform(.012, .05), rnd.uniform(-.5, .5), rnd.uniform(0, 6.28), shape=rnd.uniform(.50, .68))
        lrs.extend((fi, lrv) for fi in fs); nleaf[0] += 1

    def twig(p0, d0, length, r0, r1, depth, tglob0):
        d = d0.normalized(); n = max(5, int(length / .38)); seg = length / n; pts = [p0]; p = p0.copy(); rad = []
        for i in range(n):
            tt = (i + 1) / n
            bend = Vector((rnd.uniform(-.20, .20), rnd.uniform(-.08, .08), rnd.uniform(-.06, .10))) * (1.9 if (i % 3 == 2) else 1.0)        # колени: каждый третий отрезок ломается сильнее
            grav = Vector((0, 0, -.30 * tt * tt)) + Vector((d.x, 0, 0)) * .12 * tt                                                          # дуга: кончик клонится вниз и наружу
            d = (d + bend + grav).normalized(); p = p + d * seg; pts.append(p.copy())
        rad = [r0 + (r1 - r0) * (i / n) ** .85 for i in range(n + 1)]
        # плавный путь (Catmull-Rom по узлам) → гладкая ветвь
        dense = [Vector(q) for q in NL.spline([tuple(q) for q in pts], 5 * n)]; dr = [r0 + (r1 - r0) * (i / (len(dense) - 1)) ** .85 for i in range(len(dense))]
        tube(bmS, uvS, dense, dr, 6)
        L_total = sum((pts[i + 1] - pts[i]).length for i in range(len(pts) - 1)); cum = 0
        ax = Vector((1, 0, 0)); flip = 0
        # развилки: 1–2 боковых побега на 35–70 % длины
        if depth < 2:
            for fk in range(1 if depth else rnd.choice((1, 2, 2))):
                idx = int(len(pts) * rnd.uniform(.32, .62)); pa, pb = pts[idx], pts[min(idx + 1, len(pts) - 1)]; dd = (pb - pa).normalized()
                axis = dd.cross(UP).normalized() if dd.cross(UP).length > .1 else Vector((1, 0, 0)); sd = rot_about(dd, axis, math.radians(rnd.uniform(32, 58)) * rnd.choice((-1, 1))); sd = rot_about(sd, dd, rnd.uniform(-.6, .6))
                twig(pa, sd, length * rnd.uniform(.40, .62) * (1.0 if depth == 0 else .8), rad[idx] * .62, r1 * .8, depth + 1, tglob0 + idx / n * .5)
        # узлы с парами листьев (супротивные, каждый следующий узел — на 90°)
        node_spacing = rnd.uniform(.46, .66); s0 = length * .24; k = 0
        for i in range(1, len(pts) - 1):
            cum += (pts[i] - pts[i - 1]).length
            if cum < s0 + k * node_spacing: continue
            k += 1; tau = (pts[min(i + 1, len(pts) - 1)] - pts[i - 1]).normalized(); axis = tau.cross(UP); axis = axis.normalized() if axis.length > .1 else Vector((1, 0, 0))
            if k % 2 == 0: axis = tau.cross(axis).normalized()
            tf = cum / L_total * (1.0 - .35 * depth) + tglob0 * .3; size = .92 * (1.0 - .18 * depth)
            for sgn in (1, -1):
                eu = rot_about(tau, axis, sgn * math.radians(rnd.uniform(52, 82))); pet = rnd.uniform(.05, .10); base = pts[i] + eu * pet
                tube(bmP, uvP, [pts[i], (pts[i] + base) / 2, base], [.011, .0095, .008], 5); leaf(base, eu, size, tf, side_tilt=sgn * .25)
        # верхушка: «чашечка» из двух-трёх листьев на конце
        tau = (pts[-1] - pts[-2]).normalized(); axis = tau.cross(UP); axis = axis.normalized() if axis.length > .1 else Vector((1, 0, 0))
        for sgn in (1, -1, 0):
            eu = rot_about(tau, axis, sgn * math.radians(rnd.uniform(30, 55))); base = pts[-1] + eu * .05; leaf(base, eu if sgn else tau, .62 * (1 - .2 * depth), .95)

    # главные стебли: веер из горловины, длина 3,2–4,4 ед. (× PH), наклон от вертикали −50…+50°, лёгкий разброс вперёд/назад
    angs = [-37, -23, -9, 5, 19, 35][:NSTEM] if NSTEM <= 6 else [-52 + 104 * i / (NSTEM - 1) for i in range(NSTEM)]
    for i, a in enumerate(angs):
        a = a + rnd.uniform(-7, 7); ln = rnd.uniform(3.0, 3.9) * PH * (1.0 - .22 * abs(a) / 40)
        d0 = Vector((math.sin(math.radians(a)), rnd.uniform(-.14, .14), math.cos(math.radians(a))))
        twig(M0 + Vector((rnd.uniform(-.05, .05), rnd.uniform(-.04, .04), 0)), d0, ln, .030, .0075, 0, rnd.uniform(0, .2))
    objs = []
    oS = NL.mesh_obj('plant_stems', bmS); NL.finish(oS, m_bark, True); objs.append(oS)
    oP = NL.mesh_obj('plant_petioles', bmP); NL.finish(oP, m_bark, True); objs.append(oP)
    oL = NL.mesh_obj('plant_leaves', bmL); NL.finish(oL, m_leaf, True); at = oL.data.attributes.new('lr', 'FLOAT', 'FACE')
    for fi, r in lrs:
        if fi < len(at.data): at.data[fi].value = r
    objs.append(oL); print('растение: листьев', nleaf[0], 'лист-граней', len(lrs)); return objs
