// 氣象官：武器輔助（小旋風、落雷、雷暴雲、順風光環）與全部技能（基本技能、寶具、覺醒寶具、三個分支技能）
// K 是 skills.js 傳進來的共用工具
import { solidAt } from './levelgen.js';

const area = (p) => p.st.area * 0.5 + 0.5;
// 把範圍內的小怪往 (x, y) 吸（首領與建築不吸）。v = 每秒最多移動的距離
export function pullIn(W, x, y, R, v, dt) {
  W.hash.query(x, y, R, (e) => {
    if (e.def.boss || e.def.structure) return;
    const dx = x - e.x, dy = y - e.y, l = Math.hypot(dx, dy) || 1; if (l < 24) return;
    const m = Math.min(l - 20, v * dt), nx = e.x + dx / l * m, ny = e.y + dy / l * m;
    if (!solidAt(W.L, nx, ny)) { e.x = nx; e.y = ny; }
  });
}
// 落雷：天上劈下一道雷，打中周圍的敵人
export function bolt(W, p, x, y, dmg, r, o) {
  const m = 1 + (p.bf.qx_boltDmg || 0);
  W.emit('l', x | 0, (y - 420) | 0, x | 0, y | 0, 1);
  W.aoe(x, y, r * p.st.area, dmg * m, p, Object.assign({ fx: 7, shk: 1 }, o));
}
// 小旋風：往 a 方向慢慢移動，吸住並持續傷害沿路的敵人；進化後旋風會放電
export function tornado(W, p, x, y, a, o) {
  const s = Object.assign({ r: 60, dur: 2.2, spd: 110, dmg: 8, pull: 140, zap: 0, big: 0 }, o);
  W.addZone({ kind: 'qx_tornado', owner: p, x, y, r: s.r, dur: s.dur, tick: 0.3, tk: 0.05, zt: 0.6, aux: s.big ? 1 : 0, vx: Math.cos(a) * s.spd, vy: Math.sin(a) * s.spd,
    upd(W2, z, dt) {
      const t = W2.nearestEnemy(z.x, z.y, 220);      // 慢慢轉向附近的敵人
      if (t) { const l = Math.hypot(t.x - z.x, t.y - z.y) || 1, k = Math.min(1, dt * 2.2); z.vx += ((t.x - z.x) / l * s.spd - z.vx) * k; z.vy += ((t.y - z.y) / l * s.spd - z.vy) * k; }
      const nx = z.x + z.vx * dt, ny = z.y + z.vy * dt;
      if (!solidAt(W2.L, nx, z.y)) z.x = nx; else z.vx = -z.vx;
      if (!solidAt(W2.L, z.x, ny)) z.y = ny; else z.vy = -z.vy;
      pullIn(W2, z.x, z.y, z.r * 1.3, s.pull, dt);
      z.tk -= dt; if (z.tk <= 0) { z.tk += z.tick; W2.hash.query(z.x, z.y, z.r, (e) => W2.strike(p, e, s.dmg, { quiet: true })); }
      if (s.zap) { z.zt -= dt; if (z.zt <= 0) { z.zt = 0.6; const e = W2.randomEnemies(z.x, z.y, z.r * 2.2, 1)[0]; if (e) { W2.emit('l', z.x | 0, (z.y - 60) | 0, e.x | 0, e.y | 0, 1); W2.strike(p, e, s.zap, { quiet: true, stun: 0.15 }); } } }
    } });
}
// 武器每一發之後：小旋風、帶電氣流
export function vaneAfter(W, p, w, s, tgt) {
  const bf = p.bf, every = Math.max(1, (s.tornEvery || 4) - (bf.qx_tornMore || 0));
  if (w.n % every === 0) {
    const a = Math.atan2(tgt.y - p.y, tgt.x - p.x);
    tornado(W, p, p.x + Math.cos(a) * 40, p.y + Math.sin(a) * 40, a, { r: s.tornR * p.st.area * (1 + (bf.qx_tornR || 0)), dur: s.tornDur + (bf.qx_tornDur || 0), dmg: s.tornDmg, zap: s.zap ? s.dmg * 0.9 : 0, big: s.zap });
  }
  if (bf.qx_zap && W.rng.next() < bf.qx_zap) bolt(W, p, tgt.x, tgt.y, s.dmg * 1.2, 55, { stun: 0.2 });      // 分支：帶電氣流
}
// 每幀：雷暴雲、順風、好天氣
export function vaneTick(W, p, w, dt) {
  const bf = p.bf;
  if (bf.qx_cloud) {      // 分支：頭上跟著一朵雷暴雲，定期劈最近的敵人
    w.ct = (w.ct === undefined ? bf.qx_cloud : w.ct) - dt;
    if (w.ct <= 0) { const e = W.nearestEnemy(p.x, p.y, 420); w.ct = e ? bf.qx_cloud * p.st.cd : 0.3; if (e) bolt(W, p, e.x, e.y, w.s.dmg * 1.8, 70, { stun: 0.25 }); }
    if (!p.qxCloud || p.qxCloud.dead) p.qxCloud = W.addZone({ kind: 'qx_cloud', owner: p, follow: p, x: p.x, y: p.y, r: 40, dur: 1e9, tick: 9, upd(W2, z) { if (p.gone) z.dead = true; z.x = p.x; z.y = p.y; } });
  }
  if (bf.qx_tail || bf.qx_fair) {      // 分支：順風、好天氣（0.5 秒更新一次）
    w.at = (w.at || 0) - dt; if (w.at > 0) return; w.at = 0.5;
    const R = 260 * area(p);
    for (const q of W.players) if (!q.gone && !q.down && (q.x - p.x) ** 2 + (q.y - p.y) ** 2 <= R * R) {
      if (bf.qx_tail) q.buffs.qxtail = { t: 0.7, speed: bf.qx_tail, haste: bf.qx_tail * 0.7 };
      if (bf.qx_fair) W.heal(q, q.st.maxHp * bf.qx_fair * 0.5, p);
    }
  }
}

