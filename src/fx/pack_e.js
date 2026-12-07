// 首領與精英的招式特效 — 第 E 組（正式版區域一起）。種類會自動登錄（見 src/fx/index.js）。
// 繪製函式的 H = { FXS, disc, tinted, TAU, fx }；z.p 0→1 整體進度、z.dp 預警進度、z.on 是否已經發動、z.aux 顏色編號。
// 顏色：0 危險紅、1 清道夫的毒綠、2 籠中王的金、3 審查官的洋紅。敵方招式一律偏紅／橘系外框，和玩家技能分開。
const COL = ['#ff3b3b', '#9dff3c', '#ffc53d', '#ff2d86', '#5fd4ff', '#a88bff', '#cfefff', '#ff8a2a'];      // 4～6：區域二（冷凍主管的冰藍、霜晶索引者的晶紫、封存者的霜白）；7：區域三的火橘
const RGB = ['255,59,59', '157,255,60', '255,197,61', '255,45,134', '95,212,255', '168,139,255', '207,239,255', '255,138,42'];
export { COL, RGB, telegraph, flash, stand };
const ease = (k) => 1 - (1 - k) * (1 - k);
const add = (g) => { g.globalCompositeOperation = 'lighter'; };
const norm = (g) => { g.globalCompositeOperation = 'source-over'; };
// 以 (x, y) 為底部中心畫一張直立圖（寬 w）
function stand(g, im, x, y, w, alpha, sx = 1, sy = 1) {
  if (!im || alpha <= 0) return;
  const h = w * im.height / im.width;
  g.save(); g.translate(x, y); g.scale(sx, sy); g.globalAlpha = Math.min(1, alpha); g.drawImage(im, -w / 2, -h, w, h); g.restore(); g.globalAlpha = 1;
}
// 預警圈：危險斜紋外圈慢轉、內圈從中心長大、邊緣脈動；越接近發動越亮
function telegraph(g, z, t, H, r) {
  const c = RGB[z.aux & 7] || RGB[0], k = z.dp, pulse = 0.5 + 0.5 * Math.sin(t * (10 + k * 20));
  g.fillStyle = `rgba(10,0,4,${0.18 + 0.12 * k})`; g.beginPath(); g.ellipse(z.x, z.y, r, r * 0.86, 0, 0, H.TAU); g.fill();
  const gr = g.createRadialGradient(z.x, z.y, 0, z.x, z.y, Math.max(1, r * k));
  gr.addColorStop(0, `rgba(${c},.05)`); gr.addColorStop(0.75, `rgba(${c},${0.22 + 0.2 * k})`); gr.addColorStop(1, `rgba(${c},${0.45 + 0.3 * k})`);
  g.fillStyle = gr; g.beginPath(); g.ellipse(z.x, z.y, r * k, r * k * 0.86, 0, 0, H.TAU); g.fill();
  if (H.FXS.bfx_hazard) { add(g); H.disc(g, H.FXS.bfx_hazard, z.x, z.y, r * 1.04, t * 0.6, 0.45 + 0.45 * k); norm(g); }
  g.strokeStyle = `rgba(${c},${0.6 + 0.4 * pulse})`; g.lineWidth = 3 + 3 * k; g.beginPath(); g.ellipse(z.x, z.y, r, r * 0.86, 0, 0, H.TAU); g.stroke();
}
function flash(g, z, H, r) {                      // 發動瞬間：整圈閃白再轉成顏色
  const c = RGB[z.aux & 7] || RGB[0], f = Math.max(0, Math.min(1, (1 - z.p) * 5));
  add(g); g.fillStyle = `rgba(255,255,255,${0.55 * f})`; g.beginPath(); g.ellipse(z.x, z.y, r, r * 0.86, 0, 0, H.TAU); g.fill();
  g.fillStyle = `rgba(${c},${0.5 * f})`; g.beginPath(); g.ellipse(z.x, z.y, r * 1.08, r * 0.93, 0, 0, H.TAU); g.fill(); norm(g);
}

