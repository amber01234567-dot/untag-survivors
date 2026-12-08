// 主動技能與寶具。key 對應 data/characters.js 的 skill.id / ult.id。
// 新角色的技能直接在這裡加一個 (W, p) => {...} 即可，盡量用現成的積木（aoe / addZone / shoot / dash / addBuff）。
import { TAU, dist2 } from '../core/util.js';
import { addBuff, dash, moveDir } from './player.js';
import { swing, beamUpd, lob, plantMine, throwDecoy, fissure, spawnKebab } from './weapons.js';
import { solidAt } from './levelgen.js';
import brRanged from './brsk_ranged.js';
import brSupport1 from './brsk_support1.js';
import brSupport2 from './brsk_support2.js';
import brKeeper from './brsk_keeper.js';
import brTycoon from './brsk_tycoon.js';
import skWeather from './sk_weather.js';
import skRoot from './sk_root.js';
import skRail from './sk_rail.js';
import skCode from './sk_code.js';

const wdmg = (p) => p.weapons[0].s.dmg;
const allies = (W, p, r, cb) => { for (const q of W.players) if (!q.gone && !q.down && (!r || dist2(p.x, p.y, q.x, q.y) <= r * r)) cb(q); };
const ring = (W, p, n, kind, o, off = 0) => { for (let i = 0; i < n; i++) W.shoot(p, Object.assign({ kind, a: off + i * TAU / n }, o)); };
const clusterOrAhead = (W, p, r, d = 160) => { const c = W.cluster(p.x, p.y, r); return c ? { x: c.x, y: c.y } : { x: p.x + Math.cos(p.aim) * d, y: p.y + Math.sin(p.aim) * d }; };
// 在一段時間內重複執行（掛在玩家身上的隱形區域）
const channel = (W, p, dur, every, fn, onEnd) => W.addZone({ kind: 'shadow', owner: p, follow: p, r: 0, dur, tick: every, tk: every, upd(W2, z, dt) { if (p.down) { z.dead = true; return; } z.tk -= dt; if (z.tk <= 0) { z.tk += every; fn(W2, z); } }, onEnd });

// 封存者：大範圍冰封（永凍封存、冰河紀元共用）。c = 中心；dur 秒後碎裂，碎裂傷害 = 武器傷害 × mul
function ksBigFreeze(W, p, c, R, dur, mul, onEnd) {
  const ts = W.enemiesIn(c.x, c.y, R).filter((e) => !e.def.structure).slice(0, 90);
  W.addZone({ kind: 'ks_eternal', owner: p, x: c.x, y: c.y, r: R, dur, tick: 9, upd() {} });
  for (const e of ts) { W.ksFreeze(e, p, dur); e.mark = Math.max(e.mark, dur + 0.2); }
  W.emit('sh', 10);
  channel(W, p, dur, 9, () => {}, (W2) => {
    const d = wdmg(p) * mul * (1 + (p.bf.ks_ultShatter || 0));
    let n = 0;
    for (const e of ts) {
      if (e.dead) continue;
      e.ksLock = 0; e.frzT = 0; if (!e.def.boss) e.stunT = 0;
      W2.strike(p, e, d * (e.def.boss ? 0.6 : 1), { kb: 160, sx: c.x, sy: c.y });
      if (e.def.boss && p.bf.ks_ultShatter) { e.sealBig = W2.time + 6; e.sealT = Math.max(e.sealT || 0, W2.time + 6); e.sealN = Math.max(e.sealN || 0, 1); }
      if (n++ < 14) W2.addZone({ kind: 'ks_shatter', owner: p, x: e.x, y: e.y - 10, r: 80, dur: 0.6, tick: 9, upd() {} });
    }
    if (p.bf.ks_spring) for (const q of W2.players) if (!q.gone && !q.down) { W2.heal(q, q.st.maxHp * p.bf.ks_spring, p); addBuff(q, 'spring', { t: 5, speed: 0.2 }); }      // 分支：春融
    W2.emit('sh', 14); W2.emit('a', 'boom');
    if (onEnd) onEnd(W2);
  });
}

// 董事長：寶具發動時的分支效果「年終獎金」（全隊護盾＋加速）
function dsBonus(W, p) {
  if (!p.bf.ds_bonus) return;
  for (const q of W.players) if (!q.gone && !q.down) { q.shield = Math.max(q.shield, q.st.maxHp * p.bf.ds_bonus * p.st.heal); addBuff(q, 'bonus', { t: 6, speed: 0.2, haste: 0.15 }); W.emit('r', q.x | 0, q.y | 0, 60, 2); }
}

