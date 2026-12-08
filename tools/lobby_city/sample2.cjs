// 第二版樣本：統一影子、地面分層、貼花、串燈、聚集點、統一色調
const { chromium } = require('playwright');
(async () => {
  const [D] = process.argv.slice(2);
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await pg.goto('http://localhost:8080/'); await pg.waitForFunction(() => window.__app?.screens?.cur === 'home', null, { timeout: 30000 });
  const url = await pg.evaluate(async () => {
    const C = await import('/src/render/chibi.js');
    const ld = (k) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = '/assets/lobby_city/' + k + '.webp'; });
    const K = ['workshop', 'gacha', 'store', 'supply', 'pave', 'pave2', 'sidewalk', 'asphalt', 'lamp', 'bench', 'planter', 'vending', 'hydrant',
      'manhole', 'chalk', 'leaves', 'crack', 'puddle', 'tagdecal', 'cafe', 'bikes', 'crates', 'grate'], I = {};
    for (const k of K) I[k] = await ld(k);
    const ids = ['laoliu', 'xia', 'feijie', 'moumou', 'laijie', 'dongshi', 'genmu', 'shenshen', 'tingge', 'gouqi'];
    for (const id of ids) { try { await C.loadSet(id, '-'); } catch (e) {} }
    await new Promise((r) => setTimeout(r, 1500));
    const W = 1600, H = 900, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const pat = (im, s, ox = 0, oy = 0) => { const p = g.createPattern(im, 'repeat'); p.setTransform(new DOMMatrix([s / im.width, 0, 0, s / im.width, ox, oy])); return p; };
    // ── 地面 ──
    g.fillStyle = I.pave2 ? pat(I.pave2, 360) : (I.pave ? pat(I.pave, 320) : '#c9c0b2'); g.fillRect(0, 0, W, H);
    // 建築前的人行道帶＋緣石
    const SW = 430;
    g.fillStyle = I.sidewalk ? pat(I.sidewalk, 300) : '#cfcac0'; g.fillRect(0, 0, W, SW);
    g.fillStyle = '#e6e0d3'; g.fillRect(0, SW, W, 10); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, SW + 10, W, 5);
    // 道路
    g.fillStyle = I.asphalt ? pat(I.asphalt, 400) : '#444'; g.fillRect(0, 780, W, 120);
    g.fillStyle = '#e6e0d3'; g.fillRect(0, 768, W, 12); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 780, W, 6);
    g.strokeStyle = 'rgba(255,240,200,.7)'; g.lineWidth = 6; g.setLineDash([60, 40]); g.beginPath(); g.moveTo(0, 850); g.lineTo(W, 850); g.stroke(); g.setLineDash([]);
    // 廣場中央拼花圓（地面的視覺重心）
    g.save(); g.translate(800, 610); g.scale(1, 0.62);
    g.fillStyle = 'rgba(150,110,90,.22)'; g.beginPath(); g.arc(0, 0, 190, 0, 6.283); g.fill();
    g.strokeStyle = 'rgba(240,230,210,.55)'; g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 190, 0, 6.283); g.stroke(); g.beginPath(); g.arc(0, 0, 120, 0, 6.283); g.stroke(); g.restore();
    // 貼花：[圖, x, y, 寬]
    const decal = (k, x, y, w, a = 1, r = 0) => { const im = I[k]; if (!im) return; const h = w * im.height / im.width; g.save(); g.globalAlpha = a; g.translate(x, y); g.rotate(r); g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); };
    decal('manhole', 300, 840, 44);
    decal('grate', 560, 775, 50); decal('grate', 1250, 775, 50);
    decal('chalk', 470, 640, 150, 0.85); decal('puddle', 1080, 700, 80, 0.9); decal('crack', 1380, 520, 70, 1, 0.4); decal('crack', 180, 480, 60, 1, -0.3);
    decal('leaves', 690, 470, 70); decal('leaves', 1470, 640, 70, 1, 1.2); decal('leaves', 250, 720, 60, 1, 2);
    decal('tagdecal', 960, 560, 18, 1, 0.5); decal('tagdecal', 610, 735, 16, 1, -1); decal('tagdecal', 1320, 690, 16, 1, 2.1);
    // ── 物件 ──
    // 統一光源：左上方來的午後陽光 → 影子往右下
    const shadow = (im, x, y, w, h, str = 0.28) => {
      const o = document.createElement('canvas'); o.width = Math.ceil(w); o.height = Math.ceil(h); const c = o.getContext('2d');
      c.drawImage(im, 0, 0, w, h); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#1a1430'; c.fillRect(0, 0, w, h);
      g.save(); g.globalAlpha = str; g.translate(x, y); g.transform(1, 0, -0.75, 0.38, 0, 0); g.filter = 'blur(2px)'; g.drawImage(o, -w / 2, -h, w, h); g.restore();
      // 接地的深色（接觸陰影）
      g.save(); g.globalAlpha = 0.25; g.fillStyle = '#1a1430'; g.filter = 'blur(4px)'; g.beginPath(); g.ellipse(x, y - 2, w * 0.42, Math.min(14, h * 0.06) + 4, 0, 0, 6.283); g.fill(); g.restore();
    };
    // 建築：不同深度錯落，間距加大
    const S = [['workshop', 250, 360, 'w', 430], ['gacha', 720, 330, 'w', 370], ['store', 1170, 370, 'w', 400], ['supply', 1490, 395, 'w', 280],
      ['planter', 470, 395, 'h', 150], ['vending', 950, 375, 'h', 100], ['hydrant', 1340, 430, 'w', 34],
      ['lamp', 110, 470, 'h', 200], ['lamp', 1000, 470, 'h', 200],
      ['cafe', 600, 520, 'w', 135], ['cafe', 735, 555, 'w', 135],
      ['bikes', 1350, 515, 'w', 130], ['crates', 160, 620, 'w', 140], ['crates', 1480, 740, 'w', 125],
      ['bench', 940, 720, 'w', 95], ['bench', 420, 740, 'w', 95], ['planter', 1110, 760, 'h', 120], ['lamp', 300, 770, 'h', 200], ['lamp', 1300, 770, 'h', 200]];
    const L = S.map(([k, x, y, m, s]) => ({ k, x, y, m, s }));
    // 角色成群：咖啡座、腳踏車旁、中央
    const P = [[560, 560], [690, 600], [840, 590], [1260, 560], [1300, 600], [770, 660], [840, 680], [260, 690], [1150, 650], [960, 600]];
    ids.forEach((id, i) => L.push({ ch: id, x: P[i][0], y: P[i][1], flip: P[i][0] > 800 }));
    for (const o of L) if (!o.ch) { const im = I[o.k]; if (!im) { o.skip = 1; continue; } o.w = o.m === 'w' ? o.s : o.s * im.width / im.height; o.h = o.w * im.height / im.width; }
    // 先畫所有影子（影子在所有物件之下，不會蓋到別人身上）
    for (const o of L) { if (o.skip) continue; if (o.ch) continue; shadow(I[o.k], o.x, o.y, o.w, o.h); }
    for (const o of L) if (o.ch) { g.save(); g.globalAlpha = 0.28; g.fillStyle = '#1a1430'; g.filter = 'blur(2px)'; g.beginPath(); g.ellipse(o.x + 12, o.y + 2, 26, 8, -0.2, 0, 6.283); g.fill(); g.restore(); }
    // 串燈：用程式畫懸垂燈線
    const strings = [[[110, 470 - 190], [1000, 470 - 190]], [[300, 770 - 190], [1300, 770 - 190]]];
    const glow = [];
    const drawString = ([a, c]) => {
      const sag = 70, n = Math.round((c[0] - a[0]) / 55), pts = [];
      for (let i = 0; i <= n; i++) { const t = i / n; pts.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t + sag * 4 * t * (1 - t)]); }
      g.strokeStyle = 'rgba(40,35,45,.85)'; g.lineWidth = 2; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke();
      const cols = ['#ffd77a', '#ffb36b', '#fff0b0', '#ff9c8a', '#bfe8ff'];
      pts.slice(1, -1).forEach((p, i) => glow.push([p[0], p[1] + 8, cols[i % cols.length]]));
    };
    L.sort((a, b) => a.y - b.y);
    let strDone = [false, false];
    for (const o of L) {
      if (o.skip) continue;
      // 串燈掛在燈柱頂端，依深度插入
      strings.forEach((s, i) => { if (!strDone[i] && o.y > s[0][1] + 190) { strDone[i] = true; drawString(s); } });
      if (o.ch) { g.save(); g.translate(o.x, o.y); C.drawChar(g, o.ch, { t: 0, moving: false, atk: 0, aim: 0, flip: o.flip, set: '-' }); g.restore(); continue; }
      g.drawImage(I[o.k], o.x - o.w / 2, o.y - o.h, o.w, o.h);
    }
    strings.forEach((s, i) => { if (!strDone[i]) drawString(s); });
    for (const [x, y, c] of glow) {
      const rg = g.createRadialGradient(x, y, 0, x, y, 26); rg.addColorStop(0, c + 'aa'); rg.addColorStop(1, c + '00');
      g.fillStyle = rg; g.beginPath(); g.arc(x, y, 26, 0, 6.283); g.fill();
      g.fillStyle = '#3a3040'; g.fillRect(x - 2, y - 9, 4, 4);
      g.fillStyle = c; g.beginPath(); g.ellipse(x, y, 5, 6.5, 0, 0, 6.283); g.fill(); g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(x - 1.5, y - 2, 1.8, 0, 6.283); g.fill();
    }
    // ── 統一色調：午後暖光＋輕微暗角 ──
    g.save(); g.globalCompositeOperation = 'soft-light';
    const lg = g.createLinearGradient(0, 0, W, H); lg.addColorStop(0, 'rgba(255,200,120,.6)'); lg.addColorStop(1, 'rgba(255,170,130,.25)');
    g.fillStyle = lg; g.fillRect(0, 0, W, H); g.restore();
    g.save(); g.globalCompositeOperation = 'multiply';
    const vg = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.05); vg.addColorStop(0, 'rgba(255,255,255,1)'); vg.addColorStop(1, 'rgba(215,200,205,1)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H); g.restore();
    return cv.toDataURL('image/jpeg', 0.9);
  });
  require('fs').writeFileSync(D + '/sample2.jpg', Buffer.from(url.split(',')[1], 'base64')); await b.close();
})();
