// 首領與精英的招式特效 — 第 L 組（正式版區域六：訊號高塔）。種類會自動登錄（見 src/fx/index.js）。
// 顏色：天青＋白，點綴警示紅。aux 4 = pack_e 的冰藍。
import { telegraph, flash, stand } from './pack_e.js';
const ease = (k) => 1 - (1 - k) * (1 - k);
const add = (g) => { g.globalCompositeOperation = 'lighter'; };
const norm = (g) => { g.globalCompositeOperation = 'source-over'; };
const CY = '95,212,255', WH = '220,250,255', RED = '255,70,70';
const spark = (H, x, y, n, v) => H.fx.spark(x, y, n, Math.random() < 0.5 ? '#7fe8ff' : '#e8fbff', v || 80, 0.5, 2.5);
// 一張圖沿著自己的方向畫（寬 w，置中）
function img(g, im, x, y, w, a, alpha) {
  if (!im || alpha <= 0) return;
  const h = w * im.height / im.width;
  g.save(); g.translate(x, y); if (a) g.rotate(a); g.globalAlpha = Math.min(1, alpha); g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); g.globalAlpha = 1;
}
// 從天上掉下來的東西（同 pack_j）
function drop(g, z, im, w, hgt, spin) {
  if (!im) return;
  if (!z.on) { const k = z.dp, h = (1 - k) * (1 - k) * hgt; img(g, im, z.x, z.y - h - w * 0.3, w, spin ? spin * (1 - k) * 6 + z.id : 0, Math.min(1, k * 3)); }
  else img(g, im, z.x, z.y - w * 0.25, w, 0, Math.min(1, (1 - z.p) * 3));
}
// 扇形（以 a 為中心、半張角 h）
function sector(g, x, y, r, a, h) { g.beginPath(); g.moveTo(x, y); g.ellipse(x, y, r, r * 0.86, 0, a - h, a + h); g.closePath(); }
// 長條區域（x, y 起點，沿 a 長 len、寬 w）：在旋轉後的座標系裡畫
function strip(g, z, fn) { g.save(); g.translate(z.x, z.y); g.rotate(z.a); fn(z.len, z.w / 2); g.restore(); }
// 一排箭頭（長條內，k 0→1 隨時間往前流）
function chevrons(g, L, hw, k, col, n) {
  g.strokeStyle = col; g.lineWidth = Math.max(3, hw * 0.12); g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 0; i < n; i++) { const x = ((i + k) / n) * L, s = Math.min(hw * 0.7, 40); g.beginPath(); g.moveTo(x - s * 0.6, -s); g.lineTo(x + s * 0.4, 0); g.lineTo(x - s * 0.6, s); g.stroke(); }
}
function cone(g, z, t, H, big) {
  const h = (z.w || 100) / 200, r = z.r, c = big ? WH : CY;
  if (!z.on) {
    const k = z.dp;
    g.fillStyle = `rgba(${c},${0.08 + 0.2 * k})`; sector(g, z.x, z.y, r, z.a, h); g.fill();
    g.fillStyle = `rgba(${CY},${0.18 + 0.2 * k})`; sector(g, z.x, z.y, r * k, z.a, h); g.fill();
    g.strokeStyle = `rgba(${c},${0.55 + 0.45 * Math.sin(t * (12 + k * 20))})`; g.lineWidth = 3 + 2 * k; sector(g, z.x, z.y, r, z.a, h); g.stroke();
    return;
  }
  const f = Math.max(0, 1 - z.p * 1.6), e = ease(Math.min(1, z.p * 2));
  add(g); g.fillStyle = `rgba(${WH},${0.45 * f})`; sector(g, z.x, z.y, r, z.a, h); g.fill();
  const im = H.FXS.pfx_wave;
  for (let i = 0; i < 4; i++) { const d = r * (0.25 + 0.75 * ((e + i * 0.25) % 1)); img(g, im, z.x + Math.cos(z.a) * d, z.y + Math.sin(z.a) * d * 0.86, d * h * 2.2, z.a + Math.PI, f); }
  if (big && H.FXS.pfx_wind) for (let i = -1; i <= 1; i++) { const b = z.a + i * h * 0.6, d = r * (0.3 + 0.6 * e); img(g, H.FXS.pfx_wind, z.x + Math.cos(b) * d, z.y + Math.sin(b) * d * 0.86, 220, b, f); }
  norm(g);
}

