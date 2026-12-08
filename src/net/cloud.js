// 帳號與雲端存檔。沒有設定伺服器（SERVER 為空）時所有功能停用，遊戲照舊離線運作。
import { SERVER, AUTH_KEY } from '../core/config.js';

export const cloud = {
  on: !!SERVER, id: '', token: '', google: false, ready: false, rev: 0, status: SERVER ? 'connecting' : 'offline',      // status：offline / connecting / online / error
  _t: null, _busy: false, _dirty: false, onStatus: null, onReplace: null,
  set(st) { this.status = st; if (this.onStatus) this.onStatus(st); },
  async api(path, { method = 'GET', body, auth = true } = {}) {
    const r = await fetch(SERVER + path, { method, headers: { ...(auth && this.token ? { authorization: 'Bearer ' + this.token } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    let j = null; try { j = await r.json(); } catch (e) { /* 非 JSON */ }
    return { s: r.status, j: j || {} };
  },
  // 連同「上次同步到第幾版、本機有沒有還沒上傳的變動」一起記著，重新整理後才知道該上傳還是下載
  keep() { try { localStorage.setItem(AUTH_KEY, JSON.stringify({ id: this.id, token: this.token, rev: this.rev, dirty: this._dirty })); } catch (e) { /* 無痕模式 */ } },
  // 開啟遊戲時呼叫：沒有帳號就建立訪客帳號，然後把雲端存檔拉下來
  async init(save) {
    if (!this.on) return;
    this.save = save;
    try {
      try { const a = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); if (a && a.token) { this.id = a.id; this.token = a.token; this.rev = a.rev | 0; this._dirty = !!a.dirty; } } catch (e) { /* 壞資料當作沒有 */ }
      // 登入憑證被拒絕＝這台裝置已被登出（帳號引繼到別台了）：清掉本機進度，從新的訪客帳號開始，避免同一份進度被複製成兩個帳號
      if (this.token) { const r = await this.api('/me'); this.google = !!r.j.google; if (r.s === 401) { this.token = ''; this.id = ''; save.wipe(); this.rev = 0; this._dirty = false; } else if (r.s !== 200) throw new Error('me ' + r.s); }
      if (!this.token) { const r = await this.api('/auth/guest', { method: 'POST', body: { name: save.data.name }, auth: false }); if (r.s !== 200) throw new Error('guest ' + r.s); this.id = r.j.id; this.token = r.j.token; this.keep(); }
      await this.pull(true);
      this.ready = true; this.set('online');
    } catch (e) { this.set('error'); setTimeout(() => this.init(save), 15000); }      // 連不上：先用本機存檔玩，稍後再試
  },
  // 讀雲端存檔。雲端有資料就以雲端為準；雲端是空的就把本機的推上去
  async pull(first) {
    const r = await this.api('/save');
    if (r.s !== 200) throw new Error('save ' + r.s);
    const srv = r.j.rev || 0;
    // 本機有還沒上傳的變動，而且雲端沒有被別台裝置更新過：以本機為準，補上傳
    if (first && this._dirty && srv === this.rev) { await this.push(); return; }
    this.rev = srv; this._dirty = false; this.keep();
    if (r.j.data) { this.save.replace(r.j.data); if (this.onReplace) this.onReplace(); }
    else if (first) await this.push();
  },
  // 存檔有變動時呼叫：3 秒內的多次變動合併成一次上傳
  touch() { if (!this.on) return; if (!this._dirty) { this._dirty = true; this.keep(); } if (!this.ready) return; clearTimeout(this._t); this._t = setTimeout(() => this.push(), 3000); },
  async push() {
    if (this._busy) { this._dirty = true; return; }
    this._busy = true; this._dirty = false; const sent = JSON.stringify(this.save.data);
    try {
      const r = await this.api('/save', { method: 'PUT', body: { rev: this.rev, data: JSON.parse(sent) } });
      if (r.s === 200) { this.rev = r.j.rev; this.keep(); this.set('online'); }
      else if (r.s === 409) { await this.pull(false); this.set('online'); }      // 另一台裝置比較新：以雲端為準
      else { this.set('error'); this._dirty = true; }
    } catch (e) { this.set('error'); this._dirty = true; }
    if (!this._dirty && JSON.stringify(this.save.data) !== sent) this._dirty = true;      // 上傳途中又有變動
    this.keep();
    this._busy = false;
    if (this._dirty) { clearTimeout(this._t); this._t = setTimeout(() => this.push(), 8000); }
  },
  // 分頁關閉或切到背景：還沒上傳的變動立刻送出（keepalive 讓請求在頁面關閉後仍會完成）
  flush() { if (!this.on || !this.ready || !this._dirty || this._busy) return; clearTimeout(this._t); try { fetch(SERVER + '/save', { method: 'PUT', keepalive: true, headers: { authorization: 'Bearer ' + this.token, 'content-type': 'application/json' }, body: JSON.stringify({ rev: this.rev, data: this.save.data }) }).then((r) => r.json()).then((j) => { if (j && j.ok) { this.rev = j.rev; this._dirty = false; this.keep(); } }).catch(() => {}); } catch (e) { /* 下次開啟時補傳 */ } },
  async rename(name) { if (this.on && this.ready) { try { await this.api('/me/name', { method: 'POST', body: { name } }); } catch (e) { /* 下次再同步 */ } } },
  // Google 登入：綁定到目前帳號；Google 帳號已經有別的存檔時回傳 conflict，由玩家選 keep＝'google' 或 'device'
  async googleLink(cred, keep) {
    const r = await this.api('/auth/google', { method: 'POST', body: { cred, keep } });
    if (r.j.switched) await this.switchTo(r.j.id, r.j.token); else if (r.j.linked) this.google = true;
    return r;
  },
  async googleOld() { const r = await this.api('/auth/google/old'); return r.s === 200 ? r.j.list || [] : []; },
  async googleRestore(id) { const r = await this.api('/auth/google/restore', { method: 'POST', body: { id } }); if (r.j.switched) await this.switchTo(r.j.id, r.j.token); return r; },
  // 換成另一個帳號：用新的憑證，存檔以雲端為準
  async switchTo(id, token) { clearTimeout(this._t); this.id = id; this.token = token; this.rev = 0; this._dirty = false; this.google = true; this.keep(); await this.pull(false); },
  // 引繼碼
  async makeCode() { const r = await this.api('/auth/code', { method: 'POST' }); return r.s === 200 ? r.j.code : null; },
  async redeem(code) {
    const r = await this.api('/auth/redeem', { method: 'POST', body: { code }, auth: false });
    if (r.s !== 200) return r.s === 429 ? '嘗試太多次，請稍後再試' : '引繼碼不正確，或已經使用過';
    this.id = r.j.id; this.token = r.j.token; this.rev = 0; this._dirty = false; this.keep();
    await this.pull(false);
    return '';
  },
};
