// 好友（第 12 項，放在帳號服務 Hub 裡）
//   加好友：送邀請 → 對方同意才成立（雙向）。可以用好友碼找人，也可以在大廳點玩家的名片。上限 50 人。
//   名片：名字、使用角色與外觀、最高等級、主線最遠關卡、排行榜稱號、狀態（在大廳／在線＝10 分鐘內有活動／最後上線時間）。資料取自排行榜的 rank_p，不另外讀存檔。
//   禮物：每天可以送每位好友一份（2 個補給材料，種類看送的人打到哪一區），對方到郵局收；每天最多收 20 份，沒收的留 3 天。
//   信箱：留言給好友（40 字內，不雅字詞與廣告會被擋），離線也收得到；每人每天最多寄 30 封，每個信箱留最近 50 封、30 天。
// 只在打開郵局、點名片時讀取，不輪詢，用量很小。測試環境（WORLD_FAST）一天＝2 分鐘。
import { cleanMsg } from './memorial.js';

export const FR = { max: 50, outMax: 30, giftN: 2, recvCap: 20, giftKeep: 3, mailMax: 30, mailKeep: 50, mailDays: 30, msgLen: 40, online: 10 * 60e3 };
const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const ID = /^p_[0-9a-f]{16}$/;

export class Friends {
  constructor(ctx, env, rank) {
    this.ctx = ctx; this.env = env; this.rank = rank;
    this.dayLen = env && env.WORLD_FAST ? 2 * 60e3 : 86400e3;
    this.off = env && env.WORLD_FAST ? 0 : 8 * 3600e3;      // 台灣時間換日
    const sql = ctx.storage.sql;
    try { sql.exec('ALTER TABLE accounts ADD COLUMN fcode TEXT'); } catch (e) { /* 已經有了 */ }
    sql.exec('CREATE UNIQUE INDEX IF NOT EXISTS accounts_fcode ON accounts(fcode)');
    sql.exec('CREATE TABLE IF NOT EXISTS fr_link (a TEXT NOT NULL, b TEXT NOT NULL, since INTEGER NOT NULL, PRIMARY KEY (a, b))');
    sql.exec('CREATE TABLE IF NOT EXISTS fr_req (frm TEXT NOT NULL, dst TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (frm, dst))');
    sql.exec('CREATE INDEX IF NOT EXISTS fr_req_dst ON fr_req(dst)');
    sql.exec('CREATE TABLE IF NOT EXISTS fr_gift (day INTEGER NOT NULL, frm TEXT NOT NULL, dst TEXT NOT NULL, mat TEXT NOT NULL, n INTEGER NOT NULL, got INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, frm, dst))');
    sql.exec('CREATE INDEX IF NOT EXISTS fr_gift_dst ON fr_gift(dst, got)');
    sql.exec('CREATE TABLE IF NOT EXISTS fr_recv (id TEXT PRIMARY KEY, day INTEGER NOT NULL, n INTEGER NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS fr_mail (mid INTEGER PRIMARY KEY AUTOINCREMENT, dst TEXT NOT NULL, frm TEXT NOT NULL, msg TEXT NOT NULL, at INTEGER NOT NULL, rd INTEGER NOT NULL DEFAULT 0)');
    sql.exec('CREATE INDEX IF NOT EXISTS fr_mail_dst ON fr_mail(dst, mid)');
    sql.exec('CREATE TABLE IF NOT EXISTS fr_sent (id TEXT PRIMARY KEY, day INTEGER NOT NULL, n INTEGER NOT NULL)');
  }
  sql(q, ...a) { return this.ctx.storage.sql.exec(q, ...a).toArray(); }
  one(q, ...a) { return this.sql(q, ...a)[0] || null; }
  day(now) { return Math.floor((now + this.off) / this.dayLen); }
  dayEnd(now) { return (this.day(now) + 1) * this.dayLen - this.off; }

