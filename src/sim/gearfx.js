// 裝備特效：詞綴「特殊」類、套裝 4 件、首領專屬的觸發效果。
// p.es.fx = [{ on: 'tick'|'kill'|'crit'|'hurt', k: 效果, chance, cd, ... }]；冷卻記在 p.gfxT[i]。
// 特效造成的傷害不會再觸發其他裝備特效（避免連鎖爆炸停不下來）。

const base = (p) => (p.weapons[0] ? p.weapons[0].s.dmg : 10);
const BOOM_COL = [1, 7, 10, 6];      // 爆炸顏色：一般火光 / 冰 / 青 / 綠

function ready(W, p, i, f) {
  const t = p.gfxT || (p.gfxT = []);
  if ((t[i] || 0) > W.time) return false;
  if (f.chance !== undefined && f.chance < 1 && W.rng.next() >= f.chance) return false;
  t[i] = W.time + (f.cd || 0);
  return true;
}

function run(W, p, f, e) {
  const x = e ? e.x : p.x, y = e ? e.y : p.y, d = base(p) * (f.mul || 0);
  W._gfx = (W._gfx || 0) + 1;
  try {
    switch (f.k) {
      case 'nova': {
        const r = f.r * (p.st.area || 1);
        W.hash.query(x, y, r, (q) => { if (!q.dead) W.strike(p, q, d, { noEl: true, quiet: true, stun: f.stun, frz: f.color === 1 ? 1 : 0, kb: f.kb, sx: x, sy: y, dot: f.burn ? d * 0.3 : 0, dotDur: 3 }); });
        W.emit('b', x | 0, y | 0, r | 0, BOOM_COL[f.color | 0]);
        if (f.color === 1) W.addZone({ kind: 'frostring', owner: p, x, y, r, dur: 0.4, tick: 9, upd() {} });
        if (f.color === 3) W.addZone({ kind: 'cyclone', owner: p, x, y, r: r * 0.6, dur: 0.5, tick: 9, upd() {} });
        break;
      }
      case 'fire':
        W.addZone({ kind: 'fire', owner: p, x, y, r: f.r, dur: f.dur, tick: 0.4, dmg: d, hitOpt: { quiet: true, noEl: true } });
        break;
      case 'cloud':
        W.addZone({ kind: 'toxic', owner: p, x, y, r: f.r, dur: f.dur, tick: 0.5, dmg: d, hitOpt: { quiet: true, noEl: true, slow: 0.2, slowDur: 0.8 } });
        break;
      case 'meteor': {
        const r = f.r * (p.st.area || 1);
        W.hash.query(x, y, r, (q) => { if (!q.dead) W.strike(p, q, d, { noEl: true, quiet: true, stun: f.stun, shk: f.bolt ? 1 : 0, sx: x, sy: y, kb: 120 }); });
        if (f.bolt) W.addZone({ kind: 'thunderbolt', owner: p, x, y, r: 40, dur: 0.32, tick: 9, upd() {} });
        W.emit('b', x | 0, y | 0, r | 0, f.bolt ? 10 : 8); W.emit('sh', 3);
        break;
      }
      case 'chain': {
        let n = 0, px = x, py = y;
        const hit = new Set(e ? [e] : []);
        // self：從自己身上打出去；否則從被打的敵人身上跳
        for (let k = 0; k < (f.n || 2); k++) {
          let best = null, bd = 220 * 220;
          W.hash.query(px, py, 220, (q) => { if (q.dead || hit.has(q)) return; const dd = (q.x - px) ** 2 + (q.y - py) ** 2; if (dd < bd) { bd = dd; best = q; } });
          if (!best) break;
          hit.add(best); n++;
          W.emit('l', px | 0, py | 0, best.x | 0, best.y | 0, 0);
          W.strike(p, best, d, { noEl: true, quiet: false, stun: 0.2, shk: 1 });
          px = best.x; py = best.y;
        }
        if (n) W.emit('a', 'zap');
        break;
      }
      case 'shield':
        p.shield = Math.min(p.st.maxHp * 0.4, p.shield + p.st.maxHp * f.pct);
        W.emit('r', p.x | 0, p.y | 0, 40, 5);
        break;
      case 'heal':
        if (f.team) { for (const q of W.players) if (!q.down && !q.gone && (q.x - p.x) ** 2 + (q.y - p.y) ** 2 <= f.team * f.team) W.heal(q, q.st.maxHp * f.pct, p); W.emit('r', p.x | 0, p.y | 0, f.team, 2); }
        else W.heal(p, p.st.maxHp * f.pct, p);
        break;
      case 'invuln':
        p.invuln = Math.max(p.invuln, f.t); W.emit('t', p.x | 0, (p.y - 60) | 0, '陶甲！', 1);
        break;
      case 'stack': {
        const b = p.buffs.gstack, n = Math.min(f.max, (b && b.t > 0 ? b.n : 0) + 1);
        p.buffs.gstack = { t: f.t, dmg: f.dmg * n, n };
        break;
      }
      case 'cdr': p.skillCd = Math.max(0, p.skillCd - f.sec); break;
      case 'ult': p.ult = Math.min(p.ultMax, p.ult + p.ultMax * f.amt); break;
    }
  } finally { W._gfx--; }
}

export function gearFx(W, p, on, e) {
  const fx = p.es && p.es.fx;
  if (!fx || !fx.length || W._gfx || p.down || p.gone) return;
  for (let i = 0; i < fx.length; i++) { const f = fx[i]; if (f.on === on && ready(W, p, i, f)) run(W, p, f, e); }
}
// 每幀呼叫：處理「每 N 秒」類效果（剛進場先等一半冷卻）
export function gearTick(W, p) {
  const fx = p.es && p.es.fx;
  if (!fx || !fx.length || p.down || p.gone) return;
  const t = p.gfxT || (p.gfxT = []);
  for (let i = 0; i < fx.length; i++) {
    const f = fx[i]; if (f.on !== 'tick') continue;
    if (t[i] === undefined) { t[i] = W.time + f.cd * 0.5; continue; }
    if (t[i] <= W.time) { t[i] = W.time + f.cd; run(W, p, f, null); }
  }
}
