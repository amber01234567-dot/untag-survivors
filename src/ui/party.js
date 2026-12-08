// 第 14 項：大廳組隊。隊伍＝一個 P2P 房間（房主＝隊長），整隊留在大廳裡走動；
// 隊長走到出擊傳送門選關，全隊一起進關卡，打完回大廳、隊伍保留。
// 伺服器只轉送「邀請」和「告示板招募」兩種很少發的訊息；隊伍本身的同步走 P2P，不佔 Cloudflare 額度。
import { SLOT_COLORS } from '../render/renderer.js';
import { CHARS } from '../data/characters.js';
import { REGIONS } from '../data/regions.js';
import { MAX_PLAYERS } from '../sim/const.js';
import { world } from '../net/world.js';
import { frInfo } from '../net/friends.js';
import { NET_KIND } from '../net/session.js';
import { portrait } from '../render/chibi.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CN = '一二三四五六七八九十';
const REC_TTL = 30 * 60e3, REC_GAP = 3200, INV_GAP = 10e3, INV_SHOW = 30e3;
export const regName = (r) => (r && REGIONS[r - 1] ? `區域${CN[r - 1]}・${REGIONS[r - 1].name}` : '不限區域');

export class PartyUI {
  constructor(pz) {
    this.pz = pz; this.app = pz.app; this.ses = pz.app.session;
    this.recs = new Map(); this.marks = new Map(); this.invAt = new Map(); this.sentKey = ''; this.recAt = 0; this.fr = false;
    this.el = pz.root.querySelector('#ptpanel');
    if (this.el) { this.el.addEventListener('click', (e) => this.click(e)); this.el.addEventListener('pointerdown', (e) => e.stopPropagation()); }
    this.render();
  }
  stop() { clearTimeout(this.recT); clearTimeout(this.invT); this.closeBoard(); this.closeInv(); }
  toast(s) { this.app.toast(s); }
  send(m) { const ws = this.pz.ws; if (ws && ws.readyState === 1) { ws.send(JSON.stringify(m)); this.pz.sent++; return true; } return false; }
  // 名牌上的隊伍標記：隊員的顏色（同隊才看得到）
  mark(id) { return this.marks.get(id) || null; }
  full() { return this.ses.lobby.players.length >= MAX_PLAYERS; }

