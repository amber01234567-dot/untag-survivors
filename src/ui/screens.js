// 選單畫面：主選單、大廳（隊伍 + 世界節點圖 + 關卡資訊）、角色圖鑑、天賦。
import { CHARS, CHAR_LIST, ROLES, MASTERY } from '../data/characters.js';
import { WEAPONS, EVO_NEED, SUB_WEAPONS } from '../data/weapons.js';
import { PASSIVES } from '../data/upgrades.js';
import { TALENTS, TALENT_PAGES } from '../data/upgrades.js';
import { CHAPTERS, STAGES, LAYOUTS, DIFFS, NODE_KINDS, SERIES, nodeUnlocked } from '../data/chapters.js';
import { ENEMIES } from '../data/enemies.js';
import { OBJ_TEXT } from '../sim/stagectl.js';
import { portrait, hasLook, loadSet } from '../render/chibi.js';
import { ELEMENTS, EL, SLOTS, ARMOR_SLOTS, MAX_STAR, ACC, ADV, FOE, BEATS, BEATEN_BY, RESIST_PER_PIECE, SET_MUL, gearSummary, gearName, starMul } from '../data/gear.js';
import { SLOT_COLORS } from '../render/renderer.js';
import { CHARMS, CHARM, CHARM_MAX, charmDesc } from '../data/charms.js';
import { SKINS, SKIN, skinOnSale, saleText } from '../data/skins.js';
import { SPRITE_SHEETS } from '../data/sprites.js';
import { save, DEV } from '../core/save.js';
import { sfx, setVolume, setMusicVolume } from '../core/audio.js';
import { NET_KIND } from '../net/transport.js';
import { icon, U } from './icons.js';
// 裝備圖示：圖還沒載入 / 沒有圖時退回文字圓框
const gicon = (el, slot, glyph) => `<span class="gic"><img alt="" src="${U('icons/g_' + el + '_' + slot)}" onerror="this.remove()"><span class="gg">${glyph}</span></span>`;
import { startLogoFire } from './logofire.js';

