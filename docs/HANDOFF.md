# mind-map 接手紀錄

## 🚦 當前發布狀態

- **狀態：已發布至 GitHub Pages，Wave 1 金絲雀 P0 修繕升版 `v002 · Beta` 已推送 `main` 並投遞 `directory-queue`**
- 版號：**`v002 · Beta`**（`version.js` 為 `const RELEASE = 'v002';`，頁首顯示 `v002 · Beta`；已封存 `v001` 至 `history/v001.html`）
- 本機路徑：`C:\projects\webApp\mind-map`（獨立 Git 儲存庫，分支 `main`）
- GitHub 儲存庫：`https://github.com/peterkuo/mind-map`（公開 Public，Pages 來源 `main` 根目錄）
- 正式網址：`https://peterkuo.github.io/mind-map/`
- GoatCounter 統計路徑：`/mind-map/`（固定標題 `mind-map`，已於 `site.js` 綁定 `https://taione.goatcounter.com/count`）

## 施工前查核與適用條件

- 查核日期：2026-12-26
- 依據規範：`C:\projects\webApp\AGENTS.md`、`webapp-kit/AGENTS.md`、`START.md`、`publishing.md`、`docs/TASTE.md`、`languages.md`、`legal.md`（已同步規則快照至 `docs/WEBAPP-RULES.md` 與 `.webapp-kit`）。
- 目標裝置：全裝置（桌面 `1280×800` 鍵盤極速優先，手機 `390×844` 配備底部拇指操作列、大綱模式與單指拖曳／雙指捏合縮放）。
- 地區分類：**(C) 可泛化通用工具**（不標記 `data-region`）。
- 分享動機二分（R053）：純個人創作與思考工具，主頁不放社群分享鍵，改以無浮水印 SVG / PNG / Markdown / JSON 匯出滿足輸出需求。
- 特殊例外／Beta 暫緩項：
  - `v001 · Beta` 工作區 UI 採 `en` + `zh-TW` 雙語（其餘 16 語系共用說明與安裝文字維持 18 語系完整，工作區字串暫回退英文）；`tools/directory-names.json` 已填妥完整 18 語系當地名稱。轉正移除 `Beta` 前需補齊其餘 16 語系工作區 UI 並完成 Persona QA。
  - 無 Siri 捷徑、無外部 CDN、無 40MB+ AI 模型、無 COOP/COEP 需求。

## 產品完成範圍（`v001 · Beta`）

- 溫潤米白無印紙張感點陣畫布、深松綠主題色、8 色低彩度分支貝茲曲線、專屬心智圖 PNG 圖示（`180 / 192 / 512`，3x 超取樣繪製）。
- 開箱即用雙語預設範例（「產品發布企劃」／`Product Launch Plan`），未編輯前切換語系自動同步範例語言；另有「空白心智圖」與「讀書筆記」範本。
- 極速鍵盤工作流：`Tab` 子節點、`Enter` 同層／確認、`Shift+Enter` 換行、`Space` 收合展開、`F2`/雙擊編輯、`↑↓←→` 空間鄰近導覽、`Alt+↑↓` 調整同層順序、`Del/⌫` 刪除、`Ctrl/⌘+Z/Y` 復原重做（60 步）、`Ctrl/⌘+0` Fit、`Ctrl/⌘+F` 搜尋自動展開高亮、`Ctrl/⌘+S` 下載離線單檔。
- 3 種確定性無重疊自動排版：雙向平衡圖（`balanced`）、向右樹狀圖（`right`）、組織架構圖（`org`）。
- 無限張數本機心智圖管理抽屜（新增、切換、複製、刪除、一鍵全部 JSON 備份與匯入容錯驗證）。
- 同步大綱模式（桌面側欄／手機全幅面板，雙向即時同步）。
- 零浮水印匯出：SVG 向量檔、PNG 高清圖（上限 16MP 防 iOS Safari 爆記憶體）、Markdown `.md`（含即時預覽與複製）、JSON 單張／全部備份。
- 完整 `webapp-kit` 標準元件：雙快取隔離 `sw.js`（瀏覽器自動查版／主畫面手動更新）、`offline.html` 固定版本單檔（含 `feedback` 低調連結白名單）、`history/index.json`（首版空陣列 `[]`）、GoatCounter 隱私隔離統計、`by TaiOne` 純文字署名、MIT License。

## 預覽編號與歷史版本

