// 據點大廳的地圖：大樹聚落。地面（草地、石板路、池塘、城牆）用貼圖即時畫，建築與擺設是獨立的圖，依 y 排前後。
// 座標單位與遊戲相同（角色約 70～90 高）。之後「大廳隨全服進度長大」會從四面城門往外接新街區。
const IMG = {};
const SRC = 'assets/lobby/';
export const LW = 4800, LH = 2700;
const WALL = 120;                       // 城牆中心線離地圖邊的距離
export const BOUND = { x0: WALL + 50, y0: WALL + 40, x1: LW - WALL - 50, y1: LH - WALL - 30 };

// 配置：三廣場（2026-12 定案 C）。北＝出擊廣場、西＝市集廣場、中＝大樹廣場、東＝公會綠地、南＝施工區（之後的功能）
// 設施：位置（底部中心）、顯示寬度、碰撞（寬度比例、深度 px）、互動。act＝screens.fromPlaza 的動作；ready＝功能已完成（否則顯示施工中）
export const FAC = [
  { id: 'command', name: '戰況指揮所', x: 1560, y: 560, w: 470, cw: 0.85, cd: 150, icon: '⚑' },
  { id: 'portal', name: '出擊傳送門', x: 2400, y: 590, w: 420, cw: 0.62, cd: 130, act: 'world', icon: '⚔' },
  { id: 'board', name: '組隊告示板', x: 3180, y: 560, w: 350, cw: 0.9, cd: 60, act: 'party', icon: '☰' },
  { id: 'rank', name: '排行榜塔', x: 3780, y: 600, w: 290, cw: 0.62, cd: 110, icon: '♛' },
  { id: 'forge', name: '工坊（角色・裝備）', x: 520, y: 1080, w: 420, cw: 0.85, cd: 130, act: 'loadout', icon: '⚒' },
  { id: 'gacha', name: '轉蛋屋', x: 1230, y: 1060, w: 340, cw: 0.8, cd: 120, act: 'gacha', icon: '◎' },
  { id: 'shop', name: '商店', x: 560, y: 1780, w: 350, cw: 0.85, cd: 120, act: 'shop', icon: '⚗' },
  { id: 'supply', name: '補給站', x: 1220, y: 1780, w: 380, cw: 0.85, cd: 120, icon: '▣' },
  { id: 'guild', name: '公會會館', x: 4080, y: 1290, w: 480, cw: 0.85, cd: 160, icon: '⛨' },
  { id: 'memorial', name: '紀念碑', x: 4080, y: 1760, w: 270, cw: 0.7, cd: 70, icon: '✦' },
  { id: 'post', name: '郵局（信箱）', x: 560, y: 2400, w: 360, cw: 0.85, cd: 120, icon: '✉' },
  { id: 'stage', name: '舞台', x: 1360, y: 2420, w: 480, cw: 0.85, cd: 150, icon: '♪' },
  { id: 'arena', name: '小遊戲競技場', x: 2060, y: 2430, w: 520, cw: 0.9, cd: 220, icon: '🎮', walk: true },
  { id: 'dock', name: '釣魚碼頭', x: 3420, y: 2370, w: 320, cw: 0, cd: 0, icon: '🐟', walk: true, flat: true },
  { id: 'stalls', name: '玩家攤位', x: 4150, y: 2410, w: 540, cw: 0.92, cd: 110, icon: '⛺' },
];
for (const f of FAC) f.ready = !!f.act;
// 中央大樹：甲板可以走，只有樹幹擋路；角色走到樹冠後面時樹變半透明
export const TREE = { id: 'tree', x: 2400, y: 1700, w: 840 };
const POND = { x: 3250, y: 2330, rx: 330, ry: 200 };
// 預留地：之後蓋新設施（全服進度、新功能）用，不放樹
export const LOTS = [{ x0: 260, y0: 240, x1: 1000, y1: 700 }, { x0: 4060, y0: 230, x1: 4640, y1: 800 }];
export const GATES = [{ x: 1960, y: WALL + 70, dir: 'n' }, { x: 2700, y: LH - WALL + 70, dir: 's' }, { x: WALL, y: 1450, dir: 'w' }, { x: LW - WALL, y: 1450, dir: 'e' }];
export const SPAWN = { x: 2400, y: 1880 };

