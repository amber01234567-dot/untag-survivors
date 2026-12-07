// 角色特效 — 第 H 組：劇情加入的角色（封存者）。種類會自動登錄（見 src/fx/index.js）。
// 繪製函式的 H = { FXS, disc, tinted, TAU, fx }；z.p 為 0→1 的進度、z.on = 預警已結束、z.r 半徑、z.aux 自訂整數。
// 封存者＝冰藍碎晶、白霜、撕開的標籤。沿用區域二的冰霜素材（ifx_*）再加上自己的 kfx_*。
const ease = (k) => { k = Math.max(0, Math.min(1, k)); return 1 - (1 - k) * (1 - k); };
const fade = (z, a, b) => Math.max(0, Math.min(1, z.p * a, (1 - z.p) * b));
const add = (g) => { g.globalCompositeOperation = 'lighter'; };
const norm = (g) => { g.globalCompositeOperation = 'source-over'; };
// 站在地上的圖（腳底對齊 y）
function stand(g, im, x, y, w, alpha, sx = 1, sy = 1) {
  if (!im || alpha <= 0) return;
  const h = w * im.height / im.width;
  g.save(); g.translate(x, y); g.scale(sx, sy); g.globalAlpha = Math.min(1, alpha); g.drawImage(im, -w / 2, -h, w, h); g.restore(); g.globalAlpha = 1;
}
function img(g, im, x, y, w, rot, alpha, glow) {
  if (!im || alpha <= 0) return;
  const h = w * im.height / im.width;
  g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.globalAlpha = Math.min(1, alpha); if (glow) add(g);
  g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); g.globalAlpha = 1;
}

