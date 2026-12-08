// 第 15 項：大廳分流（頻道）。每個頻道是一個 Lobby 物件（1 號＝'main'，其他＝'ch2'、'ch3'…），最多 30 人。
// 頻道目錄放在 Hub：每個頻道有人進出時回報「目前在裡面的人」（整份覆蓋，順便修正漏掉的離線），
// Hub 用它決定新來的人進哪個頻道、好友在哪個頻道、全服消息要送給哪些頻道。
export const CH = { cap: 30, soft: 27, ttl: 3 * 3600e3, max: 99 };      // soft：自動分配只填到 27 人，留位置給來找朋友、跟隊長的人
export const chName = (n) => (n === 1 ? 'main' : 'ch' + n);

export class Chan {
  constructor(ctx) {
    this.ctx = ctx; const sql = ctx.storage.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS ch_who (id TEXT PRIMARY KEY, ch INTEGER NOT NULL, at INTEGER NOT NULL)');
    sql.exec('CREATE INDEX IF NOT EXISTS ch_who_ch ON ch_who(ch)');
    sql.exec('CREATE TABLE IF NOT EXISTS ch_seen (ch INTEGER PRIMARY KEY, at INTEGER NOT NULL)');
  }
  rows(q, ...a) { return this.ctx.storage.sql.exec(q, ...a).toArray(); }
  // 頻道回報：ids＝這個頻道現在所有人
  report(ch, ids, now, at) {
    ch = ch | 0; if (ch < 1 || ch > CH.max) return;
    const sql = this.ctx.storage.sql, last = this.rows('SELECT at FROM ch_seen WHERE ch = ?', ch)[0];
    if (at && last && last.at >= at) return;      // 很多人同時離開時回報會亂序到達：舊的回報不要蓋掉新的
    now = at || now;
    sql.exec('DELETE FROM ch_who WHERE ch = ?', ch);
    for (const id of (ids || []).slice(0, 60)) sql.exec('INSERT OR REPLACE INTO ch_who (id, ch, at) VALUES (?, ?, ?)', String(id).slice(0, 40), ch, now);
    sql.exec('INSERT OR REPLACE INTO ch_seen (ch, at) VALUES (?, ?)', ch, now);
  }
  live(now) { return new Set(this.rows('SELECT ch FROM ch_seen WHERE at > ?', now - CH.ttl).map((r) => r.ch)); }
  // 各頻道人數（只算最近有回報的頻道）
  counts(now) {
    const live = this.live(now), n = new Map();
    for (const r of this.rows('SELECT ch, COUNT(*) AS n FROM ch_who GROUP BY ch')) if (live.has(r.ch)) n.set(r.ch, r.n);
    return n;
  }
  list(now) { const n = this.counts(now); if (!n.has(1)) n.set(1, 0); return [...n.entries()].map(([ch, k]) => ({ ch, n: k })).sort((a, b) => a.ch - b.ch); }
  // 這些人在哪個頻道（好友頁用）
  where(ids, now) {
    const out = new Map(); if (!ids.length) return out;
    const live = this.live(now);
    for (let i = 0; i < ids.length; i += 50) { const part = ids.slice(i, i + 50); for (const r of this.rows(`SELECT id, ch FROM ch_who WHERE id IN (${part.map(() => '?').join(',')})`, ...part)) if (live.has(r.ch)) out.set(r.id, r.ch); }
    return out;
  }
  // 決定進哪個頻道：
  //   1. 指定頻道（手動切換、找好友、跟隊長）沒滿就進
  //   2. 有好友或公會成員的頻道（熟人最多的）
  //   3. 人數最多但還沒到 27 人的頻道（大廳才熱鬧）
  //   4. 都快滿了：開一個新頻道（最小的空號）
  pick(id, want, now) {
    const n = this.counts(now), cnt = (c) => (n.get(c) || 0) - (this.rows('SELECT 1 FROM ch_who WHERE id = ? AND ch = ?', id, c).length ? 1 : 0);
    want = want | 0;
    if (want >= 1 && want <= CH.max && cnt(want) < CH.cap) return { ch: want, why: 'want' };
    const mates = this.rows(`SELECT w.ch, COUNT(*) AS k FROM ch_who w WHERE w.id != ? AND (w.id IN (SELECT b FROM fr_link WHERE a = ?) OR w.id IN (SELECT m2.id FROM g_mem m1 JOIN g_mem m2 ON m1.gid = m2.gid WHERE m1.id = ?)) GROUP BY w.ch ORDER BY k DESC`, id, id, id)
      .filter((r) => n.has(r.ch) && cnt(r.ch) < CH.cap);
    if (mates.length) return { ch: mates[0].ch, why: 'mates', full: want ? 1 : 0 };
    const open = [...n.keys()].filter((c) => cnt(c) < CH.soft).sort((a, b) => cnt(b) - cnt(a) || a - b);
    if (open.length) return { ch: open[0], why: 'fill', full: want ? 1 : 0 };
    let c = 1; while (n.has(c) && cnt(c) >= CH.soft && c < CH.max) c++;
    return { ch: c, why: 'new', full: want ? 1 : 0 };
  }
}
