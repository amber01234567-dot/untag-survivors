// 第 12 項：大廳的郵局＝好友中心。分頁：好友（送禮、寫信、刪除）、邀請（好友碼加人、收到／送出的邀請）、信箱。
// 左邊是我的好友碼與今天的禮物；大廳裡點玩家會跳出名片（cardHtml）。
import { save } from '../core/save.js';
import { MAT } from '../data/supply.js';
import { CHARS } from '../data/characters.js';
import { frInfo, FR_ERR } from '../net/friends.js';
import { cloud } from '../net/cloud.js';
import { supIcon } from './supplyui.js';
import { sfx } from '../core/audio.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CN = '一二三四五六七八九十';
const fmtDate = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const ago = (t) => { const m = Math.floor((Date.now() - t) / 60e3); return m < 60 ? `${Math.max(1, m)} 分鐘前` : m < 1440 ? `${Math.floor(m / 60)} 小時前` : `${Math.floor(m / 1440)} 天前`; };
export const progTxt = (v) => { const m = /^R(\d+)-(\d+)/.exec(v || ''); return m ? `區域${CN[+m[1] - 1]}・第 ${m[2]} 關` : '剛開始冒險'; };
export const statusTxt = (f) => f.lobby ? `<b class="fon">● 在大廳${f.ch ? '・頻道 ' + f.ch : ''}</b>` : f.online ? '<b class="fon">● 在線</b>' : f.seen ? `<span class="foff">○ ${ago(f.seen)}</span>` : '<span class="foff">○ 離線</span>';
const face = (look, s = 40) => { const [c, set] = String(look || '').split('|'); return CHARS[c] ? `<i data-p="${c}" data-s="${s}" data-set="${esc(set || '')}"></i>` : `<span class="rface" style="width:${s}px;height:${s}px">?</span>`; };
const titles = (f) => (f.title || []).map((t) => `<span class="rttl">♛ ${esc(t)}</span>`).join('');
const fmtCode = (c) => c ? c.slice(0, 4) + '-' + c.slice(4) : '';

// 名片（大廳點人、找好友碼都用這個）
export function cardHtml(c, opts = {}) {
  const [ch] = String(c.look || '').split('|');
  const at = opts.attr || 'data-a';      // 郵局用 data-a（交給畫面處理）；大廳的彈出名片用 data-fc（大廳自己處理）
  const btn = { none: `<button class="btn primary" ${at}="fcreq">＋ 加好友</button>`, out: '<button class="btn" disabled>已送出邀請</button>', in: `<button class="btn primary" ${at}="fcaccept">同意好友邀請</button>`, friend: '<button class="btn" disabled>✓ 已經是好友</button>', me: '<span class="dim">這是你自己</span>' }[c.rel] || '';
  return `<div class="fcard">${face(c.look, 96)}<div class="fci"><b>${esc(c.name)}</b>${titles(c)}<div>${statusTxt(c)}</div>
    <div class="dim">${CHARS[ch] ? `使用 ${esc(CHARS[ch].name)}・` : ''}最高 Lv ${c.lv}・${progTxt(c.prog)}</div>
    <div class="fcb">${btn}${opts.close ? `<button class="btn ghost" ${at}="fcclose">關閉</button>` : ''}</div>${opts.msg ? `<div class="fmsg">${esc(opts.msg)}</div>` : ''}</div></div>`;
}