function rr(p, x0, y0, x1, y1, r) { p.moveTo(x0 + r, y0); p.arcTo(x1, y0, x1, y1, r); p.arcTo(x1, y1, x0, y1, r); p.arcTo(x0, y1, x0, y0, r); p.arcTo(x0, y0, x1, y0, r); p.closePath(); }
// 廣場（填滿的石板地）
const SQUARES = [
  { kind: 'e', x: 2400, y: 1460, rx: 840, ry: 480 },         // 大樹廣場
  { kind: 'e', x: 880, y: 1450, rx: 660, ry: 480 },          // 市集廣場
  { kind: 'r', x0: 1180, y0: 520, x1: 3980, y1: 930, r: 210 }, // 出擊廣場
];
const SQ = (() => { const p = new Path2D(); for (const q of SQUARES) { if (q.kind === 'e') { p.moveTo(q.x + q.rx, q.y); p.ellipse(q.x, q.y, q.rx, q.ry, 0, 0, 6.283); } else rr(p, q.x0, q.y0, q.x1, q.y1, q.r); } return p; })();
// 道路（石板步道）
const ROAD = (() => {
  const p = new Path2D(), L = (...pts) => { p.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]); };
  L(1960, WALL, 1960, 560);                                     // 北門 → 出擊廣場
  L(1800, 900, 1960, 1060); L(3000, 900, 2840, 1060);          // 出擊廣場 ↔ 大樹廣場
  L(1250, 1120, 1260, 900, 1420, 760);                         // 市集 ↔ 出擊廣場
  L(1500, 1460, 1600, 1460);                                    // 市集 ↔ 大樹
  L(WALL, 1450, 260, 1450);                                     // 西門
  L(3220, 1460, 3560, 1440);                                    // 大樹 → 公會綠地
  p.moveTo(4080 + 520, 1450); p.ellipse(4080, 1450, 520, 400, 0, 0, 6.283);   // 公會綠地環形步道
  L(4600, 1450, LW - WALL, 1450);                               // 東門
  L(880, 1900, 880, 2060, 4150, 2060, 4150, 1850);              // 南側步道（施工區）
  L(2700, 1930, 2700, LH - WALL);                               // 南門
  for (const x of [560, 1360, 2060, 4150]) L(x, 2060, x, 2200);
  return p;
})();
const ROAD_W = 170;
const PLAZA = SQUARES[0];
// ───────── 圖片 ─────────
const LIST = ['tree', 'portal', 'gacha', 'shop', 'forge', 'board', 'rank', 'guild', 'post', 'stage', 'arena', 'memorial', 'stalls', 'dock', 'command', 'supply', 'c_command', 'c_supply', 'c_board', 'c_rank', 'c_guild', 'c_memorial', 'c_post', 'c_stage', 'c_arena', 'c_dock', 'c_stalls', 'gate', 'treeA', 'treeB', 'lamp', 'bench', 'flowers', 'bush', 'bunting', 'rock', 'fountain', 'cloud', 'plaza', 'grass', 'cobble', 'water'];
let loading = null;
export function loadLobby() {
  if (loading) return loading;
  loading = Promise.all(LIST.map((k) => new Promise((ok) => { const im = new Image(); im.onload = () => { IMG[k] = im; ok(); }; im.onerror = () => ok(); im.src = SRC + k + '.webp'; })));
  return loading;
}

