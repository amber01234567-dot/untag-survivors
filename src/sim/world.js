// 權威模擬世界（只在房主 / 單人端執行）。客戶端只收快照，不跑這個檔案。
import { trainInit, trainTick } from './training.js';
import { TILE, PROJ_KINDS, ZONE_KINDS, SUMMON_KINDS, VENT_PERIOD, VENT_WARN, VENT_R, GUST_SPEED, SPIKE_PERIOD, SPIKE_UP, SPIKE_SIZE } from './const.js';
import { RNG, TAU, clamp, dist2, angDiff, lerpAngle } from '../core/util.js';
import { buildLevel, moveBody, blocksShot, solidAt, FlowField } from './levelgen.js';
import { DIFFS } from '../data/chapters.js';
import { ENEMIES } from '../data/enemies.js';
import { makePlayer, updatePlayer, rollOptions, applyOption, bDmg, addBuff, recalc } from './player.js';
import { spawnEnemy, updateEnemy, warn, iceFloor, burnFloor, belt, lavaPool, toxFloor, sporeCloud, coreClone } from './enemy.js';
import { StageCtl } from './stagectl.js';
import { HordeCtl } from './horde.js';
import { WbCtl } from './wb.js';
import { TutCtl } from './tutorial.js';
import { ACC, FOE, CHAPTER_EL, advMul, BEATS } from '../data/gear.js';
import { gearFx } from './gearfx.js';

class Hash {
  constructor(w, h, cs) {
    this.cs = cs; this.cols = Math.ceil(w / cs) + 1; this.rows = Math.ceil(h / cs) + 1;
    this.cells = Array.from({ length: this.cols * this.rows }, () => []);
    this.used = [];
  }
  clear() { for (const i of this.used) this.cells[i].length = 0; this.used.length = 0; }
  insert(e) {
    const cx = clamp(Math.floor(e.x / this.cs), 0, this.cols - 1), cy = clamp(Math.floor(e.y / this.cs), 0, this.rows - 1);
    const i = cy * this.cols + cx, c = this.cells[i];
    if (!c.length) this.used.push(i);
    c.push(e);
  }
  // 對圓內每個存活敵人呼叫 cb
  query(x, y, r, cb) {
    const cs = this.cs, pad = r + 48;
    const x0 = clamp(Math.floor((x - pad) / cs), 0, this.cols - 1), x1 = clamp(Math.floor((x + pad) / cs), 0, this.cols - 1);
    const y0 = clamp(Math.floor((y - pad) / cs), 0, this.rows - 1), y1 = clamp(Math.floor((y + pad) / cs), 0, this.rows - 1);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const c = this.cells[cy * this.cols + cx];
      for (let k = 0; k < c.length; k++) {
        const e = c[k];
        if (e.dead) continue;
        const rr = r + e.r, dx = e.x - x, dy = e.y - y;
        if (dx * dx + dy * dy <= rr * rr) cb(e);
      }
    }
  }
}

const SUPPLY_BASE = 12;
const TAG_NAMES = ['緩慢', '脆弱', '沉默'];      // 區域十的三種標籤
export class World {
  constructor({ stage, diff = 0, seed, players, el, weak }) {
    this.weak = Math.max(0, Math.min(0.3, +weak || 0));      // 第 11 項：全服捐的補給削弱區域首領（血量）
    this.rot = el === 'mix';      // 區域九：混合屬性，每波大怪潮輪替（HordeCtl 會改 this.el / this.foe）
    this.el = el === 'none' || this.rot ? null : el || CHAPTER_EL[stage.chapter] || null; this.foe = this.el ? FOE[this.el] : null;      // 章節屬性：這一關所有怪物的屬性
    this.stage = stage; this.diffIdx = diff; this.diff = DIFFS[diff]; this.seed = seed;
    this.L = buildLevel(stage, seed);
    this.rng = new RNG(seed * 7 + 13);
    this.time = 0; this.tickN = 0;
    this.players = []; this.enemies = []; this.projs = []; this.zones = []; this.summons = [];
    this.pickups = new Map();
    this.decoys = []; this.walls = []; this.r9dead = []; this.r9rec = 0;
    this.ev = []; this._dmgEv = 0; this._shN = 0;
    this.eid = 0; this.prid = 0; this.zid = 0; this.gid = 0; this.sid = 0;
    this.n = players.length;
    this.level = 1; this.xp = 0; this.xpNeed = this.needFor(1);
    const supply = Math.min((stage.chapter - 1) * 2, SUPPLY_BASE + Math.max(0, Math.floor((stage.chapter - 7) / 3)) * 2);      // 戰前補給：後面章節開場先給幾次強化，避免一級裸裝硬扛。第 7 章起每個系列只多 2 次（12、14 … 24）：新系列要靠裝備、進化、副武器變強
    this.lvQueue = supply;
    this.coins = 0; this.kills = 0; this.elites = 0; this.bossKills = 0;
    this.state = 'play'; this.picks = null; this.pickT = 0; this.endT = 0; this.pickLog = [];
    this.hash = new Hash(this.L.pxW, this.L.pxH, 64);
    this.flow = new FlowField(this.L);
    // 組隊加成：每多一人，怪的血量 +80%、攻擊 +8%。困難 / 地獄再乘上 team 倍率——
    //   普通難度維持「跟朋友一起打比較輕鬆」，高難度才要求整隊都有練
    const tk = this.diff.team || 1, nMul = 1 + 0.8 * tk * (this.n - 1);
    this.teamMul = nMul;
    this.hpMul = stage.diff * this.diff.hp * nMul;
    this.dmgMul = Math.sqrt(stage.diff) * this.diff.dmg * (1 + 0.08 * tk * (this.n - 1));
    this.rateMul = this.diff.rate * (1 + 0.5 * (this.n - 1));
    players.forEach((p, i) => this.players.push(makePlayer(this, p, i)));
    for (const p of this.players) this.lvQueue = Math.max(this.lvQueue, supply + (p.bonus.startLv | 0));
    // 場地機關：位置來自關卡生成，這裡只管狀態。st: 0 待命 1 啟動中 2 運作中 3 冷卻
    const devB = Math.min(0.5, Math.max(0, ...this.players.map((p) => p.bonus.dev || 0)));
    this.devPow = 1 + devB; this.devCd = 1 - devB;
    this.devices = this.L.devices.map((d) => ({ idx: d.idx, kind: d.kind, x: d.x, y: d.y, zone: d.zone, st: 0, t: 0, tk: 0 }));
    this.ctl = stage.wb ? new WbCtl(this) : stage.tut ? new TutCtl(this) : stage.horde ? new HordeCtl(this) : new StageCtl(this);
    if (stage.training) trainInit(this);
    this.flow.compute(this.players);
  }

  needFor(l) { return Math.floor((5 + l * 2.6 + l * l * 0.14) * (1 + 0.6 * (this.n - 1))); }
  emit(...a) { this.ev.push(a); }
  player(id) { return this.players.find((p) => p.id === id); }
  alive() { return this.players.filter((p) => !p.down && !p.gone); }

  // ───────── 主迴圈 ─────────
  step(dt) {
    if (this.state === 'levelup') {
      this.pickT -= dt;
      if (this.pickT <= 0) for (const p of this.players) if (this.picks && this.picks[p.id] && !this.picks[p.id].done) this.choose(p.id, -1);      // 最後一人選完後 picks 會被清掉，後面的人不能再讀
      return;
    }
    if (this.state !== 'play') return;
    this.time += dt; this.tickN++;
    if (this.L.vents.length) {                                    // 場地危險：固定位置的噴發口輪流噴火
      for (const v of this.L.vents) {
        if (this.L.zones[v.zone].state !== 'active') continue;
        const ph = (this.time + v.ph) % VENT_PERIOD, prev = (this.time - dt + v.ph) % VENT_PERIOD;
        if (ph >= VENT_PERIOD - VENT_WARN && prev < VENT_PERIOD - VENT_WARN) warn(this, v.x, v.y, VENT_R, VENT_WARN, 15 * this.dmgMul);
      }
    }
    if (this.walls.length) { for (const w of this.walls) { w.t -= dt; if (w.t <= 0) for (const i of w.tiles) if (this.L.tiles[i] === 2) this.L.tiles[i] = 1; } this.walls = this.walls.filter((w) => w.t > 0); }
    if (this.L.spikes.length) {                                   // 場地危險：地刺。刺出的那段時間站在地磚上就會受傷（每人 0.6 秒最多一次）
      for (const p of this.players) { if (p.spikeCd > 0) p.spikeCd -= dt; }
      for (const s of this.L.spikes) {
        if (this.L.zones[s.zone].state !== 'active') continue;
        if ((this.time + s.ph) % SPIKE_PERIOD < SPIKE_PERIOD - SPIKE_UP) continue;
        for (const p of this.players) if (!p.down && !p.gone && !(p.spikeCd > 0) && Math.abs(p.x - s.x) < SPIKE_SIZE / 2 && Math.abs(p.y - s.y) < SPIKE_SIZE / 2) { p.spikeCd = 0.6; this.damagePlayer(p, 17 * this.dmgMul); }
      }
    }
    if (this.L.rods.length) {                                     // 場地危險：避雷針之間的電弧。先閃爍預警，再通電幾秒
      this.hazT = (this.hazT === undefined ? 7 : this.hazT) - dt;
      if (this.hazT <= 0) {
        this.hazT = this.rng.range(7.5, 10);
        const z = this.L.zones.find((q) => q.state === 'active');
        if (z) {
          const rs = this.L.rods.filter((r) => r.zone === z.idx), n = z.obj && z.obj.t === 'boss' ? 1 : 2, used = new Set();
          for (let k = 0, tries = 0; k < n && tries < 20 && rs.length > 1; tries++) {
            const a = rs[this.rng.int(0, rs.length - 1)], b = rs[this.rng.int(0, rs.length - 1)], key = Math.min(a.x, b.x) + ',' + Math.max(a.x, b.x) + ',' + (a.y + b.y);
            if (a === b || used.has(key)) continue;
            used.add(key); k++;
            this.addArc(a.x, a.y - 40, b.x, b.y - 40, 1.4, 3.2, 8 * this.dmgMul);
          }
        }
      }
    }
    if (this.wind) {                                              // 陣風：st 1 = 預警（箭頭），st 2 = 吹（推動玩家，見 updatePlayer）
      const w = this.wind; w.t -= dt;
      if (w.t <= 0) { if (w.st === 1) { w.st = 2; w.t = w.dur; this.emit('a', 'gate'); } else this.wind = null; }
      if (w.st === 2 && this.stage.v3 && (this.tickN & 1)) for (const e of this.enemies) {      // 正式版：陣風連怪一起推（首領不動）
        if (e.dead || e.def.boss || e.def.structure || e.spawnT > 0) continue;
        const k = 1.4 * dt; if (e.def.fly) { e.x = clamp(e.x + w.vx * k, 30, this.L.pxW - 30); e.y = clamp(e.y + w.vy * k, 30, this.L.pxH - 30); } else moveBody(this.L, e, w.vx * k, w.vy * k, e.r * 0.6);
      }
    }
    if (this.stage.hazard === 'gust') {                          // 場地危險：每隔一段時間颳一陣固定方向的強風
      this.hazT = (this.hazT === undefined ? 8 : this.hazT) - dt;
      if (this.hazT <= 0 && !this.wind) { this.hazT = this.rng.range(9, 12); if (this.L.zones.some((z) => z.state === 'active')) this.startGust(this.rng.int(0, 7) * Math.PI / 4, 1.6, 3.5); }
    }
    if (this.stage.hazard === 'arrows') {                        // 場地危險：箭雨。一整條貫穿區域的長條地帶（直或橫），預警後落下
      this.hazT = (this.hazT === undefined ? 7 : this.hazT) - dt;
      if (this.hazT <= 0) {
        this.hazT = this.rng.range(6, 8.5);
        const z = this.L.zones.find((q) => q.state === 'active'), ps = this.alive();
        if (z && ps.length) for (let i = 0; i < 2; i++) {
          const p = ps[this.rng.int(0, ps.length - 1)], horiz = i === 0 ? this.rng.next() < 0.5 : !this._arH; this._arH = horiz;
          const off = i ? this.rng.range(-170, 170) : this.rng.range(-30, 30);
          if (horiz) this.addZone({ kind: 'e_beam', team: 1, x: z.x * TILE, y: p.y + off, a: 0, len: z.w * TILE, w: 120, delay: 1.5 + i * 0.35, dur: 1.75 + i * 0.35, tick: 9, dmg: 16 * this.dmgMul });
          else this.addZone({ kind: 'e_beam', team: 1, x: p.x + off, y: z.y * TILE, a: Math.PI / 2, len: z.h * TILE, w: 120, delay: 1.5 + i * 0.35, dur: 1.75 + i * 0.35, tick: 9, dmg: 16 * this.dmgMul });
        }
      }
    }
    if (this.stage.hazard === 'fog') {                           // 場地危險：毒霧。先出現預警圈，成形後停留幾秒，站在裡面持續受傷並中毒
      this.hazT = (this.hazT === undefined ? 7 : this.hazT) - dt;
      if (this.hazT <= 0) {
        this.hazT = this.rng.range(9, 12);
        const z = this.L.zones.find((q) => q.state === 'active');
        if (z && !(z.obj && z.obj.t === 'boss')) {      // 首領戰不放場地毒霧（首領自己會放）
          const pts = this.alive().filter((p) => this.L.zoneOf[Math.floor(p.y / TILE) * this.L.W + Math.floor(p.x / TILE)] === z.idx).map((p) => [p.x + this.rng.range(-90, 90), p.y + this.rng.range(-90, 90)]);
          while (pts.length < 3) { const i = z.floor[this.rng.int(0, z.floor.length - 1)]; pts.push([(i % this.L.W + 0.5) * TILE, (Math.floor(i / this.L.W) + 0.5) * TILE]); }
          for (const [x, y] of pts.slice(0, 3)) this.addFog(x, y, 150, 1.8, 5.5, 5 * this.dmgMul);
        }
      }
    }
    if (this.stage.hazard === 'icicle') {                       // 場地危險：冰柱不定時砸向玩家附近（有預警圈）
      this.hazT = (this.hazT === undefined ? 8 : this.hazT) - dt;
      if (this.hazT <= 0) {
        this.hazT = this.rng.range(5, 8);
        if (this.L.zones.some((z) => z.state === 'active')) for (const p of this.players) if (!p.down && !p.gone) for (let i = 0; i < 2; i++) warn(this, p.x + this.rng.range(-150, 150), p.y + this.rng.range(-150, 150), 78, 1.3 + i * 0.25, 13 * this.dmgMul);
      }
    }
    this._dmgEv = Math.max(0, this._dmgEv - 0.5); this._shN = Math.max(0, this._shN - 0.25);
    if (this.tickN % 12 === 0) this.flow.compute(this.players);
    this.hash.clear();
    for (const e of this.enemies) if (!e.dead) { if (!(e.x === e.x) || !(e.y === e.y)) { e.dead = true; continue; } this.hash.insert(e); }      // 保險：座標壞掉的怪直接移除，不讓整場當掉
    for (const p of this.players) if (!p.gone) updatePlayer(this, p, dt);
    for (let i = 0; i < this.enemies.length; i++) { const e = this.enemies[i]; if (!e.dead) updateEnemy(this, e, dt); }
    this.updateProjs(dt);
    this.updateZones(dt);
    this.updateSummons(dt);
    for (const d of this.decoys) { d.t -= dt; if (d.follow) { d.x = d.follow.x; d.y = d.follow.y; if (d.follow.dead) d.gone = true; } if (d.t <= 0) d.gone = true; }
    this.updatePickups(dt);
    if (this.devices.length) this.updateDevices(dt);
    if (this.train) trainTick(this, dt); else this.ctl.update(dt);
    if (this.tickN % 20 === 0) {
      this.enemies = this.enemies.filter((e) => !e.dead);
      this.zones = this.zones.filter((z) => !z.dead);
      this.summons = this.summons.filter((s) => !s.dead);
    }
    this.projs = this.projs.filter((p) => !p.dead);
    if (this.decoys.length) this.decoys = this.decoys.filter((d) => !d.gone);
    if (this.endT > 0) { this.endT -= dt; if (this.endT <= 0) this.state = this.endState; return; }
    if (!this.alive().length && !this.stage.wb) { this.endState = 'lost'; this.endT = 1.6; this.emit('bn', '全員倒下', 'DEFEATED', 2); }
    else if (this.lvQueue > 0) { this.lvQueue--; this.startPicks(this.time < 1 ? 'supply' : 'level'); }
  }
  win() { if (this.endT > 0) return; this.endState = 'won'; this.endT = 3.2; this.emit('bn', '關卡完成', 'STAGE CLEAR', 1); for (const g of this.pickups.values()) if (g.type === 'g' || g.type === 'c') this.attract(g, this.alive()[0] || this.players[0]); }

