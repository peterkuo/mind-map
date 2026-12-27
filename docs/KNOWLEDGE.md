# mind-map 專案知識庫

> 最後壓縮日期：2026-12-26
> 本檔為 `mind-map` 專案專屬知識（隨專案 Git 保存，換任何 AI 皆可無痛接手）。完整規則見 `../webapp-kit/docs/KNOWLEDGE.md`。

## ⚠️ 待裁決衝突／待確認是否過時

（目前無）

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

### 專案願景與「為什麼要做」
- 以 100% 純前端、免登入、零廣告、無限張數與無浮水印匯出，提供對標 XMind / MindMeister / Ayoa 的 80/20 極速心智圖核心（Top 100 #026）。

### 🏛️ 不可動憲法原則
- 鍵盤極速優先（`Tab` 子節點、`Enter` 同層、`Space` 收合、`Del` 刪除、`Ctrl+Z` 復原）。
- 無限張本地保存、匯出 SVG/PNG/Markdown/JSON 永不加浮水印或鎖 Pro。
- 零後端、零外部執行期 CDN、離線單檔完整可用。

### 🗣️ 真人關鍵原話摘錄
- `2026-12-26`：「免費版限 3 張圖、匯出帶浮水印或鎖 Pro → 鍵盤 Tab/Enter 極速展開節點、自動排版與匯出 SVG/PNG/Markdown」
- `2026-12-26`：「直接依專業判斷完成實作、自動化測試驗收、本機 Git 首次提交、填妥多語目錄名稱與交接文件（標註待 GH 發布）、登記 Local 清單並釋放鎖」

## 💡 第二層：給人看的技術真相與決策依據（消滅 AI 黑盒）

- `2026-12-26`｜PNG 匯出畫布上限｜iOS Safari 對超大 `<canvas>` 會靜默輸出空白；因此在 `app.js` 依總像素上限 `16,000,000` (16MP) 自動降低匯出倍率（一般圖預設 2x Retina，超大圖降為 1x～1.9x）。｜未來若需超大幅海報印刷級輸出，優先導引使用無損 SVG。
- `2026-12-26`｜歷史版本隔離正則｜`tools/history.mjs` 會對 `offline.html` 掃描裸寫 `localStorage` 與 `href=`/`src=`/`fetch(`；故儲存層一律只使用 `localStorage.getItem/setItem/removeItem`，下載連結與圖片以 `setAttribute` 動態設定，確保未來發版封存不會被阻擋。
- `2026-12-26`｜Beta 雙語範圍｜`v001 · Beta` 工作區 UI 含完整 `en` + `zh-TW`；其餘 16 語系共用說明與目錄名稱齊備，工作區介面文字暫回退英文，轉正式版前再補齊 16 語系以節省開發期翻譯成本。

## ⭐ 第三層：核心決策與踩坑解法

### 關鍵決策
- `2026-12-26`｜三種確定性自動排版｜實作 Balanced（雙向權重平衡）、Right Tree、Org Chart，搭配離屏 DOM 精準量測文字寬高，解決中英文混排與換行重疊問題。
- `2026-12-26`｜開箱範例自動跟語系切換｜未編輯前的內建範例（`isSample: true`）在切換語言時會自動換成對應語系範例；一旦使用者編輯過就設為 `false`，絕不覆蓋使用者內容。
- `2026-12-26`｜手機版互動｜`390×844` 配備底部拇指操作列與全幅「大綱模式」切換，克服手機在小畫布反覆雙擊打字的痛點。

### 踩坑與解法
- `2026-12-26`｜`isMindMapEditing()` 與手動更新重載｜`site.js` 的更新按鈕是在 `helpDialog` 開啟時觸發，若把 `helpDialog.open` 列為忙碌狀態會阻擋更新後重載；改為僅檢查 `editingId || mapsDialog.open || exportDialog.open`。

### 🚫 故意不做／已否決方案
- 不做雲端同步、註冊登入、浮水印或張數限制。
- 不做重度 40MB+ AI 模型或需 COOP/COEP 的 WASM。

## 📥 第四層：近期討論收件區（待壓縮）

- `2026-12-27`：Wave 1 金絲雀 P0 修繕升版 `v002 · Beta`（並封存 `history/v001.html`）：`fitToView` 窄螢幕初始聚焦中心節點維持 `85%` 可讀縮放（告別 `23%` 螞蟻字）、`window.confirm()` 改為 `#mapsDialog` 原地兩段確認（R143/R144）、`#helpDialog` 移至 DOM 第一個 `<dialog>`（R111）、`#language` 移入 `#helpDialog`（R127）、補 `#shareToolBtn`（R053）與 `#moreApps` 離線/封存精確白名單（R110）、補 `[hidden] !important`（R105）與 `#toast` 頂置/隱藏防護（R137/R154）、手機按鈕全數 ≥ 44×44px、`parseImportedJson` 包入 `try/catch`。
