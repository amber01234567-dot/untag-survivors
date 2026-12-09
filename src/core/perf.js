// 自動畫質：畫面跟不上（手機高解析度螢幕最常見）就把繪圖解析度往下調一階，換取順暢。
// 跑得動的裝置維持原本的清晰度；只往下調、不來回跳，避免畫面忽清忽糊。
const KEY = 'luhai_v3_res';
const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const STEPS = [2, 1.75, 1.5, 1.25, 1];
let saved = null; try { saved = +localStorage.getItem(KEY) || null; } catch (e) { /* 無痕模式 */ }
export const perf = window.__perf = {
  cap: STEPS.includes(saved) ? saved : 2, n: 0, sum: 0, slow: 0,
  floor: touch ? 1.25 : 1,
  dpr() { return Math.min(this.cap, window.devicePixelRatio || 1); },
  // 每格呼叫；回傳 true 代表解析度改了，畫布要重設大小
  tick(dt) {
    if (dt > 0.25 || document.hidden) return false;      // 切頁、載入卡頓不算
    this.n++; this.sum += dt;
    if (this.n < 120) return false;
    const avg = this.sum / this.n; this.n = 0; this.sum = 0;
    this.slow = avg > 1 / 48 ? this.slow + 1 : 0;      // 連續兩段（約 4 秒以上）平均低於 48 格才調
    if (this.slow < 2 || this.cap <= this.floor || (window.devicePixelRatio || 1) <= this.floor) return false;
    const i = STEPS.indexOf(this.cap); this.cap = STEPS[Math.min(STEPS.length - 1, i + 1)]; this.slow = 0;
    try { localStorage.setItem(KEY, String(this.cap)); } catch (e) { /* 存不了就算了 */ }
    return true;
  },
};
