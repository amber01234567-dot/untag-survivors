// 割草模式（v3 正式版的新關卡型態）：一張大地圖、持續湧怪、每 60 秒大怪潮、定時精英與小頭目、最後首領。
// buildHorde(stage, seed) 產生地圖（主機與客戶端用同一顆 seed 得到相同結果）；
// HordeCtl 取代 StageCtl 管出怪與目標，對外介面相同（update / onKill / state / cleared / bossE）。
//
// 地圖：室外是一格一格的街區（建築物＝牆、街道＝地板、空地上散放障礙物），中央一座廣場；
//       右下角一棟大型室內建築（外牆有幾扇大門、裡面是房間與 7 格寬的走廊、一區柱子停車場）。
import { TILE, T_WALL, T_FLOOR, T_OBST } from './const.js';
import { RNG, TAU, dist2 } from '../core/util.js';
import { spawnEnemy, belt, lavaPool, bogPool, smog, coinFountain, laserPost, windBand, speakerWall, tornado, rockfall, quicksand, quakeLines, teslaPair, tileGrid, dataTide, sceneFrags, deleteZones, tearPoints, tagRain, sortBelts } from './enemy.js';
import { EL, EL_IDS, FOE } from '../data/gear.js';
import { solidAt } from './levelgen.js';
import { ENEMIES } from '../data/enemies.js';

export const HORDE_W = 160, HORDE_H = 120;

