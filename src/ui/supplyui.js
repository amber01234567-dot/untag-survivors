// 第 11 項：大廳的補給站。分頁：製作（＋選出擊要帶的 2 個補給）、捐給前線。左邊是材料與每日捐贈箱。
import { save } from '../core/save.js';
import { MATS, MAT, SUPPLIES, SUP, CARRY, DONATE } from '../data/supply.js';
import { WORLD } from '../data/regions.js';
import { world } from '../net/world.js';
import { cloud } from '../net/cloud.js';
import { U } from './icons.js';
import { sfx } from '../core/audio.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const supIcon = (id, cls = '') => `<span class="supic ${cls}"><img alt="" src="${U('sup/' + id)}" onerror="this.remove()"></span>`;
const KIND = { gen: ['一般補給', '哪一關都有效'], ward: ['區域克制藥劑', '只在對應區域的關卡生效，也只在那裡消耗'], wb: ['世界王戰場', '只在世界王戰場生效，也只在那裡消耗'] };
// 看過這種材料（拿過、或打過那一區）才顯示那一區的配方
const known = (r) => save.data.mats[MATS[r - 1].id] !== undefined;

function costHtml(s, times = 1) {
  const c = s.cost, out = [`<span class="sc ${save.data.coins >= c.coins * times ? '' : 'no'}">🪙 ${(c.coins * times).toLocaleString()}</span>`];
  if (c.mat) { const [m, n] = c.mat; out.push(`<span class="sc ${save.mat(m) >= n * times ? '' : 'no'}">${supIcon(m, 'xs')}${esc(MAT[m].name)} ×${n * times}</span>`); }
  if (c.any) out.push(`<span class="sc ${save.matTotal() >= c.any * times ? '' : 'no'}">任意材料 ×${c.any * times}</span>`);
  return out.join('');
}

