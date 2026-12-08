// v3 裝備介面：角色頁「裝備」分頁、物品詳情、強化 / 分解 / 重洗、商城轉蛋、結算掉落。
import { save } from '../core/save.js';
import { EL, BEATS, BEATEN_BY, ADV } from '../data/gear.js';
import { ESLOTS, ESLOT, BASE, RARITY, SET, ENH_MAX, BAG_MAX, reqLevel, itemName, itemLines, enhCost, salvageShards, rerollCost, GACHA_W, GACHA_PITY } from '../data/equip.js';
import { CHARS } from '../data/characters.js';
import { icon } from './icons.js';
import { IS_TEST } from '../core/config.js';
import { makeItem, BASES } from '../data/equip.js';

const pct = (x) => Math.round(x * 1000) / 10 + '%';
export const eqIcon = (it, cls = '') => { const b = BASE[it[0]]; return icon('eq/' + b.id, ESLOT[b.slot].glyph, RARITY[it[2]].color, 'eqic ' + cls); };
const tile = (x, cid, sel) => {
  const it = x.i, worn = save.wornBy(x.u), me = worn.includes(cid), low = !save.canWear(cid, x);
  return `<button class="eqt r${it[2]} ${sel ? 'sel' : ''} ${low ? 'low' : ''}" style="--c:${RARITY[it[2]].color}" data-a="eqsel" data-v="${x.u}">${eqIcon(it)}<u>Lv${it[1]}</u>${it[3] ? `<b>+${it[3]}</b>` : ''}${me ? '<i>穿</i>' : worn.length ? '<i class="o">他</i>' : ''}${x.lk ? '<s>鎖</s>' : ''}</button>`;
};

// 物品詳情（角色頁與結算共用）
export function itemCard(it, o = {}) {
  const b = BASE[it[0]], L = itemLines(it), r = RARITY[it[2]];
  const setLine = L.set ? (() => { const n = o.setN || 0; return `<div class="eqset"><b>${L.set.name}</b>${L.set.type ? `（${L.set.type}）` : L.set.map ? '（地圖套裝）' : ''}　<span class="dim">已穿 ${n} 件</span><div class="${n >= 2 ? 'on' : ''}">2 件：${L.set.two}</div><div class="${n >= 4 ? 'on' : ''}">4 件：${L.set.four}</div></div>`; })() : '';
  return `<div class="eqcard" style="--c:${r.color}">
    <div class="eqh">${eqIcon(it, 'big')}<div><b>${itemName(it)}</b><div><span class="tag" style="--c:${r.color}">${r.name}</span> <span class="dim">${ESLOT[b.slot].name}・裝備等級 ${it[1]}・需要角色 Lv ${reqLevel(it[1])}</span></div></div></div>
    <div class="eqm">${L.main.map((t) => `<div>${t}</div>`).join('')}${L.el ? `<div style="color:${EL[it[5] || b.el].color}">${L.el}</div>` : ''}</div>
    ${L.fix ? `<div class="eqa fix">◆ ${L.fix}</div>` : ''}
    ${L.aff.map((a, k) => `<div class="eqa ${a.special ? 'sp' : ''}">${a.special ? '✦' : '・'} ${a.text}${o.reroll ? `<button class="btn tiny ghost" data-a="eqrr" data-v="${k}">重洗</button>` : ''}</div>`).join('')}
    ${L.unique ? `<div class="equ">${b.src === 'elite' ? '精英專屬' : '首領專屬'}：${L.unique}</div>` : ''}
    ${setLine}</div>`;
}

