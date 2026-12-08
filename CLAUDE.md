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

## 測試環境（v3）
- 測試網址：https://luhai-dev.bagholder-park.workers.dev/ （網頁由測試伺服器讀取 GitHub `v3-dev` 分支提供，推上去約一分鐘後生效）
- 部署伺服器：`cd server && CLOUDFLARE_API_TOKEN=proxy-injected CLOUDFLARE_ACCOUNT_ID=<帳戶 id> NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt npx wrangler deploy`
- 測試：`node server/test/api.mjs`（帳號與存檔）、`node server/test/lobby.mjs 50 60`（大廳負載）、`node server/test/world.mjs`（全服進度）、`node server/test/wboss.mjs 50 60`（世界王戰場，要在開放時段跑）、`node server/test/rank.mjs`（排行榜）、`node server/test/memorial.mjs`（紀念碑獻花）、`node server/test/donate.mjs`（補給捐前線）、`node server/test/friends.mjs`（好友）、`node server/test/guild.mjs`（公會）、`node server/test/chan.mjs`（大廳頻道分流，用 33 個機器人帳號）、`node server/test/google.mjs`（Google 登入綁定，用測試假憑證）；都要加 `NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt NODE_USE_ENV_PROXY=1`
- 使用者帳戶裡的 `bagholder-park` 是別的專案，不可更動。
- Cloudflare 靜態檔案上傳（Workers Assets / Pages）在這個環境會被代理蓋掉憑證而失敗，所以不使用。
- 免費額度以「玩家傳入的 WebSocket 訊息 1 則 = 1 次請求」保守估算（每天 10 萬次）。大廳走動訊息目標：每人每分鐘 8 則以下。
- v3 的本機存檔鍵是 `luhai_v3_save`、登入資訊是 `luhai_v3_auth`，不可讀寫現行版本的 `untag_survivors_save`。
- 全服進度在測試環境用 `WORLD_FAST`（wrangler.toml 的 [vars]）快轉：一週＝10 分鐘、進度條 12 點；世界王改成每 15 分鐘開一場（整點、:15、:30、:45 起各 12 分鐘）、王血 300 萬。正式環境是每天台灣時間 20:00、22:00 各 30 分鐘。排行榜的「週」在測試環境也是 10 分鐘，紀念碑獻花的「一天」是 2 分鐘；公會每週目標門檻在測試環境是 4／8／12 點、退出冷卻 1 分鐘。正式環境的 wrangler 設定不可帶這個變數。
- Google 登入：前端 `src/core/config.js` 的 `GOOGLE_CLIENT_ID`、伺服器 wrangler.toml 的 `GOOGLE_CLIENT_ID`（公開值，兩邊要一樣）。測試環境的 `AUTH_TEST="1"` 讓伺服器接受 `test:名字` 假憑證，正式環境的 wrangler 設定不可帶這個變數。只存 Google 帳號編號的雜湊，不存 Email。
