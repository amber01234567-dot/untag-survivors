// 選單畫面：主選單、大廳（隊伍 + 世界節點圖 + 關卡資訊）、角色圖鑑、天賦。
import { CHARS, CHAR_LIST, ROLES, MASTERY } from '../data/characters.js';
import { cloud } from '../net/cloud.js';
import { IS_TEST } from '../core/config.js';
import { googleHtml, googleMount, googleAct, googleReady } from './googleui.js';
import { STATS, STAT_CAP, MILESTONE, LEVEL_CAP, statPoints } from '../data/stats.js';
import { BRANCHES, BRANCH_MAX, SKILL_REQ, branchPoints, nodeOpen as brOpen } from '../data/branches.js';
import { Plaza, EMOTES as EMO } from './plaza.js';
import { world } from '../net/world.js';
import { wbInfo } from '../net/wbnet.js';
import { rankInfo } from '../net/rank.js';
import { memInfo } from '../net/memorial.js';
import { itemName } from '../data/equip.js';
import '../data/wboss.js';
import { TRAINING_ID, HORDE_ID } from '../data/chapters.js';
import { TUT_ID, REGIONS, GOAL_NAME, WORLD, BASE_POS, INTERLUDES, regionNodes } from '../data/regions.js';
import { previewStats } from '../sim/player.js';
import { WEAPONS, EVO_NEED, SUB_WEAPONS } from '../data/weapons.js';
import { PASSIVES } from '../data/upgrades.js';
import { TALENTS, TALENT_PAGES } from '../data/upgrades.js';
import { CHAPTERS, STAGES, LAYOUTS, DIFFS, NODE_KINDS, SERIES, nodeUnlocked } from '../data/chapters.js';
import { ENEMIES } from '../data/enemies.js';
import { OBJ_TEXT } from '../sim/stagectl.js';
import { portrait, hasLook, loadSet } from '../render/chibi.js';
import { equipSummary, SET } from '../data/equip.js';
import { ELEMENTS, EL, SLOTS, ARMOR_SLOTS, MAX_STAR, ACC, ADV, FOE, BEATS, BEATEN_BY, RESIST_PER_PIECE, SET_MUL, gearSummary, gearName, starMul } from '../data/gear.js';
import { SLOT_COLORS } from '../render/renderer.js';
import { CHARMS, CHARM, CHARM_MAX, charmDesc } from '../data/charms.js';
import { SKINS, SKIN, skinOnSale, saleText } from '../data/skins.js';
import { SPRITE_SHEETS } from '../data/sprites.js';
import { save, DEV } from '../core/save.js';
import { sfx, setVolume, setMusicVolume } from '../core/audio.js';
import { NET_KIND } from '../net/transport.js';
import { icon, U } from './icons.js';
import { gearTab, gearAct, gachaTab, gachaAct } from './gearui.js';
import { supplyScreen, supplyAct, supIcon } from './supplyui.js';
import { SUP, supActive } from '../data/supply.js';
import { postScreen, postAct } from './friendsui.js';
import { frInfo } from '../net/friends.js';
import { guildScreen, guildAct } from './guildui.js';
import { gInfo, embHtml } from '../net/guild.js';
// 裝備圖示：圖還沒載入 / 沒有圖時退回文字圓框
const gicon = (el, slot, glyph) => `<span class="gic"><img alt="" src="${U('icons/g_' + el + '_' + slot)}" onerror="this.remove()"><span class="gg">${glyph}</span></span>`;
import { startLogoFire } from './logofire.js';
import { welcome, gateOpen, gateMsg } from './guide.js';

const KIND_COL = { normal: '#2de2e6', elite: '#ff3d8b', bonus: '#ffd76b', boss: '#ff5a6b' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 角色頁：副武器池（全角色共用）。出戰前最多勾 4 把；沒勾就是全部已解鎖的。未解鎖的不透露是哪個首領
function subPanel() {
  const sel = save.data.subSel || [], on = (id) => sel.includes(id);
  const cards = SUB_WEAPONS.map((id) => { const w = WEAPONS[id], un = save.subUnlocked(id), e = w.el && EL[w.el];
    return un ? `<button class="subc ${on(id) ? 'on' : ''}" data-a="subsel" data-v="${id}" style="--c:${e ? e.color : '#ff8ad8'}">${icon('icons/w_' + id, w.glyph, e ? e.color : '#ff8ad8')}<b>${w.name}</b>${e ? `<i>${e.name}</i>` : ''}</button>`
      : `<button class="subc lock" disabled><span class="glyph" style="--c:#5a6274"><b>？</b></span><b>？？？</b></button>`; }).join('');
  return `<div class="kit" style="display:block"><b>副武器池</b>　<span class="dim">全角色共用・每場最多帶 2 把　${sel.length ? `已選 ${sel.length}/4` : '未指定：全部已解鎖的都會出現'}</span>
    <div class="subgrid">${cards}</div><div class="dim" style="font-size:11px;line-height:1.6">點選最多 4 把放進這場的抽卡池。「？？？」要打倒某個首領後才會取得。帶屬性的副武器上場時，對被該屬性克制的怪傷害 +1%。</div></div>`;
}
// 角色頁：武器進化的配方與效果（還沒做進化的武器不顯示）
function evoKit(w, cid) {
  if (!w.evo) return '';
  const un = save.evoUnlocked(cid, w.evo.to), on = save.evoSel(cid) === w.evo.to;
  const e = WEAPONS[w.evo.to], ps = PASSIVES[w.evo.passive];
  return `<div class="kit evo">${icon('icons/w_' + e.id, e.glyph, '#ffd23c')}<div><b>${e.name}</b>　<span class="tag" style="--c:#ffd23c">武器進化</span><br>${e.evoDesc}
    <div class="recipe">進化條件：<b>${w.name}</b> 升到滿級 ＋ 被動 ${icon('icons/p_' + w.evo.passive, ps.glyph, '#2de2e6')}<b>${ps.name}</b>（${ps.desc}）達到 ${EVO_NEED} 級<br><span class="dim">達成後，下一次升級一定會出現金色的「進化」卡。</span></div>
    ${e.ult ? `<div class="recipe awk">${icon('skills/' + e.ult.id, '寶', '#ffd23c')}<span>寶具同時覺醒為 <b>${e.ult.name}</b>：${e.ult.desc}</span></div>` : ''}
    <div class="recipe">${un ? `<button class="btn small ${on ? 'primary' : ''}" data-a="evosel" data-v="${on ? '' : e.id}">${on ? '✔ 開場使用中（點一下改回原武器）' : '已解鎖：改用進化武器開場'}</button>　<span class="dim">開場就是進化型態，從 1 級照原本的升級卡成長。</span>` : '<span class="dim">🔒 尚未解鎖：用這個角色在戰鬥中進化一次，就能永久解鎖並直接帶進場。</span>'}</div></div></div>`;
}
const P = (id, size) => `<i data-p="${id}" data-s="${size}"></i>`;
function mount(root) { root.querySelectorAll('i[data-p]').forEach((el) => el.replaceWith(portrait(el.dataset.p, +el.dataset.s, el.dataset.set || ''))); }
const objLine = (o) => (o.t === 'kill' ? `殲滅 ${Math.round(o.n * 1.8)} 名敵人` : o.t === 'survive' ? `撐過 ${o.s} 秒` : o.t === 'nests' ? `摧毀 ${o.n} 個巢穴` : o.t === 'elite' ? `擊敗菁英「${ENEMIES[o.who].name}」` : o.t === 'boss' ? `擊敗首領「${ENEMIES[o.who].name}」` : o.t === 'goblins' ? `${o.s} 秒內盡量攔截運鈔鼠` : '寶藏');

const nodeOpen = (id, cleared) => DEV || nodeUnlocked(id, cleared);      // 測試模式：所有關卡都能選
// 大廳玩家欄的配置小圖示：武器屬性、套裝、御守、造型
function slotCfg(p) {
  const b = p.bonus || {}, gs = equipSummary(Array.isArray(b.gear) ? b.gear : []), out = [];
  if (gs.acc) out.push(`<span class="cfg" style="--c:${EL[gs.acc].color}" title="武器屬性">${EL[gs.acc].name}</span>`);
  for (const [id, n] of gs.setOn) if (n === 4 || !gs.setOn.some((x) => x[0] === id && x[1] === 4)) out.push(`<span class="cfg" style="--c:#ffd76b" title="套裝">${SET[id].name} ${n}</span>`);
  if (b.charm && CHARM[b.charm[0]]) out.push(`<span class="cfg" style="--c:${CHARM[b.charm[0]].color}" title="御守"><img src="assets/fx/charm_${b.charm[0]}.webp" alt="">${CHARM[b.charm[0]].name}</span>`);
  if (b.cos && SKIN[b.cos]) out.push(`<span class="cfg" style="--c:#3df2d2" title="造型">${SKIN[b.cos].name}</span>`);
  return out.length ? `<div class="cfgs">${out.join('')}</div>` : '';
}
// 正式版世界地圖：打倒區域首領（該區最後一關）就算解放；下一區在劇情裡被提到後才顯示名字
function regionsCleared() { const cl = save.data.cleared || {}; return REGIONS.filter((R) => { const M = R.maps[R.maps.length - 1], S = M.stages[M.stages.length - 1]; return cl[S.id]; }).map((R) => R.id); }
const CN = '一二三四五六七八九十';
const fmtDate = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const fmtLeft = (ms) => { const m = Math.max(1, Math.ceil(ms / 60e3)); return m >= 1440 ? `${Math.floor(m / 1440)} 天 ${Math.floor(m % 1440 / 60)} 小時` : m >= 60 ? `${Math.floor(m / 60)} 小時 ${m % 60} 分` : `${m} 分鐘`; };
function regionKnown(id) { return id === 1 || regionsCleared().includes(id) || regionsCleared().includes(id - 1); }
// 選關畫面：世界地圖上九個系列的位置（百分比）；SER_ART = 已經有主視覺圖的系列
const SER_POS = { 1: [14, 70], 2: [49, 72], 3: [85, 68], 4: [83, 40], 5: [53, 42], 6: [16, 40], 7: [21, 13], 8: [50, 15], 9: [85, 13] };
const SER_ART = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1, 9: 1 };
export class Screens {
  constructor(app) {
    this.app = app; this.el = document.getElementById('screen'); this.cur = null; this.tab = 1; this.sel = save.data.char; this.back = 'home';
    this.el.addEventListener('click', (e) => {
      const t = e.target.closest('[data-a]');
      if (!t || t.disabled) return;
      sfx('click');
      this.act(t.dataset.a, t.dataset.v, t);
    });
    this.el.addEventListener('change', (e) => { if (e.target.id === 'bkfile' && e.target.files[0]) { const fr = new FileReader(); fr.onload = () => this.importSave(String(fr.result)); fr.onerror = () => this.app.toast('檔案讀不出來'); fr.readAsText(e.target.files[0]); } });
    this.el.addEventListener('change', (e) => { if (e.target.id === 'name') { save.data.name = e.target.value.trim().slice(0, 12) || save.data.name; save.write(); cloud.rename(save.data.name); } });
  }
  hide() { if (this.plazaRun) { this.plazaRun.stop(); this.plazaRun = null; } this.el.classList.remove('on'); this.el.innerHTML = ''; this.cur = null; }
  show(name) {
    if (this.plazaRun) { this.plazaRun.stop(); this.plazaRun = null; }
    this.cur = name; this.el.classList.add('on');
    { const ses = this.app.session; if (ses.party && ses.isHost()) ses.setSt(name === 'plaza' ? '' : name === 'world' || name === 'region' ? '選關中' : '整備中'); }      // 隊長不在大廳時，隊員的面板看得到隊長在做什麼
    this.el.innerHTML = this[name]();
    if (name === 'plaza') { this.plazaRun = new Plaza(this.app); this.plazaRun.start(this.el, save.data.char + '|' + (save.skinFor ? (save.skinFor(save.data.char) || '') : '')); }
    mount(this.el);
    if (name === 'lobby') this.drawTopo();
    if (name === 'home') { startLogoFire(this.el); welcome(this); }
    if (name === 'backup') googleMount(this);
    if (name === 'region') { const sc = this.el.querySelector('.rv3'), nx = this.el.querySelector('.rpad.sel') || this.el.querySelector('.rpad.next'); if (sc && nx && sc.scrollWidth > sc.clientWidth) sc.scrollLeft = Math.max(0, nx.offsetLeft - sc.clientWidth / 2); }      // 直向手機：選關地圖捲到下一關
    if (!this.wbRe) clearInterval(this.wbT);
    if (name === 'wboss' && !this.wbRe) { wbInfo.load(true).then(() => { if (this.cur === 'wboss') this.refresh(); }); this.wbT = setInterval(() => { if (this.cur !== 'wboss') return clearInterval(this.wbT); const w = wbInfo.st; if (!w || Date.now() - wbInfo.at > 15e3) { if (!this.wbBusy) { this.wbBusy = 1; wbInfo.load().then(() => { if (this.cur === 'wboss' && wbInfo.st && wbInfo.st !== w) this.refresh(); }).finally(() => { this.wbBusy = 0; }); } return; } const was = this.wbOpen, s = this.el.querySelector('.wbstate'); if (was !== (w.open && wbInfo.now() < w.end) || (!w.open && wbInfo.now() >= w.next)) { wbInfo.load(true).then(() => this.cur === 'wboss' && this.refresh()); return; } if (s) s.innerHTML = this.wbState(); }, 1000); }
    if (name === 'supply' && this.supTab === 'don') { const was = world.st; world.load().then((st) => { if (this.cur === 'supply' && st && st !== was) this.refresh(); }); }
    if (name === 'guild') { const was = gInfo.st; gInfo.load().then((st) => { if (this.cur === 'guild' && st && st !== was) this.refresh(); }); }
    if (name === 'post') { const was = frInfo.st; frInfo.load().then((st) => { if (this.cur === 'post' && st && st !== was) this.refresh(); }); }
    if (name === 'memorial') { const was = memInfo.st; memInfo.load(true).then((st) => { if (this.cur === 'memorial' && st && st !== was) this.refresh(); }); }
    if (name === 'rank' && !gInfo.st) gInfo.load();
    if (name === 'rank') { const was = rankInfo.st; rankInfo.load().then((st) => { if (this.cur === 'rank' && st && st !== was) this.refresh(); }); }      // 只有拿到新資料才重畫（重畫會再進來這裡）
    if (name === 'world' || name === 'region' || name === 'command') { world.onChange = () => { if (['world', 'region', 'command'].includes(this.cur)) this.refresh(); }; world.load(); }
  }
  refresh() { if (this.cur) { const sc = this.el.querySelector('.scroll'); const y = sc ? sc.scrollTop : 0; this.wbRe = this.cur === 'wboss'; try { this.show(this.cur); } finally { this.wbRe = false; } const s2 = this.el.querySelector('.scroll'); if (s2) s2.scrollTop = y; } }

