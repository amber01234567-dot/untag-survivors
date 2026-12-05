// 分支技能實作：輔助（一）：賴姐姐、羊弟弟、ALLEN、跳跳、起秋、貓貓蟲
// K 是 skills.js 傳進來的共用工具（channel、wdmg、minion、swing、addBuff、dash、moveDir、lob、ring、TAU、dist2、solidAt、SKILLS）
// 這裡除了新的分支技能，也會覆寫幾個原本的技能與寶具（同名 key），讓分支節點的旗標能作用在上面；沒點分支時行為與原本相同。
import { plantMine } from './weapons.js';

export default (K) => {
  const { channel, wdmg, minion, swing, addBuff, dash, moveDir, lob, ring, TAU, dist2, solidAt, SKILLS } = K;
  const allies = (W, p, r, cb) => { for (const q of W.players) if (!q.gone && !q.down && (!r || dist2(p.x, p.y, q.x, q.y) <= r * r)) cb(q); };
  const clusterOrAhead = (W, p, r, d = 160) => { const c = W.cluster(p.x, p.y, r); return c ? { x: c.x, y: c.y } : { x: p.x + Math.cos(p.aim) * d, y: p.y + Math.sin(p.aim) * d }; };
  const free = (W, x, y) => !solidAt(W.L, x, y) && !solidAt(W.L, x + 12, y) && !solidAt(W.L, x - 12, y);
  const near = (W, p, list) => list.slice().sort((a, b) => dist2(p.x, p.y, a.x, a.y) - dist2(p.x, p.y, b.x, b.y));
  // 賴姐姐：技能治療到的人附帶「強心」增傷
  const ljTouch = (W, p, q) => { if (p.bf.lj_heart) addBuff(q, 'heart', { t: 5, dmg: p.bf.lj_heart }); };
  // ALLEN：「金剛護體」——施放技能時附近隊友獲得護盾
  const alShield = (W, p) => { const v = p.bf.al_shield; if (!v) return; allies(W, p, 420, (q) => { q.shield = Math.max(q.shield, q.st.maxHp * v * p.st.heal); W.emit('r', q.x | 0, q.y | 0, 50, 3); }); };
  // 跳跳：一次跳躍（落地震地＋撒地雷）。袋鼠跳與連環跳共用
  const ttJump = (W, p, a, dist, dur, mines, after) => {
    const f = p.bf;
    let tx = p.x, ty = p.y;
    for (let d = dist; d >= 0; d -= 25) { const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d; if (free(W, x, y)) { tx = x; ty = y; break; } }
    p.jump = { t: 0, dur, sx: p.x, sy: p.y, tx, ty, h: 90, onLand(W2, q) {
      const w = q.weapons[0];
      W2.aoe(q.x, q.y, 135 * q.st.area * (1 + (f.tt_landR || 0)), w.s.dmg * 1.6 * (1 + (f.tt_land || 0)), q, { stun: 1 + (f.tt_stun || 0), kb: 260, fx: 5 }); W2.emit('sh', 8);
      const n = mines + (f.tt_mines || 0);
      for (let i = 0; i < n; i++) { const an = i * TAU / n + 0.3, x = q.x + Math.cos(an) * 85, y = q.y + Math.sin(an) * 85; if (!solidAt(W2.L, x, y)) (w.mines || (w.mines = [])).push(plantMine(W2, q, x, y, w.s)); }
      if (after) after(W2, q);
    } };
  };
  // 跳跳：煙火（爆炸後可能分裂）
  const firework = (W, p, tx, ty, dmg, small) => {
    const R = (small ? 60 : 95) * p.st.area * (1 + (p.bf.tt_fwR || 0));
    const sx = p.x, sy = p.y - 20, T = small ? 0.3 : 0.45;
    W.addZone({ kind: 'tt_rocket', owner: p, x: sx, y: sy, a: Math.atan2(ty - sy, tx - sx), len: Math.hypot(tx - sx, ty - sy), w: 30, r: 30, dur: T, aux: small ? 1 : 0, tick: 9, upd() {} });      // 特效：沿拋物線飛的煙火（原本的子彈改成不畫）
    lob(W, p, 'tt_shell', tx, ty, T, (W2) => {
      W2.addZone({ kind: 'tt_fw', owner: p, x: tx, y: ty, r: R, dur: 0.7, aux: small ? 1 : 0, tick: 9, upd() {} });      // 特效：煙火炸開
      W2.aoe(tx, ty, R, dmg, p, { fx: 12, kb: 160 });
      if (!small && p.bf.tt_split && W2.rng.next() < p.bf.tt_split) for (let i = 0; i < 3; i++) { const a = W2.rng.range(0, TAU), d = W2.rng.range(50, 110); firework(W2, p, tx + Math.cos(a) * d, ty + Math.sin(a) * d, dmg * 0.4, true); }
    });
  };

  const O = {
    // ═══ 賴姐姐 ═══
    lj_aid(W, p) {         // （覆寫）急救針：讀取「仁心」「強心」
      const k = 1 + (p.bf.lj_aid || 0);
      allies(W, p, 520, (q) => { W.heal(q, q.st.maxHp * 0.35 * k, p, p.bf.lj_over); addBuff(q, 'aid', { t: 4, regen: q.st.maxHp * 0.03 * k }); ljTouch(W, p, q); if (q !== p) W.emit('l', p.x | 0, (p.y - 16) | 0, q.x | 0, (q.y - 16) | 0, 2); W.emit('r', q.x | 0, q.y | 0, 60, 2); });
    },
    lj_revive(W, p) {      // （覆寫）起死回生：讀取「強心針」
      for (const q of W.players) { if (q.gone) continue; if (q.down) { W.revive(q, 0.6, true); W.emit('t', q.x | 0, (q.y - 60) | 0, '起死回生！', 2); } W.heal(q, q.st.maxHp, p); q.invuln = Math.max(q.invuln, 3); if (p.bf.lj_rev) addBuff(q, 'revdmg', { t: 8, dmg: p.bf.lj_rev }); W.emit('r', q.x | 0, q.y | 0, 120, 2); }
      W.addZone({ kind: 'heal', owner: p, follow: p, r: 230, dur: 8, tick: 0.5, heal: 14, buff: { t: 1, regen: 2 } });
    },
    lj_ward(W, p) {        // 醫療：治療結界
      const k = 1 + (p.bf.lj_aid || 0), R = 190 * p.st.area;
      W.addZone({ kind: 'heal', owner: p, x: p.x, y: p.y, r: R, dur: 6, tick: 0.5, heal: 3 + p.st.maxHp * 0.02 * k, buff: { t: 0.7, dr: 0.2 } });
      W.addZone({ kind: 'lj_ward', owner: p, x: p.x, y: p.y, r: R, dur: 6, tick: 9, upd() {} });      // 特效：粉紅醫療結界＋飄起的十字
      allies(W, p, R, (q) => { W.heal(q, q.st.maxHp * 0.1 * k, p, p.bf.lj_over); ljTouch(W, p, q); });
      W.emit('r', p.x | 0, p.y | 0, R | 0, 2);
    },
    lj_venom(W, p) {       // 毒針：致命注射
      const s = p.weapons[0].s;
      ring(W, p, 12, 'lj_needle', { speed: 620, dmg: wdmg(p) * 2.2, pierce: 3, life: 0.8, r: 9, dot: (s.dot || 16) * 1.5, dotEl: 2, dotDur: (s.dotDur || 3) + 1, corr: 4, corrV: 0.15, slow: s.slow || 0, slowDur: s.slowDur || 0, y: p.y - 14 }, p.aim);
      W.addZone({ kind: 'lj_venomburst', owner: p, follow: p, x: p.x, y: p.y, r: 120, dur: 0.5, tick: 9, upd() {} });      // 特效：紫色毒液炸開
      W.emit('r', p.x | 0, p.y | 0, 80, 2); W.emit('sh', 4);
    },
    lj_adren(W, p) {       // 強心：腎上腺素
      W.addZone({ kind: 'lj_adren', owner: p, follow: p, x: p.x, y: p.y, r: 230, dur: 0.8, tick: 9, upd() {} });      // 特效：心電圖光環擴散
      allies(W, p, 560, (q) => { W.addZone({ kind: 'lj_adrenheart', owner: p, follow: q, x: q.x, y: q.y, r: 30, dur: 1.4, tick: 9, upd() {} }); W.heal(q, q.st.maxHp * 0.15 * (1 + (p.bf.lj_aid || 0)), p); addBuff(q, 'adren', { t: 6, haste: 0.35, speed: 0.15 }); ljTouch(W, p, q); if (q !== p) W.emit('l', p.x | 0, (p.y - 16) | 0, q.x | 0, (q.y - 16) | 0, 2); W.emit('r', q.x | 0, q.y | 0, 70, 1); });
    },

    // ═══ 羊弟弟 ═══
    yd_party(W, p) {       // （覆寫）烤肉派對：讀取「派對主人」
      const k = p.bf.yd_party || 0;
      W.addZone({ kind: 'grill', owner: p, x: p.x, y: p.y, r: 155 * p.st.area * (1 + k), dur: 8 + (p.bf.yd_partyDur || 0), tick: 0.5, dmg: wdmg(p) * 0.5, heal: 7 * (1 + k), buff: { t: 1, haste: 0.2 }, hitOpt: { dot: 8, dotDur: 2, quiet: true } });
    },
    yd_inferno(W, p) {     // （覆寫）炭火地獄：讀取「炭火地獄」
      const R = 280 * (1 + (p.bf.yd_infR || 0)), k = 1 + (p.bf.yd_infDmg || 0);
      W.addZone({ kind: 'fire', owner: p, x: p.x, y: p.y, r: R, dur: 7, tick: 0.4, dmg: wdmg(p) * 1.5 * k, aux: 1, hitOpt: { dot: 14 * k, dotDur: 3, quiet: true } });
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6; const g = W.drop('k', p.x + Math.cos(a) * 80, p.y + Math.sin(a) * 80, 30); if (g) { g.src = p; g.buff = 0.2; g.bdmg = 0.15; } }
      allies(W, p, 0, (q) => addBuff(q, 'bbq', { t: 10, dmg: 0.4 }));
      W.emit('sh', 10);
    },
    yd_feast2(W, p) {       // 烤肉：滿漢全席
      const s = p.weapons[0].s;
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.25; const g = W.drop('k', p.x + Math.cos(a) * 70, p.y + Math.sin(a) * 70, s.foodHeal * p.st.heal); if (g) { g.src = p; g.buff = s.foodBuff; g.bdmg = s.foodDmg || 0; } }
      allies(W, p, 420, (q) => { W.heal(q, q.st.maxHp * 0.1, p); W.emit('r', q.x | 0, q.y | 0, 50, 2); });
      W.addZone({ kind: 'yd_feast', owner: p, x: p.x, y: p.y, r: 105, dur: 1.3, tick: 9, upd() {} });      // 特效：腳下的大烤架＋冒出的香氣
      W.emit('r', p.x | 0, p.y | 0, 110, 1);
    },
    yd_ring(W, p) {        // 炭火：炭火圈
      const s = p.weapons[0].s, R = 130 * p.st.area, n = 8, cx = p.x, cy = p.y;
      for (let i = 0; i < n; i++) {
        const a = i * TAU / n, x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
        if (solidAt(W.L, x, y)) continue;
        W.addZone({ kind: 'yd_coal', owner: p, x, y, r: 52 * p.st.area, dur: 3 + i * 0.12, tick: 0.4, dmg: wdmg(p) * 0.45, hitOpt: { dot: s.dot || 10, dotEl: 1, dotDur: s.dotDur || 3, quiet: true },
          onEnd(W2, z) { W2.aoe(z.x, z.y, 80 * p.st.area, wdmg(p) * 2.4, p, { fx: 1, kb: 160, dot: s.dot || 10, dotEl: 1, dotDur: s.dotDur || 3 }); W2.addZone({ kind: 'yd_coalboom', owner: p, x: z.x, y: z.y, r: 80 * p.st.area, dur: 0.45, tick: 9, upd() {} }); W2.emit('sh', 2); } });
      }
      W.emit('r', cx | 0, cy | 0, R | 0, 1);
    },
    yd_lunge(W, p) {       // 突刺：疾風串刺
      const a = moveDir(p);
      W.addZone({ kind: 'yd_lunge', owner: p, x: p.x, y: p.y - 10, a, len: 230, w: 84, r: 40, dur: 0.5, tick: 9, upd() {} });      // 特效：火焰突刺殘影
      dash(p, a, 230, 0.2, { dmg: wdmg(p) * 3, hitR: 50, hitOpt: { kb: 160 }, onEnd(W2, q) {
        const s = q.weapons[0].s;
        for (let i = 0; i < 5; i++) W2.shoot(q, { kind: 'yd_skewer', a: q.aim + (i - 2) * 0.16, speed: 720, dmg: wdmg(q) * 2.2, pierce: 99, life: 0.5 * (s.life / 0.36 || 1), r: 10, critAdd: s.critAdd || 0, dot: s.dot, dotEl: s.dotEl || 1, dotDur: s.dotDur, y: q.y - 14 });
        W2.emit('sh', 5);
      } });
    },

    // ═══ ALLEN ═══
    al_freeze(W, p) {      // （覆寫）定身咒：讀取「不動明王」「金剛護體」
      const R = 260 * p.st.area * (1 + (p.bf.al_r || 0)), st = 2.8 + (p.bf.al_stun || 0);
      W.hash.query(p.x, p.y, R, (e) => W.strike(p, e, wdmg(p) * 2, { stun: st, mark: st + 1.2 }));
      W.emit('r', p.x | 0, p.y | 0, R | 0, 3);
      alShield(W, p);
    },
    al_buddha(W, p) {      // （覆寫）萬佛朝宗：讀取「護法」
      const k = 1 + (p.bf.al_buddha || 0);
      W.addZone({ kind: 'bell', owner: p, follow: p, r: 800, dur: 2, tick: 9 });
      W.hash.query(p.x, p.y, 800, (e) => W.strike(p, e, wdmg(p) * 14, { stun: 5, mark: 5 }));
      allies(W, p, 0, (q) => { q.shield = Math.max(q.shield, (40 + q.st.maxHp * 0.3 * p.st.heal) * k); addBuff(q, 'buddha', { t: 6, regen: 4 }); W.emit('r', q.x | 0, q.y | 0, 80, 3); });
      W.emit('sh', 14);
    },
    al_scatter(W, p) {     // 佛珠：佛珠飛散
      const s = p.weapons[0].s;
      ring(W, p, 16, 'al_bead', { speed: 560, dmg: wdmg(p) * 2.6, pierce: 99, life: 0.75, ret: true, r: 11, slow: s.slow || 0.35, slowDur: 1.2, y: p.y - 12 }, p.aim);
      W.addZone({ kind: 'al_scatter', owner: p, follow: p, x: p.x, y: p.y, r: 150, dur: 0.5, tick: 9, upd() {} });      // 特效：金色佛珠光輪
      W.emit('r', p.x | 0, p.y | 0, 90, 3);
      alShield(W, p);
    },
    al_seal(W, p) {        // 定身：縛魂陣
      const c = clusterOrAhead(W, p, 480), R = 170 * p.st.area * (1 + (p.bf.al_r || 0)), st = 0.5 + (p.bf.al_stun || 0) * 0.25;
      let tk = 0;
      W.addZone({ kind: 'al_seal', owner: p, x: c.x, y: c.y, r: R, dur: 5, tick: 0.25, dmg: 0, hitOpt: { slow: 0.7, slowDur: 0.4, quiet: true },
        upd(W2, z, dt) { z.tk -= dt; if (z.tk <= 0) { z.tk += z.tick; W2.zoneTick(z); } tk -= dt; if (tk > 0) return; tk = 1; W2.hash.query(z.x, z.y, z.r, (e) => W2.strike(p, e, wdmg(p) * 1.6, { stun: st, mark: 1.2, quiet: true })); W2.emit('r', z.x | 0, z.y | 0, z.r | 0, 3); } });
      alShield(W, p);
    },
    al_vajra(W, p) {       // 金剛：金剛罩
      allies(W, p, 520, (q) => { q.shield = Math.max(q.shield, q.st.maxHp * (0.25 + (p.bf.al_shield || 0)) * p.st.heal); W.emit('r', q.x | 0, q.y | 0, 70, 3); });
      addBuff(p, 'vajra', { t: 4, dr: 0.4 });
      W.addZone({ kind: 'al_vajra', owner: p, follow: p, x: p.x, y: p.y, r: 60, dur: 4, tick: 9, upd() {} });      // 特效：罩住自己的金鐘
      W.addZone({ kind: 'al_vajrawave', owner: p, x: p.x, y: p.y, r: 170 * p.st.area, dur: 0.5, tick: 9, upd() {} });      // 特效：蓮瓣震波
      W.aoe(p.x, p.y, 170 * p.st.area, wdmg(p) * 2.5, p, { kb: 480, stun: 0.6, fx: 5 });
      W.emit('sh', 8);
    },

    // ═══ 跳跳 ═══
    tt_leap(W, p) {        // （覆寫）袋鼠跳：讀取「遠跳」「震地」「空中派對」
      ttJump(W, p, moveDir(p), 250 * (1 + (p.bf.tt_dist || 0)), 0.5, 5);
    },
    tt_party(W, p) {       // （覆寫）蹦蹦派對：讀取「派對加碼」
      addBuff(p, 'party', { t: 4, speed: 0.3, ult: 1 });
      channel(W, p, 4, 0.11 / (1 + (p.bf.tt_party || 0)), (W2) => {
        const t = W2.rng.chance(0.7) ? W2.randomEnemies(p.x, p.y, 440, 1)[0] : null;
        const a = W2.rng.range(0, TAU), d = W2.rng.range(60, 420);
        const tx = t ? t.x : p.x + Math.cos(a) * d, ty = t ? t.y : p.y + Math.sin(a) * d;
        lob(W2, p, 'grenade', tx, ty, 0.5, (W3) => { W3.aoe(tx, ty, 105, wdmg(p) * 2.6, p, { fx: 12, kb: 200 }); W3.emit('sh', 3); });
      });
    },
    tt_field(W, p) {       // 地雷：地雷陣——在原地留一圈地雷後跳開，落地再佈一圈
      const w = p.weapons[0], ms = Object.assign({}, w.s, { arm: 0.25 });
      const plant = (W2, q, n, R, off) => { for (let i = 0; i < n; i++) { const a = off + i * TAU / n, x = q.x + Math.cos(a) * R, y = q.y + Math.sin(a) * R; if (!solidAt(W2.L, x, y)) plantMine(W2, q, x, y, ms); } };
      plant(W, p, 6, 80, 0);
      W.addZone({ kind: 'tt_fieldring', owner: p, x: p.x, y: p.y, r: 105, dur: 1.2, tick: 9, upd() {} }); W.addZone({ kind: 'tt_poof', owner: p, x: p.x, y: p.y, r: 60, dur: 0.5, tick: 9, upd() {} });      // 特效：雷區警戒圈＋起跳煙
      ttJump(W, p, moveDir(p), 220, 0.45, 0, (W2, q) => { plant(W2, q, 6, 110, 0.5); W2.addZone({ kind: 'tt_fieldring', owner: q, x: q.x, y: q.y, r: 135, dur: 1.2, aux: 1, tick: 9, upd() {} }); });
      W.emit('r', p.x | 0, p.y | 0, 110, 4);
    },
    tt_bounce(W, p) {      // 跳躍：連環跳
      const land = (W3, r) => W3.addZone({ kind: 'tt_land', owner: r, x: r.x, y: r.y, r: 135 * r.st.area * (1 + (r.bf.tt_landR || 0)), dur: 0.55, tick: 9, upd() {} });      // 特效：落地的漫畫星爆
      const hop = (W2, q, left) => { if (q.down) return; W2.addZone({ kind: 'tt_poof', owner: q, x: q.x, y: q.y, r: 50, dur: 0.45, tick: 9, upd() {} }); ttJump(W2, q, moveDir(q), 160 * (1 + (q.bf.tt_dist || 0)), 0.36, 1, left > 1 ? (W3, r) => { land(W3, r); hop(W3, r, left - 1); } : land); };
      hop(W, p, 3);
    },
    tt_rocket(W, p) {      // 煙火：煙火大會
      const s = p.weapons[0].s, a0 = p.aim;
      let i = 0;
      channel(W, p, 0.8, 0.1, (W2) => {
        const d = 140 + i * 55, a = a0 + (i % 2 ? 0.18 : -0.18); i++;
        let tx = p.x + Math.cos(a) * d, ty = p.y + Math.sin(a) * d;
        if (solidAt(W2.L, tx, ty)) { tx = p.x + Math.cos(a) * 120; ty = p.y + Math.sin(a) * 120; }
        firework(W2, p, tx, ty, s.dmg * 1.5);
      });
    },

    // ═══ 起秋 ═══
    qq_morale(W, p) {      // （覆寫）蕉影漂移：讀取「車隊」
      const k = 1 + (p.bf.qq_lead || 0), t = 6 + (p.bf.qq_leadDur || 0);
      allies(W, p, 620, (q) => { addBuff(q, 'morale', { t, dmg: 0.3 * k, haste: 0.25 * k, speed: 0.2 * k }); W.emit('r', q.x | 0, q.y | 0, 70, 1); });
      W.emit('r', p.x | 0, p.y | 0, 620, 4);
    },
    qq_drift(W, p) {       // 衝撞：雙段衝刺
      const s = p.weapons[0].s, R = s.ramR * p.st.area;
      const go = (W2, q, second) => (W2.addZone({ kind: 'qq_drift', owner: q, x: q.x, y: q.y - 6, a: moveDir(q), len: 260 * (s.boostDist / 130), w: 96, r: 40, dur: 1, aux: second ? 1 : 0, tick: 9, upd() {} }), W2.addZone({ kind: 'qq_boost', owner: q, x: q.x, y: q.y, r: 85, dur: 0.4, tick: 9, upd() {} }), dash(q, moveDir(q), 260 * (s.boostDist / 130), 0.314, {      // 速度 -30%（時間拉長，距離不變）
        dmg: s.dmg * s.boostMul * 1.4, hitR: R + 18, hitOpt: { kb: s.kb * 2.4, stun: 0.5 },
        onEnd(W3, r) { W3.emit('sh', 6); if (s.trail) W3.addZone({ kind: 'fire', owner: r, x: r.x, y: r.y, r: 62, dur: 2.5, tick: 0.4, dmg: s.dmg * 0.5, hitOpt: { quiet: true } }); if (!second && !r.down) channel(W3, r, 0.12, 9, () => {}, (W4) => go(W4, r, true)); } }));
      go(W, p, false);
    },
    qq_pit(W, p) {         // 領跑：補給站
      const k = 1 + (p.bf.qq_lead || 0), R = 200 * p.st.area;
      W.addZone({ kind: 'qq_pit', owner: p, x: p.x, y: p.y, r: R, dur: 6 + (p.bf.qq_leadDur || 0), tick: 0.5, heal: 0, buff: { t: 0.8, haste: 0.25 * k, speed: 0.15 * k },
        upd(W2, z, dt) { z.tk -= dt; if (z.tk > 0) return; z.tk += z.tick; W2.zoneTick(z); W2.playersIn(z.x, z.y, z.r, (q) => W2.heal(q, q.st.maxHp * 0.015 * k, p)); } });
      W.emit('r', p.x | 0, p.y | 0, R | 0, 4);
    },
    qq_spin(W, p) {        // 漂移：火焰甩尾
      const s = p.weapons[0].s, n = p.bf.qq_spin || 6, dur = 3 + (p.bf.qq_spinDur || 0), R = 120 * p.st.area;
      addBuff(p, 'spin', { t: 0.8, dr: 0.3 }); addBuff(p, 'driftgo', { t: 4, speed: 0.25, haste: 0.25 });
      W.addZone({ kind: 'qq_spin', owner: p, follow: p, r: R, dur: 0.8, tick: 0.2, dmg: s.dmg * 0.9, hitOpt: { kb: 260 } });
      for (let i = 0; i < n; i++) { const a = i * TAU / n, x = p.x + Math.cos(a) * R, y = p.y + Math.sin(a) * R; if (!solidAt(W.L, x, y)) W.addZone({ kind: 'qq_fire', owner: p, x, y, r: 56 * p.st.area, dur, tick: 0.4, dmg: s.dmg * 0.4, hitOpt: { dot: 10, dotEl: 1, dotDur: 3, quiet: true } }); }
      W.emit('sh', 5);
    },

    // ═══ 貓貓蟲 ═══
    mm_mark(W, p) {        // （覆寫）集火標記：讀取「鎖定」「地毯轟炸」
      const c = clusterOrAhead(W, p, 520), w = p.weapons[0], R = 165 * p.st.area * (1 + (p.bf.mm_markR || 0)), n = Math.round(4 * (1 + (p.bf.mm_bomb || 0)));
      W.addZone({ kind: 'mark', owner: p, x: c.x, y: c.y, r: R, dur: 5 + (p.bf.mm_markDur || 0), tick: 0.4, dmg: 0, hitOpt: { mark: 0.6, quiet: true } });
      (w.ds || []).forEach((d, i) => { for (let k = 0; k < n; k++) lob(W, p, 'missile', c.x + W.rng.range(-R * 0.66, R * 0.66), c.y + W.rng.range(-R * 0.66, R * 0.66), 0.5 + k * 0.18 + i * 0.05, (W2, pr) => W2.aoe(pr.x, pr.y, 70, w.s.dmg * 5, p, { fx: 1 }), d.ent.x, d.ent.y); });
    },
    mm_squad(W, p) {       // 蜂群：自爆小隊
      const s = p.weapons[0].s;
      for (let i = 0; i < 8; i++) {
        const a = p.aim + (i - 3.5) * 0.35;
        W.shoot(p, { kind: 'mm_drone', x: p.x + Math.cos(a) * 30, y: p.y - 40, a, speed: 380, homing: 7, dmg: s.dmg * 5, aoe: 70 * p.st.area, life: 2, r: 10, fx: 1, kb: 120 });
      }
      W.addZone({ kind: 'mm_squad', owner: p, follow: p, x: p.x, y: p.y, r: 95, dur: 0.7, tick: 9, upd() {} });      // 特效：無人機起飛的全像圈
      W.emit('r', p.x | 0, p.y | 0, 80, 0);
    },
    mm_emp(W, p) {         // 標記：電磁網
      const R = 240 * p.st.area, st = 1.2 + (p.bf.mm_emp || 0);
      W.hash.query(p.x, p.y, R, (e) => W.strike(p, e, wdmg(p) * 3, { stun: e.def.boss ? st * 0.4 : st, mark: 4 }));
      W.addZone({ kind: 'mm_emp', owner: p, x: p.x, y: p.y, r: R, dur: 0.7, tick: 9, upd() {} });      // 特效：電磁脈衝＋電網
      W.emit('r', p.x | 0, p.y | 0, R | 0, 0); W.emit('sh', 6);
    },
    mm_carpet(W, p) {      // 轟炸：地毯轟炸
      const w = p.weapons[0], s = w.s, a = p.aim, n = Math.round(10 * (1 + (p.bf.mm_bomb || 0))), R = (s.missileR || 62) * 1.1 * p.st.area;
      W.addZone({ kind: 'mm_lane', owner: p, x: p.x, y: p.y, a, len: 560, w: 120, r: 40, dur: 0.55 + n * 0.07, tick: 9, upd() {} });      // 特效：轟炸航道
      for (let i = 0; i < n; i++) {
        const d = 90 + i * (460 / n), x = p.x + Math.cos(a) * d + W.rng.range(-30, 30), y = p.y + Math.sin(a) * d + W.rng.range(-30, 30);
        const src = (w.ds || [])[i % Math.max(1, (w.ds || []).length)];
        W.addZone({ kind: 'mm_lock', owner: p, x, y, r: R, dur: 0.35 + i * 0.07, tick: 9, upd() {} });      // 特效：落點鎖定準星
        lob(W, p, 'missile', x, y, 0.35 + i * 0.07, (W2) => W2.aoe(x, y, R, s.dmg * (s.missileDmg || 3) * 1.3, p, { fx: 1, kb: 120 }), src ? src.ent.x : p.x, src ? src.ent.y : p.y - 40);
      }
      W.emit('sh', 4);
    },
  };
  return O;
};