const KIND_COL = { normal: '#2de2e6', elite: '#ff3d8b', bonus: '#ffd76b', boss: '#ff5a6b' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 角色頁：副武器池（全角色共用）。出戰前最多勾 4 把；沒勾就是全部已解鎖的。未解鎖的不透露是哪個首領
function subPanel() {
  const sel = save.data.subSel || [], on = (id) => sel.includes(id);
  const cards = SUB_WEAPONS.map((id) => { const w = WEAPONS[id], un = save.subUnlocked(id), e = w.el && EL[w.el];
    return un ? `<button class="subc ${on(id) ? 'on' : ''}" data-a="subsel" data-v="${id}" style="--c:${e ? e.color : '#ff8ad8'}">${icon('icons/w_' + id, w.glyph, e ? e.color : '#ff8ad8')}<b>${w.name}</b>${e ? `<i>${e.name}</i>` : ''}</button>`
      : `<button class="subc lock" disabled>${icon('icons/none', '？', '#5a6274')}<b>？？？</b></button>`; }).join('');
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
    this.el.addEventListener('change', (e) => { if (e.target.id === 'name') { save.data.name = e.target.value.trim().slice(0, 12) || save.data.name; save.write(); } });
  }
  hide() { this.el.classList.remove('on'); this.el.innerHTML = ''; this.cur = null; }
  show(name) {
    this.cur = name; this.el.classList.add('on');
    this.el.innerHTML = this[name]();
    mount(this.el);
    if (name === 'lobby') this.drawTopo();
    if (name === 'home') startLogoFire(this.el);
  }
  refresh() { if (this.cur) { const sc = this.el.querySelector('.scroll'); const y = sc ? sc.scrollTop : 0; this.show(this.cur); const s2 = this.el.querySelector('.scroll'); if (s2) s2.scrollTop = y; } }

  async act(a, v) {
    const app = this.app, ses = app.session;
    try {
      switch (a) {
        case 'solo': ses.startSolo(); this.tabFromSel(); this.show('lobby'); break;
        case 'host': app.toast('建立房間中…'); await ses.startHost(); this.tabFromSel(); this.show('lobby'); break;
        case 'join': { const code = (document.getElementById('code').value || '').trim(); if (code.length < 4) return app.toast('請輸入房號'); app.toast('連線中…'); await ses.join(code); this.tabFromSel(); this.show('lobby'); break; }
        case 'loadout': this.back = this.cur; this.show('loadout'); break;
        case 'lpick': if (save.isUnlocked(v)) { save.data.char = v; this.sel = v; save.write(); if (ses.lobby.players.length) ses.updateMe(); this.refresh(); } break;
        case 'ltab': this.ltab = v; this.refresh(); break;
        case 'roster': this.back = this.cur; this.sel = save.data.char; this.show('roster'); break;
        case 'talents': this.back = this.cur; this.show('talents'); break;
        case 'gear': this.back = this.cur; this.show('gear'); break;
        case 'evosel': save.setEvoSel(this.sel, v); sfx('click'); if (ses.lobby.players.length && this.sel === save.data.char) ses.updateMe(); this.refresh(); break;
        case 'subsel': if (!save.toggleSub(v)) app.toast('最多選 4 把'); else sfx('click'); if (ses.lobby.players.length) ses.updateMe(); this.refresh(); break;
        case 'gchar': save.data.char = v; save.write(); if (ses.lobby.players.length) ses.updateMe(); this.refresh(); break;
        case 'equip': { const [el, slot] = v.split('_'), c = save.data.char; if (!save.star(c, el, slot)) break; save.setEquip(c, slot, save.equipped(c, slot) === el ? null : el); sfx('click'); if (ses.lobby.players.length) ses.updateMe(); this.refresh(); break; }
        case 'equipset': { const c = save.data.char; for (const s of SLOTS) if (save.star(c, v, s.id)) save.setEquip(c, s.id, v); if (ses.lobby.players.length) ses.updateMe(); this.refresh(); break; }
        case 'unequip': { const c = save.data.char; for (const s of SLOTS) save.setEquip(c, s.id, null); if (ses.lobby.players.length) ses.updateMe(); this.refresh(); break; }
        case 'geartest': { const c = save.data.char; if (v === 'clear') { delete save.data.gear[c]; delete save.data.equip[c]; } else for (const e of ELEMENTS) for (const s of SLOTS) { if (v === 'max') (save.data.gear[c] || (save.data.gear[c] = {}))[e.id + '_' + s.id] = MAX_STAR; else save.addGear(c, e.id, s.id); } save.write(); if (ses.lobby.players.length) ses.updateMe(); this.refresh(); break; }
        case 'back': this.show(this.back === 'lobby' && ses.lobby.players.length ? 'lobby' : 'home'); break;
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
        case 'pick': this.sel = v; this.show('roster'); break;
        case 'use': save.data.char = v; save.write(); if (ses.lobby.players.length) ses.updateMe(); this.show('roster'); break;
        case 'buy': if (save.unlock(v)) { app.toast('已解鎖 ' + CHARS[v].name); sfx('chest'); } else app.toast('金幣不足'); this.show('roster'); break;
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
        case 'backup': this.back = 'home'; this.bkMsg = ''; this.show('backup'); break;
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
      const ic = `<img src="assets/ui/nodes/n_${un ? n.kind : 'lock'}.png" alt="">`, stars = '★'.repeat(cl) + '☆'.repeat(3 - cl);
      const cls = `${un ? (cl ? 'cleared' : 'open') : 'locked'} ${n.id === lb.sel.stage ? 'sel' : ''} k-${n.kind}`, pos = `left:${px(n)}%;top:${py(n)}%;--c:${KIND_COL[n.kind]}`;
      return `<button class="rnode nmed ${cls}" style="${pos}" data-a="node" data-v="${n.id}"><div class="badge">${ic}</div><div class="nm"><b>${n.id}</b> ${n.name}</div><div class="stars">${stars}</div></button>`;
    }).join('');
    const tabs = chOf(serId).map((c) => `<button class="rtab ${c.id === this.tab ? 'on' : ''}" data-a="tab" data-v="${c.id}" ${nodeOpen(c.nodes[0].id, cleared) ? '' : 'disabled'}><i>第 ${c.id} 章</i>${c.name}</button>`).join('');
    // 每一章有自己的主視覺（assets/ui/chapter/c<章>.jpg）；圖還沒載到時底下墊著系列主視覺
    const chArt = `background-image:linear-gradient(180deg,rgba(6,8,13,.2),rgba(6,8,13,.72)),url(assets/ui/chapter/c${ch.id}.jpg),url(assets/ui/series/s${serId}.jpg)`;
    const route = `<div class="route" style="${chArt}"><div class="rtabs">${tabs}</div><svg>${roads}</svg>${nodes}<div class="intro">${ch.intro}</div></div>`;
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
  home() {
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
        <button class="btn primary wide" data-a="solo">單人出擊</button>
        <button class="btn wide" data-a="host">建立房間（最多 4 人）</button>
        <input class="field" id="code" maxlength="5" placeholder="輸入房號" value="${esc(room)}" style="width:100%;text-transform:uppercase;letter-spacing:.2em">
        <button class="btn" data-a="join">加入房間</button>
        <button class="btn ghost wide" data-a="loadout" style="border-color:var(--teal);color:var(--teal)">整備（新・試作）</button>
        <button class="btn ghost" data-a="roster">角色</button>
        <button class="btn ghost" data-a="talents">天賦強化</button>
        <button class="btn ghost" data-a="gear">裝備</button>
        <button class="btn ghost" data-a="shop">商城</button>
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
      return `<div class="slot" style="--c:${SLOT_COLORS[i]}"><i data-p="${c.id}" data-s="52" data-set="${cos}"></i><div><div class="nm">${esc(p.name)}${p.id === ses.myId ? '（你）' : ''}</div><div class="ch">${c.name}・${ROLES[c.role].name}　熟練 ${p.rank | 0}</div></div>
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
        <button class="btn small" data-a="loadout" style="border-color:var(--teal);color:var(--teal)">整備（新）</button><button class="btn small" data-a="roster">更換角色</button><button class="btn small" data-a="talents">天賦</button><button class="btn small" data-a="shop">商城</button><button class="btn small" data-a="gear">裝備</button></div>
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

  // ───────── 角色圖鑑 ─────────
  roster() {
    const cur = save.data.char, sel = CHARS[this.sel] || CHARS[cur];
    const groups = Object.keys(ROLES).map((r) => `<div class="role-h" style="--c:${ROLES[r].color}">${ROLES[r].name}</div><div class="cgrid">${CHAR_LIST.filter((c) => c.role === r).map((c) => {
      const un = save.isUnlocked(c.id);
      return `<button class="ccard ${c.id === sel.id ? 'sel' : ''} ${c.id === cur ? 'cur' : ''} ${un ? '' : 'lock'}" style="--c:${ROLES[r].color}" data-a="pick" data-v="${c.id}">${P(c.id, 72)}<div class="nm">${c.name}</div><div class="${un ? 'wp' : 'cost coin'}">${un ? WEAPONS[c.weapon].name : c.unlock}</div></button>`;
    }).join('')}</div>`).join('');
    const w = WEAPONS[sel.weapon], un = save.isUnlocked(sel.id), rank = save.rank(sel.id), need = MASTERY.need(rank), xp = save.charXp(sel.id), col = ROLES[sel.role].color;
    return `<div class="page">
      <div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">角色</div><div class="sp"></div><div class="coin gold" style="font-weight:700">${save.data.coins}</div></div>
      <div class="roster-grid">
        <div class="panel cards scroll">${groups}</div>
        <div class="panel detail scroll" style="--c:${col}">
          <div class="head">${P(sel.id, 110)}<div><div class="sub">${sel.en}</div><h2>${sel.name}</h2><div style="margin-top:4px"><span class="tag" style="--c:${col}">${ROLES[sel.role].name}</span> <span class="tag">${sel.cls}</span>${sel.species !== '—' ? ` <span class="tag">${sel.species}</span>` : ''}</div></div></div>
          ${sel.quote ? `<div class="quote">「${sel.quote}」</div>` : ''}
          <div style="font-size:13px;line-height:1.6">${sel.desc}</div>
          ${hasLook(sel.id) ? '' : '<div class="tag" style="--c:var(--gold2);align-self:flex-start">外觀待補：收到設定圖後繪製</div>'}
          <div class="stats"><div><b>${sel.hp}</b>生命</div><div><b>${sel.speed}</b>移速</div><div><b>${sel.armor}</b>護甲</div></div>
          <div><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px"><span>熟練度 <b style="color:var(--teal)">Rank ${rank}</b>　<span class="dim">每階 生命 / 傷害 +3%</span></span><span class="dim">${rank >= MASTERY.maxRank ? 'MAX' : xp + ' / ' + need}</span></div><div class="bar"><i style="width:${rank >= MASTERY.maxRank ? 100 : xp / need * 100}%"></i></div></div>
          <div class="kit">${icon('icons/w_' + w.id, w.glyph, col)}<div><b>${w.name}</b>　<span class="dim">專屬武器・自動攻擊</span><ul class="lvlist">${w.lv.map((l, i) => `<li data-l="${i + 2}">${l[0]}</li>`).join('')}</ul></div></div>
          ${evoKit(w, sel.id)}
          ${(w.branch || []).map((bid) => { const bw = WEAPONS[bid]; return `<div class="kit">${icon('icons/w_' + bid, bw.glyph, '#ff8a5a')}<div><b>${bw.name}</b>　<span class="dim">路線分支（二選一）</span><br>${bw.branchDesc}<ul class="lvlist">${bw.lv.map((l, i) => `<li data-l="${i + 2}">${l[0]}</li>`).join('')}</ul></div></div>${evoKit(bw, sel.id)}`; }).join('')}
          <div class="kit">${icon('skills/' + sel.skill.id, '技', '#2de2e6')}<div><b>${sel.skill.name}</b>　<span class="dim">冷卻 ${sel.skill.cd} 秒</span><br>${sel.skill.desc}</div></div>
          <div class="kit">${icon('skills/' + sel.ult.id, '寶', 'var(--gold2)')}<div><b>${sel.ult.name}</b>　<span class="dim">寶具・擊殺充能</span><br>${sel.ult.desc}</div></div>
          ${subPanel()}
          ${sel.sheet ? `<img class="sheet-thumb" src="assets/sheets/${sel.id}.jpg" data-a="sheet" data-v="${sel.id}" alt="${sel.name} 設定圖">` : ''}
          <div style="margin-top:auto">${un ? `<button class="btn primary" style="width:100%" data-a="use" data-v="${sel.id}" ${sel.id === cur ? 'disabled' : ''}>${sel.id === cur ? '目前出戰中' : '選擇出戰'}</button>` : `<button class="btn primary" style="width:100%" data-a="buy" data-v="${sel.id}" ${save.data.coins >= sel.unlock ? '' : 'disabled'}>解鎖　${sel.unlock} 金幣</button>`}</div>
        </div>
      </div></div>`;
  }

  // ───────── 整備：一個角色的所有配置都在這一頁（角色 / 武器 / 裝備 / 御守 / 造型）─────────
  loadout() {
    const cid = CHARS[save.data.char] ? save.data.char : 'tingge', c = CHARS[cid], col = ROLES[c.role].color, tab = this.ltab || 'weapon';
    this.sel = cid;
    const g = save.gearFor(cid), sum = gearSummary(g), cos = save.skinFor(cid), look = cos || sum.set || '';
    const w = WEAPONS[c.weapon], rank = save.rank(cid), need = MASTERY.need(rank), xp = save.charXp(cid);
    const pct = (x) => Math.round(x * 100) + '%', stars = (n, max = MAX_STAR) => `<span class="gst">${'★'.repeat(n)}${'☆'.repeat(max - n)}</span>`;
    // 要顯示的造型圖用到才載入：載好後重畫一次
    { const want = (tab === 'skin' ? SKINS.map((x) => x.id) : []).concat(look ? [look] : []), key = cid + ':' + want.join(',');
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
        <div class="stats"><div><b>${c.hp}</b>生命</div><div><b>${c.speed}</b>移速</div><div><b>${c.armor}</b>護甲</div></div>
        <div style="width:100%"><div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px"><span>熟練度 <b style="color:var(--teal)">Rank ${rank}</b></span><span class="dim">${rank >= MASTERY.maxRank ? 'MAX' : xp + ' / ' + need}</span></div><div class="bar"><i style="width:${rank >= MASTERY.maxRank ? 100 : xp / need * 100}%"></i></div></div>
        <div class="lchips">
          ${chip('武器', evoId && WEAPONS[evoId] ? WEAPONS[evoId].name : w.name, evoId ? 'var(--gold2)' : '#2de2e6', 'weapon')}
          ${chip('裝備', sum.acc || sum.set ? `${sum.acc ? EL[sum.acc].name + '屬性' : '無屬性'}${sum.set ? '・' + EL[sum.set].set : ''}` : '', sum.acc ? EL[sum.acc].color : sum.set ? EL[sum.set].color : '', 'gear')}
          ${chip('御守', cm ? `${CHARM[cm[0]].name} ${'★'.repeat(cm[1])}` : '', cm ? CHARM[cm[0]].color : '', 'charm')}
          ${chip('造型', cos ? SKIN[cos].name : sum.set ? `${EL[sum.set].set}（套裝外觀）` : '原造型', cos ? '#3df2d2' : sum.set ? EL[sum.set].color : '#8f9ab2', 'skin')}
        </div>
        <div class="dim" style="font-size:11.5px;line-height:1.6">選到的角色就是出戰角色。${c.desc}</div></div>`;
    // 右：分頁
    const tabs = [['weapon', '武器'], ['gear', '裝備'], ['charm', '御守'], ['skin', '造型']].map(([v, n]) => `<button class="chtab ${tab === v ? 'on' : ''}" data-a="ltab" data-v="${v}">${n}</button>`).join('');
    let body = '';
    if (tab === 'weapon') {
      body = `<div class="kit">${icon('icons/w_' + w.id, w.glyph, col)}<div><b>${w.name}</b>　<span class="dim">專屬武器・自動攻擊</span><ul class="lvlist">${w.lv.map((l, i) => `<li data-l="${i + 2}">${l[0]}</li>`).join('')}</ul></div></div>
        ${evoKit(w, cid)}
        ${(w.branch || []).map((bid) => { const bw = WEAPONS[bid]; return `<div class="kit">${icon('icons/w_' + bid, bw.glyph, '#ff8a5a')}<div><b>${bw.name}</b>　<span class="dim">路線分支（二選一）</span><br>${bw.branchDesc}<ul class="lvlist">${bw.lv.map((l, i) => `<li data-l="${i + 2}">${l[0]}</li>`).join('')}</ul></div></div>${evoKit(bw, cid)}`; }).join('')}
        <div class="kit">${icon('skills/' + c.skill.id, '技', '#2de2e6')}<div><b>${c.skill.name}</b>　<span class="dim">冷卻 ${c.skill.cd} 秒</span><br>${c.skill.desc}</div></div>
        <div class="kit">${icon('skills/' + c.ult.id, '寶', 'var(--gold2)')}<div><b>${c.ult.name}</b>　<span class="dim">寶具・擊殺充能</span><br>${c.ult.desc}</div></div>
        ${subPanel()}`;
    } else if (tab === 'gear') {
      const slots = SLOTS.map((sl) => { const it = g[sl.id]; return `<div class="gslot" style="--c:${it ? EL[it[0]].color : 'var(--line)'}">${it ? gicon(it[0], sl.id, sl.glyph) : `<span class="gg">${sl.glyph}</span>`}<div><div class="dim" style="font-size:11px">${sl.name}</div>${it ? `<b>${gearName(it[0], sl.id)}</b> ${stars(it[1])}` : '<span class="dim">未裝備</span>'}</div></div>`; }).join('');
      const fx = [];
      if (sum.acc) fx.push(`<div style="color:${EL[sum.acc].color}"><b>武器屬性：${EL[sum.acc].name}</b>　${EL[sum.acc].acc}${sum.set === sum.acc ? `　<span class="tag" style="--c:${EL[sum.acc].color}">三件套強化 ×${SET_MUL}</span>` : ''}</div><div class="dim">打 <b style="color:${EL[BEATS[sum.acc]].color}">${EL[BEATS[sum.acc]].name}</b> 屬性怪有克制加成；打 <b style="color:${EL[BEATEN_BY[sum.acc]].color}">${EL[BEATEN_BY[sum.acc]].name}</b> 屬性怪傷害 −${pct(ADV.weak)}</div>`);
      else fx.push('<div class="dim">沒有武器配件：武器無屬性</div>');
      for (const el in sum.adv) fx.push(`<div>對 <b style="color:${EL[BEATS[el]].color}">${EL[BEATS[el]].name}</b> 屬性怪傷害 <b>+${pct(sum.adv[el])}</b></div>`);
      for (const el in sum.resist) fx.push(`<div><b style="color:${EL[el].color}">${EL[el].name}</b> 屬性怪對你的傷害與負面效果 <b>−${pct(Math.min(0.75, sum.resist[el]))}</b></div>`);
      const rows = ELEMENTS.map((e) => `<div class="grow" style="--c:${e.color}"><button class="gel" data-a="equipset" data-v="${e.id}" title="整套穿上"><b>${e.name}</b><span>${e.set}</span></button>${SLOTS.map((sl) => {
        const st = save.star(cid, e.id, sl.id), on = save.equipped(cid, sl.id) === e.id;
        return `<button class="gitem ${st ? '' : 'none'} ${on ? 'on' : ''}" data-a="equip" data-v="${e.id}_${sl.id}" ${st ? '' : 'disabled'}>${gicon(e.id, sl.id, sl.glyph)}<span class="gn">${sl.name}</span>${st ? stars(st) : '<span class="gst dim">未取得</span>'}${on ? '<i>裝備中</i>' : ''}</button>`;
      }).join('')}</div>`).join('');
      body = `<div class="lgear-top"><div class="gslots">${slots}</div><div class="gfx">${fx.join('')}<button class="btn small ghost" data-a="unequip" style="margin-top:6px;align-self:flex-start">全部卸下</button></div></div>
        <div class="ghead"><span></span>${SLOTS.map((sl) => `<span>${sl.name}</span>`).join('')}</div>${rows}
        <div class="dim" style="font-size:12px;margin-top:10px;line-height:1.8">每個角色有自己的裝備：用哪個角色通關屬性章節，掉的就是那個角色的。點左邊屬性名稱可整套穿上；防具穿滿同屬性三件會換成套裝外觀。<br>克制關係：${['ice', 'fire', 'poison', 'gold', 'wind', 'earth', 'thunder', 'ice'].map((id) => `<b style="color:${EL[id].color}">${EL[id].name}</b>`).join(' → ')}（左邊克制右邊）</div>
        ${DEV ? '<div style="display:flex;gap:6px;margin-top:8px"><button class="btn small" data-a="geartest" data-v="add">測試：全部 +1 星</button><button class="btn small" data-a="geartest" data-v="max">測試：全部 5 星</button><button class="btn small ghost" data-a="geartest" data-v="clear">清空</button></div>' : ''}`;
    } else if (tab === 'charm') {
      const sel = save.data.charmSel;
      body = `<div class="dim" style="font-size:12px;margin-bottom:8px">御守全角色共用，出戰時帶 1 個。首領有機率掉落，也可以用金幣購買；重複取得會升星。</div><div class="lcards">${CHARMS.map((x) => {
        const st = save.charmStar(x.id), max = st >= CHARM_MAX, cost = save.charmCost(x.id), on = sel === x.id;
        return `<div class="lcard ${on ? 'on' : ''} ${st ? '' : 'locked'}" style="--c:${x.color}"><img src="assets/fx/charm_${x.id}.webp" alt=""><div class="lt"><b>${x.name}</b> ${stars(st, CHARM_MAX)}<div class="ds">${charmDesc(x.id, Math.max(1, st))}</div></div>
          <div class="la">${st ? `<button class="btn small ${on ? 'primary' : ''}" data-a="charmset" data-v="${x.id}">${on ? '裝備中' : '裝備'}</button>` : ''}${max ? '' : `<button class="btn small ghost" data-a="charmbuy" data-v="${x.id}" ${save.data.coins < cost ? 'disabled' : ''}>${st ? '升星' : '購買'} <span class="coin">${cost}</span></button>`}</div></div>`; }).join('')}</div>`;
    } else {
      const card = (id, name, sub, act) => `<div class="lskin ${cos === id ? 'on' : ''}"><div class="pic">${id === '' || SPRITE_SHEETS[cid + '_' + id] ? `<i data-p="${cid}" data-s="112" data-set="${id || (sum.set || '-')}"></i>` : '<span class="dim">製作中</span>'}</div><b>${name}</b>${sub ? `<i>${sub}</i>` : ''}${act}</div>`;
      body = `<div class="dim" style="font-size:12px;margin-bottom:8px">造型是純外觀，買一次全角色都能穿，每個角色各自決定穿哪一套。穿著時屬性套裝的效果照常生效。</div><div class="lskins">
        ${card('', sum.set ? EL[sum.set].set : '原造型', sum.set ? '套裝外觀' : '', `<button class="btn small ${cos ? '' : 'primary'}" data-a="skinset" data-v="${cos}" ${cos ? '' : 'disabled'}>${cos ? '換回' : '穿著中'}</button>`)}
        ${SKINS.map((x) => { const own = save.skinOwned(x.id), sale = skinOnSale(x), on = cos === x.id;
          return card(x.id, x.name, x.limited ? saleText(x) : '', own ? `<button class="btn small ${on ? 'primary' : ''}" data-a="skinset" data-v="${x.id}">${on ? '穿著中' : '穿上'}</button>` : sale ? `<button class="btn small ghost" data-a="skinbuy" data-v="${x.id}" ${save.data.coins < x.price ? 'disabled' : ''}>購買 <span class="coin">${x.price}</span></button>` : '<span class="dim" style="font-size:11px">目前未販售</span>'); }).join('')}</div>`;
    }
    return `<div class="page">
      <div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">整備</div><div class="dim" style="font-size:12px">選角色，然後在右邊調整武器、裝備、御守和造型</div><div class="sp"></div><div class="coin gold" style="font-weight:700">${save.data.coins}</div></div>
      <div class="lo-grid">
        <div class="panel lo-chars scroll">${chars}</div>
        <div class="panel lo-mid scroll">${mid}</div>
        <div class="panel lo-right"><div class="chtabs" style="padding:0 0 8px">${tabs}</div><div class="lo-body scroll">${body}</div></div>
      </div></div>`;
  }

  // ───────── 裝備 ─────────
  gear() {
    const cid = save.data.char, c = CHARS[cid], g = save.gearFor(cid), sum = gearSummary(g);
    const pct = (x) => Math.round(x * 100) + '%', stars = (n) => `<span class="gst">${'★'.repeat(n)}${'☆'.repeat(MAX_STAR - n)}</span>`;
    if (sum.set && this._gearKey !== cid + sum.set) { const key = cid + sum.set; loadSet(cid, sum.set).then(() => { this._gearKey = key; if (this.cur === 'gear') this.refresh(); }); }      // 套裝圖載入後重畫一次預覽
    const slots = SLOTS.map((s) => { const it = g[s.id]; return `<div class="gslot" style="--c:${it ? EL[it[0]].color : 'var(--line)'}">${it ? gicon(it[0], s.id, s.glyph) : `<span class="gg">${s.glyph}</span>`}<div><div class="dim" style="font-size:11px">${s.name}</div>${it ? `<b>${gearName(it[0], s.id)}</b> ${stars(it[1])}` : '<span class="dim">未裝備</span>'}</div></div>`; }).join('');
    // 效果說明
    const fx = [];
    if (sum.acc) {
      const a = ACC[sum.acc], m = sum.accMul, e = EL[sum.acc];
      const d = { ice: `命中緩速 ${pct(Math.min(0.6, a.slow * m))}，連續命中 ${a.hits} 次凍結 ${a.freeze} 秒`, fire: `命中點燃：每秒造成該次傷害 ${pct(a.dot * m)}，持續 ${a.dur} 秒`, poison: `命中腐蝕 ${a.dur} 秒：每秒 ${pct(a.dot * m)} 傷害，且敵人承受傷害 +${pct(a.vuln * m)}`, gold: `攻擊力 +${pct(a.dmg * m)}`, wind: `移動速度 +${pct(a.speed * m)}`, earth: `防禦 +${Math.round(a.armor * m)}，命中有 ${pct(a.kbChance * m)} 機率擊退`, thunder: `命中有 ${pct(a.chance * m)} 機率連鎖 ${a.targets} 個敵人（${pct(a.frac)} 傷害）並暈眩` }[sum.acc];
      fx.push(`<div style="color:${e.color}"><b>武器屬性：${e.name}</b>　${d}${sum.set === sum.acc ? `　<span class="tag" style="--c:${e.color}">三件套強化 ×${SET_MUL}</span>` : ''}</div>`);
      fx.push(`<div class="dim">打 <b style="color:${EL[BEATS[sum.acc]].color}">${EL[BEATS[sum.acc]].name}</b> 屬性怪有克制加成；打 <b style="color:${EL[BEATEN_BY[sum.acc]].color}">${EL[BEATEN_BY[sum.acc]].name}</b> 屬性怪傷害 −${pct(ADV.weak)}</div>`);
    } else fx.push('<div class="dim">沒有武器配件：武器無屬性</div>');
    for (const el in sum.adv) fx.push(`<div>對 <b style="color:${EL[BEATS[el]].color}">${EL[BEATS[el]].name}</b> 屬性怪傷害 <b>+${pct(sum.adv[el])}</b>　<span class="dim">（${EL[el].name}裝備）</span></div>`);
    for (const el in sum.resist) fx.push(`<div><b style="color:${EL[el].color}">${EL[el].name}</b> 屬性怪對你的傷害與負面效果 <b>−${pct(Math.min(0.75, sum.resist[el]))}</b></div>`);
    if (sum.set) fx.push(`<div style="color:${EL[sum.set].color}"><b>套裝外觀：${EL[sum.set].set}</b></div>`);
    const have = save.gearCount(cid);
    const rows = ELEMENTS.map((e) => `<div class="grow" style="--c:${e.color}"><button class="gel" data-a="equipset" data-v="${e.id}" title="整套穿上"><b>${e.name}</b><span>${e.set}</span></button>${SLOTS.map((s) => {
      const st = save.star(cid, e.id, s.id), on = save.equipped(cid, s.id) === e.id;
      return `<button class="gitem ${st ? '' : 'none'} ${on ? 'on' : ''}" data-a="equip" data-v="${e.id}_${s.id}" ${st ? '' : 'disabled'}>${gicon(e.id, s.id, s.glyph)}<span class="gn">${s.name}</span>${st ? stars(st) : '<span class="gst dim">未取得</span>'}${on ? '<i>裝備中</i>' : ''}</button>`;
    }).join('')}</div>`).join('');
    return `<div class="page">
      <div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">裝備</div><div class="dim" style="font-size:12px">每個角色有自己的裝備：用哪個角色通關，掉的就是那個角色的</div><div class="sp"></div>
        ${DEV ? '<button class="btn small" data-a="geartest" data-v="add">測試：全部 +1 星</button><button class="btn small" data-a="geartest" data-v="max">測試：全部 5 星</button><button class="btn small ghost" data-a="geartest" data-v="clear">清空</button>' : ''}</div>
      <div class="gchars">${CHAR_LIST.filter((x) => save.isUnlocked(x.id)).map((x) => `<button class="gchar ${x.id === cid ? 'on' : ''}" data-a="gchar" data-v="${x.id}" title="${x.name}">${P(x.id, 44)}<span>${save.gearCount(x.id) || ''}</span></button>`).join('')}</div>
      <div class="gearpage">
        <div class="panel gleft"><div class="gport"><i data-p="${cid}" data-s="150" data-set="${sum.set || ''}"></i></div><div class="nm" style="font-weight:900;font-size:16px;text-align:center">${c.name}</div>
          <div class="gslots">${slots}</div><button class="btn small ghost" data-a="unequip">全部卸下</button>
          <div class="gfx">${fx.join('')}</div></div>
        <div class="panel gright scroll"><div class="dim" style="font-size:12px;margin-bottom:8px">點裝備穿上／卸下；點左邊屬性名稱可整套穿上。防具穿滿同屬性三件才會改變外觀。重複取得會升星（上限 ${MAX_STAR} 星，每星效果 +15%）。${have ? '' : `<br>${c.name} 目前沒有任何裝備：用 ${c.name} 通關屬性章節有機率掉落防具，首領有機率掉落武器配件。`}</div>
          <div class="ghead"><span></span>${SLOTS.map((s) => `<span>${s.name}</span>`).join('')}</div>${rows}
          <div class="dim" style="font-size:12px;margin-top:10px;line-height:1.8">克制關係：${['ice', 'fire', 'poison', 'gold', 'wind', 'earth', 'thunder', 'ice'].map((id) => `<b style="color:${EL[id].color}">${EL[id].name}</b>`).join(' → ')}（左邊克制右邊）<br>克制加成：防具每件 +${pct(ADV.piece)}、同屬性三件 +${pct(ADV.set3)}、武器配件 +${pct(ADV.acc)}、四件全 5 星再 +${pct(ADV.allFive)}（最高 20%）。防具每件抗性 ${pct(RESIST_PER_PIECE)}（隨星數提高）。</div></div>
      </div></div>`;
  }

  // ───────── 天賦 ─────────
  // ───────── 商城 ─────────
  shop() {
    if (this.shopTab === 'skin') return this.shopSkins();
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
          ${st ? `<button class="btn small ${on ? 'primary' : ''}" data-a="charmset" data-v="${c.id}">${on ? '裝備中' : '裝備'}</button>` : ''}
          ${max ? '<span class="dim">已滿星</span>' : `<button class="btn small" data-a="charmbuy" data-v="${c.id}" ${coins < cost ? 'disabled' : ''}>${st ? '升星' : '購買'} <span class="coin">${cost}</span></button>`}
        </div></div>`;
    }).join('');
    return `<div class="page">
      <div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">商城</div><div class="dim" style="font-size:12px">御守：出戰時帶 1 個，全角色共用。重複購買或首領掉落都會升星</div><div class="sp"></div><div class="coin gold" style="font-weight:700">${coins}</div></div>
      <div class="chtabs" style="padding:0 0 0 2px"><button class="chtab on" data-a="shoptab" data-v="charm">御守</button><button class="chtab" data-a="shoptab" data-v="skin">造型</button></div>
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
          ${own ? (ready ? `<button class="btn small ${on ? 'primary' : ''}" data-a="skinset" data-v="${s.id}">${on ? '穿著中（點擊脫下）' : '穿上'}</button>` : '<span class="dim">已擁有</span>')
            : sale ? `<button class="btn small" data-a="skinbuy" data-v="${s.id}" ${coins < s.price ? 'disabled' : ''}>購買 <span class="coin">${s.price}</span></button>` : '<span class="dim">目前未販售</span>'}
        </div></div>`;
    }).join('');
    const chars = CHAR_LIST.filter((c) => save.isUnlocked(c.id)).map((c) => `<button class="chtab ${c.id === ch ? 'on' : ''}" data-a="skinchar" data-v="${c.id}">${c.name}</button>`).join('');
    return `<div class="page">
      <div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">商城</div><div class="dim" style="font-size:12px">造型：純外觀，買一次全角色都能穿；穿著時屬性套裝的效果照常生效</div><div class="sp"></div><div class="coin gold" style="font-weight:700">${coins}</div></div>
      <div class="chtabs" style="padding:0 0 0 2px"><button class="chtab" data-a="shoptab" data-v="charm">御守</button><button class="chtab on" data-a="shoptab" data-v="skin">造型</button></div>
      <div class="chtabs skinchars scroll" style="padding:0 0 0 2px">${chars}</div>
      <div class="shopgrid scroll">${cards}</div></div>`;
  }
  // ───────── 存檔備份（匯出 / 匯入）─────────
  backup() {
    const i = save.summary(), code = save.exportCode();
    return `<div class="page">
      <div class="topbar"><button class="btn small ghost" data-a="back">← 返回</button><div class="title">存檔備份</div><div class="dim" style="font-size:12px">換瀏覽器、換裝置或清除瀏覽資料前，先匯出一份</div></div>
      <div class="bkgrid scroll">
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
