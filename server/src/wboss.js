// 世界王戰場（第 7 項）：一個 Durable Object 管全服的世界王與所有戰場分流。
//
// 規則（2026-12 定案）：
//   - 每天 20:00、22:00（台灣時間）各開 30 分鐘。開放時間以外不能進場。
//   - 戰場只有「入口」與「王房」。同一個分流最多 40 人，人多自動開下一個分流；所有分流打同一隻王、共用一條血。
//   - 小怪在每個人自己的畫面生成（不同步）；王的招式由開打時間決定，每個人畫面一致，所以不用傳訊息。
//   - 玩家每 2 秒回報一次：位置、移動速度、狀態、這 2 秒打了王多少血。伺服器每秒把同分流的人整理成一則廣播。
//   - 王的血量跨場次保留，全服一起慢慢磨；開放越久王越虛弱（受到的傷害最多 ×2）。
//   - 打倒後：有出手的人都能領獎（依傷害名次），下一隻的血量依這次花多久調整（目標約 40 分鐘的開放時間）。
//
// 用量：玩家送出的訊息每人每分鐘約 30 則（每 2 秒 1 則）；伺服器送出的訊息不算請求。
//       SQLite 寫入：傷害每 15 秒才寫一次有變動的人。
import { DurableObject } from 'cloudflare:workers';

const TZ = 8 * 3600e3;                 // 台灣時間（UTC+8，沒有夏令時間）
const SLOTS = [20, 22], DUR = 30 * 60e3;
const SHARD = 40, SEND_GAP = 450;
const DPS_CAP = 60000;                 // 單人每秒傷害上限（擋明顯的作弊）
const TARGET_MIN = 40;                 // 希望一隻王大約要打幾分鐘的開放時間
export const WB_NAME = '總歸檔巨像';