export default {
  proj: ['b6_txt', 'b6_wave'],
  zone: ['bx6_cone', 'bx6_sweep', 'bx6_ring', 'bx6_link', 'bx6_ant', 'bx6_burst', 'bx6_cast', 'bx6_amp', 'bx6_beam', 'bx6_fan', 'bx6_static',
    'bx6_tornado', 'bx6_box', 'bx6_bolt', 'bx6_cord', 'bx6_song', 'bx6_void', 'bx6_plat', 'bx6_band', 'bx6_spk', 'bx6_blast'],
  sprites: ['pfx_wave', 'pfx_tornado', 'pfx_paper', 'pfx_beam', 'pfx_bolt', 'pfx_scloud', 'pfx_static', 'pfx_wind', 'pfx_mic', 'pfx_box', 'pfx_antenna', 'pfx_speaker', 'pfx_shard'],
  pspr: {},

  projDraw: {
    b6_txt(g, p, t, H) {                 // 跑馬燈字幕：一塊發光的字卡（像亂碼文字）
      add(g); g.fillStyle = 'rgba(95,212,255,.28)'; g.beginPath(); g.ellipse(0, 0, 20, 14, 0, 0, H.TAU); g.fill(); norm(g);
      g.fillStyle = '#0b1c2c'; g.strokeStyle = '#7fe8ff'; g.lineWidth = 2; g.beginPath(); g.roundRect(-14, -11, 28, 22, 4); g.fill(); g.stroke();
      const s = (p.id * 7) % 5;
      g.fillStyle = '#e8fbff'; for (let i = 0; i < 3; i++) g.fillRect(-10 + ((s + i * 3) % 4) * 2, -7 + i * 5, 12 + ((s + i) % 3) * 3, 3);
      g.fillStyle = '#ff4fd8'; g.fillRect(6, -7 + (s % 3) * 5, 4, 3);
    },
    b6_wave(g, p, t, H) {                // 聲波彈：一道往前飛的弧
      const im = H.FXS.pfx_wave;
      add(g); g.rotate(p.a + Math.PI);
      if (im) g.drawImage(im, -20, -20, 40, 40); else { g.strokeStyle = '#7fe8ff'; g.lineWidth = 4; g.beginPath(); g.arc(8, 0, 14, 2.2, 4.1); g.stroke(); }
      norm(g);
    },
  },

  ground: {
    bx6_cone(g, z, t, H) { cone(g, z, t, H, false); },
    bx6_sweep(g, z, t, H) { cone(g, z, t, H, true); },
    bx6_ring(g, z, t, H) {               // 聲波環：w = 0 是蝙蝠的原地聲波（預警圈）；w > 0 是往外擴的圈，len = 1 表示有缺口
      if (!z.w) { if (!z.on) telegraph(g, z, t, H, z.r); else { flash(g, z, H, z.r); add(g); g.strokeStyle = `rgba(${WH},${1 - z.p})`; g.lineWidth = 5; g.beginPath(); g.ellipse(z.x, z.y, z.r * ease(z.p * 2 > 1 ? 1 : z.p * 2), z.r * 0.86 * ease(Math.min(1, z.p * 2)), 0, 0, H.TAU); g.stroke(); norm(g); } return; }
      const R = z.r, gap = z.len ? 0.42 : 0, a0 = z.a + gap, a1 = z.a + H.TAU - gap, f = Math.min(1, (1 - z.p) * 4);
      g.save(); g.scale(1, 0.86); const cy = z.y / 0.86;
      add(g);
      g.strokeStyle = `rgba(${CY},${0.35 * f})`; g.lineWidth = 34; g.beginPath(); g.arc(z.x, cy, R, a0, a1); g.stroke();
      g.strokeStyle = `rgba(${WH},${0.9 * f})`; g.lineWidth = 6; g.beginPath(); g.arc(z.x, cy, R, a0, a1); g.stroke();
      g.strokeStyle = `rgba(${CY},${0.6 * f})`; g.lineWidth = 3; g.beginPath(); g.arc(z.x, cy, R - 14, a0, a1); g.stroke(); g.beginPath(); g.arc(z.x, cy, R + 14, a0, a1); g.stroke();
      norm(g); g.restore();
    },
    bx6_ant(g, z, t, H) {                // 天線的加速範圍：一圈一圈往外的訊號波
      const f = Math.min(1, (1 - z.p) * 8);
      add(g);
      for (let i = 0; i < 3; i++) { const k = (t * 0.7 + i / 3) % 1; g.strokeStyle = `rgba(${CY},${(1 - k) * 0.35 * f})`; g.lineWidth = 3; g.beginPath(); g.ellipse(z.x, z.y, z.r * k, z.r * k * 0.86, 0, 0, H.TAU); g.stroke(); }
      g.fillStyle = `rgba(${CY},${0.06 * f})`; g.beginPath(); g.ellipse(z.x, z.y, z.r, z.r * 0.86, 0, 0, H.TAU); g.fill();
      norm(g);
    },
    bx6_burst(g, z, t, H) {              // 氣球爆開的一陣風
      const e = ease(z.p), R = z.r * (0.3 + 0.9 * e), f = 1 - z.p;
      add(g); g.fillStyle = `rgba(${WH},${0.35 * f})`; g.beginPath(); g.ellipse(z.x, z.y, R, R * 0.86, 0, 0, H.TAU); g.fill();
      g.strokeStyle = `rgba(${CY},${0.9 * f})`; g.lineWidth = 6; g.stroke();
      if (H.FXS.pfx_wind) for (let i = 0; i < 6; i++) { const a = i * H.TAU / 6 + z.id; img(g, H.FXS.pfx_wind, z.x + Math.cos(a) * R * 0.7, z.y + Math.sin(a) * R * 0.6, 120, a, f); }
      norm(g);
    },
    bx6_cast(g, z, t, H) {               // 廣播：從主任身上擴散出去的紅色圓圈
      const e = ease(z.p), R = z.r * e, f = 1 - z.p;
      add(g); g.strokeStyle = `rgba(${RED},${0.8 * f})`; g.lineWidth = 5; g.beginPath(); g.ellipse(z.x, z.y, R, R * 0.86, 0, 0, H.TAU); g.stroke();
      g.fillStyle = `rgba(${RED},${0.08 * f})`; g.fill(); norm(g);
    },
    bx6_fan(g, z, t, H) {                // 颶風引擎周圍的強風：往外流的風線
      add(g);
      for (let i = 0; i < 14; i++) {
        const a = i * H.TAU / 14 + Math.sin(t + i) * 0.2, k = (t * 0.9 + i * 0.37) % 1, d = 40 + k * (z.r - 40);
        g.strokeStyle = `rgba(${WH},${0.45 * Math.sin(k * Math.PI)})`; g.lineWidth = 2.5; g.lineCap = 'round';
        g.beginPath(); g.moveTo(z.x + Math.cos(a) * d, z.y + Math.sin(a) * d * 0.86); g.lineTo(z.x + Math.cos(a + 0.12) * (d + 40), z.y + Math.sin(a + 0.12) * (d + 40) * 0.86); g.stroke();
      }
      g.strokeStyle = `rgba(${CY},${0.18 + 0.06 * Math.sin(t * 4)})`; g.lineWidth = 2; g.setLineDash([10, 12]); g.beginPath(); g.ellipse(z.x, z.y, z.r, z.r * 0.86, 0, 0, H.TAU); g.stroke(); g.setLineDash([]);
      norm(g);
    },
    bx6_tornado(g, z, t, H) {            // 龍捲風的腳下：吸入範圍的旋渦
      add(g);
      for (let i = 0; i < 3; i++) { const R = 220 * (1 - ((t * 0.6 + i / 3) % 1)); g.strokeStyle = `rgba(${CY},${0.22 * (1 - R / 220) + 0.05})`; g.lineWidth = 3; g.beginPath(); g.ellipse(z.x, z.y, R, R * 0.6, 0, t * 3 + i, t * 3 + i + 4); g.stroke(); }
      g.fillStyle = 'rgba(20,40,60,.25)'; g.beginPath(); g.ellipse(z.x, z.y, z.r, z.r * 0.5, 0, 0, H.TAU); g.fill();
      norm(g);
    },
    bx6_box(g, z, t, H) { if (!z.on) telegraph(g, z, t, H, z.r); else flash(g, z, H, z.r); },
    bx6_bolt(g, z, t, H) { if (!z.on) telegraph(g, z, t, H, z.r); else flash(g, z, H, z.r); },
    bx6_song(g, z, t, H) {               // 唱段：腳下一圈圈音波，越唱越大聲（aux >> 3 是音量等級）
      const lv = z.aux >> 3, k = lv / 7;
      add(g);
      for (let i = 0; i < 4; i++) { const q = (t * (0.8 + k) + i / 4) % 1, R = 80 + q * (260 + 220 * k); g.strokeStyle = `rgba(${lv > 4 ? RED : CY},${(1 - q) * (0.35 + 0.4 * k)})`; g.lineWidth = 3 + 4 * k; g.beginPath(); g.ellipse(z.x, z.y, R, R * 0.86, 0, 0, H.TAU); g.stroke(); }
      norm(g);
      for (let i = 0; i < 2 + lv; i++) { const a = t * 1.5 + i * 2.4, q = (t * 0.6 + i * 0.27) % 1, x = z.x + Math.cos(a) * (60 + q * 120), y = z.y - 90 - q * 90; g.globalAlpha = Math.sin(q * Math.PI); g.fillStyle = i % 2 ? '#e8fbff' : '#7fe8ff'; g.font = `bold ${22 + lv * 2}px sans-serif`; g.textAlign = 'center'; g.fillText(i % 2 ? '♪' : '♫', x, y); }
      g.globalAlpha = 1;
    },
    bx6_void(g, z, t, H) {               // 尖塔斷裂：預警時畫面閃紅，之後腳下變成看得到雲海的深淵（平台在這之後畫）
      if (z.aux === 1) { g.fillStyle = `rgba(${RED},${0.08 + 0.1 * (0.5 + 0.5 * Math.sin(t * 12))})`; g.fillRect(z.x - 2400, z.y - 2400, 4800, 4800); return; }
      if (z.aux !== 2) return;
      g.fillStyle = 'rgba(8,16,34,.82)'; g.fillRect(z.x - 2400, z.y - 2400, 4800, 4800);
      const im = H.FXS.pfx_scloud;
      if (im) for (let i = 0; i < 26; i++) { const x = z.x - 1800 + ((i * 397 + t * (30 + (i % 4) * 14)) % 3600), y = z.y - 1500 + ((i * 613) % 3000); img(g, im, x, y, 180 + (i % 3) * 70, 0, 0.18 + (i % 3) * 0.05); }
      add(g); g.strokeStyle = 'rgba(160,230,255,.12)'; g.lineWidth = 2;
      for (let i = 0; i < 30; i++) { const x = z.x - 1600 + ((i * 271 + t * 260) % 3200), y = z.y - 1400 + ((i * 457) % 2800); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 90, y); g.stroke(); }
      norm(g);
    },
    bx6_plat(g, z, t, H) {               // 飄浮的碎片平台
      const im = H.FXS.pfx_shard, R = z.r * 1.12;
      g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(z.x + 10, z.y + 26, R, R * 0.8, 0, 0, H.TAU); g.fill();
      if (im) H.disc(g, im, z.x, z.y, R, (z.id % 7) * 0.6, 1);
      else { g.fillStyle = '#d8e8f0'; g.beginPath(); g.ellipse(z.x, z.y, z.r, z.r * 0.86, 0, 0, H.TAU); g.fill(); }
      add(g); g.strokeStyle = `rgba(${CY},${0.35 + 0.2 * Math.sin(t * 3 + z.id)})`; g.lineWidth = 3; g.beginPath(); g.ellipse(z.x, z.y, z.r, z.r * 0.86, 0, 0, H.TAU); g.stroke(); norm(g);
    },
    bx6_band(g, z, t, H) {               // 強風帶：地上一條帶子＋箭頭；預警時箭頭閃黃，吹的時候亮青色往前流、加上風線
      const st = z.aux;
      strip(g, z, (L, hw) => {
        g.fillStyle = st === 2 ? 'rgba(140,230,255,.13)' : st === 1 ? 'rgba(255,226,122,.10)' : 'rgba(200,230,255,.05)'; g.fillRect(0, -hw, L, hw * 2);
        g.strokeStyle = st ? 'rgba(220,250,255,.35)' : 'rgba(220,250,255,.12)'; g.lineWidth = 2; g.setLineDash([16, 14]); g.beginPath(); g.moveTo(0, -hw); g.lineTo(L, -hw); g.moveTo(0, hw); g.lineTo(L, hw); g.stroke(); g.setLineDash([]);
        const n = Math.max(3, Math.round(L / 110));
        if (st === 2) { add(g); chevrons(g, L, hw, (t * 1.6) % 1, 'rgba(140,240,255,.55)', n); if (H.FXS.pfx_wind) for (let i = 0; i < 4; i++) { const k = (t * 1.3 + i * 0.29) % 1; g.globalAlpha = Math.sin(k * Math.PI) * 0.8; g.drawImage(H.FXS.pfx_wind, k * L - 110, (i - 1.5) * hw * 0.45 - 25, 220, 55); } g.globalAlpha = 1; norm(g); }
        else chevrons(g, L, hw, 0.5, st === 1 ? `rgba(255,226,122,${0.5 + 0.4 * Math.sin(t * 14)})` : 'rgba(200,230,255,.16)', n);
      });
    },
  },

  beam: {
    bx6_link(g, z, t, H) {               // 訊號線：預警時是虛線，接上後是閃爍的電光
      if (!z.len) return;
      strip(g, z, (L) => {
        if (!z.on) { g.strokeStyle = `rgba(${CY},${0.25 + 0.3 * z.dp})`; g.lineWidth = 2; g.setLineDash([8, 8]); g.beginPath(); g.moveTo(0, 0); g.lineTo(L, 0); g.stroke(); g.setLineDash([]); return; }
        add(g); g.strokeStyle = `rgba(${CY},.35)`; g.lineWidth = 12; g.beginPath(); g.moveTo(0, 0); g.lineTo(L, 0); g.stroke();
        g.strokeStyle = `rgba(${WH},.95)`; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, 0);
        const n = Math.max(3, Math.round(L / 26)); for (let i = 1; i < n; i++) g.lineTo(L * i / n, Math.sin(t * 40 + i * 2.1 + z.id) * 5); g.lineTo(L, 0); g.stroke(); norm(g);
      });
    },
    bx6_beam(g, z, t, H) {               // 聲波砲：預警是細長外框，發射時是一整條聲波
      strip(g, z, (L, hw) => {
        if (!z.on) {
          const k = z.dp; g.fillStyle = `rgba(${CY},${0.06 + 0.14 * k})`; g.fillRect(0, -hw * k, L, hw * 2 * k);
          g.strokeStyle = `rgba(${CY},${0.5 + 0.5 * Math.sin(t * (14 + 20 * k))})`; g.lineWidth = 2; g.strokeRect(0, -hw, L, hw * 2);
          return;
        }
        const f = Math.min(1, (1 - z.p) * 3), im = H.FXS.pfx_beam;
        add(g); g.globalAlpha = f;
        if (im) for (let x = 0; x < L; x += hw * 6) g.drawImage(im, x - ((t * 900) % (hw * 6)), -hw * 1.5, hw * 6 + 2, hw * 3);
        else { g.fillStyle = `rgba(${WH},.8)`; g.fillRect(0, -hw, L, hw * 2); }
        g.fillStyle = `rgba(${WH},${0.5 * f})`; g.fillRect(0, -hw * 0.25, L, hw * 0.5);
        g.globalAlpha = 1; norm(g);
      });
    },
    bx6_cord(g, z, t, H) {               // 麥克風線：預警是一條金色虛線，甩出去時是捲曲的電線＋麥克風
      strip(g, z, (L, hw) => {
        if (!z.on) { g.strokeStyle = `rgba(255,216,74,${0.35 + 0.4 * z.dp})`; g.lineWidth = 3; g.setLineDash([12, 10]); g.beginPath(); g.moveTo(0, 0); g.lineTo(L, 0); g.stroke(); g.setLineDash([]); g.strokeStyle = `rgba(255,216,74,${0.15 + 0.2 * z.dp})`; g.strokeRect(0, -hw, L, hw * 2); return; }
        const e = Math.max(0, Math.min(1, z.p * 3)), len = L * Math.min(1, e * 1.4), f = Math.min(1, (1 - z.p) * 4);
        g.globalAlpha = f; g.strokeStyle = '#1a1a22'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, 0);
        for (let x = 0; x <= len; x += 8) g.lineTo(x, Math.sin(x * 0.12 + t * 20) * 7); g.stroke();
        g.strokeStyle = '#ffd84a'; g.lineWidth = 2; g.stroke();
        if (H.FXS.pfx_mic) g.drawImage(H.FXS.pfx_mic, len - 30, -18, 60, 36);
        g.globalAlpha = 1;
      });
    },
    bx6_blast(g, z, t, H) {              // 喇叭牆的聲波：預警是條紋，發動時一道道聲波往前推
      strip(g, z, (L, hw) => {
        if (!z.on) { const k = z.dp; g.fillStyle = `rgba(${CY},${0.05 + 0.14 * k})`; g.fillRect(0, -hw, L, hw * 2); chevrons(g, L, hw, (t * 0.8) % 1, `rgba(${CY},${0.3 + 0.4 * k})`, 4); g.strokeStyle = `rgba(${CY},${0.5 + 0.5 * Math.sin(t * 16)})`; g.lineWidth = 2; g.strokeRect(0, -hw, L, hw * 2); return; }
        const f = Math.min(1, (1 - z.p) * 2.5), im = H.FXS.pfx_wave, e = ease(Math.min(1, z.p * 2));
        add(g); g.fillStyle = `rgba(${WH},${0.3 * f})`; g.fillRect(0, -hw, L, hw * 2);
        for (let i = 0; i < 4; i++) { const x = L * ((e + i * 0.25) % 1); if (im) { g.save(); g.translate(x, 0); g.rotate(Math.PI); g.globalAlpha = f; g.drawImage(im, -hw * 0.6, -hw, hw * 1.2, hw * 2); g.restore(); } }
        g.globalAlpha = 1; norm(g);
      });
    },
  },

  over: {
    bx6_ant(g, z, t, H) { const f = Math.min(1, (1 - z.p) * 8, z.p * 30); stand(g, H.FXS.pfx_antenna, z.x, z.y + 6, 56, f); },
    bx6_amp(g, z, t, H) {                // 被廣播強化的怪：頭上一個紅色的向上箭頭
      const y = z.y - z.r * 2.4 - 6 * Math.abs(Math.sin(t * 5 + z.id)), s = 9;
      g.fillStyle = '#ff4646'; g.strokeStyle = '#2a0808'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(z.x, y - s); g.lineTo(z.x + s, y); g.lineTo(z.x + s * 0.4, y); g.lineTo(z.x + s * 0.4, y + s); g.lineTo(z.x - s * 0.4, y + s); g.lineTo(z.x - s * 0.4, y); g.lineTo(z.x - s, y); g.closePath(); g.fill(); g.stroke();
    },
    bx6_static(g, z, t, H) {             // 換台的雜訊
      const im = H.FXS.pfx_static, f = (1 - z.p) * (0.7 + 0.3 * Math.sin(t * 60 + z.id));
      if (im) { g.globalAlpha = Math.max(0, f); const w = z.r * 2, h = z.r * 1.4, ox = (Math.random() - 0.5) * 14; g.drawImage(im, z.x - w / 2 + ox, z.y - h / 2, w, h); g.globalAlpha = 1; }
    },
    bx6_tornado(g, z, t, H) {            // 龍捲風本體：搖晃著打轉
      const im = H.FXS.pfx_tornado, f = Math.min(1, z.p * 20, (1 - z.p) * 15), sx = 1 + 0.06 * Math.sin(t * 9 + z.id);
      g.save(); g.translate(z.x, z.y + 10); g.rotate(Math.sin(t * 3 + z.id) * 0.06); g.scale(Math.sin(t * 12) > 0 ? sx : -sx, 1);
      if (im) { const w = 150, h = w * im.height / im.width; g.globalAlpha = f; g.drawImage(im, -w / 2, -h, w, h); }
      g.restore(); g.globalAlpha = 1;
      if (Math.random() < 0.3) spark(H, z.x + (Math.random() - 0.5) * 80, z.y - Math.random() * 140, 1, 70);
    },
    bx6_box(g, z, t, H) { drop(g, z, H.FXS.pfx_box, z.r * 1.1, 480, 0.5); },
    bx6_bolt(g, z, t, H) {               // 落雷：預警時頭上一朵雷雲，發動時一道閃電劈下
      const cl = H.FXS.pfx_scloud;
      if (!z.on) { img(g, cl, z.x, z.y - 260, 150, 0, Math.min(1, z.dp * 3)); return; }
      const f = Math.max(0, 1 - z.p * 2.2), im = H.FXS.pfx_bolt;
      img(g, cl, z.x, z.y - 260, 150, 0, f);
      if (im) { add(g); g.globalAlpha = f; g.drawImage(im, z.x - 80, z.y - 280, 160, 300); g.globalAlpha = 1; norm(g); }
      if (z.p < 0.2) spark(H, z.x, z.y, 3, 140);
    },
    bx6_spk(g, z, t, H) {                // 喇叭牆的喇叭箱（朝向 a）
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(z.x, z.y + 4, 32, 12, 0, 0, H.TAU); g.fill();
      stand(g, H.FXS.pfx_speaker, z.x, z.y + 8, 62, 1, Math.cos(z.a) < -0.2 ? -1 : 1);
      add(g); g.fillStyle = `rgba(${CY},${0.15 + 0.1 * Math.sin(t * 6 + z.id)})`; g.beginPath(); g.ellipse(z.x + Math.cos(z.a) * 34, z.y + Math.sin(z.a) * 20, 24, 18, 0, 0, H.TAU); g.fill(); norm(g);
    },
  },
};
