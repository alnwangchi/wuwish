# WuWish 正式網域切換準備

2026-12-28，台北時間。目標為 [upgrade/stack-v1](https://github.com/alnwangchi/wuwish/tree/upgrade/stack-v1) 的 [Vercel 預覽](https://wuwish-kttm-git-upgrade-stack-v1-alnwangchis-projects.vercel.app)，對照 [AWS 正式站](https://www.wuwish.com.tw)。前四項移到[效能代辦](./Performance_TODO.md)。本次保留舊站服務和後台，尚未進入停寫時段，沒有改動 DNS、正式網域或 Production 分支。

## 目前狀態

- 檢查時預覽版本為 `32bfc3fa53dce1db40af58364cd6e3951fecbe8d`，仍有 noindex。Vercel 專案 [wuwish-kttm](https://vercel.com/alnwangchis-projects/wuwish-kttm) 的 Production 追蹤 main，只綁定 wuwish.vercel.app。未見專案環境變數，本版預設 WUWISH_LIVE=false。直接改 DNS 可能把正式流量導到舊版。
- 每站 45 頁，出租商品 4,485 個不重複 ID。只有 [先前核准的五筆](./Acceptance-20261228.md) 從「卡通/動漫」歸入 cartoonsanimations，商品欄位與順序無其他差異。Firestore 與新站七張現役輪播的 ID、排序、替代文字及圖片內容相同。無需覆寫或重匯。切站前需在停寫期間再查一次。
- 新 Supabase 線上查詢結果為 4,485 筆有效商品、0 筆下架、5,752 筆分類關聯、7 筆輪播、4,492 筆匯入紀錄、4,492 個非空私有物件及 36 個網站素材。所有有效商品的 Storage 路徑及 SHA-256 與原匯入表相同。最近可見的實體備份為 2026-12-27 04:43:03（台北時間），早於輪播排序修正。若採用該備份，需先核對函式版本。資料庫備份不含 Storage 檔案。
- 本機邏輯備份含 4,485 張商品圖（1,939,194,310 bytes）、7 張輪播（3,794,045 bytes）、36 份網站素材（2,208,096 bytes）。按內容去重，保留不同商品 ID 和路徑。隔離環境已還原並讀回 4,528 份檔案，共 1,945,196,451 bytes。用當時的 SQL 重建 PGlite，核對全部商品欄位與順序、5,752 筆分類關聯、1,023 筆卡通動漫和七張輪播，再重新開啟資料庫副本核對。
- 這份備份涵蓋營運中的出租目錄、現役輪播與素材。它不包含 MongoDB 內部 _id、販售商品、歷史或未引用圖片、完整主機檔案、Supabase Auth 使用者、密碼或正式庫內部 UUID。PGlite 在本機模擬 Storage 及 Auth 介面，不等同 Supabase 原生 pg_dump 或跨專案還原。舊站 SSH 受限，未取得 mongodump。正式退役前須另確認完整主機、資料庫及異地備份。

## DNS 和現有服務

Route 53 匯出兩次相符，公開區有九組記錄。DNSSEC 目前未簽署。已另存 EC2 與磁碟設定、安全群組、ALB 監聽規則、目標群組和所見憑證資訊。以下只列用途，完整值保留在加密備份。

| 記錄 | 核對結果 | 切換注意 |
| --- | --- | --- |
| 根網域 A Alias | AWS ALB，EvaluateTargetHealth=false | Vercel 驗證後設定 301 至 www，保留路徑和查詢字串 |
| www A Alias | 同一 ALB，EvaluateTargetHealth=true | 僅使用 Vercel 當下對本專案提供的記錄值，改成 CNAME 時先處理同名 A 衝突 |
| api A Alias | 同一 ALB，EvaluateTargetHealth=true | 維持原服務，確認所有外部使用者與過渡方案 |
| TXT 及 3 組 CNAME | 驗證記錄 | 保留實際內容及憑證續期依賴 |
| NS、SOA | Route 53 的委派及權威區設定 | 若另遷 DNS，使用新服務商的 NS、SOA，先盤點 DS、註冊商和所有別名，不直接複製 AWS 專用 Alias |

ALB 的 80、443、9527 仍在使用。網站 3000 和圖片 9527 目標均健康。HTTPS 根網域回 301 至 www，HTTP HEAD 探測兩個名稱均回 200，切換時另驗證 HTTPS 強制轉址。舊圖使用 www.wuwish.com.tw:9527，移動 www 後即使 AWS 仍開機，也無法靠 DNS 讓同一主機名稱的不同埠各自指向兩個平台。切換前先處理外部舊網址，並為回復保留 AWS 入口。

## 備份與還原

本機專案根目錄的 `.cutover-private/` 存放加密副本，`.env.wuwish-recovery.local` 是獨立解密檔，權限 0600。均不加入 Git、Docker 或 Vercel。備份與解密檔仍在同一台電腦，請把備份副本與金鑰分開保管，切勿把金鑰放入專案環境變數或分享連結。

在有相同版本依賴的隔離目錄中放入上述目錄及金鑰，使用 Node 24 和專案鎖定的 PGlite。執行 `node scripts/cutover/restore.mjs` 會驗證加密內容、在暫存目錄重建媒體與記憶體資料庫，驗證後清除測試輸出。只在需要取回明文且位置安全時加上 `--keep`。此選項會保留兩個 bucket 的檔案、商品與輪播 JSON、PGlite 歸檔、主機設定和 DNS JSON。不要直接在遠端重跑建表或一次性匯入。

## 正式切換順序（尚未執行）

1. 決定切換時段及回復責任人。先確認異地備份能取回，保留現有 DNS 和 ALB。確認 www 的舊圖片網址使用情況。先以停寫或其他可驗證的方式避免跨站編輯，包含兩邊的商品及 Firebase 輪播，前台保持可讀。
2. 安全注入原 Firebase 網站讀取設定 `NEXT_PUBLIC_FIREBASE_API_KEY`、部署的完整 `WUWISH_EXPECTED_REVISION` 及下方 `WUWISH_BASELINE`。執行 `node scripts/cutover/preflight.mjs --full`。預設不加 --full 只複核商品欄位和輪播。完整模式逐張下載兩站商品圖，最後再核對欄位及輪播。此工具唯讀，不會補資料。任何未核准差異先記錄、更新備份，在停寫狀態下處理增量，確認後重新建立基線。舊站沒有可靠 updated_at，不可只比數量。
3. 確認 Vercel 正式候選為已驗收程式，檢查正式環境的 WUWISH_LIVE、登入與寫入權限、追蹤及索引設定。加入並驗證根網域和 www、憑證與 HTTPS 轉址。僅在正式啟用時解除正式環境 noindex，預覽仍應保留。SEO 架構另案處理。
4. 取得正式切換授權後才變更 DNS。核對不同網路下兩個域名的 HTTPS、深連結、首頁、商品、圖片、搜尋及後台。確認沒有分流寫入後只開新後台，舊站維持唯讀並觀察。AWS 退役另外決定。

本次商品欄位及輪播基線為 `2539bae8920b542652b7c4437c64dc240c40e48bb88205e67bf1cf2209b158be`，不含商品圖位元組。正式切換前應同時使用 --full。

## 回復條件

- 尚未開放新站寫入時，若有大量缺圖、登入失敗、錯版或 TLS 問題，保留停寫，撤回根網域及 www 的新記錄，還原原 Alias 和各自的 EvaluateTargetHealth，核對生效後再恢復原站寫入。已用本機副本模擬變更兩筆並還原，九組均與備份一致。未操作線上 DNS。
- 新站已接受寫入時，先停雙邊編輯，匯出新增、修改、下架商品及新圖片與輪播，完成反向同步或選擇原地修復。不可只復原 DNS 或 Vercel 版本。
