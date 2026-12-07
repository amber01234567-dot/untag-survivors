// 首領與精英的招式特效 — 第 F 組（正式版區域二：冷凍封存庫）。種類會自動登錄（見 src/fx/index.js）。
// 顏色沿用 pack_e 的編號：4 冷凍主管的冰藍、5 霜晶索引者的晶紫、6 封存者的霜白。
import { COL, RGB, telegraph, flash, stand } from './pack_e.js';
const ease = (k) => 1 - (1 - k) * (1 - k);
const add = (g) => { g.globalCompositeOperation = 'lighter'; };
const norm = (g) => { g.globalCompositeOperation = 'source-over'; };

export default {
  proj: ['b_icicle'],
  zone: ['bx_icefloor', 'bx_spikes', 'bx_container', 'bx_nova', 'bx_snow'],
  sprites: ['ifx_icicle', 'ifx_container', 'ifx_spikes', 'ifx_frost', 'ifx_nova', 'ifx_snow', 'ifx_sigil'],
  pspr: {},

  projDraw: {
    b_icicle(g, p, t, H) {               // 冰錐：尖端朝飛行方向，後面拖一點霜氣
      const im = H.FXS.ifx_icicle, s = 34;
      add(g); g.fillStyle = 'rgba(120,210,255,.25)'; g.beginPath(); g.arc(0, 0, 11, 0, H.TAU); g.fill(); norm(g);
      g.rotate(p.a);
      if (im) g.drawImage(im, -s * 0.6, -s * 0.5 * im.height / im.width, s, s * im.height / im.width);
      else { g.fillStyle = '#bfefff'; g.beginPath(); g.moveTo(12, 0); g.lineTo(-10, -5); g.lineTo(-10, 5); g.fill(); }
      if (Math.random() < 0.12) H.fx.spark(p.x, p.y, 1, '#cfefff', 30, 0.4, 2, true, 60);
    },
  },

  ground: {
    bx_icefloor(g, z, t, H) {            // 冰面：一片會反光的薄冰，邊緣結霜；出現時長出來、快消失時變透明
      const im = H.FXS.ifx_frost, a = Math.min(1, z.p * 8, (1 - z.p) * 4), R = z.r * (0.6 + 0.4 * ease(Math.min(1, z.p * 6)));
      if (im) H.disc(g, im, z.x, z.y, R * 1.05, z.id * 1.7, a * 0.5);
      else { g.fillStyle = `rgba(170,225,255,${0.35 * a})`; g.beginPath(); g.ellipse(z.x, z.y, R, R * 0.86, 0, 0, H.TAU); g.fill(); }
      add(g); const sh = (t * 0.35 + z.id * 0.13) % 1;         // 一道反光慢慢掃過去
      g.fillStyle = `rgba(255,255,255,${0.12 * a})`; g.beginPath(); g.ellipse(z.x + (sh - 0.5) * R * 1.4, z.y, R * 0.12, R * 0.6, 0.5, 0, H.TAU); g.fill(); norm(g);
    },
    bx_spikes(g, z, t, H) {              // 冰刺預警：冰藍法陣；發動時亮一下
      if (z.on) return flash(g, z, H, z.r);
      telegraph(g, z, t, H, z.r);
      const im = H.FXS.ifx_sigil; if (im) { add(g); H.disc(g, im, z.x, z.y, z.r * 0.95, t * 1.2, 0.3 + 0.6 * z.dp); norm(g); }
    },
    bx_container(g, z, t, H) {           // 貨櫃預警：危險圈＋越來越大的影子
      if (z.on) { if (z.p < 0.6) flash(g, Object.assign({}, z, { p: 1 - (1 - z.p) * 0.4 }), H, z.r); return; }
      telegraph(g, z, t, H, z.r); const k = z.dp;
      g.fillStyle = `rgba(0,0,0,${0.12 + 0.35 * k * k})`; g.fillRect(z.x - z.r * 0.8 * k, z.y - z.r * 0.4 * k, z.r * 1.6 * k, z.r * 0.8 * k);
    },
    bx_nova(g, z, t, H) {                // 冰霜爆發：冰晶環往外炸開
      const im = H.FXS.ifx_nova, e = ease(z.p), c = COL[z.aux & 7] || COL[4], R = z.r * (0.15 + 0.95 * e);
      add(g);
      if (im) H.disc(g, im, z.x, z.y, R, z.id, (1 - z.p) * 1.1);
      g.strokeStyle = c; g.globalAlpha = (1 - z.p) * 0.9; g.lineWidth = 8 * (1 - z.p) + 2; g.beginPath(); g.ellipse(z.x, z.y, R * 1.05, R * 0.9, 0, 0, H.TAU); g.stroke();
      g.globalAlpha = 1; norm(g);
      if (z.p < 0.3 && Math.random() < 0.6) { const a = Math.random() * H.TAU; H.fx.spark(z.x + Math.cos(a) * R, z.y + Math.sin(a) * R * 0.86, 2, '#dff6ff', 160, 0.45, 3); }
    },
  },

  over: {
    bx_snow(g, z, t, H) {                // 雪霧：往外擴散變淡
      const im = H.FXS.ifx_snow, e = ease(z.p);
      if (im) H.disc(g, im, z.x, z.y - 8, z.r * (0.5 + 0.8 * e), z.id * 0.7, (1 - z.p) * 0.9);
    },
    bx_spikes(g, z, t, H) {              // 冰刺從地面竄出，停一下再碎掉
      const im = H.FXS.ifx_spikes; if (!im || !z.on) return;
      const k = Math.min(1, (z.t - z.delay) / 0.12), f = Math.min(1, (1 - z.p) * 5), w = z.r * 1.3;
      stand(g, im, z.x, z.y + z.r * 0.3, w, f * 0.95, 1, 0.3 + 0.7 * ease(k));
    },
    bx_container(g, z, t, H) {           // 結霜貨櫃從天上砸下來，壓一下再淡出
      const im = H.FXS.ifx_container; if (!im) return;
      const w = z.r * 2.1;
      if (!z.on) { const k = z.dp, h = (1 - k) * (1 - k) * 620; stand(g, im, z.x, z.y + z.r * 0.5 - h, w, Math.min(1, k * 2)); }
      else { const f = Math.min(1, (1 - z.p) * 3), sq = z.p < 0.08 ? 1 - (0.08 - z.p) * 2 : 1; stand(g, im, z.x, z.y + z.r * 0.5, w, f, 2 - sq, sq); }
    },
  },
};
