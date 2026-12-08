// 角色特效（只能用會同步給隊友的欄位：z.p、z.on、z.dp、z.r、z.a、z.len、z.w、z.aux；z.t 不會同步） — 第 R 組：劇情加入的角色（根母）。種類會自動登錄（見 src/fx/index.js）。
// 繪製函式的 H = { FXS, disc, tinted, TAU, fx }；z.p 為 0→1 的進度、z.on = 預警已結束、z.r 半徑、z.aux 自訂整數。
// 根母＝樹根、荊棘、樹苗、生命之樹、世界樹、花。rfx_bloom / rfx_ring 是黑底光效圖（加亮混合），其餘是透明底的物件圖。
const fade = (z, a, b) => Math.max(0, Math.min(1, z.p * a, (1 - z.p) * b));
const add = (g) => { g.globalCompositeOperation = 'lighter'; };
const norm = (g) => { g.globalCompositeOperation = 'source-over'; };
const LEAF = ['#b6f06a', '#7fd34e', '#f4e27a'];
const spark = (H, x, y, n, v, c) => H.fx.spark(x, y, n, c || LEAF[(Math.random() * 3) | 0], v || 80, 0.6, 2.5, true, 120);
// 立在地上的圖（底部對齊 y），sx / sy 縮放
function stand(g, im, x, y, w, alpha, sx = 1, sy = 1) {
  if (!im || alpha <= 0) return;
  const h = w * im.height / im.width;
  g.save(); g.translate(x, y); g.scale(sx, sy); g.globalAlpha = Math.min(1, alpha); g.drawImage(im, -w / 2, -h, w, h); g.restore(); g.globalAlpha = 1;
}
function img(g, im, x, y, w, rot, alpha) {
  if (!im || alpha <= 0) return;
  const h = w * im.height / im.width;
  g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.globalAlpha = Math.min(1, alpha); g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); g.globalAlpha = 1;
}
const glowDisc = (g, H, im, z, R, rot, a) => { if (!im) return; add(g); H.disc(g, im, z.x, z.y, R, rot, a); norm(g); };

