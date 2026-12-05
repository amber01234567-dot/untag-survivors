// 正式版（v3）的環境設定。
// SERVER：遊戲伺服器位址。只有在測試網址或本機開發時才連測試伺服器；其他網址一律離線（不會誤連）。
const H = typeof location !== 'undefined' ? location.hostname : '';
const DEV_SERVER = 'https://luhai-dev.bagholder-park.workers.dev';
// 測試網頁與測試伺服器同一個網址；本機開發也連測試伺服器
export const SERVER = H === 'luhai-dev.bagholder-park.workers.dev' ? location.origin : (H === 'localhost' || H === '127.0.0.1') ? DEV_SERVER : '';
// 測試環境才出現的測試開關（正式站上這個值是 false，按鈕不會顯示，功能也不會執行）
export const IS_TEST = !!SERVER && SERVER === DEV_SERVER;
// v3 的本機存檔用新的名字，完全不碰現行版本（untag_survivors_save）的資料
export const SAVE_KEY = 'luhai_v3_save';
export const AUTH_KEY = 'luhai_v3_auth';
