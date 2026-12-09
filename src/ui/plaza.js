// 據點大廳：城市祕密據點。可以走動、看到其他玩家、聊天、做表情，走到設施前按 E（手機點按鈕）使用設施；
// 也可以直接點地面走過去、點建築走過去並打開。鴿子、街貓、落葉、晝夜都只在各自畫面上跑，不佔伺服器流量。
// 省伺服器用量：位置只在改變方向 / 停下時送出，而且最快每 2 秒一次；其他人的位置由各自畫面依方向推算（含碰撞），收到新位置再平滑修正。
import { perf } from '../core/perf.js';
import { SERVER } from '../core/config.js';
import { cloud } from '../net/cloud.js';
import { drawChar, charHeight, loadSet } from '../render/chibi.js';
import { CHARS } from '../data/characters.js';
import { FAC, LW as W, LH as H, BOUND, SPAWN, loadLobby, drawGroundCached, sprites, drawSprite, drawFlat, drawShadows, drawLights, drawGrade, drawGlow, drawSigns, drawFountain, drawLeaves, dayPhase, facilityAt, blocked, nearFacility, drawMini, setGrowth, worldBox, flagItems } from './lobbymap.js';
import { Residents } from './residents.js';
import { save } from '../core/save.js';
import { MATS } from '../data/supply.js';
import { Life } from './lobbylife.js';
import { rankInfo } from '../net/rank.js';
import { memInfo } from '../net/memorial.js';
import { memItems } from './memfx.js';
import { frInfo, FR_ERR } from '../net/friends.js';
import { gInfo } from '../net/guild.js';
import { cardHtml } from './friendsui.js';
import { portrait } from '../render/chibi.js';
import { PartyUI } from './party.js';
import { Tour, gateOpen, gateMsg, newGates } from './guide.js';

// 表情（鍵盤 1～6）。伺服器只轉發這幾種
export const EMOTES = ['👋', '❤️', '😂', '🎉', '👍', '😢'];

