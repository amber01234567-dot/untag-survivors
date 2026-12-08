// 據點大廳：城市祕密據點。可以走動、看到其他玩家、聊天，走到設施前按 E（手機點按鈕）使用設施。
// 省伺服器用量：位置只在改變方向 / 停下時送出，而且最快每 2 秒一次；其他人的位置由各自畫面依方向推算（含碰撞），收到新位置再平滑修正。
import { SERVER } from '../core/config.js';
import { cloud } from '../net/cloud.js';
import { drawChar, charHeight, loadSet } from '../render/chibi.js';
import { CHARS } from '../data/characters.js';
import { LW as W, LH as H, BOUND, SPAWN, loadLobby, drawGround, sprites, drawSprite, drawFlat, drawShadows, drawLights, drawGrade, blocked, nearFacility, drawMini } from './lobbymap.js';

const SPEED = 260, SEND_GAP = 2000;      // 免費額度：50 人測試約每人每分鐘 11 則（含聊天）
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Plaza {
  constructor(app) { this.app = app; this.on = false; this.peers = new Map(); this.me = null; this.ws = null; this.sent = 0; }
  start(root, look) {
    this.root = root; this.on = true; this.look = look; this.peers.clear(); this.retry = 0;
    this.cv = root.querySelector('#plazacv'); this.g = this.cv.getContext('2d'); this.log = root.querySelector('#plazalog'); this.inp = root.querySelector('#plazain'); this.stat = root.querySelector('#plazastat');
    this.me = { id: cloud.id, name: this.app.saveName(), x: SPAWN.x + (Math.random() - 0.5) * 300, y: SPAWN.y + (Math.random() - 0.5) * 100, dx: 0, dy: 0, face: 1, t: 0, look, say: '', sayT: 0 };
    this.lastSent = { dx: 0, dy: 0, at: 0 }; this.pend = false;
    this.loadLook(look); loadLobby(); this.L = sprites(); this.fac = null;
    this.useBtn = root.querySelector('#plazause'); if (this.useBtn) this.useBtn.addEventListener('click', () => this.use());
    this.inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { this.say(this.inp.value); this.inp.value = ''; } e.stopPropagation(); });
    this.onKey = (e) => { if (!this.on || document.activeElement === this.inp) return; if (e.key === 'Enter') { this.inp.focus(); e.preventDefault(); } else if (e.code === 'KeyE' || e.code === 'Space') { this.use(); e.preventDefault(); } };
    addEventListener('keydown', this.onKey);
    this.touch = { id: null, ox: 0, oy: 0, mx: 0, my: 0 };
    this.cv.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; this.touchUI = true; this.touch.id = e.pointerId; this.touch.ox = e.clientX; this.touch.oy = e.clientY; this.cv.setPointerCapture(e.pointerId); });
    this.cv.addEventListener('pointermove', (e) => { if (e.pointerId !== this.touch.id) return; const dx = e.clientX - this.touch.ox, dy = e.clientY - this.touch.oy, d = Math.hypot(dx, dy); this.touch.mx = d < 10 ? 0 : dx / Math.max(d, 50); this.touch.my = d < 10 ? 0 : dy / Math.max(d, 50); });
    const end = (e) => { if (e.pointerId === this.touch.id) { this.touch.id = null; this.touch.mx = this.touch.my = 0; } };
    this.cv.addEventListener('pointerup', end); this.cv.addEventListener('pointercancel', end);
    this.connect();
    this.last = performance.now();
    const loop = (now) => { if (!this.on) return; const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.update(dt, now); this.draw(now / 1000); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }
  stop() {
    this.on = false; cancelAnimationFrame(this.raf); removeEventListener('keydown', this.onKey); clearTimeout(this.rt); clearInterval(this.hb);
    if (this.ws) { this.ws.onclose = null; try { this.ws.close(); } catch (e) { /* 已關閉 */ } this.ws = null; }
  }
  setStat(s) { if (this.stat) this.stat.textContent = s; }
  connect() {
    if (!this.on) return;
    if (!SERVER || !cloud.token) { this.setStat('尚未連上伺服器'); this.rt = setTimeout(() => this.connect(), 2000); return; }
    this.setStat('連線中…');
    const ws = new WebSocket(SERVER.replace(/^http/, 'ws') + `/lobby?room=main&t=${cloud.token}&look=${encodeURIComponent(this.look)}`);
    this.ws = ws;
    ws.onopen = () => { this.retry = 0; clearInterval(this.hb); this.hb = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 30000); };      // 心跳由平台直接回覆，不計入伺服器運算
    ws.onmessage = (e) => { if (e.data === 'pong') return; let m; try { m = JSON.parse(e.data); } catch (err) { return; } this.onMsg(m); };
    ws.onclose = (e) => { clearInterval(this.hb); if (!this.on) return; if (e.code === 4001) { this.setStat('這個帳號在別的分頁或裝置進了大廳'); return; } this.peers.clear(); this.setStat('連線中斷，重新連線中…'); this.rt = setTimeout(() => this.connect(), Math.min(15000, 1500 * ++this.retry)); };
  }
  onMsg(m) {
    const now = performance.now();
    if (m.t === 'hello') { this.peers.clear(); for (const p of m.peers) this.addPeer(p, now); this.sendMove(true); this.count(); }
    else if (m.t === 'join') { this.addPeer(m.p, now); this.sys(`${m.p.name || '玩家'} 進入大廳`); this.count(); }
    else if (m.t === 'leave') { const p = this.peers.get(m.id); if (p) { this.sys(`${p.name || '玩家'} 離開了`); this.peers.delete(m.id); this.count(); } }
    else if (m.t === 'mv') { const p = this.peers.get(m.id); if (p) { p.sx = m.x; p.sy = m.y; p.dx = m.dx; p.dy = m.dy; p.at = now; if (Math.abs(m.dx) > 0.15) p.face = m.dx > 0 ? 1 : -1; } }
    else if (m.t === 'say') { const p = m.id === this.me.id ? this.me : this.peers.get(m.id); if (p) { p.say = m.text; p.sayT = 4.5; this.line(p.name || '玩家', m.text, p === this.me); } }
  }
  loadLook(look) { const [c, set] = String(look || '').split('|'); if (set && CHARS[c]) loadSet(c, set); }
  addPeer(p, now) { if (p.id === this.me.id) return; this.loadLook(p.look); this.peers.set(p.id, { id: p.id, name: p.name, x: p.x, y: p.y, sx: p.x, sy: p.y, dx: p.dx || 0, dy: p.dy || 0, at: now, face: 1, t: Math.random() * 9, look: p.look || '', say: '', sayT: 0 }); }
  count() { this.setStat(`大廳：${this.peers.size + 1} 人`); }
  line(name, text, mine) { const d = document.createElement('div'); d.innerHTML = `<b${mine ? ' class="me"' : ''}>${esc(name)}</b> ${esc(text)}`; this.log.appendChild(d); while (this.log.children.length > 40) this.log.firstChild.remove(); this.log.scrollTop = 1e6; }
  sys(text) { const d = document.createElement('div'); d.className = 'sys'; d.textContent = text; this.log.appendChild(d); while (this.log.children.length > 40) this.log.firstChild.remove(); this.log.scrollTop = 1e6; }
  say(text) { text = String(text || '').trim().slice(0, 60); if (text && this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify({ t: 'say', text })); this.sent++; } this.inp.blur(); }
  sendMove(force) {
    const me = this.me, now = performance.now();
    if (!this.ws || this.ws.readyState !== 1) return;
    if (!force && now - this.lastSent.at < SEND_GAP) { this.pend = true; return; }      // 太頻繁：先記著，時間到再送最新的狀態
    this.pend = false; this.lastSent = { dx: me.dx, dy: me.dy, at: now };
    this.ws.send(JSON.stringify({ t: 'mv', x: Math.round(me.x), y: Math.round(me.y), dx: +me.dx.toFixed(2), dy: +me.dy.toFixed(2) })); this.sent++;
  }
  update(dt, now) {
    const me = this.me, typing = document.activeElement === this.inp;
    let mx = 0, my = 0;
    if (!typing) { const k = this.app.input.keys; mx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0); my = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0); }
    if (!mx && !my) { mx = this.touch.mx; my = this.touch.my; }
    const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
    // 方向量化成 8 向，避免搖桿的微小抖動一直觸發回報
    let qx = 0, qy = 0; if (l > 0.2) { const a = Math.round(Math.atan2(my, mx) / (Math.PI / 4)) * (Math.PI / 4); qx = Math.cos(a); qy = Math.sin(a); }
    { const nx = me.x + qx * SPEED * dt, ny = me.y + qy * SPEED * dt; if (!blocked(nx, me.y)) me.x = nx; if (!blocked(me.x, ny)) me.y = ny; }
    const f = nearFacility(me.x, me.y); if (f !== this.fac) { this.fac = f; if (this.useBtn) { this.useBtn.hidden = !f; if (f) this.useBtn.textContent = f.ready ? f.name : f.name + '（施工中）'; } }
    if (Math.abs(qx) > 0.15) me.face = qx > 0 ? 1 : -1;
    if (Math.abs(qx - me.dx) > 0.01 || Math.abs(qy - me.dy) > 0.01) { me.dx = qx; me.dy = qy; this.sendMove(false); }
    else if (this.pend && now - this.lastSent.at >= SEND_GAP) this.sendMove(false);
    me.t += dt; if (me.sayT > 0) me.sayT -= dt;
    for (const p of this.peers.values()) {
      // 依最後回報的位置與方向往前推算（跟自己一樣會被建築擋住），畫面上的位置再平滑靠過去
      const el = (now - p.at) / 1000, go = el < 12;      // 超過 12 秒沒消息就停下，避免斷線的人一直走
      if (go && (p.dx || p.dy)) { const nx = p.sx + p.dx * SPEED * dt, ny = p.sy + p.dy * SPEED * dt; if (!blocked(nx, p.sy)) p.sx = nx; if (!blocked(p.sx, ny)) p.sy = ny; }
      const k = Math.min(1, dt * 6); p.x += (p.sx - p.x) * k; p.y += (p.sy - p.y) * k;
      p.moving = go && (Math.abs(p.dx) + Math.abs(p.dy) > 0.1);
      p.t += dt; if (p.sayT > 0) p.sayT -= dt;
    }
  }
  draw(t) {
    const cv = this.cv, g = this.g, dpr = Math.min(2, window.devicePixelRatio || 1), cw = cv.clientWidth, ch = cv.clientHeight;
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
    const sc = Math.max(cw / 1280, ch / 720) * (cw < 700 ? 1.25 : 1), vw = cw / sc, vh = ch / sc, me = this.me;
    const cx = Math.max(vw / 2, Math.min(W - vw / 2, me.x)), cy = Math.max(vh / 2, Math.min(H - vh / 2, me.y - 40));
    g.setTransform(dpr * sc, 0, 0, dpr * sc, 0, 0); g.fillStyle = '#07090f'; g.fillRect(0, 0, vw, vh);
    g.translate(vw / 2 - cx, vh / 2 - cy);
    drawGround(g, cx - vw / 2, cy - vh / 2, vw, vh, t);
    drawFlat(g, this.L);
    const vx0 = cx - vw / 2 - 600, vx1 = cx + vw / 2 + 600, vy0 = cy - vh / 2 - 100, vy1 = cy + vh / 2 + 900;
    drawShadows(g, this.L, vx0, vx1, vy0, vy1);
    for (const p of [...this.peers.values(), me]) { g.fillStyle = 'rgba(26,20,48,.28)'; g.beginPath(); g.ellipse(p.x + 10, p.y + 2, 24, 8, -0.2, 0, 6.283); g.fill(); }
    const all = [...this.peers.values(), me].map((p) => ({ p, y: p.y })).concat(this.L.filter((s) => !s.flat && s.x > vx0 && s.x < vx1 && s.y + (s.oy || 0) > vy0 && s.y + (s.oy || 0) < vy1)).sort((a, b) => a.y - b.y);
    for (const o of all) { if (o.p) this.drawOne(g, o.p, t, o.p === me); else drawSprite(g, o, me); }
    drawLights(g, vx0, vx1, vy0 - 300, vy1, t);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); drawGrade(g, cw, ch);
    g.setTransform(dpr * sc, 0, 0, dpr * sc, 0, 0); g.translate(vw / 2 - cx, vh / 2 - cy);
    if (this.fac) this.drawPrompt(g, this.fac, t);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const mw = Math.min(220, cw * 0.28); drawMini(g, cw - mw - 12, 54, mw, me, this.peers.values());
  }
  drawPrompt(g, f, t) {
    const y = f.y - (f.flat ? 60 : f.w * 0.75) - 30 + Math.sin(t * 3) * 4, txt = f.ready ? (this.touchUI ? '' : '［E］') + f.name : '🚧 ' + f.name + '（施工中）';
    g.font = '800 17px "Noto Sans TC", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(txt).width + 26;
    g.fillStyle = 'rgba(16,20,30,.88)'; g.beginPath(); g.roundRect(f.x - w / 2, y - 17, w, 34, 17); g.fill();
    g.strokeStyle = '#2de2e6'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#fff'; g.fillText(txt, f.x, y + 1);
  }
  use() {
    const f = this.fac; if (!f) return;
    if (!f.ready) { this.app.toast(`${f.name}：施工中，功能完成後就會蓋好`); return; }
    this.app.screens.fromPlaza(f.act);
  }
  drawOne(g, p, t, mine) {
    const [charId, set] = String(p.look || '').split('|'), id = CHARS[charId] ? charId : 'tingge', moving = mine ? (Math.abs(p.dx) + Math.abs(p.dy) > 0.1) : p.moving;
    g.save(); g.translate(p.x, p.y); drawChar(g, id, { t: p.t, moving, atk: 0, aim: 0, flip: p.face < 0, set: set || '-' }); g.restore();
    const top = p.y - charHeight(id) * 1.15 - 14;
    g.font = '700 13px "Noto Sans TC", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.8)'; g.strokeText(p.name || '玩家', p.x, top); g.fillStyle = mine ? '#2de2e6' : '#e9eef5'; g.fillText(p.name || '玩家', p.x, top);
    if (p.sayT > 0 && p.say) {
      g.font = '700 14px "Noto Sans TC", sans-serif'; const w = Math.min(260, g.measureText(p.say).width + 18), a = Math.min(1, p.sayT * 2);
      g.globalAlpha = a; g.fillStyle = 'rgba(245,247,250,.96)'; g.beginPath(); g.roundRect(p.x - w / 2, top - 44, w, 26, 8); g.fill(); g.beginPath(); g.moveTo(p.x - 6, top - 19); g.lineTo(p.x + 6, top - 19); g.lineTo(p.x, top - 12); g.fill();
      g.fillStyle = '#10131a'; g.fillText(p.say, p.x, top - 26, 244); g.globalAlpha = 1;
    }
  }
}
