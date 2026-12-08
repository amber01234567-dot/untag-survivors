// Google 登入（上線準備）：驗證前端拿到的 Google ID token（RS256，用 Google 公開的金鑰），只取帳號編號 sub。
// 只存 sub 的雜湊，不存 Email、姓名、大頭貼。
// 測試環境（wrangler.toml 的 AUTH_TEST="1"）另外接受 "test:名字" 的假憑證，方便自動化測試；正式環境不可設這個變數。
let JWKS = null, JWKS_AT = 0;
const b64u = (s) => { s = s.replace(/-/g, '+').replace(/_/g, '/'); s += '='.repeat((4 - (s.length % 4)) % 4); return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); };
const dec = (s) => JSON.parse(new TextDecoder().decode(b64u(s)));
async function keys(force) {
  if (!force && JWKS && Date.now() - JWKS_AT < 3600e3) return JWKS;
  const r = await fetch('https://www.googleapis.com/oauth2/v3/certs');
  if (!r.ok) throw new Error('certs ' + r.status);
  JWKS = (await r.json()).keys || []; JWKS_AT = Date.now(); return JWKS;
}
export async function googleSub(cred, env) {
  cred = String(cred || '');
  if (env.AUTH_TEST === '1' && /^test:[\w-]{1,40}$/.test(cred)) return 'test-' + cred.slice(5);
  const cid = env.GOOGLE_CLIENT_ID; if (!cid || cred.length > 4096) return null;
  const [h, p, sg] = cred.split('.'); if (!h || !p || !sg) return null;
  let head, pay; try { head = dec(h); pay = dec(p); } catch (e) { return null; }
  if (head.alg !== 'RS256' || !head.kid) return null;
  let k = (await keys()).find((x) => x.kid === head.kid);
  if (!k) k = (await keys(true)).find((x) => x.kid === head.kid);      // Google 換金鑰了：重抓一次
  if (!k) return null;
  const key = await crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(sg), new TextEncoder().encode(h + '.' + p));
  if (!ok) return null;
  const now = Date.now() / 1000;
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(pay.iss) || pay.aud !== cid || !(pay.exp > now - 60) || !pay.sub) return null;
  return String(pay.sub);
}
// 存檔摘要（比較兩份存檔用）
export function saveSummary(row, name) {
  let d = {}; try { d = row ? JSON.parse(row.data) : {}; } catch (e) { d = {}; }
  const chars = d.chars || {}, lv = Object.values(chars).reduce((m, c) => Math.max(m, ((c && c.rank) || 0) + 1), 1);
  return { name: d.name || name || '玩家', coins: Math.round(d.coins || 0), cleared: Object.keys(d.cleared || {}).length, lv, chars: Object.keys(chars).length, gear: (d.bag || []).length, runs: (d.stats && d.stats.runs) || 0, updated: row ? row.updated : 0 };
}
