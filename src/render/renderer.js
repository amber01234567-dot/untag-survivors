// 主繪製：鏡頭 → 地面層 → 地面效果 → 依 Y 排序的角色與敵人 → 子彈 / 特效 → 遮蔽層 → 光照 → 文字。
import { perf } from '../core/perf.js';
import { SKIN_IDS } from '../data/skins.js';
import { CHARM, CHARM_IDS } from '../data/charms.js';
import { VENT_PERIOD, VENT_WARN, SPIKE_PERIOD, SPIKE_WARN, SPIKE_UP, SPIKE_SIZE } from '../sim/const.js';
import { EL_IDS } from '../data/gear.js';
import { PROJ_KINDS, ZONE_KINDS, SUMMON_KINDS, BUFF_BITS, VIEW_H } from '../sim/const.js';
import { ENEMY_LIST } from '../data/enemies.js';
const GATE_FORMS = ['r1judge', 'r2keeper', 'r3dragon', 'r4purifier', 'r5chair', 'r6weather', 'r7mother', 'r8hub', 'r9whale'].map((id) => ENEMY_LIST.findIndex((d) => d.id === id));      // 守門者換裝：第幾位首領的樣子
const TAG_COL = ['#5aa0ff', '#ff963c', '#b478ff'], TAG_TXT = ['緩慢', '脆弱', '沉默'];
import { TAU, clamp } from '../core/util.js';
import { zoneAt } from '../sim/levelgen.js';
import { MapRenderer } from './map.js';
import { enemySprite, setEnemyTheme } from './enemySprites.js';
import { drawChar, rune, charHeight } from './chibi.js';
import { Fx } from './fx.js';
import { FXS, tinted } from './fxsprites.js';
import { FX_PSPR, FX_PROJ, FX_GROUND, FX_BEAM, FX_OVER } from '../fx/index.js';

// 子彈貼圖：[素材, 寬度, 旋轉方式, 染色]
const PSPR = {
  bullet: ['bullet', 18, 'aim', '#ffe69a'], gatling: ['bullet', 18, 'aim', '#ffe69a'], revolver: ['bullet', 30, 'aim', '#fff1c4'], pistol: ['bullet', 15, 'aim', '#bff4ff'], dronebolt: ['bullet', 14, 'aim', '#2de2e6'],
  iceshard: ['sub_iceshard', 46, 'aim'],
  lampfire: ['yx_flame', 44, 'aim'], iaiwave: ['ll_iaiwave', 230, 'aim'], firewave: ['gm_firewave', 104, 'aim'],
  knife: ['knife', 24, 'aim'], cleaver: ['cleaver', 24, 'spin'], blade: ['blade', 24, 'spin'], rune: ['rune', 17, ''], syringe: ['syringe', 28, 'aim'], skewer: ['skewer', 36, 'aim'], bead: ['bead', 15, ''],
  starwave: ['evo_starwave', 150, 'aim'], kamikaze: ['drone', 26, 'aim'], meatslice: ['evo_meatslice', 26, 'spin'], moneybag: ['evo_moneybag', 30, 'spin'], tracer: ['evo_tracer', 78, 'aim'], lance: ['evo_lance', 120, 'aim'], glaive: ['evo_glaive', 70, 'spin'], nuke: ['evo_nuke', 92, 'aim'], wheel: ['evo_wheel', 118, 'spin'],
  baseball: ['ball', 15, 'spin'], missile: ['missile', 26, 'aim'], molotov: ['molotov', 17, 'spin'], grenade: ['grenade', 15, 'spin'],
  note: ['pk_c', 13, 'spin'], kart: ['kart', 46, 'aim'], wave: ['swordqi', 78, 'aim'], fireball: ['orb', 20, 'spin', '#ff8a2f'],
  e_can: ['orb', 17, '', '#ff5a5a'], e_spore: ['orb', 16, '', '#9dff3c'], e_orb: ['orb', 17, '', '#ff2d86'], e_trash: ['orb', 19, '', '#b08a4a'], e_chain: ['orb', 17, '', '#c9ced8'], e_ice: ['orb', 16, '', '#9fe8ff'], e_fire: ['orb', 17, '', '#ff8a3c'], e_gold: ['orb', 16, '', '#ffd23c'], coindart: ['coindart', 24, 'spin'], e_wind: ['orb', 16, '', '#8ff0d8'], e_rock: ['orb', 17, '', '#c79a5a'], e_spark: ['orb', 16, '', '#ffe65a'],
};
Object.assign(PSPR, FX_PSPR);
export const SLOT_COLORS = ['#2de2e6', '#ffc53d', '#ff5a8a', '#8dff6b'];
const FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", "WenQuanYi Zen Hei", sans-serif';
const DEV_COL = { barrel: "#ff8a3d", turret: "#ffd24d", pylon: "#3df2d2", icebomb: "#7fd8ff", brazier: "#ff9a3d", water: "#5ab8ff", totem: "#7dffd8", gas: "#b6e04a", drum: "#ff6a4a", ballista: "#ffd24d", chime: "#8ff0d8", boulder: "#c9b08a", smoke: "#b8b8c8", ground: "#7dffb0", drumcharge: "#ffe65a" }, DEV_NAME = { barrel: "油罐（靠近引爆）", turret: "砲塔（靠近啟動）", pylon: "能量塔（靠近啟動）", icebomb: "冷凍彈（靠近引爆）", brazier: "火盆（靠近點燃）", water: "水塔（靠近打破）", totem: "淨化圖騰（靠近啟動）", gas: "瓦斯罐（靠近引爆）", drum: "戰鼓（靠近敲響）", ballista: "弩砲（靠近啟動）", chime: "風鈴塔（靠近啟動）", boulder: "落石機關（靠近啟動）", smoke: "煙幕彈（靠近引爆）", ground: "接地樁（靠近啟動）", drumcharge: "蓄電太鼓（靠近敲響）" };

