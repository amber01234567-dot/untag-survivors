// 首領與精英的招式特效 — 第 M 組（正式版區域七：地底根系）。種類會自動登錄（見 src/fx/index.js）。
// 顏色：土褐＋苔綠，點綴琥珀光。aux 7 = pack_e 的橘（預警圈顏色）。
import { telegraph, flash, stand } from './pack_e.js';
const ease = (k) => 1 - (1 - k) * (1 - k);
const add = (g) => { g.globalCompositeOperation = 'lighter'; };
const norm = (g) => { g.globalCompositeOperation = 'source-over'; };
const AM = '255,170,60', MOSS = '150,210,90', DIRT = '120,84,50';
const spark = (H, x, y, n, v) => H.fx.spark(x, y, n, Math.random() < 0.5 ? '#ffb347' : '#ffe2a0', v || 80, 0.5, 2.5);
// 一張圖沿著自己的方向畫（寬 w，置中）
function img(g, im, x, y, w, a, alpha) {
  if (!im || alpha <= 0) return;
  const h = w * im.height / im.width;
  g.save(); g.translate(x, y); if (a) g.rotate(a); g.globalAlpha = Math.min(1, alpha); g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); g.globalAlpha = 1;
}
// 從天上掉下來的東西（落地後留在原地一下）
function drop(g, z, im, w, hgt, spin, keep) {
  if (!im) return;
  if (!z.on) { const k = z.dp, h = (1 - k) * (1 - k) * hgt; img(g, im, z.x, z.y - h - w * 0.3, w, spin ? spin * (1 - k) * 6 + z.id : 0, Math.min(1, k * 3)); }
  else img(g, im, z.x, z.y - w * 0.25, w, 0, keep ? Math.min(1, (1 - z.p) * 8) : Math.min(1, (1 - z.p) * 3));
}
function sector(g, x, y, r, a, h) { g.beginPath(); g.moveTo(x, y); g.ellipse(x, y, r, r * 0.86, 0, a - h, a + h); g.closePath(); }
function strip(g, z, fn) { g.save(); g.translate(z.x, z.y); g.rotate(z.a); fn(z.len, z.w / 2); g.restore(); }
function ring(g, z, H, R, gap, f, col) {
  g.save(); g.scale(1, 0.86); const cy = z.y / 0.86, a0 = z.a + gap, a1 = z.a + H.TAU - gap;
  add(g);
  g.strokeStyle = `rgba(${col},${0.3 * f})`; g.lineWidth = 40; g.beginPath(); g.arc(z.x, cy, R, a0, a1); g.stroke();
  g.strokeStyle = `rgba(255,230,180,${0.85 * f})`; g.lineWidth = 6; g.beginPath(); g.arc(z.x, cy, R, a0, a1); g.stroke();
  norm(g);
  g.strokeStyle = `rgba(60,36,18,${0.7 * f})`; g.lineWidth = 3; g.setLineDash([14, 10]); g.beginPath(); g.arc(z.x, cy, R + 18, a0, a1); g.stroke(); g.setLineDash([]);
  g.restore();
}

