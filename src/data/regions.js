// 正式版（v3）區域與關卡：每區 3 張大地圖、每張地圖 5 關。關卡都是割草模式（sim/horde.js）。
// 同一張地圖的 5 關用同一顆 mapSeed（地形相同），目標與怪物組合不同：
//   survive 生存／hunt 精英討伐／boss 割草推進後首領決戰（探索、佔點已拿掉：專注割草）
// 這個檔案會把關卡登記進 STAGES，用到 v3 關卡的地方要先 import 一次。
import { STAGES, CHAPTERS } from './chapters.js';

const GOAL_NAME = { explore: '探索', survive: '生存', hold: '佔點', hunt: '精英討伐', boss: '首領' };
export { GOAL_NAME };

// 劇情：每關開打前的一小段對話 [說話的人, 台詞]。「你」是被 UNTAG 救下的新成員，出戰角色可以自由選。
export const REGIONS = [
  {
    id: 1, name: '下城區', sub: 'DOWNTOWN', lv: [1, 10], el: null, art: 'rm_r1',      // art：選關地圖的背景插圖（assets/ui/）
    intro: '你被系統判定為「錯誤」，正被押去格式化。押送車在霓虹後巷翻了——一群撕掉標籤的人把你拖下車。',
    maps: [
      {
        id: 'alley', name: '霓虹後巷', sub: 'NEON BACK ALLEY', lv: [1, 3], theme: 'slums', mapKind: 'alley', mapSeed: 11001,
        pool: [['r1cat', 5], ['r1bag', 3], ['r1drone', 3, 20], ['r1sign', 2, 60], ['r1tagger', 1.2, 90], ['r1cone', 1.5, 120]],
        swarm: [['r1cat', 4], ['r1drone', 3], ['r1bag', 2]], elites: [['r1captain', 1]], mini: 'r1captain', boss: 'r1sweeper',
        stages: [
          { goal: 'survive', name: '翻覆的押送車', lv: 1, story: [['庭哥', '醒了？別看那張「錯誤」標籤了，撕掉就好。'], ['狗企', '巡邏機已經包過來了，接應的車還要一陣子。'], ['庭哥', '那就在這裡撐到車來。路上的東西會自己動起來，打就對了。']] },
          { goal: 'survive', name: '鐵捲門街', lv: 1, story: [['狗企', '鐵捲門卡住了，我來撬，給我四分半。'], ['庭哥', '四分半？……好，那就撐四分半。'], ['少年', '野貓又來了，牠們身上的標籤全是亂碼！']] },
          { goal: 'hunt', name: '地下停車場', lv: 2, story: [['少年', '執法隊在停車場集合，帶頭的是隊長。'], ['庭哥', '不打掉他們，據點遲早曝光。'], ['庭哥', '一個一個收拾。']] },
          { goal: 'survive', name: '24 小時便利商店', lv: 2, story: [['狗企', '便利商店的收銀機連著系統的線路。'], ['狗企', '給我四分半，我把我們的位置從系統地圖上抹掉。'], ['庭哥', '守住店門口，怪交給我們。']] },
          { goal: 'boss', name: '清道夫出動', lv: 3, story: [['狗企', '地面在震……是清道夫。系統派它來回收「錯誤」。'], ['庭哥', '那台車會把整條街吸乾淨，連我們一起。'], ['清道夫', '偵測到未分類廢棄物。開始清掃。']], clear: [['庭哥', '清道夫倒了，車身上的標籤也撕掉了。'], ['狗企', '往地下走。格鬥城裡有通往據點的路。']] },
        ],
      },
      {
        id: 'arena', name: '地下格鬥城', sub: 'UNDERGROUND ARENA', lv: [4, 6], theme: 'arena', mapKind: 'arena', mapSeed: 22002,
        pool: [['r1chip', 5], ['r1cat', 3], ['r1bag', 2], ['r1cone', 2, 40], ['r1sign', 1.5, 60], ['r1riot', 1.2, 120]],
        swarm: [['r1chip', 4], ['r1cat', 3], ['r1cone', 2]], elites: [['r1bruiser', 2], ['r1captain', 1]], mini: 'r1bruiser', boss: 'r1cageking',
        stages: [
          { goal: 'survive', name: '屋頂與天台', lv: 4, story: [['少年', '從屋頂下去最快，可是天台上全是被貼了「選手」的打手。'], ['庭哥', '那就站在這裡，讓他們一波一波上來。']] },
          { goal: 'hunt', name: '選手休息區', lv: 4, story: [['少年', '這些打手以前都是普通人，被貼上「選手」就只會打架。'], ['庭哥', '打倒他們，標籤就會鬆掉。'], ['少年', '……我以前也差點被貼上。']] },
          { goal: 'survive', name: '賭盤大廳', lv: 5, story: [['少年', '整個大廳都在下注，賭我們撐不過四分半。'], ['庭哥', '那就讓他們全賠光。']] },
          { goal: 'hunt', name: '地下賭場', lv: 5, story: [['狗企', '賭場的籌碼機是系統的金流節點，打手和執法隊在看守。'], ['狗企', '把看守的全打倒，我們就有錢蓋據點了。'], ['庭哥', '籌碼蟲被打會噴錢，順手撿。']] },
          { goal: 'boss', name: '籠中王', lv: 6, story: [['少年', '那是籠中王。被貼上「冠軍」，一輩子出不了籠子。'], ['庭哥', '那張標籤就是他的籠子。'], ['籠中王', '進了籠子的人，只有一個能走出去。']], clear: [['籠中王', '……標籤，掉了？'], ['籠中王', '原來籠門一直是開著的。'], ['狗企', '通往據點的入口打開了。下一站：標籤塔。']] },
        ],
      },
      {
        id: 'plaza', name: '標籤塔廣場', sub: 'TAG TOWER PLAZA', lv: [7, 10], theme: 'void', mapKind: 'plaza', mapSeed: 33003,
        pool: [['r1drone', 4], ['r1cat', 3], ['r1tagger', 1.2, 60], ['r1cone', 2], ['r1riot', 1.5, 60], ['r1sign', 1.5, 90]],
        swarm: [['r1drone', 4], ['r1cat', 3], ['r1cone', 2]], elites: [['r1captain', 1], ['r1sniper', 1], ['r1bruiser', 1]], mini: 'r1sniper', boss: 'r1judge',
        stages: [
          { goal: 'survive', name: '塔前大廣場', lv: 7, story: [['狗企', '標籤塔在廣場正中間，整個下城區的標籤都從這裡發出來。'], ['庭哥', '先在廣場站穩腳步，讓系統知道我們來了。']] },
          { goal: 'hunt', name: '執法總隊', lv: 8, story: [['少年', '狙擊手在高處，執法隊在地面，打手守門。'], ['庭哥', '全部清掉，路就開了。']] },
          { goal: 'survive', name: '廣播柱', lv: 8, story: [['狗企', '廣場上的廣播柱在幫塔放大訊號，我得一根一根拆掉。'], ['狗企', '給我四分半，別讓任何東西靠近。']] },
          { goal: 'hunt', name: '標籤塔內部', lv: 9, story: [['狗企', '塔裡的門要管理員卡，卡在巡邏的隊長身上。'], ['庭哥', '那就把他們全找出來。審查官就在最上面。']] },
          { goal: 'boss', name: '審查官', lv: 10, story: [['審查官', '錯誤。錯誤。錯誤。全部駁回。'], ['庭哥', '你蓋了一輩子的章，有沒有替自己蓋過一張？'], ['審查官', '我的標籤是「審查官」。我不需要別的。']], clear: [['審查官', '……原來我也只是被貼上去的。'], ['狗企', '標籤塔倒了！系統地圖上的空白變大了——據點顯形了！'], ['庭哥', '歡迎回家。下一站，冷凍封存庫。']] },
        ],
      },
    ],
  },
];

