// 進入點：把存檔、連線、畫面、輸入串起來。
import { save, DEV } from './core/save.js';
import { perf } from './core/perf.js';
import { SUP } from './data/supply.js';
import { sfx, setVolume, setMusicVolume, music, unlockAudio } from './core/audio.js';
import { Session } from './net/session.js';
import { Renderer } from './render/renderer.js';
import { loadSprites, loadSpritesRest } from './render/chibi.js';
import { loadEnemySprites } from './render/enemySprites.js';
import { loadMapTextures, mapReady, MapRenderer, loadIndoor, indoorReady } from './render/map.js';
import { loadFxSprites } from './render/fxsprites.js';
import { Screens } from './ui/screens.js';
import { Hud } from './ui/hud.js';
import { Chat } from './ui/chat.js';
import { Input } from './ui/input.js';
import { CHARS } from './data/characters.js';
import { STAGES } from './data/chapters.js';
import { cloud } from './net/cloud.js';
import { WbNet } from './net/wbnet.js';
import { wbPrepare } from './data/wboss.js';

const qs = new URLSearchParams(location.search);
save.load();
if (/^[A-H]$/i.test(qs.get('logo') || '')) document.documentElement.style.setProperty('--logo', '"Logo' + qs.get('logo').toUpperCase() + '"');
if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
setVolume(save.data.settings.sfx); setMusicVolume(save.data.settings.music);
music('menu');
addEventListener('pointerdown', unlockAudio, { once: true });
addEventListener('keydown', unlockAudio, { once: true });