export default {
  proj: [],
  zone: ['ks_shatter', 'ks_cage', 'ks_eternal', 'ks_glacier', 'ks_icefield', 'ks_spike', 'ks_blizzard', 'ks_sealtag', 'ks_armor'],
  sprites: ['kfx_cage', 'kfx_glacier', 'kfx_shatter', 'kfx_armor', 'kfx_seal', 'kfx_fist', 'kfx_blizzard'],
  pspr: {},
  projDraw: {},
  ground: {
    ks_cage(g, z, t, H) {                 // 冰封牢籠：地上一圈白霜
      const im = H.FXS.ifx_frost; if (!im) return;
      H.disc(g, im, z.x, z.y, z.r * (0.5 + 0.55 * ease(z.p * 8)), z.id, fade(z, 12, 3) * 0.6);
    },
    ks_eternal(g, z, t, H) {              // 永凍封存：整片地面結霜、冰封法陣慢轉
      const f = fade(z, 6, 5), R = z.r * (0.3 + 0.7 * ease(z.p * 4));
      if (H.FXS.ifx_frost) H.disc(g, H.FXS.ifx_frost, z.x, z.y, R, z.id, f * 0.3);
      if (H.FXS.ifx_sigil) { add(g); H.disc(g, H.FXS.ifx_sigil, z.x, z.y, Math.min(R, 420), t * 0.25, f * 0.22); norm(g); }
    },
    ks_icefield(g, z, t, H) {             // 冰河紀元留下的冰原
      const im = H.FXS.ifx_frost; if (!im) return;
      H.disc(g, im, z.x, z.y, z.r * (0.7 + 0.3 * ease(z.p * 10)), z.id * 1.3, fade(z, 10, 4) * 0.6);
      add(g); const sh = (t * 0.35 + z.id * 0.13) % 1; g.fillStyle = `rgba(255,255,255,${0.1 * fade(z, 10, 4)})`;
      g.beginPath(); g.ellipse(z.x + (sh - 0.5) * z.r * 1.4, z.y, z.r * 0.12, z.r * 0.6, 0.5, 0, H.TAU); g.fill(); norm(g);
    },
    ks_blizzard(g, z, t, H) {             // 暴風雪：身邊捲起的雪旋
      const im = H.FXS.kfx_blizzard, f = fade(z, 8, 6);
      if (im) { add(g); H.disc(g, im, z.x, z.y, z.r, -t * 2.2, f * 0.75); H.disc(g, im, z.x, z.y, z.r * 0.6, -t * 3.4 + 1, f * 0.5); norm(g); }
      if (Math.random() < 0.5) { const a = Math.random() * H.TAU, d = Math.random() * z.r; H.fx.spark(z.x + Math.cos(a) * d, z.y + Math.sin(a) * d * 0.86 - 20, 1, '#e8f8ff', 40, 0.5, 2.5, true, 80); }
    },
  },
  beam: {},
  over: {
    ks_shatter(g, z, t, H) {              // 碎冰：冰晶炸開
      const im = H.FXS.kfx_shatter, e = ease(z.p * 1.6);
      if (im) img(g, im, z.x, z.y, z.r * 2.2 * (0.35 + 0.75 * e), z.id * 1.9, Math.min(1, (1 - z.p) * 2.2), true);
      if (z.p < 0.05) H.fx.spark(z.x, z.y, 6, '#bfefff', 160, 0.45, 3, true, 220);
      if (z.aux === 1 && H.FXS.kfx_fist) img(g, H.FXS.kfx_fist, z.x - 30 + 50 * ease(z.p * 3), z.y - 6, 150, 0, Math.min(1, (1 - z.p) * 3));      // 封印之拳：巨大冰拳
    },
    ks_cage(g, z, t, H) {                 // 冰柱從地面竄起圍成一圈，最後碎掉
      const im = H.FXS.kfx_cage; if (!im) return;
      const up = ease(z.p * 9), f = Math.min(1, (1 - z.p) * 6);
      img(g, im, z.x, z.y - z.r * 0.18 * up, z.r * 2.3, 0, f, false);
    },
    ks_glacier(g, z, t, H) {              // 冰河從天而降，砸地後停住，最後裂開淡出
      const im = H.FXS.kfx_glacier; if (!im) return;
      const w = z.r * 1.25;
      if (!z.on) { const k = z.dp, h = (1 - k) * (1 - k) * 700; stand(g, im, z.x, z.y + z.r * 0.3 - h, w, Math.min(1, k * 2)); return; }
      const f = Math.min(1, (1 - z.p) * 5), sq = z.p < 0.06 ? 1 - (0.06 - z.p) * 2.5 : 1;
      stand(g, im, z.x, z.y + z.r * 0.3, w, f, 2 - sq, sq);
    },
    ks_spike(g, z, t, H) {                // 絕對零度的冰刺：沿線竄出再碎掉
      const im = H.FXS.ifx_spikes; if (!im || !z.on) return;
      const f = Math.min(1, (1 - z.p) * 4), up = ease(z.p * 6);
      stand(g, im, z.x, z.y + z.r * 0.4, z.r * 1.6 * (0.9 + (z.aux & 1) * 0.2), f * 0.95, (z.aux & 2) ? -1 : 1, 0.3 + 0.7 * up);
    },
    ks_sealtag(g, z, t, H) {              // 封印之拳：頭上貼著一張結霜的標籤
      const im = H.FXS.kfx_seal; if (!im) return;
      const pop = ease(z.p * 14), f = Math.min(1, (1 - z.p) * 8);
      img(g, im, z.x, z.y - 8, 54 * (0.6 + 0.4 * pop), Math.sin(t * 3 + z.id) * 0.12, f);
    },
    ks_armor(g, z, t, H) {                // 解凍：冰甲護罩
      const im = H.FXS.kfx_armor; if (!im) return;
      const f = fade(z, 14, 10), k = 1 + Math.sin(t * 4 + z.id) * 0.04;
      img(g, im, z.x, z.y - 34, z.r * 2.4 * k, 0, f * 0.8, true);
    },
  },
};