  // 好友碼：第一次用到時才產生，8 碼（XXXX-XXXX），不會變
  code(id) {
    const r = this.one('SELECT fcode FROM accounts WHERE id = ?', id);
    if (r && r.fcode) return r.fcode;
    for (let k = 0; k < 8; k++) {
      const b = crypto.getRandomValues(new Uint8Array(8)); let s = '';
      for (let i = 0; i < 8; i++) s += CODE_ABC[b[i] % CODE_ABC.length];
      try { this.ctx.storage.sql.exec('UPDATE accounts SET fcode = ? WHERE id = ?', s, id); return s; } catch (e) { /* 撞號：重抽 */ }
    }
    return '';
  }
  rel(me, id) {
    if (me === id) return 'me';
    if (this.one('SELECT 1 AS x FROM fr_link WHERE a = ? AND b = ?', me, id)) return 'friend';
    if (this.one('SELECT 1 AS x FROM fr_req WHERE frm = ? AND dst = ?', me, id)) return 'out';
    if (this.one('SELECT 1 AS x FROM fr_req WHERE frm = ? AND dst = ?', id, me)) return 'in';
    return 'none';
  }
  count(id) { return this.one('SELECT COUNT(*) AS n FROM fr_link WHERE a = ?', id).n; }
  // 名片：多個 id 一次查
  cards(ids, now, titles) {
    const out = {};
    for (let i = 0; i < ids.length; i += 90) {
      const part = ids.slice(i, i + 90), q = part.map(() => '?').join(',');
      for (const r of this.sql(`SELECT a.id, a.name, a.seen, a.fcode, r.look, r.prog, r.lv FROM accounts a LEFT JOIN rank_p r ON r.id = a.id WHERE a.id IN (${q})`, ...part))
        out[r.id] = { id: r.id, name: r.name || '玩家', look: r.look || '', prog: r.prog || '', lv: r.lv || 1, online: now - r.seen < FR.online, seen: r.seen, title: (titles && titles[r.id]) || [] };
    }
    return out;
  }
  // 哪些好友正在大廳（問大廳房間一次；連不上就當作都不在）
  async inLobby(ids) {
    if (!ids.length || !this.env || !this.env.LOBBY) return new Set();
    try { const r = await this.env.LOBBY.get(this.env.LOBBY.idFromName('main')).fetch(new Request('https://lobby/who', { method: 'POST', body: JSON.stringify({ ids }) })); return new Set(r.ok ? (await r.json()).ids : []); } catch (e) { return new Set(); }
  }
  async titles(now) { try { return (await this.rank.get(now)).titles || {}; } catch (e) { return {}; } }

