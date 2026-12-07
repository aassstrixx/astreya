#!/usr/bin/env python3
"""Стена за столом для страницы «Новости» (news.html, css/news-table.css → .np-wall), Blender / Cycles (нужен bpy). Известковая (венецианская) штукатурка: микрозерно, мазки шпателя, разводы и пятна,
шёлковый блеск; травертиновый плинтус 12 см с фаской (виден спереди); мягкий боковой свет окна слева с естественным спадом; тени постамента, вазы, шара, книг и ветки с листьями (настоящая геометрия
из tools/news-assets/news_lib.py, сами предметы камере не видны — в CSS они отдельные тела). Кадр — ортогональный вид спереди: стена плоская, перспективу и наклон делает CSS-камера.

Единицы: 1 ед. = 10 см; 1 px плоскости сцены CSS = 0,5 мм = 0,005 ед. Ширина кадра NW_WS px сцены (3600), высота NW_HS (1700); NW_RS — пикселей рендера на px сцены (1,26 = экран DPR 2: 1 px сцены ≈ 0,63 px CSS).
Запуск (нужен bpy; для десктопа ≈ 10 мин на 4 ядрах):
  NW_RS=1.26 NW_SPP=64 python3 tools/news-assets/news_wall.py raw_L.png                                       # ПК, DPR 2 (4536×2142)
  NW_DX=-2.6 NW_WS=2200 NW_HS=1400 NW_RS=.9 NW_SPP=56 python3 tools/news-assets/news_wall.py raw_S.png          # телефон: вещи сдвинуты влево (--wg-dx: −520 px), узкая стена
  python3 tools/news-assets/news_post.py wall raw_L.png raw_S.png --hunits 8.5 --hunits-s 7                     # цвет (как у пола) + wall-l.webp, wall.webp, wall-m.webp
Переменные: NW_EXP (экспозиция), NW_KEY / NW_SUN / NW_SKY / NW_RIM (свет), NW_AZ / NW_EL (направление света), NW_KS / NW_KSY (размер окна), NW_STROKE_S (частота мазков), NW_BUMP (рельеф)."""
import bpy, math, os, sys
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import news_lib as NL
from news_lib import _f, U, L, DX, SH

OUT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else '/tmp/news_wall_raw.png'
WS, HS = _f('NW_WS', 3600.0), _f('NW_HS', 1700.0); RS = _f('NW_RS', 1.26); SPP = int(_f('NW_SPP', 64))
RW = int(round(WS * RS)); RH = int(round(HS * RS))


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; NL.build_lights(sc)
    wu, hu = WS / U, HS / U
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 6)); wl = bpy.context.object; wl.name = 'wall'; wl.scale = (80, 12, 1); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    wl.rotation_euler = (math.pi / 2, 0, 0); wl.data.materials.append(NL.mat_plaster())
    # плинтус: травертин, высота 12 см, выступает на 12 мм, фаска сверху (блик по верхней кромке), тёмная тень-щель над полом не нужна — контакт даёт AO
    sk = L['skirt']; SKH, SKT = sk['h'] / U, sk['d'] / U
    skm = NL.mat_travertine('nw_skirt', albedo=(.70, .60, .47), seed=5, box=True)
    skb = NL.box_obj('skirting', (80, SKT, SKH), (0, -SKT / 2, SKH / 2), 0, .03, 3, skm)
    # пол перед стеной: камере не виден, но отражает свет на низ стены и затеняет у плинтуса
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, -20, 0)); fl = bpy.context.object; fl.name = 'floor'; fl.scale = (80, 40, 1); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    fl.data.materials.append(NL.mat_travertine('nw_floor_trav', albedo=(.74, .64, .50), seed=2, box=False)); fl.visible_camera = False
    # предметы: тени и отражённый свет (сами для камеры невидимы)
    objs = [NL.build_plinth(NL.mat_travertine('nw_plinth', seed=4)), NL.build_vase(NL.mat_ceramic()), NL.build_ball(NL.mat_marble()), NL.build_ribbon(NL.mat_ribbon())] + NL.build_books() + NL.build_plant(NL.mat_leaf(), NL.mat_bark())
    NL.hide_from_camera(objs)
    NL.ortho_camera(sc, (0, 0, hu / 2), (0, 1, 0), wu); NL.render_settings(sc, RW, RH, SPP)
    if os.environ.get('NW_CROP'):
        x0, y0, x1, y1 = [float(v) for v in os.environ['NW_CROP'].split(',')]; r = sc.render; r.use_border = True; r.use_crop_to_border = True; r.border_min_x, r.border_max_x = x0, x1; r.border_min_y, r.border_max_y = 1 - y1, 1 - y0
    sc.render.filepath = OUT
    import time; t = time.time(); bpy.ops.render.render(write_still=True); print('готово: %s  %.0f с  %dx%d  %d spp' % (OUT, time.time() - t, RW, RH, SPP))


if __name__ == '__main__':
    main()
