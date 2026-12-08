// 調度中樞：武器（號誌燈：近戰揮擊＋連鎖閃電、汽笛、電量）與全部技能（基本技能、寶具、覺醒寶具、三個分支技能）
// K 是 skills.js 傳進來的共用工具
import { bHaste, addBuff, dash } from './player.js';
import { solidAt } from './levelgen.js';

const area = (p) => p.st.area * 0.5 + 0.5;
// 連鎖閃電：從 (x, y) 跳到 e，再往旁邊跳 n 次（每跳傷害 × fall）
export function chain(W, p, x, y, e, dmg, n, R, o) {
  const hit = new Set(); let px = x, py = y;
  for (let k = 0; k <= n && e; k++) {
    hit.add(e.id); W.emit('l', px | 0, py | 0, e.x | 0, e.y | 0, 0); W.strike(p, e, dmg, Object.assign({ quiet: k > 0, shk: 1 }, o));
    px = e.x; py = e.y; if (!p.bf.db_nofall) dmg *= 0.8;
    let best = null, bd = R * R;
    W.hash.query(px, py, R, (q) => { if (q.dead || hit.has(q.id)) return; const d = (q.x - px) ** 2 + (q.y - py) ** 2; if (d < bd) { bd = d; best = q; } });
    e = best;
  }
}
// 電量（分支：超載）：每次命中 +1，滿了下一擊放電
function charge(W, p, n) {
  const bf = p.bf; if (!bf.db_surge) return;
  const max = Math.max(8, 20 - (bf.db_cap || 0));
  p.dbCharge = Math.min(max, (p.dbCharge || 0) + n);
  if (bf.db_amp) addBuff(p, 'dbamp', { t: 3, dmg: bf.db_amp * p.dbCharge });
}
export function discharge(W, p, x, y, mul) {
  const d = (p.weapons[0] ? p.weapons[0].s.dmg : 20) * mul, R = 150 * p.st.area;
  W.addZone({ kind: 'db_burst', owner: p, x, y, r: R, dur: 0.5, tick: 9 });
  W.aoe(x, y, R, d, p, { fx: 7, stun: p.bf.db_arc ? 0.3 + p.bf.db_arc : 0, shk: 1 });
  if (p.bf.db_arc) for (const e of W.randomEnemies(x, y, R * 1.8, 3)) W.emit('l', x | 0, y | 0, e.x | 0, e.y | 0, 0);
  W.emit('sh', 3);
}
// 電軌：兩點之間通電的軌道，經過的敵人持續受傷並緩速
export function rail(W, p, x0, y0, x1, y1, dmg, dur) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, sl = 0.35 + (p.bf.db_line || 0);
  return W.addZone({ kind: 'db_rail', owner: p, x: x0, y: y0, a: Math.atan2(dy, dx), len: L, w: 40, r: 30, dur: dur + (p.bf.db_lineT || 0), tick: 0.3, tk: 0,
    upd(W2, z, dt) {
      z.tk -= dt; if (z.tk > 0) return; z.tk += z.tick;
      W2.hash.query(x0 + dx / 2, y0 + dy / 2, L / 2 + 40, (e) => {
        const t = (e.x - x0) * ux + (e.y - y0) * uy; if (t < -10 || t > L + 10) return;
        if (Math.abs((e.x - x0) * uy - (e.y - y0) * ux) > 30 + e.r * 0.5) return;
        W2.strike(p, e, dmg, { quiet: true, slow: sl, slowDur: 0.6 });
      });
    } });
}

// 武器：號誌燈。朝最近的敵人揮出扇形電擊，打中的第一隻敵人再往旁邊跳閃電；每 N 下吹汽笛震出一圈電環
export function signalTick(W, p, w, dt) {
  const s = w.s, bf = p.bf;
  w.t -= dt * bHaste(p);
  if (w.t > 0) return;
  const R = s.range * p.st.area, tgt = W.nearestEnemy(p.x, p.y, R * 1.3);
  if (!tgt) return;
  w.t = s.cd * p.st.cd; w.n++;
  const a = Math.atan2(tgt.y - p.y, tgt.x - p.x); p.atkN++; p.atkA = a;
  let hits = 0, first = null, fd = 1e9;
  const big = bf.db_surge && p.dbCharge >= Math.max(8, 20 - (bf.db_cap || 0));
  W.hash.query(p.x, p.y, R, (e) => {
    const d2 = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
    if (d2 > 30 * 30) { let da = Math.atan2(e.y - p.y, e.x - p.x) - a; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) > s.arc / 2) return; }
    W.strike(p, e, s.dmg, { kb: s.kb, stun: s.stun || 0, fx: 7 }); hits++;
    if (d2 < fd) { fd = d2; first = e; }
  });
  W.emit('s', p.x | 0, (p.y - 14) | 0, Math.round(a * 100), R | 0, Math.round(s.arc * 100), 7);
  const jumps = s.jumps + (bf.db_jump || 0), jr = 170 * area(p) * (1 + (bf.db_jr || 0));
  if (first) {
    const nb = W.randomEnemies(first.x, first.y, jr, 2).find((q) => q !== first);
    if (nb) chain(W, p, first.x, first.y, nb, s.dmg * s.chainMul, jumps - 1, jr, { stun: s.stun || 0 });
    if (bf.db_field && W.rng.next() < bf.db_field) { W.aoe(first.x, first.y, 90 * p.st.area, s.dmg * 0.8, p, { fx: 7, quiet: true }); W.addZone({ kind: 'db_burst', owner: p, x: first.x, y: first.y, r: 90 * p.st.area, dur: 0.4, tick: 9 }); }      // 分支：電場
  }
  if (s.bolt) { for (const e of W.randomEnemies(p.x, p.y, R * 2.4, s.bolt)) chain(W, p, p.x, p.y - 30, e, s.dmg * 0.7, 1, jr); }      // 進化：號誌塔同時朝遠處放電
  if (s.whistle && w.n % s.whistle === 0) {      // 汽笛：一圈電環震開並暈眩
    const r = s.whR * p.st.area;
    W.addZone({ kind: 'db_ring', owner: p, x: p.x, y: p.y, r, dur: 0.45, tick: 9 });
    W.aoe(p.x, p.y, r, s.dmg * 1.2, p, { kb: 200, sx: p.x, sy: p.y, stun: 0.4, quiet: true }); W.emit('a', 'zap');
  }
  if (hits) charge(W, p, hits >= 3 ? 2 : 1);
  if (big) { p.dbCharge = 0; delete p.buffs.dbamp; discharge(W, p, (first || tgt).x, (first || tgt).y, 6); }
}