export default {
  proj: ['b_trash'],
  zone: ['bx_warn', 'bx_crack', 'bx_shock', 'bx_ink', 'bx_vortex', 'bx_dust', 'bx_fist', 'bx_stamp', 'bx_cage', 'bx_dash', 'bx_laser', 'bx_snipe'],
  sprites: ['bfx_stamp', 'bfx_ink', 'bfx_crack', 'bfx_cage', 'bfx_dust', 'bfx_trash', 'bfx_shock', 'bfx_sigil', 'bfx_laser', 'bfx_vortex', 'bfx_fist', 'bfx_hazard'],
  pspr: {},

  projDraw: {
    b_trash(g, p, t, H) {                // 清道夫的垃圾：一團邊轉邊飛的垃圾，滴著毒綠的汁
      const im = H.FXS.bfx_trash, s = 30 + (p.id % 3) * 4;
      add(g); g.fillStyle = 'rgba(157,255,60,.28)'; g.beginPath(); g.arc(0, 0, s * 0.62, 0, H.TAU); g.fill(); norm(g);
      if (im) { g.rotate(t * 7 + p.id); g.drawImage(im, -s / 2, -s / 2, s, s * im.height / im.width); }
      else { g.fillStyle = '#6b5a3a'; g.beginPath(); g.arc(0, 0, 9, 0, H.TAU); g.fill(); }
      if (Math.random() < 0.15) H.fx.spark(p.x, p.y, 1, '#9dff3c', 40, 0.4, 2.5, true, 120);
    },
  },

  ground: {
    bx_warn(g, z, t, H) { if (!z.on) telegraph(g, z, t, H, z.r); else flash(g, z, H, z.r); },
    bx_crack(g, z, t, H) {               // 砸地後的裂痕：一瞬間撐開，慢慢淡掉
      const im = H.FXS.bfx_crack, s = 0.75 + 0.25 * ease(Math.min(1, z.p / 0.08)), fade = Math.min(1, (1 - z.p) * 2.5);
      if (im) H.disc(g, im, z.x, z.y, z.r * 0.95 * s, z.id, fade * 0.72);
    },
    bx_dust(g, z, t, H) {                // 塵土：往外擴散變淡
      const a7 = z.aux & 7, im = (a7 === 7 && H.FXS.ffx_smoke) || (a7 >= 4 && a7 < 7 && H.FXS.ifx_snow) || H.FXS.bfx_dust, e = ease(z.p);
      if (im) H.disc(g, im, z.x, z.y - 6, z.r * (0.5 + 0.8 * e), z.id * 0.7, (1 - z.p) * 0.85);
    },
    bx_shock(g, z, t, H) {               // 衝擊波：亮環往外炸開，外面再一圈顏色線
      const a7 = z.aux & 7, im = (a7 === 7 && H.FXS.ffx_burst) || (a7 >= 4 && a7 < 7 && H.FXS.ifx_nova) || H.FXS.bfx_shock, e = ease(z.p), c = COL[z.aux & 7] || COL[0], R = z.r * (0.15 + 0.95 * e);
      add(g);
      if (im) H.disc(g, im, z.x, z.y, R, z.id, (1 - z.p) * 1.1);
      g.strokeStyle = c; g.globalAlpha = (1 - z.p) * 0.9; g.lineWidth = 10 * (1 - z.p) + 2; g.beginPath(); g.ellipse(z.x, z.y, R * 1.05, R * 0.9, 0, 0, H.TAU); g.stroke();
      g.globalAlpha = 1; norm(g);
    },
    bx_ink(g, z, t, H) {                 // 審查官的印章：地上留下一個大紅「╳」印
      const im = H.FXS.bfx_ink, s = z.p < 0.06 ? 1.25 - z.p / 0.06 * 0.25 : 1, fade = Math.min(1, (1 - z.p) * 3);
      if (im) H.disc(g, im, z.x, z.y, z.r * s, (z.id % 7) * 0.2 - 0.6, fade * 0.92);
    },
    bx_vortex(g, z, t, H) {              // 吸塵：巨大的漩渦，垃圾和風往中心捲
      const im = H.FXS.bfx_vortex, fade = Math.min(1, z.p * 6, (1 - z.p) * 8), R = z.r;
      add(g);
      if (im) { H.disc(g, im, z.x, z.y, R, -t * 4, fade * 0.75); H.disc(g, im, z.x, z.y, R * 0.55, -t * 7 + 1, fade * 0.6); }
      g.lineCap = 'round';
      for (let i = 0; i < 18; i++) {
        const ph = (t * 0.9 + i / 18) % 1, a = i * 2.4 - ph * 2.6, d = R * (1 - ph), x = z.x + Math.cos(a) * d, y = z.y + Math.sin(a) * d * 0.86;
        const x2 = z.x + Math.cos(a + 0.25) * d * 0.86, y2 = z.y + Math.sin(a + 0.25) * d * 0.86 * 0.86;
        g.strokeStyle = i % 3 ? 'rgba(157,255,60,.75)' : 'rgba(255,240,140,.8)'; g.globalAlpha = fade * Math.min(1, ph * 3); g.lineWidth = 3 + 3 * ph;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
      }
      g.globalAlpha = 1; norm(g);
    },
    bx_stamp(g, z, t, H) {               // 印章預警：腳下浮出條碼法陣，印章的影子越來越大
      if (z.on) return flash(g, z, H, z.r);
      const k = z.dp, im = H.FXS.bfx_sigil;
      telegraph(g, z, t, H, z.r);
      if (im) { add(g); H.disc(g, im, z.x, z.y, z.r * 0.92, -t * 1.4, 0.35 + 0.6 * k); norm(g); }
      g.fillStyle = `rgba(0,0,0,${0.1 + 0.4 * k * k})`; g.beginPath(); g.ellipse(z.x, z.y, z.r * (0.3 + 0.6 * k * k), z.r * (0.3 + 0.6 * k * k) * 0.86, 0, 0, H.TAU); g.fill();
    },
    bx_cage(g, z, t, H) {                // 落籠預警：金色危險圈，籠子的影子
      if (!z.on) { telegraph(g, z, t, H, z.r); const k = z.dp; g.fillStyle = `rgba(0,0,0,${0.12 + 0.35 * k * k})`; g.fillRect(z.x - z.r * 0.7 * k, z.y - z.r * 0.45 * k, z.r * 1.4 * k, z.r * 0.9 * k); }
      else if (z.p < 0.6) flash(g, Object.assign({}, z, { p: 1 - (1 - z.p) * 0.4 }), H, z.r);
    },
  },

  over: {
    bx_fist(g, z, t, H) {                // 拳王的重拳落點：金色漫畫爆星
      const im = H.FXS.bfx_fist; if (!im) return;
      const e = ease(Math.min(1, z.p * 2.5)), w = z.r * 2 * (0.5 + 0.7 * e);
      add(g); g.save(); g.translate(z.x, z.y - 30); g.rotate(z.id); g.globalAlpha = Math.min(1, (1 - z.p) * 2.2); g.drawImage(im, -w / 2, -w / 2, w, w * im.height / im.width); g.restore(); g.globalAlpha = 1; norm(g);
    },
    bx_stamp(g, z, t, H) {               // 巨大印章從天而降，蓋下去之後慢慢抬起消失
      const im = H.FXS.bfx_stamp; if (!im) return;
      const w = z.r * 1.55;
      if (!z.on) {
        const k = z.dp, h = (1 - k) * (1 - k) * 620;
        stand(g, im, z.x, z.y + z.r * 0.25 - h, w * (1.25 - 0.25 * k), Math.min(1, k * 2.5));
      } else {
        const f = Math.min(1, (1 - z.p) * 5), up = (1 - f) * 90, sq = 1 + 0.12 * Math.max(0, f - 0.7) * 3;
        stand(g, im, z.x, z.y + z.r * 0.25 - up, w, f, sq, 2 - sq);
      }
    },
    bx_cage(g, z, t, H) {                // 鐵籠從天上砸下來，罩住人一段時間
      const im = H.FXS.bfx_cage; if (!im) return;
      const w = z.r * 2;
      if (!z.on) { const k = z.dp, h = (1 - k) * (1 - k) * 560; stand(g, im, z.x, z.y + z.r * 0.55 - h, w, Math.min(1, k * 2)); }
      else { const wob = z.p < 0.5 ? Math.sin(t * 50) * 3 * (1 - z.p * 2) : 0; stand(g, im, z.x + wob, z.y + z.r * 0.55, w, Math.min(1, (1 - z.p) * 5) * 0.92); }
    },
  },

  beam: {
    bx_dash(g, z, t, H) {                // 衝刺預警：整條危險車道，箭頭往衝刺方向流動
      const c = RGB[z.aux & 7] || RGB[0], k = Math.min(1, z.p * 1.6), L = z.len, hw = z.w / 2;
      g.save(); g.translate(z.x, z.y); g.rotate(z.a);
      g.fillStyle = `rgba(${c},${0.1 + 0.15 * k})`; g.fillRect(0, -hw, L, hw * 2);
      g.fillStyle = `rgba(${c},${0.25 + 0.2 * k})`; g.fillRect(0, -hw, L * k, hw * 2);
      add(g); g.strokeStyle = `rgba(${c},.9)`; g.lineWidth = 3; g.strokeRect(0, -hw, L, hw * 2);
      g.lineWidth = 6; g.lineJoin = 'round';
      for (let x = ((t * 420) % 70) - 70; x < L; x += 70) { if (x < 0) continue; g.globalAlpha = 0.35 + 0.5 * k; g.beginPath(); g.moveTo(x, -hw * 0.6); g.lineTo(x + 26, 0); g.lineTo(x, hw * 0.6); g.stroke(); }
      g.restore(); g.globalAlpha = 1;
    },
    bx_laser(g, z, t, H) {               // 審判光束：預警是閃爍細線與變寬的光帶，發動時是一道粗大的光柱
      const c = RGB[z.aux & 7] || RGB[3], im = H.FXS.bfx_laser, ca = Math.cos(z.a), sa = Math.sin(z.a);
      g.save(); g.translate(z.x, z.y); g.rotate(z.a);
      if (!z.on) {
        const k = z.dp;
        g.fillStyle = `rgba(${c},${0.08 + 0.2 * k})`; g.fillRect(0, -z.w / 2 * k, z.len, z.w * k);
        add(g); g.fillStyle = `rgba(255,255,255,${(0.3 + 0.6 * k) * (0.6 + 0.4 * Math.sin(t * 40))})`; g.fillRect(0, -1.5, z.len, 3);
        g.strokeStyle = `rgba(${c},.7)`; g.lineWidth = 2; g.setLineDash([16, 10]); g.lineDashOffset = -t * 120; g.strokeRect(0, -z.w / 2, z.len, z.w); g.setLineDash([]);
      } else {
        const f = Math.min(1, (1 - z.p) * 6), fl = 0.85 + 0.15 * Math.sin(t * 60), hh = z.w * 2.4 * fl;
        add(g); g.globalAlpha = f;
        if (im) g.drawImage(im, -20, -hh / 2, z.len + 40, hh);
        g.fillStyle = `rgba(${c},.55)`; g.fillRect(0, -z.w * 0.55, z.len, z.w * 1.1);
        g.fillStyle = 'rgba(255,255,255,.95)'; g.fillRect(0, -z.w * 0.18, z.len, z.w * 0.36);
        g.beginPath(); g.arc(0, 0, z.w * 0.9 * fl, 0, H.TAU); g.fill();
      }
      g.restore(); g.globalAlpha = 1; norm(g);
      if (z.on && z.p < 0.95) { H.fx.light(z.x + ca * z.len * 0.5, z.y + sa * z.len * 0.5, z.len * 0.5, 0.06); if (Math.random() < 0.7) { const d = Math.random() * z.len; H.fx.spark(z.x + ca * d, z.y + sa * d, 2, Math.random() < 0.5 ? (COL[z.aux & 7] || '#ff2d86') : '#ffffff', 220, 0.35, 3); } }
    },
    bx_snipe(g, z, t, H) {               // 狙擊：紅色瞄準線越來越亮，開火是一道又細又亮的光
      g.save(); g.translate(z.x, z.y); g.rotate(z.a); add(g);
      if (!z.on) { const k = z.dp, blink = k > 0.7 ? (Math.sin(t * 50) > 0 ? 1 : 0.3) : 1; g.fillStyle = `rgba(255,40,60,${(0.25 + 0.6 * k) * blink})`; g.fillRect(0, -1 - k, z.len, 2 + 2 * k); g.fillStyle = `rgba(255,40,60,${0.06 + 0.1 * k})`; g.fillRect(0, -z.w / 2, z.len, z.w); }
      else { const f = Math.min(1, (1 - z.p) * 5), im = H.FXS.bfx_laser; g.globalAlpha = f; if (im) g.drawImage(im, 0, -z.w * 1.2, z.len, z.w * 2.4); g.fillStyle = '#fff'; g.fillRect(0, -z.w * 0.2, z.len, z.w * 0.4); }
      g.restore(); g.globalAlpha = 1; norm(g);
    },
  },
};