export class Renderer {
  constructor(canvas, L, myId, roster) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.L = L; this.myId = myId;
    this.roster = new Map(roster.map((p, i) => [p.id, Object.assign({ slot: i }, p)]));
    this.map = new MapRenderer(L); this.fx = new Fx(); setEnemyTheme(L.theme);
    this.cam = { x: L.spawn.x - 640, y: L.spawn.y - 360 }; this.anim = new Map(); this.lobs = new Map();
    this.lc = document.createElement('canvas'); this.lg = this.lc.getContext('2d');
    this.t = 0; this.gates = L.links.map((l) => l.open);
    this.resize();
  }
  resize() {
    const dpr = perf.dpr(), w = this.cv.clientWidth || innerWidth, h = this.cv.clientHeight || innerHeight;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    let sc = this.cv.height / VIEW_H;
    if (this.cv.width / sc > 1440) sc = this.cv.width / 1440;
    if (this.cv.width / sc < 700) sc = this.cv.width / 700;        // 直向手機：拉遠一點
    this.sc = sc; this.vw = this.cv.width / sc; this.vh = this.cv.height / sc;
    this.lc.width = Math.ceil(this.cv.width / 3); this.lc.height = Math.ceil(this.cv.height / 3);
  }

  draw(f, dt) {
    this.fz = f.zones;
    const g = this.g, fx = this.fx, L = this.L;
    this.t += dt;
    const t = this.t, me = f.me || f.players[0];
    fx.update(dt);
    L.links.forEach((l, i) => { if (l.open && !this.gates[i]) { this.gates[i] = true; fx.gateOpen(l.x, l.y, this.map.th.gate); } });
    // 鏡頭
    if (me) {
      const tx = me.x - this.vw / 2, ty = me.y - 20 - this.vh / 2, k = Math.min(1, dt * 9);
      this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * k;
    }
    const cam = { x: this.cam.x + (Math.random() - 0.5) * fx.shake, y: this.cam.y + (Math.random() - 0.5) * fx.shake };
    const vw = this.vw, vh = this.vh, sc = this.sc;
    this.camNow = cam;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = this.map.th.void; g.fillRect(0, 0, this.cv.width, this.cv.height);
    g.setTransform(sc, 0, 0, sc, Math.round(-cam.x * sc), Math.round(-cam.y * sc));
    const vis = (x, y, m = 80) => x > cam.x - m && x < cam.x + vw + m && y > cam.y - m && y < cam.y + vh + m;

    this.map.drawGround(g, cam, vw, vh, sc);
    this.map.drawDeco(g, cam, vw, vh, t);
    for (const z of f.zones) if (vis(z.x, z.y, z.r + (z.len || 0) + 60)) this.zoneGround(g, z, t);
    this.hudL = f.hud && f.hud.L; const tg = this.hudL && this.hudL.tg;
    if (tg && vis(tg[0], tg[1], 260)) this.goalMark(g, tg, t);
    for (const p of f.pickups.values()) if (vis(p.x, p.y, 30)) this.pickup(g, p, t);

    // 依 Y 排序
    const list = [];
    for (const e of f.enemies) if (vis(e.x, e.y, 120)) list.push(e);
    for (const p of f.players) if (!(p.fl & 32)) { p._p = 1; list.push(p); }
    for (const s of f.summons) { const k = SUMMON_KINDS[s.k]; if (k !== 'wisp' && k !== 'drone') { s._s = 1; list.push(s); } }
    if (f.hud && f.hud.L && f.hud.L.tw) for (const i of f.hud.L.tw) this.rockWall(g, (i % L.W) * 32, Math.floor(i / L.W) * 32);
    if (L.spikes && L.spikes.length) for (const s of L.spikes) if (vis(s.x, s.y, 80)) this.spike(g, s, f.time, L.zones[s.zone].state === 'active');
    if (L.vents && L.vents.length) for (const v of L.vents) if (vis(v.x, v.y, 120)) this.vent(g, v, f.time, L.zones[v.zone].state === 'active');
    if (L.rods && L.rods.length) for (const r of L.rods) if (vis(r.x, r.y, 120)) list.push({ _rod: r, y: r.y + 10 });
    if (f.devs) for (const d of L.devices) if (vis(d.x, d.y, 160)) { this.deviceGround(g, d, f.devs[d.idx] || [0, 0], t); list.push({ _d: d, y: d.y + 10 }); }
    list.sort((a, b) => a.y - b.y);
    for (const o of list) { if (o._rod) this.rod(g, o._rod, t); else if (o._d) this.device(g, o._d, f.devs[o._d.idx] || [0, 0], t); else if (o._p) this.player(g, o, t, dt); else if (o._s) this.summon(g, o, t); else this.enemy(g, o, t); }
    for (const s of f.summons) { const k = SUMMON_KINDS[s.k]; if (k === 'wisp' || k === 'drone') this.summon(g, s, t); }

    // 子彈與光束
    const seen = this.lobs; for (const v of seen.values()) v.live = false;
    for (const p of f.projs) if (vis(p.x, p.y, 60)) this.proj(g, p, t);
    for (const [k, v] of seen) if (!v.live) seen.delete(k);
    for (const z of f.zones) if (z.len) this.beam(g, z, t);
    for (const z of f.zones) {                  // 畫在角色之上的大型效果
      const zk = ZONE_KINDS[z.k];
      if (zk === 'cashnado' && FXS.evo_cashnado) {                    // 鈔票龍捲風：左右搖擺的漏斗
        const im = FXS.evo_cashnado, hgt = Math.max(70, z.r * 1.1), w = hgt * im.width / im.height, fade = Math.min(1, z.p * 8, (1 - z.p) * 6), sway = Math.sin(t * 7 + z.id) * 0.1;
        g.save(); g.translate(z.x, z.y + 10); g.rotate(sway); g.scale(Math.sin(t * 13) > 0 ? 1 : -1, 1); g.globalAlpha = fade * 0.95; g.drawImage(im, -w / 2, -hgt, w, hgt); g.restore(); g.globalAlpha = 1;
      } else if (zk === 'dragonpass' && FXS.dragon) {                 // 真龍吐息：橫越畫面的巨龍
        const im = FXS.dragon, w = 400, hgt = w * im.height / im.width, fade = Math.min(1, z.p * 10, (1 - z.p) * 8);
        g.save(); g.translate(z.x, z.y - 40); if (Math.cos(z.a) < 0) g.scale(-1, 1); g.rotate(Math.sin(t * 5) * 0.06); g.globalAlpha = fade; g.shadowColor = '#ff8a2f'; g.shadowBlur = 30; g.drawImage(im, -w * 0.7, -hgt / 2, w, hgt); g.restore(); g.globalAlpha = 1; g.shadowBlur = 0;
      }
    }
    for (const z of f.zones) this.zoneOver(g, z, t);      // 鍋妹、夜梟：畫在角色之上的部分
    for (const z of f.zones) if (ZONE_KINDS[z.k] === 'mushroom' && FXS.evo_mushroom) {      // 蕈狀雲：畫在角色之上，往上升並淡出
      const im = FXS.evo_mushroom, big = z.aux === 1, hgt = (big ? 380 : 150) * (0.55 + 0.45 * Math.min(1, z.p * 3)), w = hgt * im.width / im.height;
      g.globalAlpha = Math.min(1, (1 - z.p) * 2.2); g.drawImage(im, z.x - w / 2, z.y - hgt + 18, w, hgt); g.globalAlpha = 1;
    }
    fx.draw(g);
    fx.drawSprites(g);
    this.map.drawOver(g, cam, vw, vh, t);

    // 光照
    this.lighting(f, cam, t);
    g.setTransform(sc, 0, 0, sc, Math.round(-cam.x * sc), Math.round(-cam.y * sc));
    for (const e of f.enemies) if (vis(e.x, e.y)) this.enemyOverlay(g, e, t);
    for (const p of f.players) if (!(p.fl & 32)) this.playerLabel(g, p, t);
    if (this.bubbles && this.bubbles.size) for (const p of f.players) if (!(p.fl & 32)) this.bubble(g, p);
    if (f.hud && f.hud.L && f.hud.L.w) this.gust(g, f.hud.L.w, t);
    if (f.hud && f.hud.L && f.hud.L.tut && f.hud.L.tg) {      // 新手教學：要走過去的標記
      const [mx, my] = f.hud.L.tg, r = 70 + Math.sin(t * 4) * 8;
      g.lineWidth = 4; g.strokeStyle = 'rgba(61,242,210,.9)'; g.setLineDash([14, 10]); g.lineDashOffset = -t * 40; g.beginPath(); g.ellipse(mx, my, r, r * 0.6, 0, 0, TAU); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(61,242,210,.18)'; g.beginPath(); g.ellipse(mx, my, r * 0.8, r * 0.48, 0, 0, TAU); g.fill();
      g.font = `900 18px ${FONT}`; g.textAlign = 'center'; g.fillStyle = '#3df2d2'; g.strokeStyle = 'rgba(5,6,10,.9)'; g.lineWidth = 4; g.strokeText('走到這裡', mx, my - r * 0.6 - 14 + Math.sin(t * 5) * 4); g.fillText('走到這裡', mx, my - r * 0.6 - 14 + Math.sin(t * 5) * 4);
    }
    if (fx.tint) { const k = fx.tint.life / fx.tint.max, a = Math.min(1, k * 5, (1 - k) * 8) * 0.5; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = `rgba(20,0,40,${a})`; g.fillRect(0, 0, this.cv.width, this.cv.height); g.fillStyle = `rgba(255,30,60,${a * 0.18})`; g.fillRect(0, 0, this.cv.width, this.cv.height); g.setTransform(sc, 0, 0, sc, Math.round(-cam.x * sc), Math.round(-cam.y * sc)); }
    fx.drawTexts(g);
    for (const c of fx.casts) { const p = f.players.find((x) => x.id === c.id); if (!p) continue; const k = c.life / c.max; g.globalAlpha = Math.min(1, k * 3); g.font = `900 ${c.ult ? 17 : 13}px ${FONT}`; g.textAlign = 'center'; g.strokeStyle = 'rgba(5,6,10,.9)'; g.lineWidth = 4; g.strokeText(c.name, p.x, p.y - 96 - (1 - k) * 16); g.fillStyle = c.ult ? '#ffd23c' : '#9fe8ff'; g.fillText(c.name, p.x, p.y - 96 - (1 - k) * 16); g.globalAlpha = 1; }

    // 畫面座標：指引箭頭、橫幅
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (me) this.arrow(g, me, cam, t);
    this.banner(g);
  }

  // ───────── 角色 ─────────
  player(g, p, t, dt) {
    let a = this.anim.get(p.id);
    if (!a) { a = { atkN: p.atkN, atkT: 9, castN: p.castN, castT: 9 }; this.anim.set(p.id, a); }
    if (a.atkN !== p.atkN) { a.atkN = p.atkN; a.atkT = 0; }
    if (a.castN !== p.castN) { a.castN = p.castN; a.castT = 0; }
    a.atkT += dt; a.castT += dt;
    const info = this.roster.get(p.id) || { charId: 'tingge', slot: 0 }, col = SLOT_COLORS[info.slot % 4];
    const down = p.fl & 1, flip = p.face < 0;
    let aim = flip ? Math.PI - p.atkA : p.atkA;
    if (a.atkT > 0.5) aim = flip ? Math.PI - p.aim : p.aim;
    aim = Math.atan2(Math.sin(aim), Math.cos(aim));
    const dur = info.charId === 'tingge' ? 0.16 : info.charId === 'fengcun' ? 0.2 : info.charId === 'dongshi' ? 0.28 : info.charId === 'laoliu' ? 0.34 : info.charId === 'qiqiu' ? 0.3 : 0.24;
    // 影子與腳下光圈
    g.fillStyle = 'rgba(0,0,0,.38)'; g.beginPath(); g.ellipse(p.x, p.y, 15 - p.jz * 0.05, 6 - p.jz * 0.02, 0, 0, TAU); g.fill();
    g.strokeStyle = col; g.lineWidth = 2; g.globalAlpha = down ? 0.35 : 0.75; g.beginPath(); g.ellipse(p.x, p.y, 19, 8, 0, 0, TAU); g.stroke(); g.globalAlpha = 1;
    if (p.buffs & BUFF_BITS.ult) { g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(p.x, p.y - 20, 4, p.x, p.y - 20, 60); gr.addColorStop(0, 'rgba(255,210,60,.38)'); gr.addColorStop(1, 'rgba(255,210,60,0)'); g.fillStyle = gr; g.fillRect(p.x - 60, p.y - 80, 120, 120); g.globalCompositeOperation = 'source-over'; }
    g.save(); g.translate(p.x, p.y - p.jz); g.scale(1.15, 1.15);
    if (p.buffs & BUFF_BITS.stealth) g.globalAlpha = 0.4;
    else if ((p.buffs & BUFF_BITS.invuln) && !down && Math.sin(t * 30) > 0.3) g.globalAlpha = 0.6;
    if (p.fl & 4) g.translate((Math.random() - 0.5) * 3, 0);
    if (p.gd === 6) g.filter = 'sepia(1) saturate(4) hue-rotate(-12deg) brightness(1.1) contrast(1.15)';      // 鍍金疊滿：整個人變成金像
    drawChar(g, info.charId, { t: t + p.id * 1.7, moving: !!(p.fl & 2) && !down, atk: a.atkT < dur ? a.atkT / dur : 0, aim, down: !!down, flip, skin: p.skin, set: p.cos ? SKIN_IDS[p.cos - 1] : p.set ? EL_IDS[p.set - 1] : '' });
    g.filter = 'none'; g.restore();
    if (p.gd && !down) this.gildFx(g, p, t);
    if (p.wn && !down) this.windFx(g, p, t);
    if (p.cr && !down) this.crackFx(g, p, t);
    if (p.zp && !down) this.zapFx(g, p, t);
    if (p.as >= 0 && !down) this.assetFx(g, p, t);
    if (p.ch && !down) this.charm(g, p, t);
    if (p.sx && !down) this.statusFx(g, p.x, p.y - p.jz, 17, 62, (p.sx & 1 ? 64 : 0) | (p.sx & 2 ? 1 : 0) | (p.sx & 4 ? 2 : 0) | (p.sx & 8 ? 8 : 0), t, p.id + 500);
    if (p.shield > 0) { g.strokeStyle = 'rgba(160,220,255,.7)'; g.lineWidth = 2; g.beginPath(); g.ellipse(p.x, p.y - 26 - p.jz, 24, 34, 0, 0, TAU); g.stroke(); g.fillStyle = 'rgba(160,220,255,.08)'; g.fill(); }
    if (p.buffs & (BUFF_BITS.dmg | BUFF_BITS.haste)) { const c = p.buffs & BUFF_BITS.dmg ? '#ff7a5a' : '#ffe06b'; g.fillStyle = c; for (let i = 0; i < 3; i++) { const yy = ((t * 50 + i * 21 + p.id * 9) % 60); g.globalAlpha = 1 - yy / 60; g.fillRect(p.x - 16 + i * 14, p.y - 6 - yy, 2, 7); } g.globalAlpha = 1; }
  }
  // 鍍金（區域五）：腳下一圈金粉，層數越多越亮、身邊閃的金片越多；變成金像時閃一圈金光
  gildFx(g, p, t) {
    const n = p.gd === 6 ? 5 : p.gd, y = p.y - (p.jz || 0);
    g.save(); g.globalCompositeOperation = 'lighter';
    g.fillStyle = `rgba(255,205,70,${0.08 + 0.05 * n})`; g.beginPath(); g.ellipse(p.x, p.y, 22, 9, 0, 0, TAU); g.fill();
    for (let i = 0; i < n * 2; i++) {
      const k = ((t * 0.9 + i * 0.37 + p.id * 0.13) % 1), a = i * 2.4 + p.id, r = 14 + (i % 3) * 5;
      const x = p.x + Math.cos(a + t) * r, yy = y - 6 - k * 58, s = 2.5 + (i % 2) * 1.5;
      g.globalAlpha = Math.sin(k * Math.PI) * 0.9; g.fillStyle = i % 3 ? '#ffd84a' : '#fff6c8';
      g.beginPath(); g.moveTo(x, yy - s); g.lineTo(x + s * 0.6, yy); g.lineTo(x, yy + s); g.lineTo(x - s * 0.6, yy); g.closePath(); g.fill();
    }
    if (p.gd === 6) { g.globalAlpha = 0.35 + 0.25 * Math.sin(t * 20); g.strokeStyle = '#ffe58a'; g.lineWidth = 3; g.beginPath(); g.ellipse(p.x, y - 28, 26, 38, 0, 0, TAU); g.stroke(); }
    g.restore();
  }
  // 董事長：腳邊的金幣疊數（資產），資產滿時金幣發光
  assetFx(g, p, t) {
    const n = p.as, x = p.x + 24, y = p.y + 2;
    g.save();
    if (n > 0) { g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,205,70,${Math.min(0.35, 0.05 + n * 0.008)})`; g.beginPath(); g.ellipse(p.x, p.y, 24, 9, 0, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over'; }
    const k = Math.min(5, Math.ceil(n / 8));
    for (let i = 0; i < k; i++) { g.fillStyle = '#7a4a00'; g.beginPath(); g.ellipse(x, y - i * 3 + 1, 8, 3.5, 0, 0, TAU); g.fill(); g.fillStyle = i === k - 1 ? '#ffe27a' : '#f2b82e'; g.beginPath(); g.ellipse(x, y - i * 3, 8, 3.5, 0, 0, TAU); g.fill(); }
    if (n > 0) { g.font = 'bold 12px sans-serif'; g.textAlign = 'left'; g.lineWidth = 3; g.strokeStyle = 'rgba(40,20,0,.85)'; g.strokeText(String(n), x + 10, y + 4 - k * 1.5); g.fillStyle = '#ffe27a'; g.fillText(String(n), x + 10, y + 4 - k * 1.5); }
    g.restore();
  }
  // 風蝕（區域六）：身邊繞著幾道青白色的風（層數越多越多道、越快），頭上一排小格子顯示層數
  windFx(g, p, t) {
    const n = p.wn, y = p.y - (p.jz || 0) - 26;
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a0 = t * (3 + n * 0.6) + i * TAU / n + p.id, ry = 0.42 + (i % 2) * 0.12;
      g.strokeStyle = `rgba(${i % 2 ? '207,247,255' : '95,212,255'},${0.45 + 0.08 * n})`; g.lineWidth = 2.5;
      g.beginPath(); g.ellipse(p.x, y + (i - n / 2) * 7, 25 + i * 2, (25 + i * 2) * ry, 0, a0, a0 + 1.5); g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 5; i++) { g.fillStyle = i < n ? '#7fe8ff' : 'rgba(20,30,40,.55)'; g.fillRect(p.x - 17 + i * 7, y - 50, 5, 4); }
    g.restore();
  }
  // 碎甲（區域七）：身邊浮著幾片裂開的琥珀色岩片（層數越多越多片），腳下有裂痕，頭上一排小格子顯示層數
  crackFx(g, p, t) {
    const n = p.cr, y = p.y - (p.jz || 0) - 26;
    g.save();
    g.strokeStyle = `rgba(255,170,60,${0.35 + 0.08 * n})`; g.lineWidth = 2; g.lineCap = 'round';
    for (let i = 0; i < n + 1; i++) { const a = i * TAU / (n + 1) + p.id; g.beginPath(); g.moveTo(p.x + Math.cos(a) * 8, p.y + Math.sin(a) * 4); g.lineTo(p.x + Math.cos(a + 0.3) * 20, p.y + Math.sin(a + 0.3) * 9); g.lineTo(p.x + Math.cos(a - 0.1) * 30, p.y + Math.sin(a - 0.1) * 13); g.stroke(); }
    for (let i = 0; i < n; i++) {
      const a = t * 1.6 + i * TAU / n + p.id, x = p.x + Math.cos(a) * 26, yy = y + Math.sin(a) * 10 - 4 * Math.sin(t * 3 + i);
      g.fillStyle = '#6b4a2b'; g.strokeStyle = '#ffb347'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x - 5, yy - 3); g.lineTo(x + 1, yy - 6); g.lineTo(x + 6, yy - 1); g.lineTo(x + 2, yy + 5); g.lineTo(x - 4, yy + 3); g.closePath(); g.fill(); g.stroke();
    }
    for (let i = 0; i < 5; i++) { g.fillStyle = i < n ? '#ffb347' : 'rgba(30,20,10,.55)'; g.fillRect(p.x - 17 + i * 7, y - (p.wn ? 56 : 50), 5, 4); }
    g.restore();
  }
  // 感電（區域八）：身上跳著紫黃色的小電弧（層數越多越多條），頭上一排小格子顯示層數；放電麻痺時全身一圈亮黃電光
  zapFx(g, p, t) {
    const para = p.zp >= 6, n = para ? 5 : p.zp, y = p.y - (p.jz || 0) - 26, f = Math.floor(t * 14);
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = 0; i < n + (para ? 3 : 0); i++) {
      const a = (f * 0.7 + i * 2.39 + p.id) % TAU, r0 = 10, r1 = 26 + (i % 2) * 6;
      g.strokeStyle = i % 2 ? '#ffe14d' : '#c58bff'; g.lineWidth = para ? 2.6 : 1.8; g.globalAlpha = 0.85;
      g.beginPath(); g.moveTo(p.x + Math.cos(a) * r0, y + 10 + Math.sin(a) * r0);
      for (let k = 1; k <= 3; k++) { const rr = r0 + (r1 - r0) * k / 3, j = ((f + i * 3 + k) % 3 - 1) * 0.35; g.lineTo(p.x + Math.cos(a + j) * rr, y + 10 + Math.sin(a + j) * rr * 0.8); }
      g.stroke();
    }
    if (para) { g.globalAlpha = 0.35 + 0.25 * Math.sin(t * 40); g.fillStyle = '#ffe14d'; g.beginPath(); g.ellipse(p.x, y + 8, 26, 34, 0, 0, TAU); g.fill(); }
    g.globalAlpha = 1;
    const yy = y - (p.wn ? 56 : 50) - (p.cr ? 6 : 0);
    for (let i = 0; i < 5; i++) { g.fillStyle = i < n ? (para ? '#ffffff' : '#ffe14d') : 'rgba(30,20,45,.55)'; g.fillRect(p.x - 17 + i * 7, yy, 5, 4); }
    g.restore();
  }
  // 御守（夥伴）：飄在角色肩膀後方，輕輕上下晃；吊繩會跟著擺
  charm(g, p, t) {
    const id = CHARM_IDS[p.ch - 1], c = CHARM[id]; if (!c) return;
    const side = p.face < 0 ? 1 : -1, bob = Math.sin(t * 2.6 + p.id * 1.7) * 4, sw = Math.sin(t * 2.1 + p.id) * 0.14;
    const x = p.x + side * 30, y = p.y - (p.jz || 0) - 62 + bob, im = FXS['charm_' + id];
    g.save(); g.translate(x, y); g.rotate(sw);
    g.globalAlpha = 0.28; g.fillStyle = c.color; g.beginPath(); g.arc(0, 4, 17, 0, TAU); g.fill(); g.globalAlpha = 1;
    if (im) { const h = 38, w = h * im.width / im.height; g.drawImage(im, -w / 2, -h / 2, w, h); }
    else { g.fillStyle = c.color; g.strokeStyle = '#12151c'; g.lineWidth = 2; g.beginPath(); g.roundRect(-9, -10, 18, 24, 4); g.fill(); g.stroke(); g.strokeStyle = '#f3e6b0'; g.beginPath(); g.arc(0, -14, 4, 0, TAU); g.stroke(); }
    g.restore();
  }
  // 聊天對話框：講話的人頭上冒出來，3.5 秒後消失
  say(id, text) { (this.bubbles || (this.bubbles = new Map())).set(id, { s: text.length > 18 ? text.slice(0, 17) + '…' : text, t0: performance.now() }); }
  bubble(g, p) {
    const b = this.bubbles && this.bubbles.get(p.id);
    if (!b) return;
    const age = (performance.now() - b.t0) / 1000;
    if (age > 3.5) { this.bubbles.delete(p.id); return; }
    const a = Math.min(1, age * 8, (3.5 - age) * 3), pop = Math.min(1, age * 7);
    g.save(); g.font = `700 13px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = Math.max(34, g.measureText(b.s).width + 18), h = 24, x = p.x, y = p.y - (p.jz || 0) - 108;
    g.globalAlpha = a; g.translate(x, y); g.scale(0.7 + 0.3 * pop, 0.7 + 0.3 * pop);
    g.fillStyle = 'rgba(248,244,232,.96)'; g.strokeStyle = 'rgba(8,10,16,.9)'; g.lineWidth = 2;
    g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 9); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-6, h / 2 - 1); g.lineTo(0, h / 2 + 8); g.lineTo(6, h / 2 - 1); g.closePath(); g.fill(); g.beginPath(); g.moveTo(-6, h / 2); g.lineTo(0, h / 2 + 8); g.lineTo(6, h / 2); g.stroke();
    g.fillStyle = '#12151c'; g.fillText(b.s, 0, 1);
    g.restore();
  }
  playerLabel(g, p, t) {
    const info = this.roster.get(p.id) || { name: '?', slot: 0 }, col = SLOT_COLORS[info.slot % 4], down = p.fl & 1;
    const y = p.y - charHeight(info.charId) * 1.15 - 18 - p.jz * 0.5;
    g.font = `700 11px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.strokeStyle = 'rgba(5,6,10,.85)'; g.lineWidth = 3; g.strokeText(info.name, p.x, y); g.fillStyle = col; g.fillText(info.name, p.x, y);
    const w = 40, hp = clamp(p.hp / p.maxHp, 0, 1);
    g.fillStyle = 'rgba(5,6,10,.8)'; g.fillRect(p.x - w / 2 - 1, y + 3, w + 2, 6);
    g.fillStyle = hp > 0.5 ? '#5dff9d' : hp > 0.25 ? '#ffc53d' : '#ff5a6b'; g.fillRect(p.x - w / 2, y + 4, w * hp, 4);
    if (p.shield > 0) { g.fillStyle = '#a0dcff'; g.fillRect(p.x - w / 2, y + 4, w * clamp(p.shield / p.maxHp, 0, 1), 1.6); }
    if (p.tg & 7) {      // 區域十：身上被貼的標籤（緩慢、脆弱、沉默）
      let n = 0; for (let i = 0; i < 3; i++) if (p.tg & (1 << i)) n++;
      for (let i = 0, k = 0; i < 3; i++) if (p.tg & (1 << i)) { this.labelOn(g, p.x + (k - (n - 1) / 2) * 50, y - 16, TAG_TXT[i], (k % 2 ? 0.12 : -0.12) + Math.sin(t * 3 + i) * 0.05, 0.75, TAG_COL[i]); k++; g.textBaseline = 'alphabetic'; }
      if (p.tg & 8) { g.font = `700 11px ${FONT}`; g.fillStyle = '#ffffff'; g.strokeStyle = 'rgba(5,6,10,.9)'; g.lineWidth = 3; g.strokeText('隊友撕標籤中…', p.x, y - 34); g.fillText('隊友撕標籤中…', p.x, y - 34); }
    }
    if (down) {
      g.fillStyle = '#ff5a6b'; g.font = `900 13px ${FONT}`; g.strokeText('倒地・靠近救援', p.x, p.y - 44); g.fillText('倒地・靠近救援', p.x, p.y - 44);
      g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 4; g.beginPath(); g.arc(p.x, p.y - 8, 26, 0, TAU); g.stroke();
      g.strokeStyle = '#5dff9d'; g.beginPath(); g.arc(p.x, p.y - 8, 26, -Math.PI / 2, -Math.PI / 2 + TAU * p.rev / 100); g.stroke();
    }
  }

  // ───────── 敵人 ─────────
  enemy(g, e, t) {
    const def = ENEMY_LIST[e.d], el = e.fl & 1, spawning = e.fl & 64;
    if (def.id === 'r9echo' || def.id === 'r9echo2') return this.echoDraw(g, e, def, t);
    if (def.id === 'r9whale' && e.st === 5) return this.finDraw(g, e, def, t);
    if (def.id === 'r10snake' && e.st > 1) this.snakeTrail(g, e, def, t);
    const gf = def.id === 'r10gate' && e.st >= 1 && e.st <= 9 && GATE_FORMS[e.st - 1] >= 0 ? GATE_FORMS[e.st - 1] : -1;      // 守門者換成別區首領的樣子
    const sp = enemySprite(gf >= 0 ? gf : e.d, Math.floor(t * (def.boss ? 4 : 7) + e.id) & 3, !!(e.fl & 2)), sc = (el ? 1.45 : 1) * (e.sx & 128 ? 1.45 : 1) * (gf >= 0 ? Math.min(1.25, def.r / ENEMY_LIST[gf].r) : 1);      // sx 128：雪球機器人滾大了
    if (def.aura) this.bossAura(g, e, def, t, 0);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(e.x, e.y, def.r * sc * 1.05, def.r * sc * 0.4, 0, 0, TAU); g.fill();
    if (el) { g.strokeStyle = '#ffb52f'; g.lineWidth = 2.5; g.globalAlpha = 0.6 + Math.sin(t * 6) * 0.25; g.beginPath(); g.ellipse(e.x, e.y, def.r * 2.1, def.r * 0.85, 0, 0, TAU); g.stroke(); g.globalAlpha = 1; }
    if (e.fl & 128) { g.strokeStyle = '#ff5a6b'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(e.x, e.y, def.r * 1.5, def.r * 0.6, 0, 0, TAU); g.stroke(); }
    if (spawning) g.globalAlpha = 0.45;
    else if (def.ghost && !e.st) g.globalAlpha = 0.32 + 0.08 * Math.sin(t * 5 + e.id);      // 迴音蝙蝠：平常半透明，發出聲波時才看得清楚
    let jx = 0;
    if (def.id === 'r8clone' && !spawning) { const ph = (t * 0.45 + e.id * 0.37) % 1; if (ph < 0.1) { g.globalAlpha = 0.4; jx = (Math.floor(t * 40) % 2 ? 4 : -4); } else g.globalAlpha = 0.86; }      // 千核的分身：每隔約 2 秒閃一下（訊號不穩），平常也略淡；本體不會
    const fy = def.fly ? Math.sin(t * 4 + e.id) * 3 : 0;
    if (e.st === 2 && (def.ai === 'charger' || def.boss)) { g.globalAlpha = 0.3; g.drawImage(sp.c, e.x - sp.ox * sc - (e.fl & 32 ? -14 : 14), e.y - sp.oy * sc, sp.w * sc, sp.h * sc); g.globalAlpha = 1; }
    if (e.fl & 32) { g.save(); g.translate(e.x + jx, e.y + fy); g.scale(-1, 1); g.drawImage(sp.c, -sp.ox * sc, -sp.oy * sc, sp.w * sc, sp.h * sc); g.restore(); }
    else g.drawImage(sp.c, e.x + jx - sp.ox * sc, e.y + fy - sp.oy * sc, sp.w * sc, sp.h * sc);
    if (gf >= 0 || (def.id === 'r10tag' && e.st === 2)) this.labelOn(g, e.x, e.y - sp.oy * sc * 0.55, gf >= 0 ? '守門者' : '有用', gf >= 0 ? -0.25 : 0.15, def.id === 'r10tag' ? 1.4 : 1);      // 貼在身上的白色標籤
    if (def.id === 'r10tag' && e.st === 0) { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,60,60,${0.35 + 0.25 * Math.sin(t * 7)})`; g.beginPath(); g.arc(e.x, e.y - sp.oy * sc * 0.55, 26, 0, TAU); g.fill(); g.restore(); }
    if (jx) { g.globalAlpha = 0.5; g.fillStyle = '#b48cff'; for (let i = 0; i < 4; i++) g.fillRect(e.x - def.r * sc, e.y - sp.oy * sc + (i + 0.5) * sp.h * sc / 4, def.r * sc * 2, 2); }
    g.globalAlpha = 1;
    if (e.fl & 4) { g.fillStyle = 'rgba(140,210,255,.35)'; g.beginPath(); g.ellipse(e.x, e.y - 2, def.r * sc, def.r * sc * 0.4, 0, 0, TAU); g.fill(); }
    if (e.sx & 63) this.statusFx(g, e.x, e.y + fy, def.r * sc, (sp.oy || def.r * 2) * sc, e.sx & 63, t, e.id);
    if (e.sx & 64) {                               // 冰盾（凍結祭司）／封存者的冰像護盾：淡藍色六角冰殼
      const R = def.r * sc * 1.35, cy = e.y + fy - (sp.oy || def.r * 2) * sc * 0.45;
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.55 + 0.15 * Math.sin(t * 5 + e.id);
      g.fillStyle = 'rgba(120,210,255,.18)'; g.strokeStyle = 'rgba(190,240,255,.9)'; g.lineWidth = 2;
      g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + t * 0.6; g[i ? 'lineTo' : 'moveTo'](e.x + Math.cos(a) * R, cy + Math.sin(a) * R * 1.1); } g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
    if (def.aura) this.bossAura(g, e, def, t, 1);
  }
  // 區域九・回聲：畫成目標玩家的角色（依 bx9_echo 標記的 aux 找出是哪一位），整個人染成冷色的倒影、加上掃描線
  // 白色標籤（守門者換裝時貼在身上、TAG 本體的「有用」、玩家身上被貼的標籤）
  labelOn(g, x, y, txt, rot, k, col) {
    const w = (16 + txt.length * 15) * k, h = 22 * k;
    g.save(); g.translate(x, y); g.rotate(rot);
    g.fillStyle = '#f6f6f0'; g.strokeStyle = '#1c1c26'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-w / 2 + h * 0.45, -h / 2); g.lineTo(w / 2, -h / 2); g.lineTo(w / 2, h / 2); g.lineTo(-w / 2 + h * 0.45, h / 2); g.lineTo(-w / 2, 0); g.closePath(); g.fill(); g.stroke();
    if (col) { g.fillStyle = col; g.fillRect(w / 2 - 6 * k, -h / 2, 6 * k, h); }
    g.fillStyle = '#1c1c26'; g.beginPath(); g.arc(-w / 2 + h * 0.5, 0, 2.5 * k, 0, TAU); g.fill();
    g.font = `900 ${Math.round(13 * k)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, h * 0.2, 1);
    g.restore();
  }
  // 標籤蛇：身後拖著一串標籤（依最近走過的位置）
  snakeTrail(g, e, def, t) {
    const T = this.snk || (this.snk = new Map());
    let a = T.get(e.id); if (!a) { a = []; T.set(e.id, a); }
    const h = a[0]; if (!h || Math.hypot(h[0] - e.x, h[1] - e.y) > 12) { a.unshift([e.x, e.y]); if (a.length > 40) a.pop(); }
    if (T.size > 120) for (const k of T.keys()) { T.delete(k); if (T.size < 80) break; }
    for (let i = Math.min(e.st, 8); i >= 1; i--) {
      const q = a[Math.min(a.length - 1, i * 2)] || [e.x, e.y], q2 = a[Math.min(a.length - 1, i * 2 + 1)] || q;
      g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(q[0], q[1], 11, 4, 0, 0, TAU); g.fill();
      g.save(); g.translate(q[0], q[1] - 12 + Math.sin(t * 8 + i) * 2); g.rotate(Math.atan2(q[1] - q2[1], q[0] - q2[0]) * 0.3);
      g.fillStyle = '#f6f6f0'; g.strokeStyle = '#1c1c26'; g.lineWidth = 2; g.fillRect(-11, -7, 22, 14); g.strokeRect(-11, -7, 22, 14);
      g.fillStyle = TAG_COL[i % 3]; g.fillRect(6, -7, 5, 14); g.fillStyle = '#1c1c26'; for (let k = -7; k < 4; k += 3) g.fillRect(k, -4, 1.5, 8);
      g.restore();
    }
  }
  echoDraw(g, e, def, t) {
    let slot = 0, best = 1e12;
    for (const z of this.fz || []) if (ZONE_KINDS[z.k] === 'bx9_echo') { const d = (z.x - e.x) ** 2 + (z.y - e.y) ** 2; if (d < best) { best = d; slot = (z.aux | 0) - 1; } }
    let info = null; for (const v of this.roster.values()) if (v.slot === slot) info = v;
    const cid = info ? info.charId : 'tingge', s = def.boss ? 1.9 : 1.5, h = charHeight(cid) * s;
    if (def.aura) this.bossAura(g, e, def, t, 0);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(e.x, e.y, 22 * s, 8 * s, 0, 0, TAU); g.fill();
    g.save(); g.translate(e.x + (e.fl & 4 ? 0 : Math.sin(t * 23 + e.id) * (Math.sin(t * 1.7) > 0.93 ? 3 : 0)), e.y); g.scale(s, s);
    g.globalAlpha = e.fl & 64 ? 0.4 : 0.92;
    g.filter = e.fl & 2 ? 'brightness(2.2)' : 'grayscale(0.75) sepia(0.35) hue-rotate(150deg) saturate(2.4) brightness(0.8)';
    drawChar(g, cid, { t: t + e.id * 0.7, moving: true, atk: e.st === 2 ? 0.5 : 0, aim: 0, down: false, flip: !!(e.fl & 32), skin: 0, set: '' });
    g.filter = 'none'; g.restore(); g.globalAlpha = 1;
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) { const y = e.y - ((t * 60 + i * h / 4) % h); g.fillStyle = 'rgba(120,230,255,.22)'; g.fillRect(e.x - 16 * s, y, 32 * s, 2); }
    g.restore();
    if (def.aura) this.bossAura(g, e, def, t, 1);
  }
  // 區域九・記憶之鯨潛水中：只露出背鰭和一圈水花
  finDraw(g, e, def, t) {
    const im = FXS.pfx_fin, w = 130;
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) { const k = ((t * 1.2 + i / 3) % 1); g.strokeStyle = `rgba(61,242,210,${0.5 * (1 - k)})`; g.lineWidth = 3; g.beginPath(); g.ellipse(e.x, e.y, 40 + k * 90, (40 + k * 90) * 0.4, 0, 0, TAU); g.stroke(); }
    g.restore();
    g.fillStyle = 'rgba(5,20,40,.45)'; g.beginPath(); g.ellipse(e.x, e.y, 90, 34, 0, 0, TAU); g.fill();
    if (im) { const hh = w * im.height / im.width; g.save(); g.translate(e.x, e.y + 8); if (e.fl & 32) g.scale(-1, 1); g.drawImage(im, -w / 2, -hh, w, hh); g.restore(); }
    else { g.fillStyle = '#1b3a66'; g.strokeStyle = '#0a1426'; g.lineWidth = 3; g.beginPath(); g.moveTo(e.x - 40, e.y); g.quadraticCurveTo(e.x - 10, e.y - 90, e.x + 30, e.y - 80); g.quadraticCurveTo(e.x + 10, e.y - 40, e.x + 40, e.y); g.closePath(); g.fill(); g.stroke(); }
  }
  // 首領氣場：腳下發光的法陣與旋轉刻度（底層）；往上飄的光粒、蓄力時的光暈、半血後身上竄的電光（上層）
  bossAura(g, e, def, t, top) {
    const c = def.aura, r = def.r, x = e.x, y = e.y, low = e.hp < 0.5, wind = e.st === 1, h = r * 3.3;
    g.save(); g.globalCompositeOperation = 'lighter';
    if (!top) {
      const R = r * (2.3 + (wind ? 0.35 : 0) + Math.sin(t * 3) * 0.08);
      const gr = g.createRadialGradient(x, y, r * 0.3, x, y, R); gr.addColorStop(0, c + '66'); gr.addColorStop(0.65, c + '22'); gr.addColorStop(1, c + '00');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, R, R * 0.42, 0, 0, TAU); g.fill();
      g.strokeStyle = c; g.lineWidth = 2.5; g.globalAlpha = 0.75; g.beginPath(); g.ellipse(x, y, R * 0.78, R * 0.33, 0, 0, TAU); g.stroke();
      g.setLineDash([10, 14]); g.lineDashOffset = -t * 40; g.globalAlpha = 0.55; g.beginPath(); g.ellipse(x, y, R * 0.95, R * 0.4, 0, 0, TAU); g.stroke(); g.setLineDash([]);
      for (let i = 0; i < 6; i++) { const a = t * 0.9 + i * TAU / 6, px = x + Math.cos(a) * R * 0.86, py = y + Math.sin(a) * R * 0.36; g.globalAlpha = 0.8; g.fillStyle = c; g.beginPath(); g.moveTo(px, py - 5); g.lineTo(px + 4, py); g.lineTo(px, py + 5); g.lineTo(px - 4, py); g.fill(); }
    } else {
      for (let i = 0; i < 10; i++) {                // 光粒
        const ph = (t * 0.55 + i * 0.1 + (e.id % 7) * 0.03) % 1, px = x + Math.sin(i * 2.7 + e.id) * r * 1.3, py = y - ph * h * 1.15;
        g.globalAlpha = Math.min(1, ph * 4, (1 - ph) * 2) * 0.85; g.fillStyle = i % 3 ? c : '#ffffff'; g.beginPath(); g.arc(px, py, 2 + (i % 3), 0, TAU); g.fill();
      }
      if (wind) { const k = 0.5 + 0.5 * Math.sin(t * 30); const gr = g.createRadialGradient(x, y - h * 0.5, 0, x, y - h * 0.5, h * 0.8); gr.addColorStop(0, c + '00'); gr.addColorStop(0.7, c + (k > 0.5 ? '40' : '22')); gr.addColorStop(1, c + '00'); g.globalAlpha = 1; g.fillStyle = gr; g.beginPath(); g.arc(x, y - h * 0.5, h * 0.8, 0, TAU); g.fill(); }
      if (low) {                                    // 半血後：電光亂竄
        let n = Math.floor(t * 12) * 7 + e.id * 13; const rnd = () => { n = (n * 9301 + 49297) % 233280; return n / 233280; };
        g.lineCap = 'round'; g.lineJoin = 'round';
        for (let i = 0; i < 3; i++) {
          let ax = x + (rnd() - 0.5) * r * 2.4, ay = y - h * (0.1 + rnd() * 0.85); g.beginPath(); g.moveTo(ax, ay);
          for (let k = 0; k < 4; k++) { ax += (rnd() - 0.5) * r * 1.2; ay += (rnd() - 0.5) * h * 0.3; g.lineTo(ax, ay); }
          g.globalAlpha = 0.8; g.strokeStyle = c; g.lineWidth = 5; g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 1.8; g.stroke();
        }
      }
    }
    g.restore();
  }
  // ───────── 屬性狀態特效（怪物與玩家共用）─────────
  // sx：1 燃燒 2 中毒 4 凍結 8 觸電 16 腐蝕 32 流血 64 受寒（緩速）。(x, y) = 腳底，r = 半寬，h = 身高
  statusFx(g, x, y, r, h, sx, t, id) {
    if (sx & 64) {                                 // 受寒：腳下一圈霜 + 飄落的雪花
      g.fillStyle = 'rgba(150,220,255,.3)'; g.beginPath(); g.ellipse(x, y, r * 1.5, r * 0.6, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(235,250,255,1)'; g.lineWidth = 2; g.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const ph = (t * 0.7 + i * 0.37 + id * 0.13) % 1, fx = x + Math.sin(i * 2.3 + id + ph * 3) * r * 1.1, fy = y - h * (1 - ph), q = 4.5;
        g.globalAlpha = Math.min(1, ph * 4, (1 - ph) * 3); g.beginPath();
        for (let k = 0; k < 3; k++) { const a = k * 1.047 + ph * 2; g.moveTo(fx - Math.cos(a) * q, fy - Math.sin(a) * q); g.lineTo(fx + Math.cos(a) * q, fy + Math.sin(a) * q); }
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    if (sx & 16) {                                 // 腐蝕：腳下紫色黏液 + 身上往下滴的紫色液滴
      g.fillStyle = 'rgba(160,80,220,.32)'; g.beginPath(); g.ellipse(x, y + 1, r * 1.25, r * 0.5, 0, 0, TAU); g.fill();
      g.fillStyle = '#c58bff';
      for (let i = 0; i < 3; i++) { const ph = (t * 1.1 + i * 0.33 + id * 0.21) % 1, dx = x + (i - 1) * r * 0.6, dy = y - h * 0.75 + ph * h * 0.6; g.globalAlpha = 1 - ph; g.beginPath(); g.ellipse(dx, dy, 1.8, 2.6 + ph * 2, 0, 0, TAU); g.fill(); }
      g.globalAlpha = 1;
    }
    if (sx & 2) {                                  // 中毒：往上冒的綠色泡泡
      for (let i = 0; i < 4; i++) {
        const ph = (t * 0.9 + i * 0.25 + id * 0.17) % 1, bx = x + Math.sin(i * 1.9 + id) * r * 0.8 + Math.sin(ph * 6 + i) * 2, by = y - h * 0.35 - ph * h * 0.75, br = 2.8 + (i % 2) * 1.5;
        g.globalAlpha = Math.min(1, (1 - ph) * 2.5); g.fillStyle = 'rgba(157,255,60,.85)'; g.beginPath(); g.arc(bx, by, br, 0, TAU); g.fill();
        g.fillStyle = 'rgba(240,255,200,.9)'; g.beginPath(); g.arc(bx - br * 0.3, by - br * 0.3, br * 0.35, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
    }
    if (sx & 32) {                                 // 流血：往下掉的紅色血滴
      g.fillStyle = '#ff4a5a';
      for (let i = 0; i < 2; i++) { const ph = (t * 1.4 + i * 0.5 + id * 0.29) % 1, dx = x + (i ? r * 0.5 : -r * 0.45), dy = y - h * 0.6 + ph * ph * h * 0.55; g.globalAlpha = 1 - ph * 0.8; g.beginPath(); g.moveTo(dx, dy - 4); g.quadraticCurveTo(dx + 2.6, dy + 1, dx, dy + 2.6); g.quadraticCurveTo(dx - 2.6, dy + 1, dx, dy - 4); g.fill(); }
      g.globalAlpha = 1;
    }
    if (sx & 1) {                                  // 燃燒：身上竄動的小火苗
      for (let i = 0; i < 3; i++) {
        const fl = 0.8 + 0.2 * Math.sin(t * 17 + i * 2.1 + id), fw = (r * 0.36 + 4.5) * fl, fh = fw * (2.1 + 0.5 * Math.sin(t * 11 + i * 1.3 + id)), fx = x + (i - 1) * r * 0.62, fy = y - h * (0.12 + (i % 2) * 0.34), sw = Math.sin(t * 9 + i * 2 + id) * fw * 0.35;
        g.fillStyle = 'rgba(255,110,30,.9)'; g.beginPath(); g.moveTo(fx - fw, fy); g.quadraticCurveTo(fx - fw * 1.1, fy - fh * 0.5, fx + sw, fy - fh); g.quadraticCurveTo(fx + fw * 1.1, fy - fh * 0.5, fx + fw, fy); g.quadraticCurveTo(fx, fy + fw * 0.7, fx - fw, fy); g.fill();
        g.fillStyle = 'rgba(255,225,90,.95)'; g.beginPath(); g.moveTo(fx - fw * 0.5, fy); g.quadraticCurveTo(fx - fw * 0.55, fy - fh * 0.3, fx + sw * 0.5, fy - fh * 0.58); g.quadraticCurveTo(fx + fw * 0.55, fy - fh * 0.3, fx + fw * 0.5, fy); g.quadraticCurveTo(fx, fy + fw * 0.4, fx - fw * 0.5, fy); g.fill();
      }
    }
    if (sx & 4) {                                  // 凍結：整隻包在冰塊裡
      const w = r * 1.35 + 5, top = y - h - 5;
      g.fillStyle = 'rgba(170,228,255,.5)'; g.strokeStyle = 'rgba(235,250,255,.95)'; g.lineWidth = 2; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(x - w, y + 3); g.lineTo(x - w * 1.08, y - h * 0.45); g.lineTo(x - w * 0.55, top + 5); g.lineTo(x + w * 0.2, top); g.lineTo(x + w * 0.95, top + h * 0.22); g.lineTo(x + w * 1.08, y - h * 0.3); g.lineTo(x + w * 0.9, y + 3); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - w * 0.6, y - h * 0.3); g.lineTo(x - w * 0.3, top + h * 0.18); g.moveTo(x + w * 0.35, y - h * 0.12); g.lineTo(x + w * 0.6, y - h * 0.5); g.stroke();
    }
    if (sx & 8) {                                  // 觸電：身邊亂竄的電弧
      const seed = Math.floor(t * 14) * 7 + id * 13; let n = seed;
      const rnd = () => { n = (n * 9301 + 49297) % 233280; return n / 233280; };
      g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
      for (let i = 0; i < 2; i++) {
        let ax = x + (rnd() - 0.5) * r * 2.2, ay = y - h * (0.15 + rnd() * 0.75);
        g.beginPath(); g.moveTo(ax, ay);
        for (let k = 0; k < 3; k++) { ax += (rnd() - 0.5) * r * 1.5; ay += (rnd() - 0.5) * h * 0.4; g.lineTo(ax, ay); }
        g.strokeStyle = 'rgba(190,120,255,.7)'; g.lineWidth = 4; g.stroke(); g.strokeStyle = '#fff6b0'; g.lineWidth = 1.6; g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
    }
  }
  enemyOverlay(g, e, t) {
    const def = ENEMY_LIST[e.d], el = e.fl & 1, top = e.y - def.r * (el ? 3.4 : 2.5) - 8;
    if (e.fl & 8) { g.fillStyle = '#ffe06b'; for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; g.beginPath(); g.arc(e.x + Math.cos(a) * 9, top + 6 + Math.sin(a) * 3, 2, 0, TAU); g.fill(); } }
    if (e.st === 1 && !def.structure) { g.font = '900 18px Arial'; g.textAlign = 'center'; g.fillStyle = '#ff3b3b'; g.strokeStyle = '#1a0505'; g.lineWidth = 3; g.strokeText('!', e.x, top + 4); g.fillText('!', e.x, top + 4); }
    if ((el || def.structure || def.hp >= 150) && !def.boss && def.id !== 'r8clone' && e.hp < 0.999) {
      const w = el || def.structure ? 44 : 30;
      g.fillStyle = 'rgba(5,6,10,.8)'; g.fillRect(e.x - w / 2 - 1, top - 3, w + 2, 6);
      g.fillStyle = el ? '#ffb52f' : def.structure ? '#c84dff' : '#ff5a6b'; g.fillRect(e.x - w / 2, top - 2, w * e.hp, 4);
    }
  }

  // ───────── 召喚物 ─────────
  summon(g, s, t) {
    const k = SUMMON_KINDS[s.k];
    const sm = k !== 'wisp' && FXS[k];
    if (sm && k === 'bit') {                      // 浮游槍：st = 槍口方向（0-255）
      const a = s.st / 255 * TAU, w = 36, h = w * sm.height / sm.width;
      g.save(); g.translate(s.x, s.y); g.rotate(a); if (Math.cos(a) < 0) g.scale(1, -1); g.shadowColor = '#2de2e6'; g.shadowBlur = 8; g.drawImage(sm, -w / 2, -h / 2, w, h); g.restore(); g.shadowBlur = 0;
      return;
    }
    if (sm && k === 'skull') {                    // 鬼火大王：st = 頭上的數字（+16 = 剛咬完，縮放一下）
      const digit = s.st & 15, bite = s.st & 16, size = 84 * (bite ? 1.14 : 1), h = size * sm.height / sm.width, bob = Math.sin(t * 4 + s.id) * 4;
      g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(s.x, s.y + 40, 28, 8, 0, 0, TAU); g.fill();
      g.save(); g.translate(s.x, s.y - bob); g.save(); g.scale(s.face < 0 ? -1 : 1, 1); g.shadowColor = '#5dff8d'; g.shadowBlur = 16; g.drawImage(sm, -size / 2, -h / 2, size, h); g.restore(); g.shadowBlur = 0;
      if (digit) { g.font = '900 22px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = digit >= 9 ? '#ffd23c' : '#ffffff'; g.strokeStyle = '#06301c'; g.lineWidth = 4; g.strokeText(digit, 0, -h * 0.62); g.fillText(digit, 0, -h * 0.62); }
      g.restore();
      return;
    }
    if (sm && (k === 'kebab' || k === 'mothership' || k === 'tiger' || k === 'goldtank' || k === 'dragon')) {
      if (k === 'dragon') {                       // 火龍：st = 朝向角度
        const a = s.st / 255 * TAU, w = 150, h = w * sm.height / sm.width;
        g.save(); g.translate(s.x, s.y); g.rotate(a); if (Math.cos(a) < 0) g.scale(1, -1); g.shadowColor = '#ff9a2f'; g.shadowBlur = 14; g.drawImage(sm, -w * 0.72, -h / 2, w, h); g.restore(); g.shadowBlur = 0; return;
      }
      const big = k === 'kebab' ? s.st === 1 : k === 'tiger' ? (s.st & 8) : 0, act = k === 'tiger' ? (s.st & 3) : s.st;
      const size = { kebab: 74, mothership: 70, tiger: 66, goldtank: 78 }[k], h = size * sm.height / sm.width, fly = k === 'mothership';
      const bob = fly ? Math.sin(t * 3 + s.id) * 3 : act === 1 ? Math.abs(Math.sin(t * 12 + s.id)) * 4 : 0;
      g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(s.x, s.y + (fly ? 78 : 0), size * 0.36, size * 0.11, 0, 0, TAU); g.fill();
      g.save(); g.translate(s.x, s.y - bob); g.scale(s.face < 0 ? -1 : 1, 1); if (act === 2 && k === 'tiger') g.rotate(-0.2);
      if (k === 'kebab') { const sq = 1 + Math.sin(t * 9) * 0.03; g.scale(sq, 2 - sq); }
      if (k === 'goldtank') { g.shadowColor = '#ffd23c'; g.shadowBlur = 16; }
      g.drawImage(sm, -size / 2, fly ? -h / 2 : -h, size, h); g.restore(); g.shadowBlur = 0;
      return;
    }
    if (sm) {                                     // 圖片召喚物
      const size = { drone: 30, cat: 26, lion: 66, rat: 27, tank: 62 }[k], h = size * sm.height / sm.width, fly = k === 'drone';
      const bob = fly ? Math.sin(t * 5 + s.id) * 2 : s.st === 1 ? Math.abs(Math.sin(t * 14 + s.id)) * 3 : 0;
      g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(s.x, s.y + (fly ? 46 : 0), size * 0.36, size * 0.13, 0, 0, TAU); g.fill();
      g.save(); g.translate(s.x, s.y - bob); g.scale(s.face < 0 ? -1 : 1, 1); if (s.st === 2) g.rotate(0.18);
      g.drawImage(sm, -size / 2, fly ? -h / 2 : -h, size, h); g.restore();
      return;
    }
    if (k === 'wisp') {
      if (!s.st) return;
      wisp(g, s.x, s.y, 8, s.st, t + s.id);
    } else if (k === 'drone') {
      g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(s.x, s.y + 46, 9, 3.5, 0, 0, TAU); g.fill();
      const b = Math.sin(t * 5 + s.id) * 2;
      g.save(); g.translate(s.x, s.y + b);
      g.strokeStyle = '#8b93a3'; g.lineWidth = 2; g.beginPath(); g.moveTo(-11, -3); g.lineTo(11, -3); g.stroke();
      g.strokeStyle = 'rgba(200,230,255,.5)'; g.lineWidth = 1.5; for (const sx of [-11, 11]) { g.beginPath(); g.ellipse(sx, -5, 7 * Math.abs(Math.sin(t * 40 + s.id)), 1.5, 0, 0, TAU); g.stroke(); }
      g.fillStyle = '#20242d'; g.strokeStyle = '#596274'; g.lineWidth = 1.2; g.beginPath(); g.roundRect(-7, -4, 14, 9, 3); g.fill(); g.stroke();
      g.fillStyle = '#2de2e6'; g.shadowColor = '#2de2e6'; g.shadowBlur = 8; g.beginPath(); g.arc(s.face * 3, 1, 2.2, 0, TAU); g.fill(); g.shadowBlur = 0;
      g.restore();
    } else {
      const big = k === 'lion', sc = big ? 2.3 : k === 'rat' ? 0.8 : 1;
      const body = big ? '#e0a23a' : k === 'rat' ? '#77736e' : ['#f0a24a', '#e9e4d8', '#3b3b42', '#c9c2b0'][s.id % 4];
      const run = s.st === 1 ? Math.sin(t * 22 + s.id) : 0, bite = s.st === 2;
      g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(s.x, s.y, 10 * sc, 4 * sc, 0, 0, TAU); g.fill();
      g.save(); g.translate(s.x, s.y); g.scale(s.face * sc, sc);
      g.strokeStyle = body; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-8, -8); g.quadraticCurveTo(-15, -12, -13, -18 + run * 2); g.stroke();
      g.strokeStyle = '#0b0c10'; g.lineWidth = 2.2; for (const lx of [-5, 5]) { g.beginPath(); g.moveTo(lx, -4); g.lineTo(lx + run * 3 * (lx > 0 ? 1 : -1), 0); g.stroke(); }
      g.fillStyle = body; g.strokeStyle = '#0b0c10'; g.lineWidth = 1.2;
      g.beginPath(); g.ellipse(0, -8, 9, 5.6, 0, 0, TAU); g.fill(); g.stroke();
      if (big) { g.fillStyle = '#8a4f1a'; g.beginPath(); g.arc(8, -13, 9.5, 0, TAU); g.fill(); g.stroke(); g.fillStyle = body; }
      g.beginPath(); g.arc(8 + (bite ? 2 : 0), -13, 5.6, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(4.5, -17); g.lineTo(5.5, -22); g.lineTo(8, -18); g.moveTo(9, -18); g.lineTo(11.5, -22); g.lineTo(12.5, -17); g.fill(); g.stroke();
      g.fillStyle = '#0b0c10'; g.beginPath(); g.arc(9.5, -13.5, 0.9, 0, TAU); g.arc(12.2, -13.5, 0.9, 0, TAU); g.fill();
      if (k === 'rat') { g.fillStyle = '#d98a8f'; g.beginPath(); g.arc(13.6, -12, 1, 0, TAU); g.fill(); }
      g.restore();
    }
  }

  // ───────── 掉落物 ─────────
  pickup(g, p, t) {
    const pk = FXS[p.type === 'g' ? (p.v >= 10 ? 'pk_g3' : p.v >= 3 ? 'pk_g2' : 'pk_g1') : 'pk_' + p.type];
    if (pk) {
      const size = p.type === 'g' ? (p.v >= 10 ? 24 : p.v >= 3 ? 19 : 15) : { c: 17, h: 26, k: 30, m: 26, x: 40 }[p.type] || 20;
      const bx = p.x, by = p.y - 6 + Math.sin(t * 4 + p.id) * 2, h = size * pk.height / pk.width;
      if (p.type === 'x') { g.globalCompositeOperation = 'lighter'; const gr = g.createLinearGradient(0, by - 90, 0, by); gr.addColorStop(0, 'rgba(255,210,60,0)'); gr.addColorStop(1, 'rgba(255,210,60,.35)'); g.fillStyle = gr; g.fillRect(bx - 12, by - 90, 24, 90); g.globalCompositeOperation = 'source-over'; }
      g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(p.x, p.y + 4, size * 0.36, size * 0.13, 0, 0, TAU); g.fill();
      g.drawImage(pk, bx - size / 2, by - h / 2, size, h);
      return;
    }
    const b = Math.sin(t * 4 + p.id) * 2, x = p.x, y = p.y - 6 + b;
    if (p.type === 'g') {
      const big = p.v >= 10, mid = p.v >= 3, s = big ? 7 : mid ? 5.5 : 4.2, col = big ? '#ffd23c' : mid ? '#9d8bff' : '#2de2e6';
      g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 8;
      g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.72, y); g.lineTo(x, y + s); g.lineTo(x - s * 0.72, y); g.closePath(); g.fill(); g.shadowBlur = 0;
      g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.3, y); g.lineTo(x, y - s * 0.2); g.closePath(); g.fill();
    } else if (p.type === 'c') {
      g.fillStyle = '#e2b53e'; g.strokeStyle = '#7a5a12'; g.lineWidth = 1.2; g.shadowColor = '#ffd23c'; g.shadowBlur = 6;
      g.beginPath(); g.ellipse(x, y, 5 * Math.abs(Math.cos(t * 3 + p.id)) + 1, 5.5, 0, 0, TAU); g.fill(); g.shadowBlur = 0; g.stroke();
    } else if (p.type === 'h') {
      g.fillStyle = '#f4f0e6'; g.strokeStyle = '#0b0c10'; g.lineWidth = 1.3; g.beginPath(); g.roundRect(x - 9, y - 7, 18, 14, 3); g.fill(); g.stroke();
      g.fillStyle = '#ff4d5e'; g.fillRect(x - 2, y - 5, 4, 10); g.fillRect(x - 5, y - 2, 10, 4);
    } else if (p.type === 'k') {
      g.strokeStyle = '#c9a56b'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 10, y + 6); g.lineTo(x + 10, y - 8); g.stroke();
      for (let i = 0; i < 3; i++) { g.fillStyle = i === 1 ? '#6fbf4a' : '#b5562a'; g.strokeStyle = '#3a1a0a'; g.lineWidth = 1; g.beginPath(); g.roundRect(x - 6 + i * 5, y + 1 - i * 3.6, 5.5, 5.5, 1.5); g.fill(); g.stroke(); }
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y - 10); g.quadraticCurveTo(x + 3, y - 14, x, y - 18 - b); g.stroke();
    } else if (p.type === 'm') {
      g.strokeStyle = '#ff4d5e'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, 7, Math.PI, 0); g.stroke();
      g.fillStyle = '#e8e8ee'; g.fillRect(x - 9.5, y, 5, 5); g.fillRect(x + 4.5, y, 5, 5);
    } else if (p.type === 'x') {
      g.globalCompositeOperation = 'lighter'; const gr = g.createLinearGradient(0, y - 90, 0, y); gr.addColorStop(0, 'rgba(255,210,60,0)'); gr.addColorStop(1, 'rgba(255,210,60,.35)'); g.fillStyle = gr; g.fillRect(x - 12, y - 90, 24, 90); g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#7a4a22'; g.strokeStyle = '#1a0f06'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x - 14, y - 10, 28, 18, 3); g.fill(); g.stroke();
      g.fillStyle = '#9a6230'; g.beginPath(); g.roundRect(x - 14, y - 15, 28, 9, [6, 6, 0, 0]); g.fill(); g.stroke();
      g.fillStyle = '#e2b53e'; g.fillRect(x - 14, y - 7, 28, 2.5); g.fillRect(x - 3, y - 9, 6, 7);
    }
  }

  // 鍋妹、夜梟的技能中，要蓋在角色上面的部分
  zoneOver(g, z, t) {
    const k = ZONE_KINDS[z.k], { x, y, r } = z;
    if (FX_OVER[k]) return this.packDraw(FX_OVER[k], g, z, t);
    if (k === 'wokdome' && FXS.gm_dome) {          // 大鍋從天上扣下來，半透明罩住裡面的人
      const im = FXS.gm_dome, drop = Math.min(1, z.p / 0.05), fade = Math.min(1, (1 - z.p) * 6), w = r * 2.16, h = w * im.height / im.width * 1.25;
      const oy = (1 - drop * drop) * -420, wob = z.p < 0.09 && drop >= 1 ? Math.sin(t * 60) * 3 : 0;
      g.globalAlpha = fade * (drop < 1 ? 0.95 : 0.5 + 0.06 * Math.sin(t * 3)); g.drawImage(im, x - w / 2 + wob, y + r * 0.86 * 0.42 - h + oy, w, h);
      g.globalCompositeOperation = 'lighter'; g.strokeStyle = '#ffd08a'; g.lineWidth = 3; g.globalAlpha = fade * (0.35 + 0.25 * Math.sin(t * 6)); g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, Math.PI); g.stroke();
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    } else if (k === 'wokclang' && FXS.gm_clang) { // 反震：鍋蓋被敲響的金屬火花
      const s = (0.5 + z.p * 0.9) * 150; g.save(); g.translate(x, y - 30); g.rotate(z.id * 1.7); g.globalAlpha = Math.min(1, (1 - z.p) * 2.2); g.globalCompositeOperation = 'lighter'; g.drawImage(FXS.gm_clang, -s / 2, -s / 2, s, s); g.restore(); g.globalAlpha = 1;
    } else if (k === 'wokfeast' && FXS.flame) {    // 大鍋快炒：鍋裡竄起來的火舌
      const fade = Math.min(1, z.p * 6, (1 - z.p) * 5), im = FXS.flame; g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) { const a = i * 0.898 + t * 3.4, d = r * (0.3 + 0.45 * ((i * 37) % 10) / 10), fh = 70 + 45 * Math.abs(Math.sin(t * 7 + i * 1.9)), fw = fh * im.width / im.height; g.globalAlpha = fade * 0.6; g.drawImage(im, x + Math.cos(a) * d - fw / 2, y + Math.sin(a) * d * 0.86 - fh + 10, fw, fh); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    } else if (k === 'wardbubble' && FXS.yx_bubble) {   // 守夜之羽：羽毛收攏成護盾泡泡
      const k2 = Math.min(1, z.p * 2.6), s = 150 * (1.9 - 0.9 * k2); g.save(); g.translate(x, y - 30); g.rotate((1 - k2) * 2.4); g.globalAlpha = Math.min(1, z.p * 6, (1 - z.p) * 3.5); g.drawImage(FXS.yx_bubble, -s / 2, -s / 2, s, s); g.restore(); g.globalAlpha = 1;
      if (FXS.yx_feather && z.p > 0.35) for (let i = 0; i < 5; i++) { const a = i * 1.257 + z.id, d = 30 + (z.p - 0.35) * 90, im = FXS.yx_feather; g.save(); g.translate(x + Math.cos(a) * d, y - 30 + Math.sin(a) * d * 0.7 - (z.p - 0.35) * 40); g.rotate(a + t * 3); g.globalAlpha = Math.min(1, (1 - z.p) * 2.5); g.drawImage(im, -7, -15, 14, 30); g.restore(); }
      g.globalAlpha = 1;
    } else if (k === 'aegis' && FXS.yx_feather) {  // 不落之燈：身邊緩緩環繞的羽毛
      const fade = Math.min(1, z.p * 20, (1 - z.p) * 8), im = FXS.yx_feather;
      for (let i = 0; i < 3; i++) { const a = t * 1.8 + i * 2.094 + z.id; if (Math.sin(a) < 0) continue; g.save(); g.translate(x + Math.cos(a) * 30, y - 34 + Math.sin(a) * 8 + Math.sin(t * 3 + i) * 5); g.rotate(Math.cos(a) * 0.5); g.globalAlpha = fade * 0.9; g.drawImage(im, -6, -13, 12, 26); g.restore(); }
      g.globalAlpha = 1;
    } else if (k === 'lampburst' && FXS.yx_lampburst) { // 提燈的光芒
      const s = r * 2 * (0.35 + 0.75 * Math.min(1, z.p * 2.2)); g.save(); g.translate(x, y - 34); g.rotate(t * 0.8); g.globalAlpha = Math.min(1, (1 - z.p) * 1.8) * 0.8; g.drawImage(FXS.yx_lampburst, -s / 2, -s / 2, s, s); g.restore(); g.globalAlpha = 1;
    } else if (k === 'drumhit' && FXS.sub_drum) {    // 副武器・雷鼓：頭上的鼓被敲響
      const big = z.aux === 1, s2 = (big ? 96 : 62) * (1.25 - 0.25 * Math.min(1, z.p * 5)); g.globalAlpha = Math.min(1, (1 - z.p) * 2.5); g.drawImage(FXS.sub_drum, x - s2 / 2, y - 82 - s2 / 2, s2, s2); g.globalAlpha = 1;
    } else if (k === 'thunderbolt' && FXS.sub_thunder) {  // 副武器・雷鼓滿級：從天而降的落雷
      const im = FXS.sub_thunder, h = 340, w = h * im.width / im.height * 1.15, fl = z.id % 2 ? 1 : -1; g.save(); g.translate(x, y + 6); g.scale(fl, 1); g.globalAlpha = Math.min(1, (1 - z.p) * 2); g.drawImage(im, -w / 2, -h, w, h); g.restore(); g.globalAlpha = 1;
    } else if (k === 'nightowl' && FXS.yx_owl) {   // 永夜守望：巨大的夜梟之靈在上空展翼
      const im = FXS.yx_owl, rise = Math.min(1, z.p / 0.3), ease = 1 - (1 - rise) * (1 - rise), fade = Math.min(1, z.p * 5, (1 - z.p) * 3.5), w = 380 * (0.7 + 0.3 * ease) * (1 + Math.sin(t * 5) * 0.015), h = w * im.height / im.width;
      g.globalAlpha = fade * 0.9; g.drawImage(im, x - w / 2, y - 150 - h / 2 - ease * 40, w, h); g.globalAlpha = 1;
    }
  }

  // ───────── 地面區域效果 ─────────
  zoneGround(g, z, t) {
    const k = ZONE_KINDS[z.k], { x, y, r } = z;
    if (FX_GROUND[k]) return this.packDraw(FX_GROUND[k], g, z, t);
    switch (k) {
      case 'gravball': {                              // 重力派對球：紫色吸力圈 + 迪斯可球（aux 1 = 寶具的巨型球）
        const big = z.aux === 1, im = FXS.evo_discoball, fade = Math.min(1, (1 - z.p) * 8, z.p * 12 + 0.3);
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 3; i++) { const q = ((t * 1.4 + i / 3) % 1), rr = r * (1 - q); g.strokeStyle = `rgba(${i % 2 ? '255,90,220' : '160,110,255'},${0.5 * q * fade})`; g.lineWidth = big ? 5 : 3; g.beginPath(); g.ellipse(x, y, rr, rr * 0.86, 0, 0, TAU); g.stroke(); }
        g.fillStyle = `rgba(150,80,255,${0.06 * fade})`; g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over';
        if (im) { const d = (big ? 110 : 46) * (1 + 0.12 * Math.sin(t * 16)) * (0.7 + 0.5 * z.p); g.save(); g.translate(x, y - (big ? 60 : 24)); g.rotate(Math.sin(t * 3) * 0.2); g.globalAlpha = fade; g.shadowColor = '#c06bff'; g.shadowBlur = 20; g.drawImage(im, -d / 2, -d / 2, d, d); g.restore(); g.globalAlpha = 1; g.shadowBlur = 0; }
        break;
      }
      case 'breath': {                                // 龍息：從火龍嘴裡噴出的扇形火焰
        const arc = z.aux / 50, fade = Math.min(1, (1 - z.p) * 2.2), grow = Math.min(1, z.p * 3.5 + 0.25);
        g.save(); g.translate(x, y); g.scale(1, 0.9); g.rotate(z.a); g.globalCompositeOperation = 'lighter';
        const gr = g.createRadialGradient(0, 0, 8, 0, 0, r * grow); gr.addColorStop(0, `rgba(255,250,200,${0.85 * fade})`); gr.addColorStop(0.35, `rgba(255,180,50,${0.7 * fade})`); gr.addColorStop(1, 'rgba(255,60,10,0)');
        g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r * grow, -arc / 2, arc / 2); g.closePath(); g.fill();
        if (FXS.flame) for (let i = 0; i < 5; i++) { const aa = (i / 4 - 0.5) * arc * 0.8, d = r * grow * (0.45 + 0.4 * ((i * 37 % 10) / 10)), sz = 46; g.save(); g.rotate(aa); g.translate(d, 0); g.rotate(Math.PI / 2); g.globalAlpha = fade * 0.9; g.drawImage(FXS.flame, -sz / 2, -sz / 2, sz, sz * FXS.flame.height / FXS.flame.width); g.restore(); }
        g.restore(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
        break;
      }
      case 'doomcircle': {                            // 終焉大魔法陣：三層由外到內逐層亮起、反向旋轉，最後整個爆亮
        const im = FXS.circle, fade = Math.min(1, (1 - z.p) * 5), end = z.p > 0.77 ? Math.min(1, (z.p - 0.77) * 8) : 0;
        [[1, 0, 0.35], [0.66, 0.24, -0.55], [0.36, 0.48, 0.9]].forEach(([k2, at, sp], i) => {
          const a2 = Math.min(1, Math.max(0, (z.p - at) * 6)) * fade;
          if (a2 <= 0) return;
          if (im) disc(g, im, x, y, r * k2, t * sp + i, a2 * (0.55 + 0.45 * end));
          else magicCircle(g, x, y, r * k2, t * sp, '#ff2d4a', a2 * 0.8, true);
        });
        if (end > 0) { g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,40,70,${0.22 * end * fade})`; g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over'; }
        break;
      }
      case 'maw': {                                   // 幽冥巨口：巨大骷髏浮現、張口，時間到一口咬下
        const im = FXS.skull, bite = z.on, fade = Math.min(1, (1 - z.p) * 6), grow = bite ? 1 : 0.55 + 0.45 * z.dp;
        g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(60,255,130,${(bite ? 0.2 : 0.07 + 0.1 * z.dp) * fade})`; g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.fill();
        g.strokeStyle = `rgba(120,255,170,${0.6 * fade})`; g.lineWidth = 3; g.setLineDash([14, 10]); g.lineDashOffset = -t * 60; g.stroke(); g.setLineDash([]); g.globalCompositeOperation = 'source-over';
        if (im) { const w = r * 1.45 * grow, h = w * im.height / im.width; g.save(); g.translate(x, y - 20 - (bite ? 0 : (1 - z.dp) * 60)); g.scale(1, bite ? 0.82 + 0.18 * fade : 1 + 0.06 * Math.sin(t * 12)); g.globalAlpha = (bite ? fade : Math.min(0.85, z.dp * 1.4)); g.shadowColor = '#5dff8d'; g.shadowBlur = 26; g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); g.globalAlpha = 1; g.shadowBlur = 0; }
        break;
      }
      case 'peel': {                                  // 香蕉皮
        const fade = Math.min(1, z.p * 14, (1 - z.p) * 5);
        g.fillStyle = `rgba(255,220,60,${0.28 * fade})`; g.beginPath(); g.ellipse(x, y + 3, 17, 7, 0, 0, TAU); g.fill();
        if (FXS.evo_peel) { g.save(); g.translate(x, y); g.rotate(z.aux * 1.57 + z.id); g.globalAlpha = fade; g.drawImage(FXS.evo_peel, -15, -15, 30, 30 * FXS.evo_peel.height / FXS.evo_peel.width); g.restore(); g.globalAlpha = 1; }
        else { g.fillStyle = `rgba(255,214,40,${fade})`; g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * 1.57 + z.id; g.moveTo(x, y); g.ellipse(x + Math.cos(a) * 8, y + Math.sin(a) * 5, 9, 3.5, a, 0, TAU); } g.fill(); }
        break;
      }
      case 'rockburst': {                             // 岩柱：預警一下後從地面頂出來，再縮回
        if (!z.on) { g.fillStyle = `rgba(255,190,70,${0.12 + 0.2 * z.dp})`; g.beginPath(); g.ellipse(x, y, r * z.dp, r * 0.7 * z.dp, 0, 0, TAU); g.fill(); break; }
        const life = (z.p - z.dp * 0) , q = Math.min(1, (1 - z.p) * 4), up = Math.min(1, (z.p * 1) * 6 + 0.2), im = FXS.evo_rockspike;
        g.fillStyle = `rgba(40,25,10,${0.35 * q})`; g.beginPath(); g.ellipse(x, y, r * 0.95, r * 0.5, 0, 0, TAU); g.fill();
        if (im) { const w = r * 2.5, h = w * im.height / im.width * (0.55 + 0.45 * Math.min(1, up)) * q; g.save(); g.translate(x, y + r * 0.35); if (z.aux & 1) g.scale(-1, 1); g.drawImage(im, -w / 2, -h, w, h); g.restore(); }
        else { g.fillStyle = '#5a4a3a'; g.beginPath(); g.moveTo(x - r * 0.5, y); g.lineTo(x, y - r * 1.6 * q); g.lineTo(x + r * 0.5, y); g.fill(); }
        break;
      }
      case 'chopmark': {                              // 刀痕：一道帶毒的裂口
        const fade = Math.min(1, (1 - z.p) * 3);
        g.save(); g.translate(x, y); g.scale(1, 0.86); g.rotate(z.a); g.globalAlpha = fade;
        g.fillStyle = 'rgba(20,28,10,.7)'; g.beginPath(); g.ellipse(0, 0, r * 1.25, r * 0.13, 0, 0, TAU); g.fill();
        g.strokeStyle = '#9dff3c'; g.lineWidth = 2; g.shadowColor = '#9dff3c'; g.shadowBlur = 8; g.globalAlpha = fade * (0.55 + 0.25 * Math.sin(t * 9 + z.id)); g.stroke(); g.shadowBlur = 0;
        g.restore(); g.globalAlpha = 1;
        break;
      }
      case 'cleaverfall': {                           // 地獄廚房：先預警圈，巨型菜刀從天而降
        const im = FXS.evo_bigcleaver, big = z.aux === 1;
        if (!z.on) {
          g.fillStyle = `rgba(160,255,90,${0.08 + 0.16 * z.dp})`; g.strokeStyle = 'rgba(190,255,120,.75)'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.fill(); g.stroke();
          if (im && z.dp > 0.45) { const k2 = (z.dp - 0.45) / 0.55, h = (big ? 380 : 230), w = h * im.width / im.height; g.globalAlpha = Math.min(1, k2 * 2); g.drawImage(im, x - w / 2, y - h - (1 - k2 * k2) * 620, w, h); g.globalAlpha = 1; }
        } else {
          const fade = Math.min(1, (1 - z.p) * 5);
          if (im) { const h = (big ? 380 : 230), w = h * im.width / im.height; g.globalAlpha = fade; g.drawImage(im, x - w / 2, y - h + 14, w, h); g.globalAlpha = 1; }
          g.strokeStyle = `rgba(230,255,200,${fade * 0.8})`; g.lineWidth = 5; g.beginPath(); g.ellipse(x, y, r * (1.05 - fade * 0.3), r * 0.86 * (1.05 - fade * 0.3), 0, 0, TAU); g.stroke();
        }
        break;
      }
      case 'reticle': {                               // 死神審判：鎖定標記
        const s2 = (r + 18) * (1.6 - 0.6 * Math.min(1, z.p * 5)), a2 = Math.min(1, z.p * 6);
        if (FXS.evo_reticle) { g.save(); g.translate(x, y - r * 0.5); g.rotate(t * 2 + z.id); g.globalAlpha = a2; g.drawImage(FXS.evo_reticle, -s2, -s2, s2 * 2, s2 * 2); g.restore(); g.globalAlpha = 1; }
        else { g.strokeStyle = '#ff2a4a'; g.lineWidth = 2.5; g.globalAlpha = a2; g.beginPath(); g.arc(x, y - r * 0.5, s2, 0, TAU); g.stroke(); g.globalAlpha = 1; }
        break;
      }
      case 'bigwheel': {                              // 法輪常轉：落地前是放大的影子，落地後金色法輪持續轉動
        const fade = Math.min(1, (1 - z.p) * 6);
        g.globalCompositeOperation = 'lighter'; g.fillStyle = '#ffd76b'; g.globalAlpha = (z.on ? 0.13 : 0.08 + 0.2 * z.dp) * fade; g.beginPath(); g.ellipse(x, y, r * (z.on ? 1 : z.dp), r * 0.86 * (z.on ? 1 : z.dp), 0, 0, TAU); g.fill();
        g.strokeStyle = '#ffd76b'; g.lineWidth = 4; g.globalAlpha = 0.6 * fade; g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.stroke(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
        if (FXS.evo_wheel) { if (z.on) disc(g, FXS.evo_wheel, x, y, r * 0.92, t * 3.2, fade * 0.78); else { const d = r * 0.92 * (1.5 - 0.5 * z.dp); g.globalAlpha = z.dp; g.save(); g.translate(x, y - (1 - z.dp) * 520); g.rotate(t * 6); g.drawImage(FXS.evo_wheel, -d, -d, d * 2, d * 2); g.restore(); g.globalAlpha = 1; } }
        break;
      }
      case 'crack': if (FXS.crack) { const pop = Math.min(1, z.p * 22); disc(g, FXS.crack, x, y, r * (0.5 + 0.5 * pop), z.id, Math.min(0.9, (1 - z.p) * 2.2)); } break;
      case 'zero': {                                  // 歸零：駭客 HUD 圈 + 大倒數
        const fade = Math.min(1, z.p * 10, (1 - z.p) * 8), n = Math.max(0, 3 - Math.floor(z.p * 3.2 / 1.0667));
        if (FXS.zerogrid) { disc(g, FXS.zerogrid, x, y, 330, t * 0.7, fade * 0.8); disc(g, FXS.zerogrid, x, y, r, -t * 0.25, fade * 0.3); }
        const pulse = 1 + ((z.p * 3) % 1 < 0.15 ? 0.3 : 0);
        g.font = `900 ${Math.round(120 * pulse)}px "Courier New", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = fade;
        for (const [ox, c] of [[-4, '#ff2d86'], [4, '#2de2e6'], [0, '#eafcff']]) { g.fillStyle = c; g.fillText(String(n), x + ox * (Math.sin(t * 40) > 0 ? 1 : 0.3), y - 150); }
        g.globalAlpha = 1; break;
      }
      case 'decoy': {                              // 誘餌：吸引範圍圈 + 鈔票堆
        g.strokeStyle = 'rgba(255,215,107,.55)'; g.lineWidth = 2; g.setLineDash([10, 8]); g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, t * 0.6, t * 0.6 + TAU); g.stroke(); g.setLineDash([]);
        g.fillStyle = `rgba(255,215,107,${0.05 + 0.05 * Math.sin(t * 6)})`; g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.fill();
        const dim = FXS.decoy || FXS.pk_c, dw = 34 + Math.sin(t * 8) * 2;
        if (dim) { const dh = dw * dim.height / dim.width; g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x, y + 4, 15, 5, 0, 0, TAU); g.fill(); g.drawImage(dim, x - dw / 2, y - dh + 8, dw, dh); }
        if (z.p > 0.75) { g.strokeStyle = '#ff5a6b'; g.lineWidth = 2; g.beginPath(); g.arc(x, y - 6, 22 * (1 - (z.p - 0.75) * 4) + 6, 0, TAU); g.stroke(); }
        break;
      }
      case 'wokguard': if (FXS.gm_guard && !z.aux) {     // 鍋妹：守護範圍（站在裡面的隊友減傷）
        disc(g, FXS.gm_guard, x, y, r, t * 0.15, 0.13 + 0.03 * Math.sin(t * 2));
        g.strokeStyle = 'rgba(255,170,70,.5)'; g.lineWidth = 2; g.setLineDash([12, 10]); g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, t * 0.4, t * 0.4 + TAU); g.stroke(); g.setLineDash([]);
        break;
      } else break;
      case 'wokhold': if (FXS.gm_taunt) {             // 鍋蓋堅守：憤怒音波一圈圈往外擴，腳下亮起鍋蓋紋
        const fade = Math.min(1, z.p * 12, (1 - z.p) * 5);
        for (let i = 0; i < 3; i++) { const q = (t * 0.9 + i / 3) % 1; disc(g, FXS.gm_taunt, x, y, Math.min(r, 300) * (0.25 + 0.75 * q), t * 0.6 + i, fade * (1 - q) * 0.9); }
        if (FXS.gm_guard) disc(g, FXS.gm_guard, x, y, 78 + Math.sin(t * 10) * 4, -t * 1.6, fade * 0.85);
        break;
      } else break;
      case 'wokdome': {                            // 銅牆鐵鍋：地面的鍋蓋紋（鍋體畫在角色之上）
        const fade = Math.min(1, z.p * 8, (1 - z.p) * 6);
        g.fillStyle = `rgba(20,24,34,${0.28 * fade})`; g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.fill();
        if (FXS.gm_guard) disc(g, FXS.gm_guard, x, y, r * 1.02, t * 0.25, fade * 0.5);
        g.strokeStyle = `rgba(255,190,90,${0.9 * fade})`; g.lineWidth = 4; g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.stroke();
        break;
      }
      case 'wokfeast': if (FXS.gm_bigwok) {          // 大鍋快炒：腳下出現一口翻炒中的巨大鐵鍋
        const grow = Math.min(1, z.p * 5), ease = 1 - (1 - grow) * (1 - grow), fade = Math.min(1, (1 - z.p) * 5);
        disc(g, FXS.gm_bigwok, x, y, r * ease, t * (2 + z.p * 9), fade);
        g.globalCompositeOperation = 'lighter'; if (FXS.dragonring) disc(g, FXS.dragonring, x, y, r * 1.05 * ease, -t * 5, fade * 0.3); g.globalCompositeOperation = 'source-over';
        break;
      } else break;
      case 'wardbubble': if (FXS.yx_circle) { disc(g, FXS.yx_circle, x, y, 58 * Math.min(1, z.p * 5), t * 2, Math.min(1, (1 - z.p) * 3) * 0.9); break; } else break;
      case 'aegis': if (FXS.yx_circle) {              // 不落之燈：腳下的守護陣 + 背後的守護之翼（畫在角色後面）
        const fade = Math.min(1, z.p * 20, (1 - z.p) * 8);
        disc(g, FXS.yx_circle, x, y, 50, t * 0.9, fade * 0.8);
        if (FXS.yx_wings) { const im = FXS.yx_wings, flap = 1 + Math.sin(t * 4 + z.id) * 0.08, w = 132 * flap, h = 132 * im.height / im.width; g.globalAlpha = fade * 0.9; g.drawImage(im, x - w / 2, y - 66 - h / 2 + Math.sin(t * 4 + z.id) * 2, w, h); g.globalAlpha = 1; }
        break;
      } else break;
      case 'nightowl': {                           // 永夜守望：夜幕降下，巨大的守護陣在地面展開
        const fade = Math.min(1, z.p * 6, (1 - z.p) * 4);
        g.fillStyle = `rgba(6,14,34,${0.45 * fade})`; g.beginPath(); g.ellipse(x, y, 320, 320 * 0.86, 0, 0, TAU); g.fill();
        if (FXS.yx_circle) { const grow = Math.min(1, z.p * 3); disc(g, FXS.yx_circle, x, y, 300 * (1 - (1 - grow) * (1 - grow)), t * 0.35, fade * 0.8); disc(g, FXS.yx_circle, x, y, 120, -t * 0.9, fade * 0.7); }
        break;
      }
      // ── 老劉的分支技能 ──
      case 'iaistance': if (FXS.ll_iaistance) {      // 拔刀斬：腳下的劍印收束、發光
        const k1 = Math.min(1, z.p / 0.75), fade = z.p < 0.75 ? 1 : Math.max(0, (1 - z.p) / 0.25);
        g.globalCompositeOperation = 'lighter'; disc(g, FXS.ll_iaistance, x, y, r * (1.5 - 0.5 * k1), -t * 1.5, fade * (0.55 + 0.45 * k1)); g.globalCompositeOperation = 'source-over';
        break;
      } else break;
      case 'swordring': if (FXS.ll_swordring) {      // 劍舞：環繞旋轉的劍環
        const fade = Math.min(1, z.p * 10, (1 - z.p) * 8);
        disc(g, FXS.ll_swordring, x, y, r * Math.min(1, 0.4 + z.p * 6), t * 9, fade * 0.95);
        g.globalCompositeOperation = 'lighter'; disc(g, FXS.ll_swordring, x, y, r * 0.62, -t * 6, fade * 0.35); g.globalCompositeOperation = 'source-over';
        break;
      } else break;
      case 'swordburst': if (FXS.ll_swordburst) {    // 劍舞收招：劍氣向外炸開
        const e1 = 1 - (1 - z.p) * (1 - z.p);
        g.globalCompositeOperation = 'lighter'; disc(g, FXS.ll_swordburst, x, y, r * (0.35 + 0.8 * e1), z.id, Math.min(1, (1 - z.p) * 1.8)); g.globalCompositeOperation = 'source-over';
        break;
      } else break;
      case 'frostring': if (FXS.sub_frostring) { disc(g, FXS.sub_frostring, x, y, r * (0.35 + 0.85 * Math.min(1, z.p * 1.6)), z.id, Math.min(1, (1 - z.p) * 2.2)); break; } else break;
      case 'wokclang': case 'lampburst': case 'drumhit': case 'thunderbolt': break;
      case 'aura': {                               // 增幅光環
        g.fillStyle = 'rgba(255,138,47,.06)'; g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(255,170,80,.6)'; g.lineWidth = 2; g.setLineDash([14, 10]); g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, -t * 0.5, -t * 0.5 + TAU); g.stroke(); g.setLineDash([]);
        break;
      }
      case 'mine': if (FXS.mine) {
        const mw = 21, mh = mw * FXS.mine.height / FXS.mine.width;
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x, y + 3, 10, 4, 0, 0, TAU); g.fill();
        g.drawImage(FXS.mine, x - mw / 2, y - mh / 2 - 1, mw, mh);
        if (z.p > 0.02 && Math.sin(t * 10 + z.id) > 0) { g.fillStyle = '#b9fffb'; g.beginPath(); g.arc(x, y - 2, 1.8, 0, TAU); g.fill(); }
        break;
      }
      // eslint-disable-next-line no-fallthrough
      case 'mine_old': {
        const armed = z.p > 0.02;
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x, y + 2, 9, 4, 0, 0, TAU); g.fill();
        g.fillStyle = '#1f3a2f'; g.strokeStyle = '#07080c'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(x, y, 8, 5.5, 0, 0, TAU); g.fill(); g.stroke();
        g.fillStyle = '#2d5a48'; g.beginPath(); g.ellipse(x, y - 1.5, 5, 3, 0, 0, TAU); g.fill();
        const on = armed && Math.sin(t * 10 + z.id) > 0;
        g.fillStyle = on ? '#5cf0ee' : '#1b6f6e'; if (on) { g.shadowColor = '#5cf0ee'; g.shadowBlur = 8; } g.beginPath(); g.arc(x, y - 2, 1.8, 0, TAU); g.fill(); g.shadowBlur = 0;
        break;
      }
      case 'rune': case 'runebig': case 'seal': if (FXS.circle) {
        const im = FXS.circle, al = z.on ? 0.95 * (1 - Math.max(0, z.p - 0.8) * 5) : z.dp * 0.5;
        g.save(); g.translate(x, y); g.scale(1, 0.86); g.globalAlpha = Math.max(0, al) * 0.16; g.fillStyle = '#e0142d'; g.beginPath(); g.arc(0, 0, r * (z.on ? 1 : z.dp), 0, TAU); g.fill();
        g.globalAlpha = Math.max(0, al) * (r > 300 ? 0.4 : 1); g.rotate((t * (k === 'seal' ? 0.25 : 0.6) + z.id) % TAU); g.drawImage(im, -r, -r, r * 2, r * 2); g.restore(); break;
      } magicCircle(g, x, y, r, t * (k === 'seal' ? 0.5 : 1.2) + z.id, k === 'seal' ? '#ff3d6e' : '#2de2e6', z.on ? 0.8 * (1 - Math.max(0, z.p - 0.8) * 5) : z.dp * 0.5, k !== 'rune'); break;
      case 'blackhole': if (FXS.blackhole) {             // 黑洞：旋轉的吸積盤 + 被吸進去的數字
        const fade = Math.min(1, z.p * 10, (1 - z.p) * 6);
        disc(g, FXS.blackhole, x, y, r * 1.15, t * 2.6 + z.id, fade);
        g.font = '900 13px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
        for (let i = 0; i < 14; i++) { const k2 = (t * 0.55 + i / 14) % 1, a = i * 2.4 + t * 2.2 + k2 * 5, d = r * (1.05 - k2); g.globalAlpha = fade * Math.min(1, k2 * 4) * (1 - k2 * 0.5); g.fillStyle = i % 3 ? '#7dffb0' : '#eafff4'; g.fillText(String((i * 7 + z.id) % 10), x + Math.cos(a) * d, y + Math.sin(a) * d * 0.86); }
        g.globalAlpha = 1; break;
      }
      // eslint-disable-next-line no-fallthrough
      case 'blackhole_old': {
        const gr = g.createRadialGradient(x, y, 4, x, y, r); gr.addColorStop(0, 'rgba(0,0,0,.95)'); gr.addColorStop(0.35, 'rgba(30,8,60,.75)'); gr.addColorStop(1, 'rgba(120,60,255,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.fill();
        g.strokeStyle = '#b56bff'; g.lineWidth = 2.5; for (let i = 0; i < 3; i++) { g.globalAlpha = 0.7 - i * 0.2; g.beginPath(); g.ellipse(x, y, r * (0.3 + i * 0.22), r * (0.3 + i * 0.22) * 0.86, 0, t * (5 - i) + i, t * (5 - i) + i + 4); g.stroke(); } g.globalAlpha = 1;
        break;
      }
      case 'fire': case 'grill': case 'dragonfire': if (FXS.flame) {   // 火焰區域：燃燒的地面 + 一簇簇火焰
        const fade = Math.min(1, z.p * 12, (1 - z.p) * 6), gnd = k === 'grill' ? FXS.coalground || FXS.fireground : FXS.fireground;
        if (gnd) disc(g, gnd, x, y, r, z.id * 1.7, fade * (r > 200 ? 0.5 : 0.8));      // 大範圍的火海畫淡一點，才看得到底下的敵人
        if (k === 'dragonfire' && FXS.dragonring) disc(g, FXS.dragonring, x, y, r * 0.98, -t * (r > 300 ? 0.9 : 1.5) + z.id, fade * (r > 300 ? 0.8 : 1));
        const fl = FXS.flame, cw = fl.width / 4, n = Math.max(4, Math.min(r > 300 ? 16 : 20, Math.round(r / 13)));
        for (let i = 0; i < n; i++) {
          const a = i * 2.39996 + z.id, d = r * 0.86 * Math.sqrt((i + 0.5) / n), fx = x + Math.cos(a) * d, fy = y + Math.sin(a) * d * 0.86;
          const sz = (24 + (i * 37 % 16)) * (r > 300 ? 1.25 : 1) * fade, fh = sz * fl.height / cw;
          g.drawImage(fl, ((Math.floor(t * 9) + i) & 3) * cw, 0, cw, fl.height, fx - sz / 2, fy - fh * 0.9, sz, fh);
        }
        if (k === 'grill') { g.fillStyle = '#2a2d35'; g.strokeStyle = '#07080c'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x - 18, y - 14, 36, 12, 3); g.fill(); g.stroke(); g.strokeStyle = 'rgba(93,255,157,.6)'; g.lineWidth = 2; g.setLineDash([8, 6]); g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, t, t + TAU); g.stroke(); g.setLineDash([]); }
        if (k === 'dragonfire') { g.strokeStyle = 'rgba(255,170,80,.6)'; g.lineWidth = 2; g.setLineDash([12, 8]); g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, -t, -t + TAU); g.stroke(); g.setLineDash([]); }
        break;
      }
      // eslint-disable-next-line no-fallthrough
      case 'fire_old': case 'grill_old': {
        const gr = g.createRadialGradient(x, y, 0, x, y, r); const fa = r > 250 ? 0.4 : 1; gr.addColorStop(0, `rgba(255,140,40,${0.34 * fa})`); gr.addColorStop(0.7, `rgba(255,80,20,${0.2 * fa})`); gr.addColorStop(1, 'rgba(255,60,10,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.fill();
        g.globalCompositeOperation = 'lighter';
        const n = Math.min(r > 250 ? 16 : 26, Math.round(r / 9));
        for (let i = 0; i < n; i++) { const a = i * 2.4 + z.id, d = r * 0.85 * Math.sqrt(((i * 37) % 100) / 100), fl = (t * 1.6 + i * 0.37) % 1; g.fillStyle = `rgba(255,${150 - fl * 90},40,${0.5 * (1 - fl)})`; g.beginPath(); g.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.86 - fl * 24, 6 * (1 - fl) + 2, 9 * (1 - fl) + 2, 0, 0, TAU); g.fill(); }
        g.globalCompositeOperation = 'source-over';
        if (k === 'grill') { g.fillStyle = '#2a2d35'; g.strokeStyle = '#07080c'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x - 18, y - 14, 36, 12, 3); g.fill(); g.stroke(); g.strokeStyle = '#59606e'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 13, y - 2); g.lineTo(x - 16, y + 10); g.moveTo(x + 13, y - 2); g.lineTo(x + 16, y + 10); g.stroke(); g.strokeStyle = 'rgba(93,255,157,.55)'; g.lineWidth = 2; g.setLineDash([8, 6]); g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, t, t + TAU); g.stroke(); g.setLineDash([]); }
        break;
      }
      case 'heal': { g.fillStyle = 'rgba(93,255,157,.12)'; g.strokeStyle = 'rgba(93,255,157,.6)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.fill(); g.setLineDash([10, 8]); g.stroke(); g.setLineDash([]); g.fillStyle = '#5dff9d'; for (let i = 0; i < 6; i++) { const a = i * 1.05 + t * 0.6, yy = (t * 30 + i * 13) % 40; g.globalAlpha = 1 - yy / 40; g.fillRect(x + Math.cos(a) * r * 0.6 - 1, y + Math.sin(a) * r * 0.5 - yy - 4, 2, 8); g.fillRect(x + Math.cos(a) * r * 0.6 - 4, y + Math.sin(a) * r * 0.5 - yy - 1, 8, 2); } g.globalAlpha = 1; break; }
      case 'garbage': if (FXS.garbageground) { disc(g, FXS.garbageground, x, y, r * 1.05, t * 0.5, Math.min(1, z.p * 10, (1 - z.p) * 6) * 0.92); break; }
      // eslint-disable-next-line no-fallthrough
      case 'garbage_old': { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(110,140,50,.34)'); gr.addColorStop(0.8, 'rgba(70,90,40,.24)'); gr.addColorStop(1, 'rgba(60,80,30,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.fill(); for (let i = 0; i < 16; i++) { const a = i * 2.4 + t * 0.4, d = r * 0.9 * (((i * 53) % 100) / 100); g.fillStyle = ['#1d1f25', '#8a6a44', '#c9c2a8', '#9dff3c'][i % 4]; g.globalAlpha = 0.7; g.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.86 + Math.sin(t * 3 + i) * 3, 7, 5); } g.globalAlpha = 1; break; }
      case 'whirl': { const wim = z.aux ? tinted('whirl', '#dfe8f5') : FXS.whirl; if (wim) { g.save(); g.translate(x, y - 14); g.scale(1, 0.8); g.rotate(t * 13); g.globalAlpha = Math.min(1, z.p * 14, (1 - z.p) * 8) * (z.aux ? 0.7 : 0.95); g.drawImage(wim, -r, -r, r * 2, r * 2); g.rotate(-t * 22); g.globalAlpha *= 0.35; g.drawImage(wim, -r * 0.62, -r * 0.62, r * 1.24, r * 1.24); g.restore(); g.globalAlpha = 1; break; } }
      // eslint-disable-next-line no-fallthrough
      case 'whirl_old': { g.globalCompositeOperation = 'lighter'; g.strokeStyle = z.aux ? '#dfe8f5' : '#ffd0a0'; g.lineWidth = z.aux ? 3 : 7; for (let i = 0; i < 4; i++) { g.globalAlpha = 0.5; g.beginPath(); g.ellipse(x, y - 14, r * (0.55 + (i % 2) * 0.35), r * (0.55 + (i % 2) * 0.35) * 0.8, 0, t * 14 + i * 1.57, t * 14 + i * 1.57 + 1.1); g.stroke(); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; break; }
      case 'bell': if (FXS.mandala) {                  // 萬佛朝宗：金色蓮花法陣展開，巨掌從天而降
        const R = 300, grow = Math.min(1, z.p * 3.2), ease = 1 - (1 - grow) * (1 - grow), fade = Math.min(1, (1 - z.p) * 3);
        disc(g, FXS.mandala, x, y, R * ease, t * 0.5, fade);
        g.globalCompositeOperation = 'lighter'; g.strokeStyle = '#ffd76b'; g.lineWidth = 6; g.globalAlpha = fade * 0.5;
        const rr = r * Math.min(1, z.p * 1.6); g.beginPath(); g.ellipse(x, y, rr, rr * 0.86, 0, 0, TAU); g.stroke(); g.globalCompositeOperation = 'source-over';
        if (FXS.palm && z.p < 0.6) { const k2 = Math.min(1, z.p / 0.22), sz = 250 * (1.7 - 0.7 * k2), ph = sz * FXS.palm.height / FXS.palm.width; g.globalAlpha = Math.min(1, k2 * 1.5) * Math.min(1, (0.6 - z.p) * 6); g.drawImage(FXS.palm, x - sz / 2, y - ph / 2 - 30 - (1 - k2) * 220, sz, ph); }
        g.globalAlpha = 1; break;
      }
      // eslint-disable-next-line no-fallthrough
      case 'bell_old': { g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 3; i++) { const rr = r * Math.min(1, z.p * 1.3 + i * 0.12); g.strokeStyle = '#ffd76b'; g.globalAlpha = (1 - z.p) * 0.6; g.lineWidth = 10 - i * 3; g.beginPath(); g.ellipse(x, y, rr, rr * 0.86, 0, 0, TAU); g.stroke(); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; break; }
      case 'mark': case 'airstrike': {
        const col = k === 'mark' ? '#ff5a6b' : '#ffb52f', pu = k === 'airstrike' ? z.dp : 1;
        if (k === 'airstrike' && z.on) break;
        g.strokeStyle = col; g.lineWidth = 2; g.globalAlpha = 0.75; g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.stroke();
        g.fillStyle = col; g.globalAlpha = 0.12 + 0.18 * pu; g.beginPath(); g.ellipse(x, y, r * pu, r * pu * 0.86, 0, 0, TAU); g.fill();
        g.globalAlpha = 0.8; g.beginPath(); g.moveTo(x - r, y); g.lineTo(x - r * 0.7, y); g.moveTo(x + r, y); g.lineTo(x + r * 0.7, y); g.moveTo(x, y - r * 0.86); g.lineTo(x, y - r * 0.6); g.moveTo(x, y + r * 0.86); g.lineTo(x, y + r * 0.6); g.stroke(); g.globalAlpha = 1;
        break;
      }
      case 'e_log': {                              // 替身木樁
        const im = FXS.sub_log; if (im) { const h = 86, w = h * im.width / im.height, k = Math.min(1, (1 - z.p) * 5); g.globalAlpha = k; g.drawImage(im, x - w / 2, y - h + 14, w, h); g.globalAlpha = 1; }
        break;
      }
      case 'e_web': {                              // 蜘蛛網：預警圈裡畫出放射狀的網
        g.save(); g.translate(x, y); g.scale(1, 0.86);
        g.fillStyle = 'rgba(235,235,225,.12)'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
        g.strokeStyle = `rgba(245,245,235,${0.35 + 0.5 * z.dp})`; g.lineWidth = 1.6;
        for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(i * TAU / 8) * r, Math.sin(i * TAU / 8) * r); g.stroke(); }
        for (let k = 1; k <= 3; k++) { g.beginPath(); for (let i = 0; i <= 8; i++) { const rr = r * k / 3 * (i % 2 ? 0.92 : 1), px = Math.cos(i * TAU / 8) * rr, py = Math.sin(i * TAU / 8) * rr; i ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); }
        g.restore();
        break;
      }
      case 'e_caltrop': {                          // 撒菱：一片小小的鐵蒺藜
        g.save(); g.translate(x, y);
        g.fillStyle = 'rgba(60,40,20,.18)'; g.beginPath(); g.ellipse(0, 0, r, r * 0.86, 0, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(200,150,90,.7)'; g.lineWidth = 1.5; g.setLineDash([5, 6]); g.beginPath(); g.ellipse(0, 0, r, r * 0.86, 0, 0, TAU); g.stroke(); g.setLineDash([]);
        const fade = z.on ? Math.min(1, (1 - z.p) * 8) : z.dp;
        for (let i = 0; i < 16; i++) { const a = i * 2.4, d = r * (0.2 + 0.7 * ((i * 53 % 17) / 17)), px = Math.cos(a) * d, py = Math.sin(a) * d * 0.86; g.fillStyle = `rgba(70,74,84,${fade})`; g.beginPath(); g.moveTo(px, py - 7); g.lineTo(px + 6, py + 4); g.lineTo(px - 6, py + 4); g.closePath(); g.fill(); g.fillStyle = `rgba(210,215,225,${fade})`; g.fillRect(px - 1, py - 6, 2, 5); }
        g.restore();
        break;
      }
      case 'cyclone': if (FXS.sub_cyclone) {            // 副武器・旋風陣：手繪旋風（左右翻面 + 搖擺做出旋轉感），地上一圈吸力範圍
        const im = FXS.sub_cyclone, fade = Math.min(1, z.p * 8, (1 - z.p) * 6), h = r * 1.7, w = h * im.width / im.height, flip = Math.sin(t * 16 + z.id) >= 0 ? 1 : -1;
        g.fillStyle = `rgba(150,235,215,${0.14 * fade})`; g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.fill();
        g.strokeStyle = `rgba(190,255,240,${0.55 * fade})`; g.lineWidth = 2; g.setLineDash([9, 9]); g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, -t * 3, -t * 3 + TAU); g.stroke(); g.setLineDash([]);
        g.save(); g.translate(x + Math.sin(t * 9 + z.id) * 4, y + 10); g.rotate(Math.sin(t * 5 + z.id) * 0.07); g.scale(flip * (0.92 + 0.08 * Math.sin(t * 16)), 1); g.globalAlpha = fade * 0.95; g.drawImage(im, -w / 2, -h, w, h); g.restore(); g.globalAlpha = 1;
        break;
      }
      // eslint-disable-next-line no-fallthrough
      case 'e_tornado': case 'cyclone_old': {                          // 龍捲風：一圈圈旋轉的弧線，往上變寬
        g.save(); g.translate(x, y);
        if (!z.on) { g.strokeStyle = 'rgba(200,255,240,.8)'; g.lineWidth = 2.5; g.setLineDash([10, 8]); g.beginPath(); g.ellipse(0, 0, r, r * 0.86, 0, 0, TAU); g.stroke(); g.setLineDash([]); }
        else {
          g.fillStyle = 'rgba(180,240,225,.16)'; g.beginPath(); g.ellipse(0, 0, r, r * 0.86, 0, 0, TAU); g.fill();
          g.lineCap = 'round';
          for (let i = 0; i < 7; i++) {
            const yy = -i * 22, rw = r * (0.35 + i * 0.13), a0 = t * (7 - i * 0.5) + i * 1.1;
            g.strokeStyle = `rgba(${215 - i * 6},255,${245 - i * 4},${0.75 - i * 0.07})`; g.lineWidth = 5 - i * 0.3;
            g.beginPath(); g.ellipse(Math.sin(t * 3 + i) * 6, yy, rw, rw * 0.3, 0, a0, a0 + 4.2); g.stroke();
          }
        }
        g.restore();
        break;
      }
      case 'spore': if (FXS.sub_sporecloud) {          // 副武器・孢子雲：兩層反向慢轉的手繪毒雲，外圈標出範圍
        const im = FXS.sub_sporecloud, fade = Math.min(1, z.p * 10, (1 - z.p) * 6), pu = 1 + Math.sin(t * 2.4 + z.id) * 0.05;
        g.fillStyle = `rgba(70,110,30,${0.22 * fade})`; g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.fill();
        disc(g, im, x, y, r * 1.08 * pu, t * 0.35 + z.id, fade * 0.8); disc(g, im, x, y - 6, r * 0.72 / pu, -t * 0.55 + z.id * 2, fade * 0.7);
        g.strokeStyle = `rgba(190,245,90,${0.7 * fade})`; g.lineWidth = 2; g.setLineDash([8, 8]); g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, t * 0.5, t * 0.5 + TAU); g.stroke(); g.setLineDash([]);
        break;
      }
      // eslint-disable-next-line no-fallthrough
      case 'e_fog': case 'spore_old': {                              // 毒霧：預警時是虛線圈，成形後是一團翻滾的綠霧
        if (!z.on) {
          g.strokeStyle = 'rgba(150,230,80,.85)'; g.lineWidth = 2.5; g.setLineDash([12, 8]); g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.stroke(); g.setLineDash([]);
          g.fillStyle = 'rgba(120,210,60,.16)'; g.beginPath(); g.ellipse(x, y, r * z.dp, r * z.dp * 0.86, 0, 0, TAU); g.fill();
        } else {
          const tt = t, fade = Math.min(1, (1 - z.p) * 6);
          g.fillStyle = `rgba(60,110,30,${0.28 * fade})`; g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.fill();
          for (let i = 0; i < 9; i++) {
            const a = i * 0.7 + tt * (0.25 + (i % 3) * 0.1), d = r * (0.25 + 0.45 * ((i * 37 % 10) / 10)), bx = x + Math.cos(a) * d, by = y + Math.sin(a) * d * 0.86, br = r * (0.42 + 0.12 * Math.sin(tt * 1.3 + i));
            const gr = g.createRadialGradient(bx, by, 0, bx, by, br); gr.addColorStop(0, `rgba(150,235,70,${0.5 * fade})`); gr.addColorStop(0.6, `rgba(130,70,190,${0.3 * fade})`); gr.addColorStop(1, 'rgba(90,160,50,0)');
            g.fillStyle = gr; g.beginPath(); g.arc(bx, by, br, 0, TAU); g.fill();
          }
          g.strokeStyle = `rgba(170,245,90,${0.9 * fade})`; g.lineWidth = 3; g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.stroke();
        }
        break;
      }
      case 'e_warn': case 'e_slam': {
        const col = k === 'e_warn' ? '255,60,60' : '255,197,61';
        g.fillStyle = `rgba(${col},.14)`; g.strokeStyle = `rgba(${col},.85)`; g.lineWidth = 2.5;
        g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); g.fill(); g.stroke();
        g.fillStyle = `rgba(${col},.30)`; g.beginPath(); g.ellipse(x, y, r * z.dp, r * z.dp * 0.86, 0, 0, TAU); g.fill();
        break;
      }
    }
  }
  // 分支技能專屬特效（src/fx/pack_*.js）：每次都包在 save/restore 裡，避免狀態外洩
  packDraw(fn, g, o, t, tx) {
    g.save(); if (tx) g.translate(tx[0], tx[1]);
    try { fn(g, o, t, this.H || (this.H = { FXS, disc, tinted, TAU, fx: this.fx })); } finally { g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.shadowBlur = 0; }
  }
  beam(g, z, t) {
    const k = ZONE_KINDS[z.k], ca = Math.cos(z.a), sa = Math.sin(z.a);
    if (FX_BEAM[k]) return this.packDraw(FX_BEAM[k], g, z, t);
    if (k === 'dashtrail') {                       // 二段衝鋒斬：衝刺殘影，沿路徑延伸後淡出
      const im = FXS.ll_dashtrail; if (!im) return;
      const grow = Math.min(1, z.p / 0.55), fade = Math.min(1, (1 - z.p) * 2.8), L = z.len * grow + 60, h = z.w * (z.aux ? 1.25 : 1);
      g.save(); g.translate(z.x, z.y); g.rotate(z.a); g.globalCompositeOperation = 'lighter'; g.globalAlpha = fade; g.drawImage(im, -30, -h / 2, L, h); g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      return;
    }
    if (k === 'skyblade') {                       // 天穹十字斬：先預警，再一道巨大光刃劈下
      g.save(); g.translate(z.x, z.y); g.rotate(z.a);
      if (!z.on) { g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(120,240,255,${0.10 + 0.25 * z.dp})`; g.fillRect(0, -z.w / 2 * z.dp, z.len, z.w * z.dp); g.fillStyle = 'rgba(230,255,255,.8)'; g.fillRect(0, -1.5, z.len, 3); }
      else {
        const k2 = Math.min(1, (z.p - z.dp * 0 ) ), fade = Math.min(1, (1 - z.p) * 3.2), im = FXS.evo_skyblade, slam = Math.min(1, (1 - fade) * 6 + 0.25);
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = fade;
        g.fillStyle = 'rgba(80,230,255,.14)'; g.fillRect(0, -z.w * 0.6, z.len, z.w * 1.2); if (fade > 0.8) { g.fillStyle = `rgba(255,255,255,${(fade - 0.8) * 3})`; g.fillRect(0, -z.w * 0.5, z.len, z.w); }
        if (im) { g.rotate(-Math.PI / 2); g.globalCompositeOperation = 'source-over'; g.drawImage(im, -z.w * 0.75, 0, z.w * 1.5, z.len * slam); }
        else { g.fillStyle = '#e8ffff'; g.fillRect(0, -z.w / 4, z.len, z.w / 2); }
      }
      g.restore(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      return;
    }
    if (k === 'e_arc') {                             // 電弧：預警時是閃爍的細線，通電後是一條亂跳的粗閃電
      g.save(); g.translate(z.x, z.y); g.rotate(z.a); g.lineCap = 'round'; g.lineJoin = 'round';
      if (!z.on) { g.strokeStyle = `rgba(255,230,90,${0.35 + 0.45 * (Math.sin(t * 28) > 0 ? 1 : 0.2)})`; g.lineWidth = 2; g.setLineDash([8, 10]); g.beginPath(); g.moveTo(0, 0); g.lineTo(z.len, 0); g.stroke(); g.setLineDash([]); }
      else {
        g.globalCompositeOperation = 'lighter';
        for (const [lw, col] of [[12, 'rgba(160,90,255,.35)'], [5, 'rgba(255,235,120,.9)'], [2, '#ffffff']]) {
          g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(0, 0);
          const n = Math.max(4, Math.round(z.len / 34)), seed = Math.floor(t * 18);
          for (let i = 1; i < n; i++) { const h = Math.sin((i * 12.9898 + seed * 78.233) * 43758.5453) * 43758.5453; g.lineTo(z.len * i / n, ((h - Math.floor(h)) - 0.5) * 30); }
          g.lineTo(z.len, 0); g.stroke();
        }
      }
      g.restore(); g.globalCompositeOperation = 'source-over';
      return;
    }
    if (k === 'e_beam') {
      g.save(); g.translate(z.x, z.y); g.rotate(z.a);
      if (!z.on) { g.fillStyle = 'rgba(255,60,60,.13)'; g.fillRect(0, -z.w / 2, z.len, z.w); g.strokeStyle = 'rgba(255,60,60,.8)'; g.lineWidth = 1.5; g.setLineDash([10, 8]); g.strokeRect(0, -z.w / 2, z.len, z.w); g.setLineDash([]); g.fillStyle = 'rgba(255,60,60,.35)'; g.fillRect(0, -z.w / 2 * z.dp, z.len, z.w * z.dp); }
      else { g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,50,80,.6)'; g.fillRect(0, -z.w / 2, z.len, z.w); g.fillStyle = '#ffe0e6'; g.fillRect(0, -z.w / 6, z.len, z.w / 3); }
      g.restore(); g.globalCompositeOperation = 'source-over';
      return;
    }
    const big = z.aux === 1, fl = 0.85 + Math.sin(t * 50) * 0.15;
    g.save(); g.translate(z.x, z.y); g.rotate(z.a); g.globalCompositeOperation = 'lighter';
    const fade = Math.min(1, (1 - z.p) * 6, z.p * 30 + 0.3);
    const gw = z.w * (big ? 0.7 : 0.9);
    const gr = g.createLinearGradient(0, -gw, 0, gw);
    if (big) { gr.addColorStop(0, 'rgba(160,80,255,0)'); gr.addColorStop(0.25, 'rgba(150,90,255,.4)'); gr.addColorStop(0.4, 'rgba(60,230,230,.6)'); gr.addColorStop(0.5, 'rgba(235,255,255,.9)'); gr.addColorStop(0.6, 'rgba(110,255,170,.6)'); gr.addColorStop(0.75, 'rgba(60,230,230,.4)'); gr.addColorStop(1, 'rgba(160,80,255,0)'); }
    else { gr.addColorStop(0, 'rgba(45,226,230,0)'); gr.addColorStop(0.35, 'rgba(45,226,230,.6)'); gr.addColorStop(0.5, 'rgba(240,255,255,.95)'); gr.addColorStop(0.65, 'rgba(45,226,230,.6)'); gr.addColorStop(1, 'rgba(45,226,230,0)'); }
    const hw = z.w * (big ? 0.7 : 0.9) * fl;
    g.globalAlpha = fade * (big ? 0.85 : 1); g.fillStyle = gr; g.fillRect(0, -hw, z.len, hw * 2);
    g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(0, 0, Math.min(26, z.w * 0.6) * fl, 0, TAU); g.fill();
    g.restore(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    this.fx.light(z.x + ca * z.len * 0.5, z.y + sa * z.len * 0.5, z.len * 0.6, 0.05);
    if (Math.random() < 0.5) this.fx.spark(z.x + ca * z.len * Math.random(), z.y + sa * z.len * Math.random(), 1, big ? '#b9fffb' : '#2de2e6', 80, 0.3, 2.5);
  }

  // ───────── 子彈 ─────────
  proj(g, p, t) {
    const k = PROJ_KINDS[p.k];
    let x = p.x, y = p.y;
    if (k === 'grenade' || k === 'molotov' || (p.aux > 0 && (k === 'missile' || k === 'baseball'))) {       // 拋物線
      let lb = this.lobs.get(p.id);
      if (!lb) { lb = { t0: t }; this.lobs.set(p.id, lb); }
      lb.live = true;
      const pr = clamp((t - lb.t0) / Math.max(0.1, p.aux / 100), 0, 1);
      g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x, y, 6, 3, 0, 0, TAU); g.fill();
      y -= Math.sin(pr * Math.PI) * 70 + (k === 'baseball' ? (1 - pr) * 300 : 0);
    }
    if (FX_PROJ[k]) return this.packDraw(FX_PROJ[k], g, p, t, [x, y]);
    g.save(); g.translate(x, y);
    if (k === 'fist' && FXS.evo_fist) {            // 殘影巨拳：aux 0 一般 / 1 重拳 / 2 寶具收尾巨拳
      const im = FXS.evo_fist, w = [70, 112, 220][p.aux] || 70, h = w * im.height / im.width;
      g.rotate(p.a); if (Math.cos(p.a) < 0) g.scale(1, -1); g.globalAlpha = 0.88; g.drawImage(im, -w * 0.62, -h / 2, w, h); g.globalAlpha = 1; g.restore(); return;
    }
    if (k === 'thunderball' && FXS.evo_thunderball) { // 雷光彗星：aux 1 = 寶具的巨大雷球
      const im = FXS.evo_thunderball, w = p.aux ? 220 : 110, h = w * im.height / im.width;
      g.rotate(p.a); if (Math.cos(p.a) < 0) g.scale(1, -1); g.shadowColor = '#9fd8ff'; g.shadowBlur = 16; g.drawImage(im, -w * 0.8, -h / 2, w, h); g.shadowBlur = 0; g.restore(); return;
    }
    const sp = PSPR[k], sim = sp && (sp[3] ? tinted(sp[0], sp[3]) : FXS[sp[0]]);
    if (sim) {                                    // 圖片子彈
      const w = sp[1], h = w * sim.height / sim.width;
      g.rotate(sp[2] === 'spin' ? t * 14 + p.id : sp[2] === 'aim' ? p.a : 0);
      g.drawImage(sim, -w / 2, -h / 2, w, h); g.restore(); return;
    }
    switch (k) {
      case 'gatling': case 'bullet': case 'pistol': case 'dronebolt': case 'revolver': {
        const len = k === 'revolver' ? 26 : k === 'gatling' ? 16 : 12, col = k === 'pistol' ? '#bff4ff' : k === 'dronebolt' ? '#2de2e6' : '#ffe69a';
        g.rotate(p.a); g.globalCompositeOperation = 'lighter';
        g.strokeStyle = col; g.lineWidth = k === 'revolver' ? 4 : 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-len, 0); g.lineTo(0, 0); g.stroke();
        g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-len * 0.4, 0); g.lineTo(0, 0); g.stroke();
        break;
      }
      case 'knife': case 'cleaver': case 'blade': {
        g.rotate(k === 'knife' ? p.a : t * 18 + p.id);
        if (k === 'cleaver') { g.fillStyle = '#4a2c19'; g.fillRect(-9, -1.5, 7, 3); g.fillStyle = '#c7ccd4'; g.strokeStyle = '#3a3f49'; g.lineWidth = 1; g.beginPath(); g.roundRect(-2, -6, 12, 9, 1.5); g.fill(); g.stroke(); }
        else { g.fillStyle = '#e6ebf2'; g.strokeStyle = '#3a3f49'; g.lineWidth = 1; g.beginPath(); g.moveTo(11, 0); g.lineTo(-2, -3.2); g.lineTo(-2, 3.2); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#2a2d35'; g.fillRect(-8, -1.6, 6, 3.2); }
        break;
      }
      case 'rune': rune(g, 0, 0, 5, t + p.id, 1); break;
      case 'lampfire': {                           // 夜梟的燈火：青色小火苗
        const fl = 1 + Math.sin(t * 22 + p.id) * 0.15;
        g.rotate(p.a); g.shadowColor = '#3dffd9'; g.shadowBlur = 14;
        g.fillStyle = 'rgba(61,255,217,.55)'; g.beginPath(); g.moveTo(-18 * fl, 0); g.quadraticCurveTo(-4, -8, 7, 0); g.quadraticCurveTo(-4, 8, -18 * fl, 0); g.fill();
        g.fillStyle = '#eafffb'; g.beginPath(); g.arc(2, 0, 4.2, 0, TAU); g.fill(); g.shadowBlur = 0; break;
      }
      case 'wisp': wisp(g, 0, 0, 9, p.aux, t + p.id); break;
      case 'syringe': g.rotate(p.a); g.fillStyle = '#e9eef2'; g.strokeStyle = '#2a2d35'; g.lineWidth = 1; g.beginPath(); g.roundRect(-9, -2.6, 12, 5.2, 1.5); g.fill(); g.stroke(); g.fillStyle = '#7dff6b'; g.fillRect(-6, -1.4, 7, 2.8); g.strokeStyle = '#cfd6de'; g.beginPath(); g.moveTo(3, 0); g.lineTo(10, 0); g.stroke(); g.fillStyle = '#ff5a8a'; g.fillRect(-12, -3.4, 3, 6.8); break;
      case 'skewer': g.rotate(p.a); g.strokeStyle = '#c9a56b'; g.lineWidth = 2; g.beginPath(); g.moveTo(-16, 0); g.lineTo(18, 0); g.stroke(); for (let i = 0; i < 3; i++) { g.fillStyle = i === 1 ? '#6fbf4a' : '#b5562a'; g.strokeStyle = '#3a1a0a'; g.lineWidth = 1; g.beginPath(); g.roundRect(-6 + i * 7, -3.4, 6, 6.8, 1.6); g.fill(); g.stroke(); } break;
      case 'bead': g.fillStyle = '#8a5a2a'; g.strokeStyle = '#2a1a08'; g.lineWidth = 1.2; g.shadowColor = '#ffd76b'; g.shadowBlur = 10; g.beginPath(); g.arc(0, 0, 6.5, 0, TAU); g.fill(); g.shadowBlur = 0; g.stroke(); g.fillStyle = 'rgba(255,230,170,.8)'; g.beginPath(); g.arc(-2, -2, 2, 0, TAU); g.fill(); break;
      case 'wave': { const wv = tinted('slash', '#7fd8ff'); if (wv) { const hh = 62, ww = hh * wv.width / wv.height; g.rotate(p.a); g.globalAlpha = 0.92; g.drawImage(wv, 14 - ww, -hh / 2, ww, hh); g.globalAlpha = 1; break; } }
      // eslint-disable-next-line no-fallthrough
      case 'wave_old': g.rotate(p.a); g.globalCompositeOperation = 'lighter'; g.strokeStyle = '#bfe0ff'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.arc(-22, 0, 34, -0.9, 0.9); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(-22, 0, 36, -0.8, 0.8); g.stroke(); break;
      case 'baseball': g.fillStyle = '#f6f3ea'; g.strokeStyle = '#2a2d35'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, 5.5, 0, TAU); g.fill(); g.stroke(); g.strokeStyle = '#d23a3a'; g.beginPath(); g.arc(-4, 0, 5, -0.7, 0.7); g.stroke(); break;
      case 'laserbolt': g.globalCompositeOperation = 'lighter'; for (const [r, c] of [[20, 'rgba(45,226,230,.35)'], [13, 'rgba(120,255,250,.7)'], [7, '#fff']]) { g.fillStyle = c; g.beginPath(); g.arc(0, 0, r + Math.sin(t * 40) * 1.5, 0, TAU); g.fill(); } break;
      case 'missile': g.rotate(p.a); g.fillStyle = '#d9dde3'; g.strokeStyle = '#2a2d35'; g.lineWidth = 1; g.beginPath(); g.roundRect(-8, -2.6, 14, 5.2, 2); g.fill(); g.stroke(); g.fillStyle = '#ff4d5e'; g.beginPath(); g.moveTo(6, -2.6); g.lineTo(11, 0); g.lineTo(6, 2.6); g.fill(); g.globalCompositeOperation = 'lighter'; g.fillStyle = '#ffb347'; g.beginPath(); g.ellipse(-12, 0, 5 + Math.random() * 3, 2.5, 0, 0, TAU); g.fill(); break;
      case 'molotov': g.rotate(t * 12); g.fillStyle = '#6b3a1a'; g.strokeStyle = '#1a0f06'; g.lineWidth = 1; g.beginPath(); g.roundRect(-3.5, -6, 7, 12, 2); g.fill(); g.stroke(); g.fillStyle = '#ffb347'; g.beginPath(); g.arc(0, -9, 3, 0, TAU); g.fill(); break;
      case 'grenade': g.rotate(t * 10); g.fillStyle = '#243a30'; g.strokeStyle = '#07080c'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(0, 0, 5.5, 6.5, 0, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#5cf0ee'; g.fillRect(-1.5, -9, 3, 3); break;
      case 'e_tag': {                              // 違規標籤：白色紙條、條碼，邊轉邊飛
        g.rotate(t * 9 + p.id); g.shadowColor = '#2de2e6'; g.shadowBlur = 8; g.fillStyle = '#f4f6fa'; g.strokeStyle = '#1a1b22'; g.lineWidth = 1.4;
        g.beginPath(); g.roundRect(-9, -5.5, 18, 11, 2); g.fill(); g.stroke(); g.shadowBlur = 0; g.fillStyle = '#1a1b22';
        for (let i = 0; i < 6; i++) g.fillRect(-6 + i * 2.2, -3, i % 2 ? 0.9 : 1.4, 6);
        g.fillStyle = '#ff2d86'; g.beginPath(); g.arc(-9, 0, 2.2, 0, TAU); g.fill(); break;
      }
      case 'e_stamp': {                            // 駁回章：紅色 X 標籤
        g.rotate(Math.sin(t * 6 + p.id) * 0.4); g.shadowColor = '#ff2d86'; g.shadowBlur = 12; g.fillStyle = '#fff0f4'; g.strokeStyle = '#ff2d86'; g.lineWidth = 2;
        g.beginPath(); g.roundRect(-10, -8, 20, 16, 3); g.fill(); g.stroke(); g.shadowBlur = 0; g.strokeStyle = '#e0123f'; g.lineWidth = 3.2; g.lineCap = 'round';
        g.beginPath(); g.moveTo(-5, -4); g.lineTo(5, 4); g.moveTo(5, -4); g.lineTo(-5, 4); g.stroke(); break;
      }
      default: {            // 敵方彈幕
        const col = { e_can: '#ff5a5a', e_spore: '#9dff3c', e_orb: '#ff2d86', e_laser: '#ff3b3b', e_trash: '#b08a4a', e_chain: '#c9ced8' }[k] || '#ff5a5a';
        if (k === 'e_laser') { g.rotate(p.a); g.globalCompositeOperation = 'lighter'; g.strokeStyle = col; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(-14, 0); g.lineTo(0, 0); g.stroke(); break; }
        g.fillStyle = 'rgba(8,4,6,.75)'; g.beginPath(); g.arc(0, 0, 9, 0, TAU); g.fill();
        g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 10; g.beginPath(); g.arc(0, 0, 6.5, 0, TAU); g.fill(); g.shadowBlur = 0;
        g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(0, 0, 2.6, 0, TAU); g.fill();
      }
    }
    g.restore(); g.globalCompositeOperation = 'source-over';
  }

  // ───────── 場地機關 ─────────
  // 陣風：預警時畫面中央出現方向箭頭；吹的時候滿畫面的風線順著風向流動
  gust(g, w, t) {
    const cam = this.camNow, vw = this.vw, vh = this.vh, a = Math.atan2(w[1], w[0]), blowing = w[2] === 2;
    g.save(); g.lineCap = 'round';
    if (blowing) {
      for (let i = 0; i < 46; i++) {
        const h1 = (i * 0.6180339) % 1, h2 = (i * 0.3819660 + 0.37) % 1, sp = 520 + (i % 5) * 90, len = 46 + (i % 4) * 22, tr = ((t * sp + h1 * 2000) % (vw + vh + 400)) - 200;
        const bx = cam.x + vw / 2 + (h2 - 0.5) * (vw + vh) * -Math.sin(a) + (tr - (vw + vh) / 2) * Math.cos(a), by = cam.y + vh / 2 + (h2 - 0.5) * (vw + vh) * Math.cos(a) + (tr - (vw + vh) / 2) * Math.sin(a);
        g.strokeStyle = `rgba(220,255,245,${0.28 + (i % 3) * 0.12})`; g.lineWidth = 2 + (i % 3);
        g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + Math.cos(a) * len, by + Math.sin(a) * len); g.stroke();
      }
    }
    const cx = cam.x + vw / 2, cy = cam.y + vh * 0.24, k = blowing ? 0.55 : 0.6 + 0.4 * Math.sin(t * 12);
    g.translate(cx, cy); g.rotate(a); g.globalAlpha = k;
    g.fillStyle = blowing ? '#8ff0d8' : '#ffe27a'; g.strokeStyle = 'rgba(5,6,10,.8)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-44, -11); g.lineTo(10, -11); g.lineTo(10, -26); g.lineTo(46, 0); g.lineTo(10, 26); g.lineTo(10, 11); g.lineTo(-44, 11); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
  // 避雷針：銅柱加頂端的金屬球
  rod(g, r, t) {
    g.save(); g.translate(r.x, r.y + 12);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(0, 0, 16, 6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#4a3a5a'; g.strokeStyle = '#1a1424'; g.lineWidth = 2; g.beginPath(); g.roundRect(-11, -10, 22, 12, 3); g.fill(); g.stroke();
    g.fillStyle = '#c98a4a'; g.beginPath(); g.roundRect(-4, -62, 8, 54, 2); g.fill(); g.stroke();
    g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(0, -66, 8, 0, Math.PI * 2); g.fill(); g.stroke();
    g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,235,120,${0.25 + 0.2 * Math.sin(t * 6 + r.x)})`; g.beginPath(); g.arc(0, -66, 14, 0, Math.PI * 2); g.fill();
    g.restore(); g.globalCompositeOperation = 'source-over';
  }
  // 土牆術升起的岩牆（一格）
  rockWall(g, x, y) {
    g.save(); g.translate(x, y);
    g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(-2, 26, 36, 10);
    g.fillStyle = '#6a4c30'; g.strokeStyle = '#2a1c10'; g.lineWidth = 2; g.beginPath(); g.roundRect(0, -22, 32, 54, 4); g.fill(); g.stroke();
    g.fillStyle = '#a07a4c'; g.beginPath(); g.roundRect(1, -22, 30, 22, 4); g.fill();
    g.strokeStyle = 'rgba(40,26,14,.55)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(8, 2); g.lineTo(13, 16); g.lineTo(9, 30); g.moveTo(22, 0); g.lineTo(19, 12); g.lineTo(25, 24); g.stroke();
    g.restore();
  }
  // 地刺地磚：平時是有孔的石板，快刺出時發亮，刺出時畫出一排尖刺
  spike(g, s, time, active) {
    const ph = (time + s.ph) % SPIKE_PERIOD, h = SPIKE_SIZE / 2 - 2, up = active && ph >= SPIKE_PERIOD - SPIKE_UP, warn = active && !up && ph >= SPIKE_PERIOD - SPIKE_UP - SPIKE_WARN;
    g.save(); g.translate(s.x, s.y);
    g.fillStyle = '#4a3a2c'; g.strokeStyle = '#2a2018'; g.lineWidth = 2; g.beginPath(); g.roundRect(-h, -h, h * 2, h * 2, 5); g.fill(); g.stroke();
    if (warn) { const k = (ph - (SPIKE_PERIOD - SPIKE_UP - SPIKE_WARN)) / SPIKE_WARN; g.fillStyle = `rgba(255,${190 - k * 90 | 0},60,${0.25 + k * 0.45})`; g.fillRect(-h + 2, -h + 2, h * 2 - 4, h * 2 - 4); }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 18, y = (j - 1) * 18 + 4;
      if (up) { g.fillStyle = '#d8d0c0'; g.strokeStyle = '#3a3028'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - 6, y); g.lineTo(x, y - 24); g.lineTo(x + 6, y); g.closePath(); g.fill(); g.stroke(); }
      else { g.fillStyle = '#1c140e'; g.beginPath(); g.ellipse(x, y - 2, 4.5, 3, 0, 0, Math.PI * 2); g.fill(); }
    }
    g.restore();
  }
  // 噴發口：地上的裂口，快噴發時發亮
  vent(g, v, time, active) {
    const ph = (time + v.ph) % VENT_PERIOD, k = active && ph >= VENT_PERIOD - VENT_WARN ? (ph - (VENT_PERIOD - VENT_WARN)) / VENT_WARN : 0;
    g.save(); g.translate(v.x, v.y); g.scale(1, 0.6);
    const gr = g.createRadialGradient(0, 0, 4, 0, 0, 34 + k * 30);
    gr.addColorStop(0, `rgba(255,${190 + k * 60 | 0},${60 + k * 120 | 0},${0.5 + k * 0.5})`); gr.addColorStop(0.5, `rgba(255,90,20,${0.22 + k * 0.4})`); gr.addColorStop(1, 'rgba(255,60,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 34 + k * 30, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#140a08'; g.beginPath(); g.ellipse(0, 0, 20, 17, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = `rgba(255,${120 + k * 120 | 0},30,${0.55 + k * 0.45})`; g.beginPath(); g.ellipse(0, 1, 12 + k * 3, 9 + k * 3, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#3a2018'; g.lineWidth = 3; g.beginPath(); g.ellipse(0, 0, 20, 17, 0, 0, Math.PI * 2); g.stroke();
    g.restore();
  }
  deviceGround(g, d, [st, v], t) {
    const col = DEV_COL[d.kind];
    g.save(); g.translate(d.x, d.y + 10); g.scale(1, 0.55);
    if (st === 0) { g.strokeStyle = col; g.lineWidth = 3; g.globalAlpha = 0.45 + 0.3 * Math.sin(t * 4); g.setLineDash([10, 8]); g.lineDashOffset = -t * 20; g.beginPath(); g.arc(0, 0, 74, 0, Math.PI * 2); g.stroke(); }
    else if (st === 1) { g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 74, 0, Math.PI * 2); g.stroke(); g.strokeStyle = col; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 74, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, v / 100)); g.stroke(); }
    else if (st === 2 && d.kind === 'pylon') { g.fillStyle = col; g.globalAlpha = 0.1 + 0.04 * Math.sin(t * 6); g.beginPath(); g.arc(0, 0, 300, 0, Math.PI * 2); g.fill(); g.globalAlpha = 0.5; g.strokeStyle = col; g.lineWidth = 3; g.stroke(); }
    g.restore();
  }
  device(g, d, [st, v], t) {
    const im = FXS['dev_' + d.kind], col = DEV_COL[d.kind], H = d.kind === 'pylon' ? 92 : 74;
    g.save(); g.translate(d.x, d.y + 14);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(0, 0, 30, 9, 0, 0, Math.PI * 2); g.fill();
    if (st === 3) g.globalAlpha = 0.5;
    if (st === 2) { g.shadowColor = col; g.shadowBlur = 18 + 8 * Math.sin(t * 14); const k = 1 + 0.04 * Math.sin(t * 30); g.scale(k, 2 - k); }
    if (im) { const w = H * im.width / im.height; g.drawImage(im, -w / 2, -H, w, H); }
    else { g.fillStyle = col; g.strokeStyle = '#06070a'; g.lineWidth = 2; g.beginPath(); g.roundRect(-18, -56, 36, 56, 8); g.fill(); g.stroke(); }
    g.shadowBlur = 0; g.globalAlpha = 1; g.setTransform(this.sc, 0, 0, this.sc, Math.round(-this.camNow.x * this.sc), Math.round(-this.camNow.y * this.sc));
    const label = st === 3 ? `冷卻 ${v}s` : st === 0 ? DEV_NAME[d.kind] : '';
    if (label) { g.font = `700 11px ${FONT}`; g.textAlign = 'center'; g.strokeStyle = 'rgba(5,6,10,.85)'; g.lineWidth = 3; g.strokeText(label, d.x, d.y - H + 2); g.fillStyle = st === 3 ? '#9aa3b5' : col; g.fillText(label, d.x, d.y - H + 2); }
    g.restore();
  }

  // ───────── 光照層 ─────────
  lighting(f, cam, t) {
    const lg = this.lg, k = this.sc / 3, th = this.map.th, vw = this.vw, vh = this.vh;
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalCompositeOperation = 'source-over';
    lg.clearRect(0, 0, this.lc.width, this.lc.height);
    lg.fillStyle = th.ambient; lg.fillRect(0, 0, this.lc.width, this.lc.height);
    lg.globalCompositeOperation = 'destination-out';
    lg.setTransform(k, 0, 0, k, -cam.x * k, -cam.y * k);
    const hole = (x, y, r, a = 1) => { if (x < cam.x - r || x > cam.x + vw + r || y < cam.y - r || y > cam.y + vh + r) return; const gr = lg.createRadialGradient(x, y, r * 0.15, x, y, r); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); lg.fillStyle = gr; lg.fillRect(x - r, y - r, r * 2, r * 2); };
    for (const p of f.players) if (!(p.fl & 32)) hole(p.x, p.y - 20, p.id === this.myId ? 430 : 330, 1);
    for (const l of this.L.lights) { if (l.gate !== undefined && this.L.links[l.gate].open) continue; hole(l.x, l.y, l.r, 0.75 + Math.sin(t * 2 + l.v) * 0.06); }
    for (const l of this.fx.lights) hole(l.x, l.y, l.r, l.life / l.max);
    let n = 0;
    for (const p of f.projs) { if (n++ > 70) break; hole(p.x, p.y, p.tm ? 60 : 44, 0.55); }
    for (const z of f.zones) { const kk = ZONE_KINDS[z.k]; if (kk === 'fire' || kk === 'grill' || kk === 'dragonfire' || kk === 'rune' || kk === 'runebig' || kk === 'seal' || kk === 'heal' || kk === 'e_warn') hole(z.x, z.y, z.r * 1.5, 0.6); }
    for (const p of f.pickups.values()) if (p.type === 'x') hole(p.x, p.y, 110, 0.7);
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.lc, 0, 0, this.cv.width, this.cv.height);
    // 燈具的有色光暈
    g.setTransform(this.sc, 0, 0, this.sc, Math.round(-cam.x * this.sc), Math.round(-cam.y * this.sc));
    g.globalCompositeOperation = 'lighter';
    for (const l of this.L.lights) {
      if (l.x < cam.x - 200 || l.x > cam.x + vw + 200 || l.y < cam.y - 200 || l.y > cam.y + vh + 200) continue;
      if (l.gate !== undefined && this.L.links[l.gate].open) continue;
      const col = l.gate !== undefined ? th.gate : th.neon[l.v % th.neon.length];
      const gr = g.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r * 0.8); gr.addColorStop(0, col + '2e'); gr.addColorStop(1, col + '00');
      g.fillStyle = gr; g.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
    }
    g.globalCompositeOperation = 'source-over';
  }

  // ───────── 指引箭頭 / 橫幅 ─────────
  // 割草關的目標點：出口（青色光柱）、據點（黃色圈 + 佔領進度）
  goalMark(g, tg, t) {
    const [x, y, k, pr] = tg, col = k === 1 ? '#ffd23c' : k === 2 ? '#ff2d86' : '#2de2e6', R = k === 1 ? 170 : k === 0 ? 150 : 110;
    g.save(); g.translate(x, y); g.scale(1, 0.55);
    g.fillStyle = col + '22'; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
    g.strokeStyle = col; g.lineWidth = 4; g.setLineDash([18, 12]); g.lineDashOffset = -t * 30; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.stroke(); g.setLineDash([]);
    if (k === 1 || (k === 0 && pr > 0)) { g.lineWidth = 10; g.strokeStyle = '#fff'; g.beginPath(); g.arc(0, 0, R - 14, -Math.PI / 2, -Math.PI / 2 + TAU * pr / 100); g.stroke(); }
    g.restore();
    g.save(); g.globalCompositeOperation = 'lighter';
    const gr = g.createLinearGradient(0, y - 260, 0, y); gr.addColorStop(0, col + '00'); gr.addColorStop(1, col + '66');
    g.fillStyle = gr; const bw = 34 + Math.sin(t * 4) * 6; g.fillRect(x - bw / 2, y - 260, bw, 260); g.restore();
    g.font = `900 18px ${FONT}`; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = 'rgba(5,6,10,.9)'; g.fillStyle = col;
    const lb = k === 1 ? `據點 ${pr}%` : k === 2 ? '通行卡' : pr > 0 ? `出口 ${pr}%` : '出口'; g.strokeText(lb, x, y - 270); g.fillText(lb, x, y - 270);
  }
  arrow(g, me, cam, t) {
    const L = this.L, zi = zoneAt(L, me.x, me.y);
    if (L.horde) {                                // 割草關：指向目標點（出口 / 據點）
      const tg = this.hudL && this.hudL.tg; if (!tg) return;
      const d = Math.hypot(tg[0] - me.x, tg[1] - me.y); if (d < 420) return;
      return this.arrowTo(g, Math.atan2(tg[1] - me.y, tg[0] - me.x), t, this.hudL.tut ? '目標' : ['出口', '據點', '通行卡'][tg[2]]);
    }
    if (zi >= 0 && L.zones[zi].state === 'active') return;
    let best = null, bd = Infinity;
    for (const pass of ['active', 'open']) {
      for (const z of L.zones) { if (z.state !== pass || (pass === 'open' && z.kind === 'treasure' && L.zones.some((o) => o.state === 'open' && o.kind !== 'treasure'))) continue; const d = Math.hypot(z.cx - me.x, z.cy - me.y); if (d < bd) { bd = d; best = z; } }
      if (best) break;
    }
    if (!best) return;
    // 找通往該區域且已開啟的閘門當作中繼點
    let tx = best.cx, ty = best.cy;
    const link = L.links.find((l) => l.open && ((l.a === best.idx && (zi === l.b || zi < 0)) || (l.b === best.idx && (zi === l.a || zi < 0))));
    if (link && zi >= 0) { tx = link.x; ty = link.y; }
    const label = best.state === 'active' ? '目標區域' : best.kind === 'treasure' ? '寶藏室' : best.kind === 'final' ? '最終區域' : '下一區';
    this.arrowTo(g, Math.atan2(ty - me.y, tx - me.x), t, label);
  }
  arrowTo(g, a, t, label) {
    const w = this.cv.width, h = this.cv.height, dpr = w / (this.cv.clientWidth || w);
    const R = Math.min(w, h) * 0.3, x = w / 2 + Math.cos(a) * R, y = h / 2 + Math.sin(a) * R * 0.8, pu = 1 + Math.sin(t * 6) * 0.12;
    g.save(); g.translate(x, y); g.rotate(a); g.scale(dpr * pu, dpr * pu);
    g.fillStyle = '#ffd23c'; g.strokeStyle = 'rgba(5,6,10,.85)'; g.lineWidth = 3; g.shadowColor = '#ffd23c'; g.shadowBlur = 12;
    g.beginPath(); g.moveTo(20, 0); g.lineTo(-6, -13); g.lineTo(0, 0); g.lineTo(-6, 13); g.closePath(); g.stroke(); g.fill();
    g.restore();
    g.font = `700 ${12 * dpr}px ${FONT}`; g.textAlign = 'center'; g.fillStyle = '#ffd23c'; g.strokeStyle = 'rgba(5,6,10,.85)'; g.lineWidth = 3;
    g.strokeText(label, x, y + 30 * dpr); g.fillText(label, x, y + 30 * dpr);
  }
  banner(g) {
    const b = this.fx.banner;
    if (!b) return;
    const w = this.cv.width, h = this.cv.height, dpr = w / (this.cv.clientWidth || w), k = b.life / b.max, al = Math.min(1, (1 - k) * 6, k * 4);
    const col = ['#2de2e6', '#ffd23c', '#ff5a6b', '#ff3b3b'][b.st] || '#fff', y = h * 0.24;
    g.globalAlpha = al * 0.75; const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(5,6,10,0)'); gr.addColorStop(0.5, 'rgba(5,6,10,.9)'); gr.addColorStop(1, 'rgba(5,6,10,0)'); g.fillStyle = gr; g.fillRect(0, y - 44 * dpr, w, 88 * dpr);
    g.globalAlpha = al; g.fillStyle = col; g.fillRect(w * 0.3, y - 44 * dpr, w * 0.4, 1.5 * dpr); g.fillRect(w * 0.3, y + 43 * dpr, w * 0.4, 1.5 * dpr);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `900 ${34 * dpr}px "Noto Serif TC", "Songti TC", "PMingLiU", ${FONT}`; g.shadowColor = col; g.shadowBlur = 18 * dpr; g.fillStyle = '#fff'; g.fillText(b.title, w / 2 + (1 - Math.min(1, (1 - k) * 5)) * 60, y - 6 * dpr);
    g.shadowBlur = 0; g.font = `700 ${12 * dpr}px Arial`; g.fillStyle = col; g.fillText(b.sub.split('').join(' '), w / 2, y + 26 * dpr);
    g.globalAlpha = 1; g.textBaseline = 'alphabetic';
  }
}

