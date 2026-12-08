// 據點大廳的地圖：城市祕密據點（系統看不見的街區）。比例跟角色一致：1 公尺 ≈ 50 px，角色約 80 px。
// 地面（人行道、廣場磚、巷道、草地、運河）用貼圖即時畫；建築與擺設是獨立的圖，依 y 排前後。
// 所有立體物件由程式加上同方向的影子（光從左上來），最後整個畫面套同一層午後暖光，讓素材看起來在同一個場景裡。
// 之後「大廳隨全服進度長大」會從四面的入口往外接新街區。
const IMG = {};
const SRC = 'assets/lobby_city/';
export const LW = 4800, LH = 2700;
const WALL = 120;                       // 據點邊界離地圖邊的距離
export const BOUND = { x0: WALL + 50, y0: WALL + 40, x1: LW - WALL - 50, y1: LH - WALL - 30 };

// 配置：三廣場（2026-12 定案 C）。北＝出擊廣場、西＝市集廣場、中＝大樹廣場、東＝公會綠地、南＝施工區（之後的功能）
// 設施：位置（底部中心）、顯示寬度、碰撞（寬度比例、深度 px）、互動。img＝完成時的圖；act＝screens.fromPlaza 的動作；ready＝功能已完成（否則顯示施工中）
export const FAC = [
  { id: 'wbgate', name: '世界王戰場入口', x: 630, y: 660, w: 400, cw: 0.85, cd: 120, act: 'wboss', icon: '☠' },
  { id: 'command', name: '戰況指揮所', x: 1560, y: 560, w: 480, cw: 0.85, cd: 170, act: 'command', icon: '⚑' },
  { id: 'portal', name: '出擊傳送門', x: 2400, y: 590, w: 380, cw: 0.8, cd: 140, act: 'world', icon: '⚔' },
  { id: 'board', name: '組隊告示板', x: 3180, y: 560, w: 290, cw: 0.9, cd: 50, act: 'party', icon: '☰' },
  { id: 'rank', name: '排行榜塔', x: 3780, y: 600, w: 190, cw: 0.55, cd: 50, act: 'rank', icon: '♛' },
  { id: 'forge', img: 'workshop', name: '工坊（角色・裝備）', x: 520, y: 1080, w: 430, cw: 0.9, cd: 140, act: 'loadout', icon: '⚒' },
  { id: 'gacha', name: '轉蛋屋', x: 1230, y: 1060, w: 370, cw: 0.9, cd: 120, act: 'gacha', icon: '◎' },
  { id: 'shop', img: 'store', name: '商店', x: 560, y: 1780, w: 400, cw: 0.9, cd: 130, act: 'shop', icon: '⚗' },
  { id: 'supply', name: '補給站', x: 1220, y: 1780, w: 300, cw: 0.85, cd: 110, icon: '▣' },
  { id: 'guild', name: '公會會館', x: 4080, y: 1290, w: 520, cw: 0.88, cd: 180, icon: '⛨' },
  { id: 'memorial', name: '紀念碑', x: 4080, y: 1760, w: 200, cw: 0.7, cd: 70, act: 'memorial', icon: '✦' },
  { id: 'post', name: '郵局（信箱）', x: 560, y: 2400, w: 360, cw: 0.9, cd: 110, icon: '✉' },
  { id: 'stage', name: '舞台', x: 1360, y: 2420, w: 420, cw: 0.9, cd: 150, icon: '♪' },
  { id: 'arena', name: '小遊戲競技場', x: 2060, y: 2550, w: 520, cw: 0, cd: 0, icon: '🎮', walk: true, flat: true },
  { id: 'dock', name: '釣魚碼頭', x: 3420, y: 2560, w: 170, cw: 0, cd: 0, icon: '🐟', walk: true, flat: true },
  { id: 'stalls', name: '玩家攤位', x: 4150, y: 2410, w: 480, cw: 0.92, cd: 80, icon: '⛺' },
];
for (const f of FAC) f.ready = !!f.act;
// 中央大樹：樹下的圓形花台擋路；角色走到樹冠後面時樹變半透明
export const TREE = { id: 'tree', x: 2400, y: 1700, w: 640 };
const CANAL = { x0: 2900, y0: 2290, x1: 3960, y1: LH - WALL + 10 };
// 預留地：之後蓋新設施（全服進度、新功能）用，圍起來的空地
export const LOTS = [{ x0: 4060, y0: 300, x1: 4640, y1: 800 }];      // 西北角那塊已蓋世界王戰場入口
export const GATES = [{ x: 1960, y: WALL + 70, dir: 'n' }, { x: 2700, y: LH - WALL + 40, dir: 's' }, { x: WALL + 30, y: 1450, dir: 'w' }, { x: LW - WALL - 30, y: 1450, dir: 'e' }];
export const SPAWN = { x: 2400, y: 1830 };

