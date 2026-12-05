# LUHAI 倖存戰線：開發注意事項

## 硬性規則（使用者明確要求）
- **Cloudflare 只能使用免費額度。** 絕對不可啟用付費方案（Workers Paid 等）、不可建立或呼叫任何會產生費用的資源或 API。一旦發現某個操作需要付費、或帳戶出現任何計費項目，立刻停止並告知使用者。
- 免費方案下 Durable Objects 只能用 SQLite 後端（`new_sqlite_classes`）。不使用 D1（權杖沒有該權限）、R2、Queues 等。
- 正式版在 `v3-dev` 分支開發，全部完成才上線。上線前不得動到 `main`、正式站、玩家現有存檔。
- 金鑰與權杖不可寫進程式或對話；Cloudflare 權杖由環境的網路代理注入（指令裡用 `proxy-injected` 佔位）。
- 回覆使用者一律使用繁體中文。重要設計先給使用者確認。

## 文件
- 正式版總綱：https://claude.ai/artifact/2cmAdvqVCz7ACQHYtyLyTu
- 伺服器程式放在 `server/`。