export function gearTab(cid, ui) {
  const bag = save.data.bag, w = save.wearing(cid), sum = save.gearSum(cid), f = ui.eqf || 'all', sel = save.bagItem(ui.eqsel);
  // 穿著中的 5 格
  const slots = ESLOTS.map((sl) => { const x = save.bagItem(w[sl.id]), ok = x && save.canWear(cid, x);
    return `<button class="eqslot" style="--c:${x ? RARITY[x.i[2]].color : 'var(--line)'}" ${x ? `data-a="eqsel" data-v="${x.u}"` : `data-a="eqf" data-v="${sl.id}"`}>${x ? eqIcon(x.i) : `<span class="eqempty">${sl.glyph}</span>`}<div><span class="dim">${sl.name}</span>${x ? `<b style="color:${RARITY[x.i[2]].color}">${itemName(x.i)}</b>${ok ? '' : '<em>等級不足，不生效</em>'}` : '<span class="dim">未裝備</span>'}</div></button>`; }).join('');
  // 目前生效的效果
  const fx = [];
  if (sum.acc) fx.push(`<div style="color:${EL[sum.acc].color}"><b>武器屬性：${EL[sum.acc].name}</b>（效果 ×${sum.accMul.toFixed(2)}）　${EL[sum.acc].acc}</div><div class="dim">打 ${EL[BEATS[sum.acc]].name} 屬性怪有克制加成；打 ${EL[BEATEN_BY[sum.acc]].name} 屬性怪傷害 −${pct(ADV.weak)}</div>`);
  for (const [id, n] of sum.setOn) fx.push(`<div class="on">套裝 <b>${SET[id].name}</b> ${n} 件：${n === 2 ? SET[id].two : SET[id].four}</div>`);
  for (const sl of ESLOTS) { const x = save.bagItem(w[sl.id]); if (x && save.canWear(cid, x) && BASE[x.i[0]].kind === 'unique') fx.push(`<div class="on">專屬：${BASE[x.i[0]].desc}</div>`); }
  if (!fx.length) fx.push('<div class="dim">還沒有裝備效果。</div>');
  // 背包
  const list = bag.filter((x) => f === 'all' || BASE[x.i[0]].slot === f).sort((a, b) => b.i[2] - a.i[2] || b.i[1] - a.i[1] || b.i[3] - a.i[3] || a.i[0].localeCompare(b.i[0]));
  const filt = [['all', '全部'], ...ESLOTS.map((s) => [s.id, s.name])].map(([v, n]) => `<button class="chtab small ${f === v ? 'on' : ''}" data-a="eqf" data-v="${v}">${n}</button>`).join('');
  // 詳情與操作
  let det = '<div class="dim eqhint">點一件裝備看詳情。背包全帳號共用，同一件每個角色都能穿。</div>';
  if (sel) {
    const it = sel.i, b = BASE[it[0]], mine = w[b.slot] === sel.u, worn = save.wornBy(sel.u), ec = enhCost(it), rc = rerollCost(it), can = save.canWear(cid, sel);
    const setN = b.set ? sum.sets[b.set] || 0 : 0;
    det = `${itemCard(it, { reroll: it[4].length > 0, setN })}
      <div class="eqacts">
        ${mine ? `<button class="btn small" data-a="equnwear" data-v="${b.slot}">卸下</button>` : `<button class="btn small primary" data-a="eqwear" data-v="${sel.u}" ${can ? '' : 'disabled'}>${can ? '穿上' : `需要 Lv ${reqLevel(it[1])}`}</button>`}
        <button class="btn small" data-a="eqenh" ${it[3] >= ENH_MAX ? 'disabled' : ''}>${it[3] >= ENH_MAX ? '已強化到 +10' : `強化 +${it[3] + 1}　<span class="coin gold">${ec.coins}</span>・碎片 ${ec.shards}・成功率 ${Math.round(save.enhRate(sel) * 100)}%`}</button>
        <button class="btn small ghost" data-a="eqlock">${sel.lk ? '解除鎖定' : '鎖定'}</button>
        <button class="btn small ghost" data-a="eqsalv" ${sel.lk || worn.length ? 'disabled' : ''}>分解（碎片 +${salvageShards(it)}）</button>
      </div>
      <div class="dim eqhint">${worn.length ? `穿著的角色：${worn.map((c) => CHARS[c].name).join('、')}　` : ''}強化失敗只扣材料，不會掉級或消失；每次失敗下次成功率 +5%。重洗一條詞綴：<span class="coin gold">${rc.coins}</span>・碎片 ${rc.shards}（特殊詞綴只會洗成特殊詞綴）。</div>`;
  }
  return `<div class="eqtop"><div class="eqslots">${slots}</div><div class="gfx">${fx.join('')}</div></div>
    <div class="eqbar"><span>背包 <b>${bag.length}</b> / ${BAG_MAX}　碎片 <b class="gold">${save.data.shards}</b></span><span class="eqfilt">${filt}</span><span class="eqfilt">${IS_TEST ? '<button class="btn small testbtn" data-a="eqtest" data-v="20">測試：隨機 20 件</button><button class="btn small testbtn" data-a="eqtest" data-v="u">測試：全部首領專屬</button><button class="btn small testbtn" data-a="eqtest" data-v="r1">測試：區域一裝備</button><button class="btn small testbtn" data-a="eqtest" data-v="r2">測試：區域二裝備</button><button class="btn small testbtn" data-a="eqtest" data-v="r3">測試：區域三裝備</button><button class="btn small testbtn" data-a="eqtest" data-v="r4">測試：區域四裝備</button><button class="btn small testbtn" data-a="eqtest" data-v="r5">測試：區域五裝備</button><button class="btn small testbtn" data-a="eqtest" data-v="r6">測試：區域六裝備</button><button class="btn small testbtn" data-a="eqtest" data-v="r7">測試：區域七裝備</button><button class="btn small testbtn" data-a="eqtest" data-v="r8">測試：區域八裝備</button><button class="btn small testbtn" data-a="eqtest" data-v="r9">測試：區域九裝備</button>' : ''}<button class="btn small ghost" data-a="eqbulk">分解未鎖定的普通・精良</button></span></div>
    <div class="eqmain"><div class="eqgrid">${list.length ? list.map((x) => tile(x, cid, sel && sel.u === x.u)).join('') : '<div class="lempty">背包是空的。打倒精英和首領會掉裝備箱，結算時一次領；也可以到商城轉蛋。</div>'}</div><div class="eqdet">${det}</div></div>`;
}

