// 好友（第 12 項）的前端：只在打開郵局、點玩家名片、進大廳時讀取，不輪詢。
import { cloud } from './cloud.js';
import { save } from '../core/save.js';

export const FR_ERR = {
  not_found: '找不到這位玩家', bad_code: '好友碼是 8 個英數字', self: '這是你自己的好友碼', already: '已經是好友了', full: '你的好友已經滿 50 人了',
  their_full: '對方的好友已經滿了', too_many_out: '送出的邀請太多了，先等對方回覆或收回一些', no_request: '邀請已經不在了', not_friend: '你們還不是好友',
  blocked: '內容含有不適合的字詞或廣告，沒有送出', too_long: '最多 40 個字', empty: '先寫點什麼吧', daily_limit: '今天寄太多信了，明天再寄',
  cap: '今天收的禮物已經到上限了，明天再收', rate_limited: '操作太頻繁，稍等一下', net: '連線失敗，晚點再試一次', offline: '離線中，連上伺服器才能使用好友功能',
};

export const frInfo = {
  st: null, at: 0, busy: null, mail: null, onChange: null,
  async load(force) {
    if (!cloud.on || !cloud.token) return this.st;
    if (!force && this.st && Date.now() - this.at < 30e3) return this.st;
    if (this.busy) return this.busy;
    this.busy = (async () => { try { const r = await cloud.api('/friends'); if (r.s === 200 && r.j.ok) { this.st = r.j; this.at = Date.now(); if (this.onChange) this.onChange(); } } catch (e) { /* 離線 */ } this.busy = null; return this.st; })();
    return this.busy;
  },
  // 郵局要提醒的數量：收到的邀請＋待收禮物＋未讀信
  badge() { const s = this.st; return s ? s.reqIn.length + (s.gifts && s.recv < s.recvCap ? 1 : 0) + s.unread : 0; },
  isFriend(id) { return !!(this.st && this.st.friends.some((f) => f.id === id)); },
  async post(path, body) {
    if (!cloud.on || !cloud.token) return { error: 'offline' };
    try { const r = await cloud.api('/friends/' + path, { method: 'POST', body: body || {} }); return r.s === 200 || r.j.error ? r.j : { error: 'net' }; } catch (e) { return { error: 'net' }; }
  },
  async card(id) {
    if (!cloud.on || !cloud.token) return { error: 'offline' };
    try { const r = await cloud.api('/friends/card?id=' + encodeURIComponent(id)); return r.j; } catch (e) { return { error: 'net' }; }
  },
  // 動作做完都重新讀一次好友頁（一次請求）
  async act(path, body) { const r = await this.post(path, body); if (!r.error) await this.load(true); return r; },
  // 收禮：材料直接加進存檔
  async claim() {
    const r = await this.post('claim');
    if (r.ok && r.mats) for (const [m, n] of Object.entries(r.mats)) save.addMat(m, n);
    if (r.ok && r.n) save.write();
    if (!r.error) await this.load(true);
    return r;
  },
  async loadMail() {
    if (!cloud.on || !cloud.token) return null;
    try { const r = await cloud.api('/friends/mail'); if (r.s === 200 && r.j.ok) { this.mail = r.j.list; if (this.st) this.st.unread = 0; } } catch (e) { /* 離線 */ }
    return this.mail;
  },
};