export function supplyScreen(scr) {
  const tab = scr.supTab || 'make', d = save.data;
  const top = `<div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">▣ 補給站</div><div class="spacer"></div><div class="pill">🪙 ${d.coins.toLocaleString()}</div></div>`;
  // 左：材料＋每日捐贈箱
  const mats = MATS.map((m) => { const n = save.mat(m.id), seen = d.mats[m.id] !== undefined; return `<div class="smat ${n ? '' : 'zero'}" style="--c:${m.col}" title="${esc(m.name)}：${esc(WORLD[m.r - 1].name)}的關卡掉落">${supIcon(m.id)}<b>${seen ? esc(m.name) : '？？？'}</b><i>${n}</i></div>`; }).join('');
  const crate = save.crateReady()
    ? `<button class="btn primary wide" data-a="supcrate">🎁 領取今天的街坊捐贈箱</button>`
    : `<div class="dim small">今天的捐贈箱已經領過了，明天再來。</div>`;
  const got = scr.supGot ? `<div class="sgot">${Object.entries(scr.supGot).map(([k, n]) => `${supIcon(k, 'xs')}${esc(MAT[k].name)} ×${n}`).join('　')}</div>` : '';
  const left = `<div class="sleft"><div class="ssub">材料</div><div class="smats">${mats}</div>
    <div class="ssub">每日</div>${crate}${got}
    <div class="dim small" style="margin-top:6px">・關卡會掉那一區的材料（難度越高、首領關越多）<br>・大廳的居民每天第一次聊天會送材料</div></div>`;
  // 右：出擊攜帶
  const sel = save.supCarry(), slots = [0, 1].map((i) => { const id = sel[i], s = id && SUP[id]; return s ? `<div class="sslot on" data-a="supcarry" data-v="${id}">${supIcon(id)}<div class="sk"><b>${esc(s.name)}</b><span>${esc(KIND[s.kind][0])}・剩 ${save.sup(id)}</span></div><i>✕</i></div>` : '<div class="sslot">空位</div>'; }).join('');
  const right = `<div class="sright"><div class="ssub">出擊攜帶（最多 ${CARRY} 個）</div>${slots}<div class="dim small">開場時生效並用掉；克制藥劑和世界王補給只在對應的地方用掉，其他地方不會浪費。</div></div>`;
  let mid;
  if (tab === 'make') {
    const groups = ['gen', 'ward', 'wb'].map((k) => {
      const list = SUPPLIES.filter((s) => s.kind === k);
      const cards = list.map((s) => {
        if (s.kind === 'ward' && !known(s.r)) return `<div class="scard lock">${supIcon('lock')}<div class="sinfo"><b>？？？</b><span class="dim">${esc(WORLD[s.r - 1].name)}的克制藥劑：拿到那一區的材料後解鎖</span></div></div>`;
        const have = save.sup(s.id), can1 = save.craftPlan(s.id, 1).ok, can5 = save.craftPlan(s.id, 5).ok, on = sel.includes(s.id);
        return `<div class="scard ${on ? 'carry' : ''}">${supIcon(s.id)}<div class="sinfo"><b>${esc(s.name)}<em>持有 ${have}</em></b><span>${esc(s.desc)}</span><div class="scost">${costHtml(s)}</div></div>
          <div class="sbtns"><button class="btn small ${can1 ? 'primary' : ''}" data-a="supcraft" data-v="${s.id}|1" ${can1 ? '' : 'disabled'}>製作</button><button class="btn small ghost" data-a="supcraft" data-v="${s.id}|5" ${can5 ? '' : 'disabled'}>×5</button>
          <button class="btn small ${on ? 'primary' : 'ghost'}" data-a="supcarry" data-v="${s.id}" ${have || on ? '' : 'disabled'}>${on ? '✓ 攜帶中' : '攜帶'}</button></div></div>`;
      }).join('');
      return `<div class="sgroup"><div class="ssub">${KIND[k][0]}<span class="dim">　${KIND[k][1]}</span></div>${cards}</div>`;
    }).join('');
    mid = `<div class="smid scroll">${groups}</div>`;
  } else {
    const W = world.st, fr = W && W.regions.find((r) => r.id === W.front), info = fr && WORLD[fr.id - 1];
    let head;
    if (!cloud.on) head = '<div class="dim">離線中，連上伺服器才能捐給前線。</div>';
    else if (!W) head = '<div class="dim">正在讀取前線狀態…</div>';
    else if (!fr || fr.conquered) head = `<div class="dim">前線的${info ? esc(info.name) : '區域'}已經被攻克了，等下一個區域開放再來捐。</div>`;
    else {
      const pct = Math.min(100, Math.floor(fr.pts / fr.need * 100)), wk = Math.round((fr.weak || 0) * 100);
      head = `<div class="sfront" style="--c:${info.col}"><b>前線：${esc(info.name)}</b><div class="sbar"><i style="width:${pct}%"></i><span>全服進度 ${pct}%</span></div>
        <div class="sweak">已捐 <b>${fr.sup || 0}</b> 份補給・區域首領血量 <b>−${wk}%</b>（最多 −${Math.round(DONATE.weakMax * 100)}%）</div></div>`;
    }
    const can = W && fr && !fr.conquered && cloud.on;
    const owned = SUPPLIES.filter((s) => save.sup(s.id) > 0);
    const list = owned.length ? owned.map((s) => `<div class="scard">${supIcon(s.id)}<div class="sinfo"><b>${esc(s.name)}<em>持有 ${save.sup(s.id)}</em></b><span>${esc(s.desc)}</span></div><div class="sbtns"><button class="btn small ${can ? 'primary' : ''}" data-a="supdon" data-v="${s.id}" ${can && !scr.supBusy ? '' : 'disabled'}>捐 1 個</button></div></div>`).join('')
      : '<div class="dim" style="padding:12px">還沒有補給品。先到「製作」分頁做一些吧。</div>';
    const msg = scr.supMsg ? `<div class="sres">${esc(scr.supMsg)}</div>` : '';
    mid = `<div class="smid scroll"><div class="dim small" style="margin-bottom:8px">每捐 1 個補給：全服進度 +${DONATE.pts} 點（算進你的貢獻），區域首領血量再 −${Math.round(DONATE.weak * 100)}%。每人每天最多捐 ${DONATE.perDay} 個；捐贈最多只能推滿進度條的一半，剩下要靠大家打關卡。不愛刷怪的人也能用這個幫前線。</div>${head}${msg}${list}</div>`;
  }
  const tabs = `<div class="stabs"><button class="btn small ${tab === 'make' ? 'primary' : 'ghost'}" data-a="suptab" data-v="make">⚒ 製作</button><button class="btn small ${tab === 'don' ? 'primary' : 'ghost'}" data-a="suptab" data-v="don">⚑ 捐給前線</button></div>`;
  return `<div class="page supp">${top}<div class="sbox">${left}<div class="scol">${tabs}${mid}</div>${right}</div></div>`;
}

export function supplyAct(scr, a, v, app) {
  if (a === 'suptab') { scr.supTab = v; scr.supMsg = ''; if (v === 'don') { const was = world.st; world.load(true).then((st) => { if (scr.cur === 'supply' && st !== was) scr.refresh(); }); } return true; }
  if (a === 'supcraft') { const [id, n] = String(v).split('|'); if (save.craft(id, +n || 1)) { sfx('chest'); app.toast(`製作完成：${SUP[id].name} ×${+n || 1}`); } else app.toast('材料或金幣不夠'); return true; }
  if (a === 'supcarry') { save.toggleCarry(v); return true; }
  if (a === 'supcrate') { const r = save.openCrate(); if (r) { scr.supGot = r; sfx('chest'); } return true; }
  if (a === 'supdon') {
    const W = world.st, fr = W && W.regions.find((r) => r.id === W.front);
    if (!fr || scr.supBusy || save.sup(v) <= 0) return false;
    scr.supBusy = true;
    world.donate(fr.id, v).then((r) => {
      scr.supBusy = false;
      if (r && r.ok) { save.takeSup(v); sfx('chest'); scr.supMsg = `捐出了 ${SUP[v].name}！前線已收到 ${r.sup} 份補給，區域首領血量 −${Math.round(r.weak * 100)}%。今天還可以捐 ${r.left} 個。`; }
      else scr.supMsg = { daily_limit: `今天已經捐滿 ${DONATE.perDay} 個了，明天再來。`, conquered: '這個區域已經被攻克了。', offline: '連不上伺服器，晚點再試。', rate_limited: '太頻繁了，休息一下再捐。' }[r && r.error] || '捐贈失敗，晚點再試。';
      if (scr.cur === 'supply') scr.refresh();
    });
    return true;
  }
  return false;
}
