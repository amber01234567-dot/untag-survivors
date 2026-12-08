// 紀念碑（放在帳號服務 Hub 裡）
//   銅牌：全服進度的攻克紀錄（每區第一支打倒區域首領的隊伍）。
//   獻花：每人每天一束（台灣時間換日），全服累計。可附一句 20 字內的留言，紀念碑上輪播最近的留言。
//   讀取整包快取 60 秒；獻花每人每天只會有 1 次寫入。測試環境（WORLD_FAST）一天＝2 分鐘。
const TTL = 60e3, MSG_MAX = 20, SHOW = 40;
// 不雅字詞與廣告：留言含這些就只收花、不收留言
const BAD = ['幹你', '幹妳', '操你', '操妳', '靠北', '靠杯', '雞掰', '機掰', '雞巴', '屌你', '去死', '智障', '白痴', '白癡', '腦殘', '垃圾人', '賤人', '婊子', '妓女', '他媽', '他馬的', '你媽', '妳媽', '尼瑪', '三小', '幹拎', '幹林', '狗屎', 'fuck', 'shit', 'bitch', 'dick', 'porn', 'sex'];
const AD = /(https?:|www\.|\.com|\.net|\.tw|line\s*id|加line|加賴|賴\s*id|ig\s*[:：]|telegram|tg\s*[:：]|\d{6,})/i;

export function cleanMsg(s, max = MSG_MAX) {
  const m = String(s || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
  if (!m) return '';
  const flat = m.toLowerCase().replace(/[\s.\-_*~!！?？,，。、'"`|/\\]/g, '');
  if (BAD.some((w) => flat.includes(w)) || AD.test(m) || AD.test(flat)) return null;      // null＝被擋下
  return m;
}

export class Memorial {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.cache = null;
    this.dayLen = env && env.WORLD_FAST ? 2 * 60e3 : 86400e3;
    this.off = env && env.WORLD_FAST ? 0 : 8 * 3600e3;      // 台灣時間換日
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS mem_flower (day INTEGER NOT NULL, id TEXT NOT NULL, msg TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, id))`);
    ctx.storage.sql.exec(`CREATE INDEX IF NOT EXISTS mem_flower_at ON mem_flower(at)`);
  }
  sql(q, ...a) { return this.ctx.storage.sql.exec(q, ...a).toArray(); }
  day(now) { return Math.floor((now + this.off) / this.dayLen); }

  get(now) {
    if (this.cache && now - this.cache.at < TTL) return this.cache.data;
    const d = this.day(now);
    const plaques = this.sql('SELECT id, conquered, team FROM world_region WHERE conquered IS NOT NULL ORDER BY id').map((r) => ({ region: r.id, at: r.conquered, team: r.team ? JSON.parse(r.team) : [] }));
    const total = this.sql('SELECT COUNT(*) AS n FROM mem_flower')[0].n, today = this.sql('SELECT COUNT(*) AS n FROM mem_flower WHERE day = ?', d)[0].n;
    const msgs = this.sql(`SELECT f.msg, f.at, a.name FROM mem_flower f JOIN accounts a ON a.id = f.id WHERE f.msg != '' AND f.hidden = 0 ORDER BY f.at DESC LIMIT ${SHOW}`).map((r) => [r.name || '玩家', r.msg, r.at]);
    const data = { at: now, day: d, nextDay: (d + 1) * this.dayLen - this.off, plaques, total, today, msgs };
    this.cache = { at: now, data };
    return data;
  }
  mine(id, now) { return !!this.sql('SELECT 1 FROM mem_flower WHERE day = ? AND id = ?', this.day(now), id).length; }

  // 獻花：今天獻過就不再算。留言被擋下時花照收，回傳 blocked 讓前端提示
  offer(me, body, now) {
    const d = this.day(now);
    if (this.mine(me.id, now)) return { ok: false, error: 'done_today' };
    const m = cleanMsg(body && body.msg), msg = m || '';
    this.ctx.storage.sql.exec('INSERT INTO mem_flower (day, id, msg, at) VALUES (?, ?, ?, ?)', d, me.id, msg, now);
    if (this.cache) { const c = this.cache.data; c.total++; c.today++; if (msg) c.msgs = [[me.name || '玩家', msg, now], ...c.msgs].slice(0, SHOW); }      // 讓自己馬上看到
    return { ok: true, blocked: m === null, msg };
  }
}