  // 從大廳的設施或快捷鈕打開功能，關掉後回到大廳
  fromPlaza(a) {
    const ses = this.app.session;
    if (!gateOpen(a)) { this.app.toast(gateMsg(a)); return; }      // 新手：功能照進度開放
    if (a === 'world' && ses.party && !ses.isHost()) { this.app.toast('隊長會在出擊傳送門選關，全隊一起出發；先把角色準備好、按「準備」吧'); if (this.plazaRun) this.plazaRun.party(true); return; }
    if (a === 'world') { if (!IS_TEST) { this.act('solo'); return; } this.worldBack = 'plaza'; this.il = null; this.show('world'); return; }
    if (a === 'party') { if (this.plazaRun) this.plazaRun.openBoard(); return; }      // 組隊告示板：在大廳裡打開，不離開大廳
    if (a === 'gacha') { this.ltab = 'gear'; a = 'loadout'; }
    if (a === 'loadout') { this.back = this.loBack = 'plaza'; this.show('loadout'); return; }
    if (a === 'shop') { this.back = 'plaza'; this.show('shop'); return; }
    if (a === 'command') { this.back = 'plaza'; this.cmdBack = null; this.show('command'); return; }
    if (a === 'wboss') { this.back = 'plaza'; this.show('wboss'); return; }
    if (a === 'rank') { this.back = 'plaza'; this.show('rank'); return; }
    if (a === 'supply') { this.back = 'plaza'; this.supGot = null; this.supMsg = ''; this.show('supply'); return; }
    if (a === 'guild') { this.back = 'plaza'; gInfo.at = 0; this.gMsg = ''; this.gSel = this.gGot = this.gList = null; this.gLeave = this.gEditN = false; this.show('guild'); return; }
    if (a === 'post') { this.back = 'plaza'; frInfo.at = 0; this.frMsg = ''; this.frTo = this.frDel = this.frFind = this.frGot = null; if (this.frTab === 'mail') { frInfo.mail = null; frInfo.loadMail().then(() => this.cur === 'post' && this.refresh()); } this.show('post'); return; }
    if (a === 'memorial') { this.back = 'plaza'; this.memSel = null; this.memRes = null; this.show('memorial'); return; }
  }
  async act(a, v) {
    const app = this.app, ses = app.session;
    try {
      switch (a) {
        case 'tut': if (ses.party) { app.toast('新手教學是單人的：請先在隊伍面板離開隊伍'); break; } ses.startSolo(); ses.select(TUT_ID, 0); ses.launch(); break;
        case 'tutno': if (!save.data.tut) { save.data.tut = 1; save.write(); } this.afterTut(true); break;
        case 'training': if (!IS_TEST || ses.party) { if (ses.party) app.toast('訓練場是單人的：請先離開隊伍'); break; } ses.startSolo(); ses.select(TRAINING_ID, 0); ses.launch(); break;
        case 'horde': if (!IS_TEST || ses.party) break; ses.startSolo(); ses.select(HORDE_ID, 0); ses.launch(); break;
        case 'world': if (!IS_TEST) break; this.worldBack = null; this.il = null; this.show('world'); break;
        case 'wreg': { const w = WORLD.find((x) => x.id === +v); if (!w) break; if (!w.ready) { this.app.toast(`${regionKnown(w.id) ? w.name : '這個區域'}還在系統的黑霧裡（製作中）`); break; } if (!this.rAll && !world.open(w.id)) { this.app.toast(`前線還沒推進到這裡。全服一起攻克區域${CN[w.id - 1]}之後才會開放`); break; } this.rreg = w.id; this.rsel = null; this.show('region'); break; }
        case 'region': if (!IS_TEST) break; this.rsel = null; this.show('region'); break;
        case 'ilnext': if (!this.il) break; if (++this.il.i >= INTERLUDES[this.il.key].lines.length) this.endIl(); else this.refresh(); break;
        case 'ilskip': if (this.il) this.endIl(); break;
        case 'ilplay': this.il = { key: v, i: 0, replay: true }; this.refresh(); break;
        case 'rsel': this.rsel = v; this.rclear = false; this.refresh(); break;
        case 'rclear': this.rclear = !this.rclear; this.refresh(); break;
        case 'cmd': this.cmdBack = this.cur; this.show('command'); break;
        case 'suptab': case 'supcraft': case 'supcarry': case 'supcrate': case 'supdon': if (supplyAct(this, a, v, app)) { if (a === 'supcarry' && ses.lobby.players.length) ses.updateMe(); this.refresh(); } break;
        case 'frgo': app.plazaCh = +v || 0; this.back = 'home'; this.show('plaza'); break;      // 第 15 項：到好友所在的頻道
        case 'frtab': case 'frcopy': case 'frclaim': case 'frgiftall': case 'frgift': case 'frto': case 'frsend': case 'frdel': case 'frdelok': case 'frfind': case 'fracc': case 'frdec': case 'frcan': case 'frmdel': case 'fcreq': case 'fcaccept':
          if (await postAct(this, a, v, app)) this.refresh(); break;
        case 'gtab': case 'gfemb': case 'gfcol': case 'gcreate': case 'gsearch': case 'gjoin': case 'gcancel': case 'gclaim': case 'gnedit': case 'gnotice': case 'gpost': case 'gpdel': case 'gsel': case 'gacc': case 'grej': case 'grole': case 'glead': case 'gkick': case 'gsemb': case 'gscol': case 'gsave': case 'gleave': case 'gleaveok':
          if (await guildAct(this, a, v, app)) this.refresh(); break;
        case 'memsel': this.memSel = this.memSel === +v ? null : +v; this.refresh(); break;
        case 'memoffer': { if (this.memBusy) break; const inp = this.el.querySelector('#memmsg'), msg = inp ? inp.value : ''; this.memBusy = true;
          memInfo.offer(msg).then((r) => { this.memBusy = false; this.memRes = r.ok ? (r.blocked ? 'blocked' : 'ok') : r.error === 'done_today' ? 'done' : 'fail'; if (r.ok) sfx('chest'); if (this.cur === 'memorial') this.refresh(); }); break; }
        case 'rtab': this.rtab = v; this.rpick = null; this.refresh(); break;
        case 'rper': this.rper = v; this.rpick = null; this.refresh(); break;
        case 'rpick': this.rpick = this.rpick === v ? null : v; this.refresh(); break;
        case 'wbgo': { const w = wbInfo.st; if (!w || !w.open) { this.app.toast('戰場還沒開放'); break; } if (w.boss.killed) { this.app.toast('這個時段的世界王已經被打倒了'); break; } this.app.startWB(); break; }
        case 'wbclaim': { const list = await wbInfo.claim(); if (!list.length) { this.app.toast('沒有可以領的獎勵'); break; } const r = save.wbClaim(list); this.wbGot = { list, r }; wbInfo.load(true).then(() => this.cur === 'wboss' && this.refresh()); this.refresh(); break; }
        case 'wbok': this.wbGot = null; this.refresh(); break;
        case 'wgo': this.worldBack = 'command'; this.il = null; this.show('world'); break;
        case 'rdiff': this.rdiff = +v; this.refresh(); break;
        case 'rclose': this.rsel = null; this.refresh(); break;
        case 'rall': this.rAll = !this.rAll; this.refresh(); break;
        case 'rgo': if (!IS_TEST || !STAGES[v] || !this.rOpen(v)) break;
          if (ses.party) { if (!ses.isHost()) break; if (!ses.canLaunch()) { app.toast('還有隊員沒按「準備」'); break; } ses.select(v, this.rdiff || 0); ses.launch(); break; }      // 大廳組隊：隊長選好關卡，全隊一起進
          ses.startSolo(); ses.select(v, this.rdiff || 0); ses.launch(); break;
        case 'solo': if (ses.party) ses.disband(); ses.startSolo(); this.tabFromSel(); this.show('lobby'); break;
        case 'host': if (ses.party) ses.disband(); app.toast('建立房間中…'); await ses.startHost(); this.tabFromSel(); this.show('lobby'); break;
        case 'join': { const code = (document.getElementById('code').value || '').trim(); if (code.length < 4) return app.toast('請輸入房號'); app.toast('連線中…'); if (ses.party) ses.disband(); await ses.join(code); if (ses.lobby.party && cloud.on) { this.back = 'home'; this.show('plaza'); break; } this.tabFromSel(); this.show('lobby'); break; }      // 加入的是大廳隊伍：直接進大廳
        case 'loadout': this.back = this.loBack = this.cur === 'lobby' ? 'lobby' : this.cur === 'world' || this.cur === 'region' ? this.cur : 'home'; this.show('loadout'); break;
        case 'lpick': if (save.isUnlocked(v)) { save.data.char = v; this.sel = v; save.write(); if (ses.lobby.players.length) ses.updateMe(); this.refresh(); } break;
        case 'ltab': this.ltab = v; this.refresh(); break;
        case 'roster': case 'gear': this.back = this.loBack = this.cur === 'lobby' ? 'lobby' : 'home'; this.show('loadout'); break;      // 舊的角色頁 / 裝備頁都併進角色頁
        case 'talents': this.back = this.cur; this.show('talents'); break;
        case 'evosel': save.setEvoSel(this.sel, v); sfx('click'); if (ses.lobby.players.length && this.sel === save.data.char) ses.updateMe(); this.refresh(); break;
        case 'subsel': if (!save.toggleSub(v)) app.toast('最多選 4 把'); else sfx('click'); if (ses.lobby.players.length) ses.updateMe(); this.refresh(); break;
        case 'gchar': save.data.char = v; save.write(); if (ses.lobby.players.length) ses.updateMe(); this.refresh(); break;
        case 'eqf': case 'eqsel': case 'eqwear': case 'equnwear': case 'eqlock': case 'eqenh': case 'eqrr': case 'eqsalv': case 'eqbulk': case 'eqtest': { const r = gearAct(a, v, this, app); if (r === 'me' && ses.lobby.players.length) ses.updateMe(); this.refresh(); break; }
        case 'gacha': gachaAct(v, app); sfx('chest'); this.refresh(); break;
        case 'back': if (this.cur === 'command' && this.cmdBack) { const b = this.cmdBack; this.cmdBack = null; this.show(b); break; } if (this.cur === 'region') { this.show('world'); break; } if (this.cur === 'world') { this.show(this.worldBack || 'home'); break; } if (this.back === 'plaza' && this.cur !== 'plaza') { this.show('plaza'); break; } if (this.cur === 'loadout' && this.loBack === 'plaza') { this.show('plaza'); break; } if (this.cur === 'loadout' && (this.back === 'world' || this.back === 'region')) { this.show(this.back); break; } if (this.cur === 'shop' && this.back === 'loadout') { this.back = this.loBack || 'home'; this.show('loadout'); break; } this.show(this.back === 'lobby' && ses.lobby.players.length ? 'lobby' : 'home'); break;
        case 'leave': ses.leave(); ses.lobby.players = []; this.show('home'); break;
        case 'tab': this.tab = +v; this.show('lobby'); break;
        case 'series': { const c0 = CHAPTERS.find((c) => (c.series || 1) === +v); if (c0) { this.tab = c0.id; this.show('lobby'); } break; }
        case 'vol': { const s = save.data.settings, cyc = [0, 0.2, 0.45, 0.8], i = cyc.findIndex((x) => x >= s[v] - 0.01); s[v] = cyc[(i + 1) % 4]; if (v === 'sfx') setVolume(s.sfx); else setMusicVolume(s.music); save.write(); this.refresh(); break; }
        case 'tpage': this.tpage = +v; this.refresh(); break;
        case 'node': if (ses.isHost()) { const cl = ses.lobby.cleared[v] || 0; ses.select(v, Math.min(ses.lobby.sel.diff, cl)); } break;
        case 'diff': if (ses.isHost()) ses.select(ses.lobby.sel.stage, +v); break;
        case 'ready': ses.updateMe(!ses.me().ready); break;
        case 'launch': ses.launch(); break;
        case 'copy': { const url = location.origin + location.pathname + '?room=' + ses.code + (NET_KIND === 'local' ? '&net=local' : ''); try { await navigator.clipboard.writeText(url); app.toast('已複製邀請連結'); } catch (e) { app.toast('房號：' + ses.code); } break; }
        case 'buy': if (save.unlock(v)) { app.toast('已解鎖 ' + CHARS[v].name); sfx('chest'); } else app.toast('金幣不足'); this.show('loadout'); break;
        case 'talent': if (save.buyTalent(v)) { sfx('levelup'); if (ses.lobby.players.length) ses.updateMe(); } else app.toast('金幣不足'); this.refresh(); break;
        case 'sheet': { const lb = document.createElement('div'); lb.className = 'lightbox'; lb.innerHTML = `<img src="assets/sheets/${v}.jpg" alt="">`; lb.onclick = () => lb.remove(); document.body.appendChild(lb); break; }
        case 'reset': if (confirm('確定要清除所有存檔進度嗎？\n（建議先到「存檔備份」匯出一份）')) { save.reset(); this.show('home'); } break;
        case 'shop': this.back = this.cur; this.show('shop'); break;
        case 'charmbuy': { const was = save.charmStar(v); if (save.buyCharm(v)) { sfx('chest'); app.toast(was ? `${CHARM[v].name} 升到 ${was + 1} 星` : `取得 ${CHARM[v].name}`); if (ses.lobby.players.length) ses.updateMe(); } else app.toast('金幣不足'); this.refresh(); break; }
        case 'charmset': save.setCharm(save.data.charmSel === v ? '' : v); if (ses.lobby.players.length) ses.updateMe(); this.refresh(); break;
        case 'shoptab': this.shopTab = v; this.show('shop'); if (v === 'skin') this.loadSkinPics(); break;
        case 'skinchar': this.sel = v; this.show('shop'); this.loadSkinPics(); break;
        case 'skinbuy': if (save.buySkin(v)) { sfx('chest'); app.toast('取得造型：' + SKIN[v].name); } else app.toast('金幣不足'); this.refresh(); break;
        case 'skinset': { const c = CHARS[this.sel] ? this.sel : save.data.char; save.setSkin(c, save.skinFor(c) === v ? '' : v); if (ses.lobby.players.length) ses.updateMe(); this.refresh(); break; }
        case 'wzoom': this.mapZoom = true; this.tab = (CHAPTERS.filter((c) => (c.series || 1) === +v).filter((c) => nodeOpen(c.nodes[0].id, ses.lobby.cleared || {})).pop() || CHAPTERS.find((c) => (c.series || 1) === +v)).id; this.show('lobby'); break;
        case 'wback': this.mapZoom = false; this.show('lobby'); break;
        case 'help': this.back = this.cur; this.show('help'); break;
        case 'htab': this.htab = v; this.refresh(); break;
        case 'goshop': this.back = 'loadout'; this.shopTab = v; this.show('shop'); if (v === 'skin') this.loadSkinPics(); break;
        case 'backup': this.back = 'home'; this.bkMsg = ''; this.acMsg = ''; this.acCode = ''; this.gMsg = ''; this.gConf = this.gOld = null; this.show('backup'); break;
        case 'plaza': this.back = 'home'; this.show('plaza'); break;
        case 'pq': this.fromPlaza(v); break;
        case 'bradd': if (save.branchAdd(save.data.char, +v.split(':')[0], +v.split(':')[1])) { sfx('click'); if (ses.lobby.players.length) ses.updateMe(); } this.refresh(); break;
        case 'testrank': if (save.testRank(v === '1')) { app.toast(v === '1' ? '測試：全角色等級已調滿' : '測試：等級已歸零'); if (ses.lobby.players.length) ses.updateMe(); } this.refresh(); break;
        case 'stadd': { const [id, n] = v.split(':'); if (save.statAdd(save.data.char, id, +n)) { sfx('click'); if (ses.lobby.players.length) ses.updateMe(); } this.refresh(); break; }
        case 'streset': save.statReset(save.data.char); if (ses.lobby.players.length) ses.updateMe(); this.refresh(); break;
        case 'brskill': save.setBranchSkill(save.data.char, +v); sfx('click'); if (ses.lobby.players.length) ses.updateMe(); this.refresh(); break;
        case 'brreset': save.branchReset(save.data.char); if (ses.lobby.players.length) ses.updateMe(); this.refresh(); break;
        case 'ggtest': case 'gcancel': case 'gkeep': case 'gold': case 'grestore': await googleAct(this, a, v, app); break;
        case 'accode': { if (!cloud.ready) { app.toast('尚未連上伺服器'); break; } const c = await cloud.makeCode(); this.acCode = c || ''; this.acMsg = c ? '' : '✗ 產生失敗，請稍後再試'; this.refresh(); break; }
        case 'accopy': { try { await navigator.clipboard.writeText(this.acCode); app.toast('引繼碼已複製'); } catch (e) { app.toast('無法自動複製，請手動抄下來'); } break; }
        case 'acredeem': {
          const code = (this.el.querySelector('#acin').value || '').trim();
          if (code.replace(/[^a-z0-9]/gi, '').length !== 16) { this.acMsg = '✗ 引繼碼是 16 個英數字'; this.refresh(); break; }
          if (!confirm('使用引繼碼後，這個瀏覽器目前的進度會被引繼過來的帳號取代。確定要繼續嗎？')) break;
          const err = await cloud.redeem(code); this.acMsg = err ? '✗ ' + err : '✓ 引繼完成，已切換到原本的帳號'; this.acCode = ''; this.sel = save.data.char; this.refresh(); break;
        }
        case 'bkcopy': {
          const code = save.exportCode(), ta = this.el.querySelector('#bkout');
          let ok = false;
          try { await navigator.clipboard.writeText(code); ok = true; } catch (e) { if (ta) { ta.focus(); ta.select(); try { ok = document.execCommand('copy'); } catch (e2) { /* noop */ } } }
          app.toast(ok ? '存檔碼已複製' : '無法自動複製，請手動全選上面的存檔碼再複製'); break;
        }
        case 'bkdl': {
          const d = new Date(), z = (n) => String(n).padStart(2, '0'), a2 = document.createElement('a');
          a2.href = URL.createObjectURL(new Blob([save.exportCode()], { type: 'text/plain' }));
          a2.download = `luhai-save-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.txt`;
          document.body.appendChild(a2); a2.click(); a2.remove(); setTimeout(() => URL.revokeObjectURL(a2.href), 2000);
          app.toast('已下載存檔檔案'); break;
        }
        case 'bkfile': this.el.querySelector('#bkfile').click(); break;
        case 'bkimport': this.importSave(this.el.querySelector('#bkin').value); break;
      }
    } catch (err) { app.toast(err.message || String(err)); }
  }
  // 匯入存檔：先解析給玩家看內容，確認後才覆蓋
  importSave(text) {
    const r = save.parseCode(text);
    if (!r.ok) { this.bkMsg = '✕ ' + r.err; this.bkIn = text; return this.show('backup'); }
    const i = r.info, cur = save.summary();
    const line = (x) => `${x.name || '（未命名）'}｜金幣 ${x.coins}｜最遠第 ${x.chapter || 1} 章（通關 ${x.cleared} 關）｜裝備 ${x.gear} 件｜進化武器 ${x.evos} 把`;
    if (!confirm(`要用這份存檔覆蓋目前的進度嗎？\n\n匯入的存檔：\n${line(i)}\n\n目前的進度（會被取代）：\n${line(cur)}`)) return;
    save.importCode(text);
    const st = save.data.settings; setVolume(st.sfx); setMusicVolume(st.music);
    this.sel = save.data.char; this.bkIn = ''; this.bkMsg = '✓ 匯入完成' + (DEV ? '（測試模式不會寫入瀏覽器，重新整理後會還原）' : '');
    this.app.toast('存檔已匯入'); this.show('backup');
  }
  // ───────── 選關畫面（重做中）：A = 世界地圖、B = 系列橫幅。兩版共用下方的關卡路線 ─────────
  mapPanel(ui, ch, serId, cleared, lb) {
    const NUM = '一二三四五六七八九', sr = SERIES.find((x) => x.id === serId), col = (x) => (x.el && EL[x.el] ? EL[x.el].color : x.id === 2 ? '#e0a45a' : '#ff5ab0');
    const chOf = (id) => CHAPTERS.filter((c) => (c.series || 1) === id), open = (id) => { const c0 = chOf(id)[0]; return !!c0 && nodeOpen(c0.nodes[0].id, cleared); };
    const prog = (id) => { let n = 0, t = 0; for (const c of chOf(id)) for (const nd of c.nodes) { t++; if (cleared[nd.id]) n++; } return [n, t]; };
    const art = (id) => (SER_ART[id] ? `background-image:linear-gradient(180deg,rgba(6,8,13,.25),rgba(6,8,13,.78)),url(assets/ui/series/s${id}.jpg)` : `background-image:linear-gradient(135deg,color-mix(in srgb,${col(SERIES.find((x) => x.id === id))} 28%,#0a0d14),#06080d 70%)`);
    const sw = '';
    // 關卡路線
    const px = (n) => 9 + n.pos[0] * 20.5, py = (n) => 20 + n.pos[1] * 26;
    let roads = '';
    for (const n of ch.nodes) for (const id of n.next) { const m = STAGES[id], on = cleared[n.id]; roads += `<line x1="${px(n)}%" y1="${py(n)}%" x2="${px(m)}%" y2="${py(m)}%" class="${on ? 'on' : ''}"/>`; }
    const nodes = ch.nodes.map((n) => {
      const cl = cleared[n.id] || 0, un = nodeOpen(n.id, cleared);
      const ic = `<img src="assets/ui/nodes/n_${un ? n.kind : 'lock'}.webp" alt="">`, stars = '★'.repeat(cl) + '☆'.repeat(3 - cl);
      const cls = `${un ? (cl ? 'cleared' : 'open') : 'locked'} ${n.id === lb.sel.stage ? 'sel' : ''} k-${n.kind}`, pos = `left:${px(n)}%;top:${py(n)}%;--c:${KIND_COL[n.kind]}`;
      return `<button class="rnode nmed ${cls}" style="${pos}" data-a="node" data-v="${n.id}"><div class="badge">${ic}</div><div class="nm"><b>${n.id}</b> ${n.name}</div><div class="stars">${stars}</div></button>`;
    }).join('');
    const tabs = chOf(serId).map((c) => `<button class="rtab ${c.id === this.tab ? 'on' : ''}" data-a="tab" data-v="${c.id}" ${nodeOpen(c.nodes[0].id, cleared) ? '' : 'disabled'}><i>第 ${c.id} 章</i>${c.name}</button>`).join('');
    // 每一章有自己的主視覺（assets/ui/chapter/c<章>.jpg）；圖還沒載到時底下墊著系列主視覺
    const chArt = `background-image:linear-gradient(180deg,rgba(6,8,13,.2),rgba(6,8,13,.72)),url(assets/ui/chapter/c${ch.id}.jpg),url(assets/ui/series/s${serId}.jpg)`;
    const route = `<div class="route" style="${chArt}"><div class="rktabs">${tabs}</div><svg>${roads}</svg>${nodes}<div class="intro">${ch.intro}</div></div>`;
    if (!this.mapZoom) {
      const marks = SERIES.map((x) => { const [n, t] = prog(x.id), un = open(x.id), [mx, my] = SER_POS[x.id] || [50, 50];
        return `<button class="wmark ${un ? '' : 'locked'} ${x.id === serId ? 'cur' : ''}" style="left:${mx}%;top:${my}%;--c:${col(x)}" data-a="wzoom" data-v="${x.id}" ${un ? '' : 'disabled'}>
          <div class="pin"><span>${un ? NUM[x.id - 1] : '🔒'}</span></div><div class="lab"><b>${x.name}</b><i>${un ? `${n} / ${t}${n === t ? ' ✓' : ''}` : '尚未開放'}</i></div></button>`; }).join('');
      return `<div class="panel mapwrap mapa"><div class="wframe"><div class="wworld" style="background-image:url(assets/ui/world.jpg)">${marks}</div></div><div class="whint">世界地圖<i>選擇要前往的區域</i></div></div>`;
    }
    const [n, t] = prog(serId);
    return `<div class="panel mapwrap mapa">${sw}
      <div class="zhead" style="--c:${col(sr)}"><button class="btn small ghost" data-a="wback">← 世界地圖</button><div><div class="sub">SERIES ${serId}・${sr.sub}</div><h2>系列${NUM[serId - 1]}　${sr.name}</h2></div>
        ${sr.el ? `<span class="tag" style="--c:${col(sr)}">${EL[sr.el].name}屬性</span>` : ''}<span class="dim" style="font-size:12px">通關 ${n} / ${t}</span></div>${route}</div>`;
  }
  // 造型預覽圖用到才載入：載好後重畫一次
  loadSkinPics() {
    const ch = CHARS[this.sel] ? this.sel : save.data.char, key = 'skin:' + ch;
    if (this._skinKey === key) return; this._skinKey = key;
    Promise.all(SKINS.map((s) => loadSet(ch, s.id))).then(() => { if (this.cur === 'shop' && this.shopTab === 'skin') this.refresh(); });
  }
  tabFromSel() { this.tab = STAGES[this.app.session.lobby.sel.stage].chapter; }