// 把關卡登記進 STAGES（id：R1-1 … R1-15）。強度隨等級線性上升，首領關稍高。
const BASE = CHAPTERS[0].nodes[0];
for (const R of REGIONS) {
  let n = 0;
  for (const M of R.maps) for (const S of M.stages) {
    n++;
    const id = `R${R.id}-${n}`, boss = S.goal === 'boss';
    S.id = id;
    STAGES[id] = Object.assign({}, BASE, {
      id, name: S.name, kind: boss ? 'boss' : S.goal === 'hunt' ? 'elite' : 'normal', v3: true, region: R.id, map: M.id, mapName: M.name,
      horde: true, layout: 'horde', theme: M.theme, mapKind: M.mapKind, mapSeed: M.mapSeed, outdoor: true,
      lv: S.lv, diff: Math.round((1 + (S.lv - 1) * 0.06) * (boss ? 1.05 : 1) * 100) / 100, goal: S.goal,
      // 個人關卡：小地圖（約大地圖的 1/4.5）、一關 4～6 分鐘；大地圖與長時間留給之後的世界王
      size: [76, 56], maxE: 200, waveEvery: 45, eliteEvery: 75,
      dur: S.goal === 'survive' ? 270 : S.goal === 'boss' ? 200 : 300, holdS: 30, exitS: 20, huntN: 8 + Math.floor(S.lv / 5) * 2, huntEvery: 24,
      xpMul: 0.6, coins: 40 + S.lv * 12, pool: M.pool, swarm: M.swarm, elites: M.elites, mini: M.mini, boss: M.boss,
      story: S.story, clearStory: S.clear || null, next: [], pos: [0, 0], objs: [], hazard: null, devices: null, shapes: null, chapter: 1, series: 1, coinMul: 1,
    });
  }
}
// 選關地圖上 15 個關卡平台的位置（百分比）：三段地圖由左到右，每段第 5 個是首領平台。區域可以用 R.nodes 自己指定。
export function regionNodes(R) {
  if (R.nodes) return R.nodes;
  const out = [];
  for (let i = 0; i < 15; i++) out.push([7 + i * 86 / 14, 52 + Math.sin(i * 1.3 + 0.4) * 9 - (i % 5 === 4 ? 3 : 0)]);
  return out;
}
export function regionStages(rid) { const R = REGIONS.find((r) => r.id === rid); return R ? R.maps.flatMap((m) => m.stages.map((s) => STAGES[s.id])) : []; }

