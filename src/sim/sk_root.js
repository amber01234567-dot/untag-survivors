// 根母：武器（根鎬杖：冒樹根、開花、樹苗）與全部技能（基本技能、寶具、覺醒寶具、三個分支技能）
// K 是 skills.js 傳進來的共用工具
import { bHaste, addBuff } from './player.js';
import { solidAt } from './levelgen.js';

const area = (p) => p.st.area * 0.5 + 0.5;
const alive = (q) => !q.gone && !q.down;
// 定身：小怪幾乎不能動（還是會攻擊），首領與精英只緩速
export function rootE(W, e, t) {
  if (e.def.structure) return;
  e.gnRoot = Math.max(e.gnRoot || 0, W.time + t);
  const f = e.def.boss ? 0.5 : e.elite ? 0.7 : 0.92;
  e.slowF = Math.max(e.slowT > 0 ? e.slowF : 0, f); e.slowT = Math.max(e.slowT, t);
}
// 在 (x, y) 冒出一叢樹根：範圍傷害並定身；分支「荊棘根」附帶持續傷害
export function erupt(W, p, x, y, r, dmg, t, o) {
  const bf = p.bf, T = t + (bf.gn_rootT || 0), dot = bf.gn_thornDot ? dmg * bf.gn_thornDot : 0;
  return W.addZone({ kind: 'gn_root', owner: p, x, y, r, delay: 0.12, dur: 0.8, tick: 9, aux: (o && o.big) ? 1 : 0,
    onStart: (W2) => W2.hash.query(x, y, r, (e) => { W2.strike(p, e, dmg, dot ? { dot, dotEl: 2, dotDur: 3, quiet: o && o.quiet } : { quiet: o && o.quiet }); if (!e.dead) rootE(W2, e, T); }) });
}
// 樹苗：原地長出的小樹，定時朝最近的敵人射荊棘；結束時分支「果實」會掉下治療果
export function sapling(W, p, x, y, dmg, life, o) {
  if (solidAt(W.L, x, y)) { x = p.x; y = p.y; }
  const bf = p.bf, big = o && o.big;
  if (!big) {      // 一般樹苗有數量上限，超過就把最舊的收掉
    p.gnSaps = (p.gnSaps || []).filter((z) => !z.dead);
    const max = 3 + (bf.gn_sapMax || 0);
    while (p.gnSaps.length >= max) { const z = p.gnSaps.shift(); z.dur = Math.min(z.dur, z.t + 0.01); }
  }
  const d = dmg * (1 + (bf.minionDmg || 0) + (bf.gn_sapDmg || 0)), cd = big ? 0.55 : 0.8;
  const z = W.addZone({ kind: 'gn_sapling', owner: p, x, y, r: big ? 26 : 20, dur: life * (1 + (bf.minionLife || 0)), tick: 9, aux: big ? 1 : 0, st: 0.3,
    upd(W2, zz, dt) {
      zz.st -= dt; if (zz.st > 0) return;
      const e = W2.nearestEnemy(zz.x, zz.y, big ? 360 : 300); zz.st = e ? cd : 0.25; if (!e) return;
      for (let k = 0; k < (big ? 2 : 1); k++) W2.shoot(p, { kind: 'gn_thorn', x: zz.x, y: zz.y - 34, a: Math.atan2(e.y - zz.y + 34, e.x - zz.x) + (k ? 0.18 : 0), speed: 540, dmg: d, life: 0.75, r: 9, pierce: 1 });
    },
    onEnd: bf.gn_fruit ? (W2, zz) => { W2.playersIn(zz.x, zz.y, 160, (q) => W2.heal(q, q.st.maxHp * bf.gn_fruit, p)); W2.addZone({ kind: 'gn_bloom', owner: p, x: zz.x, y: zz.y, r: 70, dur: 0.8, tick: 9 }); } : null });
  if (!big) p.gnSaps.push(z);
  return z;
}
// 開花：在血最少的隊友腳下開一朵花，治療附近的隊友
function bloom(W, p, pct) {
  let best = p, bv = p.hp / p.st.maxHp;
  for (const q of W.players) if (alive(q) && (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < 420 * 420 && q.hp / q.st.maxHp < bv) { best = q; bv = q.hp / q.st.maxHp; }
  W.playersIn(best.x, best.y, 130 * area(p), (q) => W.heal(q, q.st.maxHp * pct, p));
  W.addZone({ kind: 'gn_bloom', owner: p, x: best.x, y: best.y, r: 130 * area(p), dur: 0.9, tick: 9 });
}

// 武器：根鎬杖。在最近的敵人（與隨機幾隻）腳下冒出樹根，範圍傷害並定身；每 N 次在隊友腳下開花
export function rootTick(W, p, w, dt) {
  const s = w.s, bf = p.bf;
  if (bf.gn_bark || bf.gn_shade || p.gnTaunt) {      // 分支：樹皮、大地庇蔭、樹皮甲的挑釁（0.5 秒更新一次）
    w.at = (w.at || 0) - dt;
    if (w.at <= 0) {
      w.at = 0.5; const R = 220 * area(p);
      if (p.gnTaunt) { if (p.gnTaunt > W.time) p.tauntR = 320 * area(p); else { p.gnTaunt = 0; p.tauntR = 0; } }
      for (const q of W.players) if (alive(q) && (q.x - p.x) ** 2 + (q.y - p.y) ** 2 <= R * R) {
        if (bf.gn_bark) addBuff(q, 'gnbark', { t: 0.7, dr: q === p ? bf.gn_bark : bf.gn_bark * 0.5 });
        if (bf.gn_shade) W.heal(q, q.st.maxHp * bf.gn_shade * 0.5, p);
      }
    }
  }
  w.t -= dt * bHaste(p);
  if (w.t > 0) return;
  const R = s.range * area(p), t0 = W.nearestEnemy(p.x, p.y, R);
  if (!t0) return;
  w.t = s.cd * p.st.cd; w.n++;
  const ts = [t0];
  if (s.count > 1) for (const e of W.randomEnemies(p.x, p.y, R, s.count + 2)) { if (ts.length >= s.count) break; if (!ts.includes(e)) ts.push(e); }
  const r = s.r * p.st.area;
  for (const e of ts) {
    erupt(W, p, e.x, e.y, r, s.dmg, s.root, { big: s.chain ? 1 : 0 });
    if (s.thorn) W.addZone({ kind: 'gn_bramble', owner: p, x: e.x, y: e.y, r, delay: 0.3, dur: 2.3, tick: 0.5, dmg: s.dmg * 0.25, hitOpt: { quiet: true } });
    if (s.chain) { const e2 = W.randomEnemies(e.x, e.y, 200, 2).find((q) => q !== e); if (e2) erupt(W, p, e2.x, e2.y, r * 0.8, s.dmg * s.chain, s.root * 0.6, { quiet: true }); }      // 進化：樹根往旁邊延伸
  }
  p.atkA = Math.atan2(t0.y - p.y, t0.x - p.x);
  if (s.bloomEvery && w.n % s.bloomEvery === 0) bloom(W, p, s.bloomHeal);
  if (bf.gn_sapEvery && w.n % bf.gn_sapEvery === 0) {      // 分支：樹苗
    const a = Math.atan2(t0.y - p.y, t0.x - p.x) + W.rng.range(-0.8, 0.8);
    sapling(W, p, p.x + Math.cos(a) * 70, p.y + Math.sin(a) * 60, s.dmg * 0.55, 8);
  }
  W.emit('a', 'swing');
}

export default (K) => {
  const { wdmg, channel } = K;
  const team = (W, fn) => { for (const q of W.players) if (alive(q)) fn(q); };
  // 生命之根：種一棵會治療的小樹（分支：共生護盾、森林）
  const tree = (W, p, x, y, R, dur, heal, kind) => {
    const bf = p.bf, d = wdmg(p);
    W.addZone({ kind, owner: p, x, y, r: R, dur, tick: 0.5, tk: 0, rt: 0.3,
      upd(W2, z, dt) {
        z.tk -= dt; if (z.tk <= 0) { z.tk += z.tick; W2.playersIn(z.x, z.y, R, (q) => { W2.heal(q, q.st.maxHp * heal, p); if (kind === 'gn_world') addBuff(q, 'gnworld', { t: 0.7, dr: 0.25 }); }); }
        z.rt -= dt; if (z.rt <= 0) {
          if (kind === 'gn_world') { z.rt = 0.4; const e = W2.randomEnemies(z.x, z.y, 520, 1)[0]; if (e) erupt(W2, p, e.x, e.y, 80 * p.st.area, d * 2.5, 1, { big: 1, quiet: true }); }
          else { z.rt = 1; W2.hash.query(z.x, z.y, R, (e) => { W2.strike(p, e, d * 0.8, { quiet: true }); if (!e.dead) rootE(W2, e, 0.5 + (bf.gn_rootT || 0)); }); W2.addZone({ kind: 'gn_root', owner: p, x: z.x, y: z.y, r: R * 0.7, dur: 0.6, tick: 9, aux: 2 }); }
        }
      } });
    if (bf.gn_treeShield) W.playersIn(x, y, R * 1.2, (q) => { q.shield = Math.max(q.shield, q.st.maxHp * bf.gn_treeShield * p.st.heal); W.emit('r', q.x | 0, q.y | 0, 50, 2); });
    if (bf.gn_forest) for (let i = 0; i < bf.gn_forest; i++) { const a = i * 6.2832 / bf.gn_forest + 0.4; sapling(W, p, x + Math.cos(a) * R * 0.75, y + Math.sin(a) * R * 0.65, d * 0.55, dur + 2); }
  };
  return {
    // 生命之根：腳下種一棵小樹 6 秒，治療附近的隊友，每秒用樹根定住靠近的敵人
    gn_tree(W, p) {
      const tx = p.x - Math.cos(p.aim) * 55, ty = p.y - Math.sin(p.aim) * 45;      // 種在身後一點，才不會被角色擋住
      tree(W, p, solidAt(W.L, tx, ty) ? p.x : tx, solidAt(W.L, tx, ty) ? p.y : ty, 220 * area(p), 6, 0.02, 'gn_tree');
      W.emit('a', 'swing');
    },
    // 大地之母：全隊回復 40% 生命並獲得護盾，畫面內所有敵人腳下冒出樹根定住 2 秒
    gn_mother(W, p) {
      const d = wdmg(p), bf = p.bf, T = 2 + (bf.gn_bramble || 0);
      team(W, (q) => { W.heal(q, q.st.maxHp * 0.4, p); q.shield = Math.max(q.shield, q.st.maxHp * 0.2 * p.st.heal); if (bf.gn_heart) addBuff(q, 'gnheart', { t: bf.gn_heart, dr: 0.3 }); W.emit('r', q.x | 0, q.y | 0, 60, 2); });
      W.addZone({ kind: 'gn_mother', owner: p, follow: p, x: p.x, y: p.y, r: 600, dur: 1.6, tick: 9, upd(W2, z) { z.x = p.x; z.y = p.y; } });
      let n = 0;
      for (const e of W.enemiesIn(p.x, p.y, 600)) {
        if (e.def.structure) continue;
        W.strike(p, e, d * 3, bf.gn_bramble ? { dot: d * 0.8, dotEl: 2, dotDur: T, quiet: true } : { quiet: true }); if (!e.dead) rootE(W, e, T);
        if (n++ < 36) W.addZone({ kind: 'gn_root', owner: p, x: e.x, y: e.y, r: e.r + 30, dur: Math.min(T, 2.4), tick: 9, aux: 1 });
      }
      W.emit('sh', 6);
    },
    // 世界樹（覺醒寶具）：種下一棵巨大的世界樹 8 秒：樹下的隊友持續回血、減傷 25%，樹根不斷在敵人腳下竄出
    gn_worldtree(W, p) {
      const bf = p.bf;
      team(W, (q) => { W.heal(q, q.st.maxHp * 0.3, p); if (bf.gn_heart) addBuff(q, 'gnheart', { t: bf.gn_heart, dr: 0.3 }); });
      tree(W, p, p.x, p.y, 320 * area(p), 8, 0.015, 'gn_world');
      W.emit('sh', 8);
    },
    // 守護：樹皮甲 —— 範圍內隊友獲得護盾；自己 5 秒減傷 40% 並吸引周圍敵人的注意
    gn_barkskin(W, p) {
      W.playersIn(p.x, p.y, 320 * area(p), (q) => { q.shield = Math.max(q.shield, q.st.maxHp * 0.25 * p.st.heal); W.emit('r', q.x | 0, q.y | 0, 50, 2); });
      addBuff(p, 'gnskin', { t: 5, dr: 0.4 }); p.gnTaunt = W.time + 5; p.tauntR = 320 * area(p);
      W.addZone({ kind: 'gn_skin', owner: p, follow: p, x: p.x, y: p.y, r: 60, dur: 5, tick: 9, upd(W2, z) { z.x = p.x; z.y = p.y; if (p.down) z.dead = true; } });
    },
    // 繁茂：種樹林 —— 身邊一圈種下 5 棵大樹苗 10 秒
    gn_grove(W, p) {
      const d = wdmg(p);
      for (let i = 0; i < 5; i++) { const a = i * 6.2832 / 5 + p.aim; sapling(W, p, p.x + Math.cos(a) * 110, p.y + Math.sin(a) * 95, d * 0.8, 10, { big: 1 }); }
      W.addZone({ kind: 'gn_bloom', owner: p, x: p.x, y: p.y, r: 140, dur: 0.9, tick: 9 });
    },
    // 荊棘：荊棘蔓延 —— 一圈荊棘從腳下往外擴散，碰到的敵人受傷、中毒並定身 1.5 秒
    gn_vines(W, p) {
      const d = wdmg(p), R = 300 * area(p), hit = new Set(), x = p.x, y = p.y;
      W.addZone({ kind: 'gn_ring', owner: p, x, y, r: R, dur: 0.7, tick: 9 });
      let k = 0;
      channel(W, p, 0.6, 0.1, (W2) => {
        const rr = R * (++k) / 6;
        W2.hash.query(x, y, rr, (e) => { if (hit.has(e.id)) return; hit.add(e.id); W2.strike(p, e, d * 3, { dot: d * 0.6, dotEl: 2, dotDur: 3 }); if (!e.dead) rootE(W2, e, 1.5 + (p.bf.gn_rootT || 0)); });
      });
      W.emit('sh', 3);
    },
  };
};
