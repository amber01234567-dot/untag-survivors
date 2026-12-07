// 首領與精英的招式特效 — 第 G 組（正式版區域三：焚化熔爐）。種類會自動登錄（見 src/fx/index.js）。
// 顏色沿用 pack_e 的編號 7（火橘）。
import { COL, RGB, telegraph, flash, stand } from './pack_e.js';
const ease = (k) => 1 - (1 - k) * (1 - k);
const add = (g) => { g.globalCompositeOperation = 'lighter'; };
const norm = (g) => { g.globalCompositeOperation = 'source-over'; };

export default {
  proj: ['b_nail', 'b_tag'],
  zone: ['bx_burn', 'bx_lava', 'bx_belt', 'bx_flame', 'bx_dyn', 'bx_press', 'bx_meteor', 'bx_burst', 'bx_smoke'],
  sprites: ['ffx_nail', 'ffx_tag', 'ffx_fire', 'ffx_burst', 'ffx_smoke', 'ffx_press', 'ffx_dynamite', 'ffx_lava', 'ffx_flame', 'ffx_meteor'],
  pspr: {},

  projDraw: {
    b_nail(g, p, t, H) {                 // 燒紅的鐵釘：尖端朝飛行方向
      const im = H.FXS.ffx_nail, s = 30;
      add(g); g.fillStyle = 'rgba(255,140,40,.3)'; g.beginPath(); g.arc(0, 0, 10, 0, H.TAU); g.fill(); norm(g);
      g.rotate(p.a);
      if (im) g.drawImage(im, -s * 0.6, -s * 0.5 * im.height / im.width, s, s * im.height / im.width);
      else { g.fillStyle = '#ffb347'; g.fillRect(-10, -2, 20, 4); }
      if (Math.random() < 0.15) H.fx.spark(p.x, p.y, 1, '#ffb347', 30, 0.35, 2, true, 60);
    },
    b_tag(g, p, t, H) {                  // 燒著的標籤碎片：邊飛邊翻
      const im = H.FXS.ffx_tag, s = 26 + (p.id % 3) * 3;
      add(g); g.fillStyle = 'rgba(255,120,30,.3)'; g.beginPath(); g.arc(0, 0, s * 0.5, 0, H.TAU); g.fill(); norm(g);
      g.rotate(t * 5 + p.id); g.scale(1, 0.6 + 0.4 * Math.abs(Math.sin(t * 7 + p.id)));
      if (im) g.drawImage(im, -s / 2, -s / 2 * im.height / im.width, s, s * im.height / im.width);
      else { g.fillStyle = '#f4e9d0'; g.fillRect(-8, -5, 16, 10); }
      if (Math.random() < 0.2) H.fx.spark(p.x, p.y, 1, '#ff8a2a', 40, 0.5, 2.5, true, -40);
    },
  },

  ground: {
    bx_burn(g, z, t, H) {                // 燃燒地面：預警時暗紅一圈慢慢亮起，起火後火苗跳動，快熄時變淡
      const im = H.FXS.ffx_fire, a = Math.min(1, (1 - z.p) * 5), R = z.r;
      if (!z.on) { g.fillStyle = `rgba(255,90,20,${0.15 + 0.25 * z.dp})`; g.beginPath(); g.ellipse(z.x, z.y, R * z.dp, R * z.dp * 0.86, 0, 0, H.TAU); g.fill(); return; }
      const fl = 0.94 + 0.06 * Math.sin(t * 13 + z.id);
      if (im) H.disc(g, im, z.x, z.y, R * 1.1 * fl, z.id * 1.3, a * 0.68);
      else { g.fillStyle = `rgba(255,90,20,${0.4 * a})`; g.beginPath(); g.ellipse(z.x, z.y, R, R * 0.86, 0, 0, H.TAU); g.fill(); }
      add(g); g.fillStyle = `rgba(255,140,40,${0.12 * a})`; g.beginPath(); g.ellipse(z.x, z.y, R * 0.8, R * 0.7, 0, 0, H.TAU); g.fill(); norm(g);
      if (Math.random() < 0.25 * a) { const q = Math.random() * H.TAU, d = Math.random() * R * 0.8; H.fx.spark(z.x + Math.cos(q) * d, z.y + Math.sin(q) * d * 0.86, 1, Math.random() < 0.5 ? '#ffd24d' : '#ff6a2a', 30, 0.6, 2.5, true, -70); }
    },
    bx_lava(g, z, t, H) {                // 熔岩溝：一直冒泡的熔岩池
      const im = H.FXS.ffx_lava, R = z.r;
      if (im) H.disc(g, im, z.x, z.y, R * 1.15, z.id, 1);
      else { g.fillStyle = '#ff6a1a'; g.beginPath(); g.ellipse(z.x, z.y, R, R * 0.86, 0, 0, H.TAU); g.fill(); }
      add(g); g.fillStyle = `rgba(255,150,40,${0.12 + 0.08 * Math.sin(t * 2.4 + z.id)})`; g.beginPath(); g.ellipse(z.x, z.y, R * 1.25, R * 1.05, 0, 0, H.TAU); g.fill(); norm(g);
      H.fx.light && H.fx.light(z.x, z.y, R * 1.6, 0.05);
      if (Math.random() < 0.18) { const q = Math.random() * H.TAU, d = Math.random() * R * 0.7; H.fx.spark(z.x + Math.cos(q) * d, z.y + Math.sin(q) * d * 0.86, 1, '#ffd24d', 50, 0.7, 3, true, -90); }
    },
    bx_dyn(g, z, t, H) { if (!z.on) telegraph(g, z, t, H, z.r); else flash(g, z, H, z.r); },
    bx_meteor(g, z, t, H) { if (!z.on) telegraph(g, z, t, H, z.r); else flash(g, z, H, z.r); },
    bx_press(g, z, t, H) {               // 液壓板預警：危險圈＋越來越深的方形影子
      if (z.on) { if (z.p < 0.5) flash(g, Object.assign({}, z, { p: 1 - (1 - z.p) * 0.4 }), H, z.r); return; }
      telegraph(g, z, t, H, z.r); const k = z.dp;
      g.fillStyle = `rgba(0,0,0,${0.12 + 0.35 * k * k})`; g.fillRect(z.x - z.r * 0.85 * k, z.y - z.r * 0.6 * k, z.r * 1.7 * k, z.r * 1.2 * k);
    },
    bx_burst(g, z, t, H) {               // 火焰爆發：火環往外炸開
      const im = H.FXS.ffx_burst, e = ease(z.p), c = COL[z.aux & 7] || COL[7], R = z.r * (0.15 + 0.95 * e);
      add(g);
      if (im) H.disc(g, im, z.x, z.y, R, z.id, (1 - z.p) * 1.1);
      g.strokeStyle = c; g.globalAlpha = (1 - z.p) * 0.9; g.lineWidth = 8 * (1 - z.p) + 2; g.beginPath(); g.ellipse(z.x, z.y, R * 1.05, R * 0.9, 0, 0, H.TAU); g.stroke();
      g.globalAlpha = 1; norm(g);
      if (z.p < 0.3 && Math.random() < 0.6) { const a = Math.random() * H.TAU; H.fx.spark(z.x + Math.cos(a) * R, z.y + Math.sin(a) * R * 0.86, 2, '#ffd24d', 160, 0.45, 3); }
    },
  },

  beam: {
    bx_belt(g, z, t, H) {                // 輸送帶：深色金屬帶、兩側滾輪，橘色箭頭往前流動
      const L = z.len, hw = z.w / 2, f = Math.min(1, (1 - z.p) * 10);      // 地圖上的輸送帶時間很長，p 一直是 0
      g.save(); g.translate(z.x, z.y); g.rotate(z.a); g.globalAlpha = Math.max(0, f);
      g.fillStyle = '#26211f'; g.fillRect(0, -hw, L, hw * 2);
      g.fillStyle = '#3a322d'; for (let x = -((t * 130) % 22); x < L; x += 22) if (x >= 0) g.fillRect(x, -hw + 6, 12, hw * 2 - 12);
      g.fillStyle = '#5b4d42'; g.fillRect(0, -hw, L, 6); g.fillRect(0, hw - 6, L, 6);
      g.fillStyle = '#ffb000'; for (let x = 0; x < L; x += 28) { g.fillRect(x, -hw, 14, 3); g.fillRect(x + 14, hw - 3, 14, 3); }
      add(g); g.strokeStyle = 'rgba(255,140,40,.75)'; g.lineWidth = 5; g.lineJoin = 'round';
      for (let x = ((t * 130) % 64) - 64; x < L - 10; x += 64) { if (x < 0) continue; g.beginPath(); g.moveTo(x, -hw * 0.45); g.lineTo(x + 18, 0); g.lineTo(x, hw * 0.45); g.stroke(); }
      norm(g); g.restore(); g.globalAlpha = 1;
    },
    bx_flame(g, z, t, H) {               // 噴火：預警是一道淡橘色的錐形，發動時噴出火焰
      const im = H.FXS.ffx_flame, L = z.len, hw = z.w / 2;
      g.save(); g.translate(z.x, z.y); g.rotate(z.a);
      if (!z.on) {
        const k = z.dp; g.fillStyle = `rgba(255,120,30,${0.12 + 0.22 * k})`;
        g.beginPath(); g.moveTo(0, -hw * 0.25); g.lineTo(L * k, -hw); g.lineTo(L * k, hw); g.lineTo(0, hw * 0.25); g.fill();
      } else {
        const f = Math.min(1, (1 - z.p) * 6), fl = 0.9 + 0.1 * Math.sin(t * 50 + z.id);
        add(g); g.globalAlpha = f;
        if (im) g.drawImage(im, -8, -hw * 1.3 * fl, L + 16, hw * 2.6 * fl);
        else { g.fillStyle = 'rgba(255,140,40,.7)'; g.beginPath(); g.moveTo(0, -hw * 0.25); g.lineTo(L, -hw); g.lineTo(L, hw); g.lineTo(0, hw * 0.25); g.fill(); }
      }
      g.restore(); g.globalAlpha = 1; norm(g);
      if (z.on && Math.random() < 0.6) { const d = Math.random() * L; H.fx.spark(z.x + Math.cos(z.a) * d, z.y + Math.sin(z.a) * d, 1, Math.random() < 0.5 ? '#ffd24d' : '#ff6a2a', 90, 0.4, 3); }
    },
  },

  over: {
    bx_smoke(g, z, t, H) {               // 黑煙與灰燼：往外擴散變淡
      const im = H.FXS.ffx_smoke, e = ease(z.p);
      if (im) H.disc(g, im, z.x, z.y - 8, z.r * (0.5 + 0.8 * e), z.id * 0.7, (1 - z.p) * 0.85);
    },
    bx_dyn(g, z, t, H) {                 // 炸藥：從上面翻滾著掉下來
      const im = H.FXS.ffx_dynamite; if (!im || z.on) return;
      const k = z.dp, h = (1 - k) * (1 - k) * 420, w = 40;
      g.save(); g.translate(z.x, z.y - h); g.rotate(t * 9 + z.id); g.globalAlpha = Math.min(1, k * 3); g.drawImage(im, -w / 2, -w / 2 * im.height / im.width, w, w * im.height / im.width); g.restore(); g.globalAlpha = 1;
      if (Math.random() < 0.5) H.fx.spark(z.x, z.y - h - 16, 1, '#ffd24d', 50, 0.3, 2);
    },
    bx_press(g, z, t, H) {               // 液壓板：從天上壓下來，壓一下、停一下再淡出
      const im = H.FXS.ffx_press; if (!im) return;
      const w = z.r * 2.1;
      if (!z.on) { const k = z.dp, h = (1 - k) * (1 - k) * 640; stand(g, im, z.x, z.y + z.r * 0.55 - h, w, Math.min(1, k * 2)); }
      else { const f = Math.min(1, (1 - z.p) * 3), sq = z.p < 0.08 ? 1 - (0.08 - z.p) * 2 : 1; stand(g, im, z.x, z.y + z.r * 0.55, w, f, 2 - sq, sq); }
    },
    bx_meteor(g, z, t, H) {              // 熔渣隕石：斜斜地砸下來
      const im = H.FXS.ffx_meteor; if (!im || z.on) return;
      const k = z.dp, h = (1 - k) * 560, w = z.r * 0.85;
      add(g); g.fillStyle = `rgba(255,120,30,${0.25 * k})`; g.beginPath(); g.arc(z.x + h * 0.4, z.y - h, w * 0.6, 0, H.TAU); g.fill(); norm(g);
      stand(g, im, z.x + h * 0.4, z.y - h + w * 0.5, w, Math.min(1, k * 3));
    },
  },
};
