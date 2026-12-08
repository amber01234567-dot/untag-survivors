// 原始碼：武器（源碼卷軸：像素彈、七屬性輪替）與全部技能（基本技能、寶具、覺醒寶具、三個分支技能）
// K 是 skills.js 傳進來的共用工具
import { bHaste, addBuff } from './player.js';
import { solidAt } from './levelgen.js';

const area = (p) => p.st.area * 0.5 + 0.5;
// 七種屬性的輪替順序（和區域九的屬性輪替一樣）
export const EL7 = ['ice', 'fire', 'poison', 'gold', 'wind', 'earth', 'thunder'];
export const EL_NAME = ['冰', '火', '毒', '金', '風', '土', '雷'];
const SAFE = { quiet: true, noEl: true };

// 打中一隻敵人時套用第 i 種屬性的效果。d = 武器基礎傷害，m = 效果強度
export function elHit(W, p, e, i, d, m) {
  if (e.dead) return;
  m *= 1 + (p.bf.ym_mastery || 0);
  const boss = e.def.boss || e.def.structure;
  switch (i) {
    case 0:      // 冰：緩速，同一隻被打 4 次凍住（首領不會被凍住）
      e.slowF = Math.max(e.slowT > 0 ? e.slowF : 0, Math.min(0.6, 0.3 * m)); e.slowT = Math.max(e.slowT, 1.2);
      if (!boss && (e.ymC = (e.ymC || 0) + 1) >= 4) { e.ymC = 0; e.stunT = Math.max(e.stunT, 0.8 * (e.elite ? 0.5 : 1)); e.frzT = e.stunT; }
      break;
    case 1: e.dot = Math.max(e.dot, d * 0.25 * m); e.dotT = Math.max(e.dotT, 3); e.dotP = p; e.dotEl = 1; break;      // 火：燃燒
    case 2: e.dot = Math.max(e.dot, d * 0.12 * m); e.dotT = Math.max(e.dotT, 4); e.dotP = p; e.dotEl = 2; e.corr = 4; e.corrV = Math.max(e.corrV || 0, 0.08 * m); break;      // 毒：持續傷害＋易傷
    case 3: W.strike(p, e, d * 0.4 * m, SAFE); break;      // 金：額外傷害
    case 4: {      // 風：把敵人吹開
      const dx = e.x - p.x, dy = e.y - p.y, l = Math.hypot(dx, dy) || 1, k = 200 * m * (1 - (e.def.kbRes || 0)) * (e.elite ? 0.5 : 1) * (boss ? 0 : 1);
      e.kx += dx / l * k; e.ky += dy / l * k; break;
    }
    case 5: W.aoe(e.x, e.y, 60 * p.st.area, d * 0.45 * m, p, { quiet: true, noEl: true, fx: 4, kb: 60, sx: e.x, sy: e.y }); break;      // 土：小範圍落石
    case 6: {      // 雷：跳到旁邊 2 隻
      let n = 0;
      W.hash.query(e.x, e.y, 160, (q) => {
        if (q === e || q.dead || n >= 2) return; n++;
        W.emit('l', e.x | 0, (e.y - 10) | 0, q.x | 0, (q.y - 10) | 0, 0);
        W.strike(p, q, d * 0.45 * m, { quiet: true, noEl: true, stun: 0.2 });
      });
      break;
    }
  }
}
// 一次命中：一般是目前的屬性；「第一行」期間七種一起；分支「多執行緒」／進化會再加上一種
export function codeHit(W, p, e, el, d, m, extra) {
  if (el >= 7) { for (let i = 0; i < 7; i++) elHit(W, p, e, i, d, m * 0.6); return; }
  elHit(W, p, e, el, d, m);
  if (extra != null) elHit(W, p, e, extra, d, m * 0.6);
}
const curEl = (p) => (p.buffs.ymall ? 7 : p.ymEl | 0);
const prevEl = (p) => ((p.ymEl | 0) + 6) % 7;

