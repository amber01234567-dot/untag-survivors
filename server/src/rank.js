// 排行榜（放在帳號服務 Hub 裡）
//   個人進度：玩家存檔上傳時順便算「主線最遠關卡」「最高角色等級」「總擊殺」「本週擊殺」，存進 rank_p。
//   世界王傷害：向世界王物件要（每週、總累計、上週前三）。
//   攻克名人堂：全服進度的攻克紀錄。
//   讀取時整包快取 60 秒，所以看排行榜不會增加資料庫負擔；上週前三名拿到一週的稱號。
// 週的計算：台灣時間週一 00:00 起算。測試環境（WORLD_FAST）一週＝10 分鐘。
const TOP = 50, TTL = 60e3;

export class Rank {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.cache = null;
    this.week = env && env.WORLD_FAST ? 10 * 60e3 : 7 * 86400e3;
    this.epoch = env && env.WORLD_FAST ? 0 : 4 * 86400e3 - 8 * 3600e3;      // 1970-01-05（週一）台灣時間 00:00
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS rank_p (id TEXT PRIMARY KEY, look TEXT NOT NULL DEFAULT '', prog TEXT NOT NULL DEFAULT '', ps INTEGER NOT NULL DEFAULT 0, lv INTEGER NOT NULL DEFAULT 1,
      kills INTEGER NOT NULL DEFAULT 0, wk INTEGER NOT NULL DEFAULT 0, k0 INTEGER NOT NULL DEFAULT 0, wkk INTEGER NOT NULL DEFAULT 0, lastk INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL)`);
  }
  sql(q, ...a) { return this.ctx.storage.sql.exec(q, ...a).toArray(); }
  wk(now) { return Math.floor((now - this.epoch) / this.week); }

  // 存檔上傳後：從存檔算出各項數字。存檔在玩家手上，所以加基本檢查（數值範圍、擊殺增加速度）。
  update(id, d, now) {
    if (!d || typeof d !== 'object') return;
    let ps = 0, prog = '';
    for (const k in d.cleared || {}) {
      const m = /^R(\d{1,2})-(\d{1,2})$/.exec(k), v = Math.floor(+d.cleared[k]) || 0;
      if (!m || v <= 0 || +m[1] > 10 || +m[2] > 15) continue;
      const s = +m[1] * 10000 + +m[2] * 10 + Math.min(9, v);
      if (s > ps) { ps = s; prog = k + ':' + Math.min(9, v); }
    }
    let lv = 1; for (const c in d.chars || {}) { const r = d.chars[c] && Math.floor(+d.chars[c].rank); if (r >= 0 && r <= 99) lv = Math.max(lv, r + 1); }      // 等級上限 100，超過的是壞資料
    const ch = String(d.char || '').replace(/[^a-z0-9_]/gi, '').slice(0, 20), sk = String((d.skinSel || {})[ch] || '').replace(/[^a-z0-9_]/gi, '').slice(0, 20), look = ch ? ch + '|' + sk : '';
    let kills = Math.max(0, Math.floor(+((d.stats || {}).kills)) || 0);
    const old = this.sql('SELECT * FROM rank_p WHERE id = ?', id)[0], w = this.wk(now);
    if (old) { const cap = old.kills + 3000 + Math.floor((now - old.updated) / 1000) * 40; if (kills > cap) kills = cap; }      // 一秒最多 40 隻，避免改存檔灌數字
    let k0 = old ? old.k0 : kills, wkk = old ? old.wkk : 0, lastk = old ? old.lastk : 0;
    if (!old || old.wk !== w) { lastk = old && old.wk === w - 1 ? old.wkk : 0; k0 = old ? old.kills : kills; wkk = 0; }      // 換週：上週數字留著算稱號
    if (kills < k0) k0 = kills;      // 存檔被重置
    wkk = kills - k0;
    this.ctx.storage.sql.exec('INSERT OR REPLACE INTO rank_p (id, look, prog, ps, lv, kills, wk, k0, wkk, lastk, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', id, look, prog, ps, lv, kills, w, k0, wkk, lastk, now);
  }

  async get(now) {
    if (this.cache && now - this.cache.at < TTL) return this.cache.data;
    const w = this.wk(now), base = 'SELECT r.id, a.name, r.look, r.prog, r.ps, r.lv, r.kills, r.wkk, r.wk, r.lastk FROM rank_p r JOIN accounts a ON a.id = r.id';
    const row = (r, v) => [r.id, r.name || '玩家', r.look, v];
    const prog = this.sql(`${base} WHERE r.ps > 0 ORDER BY r.ps DESC, r.updated ASC LIMIT ${TOP}`).map((r) => row(r, r.prog));
    const lv = this.sql(`${base} ORDER BY r.lv DESC, r.updated ASC LIMIT ${TOP}`).map((r) => row(r, r.lv));
    const kills = this.sql(`${base} WHERE r.kills > 0 ORDER BY r.kills DESC LIMIT ${TOP}`).map((r) => row(r, r.kills));
    const kweek = this.sql(`${base} WHERE r.wk = ? AND r.wkk > 0 ORDER BY r.wkk DESC LIMIT ${TOP}`, w).map((r) => row(r, r.wkk));
    // 上週擊殺：本週已上傳過的人看 lastk，還沒上傳的人看 wkk
    const klast = this.sql(`SELECT r.id, a.name, r.look, CASE WHEN r.wk = ? THEN r.lastk ELSE r.wkk END AS v FROM rank_p r JOIN accounts a ON a.id = r.id WHERE (r.wk = ? AND r.lastk > 0) OR (r.wk = ? AND r.wkk > 0) ORDER BY v DESC LIMIT 3`, w, w, w - 1).map((r) => [r.id, r.name || '玩家', r.look, r.v]);
    const hall = this.sql('SELECT id, conquered, team FROM world_region WHERE conquered IS NOT NULL ORDER BY id').map((r) => ({ region: r.id, at: r.conquered, team: r.team ? JSON.parse(r.team) : [] }));
    let wb = { week: [], all: [], last: [] };
    try { const r = await this.env.WBOSS.get(this.env.WBOSS.idFromName('main')).fetch(new Request(`https://wb/wb/rank?w=${this.week}&e=${this.epoch}`)); if (r.ok) wb = await r.json(); } catch (e) { /* 世界王物件暫時連不上：先給空的 */ }
    const ids = [...new Set([...(wb.week || []), ...(wb.all || []), ...(wb.last || [])].map((r) => r[0]))], looks = {};      // 世界王榜補上角色外觀
    for (let i = 0; i < ids.length; i += 90) { const part = ids.slice(i, i + 90); for (const r of this.sql(`SELECT id, look FROM rank_p WHERE id IN (${part.map(() => '?').join(',')})`, ...part)) looks[r.id] = r.look; }
    for (const k of ['week', 'all', 'last']) for (const r of wb[k] || []) r[2] = looks[r[0]] || '';
    const titles = {};
    const give = (list, name) => list.slice(0, 3).forEach((r, i) => { (titles[r[0]] || (titles[r[0]] = [])).push(`${name}第 ${i + 1} 名`); });
    give(wb.last || [], '上週世界王'); give(klast, '上週擊殺');
    const guild = this.guild ? this.guild.ranks(now) : { week: [], last: [], all: [] };      // 公會排行（第 13 項）
    if (this.guild) this.guild.titles(guild.last, titles);
    const data = { at: now, week: w, weekEnd: this.epoch + (w + 1) * this.week, prog, lv, kills, kweek, klast, wb, hall, guild, titles };
    this.cache = { at: now, data };
    return data;
  }

  // 我自己的名次（不快取，幾個 COUNT 很便宜）
  mine(id, now) {
    const r = this.sql('SELECT * FROM rank_p WHERE id = ?', id)[0]; if (!r) return null;
    const n = (q, ...a) => this.sql(q, ...a)[0].n + 1, w = this.wk(now), wkk = r.wk === w ? r.wkk : 0;
    return {
      prog: [r.ps ? n('SELECT COUNT(*) AS n FROM rank_p WHERE ps > ?', r.ps) : 0, r.prog],
      lv: [n('SELECT COUNT(*) AS n FROM rank_p WHERE lv > ?', r.lv), r.lv],
      kills: [r.kills ? n('SELECT COUNT(*) AS n FROM rank_p WHERE kills > ?', r.kills) : 0, r.kills],
      kweek: [wkk ? n('SELECT COUNT(*) AS n FROM rank_p WHERE wk = ? AND wkk > ?', w, wkk) : 0, wkk],
    };
  }
}