const app = {
  session: new Session(), input: new Input(), rt: null, renderer: null, frame: null,
  canvas: document.getElementById('game'),
  toast(msg) { const t = document.getElementById('toast'), d = document.createElement('div'); d.textContent = msg; t.appendChild(d); setTimeout(() => d.remove(), 3100); while (t.children.length > 3) t.firstChild.remove(); },

  startGame(rt, msg) {
    this.rt = rt; this.frame = null;
    this.screens.hide();
    this.renderer = new Renderer(this.canvas, rt.view.L, rt.myId, msg.players);
    { const th = rt.view.L.theme, r = this.renderer; if (!mapReady(th)) loadMapTextures(th).then(() => { if (this.renderer === r) r.map = new MapRenderer(rt.view.L); });
      const mk = rt.view.L.horde && rt.view.L.mapKind; if (mk && !indoorReady(mk)) loadIndoor(mk).then(() => { if (this.renderer === r) r.map = new MapRenderer(rt.view.L); }); }      // 場景貼圖還沒載好：先用程式繪製，載好後換上
    this.renderer.fx.onSfx = (n) => { if (n === 'boss') music('boss'); sfx(n); };
    music('s' + (STAGES[msg.stage] ? STAGES[msg.stage].series : 1));
    this.renderer.fx.opts.shake = save.data.settings.shake; this.renderer.fx.opts.dmgNum = save.data.settings.dmgNum;
    rt.view.onEvent = (ev) => { if (ev[0] === 'evo' && ev[1] === rt.myId && ev[3]) { const c = (msg.players.find((q) => q.id === rt.myId) || {}).charId; if (c && save.unlockEvo(c, ev[3])) this.toast('已永久解鎖進化武器：' + ev[2] + '（可在角色頁切換）'); } this.renderer.fx.event(ev, this.frame && this.frame.players); };
    rt.onEnd = (res) => { if (this.wb) { res.wb = { dmg: this.wb.mine, why: this.wb.why }; this.wb.close(); } this.hud.showResult(res); };
    { const used = save.useSupplies(msg.stage); if (used.length) setTimeout(() => this.toast('補給生效：' + used.map((id) => SUP[id].name).join('、')), 600); }      // 第 11 項：帶進來的補給開場用掉
    if (msg.stage === 'WB') this.wb = new WbNet(this, rt, save.data.char + '|' + (save.skinFor(save.data.char) || ''));
    this.hud.start(rt, msg);
    this.input.enabled = true;
    this.input.onPause = () => this.hud.togglePause();
  },
  // 世界王戰場：單人模擬＋戰場連線（其他玩家由 WbNet 畫進來）
  startWB() { if (this.session.party) { this.toast('世界王戰場是個人入場：請先在隊伍面板離開隊伍'); return; } wbPrepare(save.data.cleared); this.session.startSolo(); this.session.lobby.sel = { stage: 'WB', diff: 0 }; this.session.launch(); },
  stopGame() { if (this.wb) { this.wb.close(); this.wb = null; } music('menu'); this.input.enabled = false; this.hud.stop(); this.rt = null; this.renderer = null; this.frame = null; const g = this.canvas.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.canvas.width, this.canvas.height); },
  // 結算後回大廳
  endGame() { if (this.session.party) { this.stopGame(); this.session.backToLobby(); save.lastRes = null; this.screens.show('plaza'); return; }      // 大廳組隊：打完回大廳，隊伍保留
    if (this.isTut()) { this.stopGame(); this.session.backToLobby(); this.screens.afterTut(); return; }      // 新手教學打完：回大廳開始導覽
    const v3 = this.isV3(); this.stopGame(); this.session.backToLobby(); if (v3) { this.screens.afterV3(); return; } if (!this.screens.cur) this.screens.show('lobby'); },
  isTut() { const st = STAGES[this.session.lobby.sel && this.session.lobby.sel.stage]; return !!(st && st.tut); },
  isV3() { const st = STAGES[this.session.lobby.sel && this.session.lobby.sel.stage]; return !!(st && st.v3 && this.session.mode !== 'client'); },
  // 中途離開
  quitGame() {
    const tr = this.hud && this.hud.trainEl; if (tr) { tr.remove(); this.hud.trainEl = null; this.hud.el.classList.remove('training'); }
    if (this.session.party) {      // 大廳組隊：隊長放棄＝全隊回大廳；隊員自己先回大廳（還在隊伍裡）
      this.stopGame(); save.lastRes = null;
      if (this.session.isHost()) this.session.backToLobby(); else { this.session.stopRt(); const me = this.session.me(); if (me) me.ready = false; }
      this.screens.show('plaza'); return;
    }
    if (this.isTut()) { this.stopGame(); save.lastRes = null; this.session.backToLobby(); this.screens.afterTut(true); return; }      // 中途略過教學
    const v3 = this.isV3(); this.stopGame();
    if (v3 && this.session.lobby.sel.stage === 'WB') { save.lastRes = null; this.session.backToLobby(); this.screens.back = 'plaza'; this.screens.show('wboss'); return; }
    if (v3) { save.lastRes = null; this.session.backToLobby(); this.screens.rsel = null; this.screens.show('region'); return; }
    if (tr) { this.session.lobby.sel = { stage: '1-1', diff: 0 }; this.session.backToLobby(); this.screens.back = this.screens.loBack = 'home'; this.screens.show('loadout'); return; }
    if (this.session.mode === 'client') { this.session.leave(); this.session.lobby.players = []; this.screens.show('home'); } else { this.session.backToLobby(); if (!this.screens.cur) this.screens.show('lobby'); }
  },
};
app.screens = new Screens(app);
app.hud = new Hud(app);
app.chat = new Chat(app);
app.saveName = () => save.data.name;
save.onWrite = () => cloud.touch();
cloud.onReplace = () => { app.screens.sel = save.data.char; if (app.screens.cur && app.screens.cur !== 'plaza' && !app.rt) app.screens.refresh(); };
cloud.onStatus = () => { if (app.screens.cur === 'backup') app.screens.refresh(); };
cloud.init(save);                     // 沒設定伺服器時什麼都不做
addEventListener('pagehide', () => cloud.flush());
document.addEventListener('visibilitychange', () => { if (document.hidden) cloud.flush(); });
window.__cloud = cloud;
window.__app = app;                       // 方便除錯 / 自動化測試

app.session.on('lobby', () => {
  if (app.rt && app.session.rt) return;
  if (app.session.party) {      // 大廳組隊：不開舊的房間畫面，更新大廳的隊伍面板
    if (app.rt && app.hud.mode === 'result') return;      // 隊員還在看結算：等自己按「返回大廳」
    if (app.rt) { app.stopGame(); app.screens.show('plaza'); app.toast('隊長結束了這一場'); return; }
    if (app.screens.cur === 'plaza' && app.screens.plazaRun) app.screens.plazaRun.party(); else if (app.screens.cur === 'lobby') app.screens.show('plaza'); else if (app.screens.cur === 'region' && app.session.isHost()) app.screens.refresh();      // 隊長在選關：隊員按準備後更新出發按鈕
    return;
  } if (app.rt) app.stopGame(); if (app.isV3() || app.isTut()) return; if (app.screens.cur === 'lobby' || !app.screens.cur) { app.screens.tabFromSel(); app.screens.show('lobby'); } });
