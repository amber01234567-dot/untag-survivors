// 敵人生成與 AI。AI[def.ai] = (W, e, dt, speed) => void
import { ENEMIES } from '../data/enemies.js';
import { TAU, dist2, angDiff, RNG } from '../core/util.js';
import { moveBody, solidAt } from './levelgen.js';
import { EL, EL_IDS, FOE } from '../data/gear.js';

export function spawnEnemy(W, id, x, y, o = {}) {
  const def = ENEMIES[id];
  const el = o.elite ? 1 : 0;
  const hp = def.hp * W.hpMul * (el ? 10 : 1) * (o.hpMul || 1) * (def.boss ? (1 + 0.38 * (W.n - 1)) / (1 + 0.55 * (W.n - 1)) * (1 - (W.weak || 0)) : 1 + W.ctl.cleared * 0.12);   // 首領血量隨人數的加成較緩
  const e = {
    id: (W.eid = (W.eid % 65000) + 1), def, x, y, r: def.r * (el ? 1.45 : 1), hp, maxHp: hp,
    speed: def.speed * (el ? 1.12 : 1) * W.rng.range(0.92, 1.08) * (1 + ((W.foe && W.foe.speed) || 0)), dmg: def.dmg * W.dmgMul * (el ? 1.3 : 1), elite: !!el,
    chill: 0, chillCd: 0, dotEl: 0, frzT: 0, shkT: 0, corr: 0, corrV: 0, kx: 0, ky: 0, slowT: 0, slowF: 0, stunT: 0, dot: 0, dotT: 0, dotAcc: 0, dotP: null, mark: 0, flash: 0, hitCd: 0.4,
    spawnT: o.instant ? 0 : 0.55, st: 0, t: W.rng.range(0, 10), fdx: 0, fdy: 0, zone: o.zone === undefined ? -1 : o.zone,
    face: 1, tgt: null, ai: {}, dead: false, noDrop: !!o.noDrop,
  };
  W.enemies.push(e);
  if (!o.instant) W.emit('sp', x | 0, y | 0, e.r | 0);
  return e;
}

export function updateEnemy(W, e, dt) {
  if (e.spawnT > 0) { e.spawnT -= dt; return; }
  e.t += dt; e.flash -= dt; e.mark -= dt; e.hitCd -= dt;
  if (e.dotT > 0) {
    e.dotT -= dt; e.dotAcc += dt;
    if (e.dotAcc >= 0.5) { e.dotAcc -= 0.5; W.damageEnemy(e, e.dot * 0.5, e.dotP, false, { quiet: W.rng.next() < 0.6 }); if (e.dead) return; }
  } else e.dot = 0;
  const def = e.def, L = W.L;
  if (e.kx || e.ky) {
    if (def.fly) { e.x += e.kx * dt; e.y += e.ky * dt; } else moveBody(L, e, e.kx * dt, e.ky * dt, e.r * 0.6);
    const f = Math.pow(0.0015, dt); e.kx *= f; e.ky *= f;
    if (Math.abs(e.kx) + Math.abs(e.ky) < 4) e.kx = e.ky = 0;
  }
  if (e.chillCd > 0) e.chillCd -= dt;
  if (e.corr > 0) e.corr -= dt;
  if (e.frzT > 0) e.frzT -= dt;
  if (e.cmark > 0) { e.cmark -= dt; if (e.cmark <= 0) e.cmarkV = 0; }
  if (e.shkT > 0) e.shkT -= dt;
  if (e.iceSh > 0) e.iceSh -= dt;
  if (e.stunT > 0) { e.stunT -= dt; return; }
  if (e.ai.guardBreak > 0) e.ai.guardBreak -= dt;
  let speed = e.speed;
  if (e.slowT > 0) { e.slowT -= dt; speed *= 1 - e.slowF; }
  if (e.hasteT > 0) { e.hasteT -= dt; speed *= 1.5; }      // 熔爐祭司的加速
  if (!e.tgt || e.tgt.down || e.tgt.gone || e.tgt.stealth > 0 || (W.tickN + e.id) % 30 === 0) e.tgt = pickTarget(W, e);
  AI[def.ai](W, e, dt, speed);
  if (e.dead) return;
  // 正式版的大型首領與討伐目標的精英：被地形卡住 2 秒以上、目標又在遠處，就跳到目標附近（避免整場卡在角落）
  if ((def.boss || e.hunt) && !def.fly && e.tgt && /^r\d/.test(def.id)) {
    e.stk = (e.stk || 0) + dt;
    if (e.sx0 === undefined) { e.sx0 = e.x; e.sy0 = e.y; }
    if (e.stk > 2) {
      if (e.st === 0 && !(e.ai.hold > 0) && Math.hypot(e.x - e.sx0, e.y - e.sy0) < 14 && Math.hypot(e.tgt.x - e.x, e.tgt.y - e.y) > 260) {
        for (let k = 0; k < 10; k++) { const a = W.rng.range(0, TAU), x = e.tgt.x + Math.cos(a) * 300, y = e.tgt.y + Math.sin(a) * 300; if (!solidAt(L, x, y) && !solidAt(L, x + e.r * 0.6, y) && !solidAt(L, x - e.r * 0.6, y)) { W.emit('sp', e.x | 0, e.y | 0, e.r | 0); e.x = x; e.y = y; e.spawnT = 0.6; W.emit('sp', x | 0, y | 0, e.r | 0); break; } }
      }
      e.stk = 0; e.sx0 = e.x; e.sy0 = e.y;
    }
  }
  // 接觸傷害
  if (e.dmg > 0 && e.hitCd <= 0 && def.ai !== 'exploder') {
    for (const p of W.players) {
      if (p.down || p.gone) continue;
      const rr = e.r + 13;
      if (dist2(e.x, e.y, p.x, p.y - 6) < rr * rr) { W.damagePlayer(p, e.dmg * (e.st === 2 && (def.ai === 'charger' || def.boss) ? 1.15 : def.boss ? 0.5 : 1), e); if (def.tagHit) W.playerDebuff(p, 'mark'); if (def.touchHit) W.playerDebuff(p, def.touchHit); e.hitCd = def.boss ? 1 : 0.7; break; }
    }
  }
  // 互相推擠
  //   怪很多時（割草模式 250 隻以上）改成每 3 格算一次；直接走雜湊格子，不用每隻怪建一個回呼函式（省垃圾回收）
  if (!def.boss && !def.structure && (W.tickN + e.id) % (W.enemies.length > 250 ? 3 : 2) === 0) {
    let px = 0, py = 0;
    const h = W.hash, cs = h.cs, pad = e.r + 44;
    const x0 = Math.max(0, Math.floor((e.x - pad) / cs)), x1 = Math.min(h.cols - 1, Math.floor((e.x + pad) / cs));
    const y0 = Math.max(0, Math.floor((e.y - pad) / cs)), y1 = Math.min(h.rows - 1, Math.floor((e.y + pad) / cs));
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const c = h.cells[cy * h.cols + cx];
      for (let k = 0; k < c.length; k++) {
        const o = c[k];
        if (o === e || o.dead || o.def.structure) continue;
        const dx = e.x - o.x, dy = e.y - o.y, rr = (e.r + o.r) * 0.85;
        if (dx * dx + dy * dy >= rr * rr) continue;
        const d = Math.hypot(dx, dy) || 0.01, ov = rr - d, m = o.def.boss ? 1 : 0.5;
        px += dx / d * ov * m; py += dy / d * ov * m;
      }
    }
    if (px || py) { px = Math.max(-4, Math.min(4, px)); py = Math.max(-4, Math.min(4, py)); if (def.fly) { e.x += px; e.y += py; } else moveBody(L, e, px, py, e.r * 0.6); }
  }
}

// 誘餌優先：在吸引範圍內的一般敵人會改追誘餌
function pickTarget(W, e) {
  if (W.decoys.length && !e.def.boss && !e.def.structure) for (const d of W.decoys) if (!d.gone && dist2(e.x, e.y, d.x, d.y) < d.r * d.r) return d;
  if (!e.def.boss && !e.def.structure) for (const q of W.players) if (q.tauntR && !q.down && !q.gone && dist2(e.x, e.y, q.x, q.y) < q.tauntR * q.tauntR) return q;      // 挑釁
  return W.nearestPlayer(e.x, e.y);
}
function seek(W, e, dt, speed, tx, ty) {
  const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy) || 1;
  if (e.def.boss && d < e.r + 14) return d;          // 首領貼到身邊就停下，不會整個疊在玩家身上
  if (e.def.fly) { e.x += dx / d * speed * dt; e.y += dy / d * speed * dt; }
  else {
    if ((W.tickN + e.id) % 6 === 0 || e.fdx === undefined) e.fd = W.flow.dir(e);
    if (d < 64 || e.fd <= 2 || (!e.fdx && !e.fdy) || (e.tgt && e.tgt.isDecoy)) moveBody(W.L, e, dx / d * speed * dt, dy / d * speed * dt, e.r * 0.6);
    else moveBody(W.L, e, e.fdx * speed * dt, e.fdy * speed * dt, e.r * 0.6);
  }
  if (Math.abs(dx) > 6) e.face = dx > 0 ? 1 : -1;
  return d;
}
function wander(W, e, dt, speed) {
  const a = e.t * 0.7 + e.id;
  if (e.def.fly) { e.x += Math.cos(a) * speed * 0.3 * dt; e.y += Math.sin(a) * speed * 0.3 * dt; } else moveBody(W.L, e, Math.cos(a) * speed * 0.3 * dt, Math.sin(a) * speed * 0.3 * dt, e.r * 0.6);
}
function shootAt(W, e, kind, a, speed, dmg, o) {
  return W.shoot(null, Object.assign({ kind, team: 1, x: e.x, y: e.y - e.r * 0.5, a, speed, dmg, life: 4, r: 8 }, o));
}

const AI = {
  boss_wb(W, e, dt) { if (W.wbAI) W.wbAI(W, e, dt); },      // 世界王：招式在 sim/wb.js
  chase(W, e, dt, sp) { if (!e.tgt) return wander(W, e, dt, sp); seek(W, e, dt, sp, e.tgt.x, e.tgt.y); },
  swarm(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const p = e.tgt, w = Math.sin(e.t * 5 + e.id) * 46;
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
    seek(W, e, dt, sp, p.x + (-dy / d) * w * Math.min(1, d / 120), p.y + (dx / d) * w * Math.min(1, d / 120));
  },
  shooter(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const p = e.tgt, def = e.def, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;      // 被吸到跟玩家完全重疊時距離是 0：不擋的話後面的除法會算出 NaN
    const ai = e.ai;
    if (ai.t === undefined) ai.t = W.rng.range(1, def.shotCd);
    if (e.st === 1) {                       // 預備動作
      ai.w -= dt;
      if (ai.w <= 0) {
        e.st = 0; ai.t = def.shotCd * W.rng.range(0.85, 1.15);
        const a = Math.atan2(p.y - 12 - e.y, p.x - e.x), n = (def.shotCount || 1) + (e.elite ? 2 : 0);
        for (let i = 0; i < n; i++) shootAt(W, e, def.proj, a + (n > 1 ? (i / (n - 1) - 0.5) * 0.5 : 0), def.shotSpeed, e.dmg, def.pHit ? { pHit: def.pHit } : undefined);
      }
      return;
    }
    if (d > def.shotRange * 0.85) seek(W, e, dt, sp, p.x, p.y);
    else if (d < def.shotRange * 0.45) { const dx = e.x - p.x, dy = e.y - p.y; if (def.fly) { e.x += dx / d * sp * 0.6 * dt; e.y += dy / d * sp * 0.6 * dt; } else moveBody(W.L, e, dx / d * sp * 0.6 * dt, dy / d * sp * 0.6 * dt, e.r * 0.6); }
    e.face = p.x > e.x ? 1 : -1;
    ai.t -= dt;
    if (ai.t <= 0 && d < def.shotRange * 1.2) { e.st = 1; ai.w = 0.5; }
  },
  charger(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const p = e.tgt, ai = e.ai;
    if (e.st === 0) {
      const d = seek(W, e, dt, sp, p.x, p.y);
      ai.cd = (ai.cd || 0) - dt;
      if (d < 290 && d > 70 && ai.cd <= 0) { e.st = 1; ai.w = 0.7; }
    } else if (e.st === 1) {
      ai.a = Math.atan2(p.y - e.y, p.x - e.x); e.face = p.x > e.x ? 1 : -1;
      ai.w -= dt; if (ai.w <= 0) { e.st = 2; ai.w = 0.55; }
    } else if (e.st === 2) {
      const hit = moveBody(W.L, e, Math.cos(ai.a) * sp * 4.6 * dt, Math.sin(ai.a) * sp * 4.6 * dt, e.r * 0.6);
      ai.w -= dt; if (ai.w <= 0 || hit) { e.st = 3; ai.w = 0.7; }
    } else { ai.w -= dt; if (ai.w <= 0) { e.st = 0; ai.cd = 1.6; } }
  },
  exploder(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    if (e.st === 1) {
      e.ai.w -= dt;
      if (e.ai.w <= 0) {
        W.playersIn(e.x, e.y, e.def.boomR, (p) => W.damagePlayer(p, e.dmg));
        W.emit('b', e.x | 0, e.y | 0, e.def.boomR, 3);
        W.killEnemy(e, null);
      }
      return;
    }
    const d = seek(W, e, dt, sp, e.tgt.x, e.tgt.y);
    if (d < 48) { e.st = 1; e.ai.w = 0.75; }
  },
  blink(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const p = e.tgt, d = seek(W, e, dt, sp, p.x, p.y);
    e.ai.t = (e.ai.t === undefined ? W.rng.range(2, 4) : e.ai.t) - dt;
    if (e.ai.t <= 0 && d > 190) {
      e.ai.t = 3.6;
      for (let i = 0; i < 6; i++) {
        const a = W.rng.range(0, TAU), x = p.x + Math.cos(a) * 120, y = p.y + Math.sin(a) * 120;
        if (!solidAt(W.L, x, y)) { W.emit('r', e.x | 0, e.y | 0, 30, 6); e.x = x; e.y = y; e.spawnT = 0.45; W.emit('sp', x | 0, y | 0, e.r | 0); break; }
      }
    }
  },
  // 追擊 + 定時向四周放一圈子彈
  burst(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const def = e.def, ai = e.ai;
    if (ai.t === undefined) ai.t = W.rng.range(1.5, def.shotCd);
    if (e.st === 1) {
      ai.w -= dt;
      if (ai.w <= 0) { e.st = 0; ai.t = def.shotCd; const n = def.shotCount + (e.elite ? 4 : 0), off = W.rng.range(0, TAU); for (let i = 0; i < n; i++) shootAt(W, e, def.proj, off + i * TAU / n, def.shotSpeed, e.dmg * 0.6); }
      return;
    }
    const d = seek(W, e, dt, sp, e.tgt.x, e.tgt.y);
    ai.t -= dt;
    if (ai.t <= 0 && d < 330) { e.st = 1; ai.w = 0.6; }
  },
  // 保持距離，朝玩家腳下拋射（落點有預警圈）
  lobber(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const p = e.tgt, def = e.def, ai = e.ai, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    if (ai.t === undefined) ai.t = W.rng.range(1, def.shotCd);
    if (d > def.shotRange * 0.85) seek(W, e, dt, sp, p.x, p.y);
    else if (d < def.shotRange * 0.4) moveBody(W.L, e, (e.x - p.x) / d * sp * 0.6 * dt, (e.y - p.y) / d * sp * 0.6 * dt, e.r * 0.6);
    e.face = p.x > e.x ? 1 : -1;
    ai.t -= dt;
    if (ai.t <= 0 && d < def.shotRange * 1.15 && !p.isDecoy) {
      ai.t = def.shotCd * W.rng.range(0.85, 1.15); e.st = 1; ai.w = 0.4;
      const n = e.elite ? 3 : 1;
      for (let i = 0; i < n; i++) warn(W, p.x + (i ? W.rng.range(-110, 110) : 0), p.y + (i ? W.rng.range(-110, 110) : 0), 78, 1.15 + i * 0.2, e.dmg);
    }
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; }
  },
  flee(W, e, dt, sp) {
    const p = W.nearestPlayer(e.x, e.y, true);
    e.ai.life = (e.ai.life === undefined ? 16 : e.ai.life) - dt;
    if (e.ai.life <= 0) { e.dead = true; W.emit('r', e.x | 0, e.y | 0, 30, 0); W.ctl.onKill(e, true); return; }
    e.ai.w = (e.ai.w || 0) - dt;
    if (e.ai.w <= 0) { e.ai.w = 0.5; const base = p ? Math.atan2(e.y - p.y, e.x - p.x) : 0; e.ai.a = base + W.rng.range(-1.1, 1.1); }
    const near = p && dist2(e.x, e.y, p.x, p.y) < 320 * 320;
    const hit = moveBody(W.L, e, Math.cos(e.ai.a) * sp * (near ? 1 : 0.4) * dt, Math.sin(e.ai.a) * sp * (near ? 1 : 0.4) * dt, e.r * 0.6);
    if (hit) e.ai.a += 1.9;
    e.face = Math.cos(e.ai.a) > 0 ? 1 : -1;
  },
  nest(W, e, dt) {
    e.ai.t = (e.ai.t === undefined ? 1.5 : e.ai.t) - dt;
    if (e.ai.t > 0) return;
    e.ai.t = 4 / Math.sqrt(W.rateMul);
    if (W.enemies.length > 240) return;
    const a = W.rng.range(0, TAU), x = e.x + Math.cos(a) * 44, y = e.y + Math.sin(a) * 44;
    if (!solidAt(W.L, x, y)) spawnEnemy(W, W.rng.weighted(W.stage.pool), x, y, { zone: e.zone });
  },

  // ── 首領：垃圾巨像 ──
  boss_golem(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.5;
    if (!e.tgt) return;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    seek(W, e, dt, sp * (p2 ? 1.35 : 1), e.tgt.x, e.tgt.y);
    ai.cd = (ai.cd === undefined ? 2.5 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 3 : 4.2; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 3;
    if (m === 1) {
      for (const p of W.alive()) { warn(W, p.x, p.y, 105, 1.0, e.dmg * 1.2); if (p2) for (let i = 0; i < 2; i++) warn(W, p.x + W.rng.range(-170, 170), p.y + W.rng.range(-170, 170), 85, 1.25, e.dmg * 1.2); }
    } else if (m === 2) {
      const volley = (off) => { for (let i = 0; i < 14; i++) shootAt(W, e, 'e_trash', off + i * TAU / 14, 175, e.dmg * 0.6, { r: 10 }); W.emit('sh', 4); };
      volley(0); ai.q.push({ t: 0.55, fn: () => volley(0.2) }); if (p2) ai.q.push({ t: 0.55, fn: () => volley(0.4) });
    } else {
      for (let i = 0; i < (p2 ? 8 : 5); i++) { const a = i * 1.26; summon(W, e, i % 4 === 3 ? 'bag' : 'slime', a, 80); }
    }
  },
  // ── 首領：鐵籠拳王 ──
  boss_champ(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.4;
    if (!e.tgt) return;
    const p = e.tgt;
    if (e.st === 1) {                               // 蓄力
      ai.w -= dt; e.face = Math.cos(ai.a) > 0 ? 1 : -1;
      if (ai.w <= 0) { e.st = 2; ai.w = 0.42; }
      return;
    }
    if (e.st === 2) {                               // 衝刺拳
      const hit = moveBody(W.L, e, Math.cos(ai.a) * 1300 * dt, Math.sin(ai.a) * 1300 * dt, e.r * 0.6);
      ai.w -= dt;
      if (ai.w <= 0 || hit) { e.st = 0; W.emit('sh', 8); warn(W, e.x, e.y, 150, 0.35, e.dmg); if (ai.chain > 0) { ai.chain--; startDash(W, e, 0.5); } }
      return;
    }
    if (ai.spin > 0) {                              // 鎖鏈彈幕
      ai.spin -= dt; ai.sa = (ai.sa || 0) + dt * 2.4; ai.st = (ai.st || 0) - dt;
      if (ai.st <= 0) { ai.st = 0.13; for (let i = 0; i < (p2 ? 3 : 2); i++) shootAt(W, e, 'e_chain', ai.sa + i * TAU / (p2 ? 3 : 2), 200, e.dmg * 0.55); }
      seek(W, e, dt, sp * 0.4, p.x, p.y);
      return;
    }
    seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.5 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.8 : 3.8; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 3;
    if (m === 1) { ai.chain = p2 ? 2 : 0; startDash(W, e, 0.75); }
    else if (m === 2) { warn(W, e.x, e.y, 235, 0.9, e.dmg * 1.5); ai.q = 1; W.addZone({ kind: 'shadow', x: e.x, y: e.y, r: 0, dur: 0.95, tick: 9, team: 1, onEnd: (W2) => { if (!e.dead) for (let i = 0; i < 12; i++) shootAt(W2, e, 'e_chain', i * TAU / 12, 210, e.dmg * 0.55); } }); }
    else ai.spin = 3;
  },
  // ── 首領：核心守門者 ──
  boss_warden(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, ph = hpP < 0.33 ? 2 : hpP < 0.66 ? 1 : 0;
    if (!e.tgt) return;
    const p = e.tgt;
    seek(W, e, dt, sp * (ai.spiral > 0 ? 0.3 : 1), p.x, p.y);
    if (ai.spiral > 0) {
      ai.spiral -= dt; ai.sa = (ai.sa || 0) + dt * (1.5 + ph * 0.3); ai.st = (ai.st || 0) - dt;
      if (ai.st <= 0) { ai.st = 0.11; for (let i = 0; i < 3 + ph; i++) shootAt(W, e, 'e_orb', ai.sa + i * TAU / (3 + ph), 190, e.dmg * 0.5); }
      return;
    }
    ai.cd = (ai.cd === undefined ? 2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 3.6 - ph * 0.5; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 4;
    if (m === 1) ai.spiral = 3.2;
    else if (m === 2) {
      const base = W.rng.range(0, TAU), n = 5 + ph;
      for (let v = 0; v <= (ph ? 1 : 0); v++) for (let i = 0; i < n; i++) W.addZone({ kind: 'e_beam', team: 1, x: e.x, y: e.y, a: base + i * TAU / n + v * Math.PI / n, len: 900, w: 34, delay: 1.1 + v * 0.7, dur: 1.9 + v * 0.7, tick: 0.12, dmg: e.dmg * 0.9 });
    } else if (m === 3) {
      const z = W.L.zones[e.zone];
      if (z) { for (let i = 0; i < 8; i++) { const x = z.cx + W.rng.range(-360, 360), y = z.cy + W.rng.range(-260, 260); if (!solidAt(W.L, x, y)) { W.emit('r', e.x | 0, e.y | 0, 80, 6); e.x = x; e.y = y; W.emit('r', x | 0, y | 0, 80, 6); break; } } }
      for (let i = 0; i < 18; i++) shootAt(W, e, 'e_orb', i * TAU / 18, 165, e.dmg * 0.5);
      for (let i = 0; i < 5 + ph * 2; i++) summon(W, e, i % 3 ? 'bug' : 'virus', i * 1.3, 90);
    } else {
      for (const q of W.alive()) for (let i = 0; i < 3 + ph; i++) warn(W, q.x + (i ? W.rng.range(-140, 140) : 0), q.y + (i ? W.rng.range(-140, 140) : 0), 90, 0.9 + i * 0.3, e.dmg * 1.3);
    }
  },
  // ── 首領：暴走聯結車（連續衝撞 + 沿路爆炸、廢氣彈幕、召喚） ──
  boss_rig(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    if (e.st === 1) { ai.w -= dt; e.face = Math.cos(ai.a) > 0 ? 1 : -1; if (ai.w <= 0) { e.st = 2; ai.w = 0.55; ai.trail = 0; } return; }
    if (e.st === 2) {
      const hit = moveBody(W.L, e, Math.cos(ai.a) * 1150 * dt, Math.sin(ai.a) * 1150 * dt, e.r * 0.6);
      ai.w -= dt; ai.trail -= dt;
      if (ai.trail <= 0) { ai.trail = 0.09; warn(W, e.x, e.y, 70, 0.75, e.dmg * 0.9); }
      if (ai.w <= 0 || hit) { e.st = 0; W.emit('sh', 9); warn(W, e.x, e.y, 160, 0.4, e.dmg * 1.1); if (ai.chain > 0) { ai.chain--; startDash(W, e, 0.55); } }
      return;
    }
    seek(W, e, dt, sp * (p2 ? 1.25 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.5 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.8 : 3.8; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 4;
    if (m === 1 || m === 3) { ai.chain = p2 ? 3 : m === 3 ? 2 : 1; startDash(W, e, 0.8); }
    else if (m === 2) {
      const volley = (off, sp2) => { for (let i = 0; i < 16; i++) shootAt(W, e, 'e_trash', off + i * TAU / 16, sp2, e.dmg * 0.55, { r: 10 }); W.emit('sh', 4); };
      volley(0, 180); ai.q.push({ t: 0.5, fn: () => volley(0.2, 210) }); ai.q.push({ t: 0.5, fn: () => volley(0.4, 180) }); if (p2) ai.q.push({ t: 0.5, fn: () => volley(0.1, 240) });
    } else {
      for (let i = 0; i < (p2 ? 9 : 6); i++) summon(W, e, i % 3 === 2 ? 'barrelbug' : 'tumble', i * 1.1, 90);
      for (const q of W.alive()) warn(W, q.x, q.y, 110, 1.0, e.dmg * 1.2);
    }
  },
  // ── 首領：沙蟲女王（潛沙突襲、酸液轟炸、甩尾光束、召喚） ──
  // 冰霜船長：船錨三連砸、肚皮滑行衝撞、冰錐彈幕、召喚企鵝＋冰柱
  boss_captain(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    if (e.st === 1) { ai.w -= dt; e.face = Math.cos(ai.a) > 0 ? 1 : -1; if (ai.w <= 0) { e.st = 2; ai.w = 0.6; } return; }
    if (e.st === 2) {
      const hit = moveBody(W.L, e, Math.cos(ai.a) * 980 * dt, Math.sin(ai.a) * 980 * dt, e.r * 0.6);
      ai.w -= dt;
      if (ai.w <= 0 || hit) { e.st = 0; W.emit('sh', 8); warn(W, e.x, e.y, 150, 0.4, e.dmg * 1.1); if (ai.chain > 0) { ai.chain--; startDash(W, e, 0.6); } }
      return;
    }
    seek(W, e, dt, sp * (p2 ? 1.25 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.5 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.9 : 3.9; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 4;
    if (m === 1) {                               // 船錨三連砸：朝玩家方向一路砸過去
      const a = Math.atan2(p.y - e.y, p.x - e.x), n = p2 ? 5 : 3;
      for (let i = 0; i < n; i++) { const d = 130 + i * 150; ai.q.push({ t: i ? 0.28 : 0, fn: () => { warn(W, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, 115, 0.85, e.dmg * 1.3); W.emit('sh', 5); } }); }
    } else if (m === 2) { ai.chain = p2 ? 2 : 1; startDash(W, e, 0.8); }          // 肚皮滑行
    else if (m === 3) {                          // 冰錐彈幕
      const volley = (off, sp2) => { for (let i = 0; i < 14; i++) shootAt(W, e, 'e_ice', off + i * TAU / 14, sp2, e.dmg * 0.55, { r: 10 }); W.emit('sh', 4); };
      volley(0, 190); ai.q.push({ t: 0.55, fn: () => volley(0.22, 220) }); if (p2) ai.q.push({ t: 0.55, fn: () => volley(0.44, 200) });
    } else {                                     // 召喚企鵝 + 冰柱砸向每個玩家
      for (let i = 0; i < (p2 ? 7 : 5); i++) summon(W, e, i % 3 === 2 ? 'pengu' : 'snowling', i * 1.2, 90);
      for (const q of W.alive()) { warn(W, q.x, q.y, 105, 1.0, e.dmg * 1.2); if (p2) warn(W, q.x + W.rng.range(-140, 140), q.y + W.rng.range(-140, 140), 105, 1.3, e.dmg * 1.2); }
    }
  },
  // 冰晶巨像：震地衝擊圈、水晶尖刺直線、召喚冰靈；半血後落石更多
  boss_icegolem(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    seek(W, e, dt, sp * (p2 ? 1.2 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.5 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 3.0 : 4.0; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 4;
    if (m === 1) {                               // 震地：自己腳下 + 向外兩圈
      warn(W, e.x, e.y, 170, 0.9, e.dmg * 1.4); W.emit('sh', 6);
      for (let ring = 1; ring <= (p2 ? 3 : 2); ring++) ai.q.push({ t: 0.5, fn: () => { const n = 6 + ring * 2, rr = 150 + ring * 150; for (let i = 0; i < n; i++) warn(W, e.x + Math.cos(i * TAU / n + ring) * rr, e.y + Math.sin(i * TAU / n + ring) * rr, 86, 0.8, e.dmg * 1.1); W.emit('sh', 5); } });
    } else if (m === 2) {                        // 水晶尖刺：朝每個玩家一條直線
      for (const q of W.alive()) { const a = Math.atan2(q.y - e.y, q.x - e.x); for (let k = 0; k < (p2 ? 3 : 1); k++) W.addZone({ kind: 'e_beam', team: 1, x: e.x, y: e.y, a: a + (k - (p2 ? 1 : 0)) * 0.35, len: 620, w: 54, delay: 0.95, dur: 1.25, tick: 9, dmg: e.dmg * 1.3 }); }
      W.emit('sh', 4);
    } else if (m === 3) {                        // 水晶碎片彈幕
      const volley = (off, sp2) => { for (let i = 0; i < 12; i++) shootAt(W, e, 'e_ice', off + i * TAU / 12, sp2, e.dmg * 0.55, { r: 11 }); };
      volley(0, 170); ai.q.push({ t: 0.45, fn: () => volley(0.26, 200) }); ai.q.push({ t: 0.45, fn: () => volley(0.13, 230) }); if (p2) ai.q.push({ t: 0.45, fn: () => volley(0.39, 200) });
    } else {                                     // 召喚冰靈 + 落石
      for (let i = 0; i < (p2 ? 7 : 5); i++) summon(W, e, i % 2 ? 'frostwisp' : 'snowling', i * 1.1, 95);
      for (const q of W.alive()) for (let i = 0; i < (p2 ? 4 : 2); i++) warn(W, q.x + (i ? W.rng.range(-160, 160) : 0), q.y + (i ? W.rng.range(-160, 160) : 0), 96, 1.0 + i * 0.25, e.dmg * 1.2);
    }
  },
  // 冰雪女王：瞬移、扇形冰槍、暴風雪（大量冰柱）、召喚雪鴞與衛兵；半血後冰槍變成全方位
  boss_icequeen(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    // 保持中距離：太近後退、太遠靠近
    if (d > 380) seek(W, e, dt, sp, p.x, p.y); else if (d < 230) moveBody(W.L, e, (e.x - p.x) / d * sp * 0.8 * dt, (e.y - p.y) / d * sp * 0.8 * dt, e.r * 0.6);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.6 : 3.5; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 4;
    const fan = (n, spread, sp2) => { const a = Math.atan2(p.y - e.y, p.x - e.x); for (let i = 0; i < n; i++) shootAt(W, e, 'e_ice', a + (i - (n - 1) / 2) * spread, sp2, e.dmg * 0.6, { r: 10 }); };
    if (m === 1) { fan(7, 0.16, 250); ai.q.push({ t: 0.4, fn: () => fan(9, 0.14, 280) }); if (p2) ai.q.push({ t: 0.4, fn: () => { for (let i = 0; i < 18; i++) shootAt(W, e, 'e_ice', i * TAU / 18, 210, e.dmg * 0.55, { r: 10 }); } }); }
    else if (m === 2) {                          // 瞬移到玩家附近，落點爆出冰環
      const a = W.rng.range(0, TAU), tx = p.x + Math.cos(a) * 260, ty = p.y + Math.sin(a) * 260;
      if (!solidAt(W.L, tx, ty)) { W.emit('r', e.x | 0, e.y | 0, 90, 1); e.x = tx; e.y = ty; W.emit('r', e.x | 0, e.y | 0, 120, 1); }
      warn(W, e.x, e.y, 180, 0.8, e.dmg * 1.3);
      ai.q.push({ t: 0.9, fn: () => { for (let i = 0; i < 14; i++) shootAt(W, e, 'e_ice', i * TAU / 14, 220, e.dmg * 0.55, { r: 10 }); } });
    } else if (m === 3) {                        // 暴風雪：連續幾波冰柱追著每個玩家
      for (let k = 0; k < (p2 ? 6 : 4); k++) ai.q.push({ t: k ? 0.4 : 0, fn: () => { for (const q of W.alive()) { warn(W, q.x + W.rng.range(-50, 50), q.y + W.rng.range(-50, 50), 92, 0.9, e.dmg * 1.1); warn(W, q.x + W.rng.range(-190, 190), q.y + W.rng.range(-190, 190), 92, 1.1, e.dmg * 1.1); } } });
      W.emit('sh', 5);
    } else for (let i = 0; i < (p2 ? 7 : 5); i++) summon(W, e, i % 3 === 0 ? 'iceguard' : 'snowowl', i * 1.2, 110);
  },
  // 熔岩蠻牛：連續衝撞並留下火焰路徑、踏地噴發（向外擴散的火圈）、火球彈幕、召喚火星子
  boss_lavabull(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    if (e.st === 1) { ai.w -= dt; e.face = Math.cos(ai.a) > 0 ? 1 : -1; if (ai.w <= 0) { e.st = 2; ai.w = 0.6; ai.trail = 0; } return; }
    if (e.st === 2) {
      const hit = moveBody(W.L, e, Math.cos(ai.a) * 1180 * dt, Math.sin(ai.a) * 1180 * dt, e.r * 0.6);
      ai.w -= dt; ai.trail -= dt;
      if (ai.trail <= 0) { ai.trail = 0.08; warn(W, e.x, e.y, 74, 0.7, e.dmg * 0.9); }          // 火焰路徑
      if (ai.w <= 0 || hit) { e.st = 0; W.emit('sh', 9); warn(W, e.x, e.y, 165, 0.4, e.dmg * 1.1); if (ai.chain > 0) { ai.chain--; startDash(W, e, 0.5); } }
      return;
    }
    seek(W, e, dt, sp * (p2 ? 1.3 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.7 : 3.7; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 4;
    if (m === 1 || m === 3) { ai.chain = p2 ? 3 : m === 3 ? 2 : 1; startDash(W, e, 0.75); }
    else if (m === 2) {                          // 踏地噴發：三圈由內往外
      warn(W, e.x, e.y, 150, 0.7, e.dmg * 1.3); W.emit('sh', 6);
      for (let ring = 1; ring <= (p2 ? 4 : 3); ring++) ai.q.push({ t: 0.42, fn: () => { const n = 5 + ring * 3, rr = 120 + ring * 135; for (let i = 0; i < n; i++) warn(W, e.x + Math.cos(i * TAU / n + ring * 0.5) * rr, e.y + Math.sin(i * TAU / n + ring * 0.5) * rr, 80, 0.75, e.dmg * 1.1); W.emit('sh', 4); } });
    } else {                                     // 火球彈幕 + 召喚火星子
      const volley = (off, sp2) => { for (let i = 0; i < 14; i++) shootAt(W, e, 'e_fire', off + i * TAU / 14, sp2, e.dmg * 0.55, { r: 10 }); };
      volley(0, 190); ai.q.push({ t: 0.5, fn: () => volley(0.22, 220) }); if (p2) ai.q.push({ t: 0.5, fn: () => volley(0.11, 250) });
      for (let i = 0; i < (p2 ? 7 : 5); i++) summon(W, e, i % 3 === 2 ? 'bombbeetle' : 'ember', i * 1.2, 95);
    }
  },
  // 黑曜石巨蠍：尾刺甩熔岩彈、鉗子橫掃（面前一排）、鑽地突襲
  boss_obscorp(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    if (e.st === 3) {                            // 鑽在地下：無法被打，時間到從玩家腳下鑽出
      ai.w -= dt;
      if (ai.w <= 0) { e.x = ai.tx; e.y = ai.ty; e.st = 0; e.spawnT = 0.35; W.emit('sp', e.x | 0, e.y | 0, e.r | 0); W.emit('sh', 9); for (let i = 0; i < 10; i++) shootAt(W, e, 'e_fire', i * TAU / 10, 210, e.dmg * 0.55, { r: 10 }); }
      return;
    }
    seek(W, e, dt, sp * (p2 ? 1.25 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.8 : 3.8; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 4;
    if (m === 1) {                               // 尾刺熔岩彈：落在每個玩家附近
      for (let k = 0; k < (p2 ? 4 : 3); k++) ai.q.push({ t: k ? 0.4 : 0, fn: () => { for (const q of W.alive()) warn(W, q.x + W.rng.range(-70, 70), q.y + W.rng.range(-70, 70), 98, 1.0, e.dmg * 1.2); } });
    } else if (m === 2) {                        // 鉗子橫掃：面前一排，然後反方向再一排
      const a = Math.atan2(p.y - e.y, p.x - e.x), sweep = (dir) => { for (let i = -2; i <= 2; i++) warn(W, e.x + Math.cos(a + i * 0.42 * dir) * 190, e.y + Math.sin(a + i * 0.42 * dir) * 190, 96, 0.55 + (i + 2) * 0.12, e.dmg * 1.3); W.emit('sh', 5); };
      sweep(1); ai.q.push({ t: 1.2, fn: () => sweep(-1) }); if (p2) ai.q.push({ t: 1.0, fn: () => sweep(1) });
    } else if (m === 3) {                        // 鑽地突襲
      const tp = W.nearestPlayer(e.x, e.y, true) || p;
      ai.tx = tp.x; ai.ty = tp.y; if (solidAt(W.L, ai.tx, ai.ty)) { ai.tx = e.x; ai.ty = e.y; }
      W.emit('r', e.x | 0, e.y | 0, 120, 6); e.st = 3; ai.w = 1.25; e.x = -9999; e.y = -9999;
      warn(W, ai.tx, ai.ty, 175, 1.25, e.dmg * 1.5);
    } else {                                     // 召喚 + 火球彈幕
      for (let i = 0; i < (p2 ? 7 : 5); i++) summon(W, e, i % 3 === 2 ? 'obgolem' : i % 3 === 1 ? 'bombbeetle' : 'ember', i * 1.2, 100);
      const volley = (off) => { for (let i = 0; i < 12; i++) shootAt(W, e, 'e_fire', off + i * TAU / 12, 200, e.dmg * 0.55, { r: 10 }); };
      volley(0); ai.q.push({ t: 0.5, fn: () => volley(0.26) });
    }
  },
  // 炎龍：扇形吐息（連續幾波）、俯衝（長距離衝撞留下火路）、隕石雨、召喚幼龍；半血後吐息變成掃射
  boss_firedragon(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    if (e.st === 1) { ai.w -= dt; e.face = Math.cos(ai.a) > 0 ? 1 : -1; if (ai.w <= 0) { e.st = 2; ai.w = 0.7; ai.trail = 0; } return; }
    if (e.st === 2) {
      const hit = moveBody(W.L, e, Math.cos(ai.a) * 1250 * dt, Math.sin(ai.a) * 1250 * dt, e.r * 0.6);
      ai.w -= dt; ai.trail -= dt;
      if (ai.trail <= 0) { ai.trail = 0.07; warn(W, e.x, e.y, 82, 0.65, e.dmg * 0.9); }
      if (ai.w <= 0 || hit) { e.st = 0; W.emit('sh', 10); warn(W, e.x, e.y, 180, 0.4, e.dmg * 1.2); if (ai.chain > 0) { ai.chain--; startDash(W, e, 0.55); } }
      return;
    }
    if (d > 330) seek(W, e, dt, sp * (p2 ? 1.2 : 1), p.x, p.y); else if (d < 190) moveBody(W.L, e, (e.x - p.x) / d * sp * 0.6 * dt, (e.y - p.y) / d * sp * 0.6 * dt, e.r * 0.6);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.7 : 3.6; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 5;
    const breath = (a, n, spread, sp2) => { for (let i = 0; i < n; i++) shootAt(W, e, 'e_fire', a + (i - (n - 1) / 2) * spread, sp2 * W.rng.range(0.9, 1.1), e.dmg * 0.55, { r: 11 }); };
    if (m === 1 || m === 4) {                    // 吐息：對著玩家連噴幾波；半血後左右掃
      const a0 = Math.atan2(p.y - e.y, p.x - e.x), waves = p2 ? 7 : 5;
      for (let k = 0; k < waves; k++) ai.q.push({ t: k ? 0.22 : 0, fn: () => { const q = e.tgt || p, a = p2 ? a0 + (k - (waves - 1) / 2) * 0.22 : Math.atan2(q.y - e.y, q.x - e.x); breath(a, 7, 0.11, 270); } });
      W.emit('sh', 4);
    } else if (m === 2) { ai.chain = p2 ? 2 : 1; startDash(W, e, 0.9); }           // 俯衝
    else if (m === 3) {                          // 隕石雨
      for (let k = 0; k < (p2 ? 6 : 4); k++) ai.q.push({ t: k ? 0.38 : 0, fn: () => { for (const q of W.alive()) { warn(W, q.x + W.rng.range(-40, 40), q.y + W.rng.range(-40, 40), 100, 0.95, e.dmg * 1.2); for (let i = 0; i < 2; i++) warn(W, q.x + W.rng.range(-230, 230), q.y + W.rng.range(-230, 230), 100, 1.15, e.dmg * 1.2); } W.emit('sh', 3); } });
    } else for (let i = 0; i < (p2 ? 6 : 4); i++) summon(W, e, i % 2 ? 'whelp' : 'firebat', i * 1.5, 120);
  },
  // 沼澤巨蛙：長舌直線突刺、高高跳起砸下、吐出會留在地上的毒泡（小毒霧）、召喚毒泥怪
  boss_bogfrog(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    const jump = () => { const tp = W.nearestPlayer(e.x, e.y, true) || p; ai.tx = tp.x; ai.ty = tp.y; if (solidAt(W.L, ai.tx, ai.ty)) { ai.tx = e.x; ai.ty = e.y; } W.emit('r', e.x | 0, e.y | 0, 110, 6); e.st = 3; ai.w = 1.1; e.x = -9999; e.y = -9999; warn(W, ai.tx, ai.ty, 185, 1.1, e.dmg * 1.5); };
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    if (e.st === 3) {                            // 跳在空中：打不到，時間到砸在預警圈上
      ai.w -= dt;
      if (ai.w <= 0) {
        e.x = ai.tx; e.y = ai.ty; e.st = 0; e.spawnT = 0.3; W.emit('sp', e.x | 0, e.y | 0, e.r | 0); W.emit('sh', 10);
        for (let i = 0; i < 12; i++) shootAt(W, e, 'e_spore', i * TAU / 12, 200, e.dmg * 0.5, { r: 10 });
        if (ai.hops > 0) { ai.hops--; ai.q.push({ t: 0.6, fn: () => jump() }); }
      }
      return;
    }
    seek(W, e, dt, sp * (p2 ? 1.25 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.9 : 3.9; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 4;
    if (m === 1) {                               // 長舌突刺：朝每個玩家一條細長直線，半血後連刺兩次
      const tongue = () => { for (const q of W.alive()) W.addZone({ kind: 'e_beam', team: 1, x: e.x, y: e.y, a: Math.atan2(q.y - e.y, q.x - e.x), len: 680, w: 46, delay: 0.8, dur: 1.05, tick: 9, dmg: e.dmg * 1.4 }); W.emit('sh', 3); };
      tongue(); if (p2) ai.q.push({ t: 1.15, fn: tongue });
    } else if (m === 2) { ai.hops = p2 ? 2 : 1; jump(); }
    else if (m === 3) {                          // 毒泡：落在玩家附近，留下小片毒霧
      for (const q of W.alive()) for (let i = 0; i < (p2 ? 4 : 3); i++) W.addFog(q.x + W.rng.range(-170, 170), q.y + W.rng.range(-170, 170), 95, 1.1, 5, e.dmg * 0.22);
    } else for (let i = 0; i < (p2 ? 8 : 6); i++) summon(W, e, i % 3 === 2 ? 'mosquito' : 'mudling', i * 1.05, 100);
  },
  // 孢子母菇：不會移動。旋轉的孢子彈幕（有缺口可鑽）、向外擴散的毒霧環、不斷長出小菇；半血後彈幕加密、霧環多一圈
  boss_sporemother(W, e, dt) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    if (e.tgt) e.face = e.tgt.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.6 : 3.4; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 4;
    if (m === 1 || m === 3) {                    // 旋轉彈幕：每波留一個缺口，缺口位置逐波轉動
      const n = p2 ? 22 : 18, waves = p2 ? 6 : 4, g0 = W.rng.range(0, TAU), dir = m === 1 ? 1 : -1;
      for (let k = 0; k < waves; k++) ai.q.push({ t: k ? 0.5 : 0, fn: () => { const gap = g0 + dir * k * 0.5; for (let i = 0; i < n; i++) { const a = i * TAU / n; if (Math.abs(Math.atan2(Math.sin(a - gap), Math.cos(a - gap))) < 0.42) continue; shootAt(W, e, 'e_spore', a, 185, e.dmg * 0.5, { r: 10 }); } W.emit('sh', 2); } });
    } else if (m === 2) {                        // 毒霧環：由內往外一圈一圈
      for (let ring = 1; ring <= (p2 ? 4 : 3); ring++) ai.q.push({ t: ring > 1 ? 0.9 : 0, fn: () => { const n = 4 + ring * 2, rr = 110 + ring * 150; for (let i = 0; i < n; i++) W.addFog(e.x + Math.cos(i * TAU / n + ring * 0.6) * rr, e.y + Math.sin(i * TAU / n + ring * 0.6) * rr, 95, 1.2, 4, e.dmg * 0.22); } });
    } else {                                     // 長出小菇，並在每個玩家腳下冒出菌刺
      for (let i = 0; i < (p2 ? 9 : 7); i++) summon(W, e, i % 3 === 0 ? 'sporeflower' : 'sporeshroom', i * 0.9, 150 + (i % 3) * 60);
      for (const q of W.alive()) for (let i = 0; i < 3; i++) warn(W, q.x + (i ? W.rng.range(-130, 130) : 0), q.y + (i ? W.rng.range(-130, 130) : 0), 92, 0.95 + i * 0.25, e.dmg * 1.2);
    }
  },
  // 瘟疫領主：鐮刀大橫掃（面前半圈，接著反手半圈）、追人的瘴氣雲、召喚亡靈與骷髏、瞬移到玩家身後
  boss_plaguelord(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    seek(W, e, dt, sp * (p2 ? 1.25 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.3 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.7 : 3.6; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 5;
    const sweep = (a, dir) => { for (let i = -3; i <= 3; i++) for (const dd of [150, 290]) warn(W, e.x + Math.cos(a + i * 0.36) * dd, e.y + Math.sin(a + i * 0.36) * dd, dd > 200 ? 100 : 84, 0.5 + (dir > 0 ? i + 3 : 3 - i) * 0.09, e.dmg * 1.3); W.emit('sh', 6); };
    if (m === 1 || m === 4) {
      const a = Math.atan2(p.y - e.y, p.x - e.x);
      sweep(a, 1); ai.q.push({ t: 1.25, fn: () => { const q = e.tgt || p; sweep(Math.atan2(q.y - e.y, q.x - e.x), -1); } });
      if (p2) ai.q.push({ t: 1.2, fn: () => { for (let i = 0; i < 16; i++) shootAt(W, e, 'e_spore', i * TAU / 16, 220, e.dmg * 0.5, { r: 10 }); } });
    } else if (m === 2) {                        // 瘴氣雲：一朵接一朵落在玩家當下的位置，逼人一直移動
      for (let k = 0; k < (p2 ? 7 : 5); k++) ai.q.push({ t: k ? 0.7 : 0, fn: () => { for (const q of W.alive()) W.addFog(q.x, q.y, 105, 1.0, 4.5, e.dmg * 0.24); } });
    } else if (m === 3) {                        // 瞬移到玩家身後，落點一圈
      const a = W.rng.range(0, TAU), tx = p.x + Math.cos(a) * 170, ty = p.y + Math.sin(a) * 170;
      if (!solidAt(W.L, tx, ty)) { W.emit('r', e.x | 0, e.y | 0, 100, 6); e.x = tx; e.y = ty; e.spawnT = 0.4; W.emit('sp', e.x | 0, e.y | 0, e.r | 0); }
      warn(W, e.x, e.y, 190, 0.85, e.dmg * 1.4);
    } else for (let i = 0; i < (p2 ? 8 : 6); i++) summon(W, e, i % 3 === 0 ? 'skelarcher' : i % 3 === 1 ? 'wraith' : 'mudling', i * 1.05, 120);
  },
  // 鎮殿石獅：飛撲（跳起砸下，可連撲）、震地吼（由內往外的衝擊圈）、滾繡球（幾顆又大又慢的球）、召喚小石獅
  boss_stonelion(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    const jump = () => { const tp = W.nearestPlayer(e.x, e.y, true) || p; ai.tx = tp.x; ai.ty = tp.y; if (solidAt(W.L, ai.tx, ai.ty)) { ai.tx = e.x; ai.ty = e.y; } W.emit('r', e.x | 0, e.y | 0, 110, 6); e.st = 3; ai.w = 0.95; e.x = -9999; e.y = -9999; warn(W, ai.tx, ai.ty, 175, 0.95, e.dmg * 1.5); };
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    if (e.st === 3) {
      ai.w -= dt;
      if (ai.w <= 0) { e.x = ai.tx; e.y = ai.ty; e.st = 0; e.spawnT = 0.3; W.emit('sp', e.x | 0, e.y | 0, e.r | 0); W.emit('sh', 10); if (ai.hops > 0) { ai.hops--; ai.q.push({ t: 0.55, fn: jump }); } }
      return;
    }
    seek(W, e, dt, sp * (p2 ? 1.3 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.8 : 3.7; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 4;
    if (m === 1) { ai.hops = p2 ? 3 : 2; jump(); }
    else if (m === 2) {                          // 震地吼
      warn(W, e.x, e.y, 160, 0.7, e.dmg * 1.3); W.emit('sh', 7);
      for (let ring = 1; ring <= (p2 ? 4 : 3); ring++) ai.q.push({ t: 0.45, fn: () => { const n = 6 + ring * 3, rr = 130 + ring * 140; for (let i = 0; i < n; i++) warn(W, e.x + Math.cos(i * TAU / n + ring * 0.4) * rr, e.y + Math.sin(i * TAU / n + ring * 0.4) * rr, 82, 0.75, e.dmg * 1.1); W.emit('sh', 4); } });
    } else if (m === 3) {                        // 滾繡球：又大又慢的球，朝玩家方向散開
      const a = Math.atan2(p.y - e.y, p.x - e.x), n = p2 ? 7 : 5;
      for (let i = 0; i < n; i++) shootAt(W, e, 'e_gold', a + (i - (n - 1) / 2) * 0.34, 150, e.dmg * 0.9, { r: 24 });
      ai.q.push({ t: 0.8, fn: () => { for (let i = 0; i < n + 1; i++) shootAt(W, e, 'e_gold', a + (i - n / 2) * 0.34, 150, e.dmg * 0.9, { r: 24 }); } });
    } else for (let i = 0; i < (p2 ? 7 : 5); i++) summon(W, e, i % 3 === 2 ? 'lionling' : 'coinling', i * 1.2, 100);
  },
  // 兵俑將軍：長戟直線突刺、大橫掃、號令兵陣（一整排一整排的長條依序掃過場地）、召喚兵俑
  boss_general(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    seek(W, e, dt, sp * (p2 ? 1.25 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.8 : 3.8; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 4;
    if (m === 1) {                               // 長戟突刺：朝每個玩家一條，半血後左右各多一條
      const thrust = () => { for (const q of W.alive()) { const a = Math.atan2(q.y - e.y, q.x - e.x); for (const off of p2 ? [-0.3, 0, 0.3] : [0]) W.addZone({ kind: 'e_beam', team: 1, x: e.x, y: e.y, a: a + off, len: 640, w: 58, delay: 0.85, dur: 1.1, tick: 9, dmg: e.dmg * 1.4 }); } W.emit('sh', 4); };
      thrust(); ai.q.push({ t: 1.3, fn: thrust });
    } else if (m === 2) {                        // 大橫掃：身邊一整圈，接著外圈
      warn(W, e.x, e.y, 200, 0.8, e.dmg * 1.4); W.emit('sh', 6);
      ai.q.push({ t: 0.9, fn: () => { for (let i = 0; i < 12; i++) warn(W, e.x + Math.cos(i * TAU / 12) * 300, e.y + Math.sin(i * TAU / 12) * 300, 96, 0.7, e.dmg * 1.2); } });
    } else if (m === 3) {                        // 號令兵陣：橫向的長條一排一排由上往下（或由下往上）推進，要從空檔穿過去
      const z = W.L.zones[e.zone] || W.L.zones.find((q) => q.kind === 'final'), rows = p2 ? 6 : 5, top = z.y * 32, hh = z.h * 32, dir = ai.n % 8 < 4 ? 1 : -1;
      for (let k = 0; k < rows; k++) { const r = dir > 0 ? k : rows - 1 - k; ai.q.push({ t: k ? 0.55 : 0, fn: () => { W.addZone({ kind: 'e_beam', team: 1, x: z.x * 32, y: top + (r + 0.5) * hh / rows, a: 0, len: z.w * 32, w: hh / rows * 0.62, delay: 1.0, dur: 1.25, tick: 9, dmg: e.dmg * 1.3 }); W.emit('sh', 3); } }); }
    } else for (let i = 0; i < (p2 ? 8 : 6); i++) summon(W, e, i % 3 === 0 ? 'shieldman' : i % 3 === 1 ? 'crossbow' : 'swordsman', i * 1.05, 110);
  },
  // 黃金帝王：前半場坐在龍椅上不動（金幣雨、十字金光、召喚親衛）；半血後站起來持劍追擊（劍氣橫掃、衝刺）
  boss_emperor(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    if (p2 && !ai.up) { ai.up = true; ai.cd = 1.6; W.emit('sh', 12); W.emit('t', e.x | 0, (e.y - e.r - 30) | 0, '帝王起身！', 3); warn(W, e.x, e.y, 260, 1.2, e.dmg * 1.5); }
    if (e.st === 1) { ai.w -= dt; e.face = Math.cos(ai.a) > 0 ? 1 : -1; if (ai.w <= 0) { e.st = 2; ai.w = 0.5; } return; }
    if (e.st === 2) { const hit = moveBody(W.L, e, Math.cos(ai.a) * 1150 * dt, Math.sin(ai.a) * 1150 * dt, e.r * 0.6); ai.w -= dt; if (ai.w <= 0 || hit) { e.st = 0; W.emit('sh', 9); warn(W, e.x, e.y, 170, 0.4, e.dmg * 1.2); } return; }
    if (ai.up) seek(W, e, dt, sp, p.x, p.y); else e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = ai.up ? 2.6 : 3.3; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 4;
    const coinRain = (waves) => { for (let k = 0; k < waves; k++) ai.q.push({ t: k ? 0.4 : 0, fn: () => { for (const q of W.alive()) { warn(W, q.x + W.rng.range(-40, 40), q.y + W.rng.range(-40, 40), 96, 0.95, e.dmg * 1.2); for (let i = 0; i < 2; i++) warn(W, q.x + W.rng.range(-220, 220), q.y + W.rng.range(-220, 220), 96, 1.15, e.dmg * 1.2); } } }); };
    const rays = (off, n) => { for (let i = 0; i < n; i++) W.addZone({ kind: 'e_beam', team: 1, x: e.x, y: e.y, a: off + i * TAU / n, len: 760, w: 54, delay: 1.0, dur: 1.25, tick: 9, dmg: e.dmg * 1.3 }); W.emit('sh', 4); };
    if (!ai.up) {
      if (m === 1) coinRain(5);
      else if (m === 2) { const o = W.rng.range(0, TAU); rays(o, 4); ai.q.push({ t: 1.2, fn: () => rays(o + TAU / 8, 4) }); }
      else if (m === 3) { for (let i = 0; i < 18; i++) shootAt(W, e, 'e_gold', i * TAU / 18, 190, e.dmg * 0.55, { r: 11 }); ai.q.push({ t: 0.6, fn: () => { for (let i = 0; i < 18; i++) shootAt(W, e, 'e_gold', (i + 0.5) * TAU / 18, 220, e.dmg * 0.55, { r: 11 }); } }); }
      else for (let i = 0; i < 6; i++) summon(W, e, i % 3 === 0 ? 'goldguard' : i % 3 === 1 ? 'mimic' : 'coinling', i * 1.05, 150);
    } else {
      if (m === 1) { const a = Math.atan2(p.y - e.y, p.x - e.x); for (let i = -3; i <= 3; i++) for (const dd of [150, 290]) warn(W, e.x + Math.cos(a + i * 0.36) * dd, e.y + Math.sin(a + i * 0.36) * dd, dd > 200 ? 100 : 84, 0.5 + (i + 3) * 0.08, e.dmg * 1.3); rays(a, 1); }
      else if (m === 2) startDash(W, e, 0.7);
      else if (m === 3) { coinRain(4); rays(W.rng.range(0, TAU), 6); }
      else { for (let i = 0; i < 6; i++) summon(W, e, i % 2 ? 'goldguard' : 'mimic', i * 1.05, 130); for (let i = 0; i < 16; i++) shootAt(W, e, 'e_gold', i * TAU / 16, 210, e.dmg * 0.55, { r: 11 }); }
    }
  },
  // 風暴大鵬：連續俯衝、扇翅強風（把玩家往外吹，同時羽毛彈幕）、羽毛雨、召喚
  boss_thunderbird(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    if (e.st === 1) { ai.w -= dt; e.face = Math.cos(ai.a) > 0 ? 1 : -1; if (ai.w <= 0) { e.st = 2; ai.w = 0.6; } return; }
    if (e.st === 2) {
      const hit = moveBody(W.L, e, Math.cos(ai.a) * 1300 * dt, Math.sin(ai.a) * 1300 * dt, e.r * 0.5);
      ai.w -= dt;
      if (ai.w <= 0 || hit) { e.st = 0; W.emit('sh', 8); for (let i = 0; i < 10; i++) shootAt(W, e, 'e_wind', i * TAU / 10, 210, e.dmg * 0.5, { r: 10 }); if (ai.chain > 0) { ai.chain--; startDash(W, e, 0.5); } }
      return;
    }
    seek(W, e, dt, sp * (p2 ? 1.25 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.8 : 3.7; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 4;
    if (m === 1) { ai.chain = p2 ? 3 : 2; startDash(W, e, 0.75); }
    else if (m === 2) {                          // 扇翅：一陣朝玩家方向吹的強風，風裡夾著一排排羽毛
      const a = Math.atan2(p.y - e.y, p.x - e.x);
      W.startGust(a, 1.0, p2 ? 3.2 : 2.6, 1.25);
      for (let k = 0; k < (p2 ? 5 : 4); k++) ai.q.push({ t: k ? 0.55 : 1.0, fn: () => { for (let i = -4; i <= 4; i++) shootAt(W, e, 'e_wind', a + i * 0.17 + (k % 2) * 0.085, 250, e.dmg * 0.5, { r: 10 }); } });
    } else if (m === 3) {                        // 羽毛雨
      for (let k = 0; k < (p2 ? 6 : 4); k++) ai.q.push({ t: k ? 0.38 : 0, fn: () => { for (const q of W.alive()) { warn(W, q.x + W.rng.range(-40, 40), q.y + W.rng.range(-40, 40), 94, 0.9, e.dmg * 1.2); for (let i = 0; i < 2; i++) warn(W, q.x + W.rng.range(-220, 220), q.y + W.rng.range(-220, 220), 94, 1.1, e.dmg * 1.2); } } });
    } else for (let i = 0; i < (p2 ? 8 : 6); i++) summon(W, e, i % 3 === 2 ? 'kitemon' : i % 3 === 1 ? 'sparrow' : 'windling', i * 1.05, 110);
  },
  // 天狗分身：一碰就散，存在期間每隔一下朝玩家扇出一排風刃，時間到自己消失
  clone(W, e, dt) {
    const ai = e.ai; ai.life = (ai.life === undefined ? 9 : ai.life) - dt;
    if (ai.life <= 0) { W.emit('r', e.x | 0, e.y | 0, 60, 6); W.killEnemy(e, null, true); return; }
    if (!e.tgt) return;
    e.face = e.tgt.x > e.x ? 1 : -1;
    ai.t = (ai.t === undefined ? 1.2 : ai.t) - dt;
    if (ai.t <= 0) { ai.t = 2.2; const a = Math.atan2(e.tgt.y - e.y, e.tgt.x - e.x); for (let i = -2; i <= 2; i++) shootAt(W, e, 'e_wind', a + i * 0.2, 240, e.dmg, { r: 10 }); }
  },
  // 風車巨怪：扇葉旋轉橫掃（四道光束一步步轉動）、放出會移動的龍捲風、捶地、召喚
  boss_millgolem(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    seek(W, e, dt, sp * (p2 ? 1.25 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 3.0 : 4.0; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 4;
    if (m === 1) {                               // 扇葉橫掃：四片扇葉，轉三（四）步
      const o = W.rng.range(0, TAU), dir = ai.n % 8 < 4 ? 1 : -1, steps = p2 ? 4 : 3;
      for (let k = 0; k < steps; k++) ai.q.push({ t: k ? 0.85 : 0, fn: () => { for (let i = 0; i < 4; i++) W.addZone({ kind: 'e_beam', team: 1, x: e.x, y: e.y, a: o + dir * k * 0.42 + i * TAU / 4, len: 620, w: 62, delay: 0.75, dur: 1.0, tick: 9, dmg: e.dmg * 1.3 }); W.emit('sh', 4); } });
    } else if (m === 2) {                        // 龍捲風
      for (let i = 0; i < (p2 ? 4 : 3); i++) { const a = W.rng.range(0, TAU); W.addTornado(e.x + Math.cos(a) * 120, e.y + Math.sin(a) * 120, a, 130, p2 ? 8 : 6.5, e.dmg * 0.4); }
      W.emit('sh', 4);
    } else if (m === 3) {                        // 捶地
      warn(W, e.x, e.y, 170, 0.75, e.dmg * 1.4); W.emit('sh', 7);
      for (let ring = 1; ring <= (p2 ? 3 : 2); ring++) ai.q.push({ t: 0.5, fn: () => { const n = 7 + ring * 3, rr = 150 + ring * 150; for (let i = 0; i < n; i++) warn(W, e.x + Math.cos(i * TAU / n + ring) * rr, e.y + Math.sin(i * TAU / n + ring) * rr, 84, 0.8, e.dmg * 1.1); } });
    } else for (let i = 0; i < (p2 ? 8 : 6); i++) summon(W, e, i % 3 === 0 ? 'millsoldier' : i % 3 === 1 ? 'dandelion' : 'windling', i * 1.05, 120);
  },
  // 大天狗：瞬移、羽扇風刃（扇形連發）、分身（一碰就散，會跟著放風刃）、強風加龍捲、召喚烏天狗
  boss_tengu(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    if (d > 360) seek(W, e, dt, sp, p.x, p.y); else if (d < 210) moveBody(W.L, e, (e.x - p.x) / d * sp * 0.7 * dt, (e.y - p.y) / d * sp * 0.7 * dt, e.r * 0.5);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.5 : 3.3; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 5;
    const blades = (n, spread, sp2) => { const q = e.tgt || p, a = Math.atan2(q.y - e.y, q.x - e.x); for (let i = 0; i < n; i++) shootAt(W, e, 'e_wind', a + (i - (n - 1) / 2) * spread, sp2, e.dmg * 0.55, { r: 10 }); };
    const blink = () => { for (let k = 0; k < 6; k++) { const a = W.rng.range(0, TAU), tx = p.x + Math.cos(a) * 250, ty = p.y + Math.sin(a) * 250; if (!solidAt(W.L, tx, ty)) { W.emit('r', e.x | 0, e.y | 0, 90, 6); e.x = tx; e.y = ty; e.spawnT = 0.3; W.emit('sp', e.x | 0, e.y | 0, e.r | 0); return; } } };
    if (m === 1) { blades(7, 0.15, 260); ai.q.push({ t: 0.4, fn: () => blades(8, 0.15, 290) }); ai.q.push({ t: 0.4, fn: () => blades(9, 0.14, 260) }); if (p2) ai.q.push({ t: 0.45, fn: () => { for (let i = 0; i < 18; i++) shootAt(W, e, 'e_wind', i * TAU / 18, 220, e.dmg * 0.55, { r: 10 }); } }); }
    else if (m === 2) { blink(); warn(W, e.x, e.y, 170, 0.8, e.dmg * 1.3); ai.q.push({ t: 0.9, fn: () => blades(9, 0.2, 250) }); }
    else if (m === 3) {                          // 分身：在玩家四周冒出幾個，本體同時瞬移混進去
      const n = p2 ? 4 : 3, a0 = W.rng.range(0, TAU);
      for (let i = 0; i < n; i++) { const a = a0 + (i + 1) * TAU / (n + 1), x = p.x + Math.cos(a) * 260, y = p.y + Math.sin(a) * 260; if (solidAt(W.L, x, y)) continue; const c = spawnEnemy(W, 'tenguclone', x, y, { zone: e.zone, noDrop: true }); c.hp = c.maxHp = 1; c.dmg = e.dmg * 0.5; }
      const x0 = p.x + Math.cos(a0) * 260, y0 = p.y + Math.sin(a0) * 260; if (!solidAt(W.L, x0, y0)) { W.emit('r', e.x | 0, e.y | 0, 90, 6); e.x = x0; e.y = y0; e.spawnT = 0.5; }
    } else if (m === 4) {                        // 強風 + 龍捲風
      W.startGust(Math.atan2(p.y - e.y, p.x - e.x), 1.0, p2 ? 3.4 : 2.8, 1.2);
      for (let i = 0; i < (p2 ? 3 : 2); i++) { const a = W.rng.range(0, TAU); W.addTornado(p.x + Math.cos(a) * 240, p.y + Math.sin(a) * 240, a + Math.PI, 120, 6, e.dmg * 0.4); }
    } else for (let i = 0; i < (p2 ? 7 : 5); i++) summon(W, e, i % 3 === 0 ? 'yamabushi' : 'crowtengu', i * 1.25, 130);
  },
  // 岩甲巨龜：縮殼旋轉衝撞（撞牆反彈）、震落巨石、背上岩刺放射、召喚
  boss_rockturtle(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) { e.st = 2; ai.w = p2 ? 4.2 : 3.2; ai.trail = 0; } return; }
    if (e.st === 2) {                            // 旋轉滑行：撞到牆就反彈，沿路留下衝擊圈
      const vx = Math.cos(ai.a) * 620 * dt, vy = Math.sin(ai.a) * 620 * dt, bx = e.x, by = e.y;
      moveBody(W.L, e, vx, 0, e.r * 0.6); if (Math.abs(e.x - bx) < Math.abs(vx) * 0.5) { ai.a = Math.PI - ai.a; W.emit('sh', 5); }
      moveBody(W.L, e, 0, vy, e.r * 0.6); if (Math.abs(e.y - by) < Math.abs(vy) * 0.5) { ai.a = -ai.a; W.emit('sh', 5); }
      ai.w -= dt; ai.trail -= dt; e.face = Math.cos(ai.a) > 0 ? 1 : -1;
      if (ai.trail <= 0) { ai.trail = 0.16; warn(W, e.x + Math.cos(ai.a) * 110, e.y + Math.sin(ai.a) * 110, 86, 0.35, e.dmg * 1.1); }
      if (ai.w <= 0) { e.st = 0; warn(W, e.x, e.y, 170, 0.5, e.dmg * 1.2); }
      return;
    }
    seek(W, e, dt, sp * (p2 ? 1.25 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 3.0 : 4.0; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 4;
    if (m === 1) { e.st = 1; ai.w = 0.9; ai.a = Math.atan2(p.y - e.y, p.x - e.x) + 0.5; warn(W, e.x, e.y, 150, 0.9, e.dmg * 1.2); }
    else if (m === 2) {                          // 震落巨石
      W.emit('sh', 8);
      for (let k = 0; k < (p2 ? 6 : 4); k++) ai.q.push({ t: k ? 0.4 : 0, fn: () => { for (const q of W.alive()) { warn(W, q.x + W.rng.range(-40, 40), q.y + W.rng.range(-40, 40), 104, 1.0, e.dmg * 1.3); for (let i = 0; i < 2; i++) warn(W, q.x + W.rng.range(-230, 230), q.y + W.rng.range(-230, 230), 104, 1.2, e.dmg * 1.3); } } });
    } else if (m === 3) {                        // 岩刺放射：三波，每波角度錯開
      const volley = (off, sp2) => { for (let i = 0; i < 16; i++) shootAt(W, e, 'e_rock', off + i * TAU / 16, sp2, e.dmg * 0.55, { r: 11 }); };
      volley(0, 190); ai.q.push({ t: 0.5, fn: () => volley(0.2, 215) }); ai.q.push({ t: 0.5, fn: () => volley(0.4, 190) }); if (p2) ai.q.push({ t: 0.5, fn: () => volley(0.1, 240) });
    } else for (let i = 0; i < (p2 ? 8 : 6); i++) summon(W, e, i % 3 === 2 ? 'pangolin' : i % 3 === 1 ? 'rocklizard' : 'pebble', i * 1.05, 120);
  },
  // 土蜘蛛：吐網（定身）、八足連刺（繞一圈依序刺下）、鑽地突襲、產卵（小蜘蛛）
  boss_tsuchigumo(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    if (e.st === 3) { ai.w -= dt; if (ai.w <= 0) { e.x = ai.tx; e.y = ai.ty; e.st = 0; e.spawnT = 0.35; W.emit('sp', e.x | 0, e.y | 0, e.r | 0); W.emit('sh', 9); for (let i = 0; i < 8; i++) warn(W, e.x + Math.cos(i * TAU / 8) * 210, e.y + Math.sin(i * TAU / 8) * 210, 84, 0.6, e.dmg * 1.1); } return; }
    seek(W, e, dt, sp * (p2 ? 1.25 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.8 : 3.7; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 5;
    if (m === 1 || m === 4) {                    // 吐網：落在每個玩家附近，被罩住會定身；接著朝被黏住的人放一排岩刺
      for (const q of W.alive()) { W.addWeb(q.x + W.rng.range(-50, 50), q.y + W.rng.range(-50, 50), 100, 1.0, p2 ? 1.3 : 1.0, e.dmg * 0.4); if (p2) W.addWeb(q.x + W.rng.range(-220, 220), q.y + W.rng.range(-220, 220), 100, 1.25, 1.3, e.dmg * 0.4); }
      ai.q.push({ t: 1.5, fn: () => { const q = e.tgt || p, a = Math.atan2(q.y - e.y, q.x - e.x); for (let i = -2; i <= 2; i++) shootAt(W, e, 'e_rock', a + i * 0.16, 250, e.dmg * 0.55, { r: 10 }); } });
    } else if (m === 2) {                        // 八足連刺：身邊一圈依序刺下，半血後再反方向一圈
      const ring = (dir, off) => { for (let i = 0; i < 8; i++) warn(W, e.x + Math.cos(dir * i * TAU / 8 + off) * 175, e.y + Math.sin(dir * i * TAU / 8 + off) * 175, 92, 0.5 + i * 0.13, e.dmg * 1.3); };
      ring(1, 0); W.emit('sh', 5); if (p2) ai.q.push({ t: 1.6, fn: () => ring(-1, 0.39) });
    } else if (m === 3) {                        // 鑽地突襲
      const tp = W.nearestPlayer(e.x, e.y, true) || p; ai.tx = tp.x; ai.ty = tp.y; if (solidAt(W.L, ai.tx, ai.ty)) { ai.tx = e.x; ai.ty = e.y; }
      W.emit('r', e.x | 0, e.y | 0, 120, 6); e.st = 3; ai.w = 1.2; e.x = -9999; e.y = -9999; warn(W, ai.tx, ai.ty, 180, 1.2, e.dmg * 1.5);
    } else for (let i = 0; i < (p2 ? 12 : 9); i++) summon(W, e, i % 4 === 3 ? 'genin' : 'spiderling', i * 0.75, 110);
  },
  // 忍軍頭領：替身術（短時間內被打掉一定血量 → 留下煙霧瞬移並反擊）、撒菱、土牆術（升起會擋路的岩牆）、手裏劍亂舞
  boss_ninjamaster(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    // 替身術：每累積掉 6% 血（且冷卻好了）就發動一次
    if (ai.subHp === undefined) ai.subHp = e.hp;
    ai.subCd = (ai.subCd || 0) - dt;
    if (ai.subHp - e.hp > e.maxHp * 0.06 && ai.subCd <= 0) {
      ai.subHp = e.hp; ai.subCd = p2 ? 5 : 7;
      const ox = e.x, oy = e.y;
      for (let k = 0; k < 8; k++) { const a = W.rng.range(0, TAU), tx = p.x + Math.cos(a) * 230, ty = p.y + Math.sin(a) * 230; if (!solidAt(W.L, tx, ty)) { e.x = tx; e.y = ty; break; } }
      W.emit('r', ox | 0, oy | 0, 110, 6); W.emit('t', ox | 0, (oy - 50) | 0, '替身術！', 3); e.spawnT = 0.35; W.emit('sp', e.x | 0, e.y | 0, e.r | 0);
      W.addZone({ kind: 'e_log', team: 1, x: ox, y: oy, r: 40, delay: 99, dur: 0.75, tick: 9, dmg: 0 });      // 留在原地的替身木樁（純顯示）
      warn(W, ox, oy, 150, 0.7, e.dmg * 1.3);                                    // 原地留下的替身木樁爆開
      ai.q = ai.q || []; ai.q.push({ t: 0.45, fn: () => { const q = e.tgt || p, a = Math.atan2(q.y - e.y, q.x - e.x); for (let i = -3; i <= 3; i++) shootAt(W, e, 'e_rock', a + i * 0.13, 290, e.dmg * 0.55, { r: 10 }); } });
    } else if (ai.subHp - e.hp > e.maxHp * 0.06) ai.subHp = e.hp + e.maxHp * 0.06;
    if (d > 330) seek(W, e, dt, sp * (p2 ? 1.2 : 1), p.x, p.y); else if (d < 190) moveBody(W.L, e, (e.x - p.x) / d * sp * 0.7 * dt, (e.y - p.y) / d * sp * 0.7 * dt, e.r * 0.5);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.5 : 3.3; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 4;
    if (m === 1) {                               // 手裏劍亂舞：瞄準的扇形三連發，半血後再加一圈
      const fan = (n, spread, sp2) => { const q = e.tgt || p, a = Math.atan2(q.y - e.y, q.x - e.x); for (let i = 0; i < n; i++) shootAt(W, e, 'e_rock', a + (i - (n - 1) / 2) * spread, sp2, e.dmg * 0.55, { r: 10 }); };
      fan(7, 0.14, 280); ai.q.push({ t: 0.35, fn: () => fan(8, 0.14, 300) }); ai.q.push({ t: 0.35, fn: () => fan(9, 0.13, 280) });
      if (p2) ai.q.push({ t: 0.5, fn: () => { for (let i = 0; i < 20; i++) shootAt(W, e, 'e_rock', i * TAU / 20, 230, e.dmg * 0.55, { r: 10 }); } });
    } else if (m === 2) {                        // 撒菱：玩家四周和退路上
      for (const q of W.alive()) for (let i = 0; i < (p2 ? 5 : 4); i++) { const a = i * TAU / (p2 ? 5 : 4) + W.rng.range(-0.4, 0.4); W.addCaltrops(q.x + Math.cos(a) * 150, q.y + Math.sin(a) * 150, 62, 8, e.dmg * 0.3); }
    } else if (m === 3) {                        // 土牆術：在玩家身後（遠離頭領的那一側）升起岩牆截斷退路，半血後左右再各一道
      const a = Math.atan2(p.y - e.y, p.x - e.x);
      W.addWall(p.x + Math.cos(a) * 110, p.y + Math.sin(a) * 110, a, 9, 5);
      if (p2) { W.addWall(p.x + Math.cos(a + 1.57) * 150, p.y + Math.sin(a + 1.57) * 150, a + 1.57, 7, 5); W.addWall(p.x + Math.cos(a - 1.57) * 150, p.y + Math.sin(a - 1.57) * 150, a - 1.57, 7, 5); }
      ai.q.push({ t: 0.7, fn: () => { for (const q of W.alive()) warn(W, q.x, q.y, 110, 0.9, e.dmg * 1.3); } });
    } else for (let i = 0; i < (p2 ? 7 : 5); i++) summon(W, e, i % 3 === 0 ? 'stonegolem' : i % 3 === 1 ? 'shurinin' : 'genin', i * 1.25, 130);
  },
  // 雷獸：高速折線衝刺（每段都會轉向）、追著玩家的連續落雷、咆哮放出兩圈電球、召喚
  boss_raiju(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    if (e.st === 1) { ai.w -= dt; e.face = Math.cos(ai.a) > 0 ? 1 : -1; if (ai.w <= 0) { e.st = 2; ai.w = 0.34; } return; }
    if (e.st === 2) {
      const hit = moveBody(W.L, e, Math.cos(ai.a) * 1450 * dt, Math.sin(ai.a) * 1450 * dt, e.r * 0.6);
      ai.w -= dt;
      if (ai.w <= 0 || hit) { e.st = 0; warn(W, e.x, e.y, 120, 0.35, e.dmg * 1.1); if (ai.chain > 0) { ai.chain--; startDash(W, e, 0.3); ai.a += (ai.chain % 2 ? 0.5 : -0.5); } else W.emit('sh', 6); }
      return;
    }
    seek(W, e, dt, sp * (p2 ? 1.25 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.3 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.6 : 3.5; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 4;
    if (m === 1) { ai.chain = p2 ? 5 : 3; startDash(W, e, 0.6); }
    else if (m === 2) {                          // 連續落雷：一道接一道劈在玩家當下的位置
      for (let k = 0; k < (p2 ? 8 : 6); k++) ai.q.push({ t: k ? 0.32 : 0, fn: () => { for (const q of W.alive()) warn(W, q.x + W.rng.range(-25, 25), q.y + W.rng.range(-25, 25), 82, 0.75, e.dmg * 1.3); W.emit('sh', 2); } });
    } else if (m === 3) {                        // 咆哮：兩（三）圈電球，角度錯開
      const ring = (off, sp2) => { for (let i = 0; i < 16; i++) shootAt(W, e, 'e_spark', off + i * TAU / 16, sp2, e.dmg * 0.55, { r: 10 }); };
      W.emit('sh', 6); ring(0, 200); ai.q.push({ t: 0.45, fn: () => ring(0.2, 235) }); if (p2) ai.q.push({ t: 0.45, fn: () => ring(0.1, 270) });
    } else for (let i = 0; i < (p2 ? 8 : 6); i++) summon(W, e, i % 3 === 2 ? 'lantern' : i % 3 === 1 ? 'weasel' : 'sparkball', i * 1.05, 110);
  },
  // 雷電機兵：雙臂電弧（兩道對向的光束一步步旋轉）、電磁脈衝（由內往外的衝擊圈）、浮游電球（又大又慢）、召喚線圈哨兵
  boss_mechguard(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    seek(W, e, dt, sp * (p2 ? 1.25 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 3.0 : 4.0; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 4;
    if (m === 1) {                               // 雙臂電弧：兩（四）道光束轉五（七）步
      const o = Math.atan2(p.y - e.y, p.x - e.x) + 0.8, dir = ai.n % 8 < 4 ? 1 : -1, arms = p2 ? 4 : 2, steps = p2 ? 7 : 5;
      for (let k = 0; k < steps; k++) ai.q.push({ t: k ? 0.6 : 0, fn: () => { for (let i = 0; i < arms; i++) W.addZone({ kind: 'e_beam', team: 1, x: e.x, y: e.y, a: o + dir * k * 0.36 + i * TAU / arms, len: 660, w: 54, delay: 0.55, dur: 0.8, tick: 9, dmg: e.dmg * 1.3 }); } });
      W.emit('sh', 4);
    } else if (m === 2) {                        // 電磁脈衝
      warn(W, e.x, e.y, 180, 0.8, e.dmg * 1.4); W.emit('sh', 7);
      for (let ring = 1; ring <= (p2 ? 4 : 3); ring++) ai.q.push({ t: 0.45, fn: () => { const n = 6 + ring * 3, rr = 150 + ring * 140; for (let i = 0; i < n; i++) warn(W, e.x + Math.cos(i * TAU / n + ring * 0.5) * rr, e.y + Math.sin(i * TAU / n + ring * 0.5) * rr, 84, 0.75, e.dmg * 1.1); } });
    } else if (m === 3) {                        // 浮游電球：一圈又大又慢的球，接著一圈快的小球
      for (let i = 0; i < (p2 ? 10 : 8); i++) shootAt(W, e, 'e_spark', i * TAU / (p2 ? 10 : 8), 130, e.dmg * 0.9, { r: 24 });
      ai.q.push({ t: 0.9, fn: () => { for (let i = 0; i < 18; i++) shootAt(W, e, 'e_spark', (i + 0.5) * TAU / 18, 250, e.dmg * 0.5, { r: 10 }); } });
    } else { for (let i = 0; i < (p2 ? 4 : 3); i++) summon(W, e, 'coilsentry', i * 2.1 + ai.n, 230); for (let i = 0; i < 5; i++) summon(W, e, 'sparkball', i * 1.25, 100); }
  },
  // 雷神（最終首領，三階段）：每敲一面鼓放一招。階段一：落雷、電環；階段二（60%）加：鼓聲彈幕、召喚；階段三（30%）加：瞬移、電弧牢籠。
  // 一輪鼓全部敲完 → 全場連鎖雷擊（棋盤式兩波，要站到空格）
  boss_raijin(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, ph = hpP < 0.3 ? 3 : hpP < 0.6 ? 2 : 1;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    if (ph !== (ai.ph || 1)) { ai.ph = ph; ai.drum = 0; ai.cd = 1.8; W.emit('sh', 14); W.emit('t', e.x | 0, (e.y - e.r - 30) | 0, ph === 2 ? '雷神震怒！' : '萬雷齊鳴！', 3); warn(W, e.x, e.y, 280, 1.2, e.dmg * 1.5); for (let i = 0; i < 20; i++) shootAt(W, e, 'e_spark', i * TAU / 20, 220, e.dmg * 0.5, { r: 10 }); }
    if (d > 380) seek(W, e, dt, sp, p.x, p.y); else if (d < 220) moveBody(W.L, e, (e.x - p.x) / d * sp * 0.7 * dt, (e.y - p.y) / d * sp * 0.7 * dt, e.r * 0.5);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.q = ai.q || [];
    const moves = ph === 1 ? ['bolt', 'ring'] : ph === 2 ? ['bolt', 'ring', 'beat', 'call'] : ['bolt', 'ring', 'beat', 'call', 'blink', 'cage'];
    ai.drum = ai.drum || 0;
    if (ai.drum >= moves.length) {               // 鼓敲完一輪：全場連鎖雷擊
      ai.drum = 0; ai.cd = 4.2;
      const z = W.L.zones[e.zone] || W.L.zones.find((q) => q.kind === 'final'), cols = 7, rows = 5, x0 = z.x * 32, y0 = z.y * 32, cw = z.w * 32 / cols, chh = z.h * 32 / rows;
      W.emit('t', e.x | 0, (e.y - e.r - 30) | 0, '連鎖雷擊！', 3); W.emit('sh', 8);
      for (let wave = 0; wave < (ph === 3 ? 3 : 2); wave++) ai.q.push({ t: wave ? 1.25 : 0.4, fn: () => { for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if ((i + j + wave) % 2 === 0) warn(W, x0 + (i + 0.5) * cw, y0 + (j + 0.5) * chh, Math.min(cw, chh) * 0.47, 1.1, e.dmg * 1.4); W.emit('sh', 5); } });
      return;
    }
    const mv = moves[ai.drum++]; ai.cd = ph === 3 ? 2.2 : ph === 2 ? 2.6 : 3.1;
    W.emit('sh', 3);
    if (mv === 'bolt') { for (let k = 0; k < 4 + ph * 2; k++) ai.q.push({ t: k ? 0.3 : 0, fn: () => { for (const q of W.alive()) { warn(W, q.x + W.rng.range(-25, 25), q.y + W.rng.range(-25, 25), 84, 0.75, e.dmg * 1.3); if (ph > 1) warn(W, q.x + W.rng.range(-200, 200), q.y + W.rng.range(-200, 200), 84, 0.95, e.dmg * 1.3); } } }); }
    else if (mv === 'ring') { for (let ring = 0; ring < 2 + ph; ring++) ai.q.push({ t: ring ? 0.42 : 0, fn: () => { for (let i = 0; i < 16; i++) shootAt(W, e, 'e_spark', ring * 0.2 + i * TAU / 16, 200 + ring * 20, e.dmg * 0.55, { r: 10 }); } }); }
    else if (mv === 'beat') { const fan = () => { const q = e.tgt || p, a = Math.atan2(q.y - e.y, q.x - e.x); for (let i = -4; i <= 4; i++) shootAt(W, e, 'e_spark', a + i * 0.13, 280, e.dmg * 0.55, { r: 10 }); }; fan(); for (let k = 1; k < 3 + ph; k++) ai.q.push({ t: 0.3, fn: fan }); }
    else if (mv === 'call') { for (let i = 0; i < 4 + ph; i++) summon(W, e, i % 3 === 0 ? 'drumwarrior' : i % 3 === 1 ? 'cloudsprite' : 'eeldragon', i * 1.3, 140); }
    else if (mv === 'blink') { for (let k = 0; k < 6; k++) { const a = W.rng.range(0, TAU), tx = p.x + Math.cos(a) * 240, ty = p.y + Math.sin(a) * 240; if (!solidAt(W.L, tx, ty)) { W.emit('r', e.x | 0, e.y | 0, 100, 6); e.x = tx; e.y = ty; e.spawnT = 0.3; W.emit('sp', e.x | 0, e.y | 0, e.r | 0); break; } } warn(W, e.x, e.y, 190, 0.8, e.dmg * 1.4); for (let i = 0; i < 6; i++) W.addZone({ kind: 'e_beam', team: 1, x: e.x, y: e.y, a: i * TAU / 6, len: 700, w: 50, delay: 0.9, dur: 1.15, tick: 9, dmg: e.dmg * 1.3 }); }
    else { for (const q of W.alive()) { const o = W.rng.range(0, TAU); for (let i = 0; i < 4; i++) { const a0 = o + i * TAU / 4, a1 = o + (i + 1) * TAU / 4; if (i === 0) continue; W.addArc(q.x + Math.cos(a0) * 210, q.y + Math.sin(a0) * 210, q.x + Math.cos(a1) * 210, q.y + Math.sin(a1) * 210, 1.2, 3.5, e.dmg * 0.3); } } }      // 電弧牢籠：三面圍住，留一面出口
  },
  boss_wormqueen(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, ph = hpP < 0.33 ? 2 : hpP < 0.66 ? 1 : 0;
    if (!e.tgt) return;
    const p = e.tgt;
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    if (ai.dig) {                                    // 剛從沙裡破土（潛沙期間由 spawnT 處理：不可被鎖定、不會動）
      ai.dig = 0; W.emit('sh', 10); W.emit('r', e.x | 0, e.y | 0, 170, 3);
      for (let i = 0; i < 14 + ph * 3; i++) shootAt(W, e, 'e_spore', i * TAU / (14 + ph * 3), 190, e.dmg * 0.5);
      if (ai.digs > 0) { ai.digs--; ai.q.push({ t: 0.9, fn: () => dive(W, e) }); }
      return;
    }
    seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.5 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 3.8 - ph * 0.45; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 4;
    if (m === 1) { ai.digs = ph; dive(W, e); }
    else if (m === 2) {
      for (let k = 0; k < 3 + ph; k++) ai.q.push({ t: k ? 0.45 : 0, fn: () => { for (const q of W.alive()) { warn(W, q.x, q.y, 92, 0.95, e.dmg * 1.1); warn(W, q.x + W.rng.range(-190, 190), q.y + W.rng.range(-190, 190), 92, 1.15, e.dmg * 1.1); } } });
    } else if (m === 3) {
      const base = Math.atan2(p.y - e.y, p.x - e.x), n = 3 + ph;
      for (let i = 0; i < n; i++) W.addZone({ kind: 'e_beam', team: 1, x: e.x, y: e.y, a: base + (i - (n - 1) / 2) * 0.42, len: 820, w: 40, delay: 1.0 + i * 0.12, dur: 1.5 + i * 0.12, tick: 0.12, dmg: e.dmg * 0.9 });
    } else {
      for (let i = 0; i < 5 + ph * 2; i++) summon(W, e, i % 3 ? 'dustling' : 'sandworm', i * 1.3, 95);
      for (let i = 0; i < 12; i++) shootAt(W, e, 'e_spore', i * TAU / 12, 170, e.dmg * 0.5);
    }
  },
  // ── 首領：隕星機神（隕石雨、旋轉光束、衝擊波、三階段） ──
  boss_colossus(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, ph = hpP < 0.3 ? 2 : hpP < 0.65 ? 1 : 0;
    if (!e.tgt) return;
    const p = e.tgt, z = W.L.zones[e.zone];
    if (ai.q && ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); }
    if (ai.ph !== ph) {                              // 換階段：全場隕石雨
      ai.ph = ph;
      if (ph > 0 && z) { W.emit('sh', 14); W.emit('bn', ph === 2 ? '機神暴走' : '核心過載', 'PHASE ' + (ph + 1), 3); ai.q = ai.q || []; for (let k = 0; k < 14 + ph * 6; k++) ai.q.push({ t: 0.16, fn: () => warn(W, z.cx + W.rng.range(-560, 560), z.cy + W.rng.range(-400, 400), 100, 1.1, e.dmg * 1.2) }); }
    }
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) { e.st = 2; ai.w = 0.45; } return; }
    if (e.st === 2) {
      const hit = moveBody(W.L, e, Math.cos(ai.a) * 1250 * dt, Math.sin(ai.a) * 1250 * dt, e.r * 0.6);
      ai.w -= dt;
      if (ai.w <= 0 || hit) { e.st = 0; W.emit('sh', 10); warn(W, e.x, e.y, 190, 0.4, e.dmg * 1.2); for (let i = 0; i < 12; i++) shootAt(W, e, 'e_orb', i * TAU / 12, 200, e.dmg * 0.5); }
      return;
    }
    seek(W, e, dt, sp * (1 + ph * 0.15), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 3.6 - ph * 0.5; ai.n = (ai.n || 0) + 1; ai.q = ai.q || [];
    const m = ai.n % 5;
    if (m === 1) {                                   // 追蹤隕石
      for (let k = 0; k < 4 + ph * 2; k++) ai.q.push({ t: k ? 0.35 : 0, fn: () => { for (const q of W.alive()) warn(W, q.x + W.rng.range(-40, 40), q.y + W.rng.range(-40, 40), 96, 0.9, e.dmg * 1.25); } });
    } else if (m === 2) {                            // 十字光束，接著轉 45 度再一次
      const base = W.rng.range(0, TAU), n = 4 + ph;
      for (let v = 0; v <= (ph ? 2 : 1); v++) for (let i = 0; i < n; i++) W.addZone({ kind: 'e_beam', team: 1, x: e.x, y: e.y, a: base + i * TAU / n + v * Math.PI / n, len: 1000, w: 38, delay: 1.1 + v * 0.75, dur: 1.9 + v * 0.75, tick: 0.12, dmg: e.dmg * 0.9 });
    } else if (m === 3) {                            // 三層衝擊波
      const ring = (n, spd, off) => { for (let i = 0; i < n; i++) shootAt(W, e, 'e_orb', off + i * TAU / n, spd, e.dmg * 0.5); W.emit('sh', 4); };
      ring(18, 150, 0); ai.q.push({ t: 0.6, fn: () => ring(18, 185, 0.17) }); ai.q.push({ t: 0.6, fn: () => ring(20, 220, 0.05) }); if (ph) ai.q.push({ t: 0.6, fn: () => ring(22, 170, 0.11) });
    } else if (m === 4) {
      for (let i = 0; i < 6 + ph * 2; i++) summon(W, e, i % 4 === 3 ? 'radrat' : 'shard', i * 1.2, 100);
    } else if (ph) startDash(W, e, 0.85);
    else for (const q of W.alive()) warn(W, q.x, q.y, 130, 1.0, e.dmg * 1.3);
  },

  // ───── 區域一：下城區 ─────
  // 執法隊長：追著打，輪流「呼叫無人機支援」與「警棍突進」
  r1captain(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (dashStep(W, e, dt, 950)) return;
    seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.n = (ai.n || 0) + 1; ai.cd = 3.6;
    if (ai.n % 2) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '呼叫支援！', 1); for (let i = 0; i < 4; i++) summon(W, e, 'r1drone', i * TAU / 4 + e.t, 60); }
    else startDash(W, e, 0.65, 420);
  },
  // 擂台打手：硬（護甲 40%），每 4 秒原地蓄力砸地；砸完破防 1.6 秒（護甲失效）
  r1bruiser(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) {
      ai.w -= dt;
      if (ai.w <= 0) { e.st = 0; W.emit('sh', 5); ai.guardBreak = 1.6; W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '破綻！', 2); for (let i = 0; i < 8; i++) shootAt(W, e, 'e_rock', i * TAU / 8, 180, e.dmg * 0.5); }
      return;
    }
    seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.5 : ai.cd) - dt;
    if (ai.cd <= 0 && Math.hypot(p.x - e.x, p.y - e.y) < 260) { ai.cd = 4; e.st = 1; ai.w = 0.85; bwarn(W, e.x, e.y, 130, 0.85, e.dmg * 1.4, 2, 5); }
  },
  // 霓虹狙擊手：保持距離，每 3.5 秒架槍瞄準（細紅線預警 1 秒）後射出貫穿光束
  r1sniper(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    if (d > 500) seek(W, e, dt, sp, p.x, p.y);
    else if (d < 380) moveBody(W.L, e, (e.x - p.x) / d * sp * dt, (e.y - p.y) / d * sp * dt, e.r * 0.6);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2 : ai.cd) - dt;
    if (ai.cd <= 0 && d < 680) { ai.cd = 3.5; e.st = 1; ai.w = 1.15; W.addZone({ kind: 'bx_snipe', team: 1, x: e.x, y: e.y - e.r * 0.6, a: Math.atan2(p.y - e.y, p.x - e.x), len: 760, w: 18, delay: 1.0, dur: 1.25, tick: 9, dmg: e.dmg * 1.4, pHit: 'mark' }); }
  },
  // ── 首領：清道夫（霓虹後巷）──
  //   連衝（沿路灑垃圾）、吸塵（把人吸過來再噴一圈垃圾）、叫垃圾袋與野貓、半血後加「垃圾雨」
  boss_r1sweeper(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    runQ(ai, dt);
    if (p2 && !ai.p2) { ai.p2 = 1; ai.cd = 1.2; W.emit('bn', '清掃模式：全開', 'OVERDRIVE', 3); W.emit('sh', 12); ringShot(W, e, 'b_trash', 20, 200, e.dmg * 0.5, 0); fxZone(W, 'bx_shock', e.x, e.y, 320, 0.6, { aux: 1 }); }
    if (e.st === 2) { ai.trail = (ai.trail || 0) - dt; if (ai.trail <= 0) { ai.trail = 0.09; const a = ai.a + Math.PI / 2; for (const s of [1, -1]) shootAt(W, e, 'b_trash', a + (s < 0 ? Math.PI : 0), 40, e.dmg * 0.45, { life: 2.6, r: 10 }); } }
    if (dashStep(W, e, dt, 1150, () => { W.emit('sh', 6); if (ai.chain > 0) { ai.chain--; startDash(W, e, 0.45); } })) return;
    if (ai.vac > 0) {                               // 吸塵：把附近的玩家往自己拉
      ai.vac -= dt;
      for (const q of W.alive()) { const dx = e.x - q.x, dy = e.y - q.y, d = Math.hypot(dx, dy) || 1; if (d < 560 && d > e.r + 30) moveBody(W.L, q, dx / d * 120 * dt, dy / d * 120 * dt, 11); }
      if (ai.vac <= 0) { W.emit('sh', 9); fxZone(W, 'bx_shock', e.x, e.y, 260, 0.5, { aux: 1 }); ringShot(W, e, 'b_trash', 16, 210, e.dmg * 0.55, 0); ai.q.push({ t: 0.35, fn: () => ringShot(W, e, 'b_trash', 16, 170, e.dmg * 0.55, 0.2) }); }
      return;
    }
    seek(W, e, dt, sp * (p2 ? 1.25 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.9 : 3.8; ai.n = (ai.n || 0) + 1;
    const m = ai.n % (p2 ? 4 : 3);
    if (m === 1) { ai.chain = p2 ? 2 : 1; startDash(W, e, 0.7); }
    else if (m === 2) { ai.vac = 2.2; W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '吸塵啟動！', 3); fxZone(W, 'bx_vortex', e.x, e.y, 560, 2.2, { follow: e }); bwarn(W, e.x, e.y, 190, 2.2, e.dmg * 1.3, 1, 9); }
    else if (m === 0 && p2) { for (let k = 0; k < 6; k++) ai.q.push({ t: k ? 0.35 : 0, fn: () => { for (const q of W.alive()) bwarn(W, q.x + W.rng.range(-60, 60), q.y + W.rng.range(-60, 60), 80, 0.9, e.dmg * 1.1, 1, 4); } }); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '垃圾雨！', 3); }
    else { for (let i = 0; i < (p2 ? 5 : 3); i++) summon(W, e, 'r1bag', i * 2.1 + ai.n, 110); for (let i = 0; i < (p2 ? 6 : 4); i++) summon(W, e, 'r1cat', i * 1.57, 80); }
  },
  // ── 首領：籠中王（地下格鬥城）──
  //   衝刺拳連段、砸地衝擊波、在玩家腳下落籠（定身）、半血後叫打手並加快
  boss_r1cageking(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    runQ(ai, dt);
    if (p2 && !ai.p2) { ai.p2 = 1; ai.cd = 1.4; W.emit('bn', '王者覺醒', 'ROUND 2', 3); W.emit('sh', 14); bwarn(W, e.x, e.y, 260, 0.9, e.dmg * 1.5, 2, 12); }
    if (dashStep(W, e, dt, 1350, () => { W.emit('sh', 8); fxZone(W, 'bx_fist', e.x + Math.cos(ai.a) * e.r, e.y + Math.sin(ai.a) * e.r, 120, 0.45); bwarn(W, e.x, e.y, 150, 0.3, e.dmg, 2, 6); if (ai.chain > 0) { ai.chain--; startDash(W, e, 0.42); } })) return;
    if (e.st === 1) return;
    seek(W, e, dt, sp * (p2 ? 1.2 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.7 : 3.6; ai.n = (ai.n || 0) + 1;
    const m = ai.n % (p2 ? 4 : 3);
    if (m === 1) { ai.chain = p2 ? 3 : 1; startDash(W, e, 0.75); }
    else if (m === 2) {                                   // 砸地：中心大圈，接著兩圈往外擴散的衝擊波
      bwarn(W, e.x, e.y, 240, 0.9, e.dmg * 1.5, 2, 10); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '擂台震！', 3);
      for (let k = 0; k < (p2 ? 3 : 2); k++) ai.q.push({ t: k ? 0.3 : 0.9, fn: () => { W.emit('sh', 7); fxZone(W, 'bx_shock', e.x, e.y, 300 + k * 80, 0.55, { aux: 2 }); ringShot(W, e, 'e_chain', 18, 230 - k * 30, e.dmg * 0.55, k * 0.17); } });
    } else if (m === 0 && p2) { for (let i = 0; i < 2; i++) summon(W, e, 'r1bruiser', i * Math.PI, 160); for (let i = 0; i < 4; i++) summon(W, e, 'r1cone', i * 1.57 + 0.7, 120); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '上場吧！', 3); }
    else {                                                // 落籠：每位玩家腳下一個籠子，被砸中會定住
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '關進籠子！', 3);
      for (const q of W.alive()) { const cx = q.x, cy = q.y; W.addZone({ kind: 'bx_cage', team: 1, x: cx, y: cy, r: 120, delay: 1.1, dur: 2.4, tick: 9, dmg: e.dmg * 1.2, once: true, root: 1.2, aux: 2, onStart: (W2) => { W2.emit('sh', 8); fxZone(W2, 'bx_shock', cx, cy, 170, 0.45, { aux: 2 }); fxZone(W2, 'bx_dust', cx, cy, 150, 0.7); } }); if (p2) for (let i = 0; i < 3; i++) bwarn(W, q.x + Math.cos(i * 2.1) * 200, q.y + Math.sin(i * 2.1) * 200, 90, 1.3, e.dmg, 2, 4); }
    }
  },
  // ── 首領：審查官（標籤塔，區域一最終首領，三階段）──
  //   巨大印章（蓋到會「錯誤」：攻擊 −30%）、標籤螺旋彈幕、十字審判光束、叫警察；60% / 30% 換階段，印章變大變多
  boss_r1judge(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, ph = hpP < 0.3 ? 3 : hpP < 0.6 ? 2 : 1;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    runQ(ai, dt);
    if (ph !== (ai.ph || 1)) {
      ai.ph = ph; ai.cd = 1.6; W.emit('sh', 14); W.emit('bn', ph === 2 ? '判決變更' : '最終判決', 'PHASE ' + ph, 3);
      bwarn(W, e.x, e.y, 300, 1.1, e.dmg * 1.5, 3, 14); ai.q.push({ t: 1.1, fn: () => { fxZone(W, 'bx_shock', e.x, e.y, 520, 0.7, { aux: 3 }); ringShot(W, e, 'e_stamp', 24, 210, e.dmg * 0.5, 0, 'err'); } });
    }
    if (ai.spin > 0) {                                    // 標籤螺旋
      ai.spin -= dt; ai.sa = (ai.sa || 0) + dt * (ph === 3 ? 2.1 : 1.6) * (ai.dir || 1); ai.st = (ai.st || 0) - dt;
      if (ai.st <= 0) { ai.st = ph === 3 ? 0.11 : 0.14; const arms = ph + 1; for (let i = 0; i < arms; i++) shootAt(W, e, 'e_tag', ai.sa + i * TAU / arms, 190, e.dmg * 0.5, { pHit: 'slow' }); }
      seek(W, e, dt, sp * 0.3, p.x, p.y);
      return;
    }
    if (d > 360) seek(W, e, dt, sp, p.x, p.y); else if (d < 200) moveBody(W.L, e, (e.x - p.x) / d * sp * 0.6 * dt, (e.y - p.y) / d * sp * 0.6 * dt, e.r * 0.5);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = ph === 3 ? 2.4 : ph === 2 ? 2.9 : 3.4; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 4;
    if (m === 1) {                                        // 巨大印章：鎖定玩家位置蓋下去（二階段起連蓋）
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, ph === 1 ? '駁回！' : '全部駁回！', 3);
      const R = ph === 3 ? 220 : ph === 2 ? 190 : 165, times = ph === 1 ? 1 : 3;
      for (let k = 0; k < times; k++) ai.q.push({ t: k ? 0.75 : 0, fn: () => { for (const q of W.alive()) { const sx = q.x, sy = q.y; W.addZone({ kind: 'bx_stamp', team: 1, x: sx, y: sy, r: R, delay: 1.15, dur: 1.5, tick: 9, dmg: e.dmg * 1.4, once: true, pHit: 'err', aux: 3, onStart: (W2) => { W2.emit('sh', 9); fxZone(W2, 'bx_ink', sx, sy, R, 2.5); fxZone(W2, 'bx_shock', sx, sy, R * 1.5, 0.5, { aux: 3 }); fxZone(W2, 'bx_crack', sx, sy, R * 0.9, 2.2); } }); } } });
    } else if (m === 2) { ai.spin = ph === 3 ? 3.4 : 2.8; ai.dir = ai.n % 8 < 4 ? 1 : -1; }
    else if (m === 3) {                                   // 十字審判：四道（三階段八道）光束，二階段起轉 45 度再來一次
      const o = Math.atan2(p.y - e.y, p.x - e.x), arms = ph === 3 ? 8 : 4;
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '審判！', 3);
      for (let k = 0; k < (ph === 1 ? 1 : 2); k++) ai.q.push({ t: k ? 0.9 : 0, fn: () => { for (let i = 0; i < arms; i++) W.addZone({ kind: 'bx_laser', team: 1, x: e.x, y: e.y, a: o + k * Math.PI / arms + i * TAU / arms, len: 900, w: 58, delay: 0.95, dur: 1.35, tick: 9, dmg: e.dmg * 1.3, aux: 3, onStart: i ? null : (W2) => W2.emit('sh', 7) }); } });
    } else { for (let i = 0; i < 1 + ph; i++) summon(W, e, 'r1riot', i * TAU / (1 + ph), 170); for (let i = 0; i < 4 + ph * 2; i++) summon(W, e, 'r1drone', i * 0.9, 90); if (ph === 3) summon(W, e, 'r1sniper', ai.n, 260); }
  },
  // ───── 區域二：冷凍封存庫 ─────
  // 霜凍工人：推著推車排成一列直推——每 3 秒才重新鎖定一次玩家的位置，同一批的工人會像一堵牆一樣推過來
  r2row(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai;
    ai.t = (ai.t || 0) - dt;
    if (ai.t <= 0 || ai.tx === undefined) { ai.t = 3; const a = Math.atan2(e.tgt.y - e.y, e.tgt.x - e.x); ai.tx = e.x + Math.cos(a) * 900; ai.ty = e.y + Math.sin(a) * 900; }
    if (Math.hypot(e.tgt.x - e.x, e.tgt.y - e.y) < 90) seek(W, e, dt, sp, e.tgt.x, e.tgt.y);
    else seek(W, e, dt, sp, ai.tx, ai.ty);
  },
  // 雪球機器人：蓄力後直線滾過去；每滾一次變大一點（最多 1.6 倍，傷害跟著變高）
  r2roll(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const p = e.tgt, ai = e.ai;
    if (!ai.g) ai.g = 1;
    if (e.st === 0) {
      const d = seek(W, e, dt, sp, p.x, p.y);
      ai.cd = (ai.cd === undefined ? W.rng.range(0.5, 2) : ai.cd) - dt;
      if (d < 330 && d > 60 && ai.cd <= 0) { e.st = 1; ai.w = 0.55; }
    } else if (e.st === 1) {
      ai.a = Math.atan2(p.y - e.y, p.x - e.x); e.face = p.x > e.x ? 1 : -1;
      ai.w -= dt; if (ai.w <= 0) { e.st = 2; ai.w = 1.0; }
    } else if (e.st === 2) {
      const hit = moveBody(W.L, e, Math.cos(ai.a) * sp * 3.8 * dt, Math.sin(ai.a) * sp * 3.8 * dt, e.r * 0.6);
      ai.w -= dt;
      if (ai.w <= 0 || hit) { e.st = 3; ai.w = 0.5; if (ai.g < 1.6) { ai.g = Math.min(1.6, ai.g + 0.2); e.r = e.def.r * ai.g * (e.elite ? 1.45 : 1); e.dmg = (e.dmg / (ai.g - 0.2)) * ai.g; e.maxHp *= 1.15; e.hp *= 1.15; if (ai.g >= 1.4) e.big = 1; } }
    } else { ai.w -= dt; if (ai.w <= 0) { e.st = 0; ai.cd = 1.4; } }
  },
  // 碎冰狼：不直接衝，先繞到玩家的左側或右側再撲上去（每隻狼固定一邊，成群就會包抄）
  r2flank(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const p = e.tgt, dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1, side = e.id % 2 ? 1 : -1;
    if (d < 150) return seek(W, e, dt, sp * 1.25, p.x, p.y);
    const off = Math.min(220, d * 0.6);
    seek(W, e, dt, sp, p.x + (-dy / d) * off * side, p.y + (dx / d) * off * side);
  },
  // 前代成員冰像：不會動；被打碎時救出前代成員，封存者受到重創
  r2statue(W, e, dt) { e.face = 1; },
  // 冰甲守衛（精英）：護甲 45%。每 4.5 秒舉盾猛衝，撞完在原地砸出一圈冰刺（砸完破防 1.8 秒）
  r2guard(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (dashStep(W, e, dt, 820, () => { W.emit('sh', 5); ai.guardBreak = 1.8; W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '破綻！', 2); icespikes(W, e.x, e.y, 150, 0.35, e.dmg * 1.3, 4); ringShot(W, e, 'b_icicle', 10, 200, e.dmg * 0.5, 0, 'slow'); })) return;
    seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.5 : ai.cd) - dt;
    if (ai.cd <= 0 && Math.hypot(p.x - e.x, p.y - e.y) < 420) { ai.cd = 4.5; startDash(W, e, 0.7, 360); }
  },
  // 凍結祭司（精英）：躲在怪群後面，每 5 秒替身邊的怪上冰盾（受到的傷害 −60%，6 秒），並朝玩家放一道冰錐扇
  r2priest(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    if (d > 420) seek(W, e, dt, sp, p.x, p.y);
    else if (d < 280) { const s = e.id % 2 ? 1 : -1; moveBody(W.L, e, (-(p.y - e.y) / d * s * 0.8 - (p.x - e.x) / d * 0.35) * sp * dt, ((p.x - e.x) / d * s * 0.8 - (p.y - e.y) / d * 0.35) * sp * dt, e.r * 0.6); }      // 繞著玩家橫移（不會一路退到牆角）
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 5; ai.n = (ai.n || 0) + 1; e.st = 1; ai.w = 0.6;
    let k = 0;
    W.hash.query(e.x, e.y, 300, (o) => { if (o !== e && !o.dead && !o.def.boss && !o.def.structure && k < 14) { o.iceSh = 6; k++; } });
    e.iceSh = 3;
    fxZone(W, 'bx_nova', e.x, e.y, 300, 0.7, { aux: 4 });
    W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '冰盾！', 1);
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    for (let i = -2; i <= 2; i++) shootAt(W, e, 'b_icicle', a + i * 0.16, 250, e.dmg * 0.6, { pHit: 'slow', r: 9 });
  },
  // 冰霧召喚機（精英）：走得很慢，每 3.5 秒打開門吐出一群冰晶蟲；身邊一直冒冰霧（踩到會滑）
  r2summoner(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    seek(W, e, dt, sp, p.x, p.y);
    ai.fog = (ai.fog || 0) - dt;
    if (ai.fog <= 0) { ai.fog = 1.6; iceFloor(W, e.x, e.y + 10, 90, 4.5); }
    ai.cd = (ai.cd === undefined ? 1.5 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 3.5;
    W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '釋放冰晶蟲', 1);
    for (let i = 0; i < 5; i++) summon(W, e, 'r2mite', i * TAU / 5 + e.t, 50);
  },
  // ── 首領：冷凍主管（冷凍倉儲）──
  //   叉車衝撞（沿路鋪冰）、叉起貨櫃往玩家身上丟（落地炸開、留下冰面）、鋪冰風暴、叫工人；半血後連丟、衝撞變兩連
  boss_r2foreman(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    runQ(ai, dt);
    if (p2 && !ai.p2) { ai.p2 = 1; ai.cd = 1.4; W.emit('bn', '急凍模式', 'DEEP FREEZE', 3); W.emit('sh', 12); fxZone(W, 'bx_nova', e.x, e.y, 360, 0.8, { aux: 4 }); ringShot(W, e, 'b_icicle', 20, 210, e.dmg * 0.5, 0, 'slow'); iceFloor(W, e.x, e.y, 260, 8); }
    if (e.st === 2) { ai.trail = (ai.trail || 0) - dt; if (ai.trail <= 0) { ai.trail = 0.12; iceFloor(W, e.x, e.y, 70, 6); } }
    if (dashStep(W, e, dt, 1100, () => { W.emit('sh', 7); fxZone(W, 'bx_snow', e.x, e.y, 170, 0.7); ringShot(W, e, 'b_icicle', 8, 180, e.dmg * 0.45, ai.n * 0.3, 'slow'); if (ai.chain > 0) { ai.chain--; startDash(W, e, 0.45); } })) return;
    if (e.st === 1) return;
    seek(W, e, dt, sp * (p2 ? 1.2 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.8 : 3.6; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 4;
    if (m === 1) { ai.chain = p2 ? 1 : 0; startDash(W, e, 0.8); }
    else if (m === 2) {                                   // 丟貨櫃：每位玩家腳下一個（二階段每人三個，間隔落下）
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '貨櫃來了！', 3);
      for (let k = 0; k < (p2 ? 3 : 1); k++) ai.q.push({ t: k ? 0.55 : 0, fn: () => { for (const q of W.alive()) { const cx = q.x + (k ? W.rng.range(-90, 90) : 0), cy = q.y + (k ? W.rng.range(-90, 90) : 0); container(W, cx, cy, 130, 1.25, e.dmg * 1.4); } } });
    } else if (m === 3) {                                 // 鋪冰風暴：身邊三圈往外擴散的冰錐，地上留下大片冰面
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '急速冷凍！', 3);
      bwarn(W, e.x, e.y, 220, 0.9, e.dmg * 1.4, 4, 9);
      for (let k = 0; k < (p2 ? 3 : 2); k++) ai.q.push({ t: k ? 0.35 : 0.9, fn: () => { fxZone(W, 'bx_nova', e.x, e.y, 300 + k * 90, 0.6, { aux: 4 }); ringShot(W, e, 'b_icicle', 16, 220 - k * 25, e.dmg * 0.5, k * 0.2, 'slow'); if (!k) iceFloor(W, e.x, e.y, 240, 7); } });
    } else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '上工！', 3); for (let i = 0; i < (p2 ? 6 : 4); i++) summon(W, e, 'r2worker', i * TAU / (p2 ? 6 : 4) + ai.n, 140); for (let i = 0; i < 2; i++) summon(W, e, 'r2snowbot', i * Math.PI + 0.8, 110); }
  },
  // ── 首領：霜晶索引者（冰晶資料庫，飄浮）──
  //   千手翻書：多道冰錐彈幕旋轉噴出、索引掃描光束、冰刺從玩家腳下竄出、召喚冰晶蟲；半血後彈幕變密、光束變多
  boss_r2indexer(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.5;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    runQ(ai, dt);
    if (p2 && !ai.p2) { ai.p2 = 1; ai.cd = 1.6; W.emit('bn', '全館索引', 'FULL INDEX', 3); W.emit('sh', 12); fxZone(W, 'bx_nova', e.x, e.y, 420, 0.9, { aux: 5 }); ringShot(W, e, 'b_icicle', 28, 190, e.dmg * 0.45, 0, 'slow'); }
    if (ai.spin > 0) {                                    // 翻書彈幕：好幾隻手一起噴冰錐，邊噴邊轉
      ai.spin -= dt; ai.sa = (ai.sa || 0) + dt * (p2 ? 1.25 : 1) * (ai.dir || 1); ai.st = (ai.st || 0) - dt;
      if (ai.st <= 0) { ai.st = p2 ? 0.16 : 0.2; const arms = p2 ? 6 : 4; for (let i = 0; i < arms; i++) shootAt(W, e, 'b_icicle', ai.sa + i * TAU / arms, 200, e.dmg * 0.45, { pHit: 'slow', r: 9 }); }
      seek(W, e, dt, sp * 0.25, p.x, p.y);
      return;
    }
    if (d > 380) seek(W, e, dt, sp, p.x, p.y); else if (d < 220) { e.x += (e.x - p.x) / d * sp * 0.6 * dt; e.y += (e.y - p.y) / d * sp * 0.6 * dt; }
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.6 : 3.3; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 4;
    if (m === 1) { ai.spin = p2 ? 3.2 : 2.6; ai.dir = ai.n % 8 < 4 ? 1 : -1; W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '翻閱檔案……', 3); }
    else if (m === 2) {                                   // 索引掃描：三道（二階段五道）光束扇形掃向玩家
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '索引掃描！', 3);
      const o = Math.atan2(p.y - e.y, p.x - e.x), n = p2 ? 5 : 3;
      for (let k = 0; k < (p2 ? 2 : 1); k++) ai.q.push({ t: k ? 1.0 : 0, fn: () => { for (let i = 0; i < n; i++) W.addZone({ kind: 'bx_laser', team: 1, x: e.x, y: e.y, a: o + (i - (n - 1) / 2) * 0.42 + k * 0.21, len: 860, w: 46, delay: 0.95, dur: 1.3, tick: 9, dmg: e.dmg * 1.2, pHit: 'slow', aux: 5, onStart: i ? null : (W2) => W2.emit('sh', 6) }); } });
    } else if (m === 3) {                                 // 冰刺：連續三次從每位玩家腳下竄出
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '歸檔！', 3);
      for (let k = 0; k < (p2 ? 4 : 3); k++) ai.q.push({ t: k ? 0.5 : 0, fn: () => { for (const q of W.alive()) icespikes(W, q.x, q.y, 110, 1.0, e.dmg * 1.3, 5); } });
    } else { for (let i = 0; i < (p2 ? 10 : 7); i++) summon(W, e, 'r2mite', i * 0.9, 100); if (p2) summon(W, e, 'r2priest', ai.n, 220); }
  },
  // ── 首領：封存者（封存核心，區域二最終首領，三階段）──
  //   冰凍全場（地上大片冰面、玩家會打滑）、召喚前代成員冰像（冰像在場時封存者受到的傷害降低；打碎冰像能救人並重創他）、
  //   冰錐雨、冰封十字光束、冰刺突進。60% / 30% 換階段。
  boss_r2keeper(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, ph = hpP < 0.3 ? 3 : hpP < 0.6 ? 2 : 1;
    if (!e.tgt) return;
    const p = e.tgt, z = W.L.zones[e.zone] || W.L.zones[0];
    runQ(ai, dt);
    ai.gc = (ai.gc || 0) - dt;
    if (ai.gc <= 0) { ai.gc = 0.4; let n = 0; for (const o of W.enemies) if (o.def.id === 'r2statue' && !o.dead) n++; e.guardN = n; }
    if (ph !== (ai.ph || 1)) {                            // 換階段：冰凍全場＋召喚冰像
      ai.ph = ph; ai.cd = 2; W.emit('sh', 14); W.emit('bn', ph === 2 ? '永久封存' : '最後的同伴', 'PHASE ' + ph, 3);
      bwarn(W, e.x, e.y, 300, 1.1, e.dmg * 1.5, 6, 14);
      ai.q.push({ t: 1.1, fn: () => { fxZone(W, 'bx_nova', e.x, e.y, 560, 0.9, { aux: 6 }); ringShot(W, e, 'b_icicle', 24, 200, e.dmg * 0.5, 0, 'slow'); freezeField(W, e, 6 + ph * 2); statues(W, e, ph === 2 ? 3 : 4); } });
    }
    ai.ft = (ai.ft === undefined ? 4 : ai.ft) - dt;
    if (ai.ft <= 0) { ai.ft = 9 - ph; for (const q of W.alive()) iceFloor(W, q.x + W.rng.range(-80, 80), q.y + W.rng.range(-80, 80), 120 + ph * 20, 6); }      // 腳下不時結冰
    if (dashStep(W, e, dt, 1250, () => { W.emit('sh', 8); icespikes(W, e.x, e.y, 170, 0.25, e.dmg * 1.2, 6); if (ai.chain > 0) { ai.chain--; startDash(W, e, 0.4); } })) return;
    if (e.st === 1) return;
    seek(W, e, dt, sp * (1 + (ph - 1) * 0.12), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = ph === 3 ? 2.4 : ph === 2 ? 2.9 : 3.4; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 5;
    if (m === 1) { ai.chain = ph - 1; startDash(W, e, 0.75); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '冰封突進！', 3); }
    else if (m === 2) {                                   // 冰錐雨：全場隨機＋每位玩家附近
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '冰錐雨！', 3);
      for (let k = 0; k < 4 + ph * 2; k++) ai.q.push({ t: k ? 0.22 : 0, fn: () => { for (const q of W.alive()) icespikes(W, q.x + W.rng.range(-130, 130), q.y + W.rng.range(-130, 130), 85, 0.95, e.dmg * 1.1, 6); if (z) icespikes(W, e.x + W.rng.range(-500, 500), e.y + W.rng.range(-380, 380), 85, 0.95, e.dmg * 1.1, 6); } });
    } else if (m === 3) {                                 // 冰封十字：四道（三階段八道）光束，二階段起轉 45 度再來一次
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '封存！', 3);
      const o = Math.atan2(p.y - e.y, p.x - e.x), arms = ph === 3 ? 8 : 4;
      for (let k = 0; k < (ph === 1 ? 1 : 2); k++) ai.q.push({ t: k ? 0.95 : 0, fn: () => { for (let i = 0; i < arms; i++) W.addZone({ kind: 'bx_laser', team: 1, x: e.x, y: e.y, a: o + k * Math.PI / arms + i * TAU / arms, len: 900, w: 54, delay: 0.95, dur: 1.35, tick: 9, dmg: e.dmg * 1.25, pHit: 'slow', aux: 6, onStart: i ? null : (W2) => W2.emit('sh', 7) }); } });
    } else if (m === 4) {                                 // 寒氣爆發：原地三層冰錐環
      bwarn(W, e.x, e.y, 210, 0.85, e.dmg * 1.4, 6, 9);
      for (let k = 0; k < 2 + (ph > 1 ? 1 : 0); k++) ai.q.push({ t: k ? 0.4 : 0.85, fn: () => { fxZone(W, 'bx_nova', e.x, e.y, 320 + k * 80, 0.6, { aux: 6 }); ringShot(W, e, 'b_icicle', 18 + ph * 2, 210 - k * 25, e.dmg * 0.5, k * 0.17, 'slow'); } });
    } else { if (W.enemies.filter((o) => o.def.id === 'r2statue' && !o.dead).length < 2) statues(W, e, 2); else { for (let i = 0; i < 3 + ph; i++) summon(W, e, 'r2wolf', i * 1.3, 150); summon(W, e, 'r2guard', ai.n, 200); } }
  },
  // ───── 區域三：焚化熔爐 ─────
  // 輸送帶箱怪：第一次行動時在身後排出一整串同伴，整串朝同一個方向直衝；撞牆或每 3.5 秒才重新對準玩家
  r3train(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai;
    if (!ai.c) {
      ai.c = 1; ai.t = 4; const a = ai.a = Math.atan2(e.tgt.y - e.y, e.tgt.x - e.x);
      if (e.def.chain && W.rng.next() < 0.35) for (let i = 1; i < e.def.chain; i++) { const x = e.x - Math.cos(a) * i * 36, y = e.y - Math.sin(a) * i * 36; if (solidAt(W.L, x, y) || W.enemies.length >= 300) break; const o = spawnEnemy(W, e.def.id, x, y, { zone: e.zone }); o.ai.c = 1; o.ai.a = a; o.ai.t = 4; o.horde = e.horde; }
    }
    ai.t -= dt;
    if (ai.t <= 0) { ai.t = 3.5; ai.a = Math.atan2(e.tgt.y - e.y, e.tgt.x - e.x); }
    if (moveBody(W.L, e, Math.cos(ai.a) * sp * dt, Math.sin(ai.a) * sp * dt, e.r * 0.6)) ai.t = Math.min(ai.t, 0.25);
    e.face = Math.cos(ai.a) > 0 ? 1 : -1;
  },
  // 焊接機器臂：固定不動；玩家靠近就對著噴一道短火花
  r3weld(W, e, dt) {
    const ai = e.ai, p = e.tgt;
    ai.cd = (ai.cd === undefined ? W.rng.range(0.3, 1.5) : ai.cd) - dt;
    if (!p) return;
    e.face = p.x > e.x ? 1 : -1;
    if (ai.cd > 0 || Math.hypot(p.x - e.x, p.y - e.y) > 170) return;
    ai.cd = 2.4;
    flame(W, e.x, e.y - 6, Math.atan2(p.y - e.y, p.x - e.x), 140, 54, 0.55, 0.7, e.dmg * 0.25);
  },
  // 噴火罐：滾向玩家，靠近後停下噴火 1 秒
  r3can(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) { e.st = 0; ai.cd = 4; } return; }
    const d = seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? 1 : ai.cd) - dt;
    if (d < 125 && ai.cd <= 0) { e.st = 1; ai.w = 1.1; flame(W, e.x, e.y - 4, Math.atan2(p.y - e.y, p.x - e.x), 130, 50, 0.5, 0.7, e.dmg * 0.22); }
  },
  // 煤炭史萊姆：慢慢追，身後一路留下小片燃燒地面
  r3trail(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    seek(W, e, dt, sp, e.tgt.x, e.tgt.y);
    e.ai.f = (e.ai.f === undefined ? W.rng.range(0, 1.5) : e.ai.f) - dt;
    if (e.ai.f <= 0) { e.ai.f = 1.6; burnFloor(W, e.x, e.y + 4, 40, 3, e.dmg * 0.2); }
  },
  // 熔渣蜥：追一陣子就鑽進地裡，從玩家身邊冒出來
  r3burrow(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt, d = seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? W.rng.range(2, 6) : ai.cd) - dt;
    if (ai.cd > 0 || d < 200) return;
    ai.cd = W.rng.range(5, 8);
    const a = W.rng.range(0, TAU), x = p.x + Math.cos(a) * 120, y = p.y + Math.sin(a) * 120;
    if (solidAt(W.L, x, y)) return;
    fxZone(W, 'bx_dust', e.x, e.y, 50, 0.6, { aux: 7 });
    e.x = x; e.y = y; e.spawnT = 0.7; W.emit('sp', x | 0, y | 0, e.r | 0);
  },
  // 鏈條狗：被鏈條拴在一個點上（拴點會被慢慢拖著走）；玩家進到鏈條範圍內就撲上去
  r3chain(W, e, dt, sp) {
    const ai = e.ai, L = 230;
    if (ai.ax === undefined) { ai.ax = e.x; ai.ay = e.y; }
    const p = e.tgt;
    if (p) { const dx = p.x - ai.ax, dy = p.y - ai.ay, d = Math.hypot(dx, dy) || 1; if (d > L * 0.6) { ai.ax += dx / d * 26 * dt; ai.ay += dy / d * 26 * dt; } }
    if (p && Math.hypot(p.x - ai.ax, p.y - ai.ay) < L + 40) seek(W, e, dt, sp, p.x, p.y);
    else { const a = e.t * 1.4 + e.id; seek(W, e, dt, sp * 0.4, ai.ax + Math.cos(a) * 60, ai.ay + Math.sin(a) * 60); }
    const dx = e.x - ai.ax, dy = e.y - ai.ay, d = Math.hypot(dx, dy);
    if (d > L) { e.x = ai.ax + dx / d * L; e.y = ai.ay + dy / d * L; }      // 鏈條拉住
  },
  // 爆破工頭（精英）：保持距離繞著玩家走，丟炸藥（落地前有預警），每第三次丟一大綑
  r3blaster(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    strafe(W, e, dt, sp, p, 260, 400);
    ai.cd = (ai.cd === undefined ? 2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 3.4; ai.n = (ai.n || 0) + 1; e.st = 1; ai.w = 0.5;
    W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, ai.n % 3 ? '炸藥！' : '整綑炸藥！', 1);
    if (ai.n % 3 === 0) dynamite(W, e, p.x, p.y, 170, 1.7, e.dmg * 1.4);
    else for (let i = 0; i < 3; i++) dynamite(W, e, p.x + (i ? W.rng.range(-110, 110) : 0), p.y + (i ? W.rng.range(-110, 110) : 0), 80, 1.2 + i * 0.15, e.dmg * 0.85);
  },
  // 熔爐祭司（精英）：每 5 秒替身邊的怪加速（移動 +50%，5 秒），並朝玩家甩出一扇火球
  r3fpriest(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    strafe(W, e, dt, sp, p, 280, 420);
    ai.cd = (ai.cd === undefined ? 2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 5; e.st = 1; ai.w = 0.6;
    let k = 0;
    W.hash.query(e.x, e.y, 320, (o) => { if (o !== e && !o.dead && !o.def.boss && !o.def.structure && k < 16) { o.hasteT = 5; k++; } });
    fxZone(W, 'bx_burst', e.x, e.y, 320, 0.7, { aux: 7 });
    W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '燃燒吧！', 1);
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    for (let i = -2; i <= 2; i++) shootAt(W, e, 'e_fire', a + i * 0.17, 230, e.dmg * 0.42, { pHit: 'burn', r: 10 });
  },
  // 鍛造弩手（精英）：保持距離射燒紅的鐵釘（三連發扇形）；每第三輪改射一發貫穿全場的重弩（有瞄準線）
  r3xbow(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    strafe(W, e, dt, sp, p, 300, 460);
    ai.cd = (ai.cd === undefined ? 1.5 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 2.7; ai.n = (ai.n || 0) + 1; e.st = 1; ai.w = 0.5;
    const a = Math.atan2(p.y - 10 - e.y, p.x - e.x);
    if (ai.n % 3 === 0) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '重弩！', 1); W.addZone({ kind: 'bx_laser', team: 1, x: e.x, y: e.y, a, len: 760, w: 30, delay: 1.0, dur: 1.2, tick: 9, dmg: e.dmg * 0.95, pHit: 'burn', aux: 7 }); ai.w = 0.9; }
    else for (let i = -1; i <= 1; i++) shootAt(W, e, 'b_nail', a + i * 0.14, 340, e.dmg * 0.38, { pHit: 'burn', r: 8 });
  },
  // ── 首領：液壓工頭（輸送帶工業區）──
  //   啟動輸送帶把玩家往自己身邊送，接著原地重壓；在每位玩家頭上壓下液壓板；蒸汽衝撞沿路起火；叫燃料工人與箱怪
  boss_r3press(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    runQ(ai, dt);
    if (p2 && !ai.p2) { ai.p2 = 1; ai.cd = 1.4; W.emit('bn', '超壓模式', 'OVERPRESSURE', 3); W.emit('sh', 12); fxZone(W, 'bx_burst', e.x, e.y, 380, 0.8, { aux: 7 }); ringShot(W, e, 'e_fire', 20, 210, e.dmg * 0.5, 0, 'burn'); }
    if (e.st === 2) { ai.trail = (ai.trail || 0) - dt; if (ai.trail <= 0) { ai.trail = 0.3; burnFloor(W, e.x, e.y, 56, 2.5, e.dmg * 0.25); } }
    if (dashStep(W, e, dt, 1050, () => { W.emit('sh', 7); fxZone(W, 'bx_smoke', e.x, e.y, 170, 0.8); ringShot(W, e, 'e_fire', 10, 190, e.dmg * 0.45, ai.n * 0.3, 'burn'); if (ai.chain > 0) { ai.chain--; startDash(W, e, 0.45); } })) return;
    if (e.st === 1) return;
    if (!ai.hold) seek(W, e, dt, sp * (p2 ? 1.2 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 3.0 : 3.8; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 4;
    if (m === 1) {                                        // 輸送帶：四條輸送帶從四個方向往首領送，2.6 秒後原地重壓
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '輸送帶啟動！', 3);
      const cx = e.x, cy = e.y; ai.hold = 1;
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, d0 = 620; belt(W, cx - Math.cos(a) * d0, cy - Math.sin(a) * d0, a, d0 - 120, 6.5); }
      bwarn(W, cx, cy, p2 ? 260 : 220, 2.6, e.dmg * 1.7, 7, 12);
      ai.q.push({ t: 2.6, fn: () => { ai.hold = 0; press(W, cx, cy, p2 ? 260 : 220, 0.01, 0); } });
    } else if (m === 2) {                                 // 液壓板：每位玩家頭上壓下來（二階段連三下）
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '重壓！', 3);
      for (let k = 0; k < (p2 ? 3 : 1); k++) ai.q.push({ t: k ? 0.6 : 0, fn: () => { for (const q of W.alive()) press(W, q.x + (k ? W.rng.range(-70, 70) : 0), q.y + (k ? W.rng.range(-70, 70) : 0), 125, 1.2, e.dmg * 1.5); } });
    } else if (m === 3) { ai.chain = p2 ? 1 : 0; startDash(W, e, 0.8); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '蒸汽衝撞！', 3); }
    else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '加班！', 3); for (let i = 0; i < (p2 ? 5 : 3); i++) summon(W, e, 'r3fuel', i * TAU / (p2 ? 5 : 3) + ai.n, 150); summon(W, e, 'r3box', ai.n, 200); }
  },
  // ── 首領：鍛造巨人（熔岩鍛造廠）──
  //   敲鐵砧震出一圈圈火焰波、鍛錘重擊（直線＋沿線起火）、熔岩濺射（從天而降的熔渣）、叫熔渣蜥；半血後招式加量
  boss_r3giant(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    runQ(ai, dt);
    if (p2 && !ai.p2) { ai.p2 = 1; ai.cd = 1.6; W.emit('bn', '熔爐全開', 'FULL BLAST', 3); W.emit('sh', 12); fxZone(W, 'bx_burst', e.x, e.y, 420, 0.9, { aux: 7 }); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; burnFloor(W, e.x + Math.cos(a) * 300, e.y + Math.sin(a) * 300, 110, 9, e.dmg * 0.25); } }
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    seek(W, e, dt, sp * (p2 ? 1.15 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.8 : 3.5; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 4;
    if (m === 1) {                                        // 敲鐵砧：原地重擊，三圈（二階段四圈）火焰波往外擴散
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '鏘——！', 3); e.st = 1; ai.w = 1.6;
      bwarn(W, e.x, e.y, 230, 0.9, e.dmg * 1.5, 7, 10);
      for (let k = 0; k < (p2 ? 4 : 3); k++) ai.q.push({ t: k ? 0.38 : 0.9, fn: () => { fxZone(W, 'bx_burst', e.x, e.y, 300 + k * 80, 0.6, { aux: 7 }); ringShot(W, e, 'e_fire', 18, 215 - k * 20, e.dmg * 0.5, k * 0.17, 'burn'); } });
    } else if (m === 2) {                                 // 鍛錘重擊：朝玩家砸出一條（二階段三條）火線
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '鍛錘！', 3); e.st = 1; ai.w = 1.1;
      const o = Math.atan2(p.y - e.y, p.x - e.x), n = p2 ? 3 : 1, x0 = e.x, y0 = e.y;
      for (let i = 0; i < n; i++) { const a = o + (i - (n - 1) / 2) * 0.5; W.addZone({ kind: 'bx_laser', team: 1, x: x0, y: y0, a, len: 780, w: 84, delay: 1.0, dur: 1.3, tick: 9, dmg: e.dmg * 1.4, pHit: 'burn', aux: 7, onStart: (W2) => { W2.emit('sh', 8); for (let k = 1; k <= 5; k++) burnFloor(W2, x0 + Math.cos(a) * k * 140, y0 + Math.sin(a) * k * 140, 62, 5, e.dmg * 0.25); } }); }
    } else if (m === 3) {                                 // 熔岩濺射：每位玩家附近接連落下熔渣
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '熔岩濺射！', 3);
      for (let k = 0; k < (p2 ? 5 : 4); k++) ai.q.push({ t: k ? 0.35 : 0, fn: () => { for (const q of W.alive()) meteor(W, e, q.x + W.rng.range(-120, 120), q.y + W.rng.range(-120, 120), 95, 1.1, e.dmg * 1.3); } });
    } else { for (let i = 0; i < (p2 ? 6 : 4); i++) summon(W, e, 'r3lizard', i * 1.1, 140); if (p2) summon(W, e, 'r3xbow', ai.n, 240); else summon(W, e, 'r3slime', ai.n, 160); }
  },
  // ── 首領：焚化之龍（焚化爐心，區域三最終首領，三階段，飛行）──
  //   火焰吐息（掃射，火裡飛著燒著的標籤）、俯衝（沿路起火）、火雨、標籤風暴（旋轉彈幕）、叫火星蟲與祭司。60% / 30% 換階段：全場起火（留空隙）
  boss_r3dragon(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, ph = hpP < 0.3 ? 3 : hpP < 0.6 ? 2 : 1;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    runQ(ai, dt);
    if (ph !== (ai.ph || 1)) {
      ai.ph = ph; ai.cd = 2.2; W.emit('sh', 14); W.emit('bn', ph === 2 ? '烈焰升騰' : '最後的燃料', 'PHASE ' + ph, 3);
      bwarn(W, e.x, e.y, 300, 1.1, e.dmg * 1.5, 7, 14);
      ai.q.push({ t: 1.1, fn: () => { fxZone(W, 'bx_burst', e.x, e.y, 560, 0.9, { aux: 7 }); ringShot(W, e, 'b_tag', 24, 200, e.dmg * 0.5, 0, 'burn'); for (let i = 0; i < 10; i++) { const a = i * TAU / 10 + ph, r = 240 + (i % 2) * 220; burnFloor(W, e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, 120, 6 + ph * 2, e.dmg * 0.25); } } });
    }
    if (ai.br > 0) {                                      // 火焰吐息：由一側掃到另一側
      ai.br -= dt; ai.bt = (ai.bt || 0) - dt;
      const k = 1 - ai.br / ai.brL, a = ai.ba + (k - 0.5) * 1.8 * ai.bd;
      if (ai.bt <= 0) { ai.bt = 0.07; shootAt(W, e, 'e_fire', a + W.rng.range(-0.08, 0.08), 330, e.dmg * 0.45, { pHit: 'burn', r: 11 }); if (W.rng.next() < 0.45) shootAt(W, e, 'b_tag', a + W.rng.range(-0.15, 0.15), 260, e.dmg * 0.4, { pHit: 'burn', r: 9 }); }
      e.face = Math.cos(a) > 0 ? 1 : -1;
      return;
    }
    if (ai.spin > 0) {                                    // 標籤風暴：燒著的標籤旋轉噴出
      ai.spin -= dt; ai.sa = (ai.sa || 0) + dt * 1.1 * (ai.dir || 1); ai.st = (ai.st || 0) - dt;
      if (ai.st <= 0) { ai.st = 0.18; const arms = 3 + ph; for (let i = 0; i < arms; i++) shootAt(W, e, 'b_tag', ai.sa + i * TAU / arms, 205, e.dmg * 0.45, { pHit: 'burn', r: 10 }); }
      seek(W, e, dt, sp * 0.3, p.x, p.y);
      return;
    }
    if (e.st === 2) { ai.trail = (ai.trail || 0) - dt; if (ai.trail <= 0) { ai.trail = 0.18; burnFloor(W, e.x, e.y, 64, 4, e.dmg * 0.25); } }
    if (dashStep(W, e, dt, 1300, () => { W.emit('sh', 8); fxZone(W, 'bx_burst', e.x, e.y, 220, 0.6, { aux: 7 }); ringShot(W, e, 'b_tag', 10, 200, e.dmg * 0.45, ai.n * 0.2, 'burn'); if (ai.chain > 0) { ai.chain--; startDash(W, e, 0.4); } })) return;
    if (e.st === 1) return;
    if (d > 360) seek(W, e, dt, sp * (1 + (ph - 1) * 0.1), p.x, p.y); else if (d < 200) { e.x += (e.x - p.x) / d * sp * 0.5 * dt; e.y += (e.y - p.y) / d * sp * 0.5 * dt; }
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = ph === 3 ? 2.4 : ph === 2 ? 2.9 : 3.4; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 5;
    if (m === 1) { ai.brL = ai.br = 1.6 + ph * 0.4; ai.ba = Math.atan2(p.y - e.y, p.x - e.x); ai.bd = ai.n % 2 ? 1 : -1; W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '焚化吐息！', 3); }
    else if (m === 2) { ai.chain = ph - 1; startDash(W, e, 0.75); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '俯衝！', 3); }
    else if (m === 3) {
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '火雨！', 3);
      for (let k = 0; k < 3 + ph * 2; k++) ai.q.push({ t: k ? 0.25 : 0, fn: () => { for (const q of W.alive()) meteor(W, e, q.x + W.rng.range(-140, 140), q.y + W.rng.range(-140, 140), 90, 1.0, e.dmg * 1.2); meteor(W, e, e.x + W.rng.range(-520, 520), e.y + W.rng.range(-380, 380), 90, 1.0, e.dmg * 1.2); } });
    } else if (m === 4) { ai.spin = 2.4 + ph * 0.4; ai.dir = ai.n % 2 ? 1 : -1; W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '標籤風暴！', 3); }
    else { for (let i = 0; i < 6 + ph * 2; i++) summon(W, e, 'r3spark', i * 0.8, 110); if (ph >= 2) summon(W, e, 'r3fpriest', ai.n, 230); else summon(W, e, 'r3dog', ai.n, 200); }
  },
  // ───── 區域四：汙染荒地 ─────
  // 汙染執法無人機：繞著玩家飛，每隔一陣子朝玩家噴一道「淨化劑」，落點留下一灘毒
  r4spray(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    strafe(W, e, dt, sp, p, 150, 260);
    ai.cd = (ai.cd === undefined ? W.rng.range(1, 3) : ai.cd) - dt;
    if (ai.cd > 0 || Math.hypot(p.x - e.x, p.y - e.y) > 280) return;
    ai.cd = W.rng.range(3.2, 4.2); e.st = 1; ai.w = 0.9;
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    spray(W, e.x, e.y, a, 150, 56, 0.55, 0.5, e.dmg * 0.22);
    toxFloor(W, e.x + Math.cos(a) * 110, e.y + Math.sin(a) * 110, 46, 3, e.dmg * 0.18);
  },
  // 毒泡蛙：一跳一跳地靠近；每跳四下吐一顆慢速毒泡
  r4hop(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt, a = Math.atan2(p.y - e.y, p.x - e.x);
    e.face = Math.cos(a) > 0 ? 1 : -1;
    ai.cd = (ai.cd === undefined ? W.rng.range(0.3, 1.4) : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 1.3; ai.n = (ai.n || 0) + 1;
    if (ai.n % 4 === 0 && Math.hypot(p.x - e.x, p.y - e.y) < 300) { shootAt(W, e, 'b_bubble', a, 120, e.dmg * 0.45, { pHit: 'tox', r: 13, life: 4.5 }); }
    e.kx = Math.cos(a) * sp * 4.2; e.ky = Math.sin(a) * sp * 4.2;
  },
  // 變異鼠：第一次行動時常常從同一個洞再鑽出 3～4 隻同伴，整群一起蛇行包過來
  r4pack(W, e, dt, sp) {
    const ai = e.ai;
    if (!ai.c) {
      ai.c = 1;
      if (W.rng.next() < 0.15 && W.enemies.length < 290) for (let i = 0; i < 2 + (W.rng.next() < 0.5 ? 1 : 0); i++) { const x = e.x + W.rng.range(-30, 30), y = e.y + W.rng.range(-30, 30); if (solidAt(W.L, x, y)) continue; const o = spawnEnemy(W, e.def.id, x, y, { zone: e.zone }); o.ai.c = 1; o.horde = e.horde; }
    }
    AI.swarm(W, e, dt, sp);
  },
  // 沼澤觸手：固定不動；玩家走進範圍就在玩家腳下預警，從地裡拍下來
  r4slap(W, e, dt) {
    const ai = e.ai, p = e.tgt;
    ai.cd = (ai.cd === undefined ? W.rng.range(0.5, 2) : ai.cd) - dt;
    if (!p) return;
    e.face = p.x > e.x ? 1 : -1;
    if (ai.cd > 0 || Math.hypot(p.x - e.x, p.y - e.y) > 230) return;
    ai.cd = 3;
    tentacle(W, p.x, p.y, 62, 0.95, e.dmg * 1.1);
  },
  // 腐屍母體（精英）：慢慢逼近，每 4 秒生出一窩變異鼠；每第二次改成吐一圈毒泡、腳下留毒
  r4mother(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 4; ai.n = (ai.n || 0) + 1; e.st = 1; ai.w = 0.7;
    if (ai.n % 2) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '孩子們！', 1); if (W.enemies.length < 270) for (let i = 0; i < 4; i++) summon(W, e, 'r4rat', i * TAU / 4 + ai.n, 60); }
    else { ringShot(W, e, 'b_bubble', 10, 130, e.dmg * 0.45, ai.n * 0.3, 'tox'); toxFloor(W, e.x, e.y, 90, 4, e.dmg * 0.2); fxZone(W, 'bx_splash', e.x, e.y, 150, 0.6); }
  },
  // 汙染執法車（精英）：蓄力後直線衝撞，沿路灑下毒；撞完向四周噴一圈毒泡
  r4truck(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 2) { ai.trail = (ai.trail || 0) - dt; if (ai.trail <= 0) { ai.trail = 0.16; toxFloor(W, e.x, e.y, 44, 3.5, e.dmg * 0.16); } }
    if (dashStep(W, e, dt, 880, () => { W.emit('sh', 4); fxZone(W, 'bx_splash', e.x, e.y, 140, 0.6); ringShot(W, e, 'b_bubble', 8, 150, e.dmg * 0.4, W.rng.range(0, 1), 'tox'); })) return;
    seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2 : ai.cd) - dt;
    if (ai.cd > 0 || Math.hypot(p.x - e.x, p.y - e.y) > 560) return;
    ai.cd = 3.6; W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '執法！', 1); startDash(W, e, 0.75, 520);
  },
  // 毒桶炸彈兵（精英）：保持距離，朝玩家丟毒桶；每第三次一次丟三桶
  r4bomber(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    strafe(W, e, dt, sp, p, 260, 400);
    ai.cd = (ai.cd === undefined ? 2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 3.3; ai.n = (ai.n || 0) + 1; e.st = 1; ai.w = 0.5;
    W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, ai.n % 3 ? '毒桶！' : '一次三桶！', 1);
    if (ai.n % 3 === 0) for (let i = 0; i < 3; i++) barrel(W, e, p.x + (i ? W.rng.range(-120, 120) : 0), p.y + (i ? W.rng.range(-120, 120) : 0), 90, 1.2 + i * 0.15, e.dmg * 0.9);
    else barrel(W, e, p.x, p.y, 110, 1.25, e.dmg * 1.1);
  },
  // ── 首領：灰燼巨像（灰燼平原）──
  //   灰燼巨拳（每位玩家頭上砸下）、散成灰雲（高速追上，到了再重組炸開）、灰燼風暴（飄動的毒霧＋旋轉灰燼彈）、叫灰燼鬼。半血後招式加量
  boss_r4colossus(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    runQ(ai, dt);
    if (p2 && !ai.p2) { ai.p2 = 1; ai.cd = 1.6; W.emit('bn', '灰燼風暴', 'ASH STORM', 3); W.emit('sh', 12); fxZone(W, 'bx_ashpuff', e.x, e.y, 460, 1.0); ringShot(W, e, 'b_ash', 22, 200, e.dmg * 0.45, 0, 'tox'); for (let i = 0; i < 4; i++) smog(W, e.x + Math.cos(i * 1.57) * 380, e.y + Math.sin(i * 1.57) * 380, 120, 14, Math.cos(i * 1.57 + 1.57) * 40, Math.sin(i * 1.57 + 1.57) * 40, e.dmg * 0.18, 1); }
    if (ai.cloud > 0) {                                   // 灰雲狀態：移動很快、身後留下毒霧；時間到在原地重組炸開
      ai.cloud -= dt; ai.ct = (ai.ct || 0) - dt;
      seek(W, e, dt, sp * 3.2, p.x, p.y);
      if (ai.ct <= 0) { ai.ct = 0.3; fxZone(W, 'bx_ashpuff', e.x, e.y, 120, 0.9); }
      if (ai.cloud <= 0) { e.st = 1; ai.w = 1.2; W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '重組！', 3); bwarn(W, e.x, e.y, p2 ? 270 : 230, 0.8, e.dmg * 1.6, 1, 11); ai.q.push({ t: 0.8, fn: () => ringShot(W, e, 'b_ash', p2 ? 18 : 12, 210, e.dmg * 0.45, ai.n * 0.2, 'tox') }); }
      return;
    }
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    seek(W, e, dt, sp * (p2 ? 1.15 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.9 : 3.6; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 4;
    if (m === 1) {                                        // 灰燼巨拳：每位玩家頭上砸下（二階段連三下）
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '灰燼巨拳！', 3);
      for (let k = 0; k < (p2 ? 3 : 2); k++) ai.q.push({ t: k ? 0.55 : 0, fn: () => { for (const q of W.alive()) fist(W, q.x + (k ? W.rng.range(-60, 60) : 0), q.y + (k ? W.rng.range(-60, 60) : 0), 120, 1.1, e.dmg * 1.5); } });
    } else if (m === 2) { ai.cloud = p2 ? 2.6 : 2.0; W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '身體散開了……', 3); fxZone(W, 'bx_ashpuff', e.x, e.y, 260, 1.0); }
    else if (m === 3) {                                   // 灰燼風暴：飄過場地的毒霧＋旋轉的灰燼彈
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '灰燼風暴！', 3);
      for (const q of W.alive()) for (let i = 0; i < (p2 ? 3 : 2); i++) { const a = W.rng.range(0, TAU), d = W.rng.range(260, 380); smog(W, q.x + Math.cos(a) * d, q.y + Math.sin(a) * d, 100, 9, -Math.cos(a) * 55, -Math.sin(a) * 55, e.dmg * 0.18); }
      for (let k = 0; k < 4; k++) ai.q.push({ t: k ? 0.35 : 0.3, fn: () => ringShot(W, e, 'b_ash', 9, 190, e.dmg * 0.42, ai.n + k * 0.35, 'tox') });
    } else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '從灰裡站起來吧。', 3); for (let i = 0; i < (p2 ? 7 : 5); i++) summon(W, e, 'r4ash', i * TAU / (p2 ? 7 : 5) + ai.n, 160); if (p2) summon(W, e, 'r4bomber', ai.n, 240); }
  },
  // ── 首領：沼澤之母（腐蝕沼澤）──
  //   觸手從玩家腳下連續拍出、拖進沼澤（把玩家往身邊拉再咬下去）、毒泡彈幕、地上冒出毒沼、叫青蛙與觸手。半血後招式加量
  boss_r4swamp(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.5;
    if (!e.tgt) return;
    const p = e.tgt;
    runQ(ai, dt);
    if (p2 && !ai.p2) { ai.p2 = 1; ai.cd = 1.6; W.emit('bn', '沼澤翻騰', 'THE BOG RISES', 3); W.emit('sh', 12); fxZone(W, 'bx_splash', e.x, e.y, 420, 0.9); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.5; bogPool(W, e.x + Math.cos(a) * 340, e.y + Math.sin(a) * 340, 100, e.dmg * 0.14, 40); } }
    if (ai.pull > 0) {                                    // 拖進沼澤：附近的玩家被往身邊拉，結束時咬下去
      ai.pull -= dt;
      for (const q of W.alive()) { const dx = e.x - q.x, dy = e.y - q.y, d = Math.hypot(dx, dy) || 1; if (d < 820 && d > e.r + 30) W.playerDebuff(q, 'pull', dx / d * (p2 ? 135 : 115), dy / d * (p2 ? 135 : 115)); }
      if (ai.pull <= 0) { e.st = 1; ai.w = 1.0; bwarn(W, e.x, e.y, p2 ? 250 : 210, 0.01, e.dmg * 1.7, 1, 12); fxZone(W, 'bx_splash', e.x, e.y, 300, 0.7); }
      return;
    }
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    seek(W, e, dt, sp * (p2 ? 1.15 : 1), p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 3.0 : 3.7; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 4;
    if (m === 1) {                                        // 觸手：在每位玩家腳下連拍三次（二階段四次，且首領身邊一圈也會冒出來）
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '觸手！', 3);
      for (let k = 0; k < (p2 ? 4 : 3); k++) ai.q.push({ t: k ? 0.5 : 0, fn: () => { for (const q of W.alive()) tentacle(W, q.x + (k ? W.rng.range(-40, 40) : 0), q.y + (k ? W.rng.range(-40, 40) : 0), 85, 1.0, e.dmg * 1.3); } });
      if (p2) for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + ai.n; tentacle(W, e.x + Math.cos(a) * 230, e.y + Math.sin(a) * 230, 85, 1.2, e.dmg * 1.3); }
    } else if (m === 2) {                                 // 拖進沼澤（拉 2.2 秒；身邊先出現咬合預警）
      ai.pull = 2.2; W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '過來……沉下去吧。', 3);
      W.addZone({ kind: 'bx_warn', team: 1, x: e.x, y: e.y, r: p2 ? 250 : 210, delay: 99, dur: 2.2, tick: 9, dmg: 0, aux: 1, upd(W2, z) { z.x = e.x; z.y = e.y; } });
    } else if (m === 3) {                                 // 毒泡彈幕：三波扇形毒泡，地上冒出毒沼
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '毒泡！', 3);
      for (let k = 0; k < 3; k++) ai.q.push({ t: k ? 0.45 : 0.2, fn: () => { const a = Math.atan2(p.y - e.y, p.x - e.x); for (let i = -3; i <= 3; i++) shootAt(W, e, 'b_bubble', a + i * 0.2 + (k % 2) * 0.1, 150, e.dmg * 0.48, { pHit: 'tox', r: 14, life: 5 }); } });
      for (const q of W.alive()) bogPool(W, q.x + W.rng.range(-90, 90), q.y + W.rng.range(-90, 90), 80, e.dmg * 0.14, 12);
    } else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '孩子們，起來。', 3); for (let i = 0; i < (p2 ? 6 : 4); i++) summon(W, e, 'r4frog', i * 1.2, 150); for (let i = 0; i < (p2 ? 3 : 2); i++) summon(W, e, 'r4tent', i * 2.1 + ai.n, 260); }
  },
  // ── 首領：淨化者（汙水處理塔，區域四最終首領，三階段）──
  //   噴灑掃射、淨化環（毒區由外往內一圈圈縮，留一個缺口）、毒桶連投、灑毒衝刺、叫無人機與執法車。60% / 30% 換階段：整片地面變毒、只剩幾塊安全區
  boss_r4purifier(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, ph = hpP < 0.3 ? 3 : hpP < 0.6 ? 2 : 1;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    runQ(ai, dt);
    if (ph !== (ai.ph || 1)) {
      ai.ph = ph; ai.cd = 2.4; W.emit('sh', 14); W.emit('bn', ph === 2 ? '全面淨化' : '最終淨化', 'PHASE ' + ph, 3);
      bwarn(W, e.x, e.y, 300, 1.1, e.dmg * 1.5, 1, 14);
      ai.q.push({ t: 1.1, fn: () => { fxZone(W, 'bx_splash', e.x, e.y, 560, 0.9); ringShot(W, e, 'b_bubble', 20, 170, e.dmg * 0.45, 0, 'tox'); for (let i = 0; i < 10; i++) { const a = i * TAU / 10 + ph, r = 230 + (i % 2) * 230; toxFloor(W, e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, 120, 7 + ph * 2, e.dmg * 0.2); } } });
    }
    if (ai.sw > 0) {                                      // 噴灑掃射：大範圍毒霧由一側掃到另一側
      ai.sw -= dt; ai.bt = (ai.bt || 0) - dt;
      const k = 1 - ai.sw / ai.swL, a = ai.ba + (k - 0.5) * 1.9 * ai.bd;
      if (ai.bt <= 0) { ai.bt = 0.09; shootAt(W, e, 'b_spray', a + W.rng.range(-0.07, 0.07), 300, e.dmg * 0.42, { pHit: 'tox', r: 13, life: 1.6 }); if (W.rng.next() < 0.18) toxFloor(W, e.x + Math.cos(a) * W.rng.range(150, 380), e.y + Math.sin(a) * W.rng.range(150, 380), 52, 4, e.dmg * 0.18); }
      e.face = Math.cos(a) > 0 ? 1 : -1;
      return;
    }
    if (e.st === 2) { ai.trail = (ai.trail || 0) - dt; if (ai.trail <= 0) { ai.trail = 0.14; toxFloor(W, e.x, e.y, 58, 4, e.dmg * 0.2); } }
    if (dashStep(W, e, dt, 1100, () => { W.emit('sh', 8); fxZone(W, 'bx_splash', e.x, e.y, 220, 0.6); ringShot(W, e, 'b_bubble', 10, 170, e.dmg * 0.42, ai.n * 0.2, 'tox'); if (ai.chain > 0) { ai.chain--; startDash(W, e, 0.45); } })) return;
    if (e.st === 1) { if (ai.w > 0 && !ai.dashing) { ai.w -= dt; if (ai.w <= 0) e.st = 0; } return; }
    if (d > 340) seek(W, e, dt, sp * (1 + (ph - 1) * 0.1), p.x, p.y); else if (d < 180) moveBody(W.L, e, (e.x - p.x) / d * sp * 0.5 * dt, (e.y - p.y) / d * sp * 0.5 * dt, e.r * 0.6);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = ph === 3 ? 2.5 : ph === 2 ? 3.0 : 3.5; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 5;
    if (m === 1) { ai.swL = ai.sw = 1.6 + ph * 0.4; ai.ba = Math.atan2(p.y - e.y, p.x - e.x); ai.bd = ai.n % 2 ? 1 : -1; W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '淨化噴灑！', 3); }
    else if (m === 2) {                                   // 淨化環：以首領為中心，毒環一圈一圈由外往內縮，每圈留一個缺口
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '淨化環！', 3);
      const cx = e.x, cy = e.y;
      for (let k = 0; k < 2 + ph; k++) ai.q.push({ t: k ? 0.9 : 0.1, fn: () => purgeRing(W, cx, cy, 520 - k * 110, 70, W.rng.range(0, TAU), 1.3, e.dmg * 1.2) });
    } else if (m === 3) {                                 // 毒桶連投：每位玩家身邊接連落下毒桶
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '廢料投放！', 3);
      for (let k = 0; k < 2 + ph; k++) ai.q.push({ t: k ? 0.4 : 0, fn: () => { for (const q of W.alive()) barrel(W, e, q.x + W.rng.range(-130, 130), q.y + W.rng.range(-130, 130), 95, 1.15, e.dmg * 1.2); } });
    } else if (m === 4) { ai.chain = ph - 1; startDash(W, e, 0.75); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '消毒衝刺！', 3); }
    else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '清除汙染源。', 3); for (let i = 0; i < 3 + ph * 2; i++) summon(W, e, 'r4drone', i * 0.9, 140); if (ph >= 2) summon(W, e, 'r4truck', ai.n, 240); else summon(W, e, 'r4bug', ai.n, 180); }
  },
  // ───── 區域五：上城區金庫 ─────
  // 黑卡飛刃：慢慢靠近，蓄力一下就旋轉著直線飛過去；碰到牆或地圖邊緣會反彈
  r5card(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (ai.fl > 0) {
      ai.fl -= dt;
      const nx = e.x + ai.vx * dt, ny = e.y + ai.vy * dt;
      if (solidAt(W.L, nx, e.y) || nx < 30 || nx > W.L.pxW - 30) ai.vx = -ai.vx; else e.x = nx;
      if (solidAt(W.L, e.x, ny) || ny < 30 || ny > W.L.pxH - 30) ai.vy = -ai.vy; else e.y = ny;
      e.face = ai.vx > 0 ? 1 : -1; e.st = 2;
      return;
    }
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) { e.st = 2; ai.fl = 1.25; } return; }
    e.st = 0;
    seek(W, e, dt, sp * 0.6, p.x, p.y);
    ai.cd = (ai.cd === undefined ? W.rng.range(0.5, 2.5) : ai.cd) - dt;
    if (ai.cd > 0 || Math.hypot(p.x - e.x, p.y - e.y) > 460) return;
    ai.cd = W.rng.range(2.2, 3); e.st = 1; ai.w = 0.45;
    const a = Math.atan2(p.y - e.y, p.x - e.x) + W.rng.range(-0.12, 0.12);
    ai.vx = Math.cos(a) * 420; ai.vy = Math.sin(a) * 420;
  },
  // 鍍金雕像：慢慢走過來；玩家在前方時停下來「盯著看」，扇形範圍內的人會被鍍金
  r5gaze(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y);
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? W.rng.range(1, 3) : ai.cd) - dt;
    if (ai.cd > 0 || d > 330) return;
    ai.cd = 4.2; e.st = 1; ai.w = 1.6;
    W.addZone({ kind: 'bx_gaze', team: 1, x: e.x, y: e.y - e.r * 0.6, a: Math.atan2(p.y - e.y, p.x - e.x), len: 300, w: 120, delay: 0.85, dur: 1.45, tick: 0.25, dmg: e.dmg * 0.25, pHit: 'gild', aux: 2 });
  },
  // 名牌包寶箱怪：一開始裝成地上的包包不動；有人靠近就撲過去咬，之後慢慢追
  r5mimic(W, e, dt) {
    const ai = e.ai, p = e.tgt;
    if (!p) return;
    const d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) { e.st = 2; const a = Math.atan2(p.y - e.y, p.x - e.x); e.kx = Math.cos(a) * 620; e.ky = Math.sin(a) * 620; ai.w = 0.5; } return; }
    if (e.st === 2) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    if (!ai.awake) { if (d > 170) return; ai.awake = 1; W.emit('t', e.x | 0, (e.y - e.r * 2.6) | 0, '是陷阱！', 1); }
    e.face = p.x > e.x ? 1 : -1;
    seek(W, e, dt, 66, p.x, p.y);
    ai.cd = (ai.cd === undefined ? 0 : ai.cd) - dt;
    if (ai.cd > 0 || d > 230) return;
    ai.cd = 2.4; e.st = 1; ai.w = 0.4;
  },
  // 吊燈幽靈：飄到玩家頭上，預警後整盞砸下來，砸完停一下才再飄起來
  r5chand(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    const d = seek(W, e, dt, sp, p.x, p.y - 20);
    ai.cd = (ai.cd === undefined ? W.rng.range(1, 2.5) : ai.cd) - dt;
    if (ai.cd > 0 || d > 70) return;
    ai.cd = 3.6; e.st = 1; ai.w = 1.7;
    W.addZone({ kind: 'bx_chand', team: 1, x: p.x, y: p.y, r: 66, delay: 0.95, dur: 1.25, tick: 9, dmg: e.dmg * 1.5, once: true, aux: 2, onStart: (W2) => { W2.emit('sh', 3); fxZone(W2, 'bx_glint', p.x, p.y, 110, 0.5); } });
  },
  // 金庫守衛長（精英）：拿金庫門當盾牌（正面難打）；輪流把門丟出去、舉盾衝撞
  r5guard(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (dashStep(W, e, dt, 760, () => { W.emit('sh', 5); bwarn(W, e.x, e.y, 120, 0.01, e.dmg * 0.9, 2, 5); fxZone(W, 'bx_glint', e.x, e.y, 170, 0.5); })) return;
    if (e.st === 3) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 3.6; ai.n = (ai.n || 0) + 1;
    if (ai.n % 2) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '關門！', 1); e.st = 3; ai.w = 0.6; shootAt(W, e, 'b_vault', Math.atan2(p.y - e.y, p.x - e.x), 280, e.dmg * 1.0, { r: 22, life: 2.4 }); }
    else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '閒雜人等退後！', 1); startDash(W, e, 0.7, 380); }
  },
  // 槌子拍賣官（精英）：保持距離；法槌從天上砸下（會鍍金），每第二次改成「喊價」叫出競標者
  r5gavel(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    strafe(W, e, dt, sp, p, 190, 320);
    ai.cd = (ai.cd === undefined ? 2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 3.4; ai.n = (ai.n || 0) + 1; e.st = 1; ai.w = 0.6;
    if (ai.n % 2) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '落槌！', 1); gavel(W, p.x, p.y, 95, 1.05, e.dmg * 1.1); }
    else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '有人出價嗎？', 1); if (W.enemies.length < 270) { summon(W, e, 'r5vip', ai.n, 70); for (let i = 0; i < 3; i++) summon(W, e, 'r5coin', i * 2.1, 60); } }
  },
  // ── 首領：迎賓天使像（黃金大道）──
  //   金羽扇射、凝視光束（掃過去會鍍金）、金幣雨、俯衝、叫保全；半血後展翅（雙翼橫掃）
  boss_r5angel(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.5;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    runQ(ai, dt);
    if (p2 && !ai.p2) { ai.p2 = 1; ai.cd = 1.8; W.emit('bn', '展翅', 'WINGS OF GOLD', 3); W.emit('sh', 12); wingSweep(W, e, 1.1); }
    if (dashStep(W, e, dt, 1050, () => { W.emit('sh', 7); fxZone(W, 'bx_glint', e.x, e.y, 260, 0.6); ringShot(W, e, 'b_feather', p2 ? 16 : 12, 230, e.dmg * 0.4, ai.n * 0.2); })) return;
    if (ai.hold > 0) { ai.hold -= dt; return; }
    if (d > 360) seek(W, e, dt, sp, p.x, p.y); else if (d < 170) { e.x += (e.x - p.x) / d * sp * 0.4 * dt; e.y += (e.y - p.y) / d * sp * 0.4 * dt; }
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.9 : 3.5; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 5;
    if (m === 1) {                                        // 金羽扇射：三波扇形羽毛
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '歡迎光臨。', 3);
      for (let k = 0; k < (p2 ? 4 : 3); k++) ai.q.push({ t: k ? 0.4 : 0.1, fn: () => { const a = Math.atan2(p.y - e.y, p.x - e.x); for (let i = -4; i <= 4; i++) shootAt(W, e, 'b_feather', a + i * 0.15 + (k % 2) * 0.075, 270, e.dmg * 0.42, { r: 11, life: 3.5 }); } });
    } else if (m === 2) {                                 // 凝視光束：從她眼中射出、慢慢掃過去，照到會鍍金
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '看著我。', 3); ai.hold = 2.6;
      const n = p2 ? 2 : 1, a0 = Math.atan2(p.y - e.y, p.x - e.x), dir = ai.n % 2 ? 1 : -1;
      for (let i = 0; i < n; i++) gazeBeam(W, e, a0 - dir * 0.6 + i * Math.PI, dir * 0.5, 1.0, 1.6, e.dmg * 0.3);
    } else if (m === 3) {                                 // 金幣雨：每位玩家身邊落下一堆金幣
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '小費拿去！', 3);
      for (let k = 0; k < (p2 ? 4 : 3); k++) ai.q.push({ t: k ? 0.35 : 0, fn: () => { for (const q of W.alive()) coinDrop(W, q.x + W.rng.range(-150, 150), q.y + W.rng.range(-150, 150), 70, 1.0, e.dmg * 1.0); coinDrop(W, e.x + W.rng.range(-480, 480), e.y + W.rng.range(-360, 360), 70, 1.0, e.dmg * 1.0); } });
    } else if (m === 4) { if (p2 && ai.n % 2) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '展翅！', 3); wingSweep(W, e, 1.1); } else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '俯衝！', 3); startDash(W, e, 0.8); } }
    else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '保全，請客人出去。', 3); for (let i = 0; i < 5; i++) summon(W, e, 'r5drone', i * 1.2, 130); for (let i = 0; i < (p2 ? 2 : 1); i++) summon(W, e, p2 ? 'r5chand' : 'r5statue', i * 3 + ai.n, 230); }
  },
  // ── 首領：落槌者（拍賣行）──
  //   出價台（倒數後爆開、會鍍金）、巨槌砸地、叫競標者、衝撞；血量低於 35% 時「成交」：全場重砸，只有安全的拍賣台上不會受傷
  boss_r5auction(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, p2 = hpP < 0.5, p3 = hpP < 0.35;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    runQ(ai, dt);
    if (p2 && !ai.p2) { ai.p2 = 1; ai.cd = 1.6; W.emit('bn', '加價競標', 'BIDDING WAR', 3); W.emit('sh', 12); bwarn(W, e.x, e.y, 280, 1.0, e.dmg * 1.4, 2, 12); ai.q.push({ t: 1.0, fn: () => ringShot(W, e, 'b_coin', 18, 200, e.dmg * 0.42, 0, 'gild') }); }
    if (dashStep(W, e, dt, 1050, () => { W.emit('sh', 7); gavel(W, e.x, e.y, 150, 0.01, e.dmg * 1.2); if (ai.chain > 0) { ai.chain--; startDash(W, e, 0.45); } })) return;
    if (ai.hold > 0) { ai.hold -= dt; return; }
    if (d > 300) seek(W, e, dt, sp * (p2 ? 1.12 : 1), p.x, p.y); else if (d < 150) moveBody(W.L, e, (e.x - p.x) / d * sp * 0.5 * dt, (e.y - p.y) / d * sp * 0.5 * dt, e.r * 0.6);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.9 : 3.4; ai.n = (ai.n || 0) + 1;
    if (p3 && ai.n % 4 === 0) { deal(W, e); ai.hold = 3.4; ai.cd = 3.6; return; }
    const m = ai.n % 4;
    if (m === 1) {                                        // 出價台：玩家附近冒出拍賣台，倒數結束一起爆開
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '起標！', 3);
      for (const q of W.alive()) for (let i = 0; i < (p2 ? 3 : 2); i++) { const a = W.rng.range(0, TAU), r = i ? W.rng.range(120, 260) : 0; bidPlate(W, q.x + Math.cos(a) * r, q.y + Math.sin(a) * r, 95, 2.2 + i * 0.25, e.dmg * 1.3); }
    } else if (m === 2) {                                 // 巨槌：連砸（每下對準一位玩家）
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '落槌！', 3); ai.hold = 0.8;
      for (let k = 0; k < (p2 ? 3 : 2); k++) ai.q.push({ t: k ? 0.65 : 0, fn: () => { for (const q of W.alive()) gavel(W, q.x, q.y, 130, 1.1, e.dmg * 1.4); } });
    } else if (m === 3) { ai.chain = p2 ? 2 : 1; startDash(W, e, 0.75); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '讓開！', 3); }
    else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '各位貴賓，請出價。', 3); for (let i = 0; i < 3; i++) summon(W, e, i ? 'r5butler' : 'r5vip', i * 2.1 + ai.n, 200); if (p2) summon(W, e, 'r5gavel', ai.n, 260); for (let i = 0; i < 6; i++) summon(W, e, 'r5coin', i, 120); }
  },
  // ── 首領：董事長（中央金庫，三階段）──
  //   金庫門機甲：正面的門會慢慢轉向玩家（每秒約 0.42 弧度，出招時停住；正面只吃 50%，要繞到側面打）。雷射網格、金條雨、鈔票漩渦（把人吸過去）、丟金庫門
  //   第二階段（60%）招式加量並叫守衛長；第三階段（30%）脫掉機甲：沒有門擋了，但速度變快、連續衝刺
  boss_r5chair(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, ph = hpP < 0.3 ? 3 : hpP < 0.6 ? 2 : 1;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1, pa = Math.atan2(p.y - e.y, p.x - e.x);
    runQ(ai, dt);
    if (ph < 3) {                                          // 金庫門：慢慢對準目標
      if (ai.shA === undefined) { ai.shA = pa; W.addZone({ kind: 'bx_vshield', team: 0, x: e.x, y: e.y, r: e.r * 1.5, a: pa, dur: 1e6, upd(W2, z) { z.x = e.x; z.y = e.y; z.a = e.ai.shA === undefined ? z.a : e.ai.shA; z.aux = e.ai.shOff > 0 ? 1 : 0; if (e.dead || e.ai.shA === undefined) z.dead = true; } }); }
      if (ai.shOff > 0) ai.shOff -= dt;
      const da = angDiff(ai.shA, pa), tv = (ai.pull > 0 || e.st ? 0 : ph === 2 ? 0.5 : 0.42) * dt;      // 出招、吸人的時候門不會轉：繞到旁邊的好時機
      ai.shA += Math.max(-tv, Math.min(tv, da));
    }
    if (ph !== (ai.ph || 1)) {
      ai.ph = ph; ai.cd = 2.6; W.emit('sh', 14);
      if (ph === 2) { W.emit('bn', '全面清算', 'PHASE 2', 3); laserGrid(W, e, p, 5, 1.2, e.dmg * 0.9); summon(W, e, 'r5guard', 0, 240); }
      else { ai.shA = undefined; W.emit('bn', '價值歸零', 'NO MORE ARMOR', 3); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '你們知道這些值多少錢嗎！', 3); fxZone(W, 'bx_glint', e.x, e.y, 520, 0.9); ringShot(W, e, 'b_goldbar', 16, 210, e.dmg * 0.45, 0); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; barDrop(W, e.x + Math.cos(a) * 300, e.y + Math.sin(a) * 300, 90, 1.2, e.dmg * 1.2); } }
    }
    if (ai.pull > 0) {                                    // 鈔票漩渦：把附近的玩家往身邊拉，結束時炸開
      ai.pull -= dt;
      for (const q of W.alive()) { const dx = e.x - q.x, dy = e.y - q.y, dd = Math.hypot(dx, dy) || 1; if (dd < 820 && dd > e.r + 30) W.playerDebuff(q, 'pull', dx / dd * (ph > 1 ? 130 : 110), dy / dd * (ph > 1 ? 130 : 110)); }
      if (ai.pull <= 0) { e.st = 1; ai.w = 0.9; bwarn(W, e.x, e.y, 230, 0.01, e.dmg * 1.6, 2, 12); fxZone(W, 'bx_glint', e.x, e.y, 320, 0.6); ringShot(W, e, 'b_coin', 14, 200, e.dmg * 0.4, ai.n * 0.3, 'gild'); }
      return;
    }
    if (e.st === 2) { ai.trail = (ai.trail || 0) - dt; if (ai.trail <= 0) { ai.trail = 0.12; shootAt(W, e, 'b_coin', ai.a + Math.PI / 2 * (W.rng.next() < 0.5 ? 1 : -1), 60, e.dmg * 0.35, { r: 10, life: 2.5, pHit: 'gild' }); } }
    if (dashStep(W, e, dt, 1150, () => { W.emit('sh', 8); bwarn(W, e.x, e.y, 170, 0.01, e.dmg * 1.1, 2, 8); if (ai.chain > 0) { ai.chain--; startDash(W, e, 0.42); } })) return;
    if (e.st === 1) { if (ai.w > 0) { ai.w -= dt; if (ai.w <= 0) e.st = 0; } return; }
    const spd = sp * (ph === 3 ? 1.45 : 1);
    if (d > 320) seek(W, e, dt, spd, p.x, p.y); else if (d < 170) moveBody(W.L, e, (e.x - p.x) / d * spd * 0.5 * dt, (e.y - p.y) / d * spd * 0.5 * dt, e.r * 0.6);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = ph === 3 ? 2.4 : ph === 2 ? 3.0 : 3.5; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 5;
    if (m === 1) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '保全系統啟動。', 3); laserGrid(W, e, p, 3 + ph, 1.15, e.dmg * 0.9); }
    else if (m === 2) {                                   // 金條雨
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '拿去，都是你的。', 3);
      for (let k = 0; k < 2 + ph; k++) ai.q.push({ t: k ? 0.4 : 0, fn: () => { for (const q of W.alive()) barDrop(W, q.x + W.rng.range(-140, 140), q.y + W.rng.range(-140, 140), 85, 1.1, e.dmg * 1.2); } });
    } else if (m === 3) {
      if (ph === 3) { ai.chain = 2; startDash(W, e, 0.6); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '滾出我的金庫！', 3); }
      else { ai.pull = 2.2; W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '錢會自己回來的。', 3); fxZone(W, 'bx_vortex', e.x, e.y, 560, 2.2, { follow: e, aux: 2 }); W.addZone({ kind: 'bx_warn', team: 1, x: e.x, y: e.y, r: 230, delay: 99, dur: 2.2, tick: 9, dmg: 0, aux: 2, follow: e }); }
    } else if (m === 4) {                                 // 丟金庫門：扇形三扇（第二階段起五扇）
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '關門！', 3); e.st = 1; ai.w = 0.6; if (ph < 3) { ai.shOff = 4; W.emit('t', e.x | 0, (e.y - e.r * 2) | 0, '門丟出去了：快打！', 1); }      // 把自己的門也丟出去：4 秒沒有門擋
      const n = ph === 1 ? 3 : 5; for (let i = 0; i < n; i++) shootAt(W, e, 'b_vault', pa + (i - (n - 1) / 2) * 0.3, 290, e.dmg * 0.8, { r: 24, life: 3 });
    } else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '叫保全！', 3); summon(W, e, 'r5vip', ai.n, 200); summon(W, e, 'r5vip', ai.n + 2, 200); summon(W, e, ph >= 2 ? 'r5sniper' : 'r5butler', ai.n + 4, 260); for (let i = 0; i < 4; i++) summon(W, e, 'r5drone', i * 1.5, 120); }
  },
  // ───── 區域六：訊號高塔 ─────
  // 喇叭蟲：靠近後停下來，朝前方吹出扇形聲波（擊退＋風蝕）
  r6horn(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    const d = seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? W.rng.range(1, 3) : ai.cd) - dt;
    if (ai.cd > 0 || d > 240) return;
    ai.cd = W.rng.range(3.6, 4.6); e.st = 1; ai.w = 1.25;
    sonicCone(W, e.x, e.y - 6, Math.atan2(p.y - e.y, p.x - e.x), 230, 1.0, 0.75, e.dmg * 1.2, 520);
  },
  // 訊號無人機：成群飛；附近有另一台沒配對的無人機就拉出一條訊號線，碰到會受傷
  r6drone(W, e, dt, sp) {
    AI.swarm(W, e, dt, sp);
    const ai = e.ai, o = ai.mate;
    if (o && (o.dead || Math.hypot(o.x - e.x, o.y - e.y) > 320)) { ai.mate = null; if (o.ai.mate === e) o.ai.mate = null; }
    if (ai.mate) return;
    ai.look = (ai.look === undefined ? W.rng.range(0, 1) : ai.look) - dt;
    if (ai.look > 0) return;
    ai.look = 0.7;
    let best = null, bd = 260;
    W.hash.query(e.x, e.y, 260, (q) => { if (q !== e && !q.dead && q.def.ai === 'r6drone' && !q.ai.mate) { const dd = Math.hypot(q.x - e.x, q.y - e.y); if (dd > 60 && dd < bd) { bd = dd; best = q; } } });
    if (!best || W.zones.length > 250) return;
    ai.mate = best; best.ai.mate = e;
    const m = best;
    W.addZone({ kind: 'bx6_link', team: 1, x: e.x, y: e.y, a: 0, len: 1, w: 12, delay: 0.7, dur: 1e6, tick: 0.35, dmg: e.dmg * 0.8, pHit: 'wind', aux: 4,
      upd(W2, z, dt2) {
        if (e.dead || m.dead || e.ai.mate !== m) { z.dead = true; return; }
        z.x = e.x; z.y = e.y - 16; const dx = m.x - e.x, dy = m.y - e.y; z.a = Math.atan2(dy, dx); z.len = Math.hypot(dx, dy);
        if (z.t < z.delay) return;
        z.tk -= dt2; if (z.tk <= 0) { z.tk += z.tick; W2.zoneTick(z); }
      } });
  },
  // 天線兵：靠近後在地上插一根天線（8 秒），天線周圍的怪加速
  r6ant(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) { e.st = 0; antenna(W, e.x + e.face * 24, e.y + 4, 8); } return; }
    const d = seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? W.rng.range(2, 5) : ai.cd) - dt;
    if (ai.cd > 0 || d > 420) return;
    ai.cd = 9; e.st = 1; ai.w = 0.7;
  },
  // 氣象氣球：慢慢飄過來，貼近時鼓起來、爆開颳起一陣風（打不到就把人吹走）
  r6balloon(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) { gustBurst(W, e.x, e.y, 135, e.dmg * 1.6, 460); W.killEnemy(e, null, true); } return; }
    const d = seek(W, e, dt, sp, p.x, p.y);
    if (W.wind && W.wind.st === 2) { e.x += W.wind.vx * 0.6 * dt; e.y += W.wind.vy * 0.6 * dt; }
    if (d < 85) { e.st = 1; ai.w = 0.75; W.addZone({ kind: 'bx_warn', team: 1, x: e.x, y: e.y, r: 135, delay: 99, dur: 0.75, tick: 9, dmg: 0, aux: 4, follow: e }); }
  },
  // 纜車吊籃：對準後沿直線高速滑過去，撞到擊退；撞牆或滑完停一下
  r6cable(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 2) {
      const hit = moveBody(W.L, e, ai.vx * dt, ai.vy * dt, e.r * 0.6); ai.w -= dt;
      for (const q of W.alive()) if (!(q.cabT > W.time) && Math.hypot(q.x - e.x, q.y - e.y) < e.r + 22) { q.cabT = W.time + 0.6; W.damagePlayer(q, e.dmg * 1.3, e); W.playerDebuff(q, 'shove', ai.vx * 1.2, ai.vy * 1.2); }
      if (ai.w <= 0 || hit) { e.st = 3; ai.w = 0.8; if (hit) W.emit('sh', 2); }
      return;
    }
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) { e.st = 2; ai.w = 1.1; } return; }
    if (e.st === 3) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    const d = seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? W.rng.range(1, 3) : ai.cd) - dt;
    if (ai.cd > 0 || d > 470) return;
    ai.cd = W.rng.range(3, 4); e.st = 1; ai.w = 0.75;
    const a = Math.atan2(p.y - e.y, p.x - e.x); ai.vx = Math.cos(a) * 480; ai.vy = Math.sin(a) * 480; e.face = ai.vx > 0 ? 1 : -1;
    W.addZone({ kind: 'bx_dash', team: 1, x: e.x, y: e.y, a, len: 530, w: e.r * 2.4, delay: 99, dur: 0.8, tick: 9, dmg: 0, aux: 4 });
  },
  // 雜訊鳥群：繞著目標盤旋，冷卻到了就俯衝一下（每隻的冷卻錯開，看起來像輪流）
  r6bird(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 2) { e.x += ai.vx * dt; e.y += ai.vy * dt; e.face = ai.vx > 0 ? 1 : -1; ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) { e.st = 2; ai.w = 0.5; const a = Math.atan2(p.y - e.y, p.x - e.x); ai.vx = Math.cos(a) * 470; ai.vy = Math.sin(a) * 470; } return; }
    ai.o = (ai.o === undefined ? W.rng.range(0, TAU) : ai.o) + dt * 1.5;
    seek(W, e, dt, sp, p.x + Math.cos(ai.o) * 190, p.y + Math.sin(ai.o) * 150);
    ai.cd = (ai.cd === undefined ? W.rng.range(1.5, 5) : ai.cd) - dt;
    if (ai.cd <= 0 && Math.hypot(p.x - e.x, p.y - e.y) < 330) { ai.cd = W.rng.range(3.5, 5.5); e.st = 1; ai.w = 0.35; }
  },
  // 風箏鬼：被風吹著亂飄（大致朝目標），線纏到會緩速（touchHit: kite）
  r6kite(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const p = e.tgt, w = e.t * 1.7 + e.id;
    seek(W, e, dt, sp, p.x + Math.sin(w) * 140 + Math.sin(w * 2.3) * 60, p.y + Math.cos(w * 1.3) * 110);
    if (W.wind && W.wind.st === 2) { e.x += W.wind.vx * 0.8 * dt; e.y += W.wind.vy * 0.8 * dt; }
  },
  // 迴音蝙蝠：平常半透明（renderer：def.ghost）；發出聲波時現形，周圍一圈受傷
  r6bat(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    AI.swarm(W, e, dt, sp);
    ai.cd = (ai.cd === undefined ? W.rng.range(1.5, 4) : ai.cd) - dt;
    if (ai.cd > 0 || Math.hypot(p.x - e.x, p.y - e.y) > 230) return;
    ai.cd = W.rng.range(4, 5.5); e.st = 1; ai.w = 1.0;
    W.addZone({ kind: 'bx6_ring', team: 1, x: e.x, y: e.y, r: 140, w: 0, delay: 0.55, dur: 0.85, tick: 9, dmg: e.dmg * 1.2, once: true, pHit: 'wind', aux: 4, follow: e });
  },
  // 紙飛機群：選一個方向（大致朝目標）直線飛一段，再重新瞄準
  r6plane(W, e, dt, sp) {
    const ai = e.ai, p = e.tgt;
    ai.w = (ai.w || 0) - dt;
    if (ai.w <= 0) { ai.w = W.rng.range(1.8, 2.6); const a = p ? Math.atan2(p.y - e.y, p.x - e.x) + W.rng.range(-0.15, 0.15) : W.rng.range(0, TAU); ai.vx = Math.cos(a) * sp * 1.7; ai.vy = Math.sin(a) * sp * 1.7; }
    e.x = Math.max(40, Math.min(W.L.pxW - 40, e.x + ai.vx * dt)); e.y = Math.max(40, Math.min(W.L.pxH - 40, e.y + ai.vy * dt)); e.face = ai.vx > 0 ? 1 : -1;
  },
  // 小旋風：慢慢靠近，把附近的玩家往中心捲
  r6twist(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    seek(W, e, dt, sp, e.tgt.x, e.tgt.y);
    e.ai.pk = (e.ai.pk || 0) - dt; if (e.ai.pk > 0) return; e.ai.pk = 0.1;
    for (const q of W.alive()) { const dx = e.x - q.x, dy = e.y - q.y, d = Math.hypot(dx, dy) || 1; if (d < 170 && d > e.r + 8) W.playerDebuff(q, 'pull', dx / d * 75, dy / d * 75); }
  },
  // 指揮台主任（精英）：保持距離；輪流「廣播」（周圍的怪攻擊力 +30%，6 秒）和放出聲波環
  r6director(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    strafe(W, e, dt, sp, p, 220, 360);
    ai.cd = (ai.cd === undefined ? 2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 3.8; ai.n = (ai.n || 0) + 1; e.st = 1; ai.w = 0.7;
    if (ai.n % 2) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '現在插播一則消息！', 1); broadcast(W, e, 340, 6, 1.3); }
    else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '請市民保持安靜。', 1); sonicRing(W, e.x, e.y, 460, 250, e.dmg * 0.9, {}); }
  },
  // 聲波砲手（精英）：保持距離；蓄力 1.1 秒後射出貫穿整條直線的聲波砲
  r6cannon(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    strafe(W, e, dt, sp, p, 260, 420);
    ai.cd = (ai.cd === undefined ? 2.5 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 3.8; e.st = 1; ai.w = 1.5;
    W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '音量全開！', 1);
    sonicBeam(W, e.x, e.y - e.r * 0.5, Math.atan2(p.y - e.y, p.x - e.x), 1200, 64, 1.1, e.dmg * 1.3);
  },
  // 颶風引擎（精英）：周圍持續強風把玩家推開；每隔一陣子朝目標吐出一排紙飛機
  r6engine(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (!ai.wz) ai.wz = W.addZone({ kind: 'bx6_fan', team: 0, x: e.x, y: e.y, r: 300, dur: 1e6, aux: 4, upd(W2, z) { if (e.dead) { z.dead = true; return; } z.x = e.x; z.y = e.y; } });
    seek(W, e, dt, sp, p.x, p.y);
    ai.pk = (ai.pk || 0) - dt;
    if (ai.pk <= 0) { ai.pk = 0.1; for (const q of W.alive()) { const dx = q.x - e.x, dy = q.y - e.y, d = Math.hypot(dx, dy) || 1; if (d < 300) W.playerDebuff(q, 'pull', dx / d * 110, dy / d * 110); } }
    ai.cd = (ai.cd === undefined ? 2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 4.2;
    W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '紙飛機發射！', 1);
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    for (let i = 0; i < 5; i++) {
      if (W.enemies.length >= 280) break;
      const b = a + (i - 2) * 0.22, x = e.x + Math.cos(b) * (e.r + 16), y = e.y + Math.sin(b) * (e.r + 16);
      const o = spawnEnemy(W, 'r6plane', x, y, { zone: e.zone, noDrop: true }); o.spawnT = 0; o.ai.w = 2.2; o.ai.vx = Math.cos(b) * 300; o.ai.vy = Math.sin(b) * 300;
    }
  },
  // ── 首領：插播（天線森林）──
  //   每 18 秒（半血後 13 秒）切換頻道：新聞台（跑馬燈字幕彈幕）、氣象台（龍捲風、陣風加落雷）、購物台（丟商品、限時搶購叫小怪）。換台時畫面出現雜訊
  boss_r6tv(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.5;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    runQ(ai, dt);
    if (ai.ch === undefined) { ai.ch = 0; ai.chT = 16; }
    if (p2 && !ai.p2) { ai.p2 = 1; ai.chT = 0.1; W.emit('bn', '訊號干擾', 'SIGNAL LOST', 3); W.emit('sh', 12); ringShot(W, e, 'b6_txt', 18, 220, e.dmg * 0.4, 0, 'wind'); }
    ai.chT -= dt;
    if (ai.chT <= 0) {                                    // 切換頻道
      ai.ch = (ai.ch + 1) % 3; ai.chT = p2 ? 13 : 18; ai.hold = 1.1; ai.cd = Math.max(ai.cd || 0, 1.4);
      const nm = [['新聞台', 'CH.1 NEWS'], ['氣象台', 'CH.2 WEATHER'], ['購物台', 'CH.3 SHOPPING']][ai.ch];
      W.emit('bn', nm[0], nm[1], 3); W.emit('sh', 6);
      fxZone(W, 'bx6_static', e.x, e.y - e.r, 260, 1.0, { aux: 4 });
      for (const q of W.alive()) fxZone(W, 'bx6_static', q.x, q.y - 30, 150, 0.7, { aux: 4 });
    }
    if (dashStep(W, e, dt, 1050, () => { W.emit('sh', 7); bwarn(W, e.x, e.y, 170, 0.01, e.dmg * 1.1, 4, 7); ringShot(W, e, 'b6_txt', p2 ? 14 : 10, 220, e.dmg * 0.4, ai.n * 0.2, 'wind'); })) return;
    if (ai.hold > 0) { ai.hold -= dt; return; }
    if (d > 340) seek(W, e, dt, sp, p.x, p.y); else if (d < 170) moveBody(W.L, e, (e.x - p.x) / d * sp * 0.5 * dt, (e.y - p.y) / d * sp * 0.5 * dt, e.r * 0.6);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.8 : 3.3; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 3;
    if (m === 0) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '廣告時間！', 3); startDash(W, e, 0.75); return; }
    if (ai.ch === 0) {                                    // 新聞台
      if (m === 1) {                                     // 跑馬燈：一排一排的字幕從畫面兩側滑過來，排與排之間可以鑽
        W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '最新消息——', 3);
        for (let k = 0; k < (p2 ? 3 : 2); k++) ai.q.push({ t: k ? 1.1 : 0.2, fn: () => { for (const q of W.alive()) ticker(W, e, q, k, e.dmg * 0.55); } });
      } else {                                            // 頭條：扇形的字幕彈
        W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '頭條新聞！', 3);
        for (let k = 0; k < (p2 ? 4 : 3); k++) ai.q.push({ t: k ? 0.35 : 0.1, fn: () => { const a = Math.atan2(p.y - e.y, p.x - e.x); for (let i = -3; i <= 3; i++) shootAt(W, e, 'b6_txt', a + i * 0.17 + (k % 2) * 0.085, 280, e.dmg * 0.42, { r: 12, life: 3.5, pHit: 'wind' }); } });
      }
    } else if (ai.ch === 1) {                             // 氣象台
      if (m === 1) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '強烈颱風來襲！', 3); for (let i = 0; i < (p2 ? 3 : 2); i++) { const a = W.rng.range(0, TAU); tornado(W, p.x + Math.cos(a) * 320, p.y + Math.sin(a) * 320, 8, e.dmg * 0.5, 1); } }
      else {
        W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '午後雷陣雨。', 3);
        if (!W.wind) W.startGust(Math.atan2(p.y - e.y, p.x - e.x) + W.rng.range(-0.8, 0.8), 1.4, 3.5, 1.3);
        for (let k = 0; k < (p2 ? 4 : 3); k++) ai.q.push({ t: k ? 0.5 : 0.2, fn: () => { for (const q of W.alive()) bolt(W, q.x + W.rng.range(-60, 60), q.y + W.rng.range(-60, 60), 80, 1.0, e.dmg * 1.1); } });
      }
    } else {                                              // 購物台
      if (m === 1) {
        W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '現在下單，馬上送到！', 3);
        for (let k = 0; k < (p2 ? 4 : 3); k++) ai.q.push({ t: k ? 0.4 : 0, fn: () => { for (const q of W.alive()) boxDrop(W, q.x + W.rng.range(-150, 150), q.y + W.rng.range(-150, 150), 80, 1.0, e.dmg * 1.15); boxDrop(W, e.x + W.rng.range(-420, 420), e.y + W.rng.range(-320, 320), 80, 1.0, e.dmg * 1.15); } });
      } else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '限時搶購，數量有限！', 3); for (let i = 0; i < 5; i++) summon(W, e, 'r6plane', i * 1.25, 120); summon(W, e, p2 ? 'r6cable' : 'r6horn', ai.n, 220); summon(W, e, 'r6horn', ai.n + 3, 220); }
    }
  },
  // ── 首領：主播（廣播電台）──
  //   聲波環（一圈一圈往外擴，留一個缺口）、甩麥克風線（被纏到會被拉過去，接著重踩）、唱段「音量漸強」（全場傷害一秒比一秒痛，打夠傷害才會被打斷）
  boss_r6anchor(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.5;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    runQ(ai, dt);
    if (p2 && !ai.p2) { ai.p2 = 1; ai.cd = 1.6; W.emit('bn', '安可', 'ENCORE', 3); W.emit('sh', 10); for (let k = 0; k < 3; k++) ai.q.push({ t: k ? 0.5 : 0, fn: () => sonicRing(W, e.x, e.y, 900, 300, e.dmg * 0.8, { gap: W.rng.range(0, TAU) }) }); }
    if (ai.hook > 0) {                                    // 被麥克風線纏到的人往她身邊拉
      ai.hook -= dt;
      for (const q of ai.hooked) { if (q.down || q.gone) continue; const dx = e.x - q.x, dy = e.y - q.y, dd = Math.hypot(dx, dy) || 1; if (dd > e.r + 50) W.playerDebuff(q, 'pull', dx / dd * 560, dy / dd * 560); }
      if (ai.hook <= 0) bwarn(W, e.x, e.y, 200, 0.7, e.dmg * 1.4, 4, 9);
      return;
    }
    if (ai.song > 0) {                                    // 唱段：站著不動，一秒比一秒大聲
      ai.song -= dt; ai.sv += dt;
      if (ai.songHp - e.hp >= e.maxHp * 0.01) {           // 打斷：唱段中受到 1% 最大生命的傷害
        ai.song = 0; e.stunT = 2.5; W.emit('bn', '打斷了！', 'INTERRUPTED', 0); W.emit('sh', 8); if (ai.sz) ai.sz.dead = true; ai.cd = 3; return;
      }
      ai.stk = (ai.stk || 0) - dt;
      if (ai.stk <= 0) { ai.stk = 1; const k = Math.floor(ai.sv); if (ai.sz) ai.sz.aux = 4 + Math.min(7, k) * 8; for (const q of W.alive()) { W.damagePlayer(q, e.dmg * 0.1 * (1 + 0.35 * k)); W.playerDebuff(q, 'wind'); } W.emit('sh', 2 + k); }
      if (ai.song <= 0) { if (ai.sz) ai.sz.dead = true; W.emit('bn', '高音！', 'FORTISSIMO', 3); W.emit('sh', 14); sonicRing(W, e.x, e.y, 1100, 420, e.dmg * 1.5, {}); ai.cd = 2.6; }
      return;
    }
    if (dashStep(W, e, dt, 1000, () => { W.emit('sh', 6); sonicRing(W, e.x, e.y, 360, 300, e.dmg * 0.9, {}); })) return;
    if (ai.hold > 0) { ai.hold -= dt; return; }
    if (d > 330) seek(W, e, dt, sp, p.x, p.y); else if (d < 190) moveBody(W.L, e, (e.x - p.x) / d * sp * 0.55 * dt, (e.y - p.y) / d * sp * 0.55 * dt, e.r * 0.6);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.8 : 3.3; ai.n = (ai.n || 0) + 1;
    const m = ai.n % (p2 ? 4 : 5);
    if (m === 1) {                                        // 聲波環：三圈，每圈的缺口方向不同
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '啦——', 3); ai.hold = 0.8;
      for (let k = 0; k < (p2 ? 4 : 3); k++) ai.q.push({ t: k ? 0.6 : 0.1, fn: () => sonicRing(W, e.x, e.y, 900, 280, e.dmg * 0.9, { gap: W.rng.range(0, TAU) }) });
    } else if (m === 2) {                                 // 甩麥克風線：沿一條線預警，線上的人會被拉過去
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '過來聽清楚。', 3); ai.hold = 1.0;
      for (const q of (p2 ? W.alive() : [p])) {
        const a = Math.atan2(q.y - e.y, q.x - e.x), x0 = e.x, y0 = e.y;
        W.addZone({ kind: 'bx6_cord', team: 1, x: x0, y: y0, a, len: 620, w: 44, delay: 0.85, dur: 1.2, tick: 9, dmg: 0, aux: 4,
          upd(W2, z) {
            if (z.started || z.t < z.delay) return; z.started = true;
            const ca = Math.cos(a), sa = Math.sin(a), got = [];
            for (const o of W2.alive()) { const dx = o.x - x0, dy = o.y - y0, t = dx * ca + dy * sa; if (t > 0 && t < 640 && Math.abs(-dx * sa + dy * ca) < 36) got.push(o); }
            if (got.length) { for (const o of got) { W2.damagePlayer(o, e.dmg * 0.6); W2.emit('t', o.x | 0, (o.y - 60) | 0, '被麥克風線纏住！', 3); } ai.hooked = got; ai.hook = 0.45; }
          } });
      }
    } else if (m === 3) {
      if (ai.n % 2) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '前排的觀眾，起立！', 3); startDash(W, e, 0.7); }
      else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '和聲，進來。', 3); for (let i = 0; i < 3; i++) summon(W, e, 'r6bat', i * 2.1 + ai.n, 180); summon(W, e, p2 ? 'r6cannon' : 'r6horn', ai.n, 240); summon(W, e, 'r6horn', ai.n + 2.5, 240); }
    } else if (p2 ? m === 0 : m === 4) {                 // 唱段（第一階段每 5 招一次，半血後每 4 招一次）
      W.emit('bn', '音量漸強', 'CRESCENDO', 3); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '打斷她的唱段！', 0);
      ai.song = 7; ai.sv = 0; ai.stk = 1; ai.songHp = e.hp;
      ai.sz = W.addZone({ kind: 'bx6_song', team: 0, x: e.x, y: e.y, r: 200, dur: 7.2, aux: 4, follow: e, upd() {} });
    } else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '頻率對準。', 3); for (const q of W.alive()) sonicBeam(W, e.x, e.y - e.r * 0.5, Math.atan2(q.y - e.y, q.x - e.x), 1100, 70, 1.0, e.dmg * 1.2); }
  },
  // ── 首領：氣象官（風暴尖塔，三階段）──
  //   改變全場風向（陣風）、召喚龍捲風、雷雲落雷、風向儀橫掃（大扇形把人吹飛）
  //   第二階段（60%）：風一直吹、招式加量、叫颶風引擎；第三階段（30%）：尖塔斷裂，戰場變成在風中飄的碎片平台，站在平台外會一直受傷
  boss_r6weather(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, ph = hpP < 0.3 ? 3 : hpP < 0.6 ? 2 : 1;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1, pa = Math.atan2(p.y - e.y, p.x - e.x);
    runQ(ai, dt);
    if (ph !== (ai.ph || 1)) {
      ai.ph = ph; ai.cd = 2.6; W.emit('sh', 14);
      if (ph === 2) { W.emit('bn', '暴風警報', 'STORM WARNING', 3); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '今天的風向，由我決定。', 3); if (!W.wind) W.startGust(pa + Math.PI, 1.5, 6, 1.4); summon(W, e, 'r6engine', ai.n | 0, 260); }
      else { W.emit('bn', '尖塔斷裂', 'THE SPIRE BREAKS', 3); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '那就一起掉下去吧。', 3); ai.hold = 2.5; shatter(W, e); }
    }
    if (ph >= 2) { ai.gt = (ai.gt || 0) - dt; if (ai.gt <= 0 && !W.wind) { ai.gt = ph === 3 ? 4 : 2.5; W.startGust(W.rng.int(0, 7) * Math.PI / 4, 1.5, ph === 3 ? 4 : 5.5, ph === 3 ? 1.1 : 1.4); } }
    if (dashStep(W, e, dt, 1100, () => { W.emit('sh', 8); bwarn(W, e.x, e.y, 180, 0.01, e.dmg * 1.1, 4, 8); if (ai.chain > 0) { ai.chain--; startDash(W, e, 0.45); } })) return;
    if (ai.hold > 0) { ai.hold -= dt; return; }
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    if (d > 330) seek(W, e, dt, sp * (ph === 3 ? 1.2 : 1), p.x, p.y); else if (d < 180) moveBody(W.L, e, (e.x - p.x) / d * sp * 0.5 * dt, (e.y - p.y) / d * sp * 0.5 * dt, e.r * 0.6);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = ph === 3 ? 2.7 : ph === 2 ? 3.0 : 3.4; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 5;
    if (m === 1) {                                        // 雷雲落雷
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '降雨機率：百分之百。', 3);
      for (let k = 0; k < 2 + ph; k++) ai.q.push({ t: k ? 0.45 : 0.1, fn: () => { for (const q of W.alive()) bolt(W, q.x + W.rng.range(-70, 70), q.y + W.rng.range(-70, 70), 85, 1.0, e.dmg * 1.15); if (ph >= 2) bolt(W, e.x + W.rng.range(-420, 420), e.y + W.rng.range(-320, 320), 85, 1.0, e.dmg * 1.15); } });
    } else if (m === 2) {                                 // 龍捲風
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '颱風眼，就在這裡。', 3);
      for (let i = 0; i < ph + 1; i++) { const a = pa + Math.PI + (i - ph / 2) * 0.9; tornado(W, e.x + Math.cos(a) * 140, e.y + Math.sin(a) * 140, 9, e.dmg * 0.5, 1); }
    } else if (m === 3) {                                 // 風向儀橫掃：前方大扇形，把人吹飛
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '風向：朝外。', 3); e.st = 1; ai.w = 1.3;
      sonicCone(W, e.x, e.y, pa, 400, 1.7, 0.95, e.dmg * 1.3, 760, 'bx6_sweep');
      if (ph >= 2) ai.q.push({ t: 0.9, fn: () => sonicCone(W, e.x, e.y, pa + Math.PI, 400, 1.7, 0.95, e.dmg * 1.3, 760, 'bx6_sweep') });
    } else if (m === 4) {
      if (ph === 1 && !W.wind) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '風向轉變。', 3); W.startGust(pa + W.rng.range(-1.2, 1.2), 1.5, 5, 1.4); for (let k = 0; k < 3; k++) ai.q.push({ t: 1.4 + k * 0.6, fn: () => ringShot(W, e, 'b6_wave', 12, 220, e.dmg * 0.4, k * 0.26, 'wind') }); }
      else { ai.chain = ph === 3 ? 2 : 1; startDash(W, e, 0.7); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '順風而行。', 3); }
    } else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '把天空清乾淨。', 3); for (let i = 0; i < 4; i++) summon(W, e, 'r6kite', i * 1.5, 160); summon(W, e, ph >= 2 ? 'r6cannon' : 'r6balloon', ai.n, 240); if (ph === 1) summon(W, e, 'r6balloon', ai.n + 2, 240); }
  },
  // ───── 區域七：地底根系（土屬性：所有攻擊都會疊「碎甲」，見 world.damagePlayer）─────
  // 鑽地機：靠近後鑽進地下，在玩家腳邊預警，接著破土而出
  r7drill(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    const d = seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? W.rng.range(2, 4) : ai.cd) - dt;
    if (ai.cd > 0 || d > 420 || d < 90) return;
    ai.cd = W.rng.range(6, 8);
    // 鑽地：預警圈畫在你腳下，自己從圈的外緣鑽出來（不會直接貼在你身上）
    const a = W.rng.range(0, TAU), x = p.x + Math.cos(a) * 72, y = p.y + Math.sin(a) * 72, zx = p.x, zy = p.y;
    if (solidAt(W.L, x, y)) return;
    fxZone(W, 'bx7_dust', e.x, e.y, 50, 0.6, { aux: 7 });
    e.x = x; e.y = y; e.spawnT = 1.0; W.emit('sp', x | 0, y | 0, e.r | 0);
    W.addZone({ kind: 'bx7_drill', team: 1, x: zx, y: zy, r: 62, delay: 0.95, dur: 1.3, tick: 9, dmg: e.dmg * 1.4, once: true, aux: 7, onStart: (W2) => fxZone(W2, 'bx7_dust', zx, zy, 80, 0.6, { aux: 7 }) });
  },
  // 線路維修蛛：保持一點距離繞著你；每隔一陣子在腳下拉出一張線網（踩到緩速）
  r7spider(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    strafe(W, e, dt, sp, p, 90, 200);
    ai.cd = (ai.cd === undefined ? W.rng.range(1, 3) : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = W.rng.range(6, 8);
    webZone(W, e.x, e.y, 78, 5);
  },
  // 礦車兵：對準後沿直線衝過去，一直衝到撞牆（最多 2.4 秒）；撞到人會把人撞開
  r7cart(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 2) {
      const hit = moveBody(W.L, e, ai.vx * dt, ai.vy * dt, e.r * 0.6); ai.w -= dt;
      for (const q of W.alive()) if (!(q.cartT > W.time) && Math.hypot(q.x - e.x, q.y - e.y) < e.r + 22) { q.cartT = W.time + 0.6; W.damagePlayer(q, e.dmg * 1.3, e); W.playerDebuff(q, 'shove', ai.vx * 1.1, ai.vy * 1.1); }
      if (ai.w <= 0 || hit) { e.st = 3; ai.w = 1.0; if (hit) { W.emit('sh', 3); fxZone(W, 'bx7_dust', e.x, e.y, 70, 0.6, { aux: 7 }); } }
      return;
    }
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) { e.st = 2; ai.w = 2.4; } return; }
    if (e.st === 3) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    const d = seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? W.rng.range(1, 3) : ai.cd) - dt;
    if (ai.cd > 0 || d > 520) return;
    ai.cd = W.rng.range(3.5, 4.5); e.st = 1; ai.w = 0.8;
    const a = Math.atan2(p.y - e.y, p.x - e.x); ai.vx = Math.cos(a) * 430; ai.vy = Math.sin(a) * 430; e.face = ai.vx > 0 ? 1 : -1;
    W.addZone({ kind: 'bx_dash', team: 1, x: e.x, y: e.y, a, len: 900, w: e.r * 2.4, delay: 99, dur: 0.85, tick: 9, dmg: 0, aux: 7 });
  },
  // 岩甲推土機：正面很硬（def.front）；慢慢往你推，把擋在前面的小怪一起推過來
  r7dozer(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const p = e.tgt;
    seek(W, e, dt, sp, p.x, p.y);
    e.ai.pk = (e.ai.pk || 0) - dt; if (e.ai.pk > 0) return; e.ai.pk = 0.1;
    const a = Math.atan2(p.y - e.y, p.x - e.x), ca = Math.cos(a), sa = Math.sin(a), v = sp * 1.3 * 0.1;
    W.hash.query(e.x + ca * 60, e.y + sa * 60, 80, (o) => { if (o === e || o.dead || o.def.boss || o.def.structure || o.def.fly) return; const dx = o.x - e.x, dy = o.y - e.y; if (dx * ca + dy * sa > 0) moveBody(W.L, o, ca * v, sa * v, o.r * 0.6); });
  },
  // 探照燈蟲：保持距離；用燈掃過去，照到的人被標記，附近的怪全部衝過去
  r7lamp(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    strafe(W, e, dt, sp, p, 200, 320);
    ai.cd = (ai.cd === undefined ? W.rng.range(1.5, 3.5) : ai.cd) - dt;
    if (ai.cd > 0 || Math.hypot(p.x - e.x, p.y - e.y) > 380) return;
    ai.cd = W.rng.range(5, 6.5); e.st = 1; ai.w = 1.4;
    lampCone(W, e, Math.atan2(p.y - e.y, p.x - e.x), 360, 0.75, 0.85, 0);
  },
  // 根鬚怪：平常潛在地裡（半透明，def.ghost）慢慢靠近；貼近後從腳下伸出來絆住你，冒出地面一陣子再鑽回去
  r7root(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) { e.st = 2; ai.w = 2.6; } return; }
    if (e.st === 2) { seek(W, e, dt, sp * 0.6, p.x, p.y); ai.w -= dt; if (ai.w <= 0) { e.st = 0; ai.cd = 2.5; } return; }
    const d = seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd || 0) - dt;
    if (ai.cd > 0 || d > 70) return;
    e.st = 1; ai.w = 0.55;
    spikes(W, p.x, p.y, 70, 0.5, e.dmg * 1.2, 0.5, 1);
  },
  // 化石狗：跑得很快，靠近時撲過去（被打散後會重組一次：def.reform）
  r7fossil(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (dashStep(W, e, dt, 640)) return;
    const d = seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? W.rng.range(1, 3) : ai.cd) - dt;
    if (ai.cd <= 0 && d < 240 && d > 80) { ai.cd = W.rng.range(3, 4); startDash(W, e, 0.45, 260); }
  },
  // 鼴鼠群：成群追；每隔一陣子鑽進地洞，從你身邊另一個洞冒出來
  r7mole(W, e, dt, sp) {
    AI.swarm(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (!p) return;
    ai.cd = (ai.cd === undefined ? W.rng.range(3, 8) : ai.cd) - dt;
    if (ai.cd > 0 || Math.hypot(p.x - e.x, p.y - e.y) < 220) return;
    ai.cd = W.rng.range(6, 9);
    for (let k = 0; k < 6; k++) {
      const a = W.rng.range(0, TAU), r = W.rng.range(110, 190), x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
      if (solidAt(W.L, x, y)) continue;
      fxZone(W, 'bx7_hole', e.x, e.y, 26, 1.2, {}); e.x = x; e.y = y; e.spawnT = 0.6; fxZone(W, 'bx7_hole', x, y, 26, 1.6, {}); W.emit('sp', x | 0, y | 0, e.r | 0);
      break;
    }
  },
  // 地脈祭司（精英）：保持距離；輪流替周圍的怪加上石甲（受到的傷害 −50%，6 秒），和在你腳下冒出一圈根刺
  r7priest(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    strafe(W, e, dt, sp, p, 190, 310);
    ai.cd = (ai.cd === undefined ? 2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 4; ai.n = (ai.n || 0) + 1; e.st = 1; ai.w = 0.8;
    if (ai.n % 2) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '大地，守護他們。', 1); stoneSkin(W, e, 340, 4); }
    else {
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '根，抓住他。', 1);
      for (const q of W.alive()) { spikes(W, q.x, q.y, 80, 0.9, e.dmg * 1.1, 0.5); for (let i = 0; i < 4; i++) spikes(W, q.x + Math.cos(i * TAU / 4 + ai.n) * 150, q.y + Math.sin(i * TAU / 4 + ai.n) * 150, 70, 1.1, e.dmg * 1.0, 0.5); }
    }
  },
  // 岩石投手（精英）：保持距離；輪流丟巨石（落點有預警，一次三顆）和滾出一顆大石頭（直線滾過去）
  r7thrower(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    strafe(W, e, dt, sp, p, 220, 340);
    ai.cd = (ai.cd === undefined ? 2.2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 3.6; ai.n = (ai.n || 0) + 1; e.st = 1; ai.w = 1.0;
    if (ai.n % 3) {
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '接好了！', 1);
      rockDrop(W, p.x, p.y, 105, 1.1, e.dmg * 1.4);
      for (let i = 0; i < 2; i++) { const a = W.rng.range(0, TAU); rockDrop(W, p.x + Math.cos(a) * 170, p.y + Math.sin(a) * 170, 90, 1.3, e.dmg * 1.2); }
    } else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '滾石！', 1); rollRock(W, e.x, e.y, Math.atan2(p.y - e.y, p.x - e.x), 1000, 48, 0.9, e.dmg * 1.4); }
  },
  // 鑽頭母巢（精英）：慢慢爬；每隔一陣子鑽出兩台鑽地機，另一個冷卻在周圍冒出一圈地刺
  r7nest(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? 1.5 : ai.cd) - dt;
    ai.cd2 = (ai.cd2 === undefined ? 3.5 : ai.cd2) - dt;
    if (ai.cd <= 0) { ai.cd = 5.5; W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '鑽頭出巢！', 1); for (let i = 0; i < 2; i++) summon(W, e, 'r7drill', W.rng.range(0, TAU), e.r + 30); }
    if (ai.cd2 <= 0) { ai.cd2 = 4.5; const o = W.rng.range(0, TAU); for (let i = 0; i < 6; i++) spikes(W, e.x + Math.cos(o + i * TAU / 6) * 170, e.y + Math.sin(o + i * TAU / 6) * 170, 72, 0.9, e.dmg * 1.1, 0.4); }
  },
  // 車廂：跟著車頭的軌跡走（連成一串）；車頭喊「車廂分離」時各自追人；分離結束再回到車頭後面
  r7car(W, e, dt, sp) {
    const h = e.ai.head;
    if (!h || h.dead) { if (e.tgt) seek(W, e, dt, sp, e.tgt.x, e.tgt.y); return; }
    const tr = h.ai.tr, idx = Math.min(tr.length - 1, (e.ai.k + 1) * 9);
    if (h.ai.split > 0 && e.tgt) {
      const ai = e.ai;
      if (dashStep(W, e, dt, 760)) return;
      const d = seek(W, e, dt, sp * 1.15, e.tgt.x, e.tgt.y);
      ai.cd = (ai.cd === undefined ? W.rng.range(1, 2.5) : ai.cd) - dt;
      if (ai.cd <= 0 && d < 420) { ai.cd = W.rng.range(2.6, 3.4); startDash(W, e, 0.6, 400); }
      return;
    }
    e.st = 0;
    if (idx < 0 || !tr[idx]) return;
    const q = tr[idx], dx = q.x - e.x, dy = q.y - e.y, dd = Math.hypot(dx, dy) || 1, v = Math.min(dd, (dd > 120 ? 620 : 1400) * dt);
    e.x += dx / dd * v; e.y += dy / dd * v; if (Math.abs(dx) > 2) e.face = dx > 0 ? 1 : -1;
  },
  r7feed(W, e) { e.face = 1; },
  // ── 首領：末班車（廢棄地鐵）──
  //   車頭後面拖著 5 節車廂（像蜈蚣一樣沿著車頭的軌跡走）。隧道衝撞、車燈照射、車廂分離各自追人、「列車進站」（鐵軌上跑過一列幽靈列車）
  //   打掉一節車廂，車頭受到 4% 最大生命的傷害並暈眩。半血後「不停站」：變快、衝撞連發、補回兩節車廂
  boss_r7train(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.5;
    if (!ai.tr) {
      ai.tr = []; for (let i = 0; i < 60; i++) ai.tr.push({ x: e.x - e.face * i * 8, y: e.y });
      ai.cars = []; for (let k = 0; k < 5; k++) trainCar(W, e, k);
    }
    { const last = ai.tr[0]; if (Math.hypot(e.x - last.x, e.y - last.y) >= 8) { ai.tr.unshift({ x: e.x, y: e.y }); if (ai.tr.length > 70) ai.tr.pop(); } }
    if (ai.split > 0) { ai.split -= dt; if (ai.split <= 0) W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '車廂，歸位。', 3); }
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    runQ(ai, dt);
    if (p2 && !ai.p2) {
      ai.p2 = 1; ai.cd = 1.5; W.emit('bn', '本列車不停站', 'NON-STOP', 3); W.emit('sh', 12);
      const alive = ai.cars.filter((c) => !c.dead).length; for (let k = 0; k < Math.min(2, 5 - alive); k++) trainCar(W, e, alive + k);
    }
    if (dashStep(W, e, dt, p2 ? 1250 : 1100, () => {
      W.emit('sh', 9); bwarn(W, e.x, e.y, 180, 0.01, e.dmg * 1.1, 7, 9);
      for (let i = 0; i < 10; i++) shootAt(W, e, 'b7_rock', i * TAU / 10 + ai.n * 0.3, 230, e.dmg * 0.4, { r: 11 });
      if (ai.chain > 0) { ai.chain--; ai.q.push({ t: 0.25, fn: () => startDash(W, e, 0.55, 900) }); }
    })) return;
    if (ai.hold > 0) { ai.hold -= dt; return; }
    if (d > 320) seek(W, e, dt, sp * (p2 ? 1.2 : 1), p.x, p.y); else if (d < 180) moveBody(W.L, e, (e.x - p.x) / d * sp * 0.6 * dt, (e.y - p.y) / d * sp * 0.6 * dt, e.r * 0.6);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.7 : 3.2; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 5;
    if (m === 1) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '列車即將通過，請勿靠近月台邊緣。', 3); ai.chain = p2 ? 2 : 1; startDash(W, e, 0.9, 900); }
    else if (m === 2) {                                  // 車燈照射：一道很寬的光，照到的人受傷並被標記；半血後左右掃兩次
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '遠光燈。', 3); ai.hold = 1.4;
      const a = Math.atan2(p.y - e.y, p.x - e.x);
      lampCone(W, e, a, 560, 0.7, 1.0, e.dmg * 1.3);
      if (p2) ai.q.push({ t: 1.1, fn: () => lampCone(W, e, a + (W.rng.next() < 0.5 ? 0.55 : -0.55), 560, 0.7, 0.9, e.dmg * 1.3) });
    } else if (m === 3) {                                // 車廂分離
      const n = ai.cars.filter((c) => !c.dead).length;
      if (n) { W.emit('bn', '車廂分離', 'DECOUPLE', 3); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '各位乘客，請分頭下車。', 3); ai.split = p2 ? 9 : 7; ai.hold = 0.8; }
      else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '加開班次。', 3); for (let k = 0; k < 2; k++) trainCar(W, e, k); }
    } else if (m === 4) {                                // 列車進站：幾條鐵軌上預警，接著一列幽靈列車呼嘯而過
      W.emit('bn', '列車進站', 'TRAIN APPROACHING', 3);
      const a = W.rng.next() < 0.5 ? 0 : Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), n = p2 ? 3 : 2;
      for (const q of W.alive()) for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2) * 200 + W.rng.range(-30, 30), cx = q.x - sa * off, cy = q.y + ca * off;
        W.addZone({ kind: 'bx7_rail', team: 1, x: cx - ca * 900, y: cy - sa * 900, a, len: 1800, w: 96, delay: 1.3 + i * 0.25, dur: 1.3 + i * 0.25 + 0.7, tick: 9, dmg: e.dmg * 1.3, once: true, aux: 7, onStart: (W2) => W2.emit('sh', 6) });
      }
    } else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '末班車的乘客，請上車。', 3); for (let i = 0; i < 4; i++) summon(W, e, 'r7mole', i * 1.6, 160); summon(W, e, 'r7cart', ai.n, 240); if (p2) summon(W, e, 'r7cart', ai.n + 3, 240); }
  },
  // ── 首領：館長（舊城遺跡）──
  //   推倒書架（長條，倒下的方向有預警）、石碑從天而降、書頁群（旋轉的書頁彈幕）、「閱覽室請保持安靜」（腳下大範圍重擊，要離開）
  //   半血後「古老的紀錄」：石碑會一直落下、書架一次倒更多
  boss_r7curator(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.5;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    runQ(ai, dt);
    if (p2 && !ai.p2) { ai.p2 = 1; ai.cd = 1.8; W.emit('bn', '古老的紀錄', 'THE OLD RECORDS', 3); W.emit('sh', 10); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '你們想知道系統出現以前的事？', 3); }
    if (p2) { ai.rt = (ai.rt || 0) - dt; if (ai.rt <= 0) { ai.rt = 7; for (const q of W.alive()) tablet(W, q.x + W.rng.range(-200, 200), q.y + W.rng.range(-200, 200), 85, 1.3, e.dmg * 1.0); } }
    if (dashStep(W, e, dt, 900, () => { W.emit('sh', 8); bwarn(W, e.x, e.y, 190, 0.01, e.dmg * 1.1, 7, 8); })) return;
    if (ai.hold > 0) { ai.hold -= dt; return; }
    if (d > 300) seek(W, e, dt, sp, p.x, p.y); else if (d < 100) moveBody(W.L, e, (e.x - p.x) / d * sp * 0.35 * dt, (e.y - p.y) / d * sp * 0.35 * dt, e.r * 0.6);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.8 : 3.3; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 5;
    if (m === 1) {                                        // 推倒書架：在目標四周立起幾座書架，各自朝一個方向倒下
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '書架，該整理了。', 3); ai.hold = 0.8;
      for (const q of W.alive()) { const n = p2 ? 4 : 3, o = W.rng.range(0, TAU); for (let i = 0; i < n; i++) { const b = o + i * TAU / n, x = q.x + Math.cos(b) * 200, y = q.y + Math.sin(b) * 200; shelf(W, x, y, b + Math.PI + W.rng.range(-0.3, 0.3), 380, 110, 1.15 + i * 0.12, e.dmg * 1.3); } }
    } else if (m === 2) {                                 // 石碑降下
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '記下來。', 3);
      for (let k = 0; k < (p2 ? 3 : 2); k++) ai.q.push({ t: k ? 0.6 : 0.1, fn: () => { for (const q of W.alive()) { tablet(W, q.x, q.y, 95, 1.2, e.dmg * 1.3); for (let i = 0; i < 2; i++) tablet(W, q.x + W.rng.range(-260, 260), q.y + W.rng.range(-260, 260), 85, 1.4, e.dmg * 1.1); } } });
    } else if (m === 3) {                                 // 書頁群：旋轉的書頁彈幕
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '翻頁。', 3); ai.hold = 1.6;
      for (let k = 0; k < (p2 ? 6 : 4); k++) ai.q.push({ t: k ? 0.32 : 0.1, fn: () => ringShot(W, e, 'b7_page', p2 ? 14 : 11, 200, e.dmg * 0.42, k * 0.2, 0) });
    } else if (m === 4) {                                 // 閱覽室請保持安靜：腳下大範圍重擊
      W.emit('bn', '請保持安靜', 'SILENCE', 3); ai.hold = 1.8;
      W.addZone({ kind: 'bx7_hush', team: 1, x: e.x, y: e.y, r: 300, delay: 1.5, dur: 1.9, tick: 9, dmg: e.dmg * 1.8, once: true, aux: 7, onStart: (W2) => { W2.emit('sh', 12); fxZone(W2, 'bx_shock', e.x, e.y, 360, 0.6, { aux: 7 }); } });
      if (p2) ai.q.push({ t: 1.6, fn: () => quakeRing(W, e.x, e.y, 900, 300, e.dmg * 0.9, W.rng.range(0, TAU)) });
    } else {
      if (ai.n % 2) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '借閱期限到了。', 3); startDash(W, e, 0.8, 520); }
      else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '借書的人，回來還書。', 3); for (let i = 0; i < 3; i++) summon(W, e, 'r7fossil', i * 2.1 + ai.n, 180); summon(W, e, p2 ? 'r7priest' : 'r7spider', ai.n, 240); }
    }
  },
  // ── 首領：根母（根系之心，三階段）──
  //   第一、二階段紮根不動：地面裂縫（朝你裂過去）、根刺（追著你冒三次，會絆住）、地震（一圈圈往外擴、有缺口）、根鞭橫掃
  //   場上的補給根活著時，根母每秒回血；砍斷補給根，根母受到重創。60% 時補給根再生
  //   第三階段（30%）：整棵樹拔地而起，開始移動、衝撞，頭頂一直掉落石
  boss_r7mother(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, ph = Math.max(ai.ph || 1, hpP < 0.3 ? 3 : hpP < 0.6 ? 2 : 1);      // 階段只進不退（補給根回血不會把它拉回上一階段）
    if (!ai.feeds) { ai.feeds = []; feedRoots(W, e, 3); }
    { const n = ai.feeds.filter((f) => !f.dead).length; if (n && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.0012 * n * dt); }
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1, pa = Math.atan2(p.y - e.y, p.x - e.x);
    runQ(ai, dt);
    if (ph !== (ai.ph || 1)) {
      ai.ph = ph; ai.cd = 2.6; W.emit('sh', 14);
      if (ph === 2) { W.emit('bn', '補給根再生', 'ROOTS REGROW', 3); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '根，再長出來。', 3); feedRoots(W, e, 3); }
      else { W.emit('bn', '大樹拔地而起', 'THE TREE RISES', 3); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '那我就自己走過去。', 3); ai.hold = 2.2; for (let i = 0; i < 12; i++) spikes(W, e.x + Math.cos(i * TAU / 12) * 230, e.y + Math.sin(i * TAU / 12) * 230, 80, 1.0, e.dmg * 1.1, 0.5); }
    }
    if (ph === 3) { ai.rf = (ai.rf || 0) - dt; if (ai.rf <= 0) { ai.rf = 2.2; for (const q of W.alive()) rockDrop(W, q.x + W.rng.range(-180, 180), q.y + W.rng.range(-180, 180), 85, 1.2, e.dmg * 1.0); } }
    if (dashStep(W, e, dt, 1000, () => { W.emit('sh', 9); bwarn(W, e.x, e.y, 200, 0.01, e.dmg * 1.2, 7, 9); if (ai.chain > 0) { ai.chain--; ai.q.push({ t: 0.3, fn: () => startDash(W, e, 0.5, 700) }); } })) return;
    if (ai.hold > 0) { ai.hold -= dt; return; }
    if (ph === 3) { if (d > 260) seek(W, e, dt, 66, p.x, p.y); e.face = p.x > e.x ? 1 : -1; }
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = ph === 3 ? 2.6 : ph === 2 ? 3.0 : 3.4; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 5;
    if (m === 1) {                                        // 地面裂縫：從根母朝每個人裂過去；第二階段起多兩道斜的
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '大地，裂開。', 3);
      for (const q of W.alive()) { const a = Math.atan2(q.y - e.y, q.x - e.x); fissure(W, e.x, e.y, a, 1100, 78, 1.0, e.dmg * 1.4); if (ph >= 2) for (const s of [-0.45, 0.45]) fissure(W, e.x, e.y, a + s, 1000, 70, 1.25, e.dmg * 1.2); }
    } else if (m === 2) {                                 // 根刺：在每個人腳下連續冒三次（跟著人走）
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '別動。', 3);
      for (let k = 0; k < 2 + ph; k++) ai.q.push({ t: k ? 0.55 : 0.1, fn: () => { for (const q of W.alive()) spikes(W, q.x, q.y, 88, 0.8, e.dmg * 1.2, 0.5); } });
    } else if (m === 3) {                                 // 地震：一圈一圈往外擴，每圈留一個缺口
      W.emit('bn', '地震', 'EARTHQUAKE', 3);
      for (let k = 0; k < ph + 1; k++) ai.q.push({ t: k ? 0.7 : 0.2, fn: () => quakeRing(W, e.x, e.y, 1000, 300, e.dmg * 0.95, W.rng.range(0, TAU)) });
    } else if (m === 4) {
      if (ph === 3) { ai.chain = 2; startDash(W, e, 0.75, 700); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '讓開。', 3); }
      else {                                              // 根鞭橫掃：前方大扇形
        W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '退下。', 3); ai.hold = 1.3;
        rootWhip(W, e.x, e.y, pa, 440, 2.0, 1.0, e.dmg * 1.4);
        if (ph === 2) ai.q.push({ t: 1.0, fn: () => rootWhip(W, e.x, e.y, pa + Math.PI, 440, 2.0, 0.9, e.dmg * 1.4) });
      }
    } else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '孩子們，起來。', 3); for (let i = 0; i < 3; i++) summon(W, e, 'r7root', i * 2.1 + ai.n, 220); summon(W, e, 'r7shroom', ai.n, 200); summon(W, e, ph >= 2 ? 'r7priest' : 'r7shroom', ai.n + 3, 260); }
  },
  // ───── 區域八：電網中樞（雷屬性：所有攻擊都會疊「感電」，見 world.damagePlayer）─────
  // 電纜蛇：貼著地面蛇行靠近；貼近時撲咬一口（多疊一層感電）
  r8snake(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (dashStep(W, e, dt, 520, () => { if (Math.hypot(p.x - e.x, p.y - e.y) < e.r + 40) W.playerDebuff(p, 'zap', 1); })) return;
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1, w = Math.sin(e.t * 6 + e.id) * 60 * Math.min(1, d / 160);
    seek(W, e, dt, sp, p.x + (-dy / d) * w, p.y + (dx / d) * w);
    ai.cd = (ai.cd === undefined ? W.rng.range(1, 2.5) : ai.cd) - dt;
    if (ai.cd <= 0 && d < 150 && d > 40) { ai.cd = W.rng.range(2.6, 3.4); startDash(W, e, 0.35, 150); }
  },
  // 特斯拉樁：不會動；每隔一陣子跟附近（420 內）的另一根樁拉出電弧，或電一下靠近的人
  r8tesla(W, e, dt) {
    const ai = e.ai;
    if (e.tgt) e.face = e.tgt.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? W.rng.range(1.5, 3.5) : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = W.rng.range(3.6, 4.6);
    let best = null, bd = 420 * 420;
    for (const o of W.enemies) if (o !== e && !o.dead && o.def.id === 'r8tesla') { const d2 = (o.x - e.x) ** 2 + (o.y - e.y) ** 2; if (d2 < bd && d2 > 60 * 60) { bd = d2; best = o; } }
    if (best && !(best.ai.link > W.time)) { best.ai.link = W.time + 2.5; arcLine(W, e.x, e.y, best.x, best.y, 0.9, 1.4, e.dmg * 1.1); }
    const p = e.tgt;
    if (p && Math.hypot(p.x - e.x, p.y - e.y) < 260) arcLine(W, e.x, e.y, p.x, p.y, 0.7, 0.35, e.dmg * 1.2, 26);
  },
  // 巡檢機器人：保持一點距離繞，對準後一段帶電衝刺（衝刺路徑留下短暫的電）
  r8bot(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (dashStep(W, e, dt, 700, () => { if (ai.sx !== undefined) zline(W, 'bx8_arc', ai.sx, ai.sy, Math.atan2(e.y - ai.sy, e.x - ai.sx), Math.hypot(e.x - ai.sx, e.y - ai.sy), 26, 0, 0.8, e.dmg * 0.6, 0.4); })) return;
    const d = seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? W.rng.range(1, 3) : ai.cd) - dt;
    if (ai.cd <= 0 && d < 300 && d > 90) { ai.cd = W.rng.range(3.2, 4.2); ai.sx = e.x; ai.sy = e.y; startDash(W, e, 0.55, 280); }
  },
  // 伺服器箱怪：一排一排慢慢推進（同一群的箱子會排成橫排）；靠近時往前吹熱風
  r8server(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    if (ai.off === undefined) ai.off = ((e.id % 5) - 2) * 70;
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
    seek(W, e, dt, sp, p.x + (-dy / d) * ai.off * Math.min(1, d / 200), p.y + (dx / d) * ai.off * Math.min(1, d / 200));
    ai.cd = (ai.cd === undefined ? W.rng.range(2, 4) : ai.cd) - dt;
    if (ai.cd > 0 || d > 260) return;
    ai.cd = W.rng.range(4.5, 5.5); e.st = 1; ai.w = 1.0;
    heatCone(W, e.x, e.y, Math.atan2(dy, dx), 230, 0.9, 0.75, e.dmg * 1.1);
  },
  // 靜電毛球：飄忽地追；碰到的人多疊一層感電
  r8fuzz(W, e, dt, sp) {
    AI.swarm(W, e, dt, sp);
    const p = e.tgt;
    if (!p) return;
    e.ai.cd = (e.ai.cd || 0) - dt;
    if (e.ai.cd <= 0 && Math.hypot(p.x - e.x, p.y - e.y) < e.r + 26) { e.ai.cd = 1.2; W.playerDebuff(p, 'zap', 1); }
  },
  // 短路鬼：平常半透明（def.ghost）慢慢飄；每隔一陣子短路一下，閃現到玩家身邊再電一下
  r8short(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    const d = seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? W.rng.range(2, 5) : ai.cd) - dt;
    if (ai.cd > 0 || d < 140) return;
    for (let k = 0; k < 6; k++) {
      const a = W.rng.range(0, TAU), x = p.x + Math.cos(a) * 80, y = p.y + Math.sin(a) * 80;
      if (solidAt(W.L, x, y)) continue;
      ai.cd = W.rng.range(5, 7);
      fxZone(W, 'bx8_spark', e.x, e.y, 40, 0.5, {});
      e.x = x; e.y = y; e.spawnT = 0.7; W.emit('sp', x | 0, y | 0, e.r | 0);
      W.addZone({ kind: 'bx8_bolt', team: 1, x, y, r: 60, delay: 0.75, dur: 1.2, tick: 9, dmg: e.dmg * 1.2, once: true, aux: 2 });
      break;
    }
  },
  // 燈泡頭：靠近後開始閃爍，接著閃光爆炸（自己也會燒掉）；被閃到的人周圍一片白光、看不清楚
  r8bulb(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) {
      ai.w -= dt;
      if (ai.w <= 0) {
        e.st = 2; W.emit('sh', 3);
        fxZone(W, 'bx8_flash', e.x, e.y, 150, 0.5, {});
        W.playersIn(e.x, e.y, 150, (q) => { W.damagePlayer(q, e.dmg * 1.5); glare(W, q); });
        W.killEnemy(e, null, true);
      }
      return;
    }
    const d = seek(W, e, dt, sp, p.x, p.y);
    if (d < 110) { e.st = 1; ai.w = 0.9; W.addZone({ kind: 'bx8_bulbwarn', team: 0, x: e.x, y: e.y, r: 150, delay: 0.9, dur: 0.9, follow: e, upd() {} }); }
  },
  // 電子蜂群：用 swarm（一大團一起移動）
  // 變壓器巨漢（精英）：有護甲；慢慢走，捶地放出兩圈電環，另一招朝你扔出三道電弧
  r8trans(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    runQ(ai, dt);
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 4.2; ai.n = (ai.n || 0) + 1; e.st = 1; ai.w = 1.1;
    if (ai.n % 2) {
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '升壓！', 1);
      W.addZone({ kind: 'bx8_slam', team: 1, x: e.x, y: e.y, r: 130, delay: 0.8, dur: 1.2, tick: 9, dmg: e.dmg * 1.3, once: true, aux: 2,
        onStart: (W2) => { W2.emit('sh', 6); eRing(W2, e.x, e.y, 520, 300, e.dmg * 0.9, null); ai.q.push({ t: 0.5, fn: () => eRing(W, e.x, e.y, 520, 300, e.dmg * 0.9, null) }); } });
    } else {
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '放電！', 1);
      const a = Math.atan2(p.y - e.y, p.x - e.x);
      for (const s of [-0.4, 0, 0.4]) zline(W, 'bx8_arc', e.x, e.y, a + s, 460, 40, 0.8, 0.5, e.dmg * 1.1, 0.3);
    }
  },
  // 雷射工程師（精英）：保持距離；架好雷射後掃過一大片扇形，另一招在你腳下放三個雷射標記
  r8laser(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    strafe(W, e, dt, sp, p, 190, 300);
    ai.cd = (ai.cd === undefined ? 2.2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 4; ai.n = (ai.n || 0) + 1; e.st = 1;
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    if (ai.n % 3) {
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '掃描中。', 1); ai.w = 2.6;
      const s = W.rng.next() < 0.5 ? 1 : -1; sweepLaser(W, e, a - s * 0.8, a + s * 0.8, 620, 0.9, 1.5, e.dmg * 1.0);
    } else {
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '鎖定目標。', 1); ai.w = 1.0;
      for (const q of W.alive()) { bolt8(W, q.x, q.y, 80, 1.0, e.dmg * 1.3); for (let i = 0; i < 2; i++) bolt8(W, q.x + W.rng.range(-150, 150), q.y + W.rng.range(-150, 150), 70, 1.2, e.dmg * 1.1); }
    }
  },
  // 充電樁祭司（精英）：保持距離；輪流替周圍的怪加上電盾（受到的傷害 −50%，6 秒）和朝你射出一圈電球
  r8charger(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    strafe(W, e, dt, sp, p, 190, 310);
    ai.cd = (ai.cd === undefined ? 2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 4; ai.n = (ai.n || 0) + 1; e.st = 1; ai.w = 0.8;
    if (ai.n % 2) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '充電完成。', 1); eShield(W, e, 340, 6); }
    else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '過來充個電吧。', 1); const a = Math.atan2(p.y - e.y, p.x - e.x); for (let i = -3; i <= 3; i++) shootAt(W, e, 'b8_spark', a + i * 0.18, 230, e.dmg * 0.7, { r: 11 }); }
  },
  // 千核的行程分身：繞著目標走，偶爾丟一串資料封包；時間到就消失；本體死掉一起消失
  r8clone(W, e, dt, sp) {
    const ai = e.ai, c = ai.core; ai.life -= dt;
    if (ai.life <= 0 || !c || c.dead) { fxZone(W, 'bx8_spark', e.x, e.y, 60, 0.5, {}); W.killEnemy(e, null, true); return; }
    if (!e.tgt) return;
    const p = e.tgt;
    strafe(W, e, dt, sp, p, 180, 330);
    ai.cd = (ai.cd === undefined ? W.rng.range(1.5, 3) : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = W.rng.range(2.8, 3.6);
    const a = Math.atan2(p.y - e.y, p.x - e.x); for (let i = -1; i <= 1; i++) shootAt(W, e, 'b8_packet', a + i * 0.22, 210, e.dmg * 0.6, { r: 11 });
  },
  // ── 首領：輸電者（變電場）──
  //   電線鞭（朝你甩出幾條長電線）、高壓電網（你周圍縱橫交錯的電線，要找格子中間站）、跳躍踩踏（落地放出電環）、召喚巡檢機器人
  //   半血後「全線送電」：鞭子變多、電網更密、跳兩次
  boss_r8pylon(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.5;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    runQ(ai, dt);
    if (p2 && !ai.p2) { ai.p2 = 1; ai.cd = 1.6; W.emit('bn', '全線送電', 'FULL LOAD', 3); W.emit('sh', 10); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '電，要往下游送。', 3); }
    if (dashStep(W, e, dt, 900, () => { W.emit('sh', 8); bwarn(W, e.x, e.y, 180, 0.01, e.dmg * 1.1, 2, 8); })) return;
    if (ai.hold > 0) { ai.hold -= dt; return; }
    if (d > 300) seek(W, e, dt, sp, p.x, p.y); else if (d < 170) moveBody(W.L, e, (e.x - p.x) / d * sp * 0.5 * dt, (e.y - p.y) / d * sp * 0.5 * dt, e.r * 0.6);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.8 : 3.3; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 5;
    if (m === 1) {                                        // 電線鞭：朝目標甩出一把扇形的長電線
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '接上去。', 3); ai.hold = 1.0;
      const a = Math.atan2(p.y - e.y, p.x - e.x), n = p2 ? 5 : 3;
      for (let i = 0; i < n; i++) zline(W, 'bx8_whip', e.x, e.y, a + (i - (n - 1) / 2) * 0.32, 620, 54, 0.75 + i * 0.08, 0.35, e.dmg * 1.3, 9);
    } else if (m === 2) {                                 // 高壓電網：在每個人周圍拉出縱橫的電線
      W.emit('bn', '高壓電網', 'HIGH VOLTAGE GRID', 3);
      const gap = p2 ? 140 : 170, n = 3;
      for (const q of W.alive()) {
        const ox = W.rng.range(-gap / 2, gap / 2), oy = W.rng.range(-gap / 2, gap / 2);
        for (let i = -n; i <= n; i++) {
          zline(W, 'bx8_wire', q.x - 600, q.y + oy + i * gap, 0, 1200, 30, 1.4, 0.9, e.dmg * 1.1, 0.45);
          zline(W, 'bx8_wire', q.x + ox + i * gap, q.y - 600, Math.PI / 2, 1200, 30, 1.4, 0.9, e.dmg * 1.1, 0.45);
        }
      }
    } else if (m === 3) {                                 // 跳躍踩踏：跳起來，落在目標身上放出電環
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '跳閘。', 3);
      const jumps = p2 ? 2 : 1;
      for (let k = 0; k < jumps; k++) ai.q.push({ t: k ? 1.8 : 0.1, fn: () => {
        const q = e.tgt && !e.tgt.down ? e.tgt : p; let x = q.x, y = q.y;
        if (solidAt(W.L, x, y)) { x = e.x; y = e.y; }
        fxZone(W, 'bx8_spark', e.x, e.y, 90, 0.6, {});
        e.x = x; e.y = y; e.spawnT = 1.15; ai.hold = 1.6;
        W.addZone({ kind: 'bx8_slam', team: 1, x, y, r: 170, delay: 1.1, dur: 1.6, tick: 9, dmg: e.dmg * 1.5, once: true, aux: 2,
          onStart: (W2) => { W2.emit('sh', 12); W2.emit('sp', x | 0, y | 0, e.r | 0); eRing(W2, x, y, 760, 320, e.dmg * 0.95, W2.rng.range(0, TAU)); } });
      } });
    } else if (m === 4) {
      if (ai.n % 2) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '讓路。', 3); startDash(W, e, 0.8, 560); }
      else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '巡檢隊，出動。', 3); for (let i = 0; i < 3; i++) summon(W, e, 'r8bot', i * 2.1 + ai.n, 180); summon(W, e, 'r8battery', ai.n, 220); summon(W, e, 'r8battery', ai.n + 3, 220); }
    } else {                                              // 火花彈幕
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '漏電了。', 3); ai.hold = 1.2;
      for (let k = 0; k < (p2 ? 4 : 3); k++) ai.q.push({ t: k ? 0.4 : 0.1, fn: () => ringShot(W, e, 'b8_spark', p2 ? 14 : 12, 210, e.dmg * 0.42, k * 0.22, 0) });
    }
  },
  // ── 首領：千核（伺服器農場）──
  //   行程分身：本體和幾個分身換位置，只有一個是真的；打掉分身它會分裂成兩個（被打錯分裂出來的不會再分裂）
  //   雷射格線（整片地上縱橫的雷射，預警後亮起）、資料封包彈幕、衝刺
  //   半血後「超執行緒」：分身變多、格線兩輪
  boss_r8core(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.5;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    runQ(ai, dt);
    if (p2 && !ai.p2) { ai.p2 = 1; ai.cd = 1.6; W.emit('bn', '超執行緒', 'HYPER-THREADING', 3); W.emit('sh', 10); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '我同時在一千個地方。', 3); }
    if (dashStep(W, e, dt, 1000, () => { W.emit('sh', 7); bwarn(W, e.x, e.y, 170, 0.01, e.dmg * 1.0, 5, 7); })) return;
    if (ai.hold > 0) { ai.hold -= dt; return; }
    strafe(W, e, dt, sp, p, 200, 340);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.8 : 3.3; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 4;
    if (m === 1) {                                        // 行程分身：本體和分身散到目標周圍
      W.emit('bn', '行程分身', 'FORK()', 3); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '猜猜哪一個是我？', 3); ai.hold = 0.8;
      const old = W.enemies.filter((o) => !o.dead && o.def.id === 'r8clone' && o.ai.core === e).length;
      const n = Math.max(0, Math.min(p2 ? 4 : 3, 6 - old)), slot = Math.floor(W.rng.next() * (n + 1)), a0 = W.rng.range(0, TAU);
      fxZone(W, 'bx8_spark', e.x, e.y, 90, 0.6, {});
      for (let i = 0; i <= n; i++) {
        const a = a0 + i * TAU / (n + 1), x = p.x + Math.cos(a) * 300, y = p.y + Math.sin(a) * 300;
        if (i === slot) { if (!solidAt(W.L, x, y)) { e.x = x; e.y = y; e.spawnT = 0.5; W.emit('sp', x | 0, y | 0, e.r | 0); } }
        else coreClone(W, e, x, y, 0);
      }
    } else if (m === 2) {                                 // 雷射格線：每個人周圍一片縱橫的雷射，預警後亮起
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '重新整理畫面。', 3);
      for (let k = 0; k < (p2 ? 2 : 1); k++) ai.q.push({ t: k ? 1.5 : 0.1, fn: () => {
        for (const q of W.alive()) {
          const gap = 160, ox = W.rng.range(0, gap), vert = W.rng.next() < 0.5;
          for (let i = -3; i <= 3; i++) {
            if (vert) zline(W, 'bx8_grid', q.x + ox + i * gap, q.y - 650, Math.PI / 2, 1300, 46, 1.2, 0.4, e.dmg * 1.3, 9);
            else zline(W, 'bx8_grid', q.x - 650, q.y + ox + i * gap, 0, 1300, 46, 1.2, 0.4, e.dmg * 1.3, 9);
          }
        }
      } });
    } else if (m === 3) {                                 // 資料封包彈幕：旋轉的封包（分身也一起丟）
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '傳送中。', 3); ai.hold = 1.4;
      for (let k = 0; k < (p2 ? 5 : 4); k++) ai.q.push({ t: k ? 0.35 : 0.1, fn: () => ringShot(W, e, 'b8_packet', p2 ? 12 : 10, 200, e.dmg * 0.42, k * 0.26 * (ai.n % 2 ? 1 : -1), 0) });
    } else {
      if (ai.n % 8 === 0) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '排程：清除。', 3); for (let i = 0; i < 4; i++) summon(W, e, 'r8fuzz', i * 1.6, 160); summon(W, e, p2 ? 'r8laser' : 'r8server', ai.n, 240); }
      else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '執行。', 3); ai.chain = p2 ? 1 : 0; startDash(W, e, 0.7, 600); }
    }
  },
  // ── 首領：調度中樞（中樞反應爐，三階段，不會移動）──
  //   地板分區輪流通電（周圍分成八塊，預警後亮起，要站到沒亮的那幾塊）、雷射環（往外擴、有缺口）、雷射掃射、召喚電纜蛇
  //   第二階段（60%）：分區通電的同時也放雷射環；第三階段（30%）「過載」：整個房間閃爍，週期性全場放電，只能躲進安全區
  boss_r8hub(W, e, dt) {
    const ai = e.ai, hpP = e.hp / e.maxHp, ph = Math.max(ai.ph || 1, hpP < 0.3 ? 3 : hpP < 0.6 ? 2 : 1);
    e.face = 1;
    if (!e.tgt) return;
    const p = e.tgt, pa = Math.atan2(p.y - e.y, p.x - e.x);
    runQ(ai, dt);
    if (ph !== (ai.ph || 1)) {
      ai.ph = ph; ai.cd = 2.6; W.emit('sh', 14);
      if (ph === 2) { W.emit('bn', '負載上升', 'LOAD RISING', 3); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '重新分配電力。', 3); }
      else { W.emit('bn', '過載', 'OVERLOAD', 3); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '所有線路，全部打開。', 3); ai.ov = 3; W.addZone({ kind: 'bx8_flicker', team: 0, x: e.x, y: e.y, r: 1400, dur: 9999, follow: e, upd() {} }); }
    }
    if (ph === 3) {                                       // 過載：每 9 秒全場放電一次；每個人附近有一個安全區（預警 2.4 秒）
      ai.ov -= dt;
      if (ai.ov <= 0) {
        ai.ov = 9; W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '過載放電，倒數。', 3);
        const safes = [];
        for (const q of W.alive()) { for (let k = 0; k < 8; k++) { const a = W.rng.range(0, TAU), r = W.rng.range(150, 260), x = q.x + Math.cos(a) * r, y = q.y + Math.sin(a) * r; if (!solidAt(W.L, x, y) && Math.hypot(x - e.x, y - e.y) > e.r + 140) { safes.push({ x, y }); break; } } }
        if (!safes.length) safes.push({ x: e.x + 300, y: e.y });
        for (const s of safes) W.addZone({ kind: 'bx8_safe', team: 0, x: s.x, y: s.y, r: 105, dur: 3.0, upd() {} });
        W.addZone({ kind: 'bx8_over', team: 1, x: e.x, y: e.y, r: 1400, delay: 2.4, dur: 3.0, tick: 9, dmg: 0, aux: 2,
          upd(W2, z) {
            if (z.started || z.t < z.delay) return; z.started = true; W2.emit('sh', 14);
            for (const q of W2.alive()) if (!safes.some((s) => Math.hypot(q.x - s.x, q.y - s.y) < 115)) { W2.damagePlayer(q, e.dmg * 2.0); W2.playerDebuff(q, 'zap', 2); }
          } });
      }
    }
    if (ai.hold > 0) { ai.hold -= dt; return; }
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = ph === 3 ? 2.9 : ph === 2 ? 3.1 : 3.4; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 5;
    if (m === 1) {                                        // 地板分區輪流通電：八塊中一半亮起，接著換另一半
      W.emit('bn', '分區供電', 'ZONE ROTATION', 3);
      const o = W.rng.range(0, TAU), rounds = ph === 1 ? 2 : 3;
      for (let k = 0; k < rounds; k++) ai.q.push({ t: k ? 1.6 : 0.1, fn: () => { for (let i = 0; i < 8; i++) if ((i + k) % 2 === 0) floorSector(W, e.x, e.y, o + i * TAU / 8, TAU / 8, e.r + 20, 1000, 1.2, 1.2, e.dmg * 0.8); } });
      if (ph >= 2) ai.q.push({ t: 0.6, fn: () => eRing(W, e.x, e.y, 1000, 300, e.dmg * 0.9, W.rng.range(0, TAU)) });
    } else if (m === 2) {                                 // 雷射環：一圈一圈往外擴，每圈留一個缺口
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '脈衝輸出。', 3);
      for (let k = 0; k < ph + 1; k++) ai.q.push({ t: k ? 0.7 : 0.2, fn: () => eRing(W, e.x, e.y, 1000, 320, e.dmg * 0.95, pa + W.rng.range(-1.2, 1.2)) });
    } else if (m === 3) {                                 // 雷射掃射：從中樞射出幾道雷射一起轉
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '掃描全區。', 3); ai.hold = 2.6;
      const n = ph + 1, s = W.rng.next() < 0.5 ? 1 : -1;
      for (let i = 0; i < n; i++) { const a = pa + i * TAU / n; sweepLaser(W, e, a - s * 0.3, a + s * 1.9, 900, 1.0, 2.4, e.dmg * 1.0); }
    } else if (m === 4) {                                 // 落雷：每個人腳下連續劈三次
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '定位。', 3);
      for (let k = 0; k < 2 + ph; k++) ai.q.push({ t: k ? 0.55 : 0.1, fn: () => { for (const q of W.alive()) bolt8(W, q.x, q.y, 85, 0.85, e.dmg * 1.2); } });
    } else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '維修程序，啟動。', 3); for (let i = 0; i < 4; i++) summon(W, e, 'r8snake', i * TAU / 4 + ai.n, 220); summon(W, e, ph >= 2 ? 'r8charger' : 'r8tesla', ai.n, 280); if (ph === 3) summon(W, e, 'r8fuse', ai.n + 2, 200); }
  },
  // ── 區域九：數據之海 ──
  // 位元魚群：整群在同一個時間點一起轉向、朝目標衝一段，然後慢下來
  r9fish(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt, ph = Math.floor(W.time / 1.8);
    if (ai.ph !== ph) { ai.ph = ph; const a = Math.atan2(p.y - e.y, p.x - e.x) + W.rng.range(-0.2, 0.2); ai.vx = Math.cos(a); ai.vy = Math.sin(a); ai.b = 1.25; }
    ai.b = Math.max(0.5, ai.b - dt * 0.55);
    const k = sp * ai.b;
    if (moveBody(W.L, e, ai.vx * k * dt, ai.vy * k * dt, e.r * 0.6)) { const a = Math.atan2(p.y - e.y, p.x - e.x); ai.vx = Math.cos(a); ai.vy = Math.sin(a); }
    e.face = ai.vx > 0 ? 1 : -1;
  },
  // 封包水母：忽快忽慢地飄過來；靠近後在身邊放一圈電（緩速）
  r9jelly(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    const d = seek(W, e, dt, sp * (0.5 + 0.7 * Math.abs(Math.sin(e.t * 1.8 + e.id))), p.x, p.y);
    ai.cd = (ai.cd === undefined ? W.rng.range(1, 3) : ai.cd) - dt;
    if (ai.cd > 0 || d > 150 || W.zones.length > 260) return;
    ai.cd = W.rng.range(3.6, 4.6); e.st = 1; ai.w = 1.0;
    W.addZone({ kind: 'bx9_jzap', team: 1, x: e.x, y: e.y, r: 115, delay: 0.85, dur: 1.15, tick: 9, dmg: e.dmg * 1.1, once: true, pHit: 'slow', follow: e });
  },
  // 彈出視窗蟹：在你前進方向突然彈出來擋路（太靠近會被推開），一陣子後自己關掉；會往你射三發像素塊
  r9popup(W, e, dt, sp) {
    const ai = e.ai;
    ai.life = (ai.life === undefined ? 16 : ai.life) - dt;
    if (ai.life <= 0) { fxZone(W, 'bx9_pop', e.x, e.y, 60, 0.4, { aux: 1 }); W.killEnemy(e, null, true); return; }
    for (const q of W.alive()) { const dx = q.x - e.x, dy = q.y - e.y, d = Math.hypot(dx, dy) || 1; if (d < e.r * 2.3) W.playerDebuff(q, 'shove', dx / d * 280, dy / d * 280); }
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y);
    e.face = p.x > e.x ? 1 : -1;
    if (!ai.placed && d < 900) {
      ai.placed = 1;
      const mv = p.in && (p.in.mx || p.in.my), base = mv ? Math.atan2(p.in.my, p.in.mx) : Math.atan2(e.y - p.y, e.x - p.x);
      for (let k = 0; k < 6; k++) {
        const a = base + W.rng.range(-0.7, 0.7), r = W.rng.range(170, 260), x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
        if (solidAt(W.L, x, y)) continue;
        fxZone(W, 'bx9_pop', e.x, e.y, 50, 0.4, { aux: 1 }); e.x = x; e.y = y; e.spawnT = 0.45; fxZone(W, 'bx9_pop', x, y, 70, 0.5, {}); W.emit('sp', x | 0, y | 0, e.r | 0);
        break;
      }
    }
    if (d > 280) seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? 1.6 : ai.cd) - dt;
    if (ai.cd <= 0 && d < 500) { ai.cd = W.rng.range(3, 4); const a = Math.atan2(p.y - e.y, p.x - e.x); for (const s of [-0.25, 0, 0.25]) shootAt(W, e, 'b9_bit', a + s, 220, e.dmg * 0.6, { r: 10 }); }
  },
  // 游標鳥：保持距離繞著飛；鎖定你的位置，「點」下去 1.1 秒後爆炸
  r9cursor(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    strafe(W, e, dt, sp, p, 170, 270);
    ai.cd = (ai.cd === undefined ? W.rng.range(2, 4) : ai.cd) - dt;
    if (ai.cd > 0 || Math.hypot(p.x - e.x, p.y - e.y) > 420) return;
    ai.cd = W.rng.range(4.5, 5.5);
    click9(W, p.x, p.y, 72, 1.1, e.dmg * 1.4);
  },
  // 404 幽靈：半透明慢慢飄；每隔一陣子消失，從你身邊另一個地方冒出來，冒出來時放一小圈亂碼
  r9ghost(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    const d = seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? W.rng.range(2, 5) : ai.cd) - dt;
    if (ai.cd > 0 || d < 120) return;
    for (let k = 0; k < 6; k++) {
      const a = W.rng.range(0, TAU), x = p.x + Math.cos(a) * 110, y = p.y + Math.sin(a) * 110;
      if (solidAt(W.L, x, y)) continue;
      ai.cd = W.rng.range(5, 7);
      fxZone(W, 'bx9_blink', e.x, e.y, 46, 0.6, { aux: 1 });
      e.x = x; e.y = y; e.spawnT = 0.7; fxZone(W, 'bx9_blink', x, y, 46, 0.8, {});
      if (W.zones.length < 260) W.addZone({ kind: 'bx9_jzap', team: 1, x, y, r: 70, delay: 0.8, dur: 1.1, tick: 9, dmg: e.dmg * 1.1, once: true, aux: 1 });
      break;
    }
  },
  // 防火牆衛士（精英）：身上的屬性盾每 7 秒換一種（換盾空檔 2.5 秒沒有防護）；盾在時只有剋它的屬性打得動（world.damageEnemy）
  //   招式：在你面前立起一道防火牆（一條會燒人的線），另一招舉盾衝撞
  r9wall(W, e, dt, sp) {
    const ai = e.ai;
    ai.sh = (ai.sh === undefined ? 0.6 : ai.sh) - dt;
    if (ai.sh <= 0) {
      if (e.fwEl) { e.fwEl = null; ai.sh = 2.5; W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '護盾重新整理中…', 1); }
      else { ai.ei = ((ai.ei === undefined ? W.rng.int(0, 6) : ai.ei + W.rng.int(1, 3))) % 7; e.fwEl = EL_IDS[ai.ei]; ai.sh = 7; if (W.zones.length < 270) W.addZone({ kind: 'bx9_shield', team: 0, x: e.x, y: e.y, r: e.r * 2.1, dur: 7, aux: ai.ei + 1, follow: e, upd() {} }); }
    }
    if (!e.tgt) return wander(W, e, dt, sp);
    const p = e.tgt;
    if (dashStep(W, e, dt, 620, () => { W.emit('sh', 5); bwarn(W, e.x, e.y, 120, 0.01, e.dmg * 1.1, 4, 5); })) return;
    if (e.st === 3) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 4.4; ai.n = (ai.n || 0) + 1;
    if (ai.n % 2) {
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '封鎖連線。', 1); e.st = 3; ai.w = 1.2;
      const a = Math.atan2(p.y - e.y, p.x - e.x) + Math.PI / 2, cx = p.x - Math.cos(a - Math.PI / 2) * 40, cy = p.y - Math.sin(a - Math.PI / 2) * 40;
      zline(W, 'bx9_fw', cx - Math.cos(a) * 230, cy - Math.sin(a) * 230, a, 460, 52, 1.0, 2.2, e.dmg * 0.8, 0.5);
    } else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '阻擋。', 1); startDash(W, e, 0.7, 300); }
  },
  // 垃圾回收器（精英）：輪流「回收」（吞掉周圍的小怪：每吃一隻回 1% 血（一次最多 4 隻）、變大變痛）和丟出三個壓縮方塊
  r9gc(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    runQ(ai, dt);
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? 2.5 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 4.6; ai.n = (ai.n || 0) + 1; e.st = 1; ai.w = 1.1;
    if (ai.n % 2) {
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '回收中。', 1);
      if (W.zones.length < 270) W.addZone({ kind: 'bx9_eat', team: 0, x: e.x, y: e.y, r: 260, dur: 1.0, follow: e, upd() {} });
      ai.q.push({ t: 0.9, fn: () => {
        if (e.dead) return;
        let n = 0;
        W.hash.query(e.x, e.y, 260, (o) => { if (o === e || o.dead || o.elite || o.hunt || o.isObj || o.def.boss || o.def.structure || o.def.xp > 5 || n >= 4) return; n++; fxZone(W, 'bx9_glyph', o.x, o.y, 36, 0.5, {}); W.killEnemy(o, null, true); });
        if (!n) { for (let i = 0; i < 4; i++) summon(W, e, 'r9fish', i * TAU / 4 + ai.n, 90); return; }
        ai.g = Math.min(10, (ai.g || 0) + n); e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.01 * n); ai.d0 = ai.d0 || e.dmg; e.dmg = ai.d0 * (1 + 0.025 * ai.g);
        e.r = e.def.r * (e.elite ? 1.45 : 1) * (1 + 0.025 * ai.g); if (ai.g >= 5) e.big = 1;
        W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, `回收了 ${n} 個物件`, 1);
      } });
    } else {
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '壓縮。', 1);
      for (let i = 0; i < 3; i++) { const x = p.x + W.rng.range(-130, 130), y = p.y + W.rng.range(-130, 130); if (!solidAt(W.L, x, y)) W.addZone({ kind: 'bx9_cube', team: 1, x, y, r: 78, delay: 1.0 + i * 0.18, dur: 1.5 + i * 0.18, tick: 9, dmg: e.dmg * 1.2, once: true, aux: 5, onStart: (W2) => W2.emit('sh', 3) }); }
    }
  },
  // 備份祭司（精英）：在場時，附近剛死掉的怪會被記下來（world.killEnemy）；輪流把牠們還原回來、和射出一扇像素塊
  r9backup(W, e, dt, sp) {
    W.r9rec = W.time + 1;
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    strafe(W, e, dt, sp, p, 200, 300);
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 4.2; ai.n = (ai.n || 0) + 1; e.st = 1; ai.w = 0.8;
    const list = W.r9dead.filter((d) => d.t > W.time - 8 && Math.hypot(d.x - e.x, d.y - e.y) < 460);
    if (ai.n % 2 && list.length && W.enemies.length < 260) {
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '從備份還原。', 1); fxZone(W, 'bx9_glyph', e.x, e.y, 120, 0.7, {});
      for (const d of list.slice(-7)) {
        W.r9dead.splice(W.r9dead.indexOf(d), 1);
        if (solidAt(W.L, d.x, d.y)) continue;
        fxZone(W, 'bx9_restore', d.x, d.y, 44, 1.0, {});
        const o = spawnEnemy(W, d.id, d.x, d.y, { zone: e.zone, noDrop: true }); o.restored = 1; o.horde = 1; o.spawnT = 0.9;
      }
    } else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '同步。', 1); const a = Math.atan2(p.y - e.y, p.x - e.x); for (let i = -3; i <= 3; i++) shootAt(W, e, 'b9_bit', a + i * 0.17, 230, e.dmg * 0.7, { r: 11 }); }
  },
  // ── 首領：記憶之鯨（記憶淺灘）──
  //   潛水：沉進資料海裡只露出背鰭追人（這段時間受到的傷害 −70%），接著跳出水面砸下（落點有預警）
  //   吐出前面各區的場景碎片當障礙、鯨歌（往外擴的水波，有缺口）、噴氣孔的像素彈幕、召喚魚群
  //   半血後「大潮」：潛水時間更長、跳兩次；鯨歌多一圈；每隔一招全場捲起一道資料浪潮
  boss_r9whale(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.5;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    runQ(ai, dt);
    if (p2 && !ai.p2) { ai.p2 = 1; ai.cd = 1.6; W.emit('bn', '大潮', 'HIGH TIDE', 3); W.emit('sh', 10); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '……想起來了嗎？', 3); }
    if (e.st === 5) {                                   // 潛水中：只有背鰭，快速追著目標
      e.subm = 1; ai.sub -= dt;
      seek(W, e, dt, sp * 1.9, p.x, p.y);
      if (ai.sub > 0) return;
      e.st = 0; e.subm = 0; ai.jumps = (ai.jumps || 1) - 1;
      const q = e.tgt && !e.tgt.down ? e.tgt : p; let x = q.x, y = q.y;
      if (solidAt(W.L, x, y)) { x = e.x; y = e.y; }
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '浮上來了！', 3);
      fxZone(W, 'bx9_splash', e.x, e.y, 120, 0.6, { aux: 1 });
      e.x = x; e.y = y; e.spawnT = 1.15; ai.hold = 1.5;
      W.addZone({ kind: 'bx9_splash', team: 1, x, y, r: 190, delay: 1.1, dur: 1.7, tick: 9, dmg: e.dmg * 1.5, once: true,
        onStart: (W2) => { W2.emit('sh', 13); W2.emit('sp', x | 0, y | 0, e.r | 0); wRing(W2, x, y, 720, 300, e.dmg * 0.9, W2.rng.range(0, TAU)); } });
      if (ai.jumps > 0) ai.q.push({ t: 1.9, fn: () => { if (!e.dead) { e.st = 5; ai.sub = 1.6; } } });
      return;
    }
    e.subm = 0;
    if (ai.hold > 0) { ai.hold -= dt; return; }
    if (d > 300) seek(W, e, dt, sp, p.x, p.y); else if (d < 170) moveBody(W.L, e, (e.x - p.x) / d * sp * 0.5 * dt, (e.y - p.y) / d * sp * 0.5 * dt, e.r * 0.6);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.8 : 3.3; ai.n = (ai.n || 0) + 1;
    if (p2 && ai.n % 2 === 0) tideWave(W, e.dmg * 0.8);
    const m = ai.n % 5;
    if (m === 1) {                                        // 潛水
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '咕嚕……', 3); W.emit('bn', '潛入資料海', 'DIVE', 2);
      fxZone(W, 'bx9_splash', e.x, e.y, 140, 0.7, { aux: 1 });
      e.st = 5; ai.sub = p2 ? 4.2 : 3.4; ai.jumps = p2 ? 2 : 1; ai.cd = 1.2;
    } else if (m === 2) {                                 // 吐出場景碎片：掉在目標周圍，變成一陣子的障礙物
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '這些，都是被丟掉的東西。', 3); ai.hold = 1.2;
      const n = p2 ? 5 : 3;
      for (const q of W.alive()) for (let i = 0; i < n; i++) { const a = W.rng.range(0, TAU), r = W.rng.range(90, 260); fragBlock(W, q.x + Math.cos(a) * r, q.y + Math.sin(a) * r, 1.0 + i * 0.15, e.dmg * 1.2, W.rng.int(0, 7)); }
    } else if (m === 3) {                                 // 鯨歌：一圈一圈往外擴的水波，每圈有缺口
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '嗚————', 3); ai.hold = 1.0;
      const pa = Math.atan2(p.y - e.y, p.x - e.x);
      for (let k = 0; k < (p2 ? 3 : 2); k++) ai.q.push({ t: k ? 0.7 : 0.2, fn: () => wRing(W, e.x, e.y, 900, 290, e.dmg * 0.95, pa + W.rng.range(-1.3, 1.3)) });
    } else if (m === 4) {                                 // 噴氣孔：往上噴出一大把像素塊，散落一圈
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '噗——', 3); ai.hold = 1.4;
      for (let k = 0; k < (p2 ? 4 : 3); k++) ai.q.push({ t: k ? 0.4 : 0.1, fn: () => ringShot(W, e, 'b9_bit', p2 ? 14 : 12, 200, e.dmg * 0.42, k * 0.23, 0) });
    } else { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '孩子們，回來吧。', 3); for (let i = 0; i < 6; i++) summon(W, e, 'r9fish', i * TAU / 6 + ai.n, 160); summon(W, e, 'r9jelly', ai.n, 220); if (p2) summon(W, e, 'r9jelly', ai.n + 3, 220); }
  },
  // ── 首領：回聲（回聲深海）──
  //   用目標玩家的樣子出現（renderer 依 bx9_echo 的 aux 畫出那位玩家的角色），用簡化版的武器（遠攻：扇形射擊；近戰：衝刺斬）、技能（大範圍圈）和寶具
  //   多人時其他隊友各自有一個自己的回聲（r9echo2）；半血後「鏡像反轉」：招式加快，倒影線變多
  boss_r9echo(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.5;
    if (!ai.init) {
      const q = e.tgt || W.nearestPlayer(e.x, e.y, true);
      if (!q) return;
      ai.init = 1; ai.own = q; echoMark(W, e, q);
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '……這是，你。', 3);
      for (const o of W.alive()) if (o !== q) { const c = echoMinion(W, e, o, e.x + W.rng.range(-200, 200), e.y + W.rng.range(-200, 200)); if (c) c.ai.life = 1e9; }
    }
    if (ai.own && (ai.own.down || ai.own.gone)) ai.own = W.nearestPlayer(e.x, e.y, true) || ai.own;
    const p = ai.own && !ai.own.down ? ai.own : e.tgt;
    if (!p) return;
    e.tgt = p;
    const d = Math.hypot(p.x - e.x, p.y - e.y) || 1, melee = ai.own && ai.own.def && ai.own.def.role === 'melee';
    runQ(ai, dt);
    if (p2 && !ai.p2) { ai.p2 = 1; ai.cd = 1.4; W.emit('bn', '鏡像反轉', 'MIRROR REVERSE', 3); W.emit('sh', 10); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '我會的，你都會。你會的……我也都會。', 3); for (let i = 0; i < 2; i++) { const c = echoMinion(W, e, p, e.x + (i ? 160 : -160), e.y); if (c) c.ai.life = 14; } }
    if (dashStep(W, e, dt, 900, () => { W.emit('sh', 6); slashArc(W, e, ai.a, 170, e.dmg * 1.3); })) return;
    if (ai.hold > 0) { ai.hold -= dt; return; }
    if (melee) { if (d > 150) seek(W, e, dt, sp, p.x, p.y); else strafe(W, e, dt, sp, p, 90, 150); } else strafe(W, e, dt, sp, p, 220, 330);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.4 : 2.9; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 5, a = Math.atan2(p.y - e.y, p.x - e.x);
    if (m === 1 || m === 3) {                             // 你的武器
      if (melee) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '這一招，你剛剛用過。', 3); ai.chain = p2 ? 2 : 1; startDash(W, e, 0.55, 380); }
      else {
        W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '瞄準。', 3); ai.hold = 1.0;
        for (let k = 0; k < (p2 ? 4 : 3); k++) ai.q.push({ t: k ? 0.3 : 0.1, fn: () => { const b = Math.atan2(p.y - e.y, p.x - e.x); for (let i = -2; i <= 2; i++) shootAt(W, e, 'b9_echo', b + i * 0.16, 300, e.dmg * 0.5, { r: 11 }); } });
      }
    } else if (m === 2) {                                 // 你的技能：腳下連續兩個大圈
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, (ai.own && ai.own.skill ? ai.own.skill.name : '技能') + '。', 3);
      for (let k = 0; k < 2; k++) ai.q.push({ t: k ? 0.9 : 0.1, fn: () => { for (const q of W.alive()) bwarn(W, q.x, q.y, 150, 1.1, e.dmg * 1.3, 4, 6); } });
    } else if (m === 4) {                                 // 倒影：從回聲身上穿過你的位置，拉出幾條鏡面線
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '看著鏡子。', 3);
      const n = p2 ? 5 : 3;
      for (let i = 0; i < n; i++) zline(W, 'bx9_mline', e.x, e.y, a + (i - (n - 1) / 2) * 0.34, 760, 50, 0.9 + i * 0.06, 0.35, e.dmg * 1.25, 9);
    } else {                                              // 你的寶具（半血後才會用）；半血前改成閃到你背後
      if (p2) {
        W.emit('bn', (ai.own && ai.own.def ? ai.own.def.ult.name : '寶具') + '・回聲', 'ECHO ULTIMATE', 3); ai.hold = 2.2;
        for (let k = 0; k < 4; k++) ai.q.push({ t: k ? 0.45 : 0.3, fn: () => ringShot(W, e, 'b9_echo', 16, 210, e.dmg * 0.42, k * 0.2, 0) });
      } else {
        W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '在你後面。', 3);
        const x = p.x - Math.cos(a) * 140, y = p.y - Math.sin(a) * 140;
        if (!solidAt(W.L, x, y)) { fxZone(W, 'bx9_mirror', e.x, e.y, 70, 0.6, {}); e.x = x; e.y = y; e.spawnT = 0.5; fxZone(W, 'bx9_mirror', x, y, 70, 0.7, {}); }
        ai.q.push({ t: 0.6, fn: () => bwarn(W, e.x, e.y, 160, 0.7, e.dmg * 1.2, 4, 6) });
      }
    }
  },
  // 其他隊友的回聲：跟著自己的主人，射扇形的鏡片；本體倒下或時間到就消失
  r9echo2(W, e, dt, sp) {
    const ai = e.ai, c = ai.core; ai.life -= dt;
    if (ai.life <= 0 || !c || c.dead) { fxZone(W, 'bx9_mirror', e.x, e.y, 60, 0.5, {}); W.killEnemy(e, null, true); return; }
    const p = ai.own && !ai.own.down && !ai.own.gone ? ai.own : e.tgt;
    if (!p) return;
    e.tgt = p;
    strafe(W, e, dt, sp, p, 200, 320);
    ai.cd = (ai.cd === undefined ? W.rng.range(1.5, 2.5) : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = W.rng.range(2.6, 3.4); ai.n = (ai.n || 0) + 1;
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    if (ai.n % 3) for (let i = -1; i <= 1; i++) shootAt(W, e, 'b9_echo', a + i * 0.2, 260, e.dmg * 0.55, { r: 11 });
    else bwarn(W, p.x, p.y, 120, 1.1, e.dmg * 1.1, 4, 4);
  },
  // ── 首領：原始碼（原始碼海溝，區域首領）──
  //   TAG 最初的分類程式。輪流使出前面九區首領的招式片段（審查官、封存者、焚化之龍、淨化者、董事長、氣象官、根母、調度中樞、記憶之鯨）
  //   第二階段（60%）：一次放兩段片段；第三階段（30%）「重新編譯」：每 25 秒把周圍場地換成某一區的地形（屬性也跟著換）
  boss_r9source(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, ph = Math.max(ai.ph || 1, hpP < 0.3 ? 3 : hpP < 0.6 ? 2 : 1);
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    runQ(ai, dt);
    if (ph !== (ai.ph || 1)) {
      ai.ph = ph; ai.cd = 2.4; W.emit('sh', 14);
      if (ph === 2) { W.emit('bn', '多工執行', 'MULTITASK', 3); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '分類……分類……全部都要分類。', 3); }
      else { W.emit('bn', '重新編譯', 'RECOMPILE', 3); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '找不到主人。重新編譯世界。', 3); ai.rc = 0.5; }
    }
    if (ph === 3) { ai.rc -= dt; if (ai.rc <= 0) { ai.rc = 25; recompile(W, e); } }
    if (dashStep(W, e, dt, 820, () => { W.emit('sh', 8); bwarn(W, e.x, e.y, 180, 0.01, e.dmg * 1.1, 4, 8); })) return;
    if (ai.hold > 0) { ai.hold -= dt; return; }
    if (d > 320) seek(W, e, dt, sp, p.x, p.y); else if (d < 180) moveBody(W.L, e, (e.x - p.x) / d * sp * 0.5 * dt, (e.y - p.y) / d * sp * 0.5 * dt, e.r * 0.6);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = ph === 3 ? 3.0 : ph === 2 ? 3.4 : 3.2; ai.n = (ai.n || 0) + 1;
    srcFrag(W, e, (ai.n - 1) % 9, ph);
    if (ph >= 2) ai.q.push({ t: 1.2, fn: () => { if (!e.dead) srcFrag(W, e, (ai.n + 3) % 9, ph, true); } });
    if (ai.n % 6 === 0) { for (let i = 0; i < 3; i++) summon(W, e, 'r9ghost', i * TAU / 3 + ai.n, 200); summon(W, e, ph >= 2 ? 'r9backup' : 'r9cursor', ai.n, 260); }
  },
  // ── 區域十：系統核心 ──
  // 標籤無人機：保持距離，射出標籤（打中會被貼上一種標籤）
  r10drone(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    strafe(W, e, dt, sp, p, 220, 330);
    ai.cd = (ai.cd === undefined ? W.rng.range(1.5, 3) : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = W.rng.range(3.4, 4.4);
    shootAt(W, e, 'b10_tag', Math.atan2(p.y - e.y, p.x - e.x), 250, e.dmg * 0.8, { r: 12, pHit: W.rng.next() < 0.25 ? 'tag' : undefined });      // 四發裡大約一發會貼標籤
  },
  // 分類手臂：慢慢靠近，到身邊時預警一下，往旁邊一掃把人推開
  r10arm(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    if (e.st === 1) {
      ai.w -= dt; if (ai.w > 0) return;
      e.st = 0; ai.cd = 2.6;
      const a = ai.sa;
      W.playersIn(e.x + Math.cos(a) * 50, e.y + Math.sin(a) * 50, 105, (q) => { W.damagePlayer(q, e.dmg); W.playerDebuff(q, 'shove', Math.cos(a + Math.PI / 2 * ai.sd) * 520, Math.sin(a + Math.PI / 2 * ai.sd) * 520); });
      fxZone(W, 'bx10_sweep', e.x, e.y, 120, 0.4, { a, aux: ai.sd > 0 ? 1 : 2 });
      return;
    }
    seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd || 0) - dt;
    if (ai.cd > 0 || d > 120) return;
    e.st = 1; ai.w = 0.6; ai.sa = Math.atan2(p.y - e.y, p.x - e.x); ai.sd = W.rng.next() < 0.5 ? 1 : -1;
    W.addZone({ kind: 'bx10_sweep', team: 0, x: e.x, y: e.y, r: 120, dur: 0.6, a: ai.sa, aux: 3, upd() {} });
  },
  // 格式化光球：慢慢飄過來，靠近後開始倒數，爆開時清掉範圍內玩家的增益與護盾
  r10orb(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y);
    if (e.st === 1) {
      ai.w -= dt; if (ai.w > 0) return;
      W.playersIn(e.x, e.y, 115, (q) => { W.damagePlayer(q, e.dmg * 1.3); W.playerDebuff(q, 'format'); });
      fxZone(W, 'bx10_format', e.x, e.y, 115, 0.5, {});
      W.killEnemy(e, null, true); return;
    }
    seek(W, e, dt, sp, p.x, p.y);
    if (d < 80) { e.st = 1; ai.w = 0.9; W.addZone({ kind: 'bx10_format', team: 0, x: e.x, y: e.y, r: 115, dur: 0.9, aux: 1, follow: e, upd() {} }); }
  },
  // 白色執行者：成群出現，排成方陣一起推進；隊長倒了才各自行動
  r10exec(W, e, dt, sp) {
    const ai = e.ai;
    if (!ai.init) {
      ai.init = 1;
      if (!ai.lead && W.enemies.length < 220) for (const [ox, oy] of [[0, -46], [0, 46], [-46, 0]]) {      // 四個一組
        const x = e.x + ox, y = e.y + oy;
        if (solidAt(W.L, x, y)) continue;
        const o = spawnEnemy(W, 'r10exec', x, y, { zone: e.zone, noDrop: e.noDrop }); o.ai.init = 1; o.ai.lead = e; o.ai.ox = ox; o.ai.oy = oy; o.horde = e.horde;
      }
    }
    if (!e.tgt) return wander(W, e, dt, sp);
    const p = e.tgt, L = ai.lead;
    if (L && !L.dead) {                                   // 跟著隊長，保持方陣的相對位置（隊形跟著隊長面向轉）
      const a = Math.atan2(p.y - L.y, p.x - L.x), ca = Math.cos(a), sa = Math.sin(a);
      const tx = L.x + ai.ox * ca - ai.oy * sa, ty = L.y + ai.ox * sa + ai.oy * ca;
      if (Math.hypot(tx - e.x, ty - e.y) > 8) seek(W, e, dt, sp * 1.25, tx, ty);
      e.face = p.x > e.x ? 1 : -1; return;
    }
    seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? W.rng.range(2, 4) : ai.cd) - dt;
    if (ai.cd <= 0 && Math.hypot(p.x - e.x, p.y - e.y) < 160) { ai.cd = 4.5; startDash(W, e, 0.45, 220); }
    if (dashStep(W, e, dt, 520)) return;
  },
  // 條碼牆：一整排條碼柱從畫面一端推到另一端（第一根是隊長，生出其他柱子；碰到會被推著走）
  r10bar(W, e, dt, sp) {
    const ai = e.ai;
    if (!ai.init) {
      ai.init = 1; ai.life = 9;
      const p = e.tgt || W.alive()[0];
      if (!ai.lead && p) {
        const a = Math.atan2(p.y - e.y, p.x - e.x); ai.dir = a;
        for (let i = -4; i <= 4; i++) {
          if (!i) continue;
          const x = e.x - Math.sin(a) * i * 54, y = e.y + Math.cos(a) * i * 54;
          if (solidAt(W.L, x, y) || W.enemies.length > 260) continue;
          const o = spawnEnemy(W, 'r10bar', x, y, { zone: e.zone, noDrop: true }); o.ai.init = 1; o.ai.life = 9; o.ai.dir = a; o.ai.lead = e; o.spawnT = 0.6;
        }
        W.addZone({ kind: 'bx10_barwarn', team: 0, x: e.x, y: e.y, a, len: 700, w: 9 * 54, r: 700, dur: 1.2, upd() {} });
        e.spawnT = 1.0;
      }
    }
    ai.life -= dt;
    if (ai.life <= 0) { W.killEnemy(e, null, true); return; }
    if (e.spawnT > 0) return;
    const ca = Math.cos(ai.dir || 0), sa = Math.sin(ai.dir || 0);
    moveBody(W.L, e, ca * sp * dt, sa * sp * dt, e.r * 0.5);
    e.face = ca >= 0 ? 1 : -1;
    W.playersIn(e.x, e.y, e.r + 16, (q) => W.playerDebuff(q, 'shove', ca * 300, sa * 300));
  },
  // 錯誤碼：小而多，閃爍亂竄（之字形衝刺，偶爾瞬移一小段）
  r10err(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    ai.z = (ai.z === undefined ? W.rng.range(0, 6) : ai.z) + dt * 7;
    const a = Math.atan2(p.y - e.y, p.x - e.x) + Math.sin(ai.z) * 0.9;
    moveBody(W.L, e, Math.cos(a) * sp * dt, Math.sin(a) * sp * dt, e.r * 0.6); e.face = Math.cos(a) >= 0 ? 1 : -1;
    ai.b = (ai.b === undefined ? W.rng.range(1, 3) : ai.b) - dt;
    if (ai.b <= 0) {
      ai.b = W.rng.range(2, 3.5);
      const x = e.x + W.rng.range(-70, 70), y = e.y + W.rng.range(-70, 70);
      if (!solidAt(W.L, x, y)) { fxZone(W, 'bx10_glitch', e.x, e.y, 24, 0.3, {}); e.x = x; e.y = y; }
    }
  },
  // 空白人：被格式化的人，追上來抓住你（技能冷卻暫停、變慢）
  r10blank(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd || 0) - dt;
    if (ai.cd > 0 || Math.hypot(p.x - e.x, p.y - e.y) > e.r + 30) return;
    ai.cd = 3; e.st = 1; ai.w = 0.8;
    if (!p.bonus) return;      // 追到的是誘餌（不是玩家）
    W.damagePlayer(p, e.dmg); W.playerDebuff(p, 'blank');
    fxZone(W, 'bx10_grab', p.x, p.y, 40, 1.2, { follow: p });
  },
  // 印章蟲：跳起來蓋章，落點有預警
  r10stamp(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) {
      ai.w -= dt; const k = 1 - Math.max(0, ai.w) / ai.w0;
      e.x = ai.x0 + (ai.x1 - ai.x0) * k; e.y = ai.y0 + (ai.y1 - ai.y0) * k;
      if (ai.w <= 0) e.st = 0;
      return;
    }
    seek(W, e, dt, sp, p.x, p.y);
    ai.cd = (ai.cd === undefined ? W.rng.range(1, 3) : ai.cd) - dt;
    if (ai.cd > 0 || Math.hypot(p.x - e.x, p.y - e.y) > 300) return;
    const x = p.x + W.rng.range(-30, 30), y = p.y + W.rng.range(-30, 30);
    if (solidAt(W.L, x, y)) return;
    ai.cd = W.rng.range(3.2, 4.2); e.st = 1; ai.w = ai.w0 = 0.85; ai.x0 = e.x; ai.y0 = e.y; ai.x1 = x; ai.y1 = y; e.face = x > e.x ? 1 : -1;
    W.addZone({ kind: 'bx10_stamp', team: 1, x, y, r: 66, delay: 0.85, dur: 1.15, tick: 9, dmg: e.dmg * 1.3, once: true });
  },
  // 標籤蛇：一長串標籤（e.st = 節數），蛇行前進；打斷（擊殺）時 4 節以上會變兩條（world.killEnemy）
  r10snake(W, e, dt, sp) {
    const ai = e.ai;
    if (!ai.init) { ai.init = 1; if (!e.st) e.st = 6; }
    if (!e.tgt) return wander(W, e, dt, sp);
    const p = e.tgt;
    ai.t = (ai.t || 0) + dt;
    const want = Math.atan2(p.y - e.y, p.x - e.x), w = Math.sin(ai.t * 4) * 70;      // 走尋路，再加上左右扭動
    ai.a = want;
    seek(W, e, dt, sp, p.x - Math.sin(want) * w, p.y + Math.cos(want) * w);
  },
  // 撕碎的標籤：一群碎紙片，在你附近飄，不太會攻擊，打掉會掉回血球（world.killEnemy）
  r10shred(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    ai.t = (ai.t === undefined ? W.rng.range(0, 6) : ai.t) + dt * 0.8;
    const r = 140 + Math.sin(ai.t * 1.7) * 40, x = p.x + Math.cos(ai.t) * r, y = p.y + Math.sin(ai.t) * r;
    seek(W, e, dt, sp, x, y);
  },
  // ── 精英 ──
  // 審判官（祭司）：替周圍的怪蓋上「無敵」印章 3 秒；另一招在你腳下大力蓋章（打中貼標籤）
  r10judge(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    runQ(ai, dt);
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    strafe(W, e, dt, sp, p, 200, 300);
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 4.2; ai.n = (ai.n || 0) + 1; e.st = 1; ai.w = 0.9;
    if (ai.n % 2) {
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '判決：無敵。', 1);
      fxZone(W, 'bx10_seal', e.x, e.y, 260, 0.7, {});
      let n = 0;
      W.hash.query(e.x, e.y, 260, (o) => { if (o === e || o.dead || o.def.boss || o.def.structure || o.def.id === 'r10judge' || o.hunt || n >= 6) return; n++; o.inv10 = W.time + (o.def.xp >= 20 ? 1.5 : 3); /* 精英只無敵 1.5 秒；審判官之間、討伐目標都不會被蓋 */ if (W.zones.length < 270) W.addZone({ kind: 'bx10_inv', team: 0, x: o.x, y: o.y, r: o.r * 1.6, dur: 3, follow: o, upd() {} }); });
    } else {
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '蓋章。', 1);
      W.addZone({ kind: 'bx10_stamp', team: 1, x: p.x, y: p.y, r: 130, delay: 1.1, dur: 1.4, tick: 9, dmg: e.dmg * 1.4, once: true, pHit: 'tag', aux: 1, onStart: (W2) => W2.emit('sh', 6) });
    }
  },
  // 分類者（召喚）：把小怪分成三群，從三個方向包圍你；另一招用分類手臂橫掃
  r10sorter(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    runQ(ai, dt);
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    strafe(W, e, dt, sp, p, 220, 340);
    ai.cd = (ai.cd === undefined ? 2.6 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 5; ai.n = (ai.n || 0) + 1; e.st = 1; ai.w = 1;
    if (ai.n % 2 && W.enemies.length < 240) {
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '分類：A、B、C。', 1);
      const a0 = W.rng.range(0, TAU), ids = ['r10err', 'r10exec', 'r10stamp'];
      for (let g = 0; g < 3; g++) {
        const a = a0 + g * TAU / 3, cx = p.x + Math.cos(a) * 300, cy = p.y + Math.sin(a) * 300;
        fxZone(W, 'bx10_bin', cx, cy, 70, 1.0, { aux: g + 1 });
        for (let i = 0; i < (g === 1 ? 1 : 4); i++) { const x = cx + W.rng.range(-40, 40), y = cy + W.rng.range(-40, 40); if (!solidAt(W.L, x, y)) { const o = spawnEnemy(W, ids[g], x, y, { zone: e.zone, noDrop: true }); o.spawnT = 0.8; o.horde = 1; } }
      }
    } else {
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '歸類。', 1);
      const a = Math.atan2(p.y - e.y, p.x - e.x);
      zline(W, 'bx10_armline', e.x, e.y, a, 420, 70, 0.9, 0.35, e.dmg * 1.2, 9);
      const x0 = e.x, y0 = e.y;
      ai.q.push({ t: 0.9, fn: () => { const ca = Math.cos(a), sa = Math.sin(a); for (const q of W.players) { const dx = q.x - x0, dy = q.y - y0, t = dx * ca + dy * sa; if (t > 0 && t < 420 && Math.abs(-dx * sa + dy * ca) < 40) W.playerDebuff(q, 'shove', -sa * 480, ca * 480); } } });
    }
  },
  // 格式化者（射手）：保持距離，蓄力後射出一道清除光束（打中會清掉增益與護盾）
  r10format(W, e, dt, sp) {
    if (!e.tgt) return wander(W, e, dt, sp);
    const ai = e.ai, p = e.tgt;
    if (e.st === 1) { ai.w -= dt; if (ai.w <= 0) e.st = 0; return; }
    strafe(W, e, dt, sp, p, 200, 300);
    ai.cd = (ai.cd === undefined ? 2.2 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = 4; ai.n = (ai.n || 0) + 1; e.st = 1; ai.w = 1.4;
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, ai.n % 3 ? '清除。' : '全部清除。', 1);
    if (ai.n % 3) zline(W, 'bx10_beam', e.x, e.y, a, 760, 44, 1.1, 0.4, e.dmg * 1.5, 9, 'format');
    else for (const k of [-0.35, 0, 0.35]) zline(W, 'bx10_beam', e.x, e.y, a + k, 700, 38, 1.2, 0.4, e.dmg * 1.2, 9, 'format');
  },
  // ── 首領：守門者（白色走廊）──
  //   用前九區首領撕下的標籤拼成的騎士。每掉 10% 血就換成某一位首領的樣子（renderer 依 e.st 畫），並改用那位首領的一招（srcFrag）
  //   平常：長劍橫掃、舉盾衝撞；換裝那一刻全場一圈標籤爆開
  boss_r10gate(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    runQ(ai, dt);
    const form = Math.min(9, Math.floor((1 - hpP) * 10));      // 0 = 本來的樣子；1～9 = 第幾位首領
    if (form !== (ai.form || 0)) {
      ai.form = form; e.st = form; ai.cd = 1.4; ai.hold = 1.0; W.emit('sh', 10);
      W.emit('bn', `換裝：${SRC_NAMES[form - 1]}`, 'RE-LABEL', 3);
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, `……這張標籤，是${SRC_NAMES[form - 1]}的。`, 3);
      fxZone(W, 'bx10_relabel', e.x, e.y, 260, 1.0, { aux: form });
      wRing(W, e.x, e.y, 640, 280, e.dmg * 0.7, W.rng.range(0, TAU));
    }
    if (dashStep(W, e, dt, 760, () => { W.emit('sh', 7); bwarn(W, e.x, e.y, 150, 0.01, e.dmg * 1.0, 4, 6); })) return;
    if (ai.hold > 0) { ai.hold -= dt; return; }
    if (d > 260) seek(W, e, dt, sp, p.x, p.y); else if (d < 150) moveBody(W.L, e, (e.x - p.x) / d * sp * 0.5 * dt, (e.y - p.y) / d * sp * 0.5 * dt, e.r * 0.6);
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = form >= 5 ? 2.7 : 3.1; ai.n = (ai.n || 0) + 1;
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    if (form && ai.n % 2) { srcFrag(W, e, form - 1, form >= 6 ? 2 : 1); return; }
    if (ai.n % 4 === 0) { W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '不准通過。', 3); ai.hold = 0.5; startDash(W, e, 0.75, 520); return; }
    W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '分類。', 3); ai.hold = 0.8;
    W.addZone({ kind: 'bx10_slashw', team: 0, x: e.x, y: e.y, r: 210, dur: 0.7, a, upd() {} });
    ai.q.push({ t: 0.7, fn: () => { if (e.dead) return; slashArc(W, e, a, 220, e.dmg * 1.3); if (form >= 3) ai.q.push({ t: 0.35, fn: () => { if (!e.dead) slashArc(W, e, a + Math.PI, 220, e.dmg * 1.1); } }); } });
  },
  // ── 首領：印製機（標籤工廠）──
  //   印出一排排標籤牆（有缺口的長條，碰到會被貼標籤）、對全場噴標籤、兩隻印章手大力蓋下、印出新的無人機
  //   半血後「量產模式」：標籤牆多一排、印章一次蓋四個
  boss_r10printer(W, e, dt, sp) {
    const ai = e.ai, p2 = e.hp < e.maxHp * 0.5;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    runQ(ai, dt);
    if (p2 && !ai.p2) { ai.p2 = 1; ai.cd = 1.6; W.emit('bn', '量產模式', 'MASS PRODUCTION', 3); W.emit('sh', 10); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '加印。加印。加印。', 3); }
    if (ai.hold > 0) { ai.hold -= dt; return; }
    if (d > 220) seek(W, e, dt, sp, p.x, p.y);      // 大機器：慢慢逼近，不會後退
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = p2 ? 2.8 : 3.3; ai.n = (ai.n || 0) + 1;
    const m = ai.n % 4, a = Math.atan2(p.y - e.y, p.x - e.x);
    if (m === 1) {                                        // 標籤牆：垂直於你的方向印出幾排，每排留一個缺口
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '列印：標籤牆。', 3); ai.hold = 0.8;
      const rows = p2 ? 3 : 2;
      for (let r = 0; r < rows; r++) {
        const dd = -80 + r * 150, cx = p.x + Math.cos(a) * dd, cy = p.y + Math.sin(a) * dd, wa = a + Math.PI / 2, gap = W.rng.range(-200, 200);
        for (const [s0, s1] of [[-420, gap - 70], [gap + 70, 420]]) {
          if (s1 - s0 < 40) continue;
          zline(W, 'bx10_lwall', cx + Math.cos(wa) * s0, cy + Math.sin(wa) * s0, wa, s1 - s0, 40, 1.0 + r * 0.35, 2.2, e.dmg * 0.9, 0.6, 'tag');
        }
      }
    } else if (m === 2) {                                 // 噴標籤：一大把扇形的標籤彈
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '發放標籤。', 3); ai.hold = 0.6;
      const n = p2 ? 11 : 8;
      for (let i = 0; i < n; i++) ai.q.push({ t: 0.07, fn: () => { if (!e.dead) shootAt(W, e, 'b10_tag', a + (i - (n - 1) / 2) * 0.13 + W.rng.range(-0.05, 0.05), 260, e.dmg * 0.6, { r: 12, pHit: 'tag' }); } });
    } else if (m === 3) {                                 // 印章手：兩隻（量產模式四隻）巨大印章蓋下
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '核准。', 3); ai.hold = 1.0;
      const ps = W.alive(), k = p2 ? 4 : 2;
      for (let i = 0; i < k; i++) {
        const q = ps[i % ps.length], x = i === 0 ? q.x : q.x + W.rng.range(-260, 260), y = i === 0 ? q.y : q.y + W.rng.range(-200, 200);
        if (solidAt(W.L, x, y)) continue;
        W.addZone({ kind: 'bx10_stamp', team: 1, x, y, r: 175, delay: 1.2 + i * 0.25, dur: 1.6 + i * 0.25, tick: 9, dmg: e.dmg * 1.5, once: true, pHit: 'tag', aux: 2, onStart: (W2) => { W2.emit('sh', 11); wRing(W2, x, y, 420, 260, e.dmg * 0.6, W2.rng.range(0, TAU)); } });
      }
    } else {                                              // 印出新的無人機與碎紙
      W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '補貨中。', 3);
      const nd = W.enemies.filter((o) => !o.dead && o.def.id === 'r10drone').length;      // 場上無人機太多就少印一點
      for (let i = 0; i < (nd > 14 ? 0 : p2 ? 3 : 2); i++) summon(W, e, 'r10drone', i * TAU / 4 + ai.n, 140);
      summon(W, e, 'r10shred', ai.n, 180);
    }
  },
  // ── 首領：TAG（核心，最終首領）──
  //   三階段：「眼」全場掃描（被光照到太久會被貼標籤）→「手」無數分類手臂從四面八方伸出 →「本體」一張寫著「有用」的巨大標籤，用前面所有區域的屬性輪流攻擊（場上屬性跟著換）
  //   e.st：0 眼、1 手、2 本體（renderer 依此畫）
  boss_r10tag(W, e, dt, sp) {
    const ai = e.ai, hpP = e.hp / e.maxHp, ph = hpP < 0.33 ? 2 : hpP < 0.66 ? 1 : 0;
    if (!e.tgt) return;
    const p = e.tgt, d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
    runQ(ai, dt);
    if (ph !== (ai.ph || 0)) {
      ai.ph = ph; e.st = ph; ai.cd = 2.2; ai.hold = 1.6; W.emit('sh', 14);
      if (ph === 1) { W.emit('bn', '手', 'THE HANDS', 3); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '全部……歸位。', 3); }
      else { W.emit('bn', '本體', 'THE LABEL', 3); W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '我是「有用」的。……我必須是。', 3); ai.et = 0.1; }
      fxZone(W, 'bx10_relabel', e.x, e.y, 320, 1.2, { aux: 10 });
    }
    if (ph === 2 && W.ctl.setEl) {                        // 本體：每 11 秒換一種屬性（場上的屬性效果也跟著換）
      ai.et -= dt;
      if (ai.et <= 0) { ai.et = 11; if (W.ctl.erI === undefined) W.ctl.erI = W.rng.int(0, 6); W.ctl.setEl(true); }
    }
    if (ai.hold > 0) { ai.hold -= dt; return; }
    if (d > 260) seek(W, e, dt, sp, p.x, p.y);      // 不後退：TAG 一直慢慢靠過來
    e.face = p.x > e.x ? 1 : -1;
    ai.cd = (ai.cd === undefined ? 2.4 : ai.cd) - dt;
    if (ai.cd > 0) return;
    ai.cd = ph === 2 ? 2.9 : 3.3; ai.n = (ai.n || 0) + 1;
    if (ph === 0) {
      const m = ai.n % 3;
      if (m === 1) {                                      // 掃描：一道慢慢轉動的光（待在光裡會被貼標籤）
        W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '掃描中。', 3); ai.hold = 1.0; ai.cd += 1.5;
        eyeScan(W, e, Math.atan2(p.y - e.y, p.x - e.x) - 0.9, W.rng.next() < 0.5 ? 0.45 : -0.45, 4.2);
      } else if (m === 2) {                               // 凝視：朝每位玩家一道細光束
        W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '看見了。', 3); ai.hold = 0.8;
        for (const q of W.alive()) zline(W, 'bx10_beam', e.x, e.y, Math.atan2(q.y - e.y, q.x - e.x), 900, 34, 1.0, 0.35, e.dmg * 1.3, 9, 'tag');
      } else {                                            // 標籤雨＋無人機
        W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '全員，貼標。', 3);
        tagRainAt(W, 8, e.dmg * 0.9);
        for (let i = 0; i < 2; i++) summon(W, e, 'r10drone', i * Math.PI + ai.n, 160);
      }
    } else if (ph === 1) {
      const m = ai.n % 3;
      if (m === 1 || m === 2) {                           // 分類手臂：從四面八方伸向你（預警長條，伸出時把人推開）
        W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, m === 1 ? '分類。' : '歸位。', 3); ai.hold = 0.6;
        for (const q of W.alive()) {
          const k = m === 1 ? 6 : 8, a0 = W.rng.range(0, TAU);
          for (let i = 0; i < k; i++) {
            const a = a0 + i * TAU / k, sx = q.x + Math.cos(a) * 520, sy = q.y + Math.sin(a) * 520;
            armReach(W, sx, sy, a + Math.PI, 560 + (i % 2) * 40, 1.0 + (i % 2) * 0.3, e.dmg * 1.0);
          }
        }
      } else {
        W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '回收。', 3);
        const na = W.enemies.filter((o) => !o.dead && o.def.id === 'r10arm').length;
        for (let i = 0; i < (na > 10 ? 0 : 3); i++) summon(W, e, 'r10arm', i * TAU / 3 + ai.n, 200);
        summon(W, e, 'r10blank', ai.n, 240);
      }
    } else {                                              // 本體：用目前屬性那一區首領的招式；另一招是巨大標籤拍下
      const el = W.el, i = { ice: 1, fire: 2, poison: 3, gold: 4, wind: 5, earth: 6, thunder: 7 }[el];
      if (ai.n % 3 && i !== undefined) srcFrag(W, e, i, 2);
      else {
        W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '你……沒有用。', 3); ai.hold = 1.0;
        for (const q of W.alive()) W.addZone({ kind: 'bx10_stamp', team: 1, x: q.x, y: q.y, r: 190, delay: 1.3, dur: 1.7, tick: 9, dmg: e.dmg * 1.6, once: true, pHit: 'tag', aux: 3, onStart: (W2) => { W2.emit('sh', 14); wRing(W2, q.x, q.y, 520, 300, e.dmg * 0.6, W2.rng.range(0, TAU)); } });
      }
      if (ai.n % 5 === 0) { summon(W, e, 'r10judge', ai.n, 260); }
    }
  },
};

// 沙蟲女王：潛入沙中，在某位玩家腳下預警後破土
function dive(W, e) {
  const t = W.rng.pick(W.alive()) || e.tgt;
  if (!t || e.dead) return;
  W.emit('r', e.x | 0, e.y | 0, 120, 3);
  e.x = t.x; e.y = t.y; e.spawnT = 1.25; e.ai.dig = 1;
  W.emit('sp', e.x | 0, e.y | 0, e.r | 0);
  warn(W, t.x, t.y, 165, 1.2, e.dmg * 1.4);
}
// ── 區域二的共用招式 ──
// 冰面：純視覺＋踩在上面的玩家會打滑（world.playerDebuff 'ice'）
export function iceFloor(W, x, y, r, dur) {
  if (solidAt(W.L, x, y)) return null;
  return W.addZone({ kind: 'bx_icefloor', team: 0, x, y, r, dur, upd(W2, z) { if (z.t > 0.3) W2.playersIn(z.x, z.y, z.r * 0.9, (p) => W2.playerDebuff(p, 'ice')); } });
}
// 冰刺：預警圈後從地面竄出一叢冰刺
function icespikes(W, x, y, r, delay, dmg, aux) {
  return W.addZone({ kind: 'bx_spikes', team: 1, x, y, r, delay, dur: delay + 0.9, tick: 9, dmg, once: true, pHit: 'slow', aux, onStart: (W2) => { W2.emit('sh', 3); fxZone(W2, 'bx_snow', x, y, r * 1.1, 0.6); } });
}
// 貨櫃：從天而降，落地炸開、留下一片冰面
function container(W, x, y, r, delay, dmg) {
  return W.addZone({ kind: 'bx_container', team: 1, x, y, r, delay, dur: delay + 1.6, tick: 9, dmg, once: true, aux: 4,
    onStart: (W2) => { W2.emit('sh', 9); fxZone(W2, 'bx_shock', x, y, r * 1.5, 0.5, { aux: 4 }); fxZone(W2, 'bx_crack', x, y, r * 0.9, 2.2); fxZone(W2, 'bx_snow', x, y, r * 1.2, 0.8); iceFloor(W2, x, y, r * 1.1, 6); } });
}
// 冰凍全場：以首領為中心鋪滿冰面
function freezeField(W, e, dur) { for (let i = 0; i < 9; i++) { const a = i * TAU / 8, d = i ? 320 : 0; iceFloor(W, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, 230, dur); } }
// 前代成員冰像：圍在首領周圍
function statues(W, e, n) {
  W.emit('t', e.x | 0, (e.y - e.r * 3) | 0, '前代成員被封在冰裡了！', 3);
  for (let i = 0; i < n; i++) { const a = i * TAU / n + (e.ai.n || 0); for (const d of [300, 230, 380]) { const x = e.x + Math.cos(a) * d, y = e.y + Math.sin(a) * d; if (!solidAt(W.L, x, y)) { spawnEnemy(W, 'r2statue', x, y, { zone: e.zone, noDrop: true }); break; } } }
}
// ── 區域三的共用招式 ──
// 燃燒地面：短暫預警後起火，站在上面每 0.5 秒受傷並燃燒（場上區域太多時就不再生成，避免拖慢）
export function burnFloor(W, x, y, r, dur, dmg) {
  if (W.zones.length > 260 || solidAt(W.L, x, y)) return null;
  return W.addZone({ kind: 'bx_burn', team: 1, x, y, r, delay: 0.35, dur: dur + 0.35, tick: 0.5, dmg, pHit: 'burn' });
}
// 熔岩溝：一直存在的熔岩池（地圖機關）
export function lavaPool(W, x, y, r, dmg) { return W.addZone({ kind: 'bx_lava', team: 1, x, y, r, delay: 0, dur: 1e6, tick: 0.5, dmg, pHit: 'burn' }); }
// 輸送帶：從 (x, y) 往 a 方向（只用上下左右）延伸 len，站在上面的玩家與地面的怪會被往前送
export function belt(W, x, y, a, len, dur, spd, kind) {
  const d = ((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4; a = d * Math.PI / 2;
  const ca = Math.round(Math.cos(a)), sa = Math.round(Math.sin(a)), w = 78;
  return W.addZone({ kind: kind || 'bx_belt', team: 0, x, y, a, len, w, r: len, dur, spd: spd || 130, upd(W2, z, dt) {
    for (const p of W2.players) { if (p.down || p.gone) continue; const dx = p.x - z.x, dy = p.y - z.y, t = dx * ca + dy * sa; if (t >= -8 && t <= z.len && Math.abs(-dx * sa + dy * ca) <= w / 2) W2.playerDebuff(p, 'belt', d, z.spd); }
    W2.hash.query(z.x + ca * z.len / 2, z.y + sa * z.len / 2, z.len / 2 + w, (e) => { if (e.dead || e.def.boss || e.def.fly || e.def.structure || e.spawnT > 0) return; const dx = e.x - z.x, dy = e.y - z.y, t = dx * ca + dy * sa; if (t >= 0 && t <= z.len && Math.abs(-dx * sa + dy * ca) <= w / 2) moveBody(W2.L, e, ca * z.spd * 0.8 * dt, sa * z.spd * 0.8 * dt, e.r * 0.6); });
  } });
}
// 噴火：短距離的火焰錐（預警後持續噴一下）
function flame(W, x, y, a, len, w, delay, dur, dmg) { if (W.zones.length > 260) return null; return W.addZone({ kind: 'bx_flame', team: 1, x, y, a, len, w, delay, dur: delay + dur, tick: 0.35, dmg, pHit: 'burn', aux: 7 }); }
// 炸藥：丟出去（預警圈）落地爆炸，留下一片火
function dynamite(W, e, x, y, r, delay, dmg) {
  if (solidAt(W.L, x, y)) return null;
  return W.addZone({ kind: 'bx_dyn', team: 1, x, y, r, delay, dur: delay + 0.3, tick: 9, dmg, once: true, pHit: 'burn', aux: 7, sx: e.x, sy: e.y,
    onStart: (W2) => { W2.emit('sh', Math.min(9, 3 + r / 30)); fxZone(W2, 'bx_burst', x, y, r * 1.4, 0.5, { aux: 7 }); fxZone(W2, 'bx_smoke', x, y, r * 1.1, 0.9); burnFloor(W2, x, y, r * 0.7, 3.5, dmg * 0.2); } });
}
// 液壓板：從天而降壓在地上（落地震裂地面、冒蒸汽）
function press(W, x, y, r, delay, dmg) {
  return W.addZone({ kind: 'bx_press', team: dmg ? 1 : 0, x, y, r, delay, dur: delay + 1.3, tick: 9, dmg, once: true, aux: 7,
    onStart: (W2) => { W2.emit('sh', 9); fxZone(W2, 'bx_shock', x, y, r * 1.5, 0.5, { aux: 7 }); fxZone(W2, 'bx_crack', x, y, r * 0.9, 2.2); fxZone(W2, 'bx_smoke', x, y, r * 1.2, 0.9); } });
}
// 熔渣隕石：預警後落下，炸開並留下燃燒地面
function meteor(W, e, x, y, r, delay, dmg) {
  if (solidAt(W.L, x, y)) return null;
  return W.addZone({ kind: 'bx_meteor', team: 1, x, y, r, delay, dur: delay + 0.4, tick: 9, dmg, once: true, pHit: 'burn', aux: 7,
    onStart: (W2) => { W2.emit('sh', 4); fxZone(W2, 'bx_burst', x, y, r * 1.3, 0.5, { aux: 7 }); burnFloor(W2, x, y, r * 0.8, 4, dmg * 0.2); } });
}
// 保持距離並繞著玩家橫移（遠程精英用）
function strafe(W, e, dt, sp, p, near, far) {
  const d = Math.hypot(p.x - e.x, p.y - e.y) || 1;
  if (d > far) seek(W, e, dt, sp, p.x, p.y);
  else if (d < near) { const s = e.id % 2 ? 1 : -1; moveBody(W.L, e, (-(p.y - e.y) / d * s * 0.8 - (p.x - e.x) / d * 0.35) * sp * dt, ((p.x - e.x) / d * s * 0.8 - (p.y - e.y) / d * 0.35) * sp * dt, e.r * 0.6); }
  else { const s = e.id % 2 ? 1 : -1; moveBody(W.L, e, -(p.y - e.y) / d * s * 0.5 * sp * dt, (p.x - e.x) / d * s * 0.5 * sp * dt, e.r * 0.6); }
  e.face = p.x > e.x ? 1 : -1;
}
// ── 區域四的共用招式 ──
// 毒地：短暫預警後冒出一灘毒，站在上面每 0.5 秒受傷並中毒（場上區域太多時就不再生成）
export function toxFloor(W, x, y, r, dur, dmg) {
  if (W.zones.length > 260 || solidAt(W.L, x, y)) return null;
  return W.addZone({ kind: 'bx_tox', team: 1, x, y, r, delay: 0.35, dur: dur + 0.35, tick: 0.5, dmg, pHit: 'tox' });
}
// 毒沼：較大、會讓人走不動的沼澤（地圖機關用 dur 很長；首領也會冒出短暫的）
export function bogPool(W, x, y, r, dmg, dur) {
  if (W.zones.length > 260 || solidAt(W.L, x, y)) return null;
  return W.addZone({ kind: 'bx_bog', team: 1, x, y, r, delay: dur > 1e5 ? 0 : 0.5, dur: dur || 1e6, tick: 0.5, dmg, pHit: 'tox', slowP: 0.35 });
}
// 毒霧：會慢慢飄動的一團霧；wrap = 1 時碰到地圖邊緣會反彈（地圖機關，一直存在）
export function smog(W, x, y, r, dur, vx, vy, dmg, wrap) {
  if (W.zones.length > 260) return null;
  return W.addZone({ kind: 'bx_smog', team: 1, x, y, r, delay: 0.6, dur, tick: 0.5, dmg, pHit: 'tox', upd(W2, z, dt) {
    z.x += vx * dt; z.y += vy * dt;
    if (z.t >= z.delay) { z.tk -= dt; if (z.tk <= 0) { z.tk += z.tick; W2.zoneTick(z); } }      // 有 upd 的區域不會自動結算傷害，這裡自己算
    if (wrap) { if (z.x < 80 || z.x > W2.L.pxW - 80) { vx = -vx; z.x = Math.max(80, Math.min(W2.L.pxW - 80, z.x)); } if (z.y < 80 || z.y > W2.L.pxH - 80) { vy = -vy; z.y = Math.max(80, Math.min(W2.L.pxH - 80, z.y)); } }
  } });
}
// 噴灑：短距離的毒霧錐
function spray(W, x, y, a, len, w, delay, dur, dmg) { if (W.zones.length > 260) return null; return W.addZone({ kind: 'bx_spray', team: 1, x, y, a, len, w, delay, dur: delay + dur, tick: 0.35, dmg, pHit: 'tox', aux: 1 }); }
// 毒桶：丟出去（預警圈）落地破裂，留下一灘毒
function barrel(W, e, x, y, r, delay, dmg) {
  if (solidAt(W.L, x, y)) return null;
  return W.addZone({ kind: 'bx_barrel', team: 1, x, y, r, delay, dur: delay + 0.3, tick: 9, dmg, once: true, pHit: 'tox', aux: 1, sx: e.x, sy: e.y,
    onStart: (W2) => { W2.emit('sh', Math.min(8, 3 + r / 30)); fxZone(W2, 'bx_splash', x, y, r * 1.5, 0.6); toxFloor(W2, x, y, r * 0.8, 4.5, dmg * 0.18); } });
}
// 觸手：腳下預警後從地裡竄出拍下
function tentacle(W, x, y, r, delay, dmg) {
  if (solidAt(W.L, x, y) || W.zones.length > 260) return null;
  return W.addZone({ kind: 'bx_tent', team: 1, x, y, r, delay, dur: delay + 0.8, tick: 9, dmg, once: true, pHit: 'tox', aux: 1,
    onStart: (W2) => { W2.emit('sh', 4); fxZone(W2, 'bx_splash', x, y, r * 1.3, 0.5); } });
}
// 灰燼巨拳：從天而降砸在地上，炸出灰雲
function fist(W, x, y, r, delay, dmg) {
  if (solidAt(W.L, x, y)) return null;
  return W.addZone({ kind: 'bx_afist', team: 1, x, y, r, delay, dur: delay + 0.9, tick: 9, dmg, once: true, aux: 1,
    onStart: (W2) => { W2.emit('sh', 8); fxZone(W2, 'bx_crack', x, y, r * 0.9, 2.2); fxZone(W2, 'bx_ashpuff', x, y, r * 1.4, 0.9); } });
}
// 淨化環：圓環形的毒區（r 內緣到 r + w 外緣），gap 方向留一個缺口可以躲
function purgeRing(W, x, y, r, w, gap, delay, dmg) {
  return W.addZone({ kind: 'bx_ring', team: 1, x, y, r: r + w, w, a: gap, delay, dur: delay + 0.5, tick: 9, dmg: 0, aux: 1,
    upd: (W2, z) => {
      if (z.started || z.t < z.delay) return;
      z.started = true; W2.emit('sh', 6);
      for (const p of W2.alive()) {
        const d = Math.hypot(p.x - x, p.y - y), da = Math.abs(((Math.atan2(p.y - y, p.x - x) - gap) % TAU + TAU * 1.5) % TAU - Math.PI);
        if (d >= r - 14 && d <= r + w + 14 && da > 0.42) { W2.damagePlayer(p, dmg); W2.playerDebuff(p, 'tox'); W2.playerDebuff(p, 'tox'); }
      }
    } });
}
// ── 區域五的共用招式 ──
// 法槌：從天上砸下來（預警圈），落地炸開會鍍金
function gavel(W, x, y, r, delay, dmg) {
  if (solidAt(W.L, x, y) || W.zones.length > 260) return null;
  return W.addZone({ kind: 'bx_gavel', team: 1, x, y, r, delay, dur: delay + 0.7, tick: 9, dmg, once: true, pHit: 'gild', aux: 2,
    onStart: (W2) => { W2.emit('sh', Math.min(9, 3 + r / 30)); fxZone(W2, 'bx_glint', x, y, r * 1.5, 0.55); fxZone(W2, 'bx_crack', x, y, r * 0.9, 2); } });
}
// 金幣 / 金條：從天上掉下來
function coinDrop(W, x, y, r, delay, dmg) {
  if (solidAt(W.L, x, y) || W.zones.length > 260) return null;
  return W.addZone({ kind: 'bx_coin', team: 1, x, y, r, delay, dur: delay + 0.4, tick: 9, dmg, once: true, aux: 2, onStart: (W2) => fxZone(W2, 'bx_glint', x, y, r * 1.3, 0.4) });
}
function barDrop(W, x, y, r, delay, dmg) {
  if (solidAt(W.L, x, y) || W.zones.length > 260) return null;
  return W.addZone({ kind: 'bx_bar', team: 1, x, y, r, delay, dur: delay + 0.6, tick: 9, dmg, once: true, pHit: 'gild', aux: 2,
    onStart: (W2) => { W2.emit('sh', 4); fxZone(W2, 'bx_glint', x, y, r * 1.5, 0.5); } });
}
// 地圖機關（區域五）：金幣噴泉（每隔一陣子往四周灑金幣）、展示櫃雷射（固定位置，預警後開一陣子再關掉）
export function coinFountain(W, x, y, dmg) {
  return W.addZone({ kind: 'bx_fount', team: 0, x, y, r: 70, dur: 1e6, upd(W2, z, dt) {
    z.cd = (z.cd === undefined ? W2.rng.range(2, 6) : z.cd) - dt;
    if (z.cd > 0) return;
    z.cd = W2.rng.range(6.5, 8.5); fxZone(W2, 'bx_glint', x, y, 140, 0.6);
    for (let i = 0; i < 6; i++) { const a = W2.rng.range(0, TAU), r = W2.rng.range(100, 270); coinDrop(W2, x + Math.cos(a) * r, y + Math.sin(a) * r, 55, 1.3, dmg); }
  } });
}
export function laserPost(W, x, y, a, len, dmg) {
  return W.addZone({ kind: 'bx_post', team: 0, x, y, r: 30, a, len, dur: 1e6, upd(W2, z, dt) {
    z.cd = (z.cd === undefined ? W2.rng.range(1, 5) : z.cd) - dt;
    if (z.cd > 0) return;
    z.cd = 6; W2.addZone({ kind: 'bx_laser', team: 1, x, y, a, len, w: 24, delay: 1.4, dur: 3.2, tick: 0.5, dmg, aux: 0 });
  } });
}
// 出價台：倒數後爆開（會鍍金）
function bidPlate(W, x, y, r, delay, dmg) {
  if (solidAt(W.L, x, y) || W.zones.length > 260) return null;
  return W.addZone({ kind: 'bx_bid', team: 1, x, y, r, delay, dur: delay + 0.4, tick: 9, dmg, once: true, pHit: 'gild', aux: 2,
    onStart: (W2) => { W2.emit('sh', 4); fxZone(W2, 'bx_glint', x, y, r * 1.5, 0.5); } });
}
// 凝視光束：從首領身上射出，發動後慢慢轉動（spin 弧度 / 秒），照到的人會鍍金
function gazeBeam(W, e, a, spin, delay, dur, dmg) {
  return W.addZone({ kind: 'bx_gaze', team: 1, x: e.x, y: e.y - e.r * 0.6, a, len: 900, w: 70, delay, dur: delay + dur, tick: 0.25, dmg, pHit: 'gild', aux: 2,
    upd(W2, z, dt) {
      z.x = e.x; z.y = e.y - e.r * 0.6;
      if (z.t < z.delay) return;
      z.a += spin * dt; z.tk -= dt;
      if (z.tk <= 0) { z.tk += z.tick; W2.zoneTick(z); }
    } });
}
// 雙翼橫掃：先在身邊砸一圈，接著外圈一道金色的環（留一個缺口）
function wingSweep(W, e, delay) {
  bwarn(W, e.x, e.y, 260, delay, e.dmg * 1.3, 2, 10);
  const x = e.x, y = e.y, p = e.tgt;
  goldRing(W, x, y, 290, 190, p ? Math.atan2(p.y - y, p.x - x) + Math.PI : 0, delay + 0.55, e.dmg * 1.1);
}
// 金色圓環（r 內緣到 r + w 外緣），gap 方向留一個缺口
function goldRing(W, x, y, r, w, gap, delay, dmg) {
  return W.addZone({ kind: 'bx_gring', team: 1, x, y, r: r + w, w, a: gap, delay, dur: delay + 0.5, tick: 9, dmg: 0, aux: 2,
    upd: (W2, z) => {
      if (z.started || z.t < z.delay) return;
      z.started = true; W2.emit('sh', 7);
      for (const p of W2.alive()) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d >= r - 14 && d <= r + w + 14 && Math.abs(angDiff(Math.atan2(p.y - y, p.x - x), gap)) > 0.5) { W2.damagePlayer(p, dmg); W2.playerDebuff(p, 'gild'); }
      }
    } });
}
// 雷射網格：以目標為中心，先橫的一排、再直的一排
function laserGrid(W, e, p, n, delay, dmg) {
  const gap = 170, cx = p.x, cy = p.y;
  for (let k = 0; k < 2; k++) {
    const vert = (k + (e.ai.n | 0)) % 2;
    e.ai.q.push({ t: k ? 0.9 : 0, fn: () => {
      for (let i = 0; i < n; i++) {
        const o = (i - (n - 1) / 2) * gap + (k ? gap / 2 : 0);
        const x = vert ? cx + o : cx - 900, y = vert ? cy - 900 : cy + o;
        W.addZone({ kind: 'bx_laser', team: 1, x, y, a: vert ? Math.PI / 2 : 0, len: 1800, w: 30, delay, dur: delay + 0.9, tick: 9, dmg, aux: 0, onStart: i ? null : (W2) => W2.emit('sh', 5) });
      }
    } });
  }
}
// 成交：全場重砸，只有幾座拍賣台上是安全的
function deal(W, e) {
  W.emit('bn', '成交！', 'SOLD!', 3); W.emit('sh', 6);
  const safe = [], ps = W.alive();
  for (let i = 0; i < 3; i++) {
    const q = ps[i % Math.max(1, ps.length)] || e, a = W.rng.range(0, TAU), r = W.rng.range(220, 380);
    let x = q.x + Math.cos(a) * r, y = q.y + Math.sin(a) * r;
    if (solidAt(W.L, x, y)) { x = q.x; y = q.y; }
    safe.push([x, y]);
    fxZone(W, 'bx_safe', x, y, 110, 2.9);
  }
  W.addZone({ kind: 'bx_deal', team: 1, x: e.x, y: e.y, r: 2000, delay: 2.6, dur: 3.2, tick: 9, dmg: 0, aux: 2,
    upd: (W2, z) => {
      if (z.started || z.t < z.delay) return;
      z.started = true; W2.emit('sh', 16); fxZone(W2, 'bx_glint', e.x, e.y, 700, 0.8);
      for (const p of W2.alive()) if (!safe.some(([x, y]) => Math.hypot(p.x - x, p.y - y) < 120)) { W2.damagePlayer(p, e.dmg * 2.0); W2.playerDebuff(p, 'gild'); W2.playerDebuff(p, 'gild'); }
    } });
}
// ── 區域六的共用招式 ──
// 扇形聲波（a 方向、arc 張角）：預警後發動，打中的人受傷、往外推、疊風蝕。w 送張角 ×100 給客戶端畫
function sonicCone(W, x, y, a, r, arc, delay, dmg, push, kind) {
  return W.addZone({ kind: kind || 'bx6_cone', team: 1, x, y, r, a, w: Math.round(arc * 100), delay, dur: delay + 0.45, tick: 9, dmg: 0, aux: 4,
    upd(W2, z) {
      if (z.started || z.t < z.delay) return; z.started = true;
      for (const p of W2.alive()) {
        const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1;
        if (d < r + 12 && Math.abs(angDiff(Math.atan2(dy, dx), a)) < arc / 2) { W2.damagePlayer(p, dmg); W2.playerDebuff(p, 'wind'); if (push) W2.playerDebuff(p, 'shove', dx / d * push, dy / d * push); }
      }
    } });
}
// 往外擴的聲波環（寬約 40）：每個人只會被同一圈打到一次；gap 方向留一個缺口
function sonicRing(W, x, y, r1, spd, dmg, o) {
  if (W.zones.length > 260) return null;
  const hit = new Set();
  return W.addZone({ kind: 'bx6_ring', team: 1, x, y, r: 30, w: 40, a: o.gap === undefined ? 0 : o.gap, len: o.gap === undefined ? 0 : 1, delay: 0, dur: r1 / spd, tick: 9, dmg: 0, aux: 4,
    upd(W2, z) {
      z.r = 30 + spd * z.t;
      for (const p of W2.alive()) {
        if (hit.has(p)) continue;
        const dd = Math.hypot(p.x - x, p.y - y);
        if (Math.abs(dd - z.r) < 24 && !(o.gap !== undefined && Math.abs(angDiff(Math.atan2(p.y - y, p.x - x), o.gap)) < 0.42)) { hit.add(p); W2.damagePlayer(p, dmg); W2.playerDebuff(p, 'wind'); }
      }
    } });
}
// 聲波砲：一整條直線（預警後發動）
function sonicBeam(W, x, y, a, len, w, delay, dmg) {
  if (W.zones.length > 260) return null;
  return W.addZone({ kind: 'bx6_beam', team: 1, x, y, a, len, w, delay, dur: delay + 0.5, tick: 9, dmg, once: true, pHit: 'wind', aux: 4, onStart: (W2) => W2.emit('sh', 5) });
}
// 一陣爆風：周圍的人受傷並被往外吹
function gustBurst(W, x, y, r, dmg, push) {
  fxZone(W, 'bx6_burst', x, y, r, 0.5, { aux: 4 });
  for (const p of W.alive()) { const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1; if (d < r + 12) { W.damagePlayer(p, dmg); W.playerDebuff(p, 'wind'); W.playerDebuff(p, 'shove', dx / d * push, dy / d * push); } }
}
// 天線兵插的天線：周圍的怪加速（8 秒）
function antenna(W, x, y, dur) {
  if (solidAt(W.L, x, y) || W.zones.length > 250) return;
  W.addZone({ kind: 'bx6_ant', team: 0, x, y, r: 180, dur, upd(W2, z, dt) { z.cd = (z.cd || 0) - dt; if (z.cd > 0) return; z.cd = 0.5; W2.hash.query(x, y, 180, (o) => { if (!o.dead && !o.def.boss && !o.def.structure) o.hasteT = Math.max(o.hasteT || 0, 0.6); }); } });
}
// 指揮台主任的廣播：周圍的怪攻擊力 ×mul（最多 24 隻）；結束時還原
function broadcast(W, e, r, dur, mul) {
  const got = [];
  W.hash.query(e.x, e.y, r, (o) => { if (o !== e && !o.dead && !o.def.boss && !o.r6amp && got.length < 24) { o.r6amp = 1; o.dmg *= mul; got.push(o); } });
  W.addZone({ kind: 'bx6_cast', team: 0, x: e.x, y: e.y, r, dur: 0.9, aux: 4, upd() {} });
  for (const o of got) fxZone(W, 'bx6_amp', o.x, o.y, o.r * 2, dur, { follow: o, aux: 4 });
  W.addZone({ kind: 'e_warn', team: 0, x: e.x, y: e.y, r: 1, dur, delay: 99, upd() {}, onEnd: () => { for (const o of got) if (o.r6amp) { o.r6amp = 0; o.dmg /= mul; } } });
}
// 插播的跑馬燈：在目標上下排出幾排字幕，從畫面一側滑到另一側（排與排之間有空隙）
function ticker(W, e, q, k, dmg) {
  const dir = (k + (e.ai.n | 0)) % 2 ? 1 : -1, off = W.rng.range(-30, 30);
  for (let row = -2; row <= 2; row++) {
    const y = q.y + off + row * 120 + (k % 2) * 60, x0 = q.x - dir * 700;
    for (let i = 0; i < 6; i++) W.shoot(null, { kind: 'b6_txt', team: 1, x: x0 - dir * i * 34, y, a: dir > 0 ? 0 : Math.PI, speed: 300, dmg, life: 5.2, r: 13, pHit: 'wind' });
  }
}
// 龍捲風：慢慢追最近的玩家（chase）或亂晃，把附近的人往中心捲，中心會受傷並疊風蝕
export function tornado(W, x, y, dur, dmg, chase) {
  if (solidAt(W.L, x, y) || W.zones.length > 250) return null;
  return W.addZone({ kind: 'bx6_tornado', team: 1, x, y, r: 70, dur, tick: 0.5, dmg, aux: 4, vx: 0, vy: 0,
    upd(W2, z, dt) {
      z.ct = (z.ct || 0) - dt;
      if (z.ct <= 0) {
        z.ct = chase ? 0.4 : W2.rng.range(1.5, 3);
        const q = chase ? W2.nearestPlayer(z.x, z.y, true) : null;
        const a = q ? Math.atan2(q.y - z.y, q.x - z.x) + W2.rng.range(-0.5, 0.5) : W2.rng.range(0, TAU), v = chase ? 85 : 55;
        z.vx = Math.cos(a) * v; z.vy = Math.sin(a) * v;
      }
      const nx = z.x + z.vx * dt, ny = z.y + z.vy * dt;
      if (solidAt(W2.L, nx, ny) || nx < 80 || ny < 80 || nx > W2.L.pxW - 80 || ny > W2.L.pxH - 80) { z.vx = -z.vx; z.vy = -z.vy; } else { z.x = nx; z.y = ny; }
      z.pk = (z.pk || 0) - dt;
      if (z.pk <= 0) { z.pk = 0.1; for (const p of W2.alive()) { const dx = z.x - p.x, dy = z.y - p.y, d = Math.hypot(dx, dy) || 1; if (d < 220 && d > 24) W2.playerDebuff(p, 'pull', dx / d * 85, dy / d * 85); } }
      if (z.t < 0.6) return;
      z.tk -= dt; if (z.tk <= 0) { z.tk += z.tick; W2.playersIn(z.x, z.y, z.r, (p) => { W2.damagePlayer(p, z.dmg); W2.playerDebuff(p, 'wind'); }); }
    } });
}
// 落雷：預警圈 → 一道閃電劈下
function bolt(W, x, y, r, delay, dmg) {
  if (solidAt(W.L, x, y) || W.zones.length > 260) return null;
  return W.addZone({ kind: 'bx6_bolt', team: 1, x, y, r, delay, dur: delay + 0.45, tick: 9, dmg, once: true, pHit: 'wind', aux: 4, onStart: (W2) => W2.emit('sh', 3) });
}
// 購物台丟的商品：從天上掉下來
function boxDrop(W, x, y, r, delay, dmg) {
  if (solidAt(W.L, x, y) || W.zones.length > 260) return null;
  return W.addZone({ kind: 'bx6_box', team: 1, x, y, r, delay, dur: delay + 0.6, tick: 9, dmg, once: true, aux: 4, onStart: (W2) => W2.emit('sh', 3) });
}
// 尖塔斷裂（氣象官第三階段）：先放幾塊會飄的碎片平台，再蓋上「虛空」：預警 2.5 秒後開始，站在平台外每 0.5 秒受傷；吹 9 秒、停 5 秒，一直循環到首領倒下
function shatter(W, e) {
  const dmg = e.dmg * 0.2, plats = [];
  W.addZone({ kind: 'bx6_void', team: 0, x: e.x, y: e.y, r: 2400, dur: 1e6, aux: 0,
    upd(W2, z, dt) {
      if (e.dead) { z.dead = true; for (const q of plats) q.dead = true; return; }
      const c = z.t % 14;                                 // 0–2.5 預警、2.5–11.5 虛空、11.5–14 休息
      z.aux = c < 2.5 ? 1 : c < 11.5 ? 2 : 0;
      if (z.aux !== 2) return;
      z.tk -= dt; if (z.tk > 0) return; z.tk = 0.5;
      for (const p of W2.alive()) if (!plats.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < q.r - 6)) { W2.damagePlayer(p, dmg); W2.playerDebuff(p, 'wind'); }
    } });
  const ps = W.alive(), n = Math.max(4, ps.length + 2);
  for (let i = 0; i < n; i++) {
    const q = ps[i % Math.max(1, ps.length)] || e, near = i < ps.length;
    let x = q.x, y = q.y;
    if (!near) for (let k = 0; k < 12; k++) { const a = W.rng.range(0, TAU), r = W.rng.range(260, 480); x = q.x + Math.cos(a) * r; y = q.y + Math.sin(a) * r; if (!solidAt(W.L, x, y)) break; x = q.x; y = q.y; }
    const a = W.rng.range(0, TAU);
    plats.push(W.addZone({ kind: 'bx6_plat', team: 0, x, y, r: 150, dur: 1e6, aux: 4, vx: Math.cos(a) * 28, vy: Math.sin(a) * 28,
      upd(W2, z, dt) {
        const nx = z.x + z.vx * dt, ny = z.y + z.vy * dt;
        if (solidAt(W2.L, nx, ny) || nx < 160 || ny < 160 || nx > W2.L.pxW - 160 || ny > W2.L.pxH - 160) { z.vx = -z.vx; z.vy = -z.vy; } else { z.x = nx; z.y = ny; }
        if (W2.wind && W2.wind.st === 2) { const wx = z.x + W2.wind.vx * 0.25 * dt, wy = z.y + W2.wind.vy * 0.25 * dt; if (!solidAt(W2.L, wx, wy) && wx > 160 && wy > 160 && wx < W2.L.pxW - 160 && wy < W2.L.pxH - 160) { z.x = wx; z.y = wy; } }
      } }));
  }
}
// 地圖機關（區域六）：強風帶（一條長帶子，定時沿帶子方向吹，預警時地上的箭頭亮起；把玩家和怪一起推）
//   aux：0 停、1 預警、2 吹；a 是吹的方向（每輪可能反過來）
export function windBand(W, x, y, a, len, w, spd) {
  const cx = x + Math.cos(a) * len / 2, cy = y + Math.sin(a) * len / 2;
  return W.addZone({ kind: 'bx6_band', team: 0, x, y, a, len, w, dur: 1e6, aux: 0,
    upd(W2, z, dt) {
      z.ct = (z.ct === undefined ? W2.rng.range(1, 5) : z.ct) - dt;
      if (z.ct <= 0) {
        if (z.aux === 0) { z.aux = 1; z.ct = 1.4; if (W2.rng.next() < 0.5) { z.x += Math.cos(z.a) * z.len; z.y += Math.sin(z.a) * z.len; z.a += Math.PI; } }
        else if (z.aux === 1) { z.aux = 2; z.ct = 3.2; }
        else { z.aux = 0; z.ct = W2.rng.range(3.5, 5.5); }
      }
      if (z.aux !== 2) return;
      const ca = Math.cos(z.a), sa = Math.sin(z.a), vx = ca * spd, vy = sa * spd;
      const inside = (px, py) => { const dx = px - z.x, dy = py - z.y, t = dx * ca + dy * sa; return t >= -10 && t <= z.len + 10 && Math.abs(-dx * sa + dy * ca) <= z.w / 2; };
      for (const p of W2.alive()) if (inside(p.x, p.y)) W2.playerDebuff(p, 'pull', vx, vy);
      W2.hash.query(cx, cy, len / 2 + w, (e) => { if (e.dead || e.def.boss || e.def.structure || !inside(e.x, e.y)) return; if (e.def.fly) { e.x += vx * dt; e.y += vy * dt; } else moveBody(W2.L, e, vx * dt, vy * dt, e.r * 0.6); });
    } });
}
// 喇叭牆：定時朝一個方向發出一道寬聲波（預警 1.2 秒），打中的人受傷、被往前推、疊風蝕
export function speakerWall(W, x, y, a, dmg) {
  return W.addZone({ kind: 'bx6_spk', team: 0, x, y, r: 34, a, dur: 1e6, upd(W2, z, dt) {
    z.cd = (z.cd === undefined ? W2.rng.range(1, 5) : z.cd) - dt;
    if (z.cd > 0) return;
    z.cd = W2.rng.range(6, 7.5);
    const ca = Math.cos(a), sa = Math.sin(a), len = 460, w = 170;
    W2.addZone({ kind: 'bx6_blast', team: 1, x: x + ca * 20, y: y + sa * 20, a, len, w, delay: 1.2, dur: 1.7, tick: 9, dmg: 0, aux: 4,
      upd(W3, b) {
        if (b.started || b.t < b.delay) return; b.started = true;
        for (const p of W3.alive()) { const dx = p.x - b.x, dy = p.y - b.y, t = dx * ca + dy * sa; if (t >= 0 && t <= len && Math.abs(-dx * sa + dy * ca) <= w / 2 + 10) { W3.damagePlayer(p, dmg); W3.playerDebuff(p, 'wind'); W3.playerDebuff(p, 'shove', ca * 560, sa * 560); } }
      } });
  } });
}
// ── 區域七的共用招式（土屬性：damagePlayer 會自動疊碎甲）──
// 線網：踩到緩速（8 秒）
function webZone(W, x, y, r, dur) {
  if (solidAt(W.L, x, y) || W.zones.length > 240) return null;
  let n = 0; for (const z of W.zones) if (z.kind === 'bx7_web' && !z.dead && ++n >= 10) return null;      // 全場最多 10 張網
  return W.addZone({ kind: 'bx7_web', team: 0, x, y, r, dur, aux: 7, upd(W2, z) { if (z.t > 0.3) W2.playersIn(z.x, z.y, z.r * 0.9, (p) => W2.playerDebuff(p, 'web')); } });
}
// 孢子雲：緩速並慢慢扣血（蘑菇孢子死掉時放出）
export function sporeCloud(W, x, y, r, dur, dmg) {
  if (W.zones.length > 240) return null;
  return W.addZone({ kind: 'bx7_spore', team: 1, x, y, r, dur, tick: 0.5, dmg, aux: 7, upd(W2, z, dt) { z.tk -= dt; if (z.tk > 0) return; z.tk += z.tick; W2.playersIn(z.x, z.y, z.r, (p) => { W2.damagePlayer(p, z.dmg); W2.playerDebuff(p, 'web'); }); } });
}
// 落石：預警圈 → 一顆石頭砸下來
function rockDrop(W, x, y, r, delay, dmg) {
  if (solidAt(W.L, x, y) || W.zones.length > 260) return null;
  return W.addZone({ kind: 'bx7_rock', team: 1, x, y, r, delay, dur: delay + 0.6, tick: 9, dmg, once: true, aux: 7, onStart: (W2) => { W2.emit('sh', 3); fxZone(W2, 'bx7_dust', x, y, r * 1.1, 0.7, { aux: 7 }); } });
}
// 石碑：同落石，但砸下來後立在原地一陣子（純視覺），並震出一小圈衝擊
function tablet(W, x, y, r, delay, dmg) {
  if (solidAt(W.L, x, y) || W.zones.length > 260) return null;
  return W.addZone({ kind: 'bx7_tablet', team: 1, x, y, r, delay, dur: delay + 3.5, tick: 9, dmg, once: true, aux: 7, onStart: (W2) => { W2.emit('sh', 4); fxZone(W2, 'bx7_dust', x, y, r * 1.2, 0.7, { aux: 7 }); } });
}
// 根刺：預警圈後冒出一叢根刺；root 秒數內被絆住（定身）
function spikes(W, x, y, r, delay, dmg, root, small) {
  if (solidAt(W.L, x, y) || W.zones.length > 260) return null;
  return W.addZone({ kind: 'bx7_spike', team: 1, x, y, r, delay, dur: delay + 0.9, tick: 9, dmg: 0, aux: 7, w: small ? 1 : 0,
    upd(W2, z) {
      if (z.started || z.t < z.delay) return; z.started = true;
      W2.playersIn(x, y, r, (p) => { W2.damagePlayer(p, dmg); if (root) W2.playerDebuff(p, 'root', root); });
    } });
}
// 裂地：從 (x, y) 沿 a 裂出一道長條，預警後噴出岩漿光
function fissure(W, x, y, a, len, w, delay, dmg) {
  if (W.zones.length > 260) return null;
  return W.addZone({ kind: 'bx7_fissure', team: 1, x, y, a, len, w, delay, dur: delay + 0.7, tick: 9, dmg, once: true, aux: 7, onStart: (W2) => W2.emit('sh', 4) });
}
// 地震波：一圈往外擴（寬約 44），每個人只被同一圈打到一次；gap 方向留缺口
function quakeRing(W, x, y, r1, spd, dmg, gap) {
  if (W.zones.length > 260) return null;
  const hit = new Set();
  return W.addZone({ kind: 'bx7_quake', team: 1, x, y, r: 30, w: 44, a: gap, len: 1, delay: 0, dur: r1 / spd, tick: 9, dmg: 0, aux: 7,
    upd(W2, z) {
      z.r = 30 + spd * z.t;
      for (const p of W2.alive()) {
        if (hit.has(p) || p.jump) continue;
        const dd = Math.hypot(p.x - x, p.y - y);
        if (Math.abs(dd - z.r) < 26 && Math.abs(angDiff(Math.atan2(p.y - y, p.x - x), gap)) > 0.42) { hit.add(p); W2.damagePlayer(p, dmg); }
      }
    } });
}
// 根鞭：前方大扇形橫掃，打中的人被甩開
function rootWhip(W, x, y, a, r, arc, delay, dmg) {
  return W.addZone({ kind: 'bx7_whip', team: 1, x, y, r, a, w: Math.round(arc * 100), delay, dur: delay + 0.5, tick: 9, dmg: 0, aux: 7,
    upd(W2, z) {
      if (z.started || z.t < z.delay) return; z.started = true; W2.emit('sh', 6);
      for (const p of W2.alive()) { const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1; if (d < r + 12 && Math.abs(angDiff(Math.atan2(dy, dx), a)) < arc / 2) { W2.damagePlayer(p, dmg); W2.playerDebuff(p, 'shove', dx / d * 520, dy / d * 520); } }
    } });
}
// 倒下的書架：在 (x, y) 立起，朝 a 方向倒下（長 len、寬 w 的長條）
function shelf(W, x, y, a, len, w, delay, dmg) {
  if (W.zones.length > 260) return null;
  return W.addZone({ kind: 'bx7_shelf', team: 1, x, y, a, len, w, delay, dur: delay + 1.2, tick: 9, dmg: 0, aux: 7,
    upd(W2, z) {
      if (z.started || z.t < z.delay) return; z.started = true; W2.emit('sh', 4);
      const ca = Math.cos(a), sa = Math.sin(a);
      fxZone(W2, 'bx7_dust', x + ca * len * 0.7, y + sa * len * 0.7, 90, 0.7, { aux: 7 });
      for (const p of W2.alive()) { const dx = p.x - x, dy = p.y - y, t = dx * ca + dy * sa; if (t >= -10 && t <= len + 10 && Math.abs(-dx * sa + dy * ca) <= w / 2 + 10) { W2.damagePlayer(p, dmg); W2.playerDebuff(p, 'root', 0.4); } }
    } });
}
// 滾石：一顆大石頭沿直線滾過去（先預警整條線）
function rollRock(W, x, y, a, len, r, delay, dmg) {
  if (W.zones.length > 260) return null;
  W.addZone({ kind: 'bx_dash', team: 1, x, y, a, len, w: r * 2.2, delay: 99, dur: delay + 0.1, tick: 9, dmg: 0, aux: 7 });
  const hit = new Set(), ca = Math.cos(a), sa = Math.sin(a);
  return W.addZone({ kind: 'bx7_roll', team: 1, x, y, r, a, delay, dur: delay + len / 420, tick: 9, dmg: 0, aux: 7, x0: x, y0: y,
    upd(W2, z) {
      if (z.t < z.delay) return;
      const t = (z.t - z.delay) * 420; z.x = z.x0 + ca * t; z.y = z.y0 + sa * t;
      if (solidAt(W2.L, z.x, z.y)) { z.dead = true; W2.emit('sh', 3); fxZone(W2, 'bx7_dust', z.x, z.y, 80, 0.6, { aux: 7 }); return; }
      for (const p of W2.alive()) if (!hit.has(p) && Math.hypot(p.x - z.x, p.y - z.y) < r + 18) { hit.add(p); W2.damagePlayer(p, dmg); const s = (p.x - z.x) * -sa + (p.y - z.y) * ca >= 0 ? 1 : -1; W2.playerDebuff(p, 'shove', -sa * 420 * s, ca * 420 * s); }
    } });
}
// 探照燈 / 車燈：扇形的光；照到的人被標記，附近的怪全部衝過去（dmg > 0 時同時受傷）
function lampCone(W, e, a, r, arc, delay, dmg) {
  const x = e.x, y = e.y - e.r * 0.4;
  return W.addZone({ kind: 'bx7_lamp', team: 1, x, y, r, a, w: Math.round(arc * 100), delay, dur: delay + 0.6, tick: 9, dmg: 0, aux: dmg ? 7 : 2,
    upd(W2, z) {
      if (z.started || z.t < z.delay) return; z.started = true;
      for (const p of W2.alive()) {
        const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1;
        if (d > r + 12 || Math.abs(angDiff(Math.atan2(dy, dx), a)) > arc / 2) continue;
        if (dmg) W2.damagePlayer(p, dmg);
        W2.playerDebuff(p, 'mark');
        let n = 0; W2.hash.query(p.x, p.y, 420, (o) => { if (o.dead || o.def.boss || o.def.structure || n > 30) return; n++; o.tgt = p; o.hasteT = Math.max(o.hasteT || 0, 3); });
      }
    } });
}
// 地脈祭司的石甲：周圍的怪受到的傷害 −50%（最多 20 隻）
// 只替小怪上石皮（精英、建築不會被保護，精英之間也不會互相保護）
function stoneSkin(W, e, r, dur) {
  W.addZone({ kind: 'bx7_cast', team: 0, x: e.x, y: e.y, r, dur: 0.9, aux: 7, upd() {} });
  let n = 0;
  W.hash.query(e.x, e.y, r, (o) => { if (o === e || o.dead || o.def.boss || o.elite || o.def.structure || n >= 20 || o.stoneT > W.time) return; n++; o.stoneT = W.time + dur; fxZone(W, 'bx7_stone', o.x, o.y, o.r * 1.6, dur, { follow: o, aux: 7 }); });
}
// 末班車的車廂：生成在車頭後面，記住自己是第幾節
function trainCar(W, e, k) {
  if (W.enemies.length >= 280) return;
  const q = e.ai.tr[Math.min(e.ai.tr.length - 1, (k + 1) * 9)] || e;
  const c = spawnEnemy(W, 'r7car', q.x, q.y, { zone: e.zone, noDrop: true });
  c.spawnT = 0.3; c.ai.head = e; c.ai.k = k; c.hp = c.maxHp = e.maxHp * 0.05; c.dmg = e.dmg * 0.55;
  e.ai.cars = e.ai.cars.filter((o) => !o.dead); e.ai.cars.push(c);
}
// 根母的補給根：在根母周圍生成，和根母之間連一條會發光的根
function feedRoots(W, e, n) {
  const o = W.rng.range(0, TAU);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 10; k++) {
      const a = o + i * TAU / n + W.rng.range(-0.3, 0.3), r = W.rng.range(380, 520), x = e.x + Math.cos(a) * r, y = e.y + Math.sin(a) * r;
      if (solidAt(W.L, x, y) || x < 120 || y < 120 || x > W.L.pxW - 120 || y > W.L.pxH - 120) continue;
      const f = spawnEnemy(W, 'r7feed', x, y, { zone: e.zone, noDrop: true });
      f.hp = f.maxHp = e.maxHp * 0.035; f.ai.mom = e; e.ai.feeds.push(f);
      W.addZone({ kind: 'bx7_feedlink', team: 0, x, y, a: 0, len: 1, w: 26, dur: 1e6, aux: 7, upd(W2, z) { if (f.dead || e.dead) { z.dead = true; return; } z.x = f.x; z.y = f.y; z.a = Math.atan2(e.y - f.y, e.x - f.x); z.len = Math.hypot(e.x - f.x, e.y - f.y); } });
      break;
    }
  }
}
// 地圖機關（區域七）：落石（一個控制器，每隔幾秒在玩家附近砸幾顆石頭）、流沙（緩速並慢慢扣血）、地震（定時一道裂地衝擊波穿過玩家附近）
export function rockfall(W, every, dmg) {
  return W.addZone({ kind: 'bx7_ctl', team: 0, x: 0, y: 0, r: 1, dur: 1e6, upd(W2, z, dt) {
    z.cd = (z.cd === undefined ? every : z.cd) - dt;
    if (z.cd > 0 || W2.ctl.bossE) return;
    z.cd = every * W2.rng.range(0.8, 1.2);
    for (const p of W2.alive()) for (let i = 0; i < 2; i++) rockDrop(W2, p.x + W2.rng.range(-240, 240), p.y + W2.rng.range(-240, 240), 80, 1.4, dmg);
  } });
}
export function quicksand(W, x, y, r, dmg) {
  return W.addZone({ kind: 'bx7_sand', team: 0, x, y, r, dur: 1e6, tick: 0.5, aux: 7, upd(W2, z, dt) {
    z.tk -= dt; if (z.tk > 0) return; z.tk += z.tick;
    W2.playersIn(z.x, z.y, z.r * 0.92, (p) => { if (p.jump) return; W2.playerDebuff(p, 'sand'); W2.damagePlayer(p, dmg); });
  } });
}
export function quakeLines(W, every, dmg) {
  return W.addZone({ kind: 'bx7_ctl', team: 0, x: 0, y: 0, r: 1, dur: 1e6, upd(W2, z, dt) {
    z.cd = (z.cd === undefined ? every * 0.6 : z.cd) - dt;
    if (z.cd > 0 || W2.ctl.bossE) return;
    z.cd = every * W2.rng.range(0.85, 1.15);
    for (const p of W2.alive()) { const a = W2.rng.range(0, Math.PI), off = W2.rng.range(-120, 120), cx = p.x - Math.sin(a) * off, cy = p.y + Math.cos(a) * off; fissure(W2, cx - Math.cos(a) * 700, cy - Math.sin(a) * 700, a, 1400, 84, 1.5, dmg); }
  } });
}
// 地圖機關（區域八）：一對特斯拉線圈柱，每隔一陣子在兩根之間拉出電弧（充電時柱頂發亮）
export function teslaPair(W, x1, y1, x2, y2, every, dmg) {
  const b = W.addZone({ kind: 'bx8_post', team: 0, x: x2, y: y2, r: 30, dur: 1e6, aux: 0, upd() {} });
  return W.addZone({ kind: 'bx8_post', team: 0, x: x1, y: y1, r: 30, dur: 1e6, aux: 0, upd(W2, z, dt) {
    z.cd = (z.cd === undefined ? W2.rng.range(1, every) : z.cd) - dt; z.lit = (z.lit || 0) - dt;
    z.aux = b.aux = z.lit > 0 ? 8 : 0;
    if (z.cd > 0) return;
    z.cd = every * W2.rng.range(0.85, 1.15); z.lit = 3.1;
    arcLine(W2, x1, y1, x2, y2, 1.3, 1.8, dmg, 40);
  } });
}
// 地圖機關（區域八）：通電地磚。每隔一陣子在每個人周圍的地磚（120 一格）排成棋盤格輪流通電，有預警
export function tileGrid(W, every, dmg) {
  return W.addZone({ kind: 'bx7_ctl', team: 0, x: 0, y: 0, r: 1, dur: 1e6, upd(W2, z, dt) {
    z.cd = (z.cd === undefined ? every * 0.6 : z.cd) - dt;
    if (z.cd > 0 || W2.ctl.bossE) return;
    z.cd = every * W2.rng.range(0.9, 1.1); z.n = (z.n || 0) + 1;
    const done = new Set();
    for (const p of W2.alive()) {
      const gx = Math.round(p.x / 120), gy = Math.round(p.y / 120);
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        const cx = gx + i, cy = gy + j, key = cx * 10000 + cy;
        if ((cx + cy + z.n) % 2 || done.has(key) || Math.abs(i) + Math.abs(j) > 3) continue;
        done.add(key);
        const x = cx * 120, y = cy * 120;
        if (solidAt(W2.L, x, y)) continue;
        elTile(W2, x, y, 58, 1.4, 1.6, dmg);
      }
    }
  } });
}
// ── 區域八的共用招式（雷屬性：damagePlayer 會自動疊感電）──
// 帶電直線：從 (x, y) 沿 a 一條長 len、寬 w 的線；預警 delay 秒後通電 on 秒，通電期間每 tick 秒電一次（kind 決定樣子：電弧／電線／雷射格線）
function zline(W, kind, x, y, a, len, w, delay, on, dmg, tick, pHit) {
  if (W.zones.length > 270) return null;
  return W.addZone({ kind, team: 1, x, y, a, len, w, delay, dur: delay + on, tick: tick || 0.4, dmg, aux: 2, pHit });
}
// 兩點之間的電弧
function arcLine(W, x1, y1, x2, y2, delay, on, dmg, w) {
  return zline(W, 'bx8_arc', x1, y1, Math.atan2(y2 - y1, x2 - x1), Math.hypot(x2 - x1, y2 - y1), w || 34, delay, on, dmg, 0.4);
}
// 電環：一圈往外擴（寬約 40），每個人只被同一圈打到一次；gap 不是 null 時留一個缺口
function eRing(W, x, y, r1, spd, dmg, gap) {
  if (W.zones.length > 270) return null;
  const hit = new Set(), hasGap = gap !== null && gap !== undefined;
  return W.addZone({ kind: 'bx8_ring', team: 1, x, y, r: 30, w: hasGap ? 1 : 0, a: hasGap ? gap : 0, delay: 0, dur: r1 / spd, tick: 9, dmg: 0, aux: 2,
    upd(W2, z) {
      z.r = 30 + spd * z.t;
      for (const p of W2.alive()) {
        if (hit.has(p) || p.jump) continue;
        const dd = Math.hypot(p.x - x, p.y - y);
        if (Math.abs(dd - z.r) < 24 && (!hasGap || Math.abs(angDiff(Math.atan2(p.y - y, p.x - x), gap)) > 0.42)) { hit.add(p); W2.damagePlayer(p, dmg); }
      }
    } });
}
// 掃射雷射：跟著 e，從 a0 轉到 a1；預警 delay 秒（顯示起始方向），接著 dur 秒內掃過去，每個人每 0.35 秒最多被打一次
function sweepLaser(W, e, a0, a1, len, delay, dur, dmg) {
  if (W.zones.length > 270) return null;
  const last = new Map();
  return W.addZone({ kind: 'bx8_laser', team: 1, x: e.x, y: e.y, a: a0, len, w: 40, delay, dur: delay + dur, tick: 9, dmg: 0, aux: 5, follow: e,
    upd(W2, z) {
      if (z.t < z.delay) return;
      z.a = a0 + (a1 - a0) * Math.min(1, (z.t - z.delay) / dur);
      const ca = Math.cos(z.a), sa = Math.sin(z.a);
      for (const p of W2.alive()) {
        const dx = p.x - z.x, dy = p.y - z.y, t = dx * ca + dy * sa;
        if (t < 0 || t > len || Math.abs(-dx * sa + dy * ca) > 30 || (last.get(p) || -9) > W2.time - 0.35) continue;
        last.set(p, W2.time); W2.damagePlayer(p, dmg);
      }
    } });
}
// 熱風：前方扇形，吹到的人受傷並被往後推
function heatCone(W, x, y, a, r, arc, delay, dmg) {
  if (W.zones.length > 270) return null;
  return W.addZone({ kind: 'bx8_heat', team: 1, x, y, r, a, w: Math.round(arc * 100), delay, dur: delay + 0.6, tick: 9, dmg: 0, aux: 7,
    upd(W2, z) {
      if (z.started || z.t < z.delay) return; z.started = true;
      for (const p of W2.alive()) { const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1; if (d < r + 12 && Math.abs(angDiff(Math.atan2(dy, dx), a)) < arc / 2) { W2.damagePlayer(p, dmg); W2.playerDebuff(p, 'shove', dx / d * 360, dy / d * 360); } }
    } });
}
// 通電地板（扇形）：以 (x, y) 為中心、r0～r1 之間、方向 a 寬 arc 的一塊；預警 delay 秒後通電 on 秒，每 0.5 秒電一次
function floorSector(W, x, y, a, arc, r0, r1, delay, on, dmg) {
  if (W.zones.length > 270) return null;
  return W.addZone({ kind: 'bx8_floor', team: 1, x, y, r: r1, a, w: Math.round(arc * 100), aux: Math.round(r0), delay, dur: delay + on, tick: 0.5, dmg: 0,
    upd(W2, z, dt) {
      if (z.t < z.delay) return;
      z.tk -= dt; if (z.tk > 0) return; z.tk += 0.5;
      for (const p of W2.alive()) { const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy); if (d >= r0 && d <= r1 && Math.abs(angDiff(Math.atan2(dy, dx), a)) < arc / 2) W2.damagePlayer(p, dmg); }
    } });
}
// 通電地磚（方形，半邊長 h）：預警 delay 秒後通電 on 秒，每 0.5 秒電一次
function elTile(W, x, y, h, delay, on, dmg) {
  if (W.zones.length > 270) return null;
  return W.addZone({ kind: 'bx8_tile', team: 1, x, y, r: h, delay, dur: delay + on, tick: 0.5, dmg: 0, aux: 2,
    upd(W2, z, dt) {
      if (z.t < z.delay) return;
      z.tk -= dt; if (z.tk > 0) return; z.tk += 0.5;
      for (const p of W2.alive()) if (Math.abs(p.x - x) <= h && Math.abs(p.y - y) <= h) W2.damagePlayer(p, dmg);
    } });
}
// 落雷：預警圈 → 一道雷劈下來
function bolt8(W, x, y, r, delay, dmg) {
  if (solidAt(W.L, x, y) || W.zones.length > 270) return null;
  return W.addZone({ kind: 'bx8_bolt', team: 1, x, y, r, delay, dur: delay + 0.5, tick: 9, dmg, once: true, aux: 2, onStart: (W2) => W2.emit('sh', 3) });
}
// 電盾：替周圍的怪加上電盾（受到的傷害 −50%，見 world.damageEnemy）；精英、首領、建築不受影響
function eShield(W, e, r, dur) {
  fxZone(W, 'bx8_cast', e.x, e.y, r, 0.6, {});
  let n = 0;
  W.hash.query(e.x, e.y, r, (o) => {
    if (o === e || o.dead || o.elite || o.def.boss || o.def.structure || n >= 14) return;
    if (!(o.eshT > W.time) && W.zones.length < 260) W.addZone({ kind: 'bx8_shield', team: 0, x: o.x, y: o.y, r: o.r * 1.7, dur, follow: o, upd() {} });
    o.eshT = W.time + dur; n++;
  });
}
// 眩光：燈泡頭爆炸時，被閃到的人周圍一大片白光（看不清楚）2.5 秒
function glare(W, p) {
  for (const z of W.zones) if (!z.dead && z.kind === 'bx8_glare' && z.follow === p) { z.t = 0; return; }
  if (W.zones.length < 270) W.addZone({ kind: 'bx8_glare', team: 0, x: p.x, y: p.y, r: 280, dur: 2.2, follow: p, upd() {} });
}
// 千核的行程分身：在 (x, y) 生一個分身；gen = 1 的是被打錯分裂出來的（不會再分裂）
export function coreClone(W, e, x, y, gen) {
  if (solidAt(W.L, x, y) || W.enemies.length > 280) return null;
  const c = spawnEnemy(W, 'r8clone', x, y, { zone: e.zone, noDrop: true });
  c.hp = c.maxHp = Math.round(e.maxHp * (gen ? 0.012 : 0.02)); c.dmg = e.dmg * 0.5; c.ai.core = e; c.ai.gen = gen || 0; c.ai.life = gen ? 9 : 14; c.face = e.face;
  W.emit('sp', x | 0, y | 0, e.r | 0);
  return c;
}
// ── 區域九的共用招式 ──
// 游標點擊：預警圈（游標準星）→ 爆炸
function click9(W, x, y, r, delay, dmg) {
  if (solidAt(W.L, x, y) || W.zones.length > 265) return null;
  return W.addZone({ kind: 'bx9_click', team: 1, x, y, r, delay, dur: delay + 0.45, tick: 9, dmg, once: true, onStart: (W2) => W2.emit('sh', 2) });
}
// 水波環：一圈往外擴，每個人只被同一圈打到一次；gap 不是 null 時留一個缺口（樣子是像素浪花）
function wRing(W, x, y, r1, spd, dmg, gap) {
  if (W.zones.length > 270) return null;
  const hit = new Set(), hasGap = gap !== null && gap !== undefined;
  return W.addZone({ kind: 'bx9_ring', team: 1, x, y, r: 30, aux: hasGap ? 1 : 0, a: hasGap ? gap : 0, delay: 0, dur: r1 / spd, tick: 9, dmg: 0,
    upd(W2, z) {
      z.r = 30 + spd * z.t;
      for (const p of W2.alive()) {
        if (hit.has(p) || p.jump) continue;
        const dd = Math.hypot(p.x - x, p.y - y);
        if (Math.abs(dd - z.r) < 26 && (!hasGap || Math.abs(angDiff(Math.atan2(p.y - y, p.x - x), gap)) > 0.42)) { hit.add(p); W2.damagePlayer(p, dmg); W2.playerDebuff(p, 'shove', (p.x - x) / (dd || 1) * 240, (p.y - y) / (dd || 1) * 240); }
      }
    } });
}
// 場景碎片方塊（記憶之鯨吐出來的）：從天而降砸在地上，接著 8 秒內當成障礙物（靠太近會被推開）；aux = 哪一區的碎片
function fragBlock(W, x, y, delay, dmg, kind) {
  if (solidAt(W.L, x, y) || W.zones.length > 262) return null;
  return W.addZone({ kind: 'bx9_block', team: 1, x, y, r: 58, delay, dur: delay + 8, tick: 9, dmg, once: true, aux: kind + 1,
    upd(W2, z) {
      if (z.t < z.delay) return;
      if (!z.hitDone) { z.hitDone = 1; W2.emit('sh', 4); fxZone(W2, 'bx_dust', x, y, 70, 0.7, { aux: 5 }); W2.playersIn(x, y, z.r, (p) => W2.damagePlayer(p, dmg)); }
      for (const p of W2.alive()) { const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1; if (d < 62) W2.playerDebuff(p, 'shove', dx / d * 300, dy / d * 300); }
    } });
}
// 揮斬：前方扇形（回聲的近戰版武器）
function slashArc(W, e, a, r, dmg) {
  if (W.zones.length > 270) return null;
  fxZone(W, 'bx9_slash', e.x, e.y, r, 0.35, { a });
  W.playersIn(e.x, e.y, r + 12, (p) => { if (Math.abs(angDiff(Math.atan2(p.y - e.y, p.x - e.x), a)) < 1.0) W.damagePlayer(p, dmg); });
  return null;
}
// 回聲的標記：跟著回聲本體，aux = 那位玩家的欄位 + 1（renderer 依此畫出那位玩家的角色）
function echoMark(W, e, q) { W.addZone({ kind: 'bx9_echo', team: 0, x: e.x, y: e.y, r: e.r, dur: 1e6, aux: (q.slot | 0) + 1, follow: e, upd() {} }); }
// 其他隊友的回聲
function echoMinion(W, e, q, x, y) {
  if (solidAt(W.L, x, y)) { x = e.x; y = e.y; }
  if (W.enemies.length > 280) return null;
  const c = spawnEnemy(W, 'r9echo2', x, y, { zone: e.zone, noDrop: true });
  c.hp = c.maxHp = Math.round(e.maxHp * 0.06); c.dmg = e.dmg * 0.55; c.ai.core = e; c.ai.own = q; c.ai.life = 1e9; c.tgt = q;
  echoMark(W, c, q); fxZone(W, 'bx9_mirror', x, y, 70, 0.7, {}); W.emit('sp', x | 0, y | 0, c.r | 0);
  return c;
}
// 原始碼的招式片段：i = 0～8 依序是前面九區的首領
const SRC_NAMES = ['審查官', '封存者', '焚化之龍', '淨化者', '董事長', '氣象官', '根母', '調度中樞', '記憶之鯨'];
function srcFrag(W, e, i, ph, second) {
  const ai = e.ai, dm = e.dmg, ps = W.alive(), p = e.tgt || ps[0];
  if (!p) return;
  W.emit('t', e.x | 0, (e.y - e.r * 3 - (second ? 26 : 0)) | 0, `片段：${SRC_NAMES[i]}`, 3);
  fxZone(W, 'bx9_glyph', e.x, e.y, 140, 0.6, { aux: i + 1 });
  if (i === 0) { ai.hold = 0.4; startDash(W, e, 0.7, 560); }                                     // 審查官：衝撞
  else if (i === 1) { for (const q of ps) for (let k = 0; k < 3; k++) icespikes(W, q.x + W.rng.range(-110, 110), q.y + W.rng.range(-110, 110), 80, 1.0 + k * 0.2, dm * 1.1, 4); }      // 封存者：冰刺
  else if (i === 2) { for (const q of ps) for (let k = 0; k < 4; k++) meteor(W, e, q.x + W.rng.range(-170, 170), q.y + W.rng.range(-170, 170), 80, 1.0 + k * 0.2, dm * 1.1); }      // 焚化之龍：隕石
  else if (i === 3) { for (const q of ps) for (let k = 0; k < 4; k++) toxFloor(W, q.x + W.rng.range(-190, 190), q.y + W.rng.range(-190, 190), 90, 5, dm * 0.3); }      // 淨化者：毒地
  else if (i === 4) { for (const q of ps) goldRing(W, q.x, q.y, 90, 70, Math.atan2(e.y - q.y, e.x - q.x), 1.1, dm * 1.2); }      // 董事長：金環（缺口朝首領）
  else if (i === 5) { for (let k = 0; k < (ph >= 2 ? 2 : 1); k++) { const a = W.rng.range(0, TAU); tornado(W, e.x + Math.cos(a) * 160, e.y + Math.sin(a) * 160, 7, dm * 0.3, 1); } }      // 氣象官：追人的龍捲風
  else if (i === 6) { quakeRing(W, e.x, e.y, 760, 300, dm * 0.9, Math.atan2(p.y - e.y, p.x - e.x) + W.rng.range(-1, 1)); for (const q of ps) { const a = W.rng.range(0, Math.PI); fissure(W, q.x - Math.cos(a) * 400, q.y - Math.sin(a) * 400, a, 800, 70, 1.2, dm * 1.1); } }      // 根母：震波＋裂縫
  else if (i === 7) { const o = W.rng.range(0, TAU); for (let k = 0; k < 8; k += 2) floorSector(W, e.x, e.y, o + k * TAU / 8, TAU / 8, e.r + 20, 900, 1.2, 1.2, dm * 0.8); eRing(W, e.x, e.y, 900, 300, dm * 0.9, W.rng.range(0, TAU)); }      // 調度中樞：分區通電＋電環
  else { tideWave(W, dm * 0.8); for (const q of ps) fragBlock(W, q.x + W.rng.range(-150, 150), q.y + W.rng.range(-150, 150), 1.1, dm * 1.2, W.rng.int(0, 7)); }      // 記憶之鯨：資料浪潮＋場景碎片
}
// 重新編譯：清掉上一次換的地形，把首領周圍換成某一區的地形（屬性也一起換）
const RC = ['ice', 'fire', 'poison', 'gold', 'wind', 'earth', 'thunder'];
function recompile(W, e) {
  for (const z of W.zones) if (z.rc) { z.dead = true; }
  const ai = e.ai; ai.rcN = ((ai.rcN === undefined ? W.rng.int(0, 6) : ai.rcN + W.rng.int(1, 3))) % 7;
  const el = RC[ai.rcN], dm = 6 * W.dmgMul, mark = (z) => { if (z) z.rc = 1; return z; };
  W.el = el; W.foe = FOE[el];
  W.emit('bn', `重新編譯：${EL[el].name}`, 'RECOMPILE', 3); W.emit('sh', 10);
  mark(W.addZone({ kind: 'bx9_recomp', team: 0, x: e.x, y: e.y, r: 900, dur: 25, aux: ai.rcN + 1, upd() {} }));
  const spots = [];
  for (let k = 0; k < 40 && spots.length < 7; k++) { const a = W.rng.range(0, TAU), r = W.rng.range(220, 760), x = e.x + Math.cos(a) * r, y = e.y + Math.sin(a) * r; if (!solidAt(W.L, x, y) && x > 100 && y > 100 && x < W.L.pxW - 100 && y < W.L.pxH - 100 && !spots.some((s) => Math.hypot(s.x - x, s.y - y) < 240)) spots.push({ x, y }); }
  for (const s of spots) {
    if (el === 'ice') mark(iceFloor(W, s.x, s.y, 150, 25));
    else if (el === 'fire') mark(W.addZone({ kind: 'bx_lava', team: 1, x: s.x, y: s.y, r: 85, delay: 0.8, dur: 25, tick: 0.5, dmg: dm, pHit: 'burn' }));
    else if (el === 'poison') mark(bogPool(W, s.x, s.y, 110, dm * 0.5, 25));
    else if (el === 'gold') { if (spots.indexOf(s) < 3) mark(coinFountain(W, s.x, s.y, dm)); }
    else if (el === 'wind') { if (spots.indexOf(s) < 3) mark(windBand(W, s.x - 220, s.y, 0, 440, 140, 150)); }
    else if (el === 'earth') mark(quicksand(W, s.x, s.y, 110, dm * 0.35));
    else if (spots.indexOf(s) < 3) { const t = teslaPair(W, s.x - 140, s.y, s.x + 140, s.y, 6, dm); mark(t); for (const z of W.zones) if (z.kind === 'bx8_post' && !z.rc && Math.abs(z.x - (s.x + 140)) < 1 && Math.abs(z.y - s.y) < 1) z.rc = 1; }
  }
}
// 資料浪潮：從地圖一邊往另一邊推過去的一道浪（預警 2.2 秒）；浪上有缺口（每個人附近一個），被浪打到受傷並被推走
//   線區域：(x, y) 起點、a 方向、len 長度；aux = 第一個缺口的位置（沿線的距離），r = 第二個缺口（0 = 沒有），w = 130 + 浪前進的方向（0 右 1 下 2 左 3 上）
function tideWave(W, dmg) {
  if (W.zones.length > 265) return null;
  const L = W.L, d = W.rng.int(0, 3), horiz = d % 2 === 0, len = horiz ? L.pxH : L.pxW, span = horiz ? L.pxW : L.pxH;
  const ps = W.alive(), gaps = ps.slice(0, 2).map((p) => Math.max(140, Math.min(len - 140, (horiz ? p.y : p.x) + W.rng.range(-240, 240)) | 0));
  const c0 = d < 2 ? -40 : span + 40, v = (d < 2 ? 1 : -1) * 360, hit = new Set();
  W.emit('bn', '資料浪潮', 'DATA TIDE', 2);
  return W.addZone({ kind: 'bx9_tide', team: 1, x: horiz ? c0 : 0, y: horiz ? 0 : c0, a: horiz ? Math.PI / 2 : 0, len, w: 130 + d, aux: gaps[0] || 1, r: gaps[1] || 0, delay: 2.2, dur: 2.2 + (span + 80) / 360, tick: 9, dmg: 0,
    upd(W2, z) {
      if (z.t < z.delay) return;
      const c = c0 + v * (z.t - z.delay);
      if (horiz) z.x = c; else z.y = c;
      for (const p of W2.alive()) {
        if (hit.has(p) || p.jump) continue;
        const pc = horiz ? p.x : p.y, pl = horiz ? p.y : p.x;
        if (Math.abs(pc - c) > 60 || gaps.some((g) => Math.abs(pl - g) < 105)) continue;
        hit.add(p); W2.damagePlayer(p, dmg); W2.playerDebuff(p, 'shove', horiz ? Math.sign(v) * 520 : 0, horiz ? 0 : Math.sign(v) * 520);
      }
    } });
}
// 地圖機關（區域九）：資料浪潮，每隔 every 秒一次（首領戰時暫停，由首領自己放）
export function dataTide(W, every, dmg) {
  return W.addZone({ kind: 'bx7_ctl', team: 0, x: 0, y: 0, r: 1, dur: 1e6, upd(W2, z, dt) {
    z.cd = (z.cd === undefined ? every * 0.7 : z.cd) - dt;
    if (z.cd > 0 || W2.ctl.bossE) return;
    z.cd = every * W2.rng.range(0.9, 1.1);
    tideWave(W2, dmg);
  } });
}
// 地圖機關（區域九）：場景碎片。前面各區的一小塊地面漂在海上，踩上去帶那一區的地形效果
//   0 冰面 1 熔岩 2 毒沼 3 金幣噴泉 4 強風帶 5 流沙 6 線圈柱 7 輸送帶
export function sceneFrags(W, n, seed) {
  const L = W.L, sp = L.spawn, dm = W.dmgMul;
  let k = seed % 8, placed = [];
  for (let i = 0, tries = 0; i < n && tries < 500; tries++) {
    const x = W.rng.range(200, L.pxW - 200), y = W.rng.range(200, L.pxH - 200);
    if (Math.hypot(x - sp.x, y - sp.y) < 360 || placed.some((s) => Math.hypot(s.x - x, s.y - y) < 420)) continue;
    let ok = true;
    for (const [ox, oy] of [[0, 0], [-150, 0], [150, 0], [0, -120], [0, 120], [-150, -120], [150, 120], [-150, 120], [150, -120]]) if (solidAt(L, x + ox, y + oy)) { ok = false; break; }
    if (!ok) continue;
    placed.push({ x, y }); i++; k = (k + 1) % 8;
    W.addZone({ kind: 'bx9_frag', team: 0, x, y, r: 150, dur: 1e6, aux: k + 1, upd() {} });
    if (k === 0) iceFloor(W, x, y, 130, 1e6);
    else if (k === 1) lavaPool(W, x, y, 70, 5 * dm);
    else if (k === 2) bogPool(W, x, y, 100, 3 * dm, 1e6);
    else if (k === 3) coinFountain(W, x, y, 5 * dm);
    else if (k === 4) windBand(W, x - 140, y, 0, 280, 130, 150);
    else if (k === 5) quicksand(W, x, y, 100, 2 * dm);
    else if (k === 6) teslaPair(W, x - 120, y, x + 120, y, 7, 7 * dm);
    else belt(W, x - 140, y, 0, 280, 1e6);
  }
}
// 地圖機關（區域九）：刪除區。每隔 every 秒，每個人附近有兩塊地面開始被刪除（像素閃爍 2.4 秒），
//   接著變成黑洞 6 秒：站在上面的人受傷並被彈回旁邊的地面
export function deleteZones(W, every, dmg) {
  return W.addZone({ kind: 'bx7_ctl', team: 0, x: 0, y: 0, r: 1, dur: 1e6, upd(W2, z, dt) {
    z.cd = (z.cd === undefined ? every * 0.6 : z.cd) - dt;
    if (z.cd > 0 || W2.zones.length > 250) return;
    z.cd = every * W2.rng.range(0.85, 1.15);
    for (const p of W2.alive()) for (let i = 0; i < (W2.ctl.bossE ? 1 : 2); i++) {
      const a = W2.rng.range(0, TAU), r = i ? W2.rng.range(160, 300) : W2.rng.range(0, 90), x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
      if (!solidAt(W2.L, x, y)) delZone(W2, x, y, 72, 2.4, 6, dmg);
    }
  } });
}
function delZone(W, x, y, h, delay, on, dmg) {
  return W.addZone({ kind: 'bx9_del', team: 1, x, y, r: h, delay, dur: delay + on, tick: 0.7, dmg: 0,
    upd(W2, z, dt) {
      if (z.t < z.delay) return;
      z.tk -= dt;
      for (const p of W2.alive()) {
        const dx = p.x - x, dy = p.y - y;
        if (p.jump || Math.abs(dx) > h || Math.abs(dy) > h) continue;
        const ex = h - Math.abs(dx), ey = h - Math.abs(dy), sx = Math.sign(dx) || 1, sy = Math.sign(dy) || 1;
        if (z.tk <= 0) { W2.damagePlayer(p, dmg); W2.emit('t', p.x | 0, (p.y - 60) | 0, '掉進刪除區！', 3); }
        if (ex < ey) W2.playerDebuff(p, 'shove', sx * (ex + 40) / 0.24, 0); else W2.playerDebuff(p, 'shove', 0, sy * (ey + 40) / 0.24);
      }
      if (z.tk <= 0) z.tk = z.tick;
    } });
}
// ── 區域十的共用招式 ──
// TAG 的眼睛掃描：一道從首領身上射出、慢慢轉動的光（a0 起始角、spin 每秒轉幾弧度、dur 秒）。待在光裡累積 0.5 秒會被貼一張標籤，並受一點傷害
function eyeScan(W, e, a0, spin, dur) {
  if (W.zones.length > 265) return null;
  return W.addZone({ kind: 'bx10_scan', team: 0, x: e.x, y: e.y, a: a0, len: 900, w: 150, r: 900, delay: 0.8, dur: dur + 0.8, follow: e,
    upd(W2, z, dt) {
      if (z.t < z.delay) return;
      z.a += spin * dt;
      const ca = Math.cos(z.a), sa = Math.sin(z.a);
      for (const p of W2.players) {
        if (p.down || p.gone) continue;
        const dx = p.x - z.x, dy = p.y - z.y, t = dx * ca + dy * sa, half = 30 + t * 0.09;
        if (t > 0 && t < z.len && Math.abs(-dx * sa + dy * ca) < half) {
          p.scanT = (p.scanT || 0) + dt;
          if (p.scanT >= 0.5) { p.scanT = 0; W2.damagePlayer(p, e.dmg * 0.6); W2.tagPlayer(p, -1); }
        } else p.scanT = Math.max(0, (p.scanT || 0) - dt);
      }
    } });
}
// 標籤雨：每位玩家附近落下 n 張巨大標籤（落點有預警），打中會被貼標籤
function tagRainAt(W, n, dmg) {
  for (const p of W.alive()) for (let i = 0; i < n; i++) {
    if (W.zones.length > 262) return;
    const a = W.rng.range(0, TAU), r = i ? W.rng.range(70, 380) : W.rng.range(0, 40), x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
    if (solidAt(W.L, x, y)) continue;
    W.addZone({ kind: 'bx10_rain', team: 1, x, y, r: 58, delay: 1.1 + i * 0.12, dur: 1.5 + i * 0.12, tick: 9, dmg, once: true, pHit: 'tag', aux: W.rng.int(0, 2) });
  }
}
// 分類手臂：從 (x, y) 朝 a 方向伸出一條長手臂（預警長條），伸出時打中並把人往旁邊推開
function armReach(W, x, y, a, len, delay, dmg) {
  if (W.zones.length > 262) return null;
  return W.addZone({ kind: 'bx10_reach', team: 1, x, y, a, len, w: 56, r: len, delay, dur: delay + 0.55, tick: 9, dmg, once: true,
    onStart: (W2) => {
      const ca = Math.cos(a), sa = Math.sin(a);
      for (const p of W2.players) { const dx = p.x - x, dy = p.y - y, t = dx * ca + dy * sa, s = -dx * sa + dy * ca; if (t >= 0 && t <= len && Math.abs(s) <= 38) W2.playerDebuff(p, 'shove', -sa * Math.sign(s || 1) * 460, ca * Math.sign(s || 1) * 460); }
    } });
}
// 地圖機關（區域十）：撕標籤點。站上去一下就能撕掉身上所有標籤
export function tearPoints(W, n) {
  const L = W.L, sp = L.spawn, R = new RNG((L.seed || 1) * 11 + 5), pts = [];
  const open = (x, y) => x > 100 && y > 100 && x < L.pxW - 100 && y < L.pxH - 100 && !solidAt(L, x, y) && !solidAt(L, x + 50, y) && !solidAt(L, x - 50, y) && !solidAt(L, x, y + 50) && !solidAt(L, x, y - 50);
  if (open(sp.x + 150, sp.y)) pts.push([sp.x + 150, sp.y]);
  for (let tries = 0; pts.length < n && tries < 600; tries++) {
    const x = R.range(120, L.pxW - 120), y = R.range(120, L.pxH - 120);
    if (!open(x, y) || pts.some(([a, b]) => Math.hypot(a - x, b - y) < 520)) continue;
    pts.push([x, y]);
  }
  for (const [x, y] of pts) W.addZone({ kind: 'bx10_tear', team: 0, x, y, r: 62, dur: 1e6, upd(W2, z, dt) {
    W2.playersIn(z.x, z.y, z.r, (p) => { if (!p.tags) return; p.tearPt = (p.tearPt || 0) + dt * 4; if (p.tearPt >= 1) { p.tearPt = 0; W2.tearTags(p, 3); } });
  } });
}
// 地圖機關（區域十）：定時的標籤雨（首領戰時不下）
export function tagRain(W, every, n, dmg) {
  return W.addZone({ kind: 'bx7_ctl', team: 0, x: 0, y: 0, r: 1, dur: 1e6, upd(W2, z, dt) {
    z.cd = (z.cd === undefined ? every * 0.6 : z.cd) - dt;
    if (z.cd > 0 || W2.ctl.bossE) return;
    z.cd = every * W2.rng.range(0.9, 1.1);
    W2.emit('bn', '標籤雨', 'LABEL RAIN', 0);
    tagRainAt(W2, n, dmg);
  } });
}
// 地圖機關（區域十）：分類輸送帶（白色），把玩家往不同方向送
export function sortBelts(W, n) {
  const L = W.L, sp = L.spawn, R = new RNG((L.seed || 1) * 13 + 7);
  const open = (x, y) => x > 80 && y > 80 && x < L.pxW - 80 && y < L.pxH - 80 && !solidAt(L, x, y);
  for (let i = 0, tries = 0; i < n && tries < 500; tries++) {
    const a = R.int(0, 3) * Math.PI / 2, len = R.range(300, 480), x = R.range(100, L.pxW - 100), y = R.range(100, L.pxH - 100);
    let ok = Math.hypot(x - sp.x, y - sp.y) > 260;
    for (let k = 0; ok && k <= 8; k++) { const t = len * k / 8; if (!open(x + Math.cos(a) * t, y + Math.sin(a) * t)) ok = false; }
    if (!ok || W.zones.some((z) => z.kind === 'bx10_belt' && Math.hypot(z.x - x, z.y - y) < 300)) continue;
    belt(W, x, y, a, len, 1e6, 170, 'bx10_belt'); i++;
  }
}
export function warn(W, x, y, r, delay, dmg) { return W.addZone({ kind: 'e_warn', team: 1, x, y, r, delay, dur: delay + 0.2, tick: 9, dmg, once: true }); }
function summon(W, e, id, a, d) { const x = e.x + Math.cos(a) * d, y = e.y + Math.sin(a) * d; if (!solidAt(W.L, x, y) && W.enemies.length < 260) spawnEnemy(W, id, x, y, { zone: e.zone, noDrop: false }); }
// 佇列招式：ai.q = [{ t, fn }]，一個接一個
function runQ(ai, dt) { if (!ai.q) ai.q = []; if (ai.q.length) { ai.q[0].t -= dt; if (ai.q[0].t <= 0) ai.q.shift().fn(); } }
function ringShot(W, e, kind, n, speed, dmg, off, pHit) { for (let i = 0; i < n; i++) shootAt(W, e, kind, off + i * TAU / n, speed, dmg, pHit ? { pHit, r: 10 } : { r: 10 }); }
// 衝刺狀態機：st 1 蓄力（startDash 設定）→ st 2 衝刺；回傳 true 代表這格在衝刺流程中
function dashStep(W, e, dt, speed, onEnd) {
  const ai = e.ai;
  if (e.st === 1) { ai.w -= dt; e.face = Math.cos(ai.a) > 0 ? 1 : -1; if (ai.w <= 0) { e.st = 2; ai.w = ai.dl || 0.42; } return true; }
  if (e.st === 2) {
    const hit = moveBody(W.L, e, Math.cos(ai.a) * speed * dt, Math.sin(ai.a) * speed * dt, e.r * 0.6);
    ai.w -= dt;
    if (ai.w <= 0 || hit) { e.st = 0; if (onEnd) onEnd(); }
    return true;
  }
  return false;
}
function startDash(W, e, wind, len) {
  const p = e.tgt || W.nearestPlayer(e.x, e.y, true);
  if (!p) return;
  e.st = 1; e.ai.w = wind; e.ai.a = Math.atan2(p.y - e.y, p.x - e.x); e.ai.dl = len ? 0.42 * len / 560 : 0.42;
  W.addZone({ kind: e.def.fxc !== undefined ? 'bx_dash' : 'e_beam', team: 1, x: e.x, y: e.y, a: e.ai.a, len: len || 560, w: e.r * 2, delay: 99, dur: wind + 0.3, tick: 9, dmg: 0, aux: e.def.fxc | 0 });
}
// 純視覺的區域特效（不造成傷害）
function fxZone(W, kind, x, y, r, dur, o) { return W.addZone(Object.assign({ kind, team: 0, x, y, r, dur, upd() {} }, o)); }
// 首領版預警圈：發動時炸出衝擊波、裂痕、塵土並震動畫面
function bwarn(W, x, y, r, delay, dmg, aux, sh) {
  return W.addZone({ kind: 'bx_warn', team: 1, x, y, r, delay, dur: delay + 0.2, tick: 9, dmg, once: true, aux,
    onStart: (W2) => { W2.emit('sh', sh || Math.min(10, 3 + r / 40)); fxZone(W2, 'bx_shock', x, y, r * 1.25, 0.5, { aux }); fxZone(W2, 'bx_crack', x, y, r * 0.95, 2.2); fxZone(W2, 'bx_dust', x, y, r * 0.9, 0.8, { aux }); } });
}
