# WuWish 預覽站

此分支沿用 Vercel 的 [wuwish-kttm](https://vercel.com/alnwangchis-projects/wuwish-kttm) 與既有 GitHub 整合。推送到 `preview/supabase-storefront` 會更新[分支預覽網址](https://wuwish-kttm-git-preview-supabase-st-938902-alnwangchis-projects.vercel.app)。預覽網址的存取權依 Vercel 專案設定而定。請保留 main、原 AWS 網域及舊 Vercel 專案，直到正式切換獲准。

## 技術棧升級預覽

[`upgrade/stack-v1` 的獨立預覽](https://wuwish-kttm-git-upgrade-stack-v1-alnwangchis-projects.vercel.app) 使用 Supabase，前台唯讀，登入且具網站管理員權限的後台可寫入。原預覽保留作為對照。兩個分支各自比對 Vercel 回傳的 Git 版本，避免驗收到其他分支或舊版本。

本次使用 Next.js 16、React 19、Ant Design 6、Tailwind CSS 4、TypeScript 6 與 ESLint 10。以 `.nvmrc` 與 `package-lock.json` 為準。Tailwind 主題、自訂工具與容器寬度定義在 `src/app/globals.css`。[SEO 架構改善](./SEO_TODO.md) 另案處理。

## 開發與驗收

技術棧升級分支使用 Node.js 24 和 npm，原預覽分支使用 Node.js 22。以下指令適用於升級分支。請在獨立目錄驗證，避免覆蓋既有未提交的遷移工具。ESLint 10 安裝時，import、jsx-a11y、react 三個 ESLint 外掛可能顯示 peer 相依版本警告。保留 npm 預設安裝行為及完整的 Next.js 檢查規則。

```sh
nvm install
npm ci
npm run verify
npm run test:e2e
npm run test:preview
```

- `npm run verify` 依序檢查測試與工作流程格式、ESLint、型別、自動化測試、正式模式建置和首頁資源。可用 `npm run check` 只執行建置前檢查。
- `npm run test:db` 在記憶體中的 PostgreSQL（PGlite）執行 002 空表結構和 004 函式與權限規則，再套用 202612280001 輪播排序修正。每個案例結束後回滾。JWT、Storage 物件表和測試資料由測試建立，不需要 Supabase 密鑰。這些測試不涵蓋真實登入和檔案傳輸。
- `npm run check:budget` 從建置後的首頁 HTML 取出不重複的 Next.js 外部腳本，逐檔 gzip 後加總。以第四階段的 239,236 bytes 為基準，暫定上限為 280 KiB，預載圖片至多一張。這項檢查不測量 LCP。
- `npm run test:e2e` 需要已建置的網站與 Google Chrome。前後台使用模擬 API 和圖片，攔截寫入，檢查瀏覽、搜尋、登入轉址、取消編輯、圖片預覽及輪播清單。兩種本機瀏覽器驗收請依序執行，避免同時占用 3200 埠。
- `npm run test:preview` 透過本機建置唯讀查詢 Supabase。驗收基準為 4,485 筆出租、其中 1,023 筆 `cartoonsanimations`、零筆舊代碼「卡通/動漫」及 7 筆輪播。正式允許編輯後要同步更新基準。加上 `CHECK_BROWSER=true` 可檢查 390、640、768、1024、1440 像素版面及桌機、手機搜尋。

### GitHub Actions

目標為 `main` 或 `upgrade/stack-v1` 的 PR 執行建置前檢查、建置、首頁資源檢查和隔離 Chrome 測試。推送升級分支時，另執行正式依賴稽核（high 以上會中止）、本機建置與線上預覽的唯讀驗收。Actions 摘要會列出各步驟結果，略過的項目不算通過。

Vercel 與 Actions 分別啟動。線上驗收會等待預覽站回傳的 `X-WuWish-Revision` 與本次提交一致。發布前應確認兩者都成功。預覽環境預設停用 GA、客服腳本、IndexNow 和索引，正式轉移網域前請保留 `WUWISH_LIVE=false`。

## 資料及權限

預覽分支只使用新 Supabase 專案。資料庫已經套用 004、005 及 202612280001（限定更新七筆經驗證的輪播，保留安全更新限制），不要對既有專案重跑。004 依賴已匯入的 products、categories、product_categories、banners 和 Storage，005 建立網站公開素材桶。原始備份和早期驗證工具保留在原工作區。

| 用途 | 來源 | 限制 |
| --- | --- | --- |
| 商品搜尋、詳情及推薦 | catalog_search | 僅出租且未下架的資料 |
| 首頁輪播 | catalog_banners | 依 sort_order 排序 |
| 商品圖和輪播圖 | wuwish-rent-import | 私有，透過 RLS 與批次簽名提供六小時網址 |
| 介面圖示、背景、社群圖片 | wuwish-site | 公開網站素材，共 36 個物件 |
| 商品編輯與輪播排序 | catalog_write | Supabase Auth 驗證與網站管理員權限 |

網站只使用 Supabase publishable key。不要把 service role 或測試端點密鑰加入網站。店家登入名稱預設沿用舊帳號，伺服器將它對應至專用的 Supabase Auth 身分。密碼由 Auth 驗證，舊密碼不會遷移。原先的電子郵件登入方式仍適用於已授權的帳號。管理員必須由可信任的管理端設定 `app_metadata.wuwish_admin` 為布林值 `true`。請保持公開註冊關閉。內部帳號不收信，忘記密碼時由專案管理員透過 Auth 重設。登入後以 HttpOnly Cookie 維持工作階段，登出會清除本機 Cookie。一般登入、自訂 user_metadata 或舊版 Cookie 都沒有寫入權限。

圖片以新路徑上傳，商品下架保留原始物件。對應資料庫寫入失敗時可能留下未引用的新物件，清理前須比對關聯並保留匯入備份。每張圖片送往 API 的上限為 4 MiB。SVG、BMP 及超限的靜態圖片會嘗試在瀏覽器轉換，超限 GIF 不會自動壓縮。


## 管理員帳號設定

登入後在「登出」旁開啟「帳號設定」。輸入目前密碼，可改登入名稱、密碼或兩者。只改帳號時，兩個新密碼欄留空。儲存後所有裝置須重新登入後台。店家帳號名稱區分大小寫，限 3～32 個英文字母、數字、點、底線或連字號。新密碼至少 12 個字元，最多 72 個 UTF-8 位元組。

登入名稱只適用於店家的網站後台。原 Supabase Auth 使用者 ID、內部電子郵件及管理員權限維持不變。其他已授權的電子郵件帳號只能改自己的密碼。忘記店家登入名稱時，專案管理員可在該使用者的 user_metadata 查看 wuwish_login。若從未設定，使用原登入名稱。

伺服器會重新驗證目前密碼及管理員身分，再用該使用者的權杖向 Auth 一次更新。wuwish_version 用來拒絕變更前的後台 Cookie，權限仍由 app_metadata 判斷。這個檢查只適用於網站後台 API。不要用正式帳密跑變更測試。