export function buildHorde(stage, seed) {
  const rng = new RNG(stage.mapSeed || seed);      // 同一張地圖的 5 關用同一顆種子：地形相同
  const W = stage.size ? stage.size[0] : HORDE_W, H = stage.size ? stage.size[1] : HORDE_H;
  const tiles = new Uint8Array(W * H), zoneOf = new Int8Array(W * H).fill(-1);
  const idx = (x, y) => y * W + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const fill = (x0, y0, x1, y1, t) => { for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) tiles[idx(x, y)] = t; };
  fill(3, 3, W - 3, H - 3, T_FLOOR);
  const props = [];

  // ── 室內建築（右下角）：先保留範圍，街區不蓋在這裡 ──
  // 地圖型態：alley 後巷（預設）／arena 格鬥城（室內建築大很多）／plaza 塔前廣場（中央大廣場，塔在上方）
  const mk = stage.mapKind || 'alley';
  const lk = { cold: 'alley', vault: 'arena', core: 'plaza', belt: 'alley', forge: 'arena', furnace: 'plaza', ash: 'alley', swamp: 'arena', tower: 'plaza', blvd: 'alley', auction: 'arena', bank: 'plaza', antenna: 'alley', radio: 'arena', spire: 'plaza', subway: 'alley', ruins: 'arena', rootheart: 'plaza', substation: 'alley', serverfarm: 'arena', reactor: 'plaza', shallows: 'alley', echosea: 'arena', trench: 'plaza', corridor: 'alley', factory: 'arena', heart: 'plaza' }[mk] || mk;      // 區域二～四的地圖沿用區域一的三種配置（貼圖另外換）
  const B = lk === 'arena' ? { x0: Math.round(W * 0.42), y0: Math.round(H * 0.38), x1: W - 6, y1: H - 6 } : lk === 'plaza' ? { x0: Math.round(W * 0.3), y0: 6, x1: Math.round(W * 0.72), y1: Math.round(H * 0.36) } : { x0: Math.round(W * 0.6), y0: Math.round(H * 0.55), x1: W - 6, y1: H - 6 };
  const inBuilding = (x0, y0, x1, y1) => x1 > B.x0 - 6 && y1 > B.y0 - 6 && x0 < B.x1 + 6 && y0 < B.y1 + 6;
  // ── 中央廣場與出生點 ──
  const cx = lk === 'plaza' ? Math.round(W * 0.5) : lk === 'arena' ? Math.round(W * 0.22) : Math.round(W * 0.36), cy = lk === 'plaza' ? Math.round(H * 0.66) : lk === 'arena' ? Math.round(H * 0.3) : Math.round(H * 0.42), PR = lk === 'plaza' ? [Math.round(W * 0.2), Math.round(H * 0.15)] : [Math.min(13, Math.round(W * 0.12)), Math.min(10, Math.round(H * 0.12))];
  const inPlaza = (x0, y0, x1, y1) => x1 > cx - PR[0] && x0 < cx + PR[0] && y1 > cy - PR[1] && y0 < cy + PR[1];

  // ── 街區：一格一格的建築物（牆），中間是 8～11 格寬的街道 ──
  const cols = [], rows = [];
  for (let x = 6; x < W - 10;) { const w = rng.int(12, 20); cols.push([x, Math.min(W - 6, x + w)]); x += w + rng.int(8, 11); }
  for (let y = 6; y < H - 10;) { const h = rng.int(9, 15); rows.push([y, Math.min(H - 6, y + h)]); y += h + rng.int(8, 11); }
  for (const [x0, x1] of cols) for (const [y0, y1] of rows) {
    if (inBuilding(x0, y0, x1, y1) || inPlaza(x0, y0, x1, y1)) continue;
    const r = rng.next();
    if (r < 0.74) {                                       // 建築物：實心牆，四角隨機切掉一點，偶爾分成兩棟中間夾一條小巷（4 格）
      fill(x0, y0, x1, y1, T_WALL);
      if (x1 - x0 >= 16 && rng.next() < 0.4) { const m = Math.round((x0 + x1) / 2) + rng.int(-2, 2); fill(m - 2, y0, m + 2, y1, T_FLOOR); }
      for (const [ax, ay, sx, sy] of [[x0, y0, 1, 1], [x1 - 1, y0, -1, 1], [x0, y1 - 1, 1, -1], [x1 - 1, y1 - 1, -1, -1]]) {
        const k = rng.int(0, 3);
        for (let a = 0; a < k; a++) for (let b = 0; b < k - a; b++) if (inb(ax + a * sx, ay + b * sy)) tiles[idx(ax + a * sx, ay + b * sy)] = T_FLOOR;
      }
    } else if (r < 0.95) {                                // 空地：散放障礙物（垃圾箱、木箱、路障）
      const n = Math.floor((x1 - x0) * (y1 - y0) / 22);
      for (let i = 0; i < n; i++) placeProp(rng.int(x0, x1 - 2), rng.int(y0, y1 - 2));
    }                                                     // 其餘：完全空曠的停車空地
  }
  // ── 街上零星的障礙物（不擋路：周圍要留一格空） ──
  for (let i = 0; i < Math.floor(W * H / 260); i++) { const x = rng.int(5, W - 7), y = rng.int(5, H - 7); if (!inBuilding(x, y, x + 2, y + 2) && !inPlaza(x, y, x + 2, y + 2)) placeProp(x, y); }
  // ── 室內建築 ──
  buildInterior(B);
  // ── 廣場：清空，中間一座噴水池（障礙物），四周幾個路燈柱 ──
  fill(cx - PR[0], cy - PR[1], cx + PR[0], cy + PR[1], T_FLOOR);
  for (const [ox, oy] of [[-8, -5], [8, -5], [-8, 5], [8, 5]]) { fill(cx + ox, cy + oy, cx + ox + 1, cy + oy + 1, T_OBST); props.push({ x: cx + ox, y: cy + oy, w: 1, h: 1, v: 1 }); }
  // ── 外牆 ──
  fill(0, 0, W, 3, T_WALL); fill(0, H - 3, W, H, T_WALL); fill(0, 0, 3, H, T_WALL); fill(W - 3, 0, W, H, T_WALL);

  function placeProp(x, y) {
    const [w, h] = rng.weighted([[[1, 1], 4], [[2, 2], 3], [[2, 1], 2], [[1, 2], 2], [[3, 1], 1]]);
    for (let ty = y - 1; ty < y + h + 1; ty++) for (let tx = x - 1; tx < x + w + 1; tx++) if (!inb(tx, ty) || tiles[idx(tx, ty)] !== T_FLOOR) return;
    fill(x, y, x + w, y + h, T_OBST); props.push({ x, y, w, h, v: rng.int(0, 999) });
  }
  function buildInterior(b) {
    const { x0, y0, x1, y1 } = b;
    fill(x0, y0, x1, y1, T_FLOOR);
    // 外牆（2 格厚）
    fill(x0, y0, x1, y0 + 2, T_WALL); fill(x0, y1 - 2, x1, y1, T_WALL); fill(x0, y0, x0 + 2, y1, T_WALL); fill(x1 - 2, y0, x1, y1, T_WALL);
    // 大門：上方兩扇、左側兩扇，各 7 格寬
    const bw = x1 - x0, bh = y1 - y0;
    for (const f of [0.25, 0.7]) { const dx = Math.round(x0 + bw * f); fill(dx - 3, y0, dx + 4, y0 + 2, T_FLOOR); }
    for (const f of [0.3, 0.75]) { const dy = Math.round(y0 + bh * f); fill(x0, dy - 3, x0 + 2, dy + 4, T_FLOOR); }
    if (lk === 'plaza') for (const f of [0.3, 0.7]) { const dx = Math.round(x0 + bw * f); fill(dx - 4, y1 - 2, dx + 4, y1, T_FLOOR); }      // 塔的正門朝向廣場
    // 內部：上半是房間（店面 / 倉庫），中間一條 8 格寬的主走廊，下半是柱子停車場
    const hy = Math.round(y0 + bh * 0.45);                // 主走廊上緣
    fill(x0 + 2, hy, x1 - 2, hy + 2, T_WALL);             // 房間區與走廊之間的牆
    const roomW = Math.max(12, Math.floor((bw - 4) / 4));
    for (let rx = x0 + 2 + roomW; rx < x1 - 6; rx += roomW) fill(rx, y0 + 2, rx + 2, hy, T_WALL);      // 房間隔牆
    for (let rx = x0 + 2; rx < x1 - 6; rx += roomW) { const d = rx + Math.floor(roomW / 2); fill(d - 3, hy, d + 3, hy + 2, T_FLOOR); }      // 每間房一扇 6 格寬的門
    for (let rx = x0 + 2 + roomW; rx < x1 - 6; rx += roomW) { const my = Math.round((y0 + hy) / 2); fill(rx, my - 3, rx + 2, my + 3, T_FLOOR); }      // 相鄰房間之間也開門
    const gy = hy + 10;                                   // 走廊 8 格寬，下面是停車場（建築太矮就只有走廊）
    if (gy + 8 < y1 - 2) fill(x0 + 2, gy, x1 - 2, gy + 1, T_WALL);
    for (let gx = x0 + 6; gx < x1 - 6; gx += 14) fill(gx, gy, gx + 7, gy + 1, T_FLOOR);       // 停車場入口
    for (let py = gy + 5; py < y1 - 4; py += 7) for (let px = x0 + 6; px < x1 - 5; px += 9) { fill(px, py, px + 2, py + 2, T_OBST); props.push({ x: px, y: py, w: 2, h: 2, v: 500 }); }      // 柱子
    // 房間裡放貨架
    for (let rx = x0 + 2; rx < x1 - 6; rx += roomW) for (let k = 0; k < 2; k++) { const px = rx + 3 + k * Math.floor(roomW / 2), py = y0 + 5; if (hy - py > 6) { fill(px, py, px + 1, py + 4, T_OBST); props.push({ x: px, y: py, w: 1, h: 4, v: 2 }); } }
  }

  // ── 連通檢查：從出生點走不到的地板填成牆 ──
  const seen = new Uint8Array(W * H), q = [idx(cx, cy)]; seen[q[0]] = 1;
  for (let k = 0; k < q.length; k++) { const i = q[k]; for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < seen.length && !seen[j] && tiles[j] === T_FLOOR) { seen[j] = 1; q.push(j); } }
  for (let i = 0; i < seen.length; i++) if (tiles[i] === T_FLOOR && !seen[i]) tiles[i] = T_WALL;
  // 被填掉的障礙物要從 props 移除（障礙物本身不是地板，檢查它四周有沒有可走的格子）
  const keep = props.filter((p) => { for (let y = p.y - 1; y <= p.y + p.h; y++) for (let x = p.x - 1; x <= p.x + p.w; x++) if (inb(x, y) && seen[idx(x, y)]) return true; for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) tiles[idx(x, y)] = T_WALL; return false; });

  // ── 區域：整張圖是一個區域，進場就是進行中 ──
  const floor = [];
  for (let i = 0; i < tiles.length; i++) if (tiles[i] === T_FLOOR) { zoneOf[i] = 0; floor.push(i); }
  const zone = { idx: 0, id: 'H', kind: 'final', shape: 'rect', c: [0, 0], x: 3, y: 3, w: W - 6, h: H - 6, cx: (cx + 0.5) * TILE, cy: (cy + 0.5) * TILE, state: 'active', obj: { t: 'horde' }, floor };

  // ── 裝飾：牆面燈、招牌、地面貼花 ──
  const deco = [], lights = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const t = tiles[idx(x, y)];
    if (t === T_WALL && tiles[idx(x, y + 1)] !== T_WALL) {
      const r = rng.next();
      if (r < 0.07) { deco.push({ t: 'lamp', x: (x + 0.5) * TILE, y: (y + 0.45) * TILE, v: rng.int(0, 99) }); lights.push({ x: (x + 0.5) * TILE, y: (y + 1.6) * TILE, r: 210, v: rng.int(0, 99) }); }
      else if (r < 0.13) deco.push({ t: 'sign', x: (x + 0.5) * TILE, y: (y + 0.5) * TILE, v: rng.int(0, 999) });
    } else if (t === T_FLOOR && rng.next() < 0.008) deco.push({ t: 'decal', x: (x + 0.5) * TILE, y: (y + 0.5) * TILE, v: rng.int(0, 999) });
  }
  // ── 目標點：出口（離出生點最遠、優先在室內）、三個據點（由近到遠，方向錯開）──
  const dist = new Int32Array(W * H).fill(-1), bq = [idx(cx, cy)]; dist[bq[0]] = 0;
  for (let k = 0; k < bq.length; k++) { const i = bq[k]; for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < dist.length && dist[j] < 0 && tiles[j] === T_FLOOR) { dist[j] = dist[i] + 1; bq.push(j); } }
  let far = bq[bq.length - 1], farD = -1;
  for (const i of bq) { const x = i % W, y = (i / W) | 0, ins = x > B.x0 + 2 && x < B.x1 - 2 && y > B.y0 + 2 && y < B.y1 - 2; const d = dist[i] + (ins ? 1000 : 0); if (d > farD && open3(i)) { farD = d; far = i; } }
  const maxD = dist[far];
  const points = pickPts([0.3, 0.55, 0.8]), keys = pickPts([0.4, 0.95, 0.7]);
  function pickPts(fr) { const points = [];
  for (const f of fr) {
    let best = -1, bs = -1;
    for (let k = 0; k < 400; k++) { const i = bq[rng.int(0, bq.length - 1)]; if (Math.abs(dist[i] - maxD * f) > maxD * 0.08 || !open3(i)) continue; let sc = 0; for (const q of points) sc += Math.hypot(q.x / TILE - i % W, q.y / TILE - ((i / W) | 0)); sc += rng.next(); if (sc > bs) { bs = sc; best = i; } }
    if (best < 0) best = bq[Math.floor(bq.length * f)];
    points.push({ x: (best % W + 0.5) * TILE, y: (((best / W) | 0) + 0.5) * TILE });
  }
  return points; }
  function open3(i) { const x = i % W, y = (i / W) | 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (!inb(x + dx, y + dy) || tiles[idx(x + dx, y + dy)] !== T_FLOOR) return false; return true; }
  const exit = { x: (far % W + 0.5) * TILE, y: (((far / W) | 0) + 0.5) * TILE };
  return { W, H, pxW: W * TILE, pxH: H * TILE, tiles, zoneOf, zones: [zone], exit, points, keys, mapKind: mk, links: [], props: keep, deco, lights, devices: [], vents: [], spikes: [], rods: [], outdoor: true, horde: true, theme: stage.theme, seed,
    building: B, spawn: { x: zone.cx, y: zone.cy } };
}

