// LUHAI 伺服器（測試環境）。目前只有健康檢查，用來確認部署流程。
import { DurableObject } from 'cloudflare:workers';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...CORS } });

export class Hub extends DurableObject {
  async fetch() {
    const n = ((await this.ctx.storage.get('pings')) || 0) + 1;
    await this.ctx.storage.put('pings', n);
    return json({ ok: true, pings: n });
  }
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(req.url);
    if (url.pathname === '/health') return json({ ok: true, service: 'luhai-dev', time: Date.now() });
    if (url.pathname === '/ping') return env.HUB.get(env.HUB.idFromName('main')).fetch(req);
    return json({ error: 'not_found' }, 404);
  },
};