// 把圓形俯視素材畫成地面上的圓盤（壓扁 0.86、可旋轉）
function disc(g, im, x, y, r, rot, alpha) {
  if (alpha <= 0) return;
  g.save(); g.translate(x, y); g.scale(1, 0.86); g.rotate(rot); g.globalAlpha = Math.min(1, alpha); g.drawImage(im, -r, -r, r * 2, r * 2); g.restore(); g.globalAlpha = 1;
}
function magicCircle(g, x, y, r, t, col, alpha, big) {
  g.save(); g.translate(x, y); g.scale(1, 0.86); g.globalAlpha = Math.max(0, alpha);
  g.fillStyle = col + (r > 300 ? '0c' : '1c'); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = 12; g.lineWidth = 2.2;
  g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
  g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, r * 0.84, 0, TAU); g.stroke();
  g.rotate(t * 0.6);
  for (let k = 0; k < 2; k++) { g.beginPath(); for (let i = 0; i < 3; i++) { const a = k * Math.PI + i * TAU / 3; g.lineTo(Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84); } g.closePath(); g.stroke(); }
  g.beginPath(); g.arc(0, 0, r * 0.42, 0, TAU); g.stroke();
  g.rotate(-t * 1.4);
  const n = big ? 12 : 8;
  for (let i = 0; i < n; i++) { const a = i * TAU / n; g.save(); g.translate(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92); g.rotate(a + 1.57); g.fillStyle = col; g.fillRect(-1, -4, 2, 8); g.fillRect(-3, -1, 6, 1.6); g.restore(); }
  g.restore();
}
function wisp(g, x, y, s, digit, t) {
  g.save(); g.translate(x, y); g.globalCompositeOperation = 'lighter';
  for (const [r, c] of [[s * 1.5, 'rgba(40,200,120,.34)'], [s, 'rgba(120,255,180,.66)']]) { g.fillStyle = c; g.beginPath(); g.moveTo(-r * 0.75, 0); g.quadraticCurveTo(-r * 0.9, -r * 1.2, Math.sin(t * 9) * r * 0.3, -r * 1.9); g.quadraticCurveTo(r * 0.9, -r * 1.2, r * 0.75, 0); g.arc(0, 0, r * 0.75, 0, Math.PI); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  g.font = `900 ${s * 1.3}px "Courier New", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = digit >= 9 ? '#ffd23c' : '#ffffff'; g.strokeStyle = '#06301c'; g.lineWidth = 2.5; g.strokeText(digit, 0, -s * 0.1); g.fillText(digit, 0, -s * 0.1);
  g.restore();
}
