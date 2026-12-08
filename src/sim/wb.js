// 世界王戰場（第 7 項）的本地模擬：地圖（入口＋王房）、出怪、世界王的招式。
//
// 每個人的畫面各自跑一份：小怪只在自己身邊生成、互不同步；
// 世界王站在王房中央不移動，招式由「這個時段開打後經過的秒數」決定（W.wbClock，伺服器對時），
// 用同一顆種子挑招式與落點，所以同一時間每個人看到的招式完全一樣，不用傳任何訊息。
// 王的血量以伺服器為準：本地打出的傷害累積在 W.wbDmg，由連線層每 2 秒回報後歸零。
// 其他玩家（W.wbGhosts：[{x, y, down}]）只用來算「分攤／散開」與救援，不參與本地戰鬥。
import { TILE, T_WALL, T_FLOOR, T_OBST } from './const.js';
import { RNG, TAU } from '../core/util.js';
import { spawnEnemy, warn } from './enemy.js';
import { ENEMIES } from '../data/enemies.js';

export const WB_W = 92, WB_H = 96;
const ROOM = { x0: 8, y0: 6, x1: 84, y1: 60 };      // 王房（格）
const HALL = { x0: 30, y0: 70, x1: 62, y1: 90 };    // 入口大廳（格）
const BOSS = { x: 46 * TILE, y: 25 * TILE };
const GATE_Y = ROOM.y1 * TILE;                      // 王房與通道的分界（像素）：小怪不會越過這條線

export function buildWB(stage) {
  const W = WB_W, H = WB_H, tiles = new Uint8Array(W * H).fill(T_WALL), zoneOf = new Int8Array(W * H).fill(-1);
  const idx = (x, y) => y * W + x;
  const fill = (x0, y0, x1, y1, t) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) tiles[idx(x, y)] = t; };
  const props = [], deco = [], lights = [];
  // 王房：八角形（四角斜切）
  fill(ROOM.x0, ROOM.y0, ROOM.x1, ROOM.y1, T_FLOOR);
  for (const [cx, cy, sx, sy] of [[ROOM.x0, ROOM.y0, 1, 1], [ROOM.x1 - 1, ROOM.y0, -1, 1], [ROOM.x0, ROOM.y1 - 1, 1, -1], [ROOM.x1 - 1, ROOM.y1 - 1, -1, -1]]) for (let a = 0; a < 9; a++) for (let b = 0; b < 9 - a; b++) tiles[idx(cx + a * sx, cy + b * sy)] = T_WALL;
  // 通道（10 格寬）與入口大廳
  fill(41, ROOM.y1 - 1, 51, HALL.y0 + 1, T_FLOOR);
  fill(HALL.x0, HALL.y0, HALL.x1, HALL.y1, T_FLOOR);
  for (const [cx, cy, sx, sy] of [[HALL.x0, HALL.y0, 1, 1], [HALL.x1 - 1, HALL.y0, -1, 1], [HALL.x0, HALL.y1 - 1, 1, -1], [HALL.x1 - 1, HALL.y1 - 1, -1, -1]]) for (let a = 0; a < 4; a++) for (let b = 0; b < 4 - a; b++) tiles[idx(cx + a * sx, cy + b * sy)] = T_WALL;
  const prop = (x, y, w, h, v) => { fill(x, y, x + w, y + h, T_OBST); props.push({ x, y, w, h, v }); };
  // 王房：四根檔案箱柱子（掩護用），離王夠遠，中間留大片空地走位
  for (const [x, y] of [[18, 15], [72, 15], [18, 47], [72, 47], [30, 54], [60, 54]]) prop(x, y, 2, 2, 500);
  // 入口：兩側檔案架
  for (const x of [32, 35, 56, 59]) prop(x, 76, 1, 4, 2);
  // 牆面燈
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (tiles[idx(x, y)] === T_WALL && tiles[idx(x, y + 1)] === T_FLOOR && (x * 7 + y * 3) % 9 === 0) { deco.push({ t: 'lamp', x: (x + 0.5) * TILE, y: (y + 0.45) * TILE, v: x * 13 % 99 }); lights.push({ x: (x + 0.5) * TILE, y: (y + 1.6) * TILE, r: 230, v: x % 99 }); }
  const floor = [];
  for (let i = 0; i < tiles.length; i++) if (tiles[i] === T_FLOOR) { zoneOf[i] = 0; floor.push(i); }
  const spawn = { x: 46 * TILE, y: 83 * TILE };
  const zone = { idx: 0, id: 'H', kind: 'final', shape: 'rect', c: [0, 0], x: 1, y: 1, w: W - 2, h: H - 2, cx: spawn.x, cy: spawn.y, state: 'active', obj: { t: 'wb' }, floor };
  return { W, H, pxW: W * TILE, pxH: H * TILE, tiles, zoneOf, zones: [zone], exit: spawn, points: [spawn], keys: [spawn], mapKind: 'wb', links: [], props, deco, lights, devices: [], vents: [], spikes: [], rods: [], outdoor: true, horde: true, theme: stage.theme, seed: 1,
    building: { x0: ROOM.x0 - 2, y0: ROOM.y0 - 2, x1: ROOM.x1 + 2, y1: ROOM.y1 }, spawn, wb: { room: { x0: ROOM.x0 * TILE, y0: ROOM.y0 * TILE, x1: ROOM.x1 * TILE, y1: ROOM.y1 * TILE }, boss: BOSS, gateY: GATE_Y } };
}

