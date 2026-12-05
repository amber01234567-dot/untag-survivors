// 分支技能實作：遠攻：嗯雞抖、營長、紅髮深深、TK哥、哈基米、忘川、哞哞
// K 是 skills.js 傳進來的共用工具（channel、wdmg、minion、swing、addBuff、dash、moveDir、lob、ring、TAU、dist2、solidAt、SKILLS）
// 這裡也「同名覆寫」了這七隻的原技能與寶具：行為與原版相同，只是多讀分支旗標（p.bf.*），讓分支節點能強化它們。
import { angDiff } from '../core/util.js';
import { beamUpd } from './weapons.js';

export default (K) => {
  const { channel, wdmg, minion, swing, addBuff, dash, moveDir, lob, ring, TAU, dist2, solidAt, SKILLS } = K;
  const F = (p, k) => (p.bf && p.bf[k]) || 0;
  const near = (p, list) => list.slice().sort((a, b) => dist2(p.x, p.y, a.x, a.y) - dist2(p.x, p.y, b.x, b.y));
  const clusterOrAhead = (W, p, r, d = 160) => { const c = W.cluster(p.x, p.y, r); return c ? { x: c.x, y: c.y } : { x: p.x + Math.cos(p.aim) * d, y: p.y + Math.sin(p.aim) * d }; };
  const freeSpot = (W, x, y) => !solidAt(W.L, x, y) && !solidAt(W.L, x + 14, y) && !solidAt(W.L, x - 14, y);

  // ── 嗯雞抖 ──
  const ejdBlast = (W, p, x, y, base) => {      // 蓄能類爆炸 + 殘留電場
    const R = 150 * p.st.area * (1 + F(p, 'ejd_chargeR')) * (base.rMul || 1), d = base.dmg * (1 + F(p, 'ejd_chargeDmg'));
    W.aoe(x, y, R, d, p, { fx: 10, kb: 200 }); W.emit('sh', base.sh || 6);
    const fd = F(p, 'ejd_field');
    if (fd) W.addZone({ kind: 'zero', owner: p, x, y, r: R * 0.75, dur: fd, tick: 0.4, dmg: wdmg(p) * 0.9, hitOpt: { quiet: true, slow: 0.35, slowDur: 0.6 } });
  };
  // 光束：在 dur 秒內從 a0-half 掃到 a0+half
  const sweepBeam = (W, p, a0, half, dur, o) => W.addZone(Object.assign({ kind: 'beam', owner: p, a: a0 - half, len: 560 * (p.st.area * 0.5 + 0.5), w: 60 * p.st.area, dur, tick: 0.1, tk: 0, aux: 1,
    upd(W2, z, dt) { if (p.down) { z.dead = true; return; } z.a = a0 - half + Math.min(1, z.t / dur) * half * 2; z.x = p.x + Math.cos(z.a) * 22; z.y = p.y - 16 + Math.sin(z.a) * 22; z.tk -= dt; if (z.tk <= 0) { z.tk += z.tick; W2.zoneTick(z); } } }, o));

  // ── 營長 ──
  const airDmg = (p) => 1 + F(p, 'yz_airDmg'), airR = (p) => 1 + F(p, 'yz_airR');
  const bomb = (W, p, x, y, r, d, delay) => W.addZone({ kind: 'airstrike', owner: p, x, y, r, delay, dur: delay + 1.2, tick: 9, onStart(W2, z) {
    W2.aoe(z.x, z.y, z.r, d, p, { fx: 1, kb: 200 }); W2.emit('sh', 5);
    const nb = F(p, 'yz_napalm'); if (nb) W2.addZone({ kind: 'fire', owner: p, x: z.x, y: z.y, r: z.r * 0.7, dur: nb, tick: 0.4, dmg: d * 0.04, hitOpt: { quiet: true, dot: d * 0.02, dotEl: 1, dotDur: 2 } });
  } });
  const carpet = (W, p, mul) => {
    const c = clusterOrAhead(W, p, 520, 260), a = p.aim + 1.57, d = wdmg(p) * 26 * airDmg(p) * mul, R = 98 * airR(p);
    for (let row = -1; row <= 1; row++) for (let i = -3; i <= 3; i++) {
      const x = c.x + Math.cos(a) * i * 82 + Math.cos(p.aim) * row * 112, y = c.y + Math.sin(a) * i * 82 + Math.sin(p.aim) * row * 112;
      bomb(W, p, x, y, R, d, 0.7 + (row + 1) * 0.35 + Math.abs(i) * 0.05);
    }
  };

  // ── 紅髮深深 ──
  const pillar = (W, p, x, y, mul) => { W.emit('l', x | 0, (y - 460) | 0, x | 0, y | 0, 3); W.aoe(x, y, 75, wdmg(p) * 4.5 * mul * (1 + F(p, 'ss_pillar')), p, { fx: 4, stun: F(p, 'ss_pillarStun') }); };
  const smite = (W, p) => {      // 流派「天罰」：施放技能後額外降下光柱
    const n = F(p, 'ss_smite'); if (!n) return;
    let k = 0;
    channel(W, p, n * 0.15 + 0.3, 0.15, (W2) => { if (k++ >= n) return; const t = W2.randomEnemies(p.x, p.y, 460, 1)[0]; if (t) pillar(W2, p, t.x, t.y, 0.8); });
  };
  const bindAt = (W, p, x, y, rMul, dMul, kind = 'runebig') => W.addZone({ kind, owner: p, x, y, r: 175 * p.st.area * rMul * (1 + F(p, 'ss_bindR')), delay: 0.4, dur: 3.2 + F(p, 'ss_bindDur'), tick: 0.4, dmg: wdmg(p) * 0.8 * dMul, hitOpt: { stun: 0.5, slow: 0.6, slowDur: 1 } });

  // ── TK哥 ──
  const hole = (W, p, x, y, rMul, kind = 'blackhole', aux = 0) => {
    const vuln = F(p, 'tk_well');
    W.addZone({ kind, aux, owner: p, x, y, r: 190 * p.st.area * rMul * (1 + F(p, 'tk_holeR')), dur: 4 + F(p, 'tk_holeDur'), tick: 0.1, pull: 210 * (1 + F(p, 'tk_pull')), dmg: wdmg(p) * 0.16,
      hitOpt: vuln ? { quiet: true, corr: 0.3, corrV: vuln } : { quiet: true },
      onEnd(W2, z) { W2.aoe(z.x, z.y, z.r * 0.8, wdmg(p) * 9 * (1 + F(p, 'tk_boom')), p, { fx: 11, kb: 300 }); W2.emit('sh', 10); } });
  };

  // ── 哈基米 ──
  const rollOnce = (W, p) => {
    dash(p, moveDir(p), 180, 0.22, {});
    addBuff(p, 'roll', { t: 3.2 + F(p, 'hjm_rollDur'), haste: 0.6 + F(p, 'hjm_rollHaste'), dmg: F(p, 'hjm_rollDmg') });
    const n = F(p, 'hjm_rollShots'); if (n) ring(W, p, n, 'pistol', { speed: 760, dmg: wdmg(p) * 1.4, life: 0.7, pierce: 1, r: 7, y: p.y - 14 }, W.rng.next() * TAU);
  };

  // ── 忘川 ──
  const knifeRing = (W, p, off, kind = 'knife') => ring(W, p, 16 + F(p, 'wc_ringN'), kind, { speed: 700, dmg: wdmg(p) * 1.8 * (1 + F(p, 'wc_ringDmg')), pierce: 99, life: 0.7, ret: true, r: 8, slow: p.weapons[0].s.slow, slowDur: 1 }, off);

  // ── 哞哞 ──
  const missile = (W, p, a, d, aoe, kind = 'missile') => W.shoot(p, { kind, a, speed: 520, dmg: d, aoe: aoe * p.st.area, life: 1.1, r: 10, fx: 1, kb: 160 });

  return {
    // ═════ 原技能與寶具（同名覆寫：多讀分支旗標） ═════
    ejd_charge(W, p) {
      W.shoot(p, { kind: 'laserbolt', a: p.aim, speed: 620, dmg: wdmg(p) * 6 * (1 + F(p, 'ejd_chargeDmg')), life: 1.2, r: 18, fx: 10, kb: 200, aoe: 0,
        onHit(W2, pr) { pr.dead = true; W2.projEnd(pr); }, onEnd(W2, pr) { ejdBlast(W2, p, pr.x, pr.y, { dmg: wdmg(p) * 14 }); } });
      W.emit('sh', 6);
    },
    ejd_aurora(W, p) {
      const t = 4 + F(p, 'ejd_auroraDur');
      addBuff(p, 'aurora', { t, ult: 1 });
      W.addZone({ kind: 'beam', owner: p, follow: p, oy: -16, a: p.aim, len: 820, w: 72, dur: t, tick: 0.1, dmg: wdmg(p) * 3, burst: 1, aux: 1, turn: 2.6, upd: beamUpd });
      channel(W, p, t, 0.25, (W2) => W2.emit('sh', 4));
    },
    yz_suppress(W, p) { addBuff(p, 'suppress', { t: 4 + F(p, 'yz_supDur'), haste: 0.01, dr: F(p, 'yz_supDr') }); const w = p.weapons[0]; w.heat = 1; },
    yz_airstrike(W, p) {
      carpet(W, p, 1);
      const ag = F(p, 'yz_again'); if (ag) channel(W, p, 2.6, 9, () => {}, (W2) => { if (!p.down) carpet(W2, p, ag); });
    },
    ss_bind(W, p) { const c = clusterOrAhead(W, p, 520); bindAt(W, p, c.x, c.y, 1, 1); smite(W, p); },
    ss_seal(W, p) {
      p.stealth = 6; addBuff(p, 'shadow', { t: 6, speed: 0.25, ult: 1 });
      const z = W.addZone({ kind: 'seal', owner: p, follow: p, r: 330 * (1 + F(p, 'ss_sealR')), dur: 6, tick: 0.5, dmg: 0, hitOpt: { slow: 0.4, slowDur: 0.8, quiet: true } });
      channel(W, p, 6, 0.16, (W2) => {
        const t = W2.randomEnemies(p.x, p.y, z.r, 1)[0];
        pillar(W2, p, t ? t.x : p.x + W2.rng.range(-240, 240), t ? t.y : p.y + W2.rng.range(-240, 240), 1);
      });
    },
    tk_hole(W, p) { const c = clusterOrAhead(W, p, 520); hole(W, p, c.x, c.y, 1); },
    tk_zero(W, p) {
      const targets = W.enemiesIn(p.x, p.y, 720).slice(), vuln = F(p, 'tk_vuln'), zd = 1 + F(p, 'tk_zeroDmg');
      W.addZone({ kind: 'zero', owner: p, follow: p, r: 720, dur: 3.2, tick: 9 });
      for (const e of targets) { e.mark = 4; e.cnt = 3; if (vuln) { e.corr = Math.max(e.corr || 0, 3.5); e.corrV = Math.max(e.corrV || 0, vuln); } }
      let n = 3;
      channel(W, p, 3.1, 1, (W2) => {
        n--;
        for (const e of targets) { if (e.dead) continue; e.cnt = n; if (n > 0) W2.emit('t', e.x | 0, (e.y - 30) | 0, String(n), 4); else { W2.emit('b', e.x | 0, e.y | 0, 50, 11); W2.strike(p, e, (wdmg(p) * 12 + (e.def.boss || e.elite ? 0 : e.maxHp * 0.3)) * zd, { quiet: false }); } }
        if (n <= 0) W2.emit('sh', 16);
      });
    },
    hjm_roll(W, p) { rollOnce(W, p); },
    hjm_storm(W, p) {
      const t = 6 + F(p, 'hjm_stormDur'), n = 14 + F(p, 'hjm_stormN'), d = wdmg(p) * 1.5 * (1 + F(p, 'hjm_stormDmg'));
      addBuff(p, 'storm', { t, haste: 0.5, ult: 1 });
      let off = 0;
      channel(W, p, t, 0.22, (W2) => { off += 0.19; ring(W2, p, n, 'pistol', { speed: 760, dmg: d, life: 0.8, pierce: 1, r: 7, y: p.y - 14 }, off); });
    },
    wc_ring(W, p) { knifeRing(W, p, p.aim); },
    mou_ram(W, p) {
      dash(p, moveDir(p), 300, 0.3, { dmg: (60 + wdmg(p) * 1.5) * (1 + F(p, 'mou_ramDmg')), hitR: 64, hitOpt: { kb: 520, stun: 0.8 } });
      if (F(p, 'mou_guard')) addBuff(p, 'siegeguard', { t: 3.3, dr: F(p, 'mou_guard') });
      W.emit('sh', 6);
    },
    mou_barrage(W, p) {
      const d = 55 + wdmg(p) * 1.6;
      channel(W, p, 3.5, 0.09 / (1 + F(p, 'mou_more')), (W2) => {
        const t = W2.randomEnemies(p.x, p.y, 560, 1)[0];
        const tx = t ? t.x : p.x + W2.rng.range(-380, 380), ty = t ? t.y : p.y + W2.rng.range(-260, 260);
        lob(W2, p, 'missile', tx, ty, 0.4, (W3) => { W3.aoe(tx, ty, 95, d, p, { kb: 240, fx: 1 }); W3.emit('sh', 3); }, tx + W2.rng.range(-60, 60), ty - 480);
      });
    },

    // ═════ 分支技能 ═════
    // 嗯雞抖
    ejd_sweep(W, p) {      // 貫穿：稜鏡掃射
      const s = p.weapons[0].s;
      sweepBeam(W, p, p.aim, 1.05, 1.5, { kind: 'ejd_prism', w: 60 * p.st.area * Math.min(2, Math.max(1, s.width / 24)), dmg: wdmg(p) * 2.2, burst: s.burst, hitOpt: { quiet: false, dot: s.dot, dotEl: 1, dotDur: s.dotDur } });
      W.emit('sh', 5);
    },
    ejd_full(W, p) {       // 蓄能：滿載砲
      addBuff(p, 'charging', { t: 0.6, speed: -0.6 });
      W.emit('r', p.x | 0, p.y | 0, 90, 0);
      W.addZone({ kind: 'ejd_charge', owner: p, follow: p, x: p.x, y: p.y, r: 90, dur: 0.6, tick: 9, upd() {} });      // 蓄能：能量往中心收束
      channel(W, p, 0.6, 9, () => {}, (W2) => {
        if (p.down) return;
        W2.shoot(p, { kind: 'ejd_bigshot', a: p.aim, speed: 560, dmg: wdmg(p) * 4 * (1 + F(p, 'ejd_chargeDmg')), pierce: 99, life: 0.9, r: 30, fx: 10, kb: 260,
          onEnd(W3, pr) { ejdBlast(W3, p, pr.x, pr.y, { dmg: wdmg(p) * 22, rMul: 1.4, sh: 14 }); W3.addZone({ kind: 'ejd_nova', owner: p, x: pr.x, y: pr.y, r: 150 * p.st.area * (1 + F(p, 'ejd_chargeR')) * 1.4, dur: 0.7, tick: 9, upd() {} }); } });      // 飛到底的稜鏡大爆炸
        W2.emit('sh', 8);
      });
    },
    ejd_lock(W, p) {       // 過載：雷射鎖定
      const s = p.weapons[0].s;
      W.addZone({ kind: 'ejd_lock', owner: p, a: p.aim, len: s.len * (p.st.area * 0.5 + 0.5), w: s.width * p.st.area, dur: 3, tick: 0.1, tk: 0, dmg: wdmg(p) * 1.1, burst: s.burst, hitOpt: { quiet: false, dot: s.dot, dotEl: 1, dotDur: s.dotDur },
        upd(W2, z, dt) {
          if (p.down) { z.dead = true; return; }
          const t = W2.nearestEnemy(p.x, p.y, z.len); if (t) z.a += angDiff(z.a, Math.atan2(t.y - (p.y - 16), t.x - p.x)) * Math.min(1, dt * 9);
          z.aux = t ? Math.min(z.len, Math.hypot(t.x - p.x, t.y - (p.y - 16))) | 0 : 0;      // 純視覺：鎖定標記畫在目標距離上
          z.x = p.x + Math.cos(z.a) * 22; z.y = p.y - 16 + Math.sin(z.a) * 22; z.tk -= dt; if (z.tk <= 0) { z.tk += z.tick; W2.zoneTick(z); }
        } });
      W.emit('r', p.x | 0, p.y | 0, 70, 0);
    },
    // 營長
    yz_spin(W, p) {        // 彈幕：旋轉掃射
      const s = p.weapons[0].s, every = 0.05 / (1 + F(p, 'yz_spinMore'));
      let a = p.aim;
      addBuff(p, 'spinfire', { t: 2.5, speed: -0.3 });
      W.addZone({ kind: 'yz_spinfx', owner: p, follow: p, x: p.x, y: p.y, r: 110, dur: 2.5, tick: 9, upd() {} });      // 特效：腳下旋轉的曳光彈環
      channel(W, p, 2.5, every, (W2) => { a += 0.42; for (let k = 0; k < 2; k++) W2.shoot(p, { kind: 'yz_round', a: a + k * Math.PI, speed: 900, dmg: wdmg(p) * 1.6, pierce: (s.pierce || 0) + 1, life: 0.55, r: 7, slow: s.slow, slowDur: s.slowDur, y: p.y - 14 }); });
    },
    yz_suppress2(W, p) {   // 壓制：鎮壓彈幕
      SKILLS.yz_suppress(W, p);
      W.addZone({ kind: 'yz_fan', owner: p, x: p.x + Math.cos(p.aim) * 20, y: p.y - 14 + Math.sin(p.aim) * 20, a: p.aim, len: 300, w: 260, r: 40, dur: 0.4, tick: 9, upd() {} });      // 特效：扇形槍口爆焰
      for (let i = 0; i < 15; i++) W.shoot(p, { kind: 'yz_heavy', a: p.aim + (i / 14 - 0.5) * 1.0, speed: 950, dmg: wdmg(p) * 5, pierce: 6, life: 0.6, r: 10, slow: 0.5, slowDur: 1.5, kb: 120, y: p.y - 14 });
      W.emit('sh', 7);
    },
    yz_shell(W, p) {       // 空襲：呼叫砲擊
      const c = clusterOrAhead(W, p, 560, 260), R = 115 * airR(p) * p.st.area, d = wdmg(p) * 24 * airDmg(p);
      W.addZone({ kind: 'yz_mark', owner: p, x: c.x, y: c.y, r: R, dur: 1, tick: 9 });
      for (let i = 0; i < 3; i++) {
        const a = i * TAU / 3 + p.aim, x = c.x + Math.cos(a) * 55, y = c.y + Math.sin(a) * 55, dl = 1 + i * 0.18;
        bomb(W, p, x, y, R, d, dl);
        W.addZone({ kind: 'yz_drop', owner: p, x, y, r: R, delay: dl, dur: dl + 0.6, aux: Math.round(dl * 100), tick: 9, upd() {} });      // 特效：砲彈落下＋爆炸
      }
    },
    // 紅髮深深
    ss_volley(W, p) {      // 符文：符文齊射
      const s = p.weapons[0].s;
      W.addZone({ kind: 'ss_halo', owner: p, follow: p, x: p.x, y: p.y, r: 100, dur: 0.5, tick: 9, upd() {} });      // 特效：十二符印冠環
      ring(W, p, 12, 'ss_rune', { speed: 430, dmg: wdmg(p) * 2.4, pierce: s.pierce || 0, homing: (s.homing || 6) + 2, life: 1.8 * (s.life / 1.7 || 1), r: 9, y: p.y - 14 }, p.aim);
      smite(W, p);
    },
    ss_bind2(W, p) {       // 法陣：連環束縛
      const used = [];
      for (let i = 0; i < 3; i++) {
        let c = null;
        for (const e of near(p, W.enemiesIn(p.x, p.y, 560))) if (used.every((u) => dist2(u.x, u.y, e.x, e.y) > 200 * 200)) { c = e; break; }
        const a = p.aim + (i - 1) * 0.9, pos = c ? { x: c.x, y: c.y } : { x: p.x + Math.cos(a) * 220, y: p.y + Math.sin(a) * 220 };
        used.push(pos); bindAt(W, p, pos.x, pos.y, 0.72, 0.85, 'ss_bind');
      }
      smite(W, p);
    },
    ss_judge(W, p) {       // 封印：光柱審判
      const ts = near(p, W.enemiesIn(p.x, p.y, 520)).slice(0, 8);
      let i = 0;
      const jfx = (W2, x, y) => { W2.addZone({ kind: 'ss_pillar', owner: p, x, y, r: 75, dur: 0.55, tick: 9, upd() {} }); W2.addZone({ kind: 'ss_jmark', owner: p, x, y, r: 75, aux: i, dur: 0.7, tick: 9, upd() {} }); };      // 特效：光柱＋審判印
      channel(W, p, 8 * 0.12 + 0.2, 0.12, (W2) => { const e = ts[i++]; if (e && !e.dead) { pillar(W2, p, e.x, e.y, 1.6); jfx(W2, e.x, e.y); } });
      if (!ts.length) { pillar(W, p, p.x + Math.cos(p.aim) * 160, p.y + Math.sin(p.aim) * 160, 1.6); jfx(W, p.x + Math.cos(p.aim) * 160, p.y + Math.sin(p.aim) * 160); }
      smite(W, p);
    },
    // TK哥
    tk_burst(W, p) {       // 鬼火：鬼火齊放
      const s = p.weapons[0].s, mul = 9 / 5 * (s.nine ? 3 : 1) * 0.7;
      W.addZone({ kind: 'tk_burstfx', owner: p, follow: p, x: p.x, y: p.y, r: 120, dur: 0.5, tick: 9, upd() {} });      // 特效：故障電路環
      ring(W, p, 8, 'tk_wisp', { speed: 520, homing: 8, dmg: wdmg(p) * mul, aoe: s.aoe ? s.aoe * p.st.area : 0, life: 1.6, aux: 9, r: 9, fx: 6, y: p.y - 22 }, p.aim);
      W.emit('r', p.x | 0, p.y | 0, 60, 0);
    },
    tk_twin(W, p) {        // 黑洞：雙子黑洞
      const ts = near(p, W.enemiesIn(p.x, p.y, 560));
      const c1 = W.cluster(p.x, p.y, 520) || { x: p.x + Math.cos(p.aim) * 180, y: p.y + Math.sin(p.aim) * 180 };
      const far = ts.filter((e) => dist2(e.x, e.y, c1.x, c1.y) > 260 * 260);
      const c2 = far[0] || { x: p.x - Math.cos(p.aim) * 180, y: p.y - Math.sin(p.aim) * 180 };
      hole(W, p, c1.x, c1.y, 0.75, 'tk_hole', 0); hole(W, p, c2.x, c2.y, 0.75, 'tk_hole', 1);
    },
    tk_hack(W, p) {        // 駭入：駭入
      const ts = near(p, W.enemiesIn(p.x, p.y, 520)).slice(0, 8), v = 0.25 + F(p, 'tk_vuln');
      for (const e of ts) {
        e.mark = 5; e.corr = Math.max(e.corr || 0, 5); e.corrV = Math.max(e.corrV || 0, v);
        W.emit('l', p.x | 0, (p.y - 20) | 0, e.x | 0, e.y | 0, 2); W.emit('t', e.x | 0, (e.y - 28) | 0, 'HACK', 4);
        W.addZone({ kind: 'tk_link', owner: p, x: p.x, y: p.y - 20, a: Math.atan2(e.y - 14 - (p.y - 20), e.x - p.x), len: Math.hypot(e.x - p.x, e.y - 14 - (p.y - 20)), w: 34, r: 30, aux: e.id & 255, dur: 0.45, tick: 9, upd() {} });      // 特效：資料流＋鎖定框
        W.addZone({ kind: 'tk_lock', owner: p, follow: e, x: e.x, y: e.y, r: e.r, dur: 5, tick: 9, upd() {} });
        W.strike(p, e, wdmg(p) * 3, { quiet: false });
      }
    },
    // 哈基米
    hjm_roll2(W, p) {      // 翻滾：連環翻滾
      W.addZone({ kind: 'hjm_trail', owner: p, x: p.x, y: p.y - 12, a: moveDir(p), len: 180, w: 80, r: 40, aux: p.sk2 ? 1 : 0, dur: 0.5, tick: 9, upd() {} });      // 特效：漫畫速度線殘影
      rollOnce(W, p);
      if (!p.sk2) { p.sk2 = 1; p.skillCd = 0.35; } else p.sk2 = 0;
    },
    hjm_dual(W, p) {       // 雙槍：雙槍亂舞
      const s = p.weapons[0].s;
      addBuff(p, 'gunkata', { t: 2, speed: -0.2 });
      W.addZone({ kind: 'hjm_kata', owner: p, follow: p, x: p.x, y: p.y, r: 95, dur: 2, tick: 9, upd() {} });      // 特效：腳下槍火環
      channel(W, p, 2, 0.1, (W2) => {
        for (const e of near(p, W2.enemiesIn(p.x, p.y, 480)).slice(0, 4)) W2.shoot(p, { kind: 'hjm_round', a: Math.atan2(e.y - (p.y - 14), e.x - p.x), speed: 900, dmg: wdmg(p) * 1.1, bounce: s.bounce || 0, pierce: s.pierce || 0, life: 0.7, r: 7, y: p.y - 14 });
      });
    },
    hjm_rain(W, p) {       // 風暴：子彈雨
      const c = clusterOrAhead(W, p, 520, 220), n = 24 + F(p, 'hjm_stormN') * 2, d = wdmg(p) * 2.2 * (1 + F(p, 'hjm_stormDmg')), R = 150 * p.st.area;
      W.addZone({ kind: 'hjm_rain', owner: p, x: c.x, y: c.y, r: R, dur: 1.6, tick: 9 });
      W.addZone({ kind: 'hjm_drops', owner: p, x: c.x, y: c.y, r: R, aux: (W.time * 100 | 0) % 997, dur: 1.6, tick: 9, upd() {} });      // 特效：落下的金色子彈
      let k = 0;
      channel(W, p, 1.55, 1.5 / n, (W2) => {
        if (k++ >= n) return;
        const a = W2.rng.next() * TAU, r = Math.sqrt(W2.rng.next()) * R, x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r;
        W2.emit('l', (x + 40) | 0, (y - 420) | 0, x | 0, y | 0, 0); W2.aoe(x, y, 42 * p.st.area, d, p, { fx: 1, kb: 60, noFx: k % 3 !== 0 });
      });
    },
    // 忘川
    wc_ring2(W, p) {       // 迴旋：迴旋刃環
      knifeRing(W, p, p.aim, 'wc_knife');
      W.addZone({ kind: 'wc_ripple', owner: p, follow: p, x: p.x, y: p.y, r: 150, dur: 0.6, tick: 9, upd() {} });      // 特效：冥河水紋
      channel(W, p, 0.3, 9, () => {}, (W2) => { if (!p.down) { knifeRing(W2, p, p.aim + Math.PI / (16 + F(p, 'wc_ringN')), 'wc_knife'); W2.addZone({ kind: 'wc_ripple', owner: p, follow: p, x: p.x, y: p.y, r: 150, aux: 1, dur: 0.6, tick: 9, upd() {} }); } });
    },
    wc_blades(W, p) {      // 刀陣：千刃陣
      const s = p.weapons[0].s, n = 8, R = 115 * p.st.area, hit = new Map(), blades = [];
      for (let i = 0; i < n; i++) blades.push(W.shoot(p, { kind: 'wc_blade', orbit: true, life: 1e9, speed: 0, dmg: 0, r: 20 }));
      addBuff(p, 'bladeguard', { t: 6, dr: 0.3 });
      W.addZone({ kind: 'wc_array', owner: p, follow: p, x: p.x, y: p.y, r: R + 45, dur: 6, tick: 9, upd() {} });      // 特效：腳下的冥河漩渦
      let rot = p.aim;
      W.addZone({ kind: 'shadow', owner: p, follow: p, r: 0, dur: 6, tick: 9,
        upd(W2, z, dt) {
          rot += dt * 6;
          blades.forEach((o, i) => {
            const a = rot + i * TAU / n; o.x = p.x + Math.cos(a) * R; o.y = p.y - 12 + Math.sin(a) * R * 0.86; o.a = a + 1.57;
            if (p.down) return;
            W2.hash.query(o.x, o.y, 26, (e) => { const k = e.id * 16 + i; if ((hit.get(k) || 0) > W2.time) return; hit.set(k, W2.time + 0.35); W2.strike(p, e, wdmg(p) * 1.7, { kb: 60, slow: s.slow, slowDur: s.slowDur, sx: p.x, sy: p.y }); });
          });
        },
        onEnd() { for (const o of blades) o.dead = true; } });
    },
    wc_hunt(W, p) {        // 追魂：追魂刃
      const s = p.weapons[0].s;
      const ts = W.enemiesIn(p.x, p.y, 560).slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, 5);
      for (const e of ts) {
        const low = e.hp < e.maxHp * 0.3;
        W.addZone({ kind: 'wc_mark', owner: p, follow: e, x: e.x, y: e.y, r: e.r, dur: 1, tick: 9, upd() {} });      // 特效：目標頭上的魂印
        W.shoot(p, { kind: 'wc_soul', aux: low ? 1 : 0, a: Math.atan2(e.y - p.y, e.x - p.x), speed: 820, homing: 12, dmg: wdmg(p) * 4 * (low ? 2 : 1), pierce: 0, life: 1.2, r: 16, crit: low, dot: s.dot, dotEl: 3, dotDur: s.dotDur || 3, y: p.y - 14 });
      }
      W.emit('r', p.x | 0, p.y | 0, 70, 0);
    },
    // 哞哞
    mou_salvo(W, p) {      // 火箭：集束火箭
      const n = 7 + F(p, 'mou_salvo'), s = p.weapons[0].s, aoe = Math.max(80, s.aoe || 0);
      for (let i = 0; i < n; i++) missile(W, p, p.aim + (i / (n - 1) - 0.5) * 1.1, wdmg(p) * 2.6, aoe, 'mou_rocket');
      W.addZone({ kind: 'mou_launch', owner: p, x: p.x + Math.cos(p.aim) * 16, y: p.y - 14 + Math.sin(p.aim) * 16, a: p.aim, len: 230, w: 210, r: 40, dur: 0.45, tick: 9, upd() {} });      // 特效：發射火焰與濃煙
      W.emit('sh', 8);
    },
    mou_stomp(W, p) {      // 攻城：鐵蹄踐踏
      if (F(p, 'mou_guard')) addBuff(p, 'siegeguard', { t: 4.2, dr: F(p, 'mou_guard') });
      let k = 0;
      channel(W, p, 1.25, 0.4, (W2) => {
        k++; const R = (150 + k * 30) * p.st.area;
        W2.aoe(p.x, p.y, R, (40 + wdmg(p) * 1.4) * (k === 3 ? 1.8 : 1) * (1 + F(p, 'mou_ramDmg') * 0.5), p, { kb: 260, stun: k === 3 ? 1 : 0.5, fx: 9 });
        W2.emit('r', p.x | 0, p.y | 0, R | 0, 1); W2.emit('sh', k === 3 ? 12 : 6);
        W2.addZone({ kind: 'mou_quake', owner: p, x: p.x, y: p.y, r: R, aux: k, dur: 0.6, tick: 9, upd() {} });      // 特效：蹄印裂地＋塵土環
      });
    },
    mou_turret(W, p) {     // 砲台：架設砲台
      const n = Math.max(1, F(p, 'mou_turrets')), range = 420 * (1 + F(p, 'mou_tRange')), aoe = 70 * (1 + F(p, 'mou_tAoe')) * p.st.area, cd = 0.75 / (1 + F(p, 'mou_tHaste'));
      for (let i = 0; i < n; i++) {
        const a = p.aim + (n > 1 ? (i / (n - 1) - 0.5) * 2.2 : 0);
        let x = p.x + Math.cos(a) * 60, y = p.y + Math.sin(a) * 60; if (!freeSpot(W, x, y)) { x = p.x; y = p.y; }
        const m = minion(W, p, 'tank', x, y,      // 圖先借用坦克（之後補砲台專屬圖）
           { life: 10, speed: 0, dmg: 30 + wdmg(p) * 1.2, cd, r: 12, aoe });
        W.addZone({ kind: 'mou_pad', owner: p, follow: m, x, y, r: 42, dur: 10, tick: 9, upd() {} }); W.addZone({ kind: 'mou_turret', owner: p, follow: m, x, y, r: 20, dur: 10, tick: 9, upd() {} });      // 特效：專屬砲台圖與底座
        const tick = m.upd;
        m.upd = (W2, mm, dt) => {      // 砲台不移動；射程內就開砲（借用召喚物的攻擊流程）
          const t = W2.nearestEnemy(mm.x, mm.y, range);
          mm.r = t ? Math.max(12, Math.hypot(t.x - mm.x, t.y - mm.y) - t.r + 2) : 12;
          tick(W2, mm, dt);
        };
      }
      W.emit('r', p.x | 0, p.y | 0, 80, 1);
    },
  };
};