  // ── 角落的隊伍面板 ──
  render(flash) {
    const s = this.ses, el = this.el;
    this.marks.clear();
    if (s.party) s.lobby.players.forEach((p, i) => { if (p.uid) this.marks.set(p.uid, SLOT_COLORS[i]); });
    this.syncRec();
    if (this.board) this.drawBoard();
    // 第 15 項：隊員自動換到隊長的頻道（每個目標頻道只試一次，滿了就不一直重試）
    if (s.party && !s.isHost() && s.lobby.ch && this.pz.ch && s.lobby.ch !== this.pz.ch && this.follow !== s.lobby.ch) { this.follow = s.lobby.ch; this.pz.switchCh(s.lobby.ch, `換到隊長所在的頻道 ${s.lobby.ch}`); }
    if (!s.party) this.follow = 0;
    if (!el) return;
    if (!s.party) {
      el.className = 'ptpanel';
      el.innerHTML = `<div class="pthead"><b>☰ 隊伍</b><span class="dim">未組隊</span><button class="btn small primary" data-pt="make">建立隊伍</button><button class="btn small" data-pt="board">告示板</button></div>`;
      return;
    }
    const P = s.lobby.players, host = s.isHost(), me = s.me() || {};
    const rows = P.map((p, i) => `<div class="ptrow" style="--c:${SLOT_COLORS[i]}"><i data-p="${CHARS[p.charId] ? p.charId : 'tingge'}" data-s="34" data-set="${esc((p.bonus && p.bonus.cos) || '')}"></i>
      <div class="ptn"><b>${p.host ? '★ ' : ''}${esc(p.name)}${p.id === s.myId ? '（你）' : ''}</b><span>${CHARS[p.charId] ? esc(CHARS[p.charId].name) : ''}・Lv ${(p.rank | 0) + 1}</span></div>
      <em class="${p.host ? 'lead' : p.away ? 'away' : p.ready ? 'ok' : ''}">${p.host ? (s.lobby.st || '隊長') : p.away ? '暫離' : p.ready ? '✓ 準備' : '未準備'}</em>${host && !p.host ? `<button class="btn small ghost ptx" data-pt="kick" data-v="${p.id}" title="移出隊伍">✕</button>` : ''}</div>`).join('');
    const tip = host ? (s.canLaunch() ? '走到「出擊傳送門」選關，全隊一起出發' : '等隊員按「準備」，再到「出擊傳送門」選關') : s.lobby.st ? `隊長${s.lobby.st}…` : '隊長走到「出擊傳送門」選關後就會一起出發';
    let frs = '';
    if (this.fr) {
      const F = ((frInfo.st && frInfo.st.friends) || []).filter((f) => this.pz.peers.has(f.id) || (f.lobby && f.ch)).sort((a, b) => this.pz.peers.has(b.id) - this.pz.peers.has(a.id));
      frs = `<div class="ptfr">${F.length ? F.map((f) => `<div><span>${esc(f.name)}${this.pz.peers.has(f.id) ? '' : `<em class="dim">・頻道 ${f.ch}</em>`}</span>${this.marks.has(f.id) ? '<em class="dim">同隊</em>' : `<button class="btn small" data-pt="inv" data-v="${esc(f.id)}">邀請</button>`}</div>`).join('') : '<div class="dim">目前沒有好友在大廳。也可以點大廳裡的玩家，從名片邀請。</div>'}</div>`;
    }
    el.className = 'ptpanel on' + (flash ? ' flash' : '');
    el.innerHTML = `<div class="pthead"><b>☰ 隊伍 ${P.length}/${MAX_PLAYERS}</b><span class="ptcode" title="房號：隊伍外的朋友在首頁輸入房號，或打開邀請連結就能加入">房號 <b>${esc(s.code || '')}</b></span><button class="btn small ghost" data-pt="copy">複製連結</button></div>
      <div class="ptrows">${rows}</div><div class="pttip">${tip}</div>
      <div class="ptbtns">${host ? '' : `<button class="btn small ${me.ready ? '' : 'primary'}" data-pt="ready">${me.ready ? '取消準備' : '準備'}</button>`}
        <button class="btn small${this.fr ? ' on' : ''}" data-pt="fr">邀請好友</button>${host ? `<button class="btn small" data-pt="board">${s.rec ? '招募中…' : '告示板招募'}</button>` : ''}
        <button class="btn small ghost" data-pt="leave">${host && P.length > 1 ? '解散隊伍' : '離開隊伍'}</button></div>${frs}`;
    el.querySelectorAll('i[data-p]').forEach((x) => x.replaceWith(portrait(x.dataset.p, +x.dataset.s, x.dataset.set || '')));
  }
  async click(e) {
    const b = e.target.closest('[data-pt]'); if (!b) return;
    const a = b.dataset.pt, v = b.dataset.v, s = this.ses;
    if (a === 'make') { await this.ensure(); return; }
    if (a === 'board') { this.openBoard(); return; }
    if (a === 'fr') { this.fr = !this.fr; if (this.fr) frInfo.load().then(() => this.render()); this.render(); return; }
    if (a === 'inv') { const f = ((frInfo.st && frInfo.st.friends) || []).find((x) => x.id === v); this.invite(v, f ? f.name : '', f && f.ch); return; }
    if (a === 'ready') { const me = s.me(); if (me) s.updateMe(!me.ready); this.render(); return; }
    if (a === 'kick') { const p = s.lobby.players.find((q) => q.id === +v); if (p && confirm(`把 ${p.name} 移出隊伍？`)) s.kick(+v); return; }
    if (a === 'copy') {
      const url = location.origin + location.pathname + '?room=' + s.code + (NET_KIND === 'local' ? '&net=local' : '');
      try { await navigator.clipboard.writeText(url); this.toast('已複製邀請連結（朋友打開後按「加入房間」）'); } catch (err) { this.toast('房號：' + s.code); }
      return;
    }
    if (a === 'leave') {
      if (s.isHost() && s.lobby.players.length > 1 && !confirm('解散隊伍？隊員會回到單人狀態。')) return;
      this.recOff(); s.disband(); this.fr = false; this.render(); this.toast('已離開隊伍');
    }
  }
  // 還沒有隊伍就建立一個（自己當隊長）
  async ensure() {
    const s = this.ses;
    if (s.party) return true;
    if (s.mode !== 'solo') s.leave();
    this.toast('建立隊伍中…');
    try { await s.startHost(true); } catch (err) { this.toast('建立隊伍失敗：' + (err.message || err)); s.leave(); this.render(); return false; }
    if (!this.pz.on) return true;
    if (this.pz.ch) { s.lobby.ch = this.pz.ch; s.syncLobby(); }      // 第 15 項：記下隊長的頻道
    this.render(true); this.pz.sys('☰ 建立了隊伍，可以邀請大廳裡的玩家或到告示板招募');
    return true;
  }