export class WBoss extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.fast = !!(env && env.WORLD_FAST);
    this.cfg = this.fast ? { period: 15 * 60e3, open: 12 * 60e3, hp: 3e6 } : { hp: 6e7 };      // 測試：每 15 分鐘開 12 分鐘、血量小
    const sql = ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS wb_boss (gen INTEGER PRIMARY KEY, hp REAL NOT NULL, max REAL NOT NULL, born INTEGER NOT NULL, open_ms INTEGER NOT NULL DEFAULT 0, killed INTEGER)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS wb_dmg (gen INTEGER NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, dmg REAL NOT NULL, claimed INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (gen, id))`);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.dirty = new Set(); this.flushAt = 0; this.tk = null; this.lastTop = 0;
  }
  sql(q, ...a) { return this.ctx.storage.sql.exec(q, ...a).toArray(); }
  // 開放時段：回傳 { open, start, end, next }（毫秒）
  win(now) {
    if (this.fast) { const s = Math.floor(now / this.cfg.period) * this.cfg.period; return { open: now < s + this.cfg.open, start: s, end: s + this.cfg.open, next: now < s + this.cfg.open ? s : s + this.cfg.period }; }
    const day = Math.floor((now + TZ) / 86400e3) * 86400e3 - TZ;
    for (const d of [day - 86400e3, day, day + 86400e3]) for (const h of SLOTS) { const s = d + h * 3600e3; if (now >= s && now < s + DUR) return { open: true, start: s, end: s + DUR, next: s }; }
    for (const d of [day, day + 86400e3]) for (const h of SLOTS) { const s = d + h * 3600e3; if (s > now) return { open: false, start: s, end: s + DUR, next: s }; }
    return { open: false, start: 0, end: 0, next: 0 };
  }
  // 目前這隻王（沒有就生一隻）。快取在記憶體，血量變動先改記憶體、定時寫回
  boss(now) {
    const w = this.win(now), stay = (x) => !x.killed || (w.open && x.killed >= w.start);      // 被打倒的王留到這個時段結束，下一隻下個時段才出現
    if (this.b && stay(this.b)) return this.b;
    let b = this.sql('SELECT * FROM wb_boss ORDER BY gen DESC LIMIT 1')[0];
    if (!b || !stay(b)) {
      const gen = b ? b.gen + 1 : 1;
      let max = this.cfg.hp;
      if (b) { const min = Math.max(1, b.open_ms / 60e3); max = Math.round(b.max * Math.max(0.6, Math.min(2.5, TARGET_MIN / min))); }      // 上一隻打太快就變硬、太慢就變軟
      this.sql('INSERT INTO wb_boss (gen, hp, max, born) VALUES (?, ?, ?, ?)', gen, max, max, now);
      b = this.sql('SELECT * FROM wb_boss WHERE gen = ?', gen)[0];
    }
    this.b = b; this.dmg = new Map();
    for (const r of this.sql('SELECT id, name, dmg FROM wb_dmg WHERE gen = ?', b.gen)) this.dmg.set(r.id, { name: r.name, dmg: r.dmg });
    return b;
  }
  weak(b) { return 1 + Math.min(1, b.open_ms / (120 * 60e3)); }      // 開放越久越虛弱：滿 2 小時後受到的傷害 ×2
  top(n = 5) { return [...this.dmg.values()].sort((a, b) => b.dmg - a.dmg).slice(0, n).map((d) => [d.name, Math.round(d.dmg)]); }
  info(ws) { return ws.deserializeAttachment() || {}; }
  peers(sh) { const a = this.ctx.getWebSockets(); return sh === undefined ? a : a.filter((w) => this.info(w).sh === sh); }
  pub(b) { return { gen: b.gen, name: WB_NAME, hp: Math.max(0, Math.round(b.hp)), max: b.max, wk: Math.round(this.weak(b) * 100) / 100, killed: b.killed || null }; }

  async fetch(req) {
    const url = new URL(req.url), now = Date.now(), w = this.win(now), b = this.boss(now);
    const id = req.headers.get('x-player-id'), name = decodeURIComponent(req.headers.get('x-player-name') || '');
    if (url.pathname === '/wb/rank') {      // 排行榜用（只有帳號服務會呼叫）：每週、總累計、上週前三。週依王出生的時間算
      const wk = +url.searchParams.get('w') || 7 * 86400e3, ep = +url.searchParams.get('e') || 0, cur = Math.floor((now - ep) / wk), t0 = ep + cur * wk;
      const q = (where, n, ...a) => this.sql(`SELECT d.id, MAX(d.name) AS name, SUM(d.dmg) AS v FROM wb_dmg d JOIN wb_boss b ON b.gen = d.gen ${where} GROUP BY d.id ORDER BY v DESC LIMIT ${n}`, ...a).map((r) => [r.id, r.name || '玩家', '', Math.round(r.v)]);
      return Response.json({ week: q('WHERE b.born >= ?', 50, t0), all: q('', 50), last: q('WHERE b.born >= ? AND b.born < ?', 3, t0 - wk, t0) });
    }
    if (url.pathname === '/wb') {      // 狀態：開放時段、王、前五名、我的傷害
      const me = id && this.dmg.get(id);
      return Response.json({ now, open: w.open, start: w.start, end: w.end, next: w.next, boss: this.pub(b), top: this.top(), n: this.ctx.getWebSockets().length, mine: me ? Math.round(me.dmg) : 0, rewards: id ? this.sql('SELECT COUNT(*) AS n FROM wb_dmg d JOIN wb_boss b ON b.gen = d.gen WHERE d.id = ? AND d.claimed = 0 AND b.killed IS NOT NULL', id)[0].n : 0 });
    }
    if (url.pathname === '/wb/claim') {      // 領獎：打倒的王裡我有出手、還沒領的，回傳名次並標記已領
      const rows = this.sql('SELECT d.gen, d.dmg FROM wb_dmg d JOIN wb_boss b ON b.gen = d.gen WHERE d.id = ? AND d.claimed = 0 AND b.killed IS NOT NULL', id);
      const out = rows.map((r) => ({ gen: r.gen, dmg: Math.round(r.dmg), rank: this.sql('SELECT COUNT(*) AS n FROM wb_dmg WHERE gen = ? AND dmg > ?', r.gen, r.dmg)[0].n + 1, n: this.sql('SELECT COUNT(*) AS n FROM wb_dmg WHERE gen = ?', r.gen)[0].n }));
      if (rows.length) this.sql('UPDATE wb_dmg SET claimed = 1 WHERE id = ? AND claimed = 0 AND gen IN (SELECT gen FROM wb_boss WHERE killed IS NOT NULL)', id);
      return Response.json({ rewards: out });
    }
    // WebSocket 進場
    if (req.headers.get('upgrade') !== 'websocket') return Response.json({ error: 'not_found' }, { status: 404 });
    if (!w.open) return Response.json({ error: 'closed', next: w.next }, { status: 403 });
    if (b.killed) return Response.json({ error: 'killed' }, { status: 403 });
    for (const old of this.ctx.getWebSockets()) if (this.info(old).id === id) { try { old.close(4001, 'replaced'); } catch (e) { /* 同帳號重複連線：踢掉舊的 */ } }
    const cnt = new Map(); for (const ws of this.ctx.getWebSockets()) { const s = this.info(ws).sh; cnt.set(s, (cnt.get(s) || 0) + 1); }
    let sh = 0; while ((cnt.get(sh) || 0) >= SHARD) sh++;
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    const look = (url.searchParams.get('look') || '').replace(/[^a-z0-9_|]/gi, '').slice(0, 40);
    const me = { id, name, sh, look, x: 0, y: 0, vx: 0, vy: 0, f: 0, st: 0, u: 0, t: now, mt: 0, cn: 4, ct: now, nw: 1 };
    pair[1].serializeAttachment(me);
    pair[1].send(JSON.stringify({ t: 'hi', you: id, now, end: w.end, start: w.start, sh, boss: this.pub(b), top: this.top(), mine: Math.round((this.dmg.get(id) || {}).dmg || 0),
      peers: this.peers(sh).filter((x) => x !== pair[1]).map((x) => { const p = this.info(x); return [p.id, p.name, p.look, Math.round(p.x), Math.round(p.y), p.vx, p.vy, p.f, p.st]; }) }));
    this.tick0();
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  tick0() { if (!this.tk) { this.tk = setInterval(() => this.tick(), 1000); this.last = Date.now(); } }
  // 每秒：每個分流一則廣播（有變動的人、進出場、王的血量）；時間到就收場
  tick() {
    const now = Date.now(), w = this.win(now), all = this.ctx.getWebSockets(), b = this.boss(now);
    if (!all.length) { clearInterval(this.tk); this.tk = null; this.flush(true); return; }
    if (w.open && !b.killed) b.open_ms += now - (this.last || now);
    this.last = now;
    if (!w.open) { this.flush(true); for (const ws of all) { try { ws.send(JSON.stringify({ t: 'end', why: 'time' })); ws.close(4000, 'time'); } catch (e) { /* 已斷線 */ } } return; }
    const showTop = now - this.lastTop > 5000; if (showTop) this.lastTop = now;
    const by = new Map();
    for (const ws of all) { const p = this.info(ws); if (!by.has(p.sh)) by.set(p.sh, []); by.get(p.sh).push([ws, p]); }
    for (const [, list] of by) {
      const ps = [];
      for (const [ws, p] of list) if (p.dirty || p.nw) { ps.push([p.id, Math.round(p.x), Math.round(p.y), p.vx, p.vy, p.f, p.st, p.u, Math.round(p.dm || 0), p.nw ? p.name : 0, p.nw ? p.look : 0]); p.dirty = 0; p.nw = 0; p.dm = 0; ws.serializeAttachment(p); }
      const m = JSON.stringify({ t: 'tk', hp: Math.max(0, Math.round(b.hp)), wk: Math.round(this.weak(b) * 100) / 100, n: all.length, p: ps, top: showTop ? this.top() : undefined });
      for (const [ws] of list) { try { ws.send(m); } catch (e) { /* 已斷線 */ } }
    }
    this.flush(false);
  }
  flush(force) {
    const now = Date.now();
    if (!force && now < this.flushAt) return;
    this.flushAt = now + 15000;
    const b = this.b; if (!b) return;
    this.sql('UPDATE wb_boss SET hp = ?, open_ms = ?, killed = ? WHERE gen = ?', b.hp, b.open_ms, b.killed || null, b.gen);
    for (const id of this.dirty) { const d = this.dmg.get(id); if (d) this.sql('INSERT INTO wb_dmg (gen, id, name, dmg) VALUES (?, ?, ?, ?) ON CONFLICT (gen, id) DO UPDATE SET dmg = excluded.dmg, name = excluded.name', b.gen, id, d.name, d.dmg); }
    this.dirty.clear();
  }
  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 300) return;
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    const me = this.info(ws), now = Date.now();
    this.tick0();
    if (m.t === 's') {      // 狀態回報 { x, y, vx, vy, f, st, u, dm }
      if (now - me.mt < SEND_GAP) return;
      const gap = Math.min(3000, now - (me.mt || now - 2000)); me.mt = now;
      me.x = Math.max(0, Math.min(6000, +m.x || 0)); me.y = Math.max(0, Math.min(6000, +m.y || 0));
      me.vx = Math.max(-600, Math.min(600, Math.round(+m.vx || 0))); me.vy = Math.max(-600, Math.min(600, Math.round(+m.vy || 0)));
      me.f = (m.f | 0) & 255; me.st = (m.st | 0) & 0xffff; me.u = (m.u | 0) & 255; me.dirty = 1;
      const b = this.boss(now);
      let dm = Math.max(0, +m.dm || 0);
      if (dm > 0 && !b.killed) {
        dm = Math.min(dm, DPS_CAP * gap / 1000) * this.weak(b);
        b.hp -= dm; me.dm = (me.dm || 0) + dm;
        const d = this.dmg.get(me.id) || { name: me.name, dmg: 0 }; d.dmg += dm; d.name = me.name; this.dmg.set(me.id, d); this.dirty.add(me.id);
        if (b.hp <= 0) this.kill(b, now);
      }
      ws.serializeAttachment(me);
    } else if (m.t === 'emo') {      // 表情：0～5 號，可連發 4 個，每 1.5 秒補 1 個
      const e = m.e | 0; if (e < 0 || e > 5) return;
      const cn = Math.min(4, me.cn + (now - me.ct) / 1500); if (cn < 1) return;
      me.cn = cn - 1; me.ct = now; ws.serializeAttachment(me);
      const s = JSON.stringify({ t: 'emo', id: me.id, e });
      for (const x of this.peers(me.sh)) if (x !== ws) { try { x.send(s); } catch (err) { /* 已斷線 */ } }
    }
  }
  kill(b, now) {
    b.hp = 0; b.killed = now; this.flush(true);
    const top = this.top(), s = JSON.stringify({ t: 'kill', gen: b.gen, top });
    for (const ws of this.ctx.getWebSockets()) { try { ws.send(s); } catch (e) { /* 已斷線 */ } }
    this.news(`世界王「${WB_NAME}」被打倒了！傷害第一：${top[0] ? top[0][0] : '—'}。有出手的人到戰場入口領獎`, 'wboss');
  }
  async news(text, kind) { try { await this.env.LOBBY.get(this.env.LOBBY.idFromName('main')).fetch(new Request('https://lobby/news', { method: 'POST', body: JSON.stringify({ text, kind }) })); } catch (e) { /* 大廳沒開也沒關係 */ } }
  async webSocketClose(ws) { this.left(ws); }
  async webSocketError(ws) { this.left(ws); }
  left(ws) {
    const me = this.info(ws), s = JSON.stringify({ t: 'bye', id: me.id });
    for (const x of this.peers(me.sh)) if (x !== ws) { try { x.send(s); } catch (e) { /* 已斷線 */ } }
  }
}
