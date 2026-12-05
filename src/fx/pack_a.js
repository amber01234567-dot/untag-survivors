// 分支技能專屬特效 — 第 A 組。只改這個檔就好，種類會自動登錄（見 src/fx/index.js）。
// 繪製函式的 H = { FXS, disc, tinted, TAU, fx }；z / p 是快照裡的區域 / 子彈（z.p 為 0→1 的進度、z.r 半徑、z.a 角度、z.len 長度、z.aux 自訂整數）。
// 這組負責：夏（血紅＋墨黑＋白熱刃光）、狗企（毒綠＋暗紫煙）、庭哥（拳擊紅白漫畫衝擊）、少年（電光黃＋黑刺）、飛姐（霓虹洋紅準星）、嗯雞抖（紫外光稜鏡）。

const ease = (p) => 1 - (1 - p) * (1 - p);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
// 置中畫一張圖（直立，不壓扁）：w 是寬度，高度照比例
function pic(g, im, x, y, w, rot, alpha, flipY) {
  if (!im || alpha <= 0) return;
  const h = w * im.height / im.width;
  g.save(); g.translate(x, y); if (rot) g.rotate(rot); if (flipY) g.scale(1, -1); g.globalAlpha = Math.min(1, alpha); g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); g.globalAlpha = 1;
}
// 沿著 a 方向拉長的長條圖（從 x0 開始畫 L 長、h 高）；朝左時上下翻轉，避免圖倒過來
function strip(g, im, x, y, a, x0, L, h, alpha) {
  if (!im || alpha <= 0 || L <= 0) return;
  g.save(); g.translate(x, y); g.rotate(a); if (Math.cos(a) < 0) g.scale(1, -1); g.globalAlpha = Math.min(1, alpha); g.drawImage(im, x0, -h / 2, L, h); g.restore(); g.globalAlpha = 1;
}
const add = (g) => { g.globalCompositeOperation = 'lighter'; };
const norm = (g) => { g.globalCompositeOperation = 'source-over'; };

