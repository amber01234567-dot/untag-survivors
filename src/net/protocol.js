// 快照：World → 精簡物件 (snapOf) → 二進位 (encode) → 物件 (decode)
// 房主自己也走同一個 snapOf → View 的路徑，所以房主與客戶端的畫面邏輯完全一致。
import { SKIN_IDS } from '../data/skins.js';
import { CHARM_IDS } from '../data/charms.js';
import { buffBits, bHaste } from '../sim/player.js';
import { SKINS } from '../sim/const.js';
import { EL_IDS } from '../data/gear.js';

export const PROTO = 33;
const STATES = ['play', 'levelup', 'won', 'lost'];
const PF = ['id', 'x', 'y', 'face', 'aim', 'hp', 'maxHp', 'shield', 'fl', 'rev', 'atkN', 'atkA', 'cdP', 'ult', 'buffs', 'jz', 'ack', 'castN', 'spd', 'skin', 'set', 'sx', 'ch', 'cos', 'pl', 'gd', 'as', 'wn', 'cr', 'zp', 'tg'];

export function snapOf(W) {
  const s = {
    t: W.time, st: STATES.indexOf(W.state), lv: W.level, xp: Math.floor(W.xp), xn: W.xpNeed, co: Math.floor(W.coins), ki: W.kills, pt: Math.ceil(W.pickT),
    p: [], en: [], pr: [], z: [], s: [], L: Object.assign(W.ctl.state(), { w: W.wind ? [Math.round(W.wind.vx), Math.round(W.wind.vy), W.wind.st] : 0, tw: W.tempTiles() }), e: W.ev,
  };
  W.ev = [];
  for (const p of W.players) {
    let spd = p.st.speed;
    for (const k in p.buffs) spd *= 1 + (p.buffs[k].speed || 0);
    s.p.push({
      id: p.id, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, face: p.face, aim: Math.round(p.aim * 100) / 100,
      hp: Math.ceil(p.hp), maxHp: p.st.maxHp, shield: Math.ceil(p.shield),
      fl: (p.down ? 1 : 0) | (p.moving ? 2 : 0) | (p.hurt > 0 ? 4 : 0) | (p.jump ? 8 : 0) | (p.dash ? 16 : 0) | (p.gone ? 32 : 0) | (p.buffs.chime ? 64 : 0) | (p.rootT > 0 ? 128 : 0),
      rev: Math.round(p.reviveP * 100), atkN: p.atkN & 1023, atkA: Math.round(p.atkA * 100) / 100,
      cdP: Math.max(0, Math.round(p.skillCd / (p.skill.cd * p.st.cd) * 100)), ult: Math.floor(p.ult / p.ultMax * 100),
      buffs: buffBits(p), jz: Math.round(p.jumpZ), ack: p.ack, castN: p.castN & 255, spd: Math.round(spd), skin: Math.max(0, SKINS.indexOf((p.weapons[0] && p.weapons[0].def.skin) || '')),
      set: p.gs && p.gs.set ? EL_IDS.indexOf(p.gs.set) + 1 : 0,
      wn: p.buffs.r6wind ? p.windN | 0 : 0,      // 風蝕層數
      cr: p.buffs.r7crack ? p.crackN | 0 : 0,      // 碎甲層數
      zp: p.zapS > 0 ? 6 : p.buffs.r8zap ? p.zapN | 0 : 0,      // 感電層數（6 = 放電麻痺中）
      tg: (p.tags | 0) | (p.tearP > 0 ? 8 : 0),      // 區域十的標籤：1 緩慢 2 脆弱 4 沉默；8 = 隊友正在幫忙撕
      gd: p.gildS > 0 ? 6 : p.buffs.r5gild ? p.gildN : 0,      // 鍍金層數（6 = 變成金像）
      as: p.assetMax ? p.assets | 0 : -1,      // 董事長的資產層數（-1 = 沒有資產機制）
      pl: p.buffs.r4pull ? [Math.round(p.plx || 0), Math.round(p.ply || 0)] : 0,      // 被拖動的速度（客戶端一起預測）
      cos: p.bonus.cos ? SKIN_IDS.indexOf(p.bonus.cos) + 1 : 0,      // 獨立造型（0 = 沒穿）
      ch: p.bonus.charm ? CHARM_IDS.indexOf(p.bonus.charm[0]) + 1 : 0,      // 御守（0 = 沒帶）
      sx: (p.buffs.el_slow ? 1 : 0) | (p.burnT > 0 ? (W.el === 'poison' ? 4 : 2) : 0) | (p.buffs.el_shock ? 8 : 0) | (p.buffs.r2ice ? 16 : 0) | (p.buffs.r3belt ? 32 | ((p.beltD & 3) << 6) : 0),      // 屬性狀態：1 緩速 2 燃燒 4 中毒 8 麻痺 16 冰面打滑 32 輸送帶（64/128 兩個位元是方向）
    });
  }
  for (const e of W.enemies) {
    if (e.dead) continue;
    s.en.push({ id: e.id, d: e.def.idx, x: e.x, y: e.y, hp: Math.max(0, Math.min(1, e.hp / e.maxHp)),
      fl: (e.elite ? 1 : 0) | (e.flash > 0 ? 2 : 0) | (e.slowT > 0 ? 4 : 0) | (e.stunT > 0 ? 8 : 0) | (e.dotT > 0 ? 16 : 0) | (e.face < 0 ? 32 : 0) | (e.spawnT > 0 ? 64 : 0) | (e.mark > 0 || e.cmark > 0 ? 128 : 0),
      st: e.st,
      sx: (e.dotT > 0 ? (e.dotEl === 2 ? 2 : e.dotEl === 3 ? 32 : 1) : 0) | (e.frzT > 0 && e.stunT > 0 ? 4 : 0) | (e.shkT > 0 ? 8 : 0) | (e.corr > 0 ? 16 : 0) | (e.iceSh > 0 || e.guardN ? 64 : 0) | (e.big ? 128 : 0) });      // 狀態：1 燃燒 2 中毒 4 凍結 8 觸電 16 腐蝕 32 流血
  }
  for (const p of W.projs) if (!p.dead) s.pr.push({ id: p.id, k: p.k, x: p.x, y: p.y, a: p.a, aux: p.aux | 0, tm: p.team });
  for (const z of W.zones) {
    if (z.dead || z.kind === 'shadow') continue;
    s.z.push({ id: z.id, k: z.k, x: z.x, y: z.y, r: z.r, p: Math.min(1, z.t / z.dur), on: z.t >= z.delay ? 1 : 0, dp: z.delay ? Math.min(1, z.t / z.delay) : 1, a: z.a, len: z.len, w: z.w, aux: z.aux | 0 });
  }
  if (W.devices.length) s.dv = W.devices.map((d) => [d.st, d.st === 1 ? Math.round(d.t / 0.7 * 100) : d.st === 3 ? Math.round(d.t) : 0]);
  for (const m of W.summons) if (!m.dead) s.s.push({ id: m.id, k: m.k, x: m.x, y: m.y, face: m.face, st: m.st | 0 });
  return s;
}