  // ── 邀請（名片、好友名單） ──
  async invite(id, name, ch) {
    if (!id) return;
    const t = Date.now(); if (t - (this.invAt.get(id) || 0) < INV_GAP) { this.toast('剛邀請過了，等一下再試'); return; }
    const here = this.pz.peers.has(id);
    if (!here && !ch) { this.toast('對方不在大廳'); return; }
    if (!(await this.ensure())) return;
    if (this.full()) { this.toast('隊伍已滿 4 人'); return; }
    if (this.marks.has(id)) { this.toast('已經在同一隊了'); return; }
    if (!this.send({ t: 'pinv', to: id, code: this.ses.code, n: this.ses.lobby.players.length, ch: here ? 0 : ch | 0 })) { this.toast('大廳連線中斷，稍後再試'); return; }
    this.invAt.set(id, t);
    this.toast(`已邀請 ${name || (this.pz.peers.get(id) || {}).name || '玩家'} 組隊${here ? '' : `（對方在頻道 ${ch}，加入後會換到你的頻道）`}`);
  }
  onInvite(m) {
    const s = this.ses;
    if (s.party && s.code === m.code) return;
    this.closeInv();
    const w = this.invEl = document.createElement('div'); w.className = 'ptinv';
    const busy = s.party && s.lobby.players.length > 1;
    const far = m.ch && m.ch !== this.pz.ch;
    w.innerHTML = `<div><b>${esc(m.name || '玩家')}</b> 邀請你組隊<span class="dim">（目前 ${m.n | 0}/${MAX_PLAYERS} 人${far ? `・在頻道 ${m.ch}` : ''}）</span></div>${far ? `<div class="dim">加入後會換到頻道 ${m.ch}</div>` : ''}${busy ? '<div class="dim">加入會離開你現在的隊伍</div>' : ''}
      <div class="ptbtns"><button class="btn small primary" data-pi="yes">加入</button><button class="btn small ghost" data-pi="no">不了</button></div>`;
    w.addEventListener('pointerdown', (e) => e.stopPropagation());
    w.addEventListener('click', (e) => { const b = e.target.closest('[data-pi]'); if (!b) return; this.closeInv(); if (b.dataset.pi === 'yes') this.join(m.code); });
    this.pz.root.appendChild(w);
    this.pz.sys(`☰ ${m.name || '玩家'} 邀請你組隊`);
    this.invT = setTimeout(() => this.closeInv(), INV_SHOW);
  }
  closeInv() { clearTimeout(this.invT); if (this.invEl) { this.invEl.remove(); this.invEl = null; } }
  async join(code) {
    const s = this.ses;
    if (s.party && s.code === code) return;
    if (s.party) { this.recOff(); s.disband(); }
    this.toast('加入隊伍中…');
    try { await s.join(code); } catch (err) { this.toast(err.message || '加入失敗'); this.render(); return; }
    if (!this.pz.on) return;
    this.closeBoard(); this.render(true);
    const h = s.lobby.players.find((p) => p.host);
    this.pz.sys(`☰ 加入了 ${h ? h.name : ''} 的隊伍`);
  }