  // ───────── 主選單 ─────────
  // 正式上線後第一次打開：瀏覽器裡有舊版存檔、還沒有新存檔 → 問玩家要不要匯入（只問一次）
  offerLegacy() {
    if (this.legacyAsked) return; this.legacyAsked = true;
    const r = save.legacy(); if (!r) return;
    const i = r.info;
    setTimeout(() => {
      const ok = confirm(`發現舊版的存檔，要帶進新版嗎？\n\n${i.name || '（未命名）'}｜金幣 ${i.coins}｜通關 ${i.cleared} 關｜裝備 ${i.gear} 件｜進化武器 ${i.evos} 把\n\n・金幣、天賦、副武器、進化武器、御守、造型、通關紀錄原樣保留\n・熟練度依累積經驗換算成角色等級\n・舊的屬性裝備換成新制裝備，放進背包並穿在原本的角色身上\n・舊版存檔不會被刪除\n\n按「取消」就從頭開始（之後也可以用舊版匯出的存檔碼匯入）。`);
      if (!ok) { save.legacyDone(); return; }
      const info = save.importLegacy(); if (!info) return;
      const st = save.data.settings; setVolume(st.sfx); setMusicVolume(st.music);
      this.sel = save.data.char; this.app.toast('舊版存檔已匯入'); this.show('home');
    }, 300);
  }
  home() {
    this.offerLegacy();
    const room = new URLSearchParams(location.search).get('room') || '';
    const ids = CHAR_LIST.map((c) => c.id).filter(hasLook), heroes = ids.concat(ids).map((id) => P(id, 150)).join('');      // 排兩輪，跑馬燈才能無縫循環
    const st = save.data.settings, lv = (v) => (v <= 0 ? '關' : v < 0.3 ? '小' : v < 0.6 ? '中' : '大');
    return `<div class="page home">
      <div class="wallet coin gold">${save.data.coins}</div>
      <div class="heroes" style="--n:${ids.length}"><div class="belt">${heroes}</div></div>
      <div class="logo fire"><canvas class="flames"></canvas><span>LUHAI</span><small>倖存戰線</small></div>
      <div class="tagline">不被定義・不被束縛 ── 4 人連線合作倖存者</div>
      <div class="row"><input class="field" id="name" maxlength="12" value="${esc(save.data.name)}" placeholder="你的名字"></div>
      <div class="menu">
        ${cloud.on ? '<button class="btn wide plazabtn" data-a="plaza">進入據點大廳</button>' : ''}
        <button class="btn primary wide" data-a="solo">單人出擊</button>
        <button class="btn wide" data-a="host">建立房間（最多 4 人）</button>
        <input class="field" id="code" maxlength="5" placeholder="輸入房號" value="${esc(room)}" style="width:100%;text-transform:uppercase;letter-spacing:.2em">
        <button class="btn" data-a="join">加入房間</button>
        <button class="btn ghost" data-a="loadout">角色</button>
        ${IS_TEST ? '<button class="btn ghost testbtn" data-a="training">訓練場（測試）</button><button class="btn ghost testbtn" data-a="world">世界地圖（測試）</button>' : ''}
        <button class="btn ghost" data-a="shop">商城</button>
        <button class="btn ghost" data-a="help">遊戲說明</button>
        <button class="btn ghost" data-a="tut">新手教學</button>
        ${cloud.on ? `<button class="btn ghost" data-a="backup">帳號・存檔${googleReady() && !cloud.google ? '（綁定 Google）' : ''}</button>` : ''}
      </div>
      <div class="sound"><button class="btn small ghost" data-a="vol" data-v="music">♪ 音樂：${lv(st.music)}</button><button class="btn small ghost" data-a="vol" data-v="sfx">🔊 音效：${lv(st.sfx)}</button></div>
      <div class="foot">WASD / 方向鍵移動・自動攻擊・空白鍵 技能・Q 寶具　｜　<a data-a="backup" style="cursor:pointer;text-decoration:underline">存檔備份</a>　｜　<a data-a="reset" style="cursor:pointer;text-decoration:underline">清除存檔</a>　｜　© 2026 LUHAI 倖存戰線・版權所有</div>
    </div>`;
  }