export const SKILLS = {
  // ═════ 覺醒寶具（武器進化後取代原寶具） ═════
  // 老劉・天穹十字斬：兩道巨大光刃，先縱劈再橫劈，交會在敵人最密集處
  ll_cross(W, p) {
    const c = W.cluster(p.x, p.y, 420, 160) || p, L = 1500, d = wdmg(p) * 11;
    [Math.PI / 2, 0].forEach((a, i) => W.addZone({ kind: 'skyblade', owner: p, x: c.x - Math.cos(a) * L / 2, y: c.y - Math.sin(a) * L / 2, a, len: L, w: 130, delay: 0.55 + i * 0.6, dur: 1.25 + i * 0.6, tick: 9, dmg: d, hitOpt: { kb: 260, stun: 1.2 },
      onStart: (W2) => { W2.emit('sh', 14); W2.emit('a', 'boom'); } }));
  },
  // 飛姐・死神審判：凝結時間並鎖定全場，接著一槍同時貫穿所有目標
  fj_judge(W, p) {
    const ts = W.enemiesIn(p.x, p.y, 820).slice(0, 48);
    W.emit('tint', 1.5);
    for (const e of ts) { e.mark = 4; e.stunT = Math.max(e.stunT, e.def.boss ? 0 : 1.6); e.slowF = 0.8; e.slowT = 1.8; W.addZone({ kind: 'reticle', owner: p, follow: e, x: e.x, y: e.y, r: e.r + 14, dur: 1.5, tick: 9 }); }
    channel(W, p, 1.4, 9, () => {}, (W2) => {
      if (p.down) return;
      for (const e of ts) { if (e.dead) continue; W2.emit('l', p.x | 0, (p.y - 16) | 0, e.x | 0, (e.y - e.r * 0.5) | 0, 4); W2.strike(p, e, wdmg(p) * 7.5, { crit: true }); W2.aoe(e.x, e.y, 70, wdmg(p) * 1.2, p, { fx: 1, noFx: ts.length > 16 }); }
      W2.emit('sh', 16); p.atkN++;
    });
  },
  // ALLEN・法輪常轉：巨大法輪從天而降，落地後持續轉動碾壓；全場定身、隊友護盾
  al_wheel(W, p) {
    const c = W.cluster(p.x, p.y, 380, 200) || p, R = 250 * p.st.area;
    W.addZone({ kind: 'bigwheel', owner: p, x: c.x, y: c.y, r: R, delay: 0.7, dur: 4.7, tick: 0.3, dmg: wdmg(p) * 0.55, hitOpt: { slow: 0.6, slowDur: 0.6, kb: 20, quiet: true },
      onStart: (W2, z) => { W2.hash.query(z.x, z.y, 820, (e) => W2.strike(p, e, wdmg(p) * (Math.hypot(e.x - z.x, e.y - z.y) < z.r + e.r ? 4.5 : 1.6), { stun: 4.5, mark: 5 })); W2.emit('sh', 18); W2.emit('r', z.x | 0, z.y | 0, 820, 3); W2.emit('a', 'boom'); } });
    allies(W, p, 0, (q) => { q.shield = Math.max(q.shield, 40 + q.st.maxHp * 0.3 * p.st.heal); addBuff(q, 'buddha', { t: 6, regen: 4 }); W.emit('r', q.x | 0, q.y | 0, 80, 3); });
  },
  // 夏・天崩地裂：以自己為中心，一圈一圈往外噴發岩柱
  xia_shatter(W, p) {
    const x = p.x, y = p.y, d = wdmg(p);
    W.aoe(x, y, 130, d * 5, p, { stun: 2, kb: 320, fx: 9 }); W.emit('sh', 18);
    W.addZone({ kind: 'crack', owner: p, x, y, r: 190, dur: 4, tick: 9 });
    let k = 0;
    channel(W, p, 1.0, 0.24, (W2) => {
      k++; const R = 100 + k * 82, n = 5 + k * 3;
      for (let i = 0; i < n; i++) { const a = i * TAU / n + k * 0.4, rx = x + Math.cos(a) * R, ry = y + Math.sin(a) * R * 0.86; if (!solidAt(W2.L, rx, ry)) W2.addZone({ kind: 'rockburst', owner: p, x: rx, y: ry, r: 60, delay: 0.08, dur: 0.9, tick: 9, dmg: d * 5, hitOpt: { stun: 1.8, kb: 140, sx: x, sy: y }, aux: i % 5 }); }
      W2.emit('sh', 9); W2.emit('a', 'boom');
    });
  },
  // 狗企・地獄廚房：巨型菜刀輪流剁向敵群，最後一刀全場震飛
  gq_kitchen(W, p) {
    const d = wdmg(p);
    for (let i = 0; i < 6; i++) {
      const last = i === 5, c = last ? p : (W.cluster(p.x, p.y, 520, 150) || { x: p.x + W.rng.range(-260, 260), y: p.y + W.rng.range(-200, 200) });
      const x = c.x + (last ? 0 : W.rng.range(-70, 70)), y = c.y + (last ? 0 : W.rng.range(-50, 50)), r = last ? 290 : 125;
      W.addZone({ kind: 'cleaverfall', owner: p, x, y, r, delay: 0.5 + i * 0.36, dur: 1.0 + i * 0.36, tick: 9, dmg: d * (last ? 3.2 : 1.9), hitOpt: { stun: last ? 2.2 : 1, kb: last ? 800 : 200, sx: x, sy: y, dot: 14, dotDur: 4 }, aux: last ? 1 : 0,
        onStart: (W2) => { W2.emit('sh', last ? 20 : 9); W2.emit('a', 'boom'); W2.emit('b', x | 0, y | 0, r, 2); } });
    }
  },
  // 庭哥・千手無束：3 秒內對前方轟出數十記拳影，最後一記巨拳
  tg_thousand(W, p) {
    addBuff(p, 'limit', { t: 3.4, speed: 0.15, dmg: 0.2, ult: 1 });
    const d = wdmg(p);
    channel(W, p, 3, 0.055, (W2) => {
      const a = p.aim + W2.rng.range(-0.55, 0.55), off = W2.rng.range(-70, 70);
      W2.shoot(p, { kind: 'fist', a, speed: 900, dmg: d * 1.5, pierce: 8, life: 0.42, r: 30, kb: 120, x: p.x - Math.sin(p.aim) * off - Math.cos(p.aim) * 30, y: p.y - 16 + Math.cos(p.aim) * off - Math.sin(p.aim) * 30 });
      p.atkN++; p.atkA = p.aim;
    }, (W2) => { if (p.down) return; W2.shoot(p, { kind: 'fist', a: p.aim, speed: 820, dmg: d * 16, pierce: 99, life: 0.75, r: 72, kb: 700, stun: 1.5, aux: 2 }); W2.emit('sh', 20); W2.emit('a', 'boom'); });
  },
  // 少年・雷神全壘打：巨大雷球貫穿全場，同時全畫面落雷
  sn_thunder(W, p) {
    const d = wdmg(p), a = p.aim;
    swing(W, p, a, 190 * p.st.area, 2.8, d * 5, { kb: 800, stun: 0.8, fx: 4 });
    W.shoot(p, { kind: 'thunderball', a, speed: 720, dmg: d * 9, pierce: 99, life: 2.2, r: 48, kb: 400, stun: 1, aux: 1 });
    W.emit('sh', 16);
    channel(W, p, 2.4, 0.07, (W2) => {
      const t = W2.randomEnemies(p.x, p.y, 620, 1)[0];
      const tx = t ? t.x : p.x + W2.rng.range(-420, 420), ty = t ? t.y : p.y + W2.rng.range(-280, 280);
      W2.emit('l', tx | 0, (ty - 460) | 0, tx | 0, ty | 0, 1); W2.aoe(tx, ty, 78, d * 2.6, p, { stun: 0.6, fx: 1 });
    });
  },
  // 嗯雞抖・極光天幕：一道直立的彩虹光幕由左到右橫掃戰場
  ejd_curtain(W, p) {
    const d = wdmg(p), dir = Math.cos(p.aim) >= 0 ? 1 : -1, x0 = p.x - dir * 620, H = 1300;
    W.addZone({ kind: 'beam', owner: p, x: x0, y: p.y - H / 2, a: Math.PI / 2, len: H, w: 120, dur: 2.6, tick: 0.08, dmg: d * 1.5, burst: 1, aux: 1, hitOpt: { kb: 40 },
      upd(W2, z, dt) { z.x = x0 + dir * 1240 * Math.min(1, z.t / z.dur); z.tk -= dt; if (z.tk <= 0) { z.tk += z.tick; W2.zoneTick(z); } } });
    channel(W, p, 2.6, 0.25, (W2) => W2.emit('sh', 5));
  },
  // 營長・燃燒地毯：三排燃燒彈，炸完留下整片火海
  yz_carpet(W, p) {
    const c = clusterOrAhead(W, p, 520, 260), a = p.aim + 1.57, d = wdmg(p) * 9;
    for (let row = -1; row <= 1; row++) for (let i = -3; i <= 3; i++) {
      const x = c.x + Math.cos(a) * i * 84 + Math.cos(p.aim) * row * 115, y = c.y + Math.sin(a) * i * 84 + Math.sin(p.aim) * row * 115;
      W.addZone({ kind: 'airstrike', owner: p, x, y, r: 96, delay: 0.6 + (row + 1) * 0.4 + (i + 3) * 0.06, dur: 1.9 + (row + 1) * 0.4, tick: 9, onStart(W2, z) {
        W2.aoe(z.x, z.y, z.r, d, p, { fx: 1, kb: 160, dot: 16, dotDur: 4 }); W2.emit('sh', 4);
        W2.addZone({ kind: 'fire', owner: p, x: z.x, y: z.y, r: 62, dur: 4.5, tick: 0.4, dmg: d * 0.1, hitOpt: { quiet: true } }); } });
    }
  },
  // 深深・終焉大魔法陣：巨大魔法陣逐層亮起並束縛敵人，最後所有節點噴出光柱
  ss_doom(W, p) {
    const d = wdmg(p), R = 400, x = p.x, y = p.y;
    W.addZone({ kind: 'doomcircle', owner: p, x, y, r: R, dur: 3.9, tick: 0.3, dmg: d * 0.4, hitOpt: { slow: 0.75, slowDur: 0.6, quiet: true },
      onEnd: () => {} });
    channel(W, p, 3.0, 9, () => {}, (W2) => {
      W2.hash.query(x, y, R, (e) => W2.strike(p, e, d * 9, { stun: 2, mark: 4 }));
      for (let i = 0; i < 12; i++) { const a = i * TAU / 12, px = x + Math.cos(a) * R * 0.72, py = y + Math.sin(a) * R * 0.72 * 0.86; W2.emit('l', px | 0, (py - 520) | 0, px | 0, py | 0, 3); W2.aoe(px, py, 90, d * 4, p, { fx: 4 }); }
      W2.emit('l', x | 0, (y - 520) | 0, x | 0, y | 0, 3); W2.emit('sh', 20); W2.emit('a', 'boom');
    });
  },
  // TK哥・幽冥巨口：巨大骷髏把敵人吸過來一口吞下；低血量的一般敵人直接吞噬
  tk_maw(W, p) {
    const c = W.cluster(p.x, p.y, 480, 200) || { x: p.x + Math.cos(p.aim) * 160, y: p.y + Math.sin(p.aim) * 160 }, d = wdmg(p), R = 230;
    W.addZone({ kind: 'maw', owner: p, x: c.x, y: c.y, r: R, delay: 1.1, dur: 1.9, tick: 0.1, pull: 300, dmg: 0, hitOpt: { quiet: true, slow: 0.5, slowDur: 0.3 },
      upd(W2, z, dt) {
        z.tk -= dt;
        if (z.t < z.delay) { if (z.tk <= 0) { z.tk += z.tick; W2.zoneTick(z); } return; }
        if (z.bit) return; z.bit = true;
        W2.hash.query(z.x, z.y, R * 0.8, (e) => { if (!e.def.boss && !e.def.structure && e.hp < e.maxHp * 0.3) W2.killEnemy(e, p); else W2.strike(p, e, d * 4.5, { stun: 1.5 }); });
        W2.emit('sh', 20); W2.emit('a', 'boom'); W2.heal(p, p.st.maxHp * 0.25, p);
      } });
  },
  // 哈基米・浮游砲陣：六把浮游槍繞著自己旋轉齊射
  hjm_array(W, p) {
    addBuff(p, 'storm', { t: 5.2, haste: 0.3, ult: 1 });
    const bits = []; for (let i = 0; i < 6; i++) bits.push(W.addSummon({ kind: 'bit', owner: p, x: p.x, y: p.y, life: 5.3 }));
    let rot = 0, n = 0; const d = wdmg(p);
    channel(W, p, 5.2, 0.045, (W2) => {
      rot += 0.11; n++;
      bits.forEach((b, i) => { const a = rot + i * TAU / 6; b.x = p.x + Math.cos(a) * 74; b.y = p.y - 26 + Math.sin(a) * 52; b.face = Math.cos(a) >= 0 ? 1 : -1; });
      const b = bits[n % 6], t = W2.nearestEnemy(b.x, b.y, 520), a = t ? Math.atan2(t.y - 8 - b.y, t.x - b.x) : rot + (n % 6) * TAU / 6;
      b.st = Math.round((((a % TAU) + TAU) % TAU) / TAU * 255);
      W2.shoot(p, { kind: 'pistol', x: b.x, y: b.y, a, speed: 880, dmg: d * 1.1, life: 0.8, pierce: 2, homing: 3, r: 8 });
    }, () => bits.forEach((b) => { b.dead = true; }));
  },
  // 忘川・萬刃歸宗：三波迴旋刃飛向四面八方再全部吸回
  wc_return(W, p) {
    const d = wdmg(p);
    addBuff(p, 'blade', { t: 3, speed: 0.2, ult: 1 });
    let k = 0;
    channel(W, p, 1.3, 0.42, (W2) => { ring(W2, p, 14, 'glaive', { speed: 620, dmg: d * 0.75, pierce: 99, life: 1.5, ret: true, r: 30, kb: 60 }, k * 0.22); k++; W2.emit('sh', 6); });
  },
  // 哞哞（火箭）・末日審判：超大彈頭從天而降
  mou_doom(W, p) {
    const c = clusterOrAhead(W, p, 520, 240), d = wdmg(p), R = 320;
    W.addZone({ kind: 'airstrike', owner: p, x: c.x, y: c.y, r: R, delay: 1.3, dur: 1.5, tick: 9 });
    lob(W, p, 'nuke', c.x, c.y, 1.3, (W2) => {
      W2.aoe(c.x, c.y, R, d * 5, p, { kb: 500, stun: 1.5, dot: 20, dotDur: 5, fx: 1 }); W2.emit('sh', 24); W2.emit('a', 'boom');
      W2.addZone({ kind: 'mushroom', owner: p, x: c.x, y: c.y, r: R, dur: 2.4, tick: 9, aux: 1 });
      W2.addZone({ kind: 'toxic', owner: p, x: c.x, y: c.y, r: R * 0.8, dur: 6, tick: 0.5, dmg: d * 0.24, hitOpt: { quiet: true, slow: 0.3, slowDur: 0.8 } });
    }, c.x + 80, c.y - 760);
  },
  // 哞哞（攻城甲）・泰坦墜擊：高高跳起砸下，三層衝擊波
  mou_titan(W, p) {
    const a = moveDir(p), d = wdmg(p);
    let tx = p.x, ty = p.y;
    for (let dd = 220; dd >= 0; dd -= 20) { const x = p.x + Math.cos(a) * dd, y = p.y + Math.sin(a) * dd; if (!solidAt(W.L, x, y) && !solidAt(W.L, x + 14, y) && !solidAt(W.L, x - 14, y)) { tx = x; ty = y; break; } }
    p.jump = { t: 0, dur: 0.7, sx: p.x, sy: p.y, tx, ty, h: 190, onLand(W2, q) {
      [[170, 6, 0], [280, 4, 0.22], [390, 2.6, 0.44]].forEach(([r, m, delay]) => W2.addZone({ kind: 'e_slam', owner: q, x: q.x, y: q.y, r, delay, dur: delay + 0.25, tick: 9,
        onStart: (W3, z) => { W3.aoe(z.x, z.y, r, d * m, q, { stun: 1.6, kb: 300, fx: 9 }); W3.emit('r', z.x | 0, z.y | 0, r, 3); W3.emit('sh', 14); } }));
      q.shield = Math.max(q.shield, q.st.maxHp * 0.3);
    } };
  },
  // 賴姐姐・聖光方舟：全隊復活 / 回滿 / 無敵，光鏈灼燒周圍所有敵人
  lj_ark(W, p) {
    for (const q of W.players) { if (q.gone) continue; if (q.down) { W.revive(q, 1, true); W.emit('t', q.x | 0, (q.y - 60) | 0, '聖光方舟！', 2); } W.heal(q, q.st.maxHp, p); q.invuln = Math.max(q.invuln, 4); q.shield = Math.max(q.shield, q.st.maxHp * 0.3); if (q !== p) W.emit('l', p.x | 0, (p.y - 18) | 0, q.x | 0, (q.y - 18) | 0, 6); W.emit('r', q.x | 0, q.y | 0, 140, 2); }
    W.addZone({ kind: 'heal', owner: p, follow: p, r: 250, dur: 8, tick: 0.5, heal: 18, buff: { t: 1, regen: 3 } });
    const d = wdmg(p);
    channel(W, p, 4, 0.2, (W2) => { for (const e of W2.enemiesIn(p.x, p.y, 420).slice(0, 14)) { W2.strike(p, e, d * 2.2, { dot: 20, dotDur: 3, quiet: W2.rng.next() < 0.5 }); W2.emit('l', p.x | 0, (p.y - 18) | 0, e.x | 0, (e.y - e.r * 0.5) | 0, 5); } });
    W.emit('sh', 10);
  },
  // 羊弟弟・烤肉盛宴：把烤肉塔插在地上，肉片不斷削飛出去，塔旁隊友持續回血
  yd_feast(W, p) {
    const s = p.weapons[0].s;
    let x = p.x + Math.cos(p.aim) * 70, y = p.y + Math.sin(p.aim) * 70; if (solidAt(W.L, x, y)) { x = p.x; y = p.y; }
    spawnKebab(W, p, x, y, Object.assign({}, s, { dmg: s.dmg * 1.6, sliceCd: 0.1, towerHeal: 9 }), 10, 0);
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4; const g = W.drop('k', x + Math.cos(a) * 70, y + Math.sin(a) * 70, 30); if (g) { g.src = p; g.buff = 0.2; g.bdmg = 0.15; } }
    allies(W, p, 0, (q) => addBuff(q, 'bbq', { t: 10, dmg: 0.3 }));
    W.emit('sh', 8); W.emit('r', x | 0, y | 0, 200, 2);
  },
  // 跳跳・黑洞舞池：巨型重力球把全場敵人吸成一團後引爆
  tt_dance(W, p) {
    const c = W.cluster(p.x, p.y, 480, 200) || { x: p.x + Math.cos(p.aim) * 150, y: p.y + Math.sin(p.aim) * 150 }, d = wdmg(p);
    W.addZone({ kind: 'gravball', owner: p, x: c.x, y: c.y, r: 360, dur: 3.2, tick: 0.1, pull: 330, dmg: d * 0.12, aux: 1, hitOpt: { quiet: true, slow: 0.6, slowDur: 0.3 },
      onEnd: (W2, g) => { W2.aoe(g.x, g.y, 250, d * 9, p, { fx: 12, kb: 600, stun: 2 }); W2.emit('sh', 22); W2.emit('a', 'boom'); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; W2.aoe(g.x + Math.cos(a) * 160, g.y + Math.sin(a) * 136, 90, d * 2.5, p, { fx: 12 }); } } });
  },
  // 起秋・火箭衝線：數秒內無敵狂飆，衝撞大增、沿路著火，結束時大爆炸；全隊增幅
  qq_finish(W, p) {
    const d = wdmg(p);
    addBuff(p, 'finish', { t: 5, speed: 0.9, ult: 1, onEnd(W2, q) { if (q.down) return; W2.aoe(q.x, q.y, 240, d * 9, q, { kb: 500, stun: 1.5, fx: 12 }); W2.emit('sh', 20); W2.emit('a', 'boom'); } });
    p.invuln = Math.max(p.invuln, 5);
    allies(W, p, 0, (q) => { addBuff(q, 'amp', { t: 8, dmg: 0.5, haste: 0.35, ult: 1 }); W.heal(q, q.st.maxHp * 0.2, p); W.emit('r', q.x | 0, q.y | 0, 110, 1); });
    W.emit('sh', 8);
  },
  // 貓貓蟲・蜂群空投：母艦放出一大群自爆無人機，各自追著敵人俯衝爆炸
  mm_cannon(W, p) {
    const d = wdmg(p), w = p.weapons[0];
    addBuff(p, 'swarm', { t: 4, ult: 1 });
    channel(W, p, 3.6, 0.075, (W2) => {
      const m = w.ms || p, a = W2.rng.range(0, TAU);
      W2.shoot(p, { kind: 'kamikaze', x: m.x + W2.rng.range(-14, 14), y: m.y + 6, a, speed: 430, homing: 7, dmg: d * 0.2, aoe: 66, aoeDmg: d * 0.2, life: 1.8, r: 10, fx: 1, kb: 120 });
    });
    W.emit('sh', 6);
  },
  // 小順子・雙王降臨：獅王出場與虎爺並肩作戰，虎爺同時變得更兇猛
  xs_twin(W, p) {
    const d = wdmg(p);
    addBuff(p, 'twin', { t: 14, ult: 1 });
    minion(W, p, 'lion', p.x + Math.cos(p.aim) * 60, p.y + Math.sin(p.aim) * 60, { life: 14, speed: 330, dmg: d * 2.6, cd: 0.6, aoe: 95, r: 30 });
    allies(W, p, 0, (q) => { W.heal(q, q.st.maxHp * 0.3, p); W.emit('r', q.x | 0, q.y | 0, 100, 2); });
    W.aoe(p.x, p.y, 220, d * 3, p, { stun: 1.5, kb: 300, fx: 9 }); W.emit('sh', 14);
  },
  // 老瑾・土豪金坦克：純金禮車坦克，砲管噴錢袋，一邊開一邊撒錢，靠近的隊友獲得增益
  lk_goldtank(W, p) {
    const d = p.weapons[0].s.boomDmg;
    const tank = W.addSummon({ kind: 'goldtank', owner: p, x: p.x + Math.cos(p.aim) * 80, y: p.y + Math.sin(p.aim) * 80, life: 14, bt: 0.4 });
    tank.ct = 1; tank.at = 0;
    W.addDecoy(tank.x, tank.y, 300, 14, tank);
    tank.upd = (W2, m, dt) => {
      const gx = p.x + Math.cos(p.aim) * 110, gy = p.y + Math.sin(p.aim) * 110, dx = gx - m.x, dy = gy - m.y, dd = Math.hypot(dx, dy) || 1;
      if (dd > 70) { const mv = Math.min(dd - 70, 170 * dt); m.x += dx / dd * mv; m.y += dy / dd * mv; m.st = 1; } else m.st = 0;
      if (Math.abs(dx) > 6) m.face = dx > 0 ? 1 : -1;
      W2.hash.query(m.x, m.y, 60, (e) => { const ot = e.ot || (e.ot = {}); if ((ot.gt || 0) > W2.time) return; ot.gt = W2.time + 0.5; W2.strike(p, e, d * 0.9, { kb: 260, sx: m.x, sy: m.y }); });
      m.bt -= dt; m.ct -= dt; m.at -= dt;
      if (m.bt <= 0) { const c = W2.cluster(m.x, m.y, 480, 100); if (c) { m.bt = 0.75; const tx = c.x, ty = c.y; m.face = tx >= m.x ? 1 : -1; lob(W2, p, 'moneybag', tx, ty, 0.5, (W3) => { W3.aoe(tx, ty, 95, d * 1.5, p, { fx: 1, kb: 220 }); W3.emit('sh', 4); if (W3.rng.chance(0.5)) W3.drop('c', tx, ty, 3); }, m.x + m.face * 40, m.y - 40); } else m.bt = 0.3; }
      if (m.ct <= 0) { m.ct = 1.1; W2.drop('c', m.x + W2.rng.range(-50, 50), m.y + W2.rng.range(-20, 40), 2); }
      if (m.at <= 0) { m.at = 0.5; W2.playersIn(m.x, m.y, 260, (q) => addBuff(q, 'gold', { t: 1.2, dmg: 0.35, haste: 0.2 })); }
    };
    W.emit('sh', 12);
  },
  // 農夫哥哥・真龍吐息：巨龍橫越畫面，沿路噴火並留下燃燒地面；全隊增傷
  nf_breath(W, p) {
    const d = wdmg(p), dir = Math.cos(p.aim) >= 0 ? 1 : -1, x0 = p.x - dir * 760, y0 = p.y;
    let dropT = 0;
    W.addZone({ kind: 'dragonpass', owner: p, x: x0, y: y0, r: 150, a: dir > 0 ? 0 : Math.PI, dur: 2.6, tick: 0.1, dmg: d * 1.4, hitOpt: { dot: 18, dotDur: 4, kb: 60, quiet: false },
      upd(W2, z, dt) {
        z.x = x0 + dir * 1520 * Math.min(1, z.t / z.dur); z.y = y0 + Math.sin(z.t * 3.2) * 60;
        z.tk -= dt; if (z.tk <= 0) { z.tk += z.tick; W2.zoneTick(z); }
        dropT -= dt; if (dropT <= 0) { dropT = 0.22; if (!solidAt(W2.L, z.x, z.y)) W2.addZone({ kind: 'dragonfire', owner: p, x: z.x, y: z.y, r: 84, dur: 4, tick: 0.4, dmg: d * 0.45, hitOpt: { dot: 14, dotDur: 3, quiet: true } }); }
      } });
    allies(W, p, 0, (q) => { addBuff(q, 'judgment', { t: 10, dmg: 0.5, ult: 1 }); W.emit('r', q.x | 0, q.y | 0, 110, 1); });
    channel(W, p, 2.6, 0.3, (W2) => W2.emit('sh', 6));
  },
  // ═════ 一般技能與寶具 ═════
  // ── 老劉 ──
  ll_charge(W, p, dt = 0.22) {
    const a = moveDir(p), f = p.bf;
    dash(p, a, 280 * (1 + (f.ll_dist || 0)), dt, { dmg: wdmg(p) * 2.5 * (1 + (f.ll_dashDmg || 0)), hitR: 60, hitOpt: { kb: 200 }, onEnd: (W2, q) => {
      if (f.ll_spin) { swing(W2, q, q.aim, 150 * q.st.area, TAU, wdmg(q) * f.ll_spin, { kb: 260, fx: 0, stun: f.ll_spin >= 4.5 ? 0.6 : 0 }); W2.emit('sh', 5); }      // 分支：收刀迴旋
      if (f.ll_rush) addBuff(q, 'rush', { t: 3, haste: f.ll_rush, crit: f.ll_rushCrit });
      if (f.ll_inv) q.invuln = Math.max(q.invuln, f.ll_inv);                                                             // 分支：乘勝追擊
    } });
    W.emit('s', p.x | 0, (p.y - 14) | 0, Math.round(a * 100), 150, 200, 0);
  },
  // 分支技能
  ll_charge2(W, p) {      // 衝鋒：二段衝鋒斬
    const a = moveDir(p), len = 280 * (1 + (p.bf.ll_dist || 0)), second = !!p.sk2;
    SKILLS.ll_charge(W, p, 0.44);      // 衝刺時間加倍＝速度減半
    W.addZone({ kind: 'dashtrail', owner: p, x: p.x, y: p.y - 10, a, len, w: 90, r: 40, aux: second ? 1 : 0, dur: 0.8, tick: 9, upd() {} });      // 衝刺殘影（第二段尾端多一個十字斬痕）
    if (!second) { p.sk2 = 1; p.skillCd = 0.6; } else p.sk2 = 0;
  },
  ll_iai(W, p) {          // 劍氣：拔刀斬
    addBuff(p, 'iai', { t: 0.45, speed: -0.6 });
    W.addZone({ kind: 'iaistance', owner: p, follow: p, x: p.x, y: p.y, r: 95, dur: 0.6, tick: 9, upd() {} });      // 腳下的拔刀劍印
    channel(W, p, 0.45, 9, () => {}, (W2) => {
      if (p.down) return;
      const a = p.aim, s = p.weapons[0].s;
      W2.shoot(p, { kind: 'iaiwave', a, speed: 900, dmg: wdmg(p) * 4.5 * (1 + (p.bf.ll_stormDmg || 0)), pierce: 99, life: 1.1, r: 80 * (s.waveR || 1), kb: 260, slow: s.waveSlow || 0, slowDur: 1.5, x: p.x + Math.cos(a) * 30, y: p.y - 14 + Math.sin(a) * 30 });
      swing(W2, p, a, 150 * p.st.area, 2.6, wdmg(p) * 1.5, { kb: 200, fx: 0 });
      W2.emit('sh', 10); W2.emit('a', 'skill');
    });
  },
  ll_dance(W, p) {        // 旋斬：劍舞
    addBuff(p, 'dance', { t: 2, dr: 0.3 });
    W.addZone({ kind: 'swordring', owner: p, follow: p, x: p.x, y: p.y, r: 170 * p.st.area, dur: 2, tick: 9, upd() {} });      // 環繞的劍環
    let n = 0;
    channel(W, p, 2, 0.33, (W2) => {
      const R = 170 * p.st.area; n++;
      W2.hash.query(p.x, p.y, R * 1.5, (e) => { if (e.def.boss || e.def.structure) return; const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1, f = Math.min(Math.max(0, d - 50), 55); e.x += dx / d * f; e.y += dy / d * f; });
      swing(W2, p, p.aim + n * 1.3, R, TAU, wdmg(p) * 0.7, { kb: 0, fx: 0, noFx: true });
    }, (W2) => { if (p.down) return; swing(W2, p, p.aim, 200 * p.st.area, TAU, wdmg(p) * (2.5 + (p.bf.ll_spin || 0)), { kb: 420, stun: 0.5, fx: 0, noFx: true }); W2.addZone({ kind: 'swordburst', owner: p, x: p.x, y: p.y, r: 210 * p.st.area, dur: 0.45, tick: 9, upd() {} }); W2.emit('sh', 8); });
  },
  ll_storm(W, p) {
    const d = wdmg(p) * 2.2 * (1 + (p.bf.ll_stormDmg || 0));
    for (let k = 0; k < 2 + (p.bf.ll_storm || 0); k++) channel(W, p, 0.05 + k * 0.5, 0.04 + k * 0.5, (W2) => { ring(W2, p, 12, 'wave', { speed: 520, dmg: d, pierce: 99, life: 1.1, r: 34, kb: 120 }, k * 0.26); W2.emit('sh', 6); });
  },
  // ── 夏 ──
  xia_whirl(W, p) {
    const wd = p.bf.xia_whirlDur || 3;
    addBuff(p, 'whirl', { t: wd, speed: p.bf.xia_whirlDur ? 0.35 : 0.2 });
    W.addZone({ kind: 'whirl', owner: p, follow: p, r: 135 * p.st.area * (1 + (p.bf.xia_whirlR || 0)), dur: wd, tick: 0.22, dmg: wdmg(p) * 0.55 * (1 + (p.bf.xia_whirlDmg || 0)), hitOpt: { kb: 60 } });
  },
  // 分支技能
  xia_whirl2(W, p) {      // 旋風：颶風斬（會把敵人捲進來）
    const wd = p.bf.xia_whirlDur || 3;
    addBuff(p, 'whirl', { t: wd, speed: 0.35 });
    W.addZone({ kind: 'xia_hurricane', owner: p, follow: p, r: 160 * p.st.area * (1 + (p.bf.xia_whirlR || 0)), dur: wd, tick: 0.22, pull: 150, dmg: wdmg(p) * 0.55 * (1 + (p.bf.xia_whirlDmg || 0)), hitOpt: { kb: 0 } });
  },
  xia_cleave(W, p) {      // 重擊：斷頭斬
    addBuff(p, 'windup', { t: 0.55, speed: -0.6 });
    W.emit('r', p.x | 0, p.y | 0, 80, 1);
    W.addZone({ kind: 'xia_windup', owner: p, follow: p, x: p.x, y: p.y, a: p.aim, r: 150 * p.st.area, dur: 0.55, tick: 9, upd(W2, z) { z.a = p.aim; } });      // 蓄力：前方的預備斬線
    channel(W, p, 0.55, 9, () => {}, (W2) => {
      if (p.down) return;
      const a = p.aim, cx = p.x + Math.cos(a) * 90, cy = p.y + Math.sin(a) * 90;
      W2.hash.query(cx, cy, 150 * p.st.area, (e) => W2.strike(p, e, wdmg(p) * 6 * (e.def.boss || e.elite ? 1.5 : 1), { kb: 320, stun: 1, sx: p.x, sy: p.y }));
      swing(W2, p, a, 190 * p.st.area, 2.2, wdmg(p) * 0.5, { kb: 0, fx: 0, noFx: true });
      W2.addZone({ kind: 'xia_crater', owner: p, x: cx, y: cy, a, r: 150 * p.st.area, dur: 1.1, tick: 9, upd() {} });      // 斧落：地面劈裂
      W2.addZone({ kind: 'xia_chop', owner: p, x: cx, y: cy, a, r: 150 * p.st.area, dur: 0.35, tick: 9, upd() {} });       // 斧落：巨大劈砍軌跡
      W2.emit('a', 'boom'); W2.emit('sh', 14);
    });
  },
  xia_roar(W, p) {        // 蠻牛：戰吼
    W.aoe(p.x, p.y, 210 * p.st.area, wdmg(p) * 1.5, p, { kb: 520, stun: 0.6, fx: 5, noFx: true });
    W.heal(p, p.st.maxHp * 0.15, p);
    addBuff(p, 'roar', { t: 4, dr: 0.4 });
    W.addZone({ kind: 'xia_roarwave', owner: p, x: p.x, y: p.y, r: 210 * p.st.area, dur: 0.55, tick: 9, upd() {} });      // 吼聲衝擊波
    W.addZone({ kind: 'xia_roaraura', owner: p, follow: p, x: p.x, y: p.y, r: 66, dur: 4, tick: 9, upd() {} });               // 4 秒減傷期間的蠻牛印
    W.emit('a', 'boom');
    W.emit('r', p.x | 0, p.y | 0, 210, 1); W.emit('sh', 10);
  },
  xia_quake(W, p) {
    const x = p.x + Math.cos(p.aim) * 90, y = p.y + Math.sin(p.aim) * 90;
    W.addZone({ kind: 'e_slam', owner: p, x, y, r: 300, dur: 0.45, delay: 0.4, tick: 9, onStart(W2) {
      W2.aoe(x, y, 300, wdmg(p) * 9 * (1 + (p.bf.xia_quake || 0)), p, { stun: 2 + (p.bf.xia_quakeStun || 0), kb: 300, fx: 9 }); W2.emit('sh', 18);
      W2.addZone({ kind: 'crack', owner: p, x, y, r: 300, dur: 3.5, tick: 9 });
      for (let i = 0; i < 3; i++) { const a = i * TAU / 3; W2.addZone({ kind: 'fire', owner: p, x: x + Math.cos(a) * 140, y: y + Math.sin(a) * 140, r: 72, dur: 4, tick: 0.4, dmg: wdmg(p) * 0.3, hitOpt: { quiet: true } }); }
    } });
  },
  // ── 狗企 ──
  gq_stealth(W, p) {
    const st = p.bf.gq_stealth || 3;
    p.stealth = st; addBuff(p, 'stealth', { t: st + 1.5, speed: 0.4, dmg: 1 + (p.bf.gq_stab || 0) });
    W.emit('r', p.x | 0, p.y | 0, 60, 0);
  },
  // 分支技能
  gq_burst(W, p) {        // 劇毒：毒爆
    const s = p.weapons[0].s, ts = W.enemiesIn(p.x, p.y, 320).filter((e) => e.dotT > 0).slice(0, 10);
    for (const e of ts) { W.aoe(e.x, e.y, 75 * p.st.area, wdmg(p) * 2.6, p, { fx: 3, dot: s.dot, dotEl: 2, dotDur: s.dotDur, noFx: true }); W.addZone({ kind: 'gq_toxburst', owner: p, x: e.x, y: e.y, r: 75 * p.st.area, dur: 0.6, tick: 9, upd() {} }); }      // 每隻中毒的敵人炸出毒液
    W.aoe(p.x, p.y, 200 * p.st.area, wdmg(p) * 1.2, p, { fx: 3, dot: s.dot, dotEl: 2, dotDur: s.dotDur, noFx: true });
    W.addZone({ kind: 'gq_toxring', owner: p, x: p.x, y: p.y, r: 200 * p.st.area, dur: 0.8, tick: 9, upd() {} });      // 向外擴散的毒氣環
    W.emit('a', ts.length ? 'boom' : 'ehit');
    W.emit('sh', ts.length ? 10 : 4);
  },
  gq_blink(W, p) {        // 暗殺：瞬身暗殺
    const near = (l) => l.slice().sort((a, b) => dist2(p.x, p.y, a.x, a.y) - dist2(p.x, p.y, b.x, b.y))[0];
    const t = near(W.enemiesIn(p.x, p.y, 520).filter((e) => e.def.boss || e.elite)) || W.nearestEnemy(p.x, p.y, 520);
    if (t) {
      const a = Math.atan2(t.y - p.y, t.x - p.x), d = t.r + 26, x = t.x - Math.cos(a) * d, y = t.y - Math.sin(a) * d, ox = p.x, oy = p.y;
      W.emit('r', p.x | 0, p.y | 0, 60, 0);
      if (!solidAt(W.L, x, y) && !solidAt(W.L, x + 14, y) && !solidAt(W.L, x - 14, y)) { p.x = x; p.y = y; }
      p.aim = a; p.invuln = Math.max(p.invuln, 0.4);
      W.strike(p, t, wdmg(p) * 6 * (1 + (p.bf.gq_stab || 0)), { crit: true, kb: 120, sx: p.x, sy: p.y });
      swing(W, p, a, 110 * p.st.area, 2.4, wdmg(p) * 1.5, { kb: 80, fx: 0, crit: true, noFx: true });
      W.addZone({ kind: 'gq_puff', owner: p, x: ox, y: oy, r: 62, dur: 0.55, tick: 9, upd() {} });      // 原地留下一團煙
      const bl = Math.hypot(p.x - ox, p.y - oy); if (bl > 20) W.addZone({ kind: 'gq_blinkline', owner: p, x: ox, y: oy - 14, a: Math.atan2(p.y - oy, p.x - ox), len: bl, w: 46, r: 30, dur: 0.4, tick: 9, upd() {} });      // 瞬移殘影
      W.addZone({ kind: 'gq_stab', owner: p, x: t.x, y: t.y, a, r: t.r + 46, dur: 0.42, tick: 9, upd() {} });      // 必殺十字斬
      W.emit('a', 'crit');
    }
    const st = (p.bf.gq_stealth || 3) - 1;
    p.stealth = st; addBuff(p, 'stealth', { t: st + 1.5, speed: 0.4, dmg: 1 + (p.bf.gq_stab || 0) });
    W.emit('r', p.x | 0, p.y | 0, 60, 0);
  },
  gq_call(W, p) {         // 鼠群：鼠群突襲
    for (let i = 0; i < 5; i++) { const a = i * TAU / 5; minion(W, p, 'rat', p.x + Math.cos(a) * 46, p.y + Math.sin(a) * 46, { life: 8, speed: 320, dmg: wdmg(p) * 0.9, cd: 0.5, dot: 8 }); W.addZone({ kind: 'gq_puff', owner: p, x: p.x + Math.cos(a) * 46, y: p.y + Math.sin(a) * 46, r: 30, aux: 1, dur: 0.5, tick: 9, upd() {} }); }
    W.addZone({ kind: 'gq_manhole', owner: p, x: p.x, y: p.y, r: 80, dur: 1.4, tick: 9, upd() {} });      // 腳下的人孔蓋掀開，老鼠從裡面竄出
    W.emit('r', p.x | 0, p.y | 0, 90, 0);
  },
  gq_empire(W, p) {
    W.addZone({ kind: 'garbage', owner: p, x: p.x, y: p.y, r: 250, dur: 10, tick: 0.5, dmg: wdmg(p) * 0.9, hitOpt: { slow: 0.5, slowDur: 0.8, dot: 10, dotEl: 2, dotDur: 3, quiet: true } });
    const rn = p.bf.gq_rats || 14;
    for (let i = 0; i < rn; i++) { const a = i * TAU / rn, d = 50 + (i % 3) * 34; minion(W, p, 'rat', p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, { life: p.bf.gq_rats ? 16 : 12, speed: 300, dmg: wdmg(p) * 0.9, cd: 0.5, dot: 8 }); }
    W.emit('sh', 10);
  },
  // ── 庭哥 ──
  tg_dash(W, p) {
    dash(p, moveDir(p), 200, 0.16, { dmg: wdmg(p) * 3 * (1 + (p.bf.tg_dashDmg || 0)), hitR: 52, hitOpt: { kb: 120, stun: 0.5 } });
    p.invuln = Math.max(p.invuln, 0.8 * (1 + (p.bf.tg_inv || 0)));
    addBuff(p, 'focus', Object.assign({ t: 2.5, haste: 0.35 }, p.bf.tg_counter ? { dr: p.bf.tg_counter } : null));
  },
  // 分支技能
  tg_dash2(W, p) {        // 閃身：連閃
    W.addZone({ kind: 'tg_blur', owner: p, x: p.x, y: p.y - 12, a: moveDir(p), len: 200, w: 78, r: 40, aux: p.sk2 ? 1 : 0, dur: 0.45, tick: 9, upd() {} });      // 閃身殘影（第二段更大、紅白反轉）
    SKILLS.tg_dash(W, p);
    if (!p.sk2) { p.sk2 = 1; p.skillCd = 0.4; } else p.sk2 = 0;
  },
  tg_barrage(W, p) {      // 連打：百裂拳
    addBuff(p, 'barrage', { t: 1.5, speed: -0.35, dr: 0.3 });
    W.addZone({ kind: 'tg_barrage', owner: p, follow: p, x: p.x, y: p.y, a: p.aim, r: 120 * p.st.area, dur: 1.5, tick: 9, upd(W2, z) { z.a = p.aim; if (p.down) z.dead = true; } });      // 前方的連打拳影
    let n = 0;
    channel(W, p, 1.5, 0.125, (W2) => {
      n++; const sa = p.aim + (n % 2 ? 0.25 : -0.25), sd = 120 * p.st.area * (0.55 + (n % 3) * 0.12);
      swing(W2, p, sa, 120 * p.st.area, 1.5, wdmg(p) * 1.2, { kb: 40, fx: 5, noFx: true });
      W2.addZone({ kind: 'tg_pow', owner: p, x: p.x + Math.cos(sa) * sd, y: p.y - 14 + Math.sin(sa) * sd, r: 30 + (n % 3) * 7, dur: 0.2, tick: 9, upd() {} }); W2.emit('a', 'punch');      // 每一拳的命中爆點
      if (n % 4 === 0) W2.emit('sh', 3);
    });
  },
  tg_slam(W, p) {         // 重拳：崩山
    addBuff(p, 'windup', { t: 0.4, speed: -0.6 });
    W.addZone({ kind: 'tg_fistdrop', owner: p, follow: p, x: p.x, y: p.y, r: 220 * p.st.area, dur: 0.4, tick: 9, upd() {} });      // 蓄力：巨拳從天而降
    channel(W, p, 0.4, 9, () => {}, (W2) => {
      if (p.down) return;
      const s = p.weapons[0].s;
      W2.aoe(p.x, p.y, 220 * p.st.area, wdmg(p) * 5, p, { kb: 420, stun: 1 + (s.comboStun || 0) * 0.5, fx: 5, noFx: true });
      W2.addZone({ kind: 'tg_quake', owner: p, x: p.x, y: p.y, r: 220 * p.st.area, dur: 0.9, tick: 9, upd() {} }); W2.emit('a', 'boom');      // 捶地：裂地衝擊波
      W2.emit('r', p.x | 0, p.y | 0, (220 * p.st.area) | 0, 1); W2.emit('sh', 14);
    });
  },
  tg_limit(W, p) {
    addBuff(p, 'limit', { t: 8, haste: 1.2, speed: 0.3, dmg: 0.5, ult: 1, onEnd(W2, q) { if (q.down) return; W2.aoe(q.x + Math.cos(q.aim) * 60, q.y + Math.sin(q.aim) * 60, 230 * (1 + (q.bf.tg_finish || 0)), wdmg(q) * 22 * (1 + (q.bf.tg_finish || 0)), q, { kb: 600, stun: 1.5, fx: 9 }); W2.emit('sh', 20); } });
    W.emit('r', p.x | 0, p.y | 0, 200, 1);
  },
  // ── 少年 ──
  sn_homerun(W, p) {
    swing(W, p, p.aim, 160 * p.st.area, p.bf.sn_spin ? TAU : 2.6, wdmg(p) * 4 * (1 + (p.bf.sn_spinDmg || 0)), { kb: 750, stun: p.bf.sn_spin || 0.6, fx: 4 });
    const bn = p.bf.sn_balls || 3;
    for (let i = 0; i < bn; i++) W.shoot(p, { kind: 'baseball', a: p.aim + (i - (bn - 1) / 2) * (bn > 3 ? 1.1 / (bn - 1) : 0.22), speed: 820, dmg: wdmg(p) * 2.2, bounce: 4, life: 1.4, r: 10, kb: 200 });
    W.emit('sh', 8);
  },
  // 分支技能
  sn_double(W, p) {       // 全壘打：左右開弓
    SKILLS.sn_homerun(W, p);
    W.addZone({ kind: 'sn_batarc', owner: p, follow: p, x: p.x, y: p.y, a: p.aim, r: 160 * p.st.area, aux: p.bf.sn_spin ? 2 : 0, dur: 0.38, tick: 9, upd() {} });      // 第一棒：雷電揮擊弧
    channel(W, p, 0.4, 9, () => {}, (W2) => { if (p.down) return; p.aim += p.bf.sn_spin ? 0 : Math.PI; SKILLS.sn_homerun(W2, p); W2.addZone({ kind: 'sn_batarc', owner: p, follow: p, x: p.x, y: p.y, a: p.aim, r: 160 * p.st.area, aux: p.bf.sn_spin ? 3 : 1, dur: 0.38, tick: 9, upd() {} }); });      // 第二棒：反手（鏡像）
  },
  sn_magic(W, p) {        // 鐵球：魔球
    const s = p.weapons[0].s, bn = p.bf.sn_balls || 3;
    W.shoot(p, { kind: 'sn_magicball', a: p.aim, speed: 720, dmg: wdmg(p) * 5 * (s.ballDmg || 1), pierce: 99, life: 1.5, r: 30, kb: 260, stun: 0.6 + (s.ballStun || 0) });
    for (let i = 0; i < bn; i++) W.shoot(p, { kind: 'baseball', a: p.aim + (i - (bn - 1) / 2) * (bn > 3 ? 1.1 / (bn - 1) : 0.22), speed: 820, dmg: wdmg(p) * 1.6, bounce: 4 + (s.ballBounce || 0), life: 1.4, r: 10, kb: 200, stun: s.ballStun || 0 });
    W.emit('sh', 8);
  },
  sn_frenzy(W, p) {       // 暴走：狂暴
    addBuff(p, 'frenzy', { t: 5, haste: 0.5, speed: 0.2 });
    W.addZone({ kind: 'sn_rage', owner: p, follow: p, x: p.x, y: p.y, r: 58, dur: 5, tick: 9, upd() {} });           // 5 秒狂暴：腳下的雷電王冠
    W.addZone({ kind: 'sn_rageburst', owner: p, follow: p, x: p.x, y: p.y, r: 130, dur: 0.5, tick: 9, upd() {} });   // 爆發瞬間
    W.emit('a', 'zap');
    W.emit('r', p.x | 0, p.y | 0, 120, 1);
  },
  sn_slam(W, p) {
    channel(W, p, p.bf.sn_slam || 3, 0.075, (W2) => {
      const t = W2.randomEnemies(p.x, p.y, 560, 1)[0];
      const tx = t ? t.x : p.x + W2.rng.range(-380, 380), ty = t ? t.y : p.y + W2.rng.range(-260, 260);
      lob(W2, p, 'baseball', tx, ty, 0.35, (W3) => W3.aoe(tx, ty, 80, wdmg(p) * 3.4, p, { kb: 260, fx: 1 }), tx + W2.rng.range(-60, 60), ty - 500);
    });
  },
  // ── 嗯雞抖 ──
  ejd_charge(W, p) {
    W.shoot(p, { kind: 'laserbolt', a: p.aim, speed: 620, dmg: wdmg(p) * 6, aoe: 150 * p.st.area, aoeDmg: wdmg(p) * 14, life: 1.2, r: 18, fx: 10, kb: 200 });
    W.emit('sh', 6);
  },
  ejd_aurora(W, p) {
    addBuff(p, 'aurora', { t: 4, ult: 1 });
    W.addZone({ kind: 'beam', owner: p, follow: p, oy: -16, a: p.aim, len: 820, w: 72, dur: 4, tick: 0.1, dmg: wdmg(p) * 3, burst: 1, aux: 1, turn: 2.6, upd: beamUpd });
    channel(W, p, 4, 0.25, (W2) => W2.emit('sh', 4));
  },
  // ── 營長 ──
  yz_suppress(W, p) { addBuff(p, 'suppress', { t: 4, haste: 0.01 }); const w = p.weapons[0]; w.heat = 1; },
  yz_airstrike(W, p) {
    const c = clusterOrAhead(W, p, 520, 260), a = p.aim + 1.57, d = wdmg(p) * 26;
    for (let row = -1; row <= 1; row++) for (let i = -3; i <= 3; i++) {
      const x = c.x + Math.cos(a) * i * 82 + Math.cos(p.aim) * row * 112, y = c.y + Math.sin(a) * i * 82 + Math.sin(p.aim) * row * 112;
      W.addZone({ kind: 'airstrike', owner: p, x, y, r: 98, delay: 0.7 + (row + 1) * 0.35 + Math.abs(i) * 0.05, dur: 1.9, tick: 9, onStart(W2, z) { W2.aoe(z.x, z.y, z.r, d, p, { fx: 1, kb: 200 }); W2.emit('sh', 5); } });
    }
  },
  // ── 深深 ──
  ss_bind(W, p) {
    const c = clusterOrAhead(W, p, 520);
    W.addZone({ kind: 'runebig', owner: p, x: c.x, y: c.y, r: 175 * p.st.area, delay: 0.4, dur: 3.2, tick: 0.4, dmg: wdmg(p) * 0.8, hitOpt: { stun: 0.5, slow: 0.6, slowDur: 1 } });
  },
  ss_seal(W, p) {
    p.stealth = 6; addBuff(p, 'shadow', { t: 6, speed: 0.25, ult: 1 });
    const z = W.addZone({ kind: 'seal', owner: p, follow: p, r: 330, dur: 6, tick: 0.5, dmg: 0, hitOpt: { slow: 0.4, slowDur: 0.8, quiet: true } });
    channel(W, p, 6, 0.16, (W2) => {
      const t = W2.randomEnemies(p.x, p.y, z.r, 1)[0];
      const x = t ? t.x : p.x + W2.rng.range(-240, 240), y = t ? t.y : p.y + W2.rng.range(-240, 240);
      W2.emit('l', x | 0, (y - 460) | 0, x | 0, y | 0, 3);
      W2.aoe(x, y, 75, wdmg(p) * 4.5, p, { fx: 4 });
    });
  },
  // ── TK哥 ──
  tk_hole(W, p) {
    const c = clusterOrAhead(W, p, 520);
    W.addZone({ kind: 'blackhole', owner: p, x: c.x, y: c.y, r: 190 * p.st.area, dur: 4, tick: 0.1, pull: 210, dmg: wdmg(p) * 0.16, hitOpt: { quiet: true },
      onEnd(W2, z) { W2.aoe(z.x, z.y, z.r * 0.8, wdmg(p) * 9, p, { fx: 11, kb: 300 }); W2.emit('sh', 10); } });
  },
  tk_zero(W, p) {
    const targets = W.enemiesIn(p.x, p.y, 720).slice();
    W.addZone({ kind: 'zero', owner: p, follow: p, r: 720, dur: 3.2, tick: 9 });
    for (const e of targets) { e.mark = 4; e.cnt = 3; }
    let n = 3;
    channel(W, p, 3.1, 1, (W2) => {
      n--;
      for (const e of targets) { if (e.dead) continue; e.cnt = n; if (n > 0) W2.emit('t', e.x | 0, (e.y - 30) | 0, String(n), 4); else { W2.emit('b', e.x | 0, e.y | 0, 50, 11); W2.strike(p, e, wdmg(p) * 12 + (e.def.boss || e.elite ? 0 : e.maxHp * 0.3), { quiet: false }); } }
      if (n <= 0) W2.emit('sh', 16);
    });
  },
  // ── 飛姐 ──
  fj_fan(W, p) {
    const ts = W.enemiesIn(p.x, p.y, 560).slice().sort((a, b) => dist2(p.x, p.y, a.x, a.y) - dist2(p.x, p.y, b.x, b.y)).slice(0, p.bf.fj_fan || 6);
    ts.forEach((e) => { W.emit('l', p.x | 0, (p.y - 16) | 0, e.x | 0, e.y | 0, 0); W.strike(p, e, wdmg(p) * 2.2 * (1 + (p.bf.fj_fanDmg || 0)), { crit: true, kb: 150 }); });
    const w = p.weapons[0]; w.reload = 0; w.ammo = w.s.mag;
  },
  // 分支技能
  fj_fan2(W, p) {         // 快槍：連環快拔
    const marks = (W2, aux) => {      // 純視覺：腳下的扇形槍火 + 每個目標身上的命中爆點（目標挑法與 fj_fan 相同）
      W2.addZone({ kind: 'fj_fanfire', owner: p, follow: p, x: p.x, y: p.y, r: 84, aux, dur: 0.3, tick: 9, upd() {} });
      W2.enemiesIn(p.x, p.y, 560).slice().sort((a, b) => dist2(p.x, p.y, a.x, a.y) - dist2(p.x, p.y, b.x, b.y)).slice(0, p.bf.fj_fan || 6)
        .forEach((e) => W2.addZone({ kind: 'fj_hit', owner: p, x: e.x, y: e.y - e.r * 0.5, r: 30, aux, dur: 0.3, tick: 9, upd() {} }));
    };
    marks(W, 0); SKILLS.fj_fan(W, p);
    channel(W, p, 0.3, 9, () => {}, (W2) => { if (!p.down) { marks(W2, 1); SKILLS.fj_fan(W2, p); } });
  },
  fj_pierce(W, p) {       // 狙擊：穿甲狙擊
    addBuff(p, 'aimshot', { t: 0.5, speed: -0.5 });
    W.emit('r', p.x | 0, p.y | 0, 70, 0);
    W.addZone({ kind: 'fj_aim', owner: p, follow: p, oy: -14, x: p.x, y: p.y - 14, a: p.aim, len: 300, w: 20, r: 20, dur: 0.5, tick: 9, upd(W2, z) {      // 瞄準雷射 + 狙擊鏡（純視覺，跟著預計目標轉）
      const e = W2.enemiesIn(p.x, p.y, 800).filter((q) => q.def.boss || q.elite).sort((a, b) => dist2(p.x, p.y, a.x, a.y) - dist2(p.x, p.y, b.x, b.y))[0] || W2.nearestEnemy(p.x, p.y, 800);
      if (e) { z.a = Math.atan2(e.y - z.y, e.x - z.x); z.len = Math.max(40, Math.hypot(e.x - z.x, e.y - z.y)); } else { z.a = p.aim; z.len = 300; }
    } });
    channel(W, p, 0.5, 9, () => {}, (W2) => {
      if (p.down) return;
      const near = (l) => l.slice().sort((a, b) => dist2(p.x, p.y, a.x, a.y) - dist2(p.x, p.y, b.x, b.y))[0];
      const t = near(W2.enemiesIn(p.x, p.y, 800).filter((e) => e.def.boss || e.elite)) || W2.nearestEnemy(p.x, p.y, 800);
      const x0 = p.x, y0 = p.y - 14, a = t ? Math.atan2(t.y - y0, t.x - x0) : p.aim, len = 900;
      W2.lineHits(x0, y0, a, len, 34, (e) => W2.strike(p, e, wdmg(p) * 6 * (e.def.boss || e.elite ? 1.6 : 1), { crit: true, kb: 220, sx: p.x, sy: p.y }));
      W2.emit('l', x0 | 0, y0 | 0, (x0 + Math.cos(a) * len) | 0, (y0 + Math.sin(a) * len) | 0, 4); W2.emit('sh', 9);
      W2.addZone({ kind: 'fj_shot', owner: p, x: x0, y: y0, a, len, w: 34, r: 20, dur: 0.45, tick: 9, upd() {} });      // 穿甲彈道
    });
  },
  fj_bomb(W, p) {         // 爆裂彈：定時炸彈
    const ts = W.enemiesIn(p.x, p.y, 520).slice().sort((a, b) => dist2(p.x, p.y, a.x, a.y) - dist2(p.x, p.y, b.x, b.y)).slice(0, 5), s = p.weapons[0].s;
    ts.forEach((e, i) => {
      W.emit('l', p.x | 0, (p.y - 16) | 0, e.x | 0, e.y | 0, 0);
      const z = W.addZone({ kind: 'fj_bombmark', owner: p, x: e.x, y: e.y, r: e.r + 14, dur: 0.7 + i * 0.14, tick: 9, upd(W2, zz) { if (!e.dead) { zz.x = e.x; zz.y = e.y; } },
        onEnd(W2, zz) { W2.aoe(zz.x, zz.y, 100 * p.st.area, wdmg(p) * 3, p, { fx: 1, kb: 160, stun: s.hitStun || 0, dot: s.dot, dotEl: s.dotEl, dotDur: s.dotDur, noFx: true }); W2.addZone({ kind: 'fj_blast', owner: p, x: zz.x, y: zz.y, r: 100 * p.st.area, dur: 0.5, tick: 9, upd() {} }); W2.emit('a', 'boom'); W2.emit('sh', 4); } });
    });
  },
  fj_eye(W, p) {
    const ts = W.enemiesIn(p.x, p.y, 700).slice(0, 40);
    for (const e of ts) { e.mark = 3; e.slowF = 0.7; e.slowT = 1.6; W.emit('t', e.x | 0, (e.y - 26) | 0, '✛', 3); }
    let i = 0;
    channel(W, p, 1.2 + ts.length * 0.04 + 0.1, 0.04, (W2, z) => {
      if (z.t < 1.2) return;
      const e = ts[i++];
      if (!e || e.dead) return;
      W2.emit('l', p.x | 0, (p.y - 16) | 0, e.x | 0, e.y | 0, 0);
      W2.strike(p, e, wdmg(p) * 9 * (1 + (p.bf.fj_eye || 0)), { crit: true });
      W2.emit('sh', 2);
    });
  },
  // ── 哈吉米 ──
  hjm_roll(W, p) { dash(p, moveDir(p), 180, 0.22, {}); addBuff(p, 'roll', { t: 3.2, haste: 0.6 }); },
  hjm_storm(W, p) {
    addBuff(p, 'storm', { t: 6, haste: 0.5, ult: 1 });
    let off = 0;
    channel(W, p, 6, 0.22, (W2) => { off += 0.19; ring(W2, p, 14, 'pistol', { speed: 760, dmg: wdmg(p) * 1.5, life: 0.8, pierce: 1, r: 7, y: p.y - 14 }, off); });
  },
  // ── 望川 ──
  wc_ring(W, p) { ring(W, p, 16, 'knife', { speed: 700, dmg: wdmg(p) * 1.8, pierce: 99, life: 0.7, ret: true, r: 8 }, p.aim); },
  wc_storm(W, p) {
    addBuff(p, 'blade', { t: 5, speed: 0.2, ult: 1 });
    W.addZone({ kind: 'whirl', owner: p, follow: p, r: 190, dur: 5, tick: 0.16, dmg: wdmg(p) * 0.9, aux: 1, hitOpt: { kb: 30, quiet: true } });
    let off = 0;
    channel(W, p, 5, 0.3, (W2) => { off += 0.4; ring(W2, p, 8, 'knife', { speed: 760, dmg: wdmg(p) * 1.4, pierce: 6, life: 0.7, r: 8 }, off); });
  },
  // ── 賴姐姐 ──
  lj_aid(W, p) {
    allies(W, p, 520, (q) => { W.heal(q, q.st.maxHp * 0.35, p); addBuff(q, 'aid', { t: 4, regen: q.st.maxHp * 0.03 }); if (q !== p) W.emit('l', p.x | 0, (p.y - 16) | 0, q.x | 0, (q.y - 16) | 0, 2); W.emit('r', q.x | 0, q.y | 0, 60, 2); });
  },
  lj_revive(W, p) {
    for (const q of W.players) { if (q.gone) continue; if (q.down) { W.revive(q, 0.6, true); W.emit('t', q.x | 0, (q.y - 60) | 0, '起死回生！', 2); } W.heal(q, q.st.maxHp, p); q.invuln = Math.max(q.invuln, 3); W.emit('r', q.x | 0, q.y | 0, 120, 2); }
    W.addZone({ kind: 'heal', owner: p, follow: p, r: 230, dur: 8, tick: 0.5, heal: 14, buff: { t: 1, regen: 2 } });
  },
  // ── 羊弟弟 ──
  yd_party(W, p) {
    W.addZone({ kind: 'grill', owner: p, x: p.x, y: p.y, r: 155 * p.st.area, dur: 8, tick: 0.5, dmg: wdmg(p) * 0.5, heal: 7, buff: { t: 1, haste: 0.2 }, hitOpt: { dot: 8, dotDur: 2, quiet: true } });
  },
  yd_inferno(W, p) {
    W.addZone({ kind: 'fire', owner: p, x: p.x, y: p.y, r: 280, dur: 7, tick: 0.4, dmg: wdmg(p) * 1.5, aux: 1, hitOpt: { dot: 14, dotDur: 3, quiet: true } });
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6; const g = W.drop('k', p.x + Math.cos(a) * 80, p.y + Math.sin(a) * 80, 30); if (g) { g.src = p; g.buff = 0.2; g.bdmg = 0.15; } }
    allies(W, p, 0, (q) => addBuff(q, 'bbq', { t: 10, dmg: 0.4 }));
    W.emit('sh', 10);
  },
  // ── ALLEN ──
  al_freeze(W, p) {
    W.hash.query(p.x, p.y, 260 * p.st.area, (e) => W.strike(p, e, wdmg(p) * 2, { stun: 2.8, mark: 4 }));
    W.emit('r', p.x | 0, p.y | 0, (260 * p.st.area) | 0, 3);
  },
  al_buddha(W, p) {
    W.addZone({ kind: 'bell', owner: p, follow: p, r: 800, dur: 2, tick: 9 });
    W.hash.query(p.x, p.y, 800, (e) => W.strike(p, e, wdmg(p) * 14, { stun: 5, mark: 5 }));
    allies(W, p, 0, (q) => { q.shield = Math.max(q.shield, 40 + q.st.maxHp * 0.3 * p.st.heal); addBuff(q, 'buddha', { t: 6, regen: 4 }); W.emit('r', q.x | 0, q.y | 0, 80, 3); });
    W.emit('sh', 14);
  },
  // ── 跳跳 ──
  tt_leap(W, p) {
    const a = moveDir(p);
    let tx = p.x, ty = p.y;
    for (let d = 250; d >= 0; d -= 25) { const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d; if (!solidAt(W.L, x, y) && !solidAt(W.L, x + 12, y) && !solidAt(W.L, x - 12, y)) { tx = x; ty = y; break; } }
    p.jump = { t: 0, dur: 0.5, sx: p.x, sy: p.y, tx, ty, h: 90, onLand(W2, q) {
      const w = q.weapons[0];
      W2.aoe(q.x, q.y, 135 * q.st.area, w.s.dmg * 1.6, q, { stun: 1, kb: 260, fx: 5 }); W2.emit('sh', 8);
      for (let i = 0; i < 5; i++) { const an = i * TAU / 5 + 0.3, x = q.x + Math.cos(an) * 85, y = q.y + Math.sin(an) * 85; if (!solidAt(W2.L, x, y)) (w.mines || (w.mines = [])).push(plantMine(W2, q, x, y, w.s)); }
    } };
  },
  tt_party(W, p) {
    addBuff(p, 'party', { t: 4, speed: 0.3, ult: 1 });
    channel(W, p, 4, 0.11, (W2) => {
      const t = W2.rng.chance(0.7) ? W2.randomEnemies(p.x, p.y, 440, 1)[0] : null;
      const a = W2.rng.range(0, TAU), d = W2.rng.range(60, 420);
      const tx = t ? t.x : p.x + Math.cos(a) * d, ty = t ? t.y : p.y + Math.sin(a) * d;
      lob(W2, p, 'grenade', tx, ty, 0.5, (W3) => { W3.aoe(tx, ty, 105, wdmg(p) * 2.6, p, { fx: 12, kb: 200 }); W3.emit('sh', 3); });
    });
  },
  // ── 哞哞 ──
  mou_ram(W, p) {
    dash(p, moveDir(p), 300, 0.3, { dmg: 60 + wdmg(p) * 1.5, hitR: 64, hitOpt: { kb: 520, stun: 0.8 } });
    W.emit('sh', 6);
  },
  mou_barrage(W, p) {
    const d = 55 + wdmg(p) * 1.6;
    channel(W, p, 3.5, 0.09, (W2) => {
      const t = W2.randomEnemies(p.x, p.y, 560, 1)[0];
      const tx = t ? t.x : p.x + W2.rng.range(-380, 380), ty = t ? t.y : p.y + W2.rng.range(-260, 260);
      lob(W2, p, 'missile', tx, ty, 0.4, (W3) => { W3.aoe(tx, ty, 95, d, p, { kb: 240, fx: 1 }); W3.emit('sh', 3); }, tx + W2.rng.range(-60, 60), ty - 480);
    });
  },
  // ── 老瑾 ──
  lk_cash(W, p) {
    const s = p.weapons[0].s;
    for (let i = 0; i < 3; i++) { const a = p.aim + i * TAU / 3, x = p.x + Math.cos(a) * 150, y = p.y + Math.sin(a) * 150; throwDecoy(W, p, solidAt(W.L, x, y) ? p.x : x, solidAt(W.L, x, y) ? p.y : y, s, true); }
    W.emit('r', p.x | 0, p.y | 0, 220, 1);
  },
  lk_tank(W, p) {
    const d = p.weapons[0].s.boomDmg;
    const tank = W.addSummon({ kind: 'tank', owner: p, x: p.x + Math.cos(p.aim) * 70, y: p.y + Math.sin(p.aim) * 70, life: 12, bt: 0.4 });
    W.addDecoy(tank.x, tank.y, 300, 12, tank);
    tank.upd = (W2, m, dt) => {
      const tgt = W2.nearestEnemy(m.x, m.y, 460);
      const gx = p.x + Math.cos(p.aim) * 90, gy = p.y + Math.sin(p.aim) * 90, dx = gx - m.x, dy = gy - m.y, dd = Math.hypot(dx, dy) || 1;
      if (dd > 60) { const mv = Math.min(dd - 60, 150 * dt); m.x += dx / dd * mv; m.y += dy / dd * mv; m.st = 1; } else m.st = 0;
      if (tgt) m.face = tgt.x > m.x ? 1 : -1;
      m.bt -= dt;
      if (tgt && m.bt <= 0) { m.bt = 0.7; W2.shoot(p, { kind: 'missile', x: m.x, y: m.y - 16, a: Math.atan2(tgt.y - m.y, tgt.x - m.x), speed: 520, dmg: d * 1.2, aoe: 90, life: 1.2, r: 10, fx: 1, kb: 160 }); }
    };
    W.emit('sh', 12); W.emit('r', tank.x | 0, tank.y | 0, 300, 1);
  },
  // ── 農夫哥哥 ──
  nf_domain(W, p) {
    W.addZone({ kind: 'dragonfire', owner: p, x: p.x, y: p.y, r: 200 * p.st.area, dur: 6, tick: 0.4, dmg: wdmg(p) * 0.7, buff: { t: 1, dmg: 0.3 }, hitOpt: { dot: 10, dotDur: 2, quiet: true } });
  },
  nf_judgment(W, p) {
    W.addZone({ kind: 'dragonfire', owner: p, follow: p, r: 320, dur: 8, tick: 0.4, dmg: wdmg(p) * 1.6, aux: 1, hitOpt: { dot: 16, dotDur: 3, quiet: true } });
    allies(W, p, 0, (q) => { addBuff(q, 'judgment', { t: 10, dmg: 0.5, ult: 1 }); W.emit('r', q.x | 0, q.y | 0, 110, 1); });
    W.emit('sh', 14);
  },
  // ── 封存者 ──
  // 冰封牢籠：敵人最密集處升起一圈冰柱，困住的敵人凍結 2 秒
  ks_cage(W, p) {
    const c = clusterOrAhead(W, p, 340, 170), R = 175 * (p.st.area * 0.5 + 0.5) * (1 + (p.bf.ks_cageR || 0)), d = wdmg(p);
    W.addZone({ kind: 'ks_cage', owner: p, x: c.x, y: c.y, r: R, dur: 2.3, tick: 9, upd() {} });
    W.hash.query(c.x, c.y, R, (e) => { W.strike(p, e, d * 3, { kb: -60, sx: c.x, sy: c.y }); W.ksFreeze(e, p, 2); });
    W.emit('sh', 6); W.emit('a', 'boom');
  },
  // 永凍封存：大範圍凍結 3 秒、承受傷害 +30%，結束時一起碎裂
  ks_eternal(W, p) { ksBigFreeze(W, p, p, 720, 3, 10); },
  // 冰河紀元（覺醒寶具）：冰河砸在敵群中央，全場凍結 4 秒後連同冰河一起碎裂，留下冰原
  ks_absolute(W, p) {
    const c = W.cluster(p.x, p.y, 260, 180) || { x: p.x + Math.cos(p.aim) * 140, y: p.y + Math.sin(p.aim) * 140 }, d = wdmg(p);
    W.addZone({ kind: 'ks_glacier', owner: p, x: c.x, y: c.y, r: 260, delay: 0.6, dur: 4.8, tick: 9, dmg: d * 12, hitOpt: { kb: 300, sx: c.x, sy: c.y },
      onStart: (W2) => { W2.emit('sh', 16); W2.emit('a', 'boom'); ksBigFreeze(W2, p, c, 820, 4, 12, (W3) => W3.addZone({ kind: 'ks_icefield', owner: p, x: c.x, y: c.y, r: 300, dur: 6, tick: 0.5, dmg: d * 0.3, hitOpt: { slow: 0.5, slowDur: 0.7, quiet: true } })); } });
  },
  // ── 董事長 ──
  // 丟出金庫門：像迴力鏢一樣飛出去再飛回來，沿路重擊並擊退；門不在手上時沒有正面減傷，但移動變快
  ds_throw(W, p) {
    const t = W.nearestEnemy(p.x, p.y, 520), a = t ? Math.atan2(t.y - p.y, t.x - p.x) : p.aim, k = p.st.area * 0.5 + 0.5;
    W.shoot(p, { kind: 'ds_door', a, speed: 820, dmg: wdmg(p) * 2.4, pierce: 99, life: 0.95 * k, r: 42, kb: 260, ret: 1, bounce: 2, stun: 0.3 });
    addBuff(p, 'doorout', { t: 1.15 * k, speed: 0.2 });
    if (p.bf.ds_return) W.addZone({ kind: 'shadow', owner: p, follow: p, r: 0, dur: 1.15 * k, tick: 9, upd() {}, onEnd: (W2) => { if (!p.down && !p.gone) { p.shield = Math.max(p.shield, p.st.maxHp * p.bf.ds_return); W2.emit('r', p.x | 0, p.y | 0, 50, 2); } } });      // 分支：門回到手上時得到護盾
    W.emit('a', 'swing');
  },
  // 金條雨：4 秒內金條砸滿畫面，砸中會暈眩；花掉全部資產，每層多砸一根
  ds_goldrain(W, p) {
    const n = 36 + (p.assets || 0), d = wdmg(p) * 2.6 * (1 + (p.bf.ds_rainDmg || 0));
    p.assets = 0; dsBonus(W, p);
    let i = 0;
    channel(W, p, 4, 4 / n, (W2) => {
      if (i++ >= n) return;
      const e = i % 2 ? W2.randomEnemies(p.x, p.y, 460, 1)[0] : null;      // 一半砸畫面內的敵人，一半隨機灑滿畫面
      const x = e ? e.x + W2.rng.range(-20, 20) : p.x + W2.rng.range(-560, 560), y = e ? e.y + W2.rng.range(-20, 20) : p.y + W2.rng.range(-320, 320);
      W2.addZone({ kind: 'ds_bar', owner: p, x, y, r: 72, delay: 0.42, dur: 0.95, tick: 9, dmg: d, hitOpt: { stun: 0.5, kb: 60, sx: x, sy: y }, once: 1, aux: i % 4 });
    });
    W.emit('sh', 6);
  },
  // 全額清算（覺醒寶具）：鈔票漩渦把敵人吸到中央 2.5 秒，再用雷射網格一次切開；花掉全部資產，每層傷害 +3%
  ds_liquidate(W, p) {
    const c = clusterOrAhead(W, p, 320, 180), R = 340 * (p.st.area * 0.5 + 0.5), d = wdmg(p), m = 1 + (p.assets || 0) * 0.03;
    p.assets = 0; dsBonus(W, p);
    W.addZone({ kind: 'ds_vortex', owner: p, x: c.x, y: c.y, r: R, dur: 2.5, tick: 0.25, tk: 0,
      upd(W2, z, dt) {
        W2.hash.query(z.x, z.y, R * 1.15, (e) => { if (e.def.boss || e.def.structure) return; const dx = z.x - e.x, dy = z.y - e.y, l = Math.hypot(dx, dy) || 1; if (l > 30) { const v = Math.min(l - 20, 260 * dt); e.x += dx / l * v; e.y += dy / l * v; } });
        z.tk -= dt; if (z.tk > 0) return; z.tk += z.tick;
        W2.hash.query(z.x, z.y, R, (e) => W2.strike(p, e, d * 0.35, { quiet: true }));
      },
      onEnd: (W2) => {
        W2.addZone({ kind: 'ds_grid', owner: p, x: c.x, y: c.y, r: R, dur: 0.8, tick: 9, upd() {} });
        W2.hash.query(c.x, c.y, R, (e) => W2.strike(p, e, d * 16 * m * (e.def.boss ? 0.6 : 1), { kb: 220, sx: c.x, sy: c.y, stun: 0.8 }));
        W2.emit('sh', 14); W2.emit('a', 'boom');
      } });
    W.emit('sh', 8);
  },
  // ── 鍋妹 ──
  gm_hold(W, p) {
    addBuff(p, 'hold', { t: 3, dr: 0.7 });
    const R = 460;
    W.hash.query(p.x, p.y, R, (e) => { if (e.def.boss || e.def.structure) return; e.tgt = p; });
    W.addZone({ kind: 'shadow', owner: p, follow: p, r: R, dur: 0.9, tick: 0.1, pull: 260, dmg: 0, hitOpt: { quiet: true, slow: 0.3, slowDur: 0.4 } });
    W.addZone({ kind: 'wokhold', owner: p, follow: p, r: R, dur: 3, tick: 9, upd() {} });
    W.emit('t', p.x | 0, (p.y - 70) | 0, '來啊！', 1); W.emit('sh', 5);
  },
  gm_wall(W, p) {
    const R = 210;
    W.aoe(p.x, p.y, R, wdmg(p) * 4, p, { kb: 420, stun: 1, fx: 9 });
    W.addZone({ kind: 'wokdome', owner: p, x: p.x, y: p.y, r: R, dur: 6, tick: 0.25, tk: 0,
      upd(W2, z, dt) {
        for (const pr of W2.projs) if (pr.team !== 0 && !pr.dead && dist2(pr.x, pr.y, z.x, z.y) <= R * R) { pr.dead = true; W2.emit('h', pr.x | 0, pr.y | 0, pr.k); }
        z.tk -= dt; if (z.tk > 0) return; z.tk += z.tick;
        W2.playersIn(z.x, z.y, R, (q) => addBuff(q, 'dome', { t: 0.5, dr: 0.5 }));
        W2.hash.query(z.x, z.y, R, (e) => { if (e.def.boss || e.def.structure) return; const dx = e.x - z.x, dy = e.y - z.y, d = Math.hypot(dx, dy) || 1; if (d > R * 0.55) return; e.x += dx / d * 14; e.y += dy / d * 14; });
      } });
    W.emit('sh', 12);
  },
  gm_feast(W, p) {
    const R = 620, d = wdmg(p);
    W.addZone({ kind: 'shadow', owner: p, follow: p, r: R, dur: 1.0, tick: 0.1, pull: 520, dmg: 0, hitOpt: { quiet: true, slow: 0.5, slowDur: 0.4 } });
    W.addZone({ kind: 'wokfeast', owner: p, follow: p, r: 250, dur: 2.5, tick: 9, upd() {} });
    addBuff(p, 'hold', { t: 2.4, dr: 0.7 });
    for (let k = 0; k < 4; k++) channel(W, p, 1.0 + k * 0.3 + 0.02, 1.0 + k * 0.3, (W2) => { W2.aoe(p.x, p.y, 230, d * (k === 3 ? 9 : 4), p, { kb: k === 3 ? 500 : 0, stun: k === 3 ? 3 : 0.5, dot: 16, dotEl: 1, dotDur: 4, fx: 1, noFx: k < 3 }); W2.emit('sh', k === 3 ? 14 : 6); });
    allies(W, p, 0, (q) => { q.shield = Math.max(q.shield, 30 + q.st.maxHp * 0.3 * p.st.heal); W.addZone({ kind: 'wardbubble', owner: p, follow: q, r: 40, dur: 1.1, tick: 9, aux: 1, upd() {} }); });
  },
  // ── 夜梟 ──
  yx_ward(W, p) {
    allies(W, p, 620, (q) => { q.shield = Math.max(q.shield, 20 + q.st.maxHp * 0.22 * p.st.heal); if (q !== p) W.emit('l', p.x | 0, (p.y - 34) | 0, q.x | 0, (q.y - 28) | 0, 8); W.addZone({ kind: 'wardbubble', owner: p, follow: q, r: 40, dur: 1.1, tick: 9, upd() {} }); });
    W.addZone({ kind: 'lampburst', owner: p, x: p.x, y: p.y, r: 85, dur: 0.6, tick: 9, upd() {} });
  },
  yx_aegis(W, p) {
    for (const q of W.players) { if (q.gone) continue; if (q.down) { W.revive(q, 0.5, true); W.emit('t', q.x | 0, (q.y - 60) | 0, '站起來！', 2); } addBuff(q, 'aegis', { t: 8, ult: 1 }); W.heal(q, q.st.maxHp * 0.2, p); aegisFx(W, p, q, 8); }
    W.addZone({ kind: 'lampburst', owner: p, x: p.x, y: p.y, r: 170, dur: 1.0, tick: 9, upd() {} });
    W.emit('sh', 8);
  },
  yx_night(W, p) {
    W.addZone({ kind: 'nightowl', owner: p, follow: p, r: 800, dur: 2.8, tick: 9, upd() {} });
    channel(W, p, 0.95, 0.9, (W2) => { W2.hash.query(p.x, p.y, 800, (e) => W2.strike(p, e, wdmg(p) * 12, { stun: 3.5, mark: 4 })); W2.addZone({ kind: 'lampburst', owner: p, x: p.x, y: p.y, r: 230, dur: 1.1, tick: 9, upd() {} }); W2.emit('sh', 14); });
    for (const q of W.players) { if (q.gone) continue; if (q.down) { W.revive(q, 0.6, true); W.emit('t', q.x | 0, (q.y - 60) | 0, '站起來！', 2); } addBuff(q, 'aegis', { t: 10, ult: 1 }); q.shield = Math.max(q.shield, 40 + q.st.maxHp * 0.3 * p.st.heal); W.heal(q, q.st.maxHp * 0.3, p); aegisFx(W, p, q, 10); }
  },
  // ── 起秋 ──
  qq_morale(W, p) {
    allies(W, p, 620, (q) => { addBuff(q, 'morale', { t: 6, dmg: 0.3, haste: 0.25, speed: 0.2 }); W.emit('r', q.x | 0, q.y | 0, 70, 1); });
    W.emit('r', p.x | 0, p.y | 0, 620, 4);
  },
  qq_amp(W, p) {
    allies(W, p, 0, (q) => { addBuff(q, 'amp', { t: 10, dmg: 0.7, haste: 0.5, ult: 1 }); q.skillCd = 0; W.heal(q, q.st.maxHp * 0.25, p); W.emit('r', q.x | 0, q.y | 0, 110, 1); });
    W.emit('sh', 8);
  },
  // ── 貓貓蟲 ──
  mm_mark(W, p) {
    const c = clusterOrAhead(W, p, 520), w = p.weapons[0];
    W.addZone({ kind: 'mark', owner: p, x: c.x, y: c.y, r: 165 * p.st.area, dur: 5, tick: 0.4, dmg: 0, hitOpt: { mark: 0.6, quiet: true } });
    (w.ds || []).forEach((d, i) => { for (let k = 0; k < 4; k++) lob(W, p, 'missile', c.x + W.rng.range(-110, 110), c.y + W.rng.range(-110, 110), 0.5 + k * 0.18 + i * 0.05, (W2, pr) => W2.aoe(pr.x, pr.y, 70, w.s.dmg * 5, p, { fx: 1 }), d.ent.x, d.ent.y); });
  },
  mm_swarm(W, p) { addBuff(p, 'swarm', { t: 10, ult: 1 }); W.emit('r', p.x | 0, p.y | 0, 160, 0); },
  // ── 小順子 ──
  xs_supply(W, p) {
    allies(W, p, 520, (q) => { W.heal(q, q.st.maxHp * 0.18, p); addBuff(q, 'supply', { t: 4, speed: 0.25 }); W.emit('r', q.x | 0, q.y | 0, 60, 2); });
    addBuff(p, 'catrage', { t: 5 });
  },
  xs_lion(W, p) {
    const d = wdmg(p);
    const lion = minion(W, p, 'lion', p.x + Math.cos(p.aim) * 60, p.y + Math.sin(p.aim) * 60, { life: 14, speed: 330, dmg: d * 7, cd: 0.6, aoe: 95, r: 30 });
    lion.roarT = 0.3;
    const base = lion.upd;
    lion.upd = (W2, s, dt) => {
      base(W2, s, dt);
      s.roarT -= dt;
      if (s.roarT <= 0) { s.roarT = 4; W2.hash.query(s.x, s.y, 270, (e) => W2.strike(p, e, d * 2, { stun: 1.3, kb: 200, sx: s.x, sy: s.y })); W2.emit('r', s.x | 0, s.y | 0, 270, 1); W2.emit('sh', 7); }
      W2.playersIn(s.x, s.y, 260, (q) => addBuff(q, 'lion', { t: 0.6, dmg: 0.2 }));
    };
    W.emit('sh', 12);
  },
};

