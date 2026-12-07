// 分支技能實作：封存者（暴風雪／封印之拳／解凍）
// K 是 skills.js 傳進來的共用工具（channel、wdmg、addBuff、dash、moveDir、TAU、dist2）
export default (K) => {
  const { channel, wdmg, addBuff, dash, moveDir, dist2 } = K;
  // 冰晶拳套目前的凍結參數（分支技能也用同一套凍結值）
  const frostOf = (p) => { const s = p.weapons[0].s; return { need: Math.max(2, Math.round(s.frost || 4)), frz: s.frz || 1.4, dmg: s.dmg, shatter: s.shatter || 1.2, shatterR: s.shatterR || 70, chill: s.shatterChill, slow: s.frostSlow }; };
  return {
    ks_blizzard(W, p) {      // 凍結：暴風雪
      const R = 210 * (p.st.area * 0.5 + 0.5), d = wdmg(p), f = frostOf(p);
      W.addZone({ kind: 'ks_blizzard', owner: p, follow: p, x: p.x, y: p.y, r: R, dur: 5, tick: 0.5, tk: 0,
        upd(W2, z, dt) {
          if (p.down) { z.dead = true; return; }
          z.tk -= dt; if (z.tk > 0) return; z.tk += z.tick;
          W2.hash.query(z.x, z.y, z.r, (e) => { W2.strike(p, e, d * 0.6, { quiet: true }); W2.addFrost(e, p, f, 1); });
        } });
      addBuff(p, 'blizzard', { t: 5, speed: 0.15 });
      W.emit('sh', 4);
    },
    ks_seal(W, p) {          // 封印：封印之拳
      let tgt = null, bd = 560 * 560;
      for (const e of W.enemies) { if (e.dead || !(e.def.boss || e.elite)) continue; const dd = dist2(p.x, p.y, e.x, e.y); if (dd < bd) { bd = dd; tgt = e; } }
      const a = tgt ? Math.atan2(tgt.y - p.y, tgt.x - p.x) : moveDir(p), len = tgt ? Math.max(0, Math.sqrt(bd) - (tgt.r + 24)) : 200;
      dash(p, a, Math.min(len, 520), 0.3, { dmg: wdmg(p) * 1.5, hitR: 46, hitOpt: { kb: 120 } });
      channel(W, p, 0.32, 9, () => {}, (W2) => {
        if (p.down) return;
        const x = p.x + Math.cos(a) * 46, y = p.y + Math.sin(a) * 46;
        W2.addZone({ kind: 'ks_shatter', owner: p, x, y: y - 10, r: 120, dur: 0.6, tick: 9, aux: 1, upd() {} });
        W2.hash.query(x, y, 110, (e) => W2.strike(p, e, wdmg(p) * (e === tgt ? 8 : 3), { kb: 320, stun: 0.6, sx: p.x, sy: p.y }));
        const t = tgt && !tgt.dead ? tgt : W2.nearestEnemy(x, y, 140);
        if (t && !t.dead) {
          t.sealBig = W2.time + 6; t.sealT = Math.max(t.sealT || 0, W2.time + 6); t.sealN = Math.max(t.sealN || 0, 1);
          t.slowF = Math.max(t.slowT > 0 ? t.slowF : 0, 0.4); t.slowT = Math.max(t.slowT, 6);
          W2.addZone({ kind: 'ks_sealtag', owner: p, follow: t, x: t.x, y: t.y, oy: -(t.r + 10), r: t.r, dur: 6, tick: 9, upd() {} });
          W2.emit('t', t.x | 0, (t.y - t.r - 30) | 0, '封印', 1);
        }
        W2.emit('sh', 9); W2.emit('a', 'boom'); p.atkN++;
      });
    },
    ks_thaw(W, p) {          // 解凍：替全隊披上冰甲，結束時炸開凍住敵人
      const f = frostOf(p);
      for (const q of W.players) {
        if (q.gone || q.down || dist2(p.x, p.y, q.x, q.y) > 620 * 620) continue;
        q.shield = Math.max(q.shield, q.st.maxHp * 0.2 * p.st.heal); addBuff(q, 'icearmor', { t: 6, dr: 0.2 });
        W.addZone({ kind: 'ks_armor', owner: p, follow: q, x: q.x, y: q.y, r: 46, dur: 6, tick: 9, upd() {},
          onEnd: (W2) => { if (q.gone) return; W2.addZone({ kind: 'ks_shatter', owner: p, x: q.x, y: q.y - 10, r: 150, dur: 0.6, tick: 9, upd() {} }); W2.hash.query(q.x, q.y, 150, (e) => { W2.strike(p, e, f.dmg * 2, { kb: 140, sx: q.x, sy: q.y, quiet: true }); W2.ksFreeze(e, p, 1.5); }); } });
      }
      W.emit('sh', 5);
    },
  };
};
