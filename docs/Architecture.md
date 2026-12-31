# WuWish 專案架構

以下說明 `upgrade/stack-v1` 的架構。第二、三階段以第一階段的 `da5a583` 為基準。第五階段的[自動化驗收流程](./Supabase-Preview.md#開發與驗收)涵蓋隔離測試及預覽站唯讀檢查。正式站與原預覽環境維持原狀。

## 修改功能時從哪裡開始

| 要改的內容 | 入口與職責 |
| --- | --- |
| 網址、路由參數、頁面組合 | `src/app` 的頁面與 layout。前台在 `(client)`，後台在 `(cms)`，首頁在根目錄 |
| 分類、搜尋與商品詳情 | `src/features/catalog` 的 CategoryGrid、ProductGrid、useCatalogPage、useProductDetail。查詢參數由 queries.ts 建立，商品連結由 productCard.ts 決定 |
| 後台商品管理 | `src/features/admin/products` 的 ProductList 負責操作與選取，useProductList 負責查詢和分頁。ProductUpload 和 EditModal 共用 ProductFormFields 與 productForm.ts |
| 後台輪播 | `src/features/admin/banners` 的 BannerManager 管理排序與預覽，SortableRow 處理拖曳 |
| 共用介面與行為 | `src/components` 放跨功能元件，`src/hooks` 放登入狀態和圖片預覽，單一功能使用的 hook 留在該功能目錄 |
| 共用資料 | `src/types` 定義商品和輪播資料，`src/constants` 放分類與靜態頁面內容 |
| 查詢與快取 | `src/components/StorefrontProvider.tsx` 建立 TanStack Query 用戶端，`src/queries/storefront.ts` 定義查詢鍵、時效與寫入後的更新範圍 |
| 瀏覽器請求 | `src/services` 封裝商品、輪播、登入與工作階段請求，`src/lib/prepareImage.ts` 處理圖片轉換。成功或失敗通知由使用端決定 |
| 伺服器存取 | `src/app/api` 的 Route Handlers 檢查請求並呼叫 `src/server/supabase.ts`。僅伺服器端可引用這個模組 |

## 資料流與維護規則

- 商品列表經過功能 hook、商品服務、`/api/images/search` 到 Supabase，再以共用的 ProductSearchResponse 回傳。前台每頁 25 筆，後台每頁 10 筆。切換查詢後忽略前一次請求的遲到回應。
- 從分類與相關商品進入詳情時沿用目前分類，搜尋則取商品第一個分類。新增分類時同步檢查名稱對照與商品連結。
- 商品編輯直接接收 ProductInfo。編號保留字串與前導零，分類最多四個。新增必須附圖，編輯未換圖時省略 image。取消後卸載表單並釋放預覽網址。
- 輪播先上傳變更的檔案，再一次送出七個位置的排序。預覽與拖曳只修改畫面中的草稿。
- 頁面可引用功能，功能可引用共用元件，反向引用由測試攔截。共用型別不從頁面匯出。服務、API 與伺服器模組不直接引用 React、Ant Design 或功能元件。
- 本階段保留既有 HTTP 介面、資料來源及渲染方式。[SEO 架構改善](./SEO_TODO.md) 獨立列管，不在本計畫實作。

## 第三階段的資料讀取策略

瀏覽器分頁各自使用記憶體快取，不寫入本機儲存或共用的伺服器快取。服務層將 AbortSignal 傳給 Axios 或 fetch。相同查詢可共用一個進行中的請求，最後一個使用者離開該查詢時取消尚未完成的讀取。

| 資料 | 重新查詢規則 |
| --- | --- |
| 前台分類、關鍵字、商品詳情 | 30 秒內重用相同條件的結果，查詢鍵包含完整篩選與頁碼或商品 ID |
| 首頁輪播 | 60 秒內重用，首次讀取失敗顯示預設圖 |
| 相關推薦 | 等詳情提供劇名才查詢，保留後端隨機排序，離開後不保留結果 |
| 後台商品 | 與前台分開，離開後不保留結果。重複送出相同搜尋時主動重查 |
| 後台輪播、登入與工作階段 | 直接讀取。排序與換圖草稿留在編輯元件，避免背景查詢覆蓋 |

時效是重新使用查詢時判斷資料是否過期的依據，不是定時輪詢。一般查詢閒置 5 分鐘後回收。切換視窗不觸發重查，初次讀取失敗可手動重試。成功寫入後，`refreshAfterWrite` 取消同類未完成的查詢，清除未使用的結果並重抓使用中的資料。商品與輪播互不清除，跨分頁不主動同步。

## 驗證

使用 `.nvmrc` 指定的 Node.js 版本，依 [預覽環境說明](./Supabase-Preview.md) 設定測試環境後執行。

```sh
npm ci
npm run lint
npm run typecheck
node --test tests/*.test.cjs
npm run build
CHECK_BROWSER=true npm run test:preview
```

`tests/architecture.test.cjs` 掃描原始碼的模組相依，包含型別匯入。`tests/products.test.cjs` 驗證查詢、商品連結、表單資料、快取共用、取消及寫入後的同步。`tests/storefront.test.cjs` 使用替身驗證 API。瀏覽器測試只在本機建置攔截後台 API 並注入測試資料，分支預覽只驗證公開讀取、版面及版本。

### 本機驗收紀錄

- 第二階段使用 Node 24 與鎖定檔獨立安裝。Lint、型別檢查、17 項測試、正式模式建置及公開資料讀取通過。Chrome 確認 390、640、768、1024、1440 像素版面，桌機與手機均可瀏覽、搜尋及轉至登入頁。
- Chrome 透過本機替身確認取消編輯、重新開啟、編號前導零、必填提示及七筆輪播。沙箱無法啟動獨立 Chrome，瀏覽器擴充功能也無法選擇檔案，故另以 jsdom 掛載實際 React 表單，使用記憶體中的 PNG 檢查預覽、替換、取消與物件網址回收。尚未在 Chrome 跑完原始選檔腳本。
- 第三階段的測試增至 20 項。Chrome 進入 Disney 分類、開啟商品再返回時，記錄到一次分類、一次詳情與一次附劇名的推薦查詢。手機版模擬一次 502 後手動重試可恢復 25 筆商品。
- 兩階段皆以本機正式模式建置驗證公開的 4,485 筆出租資料、零筆出售資料、搜尋、詳情與七張輪播圖。沒有對真實後台寫入或更新線上預覽。

## 第四階段的效能與寫入保護

### 首頁與商品

- 首頁以原生搜尋欄位和 Fetch 減少初始 JavaScript。保留中文輸入法選字、按 Enter、點搜尋按鈕及原有網址編碼。
- 只預載主標誌。首頁輪播載入當前及相鄰兩張，分類與商品清單關閉連結自動預取。Cubic 字型優先使用 WOFF2，保留舊格式備援。
- 在相同 Node 24、Next.js 16.5.3、鎖定檔和本機正式模式下，對首頁 HTML 中不重複的外部 script 檔逐一 gzip 後加總。第三階段的 17 個檔案共 339,040 bytes，第四階段的 12 個檔案共 239,236 bytes。這是建置產物比較，未量測使用者的 LCP 或網路延遲。

### 管理 API

- 後台寫入要求同源 Origin。非瀏覽器的受信任管理工具也要帶正確的 Origin。既有登入 Cookie 和 Supabase 管理員檢查仍適用。商品與輪播只允許通過驗證的資料寫入。
- JSON 預設限制 16 KiB，批次刪除限制 256 KiB。圖片維持每張 4 MiB，另保留 128 KiB 給表單。限制也套用於沒有 Content-Length 的請求。檔案須能由 Sharp 讀取，單幀最多 4,000 萬像素，動畫總計最多 8,000 萬像素。
- 網站限制外站嵌入、外部 base URI、物件嵌入、裝置權限及 MIME 嗅探。預覽環境保留禁止索引設定。
- 2026-12-26 已將五筆分類代碼為「卡通/動漫」的出租商品及關聯同步改為 `cartoonsanimations`。新站由 1,018 筆增為 1,023 筆，總數維持 4,485。原始快照不變，日後從舊站同步時須保留該對照。回歸測試中的固定總數以這次快照為準，正式新增或下架商品後需跟著調整驗收基準。
## 每月 LINE 通知

排程與狀態管理獨立於前台／後台 API，透過 Supabase Cron、Edge Functions 和私有 outbox 發送 LINE 官方帳號通知。完整設定、測試與切換方式見 [每月 LINE 通知](./Line-Monthly-Notification.md)。功能預設停用，須經真實群組驗收及舊排程交接後才啟用。