export function postScreen(scr) {
  const S = frInfo.st, tab = scr.frTab || 'list';
  const top = `<div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">✉ 郵局・好友中心</div></div>`;
  if (!S) return `<div class="page">${top}<div class="panel" style="margin:20px;padding:20px">${cloud.on ? '正在讀取好友資料…' : '離線中，連上伺服器才能使用好友功能'}</div></div>`;
  const msg = scr.frMsg ? `<div class="fres">${esc(scr.frMsg)}</div>` : '';
  // 左：好友碼、禮物
  const got = scr.frGot ? `<div class="sgot">${Object.entries(scr.frGot).map(([k, n]) => `${supIcon(k, 'xs')}${esc(MAT[k] ? MAT[k].name : k)} ×${n}`).join('　')}</div>` : '';
  const giftLeft = S.friends.filter((f) => !f.gave).length;
  const left = `<div class="fleft">
    <div class="ssub">我的好友碼</div><div class="fcode"><b>${esc(fmtCode(S.code))}</b><button class="btn small" data-a="frcopy">複製</button></div>
    <div class="dim small">把好友碼告訴朋友，對方在「邀請」分頁輸入就能加你。</div>
    <div class="ssub">今天的禮物</div>
    <button class="btn wide ${S.gifts && S.recv < S.recvCap ? 'primary' : ''}" data-a="frclaim" ${S.gifts ? '' : 'disabled'}>🎁 收禮物${S.gifts ? `（${S.gifts} 份）` : ''}</button>${got}
    <button class="btn wide ${giftLeft ? '' : 'ghost'}" data-a="frgiftall" ${giftLeft ? '' : 'disabled'}>💝 一鍵送禮給所有好友${giftLeft ? `（${giftLeft}）` : ''}</button>
    <div class="dim small">每天可以送每位好友一份禮物（${S.giftN} 個補給材料，種類看你打到哪一區）。每天最多收 ${S.recvCap} 份（今天收了 ${S.recv}），沒收的會留 3 天。</div>
  </div>`;
  const n = (k) => ({ list: S.friends.length ? `（${S.friends.length}/${S.max}）` : '', req: S.reqIn.length ? `<em class="fbadge">${S.reqIn.length}</em>` : '', mail: S.unread ? `<em class="fbadge">${S.unread}</em>` : '' }[k]);
  const tabs = `<div class="stabs">${[['list', '☺ 好友'], ['req', '＋ 邀請'], ['mail', '✉ 信箱']].map(([k, t]) => `<button class="btn small ${tab === k ? 'primary' : 'ghost'}" data-a="frtab" data-v="${k}">${t}${n(k)}</button>`).join('')}</div>`;
  let mid;
  if (tab === 'list') {
    mid = S.friends.length ? S.friends.map((f) => {
      const [ch] = String(f.look || '').split('|'), to = scr.frTo === f.id, del = scr.frDel === f.id;
      return `<div class="frow${f.online ? ' on' : ''}">${face(f.look)}<div class="fri"><b>${esc(f.name)}</b>${titles(f)}<div>${statusTxt(f)}<span class="dim">　${CHARS[ch] ? esc(CHARS[ch].name) + '・' : ''}Lv ${f.lv}・${progTxt(f.prog)}</span></div></div>
        <div class="frb">${f.lobby && f.ch ? `<button class="btn small" data-a="frgo" data-v="${f.ch}" title="到這位好友所在的大廳頻道">➜ 過去找對方</button>` : ''}${f.gift ? '<span class="fgift" title="這位好友送你的禮物還沒收">🎁</span>' : ''}<button class="btn small ${f.gave ? 'ghost' : 'primary'}" data-a="frgift" data-v="${f.id}" ${f.gave ? 'disabled' : ''}>${f.gave ? '今天送過了' : '💝 送禮'}</button>
          <button class="btn small ghost" data-a="frto" data-v="${f.id}">✉ 寫信</button><button class="btn small ghost" data-a="frdel" data-v="${f.id}" title="刪除好友">✕</button></div>
        ${to ? `<div class="fwrite"><input class="field" id="frmsg" maxlength="40" placeholder="寫給 ${esc(f.name)}（40 字內）"><button class="btn primary small" data-a="frsend" data-v="${f.id}">寄出</button></div>` : ''}
        ${del ? `<div class="fwrite"><span>確定要刪除 ${esc(f.name)} 嗎？對方的好友名單也會一起移除。</span><button class="btn small" data-a="frdelok" data-v="${f.id}">刪除</button><button class="btn small ghost" data-a="frdel" data-v="">取消</button></div>` : ''}</div>`;
    }).join('') : '<div class="dim" style="padding:16px">還沒有好友。在大廳點別的玩家可以看名片、加好友，或到「邀請」分頁輸入好友碼。</div>';
  } else if (tab === 'req') {
    const find = scr.frFind ? (scr.frFind.card ? cardHtml(scr.frFind.card) : '') : '';
    const rin = S.reqIn.length ? S.reqIn.map((r) => `<div class="frow">${face(r.look)}<div class="fri"><b>${esc(r.name)}</b>${titles(r)}<div class="dim">Lv ${r.lv || 1}・${progTxt(r.prog)}・${fmtDate(r.at)}</div></div>
        <div class="frb"><button class="btn small primary" data-a="fracc" data-v="${r.id}">同意</button><button class="btn small ghost" data-a="frdec" data-v="${r.id}">拒絕</button></div></div>`).join('') : '<div class="dim small" style="padding:6px">沒有新的邀請</div>';
    const rout = S.reqOut.length ? S.reqOut.map((r) => `<div class="frow">${face(r.look)}<div class="fri"><b>${esc(r.name)}</b><div class="dim">等待對方回覆・${fmtDate(r.at)}</div></div><div class="frb"><button class="btn small ghost" data-a="frcan" data-v="${r.id}">收回</button></div></div>`).join('') : '<div class="dim small" style="padding:6px">沒有等待中的邀請</div>';
    mid = `<div class="ssub">用好友碼找人</div><div class="fwrite" style="max-width:420px"><input class="field" id="frcode" maxlength="9" placeholder="XXXX-XXXX" style="text-transform:uppercase"><button class="btn primary small" data-a="frfind">搜尋</button></div>${find}
      <div class="ssub">收到的邀請</div>${rin}<div class="ssub">送出的邀請</div>${rout}`;
  } else {
    const M = frInfo.mail;
    mid = !M ? '<div class="dim" style="padding:16px">正在讀取信箱…</div>' : M.length ? M.map((m) => {
      const to = scr.frTo === 'm' + m.mid, fr = frInfo.isFriend(m.from);
      return `<div class="frow mail${m.unread ? ' new' : ''}">${face(m.look)}<div class="fri"><b>${esc(m.name)}</b><span class="dim">　${fmtDate(m.at)}</span>${m.unread ? '<em class="fbadge">新</em>' : ''}<div class="fletter">${esc(m.msg)}</div></div>
        <div class="frb">${fr ? `<button class="btn small ghost" data-a="frto" data-v="m${m.mid}">回信</button>` : ''}<button class="btn small ghost" data-a="frmdel" data-v="${m.mid}" title="刪除">✕</button></div>
        ${to ? `<div class="fwrite"><input class="field" id="frmsg" maxlength="40" placeholder="回信給 ${esc(m.name)}（40 字內）"><button class="btn primary small" data-a="frsend" data-v="${m.from}">寄出</button></div>` : ''}</div>`;
    }).join('') : '<div class="dim" style="padding:16px">信箱是空的。好友寫給你的信會出現在這裡（離線時寄來的也收得到）。</div>';
    mid += '<div class="dim small" style="padding:8px 4px">信箱保留最近 50 封、30 天。內容含不適合的字詞或廣告不會送出。</div>';
  }
  return `<div class="page supp postp">${top}<div class="sbox">${left}<div class="scol">${tabs}${msg}<div class="smid scroll">${mid}</div></div></div></div>`;
}