export default (K) => {
  const { wdmg, channel, moveDir } = K;
  // 無人機網：n 台無人機繞著自己轉，相鄰的無人機之間連著閃電
  const net = (W, p, n, R, dur, d) => W.addZone({ kind: 'db_net', owner: p, follow: p, x: p.x, y: p.y, r: R, dur, tick: 0.2, tk: 0, zt: 0.3, aux: n, rot: 0,
    upd(W2, z, dt) {
      if (p.down) { z.dead = true; return; }
      z.x = p.x; z.y = p.y; z.rot += dt * 1.6;
      const pts = []; for (let i = 0; i < n; i++) { const a = z.rot + i * 6.2832 / n; pts.push([z.x + Math.cos(a) * R, z.y + Math.sin(a) * R * 0.86]); }
      z.tk -= dt;
      if (z.tk <= 0) {
        z.tk += z.tick; const hit = new Set();
        for (let i = 0; i < n; i++) {
          const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n], dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
          W2.hash.query((x0 + x1) / 2, (y0 + y1) / 2, L / 2 + 30, (e) => {
            if (hit.has(e.id)) return; const t = (e.x - x0) * ux + (e.y - y0) * uy; if (t < 0 || t > L) return;
            if (Math.abs((e.x - x0) * uy - (e.y - y0) * ux) > 18 + e.r * 0.5) return;
            hit.add(e.id); W2.strike(p, e, d * 0.9, { quiet: true, stun: 0.15 });
          });
        }
      }
      z.zt -= dt;
      if (z.zt <= 0) { z.zt = 0.45; for (const [x, y] of pts) { const e = W2.nearestEnemy(x, y, 260); if (e) { W2.emit('l', x | 0, (y - 20) | 0, e.x | 0, e.y | 0, 0); W2.strike(p, e, d * 1.4, { quiet: true }); } } }
      if (p.bf.db_ovl) { z.ot = (z.ot || 1) - dt; if (z.ot <= 0) { z.ot = 1; const e = W2.nearestEnemy(p.x, p.y, 360); if (e) discharge(W2, p, e.x, e.y, 3 + p.bf.db_ovl * 3); } }      // 分支：過載
    } });
  return {
    // 緊急調度：往前衝刺穿過敵人，留下一條通電 2 秒的電軌
    db_rush(W, p) {
      const a = moveDir(p), len = 300 * (1 + (p.bf.db_rushLen || 0)), d = wdmg(p), x0 = p.x, y0 = p.y;
      let x1 = x0, y1 = y0;
      for (let k = 20; k <= len; k += 20) { const x = x0 + Math.cos(a) * k, y = y0 + Math.sin(a) * k; if (solidAt(W.L, x, y)) break; x1 = x; y1 = y; }
      const L = Math.max(40, Math.hypot(x1 - x0, y1 - y0));
      dash(p, a, L, 0.2, { dmg: d * 3 * (1 + (p.bf.db_rushLen || 0)), hitR: 56, hitOpt: { stun: 0.4, fx: 7 },
        onEnd: (W2) => { rail(W2, p, x0, y0, p.x, p.y, d * 0.7, 2); if (p.bf.db_rushSpd) addBuff(p, 'dbrush', { t: 3, speed: p.bf.db_rushSpd, haste: p.bf.db_rushSpd * 0.5 }); } });
      W.emit('a', 'zap');
    },
    // 全網過載：5 秒內 4 台無人機繞著自己，無人機之間連著閃電，並不斷電擊附近的敵人
    db_overload(W, p) {
      const sup = p.bf.db_super || 0;
      net(W, p, 4 + (sup ? 2 : 0), 130 * area(p) * (1 + sup), 5, wdmg(p));
      if (p.bf.db_ovl) p.dbCharge = 99;
      W.emit('sh', 4);
    },
    // 雷霆特快車（覺醒寶具）：召喚一列雷電列車，6 秒內來回衝過畫面 4 次，撞到的敵人受到巨量傷害並暈眩
    db_express(W, p) {
      const d = wdmg(p), base = p.aim;
      let k = 0;
      channel(W, p, 6, 1.5, (W2) => {
        const a = base + (k % 2 ? Math.PI : 0) + (k >> 1) * 0.6, off = ((k % 3) - 1) * 110; k++;
        const cx = p.x - Math.sin(a) * off, cy = p.y + Math.cos(a) * off, x0 = cx - Math.cos(a) * 700, y0 = cy - Math.sin(a) * 700, hit = new Set();
        W2.addZone({ kind: 'db_train', owner: p, x: x0, y: y0, a, len: 1400, w: 90, r: 60, dur: 1.2, tick: 9, aux: 0,
          upd(W3, z) {
            const t = Math.min(1, z.t / 1.0), hx = x0 + Math.cos(a) * 1400 * t, hy = y0 + Math.sin(a) * 1400 * t;
            z.hx = hx; z.hy = hy;
            W3.hash.query(hx, hy, 110, (e) => { if (hit.has(e.id)) return; hit.add(e.id); W3.strike(p, e, d * 6, { stun: 0.8, kb: 260, sx: hx - Math.cos(a) * 40, sy: hy - Math.sin(a) * 40, fx: 7 }); });
          } });
        W2.emit('sh', 5); W2.emit('a', 'zap');
      });
      net(W, p, 4, 130 * area(p), 6, d);
    },
    // 疾行：轉轍 —— 瞬間移動到前方，出發與抵達的地方各炸出一圈電
    db_blink(W, p) {
      const a = moveDir(p), d = wdmg(p), x0 = p.x, y0 = p.y;
      let x1 = x0, y1 = y0; for (let k = 20; k <= 280; k += 20) { const x = x0 + Math.cos(a) * k, y = y0 + Math.sin(a) * k; if (solidAt(W.L, x, y)) break; x1 = x; y1 = y; }
      p.x = x1; p.y = y1; p.invuln = Math.max(p.invuln, 0.6);
      for (const [x, y] of [[x0, y0], [x1, y1]]) { W.aoe(x, y, 120 * p.st.area, d * 2.5, p, { stun: 0.5, fx: 7 }); W.addZone({ kind: 'db_burst', owner: p, x, y, r: 120 * p.st.area, dur: 0.5, tick: 9 }); }
      if (p.bf.db_line) rail(W, p, x0, y0, x1, y1, d * 0.7, 2);
      W.emit('l', x0 | 0, (y0 - 20) | 0, x1 | 0, (y1 - 20) | 0, 0);
    },
    // 電網：分區供電 —— 身邊 3×3 的格子分兩批輪流通電，格子裡的敵人受傷並暈眩
    db_grid(W, p) {
      const d = wdmg(p), S = 110 * area(p), cx = p.x, cy = p.y;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const odd = (i + j + 2) % 2, x = cx + i * S * 1.05, y = cy + j * S * 0.92;
        for (const wave of [0, 1]) W.addZone({ kind: 'db_tile', owner: p, x, y, r: S / 2, delay: 0.5 + (odd ^ wave) * 0.6 + wave * 1.2, dur: 0.85 + (odd ^ wave) * 0.6 + wave * 1.2, tick: 9, aux: Math.round(S),
          onStart: (W2) => W2.hash.query(x, y, S * 0.7, (e) => { if (Math.abs(e.x - x) <= S / 2 + e.r * 0.5 && Math.abs(e.y - y) <= S / 2 + e.r * 0.5) W2.strike(p, e, d * 1.6, { stun: 0.5, quiet: true }); }) });
      }
      W.emit('a', 'zap');
    },
    // 超載：萬伏衝擊 —— 用光全部電量，朝附近血最多的敵人（優先首領與精英）劈下巨雷
    db_strike(W, p) {
      const n = p.dbCharge || 0, d = wdmg(p);
      const es = W.enemiesIn(p.x, p.y, 520).filter((e) => !e.def.structure).sort((a, b) => (b.def.boss || b.elite ? 1 : 0) - (a.def.boss || a.elite ? 1 : 0) || b.hp - a.hp);
      const e = es[0]; if (!e) return;
      p.dbCharge = 0; delete p.buffs.dbamp;
      W.emit('l', e.x | 0, (e.y - 460) | 0, e.x | 0, e.y | 0, 1);
      W.aoe(e.x, e.y, 110 * p.st.area, d * (4 + 0.4 * n), p, { stun: 0.8, fx: 7, shk: 1, crit: n >= 10 ? 1 : 0 });
      W.addZone({ kind: 'db_burst', owner: p, x: e.x, y: e.y, r: 140 * p.st.area, dur: 0.6, tick: 9, aux: 1 });
      W.emit('sh', 6);
    },
  };
};