export default {
  proj: ['b7_rock', 'b7_page'],
  zone: ['bx7_drill', 'bx7_dust', 'bx7_web', 'bx7_spore', 'bx7_rock', 'bx7_tablet', 'bx7_spike', 'bx7_fissure', 'bx7_quake', 'bx7_whip', 'bx7_shelf',
    'bx7_roll', 'bx7_lamp', 'bx7_cast', 'bx7_stone', 'bx7_hole', 'bx7_rail', 'bx7_hush', 'bx7_feedlink', 'bx7_ctl', 'bx7_sand'],
  sprites: ['pfx_boulder', 'pfx_spike', 'pfx_tablet', 'pfx_page', 'pfx_shelf', 'pfx_crack', 'pfx_dust', 'pfx_spore', 'pfx_web', 'pfx_light', 'pfx_sand', 'pfx_rail'],
  pspr: {},

  projDraw: {
    b7_rock(g, p, t, H) {                // 碎石：一顆翻滾的小石頭
      const im = H.FXS.pfx_boulder;
      g.rotate(t * 9 + p.id);
      if (im) g.drawImage(im, -13, -13, 26, 26); else { g.fillStyle = '#7a6250'; g.beginPath(); g.arc(0, 0, 11, 0, H.TAU); g.fill(); }
    },
    b7_page(g, p, t, H) {                // 書頁：一張翻飛的紙
      const im = H.FXS.pfx_page;
      add(g); g.fillStyle = 'rgba(255,200,110,.25)'; g.beginPath(); g.ellipse(0, 0, 20, 15, 0, 0, H.TAU); g.fill(); norm(g);
      g.rotate(Math.sin(t * 8 + p.id) * 0.6); g.scale(1, 0.6 + 0.4 * Math.abs(Math.sin(t * 6 + p.id)));
      if (im) g.drawImage(im, -15, -15, 30, 30); else { g.fillStyle = '#f2e2b8'; g.fillRect(-10, -13, 20, 26); }
    },
  },

  ground: {
    bx7_drill(g, z, t, H) {              // 鑽地機要冒出來的位置：預警圈、地面震動冒碎石
      if (!z.on) { telegraph(g, z, t, H, z.r); if (Math.random() < 0.25) H.fx.spark(z.x + (Math.random() - 0.5) * z.r, z.y + (Math.random() - 0.5) * z.r * 0.6, 1, '#8a6a48', 60, 0.4, 3); return; }
      flash(g, z, H, z.r);
    },
    bx7_web(g, z, t, H) {                // 線網：地上一張電線織成的網
      const f = Math.min(1, z.t * 4, (z.dur - z.t) * 2), im = H.FXS.pfx_web;
      if (im) H.disc(g, im, z.x, z.y, z.r * 1.15, z.id * 0.7, f * 0.9);
      add(g); g.strokeStyle = `rgba(${MOSS},${0.18 * f + 0.1 * Math.sin(t * 6 + z.id)})`; g.lineWidth = 2; g.beginPath(); g.ellipse(z.x, z.y, z.r, z.r * 0.86, 0, 0, H.TAU); g.stroke(); norm(g);
    },
    bx7_spore(g, z, t, H) {              // 孢子雲
      const f = Math.min(1, z.t * 5, (z.dur - z.t) * 1.5), im = H.FXS.pfx_spore;
      if (im) { H.disc(g, im, z.x, z.y - 10, z.r * 1.3, t * 0.4 + z.id, f * 0.8); H.disc(g, im, z.x + 10, z.y - 20, z.r * 0.9, -t * 0.6, f * 0.5); }
      else { g.fillStyle = `rgba(${MOSS},${0.3 * f})`; g.beginPath(); g.ellipse(z.x, z.y, z.r, z.r * 0.86, 0, 0, H.TAU); g.fill(); }
    },
    bx7_rock(g, z, t, H) { if (!z.on) telegraph(g, z, t, H, z.r); else flash(g, z, H, z.r); },
    bx7_tablet(g, z, t, H) {
      if (!z.on) { telegraph(g, z, t, H, z.r); return; }
      if (z.p < 0.12) flash(g, z, H, z.r);
      const f = Math.min(1, (1 - z.p) * 8);
      g.strokeStyle = `rgba(40,24,10,${0.5 * f})`; g.lineWidth = 3;
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + z.id; g.beginPath(); g.moveTo(z.x + Math.cos(a) * 20, z.y + Math.sin(a) * 14); g.lineTo(z.x + Math.cos(a + 0.2) * z.r * 0.9, z.y + Math.sin(a + 0.2) * z.r * 0.75); g.stroke(); }
    },
    bx7_spike(g, z, t, H) { const r = z.r * (z.w ? 0.9 : 1); if (!z.on) telegraph(g, z, t, H, r); else if (z.p < 0.3) flash(g, z, H, r); },
    bx7_quake(g, z, t, H) {              // 地震波：往外擴的土黃色衝擊圈（有缺口）
      const f = Math.min(1, (1 - z.p) * 4);
      ring(g, z, H, z.r, 0.42, f, AM);
      if (Math.random() < 0.5) { const a = z.a + 0.5 + Math.random() * (H.TAU - 1); H.fx.spark(z.x + Math.cos(a) * z.r, z.y + Math.sin(a) * z.r * 0.86, 1, '#8a6a48', 90, 0.5, 3); }
    },
    bx7_whip(g, z, t, H) {               // 根鞭：前方大扇形
      const h = (z.w || 100) / 200, r = z.r;
      if (!z.on) {
        const k = z.dp;
        g.fillStyle = `rgba(${AM},${0.06 + 0.16 * k})`; sector(g, z.x, z.y, r, z.a, h); g.fill();
        g.fillStyle = `rgba(${AM},${0.15 + 0.2 * k})`; sector(g, z.x, z.y, r * k, z.a, h); g.fill();
        g.strokeStyle = `rgba(${AM},${0.55 + 0.45 * Math.sin(t * (12 + k * 20))})`; g.lineWidth = 3 + 2 * k; sector(g, z.x, z.y, r, z.a, h); g.stroke();
        return;
      }
      const f = Math.max(0, 1 - z.p * 1.6);
      add(g); g.fillStyle = `rgba(255,210,140,${0.4 * f})`; sector(g, z.x, z.y, r, z.a, h); g.fill(); norm(g);
    },
    bx7_lamp(g, z, t, H) {               // 探照燈 / 車燈：預警時一個細的光錐框，發動時整片亮起來
      const h = (z.w || 75) / 200, r = z.r, c = z.aux === 7 ? AM : '255,226,122';
      if (!z.on) {
        const k = z.dp;
        add(g); g.fillStyle = `rgba(${c},${0.05 + 0.12 * k})`; sector(g, z.x, z.y, r, z.a, h * k); g.fill(); norm(g);
        g.strokeStyle = `rgba(${c},${0.45 + 0.45 * Math.sin(t * (12 + k * 18))})`; g.lineWidth = 2 + 2 * k; sector(g, z.x, z.y, r, z.a, h); g.stroke();
        return;
      }
      const f = Math.min(1, (1 - z.p) * 2.5), im = H.FXS.pfx_light;
      add(g);
      g.fillStyle = `rgba(${c},${0.35 * f})`; sector(g, z.x, z.y, r, z.a, h); g.fill();
      if (im) { g.save(); g.translate(z.x, z.y); g.rotate(z.a); g.scale(1, 0.86); g.globalAlpha = f; g.drawImage(im, 0, -r * Math.tan(h) * 1.1, r, r * Math.tan(h) * 2.2); g.restore(); g.globalAlpha = 1; }
      norm(g);
    },
    bx7_cast(g, z, t, H) {               // 地脈祭司施法：擴散出去的琥珀色圈
      const e = ease(z.p), R = z.r * e, f = 1 - z.p;
      add(g); g.strokeStyle = `rgba(${AM},${0.8 * f})`; g.lineWidth = 5; g.beginPath(); g.ellipse(z.x, z.y, R, R * 0.86, 0, 0, H.TAU); g.stroke();
      g.fillStyle = `rgba(${MOSS},${0.08 * f})`; g.fill(); norm(g);
    },
    bx7_hole(g, z, t, H) {               // 鼴鼠的地洞
      const f = Math.min(1, z.t * 6, (z.dur - z.t) * 3);
      g.fillStyle = `rgba(${DIRT},${0.8 * f})`; g.beginPath(); g.ellipse(z.x, z.y + 2, z.r * 1.3, z.r * 0.75, 0, 0, H.TAU); g.fill();
      g.fillStyle = `rgba(20,12,6,${0.9 * f})`; g.beginPath(); g.ellipse(z.x, z.y + 2, z.r * 0.85, z.r * 0.45, 0, 0, H.TAU); g.fill();
    },
    bx7_hush(g, z, t, H) {               // 請保持安靜：腳下一大圈
      if (!z.on) { telegraph(g, z, t, H, z.r); g.globalAlpha = 0.35 + 0.35 * z.dp; g.fillStyle = '#ffe2a0'; g.font = `bold ${60 + 30 * z.dp}px serif`; g.textAlign = 'center'; g.fillText('噓', z.x, z.y + 20); g.globalAlpha = 1; return; }
      flash(g, z, H, z.r);
    },
    bx7_sand(g, z, t, H) {               // 流沙：慢慢往中心轉的沙坑
      const im = H.FXS.pfx_sand;
      g.fillStyle = 'rgba(60,40,20,.25)'; g.beginPath(); g.ellipse(z.x, z.y, z.r * 1.05, z.r * 0.9, 0, 0, H.TAU); g.fill();
      if (im) { H.disc(g, im, z.x, z.y, z.r * 1.08, t * 0.35 + z.id, 0.95); H.disc(g, im, z.x, z.y, z.r * 0.55, t * 0.8, 0.5); }
      else { g.fillStyle = 'rgba(190,150,90,.6)'; g.beginPath(); g.ellipse(z.x, z.y, z.r, z.r * 0.86, 0, 0, H.TAU); g.fill(); }
    },
  },

  beam: {
    bx7_fissure(g, z, t, H) {            // 裂地：預警是一條會亮的裂縫，發動時噴出岩漿光
      strip(g, z, (L, hw) => {
        if (!z.on) {
          const k = z.dp;
          g.fillStyle = `rgba(30,16,6,${0.2 + 0.2 * k})`; g.fillRect(0, -hw * (0.3 + 0.7 * k), L * Math.min(1, k * 1.6), hw * 2 * (0.3 + 0.7 * k));
          g.strokeStyle = `rgba(${AM},${0.45 + 0.45 * Math.sin(t * (12 + 20 * k))})`; g.lineWidth = 2; g.strokeRect(0, -hw, L, hw * 2);
          g.strokeStyle = `rgba(255,200,120,${0.6 * k})`; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0);
          const n = Math.max(4, Math.round(L / 40)); for (let i = 1; i <= n; i++) { const x = L * i / n * Math.min(1, k * 1.6); g.lineTo(x, ((i * 37 + z.id) % 13 - 6) * hw * 0.06); } g.stroke();
          return;
        }
        const f = Math.min(1, (1 - z.p) * 2.5), im = H.FXS.pfx_crack;
        add(g); g.globalAlpha = f;
        if (im) for (let x = 0; x < L; x += hw * 6) g.drawImage(im, x, -hw * 1.6, hw * 6 + 2, hw * 3.2);
        else { g.fillStyle = `rgba(${AM},.8)`; g.fillRect(0, -hw, L, hw * 2); }
        g.fillStyle = `rgba(255,220,160,${0.4 * f})`; g.fillRect(0, -hw * 0.3, L, hw * 0.6);
        g.globalAlpha = 1; norm(g);
      });
      if (z.on && z.p < 0.3 && Math.random() < 0.6) { const k = Math.random() * z.len; spark(H, z.x + Math.cos(z.a) * k, z.y + Math.sin(z.a) * k, 2, 160); }
    },
    bx7_rail(g, z, t, H) {               // 列車進站：預警時鐵軌＋閃紅燈，發動時一列光的列車呼嘯而過
      strip(g, z, (L, hw) => {
        const im = H.FXS.pfx_rail;
        g.fillStyle = 'rgba(20,12,6,.35)'; g.fillRect(0, -hw, L, hw * 2);
        if (im) { g.globalAlpha = 0.9; for (let x = 0; x < L; x += hw * 3.2) g.drawImage(im, x, -hw * 0.8, hw * 3.2 + 1, hw * 1.6); g.globalAlpha = 1; }
        if (!z.on) {
          const k = z.dp, on = Math.sin(t * (10 + 16 * k)) > 0;
          g.strokeStyle = `rgba(255,70,50,${0.4 + 0.5 * k})`; g.lineWidth = 3; g.strokeRect(0, -hw, L, hw * 2);
          for (let x = hw; x < L; x += 300) { g.fillStyle = on ? '#ff4632' : '#5a1810'; g.beginPath(); g.arc(x, -hw - 8, 6, 0, H.TAU); g.fill(); }
          return;
        }
        const e = Math.min(1, z.p * 1.6), f = Math.min(1, (1 - z.p) * 3), x = -L * 0.3 + e * L * 1.3, len = L * 0.35;
        add(g); g.globalAlpha = f;
        const gr = g.createLinearGradient(x - len, 0, x, 0); gr.addColorStop(0, 'rgba(255,170,60,0)'); gr.addColorStop(1, 'rgba(255,200,120,.85)');
        g.fillStyle = gr; g.fillRect(x - len, -hw, len, hw * 2);
        g.fillStyle = 'rgba(255,240,200,.9)'; g.fillRect(x - 12, -hw * 0.9, 12, hw * 1.8);
        if (H.FXS.pfx_light) g.drawImage(H.FXS.pfx_light, x, -hw * 1.6, hw * 6, hw * 3.2);
        g.globalAlpha = 1; norm(g);
      });
    },
    bx7_feedlink(g, z, t, H) {           // 補給根和根母之間的發光根：養分一粒一粒流向根母
      if (!z.len) return;
      strip(g, z, (L) => {
        g.strokeStyle = 'rgba(70,44,20,.85)'; g.lineWidth = 14; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0);
        const n = Math.max(3, Math.round(L / 40)); for (let i = 1; i <= n; i++) g.lineTo(L * i / n, Math.sin(i * 1.7 + z.id) * 8); g.stroke();
        add(g); g.strokeStyle = `rgba(${MOSS},${0.35 + 0.15 * Math.sin(t * 4)})`; g.lineWidth = 5; g.stroke();
        for (let i = 0; i < 6; i++) { const k = (t * 0.5 + i / 6) % 1, x = k * L, y = Math.sin(k * n * 1.7 + z.id) * 8; g.fillStyle = `rgba(${AM},${Math.sin(k * Math.PI)})`; g.beginPath(); g.arc(x, y, 5, 0, H.TAU); g.fill(); }
        norm(g);
      });
    },
    bx7_shelf(g, z, t, H) {              // 書架：預警時立著、慢慢往 a 方向傾斜；倒下後橫躺在長條上
      const im = H.FXS.pfx_shelf, L = z.len;
      if (!z.on) {
        strip(g, z, (len, hw) => { const k = z.dp; g.fillStyle = `rgba(${AM},${0.05 + 0.15 * k})`; g.fillRect(0, -hw, len, hw * 2); g.strokeStyle = `rgba(${AM},${0.5 + 0.4 * Math.sin(t * (12 + 18 * k))})`; g.lineWidth = 2; g.strokeRect(0, -hw, len, hw * 2); });
        if (im) { g.save(); g.translate(z.x, z.y); g.rotate(Math.sign(Math.cos(z.a)) * z.dp * z.dp * 0.35); stand(g, im, 0, 0, z.w * 1.1, Math.min(1, z.dp * 4)); g.restore(); }
        return;
      }
      const f = Math.min(1, (1 - z.p) * 4), e = Math.min(1, z.p * 6);
      if (im) { const h = L, w = h * im.width / im.height; g.save(); g.translate(z.x + Math.cos(z.a) * L / 2, z.y + Math.sin(z.a) * L / 2); g.rotate(z.a + Math.PI / 2); g.scale(1, 0.6 + 0.4 * e); g.globalAlpha = f; g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); g.globalAlpha = 1; }
    },
  },

  over: {
    bx7_dust(g, z, t, H) {               // 塵土：往外擴散、淡出
      const im = H.FXS.pfx_dust, e = ease(z.p), f = 1 - z.p;
      if (im) { img(g, im, z.x, z.y - 10, z.r * (1.2 + e), z.id, f * 0.85); img(g, im, z.x + 12, z.y - 24, z.r * (0.8 + e * 0.8), -z.id, f * 0.5); }
    },
    bx7_rock(g, z, t, H) { drop(g, z, H.FXS.pfx_boulder, z.r * 1.2, 520, 0.4); },
    bx7_tablet(g, z, t, H) { drop(g, z, H.FXS.pfx_tablet, z.r * 0.95, 520, 0, true); },
    bx7_spike(g, z, t, H) {              // 根刺：從地裡竄出來再縮回去
      if (!z.on || !H.FXS.pfx_spike) return;
      const k = z.p < 0.15 ? ease(z.p / 0.15) : z.p > 0.7 ? (1 - z.p) / 0.3 : 1, w = z.r * (z.w ? 1.3 : 1.6);
      stand(g, H.FXS.pfx_spike, z.x, z.y + 10, w, Math.min(1, k * 1.5), 1, Math.max(0.05, k));
    },
    bx7_roll(g, z, t, H) {               // 滾石
      const im = H.FXS.pfx_boulder, f = z.on ? 1 : Math.min(1, z.dp * 3);
      g.fillStyle = `rgba(0,0,0,${0.3 * f})`; g.beginPath(); g.ellipse(z.x, z.y + z.r * 0.7, z.r, z.r * 0.4, 0, 0, H.TAU); g.fill();
      img(g, im, z.x, z.y - z.r * 0.3, z.r * 2.4, z.on ? (z.t - z.delay) * 9 * Math.sign(Math.cos(z.a) || 1) : 0, f);
      if (z.on && Math.random() < 0.4) H.fx.spark(z.x - Math.cos(z.a) * z.r, z.y + z.r * 0.5, 1, '#8a6a48', 80, 0.5, 3);
    },
    bx7_stone(g, z, t, H) {              // 石甲：幾塊岩片繞著被保護的怪轉
      const f = Math.min(1, z.t * 5, (z.dur - z.t) * 3);
      for (let i = 0; i < 4; i++) {
        const a = t * 2.2 + i * H.TAU / 4 + z.id, x = z.x + Math.cos(a) * z.r, y = z.y - z.r * 0.5 + Math.sin(a) * z.r * 0.4;
        g.globalAlpha = f; g.fillStyle = '#7d6a55'; g.strokeStyle = '#ffb347'; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(x - 6, y - 3); g.lineTo(x, y - 7); g.lineTo(x + 6, y - 2); g.lineTo(x + 3, y + 5); g.lineTo(x - 4, y + 4); g.closePath(); g.fill(); g.stroke();
      }
      g.globalAlpha = 1;
    },
  },
};
