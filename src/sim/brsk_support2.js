// 分支技能實作：輔助（二）：小順子、老瑾、農夫哥哥、鍋妹、夜梟
// K 是 skills.js 傳進來的共用工具（channel、wdmg、minion、swing、addBuff、dash、moveDir、lob、ring、TAU、dist2、solidAt、SKILLS）
import { throwDecoy } from './weapons.js';

export default (K) => {
  const { channel, wdmg, minion, swing, addBuff, dash, moveDir, lob, ring, TAU, dist2, solidAt, SKILLS } = K;
  const allies = (W, p, r, cb) => { for (const q of W.players) if (!q.gone && !q.down && (!r || dist2(p.x, p.y, q.x, q.y) <= r * r)) cb(q); };
  const near = (W, p, l) => l.slice().sort((a, b) => dist2(p.x, p.y, a.x, a.y) - dist2(p.x, p.y, b.x, b.y));
  const ws = (p) => p.weapons[0].s;
  const free = (W, x, y) => !solidAt(W.L, x, y) && !solidAt(W.L, x + 14, y) && !solidAt(W.L, x - 14, y);
  // 幼獅：獅王的縮小版（會吼叫暈眩）
  const cub = (W, p, x, y) => {
    const d = wdmg(p), m = minion(W, p, 'lion', x, y, { life: 10, speed: 320, dmg: d * 1.8, cd: 0.6, aoe: 55, r: 20 });
    m.roarT = 1; const base = m.upd;
    W.addZone({ kind: 'xs_cage', owner: p, x, y, r: 60, dur: 0.7, tick: 9, upd() {} });      // 籠門彈開
    m.upd = (W2, s, dt) => { base(W2, s, dt); s.roarT -= dt; if (s.roarT <= 0) { s.roarT = 3; W2.hash.query(s.x, s.y, 170, (e) => W2.strike(p, e, d * 0.7, { stun: 0.9, kb: 150, sx: s.x, sy: s.y })); W2.emit('r', s.x | 0, s.y | 0, 170, 1); W2.addZone({ kind: 'xs_roar', owner: p, x: s.x, y: s.y, r: 170, dur: 0.6, tick: 9, upd() {} }); } };      // 吼叫震波
    return m;
  };
  // 小坦克：誘餌＋自動砲擊（寶具坦克的縮小版）
  const minitank = (W, p, x, y, life) => {
    const d = ws(p).boomDmg, t = W.addSummon({ kind: 'tank', owner: p, x, y, life, bt: 0.5 });
    W.addDecoy(t.x, t.y, 200, life, t);
    t.upd = (W2, m, dt) => {
      const tgt = W2.nearestEnemy(m.x, m.y, 420);
      if (tgt) m.face = tgt.x > m.x ? 1 : -1;
      m.bt -= dt;
      if (tgt && m.bt <= 0) { m.bt = 0.9; W2.shoot(p, { kind: 'missile', x: m.x, y: m.y - 16, a: Math.atan2(tgt.y - m.y, tgt.x - m.x), speed: 520, dmg: d * 0.8, aoe: 75, life: 1.1, r: 10, fx: 1, kb: 140 }); }
    };
    return t;
  };
  // 鍋妹：敲鍋把附近的怪引過來（比「鍋蓋堅守」小）
  const clang = (W, p, R) => { W.hash.query(p.x, p.y, R, (e) => { if (e.def.boss || e.def.structure) return; e.tgt = p; }); W.addZone({ kind: 'shadow', owner: p, follow: p, r: R, dur: 0.7, tick: 0.1, pull: 220, dmg: 0, hitOpt: { quiet: true, slow: 0.3, slowDur: 0.4 } });
    W.addZone({ kind: 'gm_clangwave', owner: p, follow: p, x: p.x, y: p.y, r: R, dur: 0.7, tick: 9, upd() {} }); };      // 敲鍋的金屬音波
  return {
    // ── 小順子 ──
    xs_pounce(W, p) {      // 貓群：群貓撲擊
      const w = p.weapons[0], cats = (w.cs || []).concat(w.tg0 ? [w.tg0] : []), c = W.cluster(p.x, p.y, 480) || W.nearestEnemy(p.x, p.y, 480);
      if (c) cats.forEach((m, i) => {
        if (m.dead) return;
        const a = i * TAU / Math.max(1, cats.length), x = c.x + Math.cos(a) * 26, y = c.y + Math.sin(a) * 26;
        if (free(W, x, y)) { m.x = x; m.y = y; }
        W.addZone({ kind: 'xs_claw', owner: p, x: m.x, y: m.y, r: 85 * p.st.area, aux: i, dur: 0.55, tick: 9, upd() {} });      // 撲擊爪痕
        W.aoe(m.x, m.y, 85 * p.st.area, wdmg(p) * 2.6, p, { kb: 120, fx: 5, dot: ws(p).dot, dotEl: 3, dotDur: ws(p).dotDur });
      });
      addBuff(p, 'catrage', { t: 4 });
      W.addZone({ kind: 'xs_pawsign', owner: p, follow: p, x: p.x, y: p.y, r: 90, dur: 0.7, tick: 9, upd() {} });      // 腳下的召貓肉球印
      W.emit('r', p.x | 0, p.y | 0, 90, 2);
    },
    xs_chorus(W, p) {      // 呼嚕：呼嚕大合唱
      addBuff(p, 'chorus', { t: 5, dr: 0.2 });
      W.addZone({ kind: 'xs_chorus', owner: p, follow: p, x: p.x, y: p.y, r: 95, dur: 5, tick: 9, upd() {} });      // 身邊環繞的音符
      channel(W, p, 5, 1, (W2) => {
        const s = ws(p), w = p.weapons[0], src = (w.cs || []).concat(w.tg0 ? [w.tg0] : []), pts = src.length ? src : [p], done = new Set();
        for (const c of pts) {
          W2.emit('r', c.x | 0, c.y | 0, (s.purrR * 1.2) | 0, 2); W2.addZone({ kind: 'xs_purr', owner: p, x: c.x, y: c.y, r: s.purrR * 1.2, dur: 0.9, tick: 9, upd() {} });      // 呼嚕聲波
          W2.playersIn(c.x, c.y, s.purrR * 1.2, (q) => { if (done.has(q)) return; done.add(q); W2.heal(q, s.purrHeal * 1.2 + q.st.maxHp * 0.02, p); addBuff(q, 'purr', { t: 1.2, haste: 0.2 });
            if (p.bf.xs_purrShield) q.shield = Math.min(q.st.maxHp * 0.4, q.shield + q.st.maxHp * p.bf.xs_purrShield * 0.5); });
        }
      });
    },
    xs_cub(W, p) {         // 獅王：幼獅出籠
      const n = p.bf.xs_cubs || 1;
      for (let i = 0; i < n; i++) { const a = p.aim + (i - (n - 1) / 2) * 0.9, x = p.x + Math.cos(a) * 50, y = p.y + Math.sin(a) * 50; cub(W, p, free(W, x, y) ? x : p.x, free(W, x, y) ? y : p.y); }
      W.emit('sh', 6);
    },
    // ── 老瑾 ──
    lk_cage(W, p) {        // 誘餌：鈔票牢籠
      const s = ws(p), c = W.cluster(p.x, p.y, 460) || { x: p.x + Math.cos(p.aim) * 160, y: p.y + Math.sin(p.aim) * 160 };
      let x = c.x, y = c.y; if (solidAt(W.L, x, y)) { x = p.x; y = p.y; }
      throwDecoy(W, p, x, y, Object.assign({}, s, { tornado: 0, decoyR: s.decoyR * 1.35, decoyDur: 4, boomDmg: s.boomDmg * 1.6, boomR: s.boomR * 1.4 }), true);
      W.addZone({ kind: 'lk_cage', owner: p, x, y, r: s.decoyR * 0.9 * p.st.area, dur: 4, tick: 0.2, pull: 70, dmg: s.dmg * 0.1, hitOpt: { quiet: true, slow: 0.45, slowDur: 0.4 } });
      W.emit('r', x | 0, y | 0, 160, 1);
    },
    lk_gold(W, p) {        // 撒幣：金條砸落
      const s = ws(p), ts = near(W, p, W.enemiesIn(p.x, p.y, 520)).slice(0, 6);
      if (!ts.length) ts.push({ x: p.x + Math.cos(p.aim) * 180, y: p.y + Math.sin(p.aim) * 180 });
      ts.forEach((e, i) => {
        const tx = e.x, ty = e.y;
        W.addZone({ kind: 'lk_goldmark', owner: p, x: tx, y: ty, r: 80 * p.st.area, dur: 0.35 + i * 0.06, tick: 9, upd() {} });      // 落點預警
        lob(W, p, 'lk_goldbar', tx, ty, 0.35 + i * 0.06, (W2) => {
          W2.addZone({ kind: 'lk_goldhit', owner: p, x: tx, y: ty, r: 80 * p.st.area, aux: i, dur: 0.6, tick: 9, upd() {} });      // 金條砸地
          W2.aoe(tx, ty, 80 * p.st.area, wdmg(p) * 5 + s.boomDmg * 0.6, p, { kb: 180, stun: 0.4, fx: 1 });
          if (i < 3) W2.drop('c', tx + W2.rng.range(-30, 30), ty + W2.rng.range(-30, 30), 1);
        }, tx + W.rng.range(-40, 40), ty - 480);
      });
      W.emit('sh', 5);
    },
    lk_minitank(W, p) {    // 坦克：呼叫小坦克
      const n = p.bf.lk_tanks || 1;
      for (let i = 0; i < n; i++) { const a = p.aim + (i - (n - 1) / 2) * 1.1, x = p.x + Math.cos(a) * 70, y = p.y + Math.sin(a) * 70; const t = minitank(W, p, free(W, x, y) ? x : p.x, free(W, x, y) ? y : p.y, 8);
        W.addZone({ kind: 'lk_tankdrop', owner: p, x: t.x, y: t.y, r: 90, dur: 0.8, tick: 9, upd() {} }); W.addZone({ kind: 'lk_tankaura', owner: p, follow: t, x: t.x, y: t.y, r: 200, dur: 8, tick: 9, upd() {} }); }      // 空投落地＋腳下的金錢徽章
      W.emit('sh', 8);
    },
    // ── 農夫哥哥 ──
    nf_barrage(W, p) {     // 龍炎：龍炎彈幕
      const s = ws(p);
      W.addZone({ kind: 'nf_cast', owner: p, follow: p, x: p.x, y: p.y, r: 80, dur: 2, tick: 9, upd() {} });      // 腳下的龍炎法印
      channel(W, p, 2, 0.2, (W2) => {
        const t = W2.nearestEnemy(p.x, p.y, 560), a = t ? Math.atan2(t.y - p.y, t.x - p.x) : p.aim;
        W2.shoot(p, { kind: 'nf_fireball', a: a + W2.rng.range(-0.08, 0.08), speed: 364, dmg: wdmg(p) * 3.2, life: 1.714, r: 12, aoe: 110 * p.st.area, fx: 1, dot: Math.max(8, s.dot || 0), dotEl: 1, dotDur: 3, x: p.x, y: p.y - 18 });
      });
    },
    nf_scorch(W, p) {      // 領域：焦土
      const a = p.aim, s = ws(p), R = 75 * p.st.area * (s.trailR || 1);
      let n = 0;
      for (let i = 0; i < 6; i++) {
        const d = 50 + i * 72, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
        if (solidAt(W.L, x, y)) break;
        W.addZone({ kind: 'dragonfire', owner: p, x, y, r: R, dur: 6, tick: 0.4, dmg: wdmg(p) * 0.8, hitOpt: { dot: 10, dotEl: 1, dotDur: 2, slow: 0.3 + (s.trailSlow || 0), slowDur: 0.6, quiet: true } }); n++;
      }
      if (n) { const d0 = 50 - R * 0.9; W.addZone({ kind: 'nf_scorch', owner: p, x: p.x + Math.cos(a) * d0, y: p.y + Math.sin(a) * d0, a, len: (n - 1) * 72 + R * 1.8, w: R * 2, r: R, dur: 6, tick: 9, upd() {} }); }      // 整條焦土（蓋在火焰區域上面）
      W.emit('sh', 6);
    },
    nf_roar(W, p) {        // 龍威：龍王咆哮
      W.aoe(p.x, p.y, 220 * p.st.area, wdmg(p) * 3, p, { kb: 460, stun: 0.8, fx: 1 });
      allies(W, p, 600, (q) => { addBuff(q, 'dragonroar', { t: 6, dmg: 0.35, haste: 0.2 }); W.emit('r', q.x | 0, q.y | 0, 80, 1); W.addZone({ kind: 'nf_might', owner: p, follow: q, x: q.x, y: q.y, r: 40, dur: 6, tick: 9, upd() {} }); });
      W.addZone({ kind: 'nf_roar', owner: p, follow: p, x: p.x, y: p.y, r: 240 * p.st.area, dur: 1, tick: 9, upd() {} });      // 龍頭咆哮＋震波
      W.emit('r', p.x | 0, p.y | 0, 260, 1); W.emit('sh', 10);
    },
    // ── 鍋妹 ──
    gm_escort(W, p) {      // 鐵壁：鐵鍋護衛
      let tgt = null, lo = 2;
      allies(W, p, 700, (q) => { if (q === p) return; const r = q.hp / q.st.maxHp; if (r < lo) { lo = r; tgt = q; } });
      if (tgt) {
        const a = Math.atan2(tgt.y - p.y, tgt.x - p.x), d = Math.max(0, Math.sqrt(dist2(p.x, p.y, tgt.x, tgt.y)) - 40);
        dash(p, a, Math.min(d, 420), 0.44, { dmg: wdmg(p) * 2, hitR: 50, hitOpt: { kb: 260 } });
        W.addZone({ kind: 'gm_dash', owner: p, x: p.x, y: p.y - 12, a, len: Math.min(d, 420), w: 80, r: 40, dur: 1.1, tick: 9, upd() {} });      // 衝刺殘影
        addBuff(tgt, 'escort', { t: 4, dr: 0.5 }); W.emit('l', p.x | 0, (p.y - 30) | 0, tgt.x | 0, (tgt.y - 28) | 0, 8);
        W.addZone({ kind: 'gm_escort', owner: p, follow: tgt, x: tgt.x, y: tgt.y, r: 40, dur: 4, tick: 9, upd() {} });      // 隊友身前的護衛鍋蓋
      } else { const a = moveDir(p); dash(p, a, 220, 0.4, { dmg: wdmg(p) * 2.5, hitR: 56, hitOpt: { kb: 320, stun: 0.5 } }); W.addZone({ kind: 'gm_dash', owner: p, x: p.x, y: p.y - 12, a, len: 220, w: 80, r: 40, dur: 1.1, tick: 9, upd() {} }); }
      addBuff(p, 'hold', { t: 4, dr: 0.35 }); clang(W, p, 320);
      W.emit('t', p.x | 0, (p.y - 70) | 0, '我來擋！', 1);
    },
    gm_counter(W, p) {     // 回鍋：舉鍋 2 秒，結束時把挨的打加倍砸回去
      const t0 = p.stats.taken; clang(W, p, 340);
      addBuff(p, 'parry', { t: 2, dr: 0.8 });
      W.addZone({ kind: 'gm_parry', owner: p, follow: p, x: p.x, y: p.y, r: 120, dur: 2, tick: 9, upd() {} });      // 舉鍋蓄力
      channel(W, p, 2, 0.25, (W2) => { W2.aoe(p.x, p.y, (p.thornR || 90) * 1.3, (p.thorn || wdmg(p) * 0.6) * 0.8, p, { kb: 160, stun: p.thornStun || 0, noFx: true }); W2.emit('a', 'clang'); },
        (W2) => { if (p.down) return; const got = Math.max(0, p.stats.taken - t0) * 5;      // 減傷後實際吃到的約是原本的 1/5
          W2.aoe(p.x, p.y, 190 * p.st.area, wdmg(p) * 3 + got * 2, p, { kb: 480, stun: 1, fx: 9 }); W2.emit('sh', 12);
          W2.addZone({ kind: 'gm_smash', owner: p, x: p.x, y: p.y, r: 190 * p.st.area, aux: Math.min(255, got / Math.max(1, wdmg(p)) * 8) | 0, dur: 0.7, tick: 9, upd() {} }); });      // 砸回去的震波（aux 越大＝挨得越多）
    },
    gm_wok(W, p) {         // 熱炒：大火爆炒
      const s = ws(p); let off = p.aim;
      addBuff(p, 'wok', { t: 2.5, speed: -0.4, dr: 0.2 }); clang(W, p, 300);
      W.addZone({ kind: 'gm_wokflip', owner: p, follow: p, x: p.x, y: p.y, r: 60, dur: 2.5, tick: 9, upd() {} });      // 頭上翻鍋
      channel(W, p, 2.5, 0.25, (W2) => { off += 0.35; ring(W2, p, 6, 'gm_tossfire', { speed: 520, dmg: wdmg(p) * 0.9, pierce: 99, life: 0.55, r: 34, kb: 80, dot: Math.max(8, s.dot || 0), dotEl: 1, dotDur: 3 }, off); },
        (W2) => { if (p.down) return; W2.aoe(p.x, p.y, 200 * p.st.area, wdmg(p) * 3, p, { kb: 380, fx: 1, dot: 14, dotEl: 1, dotDur: 3 }); W2.emit('sh', 10);
          W2.addZone({ kind: 'gm_flamering', owner: p, x: p.x, y: p.y, r: 200 * p.st.area, dur: 0.7, tick: 9, upd() {} }); });      // 收尾的烈焰圈
    },
    // ── 夜梟 ──
    yx_bond(W, p) {        // 連結：共命
      let n = 0; allies(W, p, 620, (q) => { if (q !== p) n++; });
      addBuff(p, 'bond', { t: 6, dr: 0.3 });
      if (!n) { p.shield = Math.max(p.shield, p.st.maxHp * 0.35 * p.st.heal); W.addZone({ kind: 'yx_bond', owner: p, follow: p, x: p.x, y: p.y, r: 90, aux: 1, dur: 1.2, tick: 9, upd() {} }); return; }
      channel(W, p, 6, 0.25, (W2) => allies(W2, p, 620, (q) => { if (q === p) return; q.ward = { src: p, t: W2.time + 0.6, share: 0.5, cost: 0.3 }; W2.emit('l', p.x | 0, (p.y - 34) | 0, q.x | 0, (q.y - 28) | 0, 8); }));
      W.addZone({ kind: 'yx_bond', owner: p, follow: p, x: p.x, y: p.y, r: 90, dur: 6, tick: 9, upd() {} });      // 自己腳下的共命之環
      allies(W, p, 620, (q) => { if (q !== p) W.addZone({ kind: 'yx_bondmark', owner: p, follow: q, x: q.x, y: q.y, r: 40, dur: 6, tick: 9, upd() {} }); });      // 隊友頭上的羽心
    },
    yx_barrier(W, p) {     // 羽盾：羽之結界
      const x = p.x, y = p.y, R = 190 * p.st.area;
      W.addZone({ kind: 'yx_barrier', owner: p, x, y, r: R, dur: 5, tick: 1, tk: 0, upd(W2, z, dt) {
        W2.playersIn(x, y, R, (q) => addBuff(q, 'barrier', { t: 0.3, dr: 0.2 }));
        z.tk -= dt; if (z.tk > 0) return; z.tk += 1;
        W2.playersIn(x, y, R, (q) => { q.shield = Math.min(q.st.maxHp * 0.5, q.shield + q.st.maxHp * 0.05 * p.st.heal); W2.emit('r', q.x | 0, q.y | 0, 40, 5); });
      } });
    },
    yx_lamps(W, p) {       // 燈火：燈火齊放
      const s = ws(p); let off = p.aim;
      W.addZone({ kind: 'yx_lampring', owner: p, follow: p, x: p.x, y: p.y, r: 70, dur: 0.5, tick: 9, upd() {} });      // 每輪放燈的燈環
      channel(W, p, 1.6, 0.5, (W2) => { off += 0.2; W2.addZone({ kind: 'yx_lampring', owner: p, follow: p, x: p.x, y: p.y, r: 70, aux: 1, dur: 0.5, tick: 9, upd() {} }); ring(W2, p, 8, 'yx_lantern', { speed: 322, dmg: wdmg(p) * 1.3, pierce: 1 + (s.pierce || 0), life: 2.143, r: 9, homing: 7, y: p.y - 30 }, off); }, null);
      ring(W, p, 8, 'yx_lantern', { speed: 322, dmg: wdmg(p) * 1.3, pierce: 1 + (s.pierce || 0), life: 2.143, r: 9, homing: 7, y: p.y - 30 }, off);
    },
  };
};