  // ── 組隊告示板（招募） ──
  onHello(recs) { this.recs.clear(); for (const r of recs || []) if (r.rec) this.recs.set(r.id, Object.assign({ name: r.name }, r.rec)); this.sentKey = ''; this.syncRec(); if (this.board) this.drawBoard(); }
  onRec(m) { if (m.rec) this.recs.set(m.id, Object.assign({ name: m.name }, m.rec)); else this.recs.delete(m.id); if (this.board) this.drawBoard(); }
  onLeave(id) { if (this.recs.delete(id) && this.board) this.drawBoard(); }
  // 隊長的招募內容（存在 session 上：離開大廳再回來會自動重新張貼）跟告示板同步
  syncRec() {
    const s = this.ses, want = s.party && s.isHost() && s.rec ? JSON.stringify([s.code, s.rec.reg, s.rec.text, s.lobby.players.length]) : '';
    if (want === this.sentKey) return;
    clearTimeout(this.recT);
    const wait = this.recAt + REC_GAP - Date.now();
    if (wait > 0) { this.recT = setTimeout(() => this.syncRec(), wait + 50); return; }
    const m = want ? { t: 'prec', code: s.code, reg: s.rec.reg, text: s.rec.text, n: s.lobby.players.length } : { t: 'prec', off: 1 };
    if (!this.send(m)) return;
    this.recAt = Date.now(); this.sentKey = want;
  }
  async post(reg, text) {
    if (!(await this.ensure())) return;
    if (!this.ses.isHost()) { this.toast('只有隊長可以張貼招募'); return; }
    this.ses.rec = { reg: reg | 0, text: String(text || '').trim().slice(0, 30) };
    this.syncRec(); this.render(); this.toast('招募已貼上告示板');
  }
  recOff() { if (this.ses.rec) { this.ses.rec = null; this.syncRec(); } }
  openBoard() { this.closeBoard(); this.board = document.createElement('div'); this.board.className = 'pcardwrap'; this.pz.root.appendChild(this.board);
    this.board.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.board.addEventListener('click', (e) => this.boardClick(e));
    this.drawBoard(); }
  closeBoard() { if (this.board) { this.board.remove(); this.board = null; } }
  drawBoard() {
    const s = this.ses, now = Date.now(), host = s.party && s.isHost();
    const list = [...this.recs.entries()].filter(([, r]) => now - r.at < REC_TTL || !r.at).sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
    const rows = list.map(([id, r]) => { const mine = s.party && s.code === r.code, full = r.n >= MAX_PLAYERS;
      return `<div class="ptrec${mine ? ' mine' : ''}"><div><b>${esc(regName(r.reg))}</b><span>${esc(r.text || '一起出擊！')}</span><small>隊長 ${esc(r.name || '玩家')}・${r.n}/${MAX_PLAYERS} 人</small></div>
        ${mine ? '<em class="dim">你的隊伍</em>' : full ? '<button class="btn small" disabled>已滿</button>' : `<button class="btn small primary" data-pb="join" data-v="${esc(r.code)}">加入</button>`}</div>`; }).join('');
    const open = REGIONS.filter((R) => world.open(R.id));
    const cur = s.rec || { reg: 0, text: '' };
    const form = s.party && !host ? '<div class="dim">你在別人的隊伍裡：招募由隊長張貼。</div>'
      : `<div class="ptform"><select class="field" id="ptreg"><option value="0">不限區域</option>${open.map((R) => `<option value="${R.id}"${cur.reg === R.id ? ' selected' : ''}>${esc(regName(R.id))}</option>`).join('')}</select>
        <input class="field" id="pttxt" maxlength="30" placeholder="一句話（例：缺補師、打首領）" value="${esc(cur.text)}">
        <button class="btn small primary" data-pb="post">${s.rec ? '更新招募' : s.party ? '張貼招募' : '建立隊伍並招募'}</button>${s.rec ? '<button class="btn small ghost" data-pb="off">撤下</button>' : ''}</div>`;
    const keep = this.board.querySelector('#pttxt'), typed = keep && document.activeElement === keep ? keep.value : null;
    this.board.innerHTML = `<div class="pcard ptboard"><div class="pthead"><b>☰ 組隊告示板</b><span class="dim">隊長張貼招募，大廳裡的人點「加入」就能直接入隊（隊長離開大廳時暫時收起）</span><button class="btn small ghost" data-pb="close">✕</button></div>
      ${form}<div class="ptlist">${rows || '<div class="dim" style="padding:12px">目前沒有隊伍在招募。自己開一隊吧！</div>'}</div></div>`;
    if (typed !== null) { const t = this.board.querySelector('#pttxt'); t.value = typed; t.focus(); }
  }
  async boardClick(e) {
    const b = e.target.closest('[data-pb]');
    if (!b) { if (e.target === this.board) this.closeBoard(); return; }
    const a = b.dataset.pb;
    if (a === 'close') this.closeBoard();
    else if (a === 'join') { b.disabled = true; await this.join(b.dataset.v); }
    else if (a === 'post') { b.disabled = true; await this.post(+this.board.querySelector('#ptreg').value, this.board.querySelector('#pttxt').value); if (this.board) this.drawBoard(); }
    else if (a === 'off') { this.recOff(); this.render(); this.toast('招募已撤下'); }
  }
}
