#!/usr/bin/env python3
"""把遊戲用的 PNG 圖轉成 WebP（體積約 1/4～1/5），轉完刪掉 PNG。重複執行只會處理新出現的 PNG。
用法：python3 tools/webp.py      （tools/build_play.py 會自動先跑一次）
範圍：assets/sprites、assets/fx、assets/enemies、assets/map/**。assets/ui 的圖示（icons、skills、nodes）也一併轉。
其他產圖工具（build_sprites / build_misc / build_map）照舊輸出 PNG，之後跑這支就會轉好。"""
import os, glob, sys
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
from multiprocessing import Pool
def conv(f):
    out = f[:-4] + '.webp'
    im = Image.open(f)
    if im.mode not in ('RGB', 'RGBA'): im = im.convert('RGBA')
    im.save(out + '.tmp', 'WEBP', quality=90, method=4)
    os.replace(out + '.tmp', out)                 # 先寫暫存檔再改名：中途被中斷也不會留下壞檔
    b, a = os.path.getsize(f), os.path.getsize(out); os.remove(f)
    return b, a
if __name__ == '__main__':
    fs = []
    for pat in ('assets/sprites/*.png', 'assets/fx/*.png', 'assets/enemies/*.png', 'assets/map/*/*.png', 'assets/ui/icons/*.png', 'assets/ui/skills/*.png', 'assets/ui/nodes/*.png'): fs += sorted(glob.glob(os.path.join(ROOT, pat)))
    if fs:
        with Pool(4) as pool: r = pool.map(conv, fs, chunksize=4)
        print(f'轉成 WebP：{len(r)} 張，{sum(x[0] for x in r) / 1e6:.1f}MB → {sum(x[1] for x in r) / 1e6:.1f}MB')
