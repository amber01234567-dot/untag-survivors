// 第 13 項：大廳的公會會館。沒有公會：建立公會＋瀏覽／搜尋／申請；有公會：大廳（公告、每週目標、留言板）、成員（職位、審核）、設定（退出）。
import { save } from '../core/save.js';
import { MAT } from '../data/supply.js';
import { CHARS } from '../data/characters.js';
import { gInfo, G_ERR, ROLE, EMB, embHtml } from '../net/guild.js';
import { cloud } from '../net/cloud.js';
import { supIcon } from './supplyui.js';
import { statusTxt, progTxt } from './friendsui.js';
import { sfx } from '../core/audio.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtDate = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const fmtLeft = (ms) => { const m = Math.max(1, Math.ceil(ms / 60e3)); return m >= 1440 ? `${Math.floor(m / 1440)} 天 ${Math.floor(m % 1440 / 60)} 小時` : m >= 60 ? `${Math.floor(m / 60)} 小時 ${m % 60} 分` : `${m} 分鐘`; };
const face = (look, s = 36) => { const [c, set] = String(look || '').split('|'); return CHARS[c] ? `<i data-p="${c}" data-s="${s}" data-set="${esc(set || '')}"></i>` : `<span class="rface" style="width:${s}px;height:${s}px">?</span>`; };
const top = (extra = '') => `<div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">⛨ 公會會館</div><div class="spacer"></div>${extra}<div class="pill">🪙 ${save.data.coins.toLocaleString()}</div></div>`;
const gname = (g, size = 34) => `${embHtml(g.emb, g.col, size)}<b class="gname"><em style="color:${g.col}">[${esc(g.tag)}]</em> ${esc(g.name)}</b>`;

export function guildScreen(scr) {
  const S = gInfo.st;
  if (!S) return `<div class="page">${top()}<div class="panel" style="margin:20px;padding:20px">${cloud.on ? '正在讀取公會資料…' : '離線中，連上伺服器才能使用公會功能'}</div></div>`;
  const msg = scr.gMsg ? `<div class="fres">${esc(scr.gMsg)}</div>` : '';
  return S.guild ? inGuild(scr, S, msg) : noGuild(scr, S, msg);
}

function noGuild(scr, S, msg) {
  const f = scr.gForm || (scr.gForm = { emb: 0, col: S.cols[0], open: true });
  const cd = S.cd && S.cd > Date.now() ? `<div class="gcd">離開公會後要等 ${fmtLeft(S.cd - Date.now())}才能加入或建立新的公會</div>` : '';
  const embs = EMB.map((e, i) => `<button class="gpick ${f.emb === i ? 'on' : ''}" data-a="gfemb" data-v="${i}" style="--c:${f.col}">${e}</button>`).join('');
  const cols = S.cols.map((c) => `<button class="gcol ${f.col === c ? 'on' : ''}" data-a="gfcol" data-v="${c}" style="background:${c}"></button>`).join('');
  const left = `<div class="fleft gleft"><div class="ssub">建立公會</div>
    <div class="gprev">${embHtml(f.emb, f.col, 56)}</div>
    <input class="field" id="gname" maxlength="8" placeholder="公會名稱（8 字內）" value="${esc(f.name || '')}">
    <input class="field" id="gtag" maxlength="3" placeholder="縮寫（1～3 字，顯示在大廳名牌旁）" value="${esc(f.tag || '')}">
    <div class="gpicks">${embs}</div><div class="gcols">${cols}</div>
    <label class="gchk"><input type="checkbox" id="gopen" ${f.open ? 'checked' : ''}> 公開（任何人都能直接加入；不勾＝要會長或幹部同意）</label>
    <input class="field" id="gintro" maxlength="40" placeholder="一句話介紹（可不填）" value="${esc(f.intro || '')}">
    <button class="btn primary wide" data-a="gcreate" ${save.data.coins >= S.cost && !cd ? '' : 'disabled'}>建立公會（🪙 ${S.cost.toLocaleString()}）</button>
    <div class="dim small">公會最多 ${S.max} 人。成員通關、捐補給、打世界王會累積公會點數，達到每週目標時全體成員都能領獎。</div></div>`;
  const applied = new Set(S.apps.map((a) => a.id));
  const list = (scr.gList || S.list);
  const rows = list.length ? list.map((g) => {
    const ap = applied.has(g.id), full = g.n >= g.max;
    const btn = ap ? `<button class="btn small ghost" data-a="gcancel" data-v="${g.id}">取消申請</button>` : `<button class="btn small ${full || cd ? '' : 'primary'}" data-a="gjoin" data-v="${g.id}" ${full || cd ? 'disabled' : ''}>${full ? '已滿' : g.open ? '加入' : '申請加入'}</button>`;
    return `<div class="frow">${gname(g)}<div class="fri"><div class="dim">${g.n}/${g.max} 人・${g.open ? '公開' : '審核制'}・本週 ${g.wpts} 點${g.intro ? `・${esc(g.intro)}` : ''}</div></div><div class="frb">${btn}</div></div>`;
  }).join('') : '<div class="dim" style="padding:16px">還沒有公會。成為第一個建立公會的人吧！</div>';
  const apps = S.apps.length ? `<div class="ssub">我送出的申請</div>${S.apps.map((g) => `<div class="frow">${gname(g, 28)}<div class="fri dim">${fmtDate(g.at)} 送出，等待審核</div><div class="frb"><button class="btn small ghost" data-a="gcancel" data-v="${g.id}">取消</button></div></div>`).join('')}` : '';
  const mid = `${cd}<div class="fwrite" style="max-width:460px"><input class="field" id="gq" maxlength="8" placeholder="搜尋公會名稱或縮寫" value="${esc(scr.gQ || '')}"><button class="btn small" data-a="gsearch">搜尋</button></div>${apps}<div class="ssub">${scr.gList ? '搜尋結果' : '公會列表（本週活躍的排前面）'}</div>${rows}`;
  return `<div class="page supp postp guildp">${top()}<div class="sbox">${left}<div class="scol">${msg}<div class="smid scroll">${mid}</div></div></div></div>`;
}

