// 分支技能專屬特效 — 第 D 組。只改這個檔就好，種類會自動登錄（見 src/fx/index.js）。
// 繪製函式的 H = { FXS, disc, tinted, TAU, fx }；z / p 是快照裡的區域 / 子彈（z.p 為 0→1 的進度、z.r 半徑、z.a 角度、z.len 長度、z.aux 自訂整數）。
export default {
  proj: [],       // 新子彈種類（名稱不可與既有重複）
  zone: [],       // 新區域種類
  sprites: [],    // assets/fx/<名稱>.webp
  pspr: {},       // 子彈貼圖：種類: [素材, 寬度, 'aim' | 'spin' | '']
  projDraw: {},   // 自訂子彈繪製：種類: (g, p, t, H) => {}，座標已平移到子彈位置
  ground: {},     // 地面層：種類: (g, z, t, H) => {}
  beam: {},       // 有 len 的長條區域（畫在子彈層）：種類: (g, z, t, H) => {}
  over: {},       // 畫在角色之上：種類: (g, z, t, H) => {}
};
