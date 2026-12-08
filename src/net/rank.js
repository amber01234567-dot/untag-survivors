// 排行榜資料：伺服器整包快取 60 秒，前端也一分鐘內不重抓（看排行榜、大廳稱號共用）
import { cloud } from './cloud.js';
export const rankInfo = {
  st: null, at: 0, busy: null,
  async load(force) {
    if (!cloud.on) return this.st;
    if (!force && this.st && Date.now() - this.at < 60e3) return this.st;
    if (this.busy) return this.busy;
    this.busy = (async () => { try { const r = await cloud.api('/rank'); if (r.s === 200) { this.st = r.j; this.at = Date.now(); } } catch (e) { /* 離線 */ } this.busy = null; return this.st; })();
    return this.busy;
  },
  titles(id) { return (this.st && this.st.titles && this.st.titles[id]) || []; },
};
