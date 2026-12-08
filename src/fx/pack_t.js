// 角色特效 — 第 T 組：劇情加入的角色（原始碼）。種類會自動登錄（見 src/fx/index.js）。
// 繪製函式的 H = { FXS, disc, tinted, TAU, fx }；z.p 為 0→1 的進度、z.on = 預警已結束、z.r 半徑、z.aux 自訂整數。
// 原始碼＝像素彈（aux = 屬性 0～6，7 = 七屬性一起）、改寫區、刪除區、程式碼雨、創世領域、存檔光環、刪除光束、換屬性爆發。
// yfx_del 是透明底的物件圖，其餘是黑底光效圖（加亮混合）。
const fade = (z, a, b) => Math.max(0, Math.min(1, z.p * a, (1 - z.p) * b));
const add = (g) => { g.globalCompositeOperation = 'lighter'; };
const norm = (g) => { g.globalCompositeOperation = 'source-over'; };
// 七種屬性的顏色：冰、火、毒、金、風、土、雷
export const ELC = ['#8fe8ff', '#ff7a3a', '#9be04a', '#ffd34a', '#7ff0c8', '#d49a5a', '#c9a0ff'];
const col = (i, t) => (i >= 7 ? ELC[((t * 8) | 0) % 7] : ELC[i] || '#8fe8ff');
const spark = (H, x, y, n, v, c) => H.fx.spark(x, y, n, c || '#bff8ff', v || 120, 0.4, 2.5, true, 160);
function img(g, im, x, y, w, rot, alpha, glow) {
  if (!im || alpha <= 0) return;
  const h = w * im.height / im.width;
  g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.globalAlpha = Math.min(1, alpha); if (glow) add(g);
  g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); g.globalAlpha = 1;
}
// 地上一塊方形（壓扁成透視）
function tile(g, im, x, y, S, alpha, glow) {
  if (!im || alpha <= 0) return;
  g.save(); g.globalAlpha = Math.min(1, alpha); if (glow) add(g);
  g.drawImage(im, x - S, y - S * 0.62, S * 2, S * 1.24); g.restore(); g.globalAlpha = 1;
}
// 用屬性色染一層（加亮）
function tint(g, x, y, S, c, a) { g.save(); add(g); g.globalAlpha = a; g.fillStyle = c; g.fillRect(x - S, y - S * 0.62, S * 2, S * 1.24); g.restore(); g.globalAlpha = 1; }

