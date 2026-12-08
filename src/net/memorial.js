// 紀念碑資料：伺服器整包快取 60 秒，前端一分鐘內不重抓（紀念碑畫面、大廳裡的花共用）
import { cloud } from './cloud.js';
import { save } from '../core/save.js';
export const memInfo = {
  st: null, at: 0, busy: null,
  async load(force) {
    if (!cloud.on) return this.st;
    if (!force && this.st && Date.now() - this.at < 60e3) return this.st;
    if (this.busy) return this.busy;
    this.busy = (async () => { try { const r = await cloud.api('/memorial'); if (r.s === 200) { this.st = r.j; this.at = Date.now(); } } catch (e) { /* 離線 */ } this.busy = null; return this.st; })();
    return this.busy;
  },
  async offer(msg) {
    try {
      const r = await cloud.api('/memorial/flower', { method: 'POST', body: { msg } });
      if (r.s === 200 && r.j.ok && this.st) { const s = this.st = Object.assign({}, this.st); s.offered = true; s.total++; s.today++; if (r.j.msg) s.msgs = [[save.data.name || '我', r.j.msg, Date.now()], ...s.msgs]; }
      if (r.s === 200 && r.j.error === 'done_today' && this.st) this.st = Object.assign({}, this.st, { offered: true });
      return r.s === 200 ? r.j : { ok: false, error: r.j && r.j.error || 'net' };
    } catch (e) { return { ok: false, error: 'net' }; }
  },
};