function rr(p, x0, y0, x1, y1, r) { p.moveTo(x0 + r, y0); p.arcTo(x1, y0, x1, y1, r); p.arcTo(x1, y1, x0, y1, r); p.arcTo(x0, y1, x0, y0, r); p.arcTo(x0, y0, x1, y0, r); p.closePath(); }
// 廣場（暖色地磚）
const SQUARES = [
  { kind: 'e', x: 2400, y: 1460, rx: 840, ry: 480 },         // 大樹廣場
  { kind: 'e', x: 880, y: 1450, rx: 660, ry: 480 },          // 市集廣場
  { kind: 'r', x0: 1180, y0: 600, x1: 3980, y1: 930, r: 160 }, // 出擊廣場
];
const SQ = (() => { const p = new Path2D(); for (const q of SQUARES) { if (q.kind === 'e') { p.moveTo(q.x + q.rx, q.y); p.ellipse(q.x, q.y, q.rx, q.ry, 0, 0, 6.283); } else rr(p, q.x0, q.y0, q.x1, q.y1, q.r); } return p; })();
// 公會綠地（草地）
const LAWN = (() => { const p = new Path2D(); p.ellipse(4080, 1500, 560, 420, 0, 0, 6.283); return p; })();
// 巷道（柏油）
const ROAD = (() => {
  const p = new Path2D(), L = (...pts) => { p.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]); };
  L(1960, WALL + 40, 1960, 620);                                     // 北入口 → 出擊廣場
  L(1800, 900, 1960, 1060); L(3000, 900, 2840, 1060);          // 出擊廣場 ↔ 大樹廣場
  L(1250, 1120, 1260, 900, 1420, 780);                         // 市集 ↔ 出擊廣場
  L(1500, 1460, 1600, 1460);                                    // 市集 ↔ 大樹
  L(WALL - 60, 1450, 260, 1450);                                     // 西入口
  L(3220, 1460, 3540, 1460);                                    // 大樹 → 公會綠地
  L(4620, 1460, LW - WALL + 60, 1460);                               // 東入口
  L(880, 1910, 880, 2080, 4150, 2080, 4150, 1820);              // 南側巷道（施工區）
  L(2700, 1930, 2700, LH - WALL + 60);                               // 南入口
  for (const x of [560, 1360, 4150]) L(x, 2080, x, 2200);
  return p;
})();
const ROAD_W = 170;
// 公會綠地的環形步道（人行道磚，畫在草地上）
const PATH = (() => { const p = new Path2D(); p.ellipse(4080, 1500, 430, 300, 0, 0, 6.283); return p; })();

// ───────── 圖片 ─────────
const LIST = ['tree', 'portal', 'gacha', 'store', 'workshop', 'board', 'rank', 'guild', 'post', 'stage', 'arena', 'memorial', 'stalls', 'dock', 'command', 'supply',
  'c_command', 'c_supply', 'c_rank', 'c_guild', 'c_memorial', 'c_post', 'c_stage', 'c_arena', 'c_dock', 'c_stalls',
  'gate', 'rowA', 'rowB', 'containers', 'fence', 'streettree', 'planter', 'hedge', 'lamp', 'bench', 'trash', 'vending', 'bikes', 'cafe', 'crates', 'busstop', 'mural', 'hydrant',
  'manhole', 'chalk', 'leaves', 'crack', 'puddle', 'tagdecal', 'grate', 'pave2', 'sidewalk', 'asphalt', 'grass', 'water'];
let loading = null;
export function loadLobby() {
  if (loading) return loading;
  const one = (k, src) => new Promise((ok) => { const im = new Image(); im.onload = () => { IMG[k] = im; ok(); }; im.onerror = () => ok(); im.src = src; });
  loading = Promise.all([...LIST.map((k) => one(k, SRC + k + '.webp')), one('cloud', 'assets/lobby/cloud.webp')]);
  return loading;
}