// ───────── 擺設：固定亂數種子，每個人看到的一樣 ─────────
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
let DECOR = null, testCtx = null;
function onRoad(x, y, pad) {
  if (!testCtx) testCtx = document.createElement('canvas').getContext('2d');
  testCtx.lineWidth = ROAD_W + pad * 2;
  if (testCtx.isPointInStroke(ROAD, x, y)) return true;
  if (testCtx.isPointInPath(SQ, x, y)) return true;
  testCtx.lineWidth = pad * 2 + 2; return testCtx.isPointInStroke(SQ, x, y);
}
function nearThing(x, y, pad) {
  for (const f of FAC) if (Math.abs(x - f.x) < f.w * 0.55 + pad && y > f.y - f.w * 0.9 - pad && y < f.y + pad) return true;
  if (Math.abs(x - TREE.x) < TREE.w * 0.5 + pad && y > TREE.y - 700 && y < TREE.y + pad) return true;
  const dx = (x - POND.x) / (POND.rx + pad), dy = (y - POND.y) / (POND.ry + pad); if (dx * dx + dy * dy < 1) return true;
  for (const g of GATES) if (Math.abs(x - g.x) < 260 + pad && Math.abs(y - g.y) < 200 + pad) return true;
  for (const l of LOTS) if (x > l.x0 - pad && x < l.x1 + pad && y > l.y0 - pad && y < l.y1 + pad) return true;
  return false;
}
function decor() {
  if (DECOR) return DECOR;
  const R = rng(20261208), out = [];
  const put = (k, x, y, w, solid) => out.push({ k, x, y, w, solid });
  // 廣場邊緣的路燈、長椅、花台
  for (const q of SQUARES) {
    const n = q.kind === 'e' ? 16 : 20;
    for (let i = 0; i < n; i++) {
      let x, y;
      if (q.kind === 'e') { const ang = (i + 0.5) / n * Math.PI * 2; x = q.x + Math.cos(ang) * (q.rx + 60); y = q.y + Math.sin(ang) * (q.ry + 50); }
      else { const t = (i + 0.5) / n, per = 2 * (q.x1 - q.x0 + q.y1 - q.y0), d = t * per, w = q.x1 - q.x0, h = q.y1 - q.y0; if (d < w) { x = q.x0 + d; y = q.y0 - 50; } else if (d < w + h) { x = q.x1 + 60; y = q.y0 + d - w; } else if (d < 2 * w + h) { x = q.x1 - (d - w - h); y = q.y1 + 60; } else { x = q.x0 - 60; y = q.y1 - (d - 2 * w - h); } }
      if (nearThing(x, y, 30) || onRoad(x, y, 10)) continue;
      const k = i % 4 === 1 ? 'bench' : i % 4 === 3 ? 'flowers' : 'lamp';
      put(k, x, y, k === 'bench' ? 120 : k === 'flowers' ? 130 : 64, true);
    }
  }
  put('fountain', 880, 1470, 250, true);
  // 樹、灌木、石頭、旗串：撒在草地上，避開路與建築
  const kinds = [['treeA', 230, 0.36, true], ['treeB', 230, 0.18, true], ['bush', 100, 0.24, true], ['rock', 110, 0.08, true], ['bunting', 220, 0.06, false], ['flowers', 120, 0.08, true]];
  let tries = 0;
  while (out.length < 170 && tries++ < 9000) {
    const x = WALL + 60 + R() * (LW - WALL * 2 - 120), y = WALL + 90 + R() * (LH - WALL * 2 - 100);
    let r = R(), k = kinds[0]; for (const c of kinds) { if (r < c[2]) { k = c; break; } r -= c[2]; }
    const pad = k[0].startsWith('tree') ? 70 : 40;
    if (onRoad(x, y, pad) || nearThing(x, y, pad)) continue;
    if (out.some((o) => Math.abs(o.x - x) < (o.w + k[1]) * 0.42 && Math.abs(o.y - y) < 90)) continue;
    put(k[0], x, y, k[1] * (0.85 + R() * 0.3), k[3]);
  }
  DECOR = out;
  return out;
}

// ───────── 碰撞 ─────────
export function blocked(x, y) {
  if (x < BOUND.x0 || x > BOUND.x1 || y < BOUND.y0 || y > BOUND.y1) return true;
  for (const f of FAC) { if (!f.cd) continue; const hw = f.w * f.cw / 2; if (Math.abs(x - f.x) < hw && y < f.y + 6 && y > f.y - f.cd) return !f.walk; }
  { const dx = (x - TREE.x) / 100, dy = (y - (TREE.y - 290)) / 60; if (dx * dx + dy * dy < 1) return true; }
  { const dx = (x - POND.x) / (POND.rx - 20), dy = (y - POND.y) / (POND.ry - 20); if (dx * dx + dy * dy < 1 && !(x > 3330 && Math.abs(y - 2340) < 45)) return true; }
  for (const o of decor()) { if (!o.solid) continue; const r = o.k.startsWith('tree') ? 34 : o.k === 'lamp' ? 14 : o.w * 0.32; if (Math.abs(x - o.x) < r && Math.abs(y - (o.y - 8)) < Math.max(12, r * 0.4)) return true; }
  return false;
}
export function nearFacility(x, y) {
  let best = null, bd = 1e9;
  for (const f of FAC) { const d = Math.hypot(x - f.x, (y - f.y) * 1.4); const r = f.walk ? f.w * 0.55 : f.w * 0.5 + 70; if (d < r && d < bd) { bd = d; best = f; } }
  return best;
}