// ───── 世界地圖（正式版）─────
// 十個區域沿著一條螺旋路線排列，就是系統處理廢棄物的路線——
// 從下城區被抓走，往外經過冷凍、焚化，被丟到最外圈的荒地；再從汙水塔的管線往上打，最後回到正中央的系統核心。
// 畫成冒險羊皮紙地圖：一塊大陸，路線從南岸的下城區出發，順時針沿海岸繞到 8，再往內到 9、10。
// pos：在 assets/ui/world_v3.webp 上的位置（百分比）；fog：黑霧大小（圖寬的百分比）。ready：已經做好可以玩。
export const WORLD = [
  { id: 1, name: '下城區', sub: 'DOWNTOWN', lv: [1, 10], el: '無', col: '#ff4fd8', pos: [49, 80], fog: 18, ready: true },
  { id: 2, name: '冷凍封存庫', sub: 'COLD STORAGE', lv: [11, 20], el: '冰', col: '#7fd8ff', pos: [19, 70], fog: 20 },
  { id: 3, name: '焚化熔爐', sub: 'INCINERATOR', lv: [21, 30], el: '火', col: '#ff8a3d', pos: [15, 46], fog: 20 },
  { id: 4, name: '汙染荒地', sub: 'WASTELAND', lv: [31, 40], el: '毒', col: '#9dff3c', pos: [20, 19], fog: 20 },
  { id: 5, name: '上城區金庫', sub: 'UPPER VAULT', lv: [41, 50], el: '金', col: '#ffd24d', pos: [40, 12], fog: 20 },
  { id: 6, name: '訊號高塔', sub: 'SIGNAL SPIRES', lv: [51, 60], el: '風', col: '#b8f5e0', pos: [65, 11], fog: 18 },
  { id: 7, name: '地底根系', sub: 'ROOT NETWORK', lv: [61, 70], el: '土', col: '#d9a066', pos: [83, 28], fog: 20 },
  { id: 8, name: '電網中樞', sub: 'GRID HUB', lv: [71, 80], el: '雷', col: '#7ab8ff', pos: [84, 62], fog: 20 },
  { id: 9, name: '數據之海', sub: 'DATA SEA', lv: [81, 90], el: '混合', col: '#3df2d2', pos: [65, 58], fog: 20 },
  { id: 10, name: '系統核心', sub: 'SYSTEM CORE', lv: [91, 100], el: '全', col: '#ffffff', pos: [49, 41], fog: 18 },
];
// UNTAG 據點：系統地圖上一塊「沒有網格的空白」，每撕掉一座標籤塔就擴大一圈
export const BASE_POS = [62, 85];
// 劇情過場：對話框＋插圖。prologue 第一次打開世界地圖時播；end<n> 打倒第 n 區的區域首領後回到世界地圖時播
export const INTERLUDES = {
  prologue: { img: 'st_prologue', title: '序章　錯誤', lines: [
    ['', '系統 TAG 替世上每個存在貼上標籤。標籤決定你是誰、能做什麼。'],
    ['', '今天，你的標籤被改成了「錯誤」。押送車正把你載去格式化。'],
    ['', '——然後，車在霓虹後巷翻了。'],
    ['庭哥', '還活著嗎？抓住我的手。'],
    ['狗企', '動作快，巡邏機三分鐘內就到。'],
    ['庭哥', '我們叫 UNTAG，一群把標籤撕掉的人。歡迎加入——先活過今晚再說。'],
  ] },
  end1: { img: 'st_base', title: '據點顯形', lines: [
    ['', '審查官倒下，廣場上的標籤塔跟著崩塌。'],
    ['狗企', '看系統地圖！下城區中間那塊空白……變大了。'],
    ['庭哥', '那就是我們的據點。系統看不見那裡，以後也不會看見。'],
    ['少年', '大家都在搬東西進來了，連以前被貼上「選手」的打手都來了。'],
    ['少年', '還有那些撕掉標籤的野貓、垃圾袋、路錐……牠們好像很喜歡這裡。'],
    ['狗企', '等等，有訊號……是求救訊號，從城外的冷凍封存庫發出來的。'],
    ['狗企', '頻率是舊的 UNTAG 暗號。被抓走的前一代成員，可能還活著。'],
    ['庭哥', '那就去把他們帶回來。下一站：冷凍封存庫。'],
  ] },
};