const SPEED = 260, SEND_GAP = 2000;      // 免費額度：50 人測試約每人每分鐘 11 則（含聊天）
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Plaza {
  constructor(app) { this.app = app; this.on = false; this.peers = new Map(); this.me = null; this.ws = null; this.sent = 0; }
  start(root, look) {
    this.root = root; this.on = true; this.look = look; this.peers.clear(); this.retry = 0; rankInfo.load(); memInfo.load(); this.frNote(); gInfo.load(true).then(() => { if (this.on && this.me) this.me.g = gInfo.myTag(); });
    this.cv = root.querySelector('#plazacv'); this.g = this.cv.getContext('2d'); this.log = root.querySelector('#plazalog'); this.inp = root.querySelector('#plazain'); this.stat = root.querySelector('#plazastat');
    this.me = { id: cloud.id, name: this.app.saveName(), x: SPAWN.x + (Math.random() - 0.5) * 300, y: SPAWN.y + (Math.random() - 0.5) * 100, dx: 0, dy: 0, face: 1, t: 0, look, say: '', sayT: 0 };
    this.lastSent = { dx: 0, dy: 0, at: 0 }; this.pend = false;
    this.loadLook(look); loadLobby(); this.L = sprites(); this.fac = null; this.life = new Life(); this.res = new Residents(); this.gst = undefined; this.npc = null; this.goal = null; this.ph = dayPhase(); this.phAt = 0; this.emoAt = 0;
    root.querySelectorAll('[data-emo]').forEach((b) => b.addEventListener('click', () => this.emote(+b.dataset.emo)));
    this.useBtn = root.querySelector('#plazause'); if (this.useBtn) this.useBtn.addEventListener('click', () => this.use());
    this.inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { this.say(this.inp.value); this.inp.value = ''; } e.stopPropagation(); });
    this.onKey = (e) => { if (!this.on || document.activeElement === this.inp || /^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '')) return; if (e.key === 'Enter') { this.inp.focus(); e.preventDefault(); } else if (e.code === 'KeyE' || e.code === 'Space') { this.use(); e.preventDefault(); } else if (/^Digit[1-6]$/.test(e.code)) { this.emote(+e.code.slice(5) - 1); } };
    addEventListener('keydown', this.onKey);
    this.touch = { id: null, ox: 0, oy: 0, mx: 0, my: 0 };
    // 滑鼠點一下：走到那裡（點到建築就走過去並打開）。手指：拖曳＝搖桿，輕點＝走過去
    this.cv.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') { if (e.button === 0) this.clickTo(e.clientX, e.clientY); return; }
      this.touchUI = true; this.touch.id = e.pointerId; this.touch.ox = e.clientX; this.touch.oy = e.clientY; this.touch.drag = false; this.cv.setPointerCapture(e.pointerId);
    });
    this.cv.addEventListener('pointermove', (e) => { if (e.pointerId !== this.touch.id) return; const dx = e.clientX - this.touch.ox, dy = e.clientY - this.touch.oy, d = Math.hypot(dx, dy); if (d > 14) { this.touch.drag = true; this.goal = null; } this.touch.mx = d < 10 ? 0 : dx / Math.max(d, 50); this.touch.my = d < 10 ? 0 : dy / Math.max(d, 50); });
    const end = (e) => { if (e.pointerId === this.touch.id) { if (!this.touch.drag && e.type === 'pointerup') this.clickTo(e.clientX, e.clientY); this.touch.id = null; this.touch.mx = this.touch.my = 0; } };
    this.cv.addEventListener('pointerup', end); this.cv.addEventListener('pointercancel', end);
    this.pt = new PartyUI(this);      // 第 14 項：大廳組隊
    this.connect();
    // 新手引導：第一次進大廳跑導覽；剛開放的功能提示一次；還沒打過第一關就指向傳送門
    this.camT = null; this.camP = null; this.tour = null; this.hint = null;
    if (!save.data.tour && !save.data.open) setTimeout(() => { if (this.on && !this.tour) new Tour(this).start(); }, 700);
    else if (!save.data.open && !(save.data.cleared || {})['R1-1']) this.hint = FAC.find((f) => f.id === 'portal') || null;
    { const ng = newGates(); if (ng.length) setTimeout(() => { if (this.on) { this.app.toast('新功能開放：' + ng.join('、')); this.sys('新功能開放：' + ng.join('、')); } }, 900); }
    this.last = performance.now();
    const loop = (now) => { if (!this.on) return; const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.update(dt, now); perf.tick(dt); this.draw(now / 1000); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }
  stop() {
    this.closeCard(); if (this.pt) this.pt.stop();
    this.on = false; cancelAnimationFrame(this.raf); removeEventListener('keydown', this.onKey); clearTimeout(this.rt); clearInterval(this.hb);
    if (this.ws) { this.ws.onclose = null; try { this.ws.close(); } catch (e) { /* 已關閉 */ } this.ws = null; }
  }
  setStat(s) { if (this.stat) this.stat.textContent = s; }
  connect() {
    if (!this.on) return;
    if (!SERVER || !cloud.token) { this.setStat('尚未連上伺服器'); this.rt = setTimeout(() => this.connect(), 2000); return; }
    this.setStat('連線中…');
    const ws = new WebSocket(SERVER.replace(/^http/, 'ws') + `/lobby?ch=${this.app.plazaCh | 0}&t=${cloud.token}&look=${encodeURIComponent(this.look)}`);      // 第 15 項：想去的頻道（0＝自動分配：先找好友、公會成員，再找人多的）
    this.ws = ws;
    ws.onopen = () => { this.retry = 0; clearInterval(this.hb); this.hb = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 30000); };      // 心跳由平台直接回覆，不計入伺服器運算
    ws.onmessage = (e) => { if (e.data === 'pong') return; let m; try { m = JSON.parse(e.data); } catch (err) { return; } this.onMsg(m); };
    ws.onclose = (e) => { clearInterval(this.hb); if (!this.on) return; if (e.code === 4001) { this.setStat('這個帳號在別的分頁或裝置進了大廳'); return; } if (e.code === 4002) { this.app.toast(`頻道 ${this.app.plazaCh} 已經滿了，改為自動分配`); this.app.plazaCh = 0; this.peers.clear(); this.connect(); return; } this.peers.clear(); this.setStat('連線中斷，重新連線中…'); this.rt = setTimeout(() => this.connect(), Math.min(15000, 1500 * ++this.retry)); };
  }
  onMsg(m) {
    const now = performance.now();
    if (m.t === 'hello') { this.onCh(m); this.peers.clear(); for (const p of m.peers) this.addPeer(p, now); this.sendMove(true); this.count(); this.pt.onHello(m.recs); }
    else if (m.t === 'pinv') this.pt.onInvite(m);
    else if (m.t === 'prec') this.pt.onRec(m);
    else if (m.t === 'join') { this.addPeer(m.p, now); this.sys(`${m.p.name || '玩家'} 進入大廳`); this.count(); }
    else if (m.t === 'leave') { this.pt.onLeave(m.id); const p = this.peers.get(m.id); if (p) { this.sys(`${p.name || '玩家'} 離開了`); this.peers.delete(m.id); this.count(); } }
    else if (m.t === 'mv') { const p = this.peers.get(m.id); if (p) { p.sx = m.x; p.sy = m.y; p.dx = m.dx; p.dy = m.dy; p.at = now; if (Math.abs(m.dx) > 0.15) p.face = m.dx > 0 ? 1 : -1; } }
    else if (m.t === 'news') { this.sys('⚑ ' + m.text); this.app.toast('⚑ ' + m.text); }      // 全服消息：進度里程碑、首次攻克、新區域開放
    else if (m.t === 'emo') { const p = this.peers.get(m.id); if (p && EMOTES[m.e] !== undefined) { p.emo = EMOTES[m.e]; p.emoT = 2.6; } }
    else if (m.t === 'say') { const p = m.id === this.me.id ? this.me : this.peers.get(m.id); if (p) { p.say = m.text; p.sayT = 4.5; this.line(p.name || '玩家', m.text, p === this.me); } }
  }
  loadLook(look) { const [c, set] = String(look || '').split('|'); if (set && CHARS[c]) loadSet(c, set); }
  addPeer(p, now) { if (p.id === this.me.id) return; this.loadLook(p.look); this.peers.set(p.id, { id: p.id, name: p.name, g: p.g || '', x: p.x, y: p.y, sx: p.x, sy: p.y, dx: p.dx || 0, dy: p.dy || 0, at: now, face: 1, t: Math.random() * 9, look: p.look || '', say: '', sayT: 0 }); }
  count() { this.setStat(`${this.ch ? '' : '大廳：'}${this.peers.size + 1} 人`); }
  // ── 第 15 項：頻道 ──
  onCh(m) {
    const was = this.ch; this.ch = m.ch | 0;
    if (this.ch) { const want = this.app.plazaCh | 0; this.app.plazaCh = this.ch; if (m.moved && want && want !== this.ch) this.app.toast(`頻道 ${want} 已滿，幫你分到頻道 ${this.ch}`); else if (was && was !== this.ch) this.sys(`已切換到頻道 ${this.ch}`); }
    const b = this.root.querySelector('#plazach'); if (b) { b.hidden = !this.ch; b.textContent = `頻道 ${this.ch} ▾`; if (!b.onclick) b.onclick = () => this.openCh(); }
    const s = this.app.session; if (s.party && s.isHost() && this.ch && s.lobby.ch !== this.ch) { s.lobby.ch = this.ch; s.syncLobby(); }      // 隊員會跟著隊長的頻道
  }
  switchCh(n, why) {
    if (!n || n === this.ch) return;
    this.app.plazaCh = n; if (why) this.app.toast(why);
    if (this.ws) { this.ws.onclose = null; try { this.ws.close(); } catch (e) { /* 已關閉 */ } this.ws = null; }
    clearTimeout(this.rt); clearInterval(this.hb); this.peers.clear(); this.closeCard(); this.connect();
  }
  async openCh() {
    this.closeCard();
    const w = this.cardEl = document.createElement('div'); w.className = 'pcardwrap'; w.innerHTML = '<div class="pcard chlist"><div class="dim">讀取頻道…</div></div>';
    this.root.appendChild(w); w.addEventListener('pointerdown', (e) => e.stopPropagation());
    w.addEventListener('click', (e) => { const b = e.target.closest('[data-ch]'); if (!b && e.target !== w) return; this.closeCard(); if (b && +b.dataset.ch) this.switchCh(+b.dataset.ch); });
    const [r] = await Promise.all([cloud.api('/chan'), frInfo.load(true)]);
    if (this.cardEl !== w) return;
    if (r.s !== 200) { w.firstChild.innerHTML = '<div>讀不到頻道資料</div><button class="btn ghost" data-ch="0">關閉</button>'; return; }
    const cap = r.j.cap || 30, fr = new Map(); for (const f of (frInfo.st && frInfo.st.friends) || []) if (f.lobby && f.ch) fr.set(f.ch, (fr.get(f.ch) || 0) + 1);
    const list = r.j.list.slice(); if (!list.some((c) => c.ch === this.ch)) list.push({ ch: this.ch, n: this.peers.size + 1 });
    const free = (() => { let c = 1; while (list.some((x) => x.ch === c)) c++; return c; })();
    const rows = list.sort((a, b) => a.ch - b.ch).map((c) => { const me = c.ch === this.ch, n = me ? this.peers.size + 1 : c.n, full = n >= cap;
      return `<div class="chrow${me ? ' me' : ''}"><b>頻道 ${c.ch}</b><span class="chbar"><i style="width:${Math.min(100, n / cap * 100)}%"></i></span><span>${n}/${cap}</span>${fr.get(c.ch) && !me ? `<em>好友 ${fr.get(c.ch)}</em>` : '<em></em>'}${me ? '<span class="dim">目前</span>' : full ? '<button class="btn small" disabled>已滿</button>' : `<button class="btn small" data-ch="${c.ch}">切換</button>`}</div>`; }).join('');
    w.firstChild.innerHTML = `<div class="pthead"><b>☰ 大廳頻道</b><span class="dim">每個頻道最多 ${cap} 人。聊天只有同頻道看得到，全服消息每個頻道都會收到</span><button class="btn small ghost" data-ch="0">✕</button></div>
      <div class="chrows">${rows}</div><div class="ptbtns" style="margin-top:8px"><button class="btn small ghost" data-ch="${free}">開一個人少的頻道（頻道 ${free}）</button></div>`;
  }
  line(name, text, mine) { const d = document.createElement('div'); d.innerHTML = `<b${mine ? ' class="me"' : ''}>${esc(name)}</b> ${esc(text)}`; this.log.appendChild(d); while (this.log.children.length > 40) this.log.firstChild.remove(); this.log.scrollTop = 1e6; }
  sys(text) { const d = document.createElement('div'); d.className = 'sys'; d.textContent = text; this.log.appendChild(d); while (this.log.children.length > 40) this.log.firstChild.remove(); this.log.scrollTop = 1e6; }
  say(text) { text = String(text || '').trim().slice(0, 60); if (text && this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify({ t: 'say', text })); this.sent++; } this.inp.blur(); }
  emote(i) {
    const now = performance.now(); if (EMOTES[i] === undefined || now - this.emoAt < 1500) return; this.emoAt = now;
    this.me.emo = EMOTES[i]; this.me.emoT = 2.6;
    if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify({ t: 'emo', e: i })); this.sent++; }
  }
  // 好友：進大廳時讀一次好友頁，郵局按鈕顯示提醒數，有新邀請／禮物／信就提示一次
  frNote() {
    frInfo.load(true).then((S) => {
      if (!this.on || !S) return;
      const b = this.root.querySelector('#frbadge'), n = frInfo.badge(); if (b) { b.hidden = !n; b.textContent = n; }
      const on = S.friends.filter((f) => f.lobby).length, parts = [];
      if (S.reqIn.length) parts.push(`${S.reqIn.length} 個好友邀請`); if (S.gifts && S.recv < S.recvCap) parts.push(`${S.gifts} 份禮物`); if (S.unread) parts.push(`${S.unread} 封信`);
      if (parts.length) this.app.toast(`✉ 郵局有 ${parts.join('、')}`);
      if (on) this.sys(`☺ ${on} 位好友也在大廳`);
    });
  }
  // 大廳點玩家：跳出名片（可以加好友）
  peerAt(x, y) { let best = null, bd = 1e9; for (const p of this.peers.values()) { const d = Math.abs(x - p.x) + Math.abs(y - (p.y - 45)) * 0.6; const [c] = String(p.look || "").split("|"), h = charHeight(CHARS[c] ? c : "tingge") * 1.1; if (Math.abs(x - p.x) < 36 && y > p.y - h && y < p.y + 14 && d < bd) { bd = d; best = p; } } return best; }
  openCard(p) {
    this.closeCard();
    const w = this.cardEl = document.createElement('div'); w.className = 'pcardwrap'; w.innerHTML = `<div class="pcard"><div class="dim">讀取 ${p.name || '玩家'} 的名片…</div></div>`;
    this.root.appendChild(w);
    let card = null;
    const draw = (msg) => { if (this.cardEl !== w) return; w.firstChild.innerHTML = cardHtml(card, { attr: 'data-fc', close: true, msg });
      { const fb = w.querySelector('.fcb'), same = this.pt.mark(p.id); if (fb && card.rel !== 'me') fb.insertAdjacentHTML('afterbegin', same ? '<button class="btn" disabled>☰ 同一隊</button>' : '<button class="btn primary" data-fc="fcparty">☰ 邀請組隊</button>'); }      // 第 14 項：名片上邀請組隊
      w.querySelectorAll('i[data-p]').forEach((el) => el.replaceWith(portrait(el.dataset.p, +el.dataset.s, el.dataset.set || ''))); };
    frInfo.card(p.id).then((r) => { if (r.ok) { card = r.card; if (p.look) card.look = p.look; draw(); } else if (this.cardEl === w) w.firstChild.innerHTML = `<div>${FR_ERR[r.error] || '讀不到名片'}</div><button class="btn ghost" data-fc="fcclose">關閉</button>`; });
    w.addEventListener('pointerdown', (e) => e.stopPropagation());
    w.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-fc]'); if (!b && e.target !== w) return;
      const a = b ? b.dataset.fc : 'fcclose';
      if (a === 'fcclose') { this.closeCard(); return; }
      if (!card) return;
      if (a === 'fcparty') { this.closeCard(); this.pt.invite(p.id, p.name); return; }
      b.disabled = true;
      const r = await frInfo.act(a === 'fcreq' ? 'req' : 'accept', { id: card.id });
      if (r.ok) card.rel = r.rel;
      draw(r.error ? FR_ERR[r.error] || '失敗了' : r.rel === 'friend' ? '成為好友了！' : '邀請送出了，對方同意後就是好友');
      if (r.ok && r.rel === 'friend') this.sys(`☺ 和 ${card.name} 成為好友了`);
    });
  }
  party(flash) { if (this.pt) this.pt.render(flash); }
  openBoard() { if (this.pt) this.pt.openBoard(); }
  closeCard() { if (this.cardEl) { this.cardEl.remove(); this.cardEl = null; } }
  // 螢幕座標 → 地圖座標，設定要走去的地方
  clickTo(sx, sy) {
    const v = this.view; if (!v) return; const r = this.cv.getBoundingClientRect();
    const x = (sx - r.left) / v.sc + v.cx - v.vw / 2, y = (sy - r.top) / v.sc + v.cy - v.vh / 2;
    const peer = this.peerAt(x, y); if (peer) { this.openCard(peer); return; }
    const cat = this.life.catNear(x, y);
    const f = facilityAt(x, y);
    if (f) this.goal = { x: f.x, y: f.flat ? f.y - 120 : f.y + 40, f, stuck: 0 };
    else this.goal = { x, y, cat, stuck: 0 };
    this.mark = { x: this.goal.x, y: this.goal.y, t: 0 };
  }
  sendMove(force) {
    const me = this.me, now = performance.now();
    if (!this.ws || this.ws.readyState !== 1) return;
    if (!force && now - this.lastSent.at < SEND_GAP) { this.pend = true; return; }      // 太頻繁：先記著，時間到再送最新的狀態
    this.pend = false; this.lastSent = { dx: me.dx, dy: me.dy, at: now };
    this.ws.send(JSON.stringify({ t: 'mv', x: Math.round(me.x), y: Math.round(me.y), dx: +me.dx.toFixed(2), dy: +me.dy.toFixed(2) })); this.sent++;
  }
  update(dt, now) {
    const me = this.me, typing = /^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '');
    let mx = 0, my = 0;
    if (!typing) { const k = this.app.input.keys; mx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0); my = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0); }
    if (!mx && !my) { mx = this.touch.mx; my = this.touch.my; }
    if (this.tour) { mx = my = 0; this.goal = null; }      // 導覽中：角色先不動
    if (mx || my) this.goal = null;
    const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
    // 方向量化成 8 向，避免搖桿的微小抖動一直觸發回報
    let qx = 0, qy = 0; if (l > 0.2) { const a = Math.round(Math.atan2(my, mx) / (Math.PI / 4)) * (Math.PI / 4); qx = Math.cos(a); qy = Math.sin(a); }
    // 點地面走路：直線走過去（方向不變就不送訊息），被擋住太久就放棄
    const gl = this.goal;
    if (gl && !qx && !qy) {
      const d = Math.hypot(gl.x - me.x, gl.y - me.y);
      if (d < 10 || gl.stuck > 0.6 || (gl.f && nearFacility(me.x, me.y) === gl.f)) { const tf = gl.f; this.goal = null; if (tf && nearFacility(me.x, me.y) === tf) { this.fac = tf; this.use(); } else if (gl.cat && this.life.catNear(me.x, me.y) === gl.cat) this.life.pet(gl.cat); }
      else { const a = Math.atan2(gl.y - me.y, gl.x - me.x); qx = +Math.cos(a).toFixed(2); qy = +Math.sin(a).toFixed(2); }
    }
    { const ox = me.x, oy = me.y, nx = me.x + qx * SPEED * dt, ny = me.y + qy * SPEED * dt; if (!blocked(nx, me.y)) me.x = nx; if (!blocked(me.x, ny)) me.y = ny; if (this.goal) this.goal.stuck = Math.hypot(me.x - ox, me.y - oy) < SPEED * dt * 0.3 ? this.goal.stuck + dt : 0; }
    // 全服進度：紀念碑資料一更新，大廳就跟著長大（新紀念物、新街區、居民）
    if (memInfo.st !== this.gst) { this.gst = memInfo.st; const pl = (this.gst && this.gst.plaques) || []; if (setGrowth(pl)) this.L = sprites(); this.res.sync(new Set(pl.map((q) => +q.region))); }
    this.res.update(dt);
    const f = nearFacility(me.x, me.y), npc = this.res.near(me.x, me.y);
    if (f !== this.fac || npc !== this.npc) { this.fac = f; this.npc = npc; if (this.useBtn) { this.useBtn.hidden = !f && !npc; if (npc) this.useBtn.textContent = '和' + npc.name + '說話'; else if (f) this.useBtn.textContent = !f.ready ? f.name + '（施工中）' : gateOpen(f.act) ? f.name : '🔒 ' + f.name; } }
    if (Math.abs(qx) > 0.15) me.face = qx > 0 ? 1 : -1;
    if (Math.abs(qx - me.dx) > 0.01 || Math.abs(qy - me.dy) > 0.01) { me.dx = qx; me.dy = qy; this.sendMove(false); }
    else if (this.pend && now - this.lastSent.at >= SEND_GAP) this.sendMove(false);
    me.t += dt; if (me.sayT > 0) me.sayT -= dt; if (me.emoT > 0) me.emoT -= dt;
    if (this.mark) { this.mark.t += dt; if (this.mark.t > 0.8) this.mark = null; }
    this.life.update(dt, [me, ...this.peers.values()]);
    if ((this.phAt += dt) > 30) { this.phAt = 0; this.ph = dayPhase(); }
    for (const p of this.peers.values()) {
      // 依最後回報的位置與方向往前推算（跟自己一樣會被建築擋住），畫面上的位置再平滑靠過去
      const el = (now - p.at) / 1000, go = el < 12;      // 超過 12 秒沒消息就停下，避免斷線的人一直走
      if (go && (p.dx || p.dy)) { const nx = p.sx + p.dx * SPEED * dt, ny = p.sy + p.dy * SPEED * dt; if (!blocked(nx, p.sy)) p.sx = nx; if (!blocked(p.sx, ny)) p.sy = ny; }
      const k = Math.min(1, dt * 6); p.x += (p.sx - p.x) * k; p.y += (p.sy - p.y) * k;
      p.moving = go && (Math.abs(p.dx) + Math.abs(p.dy) > 0.1);
      p.t += dt; if (p.sayT > 0) p.sayT -= dt; if (p.emoT > 0) p.emoT -= dt;
    }
    this.dt = dt;
  }
  draw(t) {
    const cv = this.cv, g = this.g, dpr = perf.dpr(), cw = cv.clientWidth, ch = cv.clientHeight;
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
    const sc = Math.max(cw / 1280, ch / 720) * (cw < 700 ? 1.25 : 1), vw = cw / sc, vh = ch / sc, me = this.me;
    const B = worldBox(), clamp = (v, a, b) => (a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v)));
    // 鏡頭：平常跟著自己；導覽時平滑移到要介紹的建築
    const fx = this.camT ? this.camT.x : me.x, fy = this.camT ? this.camT.y : me.y - 40;
    if (this.camT) this.camGlide = true;      // 鏡頭只在導覽移動、導覽結束回到角色時平滑；平常走路直接跟住角色，不會拖在後面
    if (!this.camP || !this.camGlide) this.camP = { x: fx, y: fy }; else { const k = Math.min(1, (this.dt || 0.016) * 5); this.camP.x += (fx - this.camP.x) * k; this.camP.y += (fy - this.camP.y) * k; if (!this.camT && Math.hypot(this.camP.x - fx, this.camP.y - fy) < 6) this.camGlide = false; }
    const cx = clamp(this.camP.x, B.x0 + vw / 2, B.x1 - vw / 2), cy = clamp(this.camP.y, B.y0 + vh / 2, B.y1 - vh / 2);
    g.setTransform(dpr * sc, 0, 0, dpr * sc, 0, 0); g.fillStyle = '#07090f'; g.fillRect(0, 0, vw, vh);
    g.translate(vw / 2 - cx, vh / 2 - cy); this.view = { sc, cx, cy, vw, vh };
    drawGroundCached(g, cx - vw / 2, cy - vh / 2, vw, vh, t, dpr * sc); g.setTransform(dpr * sc, 0, 0, dpr * sc, 0, 0); g.translate(vw / 2 - cx, vh / 2 - cy);      // 地面用快取貼圖
    // 點地面的落點標記
    if (this.mark) { const k = this.mark.t / 0.8; g.strokeStyle = `rgba(45,226,230,${1 - k})`; g.lineWidth = 3; g.beginPath(); g.ellipse(this.mark.x, this.mark.y, 10 + k * 18, (10 + k * 18) * 0.45, 0, 0, 6.283); g.stroke(); }
    drawFlat(g, this.L);
    const vx0 = cx - vw / 2 - 600, vx1 = cx + vw / 2 + 600, vy0 = cy - vh / 2 - 100, vy1 = cy + vh / 2 + 900;
    drawShadows(g, this.L, vx0, vx1, vy0, vy1);
    this.life.shadows(g, vx0, vx1, vy0, vy1);
    for (const p of [...this.peers.values(), me]) { g.fillStyle = 'rgba(26,20,48,.28)'; g.beginPath(); g.ellipse(p.x + 10, p.y + 2, 24, 8, -0.2, 0, 6.283); g.fill(); }
    // 自己腳下的青色圈：人多時一眼找到自己
    g.strokeStyle = 'rgba(45,226,230,.85)'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(me.x, me.y + 2, 26, 10, 0, 0, 6.283); g.stroke();
    if (this.pt && this.pt.marks.size) for (const p of this.peers.values()) { const c = this.pt.mark(p.id); if (c) { g.strokeStyle = c; g.globalAlpha = 0.7; g.lineWidth = 2; g.setLineDash([6, 5]); g.beginPath(); g.ellipse(p.x, p.y + 2, 24, 9, 0, 0, 6.283); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; } }      // 隊友腳下的虛線圈
    const all = [...this.peers.values(), me].map((p) => ({ p, y: p.y })).concat(this.L.filter((s) => !s.flat && s.x > vx0 && s.x < vx1 && s.y + (s.oy || 0) > vy0 && s.y + (s.oy || 0) < vy1), this.life.items(vx0, vx1, vy0, vy1), memItems(memInfo.st, t).filter((o) => o.y > vy0 && o.y < vy1), this.res.items(vx0, vx1, vy0, vy1), flagItems(vx0, vx1, vy0, vy1, t)).sort((a, b) => a.y - b.y);
    for (const o of all) { if (o.p) this.drawOne(g, o.p, t, o.p === me); else if (o.draw) o.draw(g); else drawSprite(g, o, me); }
    drawFountain(g, t); drawLeaves(g, vx0, vx1, vy0, vy1, this.dt || 0.016); this.life.drawHearts(g);
    drawLights(g, vx0, vx1, vy0 - 300, vy1, t);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); drawGrade(g, cw, ch, this.ph);
    g.setTransform(dpr * sc, 0, 0, dpr * sc, 0, 0); g.translate(vw / 2 - cx, vh / 2 - cy);
    drawGlow(g, vx0, vx1, vy0, vy1, t, this.ph);
    // 名字與對話框畫在色調之上，晚上也看得清楚
    const crowd = this.peers.size > 8;
    for (const p of [...this.peers.values(), me]) if (p.x > vx0 && p.x < vx1 && p.y > vy0 && p.y < vy1) this.drawTag(g, p, p === me, crowd);
    drawSigns(g, vx0, vx1, vy0, vy1 + 400, this.npc ? null : this.fac);
    this.res.drawTags(g, me, this.npc, this.touchUI, t);
    if (this.fac && !this.npc) this.drawPrompt(g, this.fac, t);
    { const hf = (this.camT && this.camT.f) || this.hint; if (hf) {      // 導覽中介紹的建築／新手要去的傳送門：腳下發光圈＋上方箭頭
      if (this.hint && (save.data.cleared || {})['R1-1']) this.hint = null;
      const r = hf.w * 0.42 + Math.sin(t * 4) * 6, y0 = hf.y - (hf.flat ? 60 : hf.w * 0.75) - 70 + Math.sin(t * 5) * 8;
      g.strokeStyle = 'rgba(61,242,210,.9)'; g.lineWidth = 4; g.setLineDash([16, 10]); g.lineDashOffset = -t * 40; g.beginPath(); g.ellipse(hf.x, hf.y, r, r * 0.38, 0, 0, 6.283); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#3df2d2'; g.beginPath(); g.moveTo(hf.x, y0 + 26); g.lineTo(hf.x - 18, y0); g.lineTo(hf.x + 18, y0); g.closePath(); g.fill();
      if (!this.camT) { g.font = '900 18px "Noto Sans TC", sans-serif'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = 'rgba(5,6,10,.9)'; g.strokeText('從這裡出擊', hf.x, y0 - 12); g.fillText('從這裡出擊', hf.x, y0 - 12); }
    } }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const low = ch < 500, mw = low ? Math.min(150, cw * 0.2) : Math.min(220, cw * 0.28); drawMini(g, cw - mw - (low ? 8 : 12), low ? 8 : 54, mw, me, this.peers.values());      // 橫向手機：小地圖縮小、貼齊上緣
  }
  drawPrompt(g, f, t) {
    const y = f.y - (f.flat ? 60 : f.w * 0.75) - 30 + Math.sin(t * 3) * 4, txt = !f.ready ? '🚧 ' + f.name + '（施工中）' : !gateOpen(f.act) ? '🔒 ' + f.name : (this.touchUI ? '' : '［E］') + f.name;
    g.font = '800 17px "Noto Sans TC", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(txt).width + 26;
    g.fillStyle = 'rgba(16,20,30,.88)'; g.beginPath(); g.roundRect(f.x - w / 2, y - 17, w, 34, 17); g.fill();
    g.strokeStyle = '#2de2e6'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#fff'; g.fillText(txt, f.x, y + 1);
  }
  use() {
    const f = this.fac;
    if (this.npc) { const p = this.npc; this.res.talk(p, this.me); const n = save.residentGift(p.img, p.r); if (n) { const m = MATS[p.r - 1]; this.app.toast(`${p.name}送你 ${m.name} ×${n}（補給材料）`); } return; }
    if (!f) { const c = this.life.catNear(this.me.x, this.me.y); if (c) this.life.pet(c); return; }
    if (f.flavor) { this.app.toast(f.flavor); return; }
    if (!f.ready) { this.app.toast(`${f.name}：施工中，功能完成後就會蓋好`); return; }
    if (!gateOpen(f.act)) { this.app.toast(gateMsg(f.act)); return; }
    this.app.screens.fromPlaza(f.act);
  }
  drawOne(g, p, t, mine) {
    const [charId, set] = String(p.look || '').split('|'), id = CHARS[charId] ? charId : 'tingge', moving = mine ? (Math.abs(p.dx) + Math.abs(p.dy) > 0.1) : p.moving;
    const hop = p.emoT > 2.1 ? Math.sin((2.6 - p.emoT) / 0.5 * Math.PI) * 10 : 0;      // 做表情時跳一下
    g.save(); g.translate(p.x, p.y - hop); drawChar(g, id, { t: p.t, moving, atk: 0, aim: 0, flip: p.face < 0, set: set || '-' }); g.restore();
  }
  // 名字、表情、對話框。人多時只顯示附近、正在說話或做表情的人的名字，畫面才不會被名字蓋滿
  drawTag(g, p, mine, crowd) {
    const [charId] = String(p.look || '').split('|'), id = CHARS[charId] ? charId : 'tingge', top = p.y - charHeight(id) * 1.15 - 14, me = this.me;
    const dist = Math.hypot(p.x - me.x, p.y - me.y), talk = p.sayT > 0 || p.emoT > 0;
    const na = mine || talk || !crowd ? 1 : Math.max(0, Math.min(1, (420 - dist) / 160));
    if (na > 0) {
      g.globalAlpha = na; g.font = '700 13px "Noto Sans TC", sans-serif'; g.textBaseline = 'alphabetic'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.8)';
      const nm = p.name || '玩家', [gt, gc] = String(p.g || '').split('|'), tg = gt ? `[${gt}]` : '';      // 公會縮寫（第 13 項）顯示在名字左邊
      const pc = this.pt && this.pt.mark(p.id), pw = pc ? 16 : 0;      // 同隊的人（第 14 項）：名字前面一顆隊伍顏色的菱形
      const nw = g.measureText(nm).width, tw = tg ? g.measureText(tg).width + 4 : 0, x0 = p.x - (nw + tw + pw) / 2 + pw;
      g.textAlign = 'left';
      if (pc) { const dx = x0 - 9, dy = top - 5; g.beginPath(); g.moveTo(dx, dy - 7); g.lineTo(dx + 6, dy); g.lineTo(dx, dy + 7); g.lineTo(dx - 6, dy); g.closePath(); g.fillStyle = pc; g.fill(); g.lineWidth = 2; g.stroke(); g.lineWidth = 3; }
      if (tg) { g.strokeText(tg, x0, top); g.fillStyle = gc || '#ffd23c'; g.fillText(tg, x0, top); }
      g.strokeText(nm, x0 + tw, top); g.fillStyle = mine ? '#2de2e6' : '#e9eef5'; g.fillText(nm, x0 + tw, top); g.textAlign = 'center'; g.globalAlpha = 1;
    }
    const ttl = rankInfo.titles(p.id)[0];      // 上週排行榜前三的稱號
    if (ttl && na > 0) { g.globalAlpha = na; g.font = '700 11px "Noto Sans TC", sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText('♛ ' + ttl, p.x, top - 16); g.fillStyle = '#ffd23c'; g.fillText('♛ ' + ttl, p.x, top - 16); g.globalAlpha = 1; }
    if (p.emoT > 0 && p.emo) {
      const k = 2.6 - p.emoT, s = k < 0.2 ? k / 0.2 * 1.25 : k < 0.35 ? 1.25 - (k - 0.2) / 0.15 * 0.25 : 1, y = top - (p.sayT > 0 ? 64 : 22) - Math.min(8, k * 20);
      g.globalAlpha = Math.min(1, p.emoT * 2); g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(p.x, y, 19 * s, 0, 6.283); g.fill();
      g.font = `${Math.round(24 * s)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.emo, p.x, y + 1); g.globalAlpha = 1; g.textBaseline = 'alphabetic';
    }
    if (p.sayT > 0 && p.say) {
      g.font = '700 14px "Noto Sans TC", sans-serif'; const w = Math.min(260, g.measureText(p.say).width + 18), a = Math.min(1, p.sayT * 2);
      g.globalAlpha = a; g.fillStyle = 'rgba(245,247,250,.96)'; g.beginPath(); g.roundRect(p.x - w / 2, top - 44, w, 26, 8); g.fill(); g.beginPath(); g.moveTo(p.x - 6, top - 19); g.lineTo(p.x + 6, top - 19); g.lineTo(p.x, top - 12); g.fill();
      g.fillStyle = '#10131a'; g.fillText(p.say, p.x, top - 26, 244); g.globalAlpha = 1;
    }
  }
}