  // ───────── 大廳 ─────────
  lobby() {
    const ses = this.app.session, lb = ses.lobby, host = ses.isHost(), me = ses.me();
    const st = STAGES[lb.sel.stage], ch = CHAPTERS.find((c) => c.id === this.tab), cleared = lb.cleared || {};
    const wantSets = [];      // 隊友穿的造型：頭像要等圖載好才畫得出來
    const slots = [0, 1, 2, 3].map((i) => {
      const p = lb.players[i];
      if (!p) return `<div class="slot empty">${ses.mode === 'solo' ? '' : '等待玩家加入…'}</div>`;
      const c = CHARS[p.charId] || CHARS.tingge;
      const cos = (p.bonus && p.bonus.cos) || '';
      if (cos) wantSets.push([c.id, cos]);
      return `<div class="slot" style="--c:${SLOT_COLORS[i]}"><i data-p="${c.id}" data-s="52" data-set="${cos}"></i><div><div class="nm">${esc(p.name)}${p.id === ses.myId ? '（你）' : ''}</div><div class="ch">${c.name}・${ROLES[c.role].name}　熟練 ${p.rank | 0}</div>${slotCfg(p)}</div>
        <div class="st" style="color:${p.away ? '#ff9a5a' : p.host ? 'var(--gold2)' : p.ready ? 'var(--green)' : 'var(--dim)'}">${p.away ? '暫離中' : p.host ? '房主' : p.ready ? '已準備' : '未準備'}</div></div>`;
    }).join('');
    { const key = wantSets.map((x) => x.join('_')).join(','); if (key && this._lobbySets !== key) { this._lobbySets = key; Promise.all(wantSets.map(([c, k]) => loadSet(c, k))).then(() => { if (this.cur === 'lobby') this.refresh(); }); } }
    const serId = ch.series || 1;
    const sers = SERIES.map((sr) => { const c0 = CHAPTERS.find((c) => (c.series || 1) === sr.id); return `<button class="sertab ${sr.id === serId ? 'on' : ''}" data-a="series" data-v="${sr.id}" ${c0 && nodeOpen(c0.nodes[0].id, cleared) ? '' : 'disabled'}><b>系列 ${'一二三四五六七八九'[sr.id - 1]}</b>　${sr.name}<i>${sr.sub}</i></button>`; }).join('');
    const tabs = CHAPTERS.filter((c) => (c.series || 1) === serId).map((c) => `<button class="chtab ${c.id === this.tab ? 'on' : ''}" data-a="tab" data-v="${c.id}" ${nodeOpen(c.nodes[0].id, cleared) ? '' : 'disabled'}>第 ${c.id} 章　${c.name}</button>`).join('');
    const px = (n) => 9 + n.pos[0] * 20.5, py = (n) => 15 + n.pos[1] * 28;
    let lines = '';
    for (const n of ch.nodes) for (const id of n.next) { const m = STAGES[id], on = cleared[n.id]; lines += `<line x1="${px(n)}%" y1="${py(n)}%" x2="${px(m)}%" y2="${py(m)}%" stroke="${on ? '#e2b53e' : '#3a4356'}" stroke-width="2" stroke-dasharray="${on ? '' : '5 5'}"/>`; }
    const nodes = ch.nodes.map((n) => {
      const cl = cleared[n.id] || 0, un = nodeOpen(n.id, cleared);
      return `<button class="node ${un ? (cl ? 'cleared' : 'open') : 'locked'} ${n.id === lb.sel.stage ? 'sel' : ''}" style="left:${px(n)}%;top:${py(n)}%;--c:${KIND_COL[n.kind]}" data-a="node" data-v="${n.id}">
        <div class="dia"><span>${NODE_KINDS[n.kind].glyph}</span></div><div class="nm">${n.id}　${n.name}</div><div class="stars">${'★'.repeat(cl)}${'☆'.repeat(3 - cl)}</div></button>`;
    }).join('');
    const maxDiff = Math.min(2, cleared[st.id] || 0);
    const diffs = DIFFS.map((d, i) => `<button class="${i === lb.sel.diff ? 'on' : ''}" data-a="diff" data-v="${i}" ${i > maxDiff || !host ? 'disabled' : ''}>${d.name}</button>`).join('');
    const pool = st.pool.map((p) => ENEMIES[p[0]].name).join('、');
    const first = (cleared[st.id] || 0) <= lb.sel.diff;
    const allReady = ses.canLaunch();
    return `<div class="page">
      <div class="topbar"><button class="btn small ghost" data-a="leave">← 離開</button><div class="title">${ses.mode === 'solo' ? '單人出擊' : '作戰大廳'}</div><div class="sp"></div><div class="coin gold" style="font-weight:700">${save.data.coins}</div>
        <button class="btn small" data-a="loadout">角色</button><button class="btn small" data-a="shop">商城</button><button class="btn small ghost" data-a="help">說明</button></div>
      <div class="lobby-grid ${!this.mapZoom && host ? 'world' : ''}">
        <div class="panel party">${ses.mode !== 'solo' ? `<div class="roomcode"><div class="sub">ROOM CODE</div><b>${ses.code}</b><div><button class="btn small ghost" data-a="copy" style="margin-top:6px">複製邀請連結</button></div></div>` : ''}${slots}
          ${ses.mode !== 'solo' ? '<div class="dim" style="font-size:11px;line-height:1.6">把房號或邀請連結傳給朋友即可加入。房主的瀏覽器就是主機，請保持分頁開啟。</div>' : ''}</div>
        ${this.mapPanel('a', ch, serId, cleared, lb)}
        <div class="panel info scroll">
          <div><span class="tag" style="--c:${KIND_COL[st.kind]}">${NODE_KINDS[st.kind].name}</span> <span class="sub">${st.id}</span></div>
          <h3>${st.name}</h3>
          <canvas class="topo" id="topo"></canvas>
          <div class="dim" style="font-size:11px">關卡拓樸：依序淨化區域，閘門才會開啟（虛線＝需要先完成其他區域）</div>
          <div>${st.objs.map((o, i) => `<div class="obj"><span class="glyph sm" style="--c:var(--gold2)">${i + 1}</span>${objLine(o)}</div>`).join('')}</div>
          <div class="dim" style="font-size:12px">出沒：${pool}</div>
          <div class="diffs">${diffs}</div>
          <div style="font-size:13px">通關獎勵 <b class="coin gold">${Math.round(st.coins * DIFFS[lb.sel.diff].reward * (first ? 2 : 1))}</b>${first ? ' <span class="tag" style="--c:var(--green)">首次通關 ×2</span>' : ''}</div>
          <div style="margin-top:auto;display:flex;flex-direction:column;gap:8px">
            ${host ? `<button class="btn primary" data-a="launch" ${allReady ? '' : 'disabled'}>${allReady ? '出　擊' : '等待隊友準備…'}</button>` : `<button class="btn ${me && me.ready ? '' : 'primary'}" data-a="ready">${me && me.ready ? '取消準備' : '準　備'}</button><div class="dim" style="font-size:11px;text-align:center">由房主選擇關卡並開始</div>`}
          </div>
        </div>
      </div></div>`;
  }
  // 關卡內拓樸示意圖
  drawTopo() {
    const cv = document.getElementById('topo'); if (!cv) return;
    const st = STAGES[this.app.session.lobby.sel.stage], lay = LAYOUTS[st.layout], dpr = Math.min(2, devicePixelRatio || 1);
    const w = cv.clientWidth, h = cv.clientHeight; cv.width = w * dpr; cv.height = h * dpr;
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    let mx = 0, my = 0; for (const z of lay.zones) { mx = Math.max(mx, z.c[0]); my = Math.max(my, z.c[1]); }
    const cw = Math.min(70, (w - 20) / (mx + 1)), chh = Math.min(42, (h - 12) / (my + 1));
    const ox = (w - cw * (mx + 1)) / 2, oy = (h - chh * (my + 1)) / 2;
    const pos = {}; for (const z of lay.zones) pos[z.id] = [ox + (z.c[0] + 0.5) * cw, oy + (z.c[1] + 0.5) * chh];
    for (const [a, b, req] of lay.links) { g.strokeStyle = req ? '#e2b53e' : '#5a6478'; g.lineWidth = 3; g.setLineDash(req ? [4, 4] : []); g.beginPath(); g.moveTo(...pos[a]); g.lineTo(...pos[b]); g.stroke(); }
    g.setLineDash([]);
    let n = 0;
    for (const z of lay.zones) {
      const kind = z.kind || 'combat', [x, y] = pos[z.id];
      const col = kind === 'start' ? '#5dff9d' : kind === 'final' ? (st.kind === 'boss' ? '#ff5a6b' : '#ff3d8b') : kind === 'treasure' ? '#ffd76b' : '#2de2e6';
      const bw = kind === 'final' ? cw * 0.74 : cw * 0.6, bh = kind === 'final' ? chh * 0.78 : chh * 0.64;
      g.fillStyle = '#0b0e15'; g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath(); g.roundRect(x - bw / 2, y - bh / 2, bw, bh, 4); g.fill(); g.stroke();
      g.fillStyle = col; g.font = '700 11px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(kind === 'start' ? '起點' : kind === 'treasure' ? '寶' : kind === 'final' ? (st.kind === 'boss' ? '首領' : '終點') : String(++n), x, y + 0.5);
    }
  }

  // ───────── 角色頁（內部名稱 loadout）：一個角色的所有配置都在這一頁（角色 / 武器 / 裝備 / 御守 / 造型）─────────
  // 數值面板：目前配置下的實際數值；括號是比「什麼都沒配」多了多少；剛變動的項目會標出這一下的變化
  statPanel(cid) {
    const now = previewStats(cid, save.bonusFor(cid)), base = previewStats(cid, {});
    const prev = this._ps && this._ps.cid === cid ? this._ps.v : null, chg = this._psChg && this._psChg.cid === cid ? this._psChg.d : {};
    if (prev) { const d = {}; let any = false; for (const k in now) if (typeof now[k] === 'number' && Math.abs(now[k] - prev[k]) > 1e-6) { d[k] = now[k] - prev[k]; any = true; } if (any) { this._psChg = { cid, d }; Object.keys(chg).forEach((k) => delete chg[k]); Object.assign(chg, d); } }
    this._ps = { cid, v: now };
    const P = (v) => Math.round(v * 1000) / 10 + '%', N = (v) => String(Math.round(v * 10) / 10), S = (v) => N(v) + ' 秒';
    // [key, 名稱, 格式, 越低越好]
    const rows = [
      ['dps', '武器秒傷', N], ['hit', '武器單發', N], ['dmg', '傷害倍率', P], ['haste', '攻擊速度', P], ['crit', '暴擊率', P], ['critDmg', '暴擊傷害', P],
      ['area', '攻擊範圍', P], ['dot', '持續傷害', P], ['boss', '對首領精英', P], ['skillCd', '技能冷卻', S, 1], ['ult', '寶具充能', P],
      ['hp', '生命', N], ['armor', '護甲', N], ['regen', '每秒回復', N], ['dr', '減傷', P], ['dodge', '閃避', P], ['speed', '移動速度', N], ['drop', '掉寶加成', P], ['coin', '金幣加成', P],
    ];
    const cell = ([k, name, fm, low]) => {
      const v = now[k], d0 = v - base[k], dc = chg[k];
      const sign = (d) => (d > 0 ? '+' : '−') + fm(Math.abs(d));
      return `<div class="pst ${dc ? 'chg' : ''}"><span>${name}</span><b>${fm(v)}</b>${dc ? `<em class="${(dc > 0) !== !!low ? 'up' : 'dn'}">${sign(dc)}</em>` : Math.abs(d0) > 1e-6 ? `<u>${sign(d0)}</u>` : '<u></u>'}</div>`;
    };
    return `<div class="pstats"><div class="psthead"><b>角色數值</b><span class="dim">開場狀態・${now.weapon} 1 級・技能：${now.skill}</span></div><div class="pstgrid">${rows.map(cell).join('')}</div><div class="dim pstnote">灰字是配點與裝備帶來的總加成；亮色是剛才那一下的變化。秒傷是對單一目標的估算。</div></div>`;
  }

