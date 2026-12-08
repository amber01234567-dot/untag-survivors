// 新手引導：首頁的歡迎視窗、功能照進度開放、大廳導覽（庭哥帶路）與新手禮。
import { save, DEV } from '../core/save.js';
import { STAGES } from '../data/chapters.js';
import { MATS } from '../data/supply.js';
import { FAC } from './lobbymap.js';
import { portrait } from '../render/chibi.js';
import { sfx } from '../core/audio.js';

// 功能開放條件：通關哪一關（正式版區域一）。舊存檔（open=1）全部開放
export const GATES = {
  supply: { need: 'R1-1', name: '補給站' },
  command: { need: 'R1-1', name: '戰況指揮所' },
  party: { need: 'R1-2', name: '組隊告示板' },
  gacha: { need: 'R1-3', name: '轉蛋屋' },
  wboss: { need: 'R1-5', name: '世界王戰場' },
  guild: { need: 'R1-5', name: '公會會館' },
  rank: { need: 'R1-5', name: '排行榜塔' },
  memorial: { need: 'R1-5', name: '紀念碑' },
};
const ORDER = Object.keys(GATES);
const stageNo = (id) => +id.split('-')[1];
export function gateOpen(act) { const g = GATES[act]; return !g || DEV || !!save.data.open || !!(save.data.cleared || {})[g.need]; }
export function gateNeed(act) { const g = GATES[act]; return g ? `通關區域一第 ${stageNo(g.need)} 關「${STAGES[g.need].name}」後開放` : ''; }
export function gateMsg(act) { const g = GATES[act]; return g ? `${g.name}：${gateNeed(act)}` : ''; }
// 回到大廳時：剛開放的功能提示一次（記在 save.data.gk 位元）
export function newGates() {
  if (save.data.open) return [];
  const out = []; let gk = save.data.gk | 0;
  ORDER.forEach((k, i) => { if (gateOpen(k) && !(gk & (1 << i))) { gk |= 1 << i; out.push(GATES[k].name); } });
  if (out.length) { save.data.gk = gk; save.write(); }
  return out;
}

// ───────── 首頁：第一次玩的歡迎視窗 ─────────
export function welcome(sc) {
  if (save.data.tut || sc.tutAsked) return;
  sc.tutAsked = true;
  const el = document.createElement('div'); el.className = 'tutwel';
  el.innerHTML = `<div class="panel"><div class="tw-por"></div><div class="tw-tx"><h2>歡迎加入倖存戰線</h2>
    <p>系統替每個人貼上了標籤，而你被判定為「錯誤」。先花大約 2 分鐘，學會怎麼戰鬥吧。</p>
    <div class="tw-bt"><button class="btn primary" data-a="tut">開始新手教學</button><button class="btn ghost" data-a="tutno">略過，直接進據點</button></div>
    <div class="dim" style="font-size:12px;margin-top:6px">之後可以在首頁的「新手教學」重新玩。</div></div></div>`;
  el.querySelector('.tw-por').appendChild(portrait('tingge', 120));
  sc.el.appendChild(el);
}

// ───────── 大廳導覽 ─────────
const STOPS = [
  { f: null, t: '歡迎來到據點！這裡是撕掉標籤的人聚集的地方。我帶你繞一圈，很快。' },
  { f: 'portal', t: '這是<b>出擊傳送門</b>。從這裡打開世界地圖，一關一關往前推，打倒每個區域的首領。' },
  { f: 'forge', t: '<b>工坊</b>：換角色、配素質點和分支、穿裝備，都在這裡。角色升級後記得來配點。' },
  { f: 'supply', t: '<b>補給站</b>：用關卡掉的材料做補給，帶進關卡開場就生效。' },
  { f: 'post', t: '<b>郵局</b>：加好友、每天互送禮物、寫信。在大廳點別的玩家也能加好友。' },
  { f: 'board', t: '<b>組隊告示板</b>：想找人一起打就來這裡張貼招募，最多 4 人一隊。' },
  { f: 'command', t: '<b>戰況指揮所</b>：全服玩家一起推進前線。你每通關一次，前線就往前一點。' },
  { f: null, gift: true, t: '最後，這是給新人的見面禮。去<b>出擊傳送門</b>打第一關吧！' },
];
export const GIFT = { coins: 1000, mat: 6 };
export class Tour {
  constructor(pz) { this.pz = pz; this.i = 0; }
  start() {
    const el = document.createElement('div'); el.className = 'tourbox';
    el.innerHTML = '<div class="to-por"></div><div class="to-tx"><b>庭哥</b><div class="to-t"></div><div class="to-bt"><span class="to-n"></span><button class="btn ghost small" data-t="skip">略過導覽</button><button class="btn primary small" data-t="next">下一步</button></div></div>';
    el.querySelector('.to-por').appendChild(portrait('tingge', 84));
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; if (b.dataset.t === 'next') this.next(); else this.end(true); });
    this.pz.root.appendChild(el); this.el = el; this.pz.tour = this;
    this.show();
  }
  show() {
    const s = STOPS[this.i], f = s.f && FAC.find((x) => x.id === s.f);
    this.pz.camT = f ? { x: f.x, y: f.y - f.w * 0.3, f } : null;
    let t = s.t;
    if (s.f && !gateOpen(s.f)) t += `<span class="to-lock">🔒 ${gateNeed(s.f)}</span>`;
    if (s.gift) t += `<span class="to-gift">🎁 金幣 ×${GIFT.coins}　${MATS[0].name} ×${GIFT.mat}（補給材料）</span>`;
    this.el.querySelector('.to-t').innerHTML = t;
    this.el.querySelector('.to-n').textContent = `${this.i + 1} / ${STOPS.length}`;
    this.el.querySelector('[data-t="next"]').textContent = s.gift ? '收下，出發！' : '下一步';
    sfx('click');
  }
  next() { if (++this.i >= STOPS.length) this.end(false); else this.show(); }
  end(skipped) {
    const d = save.data;
    if (!d.tour) { d.tour = 1; d.coins += GIFT.coins; save.addMat(MATS[0].id, GIFT.mat); save.write(); this.pz.app.toast(`收到新手禮：金幣 ×${GIFT.coins}、${MATS[0].name} ×${GIFT.mat}`); sfx('chest'); }
    if (this.el) this.el.remove(); this.el = null; this.pz.camT = null; this.pz.tour = null;
    if (!skipped || d.tut) { const p = FAC.find((x) => x.id === 'portal'); if (p && !d.cleared['R1-1']) this.pz.hint = p; }      // 還沒打過第一關：大廳指向傳送門
  }
}
