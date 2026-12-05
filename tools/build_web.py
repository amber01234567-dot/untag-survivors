#!/usr/bin/env python3
"""把遊戲網頁整理到 server/web/，交給 Cloudflare 當靜態檔案發佈（測試網址用）。用法：python3 tools/build_web.py"""
import os, shutil, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
subprocess.run([sys.executable, os.path.join(ROOT, 'tools/webp.py')], check=True)
OUT = os.path.join(ROOT, 'server', 'web')
shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT)
shutil.copy(os.path.join(ROOT, 'index.html'), OUT)
for d in ('css', 'src', 'vendor', 'assets'):
    shutil.copytree(os.path.join(ROOT, d), os.path.join(OUT, d), ignore=shutil.ignore_patterns('*.md', '.DS_Store'))
n = sum(len(f) for _, _, f in os.walk(OUT)); size = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(OUT) for f in fs)
big = [(os.path.getsize(os.path.join(dp, f)), f) for dp, _, fs in os.walk(OUT) for f in fs if os.path.getsize(os.path.join(dp, f)) > 20e6]
print(f'{n} 個檔案，{size / 1e6:.0f} MB', '超過 20MB 的檔案：' + str(big) if big else '')