// ───────── 出怪導演 ─────────
// 節奏（以 stage.dur 秒為一關，預設 480）：
//   場上目標數量從 22 隻長到 300 隻（多人每多一人 +50%，上限 MAX）；不夠就在畫面外一圈補怪，一次一小群。
//   每 60 秒大怪潮：輪流「四面包圍」與「單方向獸潮」。
//   每 120 秒一隻精英；一半時間出小頭目；時間到首領登場，打倒首領過關。
//   離所有玩家太遠的小怪會被搬回玩家附近（倖存者遊戲的常見做法，怪不會走丟、也不浪費效能）。
const MAX = 400;      // 同時存在的怪物上限（四人後期）；單人後期約 300
export class HordeCtl {
  constructor(W) {
    this.W = W; this.L = W.L; this.cleared = 0; this.bossE = null;
    this.dur = W.stage.dur || 480;
    this.t = 0; this.acc = 0; this.nextWave = (W.stage.waveEvery || 60) - 10; this.waveN = 0; this.nextElite = Math.round((W.stage.eliteEvery || 120) * 0.75); this.mini = false; this.recT = 0;
    this.pool = W.stage.pool; this.swarm = W.stage.swarm || W.stage.pool; this.elitePool = W.stage.elites || W.stage.pool;
    // 目標：boss 首領（預設）／survive 生存／explore 找出口／hold 佔領三個據點／hunt 討伐精英
    this.goal = W.stage.goal || 'boss'; this.pi = 0; this.prog = 0; this.hunted = 0; this.huntN = W.stage.huntN || 8; this.nextHunt = 45;
    this.HOLD = W.stage.holdS || 30; this.EXIT = W.stage.exitS || 30;
    if (W.rot) { this.erI = W.rng.int(0, 6); this.setEl(); }      // 區域九：屬性輪替，開場先給一種
  }
  // 屬性輪替：換成下一種屬性（怪物攻擊帶上該屬性的負面效果；裝備克制也跟著換）
  setEl(next) {
    const W = this.W;
    if (next) this.erI++;
    const el = EL_IDS[this.erI % 7]; W.el = el; W.foe = FOE[el];
    if (next) { W.emit('bn', `${EL[el].name}屬性浪潮`, 'ELEMENT SHIFT', 3); W.emit('a', 'gate'); }
  }
  // 區域九的怪物池：小怪有三成是那一波屬性的資料殘影
  rpick(pool) { const W = this.W; return W.rot && W.rng.next() < 0.3 ? 'r9g_' + W.el : this.pick(pool); }
  target() {
    const W = this.W, k = Math.min(1, this.t / (this.dur * 0.85));
    return Math.min(W.stage.maxE || MAX, Math.round((22 + 278 * Math.pow(k, 1.2)) * (1 + 0.5 * (W.n - 1)) * (W.diff.rate || 1)));
  }
  // 每秒最多補幾隻：開場 2 隻，最後 8.5 隻。決定一關的總擊殺數（目標 1500～4000）
  rate() { const W = this.W, k = Math.min(1, this.t / this.dur); return (2 + 6.5 * k) * (1 + 0.6 * (W.n - 1)) * (W.diff.rate || 1); }
  // 地圖機關（區域三）：輸送帶工業區鋪輸送帶、熔岩鍛造廠挖熔岩溝、焚化爐心兩種都有。位置由地圖種子決定，每次一樣
  hazards() {
    const W = this.W, L = this.L, mk = L.mapKind, sp = L.spawn;
    const nb = mk === 'belt' ? 9 : mk === 'furnace' ? 5 : 0, nl = mk === 'forge' ? 8 : mk === 'furnace' ? 5 : 0;
    const ns = mk === 'ash' ? 5 : mk === 'tower' ? 3 : 0, ng = mk === 'swamp' ? 10 : mk === 'tower' ? 4 : 0;      // 區域四：飄動的毒霧、毒沼
    const nf = mk === 'blvd' ? 6 : mk === 'bank' ? 3 : 0, nz = mk === 'auction' ? 7 : mk === 'bank' ? 4 : 0;      // 區域五：金幣噴泉、展示櫃雷射
    const nw = mk === 'antenna' ? 6 : mk === 'spire' ? 3 : 0, nk = mk === 'radio' ? 7 : 0, nt = mk === 'spire' ? 3 : 0;      // 區域六：強風帶、喇叭牆、遊走的小龍捲風
    const nq = mk === 'ruins' ? 8 : 0;      // 區域七：舊城遺跡的流沙坑；落石與地震裂縫是全圖的定時事件
    if (mk === 'subway' || mk === 'rootheart') rockfall(W, mk === 'subway' ? 4 : 6, 9 * W.dmgMul);
    if (mk === 'rootheart') quakeLines(W, 10, 10 * W.dmgMul);
    const np = mk === 'substation' ? 8 : mk === 'reactor' ? 4 : 0;      // 區域八：特斯拉線圈柱（成對）；伺服器農場與反應爐的通電地磚是全圖的定時事件
    if (mk === 'serverfarm' || mk === 'reactor') tileGrid(W, mk === 'serverfarm' ? 8 : 11, 6 * W.dmgMul);
    if (mk === 'shallows' || mk === 'trench') dataTide(W, mk === 'shallows' ? 20 : 34, 9 * W.dmgMul);      // 區域九：資料浪潮（定時一波推過全場）
    if (mk === 'echosea' || mk === 'trench') sceneFrags(W, mk === 'echosea' ? 9 : 4, (L.seed || 1) * 5 + 1);      // 場景碎片：踩上去帶該區的地形效果
    if (mk === 'trench') deleteZones(W, 9, 7 * W.dmgMul);      // 刪除區：地面像素慢慢消失
    if (W.stage.region === 10) tearPoints(W, mk === 'corridor' ? 5 : 6);      // 區域十：撕標籤點
    if (mk === 'corridor' || mk === 'heart') sortBelts(W, mk === 'corridor' ? 8 : 4);      // 白色走廊與系統之心：分類輸送帶
    if (mk === 'factory' || mk === 'heart') tagRain(W, mk === 'factory' ? 20 : 26, mk === 'factory' ? 5 : 4, 8 * W.dmgMul);      // 標籤工廠與系統之心：定時的標籤雨
    if (mk === 'heart') sceneFrags(W, 6, (L.seed || 1) * 5 + 3);      // 系統之心：前面每一區的地形碎片
    if (!nb && !nl && !ns && !ng && !nf && !nz && !nw && !nk && !nt && !nq && !np) return;
    const R = new RNG((L.seed || 1) * 7 + 3), far = (x, y, d) => Math.hypot(x - sp.x, y - sp.y) > d;
    const open = (x, y) => x > 80 && y > 80 && x < L.pxW - 80 && y < L.pxH - 80 && !solidAt(L, x, y);
    for (let i = 0; i < ns; i++) { const x = R.range(200, L.pxW - 200), y = R.range(200, L.pxH - 200), a = R.range(0, Math.PI * 2), v = R.range(30, 50); if (far(x, y, 400)) smog(W, x, y, R.range(110, 150), 1e6, Math.cos(a) * v, Math.sin(a) * v, 3 * W.dmgMul, 1); }
    for (let i = 0, tries = 0; i < ng && tries < 400; tries++) {
      const r = R.range(80, 120), x = R.range(100, L.pxW - 100), y = R.range(100, L.pxH - 100);
      if (!far(x, y, 300) || !open(x, y) || !open(x - r, y) || !open(x + r, y) || !open(x, y - r) || !open(x, y + r)) continue;
      if (W.zones.some((z) => z.kind === 'bx_bog' && Math.hypot(z.x - x, z.y - y) < 300)) continue;
      bogPool(W, x, y, r, 3 * W.dmgMul, 1e6); i++;
    }
    for (let i = 0, tries = 0; i < nf && tries < 400; tries++) {
      const x = R.range(160, L.pxW - 160), y = R.range(160, L.pxH - 160);
      if (!far(x, y, 380) || !open(x, y) || !open(x - 70, y) || !open(x + 70, y) || !open(x, y - 70) || !open(x, y + 70)) continue;
      if (W.zones.some((z) => z.kind === 'bx_fount' && Math.hypot(z.x - x, z.y - y) < 500)) continue;
      coinFountain(W, x, y, 5 * W.dmgMul); i++;
    }
    for (let i = 0, tries = 0; i < nz && tries < 400; tries++) {
      const a = R.int(0, 1) * Math.PI / 2, len = R.range(360, 520), x = R.range(100, L.pxW - 100), y = R.range(100, L.pxH - 100);
      let ok = far(x, y, 300) && far(x + Math.cos(a) * len, y + Math.sin(a) * len, 300);
      for (let k = 0; ok && k <= 8; k++) { const t = len * k / 8; if (!open(x + Math.cos(a) * t, y + Math.sin(a) * t)) ok = false; }
      if (!ok || W.zones.some((z) => z.kind === 'bx_post' && Math.hypot(z.x - x, z.y - y) < 260)) continue;
      laserPost(W, x, y, a, len, 6 * W.dmgMul); i++;
    }
    for (let i = 0, tries = 0; i < nw && tries < 400; tries++) {
      const a = R.int(0, 1) * Math.PI / 2, len = R.range(420, 620), x = R.range(100, L.pxW - 100), y = R.range(100, L.pxH - 100);
      let ok = far(x, y, 260) && far(x + Math.cos(a) * len, y + Math.sin(a) * len, 260);
      for (let k = 0; ok && k <= 8; k++) { const t = len * k / 8; if (!open(x + Math.cos(a) * t, y + Math.sin(a) * t)) ok = false; }
      if (!ok || W.zones.some((z) => z.kind === 'bx6_band' && Math.hypot(z.x - x, z.y - y) < 420)) continue;
      windBand(W, x, y, a, len, 150, 150); i++;
    }
    for (let i = 0, tries = 0; i < nk && tries < 400; tries++) {
      const a = R.int(0, 3) * Math.PI / 2, x = R.range(120, L.pxW - 120), y = R.range(120, L.pxH - 120);
      let ok = far(x, y, 300) && open(x, y);
      for (let k = 1; ok && k <= 6; k++) { const t = 470 * k / 6; if (!open(x + Math.cos(a) * t, y + Math.sin(a) * t)) ok = false; }
      if (!ok || W.zones.some((z) => z.kind === 'bx6_spk' && Math.hypot(z.x - x, z.y - y) < 380)) continue;
      speakerWall(W, x, y, a, 7 * W.dmgMul); i++;
    }
    for (let i = 0, tries = 0; i < nt && tries < 400; tries++) {
      const x = R.range(200, L.pxW - 200), y = R.range(200, L.pxH - 200);
      if (!far(x, y, 500) || !open(x, y)) continue;
      if (tornado(W, x, y, 1e6, 4 * W.dmgMul, 0)) i++;
    }
    for (let i = 0, tries = 0; i < nq && tries < 400; tries++) {
      const r = R.range(90, 130), x = R.range(100, L.pxW - 100), y = R.range(100, L.pxH - 100);
      if (!far(x, y, 320) || !open(x, y) || !open(x - r, y) || !open(x + r, y) || !open(x, y - r) || !open(x, y + r)) continue;
      if (W.zones.some((z) => z.kind === 'bx7_sand' && Math.hypot(z.x - x, z.y - y) < 340)) continue;
      quicksand(W, x, y, r, 2 * W.dmgMul); i++;
    }
    for (let i = 0, tries = 0; i < np && tries < 400; tries++) {
      const a = R.range(0, Math.PI * 2), len = R.range(300, 440), x = R.range(120, L.pxW - 120), y = R.range(120, L.pxH - 120), x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
      let ok = far(x, y, 300) && far(x2, y2, 300);
      for (let k = 0; ok && k <= 8; k++) { const t = len * k / 8; if (!open(x + Math.cos(a) * t, y + Math.sin(a) * t)) ok = false; }
      if (!ok || W.zones.some((z) => z.kind === 'bx8_post' && (Math.hypot(z.x - x, z.y - y) < 300 || Math.hypot(z.x - x2, z.y - y2) < 300))) continue;
      teslaPair(W, x, y, x2, y2, 7, 7 * W.dmgMul); i++;
    }
    let n = 0;
    for (let tries = 0; n < nb && tries < 400; tries++) {
      const d = R.int(0, 3), a = d * Math.PI / 2, len = R.range(380, 600), x = R.range(100, L.pxW - 100), y = R.range(100, L.pxH - 100);
      let ok = far(x, y, 240);
      for (let k = 0; ok && k <= 6; k++) { const t = len * k / 6, px = x + Math.cos(a) * t, py = y + Math.sin(a) * t; if (!open(px, py) || !open(px - Math.sin(a) * 38, py + Math.cos(a) * 38) || !open(px + Math.sin(a) * 38, py - Math.cos(a) * 38)) ok = false; }
      if (!ok) continue;
      belt(W, x, y, a, len, 1e6); n++;
    }
    n = 0;
    for (let tries = 0; n < nl && tries < 400; tries++) {
      const r = R.range(70, 110), x = R.range(100, L.pxW - 100), y = R.range(100, L.pxH - 100);
      if (!far(x, y, 300) || !open(x, y) || !open(x - r, y) || !open(x + r, y) || !open(x, y - r) || !open(x, y + r)) continue;
      if (W.zones.some((z) => z.kind === 'bx_lava' && Math.hypot(z.x - x, z.y - y) < 300)) continue;
      lavaPool(W, x, y, r, 6 * W.dmgMul); n++;
    }
  }
  update(dt) {
    if (this.W.stage.region === 10) this.W.tagTick(dt);      // 區域十：隊友互相撕標籤
    const W = this.W;
    if (W.endT > 0) return;
    if (!this.hz) { this.hz = 1; this.hazards(); }
    this.t += dt;
    this.cleared = Math.floor(this.t / 60);               // 怪物血量每分鐘 +12%（spawnEnemy 用 ctl.cleared 計算）
    const ps = W.alive();
    if (!ps.length) return;
    let alive = 0;
    for (const e of W.enemies) if (!e.dead && !e.def.boss) alive++;
    // 補怪：差越多補越快，一次一小群（3～6 隻同種）
    const want = this.target(), gap = want - alive;
    if (gap > 0) {
      this.acc += dt * Math.min(this.rate() * (gap > 40 ? 1.6 : 1), 2 + gap * 0.5);
      while (this.acc >= 1 && alive < want) { const n = Math.min(W.rng.int(3, 6), Math.ceil(this.acc)); this.acc -= n; alive += this.pack(W.rng.pick(ps), this.rpick(this.pool), n); }
    } else this.acc = Math.min(this.acc, 0);
    // 大怪潮
    if (this.t >= this.nextWave && !this.bossE) { this.nextWave += W.stage.waveEvery || 60; this.wave(ps); }
    else if (W.rot && this.bossE && this.t >= this.nextWave) { this.nextWave += W.stage.waveEvery || 60; this.setEl(true); const p = W.rng.pick(ps); this.pack(p, 'r9g_' + W.el, 6 + 3 * W.n); }      // 首領戰中屬性照樣輪替
    // 精英 / 小頭目
    if (this.goalStep(dt, ps)) return;
    if (this.t >= this.nextElite && !this.bossE && this.goal !== 'hunt') {
      this.nextElite += W.stage.eliteEvery || 120;
      const p = W.rng.pick(ps), pt = this.ring(p, 560, 720);
      if (pt) { const e = spawnEnemy(W, this.pick(this.elitePool), pt.x, pt.y, W.stage.v3 ? { zone: 0, hpMul: 2.2 } : { zone: 0, elite: true, hpMul: 1.6 }); e.horde = 1;      /* 正式版的精英本身就是強怪，不再套金色精英 */ W.emit('bn', '精英出現', 'ELITE', 0); W.emit('a', 'gate'); }
    }
    if (!this.mini && this.t >= this.dur / 2 && (this.goal === 'boss' || this.goal === 'survive')) {
      this.mini = true;
      const p = W.rng.pick(ps), pt = this.ring(p, 520, 680);
      if (pt) { const e = spawnEnemy(W, W.stage.mini || 'sandbag', pt.x, pt.y, { zone: 0, elite: true, hpMul: W.stage.v3 ? 1 : 6 }); e.horde = 1; e.isObj = true; W.emit('bn', '小頭目來襲', 'MINI BOSS', 3); W.emit('a', 'boss'); W.emit('sh', 8); }
    }
    // 首領
    if (!this.bossE && this.t >= this.dur && this.goal === 'boss') {
      const p = W.rng.pick(ps), pt = this.ring(p, 380, 480) || { x: p.x, y: p.y - 300 };
      const e = spawnEnemy(W, W.stage.boss, pt.x, pt.y, { zone: 0 }); e.isObj = true; e.spawnT = 1.6; this.bossE = e;
      W.emit('bn', ENEMIES[W.stage.boss].name, 'BOSS', 3); W.emit('a', 'boss'); W.emit('sh', 14);
    }
    if (this.bossE && this.bossE.dead) { this.cleared++; W.win(); return; }
    // 搬回走丟的怪
    this.recT -= dt;
    if (this.recT <= 0) {
      this.recT = 0.5;
      const far = 1500 * 1500;
      for (const e of W.enemies) {
        if (e.dead || e.def.boss || e.isObj || e.elite) continue;
        let near = false;
        for (const p of ps) if (dist2(p.x, p.y, e.x, e.y) < far) { near = true; break; }
        if (near) continue;
        const pt = this.ring(W.rng.pick(ps), 650, 850, true);
        if (pt) { e.x = pt.x; e.y = pt.y; e.kx = e.ky = 0; }
      }
    }
  }
  // 在玩家周圍一圈（畫面外）找一個可走、而且走得到玩家的位置。ahead：偏向玩家移動的方向
  ring(p, r0, r1, ahead) {
    const W = this.W, L = this.L;
    let base = W.rng.range(0, TAU), spread = TAU;
    if (ahead && (p.in.mx || p.in.my)) { base = Math.atan2(p.in.my, p.in.mx); spread = 2.2; }
    for (let k = 0; k < 12; k++) {
      const a = base + (spread === TAU ? W.rng.range(0, TAU) : W.rng.range(-spread / 2, spread / 2)), d = W.rng.range(r0, r1);
      const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d, tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
      if (tx < 1 || ty < 1 || tx >= L.W - 1 || ty >= L.H - 1) continue;
      const i = ty * L.W + tx;
      if (L.tiles[i] !== T_FLOOR) continue;
      if (W.flow.d[i] > (r1 / TILE) * 2.2) continue;      // 隔著建築物、要繞很遠的位置不要
      return { x, y };
    }
    return null;
  }
  pack(p, id, n) {
    const W = this.W, c = this.ring(p, 640, 820, W.rng.next() < 0.5);
    if (!c) return 0;
    let k = 0;
    for (let i = 0; i < n; i++) {
      const x = c.x + W.rng.range(-36, 36), y = c.y + W.rng.range(-36, 36);
      if (this.L.tiles[Math.floor(y / TILE) * this.L.W + Math.floor(x / TILE)] !== T_FLOOR) continue;
      spawnEnemy(W, id, x, y, { zone: 0 }); k++;
    }
    return k;
  }
  wave(ps) {
    const W = this.W, kind = this.waveN++ % 2;
    const n = Math.round((40 + 6 * this.waveN) * (1 + 0.5 * (W.n - 1)) * (W.diff.rate || 1));
    if (W.rot) this.setEl(true);
    const id = W.rot ? 'r9g_' + W.el : this.pick(this.swarm);
    if (!W.rot) W.emit('bn', kind ? '獸潮來襲' : '大怪潮', kind ? 'STAMPEDE' : 'HORDE', 2);
    W.emit('a', 'gate'); W.emit('sh', 5);
    for (const p of ps) {
      const per = Math.round(n / ps.length);
      if (kind === 0) {                                   // 四面包圍：一整圈
        for (let i = 0; i < per; i++) {
          const a = i * TAU / per, d = 560 + (i % 3) * 30, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
          const ti = Math.floor(y / TILE) * this.L.W + Math.floor(x / TILE);
          if (x > 0 && y > 0 && x < this.L.pxW && y < this.L.pxH && this.L.tiles[ti] === T_FLOOR && W.flow.d[ti] < 50) spawnEnemy(W, id, x, y, { zone: 0 });
        }
      } else {                                            // 獸潮：從一個方向排成寬寬的一片衝過來
        const a = W.rng.range(0, TAU), ux = Math.cos(a), uy = Math.sin(a);
        for (let i = 0; i < per; i++) {
          const s = (i % 12 - 5.5) * 40, back = 620 + Math.floor(i / 12) * 36, x = p.x + ux * back - uy * s, y = p.y + uy * back + ux * s;
          const ti = Math.floor(y / TILE) * this.L.W + Math.floor(x / TILE);
          if (x > 0 && y > 0 && x < this.L.pxW && y < this.L.pxH && this.L.tiles[ti] === T_FLOOR && W.flow.d[ti] < 60) spawnEnemy(W, id, x, y, { zone: 0 });
        }
      }
    }
  }
  // 怪物池：[id, 權重, 幾秒後才出現]
  pick(pool) { const t = this.t; return this.W.rng.weighted(pool.filter((x) => !x[2] || t >= x[2]).map((x) => [x[0], x[1]])); }
  // 各目標的進度；回傳 true 代表已經過關
  goalStep(dt, ps) {
    const W = this.W, L = this.L, g = this.goal;
    if (g === 'survive' && this.t >= this.dur) { W.win(); return true; }
    if (g === 'explore') {                                // 先撿三張通行卡（依序），出口的鐵捲門才會打開
      if (this.pi < L.keys.length) { const pt = L.keys[this.pi]; for (const p of ps) if (dist2(p.x, p.y, pt.x, pt.y) < 110 * 110) { this.pi++; W.emit('r', pt.x | 0, pt.y | 0, 160, 2); W.emit('a', 'gate'); W.emit('bn', this.pi < L.keys.length ? `通行卡 ${this.pi} / ${L.keys.length}` : '前往出口', this.pi < L.keys.length ? 'KEYCARD' : 'GO TO EXIT', 1); this.wave(ps); break; } }
      else {                                              // 出口：站在門前等鐵捲門升起（離開會慢慢降回去）
        let n = 0; for (const p of ps) if (dist2(p.x, p.y, L.exit.x, L.exit.y) < 150 * 150) n++;
        const was = this.prog; this.prog = n ? this.prog + dt : Math.max(0, this.prog - dt * 0.35);
        if (was === 0 && this.prog > 0) { W.emit('bn', '鐵捲門開啟中', 'HOLD THE DOOR', 2); this.wave(ps); }
        if (this.prog >= this.EXIT) { W.emit('bn', '逃出去了！', 'ESCAPED', 1); W.win(); return true; }
      }
    }
    if (g === 'hold') {
      const pt = L.points[this.pi]; let n = 0;
      for (const p of ps) if (dist2(p.x, p.y, pt.x, pt.y) < 170 * 170) n++;
      this.prog = n ? this.prog + dt * (1 + 0.25 * (n - 1)) : Math.max(0, this.prog - dt * 0.35);
      if (this.prog >= this.HOLD) {
        this.prog = 0; this.pi++; W.emit('sh', 6); W.emit('r', pt.x | 0, pt.y | 0, 200, 2); W.heal && ps.forEach((p) => W.heal(p, p.st.maxHp * 0.25));
        if (this.pi >= L.points.length) { W.emit('bn', '全部據點佔領', 'SECURED', 1); W.win(); return true; }
        W.emit('bn', `據點 ${this.pi} / ${L.points.length} 佔領`, 'NEXT POINT', 1); W.emit('a', 'gate');
        this.wave(ps);
      }
    }
    if (g === 'hunt') {
      if (this.hunted >= this.huntN) { W.win(); return true; }
      if (this.t >= this.nextHunt) {
        this.nextHunt += W.stage.huntEvery || 36;
        const left = this.huntN - this.hunted, live = W.enemies.filter((e) => !e.dead && e.hunt).length, k = Math.min(left - live, (W.n > 1 ? 2 : 1) + Math.floor(this.t / 150));      // 一開始一次一隻，越後面一次越多
        if (k > 0) { const p = W.rng.pick(ps); for (let i = 0; i < k; i++) { const pt = this.ring(p, 520, 700); if (pt) { const e = spawnEnemy(W, this.pick(this.elitePool), pt.x, pt.y, { zone: 0, hpMul: 1.4 }); e.hunt = 1; e.isObj = true; } } W.emit('bn', '精英部隊出現', 'ELITE SQUAD', 0); W.emit('a', 'gate'); }
      }
    }
    return false;
  }
  onKill(e) { if (e.hunt) this.hunted++; }
  state() {
    const b = this.bossE && !this.bossE.dead ? [this.bossE.def.idx, Math.ceil(this.bossE.hp), Math.ceil(this.bossE.maxHp)] : null;
    const L = this.L, g = this.goal;
    let o = [], tg = 0;
    if (this.bossE) o = [];
    else if (g === 'boss') o = [[0, 'horde', Math.floor(this.t), this.dur]];
    else if (g === 'survive') o = [[0, 'survive', Math.floor(this.t), this.dur]];
    else if (g === 'explore') {
      if (this.pi < L.keys.length) { const pt = L.keys[this.pi]; o = [[0, 'keys', this.pi, L.keys.length]]; tg = [pt.x | 0, pt.y | 0, 2, 0]; }
      else { const p = this.W.alive()[0] || this.W.players[0]; o = this.prog > 0 ? [[0, 'door', Math.floor(this.prog), this.EXIT]] : [[0, 'exit', Math.round(Math.hypot(p.x - L.exit.x, p.y - L.exit.y) / TILE), 0]]; tg = [L.exit.x | 0, L.exit.y | 0, 0, Math.round(this.prog / this.EXIT * 100)]; }
    }
    else if (g === 'hold') { const pt = L.points[Math.min(this.pi, L.points.length - 1)]; o = [[0, 'hold', this.pi, L.points.length], [0, 'holdp', Math.floor(this.prog), this.HOLD]]; tg = [pt.x | 0, pt.y | 0, 1, Math.round(this.prog / this.HOLD * 100)]; }
    else if (g === 'hunt') o = [[0, 'hunt', this.hunted, this.huntN]];
    const er = this.W.rot ? [EL_IDS.indexOf(this.W.el), (this.erI + 1) % 7, Math.max(0, Math.ceil(this.nextWave - this.t))] : 0;
    return { z: [2], g: [], o, b, tg, er };
  }
}
