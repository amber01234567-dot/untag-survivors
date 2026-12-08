import { CHARS } from '../data/characters.js';
import { WEAPONS, SUB_WEAPONS, weaponStats } from '../data/weapons.js';
import { PASSIVES, emptyBonus } from '../data/upgrades.js';
import { charmVal, HEAL_CD, GUARD_CD, MARK_CD, MARK_DUR, FROST_R } from '../data/charms.js';
import { moveBody, solidAt } from './levelgen.js';
import { dist2 } from '../core/util.js';
import { BEH } from './weapons.js';
import { SKILLS } from './skills.js';
import { BUFF_BITS } from './const.js';
import { ACC } from '../data/gear.js';
import { equipSummary } from '../data/equip.js';
import { gearTick } from './gearfx.js';
import { branchMods, branchSkill, BRANCHES } from '../data/branches.js';
import { tuneFor } from '../data/balance.js';
import { applySupplies } from '../data/supply.js';

export function makePlayer(W, info, slot) {
  const def = CHARS[info.charId] || CHARS.tingge;
  const sp = W.L.spawn, ang = slot * 1.57 + 0.78;
  const p = {
    id: info.id, slot, name: info.name || 'P' + (slot + 1), charId: def.id, def,
    x: sp.x + Math.cos(ang) * 46, y: sp.y + Math.sin(ang) * 46,
    in: { mx: 0, my: 0, k: 0 }, ack: 0,
    face: 1, aim: 0, moving: false,
    bonus: Object.assign(emptyBonus(), info.bonus || {}),
    passives: {}, weapons: [], buffs: {},
    hp: 1, shield: 0, st: null,
    skillCd: 1.5, ult: 0, ultMax: def.ult.charge,
    down: false, gone: false, reviveP: 0, invuln: 1.5, hurt: 0, stealth: 0,
    atkN: 0, atkA: 0, castN: 0, dash: null, jump: null, jumpZ: 0, assets: 0, assetHit: 0,
    stats: { dmg: 0, kills: 0, heal: 0, taken: 0, downs: 0 },
  };
  applySupplies(p, W.stage);      // 第 11 項：帶進來的補給（只在這一場有效）
  p.bm = branchMods(def.id, p.bonus.br); p.bf = p.bm.f; p.skill = branchSkill(def.id, p.bonus.br, p.bonus.bsk) || def.skill;      // 打法分支：數值、武器改動、旗標
  p.es = equipSummary(Array.isArray(p.bonus.gear) ? p.bonus.gear : []); p.gs = p.es;      // 裝備摘要：數值、旗標、特效、飾品屬性、克制、抗性
  { const f = Object.assign({}, p.bf); for (const k in p.es.f) f[k] = (f[k] || 0) + p.es.f[k]; p.bf = f; }
  p.revives = p.bonus.revives | 0; p.rerolls = p.bonus.rerolls | 0;
  recalc(p);
  p.hp = p.st.maxHp;
  const ev = p.bonus.evo && WEAPONS[p.bonus.evo];      // 已永久解鎖並選用的進化武器：開場就是進化型態（1 級）
  addWeapon(p, ev && ev.evoOf ? ev.id : def.weapon);
  recalc(p); p.hp = p.st.maxHp;
  return p;
}

// 角色頁的數值面板用：不進關卡，直接算出這組加成下的角色數值（開場狀態、武器 1 級）
export function previewStats(charId, bonus) {
  const p = makePlayer({ L: { spawn: { x: 0, y: 0 } } }, { id: 0, charId, bonus }, 0), s = p.st, w = p.weapons[0].s, b = p.bonus, f = p.bf;
  const hit = w.dmg * s.dmg, atk = (w.cd * s.cd) / s.haste, crit = Math.min(1, s.crit + (w.critAdd || 0));
  return {
    hp: s.maxHp, armor: s.armor, regen: s.regen, speed: s.speed,
    dmg: s.dmg, haste: s.haste / s.cd, crit: s.crit, critDmg: s.critDmg, area: s.area, dot: s.dotMul,
    boss: (b.boss || 0) + (f.bossDmg || 0), ult: s.ultRate, skillCd: p.skill.cd * s.cd * (f.skillCd || 1), skill: p.skill.name,
    dodge: (b.dodge || 0) + (f.dodge || 0), dr: f.dr || 0, drop: b.drop || 0, coin: b.coin || 0,
    hit, dps: hit / atk * (1 + crit * (s.critDmg - 1)), weapon: p.weapons[0].def.name,
  };
}

