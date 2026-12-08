#!/usr/bin/env python3
"""據點大廳素材：裁掉透明邊、縮到遊戲用大小，輸出 assets/lobby/*.webp。
用法：python3 tools/build_lobby.py <來源資料夾>（底下是 tree.png、portal.png … 與 grass/cobble/water 貼圖）"""
import sys, os, glob
import numpy as np
from PIL import Image
SRC = sys.argv[1]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'lobby'); os.makedirs(OUT, exist_ok=True)
TEX = {'grass': 512, 'cobble': 512, 'water': 512}
# 遊戲裡的顯示寬度約為這個數字的 2/3，留一點高解析度
SIZE = {'tree': 1400, 'guild': 720, 'stage': 720, 'arena': 760, 'stalls': 760, 'portal': 600, 'forge': 600, 'gate': 600, 'plaza': 900, 'cloud': 500}
for p in sorted(glob.glob(os.path.join(SRC, '*.png'))):
    k = os.path.basename(p)[:-4]
    if k.startswith(('ref', 'chk')): continue
    im = Image.open(p)
    if k in TEX:
        im = im.convert('RGB'); w, h = im.size; m = round(w * 0.01)
        im = im.crop((m, m, w - m, h - m)).resize((TEX[k], TEX[k]), Image.LANCZOS)
    else:
        a = np.array(im.convert('RGBA'))
        g = a[..., :3].astype(int)
        if (a[..., 3] > 250).mean() > 0.97:          # 沒有透明：去掉純綠背景
            key = (g[..., 1] > 180) & (g[..., 0] < 90) & (g[..., 2] < 90); a[key, 3] = 0
        a[a[..., 3] < 24] = 0
        ys, xs = np.where(a[..., 3] > 100)
        im = Image.fromarray(a).crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
        t = SIZE.get(k, 420); s = t / max(im.size)
        if s < 1: im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    im.save(os.path.join(OUT, k + '.webp'), 'WEBP', quality=88, method=4)
    print(k, im.size)
