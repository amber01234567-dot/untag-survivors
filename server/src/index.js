// LUHAI 伺服器（測試環境）
//   /health            健康檢查
//   /auth/guest        建立訪客帳號 → { id, token }
//   /auth/code         （需登入）產生引繼碼 → { code }；舊的引繼碼作廢
//   /auth/redeem       用引繼碼在新裝置登入 → { id, token }；舊裝置的登入與該引繼碼作廢
//   /auth/google POST （需登入）{ cred, keep? } 綁定 Google：沒綁過就綁到目前帳號；Google 帳號已有別的存檔時回 conflict，keep＝'google'（換成那個帳號）或 'device'（保留這台的）
//   /auth/google/old GET、/auth/google/restore POST { id }（需登入）：30 天內被換掉的存檔，可以找回
//   /me                （需登入）帳號資料
//   /me/name           （需登入）改名
//   /save GET / PUT    （需登入）雲端存檔；PUT 帶 rev，版本不符回 409
//   /lobby?ch=..       大廳 WebSocket（第 15 項分流：每頻道 30 人，ch＝想去的頻道，0＝自動分配）；?room= 只給測試腳本用
//   /chan GET          （需登入）各頻道人數
//   /world GET         （需登入）全服進度：前線、各區進度條、攻克紀錄、貢獻排行
//   /world/clear POST  （需登入）通關一關，替該區加全服進度 { region, goal, diff }
//   /world/donate POST （需登入）捐一個補給給前線：加進度、削弱區域首領 { region, sup }（每人每天 5 個）
//   /world/conquer POST（需登入）打倒區域首領：首次攻克 { region }
//   /wb GET            （需登入）世界王：開放時段、血量、前五名、我的傷害、待領獎數
//   /wb/claim POST     （需登入）領世界王獎勵（打倒的王裡有出手、還沒領的）
//   /wbws              世界王戰場 WebSocket（開放時段才能進）
//   /memorial GET      紀念碑（不用登入）：攻克銅牌、獻花總數、今天獻花數、最近留言；有登入附上今天獻過沒
//   /memorial/flower POST（需登入）獻花，每人每天一束 { msg }（20 字內，不雅字詞與廣告會被擋，花照收）
//   /friends GET       （需登入）好友頁：好友（名片、在線、今天送過禮沒、待收禮物）、收到／送出的邀請、好友碼、信箱未讀數
//   /friends/card GET  （需登入）?id= 玩家名片（大廳點人），附上跟我的關係
//   /friends/find POST （需登入）用好友碼找人 { code }
//   /friends/req|accept|decline|cancel|remove POST（需登入）{ id } 或 { code }：送邀請／同意／拒絕／收回／刪除好友（上限 50）
//   /friends/gift POST （需登入）{ id } 或 { all:true }：每天送每位好友一份禮物（補給材料）
//   /friends/claim POST（需登入）收禮物（每天最多 20 份）→ { mats }
//   /friends/mail GET / POST（需登入）讀信箱（讀了就標已讀）／寄信給好友 { id, msg }（40 字內、每天 30 封）
//   /friends/maildel POST（需登入）刪一封信 { mid }
//   /guild GET         （需登入）我的公會（成員、申請、留言板、每週目標）；沒有公會時給公會列表與我的申請
//   /guild/list GET    ?q= 搜尋公會；/guild/info GET ?id= 公會資料
//   /guild/create|join|cancel|accept|reject|leave|kick|role|lead|edit|post|postdel|claim POST（需登入）
//   /rank GET          排行榜（不用登入；有登入附上自己的名次）：世界王傷害、攻克名人堂、主線進度、角色等級、擊殺（週＋總）、上週前三稱號
// 帳號與存檔放在單一 Durable Object（SQLite）。幾百人以內夠用；之後要拆分只改這個檔。
import { DurableObject } from 'cloudflare:workers';
import { World } from './world.js';
import { Rank } from './rank.js';
import { Memorial } from './memorial.js';
import { Friends } from './friends.js';
import { Guild, G } from './guild.js';
import { Chan, CH, chName } from './chan.js';
import { googleSub, saveSummary } from './google.js';
export { Lobby } from './lobby.js';
export { WBoss } from './wboss.js';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS', 'access-control-max-age': '86400' };
export const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS } });
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const rand = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
// 引繼碼：去掉容易看錯的字（0/O、1/I/L），四碼一組
const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => { const b = crypto.getRandomValues(new Uint8Array(16)); let s = ''; for (let i = 0; i < 16; i++) s += CODE_ABC[b[i] % CODE_ABC.length]; return s.replace(/(.{4})(?=.)/g, '$1-'); };
const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 12);
const MAX_SAVE = 64 * 1024;

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, code_hash TEXT, name TEXT NOT NULL DEFAULT '', guest INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL, seen INTEGER NOT NULL)`);
    sql.exec(`CREATE UNIQUE INDEX IF NOT EXISTS accounts_token ON accounts(token_hash)`);
    sql.exec(`CREATE UNIQUE INDEX IF NOT EXISTS accounts_code ON accounts(code_hash)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS saves (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS limits (k TEXT PRIMARY KEY, n INTEGER NOT NULL, reset INTEGER NOT NULL)`);
    try { sql.exec('ALTER TABLE accounts ADD COLUMN gsub TEXT'); } catch (e) { /* 已經有了 */ }      // Google 帳號編號的雜湊（不存 Email）
    sql.exec('CREATE UNIQUE INDEX IF NOT EXISTS acc_gsub ON accounts(gsub) WHERE gsub IS NOT NULL');
    sql.exec('CREATE TABLE IF NOT EXISTS tokens (th TEXT PRIMARY KEY, id TEXT NOT NULL, at INTEGER NOT NULL)');      // Google 登入的裝置：一個帳號可以同時在幾台裝置登入
    sql.exec('CREATE INDEX IF NOT EXISTS tokens_id ON tokens(id)');
    sql.exec('CREATE TABLE IF NOT EXISTS g_old (gsub TEXT NOT NULL, id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (gsub, id))');      // 綁定時被換掉的存檔，保留 30 天
    this.world = new World(ctx, env);
    this.rank = new Rank(ctx, env);
    this.memorial = new Memorial(ctx, env);
    this.friends = new Friends(ctx, env, this.rank);
    this.guild = new Guild(ctx, env, this.rank); this.rank.guild = this.guild;
    this.chan = new Chan(ctx); this.friends.chan = this.chan; this.world.onNews = (t, k) => this.castNews(t, k);
  }
  // 全服消息：送給每個有人的頻道
  castNews(text, kind) {
    const live = this.chan.list(Date.now()).filter((c) => c.n > 0);
    for (const c of live) { try { this.ctx.waitUntil(this.env.LOBBY.get(this.env.LOBBY.idFromName(chName(c.ch))).fetch('https://lobby/news', { method: 'POST', body: JSON.stringify({ text, kind }) }).catch(() => {})); } catch (e) { /* 頻道沒開也沒關係 */ } }
  }
  // Google 登入的裝置憑證：每個帳號最多 5 台，多的把最舊的登出
  async newToken(id, now) {
    const token = rand(32), sql = this.ctx.storage.sql;
    sql.exec('INSERT INTO tokens (th, id, at) VALUES (?, ?, ?)', await sha(token), id, now);
    sql.exec('DELETE FROM tokens WHERE id = ? AND th NOT IN (SELECT th FROM tokens WHERE id = ? ORDER BY at DESC LIMIT 5)', id, id);
    return token;
  }
  one(q, ...a) { const r = this.ctx.storage.sql.exec(q, ...a).toArray(); return r[0] || null; }
  // 簡易頻率限制：同一個 key 在 windowSec 內最多 max 次
  limited(k, max, windowSec) {
    const now = Date.now(), r = this.one('SELECT n, reset FROM limits WHERE k = ?', k);
    if (!r || r.reset < now) { this.ctx.storage.sql.exec('INSERT OR REPLACE INTO limits (k, n, reset) VALUES (?, 1, ?)', k, now + windowSec * 1000); return false; }
    if (r.n >= max) return true;
    this.ctx.storage.sql.exec('UPDATE limits SET n = n + 1 WHERE k = ?', k); return false;
  }
  async auth(req) {
    const m = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('authorization') || '');
    if (!m) return null;
    const th = await sha(m[1]);
    const a = this.one('SELECT id, name, guest, created, seen, gsub, code_hash IS NOT NULL AS has_code FROM accounts WHERE token_hash = ?', th)
      || this.one('SELECT a.id, a.name, a.guest, a.created, a.seen, a.gsub, a.code_hash IS NOT NULL AS has_code FROM tokens t JOIN accounts a ON a.id = t.id WHERE t.th = ?', th);
    if (a && Date.now() - a.seen > 60e3) { this.ctx.storage.sql.exec('UPDATE accounts SET seen = ? WHERE id = ?', Date.now(), a.id); a.seen = Date.now(); }      // 好友的「在線」看這個：一分鐘最多寫一次
    return a;
  }
  async fetch(req) {
    const url = new URL(req.url), p = url.pathname, sql = this.ctx.storage.sql, now = Date.now();
    const ip = req.headers.get('cf-connecting-ip') || 'x';
    let body = null;
    if (req.method === 'POST' || req.method === 'PUT') { const t = await req.text(); if (t.length > MAX_SAVE + 2048) return json({ error: 'too_large' }, 413); try { body = t ? JSON.parse(t) : {}; } catch (e) { return json({ error: 'bad_json' }, 400); } }

    if (p === '/auth/guest' && req.method === 'POST') {
      if (this.limited('guest:' + ip, 60, 3600)) return json({ error: 'rate_limited' }, 429);
      const id = 'p_' + rand(8), token = rand(32);
      sql.exec('INSERT INTO accounts (id, token_hash, name, guest, created, seen) VALUES (?, ?, ?, 1, ?, ?)', id, await sha(token), cleanName(body.name), now, now);
      return json({ id, token });
    }
    if (p === '/auth/redeem' && req.method === 'POST') {
      if (this.limited('redeem:' + ip, 10, 600)) return json({ error: 'rate_limited' }, 429);
      const code = normCode(body.code);
      if (code.length !== 16) return json({ error: 'bad_code' }, 400);
      const acc = this.one('SELECT id FROM accounts WHERE code_hash = ?', await sha(code));
      if (!acc) return json({ error: 'bad_code' }, 404);
      const token = rand(32);      // 換發登入憑證：舊裝置登出，引繼碼用過即作廢
      sql.exec('UPDATE accounts SET token_hash = ?, code_hash = NULL, seen = ? WHERE id = ?', await sha(token), now, acc.id);
      sql.exec('DELETE FROM tokens WHERE id = ?', acc.id);      // 引繼＝搬家：其他裝置（含 Google 登入的）一起登出
      return json({ id: acc.id, token });
    }

    if (p === '/rank' && req.method === 'GET') {      // 排行榜：不用登入也能看；有登入就附上自己的名次
      if (this.limited('rank:' + ip, 120, 3600)) return json({ error: 'rate_limited' }, 429);
      const data = await this.rank.get(now), who = await this.auth(req);
      return json(Object.assign({}, data, { me: who ? Object.assign({ id: who.id }, this.rank.mine(who.id, now)) : null }));
    }
    if (p === '/memorial' && req.method === 'GET') {      // 紀念碑：不用登入也能看；有登入附上「今天獻過花沒」
      if (this.limited('mem:' + ip, 120, 3600)) return json({ error: 'rate_limited' }, 429);
      const who = await this.auth(req);
      return json(Object.assign({}, this.memorial.get(now), { offered: who ? this.memorial.mine(who.id, now) : false }));
    }
    if (p === '/_int/chrep' && req.method === 'POST') { this.chan.report(body.ch | 0, body.ids, now, +body.at || 0); return json({ ok: true }); }      // 頻道回報目前在裡面的人（只有大廳物件會呼叫）
    if (p === '/_int/news' && req.method === 'POST') { this.castNews(String(body.text || '').slice(0, 120), String(body.kind || '')); return json({ ok: true }); }      // 世界王物件要發全服消息
    if (p === '/_int/gwb' && req.method === 'POST') { this.guild.add(String(body.id || ''), G.pts.wb * Math.min(5, body.n | 0), now); return json({ ok: true }); }      // 世界王領獎 → 公會點數（只有伺服器內部會呼叫）
    const me = await this.auth(req);
    if (!me) return json({ error: 'unauthorized' }, 401);
    if (p === '/memorial/flower' && req.method === 'POST') {
      if (this.limited('flower:' + me.id, 5, 3600)) return json({ error: 'rate_limited' }, 429);
      return json(this.memorial.offer(me, body, now));
    }
    if (p === '/me' && req.method === 'GET') {
      sql.exec('UPDATE accounts SET seen = ? WHERE id = ?', now, me.id);
      const s = this.one('SELECT rev, updated FROM saves WHERE id = ?', me.id);
      return json({ id: me.id, name: me.name, guest: !!me.guest, google: !!me.gsub, hasCode: !!me.has_code, created: me.created, save: s ? { rev: s.rev, updated: s.updated } : null });
    }
    if (p === '/me/name' && req.method === 'POST') {
      const name = cleanName(body.name);
      if (!name) return json({ error: 'bad_name' }, 400);
      sql.exec('UPDATE accounts SET name = ? WHERE id = ?', name, me.id);
      return json({ ok: true, name });
    }
    if (p === '/auth/google' && req.method === 'POST') {
      if (this.limited('gl:' + me.id, 30, 3600)) return json({ error: 'rate_limited' }, 429);
      let sub = null; try { sub = await googleSub(body.cred, this.env); } catch (e) { return json({ error: 'google_down' }, 503); }
      if (!sub) return json({ error: 'bad_cred' }, 400);
      const gh = await sha('google:' + sub), owner = this.one('SELECT id, name FROM accounts WHERE gsub = ?', gh);
      const link = (id) => sql.exec('UPDATE accounts SET gsub = ?, guest = 0 WHERE id = ?', gh, id);
      if (!owner) { if (me.gsub) return json({ error: 'other_google' }, 409); link(me.id); return json({ ok: true, linked: true, id: me.id }); }
      if (owner.id === me.id) return json({ ok: true, linked: true, id: me.id });
      const keep = body.keep;
      if (keep === 'google') {      // 換成 Google 帳號的存檔：這台裝置原本的帳號留 30 天可以找回
        if (!me.gsub) sql.exec('INSERT OR REPLACE INTO g_old (gsub, id, at) VALUES (?, ?, ?)', gh, me.id, now);
        return json({ ok: true, switched: true, id: owner.id, token: await this.newToken(owner.id, now) });
      }
      if (keep === 'device') {      // 保留這台的進度：Google 改綁到這個帳號，原本的存檔留 30 天
        if (me.gsub) return json({ error: 'other_google' }, 409);
        sql.exec('UPDATE accounts SET gsub = NULL WHERE id = ?', owner.id);
        sql.exec('INSERT OR REPLACE INTO g_old (gsub, id, at) VALUES (?, ?, ?)', gh, owner.id, now);
        link(me.id); return json({ ok: true, linked: true, id: me.id });
      }
      return json({ conflict: true, other: saveSummary(this.one('SELECT data, updated FROM saves WHERE id = ?', owner.id), owner.name) });
    }
    if (p === '/auth/google/old' && req.method === 'GET') {
      if (!me.gsub) return json({ ok: true, list: [] });
      sql.exec('DELETE FROM g_old WHERE at < ?', now - 30 * 864e5);
      const list = sql.exec('SELECT o.id, o.at, a.name FROM g_old o JOIN accounts a ON a.id = o.id WHERE o.gsub = ? ORDER BY o.at DESC LIMIT 10', me.gsub).toArray()
        .map((r) => Object.assign({ id: r.id, at: r.at, until: r.at + 30 * 864e5 }, saveSummary(this.one('SELECT data, updated FROM saves WHERE id = ?', r.id), r.name)));
      return json({ ok: true, list });
    }
    if (p === '/auth/google/restore' && req.method === 'POST') {      // 找回被換掉的存檔（兩份互換：現在這份改留 30 天）
      if (this.limited('gl:' + me.id, 30, 3600)) return json({ error: 'rate_limited' }, 429);
      const id = String(body.id || ''), o = me.gsub && this.one('SELECT at FROM g_old WHERE gsub = ? AND id = ? AND at > ?', me.gsub, id, now - 30 * 864e5);
      if (!o) return json({ error: 'not_found' }, 404);
      sql.exec('UPDATE accounts SET gsub = NULL WHERE id = ?', me.id);
      sql.exec('INSERT OR REPLACE INTO g_old (gsub, id, at) VALUES (?, ?, ?)', me.gsub, me.id, now);
      sql.exec('DELETE FROM g_old WHERE gsub = ? AND id = ?', me.gsub, id);
      sql.exec('UPDATE accounts SET gsub = ?, guest = 0 WHERE id = ?', me.gsub, id);
      return json({ ok: true, switched: true, id, token: await this.newToken(id, now) });
    }
    if (p === '/auth/code' && req.method === 'POST') {
      if (this.limited('code:' + me.id, 10, 3600)) return json({ error: 'rate_limited' }, 429);
      const code = newCode();
      sql.exec('UPDATE accounts SET code_hash = ? WHERE id = ?', await sha(normCode(code)), me.id);
      return json({ code });
    }
    if (p === '/save' && req.method === 'GET') {
      const s = this.one('SELECT rev, data, updated FROM saves WHERE id = ?', me.id);
      return json(s ? { rev: s.rev, updated: s.updated, data: JSON.parse(s.data) } : { rev: 0, data: null });
    }
    if (p === '/save' && req.method === 'PUT') {
      if (this.limited('save:' + me.id, 120, 3600)) return json({ error: 'rate_limited' }, 429);
      if (!body || typeof body.data !== 'object' || body.data === null || Array.isArray(body.data)) return json({ error: 'bad_data' }, 400);
      const data = JSON.stringify(body.data);
      if (data.length > MAX_SAVE) return json({ error: 'too_large' }, 413);
      const cur = this.one('SELECT rev FROM saves WHERE id = ?', me.id), rev = cur ? cur.rev : 0;
      if ((body.rev | 0) !== rev) return json({ error: 'conflict', rev }, 409);      // 另一台裝置先存過了：前端要先讀回最新的
      sql.exec('INSERT OR REPLACE INTO saves (id, rev, data, updated) VALUES (?, ?, ?, ?)', me.id, rev + 1, data, now);
      try { this.rank.update(me.id, body.data, now); } catch (e) { /* 排行榜算不出來不影響存檔 */ }
      return json({ ok: true, rev: rev + 1 });
    }
    if (p === '/world' && req.method === 'GET') return json(this.world.state(now));
    if (p === '/world/clear' && req.method === 'POST') {
      if (this.limited('wclear:' + me.id, 1, this.world.cfg.clearGapSec)) return json({ error: 'rate_limited' }, 429);      // 一關至少要打幾分鐘：太密集的不算
      const r = this.world.clear(me, body, now);
      if (r.ok) this.guild.add(me.id, (body.goal === 'final' ? G.pts.final : G.pts.clear) * (1 + 0.25 * Math.max(0, Math.min(2, body.diff | 0))), now);
      return json(r);
    }
    if (p === '/world/donate' && req.method === 'POST') {
      if (this.limited('wdon:' + me.id, 30, 3600)) return json({ error: 'rate_limited' }, 429);
      const r = this.world.donate(me, body, now);
      if (r.ok) this.guild.add(me.id, G.pts.donate, now);
      return json(r);
    }
    if (p === '/world/conquer' && req.method === 'POST') {
      if (this.limited('wconq:' + me.id, 3, 600)) return json({ error: 'rate_limited' }, 429);
      return json(this.world.conquer(me, body, now));
    }
    if (p.startsWith('/friends')) {
      const F = this.friends, act = p.slice(9);
      if (this.limited('fr:' + me.id, 300, 3600)) return json({ error: 'rate_limited' }, 429);
      if (req.method === 'GET') {
        if (p === '/friends') return json(await F.list(me, now));
        if (act === 'card') return json(await F.card(me, url.searchParams.get('id'), now));
        if (act === 'mail') return json(F.mail(me, now));
      } else if (req.method === 'POST') {
        if (act === 'req' || act === 'find') { if (this.limited('frq:' + me.id, 40, 3600)) return json({ error: 'rate_limited' }, 429); }
        if (act === 'find') return json(await F.find(me, body, now));
        if (act === 'req') return json(F.request(me, body, now));
        if (act === 'accept') return json(F.accept(me, body, now));
        if (act === 'decline') return json(F.decline(me, body));
        if (act === 'cancel') return json(F.cancel(me, body));
        if (act === 'remove') return json(F.remove(me, body));
        if (act === 'gift') return json(F.gift(me, body, now));
        if (act === 'claim') return json(F.claim(me, now));
        if (act === 'mail') return json(F.send(me, body, now));
        if (act === 'maildel') return json(F.delMail(me, body));
      }
      return json({ error: 'not_found' }, 404);
    }
    if (p.startsWith('/guild')) {
      const Gd = this.guild, act = p.slice(7);
      if (this.limited('gd:' + me.id, 300, 3600)) return json({ error: 'rate_limited' }, 429);
      const titles = await this.friends.titles(now), cards = (ids) => this.friends.cards(ids, now, titles);
      if (req.method === 'GET') {
        if (p === '/guild') return json(Gd.state(me, now, cards));
        if (act === 'list') return json({ ok: true, list: Gd.list(url.searchParams.get('q') || '', now) });
        if (act === 'info') return json(Gd.info(url.searchParams.get('id'), now, cards));
      } else if (req.method === 'POST') {
        const F = { create: () => Gd.create(me, body, now), join: () => Gd.join(me, body, now), cancel: () => Gd.cancel(me, body), accept: () => Gd.accept(me, body, now), reject: () => Gd.reject(me, body),
          leave: () => Gd.leave(me, now), kick: () => Gd.kick(me, body, now), role: () => Gd.role(me, body), lead: () => Gd.lead(me, body), edit: () => Gd.edit(me, body), post: () => Gd.post(me, body, now), postdel: () => Gd.delPost(me, body), claim: () => Gd.claim(me, now) }[act];
        if (F) return json(F());
      }
      return json({ error: 'not_found' }, 404);
    }
    if (p === '/whoami') return json(Object.assign({ id: me.id, name: me.name, g: this.guild.tagOf(me.id) }, url.searchParams.get('pick') ? this.chan.pick(me.id, +url.searchParams.get('want') || 0, now) : {}));      // 進大廳時順便決定頻道
    if (p === '/chan' && req.method === 'GET') { if (this.limited('ch:' + me.id, 120, 3600)) return json({ error: 'rate_limited' }, 429); return json({ ok: true, cap: CH.cap, list: this.chan.list(now) }); }
    return json({ error: 'not_found' }, 404);
  }
}

// 測試網頁：直接讀 GitHub 上 v3-dev 分支的檔案（公開的 repo）。只有測試環境這樣做；正式版的網頁放在 GitHub Pages。
const API = /^\/(auth|me|save|whoami|world|rank|memorial|friends|guild|chan)(\/|$)/;
const REPO = 'https://raw.githubusercontent.com/amber01234567-dot/untag-survivors/v3-dev';
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', mp3: 'audio/mpeg', woff2: 'font/woff2', ico: 'image/x-icon' };
async function site(req, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return json({ error: 'not_found' }, 404);
  let path = decodeURIComponent(url.pathname); if (path.endsWith('/')) path += 'index.html';
  if (path.includes('..') || !/^\/(index\.html|css\/|src\/|vendor\/|assets\/)/.test(path)) return json({ error: 'not_found' }, 404);
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase(), code = ext === 'html' || ext === 'js' || ext === 'css';
  const r = await fetch(REPO + path, { cf: { cacheTtl: code ? 60 : 86400, cacheEverything: true } });
  if (!r.ok) return json({ error: 'not_found' }, 404);
  // 程式檔不讓瀏覽器久存（測試期間常更新）；圖片音樂可以存久一點，省請求數
  return new Response(r.body, { headers: { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': code ? 'no-cache' : 'public, max-age=86400', 'x-robots-tag': 'noindex' } });
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(req.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'luhai-dev', time: Date.now() });
    const hub = env.HUB.get(env.HUB.idFromName('main'));
    if (url.pathname === '/lobby') {
      if (req.headers.get('upgrade') !== 'websocket') return json({ error: 'expected_websocket' }, 426);
      // 先向帳號服務確認身分，再把連線交給大廳房間
      const tk = url.searchParams.get('t') || '';
      const test = url.searchParams.get('room');      // 測試腳本指定房間；一般玩家由 Hub 分配頻道
      const who = await hub.fetch(new Request('https://hub/whoami' + (test ? '' : '?pick=1&want=' + ((+url.searchParams.get('ch') || 0) | 0)), { headers: { authorization: 'Bearer ' + tk } }));
      if (who.status !== 200) return json({ error: 'unauthorized' }, 401);
      const me = await who.json(), room = test ? test.replace(/[^a-z0-9_-]/gi, '').slice(0, 24) || 'main' : chName(me.ch || 1);
      const fwd = new Request(req.url, req); fwd.headers.set('x-player-id', me.id); if (!test) { fwd.headers.set('x-lobby-ch', String(me.ch || 1)); if (me.full) fwd.headers.set('x-lobby-moved', '1'); } fwd.headers.set('x-player-name', encodeURIComponent(me.name || '')); fwd.headers.set('x-player-guild', encodeURIComponent(me.g || ''));
      return env.LOBBY.get(env.LOBBY.idFromName(room)).fetch(fwd);
    }
    if (url.pathname === '/wb' || url.pathname === '/wb/claim' || url.pathname === '/wbws') {      // 世界王：先確認身分，再交給世界王物件
      if (url.pathname === '/wbws' && req.headers.get('upgrade') !== 'websocket') return json({ error: 'expected_websocket' }, 426);
      if (url.pathname === '/wb/claim' && req.method !== 'POST') return json({ error: 'not_found' }, 404);
      const tk = url.searchParams.get('t') || (/^Bearer (\w+)$/.exec(req.headers.get('authorization') || '') || [])[1] || '';
      const who = await hub.fetch(new Request('https://hub/whoami', { headers: { authorization: 'Bearer ' + tk } }));
      if (who.status !== 200) return json({ error: 'unauthorized' }, 401);
      const me = await who.json(), fwd = new Request(req.url, req);
      fwd.headers.set('x-player-id', me.id); fwd.headers.set('x-player-name', encodeURIComponent(me.name || ''));
      const r = await env.WBOSS.get(env.WBOSS.idFromName('main')).fetch(fwd);
      if (r.status === 101) return r;
      if (url.pathname === '/wb/claim' && r.ok) {      // 領到世界王獎勵：替公會加點數
        const j = await r.json();
        if (j.rewards && j.rewards.length) { try { await hub.fetch(new Request('https://hub/_int/gwb', { method: 'POST', body: JSON.stringify({ id: me.id, n: j.rewards.length }) })); } catch (e) { /* 公會點數加不上不影響領獎 */ } }
        return json(j);
      }
      return new Response(r.body, { status: r.status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS } });
    }
    if (API.test(url.pathname)) { try { return await hub.fetch(req); } catch (e) { return json({ error: 'server_error' }, 500); } }
    return site(req, url);
  },
};