// ───────── 擺設：固定亂數種子，每個人看到的一樣 ─────────
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
let DECOR = null, DECALS = null, LIGHTS = null, testCtx = null;
function tc() { if (!testCtx) testCtx = document.createElement('canvas').getContext('2d'); return testCtx; }
function onRoad(x, y, pad) {
  const c = tc(); c.lineWidth = ROAD_W + pad * 2;
  if (c.isPointInStroke(ROAD, x, y)) return true;
  if (c.isPointInPath(SQ, x, y)) return true;
  c.lineWidth = pad * 2 + 2; return c.isPointInStroke(SQ, x, y);
}
function inCanal(x, y, pad = 0) { return x > CANAL.x0 - pad && x < CANAL.x1 + pad && y > CANAL.y0 - pad && y < CANAL.y1 + pad; }
function nearThing(x, y, pad) {
  for (const f of FAC) { const h = f.flat ? 320 : f.w * 0.9; if (Math.abs(x - f.x) < f.w * 0.55 + pad && y > f.y - h - pad && y < f.y + pad + 40) return true; }
  if (Math.abs(x - TREE.x) < TREE.w * 0.5 + pad && y > TREE.y - 600 && y < TREE.y + pad) return true;
  if (inCanal(x, y, pad)) return true;
  for (const g of GATES) if (Math.abs(x - g.x) < 260 + pad && Math.abs(y - g.y) < 220 + pad) return true;
  for (const l of LOTS) if (x > l.x0 - pad && x < l.x1 + pad && y > l.y0 - pad && y < l.y1 + pad) return true;
  return false;
}
function decor() {
  if (DECOR) return DECOR;
  const R = rng(20261208), out = [], lamps = [];
  const put = (k, x, y, w, solid) => out.push({ k, x, y, w, solid });
  const free = (x, y, w) => !out.some((o) => Math.abs(o.x - x) < (o.w + w) * 0.45 && Math.abs(o.y - y) < 80);
  // 據點邊界：北邊是一排老公寓與倉庫的背面，東西兩側疊貨櫃，南邊是鐵網圍籬
  [380, 1300, 2620, 3620, 4620].forEach((x, i) => put(i % 2 ? 'rowB' : 'rowA', x, WALL + 30, 1000));
  for (let y = WALL + 260; y < LH - WALL; y += 200) for (const x of [WALL - 30, LW - WALL + 30]) { if (Math.abs(y - 1450) < 260) continue; put('containers', x, y, 330, false); }
  for (let x = WALL + 160; x < LW - WALL; x += 300) { if (Math.abs(x - 2700) < 300) continue; put('fence', x, LH - WALL + 40, 310, false); }
  // 廣場邊緣：路燈（串燈掛在相鄰路燈之間）、長椅、花台、垃圾桶
  for (const q of SQUARES) {
    const n = q.kind === 'e' ? 14 : 18, ring = [];
    for (let i = 0; i < n; i++) {
      let x, y;
      if (q.kind === 'e') { const ang = (i + 0.5) / n * Math.PI * 2; x = q.x + Math.cos(ang) * (q.rx + 40); y = q.y + Math.sin(ang) * (q.ry + 40); }
      else { const t = (i + 0.5) / n, w = q.x1 - q.x0, h = q.y1 - q.y0, per = 2 * (w + h), d = t * per; if (d < w) { x = q.x0 + d; y = q.y0 - 30; } else if (d < w + h) { x = q.x1 + 40; y = q.y0 + d - w; } else if (d < 2 * w + h) { x = q.x1 - (d - w - h); y = q.y1 + 40; } else { x = q.x0 - 40; y = q.y1 - (d - 2 * w - h); } }
      if (nearThing(x, y, 20) || onRoad(x, y, 6) || !free(x, y, 120)) { ring.push(null); continue; }
      const k = i % 3 === 0 ? 'lamp' : i % 3 === 1 ? 'bench' : (i % 2 ? 'hedge' : 'trash');
      put(k, x, y, { lamp: 56, bench: 95, hedge: 150, trash: 60 }[k], true);
      ring.push(k === 'lamp' ? { x, y } : null);
    }
    lamps.push(ring.filter(Boolean));
  }
  // 聚集點：噴水池、露天咖啡座、腳踏車架、盆栽木箱、公車亭、壁畫
  put('hydrant', 880, 1480, 160, true);
  for (const [x, y] of [[700, 1300], [820, 1330], [1080, 1580], [2000, 1250], [2110, 1290], [2760, 1620], [2880, 1580]]) put('cafe', x, y, 130, true);
  for (const [x, y] of [[1420, 1250], [3060, 1190], [3200, 2230], [1850, 1980]]) put('bikes', x, y, 130, true);
  for (const [x, y] of [[300, 1250], [1460, 1720], [3660, 1080], [4560, 1980], [3120, 1990], [250, 2050]]) put('crates', x, y, 130, true);
  for (const [x, y] of [[1700, 2010], [3600, 2010]]) put('busstop', x, y, 220, true);
  put('mural', 4460, 980, 300, true); put('mural', 300, 1960, 300, true);
  for (const [x, y] of [[1050, 1160], [1440, 1100], [3420, 1120], [3560, 1840], [2040, 2010], [730, 1890]]) put('vending', x, y, 48, true);
  // 行道樹與花台：撒在人行道上，避開巷道、廣場、建築
  const kinds = [['streettree', 140, 0.5], ['planter', 90, 0.25], ['hedge', 150, 0.15], ['trash', 60, 0.1]];
  let tries = 0, trees = 0;
  while (trees < 70 && tries++ < 9000) {
    const x = WALL + 100 + R() * (LW - WALL * 2 - 200), y = WALL + 420 + R() * (LH - WALL * 2 - 480);
    let r = R(), k = kinds[0]; for (const c of kinds) { if (r < c[2]) { k = c; break; } r -= c[2]; }
    const pad = k[0] === 'streettree' ? 60 : 30;
    if (onRoad(x, y, pad) || nearThing(x, y, pad) || !free(x, y, k[1])) continue;
    if (tc().isPointInPath(LAWN, x, y) && R() < 0.75) continue;      // 綠地留大片草皮
    put(k[0], x, y, k[1] * (0.9 + R() * 0.2), true); trees++;
  }
  // 串燈：同一個廣場上相鄰的路燈之間
  LIGHTS = [];
  for (const ring of lamps) for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; if (a !== b && Math.hypot(a.x - b.x, a.y - b.y) < 900) LIGHTS.push([a, b]); }
  DECOR = out;
  return out;
}
// 地面貼花（人孔蓋、粉筆畫、落葉、裂縫、水窪、撕掉的標籤）
function decals() {
  if (DECALS) return DECALS;
  const R = rng(1208), out = [];
  const add = (k, n, w, where) => { let t = 0; while (n > 0 && t++ < 3000) { const x = WALL + 80 + R() * (LW - WALL * 2 - 160), y = WALL + 400 + R() * (LH - WALL * 2 - 440); if (nearThing(x, y, 10) || !where(x, y) || out.some((o) => Math.hypot(o.x - x, o.y - y) < 140)) continue; out.push({ k, x, y, w: w * (0.85 + R() * 0.3), r: R() * 6.28, a: k === 'chalk' ? 0.8 : 1 }); n--; } };
  const any = () => true, plaza = (x, y) => tc().isPointInPath(SQ, x, y), road = (x, y) => { const c = tc(); c.lineWidth = ROAD_W - 40; return c.isPointInStroke(ROAD, x, y); };
  add('manhole', 10, 44, road); add('chalk', 5, 160, plaza); add('leaves', 30, 70, any); add('crack', 22, 70, any); add('tagdecal', 40, 18, any);
  for (const o of out) if (o.k === 'chalk' || o.k === 'manhole') o.r = 0;
  DECALS = out;
  return out;
}