const BIG = 1e12;      // 本地的王血量：打不死，掉的血每格都收回來記在 W.wbDmg
const POOL = [['wbm_err', 3], ['wbm_drone', 1.6], ['wbm_blank', 1.3], ['wbm_exec', 1.1]];
export class WbCtl {
  constructor(W) {
    this.W = W; this.L = W.L; this.cleared = 0; this.bossE = null; this.t = 0; this.roomT = 0; this.acc = 0; this.nextElite = 50; this.downT = 0; this.k = -1; this.dyn = [];
    W.wbDmg = 0; W.wbAI = (W2, e, dt) => this.ai(e, dt);
    W.lvQueue = Math.max(W.lvQueue, 8);      // 開場先給 8 次強化（在入口選完再進王房）
  }
  me() { return this.W.players[0]; }
  inRoom(p) { return p.y < GATE_Y - 10; }
  update(dt) {
    const W = this.W, L = this.L, p = this.me();
    this.t += dt; this.cleared = Math.min(6, Math.floor(this.roomT / 60));
    if (!this.bossE) { const e = spawnEnemy(W, 'wboss', BOSS.x, BOSS.y, { zone: 0, instant: true }); e.hp = e.maxHp = BIG; e.isObj = true; this.bossE = e; }
    const b = this.bossE, lost = BIG - b.hp;
    if (lost > 0) { W.wbDmg += lost; b.hp = BIG; }
    // 倒地：其他玩家靠近可以救（player.js 透過 W.wbNear 判斷）；15 秒沒人救就回到入口
    if (p.down) { this.downT += dt; if (this.downT > 15) { W.revive(p, 1); p.x = L.spawn.x; p.y = L.spawn.y; p.invuln = 3; this.downT = 0; W.emit('t', p.x | 0, (p.y - 60) | 0, '回到入口', 2); } }
    else this.downT = 0;
    // 小怪：只在王房裡、只在自己身邊生成；跑進通道的直接消失（入口是安全區）
    for (const e of W.enemies) if (!e.dead && e !== b && e.y > GATE_Y + 20) e.dead = true;
    if (!this.inRoom(p) || p.down) return;
    this.roomT += dt;
    let alive = 0; for (const e of W.enemies) if (!e.dead && e !== b) alive++;
    const want = Math.min(150, 45 + Math.floor(this.roomT / 30) * 8);
    if (alive < want) {
      this.acc += dt * Math.min(9, 2 + (want - alive) * 0.3);
      while (this.acc >= 1 && alive < want) { const n = Math.min(W.rng.int(3, 6), Math.ceil(this.acc)); this.acc -= n; alive += this.pack(p, W.rng.weighted(POOL), n); }
    }
    if (this.roomT >= this.nextElite) { this.nextElite += 70; const pt = this.ring(p, 480, 680); if (pt) { const e = spawnEnemy(W, 'wbm_elite', pt.x, pt.y, { zone: 0, hpMul: 1.6 }); e.horde = 1; W.emit('bn', '歸檔衛士出現', 'ELITE', 0); } }
    for (const d of this.dyn) this.dynTick(d);
    this.dyn = this.dyn.filter((d) => !d.z.dead && d.z.t < d.z.delay);
  }
  // 王房裡、離玩家一段距離的可走位置
  ring(p, r0, r1) {
    const W = this.W, L = this.L;
    for (let k = 0; k < 14; k++) {
      const a = W.rng.range(0, TAU), d = W.rng.range(r0, r1), x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
      if (y > GATE_Y - 40 || Math.hypot(x - BOSS.x, y - BOSS.y) < 220) continue;
      const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
      if (tx < 1 || ty < 1 || tx >= L.W - 1 || ty >= L.H - 1 || L.tiles[ty * L.W + tx] !== T_FLOOR) continue;
      return { x, y };
    }
    return null;
  }
  pack(p, id, n) {
    const c = this.ring(p, 560, 780); if (!c) return 0;
    let k = 0;
    for (let i = 0; i < n; i++) { const x = c.x + this.W.rng.range(-34, 34), y = c.y + this.W.rng.range(-34, 34); if (this.L.tiles[Math.floor(y / TILE) * this.L.W + Math.floor(x / TILE)] !== T_FLOOR) continue; spawnEnemy(this.W, id, x, y, { zone: 0 }).horde = 1; k++; }
    return k;
  }
  onKill() {}
  // HUD：王的血條用伺服器的數字
  state() {
    const W = this.W, n = W.wbNet;
    const b = this.bossE ? [this.bossE.def.idx, n ? Math.max(0, Math.round(n.hp)) : 1, n ? n.max : 1] : null;
    return { z: [2], g: [], o: [], b, tg: 0, er: 0 };
  }

