// Google 登入（上線準備）：在「帳號・存檔」頁綁定 Google 帳號。訪客照舊可以直接玩；
// 綁定後換裝置或清掉瀏覽器資料，用 Google 登入就能拿回進度。只存 Google 帳號編號的雜湊。
import { cloud } from '../net/cloud.js';
import { save } from '../core/save.js';
import { GOOGLE_CLIENT_ID, IS_TEST } from '../core/config.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const day = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
const ERR = { bad_cred: 'Google 登入沒有成功，請再試一次', other_google: '這個帳號已經綁定另一個 Google 帳號', google_down: '暫時連不上 Google，請稍後再試', rate_limited: '嘗試太多次，請稍後再試', not_found: '找不到這份存檔（可能超過 30 天了）' };
export const googleReady = () => cloud.on && (!!GOOGLE_CLIENT_ID || IS_TEST);

// 這台裝置的存檔摘要（跟伺服器的 saveSummary 同樣的欄位）
function localSum() {
  const d = save.data, chars = d.chars || {};
  return { name: d.name, coins: Math.round(d.coins || 0), cleared: Object.keys(d.cleared || {}).length, lv: Object.values(chars).reduce((m, c) => Math.max(m, ((c && c.rank) || 0) + 1), 1), chars: Object.keys(chars).length, gear: (d.bag || []).length, runs: (d.stats && d.stats.runs) || 0 };
}
const fresh = () => { const s = localSum(); return !s.cleared && !s.runs; };
const sumHtml = (s) => `<b>${esc(s.name)}</b><div>金幣 ${s.coins}</div><div>通關 ${s.cleared} 關・最高 Lv ${s.lv}</div><div>角色 ${s.chars} 位・裝備 ${s.gear} 件・出擊 ${s.runs} 次</div>${s.updated ? `<div class="dim">最後存檔 ${new Date(s.updated).toLocaleString('zh-TW', { hour12: false })}</div>` : ''}`;

export function googleHtml(scr) {
  if (!googleReady()) return '';
  let body;
  if (cloud.google) {
    const old = scr.gOld;
    body = `<div class="bkinfo">✓ 已綁定 Google 帳號。換裝置或清掉瀏覽器資料後，在這裡用 Google 登入就能拿回進度（可以同時在 5 台裝置登入）。</div>
      <div class="bkrow"><button class="btn small ghost" data-a="gold">找回之前的存檔</button></div>
      ${old ? (old.length ? `<div class="gold">${old.map((o) => `<div class="goldrow"><div>${sumHtml(o)}<div class="dim">保留到 ${day(o.until)}</div></div><button class="btn small" data-a="grestore" data-v="${esc(o.id)}">換成這份</button></div>`).join('')}</div>` : '<div class="dim bknote">沒有可以找回的存檔（綁定時被換掉的存檔會保留 30 天）。</div>') : ''}`;
  } else {
    body = `<div class="bkinfo">綁定 Google 後，換裝置或清掉瀏覽器資料都能拿回進度。只會記下 Google 帳號的編號，不會存 Email、姓名或大頭貼。</div>
      <div class="bkrow"><div id="gbtn"></div>${IS_TEST ? '<button class="btn small testbtn" data-a="ggtest">測試：模擬 Google 登入</button>' : ''}</div>
      ${!GOOGLE_CLIENT_ID ? '<div class="dim bknote">（Google 用戶端編號還沒設定，目前只有測試按鈕）</div>' : ''}`;
  }
  const c = scr.gConf;
  const modal = c ? `<div class="gconf"><div class="gconfin"><h3>這個 Google 帳號已經有存檔</h3><div class="dim">要用哪一份進度？沒選的那份不會刪除，會保留 30 天，可以在這一頁「找回之前的存檔」。</div>
      <div class="gcols"><div class="gcol">${'<div class="gtag">這台裝置</div>' + sumHtml(localSum())}<button class="btn" data-a="gkeep" data-v="device">保留這台的進度</button></div>
      <div class="gcol">${'<div class="gtag">Google 帳號</div>' + sumHtml(c.other)}<button class="btn primary" data-a="gkeep" data-v="google">用 Google 帳號的進度</button></div></div>
      <button class="btn small ghost" data-a="gcancel">先不要</button></div></div>` : '';
  return `<div class="panel bkbox gbox"><h3>Google 帳號</h3>${body}${scr.gMsg ? `<div class="bkmsg ${scr.gMsg[0] === '✓' ? 'ok' : 'bad'}">${esc(scr.gMsg)}</div>` : ''}</div>${modal}`;
}

// 畫面顯示後：載入 Google 的登入按鈕
let gisP = null;
const loadGis = () => gisP || (gisP = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = () => res(window.google); s.onerror = () => { gisP = null; rej(new Error('gis')); }; document.head.appendChild(s); }));
export async function googleMount(scr) {
  const el = scr.el.querySelector('#gbtn'); if (!el || !GOOGLE_CLIENT_ID) return;
  try {
    const g = await loadGis(); if (!el.isConnected) return;
    g.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r) => onCred(scr, r.credential), ux_mode: 'popup', auto_select: false });
    g.accounts.id.renderButton(el, { theme: 'filled_black', size: 'large', text: 'continue_with', shape: 'pill', locale: 'zh-TW' });
  } catch (e) { el.innerHTML = '<span class="dim">Google 登入按鈕載入失敗，請重新整理再試</span>'; }
}
async function onCred(scr, cred, keep) {
  scr.gMsg = '連線中…'; scr.refresh();
  const r = await cloud.googleLink(cred, keep || (fresh() ? 'google' : undefined));      // 這台還沒有進度：直接用 Google 帳號的存檔
  if (r.j.conflict) { scr.gConf = { cred, other: r.j.other }; scr.gMsg = ''; }
  else if (r.j.switched) { scr.gConf = null; scr.gMsg = '✓ 已登入，換成 Google 帳號的進度了'; scr.sel = save.data.char; }
  else if (r.j.linked) { scr.gConf = null; scr.gMsg = '✓ 已綁定 Google 帳號'; }
  else scr.gMsg = '✗ ' + (ERR[r.j.error] || '發生錯誤，請稍後再試');
  scr.refresh();
}
export async function googleAct(scr, a, v, app) {
  if (a === 'ggtest') { const n = prompt('測試用：輸入一個名字當作 Google 帳號（同名字＝同一個 Google 帳號）', 'tester'); if (n) await onCred(scr, 'test:' + n.replace(/[^\w-]/g, '').slice(0, 40)); return; }
  if (a === 'gcancel') { scr.gConf = null; scr.gMsg = ''; scr.refresh(); return; }
  if (a === 'gkeep') { const c = scr.gConf; if (!c) return; if (v === 'google' && !confirm('這台裝置會換成 Google 帳號的進度（這台原本的進度保留 30 天，可以找回）。確定嗎？')) return; await onCred(scr, c.cred, v); return; }
  if (a === 'gold') { scr.gOld = await cloud.googleOld(); scr.refresh(); return; }
  if (a === 'grestore') {
    if (!confirm('換成這份存檔？目前的進度會改成保留 30 天，之後也能再換回來。')) return;
    const r = await cloud.googleRestore(v);
    scr.gMsg = r.j.switched ? '✓ 已換成那份存檔' : '✗ ' + (ERR[r.j.error] || '發生錯誤'); scr.gOld = null; scr.sel = save.data.char; scr.refresh();
    if (r.j.switched) app.toast('已換成之前的存檔');
  }
}