export default {
  proj: ['gn_thorn'],
  zone: ['gn_root', 'gn_bramble', 'gn_sapling', 'gn_bloom', 'gn_tree', 'gn_world', 'gn_mother', 'gn_skin', 'gn_ring'],
  sprites: ['rfx_root', 'rfx_tree', 'rfx_sapling', 'rfx_thorn', 'rfx_bloom', 'rfx_world', 'rfx_ring'],
  pspr: {},
  projDraw: {
    gn_thorn(g, p, t, H) {                // 荊棘：朝飛行方向的尖刺
      const im = H.FXS.rfx_thorn; g.rotate(p.a);
      if (im) g.drawImage(im, -18, -18, 36, 36);
      else { g.fillStyle = '#7fd34e'; g.beginPath(); g.moveTo(14, 0); g.lineTo(-10, -5); g.lineTo(-10, 5); g.fill(); }
    },
  },
  ground: {
    gn_root(g, z, t, H) {                 // 樹根：預警時地面一圈裂痕，接著從地裡竄出來再縮回去
      if (!z.on) { g.save(); g.globalAlpha = 0.5; g.strokeStyle = '#8a5a2b'; g.lineWidth = 2; g.beginPath(); g.ellipse(z.x, z.y, z.r * 0.8, z.r * 0.4, 0, 0, H.TAU); g.stroke(); g.restore(); return; }
      const im = H.FXS.rfx_root, k = Math.min(1, z.p * 6), f = fade(z, 12, 4);
      if (z.aux === 2) {      // 生命之樹的樹根：一圈小樹根
        for (let i = 0; i < 6; i++) { const a = i * H.TAU / 6 + z.id; stand(g, im, z.x + Math.cos(a) * z.r * 0.8, z.y + Math.sin(a) * z.r * 0.6 + 8, 44, f * 0.9, 1, k); }
        return;
      }
      const w = z.r * (z.aux ? 1.9 : 1.6);
      g.save(); g.globalAlpha = 0.35 * f; g.fillStyle = '#4a2f18'; g.beginPath(); g.ellipse(z.x, z.y, z.r * 0.8, z.r * 0.36, 0, 0, H.TAU); g.fill(); g.restore();
      stand(g, im, z.x, z.y + 10, w, f, (z.id & 1) ? 1 : -1, k);
      if (z.p < 0.06) spark(H, z.x, z.y - 10, 4, 120, '#c9a46a');
    },
    gn_bramble(g, z, t, H) {              // 荊棘地：地上一圈帶刺藤蔓
      const im = H.FXS.rfx_ring, f = fade(z, 8, 4);
      if (im) { g.save(); add(g); g.globalAlpha = 0.8 * f; g.translate(z.x, z.y); g.scale(1, 0.62); g.rotate(z.id); g.drawImage(im, -z.r, -z.r, z.r * 2, z.r * 2); g.restore(); g.globalAlpha = 1; }
    },
    gn_sapling(g, z, t, H) {              // 樹苗：從地裡長出來，輕輕搖擺，結束時縮回去
      const im = H.FXS.rfx_sapling, f = fade(z, 30, 25), grow = Math.min(1, z.p * 32), w = z.aux ? 64 : 50;
      g.save(); g.globalAlpha = 0.3 * f; g.fillStyle = '#3a2412'; g.beginPath(); g.ellipse(z.x, z.y, w * 0.42, w * 0.16, 0, 0, H.TAU); g.fill(); g.restore();
      if (im) { g.save(); g.translate(z.x, z.y + 4); g.rotate(Math.sin(t * 2.5 + z.id) * 0.06); stand(g, im, 0, 0, w, f, 1, grow); g.restore(); }
    },
    gn_bloom(g, z, t, H) {                // 開花：一圈花瓣光環
      const f = fade(z, 6, 3);
      glowDisc(g, H, H.FXS.rfx_bloom, z, z.r * (0.7 + 0.3 * z.p), t * 0.8, f * 0.9);
      if (Math.random() < 0.5) spark(H, z.x + (Math.random() - 0.5) * z.r * 1.4, z.y + (Math.random() - 0.5) * z.r * 0.8, 1, 40);
    },
    gn_tree(g, z, t, H) {                 // 生命之樹：腳下綠色光環＋一棵發光的小樹
      const f = fade(z, 8, 6);
      glowDisc(g, H, H.FXS.rfx_bloom, z, z.r, t * 0.3, f * (0.45 + 0.1 * Math.sin(t * 3)));
      stand(g, H.FXS.rfx_tree, z.x, z.y + 14, 120, f, 1, Math.min(1, z.p * 18));
      if (Math.random() < 0.4) spark(H, z.x + (Math.random() - 0.5) * z.r * 1.6, z.y + (Math.random() - 0.5) * z.r, 1, 30);
    },
    gn_world(g, z, t, H) {                // 世界樹：巨大的樹與大片光環
      const f = fade(z, 6, 5);
      glowDisc(g, H, H.FXS.rfx_bloom, z, z.r, t * 0.2, f * 0.5);
      glowDisc(g, H, H.FXS.rfx_ring, z, z.r * 0.9, -t * 0.15, f * 0.4);
      stand(g, H.FXS.rfx_world, z.x, z.y + 30, 300, f, 1, Math.min(1, z.p * 12));
      if (Math.random() < 0.7) spark(H, z.x + (Math.random() - 0.5) * z.r * 1.8, z.y + (Math.random() - 0.5) * z.r * 1.2, 1, 40);
    },
    gn_mother(g, z, t, H) {               // 大地之母：一圈綠光往外推開
      const f = fade(z, 8, 3);
      glowDisc(g, H, H.FXS.rfx_bloom, z, 80 + z.r * z.p, t * 0.5, f * 0.8);
      glowDisc(g, H, H.FXS.rfx_ring, z, 60 + z.r * 0.8 * z.p, -t * 0.3, f * 0.6);
      g.save(); g.globalAlpha = 0.12 * f; g.fillStyle = '#3e7a2a'; g.fillRect(z.x - 1400, z.y - 900, 2800, 1800); g.restore();
    },
    gn_ring(g, z, t, H) {                 // 荊棘蔓延：一圈荊棘往外擴散
      const f = fade(z, 10, 3), R = z.r * Math.min(1, z.p * 1.3);
      const im = H.FXS.rfx_ring;
      if (im) { g.save(); add(g); g.globalAlpha = f; g.translate(z.x, z.y); g.scale(1, 0.86); g.rotate(z.p); g.drawImage(im, -R, -R, R * 2, R * 2); g.restore(); g.globalAlpha = 1; }
    },
  },
  beam: {},
  over: {
    gn_skin(g, z, t, H) {                 // 樹皮甲：身上一圈旋轉的葉子
      const f = fade(z, 10, 6);
      for (let i = 0; i < 6; i++) { const a = t * 2 + i * H.TAU / 6; img(g, H.FXS.rfx_thorn, z.x + Math.cos(a) * 42, z.y - 30 + Math.sin(a) * 18, 22, a + 1.57, f * 0.9); }
      g.save(); g.globalAlpha = 0.25 * f; g.strokeStyle = '#a7e06a'; g.lineWidth = 3; g.beginPath(); g.ellipse(z.x, z.y - 30, 46, 50, 0, 0, H.TAU); g.stroke(); g.restore();
    },
  },
};