  // 好友頁：好友、收到的邀請、送出的邀請、今天的禮物狀態、信箱未讀數
  async list(me, now) {
    const d = this.day(now), titles = await this.titles(now);
    const links = this.sql('SELECT b, since FROM fr_link WHERE a = ?', me.id);
    const rin = this.sql('SELECT frm AS id, at FROM fr_req WHERE dst = ? ORDER BY at DESC', me.id);
    const rout = this.sql('SELECT dst AS id, at FROM fr_req WHERE frm = ? ORDER BY at DESC', me.id);
    const cards = this.cards([...links.map((l) => l.b), ...rin.map((r) => r.id), ...rout.map((r) => r.id)], now, titles);
    const gave = new Set(this.sql('SELECT dst FROM fr_gift WHERE day = ? AND frm = ?', d, me.id).map((r) => r.dst));
    const pend = {}; for (const r of this.sql('SELECT frm, COUNT(*) AS n FROM fr_gift WHERE dst = ? AND got = 0 AND day > ? GROUP BY frm', me.id, d - FR.giftKeep)) pend[r.frm] = r.n;
    const recv = this.one('SELECT day, n FROM fr_recv WHERE id = ?', me.id), got = recv && recv.day === d ? recv.n : 0;
    const unread = this.one('SELECT COUNT(*) AS n FROM fr_mail WHERE dst = ? AND rd = 0', me.id).n;
    const lobby = await this.inLobby(links.map((l) => l.b));
    const friends = links.map((l) => Object.assign({}, cards[l.b] || { id: l.b, name: '玩家', look: '', prog: '', lv: 1, online: false, seen: 0, title: [] }, { since: l.since, gave: gave.has(l.b), gift: pend[l.b] || 0, lobby: lobby.has(l.b) }))
      .map((f) => { if (f.lobby) f.online = true; return f; })
      .sort((a, b) => (b.lobby - a.lobby) || (b.online - a.online) || (b.seen - a.seen));
    const pick = (rows) => rows.map((r) => Object.assign({}, cards[r.id] || { id: r.id, name: '玩家' }, { at: r.at }));
    return { ok: true, now, code: this.code(me.id), max: FR.max, friends, reqIn: pick(rin), reqOut: pick(rout),
      gifts: Object.values(pend).reduce((s, n) => s + n, 0), recv: got, recvCap: FR.recvCap, giftN: FR.giftN, unread, dayEnd: this.dayEnd(now) };
  }
  async card(me, id, now) {
    if (!ID.test(String(id || ''))) return { error: 'bad_id' };
    const c = this.cards([id], now, await this.titles(now))[id];
    if (!c) return { error: 'not_found' };
    if ((await this.inLobby([id])).size) { c.lobby = true; c.online = true; }
    return { ok: true, card: Object.assign(c, { rel: this.rel(me.id, id) }) };
  }
  async find(me, body, now) {
    const code = normCode(body.code);
    if (code.length !== 8) return { error: 'bad_code' };
    const r = this.one('SELECT id FROM accounts WHERE fcode = ?', code);
    if (!r) return { error: 'not_found' };
    return this.card(me, r.id, now);
  }
  // 送邀請。對方先邀過我就直接成為好友
  request(me, body, now) {
    let id = String(body.id || '');
    if (body.code) { const r = this.one('SELECT id FROM accounts WHERE fcode = ?', normCode(body.code)); if (!r) return { error: 'not_found' }; id = r.id; }
    if (!ID.test(id) || !this.one('SELECT 1 AS x FROM accounts WHERE id = ?', id)) return { error: 'not_found' };
    const rel = this.rel(me.id, id);
    if (rel === 'me') return { error: 'self' };
    if (rel === 'friend') return { error: 'already' };
    if (rel === 'out') return { ok: true, rel: 'out' };
    if (rel === 'in') return this.accept(me, { id }, now);
    if (this.count(me.id) >= FR.max) return { error: 'full' };
    if (this.count(id) >= FR.max) return { error: 'their_full' };
    if (this.one('SELECT COUNT(*) AS n FROM fr_req WHERE frm = ?', me.id).n >= FR.outMax) return { error: 'too_many_out' };
    this.ctx.storage.sql.exec('INSERT INTO fr_req (frm, dst, at) VALUES (?, ?, ?)', me.id, id, now);
    return { ok: true, rel: 'out' };
  }
  accept(me, body, now) {
    const id = String(body.id || '');
    if (!this.one('SELECT 1 AS x FROM fr_req WHERE frm = ? AND dst = ?', id, me.id)) return { error: 'no_request' };
    if (this.count(me.id) >= FR.max) return { error: 'full' };
    if (this.count(id) >= FR.max) { this.ctx.storage.sql.exec('DELETE FROM fr_req WHERE frm = ? AND dst = ?', id, me.id); return { error: 'their_full' }; }
    const sql = this.ctx.storage.sql;
    sql.exec('DELETE FROM fr_req WHERE (frm = ? AND dst = ?) OR (frm = ? AND dst = ?)', id, me.id, me.id, id);
    sql.exec('INSERT OR IGNORE INTO fr_link (a, b, since) VALUES (?, ?, ?)', me.id, id, now);
    sql.exec('INSERT OR IGNORE INTO fr_link (a, b, since) VALUES (?, ?, ?)', id, me.id, now);
    return { ok: true, rel: 'friend' };
  }
  decline(me, body) { this.ctx.storage.sql.exec('DELETE FROM fr_req WHERE frm = ? AND dst = ?', String(body.id || ''), me.id); return { ok: true }; }
  cancel(me, body) { this.ctx.storage.sql.exec('DELETE FROM fr_req WHERE frm = ? AND dst = ?', me.id, String(body.id || '')); return { ok: true }; }
  remove(me, body) {
    const id = String(body.id || ''), sql = this.ctx.storage.sql;
    sql.exec('DELETE FROM fr_link WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', me.id, id, id, me.id);
    return { ok: true };
  }
  // 送禮：{ id } 送一位，{ all: true } 送給今天還沒送過的所有好友
  gift(me, body, now) {
    const d = this.day(now);
    const r = this.one('SELECT ps FROM rank_p WHERE id = ?', me.id), reach = Math.max(1, Math.min(10, Math.floor(((r && r.ps) || 10000) / 10000)));
    const ids = body.all ? this.sql('SELECT b FROM fr_link WHERE a = ?', me.id).map((x) => x.b) : [String(body.id || '')];
    let sent = 0;
    for (const id of ids) {
      if (!this.one('SELECT 1 AS x FROM fr_link WHERE a = ? AND b = ?', me.id, id)) { if (!body.all) return { error: 'not_friend' }; continue; }
      if (this.one('SELECT 1 AS x FROM fr_gift WHERE day = ? AND frm = ? AND dst = ?', d, me.id, id)) { if (!body.all) return { error: 'already' }; continue; }
      const mat = 'm' + (1 + Math.floor(Math.random() * reach));
      this.ctx.storage.sql.exec('INSERT INTO fr_gift (day, frm, dst, mat, n) VALUES (?, ?, ?, ?, ?)', d, me.id, id, mat, FR.giftN);
      sent++;
    }
    return { ok: true, sent };
  }
  // 收禮：一次收完（每天最多 FR.recvCap 份，超過的留著明天收）；回傳材料讓前端加進存檔
  claim(me, now) {
    const d = this.day(now), sql = this.ctx.storage.sql;
    sql.exec('DELETE FROM fr_gift WHERE day <= ?', d - FR.giftKeep);      // 過期的順便清掉
    const recv = this.one('SELECT day, n FROM fr_recv WHERE id = ?', me.id), got = recv && recv.day === d ? recv.n : 0, room = FR.recvCap - got;
    if (room <= 0) return { error: 'cap', recv: got, recvCap: FR.recvCap };
    const rows = this.sql(`SELECT g.day, g.frm, g.mat, g.n, a.name FROM fr_gift g LEFT JOIN accounts a ON a.id = g.frm WHERE g.dst = ? AND g.got = 0 ORDER BY g.day LIMIT ${room}`, me.id);
    if (!rows.length) return { ok: true, mats: {}, from: [], n: 0, recv: got, recvCap: FR.recvCap };
    const mats = {}, from = [];
    for (const g of rows) {
      sql.exec('UPDATE fr_gift SET got = 1 WHERE day = ? AND frm = ? AND dst = ?', g.day, g.frm, me.id);
      mats[g.mat] = (mats[g.mat] || 0) + g.n; from.push(g.name || '玩家');
    }
    sql.exec('INSERT OR REPLACE INTO fr_recv (id, day, n) VALUES (?, ?, ?)', me.id, d, got + rows.length);
    const left = this.one('SELECT COUNT(*) AS n FROM fr_gift WHERE dst = ? AND got = 0', me.id).n;
    return { ok: true, mats, from, n: rows.length, left, recv: got + rows.length, recvCap: FR.recvCap };
  }
  // 信箱：讀取時把未讀標成已讀
  mail(me, now) {
    const sql = this.ctx.storage.sql;
    sql.exec('DELETE FROM fr_mail WHERE dst = ? AND at < ?', me.id, now - FR.mailDays * 86400e3);
    const list = this.sql(`SELECT m.mid, m.frm, m.msg, m.at, m.rd, a.name, r.look FROM fr_mail m LEFT JOIN accounts a ON a.id = m.frm LEFT JOIN rank_p r ON r.id = m.frm WHERE m.dst = ? ORDER BY m.mid DESC LIMIT ${FR.mailKeep}`, me.id)
      .map((m) => ({ mid: m.mid, from: m.frm, name: m.name || '玩家', look: m.look || '', msg: m.msg, at: m.at, unread: !m.rd }));
    sql.exec('UPDATE fr_mail SET rd = 1 WHERE dst = ? AND rd = 0', me.id);
    return { ok: true, list };
  }
  send(me, body, now) {
    const id = String(body.id || '');
    if (!this.one('SELECT 1 AS x FROM fr_link WHERE a = ? AND b = ?', me.id, id)) return { error: 'not_friend' };
    const raw = String(body.msg || '');
    if (raw.replace(/\s/g, '').length === 0) return { error: 'empty' };
    if (raw.length > FR.msgLen) return { error: 'too_long' };
    const msg = cleanMsg(raw, FR.msgLen);
    if (msg === null) return { error: 'blocked' };
    if (!msg) return { error: 'empty' };
    const d = this.day(now), s = this.one('SELECT day, n FROM fr_sent WHERE id = ?', me.id), n = s && s.day === d ? s.n : 0;
    if (n >= FR.mailMax) return { error: 'daily_limit' };
    const sql = this.ctx.storage.sql;
    sql.exec('INSERT INTO fr_mail (dst, frm, msg, at) VALUES (?, ?, ?, ?)', id, me.id, msg, now);
    sql.exec('INSERT OR REPLACE INTO fr_sent (id, day, n) VALUES (?, ?, ?)', me.id, d, n + 1);
    const old = this.one(`SELECT mid FROM fr_mail WHERE dst = ? ORDER BY mid DESC LIMIT 1 OFFSET ${FR.mailKeep}`, id);      // 信箱滿了：刪掉最舊的
    if (old) sql.exec('DELETE FROM fr_mail WHERE dst = ? AND mid <= ?', id, old.mid);
    return { ok: true, left: FR.mailMax - n - 1 };
  }
  delMail(me, body) { this.ctx.storage.sql.exec('DELETE FROM fr_mail WHERE dst = ? AND mid = ?', me.id, body.mid | 0); return { ok: true }; }
}