// ───────── 繪製 ─────────
const pat = {};
function pattern(g, k, size) {
  const im = IMG[k]; if (!im) return null;
  if (!pat[k]) { pat[k] = g.createPattern(im, 'repeat'); const s = size / im.width; pat[k].setTransform(new DOMMatrix([s, 0, 0, s, 0, 0])); }
  return pat[k];
}
export function drawGround(g, vx, vy, vw, vh, t) {
  // 城牆外：雲霧（尚未開拓的地方）
  g.fillStyle = '#eef3f8'; g.fillRect(vx - 2, vy - 2, vw + 4, vh + 4);
  g.fillStyle = pattern(g, 'grass', 380) || '#8fcf6a'; g.fillRect(Math.max(vx, 0), Math.max(vy, 0), Math.min(vw, LW), Math.min(vh, LH));
  // 池塘
  g.save(); g.beginPath(); g.ellipse(POND.x, POND.y, POND.rx + 26, POND.ry + 22, 0, 0, 6.283); g.fillStyle = '#9b8f7c'; g.fill();
  g.beginPath(); g.ellipse(POND.x, POND.y, POND.rx, POND.ry, 0, 0, 6.283); g.fillStyle = pattern(g, 'water', 360) || '#5cc6d8'; g.fill();
  g.globalAlpha = 0.25; g.strokeStyle = '#fff'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { const k = ((t * 0.25 + i / 3) % 1); g.beginPath(); g.ellipse(POND.x - 60 + i * 50, POND.y + 20 - i * 30, 30 + k * 60, 12 + k * 24, 0, 0, 6.283); g.globalAlpha = 0.3 * (1 - k); g.stroke(); }
  g.restore();
  // 道路：深色路緣＋石板
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = 'rgba(120,96,70,.55)'; g.lineWidth = ROAD_W + 16; g.stroke(ROAD);
  g.lineWidth = 18; g.stroke(SQ);
  const cob = pattern(g, 'cobble', 190) || '#e8d6b4';
  g.strokeStyle = cob; g.lineWidth = ROAD_W; g.stroke(ROAD);
  g.fillStyle = cob; g.fill(SQ);
  if (IMG.plaza) { g.globalAlpha = 0.85; for (const [x, y, w] of [[2400, 1960 - 120, 420], [2400, 780, 520], [880, 1470, 560]]) g.drawImage(IMG.plaza, x - w / 2, y - w * 0.31, w, w * 0.62); g.globalAlpha = 1; }
  // 預留地：修剪過的草地＋木樁圍線
  for (const l of LOTS) { g.fillStyle = 'rgba(214,196,140,.35)'; g.beginPath(); g.roundRect(l.x0, l.y0, l.x1 - l.x0, l.y1 - l.y0, 30); g.fill(); g.strokeStyle = 'rgba(140,104,60,.7)'; g.lineWidth = 6; g.setLineDash([26, 18]); g.stroke(); g.setLineDash([]); }
  // 城牆
  g.strokeStyle = '#a99d8a'; g.lineWidth = 70; g.strokeRect(WALL, WALL, LW - WALL * 2, LH - WALL * 2);
  g.strokeStyle = '#d8d0c0'; g.lineWidth = 50; g.strokeRect(WALL, WALL - 10, LW - WALL * 2, LH - WALL * 2);
  g.strokeStyle = 'rgba(120,108,92,.5)'; g.lineWidth = 2; g.setLineDash([46, 6]); g.strokeRect(WALL - 18, WALL - 28, LW - WALL * 2 + 36, LH - WALL * 2 + 36); g.setLineDash([]);
  // 城牆外的雲霧
  if (IMG.cloud) {
    const R = rng(77);
    for (let i = 0; i < 70; i++) {
      const side = i % 4, u = R(); let x, y;
      if (side === 0) { x = u * LW; y = -40 + R() * 60; } else if (side === 1) { x = u * LW; y = LH - 10 + R() * 60; } else if (side === 2) { x = -60 + R() * 70; y = u * LH; } else { x = LW - 10 + R() * 70; y = u * LH; }
      const w = 260 + R() * 220, dx = Math.sin(t * 0.15 + i) * 12;
      if (x + w < vx || x - w > vx + vw || y + w < vy || y - w > vy + vh) continue;
      g.drawImage(IMG.cloud, x - w / 2 + dx, y - w * 0.35, w, w * 0.7);
    }
  }
}
// 立體物件：回傳排序用的清單（y 由小到大畫），玩家也放進同一個清單
export function sprites() {
  const L = [];
  for (const o of decor()) L.push({ k: o.k, x: o.x, y: o.y, w: o.w });
  for (const f of FAC) L.push({ k: f.ready ? f.id : 'c_' + f.id, x: f.x, y: f.y, w: f.w, fac: f, flat: f.flat });
  L.push({ k: 'tree', x: TREE.x, y: TREE.y - 260, ox: 0, oy: 260, w: TREE.w, big: true });
  for (const g of GATES) L.push({ k: 'gate', x: g.x, y: g.y, w: g.dir === 'n' || g.dir === 's' ? 420 : 300, gate: g });
  return L;
}
export function drawSprite(g, s, me) {
  const im = IMG[s.k]; if (!im) return;
  const w = s.w, h = w * im.height / im.width, by = s.y + (s.oy || 0);
  let a = 1;
  // 玩家被高大物件擋住時，物件變半透明
  if (me && h > 160 && me.y < by - 10 && me.y > by - h * 0.9 && Math.abs(me.x - s.x) < w * 0.42) a = 0.5;
  if (a < 1) g.globalAlpha = a;
  if (s.gate && s.gate.dir !== 'n' && s.gate.dir !== 's') { g.save(); g.translate(s.x, by); g.rotate(s.gate.dir === 'w' ? Math.PI / 2 : -Math.PI / 2); g.drawImage(im, -w / 2, -h * 0.6, w, h); g.restore(); }
  else g.drawImage(im, s.x - w / 2, by - h * 0.97, w, h);
  if (a < 1) g.globalAlpha = 1;
}
export function drawFlat(g, L) { for (const s of L) if (s.flat) drawSprite(g, s); }