// ───────── 碰撞 ─────────
export function blocked(x, y) {
  if (x < BOUND.x0 || x > BOUND.x1 || y < BOUND.y0 || y > BOUND.y1) return true;
  for (const f of FAC) { if (!f.cd) continue; const hw = f.w * f.cw / 2; if (Math.abs(x - f.x) < hw && y < f.y + 6 && y > f.y - f.cd) return !f.walk; }
  { const dx = (x - TREE.x) / 210, dy = (y - (TREE.y - 70)) / 80; if (dx * dx + dy * dy < 1) return true; }
  if (inCanal(x, y, -10)) { const d = FAC.find((f) => f.id === 'dock'); if (!(Math.abs(x - d.x) < 60 && y < d.y - 20)) return true; }
  for (const o of decor()) {
    if (!o.solid) continue;
    const r = o.k === 'streettree' || o.k === 'planter' ? 22 : o.k === 'lamp' || o.k === 'vending' ? 16 : o.w * 0.4;
    if (Math.abs(x - o.x) < r && Math.abs(y - (o.y - 10)) < Math.max(12, Math.min(40, r * 0.35))) return true;
  }
  return false;
}
export function nearFacility(x, y) {
  let best = null, bd = 1e9;
  for (const f of FAC) { const cy = f.flat ? f.y - 150 : f.y; const d = Math.hypot(x - f.x, (y - cy) * 1.4); const r = f.walk ? f.w * 0.55 : f.w * 0.5 + 70; if (d < r && d < bd) { bd = d; best = f; } }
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
  // 據點外：還沒開拓、系統的霧
  g.fillStyle = '#e8ecf1'; g.fillRect(vx - 2, vy - 2, vw + 4, vh + 4);
  const X0 = WALL - 60, Y0 = WALL - 60, X1 = LW - WALL + 60, Y1 = LH - WALL + 60;
  // 人行道（底層）
  g.fillStyle = pattern(g, 'sidewalk', 300) || '#cfcac0'; g.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
  // 草地與環形步道
  g.fillStyle = 'rgba(120,110,90,.5)'; g.save(); g.translate(0, 6); g.fill(LAWN); g.restore();
  g.fillStyle = pattern(g, 'grass', 340) || '#7cb35a'; g.fill(LAWN);
  g.lineWidth = 70; g.strokeStyle = pattern(g, 'sidewalk', 300) || '#cfcac0'; g.stroke(PATH); g.lineWidth = 4; g.strokeStyle = 'rgba(90,80,60,.25)'; g.save(); g.translate(0, 36); g.stroke(PATH); g.restore();
  // 預留地：圍起來的碎石空地
  for (const l of LOTS) { g.fillStyle = 'rgba(160,140,110,.35)'; g.beginPath(); g.roundRect(l.x0, l.y0, l.x1 - l.x0, l.y1 - l.y0, 16); g.fill(); g.strokeStyle = 'rgba(230,170,40,.85)'; g.lineWidth = 8; g.setLineDash([34, 22]); g.stroke(); g.setLineDash([]); }
  // 運河：石砌河岸＋水面
  { const c = CANAL; g.fillStyle = '#8e877b'; g.fillRect(c.x0 - 22, c.y0 - 22, c.x1 - c.x0 + 44, c.y1 - c.y0 + 30); g.fillStyle = '#d9d3c6'; g.fillRect(c.x0 - 22, c.y0 - 22, c.x1 - c.x0 + 44, 12);
    g.fillStyle = pattern(g, 'water', 300) || '#3f8fa0'; g.fillRect(c.x0, c.y0, c.x1 - c.x0, c.y1 - c.y0);
    g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(c.x0, c.y0, c.x1 - c.x0, 18);
    g.save(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; for (let i = 0; i < 6; i++) { const k = (t * 0.2 + i / 6) % 1, x = c.x0 + 120 + i * 160, y = c.y0 + 80 + (i % 3) * 60; g.globalAlpha = 0.5 * (1 - k); g.beginPath(); g.ellipse(x, y, 20 + k * 50, 6 + k * 14, 0, 0, 6.283); g.stroke(); } g.restore(); }
  // 巷道：緣石＋柏油
  g.lineCap = 'butt'; g.lineJoin = 'round';
  g.strokeStyle = '#e4ddcf'; g.lineWidth = ROAD_W + 22; g.stroke(ROAD);
  g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = ROAD_W + 6; g.stroke(ROAD);
  g.strokeStyle = pattern(g, 'asphalt', 360) || '#555'; g.lineWidth = ROAD_W; g.stroke(ROAD);
  // 廣場：緣石＋暖色地磚＋中央拼花圓
  g.strokeStyle = '#e4ddcf'; g.lineWidth = 22; g.stroke(SQ);
  g.fillStyle = pattern(g, 'pave2', 340) || '#c9b9a2'; g.fill(SQ);
  g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = 4; g.stroke(SQ);
  for (const [x, y, r] of [[2400, 1380, 260], [880, 1480, 230], [2400, 790, 200]]) {
    g.save(); g.translate(x, y); g.scale(1, 0.62);
    g.fillStyle = 'rgba(150,110,90,.2)'; g.beginPath(); g.arc(0, 0, r, 0, 6.283); g.fill();
    g.strokeStyle = 'rgba(245,235,215,.6)'; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, r, 0, 6.283); g.stroke(); g.beginPath(); g.arc(0, 0, r * 0.64, 0, 6.283); g.stroke(); g.restore();
  }
  // 斑馬線：巷道接進廣場的地方
  g.fillStyle = 'rgba(245,240,225,.75)';
  for (const [x, y, hor] of [[1960, 560, 1], [1890, 990, 1], [2910, 990, 1], [1600, 1460, 0], [3260, 1460, 0], [2700, 2000, 1]]) for (let i = -3; i <= 3; i++) { if (hor) g.fillRect(x + i * 24 - 8, y - 30, 14, 60); else g.fillRect(x - 30, y + i * 24 - 8, 60, 14); }
  // 地面貼花
  for (const d of decals()) {
    if (d.x < vx - 100 || d.x > vx + vw + 100 || d.y < vy - 100 || d.y > vy + vh + 100) continue;
    const im = IMG[d.k]; if (!im) continue; const h = d.w * im.height / im.width;
    g.save(); g.globalAlpha = d.a; g.translate(d.x, d.y); g.rotate(d.r); g.drawImage(im, -d.w / 2, -h / 2, d.w, h); g.restore();
  }
  // 據點外的霧
  if (IMG.cloud) {
    const R = rng(77);
    for (let i = 0; i < 70; i++) {
      const side = i % 4, u = R(); let x, y;
      if (side === 0) { x = u * LW; y = -80 + R() * 60; } else if (side === 1) { x = u * LW; y = LH + 10 + R() * 60; } else if (side === 2) { x = -100 + R() * 70; y = u * LH; } else { x = LW + 30 + R() * 70; y = u * LH; }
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
  for (const f of FAC) L.push({ k: f.ready ? (f.img || f.id) : 'c_' + f.id, x: f.x, y: f.y, w: f.w, fac: f, flat: f.flat });
  L.push({ k: 'tree', x: TREE.x, y: TREE.y, w: TREE.w, big: true });
  for (const g of GATES) if (g.dir === 'n' || g.dir === 's') L.push({ k: 'gate', x: g.x, y: g.y, w: 360, gate: g });
  return L;
}
// 影子：每張圖算一次剪影（壓扁、往右斜），之後直接貼
const SH = {};
function shadowOf(k) {
  if (SH[k] !== undefined) return SH[k];
  const im = IMG[k]; if (!im) return null;
  const W = im.width, H = im.height, sk = 0.75, sy = 0.36, pad = 8;
  const c = document.createElement('canvas'); c.width = Math.ceil(W + sk * H) + pad * 2; c.height = Math.ceil(H * sy) + pad * 2;
  const x = c.getContext('2d');
  x.translate(pad, c.height - pad); x.transform(1, 0, -sk, sy, 0, 0);
  // 原圖底部對齊 y=0，往上長
  x.filter = 'blur(2px)'; x.drawImage(im, 0, -H);
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#1a1430'; x.fillRect(0, 0, c.width, c.height);
  SH[k] = { c, pad, W, H };
  return SH[k];
}
const NO_SHADOW = new Set(['rowA', 'rowB', 'containers', 'fence']);
export function drawShadows(g, L, vx0, vx1, vy0, vy1) {
  g.save();
  for (const s of L) {
    if (s.x < vx0 || s.x > vx1 || s.y < vy0 || s.y > vy1 || s.flat || NO_SHADOW.has(s.k)) continue;
    const sh = shadowOf(s.k); if (!sh) continue;
    const sc = s.w / sh.W, h = sh.H * sc, by = s.y - h * 0.03;
    g.globalAlpha = s.big ? 0.22 : 0.26;
    g.drawImage(sh.c, s.x - s.w / 2 - sh.pad * sc, by - sh.c.height * sc + sh.pad * sc, sh.c.width * sc, sh.c.height * sc);
    // 接地的深色（接觸陰影）
    g.globalAlpha = 0.18; g.fillStyle = '#1a1430'; g.beginPath(); g.ellipse(s.x, by - 2, s.w * 0.4, Math.min(16, h * 0.05) + 4, 0, 0, 6.283); g.fill();
  }
  g.restore();
}
export function drawSprite(g, s, me) {
  const im = IMG[s.k]; if (!im) return;
  const w = s.w, h = w * im.height / im.width, by = s.y;
  let a = 1;
  // 玩家被高大物件擋住時，物件變半透明
  if (me && !s.flat && h > 160 && me.y < by - 10 && me.y > by - h * 0.9 && Math.abs(me.x - s.x) < w * 0.42) a = s.k === 'rowA' || s.k === 'rowB' ? 0.75 : 0.5;
  if (a < 1) g.globalAlpha = a;
  g.drawImage(im, s.x - w / 2, by - h * 0.97, w, h);
  if (a < 1) g.globalAlpha = 1;
}
export function drawFlat(g, L) { for (const s of L) if (s.flat) drawSprite(g, s); }
// 串燈：路燈頂端之間的下垂燈線，燈泡會發光、慢慢閃
const BULB = ['#ffd77a', '#ffb36b', '#fff0b0', '#ff9c8a', '#bfe8ff'];
export function drawLights(g, vx0, vx1, vy0, vy1, t, bright = 1) {
  decor(); if (!LIGHTS) return;
  const TOP = 172;
  for (const [a, b] of LIGHTS) {
    if (Math.max(a.x, b.x) < vx0 || Math.min(a.x, b.x) > vx1 || Math.max(a.y, b.y) < vy0 || Math.min(a.y, b.y) - TOP > vy1) continue;
    const ax = a.x, ay = a.y - TOP, bx = b.x, by = b.y - TOP, n = Math.max(3, Math.round(Math.hypot(bx - ax, by - ay) / 55)), sag = Math.min(90, 20 + Math.hypot(bx - ax, by - ay) * 0.08), pts = [];
    for (let i = 0; i <= n; i++) { const u = i / n; pts.push([ax + (bx - ax) * u, ay + (by - ay) * u + sag * 4 * u * (1 - u)]); }
    g.strokeStyle = 'rgba(40,35,45,.85)'; g.lineWidth = 2; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
    for (let i = 1; i < n; i++) {
      const [x, y0] = pts[i], y = y0 + 8, c = BULB[(i + Math.round(ax)) % BULB.length], fl = 0.75 + 0.25 * Math.sin(t * 2 + i * 1.7 + ax);
      const R = 24 * bright, rg = g.createRadialGradient(x, y, 0, x, y, R); rg.addColorStop(0, c + 'aa'); rg.addColorStop(1, c + '00');
      g.globalAlpha = Math.min(1, fl * bright); g.fillStyle = rg; g.beginPath(); g.arc(x, y, R, 0, 6.283); g.fill(); g.globalAlpha = 1;
      g.fillStyle = '#3a3040'; g.fillRect(x - 2, y - 9, 4, 4);
      g.fillStyle = c; g.beginPath(); g.ellipse(x, y, 5, 6.5, 0, 0, 6.283); g.fill();
    }
  }
}
// 晝夜：跟著玩家電腦的時間。白天午後暖光、傍晚橘紅、晚上藍調（路燈與串燈亮起）
export function dayPhase(d = new Date()) {
  const h = d.getHours() + d.getMinutes() / 60;
  const ramp = (a, b) => Math.max(0, Math.min(1, (h - a) / (b - a)));
  const night = h < 12 ? 1 - ramp(5, 7) : ramp(18.5, 20);           // 0＝白天，1＝夜晚
  const dusk = Math.max(0, 1 - Math.abs(h - 18) / 1.3) + Math.max(0, 1 - Math.abs(h - 6) / 1) * 0.6;  // 黃昏與清晨
  return { night, dusk: Math.min(1, dusk) };
}
// 統一色調：午後暖光＋輕微暗角（畫在螢幕座標）；晚上整體壓成藍調
export function drawGrade(g, w, h, ph = { night: 0, dusk: 0 }) {
  g.save(); g.globalCompositeOperation = 'soft-light';
  const lg = g.createLinearGradient(0, 0, w, h); lg.addColorStop(0, `rgba(255,${200 - ph.dusk * 70},${120 - ph.dusk * 60},${0.55 + ph.dusk * 0.2})`); lg.addColorStop(1, `rgba(255,${170 - ph.dusk * 60},130,${0.22 + ph.dusk * 0.2})`);
  g.fillStyle = lg; g.fillRect(0, 0, w, h); g.restore();
  if (ph.night > 0) { g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgba(${255 - 135 * ph.night},${255 - 120 * ph.night},${255 - 60 * ph.night},1)`; g.fillRect(0, 0, w, h); g.restore(); }
  g.save(); g.globalCompositeOperation = 'multiply';
  const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.max(w, h) * 0.75); vg.addColorStop(0, '#fff'); vg.addColorStop(1, 'rgb(215,200,205)');
  g.fillStyle = vg; g.fillRect(0, 0, w, h); g.restore();
}

// 夜燈：暗下來以後，路燈與串燈的光暈（疊加光）
export function drawGlow(g, vx0, vx1, vy0, vy1, t, ph) {
  if (ph.night < 0.05) return;
  g.save(); g.globalCompositeOperation = 'lighter';
  const a = ph.night;
  for (const o of decor()) {
    if (o.x < vx0 || o.x > vx1 || o.y < vy0 || o.y > vy1) continue;
    if (o.k === 'lamp') {
      let rg = g.createRadialGradient(o.x + 14, o.y - 170, 0, o.x + 14, o.y - 170, 46); rg.addColorStop(0, `rgba(255,220,150,${0.8 * a})`); rg.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = rg; g.fillRect(o.x - 40, o.y - 220, 110, 100);
      g.save(); g.translate(o.x + 10, o.y - 4); g.scale(1, 0.45); rg = g.createRadialGradient(0, 0, 0, 0, 0, 170); rg.addColorStop(0, `rgba(255,200,120,${0.35 * a})`); rg.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = rg; g.beginPath(); g.arc(0, 0, 170, 0, 6.283); g.fill(); g.restore();
    } else if (o.k === 'vending') { const rg = g.createRadialGradient(o.x, o.y - 40, 0, o.x, o.y - 40, 70); rg.addColorStop(0, `rgba(160,220,255,${0.4 * a})`); rg.addColorStop(1, 'rgba(160,220,255,0)'); g.fillStyle = rg; g.fillRect(o.x - 70, o.y - 110, 140, 140); }
  }
  // 建築門口透出的燈光、傳送門的青光
  for (const f of FAC) {
    if (f.x < vx0 || f.x > vx1 || f.y < vy0 || f.y > vy1 || f.flat) continue;
    const c = f.id === 'portal' ? '80,240,255' : '255,200,130', r = f.w * 0.55;
    g.save(); g.translate(f.x, f.y - 30); g.scale(1, 0.5); const rg = g.createRadialGradient(0, 0, 0, 0, 0, r); rg.addColorStop(0, `rgba(${c},${(f.id === 'portal' ? 0.55 : 0.3) * a})`); rg.addColorStop(1, `rgba(${c},0)`); g.fillStyle = rg; g.beginPath(); g.arc(0, 0, r, 0, 6.283); g.fill(); g.restore();
  }
  g.restore();
  drawLights(g, vx0, vx1, vy0 - 300, vy1, t, 1 + a * 1.5);
}
// 設施招牌：每棟建築頭上一直顯示名稱（施工中的標上工程圖示）
export function drawSigns(g, vx0, vx1, vy0, vy1, near) {
  g.font = '800 15px "Noto Sans TC", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const f of FAC) {
    if (f === near || f.x < vx0 || f.x > vx1 || f.y < vy0 || f.y > vy1) continue;
    const im = IMG[f.ready ? (f.img || f.id) : 'c_' + f.id], h = im ? f.w * im.height / im.width : f.w * 0.8;
    const y = f.flat ? f.y - h - 18 : f.y - h * 0.97 - 16, txt = (f.ready ? f.icon + ' ' : '🚧 ') + f.name, w = g.measureText(txt).width + 22;
    g.fillStyle = f.ready ? 'rgba(16,20,30,.78)' : 'rgba(60,46,20,.72)'; g.beginPath(); g.roundRect(f.x - w / 2, y - 14, w, 28, 14); g.fill();
    if (f.ready) { g.strokeStyle = 'rgba(45,226,230,.7)'; g.lineWidth = 1.5; g.stroke(); }
    g.fillStyle = f.ready ? '#fff' : '#ffd98a'; g.fillText(txt, f.x, y + 1);
  }
}
// 噴水池的水花
export function drawFountain(g, t) {
  const x = 880, y = 1480 - 70;
  g.save(); g.fillStyle = 'rgba(220,245,255,.75)';
  for (let i = 0; i < 14; i++) { const k = (t * 0.9 + i / 14) % 1, a = i * 2.4, r = 8 + k * 34; g.globalAlpha = 0.8 * (1 - k); g.beginPath(); g.arc(x + Math.cos(a) * r, y - 30 * Math.sin(k * Math.PI) + Math.sin(a) * r * 0.35, 2.4, 0, 6.283); g.fill(); }
  g.restore();
}
// 落葉：從畫面裡的樹上慢慢飄下來（純畫面效果）
const LEAF = [];
export function drawLeaves(g, vx0, vx1, vy0, vy1, dt) {
  if (LEAF.length < 26 && Math.random() < dt * 3) {
    const trees = decor().filter((o) => (o.k === 'streettree' || o.k === 'planter') && o.x > vx0 && o.x < vx1 && o.y > vy0 && o.y < vy1);
    const tr = trees.length ? trees[(Math.random() * trees.length) | 0] : (TREE.x > vx0 && TREE.x < vx1 ? { x: TREE.x, y: TREE.y, k: 'tree', w: 300 } : null);
    if (tr) LEAF.push({ x: tr.x + (Math.random() - 0.5) * tr.w * 0.7, y: tr.y - (tr.k === 'tree' ? 420 : 170) + Math.random() * 60, gy: tr.y + Math.random() * 60, t: Math.random() * 6, c: Math.random() < 0.6 ? '#8fb24a' : '#e0b24a' });
  }
  for (let i = LEAF.length - 1; i >= 0; i--) {
    const l = LEAF[i]; l.t += dt;
    if (l.y < l.gy) { l.y += dt * 38; l.x += Math.sin(l.t * 2.2) * dt * 40 + dt * 10; } else l.rest = (l.rest || 0) + dt;
    if (l.rest > 4) { LEAF.splice(i, 1); continue; }
    g.save(); g.globalAlpha = l.rest ? Math.max(0, 1 - l.rest / 4) : 1; g.translate(l.x, l.y); g.rotate(l.y < l.gy ? Math.sin(l.t * 3) * 1.2 : 0.6); g.fillStyle = l.c; g.beginPath(); g.ellipse(0, 0, 5, 2.6, 0, 0, 6.283); g.fill(); g.restore();
  }
}
// 設施的範圍（點建築走過去用）
export function facilityAt(x, y) {
  for (const f of FAC) { const im = IMG[f.ready ? (f.img || f.id) : 'c_' + f.id], h = im ? f.w * im.height / im.width : f.w * 0.8; if (Math.abs(x - f.x) < f.w * 0.45 && y < f.y + 10 && y > f.y - h * 0.95) return f; }
  return null;
}
// 小地圖（右上角）：設施與自己的位置
export function drawMini(g, x, y, w, me, peers) {
  const h = w * LH / LW, s = w / LW;
  g.save(); g.globalAlpha = 0.92; g.fillStyle = '#d6d0c4'; g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 2; g.beginPath(); g.roundRect(x, y, w, h, 8); g.fill(); g.stroke();
  g.translate(x, y); g.scale(s, s);
  g.fillStyle = '#8cc46a'; g.fill(LAWN);
  g.fillStyle = '#4aa3b8'; g.fillRect(CANAL.x0, CANAL.y0, CANAL.x1 - CANAL.x0, CANAL.y1 - CANAL.y0);
  g.strokeStyle = '#6b6a70'; g.lineWidth = ROAD_W * 1.2; g.lineCap = 'round'; g.stroke(ROAD);
  g.fillStyle = '#e9c9a4'; g.fill(SQ);
  g.beginPath(); g.arc(TREE.x, TREE.y - 200, 200, 0, 6.283); g.fillStyle = '#4f9a45'; g.fill();
  g.font = '900 150px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const f of FAC) { g.fillStyle = f.ready ? 'rgba(255,255,255,.95)' : 'rgba(255,214,120,.9)'; g.beginPath(); g.arc(f.x, f.y - 90, 110, 0, 6.283); g.fill(); g.fillStyle = '#28303f'; g.fillText(f.icon, f.x, f.y - 84); }
  g.fillStyle = '#ff9f5a'; for (const p of peers) { g.beginPath(); g.arc(p.x, p.y, 45, 0, 6.283); g.fill(); }
  g.fillStyle = '#2de2e6'; g.strokeStyle = '#063'; g.lineWidth = 20; g.beginPath(); g.arc(me.x, me.y, 80, 0, 6.283); g.fill(); g.stroke();
  g.restore();
}
