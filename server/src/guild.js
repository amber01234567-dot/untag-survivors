// 公會（第 13 項，放在帳號服務 Hub 裡）
//   建立：會長取名（8 字內）、縮寫（1～3 字）、徽章圖案與顏色、公開（直接加入）或審核制。建立要 5000 金幣（金幣在玩家存檔，前端扣）。上限 30 人。
//   職位：會長、幹部（最多 4 人，可以審核、踢一般成員、改公告）、成員。一人只能在一個公會；退出或被踢出後 24 小時才能加入新公會。
//   每週目標：成員通關、捐補給、領世界王獎勵都會累積公會點數，達到三段門檻時全體成員各自可以領金幣與材料（每人每週每段一次，換公會也不能重領）。
//   留言板：非即時，每個公會留最近 100 則；會長、幹部可以設公告。每人每天最多 20 則。
//   排行榜：每週公會點數排名，上週前三名的公會成員拿到一週的稱號。
//   週的計算跟排行榜一樣（台灣時間週一 00:00；測試環境一週＝10 分鐘）。
import { cleanMsg } from './memorial.js';

export const G = {
  max: 30, officers: 4, cost: 5000, cooldown: 24 * 3600e3, apps: 5, boardKeep: 100, postMax: 20, msgLen: 60, noticeLen: 80, introLen: 40,
  emb: 12, cols: ['#2de2e6', '#ff4fd8', '#ffd23c', '#7ee08f', '#ff8a3d', '#7ab8ff', '#b48cff', '#ff5a5a'],
  tiers: [40, 120, 250], fastTiers: [4, 8, 12],
  reward: [{ coins: 500, mats: 3 }, { coins: 1000, mats: 5 }, { coins: 2000, mats: 8 }],
  pts: { clear: 1, final: 2, donate: 1, wb: 5 },
};
const cleanName = (s, n) => String(s || '').replace(/[\u0000-\u001f\u007f<>\[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);

export class Guild {
  constructor(ctx, env, rank) {
    this.ctx = ctx; this.env = env; this.rank = rank;
    this.fast = !!(env && env.WORLD_FAST);
    this.dayLen = this.fast ? 2 * 60e3 : 86400e3; this.off = this.fast ? 0 : 8 * 3600e3;
    this.cd = this.fast ? 60e3 : G.cooldown;      // 測試環境：冷卻 1 分鐘
    this.tiers = this.fast ? G.fastTiers : G.tiers;
    const sql = ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS g_guild (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, tag TEXT NOT NULL, emb INTEGER NOT NULL, col TEXT NOT NULL, open INTEGER NOT NULL, intro TEXT NOT NULL DEFAULT '', notice TEXT NOT NULL DEFAULT '', leader TEXT NOT NULL, created INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 1, total REAL NOT NULL DEFAULT 0)`);
    sql.exec('CREATE UNIQUE INDEX IF NOT EXISTS g_guild_name ON g_guild(name)');
    sql.exec('CREATE UNIQUE INDEX IF NOT EXISTS g_guild_tag ON g_guild(tag)');
    sql.exec('CREATE TABLE IF NOT EXISTS g_mem (id TEXT PRIMARY KEY, gid INTEGER NOT NULL, role INTEGER NOT NULL, joined INTEGER NOT NULL, wk INTEGER NOT NULL DEFAULT 0, wpts REAL NOT NULL DEFAULT 0, total REAL NOT NULL DEFAULT 0)');
    sql.exec('CREATE INDEX IF NOT EXISTS g_mem_gid ON g_mem(gid)');
    sql.exec('CREATE TABLE IF NOT EXISTS g_app (id TEXT NOT NULL, gid INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (id, gid))');
    sql.exec('CREATE INDEX IF NOT EXISTS g_app_gid ON g_app(gid)');
    sql.exec('CREATE TABLE IF NOT EXISTS g_left (id TEXT PRIMARY KEY, until INTEGER NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS g_week (gid INTEGER NOT NULL, wk INTEGER NOT NULL, pts REAL NOT NULL, PRIMARY KEY (gid, wk))');
    sql.exec('CREATE INDEX IF NOT EXISTS g_week_wk ON g_week(wk, pts)');
    sql.exec('CREATE TABLE IF NOT EXISTS g_claim (id TEXT NOT NULL, wk INTEGER NOT NULL, tier INTEGER NOT NULL, PRIMARY KEY (id, wk, tier))');
    sql.exec('CREATE TABLE IF NOT EXISTS g_board (mid INTEGER PRIMARY KEY AUTOINCREMENT, gid INTEGER NOT NULL, frm TEXT NOT NULL, msg TEXT NOT NULL, at INTEGER NOT NULL)');
    sql.exec('CREATE INDEX IF NOT EXISTS g_board_gid ON g_board(gid, mid)');
    sql.exec('CREATE TABLE IF NOT EXISTS g_posts (id TEXT PRIMARY KEY, day INTEGER NOT NULL, n INTEGER NOT NULL)');
  }
  sql(q, ...a) { return this.ctx.storage.sql.exec(q, ...a).toArray(); }
  one(q, ...a) { return this.sql(q, ...a)[0] || null; }
  run(q, ...a) { this.ctx.storage.sql.exec(q, ...a); }
  wk(now) { return this.rank.wk(now); }
  weekEnd(now) { return this.rank.epoch + (this.wk(now) + 1) * this.rank.week; }
  day(now) { return Math.floor((now + this.off) / this.dayLen); }
  mem(id) { return this.one('SELECT * FROM g_mem WHERE id = ?', id); }
  pub(g, now) {
    const w = this.one('SELECT pts FROM g_week WHERE gid = ? AND wk = ?', g.id, this.wk(now));
    return { id: g.id, name: g.name, tag: g.tag, emb: g.emb, col: g.col, open: !!g.open, intro: g.intro, n: g.n, max: G.max, wpts: w ? Math.round(w.pts * 10) / 10 : 0, total: Math.round(g.total) };
  }
  // 大廳名牌用：玩家 → 公會縮寫與顏色
  tagOf(id) { const r = this.one('SELECT g.tag, g.col FROM g_mem m JOIN g_guild g ON g.id = m.gid WHERE m.id = ?', id); return r ? r.tag + '|' + r.col : ''; }
  cooldown(id, now) { const r = this.one('SELECT until FROM g_left WHERE id = ?', id); return r && r.until > now ? r.until : 0; }

  // 我的公會頁（沒有公會：瀏覽列表＋我送出的申請）
  state(me, now, cards) {
    const m = this.mem(me.id), wk = this.wk(now);
    if (!m) {
      const apps = this.sql('SELECT a.gid, a.at FROM g_app a WHERE a.id = ?', me.id).map((a) => { const g = this.one('SELECT * FROM g_guild WHERE id = ?', a.gid); return g ? Object.assign(this.pub(g, now), { at: a.at }) : null; }).filter(Boolean);
      return { ok: true, now, guild: null, cd: this.cooldown(me.id, now), apps, list: this.list('', now), cost: G.cost, max: G.max, emb: G.emb, cols: G.cols };
    }
    const g = this.one('SELECT * FROM g_guild WHERE id = ?', m.gid);
    const mems = this.sql('SELECT id, role, joined, wk, wpts, total FROM g_mem WHERE gid = ?', g.id);
    const cs = cards(mems.map((x) => x.id));
    const members = mems.map((x) => Object.assign({}, cs[x.id] || { id: x.id, name: '玩家' }, { role: x.role, joined: x.joined, wpts: x.wk === wk ? Math.round(x.wpts * 10) / 10 : 0, total: Math.round(x.total) }))
      .sort((a, b) => (b.role - a.role) || (b.wpts - a.wpts) || (a.joined - b.joined));
    const apps = m.role >= 1 ? this.sql('SELECT id, at FROM g_app WHERE gid = ? ORDER BY at', g.id) : [];
    const ac = cards(apps.map((a) => a.id));
    const board = this.sql('SELECT b.mid, b.frm, b.msg, b.at, a.name FROM g_board b LEFT JOIN accounts a ON a.id = b.frm WHERE b.gid = ? ORDER BY b.mid DESC LIMIT 50', g.id).map((b) => ({ mid: b.mid, from: b.frm, name: b.name || '玩家', msg: b.msg, at: b.at }));
    const claimed = this.sql('SELECT tier FROM g_claim WHERE id = ? AND wk = ?', me.id, wk).map((r) => r.tier);
    const rank = this.one('SELECT COUNT(*) AS n FROM g_week WHERE wk = ? AND pts > (SELECT COALESCE(MAX(pts), -1) FROM g_week WHERE gid = ? AND wk = ?)', wk, g.id, wk).n + 1;
    return { ok: true, now, me: { id: me.id, role: m.role }, guild: Object.assign(this.pub(g, now), { notice: g.notice, leader: g.leader, created: g.created }),
      members, apps: apps.map((a) => Object.assign({}, ac[a.id] || { id: a.id, name: '玩家' }, { at: a.at })), board,
      week: { wk, end: this.weekEnd(now), tiers: this.tiers, reward: G.reward, claimed, rank }, officers: G.officers, emb: G.emb, cols: G.cols };
  }
  list(q, now) {
    const wk = this.wk(now), s = cleanName(q, 8);
    const rows = s ? this.sql(`SELECT * FROM g_guild WHERE name LIKE ? OR tag LIKE ? ORDER BY n DESC LIMIT 30`, '%' + s + '%', '%' + s + '%')
      : this.sql(`SELECT g.* FROM g_guild g LEFT JOIN g_week w ON w.gid = g.id AND w.wk = ? ORDER BY (g.n < ${G.max}) DESC, COALESCE(w.pts, 0) DESC, g.n DESC LIMIT 30`, wk);
    return rows.map((g) => this.pub(g, now));
  }
  info(id, now, cards) {
    const g = this.one('SELECT * FROM g_guild WHERE id = ?', id | 0); if (!g) return { error: 'not_found' };
    const mems = this.sql('SELECT id, role FROM g_mem WHERE gid = ? ORDER BY role DESC, joined', g.id), cs = cards(mems.map((x) => x.id));
    return { ok: true, guild: this.pub(g, now), members: mems.map((x) => Object.assign({}, cs[x.id] || { id: x.id, name: '玩家' }, { role: x.role })) };
  }

  create(me, b, now) {
    if (this.mem(me.id)) return { error: 'in_guild' };
    if (this.cooldown(me.id, now)) return { error: 'cooldown', until: this.cooldown(me.id, now) };
    const name = cleanName(b.name, 8), tag = cleanName(b.tag, 3).replace(/\s/g, '');
    if (!name || !tag) return { error: 'bad_name' };
    if (cleanMsg(name, 8) === null || cleanMsg(tag, 3) === null) return { error: 'blocked' };
    if (this.one('SELECT 1 AS x FROM g_guild WHERE name = ? COLLATE NOCASE', name)) return { error: 'name_taken' };
    if (this.one('SELECT 1 AS x FROM g_guild WHERE tag = ? COLLATE NOCASE', tag)) return { error: 'tag_taken' };
    const intro = cleanMsg(b.intro, G.introLen);
    const emb = Math.max(0, Math.min(G.emb - 1, b.emb | 0)), col = G.cols.includes(b.col) ? b.col : G.cols[0];
    this.run('INSERT INTO g_guild (name, tag, emb, col, open, intro, leader, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', name, tag, emb, col, b.open ? 1 : 0, intro || '', me.id, now);
    const g = this.one('SELECT id FROM g_guild WHERE name = ?', name);
    this.run('INSERT INTO g_mem (id, gid, role, joined, wk) VALUES (?, ?, 2, ?, ?)', me.id, g.id, now, this.wk(now));
    this.run('DELETE FROM g_app WHERE id = ?', me.id);
    return { ok: true, gid: g.id, cost: G.cost };
  }
  addMember(id, gid, now) {
    this.run('INSERT INTO g_mem (id, gid, role, joined, wk) VALUES (?, ?, 0, ?, ?)', id, gid, now, this.wk(now));
    this.run('UPDATE g_guild SET n = n + 1 WHERE id = ?', gid);
    this.run('DELETE FROM g_app WHERE id = ?', id);      // 其他公會的申請一併取消
  }
  join(me, b, now) {
    if (this.mem(me.id)) return { error: 'in_guild' };
    const until = this.cooldown(me.id, now); if (until) return { error: 'cooldown', until };
    const g = this.one('SELECT * FROM g_guild WHERE id = ?', b.id | 0); if (!g) return { error: 'not_found' };
    if (g.n >= G.max) return { error: 'full' };
    if (g.open) { this.addMember(me.id, g.id, now); return { ok: true, joined: true }; }
    if (this.one('SELECT 1 AS x FROM g_app WHERE id = ? AND gid = ?', me.id, g.id)) return { ok: true, applied: true };
    if (this.one('SELECT COUNT(*) AS n FROM g_app WHERE id = ?', me.id).n >= G.apps) return { error: 'too_many_apps' };
    this.run('INSERT INTO g_app (id, gid, at) VALUES (?, ?, ?)', me.id, g.id, now);
    return { ok: true, applied: true };
  }
  cancel(me, b) { this.run('DELETE FROM g_app WHERE id = ? AND gid = ?', me.id, b.id | 0); return { ok: true }; }
  // 需要職位的動作：回傳我的成員資料，或錯誤
  need(me, role) { const m = this.mem(me.id); if (!m) return [null, { error: 'no_guild' }]; if (m.role < role) return [null, { error: 'no_right' }]; return [m, null]; }
  accept(me, b, now) {
    const [m, e] = this.need(me, 1); if (e) return e;
    const id = String(b.id || '');
    if (!this.one('SELECT 1 AS x FROM g_app WHERE id = ? AND gid = ?', id, m.gid)) return { error: 'no_app' };
    if (this.mem(id)) { this.run('DELETE FROM g_app WHERE id = ?', id); return { error: 'in_guild' }; }
    if (this.one('SELECT n FROM g_guild WHERE id = ?', m.gid).n >= G.max) return { error: 'full' };
    this.addMember(id, m.gid, now); return { ok: true };
  }
  reject(me, b) { const [m, e] = this.need(me, 1); if (e) return e; this.run('DELETE FROM g_app WHERE id = ? AND gid = ?', String(b.id || ''), m.gid); return { ok: true }; }
  // 離開：會長離開時交給最資深的幹部（沒有就最資深的成員）；最後一個人離開就解散
  removeMember(id, gid, now) {
    const g = this.one('SELECT * FROM g_guild WHERE id = ?', gid);
    this.run('DELETE FROM g_mem WHERE id = ?', id);
    this.run('INSERT OR REPLACE INTO g_left (id, until) VALUES (?, ?)', id, now + this.cd);
    const left = this.one('SELECT COUNT(*) AS n FROM g_mem WHERE gid = ?', gid).n;
    if (!left) { for (const t of ['g_app', 'g_board', 'g_week']) this.run(`DELETE FROM ${t} WHERE gid = ?`, gid); this.run('DELETE FROM g_guild WHERE id = ?', gid); return 'disbanded'; }
    this.run('UPDATE g_guild SET n = ? WHERE id = ?', left, gid);
    if (g.leader === id) {
      const nx = this.one('SELECT id FROM g_mem WHERE gid = ? ORDER BY role DESC, joined LIMIT 1', gid);
      this.run('UPDATE g_mem SET role = 2 WHERE id = ?', nx.id); this.run('UPDATE g_guild SET leader = ? WHERE id = ?', nx.id, gid);
      return 'passed';
    }
    return 'left';
  }
  leave(me, now) { const m = this.mem(me.id); if (!m) return { error: 'no_guild' }; return { ok: true, result: this.removeMember(me.id, m.gid, now), until: now + this.cd }; }
  kick(me, b, now) {
    const [m, e] = this.need(me, 1); if (e) return e;
    const t = this.mem(String(b.id || '')); if (!t || t.gid !== m.gid || t.id === me.id) return { error: 'not_member' };
    if (t.role >= m.role) return { error: 'no_right' };      // 幹部只能踢一般成員
    this.removeMember(t.id, m.gid, now); return { ok: true };
  }
  role(me, b) {
    const [m, e] = this.need(me, 2); if (e) return e;
    const t = this.mem(String(b.id || '')); if (!t || t.gid !== m.gid || t.id === me.id) return { error: 'not_member' };
    const r = b.role === 1 ? 1 : 0;
    if (r === 1 && t.role !== 1 && this.one('SELECT COUNT(*) AS n FROM g_mem WHERE gid = ? AND role = 1', m.gid).n >= G.officers) return { error: 'officers_full' };
    this.run('UPDATE g_mem SET role = ? WHERE id = ?', r, t.id); return { ok: true };
  }
  lead(me, b) {
    const [m, e] = this.need(me, 2); if (e) return e;
    const t = this.mem(String(b.id || '')); if (!t || t.gid !== m.gid || t.id === me.id) return { error: 'not_member' };
    this.run('UPDATE g_mem SET role = 2 WHERE id = ?', t.id); this.run('UPDATE g_mem SET role = 1 WHERE id = ?', me.id);
    if (this.one('SELECT COUNT(*) AS n FROM g_mem WHERE gid = ? AND role = 1', m.gid).n > G.officers) this.run('UPDATE g_mem SET role = 0 WHERE id = ?', me.id);
    this.run('UPDATE g_guild SET leader = ? WHERE id = ?', t.id, m.gid); return { ok: true };
  }
  // 設定：公告（幹部以上）；公開／簡介／徽章（會長）
  edit(me, b) {
    const [m, e] = this.need(me, 1); if (e) return e;
    let blocked = false;
    if (b.notice !== undefined) { const n = cleanMsg(b.notice, G.noticeLen); if (n === null) blocked = true; else this.run('UPDATE g_guild SET notice = ? WHERE id = ?', n, m.gid); }
    if (m.role >= 2) {
      if (b.intro !== undefined) { const n = cleanMsg(b.intro, G.introLen); if (n === null) blocked = true; else this.run('UPDATE g_guild SET intro = ? WHERE id = ?', n, m.gid); }
      if (b.open !== undefined) this.run('UPDATE g_guild SET open = ? WHERE id = ?', b.open ? 1 : 0, m.gid);
      if (b.emb !== undefined) this.run('UPDATE g_guild SET emb = ? WHERE id = ?', Math.max(0, Math.min(G.emb - 1, b.emb | 0)), m.gid);
      if (b.col !== undefined && G.cols.includes(b.col)) this.run('UPDATE g_guild SET col = ? WHERE id = ?', b.col, m.gid);
    }
    return blocked ? { error: 'blocked' } : { ok: true };
  }
  post(me, b, now) {
    const m = this.mem(me.id); if (!m) return { error: 'no_guild' };
    const raw = String(b.msg || ''); if (raw.length > G.msgLen) return { error: 'too_long' };
    const msg = cleanMsg(raw, G.msgLen); if (msg === null) return { error: 'blocked' }; if (!msg) return { error: 'empty' };
    const d = this.day(now), s = this.one('SELECT day, n FROM g_posts WHERE id = ?', me.id), n = s && s.day === d ? s.n : 0;
    if (n >= G.postMax) return { error: 'daily_limit' };
    this.run('INSERT INTO g_board (gid, frm, msg, at) VALUES (?, ?, ?, ?)', m.gid, me.id, msg, now);
    this.run('INSERT OR REPLACE INTO g_posts (id, day, n) VALUES (?, ?, ?)', me.id, d, n + 1);
    const old = this.one(`SELECT mid FROM g_board WHERE gid = ? ORDER BY mid DESC LIMIT 1 OFFSET ${G.boardKeep}`, m.gid);
    if (old) this.run('DELETE FROM g_board WHERE gid = ? AND mid <= ?', m.gid, old.mid);
    return { ok: true };
  }
  delPost(me, b) {
    const m = this.mem(me.id); if (!m) return { error: 'no_guild' };
    const p = this.one('SELECT frm FROM g_board WHERE mid = ? AND gid = ?', b.mid | 0, m.gid); if (!p) return { ok: true };
    if (p.frm !== me.id && m.role < 1) return { error: 'no_right' };
    this.run('DELETE FROM g_board WHERE mid = ?', b.mid | 0); return { ok: true };
  }
  // 累積公會點數（通關、捐補給、世界王）
  add(id, pts, now) {
    const m = this.mem(id); if (!m || !(pts > 0)) return 0;
    const wk = this.wk(now);
    if (m.wk !== wk) this.run('UPDATE g_mem SET wk = ?, wpts = ? , total = total + ? WHERE id = ?', wk, pts, pts, id);
    else this.run('UPDATE g_mem SET wpts = wpts + ?, total = total + ? WHERE id = ?', pts, pts, id);
    this.run('INSERT INTO g_week (gid, wk, pts) VALUES (?, ?, ?) ON CONFLICT(gid, wk) DO UPDATE SET pts = pts + excluded.pts', m.gid, wk, pts);
    this.run('UPDATE g_guild SET total = total + ? WHERE id = ?', pts, m.gid);
    return pts;
  }
  // 領每週目標獎勵：這週公會達到、我還沒領的段數。材料種類看我打到哪一區
  claim(me, now) {
    const m = this.mem(me.id); if (!m) return { error: 'no_guild' };
    const wk = this.wk(now), w = this.one('SELECT pts FROM g_week WHERE gid = ? AND wk = ?', m.gid, wk), pts = w ? w.pts : 0;
    const got = new Set(this.sql('SELECT tier FROM g_claim WHERE id = ? AND wk = ?', me.id, wk).map((r) => r.tier));
    const r = this.one('SELECT ps FROM rank_p WHERE id = ?', me.id), reach = Math.max(1, Math.min(10, Math.floor(((r && r.ps) || 10000) / 10000)));
    let coins = 0; const mats = {}, tiers = [];
    this.tiers.forEach((t, i) => {
      if (pts < t || got.has(i)) return;
      this.run('INSERT INTO g_claim (id, wk, tier) VALUES (?, ?, ?)', me.id, wk, i);
      coins += G.reward[i].coins; tiers.push(i);
      for (let k = 0; k < G.reward[i].mats; k++) { const id = 'm' + (1 + Math.floor(Math.random() * reach)); mats[id] = (mats[id] || 0) + 1; }
    });
    if (!tiers.length) return { error: 'nothing' };
    return { ok: true, tiers, coins, mats };
  }
  // 排行榜：本週、上週、總累計（前 50）；上週前三名公會的成員拿稱號
  ranks(now) {
    const wk = this.wk(now), row = (g, v) => [g.id, g.name, g.tag + '|' + g.col + '|' + g.emb, v, g.n];
    const week = this.sql('SELECT g.*, w.pts AS v FROM g_week w JOIN g_guild g ON g.id = w.gid WHERE w.wk = ? AND w.pts > 0 ORDER BY w.pts DESC LIMIT 50', wk).map((g) => row(g, Math.round(g.v * 10) / 10));
    const last = this.sql('SELECT g.*, w.pts AS v FROM g_week w JOIN g_guild g ON g.id = w.gid WHERE w.wk = ? AND w.pts > 0 ORDER BY w.pts DESC LIMIT 3', wk - 1).map((g) => row(g, Math.round(g.v * 10) / 10));
    const all = this.sql('SELECT g.*, g.total AS v FROM g_guild g WHERE g.total > 0 ORDER BY g.total DESC LIMIT 50').map((g) => row(g, Math.round(g.v)));
    return { week, last, all };
  }
  titles(last, titles) {
    last.forEach((r, i) => { for (const m of this.sql('SELECT id FROM g_mem WHERE gid = ?', r[0])) (titles[m.id] || (titles[m.id] = [])).push(`上週公會第 ${i + 1} 名`); });
  }
}
