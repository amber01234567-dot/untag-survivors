// 分支技能實作：董事長（金庫封鎖／全額押注／發紅包）
// K 是 skills.js 傳進來的共用工具（channel、wdmg、addBuff、dash、moveDir、TAU、dist2）
export default (K) => {
  const { channel, wdmg, addBuff, dash, moveDir, dist2 } = K;
  return {
    ds_lock(W, p) {          // 保全：金庫封鎖 —— 把門立在前方當牆
      const a = p.aim, x = p.x + Math.cos(a) * 80, y = p.y + Math.sin(a) * 80, d = wdmg(p), R = 130;
      const dec = W.addDecoy(x, y, 320, 6);
      W.addZone({ kind: 'ds_wall', owner: p, x, y, r: R, a, dur: 6, tick: 0.25, tk: 0,
        upd(W2, z, dt) {
          for (const pr of W2.projs) if (pr.team !== 0 && !pr.dead && dist2(pr.x, pr.y, z.x, z.y) <= R * R) { pr.dead = true; W2.emit('h', pr.x | 0, pr.y | 0, pr.k); }
          z.tk -= dt; if (z.tk > 0) return; z.tk += z.tick;
          const bx = z.x - Math.cos(a) * 110, by = z.y - Math.sin(a) * 110;      // 門後
          W2.playersIn(bx, by, 150, (q) => addBuff(q, 'vaultwall', { t: 0.5, dr: 0.3 }));
        },
        onEnd: (W2) => {
          dec.gone = true;
          const cx = x + Math.cos(a) * 70, cy = y + Math.sin(a) * 70;
          W2.addZone({ kind: 'ds_slam', owner: p, x: cx, y: cy, r: 170, dur: 0.6, tick: 9, upd() {} });
          W2.aoe(cx, cy, 170, d * 5, p, { kb: 260, stun: 0.8, noFx: true });
          W2.emit('sh', 8); W2.emit('a', 'boom');
        } });
      W.emit('sh', 5); W.emit('a', 'clang');
    },
    ds_allin(W, p) {         // 投資：全額押注 —— 跳過去用機甲拳砸下
      let tgt = null, bd = 560 * 560;
      for (const e of W.enemies) { if (e.dead || !(e.def.boss || e.elite)) continue; const dd = dist2(p.x, p.y, e.x, e.y); if (dd < bd) { bd = dd; tgt = e; } }
      if (!tgt) { tgt = W.nearestEnemy(p.x, p.y, 420); if (tgt) bd = dist2(p.x, p.y, tgt.x, tgt.y); }
      const a = tgt ? Math.atan2(tgt.y - p.y, tgt.x - p.x) : moveDir(p), len = tgt ? Math.max(0, Math.sqrt(bd) - (tgt.r + 20)) : 200;
      const n = p.assets || 0, mul = 4 + n * 0.3;
      p.assets = Math.floor(n / 2);
      dash(p, a, Math.min(len, 520), 0.3, { dmg: wdmg(p), hitR: 40, hitOpt: { kb: 80 } });
      channel(W, p, 0.32, 9, () => {}, (W2) => {
        if (p.down) return;
        const x = p.x + Math.cos(a) * 40, y = p.y + Math.sin(a) * 40;
        W2.addZone({ kind: 'ds_slam', owner: p, x, y, r: 150, dur: 0.6, tick: 9, aux: 1, upd() {} });
        W2.hash.query(x, y, 150, (e) => W2.strike(p, e, wdmg(p) * (e === tgt ? mul : mul * 0.45), { kb: 280, stun: 0.5, sx: x, sy: y }));
        if (n) W2.emit('t', x | 0, (y - 70) | 0, `押注 ${n}`, 1);
        W2.emit('sh', 10); W2.emit('a', 'boom'); p.atkN++;
      });
    },
    ds_redpacket(W, p) {     // 分紅：發紅包
      for (const q of W.players) {
        if (q.gone || q.down || dist2(p.x, p.y, q.x, q.y) > 620 * 620) continue;
        q.shield = Math.max(q.shield, q.st.maxHp * 0.18 * p.st.heal); addBuff(q, 'redpacket', { t: 6, speed: 0.2, dmg: 0.15 });
        W.addZone({ kind: 'ds_packet', owner: p, follow: q, x: q.x, y: q.y, r: 40, dur: 1.1, tick: 9, upd() {} });
      }
      if (p.assetMax) p.assets = Math.min(p.assetMax, (p.assets || 0) + 5);
      W.emit('sh', 3);
    },
  };
};
