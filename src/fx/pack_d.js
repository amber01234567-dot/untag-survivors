// 分支技能專屬特效 — 第 D 組。只改這個檔就好，種類會自動登錄（見 src/fx/index.js）。
// 繪製函式的 H = { FXS, disc, tinted, TAU, fx }；z / p 是快照裡的區域 / 子彈（z.p 為 0→1 的進度、z.r 半徑、z.a 角度、z.len 長度、z.aux 自訂整數）。
// 小順子＝櫻粉肉球貓爪、老瑾＝金條鈔票、農夫哥哥＝赤黑龍炎、鍋妹＝鑄鐵鍋＋橘焰、夜梟＝青羽提燈
const fade = (z, a, b) => Math.max(0, Math.min(1, z.p * a, (1 - z.p) * b));
const ease = (k) => { k = Math.max(0, Math.min(1, k)); return 1 - (1 - k) * (1 - k); };
// 置中畫一張直立的圖（寬 w，高照比例）
function img(g, im, x, y, w, rot, alpha, add) {
  if (!im || alpha <= 0) return;
  const h = w * im.height / im.width;
  g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.globalAlpha = Math.min(1, alpha); if (add) g.globalCompositeOperation = 'lighter';
  g.drawImage(im, -w / 2, -h / 2, w, h); g.restore();
}
// 沿著飛行方向畫子彈；朝左飛時上下翻轉，圖才不會倒過來
function aimed(g, im, a, w, ax) {
  const h = w * im.height / im.width; g.rotate(a); if (Math.cos(a) < 0) g.scale(1, -1); g.drawImage(im, -w * (ax || 0.5), -h / 2, w, h);
}

