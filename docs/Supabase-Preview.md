# WuWish 預覽站

此分支沿用 Vercel 的 [wuwish-kttm](https://vercel.com/alnwangchis-projects/wuwish-kttm) 與既有 GitHub 整合。推送到 `preview/supabase-storefront` 會更新[分支預覽網址](https://wuwish-kttm-git-preview-supabase-st-938902-alnwangchis-projects.vercel.app)。預覽網址的存取權依 Vercel 專案設定而定。請保留 main、原 AWS 網域及舊 Vercel 專案，直到正式切換獲准。

## 技術棧升級預覽

[`upgrade/stack-v1` 的獨立預覽](https://wuwish-kttm-git-upgrade-stack-v1-alnwangchis-projects.vercel.app) 沿用 Supabase 的唯讀資料來源。原預覽保留作為對照。兩個分支各自比對 Vercel 回傳的 Git 版本，避免驗收到其他分支或舊版本。

本次使用 Next.js 16、React 19、Ant Design 6、Tailwind CSS 4、TypeScript 6 與 ESLint 10。以 `.nvmrc` 與 `package-lock.json` 為準。Tailwind 主題、自訂工具與容器寬度定義在 `src/app/globals.css`。[SEO 架構改善](./SEO_TODO.md) 另案處理。

## 開發與驗收

技術棧升級分支使用 Node.js 24 和 npm，原預覽分支使用 Node.js 22。以下指令適用於升級分支。請在獨立目錄驗證，避免覆蓋既有未提交的遷移工具。ESLint 10 安裝時，import、jsx-a11y、react 三個 ESLint 外掛可能顯示 peer 相依版本警告。保留 npm 預設安裝行為及完整的 Next.js 檢查規則。

```sh
nvm install
npm ci
npm run lint
npm run typecheck
node --test tests/*.test.cjs
npm run build
npm run test:preview
```

- 單元測試模擬資料庫與圖片上傳，檢查寫入授權、欄位、排序和分頁。
- 預覽驗收會暫時啟動本機 3200 埠，透過建置後的 Next.js 呼叫 Supabase。它只讀取資料。4,485 筆出租與 7 筆輪播是搬遷驗收基準，正式允許編輯後要同步更新基準。
- 電腦已安裝 Google Chrome 時可執行 `CHECK_BROWSER=true npm run test:preview`，檢查 390、640、768、1024、1440 像素版面與桌機、手機搜尋。後台表單只在本機建置上使用模擬資料，攔截 API 寫入，不建立管理員或變更資料庫。
- GitHub Actions 與 Vercel 分別啟動，線上驗收會等預覽站回傳的 X-WuWish-Revision 與本次 Git 提交一致才檢查。發布前應確認兩者都成功。預覽環境預設停用 GA、客服腳本、IndexNow 和索引，正式轉移網域前請保留 `WUWISH_LIVE=false`。

## 資料及權限

預覽分支只使用新 Supabase 專案。資料庫已經套用 004 和 005，不要對既有專案重跑。004 依賴已匯入的 products、categories、product_categories、banners 和 Storage，005 建立網站公開素材桶。原始備份和早期驗證工具保留在原工作區。

| 用途 | 來源 | 限制 |
| --- | --- | --- |
| 商品搜尋、詳情及推薦 | catalog_search | 僅出租且未下架的資料 |
| 首頁輪播 | catalog_banners | 依 sort_order 排序 |
| 商品圖和輪播圖 | wuwish-rent-import | 私有，透過 RLS 與批次簽名提供六小時網址 |
| 介面圖示、背景、社群圖片 | wuwish-site | 公開網站素材，共 36 個物件 |
| 商品編輯與輪播排序 | catalog_write | Supabase Auth 管理員，未開通 |

網站只使用 Supabase publishable key。不要把 service role 或測試端點密鑰加入網站。登入介面使用電子郵件與密碼，成功時使用 HttpOnly Cookie。未來需另行核准建立管理員，並在可信任的管理端將 app_metadata.wuwish_admin 設為布林值 true。一般登入、自訂 user_metadata 或舊版 Cookie 都沒有寫入權限。

圖片以新路徑上傳，商品下架保留原始物件。對應資料庫寫入失敗時可能留下未引用的新物件，清理前須比對關聯並保留匯入備份。每張圖片送往 API 的上限為 4 MiB。SVG、BMP 及超限的靜態圖片會嘗試在瀏覽器轉換，超限 GIF 不會自動壓縮。