export default {
  proj: ['sn_magicball', 'ejd_bigshot'],
  zone: [
    'xia_hurricane', 'xia_windup', 'xia_crater', 'xia_chop', 'xia_roarwave', 'xia_roaraura',
    'gq_toxburst', 'gq_toxring', 'gq_puff', 'gq_blinkline', 'gq_stab', 'gq_manhole',
    'tg_blur', 'tg_barrage', 'tg_pow', 'tg_fistdrop', 'tg_quake',
    'sn_batarc', 'sn_rage', 'sn_rageburst',
    'fj_fanfire', 'fj_hit', 'fj_aim', 'fj_shot', 'fj_bombmark', 'fj_blast',
    'ejd_charge', 'ejd_nova', 'ejd_prism', 'ejd_lock',
  ],
  sprites: [
    'xia2_hurricane', 'xia2_axewheel', 'xia2_cleave', 'xia2_crater', 'xia2_roarwave', 'xia2_roaraura',
    'gq_toxburst', 'gq_toxring', 'gq_smoke', 'gq_stab', 'gq_manhole',
    'tg_fists', 'tg_pow', 'tg_quake', 'tg_bigfist', 'tg_blur',
    'sn_batarc', 'sn_magicball', 'sn_rage', 'sn_rageburst',
    'fj_fanfire', 'fj_scope', 'fj_tracer', 'fj_timebomb', 'fj_blast',
    'ejd_prismbeam', 'ejd_chargeorb', 'ejd_bigshot', 'ejd_nova', 'ejd_lockbeam', 'ejd_lockon',
  ],
  pspr: {},

  // ───────── 子彈 ─────────
  projDraw: {
    sn_magicball(g, p, t, H) {        // 魔球：纏著雷電的尖刺大鐵球，拖著電光彗尾
      const im = H.FXS.sn_magicball; if (!im) return;
      const w = 150 * (1 + Math.sin(t * 50 + p.id) * 0.04), h = w * im.height / im.width;
      g.rotate(p.a); if (Math.cos(p.a) < 0) g.scale(1, -1);
      g.drawImage(im, -w * 0.8, -h / 2, w, h);
      add(g); g.globalAlpha = 0.35 + 0.25 * Math.abs(Math.sin(t * 37)); g.drawImage(im, -w * 0.8, -h / 2, w, h);
      if (Math.random() < 0.5) H.fx.spark(p.x - Math.cos(p.a) * 30, p.y - Math.sin(p.a) * 30, 1, '#ffe14a', 140, 0.25, 2.5);
    },
    ejd_bigshot(g, p, t, H) {         // 滿載砲：巨大的紫外光能量彈
      const im = H.FXS.ejd_bigshot; if (!im) return;
      const w = 150 * (1 + Math.sin(t * 44) * 0.05), h = w * im.height / im.width;
      g.rotate(p.a); if (Math.cos(p.a) < 0) g.scale(1, -1);
      g.drawImage(im, -w * 0.78, -h / 2, w, h);
      add(g); g.globalAlpha = 0.4; g.drawImage(im, -w * 0.78, -h / 2, w, h);
      if (Math.random() < 0.5) H.fx.spark(p.x, p.y, 1, ['#c9a0ff', '#8affff', '#ffd0ff'][(Math.random() * 3) | 0], 120, 0.3, 2.5);
    },
  },

  // ───────── 地面層 ─────────
  ground: {
    // ── 夏 ──
    xia_hurricane(g, z, t, H) {        // 颶風斬：血紅刃風高速旋轉（外圈斬擊弧＋內圈反轉）＋四道斧影
      const { FXS, disc } = H, fade = Math.min(1, z.p * 14, (1 - z.p) * 8), R = z.r;
      if (FXS.xia2_hurricane) { disc(g, FXS.xia2_hurricane, z.x, z.y - 8, R * 1.12, t * 9, fade * 0.95); add(g); disc(g, FXS.xia2_hurricane, z.x, z.y - 8, R * 0.7, -t * 14 + 1.2, fade * 0.5); norm(g); }
      if (FXS.xia2_axewheel) disc(g, FXS.xia2_axewheel, z.x, z.y - 8, R * 0.82, t * 12, fade * 0.9);
      if (Math.random() < 0.5) { const a = Math.random() * H.TAU; H.fx.spark(z.x + Math.cos(a) * R, z.y + Math.sin(a) * R * 0.86, 1, Math.random() < 0.5 ? '#ff2a3a' : '#ffffff', 160, 0.35, 2.5); }
    },
    xia_windup(g, z, t, H) {           // 斷頭斬蓄力：前方浮出一道血紅預備斬線，越來越亮
      const k = z.p, im = H.FXS.xia2_crater, L = z.r * 2.4, cx = z.x + Math.cos(z.a) * 90, cy = z.y + Math.sin(z.a) * 90;
      g.save(); g.translate(cx, cy); g.rotate(z.a);
      g.strokeStyle = `rgba(255,40,60,${0.3 + 0.6 * k})`; g.lineWidth = 2 + 3 * k; g.setLineDash([22, 10]); g.lineDashOffset = -t * 90;
      g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(L / 2, 0); g.stroke(); g.setLineDash([]);
      if (im) { add(g); g.globalAlpha = 0.15 + 0.45 * k * k; const w = L * k, h = w * im.height / im.width; g.drawImage(im, -w / 2, -h / 2, w, h); }
      g.restore();
    },
    xia_crater(g, z, t, H) {           // 斷頭斬：沿斬擊方向裂開一道血紅地裂，裂縫爆出白光
      const im = H.FXS.xia2_crater; if (!im) return;
      const e = ease(Math.min(1, z.p / 0.1)), fade = Math.min(1, (1 - z.p) * 3), L = z.r * 2.6 * (0.4 + 0.6 * e), h = L * im.height / im.width * 2.4;
      g.save(); g.translate(z.x, z.y); g.rotate(z.a); g.globalAlpha = fade; g.drawImage(im, -L / 2, -h / 2, L, h);
      if (z.p < 0.3) { add(g); g.globalAlpha = (0.3 - z.p) * 3.3; g.drawImage(im, -L / 2, -h * 0.75, L, h * 1.5); }
      g.restore();
      if (z.p < 0.12 && Math.random() < 0.8) H.fx.spark(z.x, z.y, 3, Math.random() < 0.5 ? '#ff2a3a' : '#ffffff', 300, 0.4, 3, true, 320);
    },
    xia_roarwave(g, z, t, H) {         // 戰吼：鋸齒狀的吼聲衝擊波往外炸開
      const im = H.FXS.xia2_roarwave; if (!im) return;
      const e = ease(z.p), fade = Math.min(1, (1 - z.p) * 2);
      H.disc(g, im, z.x, z.y, z.r * (0.3 + 0.85 * e), z.id, fade);
      add(g); H.disc(g, im, z.x, z.y, z.r * (0.2 + 0.6 * e), z.id + 0.5, fade * 0.35); norm(g);
    },
    xia_roaraura(g, z, t, H) {         // 戰吼減傷期間：腳下的蠻牛印，火舌晃動
      const im = H.FXS.xia2_roaraura; if (!im) return;
      const fade = Math.min(1, z.p * 12, (1 - z.p) * 6), pulse = 1 + Math.sin(t * 7) * 0.05;
      H.disc(g, im, z.x, z.y, z.r * 1.5 * pulse * (z.p < 0.08 ? 1.6 - z.p / 0.08 * 0.6 : 1), Math.sin(t * 1.5) * 0.15, fade * 0.85);
    },
    // ── 狗企 ──
    gq_toxburst(g, z, t, H) {          // 毒爆：每隻中毒的敵人身上炸出一團毒液
      const im = H.FXS.gq_toxburst; if (!im) return;
      H.disc(g, im, z.x, z.y, z.r * (0.45 + 0.75 * ease(Math.min(1, z.p * 2))), z.id, Math.min(1, (1 - z.p) * 2.2));
    },
    gq_toxring(g, z, t, H) {           // 毒爆：以自己為中心擴散的毒氣環
      const im = H.FXS.gq_toxring; if (!im) return;
      const e = ease(z.p);
      H.disc(g, im, z.x, z.y, z.r * (0.25 + 0.9 * e), z.id + t * 1.2, Math.min(1, (1 - z.p) * 2.2) * 0.95);
      if (Math.random() < 0.4) { const a = Math.random() * H.TAU, d = z.r * e; H.fx.spark(z.x + Math.cos(a) * d, z.y + Math.sin(a) * d * 0.86, 1, '#9dff3c', 60, 0.5, 4); }
    },
    gq_manhole(g, z, t, H) {           // 鼠群突襲：腳下人孔蓋彈開，綠光與老鼠竄出
      const im = H.FXS.gq_manhole; if (!im) return;
      const s = Math.min(1, z.p / 0.1), bob = z.p < 0.2 ? Math.sin(z.p * 60) * 0.06 * (1 - z.p / 0.2) : 0;
      H.disc(g, im, z.x, z.y, z.r * (0.55 + 0.45 * s + bob), 0, Math.min(1, (1 - z.p) * 3));
      if (Math.random() < 0.25) H.fx.spark(z.x, z.y - 6, 1, '#9dff3c', 80, 0.5, 3.5, true, -60);
    },
    // ── 庭哥 ──
    tg_fistdrop(g, z, t, H) {          // 崩山蓄力：巨拳落下處的影子越來越大
      const k = z.p * z.p;
      g.fillStyle = `rgba(0,0,0,${0.15 + 0.3 * k})`; g.beginPath(); g.ellipse(z.x, z.y, 30 + 60 * k, (30 + 60 * k) * 0.5, 0, 0, H.TAU); g.fill();
      g.strokeStyle = `rgba(255,59,78,${0.4 + 0.5 * z.p})`; g.lineWidth = 3; g.setLineDash([10, 8]); g.lineDashOffset = t * 50;
      g.beginPath(); g.ellipse(z.x, z.y, z.r, z.r * 0.86, 0, 0, H.TAU); g.stroke(); g.setLineDash([]);
    },
    tg_quake(g, z, t, H) {             // 崩山：拳頭捶裂地面，紅白衝擊波往外推
      const im = H.FXS.tg_quake; if (!im) return;
      const e = ease(Math.min(1, z.p / 0.4)), fade = Math.min(1, (1 - z.p) * 2.5);
      H.disc(g, im, z.x, z.y, z.r * (0.45 + 0.7 * e), z.id, fade);
      if (z.p < 0.2) { add(g); g.fillStyle = `rgba(255,255,255,${(0.2 - z.p) * 2.5})`; g.beginPath(); g.ellipse(z.x, z.y, z.r * e, z.r * e * 0.86, 0, 0, H.TAU); g.fill(); norm(g); }
      if (z.p < 0.15 && Math.random() < 0.8) H.fx.spark(z.x, z.y, 3, '#9a9aa4', 320, 0.6, 5, false, 400);
    },
    // ── 少年 ──
    sn_rage(g, z, t, H) {              // 狂暴：腳下一圈雷電尖刺王冠，持續 5 秒
      const im = H.FXS.sn_rage; if (!im) return;
      const fade = Math.min(1, z.p * 14, (1 - z.p) * 10), fl = 1 + Math.sin(t * 31) * 0.04;
      H.disc(g, im, z.x, z.y, z.r * fl, t * 2.5, fade * 0.95);
      add(g); H.disc(g, im, z.x, z.y, z.r * 1.15, -t * 4, fade * (0.2 + 0.2 * Math.abs(Math.sin(t * 13)))); norm(g);
    },
    // ── 飛姐 ──
    fj_bombmark(g, z, t, H) {          // 定時炸彈：腳下的倒數圈（洋紅色，轉滿就爆）
      g.strokeStyle = 'rgba(255,61,172,.35)'; g.lineWidth = 3; g.beginPath(); g.ellipse(z.x, z.y, z.r + 6, (z.r + 6) * 0.86, 0, 0, H.TAU); g.stroke();
      g.strokeStyle = '#ff3dac'; g.lineWidth = 4; g.beginPath(); g.ellipse(z.x, z.y, z.r + 6, (z.r + 6) * 0.86, 0, -Math.PI / 2, -Math.PI / 2 + H.TAU * z.p); g.stroke();
    },
    // ── 嗯雞抖 ──
    ejd_charge(g, z, t, H) {           // 滿載砲蓄能：六角能量陣往中心收束
      const im = H.FXS.ejd_chargeorb; if (!im) return;
      add(g); H.disc(g, im, z.x, z.y, z.r * (1.7 - 0.9 * z.p), t * 4, Math.min(1, z.p * 5) * 0.9);
      H.disc(g, im, z.x, z.y, z.r * (1.0 - 0.5 * z.p), -t * 7, Math.min(1, z.p * 5) * 0.5); norm(g);
      if (Math.random() < 0.6) { const a = Math.random() * H.TAU; H.fx.spark(z.x + Math.cos(a) * z.r * 1.4, z.y - 16 + Math.sin(a) * z.r * 1.2, 1, '#c9a0ff', 30, 0.25, 2.5); }
    },
  },

  // ───────── 長條區域（畫在子彈層） ─────────
  beam: {
    gq_blinkline(g, z, t, H) {         // 瞬身暗殺：一道紫綠色的瞬移殘影
      const fade = 1 - z.p, w = z.w * (0.4 + 0.6 * fade);
      g.translate(z.x, z.y); g.rotate(z.a);
      const gr = g.createLinearGradient(0, 0, z.len, 0); gr.addColorStop(0, 'rgba(90,42,122,0)'); gr.addColorStop(0.6, `rgba(90,42,122,${0.6 * fade})`); gr.addColorStop(1, `rgba(157,255,60,${0.85 * fade})`);
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.lineTo(z.len, -w / 2); g.lineTo(z.len, w / 2); g.closePath(); g.fill();
      g.strokeStyle = `rgba(220,255,180,${fade})`; g.lineWidth = 2; for (const o of [-0.25, 0, 0.25]) { g.beginPath(); g.moveTo(z.len * 0.3, w * o * 0.6); g.lineTo(z.len, w * o); g.stroke(); }
    },
    tg_blur(g, z, t, H) {              // 連閃：紅白漫畫速度線殘影（第二段更大，尾端多一個衝擊爆點）
      const im = H.FXS.tg_blur; if (!im) return;
      const grow = Math.min(1, z.p / 0.35), fade = Math.min(1, (1 - z.p) * 2.5), L = z.len * grow + 60, h = z.w * (z.aux ? 1.3 : 1);
      strip(g, im, z.x, z.y, z.a, -40, L, h, fade);
      if (z.aux) { add(g); strip(g, im, z.x, z.y, z.a, -40, L, h * 0.7, fade * 0.5); norm(g); pic(g, H.FXS.tg_pow, z.x + Math.cos(z.a) * z.len, z.y + Math.sin(z.a) * z.len, 90 * (0.6 + 0.4 * grow), z.id, fade); }
    },
    fj_aim(g, z, t, H) {               // 穿甲狙擊瞄準：洋紅雷射瞄準線＋目標上收束的狙擊鏡
      const ca = Math.cos(z.a), sa = Math.sin(z.a), ex = z.x + ca * z.len, ey = z.y + sa * z.len;
      g.strokeStyle = `rgba(255,61,172,${0.5 + 0.4 * z.p})`; g.lineWidth = 1.5 + z.p * 2; g.setLineDash([12, 7]); g.lineDashOffset = -t * 120;
      g.beginPath(); g.moveTo(z.x, z.y); g.lineTo(ex, ey); g.stroke(); g.setLineDash([]);
      pic(g, H.FXS.fj_scope, ex, ey, 70 * (2 - Math.min(1, z.p * 1.6)), t * 2.5, Math.min(1, z.p * 4));
      if (z.p > 0.85) { add(g); g.fillStyle = `rgba(255,200,235,${(z.p - 0.85) * 5})`; g.beginPath(); g.arc(ex, ey, 18, 0, H.TAU); g.fill(); }
    },
    fj_shot(g, z, t, H) {              // 穿甲狙擊：貫穿整條線的洋紅彈道
      const im = H.FXS.fj_tracer; if (!im) return;
      const grow = Math.min(1, z.p / 0.12), fade = Math.min(1, (1 - z.p) * 1.8), h = z.w * 2.2 * (1 - 0.4 * z.p);
      strip(g, im, z.x, z.y, z.a, 0, z.len * grow, h, fade);
      add(g); strip(g, im, z.x, z.y, z.a, 0, z.len * grow, h * 0.6, fade * 0.6);
    },
    ejd_prism(g, z, t, H) {            // 稜鏡掃射：帶彩虹光譜邊的寬光束
      const im = H.FXS.ejd_prismbeam; if (!im) return;
      const fade = Math.min(1, z.p * 12, (1 - z.p) * 8), h = z.w * 2 * (1 + Math.sin(t * 40) * 0.05);
      add(g); strip(g, im, z.x, z.y, z.a, -20, z.len + 30, h, fade); strip(g, im, z.x, z.y, z.a, -20, z.len + 30, h * 0.5, fade * 0.5);
      if (Math.random() < 0.5) { const d = Math.random() * z.len; H.fx.spark(z.x + Math.cos(z.a) * d, z.y + Math.sin(z.a) * d, 1, ['#ff7bd5', '#7bfff2', '#fff27b', '#b98bff'][(Math.random() * 4) | 0], 70, 0.3, 2.5); }
    },
    ejd_lock(g, z, t, H) {             // 雷射鎖定：帶箭頭紋的追蹤光束＋鎖定目標上的六角準星
      const im = H.FXS.ejd_lockbeam; if (!im) return;
      const fade = Math.min(1, z.p * 20, (1 - z.p) * 10), h = Math.max(36, z.w * 1.9);
      add(g); strip(g, im, z.x, z.y, z.a, -10, z.len + 10, h, fade * 0.95); norm(g);
      if (z.aux > 0) pic(g, H.FXS.ejd_lockon, z.x + Math.cos(z.a) * z.aux, z.y + Math.sin(z.a) * z.aux, 64 * (1 + 0.08 * Math.sin(t * 12)), t * 1.8, fade);
    },
  },

  // ───────── 畫在角色之上 ─────────
  over: {
    // ── 夏 ──
    xia_chop(g, z, t, H) {             // 斷頭斬：一斧劈下的巨大楔形軌跡
      const im = H.FXS.xia2_cleave; if (!im) return;
      const k = ease(Math.min(1, z.p / 0.2)), fade = z.p < 0.25 ? 1 : (1 - z.p) / 0.75, w = z.r * 1.9 * (0.75 + 0.25 * k);
      const cx = z.x - Math.cos(z.a) * z.r * 0.15, cy = z.y - Math.sin(z.a) * z.r * 0.15 - 16;
      pic(g, im, cx, cy, w, z.a, fade * 0.95, Math.cos(z.a) < 0);
      if (z.p < 0.2) { add(g); pic(g, im, cx, cy, w, z.a, (0.2 - z.p) * 2.5, Math.cos(z.a) < 0); }
    },
    // ── 狗企 ──
    gq_puff(g, z, t, H) {              // 煙霧：瞬身前留下的一團煙（aux 1 = 老鼠竄出的小煙）
      const im = H.FXS.gq_smoke; if (!im) return;
      const e = ease(Math.min(1, z.p * 2.5)), w = z.r * 2 * (0.6 + 0.6 * e);
      pic(g, im, z.x, z.y - z.r * 0.55 - z.p * 14, w, 0, Math.min(1, (1 - z.p) * 2));
    },
    gq_stab(g, z, t, H) {              // 瞬身暗殺：目標身上的必殺十字斬
      const im = H.FXS.gq_stab; if (!im) return;
      const k = Math.min(1, z.p / 0.15), fade = Math.min(1, (1 - z.p) * 2.2), w = z.r * 2 * (1.35 - 0.35 * k);
      pic(g, im, z.x, z.y - z.r * 0.4, w, z.a, fade);
      if (z.p < 0.25) { add(g); pic(g, im, z.x, z.y - z.r * 0.4, w * 1.1, z.a, (0.25 - z.p) * 4); }
    },
    // ── 庭哥 ──
    tg_barrage(g, z, t, H) {           // 百裂拳：前方不斷閃爍的拳影
      const im = H.FXS.tg_fists; if (!im) return;
      const fade = Math.min(1, z.p * 10, (1 - z.p) * 8), j = Math.sin(t * 47), L = z.r * 1.7 * (0.9 + 0.12 * j), h = L * im.height / im.width;
      const ox = Math.cos(z.a) * 18, oy = Math.sin(z.a) * 18 - 16, side = Math.sin(t * 31) * 6;
      strip(g, im, z.x + ox - Math.sin(z.a) * side, z.y + oy + Math.cos(z.a) * side, z.a, 0, L, h, fade);
      add(g); strip(g, im, z.x + ox, z.y + oy, z.a, L * 0.1, L, h * 0.8, fade * 0.25 * (1 + j));
    },
    tg_pow(g, z, t, H) {               // 百裂拳：每一拳的漫畫衝擊爆點
      const k = ease(Math.min(1, z.p * 3));
      pic(g, H.FXS.tg_pow, z.x, z.y, z.r * 2 * (0.5 + 0.6 * k), z.id * 1.7, Math.min(1, (1 - z.p) * 2.5));
    },
    tg_fistdrop(g, z, t, H) {          // 崩山蓄力：巨大拳頭從天上砸下來
      const im = H.FXS.tg_bigfist; if (!im) return;
      const k = z.p * z.p, w = 130 + 40 * k, hh = w * im.height / im.width, y = z.y - 30 - (1 - k) * 380;
      g.globalAlpha = Math.min(1, z.p * 6); g.drawImage(im, z.x - w / 2, y - hh, w, hh);
      if (z.p > 0.5) { add(g); g.globalAlpha = (z.p - 0.5) * 0.8; g.drawImage(im, z.x - w / 2, y - hh, w, hh); }
    },
    // ── 少年 ──
    sn_batarc(g, z, t, H) {            // 左右開弓：帶雷電的全壘打揮棒弧（aux 1 = 反手鏡像、2/3 = 迴旋整圈）
      const im = H.FXS.sn_batarc; if (!im) return;
      const spin = z.aux >= 2, mir = z.aux % 2 === 1, k = ease(Math.min(1, z.p / 0.45)), fade = Math.min(1, (1 - z.p) * 2.6);
      const rot = spin ? z.a + (mir ? -1 : 1) * k * H.TAU : z.a + (mir ? 1 : -1) * (1.1 - 1.3 * k), R = z.r * 1.15;
      g.translate(z.x, z.y - 14); g.scale(1, 0.86); g.rotate(rot); if (mir) g.scale(1, -1);
      g.globalAlpha = fade; g.drawImage(im, -R, -R, R * 2, R * 2);
      add(g); g.globalAlpha = fade * 0.3; g.drawImage(im, -R, -R, R * 2, R * 2);
    },
    sn_rage(g, z, t, H) {              // 狂暴：身上不斷竄出的電光
      if (Math.random() < 0.35 && z.p < 0.95) H.fx.spark(z.x + (Math.random() - 0.5) * 40, z.y - 20 - Math.random() * 30, 1, Math.random() < 0.7 ? '#ffe14a' : '#b07bff', 110, 0.28, 2.5);
    },
    sn_rageburst(g, z, t, H) {         // 狂暴爆發瞬間
      const im = H.FXS.sn_rageburst; if (!im) return;
      add(g); H.disc(g, im, z.x, z.y - 20, z.r * (0.35 + 0.9 * ease(z.p)), z.id, Math.min(1, (1 - z.p) * 1.8));
    },
    // ── 飛姐 ──
    fj_fanfire(g, z, t, H) {           // 連環快拔：身邊一圈槍口火光（第二輪錯開角度）
      const im = H.FXS.fj_fanfire; if (!im) return;
      const e = ease(Math.min(1, z.p * 2.5));
      H.disc(g, im, z.x, z.y - 16, z.r * (0.7 + 0.5 * e), z.aux ? 0.52 : 0, Math.min(1, (1 - z.p) * 2.2));
      add(g); H.disc(g, im, z.x, z.y - 16, z.r * 0.8, z.aux ? 0.52 : 0, Math.max(0, 0.6 - z.p * 2));
    },
    fj_hit(g, z, t, H) {               // 連環快拔：目標身上的小爆點
      const im = H.FXS.fj_blast; if (!im) return;
      add(g); pic(g, im, z.x, z.y, z.r * 2 * (0.5 + 0.7 * ease(z.p)), z.id, Math.min(1, (1 - z.p) * 2.4));
    },
    fj_bombmark(g, z, t, H) {          // 定時炸彈：頭上一顆滴答作響的炸彈，越接近爆炸閃得越快
      const im = H.FXS.fj_timebomb; if (!im) return;
      const blink = Math.sin(t * (10 + z.p * 40)) > 0, s = 36 * (1 + (blink ? 0.08 : 0) + z.p * 0.25), y = z.y - z.r * 1.5 - 14 + Math.sin(t * 6 + z.id) * 2;
      pic(g, im, z.x, y, s, Math.sin(t * 12 + z.id) * 0.12 * z.p, Math.min(1, z.p * 8));
      if (blink) { add(g); pic(g, im, z.x, y, s, 0, 0.35 * z.p); }
    },
    fj_blast(g, z, t, H) {             // 定時炸彈：洋紅卡通爆炸
      const im = H.FXS.fj_blast; if (!im) return;
      const e = ease(Math.min(1, z.p * 1.6));
      H.disc(g, im, z.x, z.y - 10, z.r * (0.4 + 0.75 * e), z.id, Math.min(1, (1 - z.p) * 2.2));
    },
    // ── 嗯雞抖 ──
    ejd_nova(g, z, t, H) {             // 滿載砲收尾：六角晶格＋彩虹光譜的大爆炸
      const im = H.FXS.ejd_nova; if (!im) return;
      const e = ease(Math.min(1, z.p * 1.4)), fade = Math.min(1, (1 - z.p) * 1.8);
      H.disc(g, im, z.x, z.y, z.r * (0.35 + 0.8 * e), z.id, fade * 0.9);
      add(g); H.disc(g, im, z.x, z.y, z.r * (0.25 + 0.6 * e), -z.id, fade * 0.5);
    },
  },
};
