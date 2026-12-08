// 世界王戰場的連線（第 7 項）：狀態查詢、領獎、戰場 WebSocket、把其他玩家畫進戰場。
//
// 省額度：自己的狀態每 2 秒送一次（位置、移動速度、倒地、這 2 秒打王的傷害合併成一則），倒地 / 起身時提早送；
//         其他人的位置用速度往前推算，收到新位置再平滑拉回去。伺服器每秒一則廣播（不算請求）。
import { SERVER } from '../core/config.js';
import { cloud } from './cloud.js';
import { CHARS } from '../data/characters.js';
import { SKIN_IDS } from '../data/skins.js';
import { EL_IDS } from '../data/gear.js';
import { loadSet } from '../render/chibi.js';

export const EMO = ['👋', '❤️', '😂', '🎉', '👍', '😢'];
const SEND_MS = 2000;
// 開放時段（只給畫面顯示用，真正的判斷在伺服器）
export const wbInfo = {
  st: null, at: 0,
  async load(force) {
    if (!cloud.on || !cloud.token) return null;
    if (!force && this.st && Date.now() - this.at < 15e3) return this.st;
    try { const r = await cloud.api('/wb'); if (r.s === 200) { this.st = r.j; this.st.skew = Date.now() - r.j.now; this.at = Date.now(); } } catch (e) { /* 離線 */ }
    return this.st;
  },
  now() { return Date.now() - ((this.st && this.st.skew) || 0); },
  async claim() { try { const r = await cloud.api('/wb/claim', { method: 'POST', body: {} }); return r.s === 200 ? r.j.rewards || [] : []; } catch (e) { return []; } },
};