export async function postAct(scr, a, v, app) {
  const done = (r, ok) => { scr.frMsg = r.error ? (FR_ERR[r.error] || '發生錯誤：' + r.error) : ok || ''; if (scr.cur === 'post') scr.refresh(); };
  const val = (id) => { const el = scr.el && scr.el.querySelector('#' + id); return el ? el.value : ''; };
  switch (a) {
    case 'frtab': scr.frTab = v; scr.frMsg = ''; scr.frTo = scr.frDel = null; if (v === 'mail') { frInfo.mail = null; frInfo.loadMail().then(() => scr.cur === 'post' && scr.refresh()); } return true;
    case 'frcopy': { const c = fmtCode(frInfo.st.code); try { await navigator.clipboard.writeText(c); app.toast('已複製好友碼 ' + c); } catch (e) { app.toast('好友碼：' + c); } return false; }
    case 'frclaim': { const r = await frInfo.claim(); if (r.ok) { scr.frGot = r.mats; sfx('chest'); } done(r, r.ok ? (r.n ? `收到 ${r.from.join('、')} 送的禮物！${r.left ? `還有 ${r.left} 份明天才能收` : ''}` : '沒有可以收的禮物') : ''); return false; }
    case 'frgiftall': { const r = await frInfo.act('gift', { all: true }); if (r.ok && r.sent) sfx('chest'); done(r, r.ok ? `送出了 ${r.sent} 份禮物` : ''); return false; }
    case 'frgift': { const r = await frInfo.act('gift', { id: v }); if (r.ok) sfx('chest'); done(r, r.ok ? '禮物送出了' : ''); return false; }
    case 'frto': scr.frTo = scr.frTo === v ? null : v; scr.frDel = null; scr.frMsg = ''; scr.refresh(); setTimeout(() => { const el = scr.el && scr.el.querySelector('#frmsg'); if (el) el.focus(); }, 0); return false;
    case 'frsend': { const r = await frInfo.post('mail', { id: v, msg: val('frmsg') }); if (r.ok) { scr.frTo = null; sfx('click'); } done(r, r.ok ? `信寄出了（今天還可以寄 ${r.left} 封）` : ''); return false; }
    case 'frdel': scr.frDel = v || null; scr.frTo = null; return true;
    case 'frdelok': { const r = await frInfo.act('remove', { id: v }); scr.frDel = null; done(r, r.ok ? '已刪除好友' : ''); return false; }
    case 'frfind': { const code = val('frcode'); scr.frFind = null; const r = await frInfo.post('find', { code }); if (r.ok) scr.frFind = r; done(r, ''); return false; }
    case 'fracc': { const r = await frInfo.act('accept', { id: v }); if (r.ok) sfx('chest'); done(r, r.ok ? '成為好友了！' : ''); return false; }
    case 'frdec': { const r = await frInfo.act('decline', { id: v }); done(r, ''); return false; }
    case 'frcan': { const r = await frInfo.act('cancel', { id: v }); done(r, ''); return false; }
    case 'frmdel': { const r = await frInfo.post('maildel', { mid: +v }); if (r.ok && frInfo.mail) frInfo.mail = frInfo.mail.filter((m) => m.mid !== +v); done(r, ''); return false; }
    case 'fcreq': case 'fcaccept': {      // 郵局裡找到的名片按鈕
      const c = scr.frFind && scr.frFind.card; if (!c) return false;
      const r = await frInfo.act(a === 'fcreq' ? 'req' : 'accept', { id: c.id }); if (r.ok) c.rel = r.rel;
      done(r, r.ok ? (r.rel === 'friend' ? '成為好友了！' : '邀請送出了，等對方同意') : ''); return false;
    }
  }
  return false;
}