function inGuild(scr, S, msg) {
  const g = S.guild, me = S.me, tab = scr.gTab || 'home', W = S.week;
  const tabs = `<div class="stabs">${[['home', '⛨ 公會'], ['mem', `☺ 成員（${g.n}/${g.max}）`], ['set', '⚙ 設定']].map(([k, t]) => `<button class="btn small ${tab === k ? 'primary' : 'ghost'}" data-a="gtab" data-v="${k}">${t}${k === 'mem' && S.apps.length ? `<em class="fbadge">${S.apps.length}</em>` : ''}</button>`).join('')}</div>`;
  // 左：公會資訊＋每週目標
  const maxT = W.tiers[W.tiers.length - 1], pct = Math.min(100, g.wpts / maxT * 100);
  const marks = W.tiers.map((t, i) => `<i class="gmark ${g.wpts >= t ? 'on' : ''}" style="left:${t / maxT * 100}%"><b>${i + 1}</b></i>`).join('');
  const canClaim = W.tiers.some((t, i) => g.wpts >= t && !W.claimed.includes(i));
  const rewards = W.tiers.map((t, i) => `<div class="grw ${g.wpts >= t ? 'on' : ''} ${W.claimed.includes(i) ? 'got' : ''}"><b>第 ${i + 1} 段・${t} 點</b><span>🪙 ${W.reward[i].coins}・材料 ×${W.reward[i].mats}</span><em>${W.claimed.includes(i) ? '✓ 已領' : g.wpts >= t ? '可以領' : ''}</em></div>`).join('');
  const got = scr.gGot ? `<div class="sgot">🪙 +${scr.gGot.coins}　${Object.entries(scr.gGot.mats).map(([k, n]) => `${supIcon(k, 'xs')}${esc(MAT[k] ? MAT[k].name : k)} ×${n}`).join('　')}</div>` : '';
  const left = `<div class="fleft gleft"><div class="ghead">${embHtml(g.emb, g.col, 64)}<div><b class="gname"><em style="color:${g.col}">[${esc(g.tag)}]</em> ${esc(g.name)}</b><div class="dim">${g.n}/${g.max} 人・${g.open ? '公開' : '審核制'}・我是${ROLE[me.role]}</div>${g.intro ? `<div class="small">${esc(g.intro)}</div>` : ''}</div></div>
    <div class="ssub">本週目標（全服第 ${W.rank} 名・剩 ${fmtLeft(W.end - Date.now())}）</div>
    <div class="gbar"><div style="width:${pct}%"></div>${marks}<span>${g.wpts} 點</span></div>
    ${rewards}<button class="btn wide ${canClaim ? 'primary' : ''}" data-a="gclaim" ${canClaim ? '' : 'disabled'}>🎁 領取本週獎勵</button>${got}
    <div class="dim small">通關 +1（難度越高越多、區域首領 +2）・捐 1 個補給 +1・領世界王獎勵 +5。每週一重新計算。</div></div>`;
  let mid;
  if (tab === 'home') {
    const edit = me.role >= 1 ? (scr.gEditN ? `<div class="fwrite"><input class="field" id="gnotice" maxlength="80" value="${esc(g.notice)}" placeholder="公告（80 字內）"><button class="btn small primary" data-a="gnotice">儲存</button><button class="btn small ghost" data-a="gnedit">取消</button></div>` : `<button class="btn small ghost" data-a="gnedit">✎ 改公告</button>`) : '';
    const board = S.board.length ? S.board.map((b) => `<div class="gpost"><b>${esc(b.name)}</b><span class="dim">　${fmtDate(b.at)}</span>${b.from === me.id || me.role >= 1 ? `<button class="gx" data-a="gpdel" data-v="${b.mid}" title="刪除">✕</button>` : ''}<div>${esc(b.msg)}</div></div>`).join('') : '<div class="dim" style="padding:10px">還沒有留言，打個招呼吧</div>';
    mid = `<div class="gnotice"><b>📢 公告</b>${g.notice ? `<div>${esc(g.notice)}</div>` : '<div class="dim">（還沒有公告）</div>'}${edit}</div>
      <div class="ssub">留言板</div><div class="fwrite"><input class="field" id="gmsg" maxlength="60" placeholder="說點什麼（60 字內）"><button class="btn small primary" data-a="gpost">留言</button></div>${board}`;
  } else if (tab === 'mem') {
    const apps = me.role >= 1 && S.apps.length ? `<div class="ssub">入會申請</div>${S.apps.map((a) => `<div class="frow">${face(a.look)}<div class="fri"><b>${esc(a.name)}</b><div class="dim">Lv ${a.lv || 1}・${progTxt(a.prog)}・${fmtDate(a.at)}</div></div><div class="frb"><button class="btn small primary" data-a="gacc" data-v="${a.id}">同意</button><button class="btn small ghost" data-a="grej" data-v="${a.id}">拒絕</button></div></div>`).join('')}` : '';
    const rows = S.members.map((m) => {
      const self = m.id === me.id, sel = scr.gSel === m.id;
      const acts = [];
      if (!self && me.role === 2) { acts.push(m.role === 1 ? `<button class="btn small ghost" data-a="grole" data-v="${m.id}|0">降為成員</button>` : `<button class="btn small ghost" data-a="grole" data-v="${m.id}|1">升為幹部</button>`); acts.push(`<button class="btn small ghost" data-a="glead" data-v="${m.id}">交接會長</button>`); }
      if (!self && me.role > m.role) acts.push(`<button class="btn small" data-a="gkick" data-v="${m.id}">踢出公會</button>`);
      return `<div class="frow${m.online ? ' on' : ''}" ${acts.length ? `data-a="gsel" data-v="${m.id}"` : ''}>${face(m.look)}<div class="fri"><b>${esc(m.name)}</b><span class="grole r${m.role}">${ROLE[m.role]}</span>${self ? '<span class="dim">（我）</span>' : ''}<div>${statusTxt(m)}<span class="dim">　Lv ${m.lv}・${progTxt(m.prog)}</span></div></div>
        <div class="frb"><span class="gpts">本週 <b>${m.wpts}</b> 點</span></div>${sel && acts.length ? `<div class="fwrite">${acts.join('')}</div>` : ''}</div>`;
    }).join('');
    mid = `${apps}<div class="ssub">成員（點成員可以管理）</div>${rows}`;
  } else {
    const L = me.role === 2;
    const f = scr.gSet || (scr.gSet = { emb: g.emb, col: g.col });
    const leader = L ? `<div class="ssub">公會設定（會長）</div>
      <label class="gchk"><input type="checkbox" id="gsopen" ${g.open ? 'checked' : ''}> 公開（任何人都能直接加入）</label>
      <input class="field" id="gsintro" maxlength="40" value="${esc(g.intro)}" placeholder="一句話介紹">
      <div class="gpicks">${EMB.map((e, i) => `<button class="gpick ${f.emb === i ? 'on' : ''}" data-a="gsemb" data-v="${i}" style="--c:${f.col}">${e}</button>`).join('')}</div>
      <div class="gcols">${S.cols.map((c) => `<button class="gcol ${f.col === c ? 'on' : ''}" data-a="gscol" data-v="${c}" style="background:${c}"></button>`).join('')}</div>
      <button class="btn primary" data-a="gsave">儲存設定</button>` : '';
    const leave = scr.gLeave ? `<div class="fwrite"><span>${L && g.n > 1 ? '你是會長，離開後會長會交給最資深的幹部或成員。' : g.n === 1 ? '你是最後一個人，離開後公會會解散。' : ''}離開後 24 小時內不能加入新的公會。確定嗎？</span><button class="btn small" data-a="gleaveok">確定離開</button><button class="btn small ghost" data-a="gleave">取消</button></div>`
      : '<button class="btn" data-a="gleave">離開公會</button>';
    mid = `${leader}<div class="ssub">離開公會</div>${leave}<div class="dim small" style="margin-top:8px">建立於 ${fmtDate(g.created)}。累計公會點數 ${g.total}。</div>`;
  }
  return `<div class="page supp postp guildp">${top()}<div class="sbox">${left}<div class="scol">${tabs}${msg}<div class="smid scroll">${mid}</div></div></div></div>`;
}