  loadout() {
    const cid = CHARS[save.data.char] ? save.data.char : 'tingge', c = CHARS[cid], col = ROLES[c.role].color, tab = this.ltab || 'weapon';
    this.sel = cid;
    const sum = save.gearSum(cid), cos = save.skinFor(cid), look = cos || '';
    const w = WEAPONS[c.weapon], rank = save.rank(cid), need = MASTERY.need(rank), xp = save.charXp(cid);
    const pct = (x) => Math.round(x * 100) + '%', stars = (n, max = MAX_STAR) => `<span class="gst">${'★'.repeat(n)}${'☆'.repeat(max - n)}</span>`;
    // 要顯示的造型圖用到才載入：載好後重畫一次
    { const want = (tab === 'skin' ? SKINS.filter((x) => save.skinOwned(x.id)).map((x) => x.id) : []).concat(look ? [look] : []), key = cid + ':' + want.join(',');
      if (want.length && this._loKey !== key) { this._loKey = key; Promise.all(want.map((k) => loadSet(cid, k))).then(() => { if (this.cur === 'loadout') this.refresh(); }); } }
    // 左：角色清單
    const chars = Object.keys(ROLES).map((r) => `<div class="role-h" style="--c:${ROLES[r].color}">${ROLES[r].name}</div><div class="lchars">${CHAR_LIST.filter((x) => x.role === r && save.isUnlocked(x.id)).map((x) => `<button class="lchar ${x.id === cid ? 'on' : ''}" style="--c:${ROLES[r].color}" data-a="lpick" data-v="${x.id}">${P(x.id, 56)}<span>${x.name}</span></button>`).join('')}</div>`).join('');
    // 中：預覽與目前配置
    const evoId = save.evoSel(cid), cm = save.charmEquipped();
    const chip = (label, val, color, to) => `<button class="lchip ${val ? '' : 'none'}" style="--c:${color || 'var(--line)'}" data-a="ltab" data-v="${to}"><i>${label}</i><b>${val || '未設定'}</b></button>`;
    const mid = `<div class="lprev" style="--c:${col}">
        <div class="lstage"><i data-p="${cid}" data-s="210" data-set="${look}"></i>${cm ? `<img class="lcharm" src="assets/fx/charm_${cm[0]}.webp" alt="">` : ''}</div>
        <div class="sub">${c.en}</div><h2>${c.name}</h2>
        <div><span class="tag" style="--c:${col}">${ROLES[c.role].name}</span> <span class="tag">${c.cls}</span></div>
        <div style="width:100%"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px"><span>等級 <b style="color:var(--teal)">Lv ${rank + 1}</b> <span class="dim">/ ${LEVEL_CAP}</span></span><span class="dim">${rank >= MASTERY.maxRank ? 'MAX' : xp + ' / ' + need}</span></div><div class="bar"><i style="width:${rank >= MASTERY.maxRank ? 100 : xp / need * 100}%"></i></div></div>
        ${this.statPanel(cid)}
        <div class="lchips">
          ${chip('武器', evoId && WEAPONS[evoId] ? WEAPONS[evoId].name : w.name, evoId ? 'var(--gold2)' : '#2de2e6', 'weapon')}
          ${chip('裝備', sum.n ? `${sum.n} 件${sum.acc ? '・' + EL[sum.acc].name + '屬性' : ''}${sum.setOn.length ? '・' + SET[sum.setOn[sum.setOn.length - 1][0]].name : ''}` : '', sum.acc ? EL[sum.acc].color : '#c9ced8', 'gear')}
          ${chip('御守', cm ? `${CHARM[cm[0]].name} ${'★'.repeat(cm[1])}` : '', cm ? CHARM[cm[0]].color : '', 'charm')}
          ${chip('造型', cos ? SKIN[cos].name : '原造型', cos ? '#3df2d2' : '#8f9ab2', 'skin')}
        </div>
        ${c.quote ? `<div class="quote" style="width:100%;text-align:left">「${c.quote}」</div>` : ''}
        <div class="dim" style="font-size:11.5px;line-height:1.6;text-align:left">${c.desc}</div>
        ${c.sheet ? `<img class="sheet-thumb" src="assets/sheets/${cid}.jpg" data-a="sheet" data-v="${cid}" alt="${c.name} 設定圖">` : ''}
        <div class="dim" style="font-size:11px">左邊選到的角色就是出戰角色</div></div>`;
    // 右：分頁
    const tabs = [['weapon', '武器'], ['stat', '素質' + (save.statLeft(cid) ? ' •' : '')], ['branch', '分支' + (BRANCHES[cid] && save.branchLeft(cid) ? ' •' : '')], ['gear', '裝備'], ['charm', '御守'], ['skin', '造型']].map(([v, n]) => `<button class="chtab ${tab === v ? 'on' : ''}" data-a="ltab" data-v="${v}">${n}</button>`).join('');
    let body = '';
    if (tab === 'stat') {
      const al = save.stats(cid), left = save.statLeft(cid), rank = save.rank(cid), total = statPoints(rank);
      body = `<div class="brhead"><div>素質點數　<b class="gold">${left}</b> / ${total}　<span class="dim">每升一級 +3 點・單項上限 ${STAT_CAP}</span></div><span class="brbtns">${IS_TEST ? `<button class="btn small testbtn" data-a="testrank" data-v="${rank >= LEVEL_CAP - 1 ? 0 : 1}">測試：${rank >= LEVEL_CAP - 1 ? '等級歸零' : '全角色等級調滿'}</button>` : ''}<button class="btn small ghost" data-a="streset" ${total - left ? '' : 'disabled'}>重置（免費）</button></span></div>
        <div class="stlist">${STATS.map((s) => { const n = al[s.id], can = left > 0 && n < STAT_CAP; return `<div class="strow" style="--c:${s.color}">
          <div class="stname"><i>${s.glyph}</i><div><b>${s.name}</b><span>每點：${s.desc}</span></div></div>
          <div class="stbar"><div class="stfill" style="width:${n / STAT_CAP * 100}%"></div>${s.ms.map((m, i) => `<em class="${n >= (i + 1) * MILESTONE ? 'on' : ''}" style="left:${(i + 1) * MILESTONE / STAT_CAP * 100}%" title="${m[0]}"></em>`).join('')}<b>${n}</b></div>
          <div class="stbtn"><button class="btn small" data-a="stadd" data-v="${s.id}:1" ${can ? '' : 'disabled'}>+1</button><button class="btn small" data-a="stadd" data-v="${s.id}:5" ${can ? '' : 'disabled'}>+5</button></div>
          <div class="stms">${s.ms.map((m, i) => `<span class="${n >= (i + 1) * MILESTONE ? 'on' : ''}"><u>${(i + 1) * MILESTONE} 點</u> <b>${m[0]}</b>：${m[1]}</span>`).join('')}</div>
        </div>`; }).join('')}</div>
        <div class="dim" style="font-size:12px;padding:6px 2px">素質點每隻角色各自計算。每項每累積 ${MILESTONE} 點會獲得一個里程碑效果。隨時能免費重置。</div>`;
    } else if (tab === 'branch') {
      const br = BRANCHES[cid], al = save.branch(cid), left = save.branchLeft(cid), rank = save.rank(cid), total = branchPoints(rank);
      const TYPE_COL = { 輸出: '#e2574c', 範圍: '#ff9a3c', 控場: '#5ab8ff', 坦: '#9aa7b8', 召喚: '#b56bff', 支援: '#5dff9d', 機動: '#2de2e6' };
      const KIND = { b: '基礎', x: '專屬', s: '流派', a: '進階', m: '極意' }, ssel = save.branchSkillSel(cid), hasSk = br && br.some((b) => b.skill);
      const skbox = (b, i) => { if (!b.skill) return ''; const spent = al[i].reduce((x, y) => x + y, 0), ok = spent >= SKILL_REQ, on = ok && ssel === i;
        return `<div class="brskill ${on ? 'on' : ''} ${ok ? '' : 'lock'}"><div>${icon('skills/' + b.skill.id, '技', '#2de2e6', 'brsk-ic')}<b>${b.skill.name}</b><u>冷卻 ${b.skill.cd} 秒</u></div><span>${b.skill.desc}</span>${on ? '<em>使用中</em>' : ok ? `<button class="btn small" data-a="brskill" data-v="${i}">換成這招</button>` : `<em class="dim">再投入 ${SKILL_REQ - spent} 點解鎖</em>`}</div>`; };
      const node = (b, i, n, k) => {
        const lv = al[i][k], spent = al[i].reduce((x, y) => x + y, 0), open = brOpen(b, al[i], k, rank), full = lv >= n.max, can = open && !full && left > 0;
        const txt = !lv ? n.desc(1) : full ? n.desc(lv) : `${n.desc(lv)}<em>下一級：${n.desc(lv + 1)}</em>`;
        return `<button class="brnode k${n.kind} ${lv ? 'on' : ''} ${full ? 'full' : ''} ${can ? 'next' : ''} ${open ? '' : 'lock'}" ${can ? `data-a="bradd" data-v="${i}:${k}"` : 'disabled'}>
          <i>${KIND[n.kind]}</i><div><b>${n.name}<u>${lv} / ${n.max}</u></b><span>${open ? txt : `${n.lv && rank + 1 < n.lv ? `角色 ${n.lv} 級開放` : n.kind === 'm' && (al[i][6] | 0) < 3 ? '流派節點點滿後開放' : `這條分支再投入 ${n.req - (spent - lv)} 點後開放`}<em>${n.desc(1)}</em>`}</span><s>${Array.from({ length: n.max }, (_, x) => `<q class="${x < lv ? 'on' : ''}"></q>`).join('')}</s></div></button>`;
      };
      body = !br ? '<div class="dim" style="padding:20px">這隻角色的打法分支還在製作中。</div>' : `
        <div class="brhead"><div>分支點數　<b class="gold">${left}</b> / ${total}　<span class="dim">${rank + 1 < LEVEL_CAP ? '每升一級得 1 點' : '已取得全部點數'}</span></div><span class="brbtns">${IS_TEST ? `<button class="btn small testbtn" data-a="testrank" data-v="${rank >= LEVEL_CAP - 1 ? 0 : 1}">測試：${rank >= LEVEL_CAP - 1 ? '等級歸零' : '全角色等級調滿'}</button>` : ''}${IS_TEST ? '<button class="btn small testbtn" data-a="training">到訓練場試招</button>' : ''}<button class="btn small ghost" data-a="brreset" ${total - left ? '' : 'disabled'}>重置（免費）</button></span></div>
        ${hasSk ? `<div class="brskbar">空白鍵技能：<b>${ssel >= 0 ? br[ssel].skill.name : c.skill.name}</b>${ssel >= 0 ? `　<button class="btn small ghost" data-a="brskill" data-v="-1">改回原本的「${c.skill.name}」</button>` : '　<span class="dim">在一條分支投入 ' + SKILL_REQ + ' 點，就能換成那條分支的技能</span>'}</div>` : ''}
        <div class="brgrid">${br.map((b, i) => { const spent = al[i].reduce((x, y) => x + y, 0); return `<div class="brcol" style="--c:${TYPE_COL[b.type] || 'var(--gold)'}">
          <div class="brname"><b>${b.name}</b><span class="tag" style="--c:${TYPE_COL[b.type] || 'var(--gold)'}">${b.type}</span></div>
          <div class="dim brdesc">${b.desc}</div>
          <div class="brprog"><div style="width:${spent / BRANCH_MAX * 100}%"></div><span>${spent} / ${BRANCH_MAX}</span></div>
          ${skbox(b, i)}
          ${b.nodes.map((n, k) => node(b, i, n, k)).join('')}
        </div>`; }).join('')}</div>
        <div class="dim" style="font-size:12px;padding:4px 2px">每點一下加一級。基礎節點可以直接點；專屬與流派節點要在同一條分支投入足夠點數才會開放；進階 70 級、極意 90 級開放。滿級 ${LEVEL_CAP} 點，三條分支全部點滿要 ${BRANCH_MAX * 3} 點，不同分支可以混著點，隨時能免費重置。</div>`;
    } else if (tab === 'weapon') {
      body = `<div class="kit">${icon('icons/w_' + w.id, w.glyph, col)}<div><b>${w.name}</b>　<span class="dim">專屬武器・自動攻擊</span><ul class="lvlist">${w.lv.map((l, i) => `<li data-l="${i + 2}">${l[0]}</li>`).join('')}</ul></div></div>
        ${evoKit(w, cid)}
        ${(w.branch || []).map((bid) => { const bw = WEAPONS[bid]; return `<div class="kit">${icon('icons/w_' + bid, bw.glyph, '#ff8a5a')}<div><b>${bw.name}</b>　<span class="dim">路線分支（二選一）</span><br>${bw.branchDesc}<ul class="lvlist">${bw.lv.map((l, i) => `<li data-l="${i + 2}">${l[0]}</li>`).join('')}</ul></div></div>${evoKit(bw, cid)}`; }).join('')}
        <div class="kit">${icon('skills/' + c.skill.id, '技', '#2de2e6')}<div><b>${c.skill.name}</b>　<span class="dim">冷卻 ${c.skill.cd} 秒</span><br>${c.skill.desc}</div></div>
        <div class="kit">${icon('skills/' + c.ult.id, '寶', 'var(--gold2)')}<div><b>${c.ult.name}</b>　<span class="dim">寶具・擊殺充能</span><br>${c.ult.desc}</div></div>
        ${subPanel()}`;
    } else if (tab === 'gear') {
      body = gearTab(cid, this);
    } else if (tab === 'charm') {
      const sel = save.data.charmSel, own = CHARMS.filter((x) => save.charmStar(x.id) > 0);
      body = `<div class="lnote"><span>御守全角色共用，出戰時帶 1 個。這裡只列出已經擁有的；購買和升星請到商城。</span><button class="btn small" data-a="goshop" data-v="charm">前往商城</button></div>
        ${own.length ? `<div class="lcards">${own.map((x) => { const st = save.charmStar(x.id), on = sel === x.id;
          return `<div class="lcard ${on ? 'on' : ''}" style="--c:${x.color}"><img src="assets/fx/charm_${x.id}.webp" alt=""><div class="lt"><b>${x.name}</b> ${stars(st, CHARM_MAX)}<div class="ds">${charmDesc(x.id, st)}</div></div>
            <div class="la"><button class="btn small ${on ? 'primary' : ''}" data-a="charmset" data-v="${x.id}">${on ? '裝備中（點擊取下）' : '裝備'}</button></div></div>`; }).join('')}</div>`
          : '<div class="lempty">還沒有御守。打倒各系列的首領有機率掉落，也可以到商城用金幣購買。</div>'}`;
    } else {
      const own = SKINS.filter((x) => save.skinOwned(x.id));
      const card = (id, name, sub, act) => `<div class="lskin ${cos === id ? 'on' : ''}"><div class="pic">${id === '' || SPRITE_SHEETS[cid + '_' + id] ? `<i data-p="${cid}" data-s="112" data-set="${id || (sum.set || '-')}"></i>` : '<span class="dim">製作中</span>'}</div><b>${name}</b>${sub ? `<i>${sub}</i>` : ''}${act}</div>`;
      body = `<div class="lnote"><span>造型是純外觀，買過的全角色都能穿，每個角色各自決定穿哪一套。這裡只列出已經擁有的；其他款式請到商城。</span><button class="btn small" data-a="goshop" data-v="skin">前往商城</button></div>
        <div class="lskins">
        ${card('', sum.set ? EL[sum.set].set : '原造型', sum.set ? '套裝外觀' : '', `<button class="btn small ${cos ? '' : 'primary'}" data-a="skinset" data-v="${cos}" ${cos ? '' : 'disabled'}>${cos ? '換回' : '穿著中'}</button>`)}
        ${own.map((x) => { const on = cos === x.id; return card(x.id, x.name, '', `<button class="btn small ${on ? 'primary' : ''}" data-a="skinset" data-v="${x.id}">${on ? '穿著中' : '穿上'}</button>`); }).join('')}</div>
        ${own.length ? '' : '<div class="lempty">還沒有造型，可以到商城看看。</div>'}`;
    }
    return `<div class="page">
      <div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">角色</div><div class="dim" style="font-size:12px">選角色，然後在右邊調整武器、裝備、御守和造型</div><div class="sp"></div><div class="coin gold" style="font-weight:700">${save.data.coins}</div></div>
      <div class="lo-grid">
        <div class="panel lo-chars scroll">${chars}</div>
        <div class="panel lo-mid scroll">${mid}</div>
        <div class="panel lo-right"><div class="chtabs" style="padding:0 0 8px">${tabs}</div><div class="lo-body scroll">${body}</div></div>
      </div></div>`;
  }