// 不落之燈：守護之翼跟著隊友，擋下致命傷（增益消失）就收起來
function aegisFx(W, p, q, dur) { W.addZone({ kind: 'aegis', owner: p, follow: q, r: 46, dur, tick: 9, upd(W2, z) { if (!q.buffs.aegis || q.down) z.dead = true; } }); }

// 通用近戰召喚物：追最近的敵人並撲咬
export function minion(W, p, kind, x, y, o) {
  const s = W.addSummon(Object.assign({ kind, owner: p, x, y, bt: 0, r: 12 }, o));
  if (p.bf && p.bf.minionDmg && s.dmg) s.dmg *= 1 + p.bf.minionDmg;      // 分支：召喚物強化
  if (p.bf && p.bf.minionLife && s.life) s.life *= 1 + p.bf.minionLife;
  s.upd = (W2, m, dt) => {
    m.bt -= dt;
    const tgt = W2.nearestEnemy(m.x, m.y, 420) || W2.nearestEnemy(p.x, p.y, 500);
    let gx = p.x, gy = p.y, reach = 60;
    if (tgt) { gx = tgt.x; gy = tgt.y; reach = tgt.r + m.r; }
    const dx = gx - m.x, dy = gy - m.y, dd = Math.hypot(dx, dy) || 1;
    if (dd > reach) { const mv = Math.min(dd - reach + 1, m.speed * dt); m.x += dx / dd * mv; m.y += dy / dd * mv; m.st = 1; } else m.st = 0;
    if (Math.abs(dx) > 4) m.face = dx > 0 ? 1 : -1;
    if (tgt && dd <= reach + 8 && m.bt <= 0) {
      m.bt = m.cd; m.st = 2;
      if (m.aoe) W2.aoe(tgt.x, tgt.y, m.aoe, m.dmg, p, { noFx: true, kb: 120, sx: m.x, sy: m.y }); else W2.strike(p, tgt, m.dmg, { dot: m.dot, dotDur: 3, kb: 40, sx: m.x, sy: m.y });
      W2.emit('s', m.x | 0, m.y | 0, Math.round(Math.atan2(dy, dx) * 100), m.aoe ? 90 : 30, 180, 6);
    }
  };
  return s;
}

// 其餘角色的分支技能（分組檔案）
{ const K = { channel, wdmg, minion, swing, addBuff, dash, moveDir, lob, ring, TAU, dist2, solidAt, SKILLS }; Object.assign(SKILLS, brRanged(K), brSupport1(K), brSupport2(K), brKeeper(K), brTycoon(K), skWeather(Object.assign({ clusterOrAhead }, K)), skRoot(K), skRail(K), skCode(Object.assign({ clusterOrAhead }, K))); }