class Writer {
  constructor() { this.buf = new ArrayBuffer(1 << 15); this.dv = new DataView(this.buf); this.o = 0; }
  need(n) { if (this.o + n <= this.buf.byteLength) return; const nb = new ArrayBuffer(Math.max(this.buf.byteLength * 2, this.o + n)); new Uint8Array(nb).set(new Uint8Array(this.buf)); this.buf = nb; this.dv = new DataView(nb); }
  u8(v) { this.need(1); this.dv.setUint8(this.o++, v); }
  u16(v) { this.need(2); this.dv.setUint16(this.o, Math.max(0, Math.min(65535, Math.round(v) || 0)), true); this.o += 2; }
  i16(v) { this.need(2); this.dv.setInt16(this.o, Math.max(-32768, Math.min(32767, Math.round(v) || 0)), true); this.o += 2; }
  u32(v) { this.need(4); this.dv.setUint32(this.o, v, true); this.o += 4; }
  bytes(b) { this.need(b.length); new Uint8Array(this.buf, this.o, b.length).set(b); this.o += b.length; }
}
const te = new TextEncoder(), td = new TextDecoder();
const q8 = (v) => Math.max(0, Math.min(65535, Math.round(v * 8)));

export function encode(s, events) {
  const w = new Writer();
  const head = { t: Math.round(s.t * 1000) / 1000, st: s.st, lv: s.lv, xp: s.xp, xn: s.xn, co: s.co, ki: s.ki, pt: s.pt, L: s.L, e: events, dv: s.dv,
    p: s.p.map((p) => PF.map((k) => p[k])),
    s: s.s.map((m) => [m.id, m.k, Math.round(m.x), Math.round(m.y), m.face, m.st]) };
  const hb = te.encode(JSON.stringify(head));
  w.u8(1); w.u32(hb.length); w.bytes(hb);
  // 敵人：固定 9 bytes（id、種類、座標、旗標、遮罩），血量 / 狀態 / 屬性狀態有值才多送 1 byte（割草模式大部分的怪都是滿血、無狀態）
  w.u16(s.en.length);
  for (const e of s.en) {
    const hp = Math.round(e.hp * 255), m = (hp < 255 ? 1 : 0) | (e.st ? 2 : 0) | (e.sx ? 4 : 0);
    w.u16(e.id); w.u16(e.d); w.u16(q8(e.x)); w.u16(q8(e.y)); w.u8(e.fl); w.u8(m);
    if (m & 1) w.u8(hp); if (m & 2) w.u8(e.st); if (m & 4) w.u8(e.sx);
  }
  // 技能範圍效果：固定 14 bytes（種類用 2 bytes：特效種類超過 255 種），角度 / 長寬 / aux 有值才送
  w.u16(s.z.length);
  for (const z of s.z) {
    const a = Math.round((z.a || 0) * 100), len = Math.round(z.len || 0), wd = Math.round(z.w || 0), aux = z.aux | 0;
    const f = (z.on ? 1 : 0) | (a ? 2 : 0) | (len || wd ? 4 : 0) | (aux ? 8 : 0);
    w.u16(z.id); w.u16(z.k); w.i16(z.x); w.i16(z.y); w.u16(z.r); w.u8(Math.round(z.p * 100)); w.u8(Math.round(z.dp * 100)); w.u8(f);
    if (f & 2) w.i16(a); if (f & 4) { w.u16(len); w.u16(wd); } if (f & 8) w.u16(aux);
  }
  w.u16(s.pr.length);
  for (const p of s.pr) { w.u16(p.id); w.u8(p.k | (p.tm ? 128 : 0)); w.u16(q8(p.x)); w.u16(q8(p.y)); w.u8(Math.round((((p.a % 6.2832) + 6.2832) % 6.2832) / 6.2832 * 255)); w.u8(p.aux); }
  return w.buf.slice(0, w.o);
}

