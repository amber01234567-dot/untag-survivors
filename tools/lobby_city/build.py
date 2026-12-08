# 把生成的城市版大廳素材裁掉透明邊、縮到需要的大小，輸出成 assets/lobby_city/*.webp
# 用法：python3 tools/lobby_city/build.py <原始 png 資料夾>
import sys, os
from PIL import Image
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(__file__), '../../assets/lobby_city/')
TEX = {'pave', 'pave2', 'sidewalk', 'asphalt', 'grass', 'water'}
BIG = {'tree': 1000, 'rowA': 1400, 'rowB': 1400, 'arena': 1000, 'c_arena': 1000, 'guild': 900, 'c_guild': 900, 'command': 900, 'c_command': 900, 'stalls': 900, 'c_stalls': 900}
SMALL = {'manhole', 'chalk', 'leaves', 'crack', 'puddle', 'tagdecal', 'grate', 'trash', 'hedge', 'bench', 'hydrant'}
for f in sorted(os.listdir(SRC)):
    k, ext = os.path.splitext(f)
    if ext != '.png' or k.startswith(('ref', 'sheet')) or k in ('lights',): continue
    im = Image.open(os.path.join(SRC, f)).convert('RGBA')
    if k in TEX: im = im.convert('RGB').resize((512, 512), Image.LANCZOS)
    else:
        bb = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
        if bb: im = im.crop(bb)
        m = BIG.get(k, 160 if k.startswith(('pigeon', 'cat')) else 300 if k in SMALL else 760); s = min(1, m / max(im.size))
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    im.save(OUT + k + '.webp', quality=86)
    print(k, im.size)
