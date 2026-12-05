// 帳號與雲端存檔。沒有設定伺服器（SERVER 為空）時所有功能停用，遊戲照舊離線運作。
import { SERVER, AUTH_KEY } from '../core/config.js';

export const cloud = {
  on: !!SERVER, id: '', token: '', ready: false, rev: 0, status: SERVER ? 'connecting' : 'offline',      // status：offline / connecting / online / error
  _t: null, _busy: false, _dirty: false, onStatus: null, onReplace: null,
  set(st) { this.status = st; if (this.onStatus) this.onStatus(st); },
  async api(path, { method = 'GET', body, auth = true } = {}) {
    const r = await fetch(SERVER + path, { method, headers: { ...(auth && this.token ? { authorization: 'Bearer ' + this.token } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    let j = null; try { j = await r.json(); } catch (e) { /* 非 JSON */ }
    return { s: r.status, j: j || {} };
  },
  keep() { try { localStorage.setItem(AUTH_KEY, JSON.stringify({ id: this.id, token: this.token })); } catch (e) { /* 無痕模式 */ } },
  // 開啟遊戲時呼叫：沒有帳號就建立訪客帳號，然後把雲端存檔拉下來
  async init(save) {
    if (!this.on) return;
    this.save = save;
    try {
      try { const a = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); if (a && a.token) { this.id = a.id; this.token = a.token; } } catch (e) { /* 壞資料當作沒有 */ }
      // 登入憑證被拒絕＝這台裝置已被登出（帳號引繼到別台了）：清掉本機進度，從新的訪客帳號開始，避免同一份進度被複製成兩個帳號
      if (this.token) { const r = await this.api('/me'); if (r.s === 401) { this.token = ''; this.id = ''; save.wipe(); } else if (r.s !== 200) throw new Error('me ' + r.s); }
      if (!this.token) { const r = await this.api('/auth/guest', { method: 'POST', body: { name: save.data.name }, auth: false }); if (r.s !== 200) throw new Error('guest ' + r.s); this.id = r.j.id; this.token = r.j.token; this.keep(); }
      await this.pull(true);
      this.ready = true; this.set('online');
    } catch (e) { this.set('error'); setTimeout(() => this.init(save), 15000); }      // 連不上：先用本機存檔玩，稍後再試
  },
  // 讀雲端存檔。雲端有資料就以雲端為準；雲端是空的就把本機的推上去
  async pull(first) {
    const r = await this.api('/save');
    if (r.s !== 200) throw new Error('save ' + r.s);
    this.rev = r.j.rev || 0;
    if (r.j.data) { this.save.replace(r.j.data); if (this.onReplace) this.onReplace(); }
    else if (first) await this.push();
  },
  // 存檔有變動時呼叫：3 秒內的多次變動合併成一次上傳
  touch() { if (!this.on || !this.ready) return; this._dirty = true; clearTimeout(this._t); this._t = setTimeout(() => this.push(), 3000); },
  async push() {
    if (this._busy) { this._dirty = true; return; }
    this._busy = true; this._dirty = false;
    try {
      const r = await this.api('/save', { method: 'PUT', body: { rev: this.rev, data: this.save.data } });
      if (r.s === 200) { this.rev = r.j.rev; this.set('online'); }
      else if (r.s === 409) { await this.pull(false); this.set('online'); }      // 另一台裝置比較新：以雲端為準
      else this.set('error');
    } catch (e) { this.set('error'); this._dirty = true; }
    this._busy = false;
    if (this._dirty) { clearTimeout(this._t); this._t = setTimeout(() => this.push(), 8000); }
  },
  async rename(name) { if (this.on && this.ready) { try { await this.api('/me/name', { method: 'POST', body: { name } }); } catch (e) { /* 下次再同步 */ } } },
  // 引繼碼
  async makeCode() { const r = await this.api('/auth/code', { method: 'POST' }); return r.s === 200 ? r.j.code : null; },
  async redeem(code) {
    const r = await this.api('/auth/redeem', { method: 'POST', body: { code }, auth: false });
    if (r.s !== 200) return r.s === 429 ? '嘗試太多次，請稍後再試' : '引繼碼不正確，或已經使用過';
    this.id = r.j.id; this.token = r.j.token; this.keep();
    await this.pull(false);
    return '';
  },
};
