// 全服進度（第 6 項）的前端：讀伺服器的前線狀態（快取 60 秒）、通關時回報進度、打倒區域首領時回報攻克。
// 沒連上伺服器時（離線、還沒登入）一律回傳 null，畫面照個人進度運作，不擋玩家。
import { cloud } from './cloud.js';
import { REGIONS } from '../data/regions.js';

export const world = {
  st: null, at: 0, busy: null, onChange: null,
  // 每個區域最後一關（區域首領）的關卡 id
  finalOf(rid) { const R = REGIONS.find((r) => r.id === rid); if (!R) return null; const M = R.maps[R.maps.length - 1]; return M.stages[M.stages.length - 1].id; },
  async load(force) {
    if (!cloud.on || !cloud.token) return null;
    if (!force && this.st && Date.now() - this.at < 60e3) return this.st;
    if (this.busy) return this.busy;
    this.busy = cloud.api('/world').then((r) => { if (r.s === 200) { this.st = r.j; this.st.skew = Date.now() - r.j.now; this.at = Date.now(); if (this.onChange) this.onChange(); } return this.st; }).catch(() => this.st).finally(() => { this.busy = null; });
    return this.busy;
  },
  reg(rid) { return this.st ? this.st.regions.find((r) => r.id === rid) || null : null; },
  // 區域能不能進：在前線以內。不知道（離線）就不擋
  open(rid) { return !this.st || rid <= this.st.front; },
  // 區域首領能不能打：這區已被攻克，或全服進度條滿了
  bossOpen(rid) { const r = this.reg(rid); return !this.st || !r ? true : !!r.conquered || r.pts >= r.need; },
  // 區域首領被全服補給削弱多少（只有那一區最後一關、而且還沒被攻克時）
  weakFor(stageId) {
    for (const R of REGIONS) if (this.finalOf(R.id) === stageId) { const r = this.reg(R.id); return r && !r.conquered ? +r.weak || 0 : 0; }
    return 0;
  },
  // 捐補給給前線
  async donate(region, sup) {
    if (!cloud.on || !cloud.token) return { error: 'offline' };
    try { const r = await cloud.api('/world/donate', { method: 'POST', body: { region, sup } }); if (r.s === 200 && r.j.ok) this.load(true); return r.j || { error: 'fail' }; } catch (e) { return { error: 'offline' }; }
  },
  pct(rid) { const r = this.reg(rid); return r ? Math.min(100, Math.floor(r.pts / r.need * 100)) : 0; },
  // 伺服器時間的「現在」
  now() { return Date.now() - ((this.st && this.st.skew) || 0); },
  // 打完一關（贏了）：回報給全服進度；區域首領再回報攻克
  async report(stage, diff) {
    if (!cloud.on || !cloud.token || !stage || !stage.v3) return;
    const final = this.finalOf(stage.region) === stage.id;
    try {
      const r = await cloud.api('/world/clear', { method: 'POST', body: { region: stage.region, goal: final ? 'final' : stage.goal, diff } });
      if (final) { const c = await cloud.api('/world/conquer', { method: 'POST', body: { region: stage.region } }); this.lastConquer = c.j && c.j.first ? stage.region : 0; }
      this.lastAdd = r.j && r.j.added || 0;
    } catch (e) { /* 連不上就算了，不影響個人進度 */ }
    this.load(true);
  },
};