// 角色頁的動作；回傳 true 表示已處理
export function gearAct(a, v, ui, app) {
  const cid = save.data.char;
  switch (a) {
    case 'eqf': ui.eqf = v; return true;
    case 'eqsel': ui.eqsel = +v; return true;
    case 'eqwear': save.wearItem(cid, +v); return 'me';
    case 'equnwear': save.unwear(cid, v); return 'me';
    case 'eqlock': { const x = save.bagItem(ui.eqsel); if (x) save.setLock(x.u, !x.lk); return true; }
    case 'eqenh': { const r = save.enhance(ui.eqsel); if (!r) app.toast('金幣或碎片不夠'); else app.toast(r.ok ? `強化成功！+${r.e}` : '強化失敗（只扣材料）'); return 'me'; }
    case 'eqrr': { const r = save.reroll(ui.eqsel, +v); if (!r) app.toast('金幣或碎片不夠'); return 'me'; }
    case 'eqsalv': { const n = save.salvage([ui.eqsel]); if (n) { app.toast(`分解完成，碎片 +${n}`); ui.eqsel = 0; } return true; }
    case 'eqtest': if (IS_TEST) { if (v === 'r1' || v === 'r2' || v === 'r3' || v === 'r4' || v === 'r5' || v === 'r6' || v === 'r7' || v === 'r8' || v === 'r9' || v === 'r10') { const rid = +v.slice(1); for (const b of BASES.filter((x) => x.region === rid || (x.set && SET[x.set] && SET[x.set].region === rid))) save.addItem(makeItem(Math.random, { base: b.id, region: rid, ilv: rid * 10, rarity: b.kind === 'unique' ? 4 : 3 })); } else if (v === 'u') for (const b of BASES.filter((x) => x.kind === 'unique')) save.addItem(makeItem(Math.random, { base: b.id, chapter: b.ch, rarity: 4 })); else for (let k = 0; k < +v; k++) { const ch = 1 + Math.floor(Math.random() * 27); save.addItem(makeItem(Math.random, { chapter: ch, el: ch >= 7 ? ['ice', 'fire', 'poison', 'gold', 'wind', 'earth', 'thunder'][Math.floor((ch - 7) / 3)] : '' })); } save.data.shards += 500; save.data.coins += 100000; save.write(); } return true;
    case 'eqbulk': { const us = save.data.bag.filter((x) => x.i[2] <= 1 && !x.lk).map((x) => x.u), n = save.salvage(us); app.toast(n ? `分解完成，碎片 +${n}` : '沒有可以分解的裝備'); return true; }
  }
  return false;
}