- 執行 `node tools/prepare-preview.mjs` 準備 `v001` 與 `offline.html`。
- `history/index.json` 為 `[]`（首版尚無舊版）。後續由 `GH 發布員` 推送時直接沿用 `v001`，不重複加號。

## 共用測試清單（Local）

- 已於 `webapp-kit` 執行 `node tools/catalog.mjs --add mind-map` 與 `--refresh` 登記 Local 清單，待 `GH 發布員` 建倉上線後自動同步 GitHub 公開 `webApps` 目錄。

## 驗證結果（2026-12-27 · `v002 · Beta` Wave 1 金絲雀 P0 修繕）

- 修繕項目：
  1. **手機開局可讀縮放**：`fitToView()` 於窄螢幕（`< 640px`）自動聚焦中心／選取節點並維持 **`85%`** 可讀縮放（告別 `23%` 螞蟻字），手動點縮放百分比按鈕仍可 `allowTiny` 全覽。
  2. **移除原生 `window.confirm()`（R143/R144）**：`#mapsDialog` 刪除地圖改為原地兩段確認（`確定刪除？`，3.5 秒自動復位），避開 `showModal()` 期間 `inert` 阻擋外部 Undo 條。
  3. **多 `<dialog>` 順序與頂列收斂（R111/R127）**：將 `#helpDialog` 移至 DOM 第一個 `<dialog>`，並將 `#language` 移入 `#helpDialog` 頂端。
  4. **補齊雙導流與底線（R053/R105/R110/R137/R154）**：補齊 `#helpDialog` 頂端 `#shareToolBtn`、`footer` `#moreApps`（連同 `offline.html` 與 `history/` 精確白名單保留）、全域 `[hidden] { display: none !important; }`、`#toast` 頂置與 `:not(:popover-open):not(.show) { display: none; }`、`mindmap-core.js` `JSON.parse` 包入 `try/catch`，手機工具列／縮放／管理鈕全數 ≥ 44×44px。
- 驗證結果：
  - `node --test tools/verify.mjs`：19/19 PASS（含 `history/v001.html` 封存驗證）
  - `node ../webapp-kit/tools/stability-lint.mjs mind-map --strict`：0 error(s), 0 warn(s) PASS
  - `node ../webapp-kit/tools/stability-smoke.mjs mind-map`：8/8 gates PASS
  - CDP 實測（手機 `390×844` + `file://offline.html`）：`zoom=85%`、`small=[]`、`firstDlg=helpDialog`、`langInHelp=true`、`hasMoreApps=true`、`hasShareTool=true`、`mobChildBtn` 節點 19→20、原地兩段刪除驗證通過、`ar` RTL 0 溢位、0 `console.error`/`pageerror`、0 原生彈窗。
- **待實機驗收（未測）**：iOS Safari 實機加入主畫面、雙指捏合手感、中文注音組字（IME `isComposing`）與 PNG 下載；Android Chrome 實機安裝；正式站線上 GoatCounter 請求入帳確認。

## 常用指令

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

## 已知限制與下一步

1. 由「**GH 發布員**」接手建立 `peterkuo/mind-map` 公開倉、推送 `main`、啟用 Pages、填寫英文 About / Website、線上驗收後投遞 `directory-queue` 同步 `webApps`。
2. 轉正移除 `Beta` 標記前：補齊剩餘 16 語系工作區 UI、完成 5 角色黑盒假人驗貨（Persona QA）、實測 iOS/Android 實機中文 IME 與 PNG 匯出。

## GitHub 發布紀錄（GH 發布員）
- **發布時間**：2026-12-26T13:05:12.385Z
- **GitHub 儲存庫**：https://github.com/peterkuo/mind-map（Public，分支 `main`）
- **Pages 來源**：`main` 根目錄（`/`）
- **正式網址**：https://peterkuo.github.io/mind-map/
- **發布版號**：v001
- **公關佇列**：已透過 `publish-app.mjs mind-map --sync --queue` 投遞至 `webApps` 待合批收錄。

## v004 回歸檢查

放大手機預設縮放下的節點收折熱區，實際拖動畫布逐一驗證可達性與收合操作。

## v005 回歸檢查

修復手機點選節點文字卻誤觸收折的問題。收折鍵置於節點之間的連線，保留原本縮放比例與透明熱區。驗證點選文字不會增減節點，按鍵仍可收合與還原。
收合重排保留按鍵位置，避免窄螢幕組織圖的展開鍵移出畫面。