// 刪除區（分支：刪除）：地上一塊方形的「已刪除」區域，敵人緩速並持續受傷；垃圾回收會直接刪掉血少的小怪
export function delZone(W, p, x, y, r, dur, d) {
  const gc = p.bf.ym_gc || 0;
  return W.addZone({ kind: 'ym_del', owner: p, x, y, r, dur, tick: 0.4, tk: 0,
    upd(W2, z, dt) {
      z.tk -= dt; if (z.tk > 0) return; z.tk += z.tick;
      W2.hash.query(z.x, z.y, z.r, (e) => {
        W2.strike(p, e, d, { quiet: true, noEl: true, slow: 0.4, slowDur: 0.6 });
        if (gc && !e.dead && !e.def.boss && !e.def.structure && e.hp < e.maxHp * gc * (e.elite ? 0.4 : 1)) { W2.emit('t', e.x | 0, (e.y - e.r - 8) | 0, '已刪除', 3); W2.damageEnemy(e, e.hp + 1, p, true, { quiet: true }); }
      });
    } });
}
// 換屬性時：切換爆發（分支）、版本控制（分支：給身邊隊友護盾）
function onSwap(W, p, w) {
  const bf = p.bf, el = p.ymEl | 0, d = w.s.dmg;
  W.emit('t', p.x | 0, (p.y - 70) | 0, EL_NAME[el], 1);
  if (bf.ym_swap) {
    const R = 150 * p.st.area;
    W.addZone({ kind: 'ym_swap', owner: p, x: p.x, y: p.y, r: R, dur: 0.5, tick: 9, aux: el });
    W.hash.query(p.x, p.y, R, (e) => { W.strike(p, e, d * bf.ym_swap, { quiet: true, noEl: true }); codeHit(W, p, e, el, d, 1); });
  }
  if (bf.ym_ver) W.playersIn(p.x, p.y, 280 * area(p), (q) => { q.shield = Math.max(q.shield, q.st.maxHp * bf.ym_ver * p.st.heal); W.emit('r', q.x | 0, q.y | 0, 46, 2); });
}

// 武器：源碼卷軸。朝最近的敵人射出像素彈，打中套用目前屬性的效果；屬性每 4 秒照冰→火→毒→金→風→土→雷輪替
export function codeTick(W, p, w, dt) {
  const s = w.s, bf = p.bf;
  const rot = Math.max(1.2, s.rot - (bf.ym_fast || 0));
  if (p.ymT === undefined) { p.ymT = rot; p.ymEl = 0; }
  p.ymT -= dt;
  if (p.ymT <= 0) { p.ymT = rot; p.ymEl = ((p.ymEl | 0) + 1) % 7; onSwap(W, p, w); }
  if (bf.ym_regen || bf.ym_restore) {      // 分支：備份（身邊隊友回血）、還原點（隊友快倒時拉回來）
    w.bt = (w.bt || 0) - dt;
    if (w.bt <= 0) {
      w.bt = 0.5; const R = 280 * area(p);
      W.playersIn(p.x, p.y, R, (q) => {
        if (bf.ym_regen) W.heal(q, q.st.maxHp * bf.ym_regen * 0.5, p);
        if (bf.ym_restore && q.hp < q.st.maxHp * 0.3 && !(q.ymRestT > W.time)) { q.ymRestT = W.time + 20; W.heal(q, q.st.maxHp * bf.ym_restore, p); q.invuln = Math.max(q.invuln, 1); W.emit('t', q.x | 0, (q.y - 60) | 0, '還原！', 2); W.addZone({ kind: 'ym_save', owner: p, follow: q, x: q.x, y: q.y, r: 60, dur: 0.8, tick: 9 }); }
      });
    }
  }
  w.t -= dt * bHaste(p);
  if (w.t > 0) return;
  const R = s.range * area(p), tgt = W.nearestEnemy(p.x, p.y, R);
  if (!tgt) return;
  w.t = s.cd * p.st.cd; w.n++; p.atkN++;
  const a = Math.atan2(tgt.y - 6 - p.y + 14, tgt.x - p.x); p.atkA = a;
  const el = curEl(p), n = s.count, spread = n > 1 ? s.spread : 0;
  const extra = s.dual ? prevEl(p) : bf.ym_multi && W.rng.next() < bf.ym_multi ? prevEl(p) : null;
  for (let i = 0; i < n; i++) {
    const off = n > 1 ? (i / (n - 1) - 0.5) * spread : 0;
    W.shoot(p, { kind: 'ym_pixel', a: a + off, speed: s.speed, dmg: s.dmg, pierce: s.pierce + (el === 4 ? 2 : 0), life: s.life * area(p), r: s.projR, kb: 20,
      x: p.x + Math.cos(a) * 16, y: p.y - 18 + Math.sin(a) * 16, aux: el,
      onHit: (W2, pr, e) => codeHit(W2, p, e, el, s.dmg, s.elMul, extra) });
  }
  if (bf.ym_del && w.n % Math.max(2, 6 - (bf.ym_delN || 0)) === 0) delZone(W, p, tgt.x, tgt.y, 70 * p.st.area * (1 + (bf.ym_ovr || 0)), 2.5 + (bf.ym_ovr || 0) * 4, s.dmg * 0.35);      // 分支：刪除區
}