export default (K) => {
  const { channel, wdmg, addBuff, clusterOrAhead } = K;
  const typhoon = (W, p, c, R, dur, d, onEnd) => W.addZone({ kind: 'qx_typhoon', owner: p, x: c.x, y: c.y, r: R, dur, tick: 0.3, tk: 0.1,
    upd(W2, z, dt) { pullIn(W2, z.x, z.y, R * 1.25, 190 * (1 + (p.bf.qx_super || 0)), dt); z.tk -= dt; if (z.tk <= 0) { z.tk += z.tick; W2.hash.query(z.x, z.y, R, (e) => W2.strike(p, e, d, { quiet: true })); } },
    onEnd });
  const shieldTeam = (W, p, v) => { if (!v) return; for (const q of W.players) if (!q.gone && !q.down && (q.x - p.x) ** 2 + (q.y - p.y) ** 2 <= 320 * 320) { q.shield = Math.max(q.shield, q.st.maxHp * v * p.st.heal); W.emit('r', q.x | 0, q.y | 0, 50, 2); } };
  const clearSky = (W, p) => { const v = p.bf.qx_clear; if (!v) return; for (const q of W.players) if (!q.gone && !q.down) { W.heal(q, q.st.maxHp * v, p); addBuff(q, 'qxclear', { t: 6, haste: 0.2 }); W.emit('r', q.x | 0, q.y | 0, 60, 2); } };
  return {
    // 局部颱風：在敵人最多的地方捲起颱風，把周圍的敵人吸進去 3 秒，結束時炸開
    qx_typhoon(W, p) {
      const sup = p.bf.qx_super || 0, c = clusterOrAhead(W, p, 480, 200), R = 150 * area(p) * (1 + sup), d = wdmg(p);
      typhoon(W, p, c, R, 3 + sup * 4, d * 0.9, (W2) => { W2.aoe(c.x, c.y, R, d * 3, p, { kb: 240, sx: c.x, sy: c.y, fx: 5 }); W2.emit('sh', 5); });
      shieldTeam(W, p, p.bf.qx_baro);
      W.emit('a', 'swing');
    },
    // 氣象警報：6 秒暴風雨，畫面內不斷落雷，敵人全部緩速
    qx_alert(W, p) {
      const d = wdmg(p), every = 0.13 / (1 + (p.bf.qx_cell || 0)), stun = p.bf.qx_cell ? 0.2 + p.bf.qx_cell : 0;
      clearSky(W, p);
      W.addZone({ kind: 'qx_storm', owner: p, follow: p, x: p.x, y: p.y, r: 560, dur: 6, tick: 9, upd(W2, z) { z.x = p.x; z.y = p.y; } });
      let k = 0;
      channel(W, p, 6, every, (W2) => {
        const e = W2.randomEnemies(p.x, p.y, 560, 1)[0];
        if (e) bolt(W2, p, e.x + W2.rng.range(-16, 16), e.y + W2.rng.range(-16, 16), d * 2.2, 70, stun ? { stun } : {});
        if ((k++ % 4) === 0) W2.hash.query(p.x, p.y, 560, (q) => { q.slowF = Math.max(q.slowT > 0 ? q.slowF : 0, 0.4); q.slowT = Math.max(q.slowT, 0.6); });
      });
      W.emit('sh', 6);
    },
    // 颱風眼（覺醒寶具）：自己變成颱風眼 6 秒，身邊捲起巨大颱風把敵人吸進來絞碎，風眼裡的隊友受到的傷害 -30%
    qx_eye(W, p) {
      const R = 300 * area(p), d = wdmg(p);
      clearSky(W, p);
      W.addZone({ kind: 'qx_eye', owner: p, follow: p, x: p.x, y: p.y, r: R, dur: 6, tick: 0.25, tk: 0.1, zt: 0.3,
        upd(W2, z, dt) {
          z.x = p.x; z.y = p.y; if (p.down) { z.dead = true; return; }
          pullIn(W2, z.x, z.y, R * 1.3, 230, dt);
          W2.playersIn(z.x, z.y, 120, (q) => addBuff(q, 'qxeye', { t: 0.4, dr: 0.3 }));
          z.tk -= dt; if (z.tk <= 0) { z.tk += z.tick; W2.hash.query(z.x, z.y, R, (e) => W2.strike(p, e, d * 1.1, { quiet: true })); }
          z.zt -= dt; if (z.zt <= 0) { z.zt = 0.3; const e = W2.randomEnemies(z.x, z.y, R, 1)[0]; if (e) bolt(W2, p, e.x, e.y, d * 2.5, 60, { stun: 0.3 }); }
        } });
      W.emit('sh', 8);
    },
    // 颶風：雙龍捲 —— 朝前方放出兩道大龍捲，左右交叉橫掃 3 秒
    qx_twister(W, p) {
      const a = p.aim, d = wdmg(p);
      for (const s of [-0.35, 0.35]) tornado(W, p, p.x + Math.cos(a + s) * 50, p.y + Math.sin(a + s) * 50, a + s, { r: 95 * area(p) * (1 + (p.bf.qx_tornR || 0)), dur: 3 + (p.bf.qx_tornDur || 0), spd: 200, dmg: d * 1.1, pull: 220, big: 1 });
      W.emit('a', 'swing');
    },
    // 雷雨：落雷預報 —— 標記最多 6 個敵人（優先首領與精英），0.8 秒後各劈一道大雷
    qx_bolt(W, p) {
      const d = wdmg(p), es = W.enemiesIn(p.x, p.y, 520).filter((e) => !e.def.structure).sort((a, b) => (b.def.boss || b.elite ? 1 : 0) - (a.def.boss || a.elite ? 1 : 0) || b.hp - a.hp).slice(0, 6);
      for (const e of es) {
        W.addZone({ kind: 'qx_mark', owner: p, x: e.x, y: e.y, r: 60, delay: 0.8, dur: 0.85, tick: 9, tgt: e,
          upd(W2, z) { if (!z.tgt.dead) { z.x = z.tgt.x; z.y = z.tgt.y; } },
          onEnd: (W2, z) => bolt(W2, p, z.x, z.y, d * 7, 80, { stun: 0.5, crit: z.tgt.def.boss || z.tgt.elite ? 1 : 0 }) });
      }
      if (!es.length) bolt(W, p, p.x + Math.cos(p.aim) * 160, p.y + Math.sin(p.aim) * 160, d * 7, 80, { stun: 0.5 });
    },
    // 晴空：晴天 —— 6 秒內身邊出太陽：範圍內的隊友攻速 +25%、移動速度 +20%、每秒回復 2% 生命，敵人緩速
    qx_sunny(W, p) {
      const R = 260 * area(p);
      W.addZone({ kind: 'qx_sun', owner: p, follow: p, x: p.x, y: p.y, r: R, dur: 6, tick: 0.5, tk: 0,
        upd(W2, z, dt) {
          z.x = p.x; z.y = p.y; z.tk -= dt; if (z.tk > 0) return; z.tk += z.tick;
          W2.playersIn(z.x, z.y, R, (q) => { addBuff(q, 'qxsun', { t: 0.7, haste: 0.25, speed: 0.2 }); W2.heal(q, q.st.maxHp * 0.01, p); });
          W2.hash.query(z.x, z.y, R, (e) => { e.slowF = Math.max(e.slowT > 0 ? e.slowF : 0, 0.2); e.slowT = Math.max(e.slowT, 0.7); });
        } });
      shieldTeam(W, p, p.bf.qx_baro);
      W.emit('r', p.x | 0, p.y | 0, 80, 2);
    },
  };
};