export default {
  proj: ['ym_pixel'],
  zone: ['ym_patch', 'ym_del', 'ym_world', 'ym_rain', 'ym_drop', 'ym_save', 'ym_beam', 'ym_swap'],
  sprites: ['yfx_patch', 'yfx_drop', 'yfx_world', 'yfx_save', 'yfx_beam', 'yfx_swap', 'yfx_del'],
  pspr: {},
  projDraw: {
    ym_pixel(g, p, t, H) {                // 像素彈：一顆發光的方塊，拖著兩顆小方塊（屬性色）
      const c = col(p.aux, t + p.id); g.rotate(p.a);
      add(g);
      g.globalAlpha = 0.35; g.fillStyle = c; g.fillRect(-14, -9, 18, 18);
      g.globalAlpha = 1; g.fillStyle = c; g.fillRect(-7, -7, 14, 14); g.fillStyle = '#ffffff'; g.fillRect(-3, -3, 6, 6);
      g.globalAlpha = 0.6; g.fillStyle = c; g.fillRect(-20, -3, 6, 6); g.globalAlpha = 0.35; g.fillRect(-29, 1, 5, 5);
      norm(g); g.globalAlpha = 1;
      if (Math.random() < 0.25) spark(H, p.x, p.y, 1, 40, c);
    },
  },
  ground: {
    ym_patch(g, z, t, H) {                // 重新編譯：先閃框，接著整塊重寫亮起來，慢慢淡掉
      const S = z.r, c = col(z.aux, t);
      if (!z.on) { g.save(); g.globalAlpha = 0.4 + 0.4 * Math.sin(t * 20); g.strokeStyle = c; g.lineWidth = 3; g.setLineDash([10, 6]); g.strokeRect(z.x - S, z.y - S * 0.62, S * 2, S * 1.24); g.restore(); return; }
      const f = fade(z, 10, 4), boom = Math.max(0, 1 - (z.p - 0.143) * 14);      // 只能用會同步的 z.p（預警 0.5 秒／全長 3.5 秒）
      tile(g, H.FXS.yfx_patch, z.x, z.y, S, f * (0.3 + 0.4 * boom), true);
      tint(g, z.x, z.y, S, c, 0.05 * f + 0.12 * boom);
      g.save(); g.globalAlpha = 0.8 * f; g.strokeStyle = c; g.lineWidth = 3; g.strokeRect(z.x - S, z.y - S * 0.62, S * 2, S * 1.24); g.restore(); g.globalAlpha = 1;
      if (Math.random() < 0.6) spark(H, z.x + (Math.random() - 0.5) * S * 2, z.y + (Math.random() - 0.5) * S * 1.2, 1, 60, c);
    },
    ym_del(g, z, t, H) {                  // 刪除區：地上一塊黑紫色的「已刪除」方塊，邊緣閃爍
      const S = z.r, f = fade(z, 12, 5);
      tile(g, H.FXS.yfx_del, z.x, z.y, S * (0.92 + 0.04 * Math.sin(t * 13 + z.id)), f * 0.92, false);
      if (Math.random() < 0.3) spark(H, z.x + (Math.random() - 0.5) * S * 2, z.y + (Math.random() - 0.5) * S * 1.2, 1, 50, '#ff4fd8');
    },
    ym_world(g, z, t, H) {                // 創世：巨大的七色程式碼法陣，目前的屬性那一色最亮
      const f = fade(z, 8, 5), c = col(z.aux, t);
      if (H.FXS.yfx_world) { add(g); H.disc(g, H.FXS.yfx_world, z.x, z.y, z.r, t * 0.25, f * 0.85); norm(g); }
      g.save(); add(g); g.globalAlpha = 0.25 * f; g.strokeStyle = c; g.lineWidth = 8; g.beginPath(); g.ellipse(z.x, z.y, z.r, z.r * 0.62, 0, 0, H.TAU); g.stroke(); g.restore(); g.globalAlpha = 1;
      if (Math.random() < 0.8) { const a = Math.random() * H.TAU, d = z.r * Math.random(); spark(H, z.x + Math.cos(a) * d, z.y + Math.sin(a) * d * 0.62, 1, 60, ELC[(Math.random() * 7) | 0]); }
    },
  },
  beam: {},
  over: {
    ym_rain(g, z, t, H) {                 // 程式碼雨：畫面上一條條往下掉的發光方塊
      const f = fade(z, 10, 4);
      g.save(); add(g);
      for (let i = 0; i < 16; i++) {
        const sx = z.x - 640 + ((i * 97 + z.id * 13) % 1280), sp = 380 + (i % 5) * 70, y0 = ((t * sp + i * 211) % 1100) - 550 + z.y;
        for (let k = 0; k < 6; k++) { g.globalAlpha = f * (0.5 - k * 0.08); g.fillStyle = k ? '#5fe8ff' : '#e8ffff'; g.fillRect(sx, y0 - k * 16, 8, 10); }
      }
      g.restore(); g.globalAlpha = 1;
    },
    ym_drop(g, z, t, H) {                 // 一段程式碼砸下來
      const f = fade(z, 12, 3), c = col(z.aux, t), im = H.FXS.yfx_drop;
      if (im) { const w = z.r * 1.6, h = w * im.height / im.width, k = Math.min(1, z.p * 5); g.save(); add(g); g.globalAlpha = f; g.drawImage(im, z.x - w / 2, z.y - h * 0.92 * k, w, h * k); g.restore(); g.globalAlpha = 1; }
      tint(g, z.x, z.y, z.r * 0.7, c, 0.3 * f);
      if (z.p < 0.1) spark(H, z.x, z.y, 2, 160, c);
    },
    ym_save(g, z, t, H) {                 // 存檔／還原：腳下綠色讀取環
      const f = fade(z, 8, 4);
      if (H.FXS.yfx_save) { add(g); H.disc(g, H.FXS.yfx_save, z.x, z.y, z.r * (0.8 + 0.2 * z.p), t * 4, f); norm(g); }
    },
    ym_beam(g, z, t, H) {                 // 刪除光束：一條白紅相間的故障光束
      const im = H.FXS.yfx_beam, f = fade(z, 14, 4);
      g.save(); g.translate(z.x, z.y); g.rotate(z.a); add(g); g.globalAlpha = f;
      if (im) { const h = z.w * 3.2 * (1 + 0.12 * Math.sin(t * 40)); g.drawImage(im, 0, -h / 2, z.len, h); }      // 圖中光束只占中間一條，所以畫高一點
      else { g.fillStyle = '#ff6fb0'; g.fillRect(0, -z.w / 2, z.len, z.w); }
      g.restore(); g.globalAlpha = 1;
      if (Math.random() < 0.8) { const k = Math.random() * z.len; spark(H, z.x + Math.cos(z.a) * k, z.y + Math.sin(z.a) * k, 1, 120, '#ff4fd8'); }
    },
    ym_swap(g, z, t, H) {                 // 換屬性：一圈七色像素往外炸開
      const f = fade(z, 12, 3), c = col(z.aux, t);
      if (H.FXS.yfx_swap) { add(g); H.disc(g, H.FXS.yfx_swap, z.x, z.y - 10, z.r * (0.4 + 0.6 * z.p), t * 2, f); norm(g); }
      g.save(); add(g); g.globalAlpha = 0.5 * f; g.strokeStyle = c; g.lineWidth = 4; g.beginPath(); g.ellipse(z.x, z.y, z.r * z.p, z.r * z.p * 0.62, 0, 0, H.TAU); g.stroke(); g.restore(); g.globalAlpha = 1;
    },
  },
};