export default (K) => {
  const { channel, wdmg, clusterOrAhead, moveDir } = K;
  // 改寫一塊區域：先亮框，再整塊重寫（傷害＋強力屬性效果），之後留著持續套用效果
  const patch = (W, p, x, y, R, d, el, mul) => {
    const fmt = p.bf.ym_format || 0;
    W.addZone({ kind: 'ym_patch', owner: p, x, y, r: R, delay: 0.5, dur: 3.5, tick: 0.5, tk: 0.5, aux: el,
      upd(W2, z, dt) {
        if (z.t < z.delay) return;
        if (!z.started) { z.started = true; W2.hash.query(x, y, R, (e) => { W2.strike(p, e, d * 3, { fx: 5, stun: fmt ? 0.5 + fmt : 0 }); codeHit(W2, p, e, el, d, mul); }); W2.emit('sh', 3); }      // 有 upd 的區域不會呼叫 onStart，所以在這裡做
        z.tk -= dt; if (z.tk > 0) return; z.tk += z.tick; W2.hash.query(x, y, R, (e) => { W2.strike(p, e, d * 0.4, SAFE); codeHit(W2, p, e, el, d, mul * 0.5); }); } });
    if (fmt) delZone(W, p, x, y, R, 3.5, d * 0.35);      // 分支：格式化
  };
  // 程式碼雨：畫面內隨機的敵人頭上落下一段程式碼
  const codeRain = (W, p, dur, every, mul) => {
    W.addZone({ kind: 'ym_rain', owner: p, follow: p, x: p.x, y: p.y, r: 420, dur, tick: 9, upd(W2, z) { z.x = p.x; z.y = p.y; } });
    channel(W, p, dur, every, (W2) => {
      const e = W2.randomEnemies(p.x, p.y, 560, 1)[0]; if (!e) return;
      const el = (W2.rng.next() * 7) | 0, d = wdmg(p);
      W2.addZone({ kind: 'ym_drop', owner: p, x: e.x, y: e.y, r: 62 * p.st.area, dur: 0.45, tick: 9, aux: el });
      W2.hash.query(e.x, e.y, 62 * p.st.area, (q) => { W2.strike(p, q, d * 1.3 * mul, { quiet: q !== e }); elHit(W2, p, q, el, d, 1); });
    });
  };
  const cloud = (W, p) => {      // 分支：雲端同步 —— 寶具時全隊回血、倒地的隊友站起來
    const v = p.bf.ym_cloud; if (!v) return;
    for (const q of W.players) { if (q.gone) continue; if (q.down) { W.revive(q, 0.3 + v, true); W.emit('t', q.x | 0, (q.y - 60) | 0, '同步完成！', 2); } W.heal(q, q.st.maxHp * v, p); W.emit('r', q.x | 0, q.y | 0, 60, 2); }
  };
  return {
    // 重新編譯：改寫敵人最多的一塊區域
    ym_recompile(W, p) {
      const c = clusterOrAhead(W, p, 480, 220), R = 130 * area(p) * (1 + (p.bf.ym_ovr || 0) * 0.5);
      patch(W, p, c.x, c.y, R, wdmg(p), curEl(p), 2.5);
      W.emit('a', 'swing');
    },
    // 第一行：6 秒內每一擊同時帶七種屬性，畫面內落下程式碼雨
    ym_firstline(W, p) {
      addBuff(p, 'ymall', { t: 6, ult: 1 });
      codeRain(W, p, 6, 0.14, 1);
      cloud(W, p);
      W.emit('sh', 4);
    },
    // 創世（覺醒寶具）：以自己為中心展開 8 秒的創世領域，七種屬性輪流掃過整個領域，同時下程式碼雨
    ym_genesis(W, p) {
      const d = wdmg(p), R = 340 * area(p);
      addBuff(p, 'ymall', { t: 8, ult: 1 });
      W.addZone({ kind: 'ym_world', owner: p, follow: p, x: p.x, y: p.y, r: R, dur: 8, tick: 0.5, tk: 0.2, el: 0, aux: 0,
        upd(W2, z, dt) {
          z.x = p.x; z.y = p.y; z.tk -= dt; if (z.tk > 0) return; z.tk += z.tick;
          z.aux = z.el; W2.hash.query(z.x, z.y, R, (e) => { W2.strike(p, e, d * 0.9, SAFE); elHit(W2, p, e, z.el, d, 1.2); });
          z.el = (z.el + 1) % 7;
        } });
      codeRain(W, p, 8, 0.1, 1.4);
      cloud(W, p);
      W.emit('sh', 6);
    },
    // 輪替：快速切換 —— 一口氣把七種屬性各射一發（扇形），屬性跳到下一種
    ym_cycle(W, p) {
      const w = p.weapons[0], s = w.s, a = p.aim, d = wdmg(p);
      for (let i = 0; i < 7; i++) {
        const el = i, aa = a + (i / 6 - 0.5) * 1.2;
        W.shoot(p, { kind: 'ym_pixel', a: aa, speed: 680, dmg: d * 2.2, pierce: 3, life: 0.9, r: 14, kb: 60, x: p.x, y: p.y - 18, aux: el,
          onHit: (W2, pr, e) => elHit(W2, p, e, el, d, 2) });
      }
      p.ymT = 0;
      W.emit('a', 'swing');
    },
    // 刪除：Delete —— 朝前方刪除一長條：所有敵人受到 4 倍傷害並暈眩，血少的小怪直接刪掉
    ym_delete(W, p) {
      const a = moveDir(p), d = wdmg(p), x0 = p.x, y0 = p.y;
      let len = 0; while (len < 560 && !solidAt(W.L, x0 + Math.cos(a) * (len + 20), y0 + Math.sin(a) * (len + 20))) len += 20;
      W.addZone({ kind: 'ym_beam', owner: p, x: x0, y: y0 - 14, a, len: Math.max(60, len), w: 80, r: 40, dur: 0.6, tick: 9, upd() {} });      // 只是畫面效果（傷害在下面直接算）
      W.lineHits(x0, y0, a, len, 44, (e) => {
        W.strike(p, e, d * 4, { stun: 0.6, fx: 5 });
        if (!e.dead && !e.def.boss && !e.def.structure && e.hp < e.maxHp * 0.25 * (e.elite ? 0.4 : 1)) { W.emit('t', e.x | 0, (e.y - e.r - 8) | 0, '已刪除', 3); W.damageEnemy(e, e.hp + 1, p, true, { quiet: true }); }
      });
      W.emit('sh', 3);
    },
    // 備份：系統還原 —— 全隊回復 25% 生命、清除燃燒與中毒、無敵 1 秒；附近倒地的隊友站起來
    ym_backup(W, p) {
      for (const q of W.players) {
        if (q.gone) continue;
        if (q.down) { if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 < 420 * 420) { W.revive(q, 0.3, true); W.emit('t', q.x | 0, (q.y - 60) | 0, '還原！', 2); } continue; }
        q.burnT = 0; q.toxN = 0; W.heal(q, q.st.maxHp * 0.25, p); q.invuln = Math.max(q.invuln, 1);
        W.addZone({ kind: 'ym_save', owner: p, follow: q, x: q.x, y: q.y, r: 70, dur: 1, tick: 9, upd(W2, z) { z.x = q.x; z.y = q.y; } });
      }
      W.emit('a', 'heal');
    },
  };
};
