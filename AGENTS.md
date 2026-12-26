# mind-map 專案規則

此為獨立的 GitHub Pages Web App（**極速心智圖 Mind Map**，9 人陪審團公投榜 #026）。先讀全域指示指定的共用庫 `../webapp-kit/AGENTS.md` 及其共用章節；無法存取時，讀 [完整規則快照](docs/WEBAPP-RULES.md)。本專案具體例外優先。用繁體中文（台灣）溝通。

- 每次施工前從共用庫檢查規範更新（`node tools/check.mjs mind-map` / `node tools/audit.mjs changes mind-map`），依序讀本專案的 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`（第一、二層絕不擅改真人原話與憲法）、`docs/RIGHTS.md` 與 Git 工作區；預設嚴格隔離不讀其他專案。
- **新 App 首發 GH 單線解耦**：本專案首版完成本機驗收與乾淨 `git commit` 後，由常駐窗口「**GH 發布員**」單線建倉、推送、啟用 Pages 與投遞 `directory-queue`，開發對話禁止自行執行 `gh repo create`。
- **儲存隔離規則（配合 `tools/history.mjs`）**：所有會打包進 `offline.html` 的 JS 僅允許使用 `localStorage.getItem(`、`localStorage.setItem(`、`localStorage.removeItem(`，禁止出現裸寫 `localStorage`、`sessionStorage`、`indexedDB`、`fetch(` 或 `href=` / `src=` 字面片段，以免歷史封存檢查阻擋。
- **交付與驗收指令**：
  - `node tools/prepare-preview.mjs`：確認預覽版號並重建 `offline.html`。
  - `node --test tools/verify.mjs`：執行靜態、18 語系共用鍵、離線單檔、歷史封存、SW 與統計隔離測試。
  - `node tools/preview.mjs`：本機預覽伺服器（預設 `http://127.0.0.1:4173/`）。
  - 注意：`tools/icons.mjs` 首次繪製專屬心智圖圖示，後續切勿以示範圖示覆蓋。

## 本專案特有需求（Top 100 #026）

- 對標 XMind / MindMeister / Ayoa 的 80/20 純淨核心：無限張數本地心智圖、`Tab`/`Enter` 極速展開節點、`Space` 收合展開、三種自動排版（雙向平衡／向右樹狀／組織架構）、大綱同步檢視、快速搜尋、無浮水印 SVG / PNG / Markdown / JSON 匯出與匯入。
- 100% 純前端靜態網頁：零後端、零登入、零廣告、零外部執行期 CDN；iOS Safari PNG 匯出限制畫布 ≤ 16MP 防記憶體爆掉。
- `v001 · Beta` 期採 `en` + `zh-TW` 雙語工作區 UI（共用說明與目錄名稱已備齊 18 語系）；轉正式版（移除 `Beta` 標記）前須補齊其餘 16 語系 UI 並通過 5 角色黑盒假人驗貨（Persona QA）。