  // ───────── 天賦 ─────────
  // ───────── 商城 ─────────
  shop() {
    if (this.shopTab === 'skin') return this.shopSkins();
    if (this.shopTab === 'gacha') return `<div class="page"><div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">商城</div><div class="sp"></div><div class="coin gold" style="font-weight:700">${save.data.coins}</div></div>
      <div class="chtabs" style="padding:0 0 0 2px"><button class="chtab" data-a="shoptab" data-v="charm">御守</button><button class="chtab" data-a="shoptab" data-v="skin">造型</button><button class="chtab on" data-a="shoptab" data-v="gacha">裝備轉蛋</button></div>
      <div class="scroll">${gachaTab()}</div></div>`;
    const sel = save.data.charmSel, coins = save.data.coins;
    const cards = CHARMS.map((c) => {
      const st = save.charmStar(c.id), max = st >= CHARM_MAX, cost = save.charmCost(c.id), on = sel === c.id;
      const stars = '★'.repeat(st) + '☆'.repeat(CHARM_MAX - st);
      return `<div class="shopc panel ${on ? 'on' : ''} ${st ? '' : 'locked'}" style="--c:${c.color}">
        <div class="pic"><img src="assets/fx/charm_${c.id}.webp" alt="" onerror="this.style.visibility='hidden'"></div>
        <div class="nm">${c.name}</div><div class="stars">${stars}</div>
        <div class="ds">${st ? charmDesc(c.id, st) : charmDesc(c.id, 1)}</div>
        ${st && !max ? `<div class="nx">下一星：${charmDesc(c.id, st + 1)}</div>` : ''}
        <div class="acts">
          ${on ? '<span class="tag" style="--c:var(--gold2)">裝備中</span>' : st ? '<span class="dim" style="font-size:11px">已擁有</span>' : ''}
          ${max ? '<span class="dim">已滿星</span>' : `<button class="btn small" data-a="charmbuy" data-v="${c.id}" ${coins < cost ? 'disabled' : ''}>${st ? '升星' : '購買'} <span class="coin">${cost}</span></button>`}
        </div></div>`;
    }).join('');
    return `<div class="page">
      <div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">商城</div><div class="dim" style="font-size:12px">御守：出戰時帶 1 個，全角色共用。重複購買或首領掉落都會升星。買了之後到「角色」頁裝備</div><div class="sp"></div><div class="coin gold" style="font-weight:700">${coins}</div></div>
      <div class="chtabs" style="padding:0 0 0 2px"><button class="chtab on" data-a="shoptab" data-v="charm">御守</button><button class="chtab" data-a="shoptab" data-v="skin">造型</button><button class="chtab" data-a="shoptab" data-v="gacha">裝備轉蛋</button></div>
      <div class="shopgrid scroll">${cards}</div></div>`;
  }
  shopSkins() {
    const coins = save.data.coins, ch = CHARS[this.sel] ? this.sel : save.data.char, cur = save.skinFor(ch);
    const cards = SKINS.map((s) => {
      const own = save.skinOwned(s.id), ready = !!SPRITE_SHEETS[ch + '_' + s.id], sale = skinOnSale(s), on = cur === s.id;
      return `<div class="shopc skinc panel ${on ? 'on' : ''}" style="--c:${s.brand ? '#e9e2cf' : s.limited ? '#ff6a6a' : '#3df2d2'}">
        <div class="pic big">${ready ? `<i data-p="${ch}" data-s="150" data-set="${s.id}"></i>` : '<span class="dim">這個角色的圖還在畫</span>'}</div>
        <div class="nm">${s.name}</div>
        ${s.limited ? `<div class="nx" style="color:#ff9a9a">${saleText(s)}</div>` : ''}
        <div class="acts">
          ${own ? `<span class="tag" style="--c:${on ? 'var(--gold2)' : 'var(--teal)'}">${on ? '已擁有・穿著中' : '已擁有'}</span>`
            : sale ? `<button class="btn small" data-a="skinbuy" data-v="${s.id}" ${coins < s.price ? 'disabled' : ''}>購買 <span class="coin">${s.price}</span></button>` : '<span class="dim">目前未販售</span>'}
        </div></div>`;
    }).join('');
    const chars = CHAR_LIST.filter((c) => save.isUnlocked(c.id)).map((c) => `<button class="chtab ${c.id === ch ? 'on' : ''}" data-a="skinchar" data-v="${c.id}">${c.name}</button>`).join('');
    return `<div class="page">
      <div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">商城</div><div class="dim" style="font-size:12px">造型：純外觀，買一次全角色都能穿。上方選角色可以預覽；買了之後到「角色」頁穿上</div><div class="sp"></div><div class="coin gold" style="font-weight:700">${coins}</div></div>
      <div class="chtabs" style="padding:0 0 0 2px"><button class="chtab" data-a="shoptab" data-v="charm">御守</button><button class="chtab on" data-a="shoptab" data-v="skin">造型</button><button class="chtab" data-a="shoptab" data-v="gacha">裝備轉蛋</button></div>
      <div class="chtabs skinchars scroll" style="padding:0 0 0 2px">${chars}</div>
      <div class="shopgrid scroll">${cards}</div></div>`;
  }
  // ───────── 遊戲說明 ─────────
  // ───────── 正式版：世界地圖（測試中）─────────
  //   系統 TAG 眼中的地圖：沒打到的區域蓋著黑霧只露輪廓；打倒區域首領，那區的標籤塔倒下、據點的空白擴大一圈。
  world() {
    const done = regionsCleared(), last = done.length ? done[done.length - 1] : 0;
    if (!this.il) {                                                    // 該播的劇情過場自動播
      if (!save.data.seen.prologue) this.il = { key: 'prologue', i: 0 };
      else if (last && INTERLUDES['end' + last] && !save.data.seen['end' + last]) this.il = { key: 'end' + last, i: 0 };
    }
    const n = done.length - (this.il && this.il.key === 'end' + last && !this.il.replay ? 1 : 0), bw = n >= 10 ? 240 : 5 + n * 5, grow = this.wGrow; this.wGrow = 0;
    const regs = WORLD.map((w) => {
      const clr = done.includes(w.id), known = regionKnown(w.id), next = !clr && known, wr = world.reg(w.id), front = world.st && !world.open(w.id), st = clr ? 'clr' : w.ready && !front ? 'open' : 'lock';
      const gtag = !world.st ? '' : front ? '<em class="wgl">全服封鎖中</em>' : wr && wr.conquered ? '<em class="wgl ok">全服已攻克</em>' : wr ? `<em class="wgl"><span style="width:${world.pct(w.id)}%"></span>全服 ${world.pct(w.id)}%</em>` : '';
      const fog = clr || w.ready ? '' : `<div class="wfog" style="left:${w.pos[0]}%;top:${w.pos[1]}%;width:${w.fog}%"></div>`;
      const stamp = clr ? `<div class="wtorn" style="left:${w.pos[0]}%;top:${w.pos[1] - 7}%">標籤已撕下</div>` : '';
      return fog + stamp + `<button class="wreg ${st}${next ? ' next' : ''}" style="left:${w.pos[0]}%;top:${w.pos[1]}%;--c:${w.col}" data-a="wreg" data-v="${w.id}">
        <i>${w.id}</i><b>${known ? esc(w.name) : '？？？'}</b><small>Lv ${w.lv[0]}～${w.lv[1]}${clr ? '・已解放' : !w.ready ? (next ? '・下一站' : '') : ''}</small>${gtag}</button>`;
    }).join('');
    const base = `<div class="wbase${grow ? ' grow' : ''}" style="left:${BASE_POS[0]}%;top:${BASE_POS[1]}%;width:${bw}%;--from:${((bw - 5) / bw).toFixed(3)}"><span>UNTAG 據點</span></div>`;
    const seenIl = Object.keys(INTERLUDES).filter((k) => save.data.seen[k]);
    return `<div class="page world">
      <div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">世界地圖</div><div class="dim" style="font-size:12px">UNTAG 的作戰地圖。沿著系統處理廢棄物的路線，從下城區被丟出去，再一路打回正中央的系統核心。</div><div class="sp"></div>${world.st ? `<button class="btn small" data-a="cmd">⚑ 全服前線：區域${CN[world.st.front - 1]}</button>` : ''}
        ${seenIl.map((k) => `<button class="btn small ghost" data-a="ilplay" data-v="${k}">${esc(INTERLUDES[k].title)}</button>`).join('')}<button class="btn small ghost" data-a="loadout">角色</button></div>
      <div class="wv3"><div class="wv3in" style="background-image:url(assets/ui/world_v3.webp)">${base}${regs}</div></div>${this.ilHtml()}</div>`;
  }
  ilHtml() {
    if (!this.il) return '';
    const I = INTERLUDES[this.il.key], ls = I.lines.slice(0, this.il.i + 1);
    return `<div class="ilv" data-a="ilnext"><div class="ilbox"><div class="ilimg" style="background-image:url(assets/ui/${I.img}.webp)"><div class="iltitle">${esc(I.title)}</div></div>
      <div class="illines">${ls.map(([who, t], k) => `<div class="ill${k === ls.length - 1 ? ' now' : ''}${who ? '' : ' nar'}">${who ? `<b>${esc(who)}</b>` : ''}<span>${esc(t)}</span></div>`).join('')}</div>
      <div class="ilfoot"><span>點一下繼續 ▸</span><button class="btn small ghost" data-a="ilskip">略過</button></div></div></div>`;
  }
  endIl() {
    const k = this.il.key, replay = this.il.replay; this.il = null;
    if (!replay) { save.data.seen[k] = 1; save.write(); if (k.startsWith('end')) this.wGrow = 1; }
    this.show(this.cur === 'world' ? 'world' : this.cur);
  }
  // 正式版關卡依序解鎖（測試按鈕可以暫時全開）
  rOpen(id) { return !this.rWhy(id); }
  // 關卡為什麼不能打（可以打就回傳空字串）：個人依序解鎖＋全服前線＋區域首領要等全服進度條滿
  rWhy(id) {
    if (this.rAll) return '';
    const cl = save.data.cleared || {}, ids = REGIONS.flatMap((R) => R.maps.flatMap((M) => M.stages.map((S) => S.id))), i = ids.indexOf(id), st = STAGES[id];
    if (st && !world.open(st.region)) return '🔒 全服前線還沒推進到這一區';
    if (!(i <= 0 || !!cl[ids[i - 1]] || !!cl[id])) return '🔒 先打過上一關才能出發';
    if (st && world.finalOf(st.region) === id && !cl[id] && !world.bossOpen(st.region)) return `🔒 全服進度 ${world.pct(st.region)}%：進度條滿了才能挑戰區域首領`;
    return '';
  }
  // 打完一場正式版關卡：回到區域頁；第一次通關而且有通關劇情，直接打開那一關的通關劇情
  // 新手教學結束（或略過）：有連線就進大廳（第一次會開始導覽），沒有就回首頁
  afterTut(skipped) {
    if (skipped && !save.data.tut) { save.data.tut = 1; save.write(); }
    save.lastRes = null;
    if (cloud.on) { this.back = 'home'; this.show('plaza'); } else this.show('home');
  }
  afterV3() {
    const r = save.lastRes; save.lastRes = null;
    if (r && r.stage === 'WB') { this.back = 'plaza'; this.show('wboss'); return; }
    if (r && STAGES[r.stage] && STAGES[r.stage].region) this.rreg = STAGES[r.stage].region;
    if (r && r.won && r.firstClear && STAGES[r.stage] && STAGES[r.stage].clearStory) { this.rsel = r.stage; this.rclear = true; } else this.rsel = null;
    this.show('region');
  }
  // ───────── 正式版：區域選關（測試中）─────────
  region() {
    const R = REGIONS.find((x) => x.id === (this.rreg || 1)) || REGIONS[0], cl = save.data.cleared || {}, sel = this.rsel && STAGES[this.rsel], d = this.rdiff || 0;
    const ICON = { survive: '守', hunt: '討', boss: '王' };
    // 選關地圖：區域插圖上畫一條路線串起 15 個關卡平台；打過的路段點亮，下一關有箭頭
    const all = R.maps.flatMap((M, mi) => M.stages.map((S, k) => ({ S, M, mi, k }))), N = regionNodes(R);
    const nextI = all.findIndex((o) => !cl[o.S.id]), open = (i) => this.rOpen(all[i].S.id);      // 依序解鎖：打過上一關才能打下一關（跨區也一樣：區域二第一關要先打倒審查官）
    const pts = (from, to) => N.slice(from, to + 1).map(([x, y]) => `${x},${(y * 0.5625).toFixed(2)}`).join(' ');
    const lit = nextI < 0 ? all.length - 1 : nextI;
    const path = `<svg class="rpath" viewBox="0 0 100 56.25" preserveAspectRatio="none"><polyline class="rp-dim" points="${pts(0, all.length - 1)}"/>${lit > 0 ? `<polyline class="rp-lit" points="${pts(0, lit)}"/>` : ''}</svg>`;
    const zones = R.maps.map((M, mi) => { const xs = N.slice(mi * 5, mi * 5 + 5).map((p) => p[0]); return `<div class="rzone" style="left:${(Math.min(...xs) + Math.max(...xs)) / 2}%"><b>${esc(M.name)}</b><span>${M.sub}・Lv ${M.lv[0]}～${M.lv[1]}</span></div>`; }).join('');
    const nodes = all.map((o, i) => { const st = STAGES[o.S.id], c = cl[o.S.id] || 0, [x, y] = N[i];
      return `<button class="rpad rp-${o.S.goal}${c ? ' done' : ''}${i === nextI ? ' next' : ''}${open(i) ? '' : ' locked'}${this.rsel === o.S.id ? ' sel' : ''}" style="left:${x}%;top:${y}%" data-a="rsel" data-v="${o.S.id}" title="${esc(o.S.name)}">
        <i>${!open(i) ? '🔒' : o.S.goal === 'boss' ? '王' : o.k + 1}</i>${c ? `<em>${'★'.repeat(c)}</em>` : ''}<b>${esc(o.S.name)}</b><small>${ICON[o.S.goal]}・${GOAL_NAME[o.S.goal]}</small></button>`; }).join('');
    const maps = `<div class="rv3"><div class="rv3in" style="background-image:url(assets/ui/${R.art}.webp)">${path}${zones}${nodes}<div class="rlegend"><span style="--c:#3df2d2">生存</span><span style="--c:#ffb52f">精英討伐</span><span style="--c:#ff2d86">首領</span><span style="--c:#7ee08a">已通關</span></div></div></div>`;
    let detail = '';
    if (sel) {
      const lines = (this.rclear && sel.clearStory ? sel.clearStory : sel.story) || [];
      const mm = (d) => `${Math.floor(d / 60)} 分${d % 60 ? ' ' + (d % 60) + ' 秒' : '鐘'}`;
      const GOAL_TIP = { explore: `依序找到 3 張通行卡，再到出口守住鐵捲門 ${sel.exitS} 秒。`, survive: `撐過 ${mm(sel.dur)}，怪潮一波比一波大。`, hold: '依序佔領 3 個據點：站在黃色圈內累積進度，離開會慢慢退回。', hunt: `精英部隊會分批出現，打倒 ${sel.huntN} 隻。`, boss: `割草推進 ${mm(sel.dur)}後，首領「${ENEMIES[sel.boss].name}」登場。` };
      detail = `<div class="rdlg"><div class="rdin">
        <div class="rdt"><b>${esc(sel.mapName)}・${esc(sel.name)}</b><span>${GOAL_NAME[sel.goal]}・Lv ${sel.lv}</span><button class="btn small ghost" data-a="rclose">✕</button></div>
        <div class="rtip">${GOAL_TIP[sel.goal]}</div>
        <div class="rlines">${lines.map(([who, t]) => `<div class="rl"><b>${esc(who)}</b><span>${esc(t)}</span></div>`).join('')}</div>
        ${sel.clearStory && cl[sel.id] ? `<button class="btn small ghost" data-a="rclear">${this.rclear ? '看開場劇情' : '看通關劇情'}</button>` : ''}
        <div class="rdiff">${DIFFS.map((x, i) => `<button class="btn small ${i === d ? 'primary' : 'ghost'}" data-a="rdiff" data-v="${i}">${x.name}</button>`).join('')}</div>
        <div class="rsup">${this.supLine(sel.id)}</div>
        ${this.rOpen(sel.id) ? (this.app.session.party ? `<button class="btn primary wide" data-a="rgo" data-v="${sel.id}" ${this.app.session.canLaunch() ? '' : 'disabled'}>${this.app.session.canLaunch() ? `全隊出發（${this.app.session.lobby.players.length} 人）` : '等待隊員按「準備」…'}</button>` : `<button class="btn primary wide" data-a="rgo" data-v="${sel.id}">出發（單人・角色：${esc(CHARS[save.data.char].name)}）</button>`) : `<button class="btn wide" disabled>${this.rWhy(sel.id)}</button>`}
      </div></div>`;
    }
    return `<div class="page region">
      <div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">區域${'一二三四五六七八九十'[R.id - 1]}　${R.name}</div><div class="dim" style="font-size:12px">${esc(R.intro)}</div><div class="sp"></div>${IS_TEST ? `<button class="btn small testbtn" data-a="rall">${this.rAll ? '測試：恢復依序解鎖' : '測試：全部解鎖'}</button>` : ''}<button class="btn small ghost" data-a="loadout">角色</button></div>
      ${this.wbar(R.id)}${maps}${detail}</div>`;
  }
  // 區域頁上方的全服進度條
  wbar(rid) {
    const r = world.reg(rid); if (!r) return '';
    const p = world.pct(rid), txt = r.conquered ? `全服已攻克・${fmtDate(r.conquered)}・${r.team.map(esc).join('、')}` : p >= 100 ? '全服進度已滿：區域首領可以挑戰了！第一支打倒它的隊伍會刻在紀念碑上' : `全服進度 ${p}%（${r.pts}／${r.need}）・在這區通關就會增加，滿了才能挑戰區域首領`;
    return `<div class="wbar${r.conquered ? ' ok' : p >= 100 ? ' full' : ''}" data-a="cmd"><div class="wbarfill" style="width:${r.conquered ? 100 : p}%"></div><span>⚑ ${txt}</span></div>`;
  }
  // ───────── 戰況指揮所：全服前線 ─────────
  command() {
    const W = world.st;
    if (!W) return `<div class="page"><div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">戰況指揮所</div></div><div class="panel" style="margin:20px;padding:20px">${cloud.on ? '正在讀取前線資料…' : '離線中，連上伺服器才看得到全服前線'}</div></div>`;
    const now = world.now(), last = W.regions[W.regions.length - 1];
    const nextTxt = W.front >= W.total ? '所有區域都已開放' : last.conquered ? (W.nextAt > now ? `區域${CN[W.front]}將在 ${fmtLeft(W.nextAt - now)} 後開放` : `區域${CN[W.front]}即將開放`) : `攻克區域${CN[W.front - 1]}後，區域${CN[W.front]}${W.nextAt > now ? `最快 ${fmtLeft(W.nextAt - now)} 後` : '就會'}開放`;
    const rows = REGIONS.map((R) => {
      const r = W.regions.find((x) => x.id === R.id), p = r ? world.pct(R.id) : 0;
      if (!r) return `<div class="cmrow lock"><div class="cmh"><i>${R.id}</i><b>${R.id <= W.front + 1 ? esc(R.name) : '？？？'}</b><span class="dim">封鎖中・黑霧</span></div></div>`;
      const st = r.conquered ? `<span class="ok">已攻克 ${fmtDate(r.conquered)}</span>` : p >= 100 ? '<span class="full">首領戰開放中</span>' : `<span>全服進度 ${p}%</span>`;
      return `<div class="cmrow${r.conquered ? ' ok' : ''}"><div class="cmh"><i>${R.id}</i><b>${esc(R.name)}</b>${st}</div>
        <div class="cmbar"><div style="width:${r.conquered ? 100 : p}%"></div><span>${r.conquered ? '首次攻克：' + r.team.map(esc).join('、') : `${r.pts}／${r.need}`}</span></div>
        ${r.top.length ? `<div class="cmtop">貢獻：${r.top.map((t, i) => `<span>${['🥇', '🥈', '🥉', '4.', '5.'][i]} ${esc(t.name)} <b>${t.pts}</b></span>`).join('')}</div>` : '<div class="cmtop dim">還沒有人貢獻，成為第一個吧</div>'}</div>`;
    }).join('');
    return `<div class="page command">
      <div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">⚑ 戰況指揮所</div><div class="dim" style="font-size:12px">全服一起把世界拿回來。前線：區域${CN[W.front - 1]}・${nextTxt}</div><div class="sp"></div>${IS_TEST ? '<button class="btn small" data-a="wgo">打開世界地圖</button>' : ''}</div>
      <div class="cmhelp">在開放中的區域通關就會替那區加全服進度（首領關加得多、難度越高越多；同一天在同一區打越多，之後加得越少）。進度條滿了，區域首領才能挑戰；第一支打倒它的隊伍刻名紀念碑。前線那一區被攻克後，下一區開放（最快每週一區）。</div>
      <div class="cmlist scroll">${rows}</div></div>`;
  }
  // ───────── 紀念碑 ─────────
  supply() { return supplyScreen(this); }
  // 出擊前顯示要帶的補給（這一關沒效的標灰：不會被用掉）
  supLine(stageId) {
    const st = STAGES[stageId], list = save.supCarry();
    if (!list.length) return '<span class="dim">攜帶補給：無（到大廳的補給站製作、選擇）</span>';
    return '攜帶補給：' + list.map((id) => { const s = SUP[id], on = supActive(s, st); return `<span class="rsupi ${on ? '' : 'off'}">${supIcon(id, 'xs')}${esc(s.name)}${on ? '' : '（這關無效，不會用掉）'}</span>`; }).join('');
  }
  post() { return postScreen(this); }
  guild() { return guildScreen(this); }
  memorial() {
    const M = memInfo.st, top = '<div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">✦ 紀念碑</div></div>';
    if (!M) return `<div class="page">${top}<div class="panel" style="margin:20px;padding:20px">${cloud.on ? '正在讀取紀念碑…' : '離線中，連上伺服器才能看紀念碑'}</div></div>`;
    const byReg = {}; for (const p of M.plaques) byReg[p.region] = p;
    const bossOf = (id) => { const R = REGIONS.find((r) => r.id === id); const m = R && R.maps[R.maps.length - 1]; const e = m && ENEMIES[m.boss]; return e ? e.name : ''; };
    const plates = WORLD.map((R) => {
      const p = byReg[R.id], sel = this.memSel === R.id;
      return p ? `<div class="mplate on${sel ? ' sel' : ''}" data-a="memsel" data-v="${R.id}" style="--c:${R.col}"><i>${CN[R.id - 1]}</i><b>${esc(R.name)}</b><span>${fmtDate(p.at)}</span>${sel ? `<div class="mteam"><div class="dim">擊破 ${esc(bossOf(R.id))}・首次攻克</div>${p.team.map((n) => `<em>${esc(n)}</em>`).join('')}</div>` : `<div class="mnames">${p.team.map(esc).join('・')}</div>`}</div>`
        : `<div class="mplate"><i>${CN[R.id - 1]}</i><b>？？？</b><span class="dim">尚未攻克</span></div>`;
    }).join('');
    const res = { ok: '獻上了一束花。謝謝你記得大家。', blocked: '花已經獻上了，不過留言含有不適合的字詞，沒有刻上去。', done: '今天已經獻過花了，明天再來吧。', fail: '連線失敗，晚點再試一次。' }[this.memRes] || '';
    const left = Math.max(0, M.nextDay - Date.now());
    const offer = M.offered ? `<div class="mdone">✿ 今天已經獻過花了（${fmtLeft(left)}後可以再獻）</div>`
      : `<div class="moffer"><input id="memmsg" maxlength="20" placeholder="留一句話（可不填，20 字內）"><button class="btn primary" data-a="memoffer">✿ 獻花</button></div>`;
    const msgs = M.msgs.length ? M.msgs.map((m) => `<div class="mmsg"><b>${esc(m[1])}</b><span>— ${esc(m[0])}・${fmtDate(m[2])}</span></div>`).join('') : '<div class="dim" style="padding:10px">還沒有留言</div>';
    return `<div class="page memp">${top}
      <div class="mbox">
        <div class="mart"><img src="assets/lobby_city/memorial.webp" alt=""><div class="mcount"><b>${M.total.toLocaleString()}</b> 束花<span>今天 ${M.today} 束</span></div></div>
        <div class="mmid"><div class="msub">每個區域第一支打倒區域首領的隊伍，名字會刻在這裡的銅牌上。點銅牌看完整名單。</div><div class="mplates">${plates}</div></div>
        <div class="mright"><div class="msub">獻花・每人每天一束，全服的花會堆在大廳的紀念碑旁</div>${offer}${res ? `<div class="mres">${res}</div>` : ''}
          <div class="msub" style="margin-top:10px">最近的留言</div><div class="mmsgs scroll">${msgs}</div></div>
      </div></div>`;
  }
  // ───────── 排行榜塔 ─────────
  rank() {
    const R = rankInfo.st, top = '<div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">♛ 排行榜塔</div></div>';
    if (!R) return `<div class="page">${top}<div class="panel" style="margin:20px;padding:20px">${cloud.on ? '正在讀取排行榜…' : '離線中，連上伺服器才能看排行榜'}</div></div>`;
    const tab = this.rtab || 'wb', per = this.rper || 'week', me = R.me || {}, myId = me.id || cloud.id;
    const TABS = [['wb', '☠ 世界王傷害'], ['prog', '⚔ 主線進度'], ['lv', '★ 角色等級'], ['kills', '✖ 擊殺'], ['guild', '⛨ 公會'], ['hall', '⚑ 攻克名人堂']];
    const progTxt = (v) => { const [id, d] = String(v).split(':'), st = STAGES[id], m = /^R(\d+)-(\d+)$/.exec(id || ''); if (!m) return esc(v); return `區域${CN[+m[1] - 1]}・第 ${m[2]} 關${st ? `「${esc(st.name)}」` : ''}<span class="rdiff">${(DIFFS[(+d || 1) - 1] || DIFFS[0]).name}</span>`; };
    const val = { wb: (v) => Math.round(v).toLocaleString(), prog: progTxt, lv: (v) => 'Lv ' + v, kills: (v) => (+v).toLocaleString(), guild: (v) => (+v).toLocaleString() + ' 點' }[tab === 'hall' ? 'wb' : tab];
    const weekly = tab === 'wb' || tab === 'kills' || tab === 'guild';
    let list = [], last = [], mine = null, unit = '';
    if (tab === 'wb') { list = per === 'week' ? R.wb.week : R.wb.all; last = R.wb.last || []; unit = '對世界王造成的傷害'; }
    if (tab === 'prog') { list = R.prog; mine = me.prog; unit = '打到最遠的主線關卡（同關看難度）'; }
    if (tab === 'lv') { list = R.lv; mine = me.lv; unit = '自己最高等級的角色'; }
    if (tab === 'kills') { list = per === 'week' ? R.kweek : R.kills; last = R.klast || []; mine = me && (per === 'week' ? me.kweek : me.kills); unit = per === 'week' ? '本週打倒的敵人數' : '累計打倒的敵人數'; }
    if (tab === 'guild') { const GR = R.guild || { week: [], all: [], last: [] }; list = per === 'week' ? GR.week : GR.all; last = GR.last || []; unit = per === 'week' ? '本週公會點數（成員通關、捐補給、打世界王）' : '累計公會點數'; const mg = gInfo.st && gInfo.st.guild; if (mg) { const i = list.findIndex((r) => r[0] === mg.id); mine = i >= 0 ? [i + 1, list[i][3]] : null; } }
    if (tab === 'wb' && myId) { const i = (list || []).findIndex((r) => r[0] === myId); mine = i >= 0 ? [i + 1, list[i][3]] : null; }
    const medal = (i) => ['🥇', '🥈', '🥉'][i] || `<i class="rn">${i + 1}</i>`;
    const face = (look) => { if (tab === 'guild') { const [t, col, emb] = String(look || '').split('|'); return embHtml(+emb || 0, col || '#2de2e6', 34); } const [c, set] = String(look || '').split('|'); return CHARS[c] ? `<i data-p="${c}" data-s="34" data-set="${esc(set || '')}"></i>` : '<span class="rface">?</span>'; };
    const ttl = (id) => rankInfo.titles(id).map((t) => `<span class="rttl">♛ ${esc(t)}</span>`).join('');
    const row = (r, i) => {
      if (tab === 'guild') { const [gid, name, look, v, n] = r, [t, col] = String(look || '').split('|'), mg = gInfo.st && gInfo.st.guild; return `<div class="rrow${mg && mg.id === gid ? ' me' : ''}${i < 3 ? ' top' : ''}"><b class="rk">${medal(i)}</b>${face(look)}<span class="rname"><em style="color:${col};font-style:normal">[${esc(t)}]</em> ${esc(name)}<span class="dim" style="font-size:12px">　${n} 人</span></span><b class="rv">${val(v)}</b></div>`; }
      const [id, name, look, v] = r, pick = this.rpick === id, [c, set] = String(look || '').split('|');
      return `<div class="rrow${id === myId ? ' me' : ''}${i < 3 ? ' top' : ''}" data-a="rpick" data-v="${esc(id)}"><b class="rk">${medal(i)}</b>${face(look)}<span class="rname">${esc(name)}${ttl(id)}</span><b class="rv">${val(v)}</b></div>
        ${pick ? `<div class="rcard">${CHARS[c] ? `<i data-p="${c}" data-s="120" data-set="${esc(set || '')}"></i>` : ''}<div><b>${esc(name)}</b><div class="dim">${CHARS[c] ? `目前使用：${esc(CHARS[c].name)}` : '還沒有角色資料'}</div>${ttl(id) ? `<div>${ttl(id)}</div>` : ''}</div></div>` : ''}`;
    };
    let body;
    if (tab === 'hall') {
      body = R.hall.length ? R.hall.map((h) => { const reg = REGIONS.find((x) => x.id === h.region); return `<div class="rhall"><i>${h.region}</i><div><b>區域${CN[h.region - 1]}${reg ? `・${esc(reg.name)}` : ''}</b><div class="dim">首次攻克 ${fmtDate(h.at)}</div></div><div class="rteam">${h.team.map((n) => `<span>${esc(n)}</span>`).join('')}</div></div>`; }).join('')
        : '<div class="dim" style="padding:20px">還沒有任何區域被攻克。全服進度條滿了之後，第一支打倒區域首領的隊伍會永久刻在這裡。</div>';
    } else body = (list || []).length ? list.map(row).join('') : '<div class="dim" style="padding:20px">還沒有人上榜，現在就是搶第一的好機會</div>';
    const left = Math.max(0, R.weekEnd - Date.now());
    const side = weekly ? `<div class="rside"><div class="rsh">上週前三名</div>${last.length ? last.map((r, i) => `<div class="rlast">${medal(i)} ${face(r[2])}<span>${tab === 'guild' ? `[${esc(String(r[2]).split('|')[0])}] ` : ''}${esc(r[1])}</span><b>${val(r[3])}</b></div>`).join('') : '<div class="dim">上週沒有紀錄</div>'}
        <div class="rnote">每週一 00:00 重新計算（本週還剩 ${fmtLeft(left)}）。週榜前三名會拿到一週的稱號，顯示在大廳頭上${tab === 'guild' ? '（公會是全體成員都拿到）' : ''}。</div></div>` : '';
    const my = tab === 'hall' ? '' : `<div class="rmine">${tab === 'guild' ? '我的公會' : '我'}：${mine && mine[0] ? `第 <b>${mine[0]}</b> 名・${val(mine[1])}` : (tab === 'wb' ? '前 50 名外，或還沒有傷害紀錄' : tab === 'guild' ? (gInfo.st && gInfo.st.guild ? '我的公會還沒上榜' : '還沒有加入公會（到大廳東邊的公會會館）') : '還沒有紀錄（打完一關存檔後就會上榜）')}</div>`;
    return `<div class="page rankp">${top}
      <div class="rktabs">${TABS.map(([k, n]) => `<button class="btn small${k === tab ? ' on' : ''}" data-a="rtab" data-v="${k}">${n}</button>`).join('')}
        ${weekly ? `<span class="rper">${[['week', '本週'], ['all', '總累計']].map(([k, n]) => `<button class="btn small${k === per ? ' on' : ''}" data-a="rper" data-v="${k}">${n}</button>`).join('')}</span>` : ''}</div>
      <div class="rbox"><div class="rmain"><div class="rsub">${tab === 'hall' ? '每個區域第一支打倒區域首領的隊伍' : unit + '・前 50 名・每分鐘更新'}</div><div class="rlist scroll">${body}</div>${my}</div>${side}</div></div>`;
  }
  // ───────── 世界王戰場入口 ─────────
  wboss() {
    const w = wbInfo.st, top = '<div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">☠ 世界王戰場</div></div>';
    if (!w) return `<div class="page">${top}<div class="panel" style="margin:20px;padding:20px">${cloud.on ? '正在讀取戰場資料…' : '離線中，連上伺服器才能進入世界王戰場'}</div></div>`;
    const b = w.boss, pct = b.max ? Math.max(0, b.hp / b.max * 100) : 0, state = this.wbState(); this.wbOpen = w.open;
    const got = this.wbGot ? `<div class="wbgot"><b>領到獎勵！</b>${this.wbGot.list.map((x) => `<div>第 ${x.gen} 隻：傷害第 ${x.rank} 名／${x.n} 人</div>`).join('')}<div>金幣 +${this.wbGot.r.coins}</div><div>${this.wbGot.r.drops.map((d) => esc(itemName(d.it))).join('、')}</div><button class="btn small" data-a="wbok">好</button></div>` : '';
    return `<div class="page wboss">${top}
      <div class="wbbox">
        <img class="wbart" src="assets/enemies/wboss.webp" alt="">
        <div class="wbmain">
          <div class="wbname">${esc(b.name)} <span class="dim">第 ${b.gen} 隻</span></div>
          <div class="cmbar wbhp"><div style="width:${pct}%"></div><span>${b.killed ? '已被打倒' : `${Math.round(b.hp).toLocaleString()}／${b.max.toLocaleString()}`}</span></div>
          <div class="wbstate">${state}</div>
          <div class="dim">每天 20:00、22:00 開戰，各 30 分鐘。全服共用一條血，跨場次保留。開戰越久王越虛弱（目前受到傷害 ×${b.wk}）。</div>
          <div class="wbtop">${w.top.length ? w.top.map((t, i) => `<span>${['🥇', '🥈', '🥉', '4.', '5.'][i]} ${esc(t[0])} <b>${t[1].toLocaleString()}</b></span>`).join('') : '<span class="dim">還沒有人出手</span>'}</div>
          <div>我的傷害：<b>${(w.mine || 0).toLocaleString()}</b>${w.open ? `　戰場人數：${w.n}` : ''}</div>
          <div class="rsup">${this.supLine('WB')}</div>
          <div class="wbbtns"><button class="btn big" data-a="wbgo" ${w.open && !b.killed ? '' : 'disabled'}>進入戰場</button>${w.rewards ? `<button class="btn" data-a="wbclaim">領取獎勵（${w.rewards}）</button>` : ''}</div>
          <div class="dim" style="font-size:12px">戰場分成入口與王房：入口是安全區，先在入口選完強化再進去。王的大招看地上的預警圈；「集合分攤」要大家站進同一個圈，「散開」要離別人遠一點。倒地時旁邊的人可以救你，15 秒沒人救就回到入口。打倒後有出手的人都能領獎，傷害名次越前面越多。</div>
        </div>
      </div>${got}</div>`;
  }
  wbState() {
    const w = wbInfo.st, now = wbInfo.now(), s = Math.max(0, Math.ceil((w.end - now) / 1000));
    return w.boss.killed && w.open ? '<b class="ok">這個時段的世界王已經被打倒了！下個時段會出現新的一隻</b>' : w.open ? `<b class="full">開戰中・剩下 ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</b>` : `下一場：${fmtDate(w.next)}（${fmtLeft(w.next - now)}後）`;
  }
  help() {
    const tab = this.htab || 'basic', pct = (x) => Math.round(x * 100) + '%';
    const ring = ['ice', 'fire', 'poison', 'gold', 'wind', 'earth', 'thunder', 'ice'].map((id) => `<b style="color:${EL[id].color}">${EL[id].name}</b>`).join(' → ');
    const P2 = {
      basic: `<h3>怎麼玩</h3>
        <ul><li><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 或方向鍵移動，<b>攻擊全自動</b>。手機用左半邊的虛擬搖桿。</li>
        <li><kbd>空白鍵</kbd> 放技能（有冷卻），<kbd>Q</kbd> 放寶具（打怪充能，滿了才能放）。</li>
        <li>撿經驗寶石升級，每次升級三選一：強化專屬武器、拿副武器或被動。</li>
        <li>每一關分成幾個區域，照畫面上方的目標完成（殲滅、撐過時間、摧毀巢穴、擊敗菁英或首領），閘門才會打開。</li>
        <li><kbd>Esc</kbd> 開選單；單人遊玩時會暫停。</li></ul>
        <h3>選關</h3>
        <ul><li>世界地圖上有九個區域（系列），每個系列三章，每章最後一關是首領。</li>
        <li>通關後可以挑戰<b>困難</b>、<b>地獄</b>：怪更強，金幣、經驗和掉落機率也更高。</li>
        <li>第 7 章起每個系列有一種<b>屬性</b>，怪物會帶該屬性的效果，也會掉該屬性的裝備。</li></ul>
        <h3>變強的方法</h3>
        <ul><li><b>天賦</b>：用金幣買，永久生效、全角色共用。</li>
        <li><b>熟練度</b>：用哪個角色打，那個角色就累積經驗，每階生命與傷害 +3%。</li>
        <li><b>武器進化</b>：專屬武器升滿＋指定被動 3 級，下一次升級會出現金色的進化卡。進化過一次就永久解鎖，之後可以在角色頁選擇開場直接帶進化武器。</li>
        <li><b>屬性裝備、御守、章節副武器</b>：見另外兩頁。</li></ul>`,
      gear: `<h3>裝備</h3>
        <ul><li>六個部位：頭部、上衣、下身、鞋子、飾品，再加上御守。<b>背包全帳號共用</b>，同一件裝備每個角色都能穿；角色等級要到才能穿。裝備不會改變外觀。</li>
        <li>稀有度：<b style="color:#c9ced8">普通</b>（沒有詞綴）、<b style="color:#5dff9d">精良</b>（1 條）、<b style="color:#5ab8ff">稀有</b>（2 條）、<b style="color:#b56bff">史詩</b>（3 條，可能有特殊詞綴）、<b style="color:#ff9a3c">傳說</b>（4 條，必有 1 條特殊詞綴）。</li>
        <li>裝備等級跟著章節走：越後面的章節、越高的難度，掉的裝備等級越高。</li>
        <li><b>飾品決定武器屬性</b>（下面七種）。套裝穿 2 件、4 件各有效果；元素套裝只在該屬性的章節掉，流派套裝每章都會掉。每章首領有自己的<b>專屬裝備</b>，帶有獨特效果。</li>
        <li>精英與首領倒下會噴出裝備箱，結算時一次領，多人各拿各的。幸運素質、尋寶守、隊伍裡有老瑾，都會提高掉寶與稀有度。</li>
        <li>強化 +0～+10：花金幣和碎片，失敗只扣材料，不會掉級或消失。不要的裝備可以分解成碎片；碎片也能重洗一條詞綴。商城的裝備轉蛋只用金幣，只出你打過的章節的裝備，有保底。</li></ul>
        <h3>屬性克制</h3>
        <p>${ring}（左邊克制右邊）</p>
        <ul><li>飾品的屬性克制該章屬性時，對那一章的怪傷害提高；元素套裝 2 件再提高。飾品如果<b>被該章屬性克制</b>，傷害會 −${pct(ADV.weak)}。</li>
        <li>元素套裝 2 件讓同屬性的怪對你的傷害與負面效果降低 15%。</li></ul>
        <h3>七種屬性的飾品</h3>
        <ul>${ELEMENTS.map((e) => `<li><b style="color:${e.color}">${e.name}</b>：${e.acc}</li>`).join('')}</ul>
        <h3>屬性怪會對你做什麼</h3>
        <ul>${ELEMENTS.map((e) => `<li><b style="color:${e.color}">${e.name}</b>：${FOE[e.id].text}</li>`).join('')}</ul>`,
      extra: `<h3>御守</h3>
        <ul><li>出戰時帶 1 個，飄在角色旁邊，<b>全角色共用</b>。都是輔助效果，不會直接攻擊。</li>
        <li>各系列的首領有機率掉落，也可以在商城用金幣買。重複取得升星，最高 ${CHARM_MAX} 星。</li>
        <li>在「角色」頁的御守分頁選擇要帶哪一個。</li></ul>
        <h3>造型</h3>
        <ul><li>純外觀，不影響任何數值。在商城買一次，全部角色都能穿。</li>
        <li>每個角色各自決定穿哪一套；穿著造型時，屬性套裝的效果照常生效，只是外觀顯示造型。</li>
        <li>部分造型只在特定期間販售，買過就永久保有。</li></ul>
        <h3>章節副武器</h3>
        <ul><li>打倒某些首領會解鎖新的副武器，之後升級抽卡時就有機會出現。</li>
        <li>在「角色」頁的武器分頁可以勾選最多 4 把放進抽卡池；每一場最多帶 2 把副武器。</li>
        <li>章節副武器帶屬性：帶著上場時，對被它克制的怪傷害 +1%。</li></ul>
        <h3>存檔</h3>
        <ul><li>進度存在這個瀏覽器裡。換裝置或清除瀏覽資料前，到主選單下方的「存檔備份」匯出存檔碼。</li></ul>`,
      team: `<h3>組隊</h3>
        <ul><li>主選單「建立房間」，把房號或邀請連結傳給朋友，最多 4 人。房主的瀏覽器就是主機，請保持分頁開著。</li>
        <li>由房主選關，其他人按「準備」後房主才能出擊。</li>
        <li>人越多，怪的血量和攻擊越高、數量也越多；困難和地獄難度加得更多。</li>
        <li>升級時每個人各選各的，全員選完才繼續。</li></ul>
        <h3>倒地與救人</h3>
        <ul><li>隊友倒地時，靠近他約 3 秒就能救起；同一場倒越多次，救起要越久。</li>
        <li>全員同時倒地就算失敗。</li></ul>
        <h3>聊天</h3>
        <ul><li>大廳直接在左下角打字；戰鬥中按 <kbd>Enter</kbd> 打開（手機點左下角的 💬），可以打字，也可以點快捷語。</li></ul>
        <h3>斷線</h3>
        <ul><li>連線中斷會自動重連，角色會留在場上待機一段時間。手機切到背景也一樣，回來就會接上。</li></ul>`,
    };
    const tabs = [['basic', '基本玩法'], ['gear', '屬性與裝備'], ['extra', '御守・造型・副武器'], ['team', '組隊']].map(([v, n]) => `<button class="chtab ${tab === v ? 'on' : ''}" data-a="htab" data-v="${v}">${n}</button>`).join('');
    return `<div class="page">
      <div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">遊戲說明</div></div>
      <div class="chtabs" style="padding:0 0 0 2px">${tabs}</div>
      <div class="panel helpbody scroll">${P2[tab]}</div></div>`;
  }
  // ───────── 存檔備份（匯出 / 匯入）─────────
  plaza() {
    return `<div class="page plaza">
      <canvas id="plazacv"></canvas>
      <div class="plazatop"><button class="btn small ghost" data-a="back">← 離開大廳</button><button class="btn small plazach" id="plazach" hidden>頻道 –</button><span id="plazastat" class="dim">連線中…</span><span class="dim plazahint">WASD／方向鍵或點地面移動・E 使用設施・1～6 表情・Enter 聊天</span></div>
      <button class="btn plazause" id="plazause" hidden></button>
      <div class="plazaquick"><button class="btn small" data-a="pq" data-v="world">⚔ 出擊</button><button class="btn small" data-a="pq" data-v="loadout">⚒ 角色</button><button class="btn small${gateOpen('gacha') ? '' : ' gated'}" data-a="pq" data-v="gacha">${gateOpen('gacha') ? '' : '🔒'}◎ 轉蛋</button><button class="btn small" data-a="pq" data-v="shop">⚗ 商店</button><button class="btn small${gateOpen('party') ? '' : ' gated'}" data-a="pq" data-v="party">${gateOpen('party') ? '' : '🔒'}☰ 告示板</button><button class="btn small" data-a="pq" data-v="post">✉ 好友<em class="fbadge" id="frbadge" hidden></em></button></div>
      <div class="ptpanel" id="ptpanel"></div>
      <div class="plazaemo">${EMO.map((e, i) => `<button class="btn small" data-emo="${i}" title="表情（鍵盤 ${i + 1}）">${e}</button>`).join('')}</div>
      <div class="plazachat"><div id="plazalog"></div><input class="field" id="plazain" maxlength="60" placeholder="說點什麼…（Enter 送出）"></div>
    </div>`;
  }
  backup() {
    const i = save.summary(), code = save.exportCode();
    return `<div class="page">
      <div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">帳號・存檔</div><div class="dim" style="font-size:12px">換瀏覽器、換裝置或清除瀏覽資料前，先匯出一份</div></div>
      <div class="bkgrid scroll">
        ${googleHtml(this)}
        ${cloud.on ? `<div class="panel bkbox acbox">
          <h3>帳號與引繼</h3>
          <div class="bkinfo">狀態：${{ online: '已連線，進度會自動存到雲端', connecting: '連線中…', error: '目前連不上伺服器，進度先存在這台裝置，連上後會自動同步', offline: '離線' }[cloud.status]}　${cloud.id ? '帳號 ' + esc(cloud.id) : ''}</div>
          <div class="bkrow"><button class="btn primary" data-a="accode">產生引繼碼</button>${this.acCode ? `<b class="accode">${esc(this.acCode)}</b><button class="btn small" data-a="accopy">複製</button>` : ''}</div>
          <div class="dim bknote">換裝置時：在舊裝置產生引繼碼，到新裝置輸入。引繼碼只能用一次，用過後舊裝置會自動登出。請勿把引繼碼給別人。</div>
          <div class="bkrow"><input class="field" id="acin" maxlength="24" placeholder="輸入引繼碼（XXXX-XXXX-XXXX-XXXX）" style="flex:1;text-transform:uppercase"><button class="btn" data-a="acredeem">引繼到這台裝置</button></div>
          ${this.acMsg ? `<div class="bkmsg ${this.acMsg[0] === '✓' ? 'ok' : 'bad'}">${esc(this.acMsg)}</div>` : ''}
        </div>` : ''}
        <div class="panel bkbox">
          <h3>匯出目前的進度</h3>
          <div class="bkinfo">${esc(i.name)}　<span class="coin gold">${i.coins}</span>　最遠第 ${i.chapter || 1} 章・通關 ${i.cleared} 關　天賦 ${i.talents} 級　熟練度合計 ${i.ranks}　裝備 ${i.gear} 件　進化武器 ${i.evos} 把</div>
          <textarea id="bkout" class="bkta" readonly spellcheck="false" onclick="this.select()">${code}</textarea>
          <div class="bkrow"><button class="btn primary" data-a="bkcopy">複製存檔碼</button><button class="btn" data-a="bkdl">下載成檔案</button></div>
          <div class="dim bknote">存檔碼就是你的全部進度：貼到記事本、傳給自己，或下載成檔案保存都可以。</div>
        </div>
        <div class="panel bkbox">
          <h3>匯入存檔</h3>
          <textarea id="bkin" class="bkta" spellcheck="false" placeholder="把存檔碼貼在這裡（LUHAI1. 開頭的一長串）">${esc(this.bkIn || '')}</textarea>
          <div class="bkrow"><button class="btn primary" data-a="bkimport">匯入</button><button class="btn" data-a="bkfile">選擇存檔檔案…</button><input type="file" id="bkfile" accept=".txt,text/plain" style="display:none"></div>
          ${this.bkMsg ? `<div class="bkmsg ${this.bkMsg[0] === '✓' ? 'ok' : 'bad'}">${esc(this.bkMsg)}</div>` : ''}
          <div class="dim bknote">匯入會<b>覆蓋</b>這個瀏覽器目前的進度，覆蓋前會先讓你確認兩邊的內容。</div>
        </div>
      </div></div>`;
  }
  talents() {
    const cleared = save.data.cleared || {}, open = (pg) => DEV || !pg.req || !!cleared[pg.req];
    let page = TALENT_PAGES.find((x) => x.id === (this.tpage || 1)) || TALENT_PAGES[0];
    const tabs = TALENT_PAGES.map((pg) => `<button class="chtab ${pg.id === page.id ? 'on' : ''}" data-a="tpage" data-v="${pg.id}">${pg.name}${open(pg) ? '' : '　🔒'}</button>`).join('');
    const locked = !open(page);
    return `<div class="page">
      <div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">天賦強化</div><div class="dim" style="font-size:12px">永久生效，所有角色共用</div><div class="sp"></div><div class="coin gold" style="font-weight:700">${save.data.coins}</div></div>
      <div class="chtabs" style="padding:0 0 0 2px">${tabs}</div>
      ${locked ? `<div class="panel" style="padding:10px 14px;color:var(--gold2);font-size:13px">🔒 ${page.hint}</div>` : ''}
      <div class="panel tgrid scroll">${TALENTS.filter((t) => (t.page || 1) === page.id).map((t) => {
        const lv = save.talent(t.id), max = lv >= t.max, cost = max ? 0 : t.cost(lv);
        return `<div class="tcard" ${locked ? 'style="opacity:.55"' : ''}>${icon('icons/t_' + t.id, t.glyph, page.id > 1 ? '#3df2d2' : 'var(--gold2)')}<div class="mid"><div class="nm">${t.name}</div><div class="ds">${t.desc}／級</div><div class="pips">${Array.from({ length: t.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div></div>
          <button class="btn small ${max ? 'ghost' : ''}" data-a="talent" data-v="${t.id}" ${max || locked || save.data.coins < cost ? 'disabled' : ''}>${max ? 'MAX' : `<span class="coin">${cost}</span>`}</button></div>`;
      }).join('')}</div></div>`;
  }
}
export { OBJ_TEXT, esc, KIND_COL };