export class WbNet {
  constructor(app, rt, look) {
    this.app = app; this.rt = rt; this.W = rt.world; this.look = look;
    this.peers = new Map(); this.nid = 1000; this.hp = 1; this.max = 1; this.gen = 1; this.n = 1; this.top = []; this.mine = 0; this.sent = 0; this.lastDown = false; this.ended = false; this.killed = false;
    this.off = 0; this.start = Date.now(); this.end = Date.now() + 1800e3; this.dmgShow = [];
    const W = this.W; W.wbNet = this; W.wbGhosts = []; W.wbClock = () => (Date.now() + this.off - this.start) / 1000;
    W.wbNear = (x, y, r) => { for (const q of W.wbGhosts) if (!q.down && (q.x - x) ** 2 + (q.y - y) ** 2 < r * r) return true; return false; };
    this.open(); this.hudInit();
  }
  // 戰場資訊（右上角）：剩餘時間、戰場人數、傷害前五名、我的傷害；下方一排表情鈕
  hudInit() {
    const el = this.el = document.createElement('div'); el.id = 'wbhud';
    el.innerHTML = '<div class="wbh"></div><div class="wbemo">' + EMO.map((e, i) => `<button data-e="${i}">${e}</button>`).join('') + '</div>';
    el.querySelector('.wbemo').addEventListener('pointerdown', (ev) => { const b = ev.target.closest('button'); if (b) { ev.preventDefault(); ev.stopPropagation(); this.emote(+b.dataset.e); } });
    document.body.appendChild(el); this.hudAt = 0;
  }
  hudDraw() {
    if (!this.el) return;
    const s = Math.max(0, Math.ceil((this.end - Date.now() - this.off) / 1000)), esc = (x) => String(x).replace(/[&<>"]/g, '');
    this.el.querySelector('.wbh').innerHTML = `<div class="wbt">${this.killed ? '世界王倒下了！' : `剩下 <b>${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</b>`}　<span>戰場 ${this.n} 人${this.wk > 1 ? `・王虛弱 ×${this.wk}` : ''}</span></div>`
      + this.top.map((t, i) => `<div class="wbr"><i>${i + 1}</i>${esc(t[0])}<b>${Number(t[1]).toLocaleString()}</b></div>`).join('')
      + `<div class="wbr me"><i>我</i>傷害<b>${Math.round(this.mine + (this.W.wbDmg || 0)).toLocaleString()}</b></div>`;
  }
  open() {
    const ws = this.ws = new WebSocket(SERVER.replace(/^http/, 'ws') + `/wbws?t=${cloud.token}&look=${encodeURIComponent(this.look)}`);
    ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } this.msg(m); };
    ws.onclose = (ev) => { if (this.ended) return; if (ev.code === 4000 || ev.code === 4001) return this.finish(ev.code === 4001 ? '同一個帳號在別的地方進場了' : '本時段結束'); this.app.toast('戰場連線中斷，重新連線…'); setTimeout(() => { if (!this.ended) this.open(); }, 2500); };
    this.ping = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 25e3);
    clearInterval(this.sendT); this.sendT = setInterval(() => this.send(), 250);
  }
  msg(m) {
    const W = this.W;
    if (m.t === 'hi') {
      this.off = m.now - Date.now(); this.start = m.start; this.end = m.end; this.gen = m.boss.gen; this.hp = m.boss.hp; this.max = m.boss.max; this.wk = m.boss.wk; this.top = m.top || []; this.mine = m.mine || 0; this.sh = m.sh;
      for (const q of this.peers.values()) this.drop(q.id);
      for (const p of m.peers) this.upsert(p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8], 0);
    } else if (m.t === 'tk') {
      this.hp = m.hp; this.wk = m.wk; this.n = m.n; if (m.top) this.top = m.top;
      for (const p of m.p) { if (p[0] === cloud.id) { this.mine += p[8]; continue; } this.upsert(p[0], p[9], p[10], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8]); }
    } else if (m.t === 'bye') this.drop(m.id);
    else if (m.t === 'emo') { const q = this.peers.get(m.id); if (q && this.app.renderer) this.app.renderer.say(q.nid, EMO[m.e] || ''); }
    else if (m.t === 'kill') {
      this.hp = 0; this.top = m.top || this.top; this.killed = true;
      W.emit('bn', '世界王倒下了！', 'WORLD BOSS DOWN', 1); W.emit('sh', 20); W.emit('a', 'boss');
      if (this.rt.view) for (let i = 0; i < 6; i++) setTimeout(() => W.emit('r', (W.L.wb.boss.x + (Math.random() - 0.5) * 300) | 0, (W.L.wb.boss.y + (Math.random() - 0.5) * 200) | 0, 260, 1), i * 300);
      if (W.ctl.bossE) W.ctl.bossE.dead = true;
      setTimeout(() => this.finish('世界王被打倒了'), 6000);
    } else if (m.t === 'end') this.finish('本時段結束');
  }
  upsert(id, name, look, x, y, vx, vy, f, st, u, dm) {
    let q = this.peers.get(id);
    if (!q) {
      if (!name && name !== '') return;      // 還沒收到這個人的名字（只會發生在剛連上的一瞬間）
      const [c, set] = String(look || '').split('|'), charId = CHARS[c] ? c : 'tingge';
      if (set) loadSet(charId, set);
      q = { id, nid: this.nid++, name: name || '玩家', charId, cos: SKIN_IDS.indexOf(set) + 1, set: SKIN_IDS.includes(set) ? 0 : EL_IDS.indexOf(set) + 1, x, y, dx: 0, dy: 0, vx: 0, vy: 0, at: 0, atkN: 0, atkT: 0, castN: 0, t: Math.random() * 9 };
      this.peers.set(id, q);
      if (this.app.renderer) this.app.renderer.roster.set(q.nid, { id: q.nid, name: q.name, charId, slot: 1 + (q.nid % 3) });
    }
    q.dx = x - q.x; q.dy = y - q.y;      // 收到的新位置與目前畫的位置差多少：之後幾幀慢慢拉回去
    if (Math.abs(q.dx) + Math.abs(q.dy) > 600) { q.x = x; q.y = y; q.dx = q.dy = 0; }
    q.vx = vx; q.vy = vy; q.f = f; q.at = performance.now();
    if (u !== undefined && u !== q.u) { if (q.u !== undefined) q.castN++; q.u = u; }
    if (dm > 0 && this.dmgShow.length < 12) this.dmgShow.push(dm);
  }
  drop(id) { const q = this.peers.get(id); if (!q) return; this.peers.delete(id); if (this.app.renderer) this.app.renderer.roster.delete(q.nid); }
  // 自己的狀態：每 2 秒一則；倒地 / 起身時提早送
  send() {
    const ws = this.ws, W = this.W, p = W.players[0];
    if (!ws || ws.readyState !== 1 || !p || this.ended) return;
    const now = Date.now(), down = !!p.down;
    if (now - this.sent < SEND_MS && !(down !== this.lastDown && now - this.sent > 500)) return;
    this.sent = now; this.lastDown = down;
    const sp = p.moving ? (p.st.speed || 200) : 0, a = Math.atan2(p.in.my, p.in.mx);
    const inRoom = p.y < W.L.wb.gateY;
    const dm = Math.round(W.wbDmg || 0); W.wbDmg = 0;
    ws.send(JSON.stringify({ t: 's', x: Math.round(p.x), y: Math.round(p.y), vx: Math.round(Math.cos(a) * sp), vy: Math.round(Math.sin(a) * sp), f: (down ? 1 : 0) | (p.moving ? 2 : 0) | (inRoom ? 4 : 0), st: 0, u: p.castN & 255, dm }));
  }
  emote(i) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({ t: 'emo', e: i })); if (this.app.renderer) this.app.renderer.say(this.rt.myId, EMO[i]); }
  // 每幀：推算其他人的位置，塞進畫面的玩家清單
  inject(f, dt) {
    const W = this.W, L = W.L, now = performance.now(), boss = L.wb.boss, g = W.wbGhosts;
    g.length = 0;
    for (const q of this.peers.values()) {
      const age = (now - q.at) / 1000, down = q.f & 1;
      if (age < 2.6 && !down) { q.x += q.vx * dt; q.y += q.vy * dt; }
      const k = Math.min(1, dt * 6); q.x += q.dx * k; q.y += q.dy * k; q.dx -= q.dx * k; q.dy -= q.dy * k;
      q.x = Math.max(40, Math.min(L.pxW - 40, q.x)); q.y = Math.max(40, Math.min(L.pxH - 40, q.y));
      const fight = (q.f & 4) && !down, ab = Math.atan2(boss.y - q.y, boss.x - q.x);
      if (fight) { q.atkT -= dt; if (q.atkT <= 0) { q.atkT = 0.42 + (q.nid % 5) * 0.04; q.atkN = (q.atkN + 1) & 1023; } }
      const aim = fight ? ab : Math.atan2(q.vy, q.vx || 0.001), face = (fight ? Math.cos(ab) : q.vx) < 0 ? -1 : 1;
      g.push({ x: q.x, y: q.y, down });
      f.players.push({ id: q.nid, x: q.x, y: q.y, face, aim, hp: down ? 0 : 1, maxHp: 1, shield: 0, fl: (down ? 1 : 0) | ((q.vx || q.vy) && !down ? 2 : 0), rev: 0, atkN: q.atkN, atkA: ab, cdP: 0, ult: 0, buffs: 0, jz: 0, castN: q.castN, spd: 0, skin: 0, set: q.set, sx: 0, ch: 0, cos: q.cos, pl: 0, gd: 0, as: -1, wn: 0, cr: 0, zp: 0, tg: 0 });
    }
    if (now - this.hudAt > 500) { this.hudAt = now; this.hudDraw(); }
    // 別人打王的傷害數字：在王身上散開跳出來
    if (this.dmgShow.length && this.app.renderer && Math.random() < dt * 12) { const v = this.dmgShow.shift(); this.app.renderer.fx.event(['d', (boss.x + (Math.random() - 0.5) * 180) | 0, (boss.y - 120 - Math.random() * 80) | 0, v, 0], f.players); }
  }
  finish(why) {
    if (this.ended) return;
    this.ended = true; this.why = why;
    const W = this.W;
    if (W.state !== 'won' && W.state !== 'lost') { W.state = 'won'; W.emit('bn', why, 'BATTLE OVER', 1); }
    this.close();
  }
  close() { if (this.el) { this.el.remove(); this.el = null; } clearInterval(this.ping); clearInterval(this.sendT); this.ended = true; if (this.ws) { const ws = this.ws; this.ws = null; try { ws.close(); } catch (e) { /* 已關閉 */ } } }
}