  // ───── 世界王的招式 ─────
  // 每 P 秒一招。第 k 招用種子 (gen, k) 決定種類與落點；暫停（選強化）回來時只放「剛開始的那一招」，錯過的就跳過
  ai(e, dt) {
    const W = this.W, n = W.wbNet, clock = W.wbClock ? W.wbClock() : this.t;
    if (!this.inRoom(this.me())) return;      // 入口是安全區：人不在王房時王不出招
    const p2 = n && n.max ? n.hp / n.max < 0.5 : false, P = p2 ? 5.5 : 7;
    const k = Math.floor(clock / P);
    if (k !== this.k) { this.k = k; if (clock - k * P < 1.2) this.cast(e, k, p2); }
    e.face = this.me().x < e.x ? -1 : 1;
  }
  cast(e, k, p2) {
    const W = this.W, gen = (W.wbNet && W.wbNet.gen) || 1, R = new RNG(gen * 1000003 + k * 7919 + 17), d = e.dmg;
    const list = ['rain', 'rays', 'rows', 'stamp', 'stack', 'spread', 'slam'], kind = k % 5 === 4 ? (R.next() < 0.5 ? 'stack' : 'spread') : R.pick(['rain', 'rays', 'rows', 'stamp', 'slam', 'rain']);
    this.pattern(e, kind, R, d);
    if (p2 && kind !== 'rain') this.pattern(e, 'rain', R, d * 0.7, 8);      // 血量一半以下：每招都附帶一陣落雨
    return list;
  }
  pattern(e, kind, R, d, nRain) {
    const W = this.W, rm = this.L.wb.room, rx = () => R.range(rm.x0 + 80, rm.x1 - 80), ry = () => R.range(rm.y0 + 80, rm.y1 - 80);
    W.emit('a', 'boss'); W.emit('sh', 3);
    if (kind === 'rain') {                    // 歸檔雨：滿場小圓圈
      const n = nRain || 18;
      for (let i = 0; i < n; i++) warn(W, rx(), ry(), 120, 1.5 + i * 0.06, d * 1.2);
    } else if (kind === 'rays') {             // 掃描光：從王身上射出 10 道光
      const a0 = R.range(0, TAU);
      for (let i = 0; i < 10; i++) W.addZone({ kind: 'e_beam', team: 1, x: e.x, y: e.y, a: a0 + i * TAU / 10, len: 1900, w: 70, delay: 1.4, dur: 1.65, tick: 9, dmg: d * 1.4 });
      W.emit('t', e.x | 0, (e.y - 170) | 0, '掃描！', 3);
    } else if (kind === 'rows') {             // 分類帶：橫向一條一條，先奇數排再偶數排
      const rows = 8, hh = (rm.y1 - rm.y0) / rows, off = R.int(0, 1);
      for (let r = 0; r < rows; r++) { const second = (r + off) % 2; W.addZone({ kind: 'e_beam', team: 1, x: rm.x0, y: rm.y0 + (r + 0.5) * hh, a: 0, len: rm.x1 - rm.x0, w: hh * 0.92, delay: 1.5 + second * 1.3, dur: 1.75 + second * 1.3, tick: 9, dmg: d * 1.3 }); }
    } else if (kind === 'stamp') {            // 巨型印章：三個大圓輪流落下
      for (let i = 0; i < 3; i++) warn(W, rx(), ry(), 290, 1.6 + i * 0.8, d * 1.9);
      W.emit('t', e.x | 0, (e.y - 170) | 0, '蓋章！', 3);
    } else if (kind === 'slam') {             // 重擊：王身邊一大圈＋外圈一環小圓
      warn(W, e.x, e.y, 460, 1.7, d * 2);
      const a0 = R.range(0, TAU); for (let i = 0; i < 12; i++) warn(W, e.x + Math.cos(a0 + i * TAU / 12) * 760, e.y + Math.sin(a0 + i * TAU / 12) * 620, 140, 2.4, d * 1.2);
    } else if (kind === 'stack') {            // 分攤：一個大圓，站進去的人越多每人受到的傷害越少
      let x = rx(), y = ry(); if (Math.hypot(x - e.x, y - e.y) < 420) y = Math.min(rm.y1 - 200, e.y + 520);
      const z = warn(W, x, y, 220, 4.2, d * 6); this.dyn.push({ z, kind, base: d * 6 });
      W.emit('bn', '集合分攤！', 'STACK UP', 2); W.emit('t', x | 0, (y - 40) | 0, '站進來分攤', 4);
    } else if (kind === 'spread') {           // 散開：每個人腳下一個圈跟著走，圈裡每多一個人傷害就加重
      const p = this.me(), z = warn(W, p.x, p.y, 150, 4, d * 1.2); this.dyn.push({ z, kind, base: d * 1.2 });
      W.emit('bn', '散開！', 'SPREAD OUT', 2);
    }
  }
  dynTick(o) {
    const W = this.W, z = o.z, g = W.wbGhosts || [], p = this.me();
    let n = 0; for (const q of g) if (!q.down && Math.hypot(q.x - z.x, q.y - z.y) < z.r) n++;
    if (o.kind === 'stack') { const me = !p.down && Math.hypot(p.x - z.x, p.y - z.y) < z.r ? 1 : 0; z.dmg = o.base / Math.max(1, n + me) * (n + me >= 3 ? 0.6 : 1); }      // 三人以上再打六折
    else { if (z.delay - z.t > 0.6) { z.x = p.x; z.y = p.y; } z.dmg = o.base * (1 + 1.5 * n); }
  }
}
export const WB_BOSS = 'wboss';
export const wbName = () => ENEMIES.wboss.name;