export function recalc(p) {
  const d = p.def, b = p.bonus, old = p.st ? p.st.maxHp : 0;
  const s = {
    maxHp: d.hp * (1 + b.hp), speed: d.speed * (1 + b.speed), dmg: 1 + b.dmg, cd: 1 - b.cd, area: 1 + (b.area || 0),
    crit: 0.05 + b.crit, critDmg: 2 + (b.critDmg || 0), armor: d.armor + b.armor, regen: b.regen, magnet: 100 * (1 + b.magnet),
    xp: 1 + b.xp, heal: 1 + (b.healMul || 0), ultRate: 1 + b.ult, haste: 1 + (b.haste || 0), dotMul: 1 + (b.dotMul || 0),
  };
  if (b.regenPct) s.regen += d.hp * (1 + b.hp) * b.regenPct;
  { const t = p.bm ? p.bm.st : {}; s.maxHp *= 1 + (t.hp || 0); s.speed *= 1 + (t.speed || 0); s.dmg += t.dmg || 0; s.cd *= 1 - (t.cd || 0); s.area += t.area || 0; s.crit += t.crit || 0; s.critDmg += t.critDmg || 0; s.armor += t.armor || 0; s.haste += t.haste || 0; s.ultRate += t.ult || 0; s.dotMul += t.dot || 0; s.heal += t.heal || 0; if (t.regenPct) s.regen += s.maxHp * t.regenPct; }
  { const t = p.es ? p.es.st : {}; s.maxHp *= 1 + (t.hp || 0); s.speed *= 1 + (t.speed || 0); s.dmg += t.dmg || 0; s.cd *= 1 - (t.cd || 0); s.area += t.area || 0; s.crit += t.crit || 0; s.critDmg += t.critDmg || 0; s.armor += t.armor || 0; s.haste += t.haste || 0; s.ultRate += t.ult || 0; s.dotMul += t.dot || 0; s.heal += t.heal || 0; if (t.regenPct) s.regen += s.maxHp * t.regenPct; }      // 裝備
  for (const id in p.passives) PASSIVES[id].apply(s, p.passives[id]);
  const gs = p.gs;
  if (gs && gs.acc === 'gold') s.dmg += ACC.gold.dmg * gs.accMul;
  if (gs && gs.acc === 'wind') s.speed *= 1 + ACC.wind.speed * gs.accMul;
  if (gs && gs.acc === 'earth') s.armor += Math.round(ACC.earth.armor * gs.accMul);
  // 御守（夥伴）：效果乘在既有數值上
  const cm = p.bonus.charm, cv = cm && charmVal(cm[0], cm[1]);
  s.healIn = 1;
  if (cv && cm[0] === 'charge') s.ultRate *= 1 + cv.a;
  if (cv && cm[0] === 'heal') s.healIn = 1 + cv.a;
  if (cv && cm[0] === 'pick') s.magnet *= 1 + cv.a;
  if (cv && cm[0] === 'learn') s.xp *= 1 + cv.a;
  if (cv && cm[0] === 'swift') s.speed *= 1 + cv.a;
  if (cv && cm[0] === 'focus') s.cd *= 1 - cv.a;
  s.coinMul = cv && cm[0] === 'coin' ? 1 + cv.a : 1;
  s.reviveRate = cv && cm[0] === 'revive' ? 1 + cv.a : 1;
  for (const w of p.weapons) { if (w.s.armorAdd) s.armor += w.s.armorAdd; if (w.s.hpMul) s.maxHp *= w.s.hpMul; }
  { const t = tuneFor(d.id, b.br, BRANCHES[d.id]); if (t) { s.dmg *= t.dmg; s.maxHp *= t.hp; } }      // 整體平衡係數（data/balance.js）
  s.maxHp = Math.round(s.maxHp);
  p.st = s;
  if (old && s.maxHp > old) p.hp += s.maxHp - old;
  if (p.hp > s.maxHp) p.hp = s.maxHp;
}