// 商城：轉蛋
export function gachaTab() {
  const g = save.gachaInfo(), last = gachaTab.last || [];
  const tot = GACHA_W.reduce((a, b) => a + b, 0);
  return `<div class="lnote"><span>只用遊戲內金幣。內容和打怪掉落相同，只會出你<b>打過的章節</b>的裝備（目前到第 ${g.ch} 章，裝備等級最高 ${g.ilv}）。保底：連續 ${GACHA_PITY.epic} 抽必出史詩以上、${GACHA_PITY.legend} 抽必出傳說。</span></div>
    <div class="gacha">
      <div class="gprob">${RARITY.map((r, i) => GACHA_W[i] ? `<span style="color:${r.color}">${r.name} ${Math.round(GACHA_W[i] / tot * 1000) / 10}%</span>` : '').join('')}</div>
      <div class="dim">距離史詩保底 ${GACHA_PITY.epic - g.pity.e} 抽・距離傳說保底 ${GACHA_PITY.legend - g.pity.l} 抽</div>
      <div class="gbtns"><button class="btn primary" data-a="gacha" data-v="1" ${g.open ? '' : 'disabled'}>抽 1 次　<span class="coin">${g.price}</span></button><button class="btn primary" data-a="gacha" data-v="10" ${g.open ? '' : 'disabled'}>抽 10 次　<span class="coin">${g.price * 10}</span></button></div>
      ${g.open ? '' : '<div class="dim">先通關任一關卡才能轉蛋。</div>'}
      ${last.length ? `<div class="eqgrid glast">${last.map((r) => `<div class="eqt r${r.it[2]}" style="--c:${RARITY[r.it[2]].color}" title="${itemName(r.it)}">${eqIcon(r.it)}<u>Lv${r.it[1]}</u>${r.salvaged ? '<s>分解</s>' : ''}</div>`).join('')}</div><div class="dim">抽到的裝備已放進背包（背包滿了會自動分解成碎片）。到角色頁的「裝備」分頁查看。</div>` : ''}
    </div>`;
}
export function gachaAct(v, app) {
  const r = save.gacha(+v);
  if (!r) { app.toast('金幣不夠'); return; }
  gachaTab.last = r;
}

// 結算畫面的掉落
export function dropsHtml(drops) {
  if (!drops || !drops.length) return '';
  return `<div class="eqdrops"><div class="dim">裝備箱</div><div class="eqgrid">${drops.map((d) => `<div class="eqt r${d.it[2]}" style="--c:${RARITY[d.it[2]].color}" title="${itemName(d.it)}">${eqIcon(d.it)}<u>Lv${d.it[1]}</u>${d.salvaged ? '<s>分解</s>' : ''}</div>`).join('')}</div>
    <div class="eqdl">${drops.map((d) => `<span style="color:${RARITY[d.it[2]].color}">${RARITY[d.it[2]].name}・${itemName(d.it)}${d.salvaged ? `（背包滿，分解成碎片 ${d.salvaged}）` : ''}</span>`).join('')}</div></div>`;
}