// 小地圖（右上角）：設施與自己的位置
export function drawMini(g, x, y, w, me, peers) {
  const h = w * LH / LW, s = w / LW;
  g.save(); g.globalAlpha = 0.92; g.fillStyle = '#6fae55'; g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 2; g.beginPath(); g.roundRect(x, y, w, h, 8); g.fill(); g.stroke();
  g.translate(x, y); g.scale(s, s);
  g.strokeStyle = '#efe2c6'; g.lineWidth = ROAD_W * 1.2; g.lineCap = 'round'; g.stroke(ROAD);
  g.fillStyle = '#efe2c6'; g.fill(SQ);
  g.beginPath(); g.ellipse(POND.x, POND.y, POND.rx, POND.ry, 0, 0, 6.283); g.fillStyle = '#5cc6d8'; g.fill();
  g.beginPath(); g.arc(TREE.x, TREE.y - 330, 230, 0, 6.283); g.fillStyle = '#3f8a3a'; g.fill();
  g.font = '900 150px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const f of FAC) { g.fillStyle = 'rgba(255,255,255,.92)'; g.beginPath(); g.arc(f.x, f.y - 90, 110, 0, 6.283); g.fill(); g.fillStyle = '#28303f'; g.fillText(f.icon, f.x, f.y - 84); }
  g.fillStyle = '#ffd76b'; for (const p of peers) { g.beginPath(); g.arc(p.x, p.y, 45, 0, 6.283); g.fill(); }
  g.fillStyle = '#2de2e6'; g.strokeStyle = '#063'; g.lineWidth = 20; g.beginPath(); g.arc(me.x, me.y, 80, 0, 6.283); g.fill(); g.stroke();
  g.restore();
}