export default {
  proj: ['lk_goldbar', 'nf_fireball', 'gm_tossfire', 'yx_lantern'],
  zone: ['xs_pawsign', 'xs_claw', 'xs_chorus', 'xs_purr', 'xs_cage', 'xs_roar',
    'lk_cage', 'lk_goldmark', 'lk_goldhit', 'lk_tankdrop', 'lk_tankaura',
    'nf_cast', 'nf_scorch', 'nf_roar', 'nf_might',
    'gm_clangwave', 'gm_dash', 'gm_escort', 'gm_parry', 'gm_smash', 'gm_wokflip', 'gm_flamering',
    'yx_bond', 'yx_bondmark', 'yx_barrier', 'yx_lampring'],
  sprites: ['xs_claw', 'xs_pawsign', 'xs_notes', 'xs_purr', 'xs_cage', 'xs_roar',
    'lk_cage', 'lk_cashswirl', 'lk_cashboom', 'lk_goldbar', 'lk_goldhit', 'lk_tankaura', 'lk_tankdrop',
    'nf_fireball', 'nf_castsigil', 'nf_scorchline', 'nf_flame', 'nf_roarhead', 'nf_roarring', 'nf_buffmark',
    'gm_clangwave', 'gm_escortlid', 'gm_dashtrail', 'gm_parry', 'gm_smash', 'gm_tossfire', 'gm_wokflip', 'gm_flamering',
    'yx_bondheart', 'yx_bondring', 'yx_barrier', 'yx_dome', 'yx_lantern', 'yx_lampring'],
  pspr: {},
  projDraw: {
    lk_goldbar(g, p, t, H) {          // 金條從天而降（圖本身是直立的，速度線在上方）
      const im = H.FXS.lk_goldbar; if (!im) return;
      g.rotate(p.a - Math.PI / 2); const w = 58, h = w * im.height / im.width; g.drawImage(im, -w / 2, -h * 0.86, w, h);
    },
    nf_fireball(g, p, t, H) {         // 赤黑龍頭火球
      const im = H.FXS.nf_fireball; if (!im) return;
      const fl = 1 + Math.sin(t * 30 + p.id) * 0.06; aimed(g, im, p.a, 92 * fl, 0.72);
      if (Math.random() < 0.25) H.fx.spark(p.x, p.y, 1, '#ff4a3a', 40, 0.35, 2.5);
    },
    gm_tossfire(g, p, t, H) {         // 翻鍋甩出去的火焰＋配料
      const im = H.FXS.gm_tossfire; if (!im) return;
      aimed(g, im, p.a, 96, 0.6);
    },
    yx_lantern(g, p, t, H) {          // 追蹤的小提燈
      const im = H.FXS.yx_lantern; if (!im) return;
      g.translate(0, Math.sin(t * 9 + p.id) * 2); aimed(g, im, p.a, 52, 0.7);
    },
  },
  ground: {
    // ── 小順子 ──
    xs_pawsign(g, z, t, H) {          // 群貓撲擊：腳下亮起肉球印
      const im = H.FXS.xs_pawsign; if (!im) return;
      H.disc(g, im, z.x, z.y, z.r * (0.55 + 0.45 * ease(z.p * 4)), -0.4 + z.p * 0.8, fade(z, 10, 3.5));
    },
    xs_chorus(g, z, t, H) {           // 呼嚕大合唱：身邊繞圈的音符與愛心
      const im = H.FXS.xs_notes; if (!im) return;
      const f = fade(z, 12, 10), s = 1 + Math.sin(t * 8) * 0.04;
      H.disc(g, im, z.x, z.y, z.r * s, t * 0.9, f * 0.9);
    },
    xs_purr(g, z, t, H) {             // 每隻貓呼嚕一次，擴散一圈粉色聲波
      const im = H.FXS.xs_purr; if (!im) return;
      H.disc(g, im, z.x, z.y, z.r * (0.25 + 0.7 * ease(z.p * 1.6)), z.id, Math.min(1, (1 - z.p) * 1.6) * 0.42);
    },
    xs_roar(g, z, t, H) {             // 幼獅吼叫：鬃毛狀的震波
      const im = H.FXS.xs_roar; if (!im) return;
      H.disc(g, im, z.x, z.y, z.r * (0.3 + 0.8 * ease(z.p * 2)), z.id, Math.min(1, (1 - z.p) * 2));
    },
    // ── 老瑾 ──
    lk_cage(g, z, t, H) {             // 鈔票牢籠：鈔票漩渦往中間捲，外圈一圈金條籠
      const F = H.FXS, f = fade(z, 10, 30), grow = ease(z.p * 6);
      if (F.lk_cashswirl) H.disc(g, F.lk_cashswirl, z.x, z.y, z.r * (0.5 + 0.5 * grow), t * 2.2, f * 0.7);
      if (F.lk_cage) H.disc(g, F.lk_cage, z.x, z.y, z.r * (1.25 - 0.25 * grow) * (z.p > 0.85 ? 1 - (z.p - 0.85) * 1.5 : 1), -t * 0.25, f);
      if (F.lk_cashboom && z.p > 0.9) { const k = (z.p - 0.9) / 0.1; img(g, F.lk_cashboom, z.x, z.y - 30, z.r * 2.2 * (0.3 + 0.9 * ease(k * 1.5)), z.id, Math.min(1, (1 - k) * 3)); }
    },
    lk_goldmark(g, z, t, H) {         // 金條落點：收縮的金色瞄準圈
      const f = fade(z, 8, 40), k = ease(z.p), rr = z.r * (1.3 - 0.5 * k);
      g.globalAlpha = f; g.fillStyle = 'rgba(255,205,60,.14)'; g.beginPath(); g.ellipse(z.x, z.y, rr, rr * 0.86, 0, 0, H.TAU); g.fill();
      g.strokeStyle = '#ffd34a'; g.lineWidth = 3; g.setLineDash([10, 8]); g.lineDashOffset = -t * 40; g.beginPath(); g.ellipse(z.x, z.y, rr, rr * 0.86, 0, 0, H.TAU); g.stroke(); g.setLineDash([]);
      g.strokeStyle = '#3a2a0a'; g.lineWidth = 2; g.beginPath(); g.moveTo(z.x - 10, z.y); g.lineTo(z.x + 10, z.y); g.moveTo(z.x, z.y - 9); g.lineTo(z.x, z.y + 9); g.stroke();
    },
    lk_goldhit(g, z, t, H) {          // 金條砸地：裂地＋金幣四濺
      const im = H.FXS.lk_goldhit; if (!im) return;
      H.disc(g, im, z.x, z.y, z.r * (0.5 + 0.75 * ease(z.p * 3)), z.aux * 1.3 + z.id, Math.min(1, (1 - z.p) * 1.8));
      if (z.p < 0.1 && Math.random() < 0.4) H.fx.spark(z.x, z.y - 10, 2, '#ffd84a', 180, 0.5, 3);
    },
    lk_tankaura(g, z, t, H) {         // 小坦克：腳下的金錢徽章（嘲諷範圍）
      const im = H.FXS.lk_tankaura; if (!im) return;
      const f = fade(z, 12, 12);
      H.disc(g, im, z.x, z.y, z.r * (0.5 + 0.5 * ease(z.p * 10)), t * 0.3, f * 0.4);
      H.disc(g, im, z.x, z.y + 4, 46, -t * 0.8, f * 0.85);
    },
    // ── 農夫哥哥 ──
    nf_cast(g, z, t, H) {             // 龍炎彈幕：腳下的龍鱗法印
      const im = H.FXS.nf_castsigil; if (!im) return;
      H.disc(g, im, z.x, z.y, z.r * (1.35 - 0.35 * ease(z.p * 5)), t * 1.1, fade(z, 10, 6) * (0.8 + 0.2 * Math.sin(t * 12)));
    },
    nf_scorch(g, z, t, H) {           // 焦土：整條燒黑的地面＋赤黑火舌
      const F = H.FXS, f = fade(z, 12, 4), grow = ease(z.p * 14), L = z.len * grow;
      if (F.nf_scorchline) { g.save(); g.translate(z.x, z.y); g.rotate(z.a); g.globalAlpha = f * 0.95; g.drawImage(F.nf_scorchline, 0, -z.w * 0.62, Math.max(1, L), z.w * 1.24); g.restore(); }
      const fl = F.nf_flame; if (!fl) return;
      const ca = Math.cos(z.a), sa = Math.sin(z.a), n = Math.max(3, Math.round(z.len / 34));
      for (let i = 0; i < n; i++) {
        const d = z.len * (i + 0.5) / n; if (d > L) break;
        const side = ((i * 7919 + z.id) % 13) / 13 - 0.5, ox = -sa * side * z.w * 0.8, oy = ca * side * z.w * 0.8 * 0.86;
        const h = (38 + 26 * Math.abs(Math.sin(t * 6 + i * 1.7))) * (z.w / 150 + 0.5), w = h * fl.width / fl.height;
        g.globalAlpha = f * 0.9; g.drawImage(fl, z.x + ca * d + ox - w / 2, z.y + sa * d + oy - h + 6, w, h);
      }
    },
    nf_roar(g, z, t, H) {             // 龍王咆哮：地面的赤黑震波
      const im = H.FXS.nf_roarring; if (!im) return;
      H.disc(g, im, z.x, z.y, z.r * (0.25 + 0.9 * ease(z.p * 1.8)), z.id, Math.min(1, (1 - z.p) * 1.8));
    },
    // ── 鍋妹 ──
    gm_clangwave(g, z, t, H) {        // 敲鍋：一圈圈往外擴的金屬音波
      const im = H.FXS.gm_clangwave; if (!im) return;
      for (let i = 0; i < 2; i++) { const q = Math.min(1, z.p * 1.4 + i * 0.3); H.disc(g, im, z.x, z.y, z.r * (0.2 + 0.85 * ease(q)), i + z.id, (1 - q) * 0.55); }
    },
    gm_smash(g, z, t, H) {            // 回鍋：把挨的打砸回去的震波（挨越多越大）
      const im = H.FXS.gm_smash; if (!im) return;
      const big = 1 + Math.min(0.35, z.aux / 200);
      H.disc(g, im, z.x, z.y, z.r * big * (0.35 + 0.8 * ease(z.p * 3)), z.id, Math.min(1, (1 - z.p) * 1.7));
    },
    gm_flamering(g, z, t, H) {        // 大火爆炒收尾：一圈噴出去的烈焰
      const im = H.FXS.gm_flamering; if (!im) return;
      H.disc(g, im, z.x, z.y, z.r * (0.3 + 0.85 * ease(z.p * 2.2)), z.id + z.p, Math.min(1, (1 - z.p) * 1.8));
    },
    gm_parry(g, z, t, H) {            // 回鍋：舉鍋時腳下發熱
      const f = fade(z, 10, 8); g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(255,120,40,${0.1 + 0.18 * z.p})`; g.globalAlpha = f; g.beginPath(); g.ellipse(z.x, z.y, 56 + 10 * z.p, 48 + 8 * z.p, 0, 0, H.TAU); g.fill();
    },
    // ── 夜梟 ──
    yx_bond(g, z, t, H) {             // 共命：腳下的羽線之環
      const im = H.FXS.yx_bondring; if (!im) return;
      const f = z.aux ? fade(z, 8, 3) : fade(z, 8, 10);
      H.disc(g, im, z.x, z.y, z.r * (0.6 + 0.4 * ease(z.p * (z.aux ? 3 : 15))), t * 0.6, f * 0.85);
    },
    yx_bondmark(g, z, t, H) {         // 共命：被連結的隊友腳下也有一圈
      const im = H.FXS.yx_bondring; if (!im) return;
      H.disc(g, im, z.x, z.y, 42, -t * 0.8, fade(z, 15, 10) * 0.6);
    },
    yx_barrier(g, z, t, H) {          // 羽之結界：地上立起一圈羽毛
      const im = H.FXS.yx_barrier; if (!im) return;
      const f = fade(z, 10, 6);
      H.disc(g, im, z.x, z.y, z.r * (0.4 + 0.6 * ease(z.p * 7)), t * 0.15, f * 0.95);
    },
    yx_lampring(g, z, t, H) {         // 燈火齊放：每輪亮一圈燈環
      const im = H.FXS.yx_lampring; if (!im) return;
      H.disc(g, im, z.x, z.y, z.r * (0.6 + 1.0 * ease(z.p * 2)), z.id * 0.4, Math.min(1, (1 - z.p) * 2) * 0.9);
    },
  },
  beam: {
    nf_scorch() {},                   // 焦土整條都畫在地面層；這裡留空，避免走到預設的雷射光束
    gm_dash(g, z, t, H) {             // 鐵鍋護衛：衝刺殘影
      const im = H.FXS.gm_dashtrail; if (!im) return;
      const grow = Math.min(1, z.p / 0.45), f = Math.min(1, (1 - z.p) * 2.5), L = z.len * grow + 70;
      g.translate(z.x, z.y); g.rotate(z.a); g.globalAlpha = f; g.drawImage(im, -40, -z.w / 2, L, z.w);
    },
  },
  over: {
    xs_claw(g, z, t, H) {             // 群貓撲擊：每隻貓落點的爪痕
      const im = H.FXS.xs_claw; if (!im) return;
      img(g, im, z.x, z.y - 18, z.r * 1.9 * (0.45 + 0.6 * ease(z.p * 5)), (z.aux % 3 - 1) * 0.35, fade(z, 25, 2.4));
    },
    xs_cage(g, z, t, H) {             // 幼獅出籠：籠門彈開
      const im = H.FXS.xs_cage; if (!im) return;
      img(g, im, z.x, z.y - 34, 120 * (0.55 + 0.55 * ease(z.p * 4)), 0, fade(z, 30, 2.5));
    },
    lk_tankdrop(g, z, t, H) {         // 小坦克空投落地：金色塵土
      const im = H.FXS.lk_tankdrop; if (!im) return;
      const w = 190 * (0.5 + 0.6 * ease(z.p * 3)), h = w * im.height / im.width;
      g.globalAlpha = fade(z, 30, 2.5); g.drawImage(im, z.x - w / 2, z.y + 14 - h, w, h);
    },
    nf_roar(g, z, t, H) {             // 龍王咆哮：頭上浮現咆哮的黑龍頭
      const im = H.FXS.nf_roarhead; if (!im) return;
      const k = ease(z.p * 4), sh = z.p < 0.35 ? Math.sin(t * 70) * 3 : 0;
      img(g, im, z.x + sh, z.y - 70 - k * 30, 150 * (0.55 + 0.45 * k), 0, fade(z, 12, 3));
    },
    nf_might(g, z, t, H) {            // 龍威加持：隊友頭上的龍爪紋（先升起，再淡淡留著）
      const im = H.FXS.nf_buffmark; if (!im) return;
      const k = ease(z.p * 6), a = (z.p < 0.18 ? 1 : 0.5 + 0.15 * Math.sin(t * 6)) * fade(z, 30, 12);
      img(g, im, z.x, z.y - 92 - k * 14, 26 + 14 * (1 - k) + (z.p < 0.18 ? 10 : 0), 0, a);
    },
    gm_escort(g, z, t, H) {           // 鐵鍋護衛：隊友身前浮著一面護衛鍋蓋
      const im = H.FXS.gm_escortlid; if (!im) return;
      const k = ease(z.p * 12), s = 64 * (1.6 - 0.6 * k);
      img(g, im, z.x, z.y - 30 + Math.sin(t * 4) * 2, s, Math.sin(t * 3) * 0.06, fade(z, 25, 6) * (z.p < 0.15 ? 0.95 : 0.7));
    },
    gm_parry(g, z, t, H) {            // 回鍋：舉起鍋蓋，越撐越燙
      const im = H.FXS.gm_parry; if (!im) return;
      const f = fade(z, 12, 10), s = 96 * (1 + Math.sin(t * 22) * 0.03);
      img(g, im, z.x, z.y - 40, s, Math.sin(t * 5) * 0.05, f * 0.78);
      img(g, im, z.x, z.y - 40, s, 0, f * z.p * 0.45 * (0.7 + 0.3 * Math.sin(t * 14)), true);
      if (Math.random() < 0.18) { const a = Math.random() * H.TAU; H.fx.spark(z.x + Math.cos(a) * 36, z.y - 32 + Math.sin(a) * 36, 1, '#ffb060', 120, 0.3, 2.5); }
    },
    gm_wokflip(g, z, t, H) {          // 大火爆炒：頭上的炒鍋不停翻
      const im = H.FXS.gm_wokflip; if (!im) return;
      const b = Math.abs(Math.sin(t * 7)), f = fade(z, 12, 8);
      img(g, im, z.x, z.y - 96 - b * 10, 96, Math.sin(t * 7) * 0.22, f);
    },
    yx_bond(g, z, t, H) {             // 共命：施放時頭上亮起羽心（沒有隊友時是自己的護盾）
      const im = H.FXS.yx_bondheart; if (!im) return;
      if (z.aux) { const k = ease(z.p * 2.5); img(g, im, z.x, z.y - 34, 130 * (1.3 - 0.6 * k), 0, fade(z, 10, 3) * 0.7); return; }
      const k = Math.min(1, z.p * 6);
      img(g, im, z.x, z.y - 96 - ease(k) * 8, k < 1 ? 70 - 30 * ease(k) : 40 + Math.sin(t * 5) * 2, 0, fade(z, 20, 10) * (k < 1 ? 1 : 0.8));
    },
    yx_bondmark(g, z, t, H) {         // 共命：隊友頭上的小羽心
      const im = H.FXS.yx_bondheart; if (!im) return;
      img(g, im, z.x, z.y - 96 + Math.sin(t * 4) * 2, 34 + Math.sin(t * 5) * 2, 0, fade(z, 15, 10) * 0.85);
    },
    yx_barrier(g, z, t, H) {          // 羽之結界：半透明的羽毛穹頂
      const im = H.FXS.yx_dome; if (!im) return;
      const k = ease(z.p * 6), w = z.r * 2.05 * (0.6 + 0.4 * k), h = w * im.height / im.width;
      g.globalAlpha = fade(z, 10, 6) * 0.6; g.drawImage(im, z.x - w / 2, z.y + z.r * 0.5 - h, w, h);
    },
  },
};