app.session.on('start', (rt, msg) => { const go = () => { if (app.session.rt === rt) app.startGame(rt, msg); }; if (app.assetsLoaded) go(); else { app.toast('載入中…'); (app.assetsReady || Promise.resolve()).then(() => { app.assetsLoaded = true; go(); }); } });
app.session.on('note', (s) => { app.toast(s); if (app.chat.where) app.chat.system(s); });
app.session.on('chat', (id, s) => app.chat.onMsg(id, s));
app.session.on('dropped', (why, party) => {
  const inGame = !!app.rt; app.stopGame(); app.session.lobby.players = []; app.toast(why);
  if (!party) { app.screens.show('home'); return; }
  if (app.screens.cur === 'plaza' && app.screens.plazaRun) app.screens.plazaRun.party(); else if (inGame || !app.screens.cur || app.screens.cur === 'lobby') app.screens.show('plaza');      // 隊伍解散：留在原本的畫面，正在打的人回大廳
});

addEventListener('resize', () => { if (app.renderer) app.renderer.resize(); });
// 分頁切到背景時畫面迴圈會停：先把自己的輸入歸零，角色才不會一直往同方向走
document.addEventListener('visibilitychange', () => { if (document.hidden && app.rt) { app.input.keys.clear(); app.input.btn = 0; app.rt.setInput(0, 0, 0); } });

// 測試用（單人）：直接把專屬武器升滿、對應被動升到門檻，下一次升級就會出現進化卡。
// 網址 ?quick=1-1,laoliu&evo=1；或遊戲中按 F9。
async function grantEvoReady() {
  const rt = app.rt, W = rt && rt.world;
  if (!W) return;
  const { applyOption } = await import('./sim/player.js');
  const p = W.player(rt.myId), main = p.weapons[0];
  while (main.level < main.def.maxLv) applyOption(W, p, { k: 'w', id: main.def.id, lv: 1 });
  const evo = main.def.evo;
  if (!evo) return app.toast(main.def.branch ? '這把武器要先選路線分支，升滿後再按一次 F9' : '這個角色的進化還沒做');
  while ((p.passives[evo.passive] || 0) < evo.need) applyOption(W, p, { k: 'p', id: evo.passive });
  app.hud.build = p.weapons.map((w) => ({ k: 'w', id: w.def.id, lv: w.level })).concat(Object.keys(p.passives).map((id) => ({ k: 'p', id, lv: p.passives[id] })));
  app.hud.renderBuild(); W.lvQueue++;
  app.toast('測試：進化條件已達成，選金色的進化卡');
}
app.grantEvoReady = grantEvoReady;
addEventListener('keydown', (e) => { if (app.wb && /^Digit[1-6]$/.test(e.code)) app.wb.emote(+e.code[5] - 1); });      // 世界王戰場：1～6 送表情
addEventListener('keydown', (e) => { if (e.code === 'F9' && app.rt && app.session.mode === 'solo') { e.preventDefault(); grantEvoReady(); } });

let last = performance.now();
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  const rt = app.rt;
  if (!rt || !app.renderer) return;
  if (perf.tick(dt) && app.renderer) app.renderer.resize();      // 手機跟不上：自動降一階解析度
  const inp = app.input.read();
  rt.setInput(inp.mx, inp.my, inp.k);
  rt.update(dt);
  const f = rt.view.frame(t / 1000, dt);
  if (!f.hud) return;
  if (app.wb) app.wb.inject(f, dt);
  app.frame = f;
  app.renderer.draw(f, dt);
  app.hud.update(f, dt);
}
requestAnimationFrame(loop);

await loadSprites();
// 其餘（怪物、特效、進化造型）在背景載入，不擋主選單；真的開打前會等它們載完
app.assetsReady = Promise.all([loadEnemySprites(), loadFxSprites()]); app.assetsReady.then(() => { app.assetsLoaded = true; loadSpritesRest(); });      // 進化造型（約 4MB）不擋開場：等怪物與特效載完才在背景抓，還沒到就先用原造型                      // 圖片立繪要先載好，選單上的頭像才畫得出來
// 啟動畫面。?quick=1-1,tingge 直接開一場單人（開發用）
if (qs.get('set')) window.__SET = qs.get('set');
if (qs.get('quick')) {
  const [stage, ch] = qs.get('quick').split(',');
  if (CHARS[ch] && (DEV || save.isUnlocked(ch))) save.data.char = ch;
  app.session.startSolo();
  if (STAGES[stage]) app.session.lobby.sel = { stage, diff: +(qs.get('diff') || 0) };
  if (qs.get('fastult')) app.session.lobby.players[0].bonus.ult = 40;        // 測試用：寶具幾乎隨時可放
  app.session.launch();
  if (qs.get('evo')) grantEvoReady();
} else app.screens.show('home');
if (DEV) app.toast('開發模式：全角色解鎖，進度不會存檔');