  // ───────── 查詢 ─────────
  nearestEnemy(x, y, maxR, skip) {
    let best = null, bd = maxR * maxR;
    this.hash.query(x, y, maxR, (e) => {
      if (e === skip || e.spawnT > 0.25) return;
      const d = dist2(x, y, e.x, e.y);
      if (d < bd) { bd = d; best = e; }
    });
    return best;
  }
  enemiesIn(x, y, r, out = []) { out.length = 0; this.hash.query(x, y, r, (e) => out.push(e)); return out; }
  randomEnemies(x, y, r, n) {
    const arr = this.enemiesIn(x, y, r);
    this.rng.shuffle(arr);
    return arr.slice(0, n);
  }
  // 找敵人最密集的位置（抽樣）
  cluster(x, y, r, rad = 90) {
    const arr = this.enemiesIn(x, y, r);
    if (!arr.length) return null;
    let best = arr[0], bc = -1;
    for (let i = 0; i < Math.min(6, arr.length); i++) {
      const c = arr[Math.floor(this.rng.next() * arr.length)];
      let n = 0;
      this.hash.query(c.x, c.y, rad, () => n++);
      if (n > bc) { bc = n; best = c; }
    }
    return best;
  }
  lineHits(x, y, a, len, width, cb) {
    const ca = Math.cos(a), sa = Math.sin(a), hw = width / 2;
    this.hash.query(x + ca * len / 2, y + sa * len / 2, len / 2 + hw, (e) => {
      const dx = e.x - x, dy = e.y - y, t = dx * ca + dy * sa;
      if (t < -e.r || t > len + e.r) return;
      if (Math.abs(-dx * sa + dy * ca) <= hw + e.r) cb(e);
    });
  }
  playersIn(x, y, r, cb) {
    for (const p of this.players) if (!p.gone && !p.down && dist2(x, y, p.x, p.y) <= r * r) cb(p);
  }
  nearestPlayer(x, y, anyState) {
    let best = null, bd = Infinity;
    for (const p of this.players) {
      if (p.gone || p.down || (!anyState && p.stealth > 0)) continue;
      const d = dist2(x, y, p.x, p.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  // ───────── 傷害 / 治療 ─────────
  // 由玩家造成的一次打擊：套用傷害加成與暴擊
  strike(p, e, base, o) {
    let d = base * (p ? p.st.dmg * bDmg(p) : 1), crit = false;
    if (p && p.bonus.boss && (e.def.boss || e.elite)) d *= 1 + p.bonus.boss;
    if (p && p.crowdK) d *= 1 + p.crowdK;
    if (p && p.bonus.lucky && this.rng.next() < p.bonus.lucky) { d *= 2; this.emit('t', e.x | 0, (e.y - e.r - 10) | 0, '幸運一擊', 1); }      // 幸運里程碑
    if (p && p.bf) {      // 打法分支
      if (p.bf.bossDmg && (e.def.boss || e.elite)) d *= 1 + p.bf.bossDmg;
      if (p.bf.berserk) d *= 1 + p.bf.berserk * (1 - Math.max(0, p.hp) / p.st.maxHp);
      if (p.bf.stunDmg && e.stunT > 0) d *= 1 + p.bf.stunDmg;
      if (p.bf.gn_vuln && e.gnRoot > this.time) d *= 1 + p.bf.gn_vuln;      // 根母分支：刺藤（被定住的敵人受到更多傷害）
      if (p.bf.dotDmg && e.dotT > 0) d *= 1 + p.bf.dotDmg;
      if (p.bf.fullDmg && e.hp >= e.maxHp * 0.9) d *= 1 + p.bf.fullDmg;
      if (p.bf.farDmg && dist2(p.x, p.y, e.x, e.y) > 300 * 300) d *= 1 + p.bf.farDmg;
      if (p.bf.moveDmg && p.moving) d *= 1 + p.bf.moveDmg;      // 裝備：移動中傷害
    }
    if (p && p.assets) {      // 董事長：資產（每層傷害 +1%）；打首領與精英每 10 下 +1 資產
      d *= 1 + p.assets * p.assetPer;
      if ((e.def.boss || e.elite) && !(o && o.quiet) && ++p.assetHit >= 10) { p.assetHit = 0; p.assets = Math.min(p.assetMax, p.assets + 1); }
    } else if (p && p.assetMax && (e.def.boss || e.elite) && !(o && o.quiet) && ++p.assetHit >= 10) { p.assetHit = 0; p.assets = 1; }
    const lever = p && p.bf && p.bf.ds_lever && p.assets >= p.assetMax ? p.bf.ds_lever : 0;      // 分支：槓桿（資產滿時暴擊率提升）
    if (p && (o && o.crit || this.rng.next() < p.st.crit + lever + (o && o.critAdd || 0) + (p.bf && p.bf.ks_cold && (e.stunT > 0 || e.slowT > 0) ? p.bf.ks_cold : 0))) { d *= p.st.critDmg; crit = true; }
    if (this.el) { if (p && p.gs) d *= advMul(p.gs, this.el); if (p) for (const w of p.weapons) if (w.def.sub && w.def.el && BEATS[w.def.el] === this.el) d *= 1.01;      // 屬性副武器：對被克制的怪 +1%
      if (this.foe.tough) d *= 1 - this.foe.tough; }      // 屬性克制 / 土屬性怪較耐打
    this.damageEnemy(e, d, p, crit, o);
    if (crit && p && p.es) gearFx(this, p, 'crit', e);      // 裝備特效：暴擊觸發
    if (p && p.bf) {
      if (p.bf.lifesteal && !p.down) { const now = this.time; if (now - (p.lsT || 0) >= 1) { p.lsT = now; p.lsN = 0; } const cap = p.st.maxHp * 0.06, h = Math.min(d * p.bf.lifesteal, cap - (p.lsN || 0)); if (h > 0) { p.lsN = (p.lsN || 0) + h; p.hp = Math.min(p.st.maxHp, p.hp + h); } }      // 吸血：每秒最多回 6% 生命
      if (p.bf.execute && !e.dead && !e.def.boss && !e.def.structure && e.hp < e.maxHp * p.bf.execute * (e.elite ? 0.5 : 1)) { this.emit('t', e.x | 0, (e.y - e.r - 8) | 0, '處決', 3); this.damageEnemy(e, e.hp + 1, p, true, { quiet: true }); }
      if (p.bf.killHaste && e.dead) addBuff(p, 'killrage', { t: 3, haste: p.bf.killHaste });
      if (p.bf.killHeal && e.dead && !p.down) p.hp = Math.min(p.st.maxHp, p.hp + p.st.maxHp * p.bf.killHeal);
      if (p.bf.advBlast && e.dead && !(o && o.advB) && this.rng.next() < p.bf.advBlast) this.aoe(e.x, e.y, 90, p.weapons[0].s.dmg * p.st.dmg * 1.5, p, { advB: true, kb: 120, quiet: true });      // 分支進階（範圍）：擊殺小爆炸
    }
    if (p && p.gs && p.gs.acc && !e.dead && !(o && o.noEl)) this.accProc(p, e, d);
  }
  // 武器配件的屬性效果（每次打擊觸發；連鎖閃電自己不會再觸發）
  accProc(p, e, d) {
    const el = p.gs.acc, a = ACC[el], m = p.gs.accMul;
    if (el === 'fire') { e.dot = Math.max(e.dot, d * a.dot * m); e.dotT = Math.max(e.dotT, a.dur); e.dotP = p; e.dotEl = 1; }
    else if (el === 'ice') {
      e.slowF = Math.max(e.slowT > 0 ? e.slowF : 0, Math.min(0.6, a.slow * m)); e.slowT = Math.max(e.slowT, a.slowDur);
      if (!e.def.boss && !(e.chillCd > 0) && ++e.chill >= a.hits) { e.chill = 0; e.chillCd = a.freezeCd; e.stunT = Math.max(e.stunT, a.freeze * (e.elite ? 0.5 : 1)); e.frzT = e.stunT; this.emit('t', e.x | 0, (e.y - e.r - 8) | 0, '凍結', 1); }
    } else if (el === 'poison') { e.dot = Math.max(e.dot, d * a.dot * m); e.dotT = Math.max(e.dotT, a.dur); e.dotP = p; e.dotEl = 2; e.corr = a.dur; e.corrV = a.vuln * m; }
    else if (el === 'earth') { if (this.rng.next() < a.kbChance * m) { const dx = e.x - p.x, dy = e.y - p.y, l = Math.hypot(dx, dy) || 1, k = a.kb * (1 - (e.def.kbRes || 0)) * (e.elite ? 0.5 : 1); e.kx += dx / l * k; e.ky += dy / l * k; } }
    else if (el === 'thunder') {
      if (this.rng.next() < a.chance * m) {
        let n = 0, px = e.x, py = e.y;
        this.hash.query(e.x, e.y, a.range, (q) => {
          if (q === e || q.dead || n >= a.targets) return;
          n++; this.emit('l', px | 0, py | 0, q.x | 0, q.y | 0, 0);
          this.damageEnemy(q, d * a.frac, p, false, { stun: a.stun, shk: 1, quiet: false });
        });
        if (!e.def.boss) e.stunT = Math.max(e.stunT, a.stun * (e.elite ? 0.5 : 1));
        e.shkT = 0.5;
      }
    }
  }
  // ───────── 封存者：凍結值、碎冰、冰封 ─────────
  // f = { need, frz, dmg, shatter, shatterR, chill, slow }（由冰晶拳套帶進來）
  frostHit(e, p, f) {
    if (e.frzT > 0 && e.stunT > 0 && !(e.ksLock > this.time) && !e.def.boss) {      // 打到凍住的敵人：碎冰（技能、寶具的冰封期間打不碎）
      e.frzT = 0; e.stunT = 0; e.frost = 0;
      const R = f.shatterR * (p.st.area * 0.5 + 0.5), d = f.dmg * f.shatter * (1 + ((p.bf && p.bf.ks_shatter) || 0));
      if (this._shN < 10) { this._shN++; this.addZone({ kind: 'ks_shatter', owner: p, x: e.x, y: e.y - 10, r: R, dur: 0.5, tick: 9, upd() {} }); }
      this.hash.query(e.x, e.y, R, (q) => { if (q.dead) return; this.strike(p, q, d, { kb: 110, sx: e.x, sy: e.y, quiet: q !== e }); if (f.chill && q !== e) this.addFrost(q, p, f, 1, true); });
      if (p.bf && p.bf.ks_thawHeal && !(p.thawCd > this.time)) { p.thawCd = this.time + 0.4; for (const q of this.players) if (!q.gone && !q.down && dist2(q.x, q.y, e.x, e.y) <= 260 * 260) this.heal(q, q.st.maxHp * p.bf.ks_thawHeal, p); }
      return;
    }
    this.addFrost(e, p, f, 1);
  }
  addFrost(e, p, f, n, noChain) {
    if (f.slow) { e.slowF = Math.max(e.slowT > 0 ? e.slowF : 0, f.slow); e.slowT = Math.max(e.slowT, 1.2); }
    if (e.def.structure || e.dead) return;
    if (e.def.boss || e.elite) this.sealStack(e, p);
    e.frost = (e.frost || 0) + n;
    if (e.def.boss) {      // 首領凍不住：累積滿了改成在他身上炸一次碎冰，並短暫緩速
      if (e.frost < f.need) return;
      e.frost = 0; e.slowF = Math.max(e.slowT > 0 ? e.slowF : 0, 0.35); e.slowT = Math.max(e.slowT, 1);
      const R = f.shatterR * (p.st.area * 0.5 + 0.5), d = f.dmg * f.shatter * (1 + ((p.bf && p.bf.ks_shatter) || 0));
      if (this._shN < 10) { this._shN++; this.addZone({ kind: 'ks_shatter', owner: p, x: e.x, y: e.y - 10, r: R + e.r * 0.5, dur: 0.5, tick: 9, upd() {} }); }
      this.hash.query(e.x, e.y, R + e.r, (q) => { if (!q.dead) this.strike(p, q, d * (q === e ? 2.6 : 1), { kb: q === e ? 0 : 110, sx: e.x, sy: e.y, quiet: q !== e }); });
      return;
    }
    if (e.frost < f.need * (e.elite ? 2 : 1)) return;
    e.frost = 0;
    e.stunT = Math.max(e.stunT, f.frz * (e.elite ? 0.5 : 1)); e.frzT = e.stunT;
    this.onFreeze(e, p);
    if (!noChain && p.bf && p.bf.ks_glacial) this.hash.query(e.x, e.y, 70, (q) => { if (q !== e) this.addFrost(q, p, f, 1, true); });      // 分支：冰河時期——凍住時周圍也累積凍結
  }
  sealStack(e, p) {      // 分支（封印）：打首領與精英疊封印，每層讓他受到的傷害 +3%
    const mx = p.bf && p.bf.ks_seal; if (!mx) return;
    e.sealN = e.sealT > this.time ? Math.min(mx, (e.sealN || 0) + 1) : 1; e.sealT = this.time + 4;
  }
  onFreeze(e, p) {
    if (p.bf && p.bf.ks_frzShield && !p.down) p.shield = Math.min(p.st.maxHp * 0.3, (p.shield || 0) + p.st.maxHp * p.bf.ks_frzShield);      // 分支：冰甲
  }
  // 技能、寶具的冰封：一定時間內打不碎；首領改成大幅緩速＋封印
  ksFreeze(e, p, t) {
    if (e.dead || e.def.structure) return;
    if (e.def.boss) { e.slowF = Math.max(e.slowT > 0 ? e.slowF : 0, 0.6); e.slowT = Math.max(e.slowT, t); this.sealStack(e, p); return; }
    const k = e.elite ? 0.5 : 1;
    e.stunT = Math.max(e.stunT, t * k); e.frzT = e.stunT; e.ksLock = this.time + t * k; e.frost = 0;
    if (e.elite) this.sealStack(e, p);
    this.onFreeze(e, p);
  }
  damageEnemy(e, amount, p, crit, o) {
    if (e.dead) return;
    if (e.mark > 0) amount *= 1.3;
    if (e.cmark > 0) amount *= 1 + e.cmarkV;      // 鎖定守的標記
    if (e.corr > 0) amount *= 1 + e.corrV;
    if (e.sealN && e.sealT > this.time) amount *= 1 + e.sealN * 0.03 + (e.sealBig > this.time ? 0.25 : 0);      // 封存者：封印（每層 +3%；封印之拳 +25%）
    if (e.def.armor) amount *= 1 - e.def.armor * (e.ai.guardBreak > 0 ? 0 : 1);      // 護甲（破防時失效）
    if (e.def.shell && p && Math.abs(p.x - e.x) > Math.abs(p.y - e.y)) { amount *= 1 - e.def.shell; if (!(o && o.quiet) && this.rng.next() < 0.12) this.emit('t', e.x | 0, (e.y - e.r * 2.6) | 0, '甲殼', 1); }      // 貨櫃殼：從左右打吃不痛，從上下（側面）打才痛
    if (e.iceSh > 0) amount *= 0.4;
    if (e.eshT > this.time) amount *= 0.5;      // 充電樁祭司的電盾
    if (e.subm) amount *= 0.3;      // 記憶之鯨潛在資料海裡
    if (e.inv10 > this.time && !(o && o.true)) { if (!(o && o.quiet) && this.rng.next() < 0.06) this.emit('t', e.x | 0, (e.y - e.r * 2.6) | 0, '無敵', 1); return; }      // 區域十：審判官蓋的「無敵」印章
    if (e.fwEl) { const k = p && p.gs ? advMul(p.gs, e.fwEl) : 1; amount *= k > 1 ? 1.25 * k : 0.6; if (k <= 1 && !(o && o.quiet) && this.rng.next() < 0.05) this.emit('t', e.x | 0, (e.y - e.r * 2.6) | 0, '屬性盾', 1); }      // 防火牆衛士的屬性盾：只怕剋它的屬性
    if (e.stoneT > this.time) amount *= 0.5;      // 地脈祭司的石甲                // 凍結祭司的冰盾
    if (e.guardN) amount *= 1 - Math.min(0.6, e.guardN * 0.2);      // 封存者：冰像在場時受到的傷害降低
    if (e.def.front && p && (p.x - e.x) * e.face > 0) { amount *= 1 - e.def.front; if (!(o && o.quiet) && this.rng.next() < (e.elite || e.def.xp > 3 ? 0.15 : 0.04)) this.emit('t', e.x | 0, (e.y - e.r * 2.6) | 0, '格擋', 1); }      // 正面盾
    if (e.ai.shA !== undefined && !(e.ai.shOff > 0) && p && Math.abs(angDiff(Math.atan2(p.y - e.y, p.x - e.x), e.ai.shA)) < 0.95) { amount *= 0.5; if (!(o && o.quiet) && this.rng.next() < 0.15) this.emit('t', e.x | 0, (e.y - e.r * 2.6) | 0, '金庫門擋住了', 1); }      // 董事長：金庫門正對著的方向只吃 50%
    e.hp -= amount; e.flash = 0.1;
    if (e.def.boss && e.hp > 0) {            // 首領每掉 25% 血噴出補給，讓長時間的首領戰撐得下去
      const q = Math.floor((1 - e.hp / e.maxHp) * 4);
      if (q > (e.supplyQ || 0)) { e.supplyQ = q; for (let i = 0; i < 1 + this.n; i++) { const a = i * 2.1 + q; this.drop('h', e.x + Math.cos(a) * (e.r + 70), e.y + Math.sin(a) * (e.r + 70), 20); } this.emit('a', 'heal'); }
    }
    if (p) { p.stats.dmg += amount; p.ult = Math.min(p.ultMax, p.ult + Math.min(amount, 80) * (e.def.boss ? 0.004 : 0.012) * p.st.ultRate); }   // 打首領的充能較慢，避免寶具無限連發
    if (!(o && o.quiet) && this._dmgEv < 14) { this._dmgEv++; this.emit('d', e.x | 0, (e.y - e.r) | 0, Math.max(1, Math.round(amount)), crit ? 1 : 0); }
    if (o) {
      const res = 1 - (e.def.kbRes || 0) * (e.elite ? 1 : 1);
      if (o.kb && res > 0) {
        let nx = o.nx, ny = o.ny;
        if (nx === undefined) { const sx = o.sx !== undefined ? o.sx : (p ? p.x : e.x), sy = o.sy !== undefined ? o.sy : (p ? p.y : e.y); const dx = e.x - sx, dy = e.y - sy, d = Math.hypot(dx, dy) || 1; nx = dx / d; ny = dy / d; }
        const k = o.kb * res * (e.elite ? 0.5 : 1) * (p && p.bonus.kbMul ? 1 + p.bonus.kbMul : 1);
        e.kx += nx * k; e.ky += ny * k;
      }
      if (o.dot) { e.dot = Math.max(e.dot, o.dot * (p ? p.st.dmg * (p.st.dotMul || 1) : 1)); e.dotT = Math.max(e.dotT, o.dotDur || 3); e.dotP = p; e.dotEl = o.dotEl || 1; }
      if (o.corr) { e.corr = Math.max(e.corr || 0, o.corr); e.corrV = Math.max(e.corrV || 0, o.corrV || 0); }
      if (o.slow) { e.slowF = Math.max(e.slowT > 0 ? e.slowF : 0, o.slow); e.slowT = Math.max(e.slowT, o.slowDur || 1.5); }
      if (o.stun && !e.def.boss) e.stunT = Math.max(e.stunT, o.stun * (e.elite ? 0.5 : 1));
      if (o.frz && o.stun && !e.def.boss) e.frzT = e.stunT;
      if (o.shk) e.shkT = Math.max(e.shkT, 0.5);
      if (o.stun && e.def.boss) { e.slowF = 0.5; e.slowT = Math.max(e.slowT, o.stun); }
      if (o.mark) e.mark = Math.max(e.mark, o.mark);
      if (o.frost && p) this.frostHit(e, p, o.frost);
    }
    if (e.hp <= 0) this.killEnemy(e, p);
  }
  killEnemy(e, p, silent) {
    if (e.dead) return;
    e.dead = true; this.kills++;
    if (p) { p.stats.kills++; if (p.es) gearFx(this, p, 'kill', e); }      // 裝備特效：擊殺觸發
    if (p && p.assetMax && !e.def.structure) p.assets = Math.min(p.assetMax, (p.assets || 0) + (e.elite || e.def.boss ? p.assetBig : 1));      // 董事長：擊殺累積資產
    for (const q of this.players) q.ult = Math.min(q.ultMax, q.ult + (q === p ? 1.6 : 0.8) * q.st.ultRate * (e.elite ? 6 : 1));
    const def = e.def;
    if (def.boss) this.bossKills++; else if (e.elite) this.elites++;      // 裝備箱：結算時一次領
    this.emit('k', def.idx, e.x | 0, e.y | 0, e.elite ? 1 : 0);
    if (!e.noDrop) {
      const xp = def.xp * (e.elite ? 12 : 1) * (this.stage.xpMul || 1);      // 割草模式怪很多，每隻給的經驗打折
      this.dropGem(e.x, e.y, xp);
      const r = this.rng.next();
      if (def.coins) for (let i = 0; i < 4; i++) this.drop('c', e.x + this.rng.range(-20, 20), e.y + this.rng.range(-20, 20), def.coins / 4);
      else if (r < 0.03) this.drop('c', e.x, e.y, 2 + Math.floor((this.stage.dens || this.stage.diff) * 2));
      else if (r < 0.038) this.drop('h', e.x, e.y, 20);
      else if (r < 0.041) this.drop('m', e.x, e.y, 0);
      if (e.elite || def.boss) { this.drop('x', e.x, e.y, 0); for (let i = 0; i < (def.boss ? 12 : 4); i++) this.drop('c', e.x + this.rng.range(-40, 40), e.y + this.rng.range(-40, 40), 2 + Math.floor((this.stage.dens || this.stage.diff) * 2)); }
    }
    if (def.deathIce && !silent) iceFloor(this, e.x, e.y, 52, 3.5);
    if (def.deathFire && !silent) {                 // 燃料桶：0.6 秒後炸開，留下一片火
      const x = e.x, y = e.y, dmg = e.dmg * 0.3;
      if (this.zones.length < 240) this.addZone({ kind: 'bx_dyn', team: 1, x, y, r: 56, delay: 0.85, dur: 0.9, tick: 9, dmg, once: true, pHit: 'burn', aux: 7, onStart: (W2) => { W2.addZone({ kind: 'bx_burst', team: 0, x, y, r: 95, dur: 0.5, aux: 7, upd() {} }); if (W2.rng.next() < 0.35) burnFloor(W2, x, y, 46, 2.5, dmg * 0.3); } });
    }
    if (def.deathTox && !silent) toxFloor(this, e.x, e.y, 54, 4, e.dmg * 0.25);
    if (def.deathSpore && !silent) sporeCloud(this, e.x, e.y, 80, 3.5, e.dmg * 0.2);      // 蘑菇孢子：死掉放出孢子雲
    if (def.deathBlast && !silent && this.zones.length < 240) this.addZone({ kind: 'bx8_slam', team: 1, x: e.x, y: e.y, r: 72, delay: 0.8, dur: 1.2, tick: 9, dmg: e.dmg * 1.2, once: true, aux: 2, onStart: (W2) => W2.emit('sh', 2) });      // 電池兵：死掉 0.8 秒後爆炸
    if (def.id === 'r10snake' && !silent && (e.st | 0) >= 4 && this.enemies.length < 280) {      // 標籤蛇：打斷會變成兩條（各一半長）
      for (const sg of [-1, 1]) { const o = spawnEnemy(this, 'r10snake', e.x + sg * 24, e.y + sg * 10, { zone: e.zone, noDrop: true }); o.st = (e.st >> 1); o.maxHp = o.hp = o.maxHp * o.st / 6; o.ai.a = (e.ai.a || 0) + sg * 1.2; o.spawnT = 0.3; }
    }
    if (def.id === 'r10shred' && !silent && this.rng.next() < 0.35) this.drop('h', e.x, e.y, 12);      // 撕碎的標籤：打掉會掉回血球
    if (this.r9rec > this.time && !silent && !def.boss && !def.structure && !e.elite && !e.hunt && !e.restored && def.xp > 0 && def.id !== 'r9popup') { const d = this.r9dead; d.push({ id: def.id, x: e.x, y: e.y, t: this.time }); if (d.length > 80) d.shift(); }      // 備份祭司在場：記下剛死掉的怪
    if (def.deathFuse && !silent) {                 // 保險絲蟲：燒斷時替附近的怪充電（加速 4 秒）
      if (this.zones.length < 240) this.addZone({ kind: 'bx8_cast', team: 0, x: e.x, y: e.y, r: 200, dur: 0.6, upd() {} });
      this.hash.query(e.x, e.y, 200, (o) => { if (!o.dead && !o.def.boss && !o.def.structure) o.hasteT = Math.max(o.hasteT || 0, 4); });
    }
    if (def.id === 'r8clone' && !silent && !e.ai.gen && e.ai.core && !e.ai.core.dead) {      // 打錯分身：分裂成兩個（分裂出來的不會再分裂）
      this.emit('t', e.x | 0, (e.y - 60) | 0, '打錯了！行程分裂', 3);
      for (let i = 0; i < 2; i++) coreClone(this, e.ai.core, e.x + (i ? 70 : -70), e.y + this.rng.range(-30, 30), 1);
    }
    if ((def.id === 'r7car' || def.id === 'r7feed') && !silent) {      // 打掉末班車的車廂 / 砍斷根母的補給根：首領受到重創
      const b = def.id === 'r7car' ? e.ai.head : e.ai.mom;
      if (b && !b.dead) { const d = b.maxHp * (def.id === 'r7car' ? 0.04 : 0.03); b.hp = Math.max(1, b.hp - d); b.flash = 0.2; b.stunT = Math.max(b.stunT, 1); this.emit('d', b.x | 0, (b.y - b.r) | 0, Math.round(d), 1); this.emit('t', e.x | 0, (e.y - 50) | 0, def.id === 'r7car' ? '車廂脫落！' : '補給根斷了！', 2); this.emit('sh', 6); }
    }      // 毒桶蟲：桶子破了漏出一灘毒
    if (def.reform && !e.reformed && !silent && this.zones.length < 240) {          // 灰燼鬼：被打散後在原地重新聚合一次（血量 60%）
      const x = e.x, y = e.y, zn = e.zone, hd = e.horde;
      this.addZone({ kind: 'bx_ashpuff', team: 0, x, y, r: 48, dur: 1.5, upd() {}, onEnd: (W2) => { if (W2.endT > 0 || W2.enemies.length > 300) return; const o = spawnEnemy(W2, def.id, x, y, { zone: zn, hpMul: 0.6 }); o.reformed = 1; o.horde = hd; } });
    }
    if (def.id === 'r4purifier') this.addZone({ kind: 'bx_splash', team: 0, x: e.x, y: e.y, r: 420, dur: 1.2, upd() {} });
    if (def.id === 'r3dragon') this.addZone({ kind: 'bx_smoke', team: 0, x: e.x, y: e.y, r: 420, dur: 2.5, upd() {} });      // 熔爐熄滅：標籤灰燼飄散
    if (def.id === 'r2statue') {                    // 打碎冰像：救出前代成員，封存者受到重創
      this.emit('t', e.x | 0, (e.y - 50) | 0, '救出了前代成員！', 2); this.emit('sh', 6);
      for (const b of this.enemies) if (b.def.id === 'r2keeper' && !b.dead) { const d = b.maxHp * 0.05; b.hp = Math.max(1, b.hp - d); b.flash = 0.2; b.stunT = Math.max(b.stunT, 0.8); this.emit('d', b.x | 0, (b.y - b.r) | 0, Math.round(d), 1); }
    }
    if (def.split && !silent) for (let i = 0; i < def.splitN; i++) { const c = spawnEnemy(this, def.split, e.x + this.rng.range(-14, 14), e.y + this.rng.range(-14, 14), { zone: e.zone, instant: true }); c.kx = this.rng.range(-200, 200); c.ky = this.rng.range(-200, 200); }
    this.ctl.onKill(e);
  }
  // 圓形範圍傷害（玩家方）
  aoe(x, y, r, base, p, o) {
    const opt = Object.assign({ sx: x, sy: y }, o);
    this.hash.query(x, y, r, (e) => this.strike(p, e, base, opt));
    if (!(o && o.noFx)) this.emit('b', x | 0, y | 0, r | 0, (o && o.fx) || 0);
  }
  damagePlayer(p, amount, src) {
    if (p.down || p.gone || p.invuln > 0 || p.jump || (this.train && this.train.god)) return;
    const dodge = (p.bonus.dodge || 0) + (p.bf && p.bf.dodge || 0);
    if (dodge && this.rng.next() < dodge) { this.emit('t', p.x | 0, (p.y - 60) | 0, '閃避', 1); return; }
    let foeRes = 0;
    if (this.foe) { foeRes = Math.min(0.75, (p.gs && p.gs.resist[this.el]) || 0); amount *= (1 + (this.foe.dmg || 0)) * (1 - foeRes); }      // 屬性怪：金屬性較痛；同屬性防具減傷
    for (const k in p.buffs) if (p.buffs[k].vuln) amount *= 1 + p.buffs[k].vuln;      // 被標記：受到的傷害增加
    if (p.frontDr && src && src.x !== undefined && Math.abs(angDiff(p.aim, Math.atan2(src.y - p.y, src.x - p.x))) < p.frontArc) {      // 董事長：金庫門擋下正面來的傷害
      amount *= 1 - p.frontDr;
      if (p.bf && p.bf.ds_reflect && src.def && !src.dead && !(p.reflCd > this.time)) { p.reflCd = this.time + 0.25; this.strike(p, src, p.weapons[0].s.dmg * p.bf.ds_reflect, { kb: 200, sx: p.x, sy: p.y, quiet: true }); }
      if (!(p.clangT > this.time)) { p.clangT = this.time + 0.4; this.emit('a', 'clang'); }
    }
    const crk = p.crackN && p.buffs.r7crack ? 1 - 0.1 * p.crackN : 1;      // 區域七：碎甲（每層護甲與減傷 −10%）
    amount = Math.max(1, amount - p.st.armor * crk);
    // 減傷：自己的減傷增益、鍋妹的守護光環（取最高的一個，不疊加）
    { let dr = 0; for (const k in p.buffs) if (p.buffs[k].dr > dr) dr = p.buffs[k].dr;
      if (p.bf && p.bf.lowDr && p.hp < p.st.maxHp * 0.3 && p.bf.lowDr > dr) dr = p.bf.lowDr;
      let g = 0; for (const q of this.players) if (q !== p && q.guardV && !q.down && !q.gone && dist2(p.x, p.y, q.x, q.y) <= q.guardR * q.guardR && q.guardV > g) g = q.guardV;
      if (dr || g) amount = Math.max(1, amount * (1 - dr * crk) * (1 - g * crk));
      if (p.bf && p.bf.dr) amount = Math.max(1, amount * (1 - p.bf.dr * crk));
      if (p.bonus.bigHit && amount > p.st.maxHp * 0.25) amount *= 1 - p.bonus.bigHit;
      if (p.bf && p.bf.shieldDr && p.shield > 0) amount = Math.max(1, amount * (1 - p.bf.shieldDr)); }      // 分支：有護盾時減傷      // 體質里程碑「不屈」
    // 夜梟的守護連結：一部分傷害轉給夜梟（他只吃其中一部分，而且不會因此倒地）
    if (p.ward && p.ward.t >= this.time) { const s2 = p.ward.src; if (s2 && !s2.down && !s2.gone) { const sh = amount * p.ward.share; amount -= sh; const c = sh * p.ward.cost; if (s2.shield > 0) { const a = Math.min(s2.shield, c); s2.shield -= a; s2.hp = Math.max(1, s2.hp - (c - a)); } else s2.hp = Math.max(1, s2.hp - c); s2.stats.taken += c; s2.stats.guard = (s2.stats.guard || 0) + sh; s2.hurt = Math.max(s2.hurt, 0.1); } }
    // 鍋妹的反震
    if (p.thorn && !(p.thornCd > this.time)) { p.thornCd = this.time + 0.35 * (1 - (p.bf && p.bf.gm_quick || 0)); if (p.bf && p.bf.gm_thornHeal) p.hp = Math.min(p.st.maxHp, p.hp + p.st.maxHp * p.bf.gm_thornHeal);      // 分支：以牙還牙
      this.aoe(p.x, p.y, p.thornR, p.thorn, p, { kb: 180, stun: p.thornStun, noFx: true }); this.addZone({ kind: 'wokclang', owner: p, x: p.x, y: p.y, r: p.thornR, dur: 0.3, tick: 9, upd() {} }); this.emit('a', 'clang'); }
    if (p.es) gearFx(this, p, 'hurt', null);      // 裝備特效：受傷觸發（護盾在這次傷害之前生效）
    if (this.foe) this.foeDebuff(p, amount, 1 - foeRes);
    if (this.el === 'wind' && this.stage.v3 && amount > 0) this.playerDebuff(p, 'wind');      // 區域六：所有攻擊都是風屬性，打中就疊風蝕
    if (this.el === 'earth' && this.stage.v3 && amount > 0) this.playerDebuff(p, 'crack');      // 區域七：所有攻擊都是土屬性，打中就疊碎甲
    if (this.el === 'thunder' && this.stage.v3 && amount > 0) this.playerDebuff(p, 'zap');      // 區域八：所有攻擊都是雷屬性，打中就疊感電
    if (p.shield > 0) { const a = Math.min(p.shield, amount); p.shield -= a; amount -= a; }
    if (amount <= 0) return;
    p.hp -= amount; p.stats.taken += amount; p.hurt = 0.2;
    if (p.bf && p.bf.advCounter && !(p.advCt > this.time) && this.rng.next() < p.bf.advCounter) { p.advCt = this.time + 0.5; this.aoe(p.x, p.y, 130, p.weapons[0].s.dmg * p.st.dmg * 2, p, { advB: true, kb: 260, sx: p.x, sy: p.y, quiet: true }); }      // 分支進階（坦）：受傷震退
    if (p.bonus.gale && !(p.galeCd > this.time) && p.hp > 0) { p.galeCd = this.time + 8; p.invuln = Math.max(p.invuln, 0.3); addBuff(p, 'gale', { t: 1, speed: 0.3 }); }      // 敏捷 150「疾風」
    if (p.assets > 0 && !(p.assetCd > this.time)) { p.assetCd = this.time + 0.5; if (!(p.bf && p.bf.ds_keep && this.rng.next() < p.bf.ds_keep)) p.assets--; }      // 董事長：被打到掉 1 層資產（0.5 秒內最多一次）
    this.emit('d', p.x | 0, (p.y - 40) | 0, Math.round(amount), 3);
    if (p.hp <= 0) {
      p.hp = 0;
      if (p.buffs.aegis) { delete p.buffs.aegis; p.hp = p.st.maxHp * 0.35; p.invuln = 2; this.emit('t', p.x | 0, (p.y - 60) | 0, '不落之燈！', 2); this.addZone({ kind: 'lampburst', owner: p, x: p.x, y: p.y, r: 170, dur: 0.8, tick: 9, upd() {} }); this.emit('sh', 6); }
      else if (p.bonus.undying && !p.undyUsed) { p.undyUsed = 1; p.hp = 1; p.invuln = 2; this.emit('t', p.x | 0, (p.y - 60) | 0, '不死！', 2); }      // 體質 150「不死」
      else if (p.revives > 0) { p.revives--; this.revive(p, 0.5, true); this.emit('t', p.x | 0, (p.y - 60) | 0, '不死鳥！', 3); }
      else { p.down = true; p.reviveP = 0; if (p.tags) { p.tags = 0; delete p.buffs.t10s; delete p.buffs.t10f; delete p.buffs.t10m; } p.stats.downs++; this.emit('t', p.x | 0, (p.y - 60) | 0, '倒地', 3); this.emit('a', 'down'); }
    }
  }
  // 區域怪物的負面效果：mark 標記（受傷 +20%）、slow 罰單（緩速）、err 錯誤章（攻擊 −30%）
  // ── 區域十：標籤 ──
  // 三種標籤（1 緩慢：移速 −25%／2 脆弱：受到的傷害 +25%／4 沉默：不能放技能與寶具），持續到被撕掉為止。
  // 撕掉的方法：站上場上的「撕標籤點」，或讓隊友待在身邊 1 秒（一次撕一張）。撕掉後 2 秒內不會再被貼。倒地時全部掉光。
  tagPlayer(p, which) {
    if (p.down || p.gone || p.tagImm > this.time || p.tagCd > this.time) return;
    const all = [0, 1, 2].filter((i) => !(p.tags & (1 << i)));
    if (!all.length) return;
    let i = which >= 0 ? (all.includes(which) ? which : -1) : -1;
    if (which < 0) { const wt = all.map((k) => (k === 2 ? 1 : 2)), sum = wt.reduce((a, b) => a + b, 0); let r = this.rng.next() * sum; i = all[all.length - 1]; for (let k = 0; k < all.length; k++) { r -= wt[k]; if (r < 0) { i = all[k]; break; } } }      // 隨機貼的時候「沉默」機率較低
    if (i < 0) return;
    if (p.bf && p.bf.untag && this.rng.next() < p.bf.untag) { p.tagCd = this.time + 1.0; this.emit('t', p.x | 0, (p.y - 64) | 0, '標籤當場撕掉！', 0); return; }
    p.tagCd = this.time + 2.5; p.tags = (p.tags | 0) | (1 << i);
    (p.tagExp || (p.tagExp = [0, 0, 0]))[i] = this.time + 9;      // 沒人撕的話 9 秒後自己掉下來
    if (i === 0) p.buffs.t10s = { t: 1e9, speed: -0.25 }; else if (i === 1) p.buffs.t10f = { t: 1e9, vuln: 0.25 }; else p.buffs.t10m = { t: 1e9 };
    this.emit('t', p.x | 0, (p.y - 64) | 0, `被貼上「${TAG_NAMES[i]}」！`, 3);
  }
  tearTags(p, n, by) {
    let k = 0;
    for (const i of [2, 1, 0]) { if (k >= n || !(p.tags & (1 << i))) continue; p.tags &= ~(1 << i); delete p.buffs[['t10s', 't10f', 't10m'][i]]; k++; this.emit('t', p.x | 0, (p.y - 64 - k * 16) | 0, by ? `${by} 撕掉了「${TAG_NAMES[i]}」` : `撕掉了「${TAG_NAMES[i]}」`, 3); }
    if (k) { p.tagImm = this.time + 2; this.emit('a', 'pick'); this.addZone({ kind: 'bx10_rip', team: 0, x: p.x, y: p.y - 20, r: 50, dur: 0.6, upd() {} }); }
  }
  // 每幀：隊友待在身邊就幫忙撕
  tagTick(dt) {
    for (const p of this.players) {
      if (!p.tags || p.down || p.gone) { p.tearP = 0; continue; }
      for (let i = 0; i < 3; i++) if ((p.tags & (1 << i)) && p.tagExp && p.tagExp[i] < this.time) { p.tags &= ~(1 << i); delete p.buffs[['t10s', 't10f', 't10m'][i]]; this.emit('t', p.x | 0, (p.y - 64) | 0, `「${TAG_NAMES[i]}」掉下來了`, 0); }
      if (!p.tags) { p.tearP = 0; continue; }
      let by = null;
      for (const q of this.players) if (q !== p && !q.down && !q.gone && dist2(p.x, p.y, q.x, q.y) < 85 * 85) { by = q; break; }
      if (!by) { p.tearP = 0; continue; }
      p.tearP = (p.tearP || 0) + dt;
      if (p.tearP >= 1) { p.tearP = 0; this.tearTags(p, 1, by.name); }
    }
  }
  playerDebuff(p, kind, a, b) {
    if (!p || p.down || p.gone || !p.buffs) return;      // 敵人鎖定的可能是誘餌、小坦克等召喚物
    if (p.ward) { const w = p.ward[kind.startsWith('tag') ? 'tag' : kind] || p.ward['*']; if (w && this.rng.next() < w) { if (!(p.wardTxt > this.time)) { p.wardTxt = this.time + 3; this.emit('t', p.x | 0, (p.y - 60) | 0, '補給擋下了！', 2); } return; } }      // 第 11 項：克制藥劑
    if (kind.startsWith('tag')) return this.tagPlayer(p, kind.length > 3 ? +kind[3] : -1);      // 區域十：被貼標籤
    if (kind === 'format') {                         // 區域十：格式化，清掉身上的增益與護盾
      let n = p.shield > 0 ? 1 : 0; p.shield = 0;
      for (const k in p.buffs) { const v = p.buffs[k]; if (!k.startsWith('t10') && ((v.dmg || 0) > 0 || (v.speed || 0) > 0 || (v.regen || 0) > 0 || (v.red || 0) > 0)) { delete p.buffs[k]; n++; } }
      if (n) this.emit('t', p.x | 0, (p.y - 60) | 0, '增益被格式化了！', 3);
      return;
    }
    if (kind === 'blank') { if (!(p.cdFz > 0)) this.emit('t', p.x | 0, (p.y - 60) | 0, '被抓住了！技能冷卻暫停', 3); p.cdFz = Math.max(p.cdFz || 0, 1.6); addBuff(p, 'r10grab', { t: 1.2, speed: -0.35 }); return; }
    if (kind === 'mark') { if (!p.buffs.r1mark) this.emit('t', p.x | 0, (p.y - 60) | 0, '被標記！', 3); addBuff(p, 'r1mark', { t: 3, vuln: 0.2 }); }
    else if (kind === 'slow') addBuff(p, 'r1slow', { t: 1.6, speed: -0.3 });
    else if (kind === 'ice') { if (!p.buffs.r2ice) { const l = Math.max(1, Math.hypot(p.in.mx, p.in.my)), sp = p.moving ? p.st.speed : 0; p.svx = p.in.mx / l * sp; p.svy = p.in.my / l * sp; } addBuff(p, 'r2ice', { t: 0.25 }); }      // 冰面：打滑（player.js 的移動改成有慣性）
    else if (kind === 'burn') { p.burn = Math.max(p.burnT > 0 ? p.burn : 0, p.st.maxHp * 0.006); p.burnT = Math.max(p.burnT || 0, 1.8); }      // 區域三：燒起來（每秒扣最大生命 0.6%，不會直接致死）
    else if (kind === 'tox') {                       // 區域四：中毒，可以疊到 5 層（每層每秒扣最大生命 0.35%，不會直接致死）；中毒時受到的治療 −35%
      if (!(p.burnT > 0) || !p.toxN) { p.toxN = 0; if (!p.toxTxt || this.time - p.toxTxt > 6) { p.toxTxt = this.time; this.emit('t', p.x | 0, (p.y - 60) | 0, '中毒！治療減少', 3); } }
      p.toxN = Math.min(5, p.toxN + 1); p.burn = Math.max(p.burnT > 0 ? p.burn : 0, p.st.maxHp * 0.0035 * p.toxN); p.burnT = Math.max(p.burnT || 0, 3);
    }
    else if (kind === 'hug') { if (!p.buffs.r4hug) this.emit('t', p.x | 0, (p.y - 60) | 0, '被抱住了！', 3); addBuff(p, 'r4hug', { t: 1.2, speed: -0.45 }); }      // 廢棄人偶：抱住緩速
    else if (kind === 'pull') { p.plx = a; p.ply = b; addBuff(p, 'r4pull', { t: 0.12 }); }      // 沼澤之母：被往她身邊拖（player.js）
    else if (kind === 'belt') { p.beltD = a; p.beltS = b || 130; addBuff(p, 'r3belt', { t: 0.12 }); }      // 輸送帶：往前送（player.js）
    else if (kind === 'gild') {                      // 區域五：鍍金，最多 5 層（每層移速 −6%，4 秒沒再被鍍到就全部褪掉）；疊滿變成金像 0.8 秒動不了，之後 3 秒不會再被鍍金。金屬性防具有機率擋掉
      if (p.gildImm > 0 || this.rng.next() < Math.min(0.6, (p.gs && p.gs.resist.gold) || 0)) return;
      if (!p.gildN) { if (!p.gildTxt || this.time - p.gildTxt > 6) { p.gildTxt = this.time; this.emit('t', p.x | 0, (p.y - 60) | 0, '被鍍金了！變慢', 3); } }
      p.gildN = Math.min(5, (p.gildN || 0) + 1);
      if (p.gildN >= 5) { p.gildN = 0; delete p.buffs.r5gild; p.rootT = Math.max(p.rootT || 0, 0.8); p.gildS = 0.8; p.gildImm = 3.8; this.emit('t', p.x | 0, (p.y - 70) | 0, '變成金像了！', 3); this.emit('b', p.x | 0, p.y | 0, 40, 3); }
      else addBuff(p, 'r5gild', { t: 4, speed: -0.06 * p.gildN });
    }
    else if (kind === 'wind') {                      // 區域六：風蝕，最多 5 層（每層受到的傷害 +4%，5 秒沒再被打到就全部消失；0.3 秒內只疊一層）。風屬性防具有機率擋掉
      if (!p.buffs.r6wind) p.windN = 0;
      if (p.windCd > this.time) return; p.windCd = this.time + 0.3;
      if (this.rng.next() < Math.min(0.6, (p.gs && p.gs.resist.wind) || 0)) return;
      if (!p.windN && (!p.windTxt || this.time - p.windTxt > 8)) { p.windTxt = this.time; this.emit('t', p.x | 0, (p.y - 60) | 0, '風蝕！受到的傷害增加', 3); }
      p.windN = Math.min(5, (p.windN || 0) + 1); p.buffs.r6wind = { t: 5, vuln: 0.04 * p.windN };
    }
    else if (kind === 'crack') {                     // 區域七：碎甲，最多 5 層（每層護甲、減傷與得到的護盾 −10%；6 秒沒再被打到就全部消失；0.3 秒內只疊一層）。土屬性防具有機率擋掉
      if (!p.buffs.r7crack) p.crackN = 0;
      if (p.crackCd > this.time) return; p.crackCd = this.time + 0.3;
      if (this.rng.next() < Math.min(0.6, (p.gs && p.gs.resist.earth) || 0)) return;
      if (!p.crackN && (!p.crackTxt || this.time - p.crackTxt > 8)) { p.crackTxt = this.time; this.emit('t', p.x | 0, (p.y - 60) | 0, '碎甲！防禦下降', 3); }
      p.crackN = Math.min(5, (p.crackN || 0) + 1); p.buffs.r7crack = { t: 6 };
    }
    else if (kind === 'zap') {                       // 區域八：感電，最多 5 層（5 秒沒再被打到就全部消失；0.3 秒內只疊一層；a = 一次疊幾層）。疊滿放電：自己麻痺 0.5 秒，身邊 170 內的隊友各疊 2 層；放電後 2.5 秒不會再疊。雷屬性防具有機率擋掉
      if (p.zapImm > 0) return;
      if (!p.buffs.r8zap) p.zapN = 0;
      if (!a) { if (p.zapCd > this.time) return; p.zapCd = this.time + 0.3; }
      if (this.rng.next() < Math.min(0.6, (p.gs && p.gs.resist.thunder) || 0)) return;
      if (!p.zapN && (!p.zapTxt || this.time - p.zapTxt > 8)) { p.zapTxt = this.time; this.emit('t', p.x | 0, (p.y - 60) | 0, '感電！疊滿會放電', 3); }
      p.zapN = Math.min(5, (p.zapN || 0) + (a || 1)); p.buffs.r8zap = { t: 5 };
      if (p.zapN >= 5) {
        p.zapN = 0; delete p.buffs.r8zap; p.zapImm = 2.5; p.zapS = 0.5; p.rootT = Math.max(p.rootT || 0, 0.5);
        this.emit('t', p.x | 0, (p.y - 70) | 0, '放電！麻痺', 3); this.emit('b', p.x | 0, p.y | 0, 90, 10); this.emit('sh', 4);
        this.addZone({ kind: 'bx8_disc', team: 0, x: p.x, y: p.y, r: 170, dur: 0.45, tick: 9, aux: 2, upd() {} });
        for (const q of this.players) if (q !== p && !q.down && !q.gone && dist2(p.x, p.y, q.x, q.y) <= 170 * 170) this.playerDebuff(q, 'zap', 2);
      }
    }
    else if (kind === 'root') { if (p.jump || p.dash) return; if (!(p.rootT > 0)) this.emit('t', p.x | 0, (p.y - 60) | 0, '被絆住了！', 3); p.rootT = Math.max(p.rootT || 0, a || 0.5); }      // 根刺：定身
    else if (kind === 'web') { if (!p.buffs.r7web) this.emit('t', p.x | 0, (p.y - 60) | 0, '被線網黏住！', 3); addBuff(p, 'r7web', { t: 0.8, speed: -0.35 }); }
    else if (kind === 'sand') { if (!p.buffs.r7sand && (!p.sandTxt || this.time - p.sandTxt > 6)) { p.sandTxt = this.time; this.emit('t', p.x | 0, (p.y - 60) | 0, '陷進流沙！', 3); } addBuff(p, 'r7sand', { t: 0.7, speed: -0.45 }); }
    else if (kind === 'shove') { p.plx = a; p.ply = b; addBuff(p, 'r4pull', { t: 0.24 }); }      // 區域六：被聲波 / 爆風吹走（沿用被拖動的機制，客戶端一起預測）
    else if (kind === 'kite') { if (!p.buffs.r6kite) this.emit('t', p.x | 0, (p.y - 60) | 0, '被風箏線纏住！', 3); addBuff(p, 'r6kite', { t: 1.4, speed: -0.3 }); }
    else if (kind === 'err') { this.emit('t', p.x | 0, (p.y - 60) | 0, '錯誤！攻擊下降', 3); addBuff(p, 'r1err', { t: 5, dmg: -0.3 }); }
  }
  // 被屬性怪打到的負面效果（同屬性防具會縮短 / 減弱）
  foeDebuff(p, amount, k) {
    const f = this.foe;
    if (f.slow) addBuff(p, 'el_slow', { t: f.dur * k, speed: -f.slow });
    if (f.burn) { p.burn = Math.max(p.burnT > 0 ? p.burn : 0, amount * f.burn * k); p.burnT = f.dur; }
    if (f.shock && !(p.shockCd > 0) && !p.buffs.ground) { p.shockCd = f.cd; addBuff(p, 'el_shock', { t: f.dur * k, speed: -f.shock }); this.emit('t', p.x | 0, (p.y - 60) | 0, '麻痺', 3); }
  }
  revive(p, frac, blast) {
    p.down = false; p.hp = Math.max(p.hp, p.st.maxHp * frac); p.invuln = 2.5; p.reviveP = 0;
    this.emit('r', p.x | 0, p.y | 0, 150, 2);
    if (blast) this.hash.query(p.x, p.y, 170, (e) => this.damageEnemy(e, 30 * this.hpMul, null, false, { kb: 400, sx: p.x, sy: p.y, stun: 1 }));
  }
  heal(p, amount, src, overheal) {
    if (p.down || p.gone) return;
    amount *= (src ? src.st.heal : 1) * (p.st.healIn || 1) * (p.toxN && p.burnT > 0 ? 0.65 : 1);      // 區域四的中毒：治療減少
    const before = p.hp;
    p.hp = Math.min(p.st.maxHp, p.hp + amount);
    const done = p.hp - before, extra = amount - done;
    if (overheal && extra > 0) p.shield = Math.min(p.st.maxHp * 0.4, p.shield + extra * 0.6);
    if (src && src !== p) src.stats.heal += done; else if (src) src.stats.heal += done * 0.5;
    if (done >= 1) this.emit('d', p.x | 0, (p.y - 44) | 0, Math.round(done), 2);
  }

  // ───────── 生成 ─────────
  shoot(p, o) {
    const pr = Object.assign({
      id: (this.prid = (this.prid % 65000) + 1), k: 0, x: p ? p.x : 0, y: p ? p.y - 14 : 0, a: 0, speed: 600, dmg: 1, r: 7,
      pierce: 0, life: 1, team: 0, owner: p, aux: 0, age: 0, dead: false, hit: null,
    }, o);
    pr.k = PROJ_KINDS.indexOf(o.kind);
    pr.vx = Math.cos(pr.a) * pr.speed; pr.vy = Math.sin(pr.a) * pr.speed;
    this.projs.push(pr);
    return pr;
  }
  addZone(o) {
    const z = Object.assign({ id: (this.zid = (this.zid % 65000) + 1), x: 0, y: 0, r: 60, t: 0, dur: 1, delay: 0, tick: 0.25, tk: 0, team: 0, a: 0, len: 0, w: 0, dead: false }, o);
    z.k = ZONE_KINDS.indexOf(o.kind);
    this.zones.push(z);
    return z;
  }
  addSummon(o) {
    const s = Object.assign({ id: (this.sid = (this.sid % 65000) + 1), x: 0, y: 0, face: 1, st: 0, t: 0, dead: false }, o);
    s.k = SUMMON_KINDS.indexOf(o.kind);
    this.summons.push(s);
    return s;
  }
  drop(type, x, y, v) {
    if (solidAt(this.L, x, y)) return;
    const g = { id: (this.gid = (this.gid % 65000) + 1), type, x, y, v, to: null, sp: 0, born: this.time };
    this.pickups.set(g.id, g);
    this.emit('g+', g.id, type, x | 0, y | 0, Math.round(v));
    return g;
  }
  dropGem(x, y, v) {
    if (this.pickups.size > 420) {       // 太多寶石時合併到附近既有的寶石
      for (const g of this.pickups.values()) if (g.type === 'g' && !g.to && dist2(g.x, g.y, x, y) < 200 * 200) { g.v += v; return; }
    }
    this.drop('g', x + this.rng.range(-6, 6), y + this.rng.range(-6, 6), v);
  }
// 誘餌：吸引範圍內的敵人，時間到（或 follow 的召喚物消失）就失效
  addDecoy(x, y, r, dur, follow) {
    const d = { x, y, r, t: dur, down: false, gone: false, stealth: 0, isDecoy: true, follow };
    this.decoys.push(d);
    this.hash.query(x, y, r, (e) => { if (!e.def.boss && !e.def.structure) e.tgt = d; });
    return d;
  }
    attract(g, p) { if (g.to || !p) return; g.to = p; g.sp = 120; this.emit('g>', g.id, p.id); }

  // ───────── 子彈 ─────────
  updateProjs(dt) {
    const L = this.L;
    for (const pr of this.projs) {
      if (pr.dead || pr.orbit) continue;
      pr.age += dt;
      if (pr.homing && pr.team === 0) {
        if (!pr.tgt || pr.tgt.dead) pr.tgt = this.nearestEnemy(pr.x, pr.y, 360);
        if (pr.tgt) { pr.a = lerpAngle(pr.a, Math.atan2(pr.tgt.y - pr.y, pr.tgt.x - pr.x), Math.min(1, pr.homing * dt)); pr.vx = Math.cos(pr.a) * pr.speed; pr.vy = Math.sin(pr.a) * pr.speed; }
      }
      if (pr.ret && !pr.back && pr.age > pr.life * 0.5) { pr.back = true; pr.hit = null; pr.pierce = 99; }
      if (pr.back && pr.owner) { pr.a = Math.atan2(pr.owner.y - 14 - pr.y, pr.owner.x - pr.x); pr.vx = Math.cos(pr.a) * pr.speed; pr.vy = Math.sin(pr.a) * pr.speed; if (dist2(pr.x, pr.y, pr.owner.x, pr.owner.y - 14) < 400) pr.dead = true; }
      if (pr.lob) { // 拋物線投擲物：飛到目的地才生效
        pr.x += pr.vx * dt; pr.y += pr.vy * dt;
        if (pr.age >= pr.life) { pr.dead = true; pr.onLand && pr.onLand(this, pr); }
        continue;
      }
      pr.x += pr.vx * dt; pr.y += pr.vy * dt;
      if (pr.age >= pr.life) { pr.dead = true; this.projEnd(pr); continue; }
      if (blocksShot(L, pr.x, pr.y)) {
        if (pr.bounce > 0 && pr.team === 0) { pr.bounce--; pr.x -= pr.vx * dt; pr.y -= pr.vy * dt; if (blocksShot(L, pr.x + pr.vx * dt, pr.y)) pr.vx = -pr.vx; else pr.vy = -pr.vy; pr.a = Math.atan2(pr.vy, pr.vx); }
        else { pr.dead = true; this.projEnd(pr); this.emit('h', pr.x | 0, pr.y | 0, pr.k); continue; }
      }
      if (pr.team === 0) {
        this.hash.query(pr.x, pr.y, pr.r, (e) => {
          if (pr.dead || (pr.hit && pr.hit.has(e.id))) return;
          this.strike(pr.owner, e, pr.dmg, pr);
          this.emit('h', pr.x | 0, pr.y | 0, pr.k);
          if (pr.onHit) pr.onHit(this, pr, e);
          if (pr.aoe) { pr.dead = true; this.projEnd(pr); return; }
          if (pr.bounce > 0) {
            pr.bounce--; (pr.hit || (pr.hit = new Set())).add(e.id);
            const n = this.nearestEnemy(pr.x, pr.y, 300, e);
            if (n) { pr.a = Math.atan2(n.y - pr.y, n.x - pr.x); pr.vx = Math.cos(pr.a) * pr.speed; pr.vy = Math.sin(pr.a) * pr.speed; pr.age = Math.max(0, pr.age - 0.25); }
            return;
          }
          if (pr.pierce > 0) { pr.pierce--; (pr.hit || (pr.hit = new Set())).add(e.id); }
          else pr.dead = true;
        });
      } else {
        for (const p of this.players) {
          if (p.down || p.gone) continue;
          const rr = pr.r + 12;
          if (dist2(pr.x, pr.y, p.x, p.y - 12) <= rr * rr) { this.damagePlayer(p, pr.dmg, pr); if (pr.pHit) this.playerDebuff(p, pr.pHit); pr.dead = true; this.emit('h', pr.x | 0, pr.y | 0, pr.k); break; }
        }
      }
    }
  }
  projEnd(pr) {
    if (pr.aoe && pr.team === 0) this.aoe(pr.x, pr.y, pr.aoe, pr.aoeDmg || pr.dmg, pr.owner, { fx: pr.fx || 0, dot: pr.dot, dotEl: pr.dotEl, dotDur: pr.dotDur, kb: 120, critAdd: pr.critAdd });
    if (pr.onEnd) pr.onEnd(this, pr);
  }

  // 電弧：兩點之間的線段，delay 秒閃爍預警後通電 dur 秒，穿過會受傷（雷屬性關卡會順便麻痺）
  addArc(x0, y0, x1, y1, delay, dur, dmg) { return this.addZone({ kind: 'e_arc', team: 1, x: x0, y: y0, a: Math.atan2(y1 - y0, x1 - x0), len: Math.hypot(x1 - x0, y1 - y0), w: 34, delay, dur: delay + dur, tick: 0.5, dmg }); }
  // 土牆術：從 (x, y) 沿角度 a 的垂直方向升起一排岩牆（n 格），dur 秒後消失。牆會擋住玩家、敵人和子彈；不會蓋在玩家身上
  addWall(x, y, a, n, dur) {
    const L = this.L, tiles = [], px = -Math.sin(a), py = Math.cos(a);
    for (let k = -(n >> 1); k <= (n >> 1); k++) for (const t2 of [0, 1]) {
      const wx = x + px * k * TILE + Math.cos(a) * t2 * TILE * 0.6, wy = y + py * k * TILE + Math.sin(a) * t2 * TILE * 0.6;
      const tx = Math.floor(wx / TILE), ty = Math.floor(wy / TILE), i = ty * L.W + tx;
      if (tx < 1 || ty < 1 || tx >= L.W - 1 || ty >= L.H - 1 || L.tiles[i] !== 1 || tiles.includes(i)) continue;
      const cx = (tx + 0.5) * TILE, cy = (ty + 0.5) * TILE;
      if (this.players.some((p) => !p.gone && Math.abs(p.x - cx) < 34 && Math.abs(p.y - cy) < 34)) continue;
      tiles.push(i);
    }
    if (!tiles.length) return;
    for (const i of tiles) { L.tiles[i] = 2; this.emit('r', ((i % L.W) + 0.5) * TILE | 0, (Math.floor(i / L.W) + 0.5) * TILE | 0, 26, 6); }
    this.walls.push({ tiles, t: dur }); this.emit('sh', 5);
  }
  tempTiles() { const o = []; for (const w of this.walls) for (const i of w.tiles) o.push(i); return o; }
  // 撒菱：地上留一片鐵蒺藜，踩到會受傷並緩速
  addCaltrops(x, y, r, dur, dmg) { return this.addZone({ kind: 'e_caltrop', team: 1, x, y, r, delay: 0.5, dur: dur + 0.5, tick: 0.5, dmg, slowP: 0.3 }); }
  // 蜘蛛網：預警後落下，範圍內的玩家被定住 root 秒（可以攻擊，不能移動）
  addWeb(x, y, r, delay, root, dmg) { return this.addZone({ kind: 'e_web', team: 1, x, y, r, delay, dur: delay + 0.25, tick: 9, dmg, once: true, root }); }
  // 龍捲風：會在場上慢慢移動、撞牆反彈的危險區，碰到的玩家持續受傷
  addTornado(x, y, a, speed, dur, dmg) {
    return this.addZone({ kind: 'e_tornado', team: 1, x, y, r: 70, delay: 0.9, dur: dur + 0.9, tick: 9, dmg, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, hitT: 0,
      upd: (W, z, dt) => {
        if (z.t < z.delay) return;
        const nx = z.x + z.vx * dt, ny = z.y + z.vy * dt;
        if (solidAt(W.L, nx + Math.sign(z.vx) * 40, z.y)) z.vx = -z.vx; else z.x = nx;
        if (solidAt(W.L, z.x, ny + Math.sign(z.vy) * 40)) z.vy = -z.vy; else z.y = ny;
        z.hitT -= dt;
        if (z.hitT <= 0) { z.hitT = 0.45; W.playersIn(z.x, z.y, z.r, (p) => W.damagePlayer(p, z.dmg)); }
      } });
  }
  startGust(a, warnT, dur, k = 1) { this.wind = { a, st: 1, t: warnT, dur, vx: Math.cos(a) * GUST_SPEED * k, vy: Math.sin(a) * GUST_SPEED * k }; }
  // 毒霧：delay 秒的預警後成形，停留 dur 秒，每 0.6 秒傷害一次範圍內的玩家
  addFog(x, y, r, delay, dur, dmg) { return this.addZone({ kind: 'e_fog', team: 1, x, y, r, delay, dur: delay + dur, tick: 0.6, dmg }); }
  // ───────── 區域效果 ─────────
  updateZones(dt) {
    for (const z of this.zones) {
      if (z.dead) continue;
      z.t += dt;
      if (z.follow) { if (z.follow.gone || z.follow.dead) { z.dead = true; continue; } z.x = z.follow.x; z.y = z.follow.y + (z.oy || 0); }
      if (z.upd) z.upd(this, z, dt);
      else if (z.t >= z.delay) {
        if (!z.started) { z.started = true; z.onStart && z.onStart(this, z); }
        z.tk -= dt;
        if (z.tk <= 0) { z.tk += z.tick; this.zoneTick(z); }
      }
      if (z.t >= z.dur && !z.dead) { z.dead = true; z.onEnd && z.onEnd(this, z); }
    }
  }
  zoneTick(z) {
    if (z.team === 1) {                       // 敵方：預警結束後傷害玩家
      if (z.once && z.fired) return;
      z.fired = true;
      if (z.len) { const ca = Math.cos(z.a), sa = Math.sin(z.a); for (const p of this.players) { const dx = p.x - z.x, dy = p.y - z.y, t = dx * ca + dy * sa; if (t >= 0 && t <= z.len && Math.abs(-dx * sa + dy * ca) <= z.w / 2 + 10) { this.damagePlayer(p, z.dmg); if (z.pHit) this.playerDebuff(p, z.pHit); } } }
      else { this.playersIn(z.x, z.y, z.r, (p) => { this.damagePlayer(p, z.dmg); if (z.pHit) this.playerDebuff(p, z.pHit); if (z.root && !(p.rootCd > 0) && !p.down) { p.rootT = z.root; p.rootCd = z.root + 2.5; this.emit('t', p.x | 0, (p.y - 60) | 0, '被黏住！', 3); } if (z.slowP) addBuff(p, 'caltrop', { t: 0.8, speed: -z.slowP }); }); if (z.once) this.emit('b', z.x | 0, z.y | 0, z.r | 0, 3); }
      return;
    }
    const p = z.owner;
    if (z.len) {
      this.lineHits(z.x, z.y, z.a, z.len, z.w, (e) => { this.strike(p, e, z.dmg, z.hitOpt); if (z.burst && this.rng.next() < 0.12) this.aoe(e.x, e.y, 46, z.dmg * 1.5, p, { fx: 1 }); });
      return;
    }
    if (z.dmg || z.pull || z.hitOpt) {
      this.hash.query(z.x, z.y, z.r, (e) => {
        if (z.pull && !e.def.boss && !e.def.structure) { const dx = z.x - e.x, dy = z.y - e.y, d = Math.hypot(dx, dy) || 1; const f = z.pull * z.tick; e.x += dx / d * Math.min(d, f); e.y += dy / d * Math.min(d, f); }
        if (z.dmg) this.strike(p, e, z.dmg, z.hitOpt);
        else this.damageEnemy(e, 0, null, false, z.hitOpt);
      });
    }
    if (z.heal || z.buff) this.playersIn(z.x, z.y, z.r, (q) => { if (z.heal) this.heal(q, z.heal * z.tick, p); if (z.buff) addBuff(q, z.kind, z.buff); });
    if (z.kind === 'dragonfire' && p && p.bf && p.bf.nf_lord) this.playersIn(z.x, z.y, z.r, (q) => this.heal(q, q.st.maxHp * p.bf.nf_lord * z.tick, p));      // 分支：燎原
  }

  // ───────── 召喚物 ─────────
  updateSummons(dt) {
    for (const s of this.summons) {
      if (s.dead) continue;
      s.t += dt;
      if (s.owner && s.owner.gone) { s.dead = true; continue; }
      if (s.life !== undefined && s.t >= s.life) { s.dead = true; this.emit('r', s.x | 0, s.y | 0, 30, 0); continue; }
      if (s.upd) s.upd(this, s, dt);
    }
  }

  // ───────── 場地機關 ─────────
  // 玩家靠近待命中的機關站一下就會啟動；效果結束後進入冷卻。傷害隨關卡強度縮放，全隊共用。
  updateDevices(dt) {
    const DEV = { barrel: { arm: 0.7, run: 1.0, cd: 26 }, turret: { arm: 0.7, run: 9, cd: 30 }, pylon: { arm: 0.7, run: 8, cd: 34 }, icebomb: { arm: 0.7, run: 1.0, cd: 26 }, brazier: { arm: 0.7, run: 10, cd: 30 }, water: { arm: 0.7, run: 1.0, cd: 26 }, totem: { arm: 0.7, run: 10, cd: 30 }, gas: { arm: 0.7, run: 1.0, cd: 26 }, drum: { arm: 0.7, run: 10, cd: 32 }, ballista: { arm: 0.7, run: 9, cd: 30 }, chime: { arm: 0.7, run: 10, cd: 30 }, boulder: { arm: 0.7, run: 0.6, cd: 24 }, smoke: { arm: 0.7, run: 0.8, cd: 26 }, ground: { arm: 0.7, run: 10, cd: 30 }, drumcharge: { arm: 0.7, run: 4, cd: 28 } };
    for (const d of this.devices) {
      const c = DEV[d.kind];
      if (d.st === 3) { d.t -= dt; if (d.t <= 0) { d.st = 0; d.t = 0; this.emit('r', d.x | 0, d.y | 0, 50, 1); } continue; }
      if (d.st === 0 || d.st === 1) {
        let near = false;
        if (this.L.zones[d.zone].state === 'active') for (const p of this.players) if (!p.down && !p.gone && dist2(p.x, p.y, d.x, d.y) < 74 * 74) { near = true; break; }
        if (!near) { d.st = 0; d.t = Math.max(0, d.t - dt * 2); continue; }
        d.st = 1; d.t += dt;
        if (d.t >= c.arm) { d.st = 2; d.t = c.run; d.tk = 0; this.emit('a', 'gate'); this.emit('t', d.x | 0, (d.y - 70) | 0, { barrel: '油罐引爆！', turret: '砲塔啟動！', pylon: '能量塔啟動！', icebomb: '冷凍彈引爆！', brazier: '火盆點燃！', water: '水塔潰堤！', totem: '圖騰啟動！', gas: '瓦斯罐引爆！', drum: '戰鼓擂響！', ballista: '弩砲啟動！', chime: '風鈴響起！', boulder: '落石滾下！', smoke: '煙幕彈！', ground: '接地完成！', drumcharge: '雷鼓轟鳴！' }[d.kind], 1); if (d.kind === 'barrel' || d.kind === 'icebomb' || d.kind === 'water' || d.kind === 'gas') this.addZone({ kind: 'e_slam', team: 2, x: d.x, y: d.y, r: 240, delay: 1.0, dur: 1.1, tick: 9 }); }
        continue;
      }
      d.t -= dt; d.tk -= dt;
      const pow = this.hpMul / this.teamMul * this.devPow * (1 + 0.25 * (this.n - 1));
      if (d.kind === 'ground' && d.tk <= 0) {                // 接地樁：範圍內隊友免疫麻痺，並把附近的電弧關掉
        d.tk = 0.5;
        this.playersIn(d.x, d.y, 320, (q) => { delete q.buffs.el_shock; addBuff(q, 'ground', { t: 1.0 }); });
        for (const z of this.zones) if (!z.dead && z.kind === 'e_arc' && (dist2(z.x, z.y, d.x, d.y) < 420 * 420 || dist2(z.x + Math.cos(z.a) * z.len, z.y + Math.sin(z.a) * z.len, d.x, d.y) < 420 * 420)) z.dead = true;
        this.emit('r', d.x | 0, d.y | 0, 320, 1);
      } else if (d.kind === 'drumcharge' && d.tk <= 0) {     // 蓄電太鼓：連鎖閃電，一隻跳一隻
        d.tk = 0.8;
        let px = d.x, py = d.y - 50;
        for (const e of this.randomEnemies(d.x, d.y, 460, 8)) { this.emit('l', px | 0, py | 0, e.x | 0, e.y | 0, 0); this.damageEnemy(e, e.def.boss ? 110 * pow : 70 * pow, null, false, { stun: 0.6 }); px = e.x; py = e.y; }
        this.emit('sh', 3);
      } else if (d.kind === 'chime' && d.tk <= 0) {                 // 風鈴塔：移動速度大幅提升，並且不受陣風影響
        d.tk = 0.5;
        this.playersIn(d.x, d.y, 340, (q) => addBuff(q, 'chime', { t: 1.0, speed: 0.35 }));
        this.emit('r', d.x | 0, d.y | 0, 340, 1);
      } else if (d.kind === 'boulder' && d.tk <= 0) {         // 落石機關：一排滾石朝最近的敵人方向滾過去，碾過路徑上的敵人
        d.tk = 99;
        const e = this.nearestEnemy(d.x, d.y, 900), a = e ? Math.atan2(e.y - d.y, e.x - d.x) : 0;
        for (let i = -1; i <= 1; i++) this.shoot(null, { kind: 'baseball', x: d.x - Math.sin(a) * i * 60, y: d.y + Math.cos(a) * i * 60, a, speed: 460, dmg: 150 * pow, life: 2.0, pierce: 99, r: 30, kb: 300 });
        this.emit('sh', 6);
      } else if (d.kind === 'ballista' && d.tk <= 0) {              // 弩砲：射速慢、每發很痛、會貫穿
        d.tk = 0.55;
        const e = this.nearestEnemy(d.x, d.y, 620);
        if (e) this.shoot(null, { kind: 'lance', x: d.x, y: d.y - 30, a: Math.atan2(e.y - e.r * 0.5 - d.y + 30, e.x - d.x), speed: 1000, dmg: 52 * pow, life: 0.8, pierce: 6, r: 12 });
      } else if (d.kind === 'drum' && d.tk <= 0) {           // 戰鼓：範圍內隊友攻擊與攻速提升
        d.tk = 0.6;
        this.playersIn(d.x, d.y, 340, (q) => addBuff(q, 'drum', { t: 1.1, dmg: 0.35, haste: 0.25 }));
        this.emit('r', d.x | 0, d.y | 0, 340, 1); if (((d.t * 10) | 0) % 12 === 0) this.emit('sh', 2);
      } else if (d.kind === 'turret' && d.tk <= 0) {
        d.tk = 0.13;
        const e = this.nearestEnemy(d.x, d.y, 540);
        if (e) this.shoot(null, { kind: 'gatling', x: d.x, y: d.y - 30, a: Math.atan2(e.y - e.r * 0.5 - d.y + 30, e.x - d.x) + this.rng.range(-0.05, 0.05), speed: 900, dmg: 11 * pow, life: 0.7, pierce: 1, r: 8 });
      } else if (d.kind === 'pylon' && d.tk <= 0) {
        d.tk = 0.7;
        this.playersIn(d.x, d.y, 300, (q) => addBuff(q, 'pylon', { t: 1.2, dmg: 0.3, haste: 0.2 }));
        for (const e of this.randomEnemies(d.x, d.y, 420, 5)) { this.emit('l', d.x | 0, (d.y - 60) | 0, e.x | 0, e.y | 0, 0); this.damageEnemy(e, e.def.boss ? 60 * pow : 45 * pow, null, false, { stun: 0.4 }); }
        this.emit('r', d.x | 0, d.y | 0, 300, 1);
      } else if (d.kind === 'totem' && d.tk <= 0) {            // 淨化圖騰：解毒、持續回血，並驅散附近的毒霧
        d.tk = 0.5;
        this.playersIn(d.x, d.y, 300, (q) => { q.burnT = 0; addBuff(q, 'totem', { t: 1.0, regen: q.st.maxHp * 0.035 }); });
        for (const z of this.zones) if (!z.dead && z.kind === 'e_fog' && dist2(z.x, z.y, d.x, d.y) < 360 * 360) z.dead = true;
        this.emit('r', d.x | 0, d.y | 0, 300, 1);
      } else if (d.kind === 'brazier' && d.tk <= 0) {          // 火盆：取暖（解除緩速、回血、增傷），並灼燒靠近的敵人
        d.tk = 0.5;
        this.playersIn(d.x, d.y, 280, (q) => { delete q.buffs.el_slow; addBuff(q, 'brazier', { t: 1.0, dmg: 0.2, regen: q.st.maxHp * 0.02 }); });
        this.hash.query(d.x, d.y, 220, (e) => this.damageEnemy(e, e.def.boss ? 40 * pow : 16 * pow, null, false, { dot: 10 * pow, dotDur: 3, quiet: true }));
        this.emit('r', d.x | 0, d.y | 0, 280, 1);
      }
      if (d.t <= 0) {
        if (d.kind === 'smoke') {                               // 煙幕彈：大範圍的敵人失去目標、原地發愣幾秒，並承受更多傷害
          this.hash.query(d.x, d.y, 300, (e) => this.damageEnemy(e, e.def.boss ? 200 * pow : 30 * pow, null, false, { stun: 3.5, mark: 4, quiet: true }));
          this.emit('b', d.x | 0, d.y | 0, 300, 1); this.emit('r', d.x | 0, d.y | 0, 300, 6);
        }
        if (d.kind === 'water') {                               // 水塔：大水沖擊並緩速敵人，澆熄隊友身上的火並回血
          this.hash.query(d.x, d.y, 280, (e) => this.damageEnemy(e, e.def.boss ? 650 * pow : 95 * pow, null, false, { kb: 380, sx: d.x, sy: d.y, stun: 1.2, slow: 0.5, slowDur: 7 }));
          this.playersIn(d.x, d.y, 300, (q) => { q.burnT = 0; this.heal(q, q.st.maxHp * 0.15, null); });
          this.emit('b', d.x | 0, d.y | 0, 280, 1); this.emit('sh', 8);
        }
        if (d.kind === 'icebomb') {                             // 冷凍彈：大範圍傷害並凍結
          this.hash.query(d.x, d.y, 270, (e) => this.damageEnemy(e, e.def.boss ? 700 * pow : 100 * pow, null, false, { stun: 3, slow: 0.5, slowDur: 6 }));
          this.emit('b', d.x | 0, d.y | 0, 270, 1); this.emit('sh', 9);
        }
        if (d.kind === 'barrel' || d.kind === 'gas') {
          this.hash.query(d.x, d.y, 240, (e) => this.damageEnemy(e, e.def.boss ? 900 * pow : 130 * pow, null, false, { kb: 420, sx: d.x, sy: d.y, stun: 0.8, dot: 14 * pow, dotDur: 4 }));
          this.emit('b', d.x | 0, d.y | 0, 240, 1); this.emit('sh', 10);
          this.addZone({ kind: 'fire', x: d.x, y: d.y, r: 150, dur: 5, tick: 0.5, dmg: 14 * pow, owner: null });
        }
        d.st = 3; d.t = c.cd * this.devCd;
      }
    }
  }

  // ───────── 掉落物 ─────────
  updatePickups(dt) {
    for (const g of this.pickups.values()) {
      if (g.to) {
        const p = g.to;
        if (p.gone) { g.to = null; continue; }
        g.sp = Math.min(900, g.sp + 1600 * dt);
        const dx = p.x - g.x, dy = p.y - 14 - g.y, d = Math.hypot(dx, dy) || 1;
        if (d < 20 || d < g.sp * dt) { this.collect(g, p); continue; }
        g.x += dx / d * g.sp * dt; g.y += dy / d * g.sp * dt;
        continue;
      }
      for (const p of this.players) {
        if (p.down || p.gone) continue;
        const r = (g.type === 'g' || g.type === 'c') ? p.st.magnet : 34;
        if (dist2(g.x, g.y, p.x, p.y) < r * r) { this.attract(g, p); break; }
      }
    }
  }
  collect(g, p) {
    this.pickups.delete(g.id);
    switch (g.type) {
      case 'g': this.giveXp(g.v * p.st.xp); break;
      case 'c': this.coins += g.v * (p.st.coinMul || 1); this.emit('a', 'coin');
        if (p.bf && p.bf.lk_rich) { p.richN = Math.min(5, (p.buffs.rich ? p.richN || 0 : 0) + 1); addBuff(p, 'rich', { t: 4, dmg: p.bf.lk_rich * p.richN }); }      // 分支：財源滾滾
        break;
      case 'h': this.heal(p, (g.v + p.st.maxHp * 0.12) * (1 + (p.bonus.pick || 0)), null); this.emit('a', 'heal'); break;
      case 'k': this.heal(p, g.v, g.src || null); addBuff(p, 'food', { t: 7, haste: g.buff || 0.15, dmg: g.bdmg || 0 }); this.emit('a', 'heal'); break;
      case 'm': for (const o of this.pickups.values()) if (o.type === 'g' || o.type === 'c') this.attract(o, p); this.emit('t', p.x | 0, (p.y - 60) | 0, '磁力吸收！', 1); break;
      case 'x': this.coins += 8; this.startPicks('chest'); break;
    }
  }
  giveXp(v) {
    this.xp += v;
    while (this.xp >= this.xpNeed) { this.xp -= this.xpNeed; this.level++; this.xpNeed = this.needFor(this.level); this.lvQueue++; }
  }

  // ───────── 升級三選一 ─────────
  startPicks(reason) {
    if (this.state !== 'play') { if (reason === 'chest') this.lvQueue++; return; }
    this.state = 'levelup'; this.pickReason = reason; this.picks = {}; this.pickT = 25;
    for (const p of this.players) { if (p.gone) continue; this.picks[p.id] = { opts: rollOptions(this, p, p.bonus.pick4 ? 4 : 3), done: false, rerolls: p.rerolls }; }
    this.pickSeq = (this.pickSeq || 0) + 1;
    this.emit('a', reason === 'chest' ? 'chest' : 'levelup');
  }
  choose(pid, i) {
    const pk = this.picks && this.picks[pid];
    if (!pk || pk.done) return;
    const p = this.player(pid);
    const opt = pk.opts[i < 0 || i >= pk.opts.length ? Math.floor(this.rng.next() * pk.opts.length) : i];
    applyOption(this, p, opt);
    pk.done = true; pk.picked = opt; this.pickLog.push([pid, opt]);
    if (Object.values(this.picks).every((x) => x.done)) { this.state = 'play'; this.picks = null; }
  }
  reroll(pid) {
    const pk = this.picks && this.picks[pid], p = this.player(pid);
    if (!pk || pk.done || p.rerolls <= 0) return;
    p.rerolls--; pk.rerolls = p.rerolls; pk.opts = rollOptions(this, p, p.bonus.pick4 ? 4 : 3); pk.seq = (pk.seq || 0) + 1;
  }
  removePlayer(pid) {
    const p = this.player(pid);
    if (!p) return;
    p.gone = true; p.down = true;
    if (this.picks && this.picks[pid]) { delete this.picks[pid]; if (Object.values(this.picks).every((x) => x.done)) { this.state = 'play'; this.picks = null; } }
  }
}

export { ENEMIES, TAU, TILE, angDiff, moveBody, recalc };