export function decode(buf) {
  const dv = new DataView(buf);
  let o = 1;
  const hl = dv.getUint32(o, true); o += 4;
  const h = JSON.parse(td.decode(new Uint8Array(buf, o, hl))); o += hl;
  const s = { t: h.t, st: h.st, lv: h.lv, xp: h.xp, xn: h.xn, co: h.co, ki: h.ki, pt: h.pt, L: h.L, e: h.e, dv: h.dv, en: [], pr: [] };
  s.p = h.p.map((a) => { const p = {}; PF.forEach((k, i) => { p[k] = a[i]; }); return p; });
  s.s = h.s.map((a) => ({ id: a[0], k: a[1], x: a[2], y: a[3], face: a[4], st: a[5] }));
  let n = dv.getUint16(o, true); o += 2;
  for (let i = 0; i < n; i++) {
    const e = { id: dv.getUint16(o, true), d: dv.getUint16(o + 2, true), x: dv.getUint16(o + 4, true) / 8, y: dv.getUint16(o + 6, true) / 8, hp: 1, fl: dv.getUint8(o + 8), st: 0, sx: 0 }, m = dv.getUint8(o + 9);
    o += 10;      // 怪物種類用 2 bytes（超過 255 種）
    if (m & 1) e.hp = dv.getUint8(o++) / 255; if (m & 2) e.st = dv.getUint8(o++); if (m & 4) e.sx = dv.getUint8(o++);
    s.en.push(e);
  }
  n = dv.getUint16(o, true); o += 2; s.z = [];
  for (let i = 0; i < n; i++) {
    const z = { id: dv.getUint16(o, true), k: dv.getUint16(o + 2, true), x: dv.getInt16(o + 4, true), y: dv.getInt16(o + 6, true), r: dv.getUint16(o + 8, true), p: dv.getUint8(o + 10) / 100, dp: dv.getUint8(o + 11) / 100, on: 0, a: 0, len: 0, w: 0, aux: 0 }, f = dv.getUint8(o + 12);
    o += 13; z.on = f & 1;
    if (f & 2) { z.a = dv.getInt16(o, true) / 100; o += 2; } if (f & 4) { z.len = dv.getUint16(o, true); z.w = dv.getUint16(o + 2, true); o += 4; } if (f & 8) { z.aux = dv.getUint16(o, true); o += 2; }
    s.z.push(z);
  }
  n = dv.getUint16(o, true); o += 2;
  for (let i = 0; i < n; i++, o += 9) { const k = dv.getUint8(o + 2); s.pr.push({ id: dv.getUint16(o, true), k: k & 127, tm: k >> 7, x: dv.getUint16(o + 3, true) / 8, y: dv.getUint16(o + 5, true) / 8, a: dv.getUint8(o + 7) / 255 * 6.2832, aux: dv.getUint8(o + 8) }); }
  return s;
}
export { STATES, bHaste };
