# Val Tracker

Valorant（特戰英豪）戰績查詢網站，繁體中文介面。
線上版：
## https://valorant-tw.vercel.app

## 功能

### 戰績查詢
輸入 Riot ID（`name#tag`）與伺服器區域，即可查詢：

- 帳號等級、玩家卡
- 目前 Rank、RR 進度、生涯最高 Rank
- 最近 10 場對戰：勝負、地圖、模式、K/D/A、爆頭率
- 特務使用率
- 每場對戰可展開看全部玩家的數據，並一鍵查詢其他玩家

資料來源為 [HenrikDev API](https://docs.henrikdev.xyz)，查詢由伺服器端 proxy 代為呼叫，

### 年度總結瀏覽
上傳從 Riot 官網下載的帳號資料 zip，自動整理 Valorant 年度回顧：

- 對局場數、配對勝率、遊玩時數、最忙的月份
- 儲值拿到的 VP 總量與花掉的特務幣（VP）
- 檢舉別人／被檢舉次數（Riot 資料無日期，為全期間累計）
- 最後產生一張分享卡，可下載 PNG

zip 只在瀏覽器端解析，不會上傳到任何伺服器。
*無法解析時會顯示"無法讀取或缺少資料"

## 專案結構

- `index.html` — 前端介面（戰績查詢＋年度總結，含內嵌 zip 解析）
- `api/lookup.js` — Vercel Serverless Function，伺服器端呼叫 HenrikDev API
- `translations.json` — Rank／特務／地圖／模式繁中對照表
- `package.json` — 專案設定

## 注意事項

- 所有訪客共用站長的 API 額度，後端已加防濫用保護：
  同一玩家查詢結果快取 5 分鐘、每個 IP 每 10 分鐘最多 20 次未快取查詢。
- 本站為玩家自製工具，與 Riot Games 無官方關係。
