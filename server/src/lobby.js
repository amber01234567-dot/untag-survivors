// 大廳房間：一個房間一個 Durable Object，最多 100 人（超過的之後由分流處理）。
// 省用量的做法：
//   1. 用 WebSocket 休眠（沒人講話時物件不佔運算時間）
//   2. 位置只在「改變方向 / 停下」時回報，其餘由各自畫面推算
//   3. 聊天有頻率限制
import { DurableObject } from 'cloudflare:workers';
const MAX = 100;
const CODE = /^[A-Z0-9]{4,6}$/;      // 組隊房號
export class Lobby extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));      // 心跳由平台直接回，不喚醒物件、不計入運算
  }
  peers() { return this.ctx.getWebSockets(); }
  info(ws) { return ws.deserializeAttachment() || {}; }
  cast(msg, except) { const s = JSON.stringify(msg); for (const ws of this.peers()) if (ws !== except) { try { ws.send(s); } catch (e) { /* 已斷線 */ } } }
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/news' && req.method === 'POST') { const m = await req.json(); this.cast({ t: 'news', text: String(m.text || '').slice(0, 120), kind: String(m.kind || '') }); return new Response('ok'); }      // 全服消息（只有伺服器內部會呼叫）
    if (url.pathname === '/who' && req.method === 'POST') { const want = new Set((await req.json()).ids || []); return new Response(JSON.stringify({ ids: this.peers().map((w) => this.info(w).id).filter((id) => want.has(id)) }), { headers: { 'content-type': 'application/json' } }); }      // 好友頁問「哪些人在大廳」（只有伺服器內部會呼叫）
    if (url.pathname === '/lobby-stats') return new Response(JSON.stringify({ n: this.peers().length, stats: (await this.ctx.storage.get('stats')) || {} }), { headers: { 'content-type': 'application/json' } });
    if (this.peers().length >= MAX) return new Response(JSON.stringify({ error: 'room_full' }), { status: 503, headers: { 'content-type': 'application/json' } });
    const id = req.headers.get('x-player-id'), name = decodeURIComponent(req.headers.get('x-player-name') || ''), g = decodeURIComponent(req.headers.get('x-player-guild') || '').slice(0, 24);
    for (const old of this.peers()) if (this.info(old).id === id) { try { old.close(4001, 'replaced'); } catch (e) { /* 同帳號重複連線：踢掉舊的 */ } }
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    const me = { id, name, g, x: 2300 + Math.floor(Math.random() * 200), y: 1790 + Math.floor(Math.random() * 80), dx: 0, dy: 0, look: (url.searchParams.get('look') || '').replace(/[^a-z0-9_|]/gi, '').slice(0, 40), t: Date.now(), cn: 4, ct: Date.now() };
    pair[1].serializeAttachment(me);
    pair[1].send(JSON.stringify({ t: 'hello', you: id, now: Date.now(), peers: this.peers().filter((w) => w !== pair[1]).map((w) => { const p = this.info(w); return { id: p.id, name: p.name, g: p.g || '', x: p.x, y: p.y, dx: p.dx, dy: p.dy, look: p.look, t: p.t }; }),
      recs: this.peers().map((w) => this.info(w)).filter((p) => p.rec).map((p) => ({ id: p.id, name: p.name, rec: p.rec })) }));      // 組隊告示板：招募資料存在隊長自己的連線上，隊長離開大廳就自動消失
    this.cast({ t: 'join', p: { id, name, g, x: me.x, y: me.y, dx: 0, dy: 0, look: me.look, t: me.t } }, pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 400) return;
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    const me = this.info(ws), now = Date.now();
    if (m.t === 'mv') {            // { t:'mv', x, y, dx, dy }：改變移動方向時送一次
      if (now - (me.mt || 0) < 400) return;      // 防洪：太密集的直接丟掉
      me.mt = now;
      me.x = Math.max(-2000, Math.min(8000, +m.x || 0)); me.y = Math.max(-2000, Math.min(6000, +m.y || 0));
      me.dx = Math.max(-1, Math.min(1, +m.dx || 0)); me.dy = Math.max(-1, Math.min(1, +m.dy || 0)); me.t = now;
      ws.serializeAttachment(me);
      this.cast({ t: 'mv', id: me.id, x: me.x, y: me.y, dx: me.dx, dy: me.dy, at: now }, ws);
    } else if (m.t === 'say') {    // 聊天：可連發 4 則，每 1.5 秒補 1 則
      const cn = Math.min(4, me.cn + (now - me.ct) / 1500);
      if (cn < 1) return;
      me.cn = cn - 1; me.ct = now; ws.serializeAttachment(me);
      const text = String(m.text || '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 60);
      if (text) this.cast({ t: 'say', id: me.id, text });
    } else if (m.t === 'emo') {   // 表情：0～5 號，跟聊天共用頻率限制
      const e = m.e | 0; if (e < 0 || e > 5) return;
      const cn = Math.min(4, me.cn + (now - me.ct) / 1500); if (cn < 1) return;
      me.cn = cn - 1; me.ct = now; ws.serializeAttachment(me);
      this.cast({ t: 'emo', id: me.id, e }, ws);
    } else if (m.t === 'pinv') {  // 組隊邀請（第 14 項）：只轉給被邀請的那個人；跟聊天共用頻率限制
      const code = String(m.code || ''); if (!CODE.test(code) || !m.to || m.to === me.id) return;
      const cn = Math.min(4, me.cn + (now - me.ct) / 1500); if (cn < 1) return;
      me.cn = cn - 1; me.ct = now; ws.serializeAttachment(me);
      const to = this.peers().find((w) => this.info(w).id === m.to);
      if (to) { try { to.send(JSON.stringify({ t: 'pinv', from: me.id, name: me.name, code, n: Math.max(1, Math.min(4, m.n | 0)) })); } catch (e) { /* 已斷線 */ } }
    } else if (m.t === 'prec') {  // 組隊告示板招募：{ code, reg, text, n } 或 { off:1 }。最快每 3 秒一次
      if (now - (me.rt || 0) < 3000) return;
      const code = String(m.code || '');
      if (!m.off && !CODE.test(code)) return;
      me.rt = now;
      me.rec = m.off ? null : { code, reg: Math.max(0, Math.min(10, m.reg | 0)), text: String(m.text || '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g, '').trim().slice(0, 30), n: Math.max(1, Math.min(4, m.n | 0)), at: now };
      ws.serializeAttachment(me);
      this.cast({ t: 'prec', id: me.id, name: me.name, rec: me.rec });
    }
  }
  async webSocketClose(ws) { const me = this.info(ws); this.cast({ t: 'leave', id: me.id }, ws); }
  async webSocketError(ws) { const me = this.info(ws); this.cast({ t: 'leave', id: me.id }, ws); }
}