let uid = 1;
export function addWeapon(p, id) {
  const def = WEAPONS[id];
  const w = { uid: uid++, def, level: 1, s: weaponStats(def, 1, p.bm && p.bm.w), t: 0.4, n: 0 };
  p.weapons.push(w);
  return w;
}

// ── 增益 ──
export function addBuff(p, key, b) {
  const cur = p.buffs[key];
  if (cur && cur.t > b.t && (cur.dmg || 0) >= (b.dmg || 0)) return;
  p.buffs[key] = Object.assign({}, b);
}
export function bDmg(p) { let m = 1; for (const k in p.buffs) m *= 1 + (p.buffs[k].dmg || 0); return m; }
export function bHaste(p) { let m = p.st.haste || 1; for (const k in p.buffs) m *= 1 + (p.buffs[k].haste || 0); return m; }
function bSpeed(p) { let m = 1; for (const k in p.buffs) m *= 1 + (p.buffs[k].speed || 0); return m; }
export function buffBits(p) {
  let f = 0;
  for (const k in p.buffs) { const b = p.buffs[k]; if (b.dmg > 0) f |= BUFF_BITS.dmg; if (b.haste) f |= BUFF_BITS.haste; if (b.speed > 0) f |= BUFF_BITS.speed; if (b.regen) f |= BUFF_BITS.heal; if (b.ult) f |= BUFF_BITS.ult; }
  if (p.shield > 0) f |= BUFF_BITS.shield;
  if (p.invuln > 0.05) f |= BUFF_BITS.invuln;
  if (p.stealth > 0) f |= BUFF_BITS.stealth;
  return f;
}

// 位移技能
export function dash(p, a, distance, time, o) {
  p.dash = Object.assign({ vx: Math.cos(a) * distance / time, vy: Math.sin(a) * distance / time, t: time, hit: new Set() }, o);
  if (!o || o.invuln !== false) p.invuln = Math.max(p.invuln, time + 0.15);
}
export function moveDir(p) { return p.moving ? Math.atan2(p.in.my, p.in.mx) : p.aim; }