export async function guildAct(scr, a, v, app) {
  const done = (r, ok) => { scr.gMsg = r.error ? (G_ERR[r.error] || '發生錯誤：' + r.error) : ok || ''; if (scr.cur === 'guild') scr.refresh(); };
  const val = (id) => { const el = scr.el && scr.el.querySelector('#' + id); return el ? el.value : ''; };
  const chk = (id) => { const el = scr.el && scr.el.querySelector('#' + id); return !!(el && el.checked); };
  const keepForm = () => { const f = scr.gForm; if (f) { f.name = val('gname'); f.tag = val('gtag'); f.intro = val('gintro'); f.open = chk('gopen'); } };
  switch (a) {
    case 'gtab': scr.gTab = v; scr.gMsg = ''; scr.gSel = null; scr.gLeave = false; return true;
    case 'gfemb': keepForm(); scr.gForm.emb = +v; return true;
    case 'gfcol': keepForm(); scr.gForm.col = v; return true;
    case 'gcreate': { keepForm(); const f = scr.gForm; const r = await gInfo.create({ name: f.name, tag: f.tag, emb: f.emb, col: f.col, open: f.open, intro: f.intro }); if (r.ok) { sfx('chest'); scr.gForm = null; scr.gTab = 'home'; } done(r, r.ok ? '公會建立好了！' : ''); return false; }
    case 'gsearch': { const q = val('gq').trim(); scr.gQ = q; if (!q) { scr.gList = null; return true; } const r = await gInfo.get('list?q=' + encodeURIComponent(q)); scr.gList = r.ok ? r.list : []; done(r, ''); return false; }
    case 'gjoin': { const r = await gInfo.act('join', { id: +v }); if (r.ok) sfx('chest'); done(r, r.joined ? '加入公會了！' : r.applied ? '申請送出了，等會長或幹部同意' : ''); return false; }
    case 'gcancel': { const r = await gInfo.act('cancel', { id: +v }); done(r, ''); return false; }
    case 'gclaim': { const r = await gInfo.claim(); if (r.ok) { scr.gGot = r; sfx('chest'); } done(r, r.ok ? '領到本週獎勵了！' : ''); return false; }
    case 'gnedit': scr.gEditN = !scr.gEditN; return true;
    case 'gnotice': { const r = await gInfo.act('edit', { notice: val('gnotice') }); if (r.ok) scr.gEditN = false; done(r, r.ok ? '公告更新了' : ''); return false; }
    case 'gpost': { const r = await gInfo.act('post', { msg: val('gmsg') }); done(r, ''); return false; }
    case 'gpdel': { const r = await gInfo.act('postdel', { mid: +v }); done(r, ''); return false; }
    case 'gsel': scr.gSel = scr.gSel === v ? null : v; return true;
    case 'gacc': { const r = await gInfo.act('accept', { id: v }); done(r, r.ok ? '新成員加入了' : ''); return false; }
    case 'grej': { const r = await gInfo.act('reject', { id: v }); done(r, ''); return false; }
    case 'grole': { const [id, role] = v.split('|'); const r = await gInfo.act('role', { id, role: +role }); done(r, ''); return false; }
    case 'glead': { const r = await gInfo.act('lead', { id: v }); scr.gSel = null; done(r, r.ok ? '會長交接完成' : ''); return false; }
    case 'gkick': { const r = await gInfo.act('kick', { id: v }); scr.gSel = null; done(r, r.ok ? '已踢出公會' : ''); return false; }
    case 'gsemb': scr.gSet.emb = +v; return true;
    case 'gscol': scr.gSet.col = v; return true;
    case 'gsave': { const r = await gInfo.act('edit', { open: chk('gsopen'), intro: val('gsintro'), emb: scr.gSet.emb, col: scr.gSet.col }); done(r, r.ok ? '設定儲存了' : ''); return false; }
    case 'gleave': scr.gLeave = !scr.gLeave; return true;
    case 'gleaveok': { const r = await gInfo.act('leave'); scr.gLeave = false; scr.gTab = 'home'; scr.gSet = null; done(r, r.ok ? (r.result === 'disbanded' ? '公會解散了' : '已經離開公會') : ''); return false; }
  }
  return false;
}
