// 公會（第 13 項）的前端：打開公會會館、進大廳時讀取，不輪詢。
import { cloud } from './cloud.js';
import { save } from '../core/save.js';

export const EMB = ['⛨', '⚔', '★', '♛', '☠', '✦', '❖', '⚑', '☘', '⚡', '❄', '✿'];
export const G_ERR = {
  in_guild: '已經在公會裡了', cooldown: '離開公會後要等一段時間才能加入新的公會', bad_name: '請填公會名稱（8 字內）和縮寫（1～3 字）', blocked: '內容含有不適合的字詞或廣告',
  name_taken: '這個公會名稱已經有人用了', tag_taken: '這個縮寫已經有人用了', not_found: '找不到這個公會（可能已經解散）', full: '公會已經滿 30 人了', too_many_apps: '同時最多申請 5 個公會',
  no_guild: '你還沒有加入公會', no_right: '你的職位不能這樣做', no_app: '申請已經不在了', not_member: '對方不是這個公會的成員', officers_full: '幹部最多 4 人',
  too_long: '字數太多了', empty: '先寫點什麼吧', daily_limit: '今天留言太多了，明天再留', nothing: '目前沒有可以領的獎勵', no_coins: '金幣不夠',
  rate_limited: '操作太頻繁，稍等一下', net: '連線失敗，晚點再試一次', offline: '離線中，連上伺服器才能使用公會功能',
};
export const ROLE = ['成員', '幹部', '會長'];
export const embHtml = (emb, col, size = 40) => `<span class="gemb" style="--c:${col};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.55)}px">${EMB[emb] || EMB[0]}</span>`;

export const gInfo = {
  st: null, at: 0, busy: null,
  async load(force) {
    if (!cloud.on || !cloud.token) return this.st;
    if (!force && this.st && Date.now() - this.at < 30e3) return this.st;
    if (this.busy) return this.busy;
    this.busy = (async () => { try { const r = await cloud.api('/guild'); if (r.s === 200 && r.j.ok) { this.st = r.j; this.at = Date.now(); } } catch (e) { /* 離線 */ } this.busy = null; return this.st; })();
    return this.busy;
  },
  // 大廳名牌用：「縮寫|顏色」
  myTag() { const g = this.st && this.st.guild; return g ? g.tag + '|' + g.col : ''; },
  async post(path, body) {
    if (!cloud.on || !cloud.token) return { error: 'offline' };
    try { const r = await cloud.api('/guild/' + path, { method: 'POST', body: body || {} }); return r.s === 200 || r.j.error ? r.j : { error: 'net' }; } catch (e) { return { error: 'net' }; }
  },
  async get(path) { try { const r = await cloud.api('/guild/' + path); return r.j; } catch (e) { return { error: 'net' }; } },
  async act(path, body) { const r = await this.post(path, body); if (!r.error) await this.load(true); return r; },
  // 建立：先確認金幣夠，成功才扣
  async create(body) {
    const cost = (this.st && this.st.cost) || 5000;
    if (save.data.coins < cost) return { error: 'no_coins' };
    const r = await this.post('create', body);
    if (r.ok) { save.data.coins -= r.cost || cost; save.write(); await this.load(true); }
    return r;
  },
  // 領每週目標獎勵：金幣與材料加進存檔
  async claim() {
    const r = await this.post('claim');
    if (r.ok) { save.data.coins += r.coins | 0; for (const [m, n] of Object.entries(r.mats || {})) save.addMat(m, n); save.write(); await this.load(true); }
    return r;
  },
};