export function updatePlayer(W, p, dt) {
  const L = W.L;
  if (p.down) {
    // 隊友靠近 3 秒可救起；同一場每多倒一次要多花 0.75 秒（最多 6 秒），不然四個人輪流救就永遠不會輸
    let near = false;
    for (const q of W.players) if (q !== p && !q.down && !q.gone && dist2(p.x, p.y, q.x, q.y) < 80 * 80) near = true;
    if (!near && W.wbNear && W.wbNear(p.x, p.y, 80)) near = true;      // 世界王戰場：其他玩家站在旁邊也能救
    p.reviveP = Math.max(0, p.reviveP + (near ? dt / Math.min(6, 3 + (p.stats.downs - 1) * 0.75) * (p.st.reviveRate || 1) : -dt / 2));
    // 續命守：每關一次，倒地一段時間後自動站起
    if (p.bonus.charm && p.bonus.charm[0] === 'revive' && !p.charmUsed) {
      p.charmT = (p.charmT === undefined || p.charmT <= 0 ? charmVal('revive', p.bonus.charm[1]).b : p.charmT) - dt;
      if (p.charmT <= 0) { p.charmUsed = true; W.revive(p, 0.3); W.emit('t', p.x | 0, (p.y - 60) | 0, '續命守！', 2); W.emit('a', 'revive'); }
    }
    if (p.reviveP >= 1) { W.revive(p, 0.4); W.emit('t', p.x | 0, (p.y - 60) | 0, '復活！', 2); W.emit('a', 'revive'); }
    return;
  }
  if (p.rootT > 0) p.rootT -= dt;
  if (p.rootCd > 0) p.rootCd -= dt;
  if (p.shockCd > 0) p.shockCd -= dt;
  if (p.gildImm > 0) p.gildImm -= dt;
  if (p.gildS > 0) p.gildS -= dt;
  if (p.gildN && !p.buffs.r5gild) p.gildN = 0;      // 鍍金褪掉
  if (p.windN && !p.buffs.r6wind) p.windN = 0;      // 風蝕消失
  if (p.crackN && !p.buffs.r7crack) p.crackN = 0;      // 碎甲消失
  if (p.zapN && !p.buffs.r8zap) p.zapN = 0;      // 感電消失
  if (p.zapImm > 0) p.zapImm -= dt;
  if (p.zapS > 0) p.zapS -= dt;
  if (p.crackN && p.shield > (p._sh || 0)) p.shield = (p._sh || 0) + (p.shield - (p._sh || 0)) * (1 - 0.1 * p.crackN);      // 碎甲：上一格之後得到的護盾打折
  p._sh = p.shield;
  if (p.es && p.es.fx.length) gearTick(W, p);      // 裝備的定時特效
  if (p.burnT > 0) { p.burnT -= dt; if (p.burnT <= 0) p.toxN = 0; if (p.hp > 1) { p.hp = Math.max(1, p.hp - p.burn * dt); p.hurt = Math.max(p.hurt, 0.05); } }      // 燃燒 / 中毒：不會直接致死
  p.invuln -= dt; p.hurt -= dt; if (p.stealth > 0) p.stealth -= dt;
  let regen = p.st.regen;
  // 其餘御守的定時效果
  { const cm2 = p.bonus.charm, id = cm2 && cm2[0];
    if (id === 'revive') p.charmT = 0;
    else if ((id === 'guard' || id === 'mark' || id === 'frost') && !p.down) {
      const v = charmVal(id, cm2[1]);
      p.charmT = (p.charmT === undefined ? (id === 'frost' ? 0 : 4) : p.charmT) - dt;
      if (p.charmT <= 0) {
        if (id === 'guard') { p.charmT = GUARD_CD; p.shield = Math.min(p.st.maxHp * 0.4, p.shield + p.st.maxHp * v.a); W.emit('r', p.x | 0, p.y | 0, 40, 5); }
        else if (id === 'mark') {
          let best = null, bh = 0;
          W.hash.query(p.x, p.y, 520, (e) => { if (!e.dead && !(e.spawnT > 0) && e.maxHp > bh) { bh = e.maxHp; best = e; } });
          if (best) { p.charmT = MARK_CD; best.cmark = MARK_DUR; best.cmarkV = Math.max(best.cmarkV || 0, v.a); W.emit('t', best.x | 0, (best.y - best.r - 14) | 0, '✛', 3); } else p.charmT = 1;
        } else { p.charmT = 0.4; W.hash.query(p.x, p.y, FROST_R, (e) => { if (e.dead) return; e.slowF = Math.max(e.slowT > 0 ? e.slowF : 0, v.a); e.slowT = Math.max(e.slowT, 0.6); }); }
      }
    } }
  // 癒療守：定時幫血量最低的隊友回血（不含自己；自己吃的是「受到的回復加成」）
  if (p.bonus.charm && p.bonus.charm[0] === 'heal' && !p.down) {
    p.charmT = (p.charmT === undefined ? HEAL_CD * 0.5 : p.charmT) - dt;
    if (p.charmT <= 0) {
      let best = null, bh = 0.999;
      for (const q of W.players) { if (q === p || q.down || q.gone) continue; const h = q.hp / q.st.maxHp; if (h < bh && (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < 700 * 700) { bh = h; best = q; } }
      if (best) { p.charmT = HEAL_CD; W.heal(best, best.st.maxHp * charmVal('heal', p.bonus.charm[1]).b, p); W.emit('l', p.x | 0, (p.y - 40) | 0, best.x | 0, (best.y - 30) | 0, 2); W.emit('r', best.x | 0, best.y | 0, 46, 2); }
      else p.charmT = 1;
    }
  }
  for (const k in p.buffs) { const b = p.buffs[k]; b.t -= dt; if (b.regen) regen += b.regen; if (b.t <= 0) { const end = b.onEnd; delete p.buffs[k]; if (end) end(W, p); } }
  if (regen > 0 && p.hp < p.st.maxHp) p.hp = Math.min(p.st.maxHp, p.hp + regen * (p.st.healIn || 1) * dt);

  // 移動
  let mx = p.in.mx, my = p.in.my;
  const ml = Math.hypot(mx, my);
  if (ml > 1) { mx /= ml; my /= ml; }
  p.moving = ml > 0.1;
  if (p.jump) {
    const j = p.jump; j.t += dt;
    const k = Math.min(1, j.t / j.dur);
    p.x = j.sx + (j.tx - j.sx) * k; p.y = j.sy + (j.ty - j.sy) * k; p.jumpZ = Math.sin(k * Math.PI) * j.h;
    if (k >= 1) { p.jump = null; p.jumpZ = 0; j.onLand && j.onLand(W, p); }
  } else if (p.dash) {
    const d = p.dash;
    moveBody(L, p, d.vx * dt, d.vy * dt, 11);
    if (d.dmg) W.hash.query(p.x, p.y, d.hitR || 40, (e) => { if (d.hit.has(e.id)) return; d.hit.add(e.id); W.strike(p, e, d.dmg, d.hitOpt); });
    d.t -= dt;
    if (d.t <= 0) { p.dash = null; d.onEnd && d.onEnd(W, p); }
  } else if (p.buffs.r2ice && !p.rooted && !(p.rootT > 0)) {      // 冰面：速度慢慢跟上輸入（會滑），放開方向鍵也會繼續滑一段
    const sp = p.st.speed * bSpeed(p) * 1.1, k = Math.min(1, dt * 2.4), tx = p.moving ? mx * sp : 0, ty = p.moving ? my * sp : 0;
    p.svx = (p.svx || 0) + (tx - (p.svx || 0)) * k; p.svy = (p.svy || 0) + (ty - (p.svy || 0)) * k;
    moveBody(L, p, p.svx * dt, p.svy * dt, 11);
  } else if (p.moving && !p.rooted && !(p.rootT > 0)) {
    const sp = p.st.speed * bSpeed(p);
    moveBody(L, p, mx * sp * dt, my * sp * dt, 11);
  }
  if (W.wind && W.wind.st === 2 && !p.jump && !p.dash && !p.buffs.chime) moveBody(L, p, W.wind.vx * dt, W.wind.vy * dt, 11);      // 陣風推人
  if (p.buffs.r4pull && !p.jump && !p.dash) moveBody(L, p, (p.plx || 0) * dt, (p.ply || 0) * dt, 11);      // 被沼澤之母拖過去
  if (p.buffs.r3belt && !p.jump && !p.dash) { const d = p.beltD | 0, v = p.beltS || 130; moveBody(L, p, (d === 0 ? 1 : d === 2 ? -1 : 0) * v * dt, (d === 1 ? 1 : d === 3 ? -1 : 0) * v * dt, 11); }      // 輸送帶：0 右 1 下 2 左 3 上

  // 自動瞄準最近的敵人
  const tgt = W.nearestEnemy(p.x, p.y, 640);
  if (tgt) p.aim = Math.atan2(tgt.y - p.y, tgt.x - p.x);
  else if (p.moving) p.aim = Math.atan2(my, mx);
  if (p.moving && Math.abs(mx) > 0.15) p.face = mx > 0 ? 1 : -1;
  else if (tgt && !p.moving) p.face = Math.cos(p.aim) >= 0 ? 1 : -1;

  if (!p.jump) for (const w of p.weapons) { const n0 = w.n; BEH[w.def.beh](W, p, w, dt); if (p.bonus.echo && w.n !== n0 && w === p.weapons[0] && W.rng.next() < p.bonus.echo) w.t = Math.min(w.t, 0.08); }      // 敏捷里程碑「連擊」

  // 主動技能 / 寶具
  if (!(p.cdFz > 0)) p.skillCd -= p.ovT > W.time ? dt * 2 : dt; else p.cdFz -= dt;      // 智力 150「過載」：寶具後技能冷卻兩倍速
  if (p.bonus.crowd && !((p.crowdT -= dt) > 0)) { p.crowdT = 0.5; let n = 0; W.hash.query(p.x, p.y, 300, () => { n++; }); p.crowdK = Math.min(0.25, Math.floor(n / 10) * 0.05); }      // 力量 150「一騎當千」      // 區域十：被空白人抓住時技能冷卻暫停
  if (p.bf.xs_rage && !p.down) { p.xsRageT = (p.xsRageT === undefined ? p.bf.xs_rage : p.xsRageT) - dt; if (p.xsRageT <= 0) { p.xsRageT = p.bf.xs_rage; addBuff(p, 'catrage', { t: 2.5 }); } }      // 分支（小順子・貓貓暴動）：定期自動狂暴
  const mute = p.tags & 4;      // 區域十：被貼上「沉默」標籤不能放技能與寶具
  if ((p.in.k & 1) && p.skillCd <= 0 && !p.jump && !p.dash && !mute) {
    p.skillCd = p.bonus.freeCast && W.rng.next() < p.bonus.freeCast ? 0.4 : p.skill.cd * p.st.cd * (p.bf.skillCd || 1); p.castN++;      // 智力里程碑「迴響」
    W.emit('sk', p.id, 0, p.skill.name);
    SKILLS[p.skill.id](W, p);
  }
  if ((p.in.k & 2) && p.ult >= p.ultMax && !p.jump && !p.dash && !mute) {
    p.ult = 0; p.castN++; if (p.bonus.overload) p.ovT = W.time + 6;
    const u = ultOf(p);                         // 武器進化後改用覺醒寶具
    W.emit('sk', p.id, 1, u.name);
    SKILLS[u.id](W, p);
  }
}

// ── 升級選項 ──
export function rollOptions(W, p, n) {
  const pool = [];
  const main = p.weapons[0];
  if (main.level < main.def.maxLv) pool.push([{ k: 'w', id: main.def.id, lv: main.level + 1, main: true, mat: main.def.evo ? WEAPONS[main.def.evo.to].name : undefined }, 3.4]);
  const forced = main.level >= main.def.maxLv && main.def.branch ? main.def.branch.map((id) => describe({ k: 'w', id, lv: 1, main: true, branch: true, replace: main.def.id })) : [];
  // 武器進化：專屬武器滿級 + 對應被動達標 → 保證出現進化卡。對應被動不受「最多 6 種」限制，出現機率也較高
  const evo = evoOf(p), evoPas = evo && evo.passive;
  if (evo && main.level >= main.def.maxLv && (p.passives[evo.passive] || 0) >= evo.need) forced.push(describe({ k: 'w', id: evo.to, lv: 1, main: true, evo: true, replace: main.def.id }));
  const subs = p.weapons.slice(1);
  for (const w of subs) if (w.level < w.def.maxLv) pool.push([{ k: 'w', id: w.def.id, lv: w.level + 1 }, 1.7]);
  const subPool = Array.isArray(p.bonus.subs) && p.bonus.subs.length ? p.bonus.subs.filter((id) => SUB_WEAPONS.includes(id)) : SUB_WEAPONS.filter((id) => !WEAPONS[id].unlock);      // 這一場的副武器池：出戰前選的（最多 4 把）；沒帶資料就是基本 4 把
  if (subs.length < 2) for (const id of subPool) if (!subs.some((w) => w.def.id === id)) pool.push([{ k: 'w', id, lv: 1, isNew: true }, 0.8]);
  const owned = Object.keys(p.passives);
  for (const id in PASSIVES) {
    const ps = PASSIVES[id], lv = p.passives[id] || 0;
    if (ps.roles && !ps.roles.includes(p.def.role)) continue;
    if (lv >= ps.max) continue;
    if (!lv && owned.length >= 6 && id !== evoPas) continue;
    const mat = id === evoPas && lv < evo.need;
    pool.push([{ k: 'p', id, lv: lv + 1, isNew: !lv, mat: mat ? WEAPONS[evo.to].name : undefined }, (lv ? 1.5 : 1) * (mat ? 2.2 : 1)]);
  }
  const out = forced.slice();           // 路線分支：兩條路線一定同時出現
  while (out.length < n && pool.length) {
    const pick = W.rng.weighted(pool);
    pool.splice(pool.findIndex((x) => x[0] === pick), 1);
    out.push(describe(pick));
  }
  while (out.length < n) out.push(describe(out.some((o) => o.k === 'heal') ? { k: 'coin' } : { k: 'heal' }));
  return out;
}
export function ultOf(p) { return p.weapons[0].def.ult || p.def.ult; }
// 這個角色（目前的專屬武器或其分支）可以進化成什麼
export function evoOf(p) { const d = p.weapons[0].def; return d.evo || null; }
function describe(o) {
  if (o.k === 'w' && o.evo) {
    const d = WEAPONS[o.id];
    o.name = d.name; o.glyph = d.glyph; o.cat = '武器進化'; o.desc = d.evoDesc;
  } else if (o.k === 'w') {
    const d = WEAPONS[o.id];
    o.name = d.name; o.glyph = d.glyph; o.cat = o.main ? '專屬武器' : '副武器';
    o.desc = o.branch ? d.branchDesc : o.lv === 1 ? '獲得新的副武器' : d.lv[o.lv - 2][0];
    if (o.branch) o.cat = '路線分支';
  } else if (o.k === 'p') {
    const d = PASSIVES[o.id];
    o.name = d.name; o.glyph = d.glyph; o.cat = '被動'; o.desc = d.desc;
  } else if (o.k === 'heal') { o.name = '便當'; o.glyph = '飯'; o.cat = '補給'; o.desc = '回復 40% 生命'; o.lv = 0; }
  else { o.name = '一袋金幣'; o.glyph = '財'; o.cat = '補給'; o.desc = '獲得 30 金幣'; o.lv = 0; }
  return o;
}
export function applyOption(W, p, o) {
  if (o.k === 'w') {
    if (o.evo) W.emit('evo', p.id, WEAPONS[o.id].name, o.id);
    let w = p.weapons.find((x) => x.def.id === o.id);
    if (o.replace && !w) {                     // 路線分支：換掉基礎武器
      const i = p.weapons.findIndex((x) => x.def.id === o.replace);
      if (i < 0) return;
      for (const k of ['orbs']) if (p.weapons[i][k]) for (const e of p.weapons[i][k]) e.dead = true;
      { const ow = p.weapons[i];               // 舊武器留在場上的東西（鬼火、無人機、小貓、光環）一併收掉
        for (const k of ['ws', 'ds']) if (ow[k]) for (const x of ow[k]) if (x.ent) x.ent.dead = true;
        if (ow.cs) for (const c of ow.cs) c.dead = true;
        if (ow.zone) ow.zone.dead = true; }
      w = addWeapon(p, o.id); p.weapons.pop(); p.weapons[i] = w;
      if (o.evo) { w.level = w.def.maxLv; w.s = weaponStats(w.def, w.level, p.bm && p.bm.w); }      // 戰鬥中進化：直接滿級
    } else if (!w) w = addWeapon(p, o.id); else { w.level = Math.min(w.def.maxLv, w.level + 1); w.s = weaponStats(w.def, w.level, p.bm && p.bm.w); }
    recalc(p);
  } else if (o.k === 'p') { p.passives[o.id] = (p.passives[o.id] || 0) + 1; recalc(p); }
  else if (o.k === 'heal') { if (!p.down) p.hp = Math.min(p.st.maxHp, p.hp + p.st.maxHp * 0.4); }
  else W.coins += 30;
}
export { solidAt };
