# 每月 LINE 通知（Supabase）

本功能獨立於網站與商品 API：Supabase Cron → Edge Function → 私有 PostgreSQL outbox → LINE Messaging API。部署後不依賴個人電腦、Vercel 或個人 LINE 登入；訊息由 LINE 官方帳號發送。金額、訊息模板、群組名稱及 ID 是各環境的私有設定，不放進 Git、前端或公開 API。

## 排程及狀態

- 台灣時間每月最後一天 10:00 到期。Cron 每四小時（02、06、10、14、18、22 點）檢查；未到期或已通知時不呼叫 LINE。
- 月份以 YYYY-MM 為唯一鍵，跨月保留待通知月份。首次發送後固定該期目的地、文字及 UUID retry key；同一筆紀錄由資料庫租約排除併發。在送出前透過 LINE group summary 比對事先確認的群組 ID 與完整名稱。
- LINE 回傳 200，或 409 且附原請求已接受的 ID 時，紀錄為 accepted，不再重送。這代表 LINE 平台接受請求，**不等於群友已讀或聊天室畫面驗證**。測試上線時必須另外在 LINE 聊天室驗收。
- 確定未接受的請求及未完成的群組驗證在下個四小時時段重試。網路中斷、5xx、未知 409 或 worker 中斷屬於可能已送出：在 LINE 24 小時去重有效期內沿用同一 retry key；保守在 23 小時後進入 review，停止盲目推送，等待人工核對（未視為成功）。僅在所有嘗試均明確未接受時才可更新過期 retry key。
- 後台權限與商品資料完全獨立；私有 schema 不向 anon/authenticated 開放。Edge Function 透過專用伺服器金鑰呼叫受限 RPC。Cron 本身使用 Vault 內的獨立高熵秘密認證，不使用公開 publishable key。

## 設定與切換（首次部署）

1. 在 LINE Official Account Manager 建立專用官方帳號並啟用 Messaging API，取得 Channel Secret 與 Channel Access Token。LINE Developers Console 開啟 Allow bot to join group chats；關閉不需要的自動回覆／歡迎訊息。每個群組同時只允許一個官方帳號，先確認群組可加入。
2. 使用 **隔離或測試 Supabase 專案** 套用新增 migration（`202612310001_line_monthly_notification.sql`）；不要在正式專案重跑既有 migration。新設定預設 disabled，尚不會發送任何訊息。
3. 在 Supabase Edge Function Secrets 設定以下項目（透過 Dashboard 或安全的本機 secrets 指令，不要將值傳到 Git、前端或 PR）：

   | Key | 用途 |
   | --- | --- |
   | LINE_CHANNEL_SECRET | LINE webhook HMAC 驗證 |
   | LINE_CHANNEL_ACCESS_TOKEN | LINE API 伺服器授權 |
   | LINE_CRON_SECRET | 至少 32 字元獨立隨機密碼，須與 Vault 中的 cron secret 相同 |
   | LINE_EXPECTED_GROUP_NAME | 目標群組完整名稱 |
   | LINE_GROUP_ID | 透過簽名 webhook 取得並人工核對的確切 ID |
   | LINE_MONTHLY_MESSAGE_TEMPLATE | 核准的完整訊息，其中 `{month}` 為月份（不補零） |
   | LINE_DISCOVERY_ENABLED | 加入群組期間設 true；完成後移除或設 false |

4. 部署兩個新 Edge Functions（使用已連結且確認正確的 Supabase 專案）：

   ```sh
   supabase functions deploy line-group-discovery --no-verify-jwt
   supabase functions deploy line-monthly-notify --no-verify-jwt
   ```

   Cron worker 驗證專用秘密；webhook 驗證 LINE 簽章。不可刪除這兩項檢查。Supabase 內建的 SUPABASE_URL 及 SUPABASE_SERVICE_ROLE_KEY 由 Edge runtime 提供，不能放入網站的 Vercel 環境變數。

5. 在 LINE Developers Console 將 Webhook URL 設定為該 Supabase 專案的 `/functions/v1/line-group-discovery` URL，按 Verify 並開啟 Use webhook。先邀請官方帳號進入指定群組；經簽章驗證的 join 事件才會檢查群組名稱，最多保存符合名稱的候選 ID。此功能不保存聊天文字或成員 ID，也不會回覆聊天室。若官方帳號已在群組內，須在受控設定時重新加入，或由既有可信任的 webhook 取得 ID。

   ```sql
   select group_id, group_name, verified_at
   from wuwish_notify.group_candidates
   order by verified_at desc;
   ```

   確認唯一、正確的群組 ID 後設定 `LINE_GROUP_ID`，將 discovery 關閉並關閉不需要的 webhook。不同群組可能同名，不能只按名稱自動選擇。

6. 在 Supabase Vault 建立兩個秘密（透過 Dashboard，而非把真實秘密寫入 migration）：
   - `wuwish_line_cron_url`：本專案 Edge Function 的完整 `line-monthly-notify` URL。
   - `wuwish_line_cron_secret`：與 `LINE_CRON_SECRET` 完全相同的專用秘密。

   由可信任的資料庫管理員執行 `supabase/operations/install-line-monthly-cron.sql`。它檢查 UTC Cron 時區及必要 Vault 設定，並建立固定名稱的 Cron job。資料庫開關未啟用時不發 HTTP request。

7. **實際驗收與交接**：先在測試專案與明確同意的測試群組驗收一次測試訊息、失敗重試、同月份不重複。正式群組的費用訊息不是測試資料；不要擅自發送。核對上一期是否已由其他方式通知，停用舊的 ChatGPT 排程後才啟用新排程。設定最早尚未通知的月份首日（下列值須依實際狀態替換）；已通知月份不可被新系統補發。

   ```sql
   update wuwish_notify.settings
   set first_period = date 'YYYY-MM-01', enabled = true
   where singleton;
   ```

   切換過程先暫停兩邊，確認以哪個月份開始、沒有在途執行，再單獨啟用新系統。正式部署後可在 Supabase Dashboard 監控 Cron、Edge Function logs 及下面的 outbox。

## 監控、人工核對與回滾

```sql
select period, state, attempts, next_attempt_at, last_error, accepted_at
from wuwish_notify.outbox
order by period desc;
```

- pending／sending：尚未確認；保留原月份及重試紀錄。
- accepted：LINE API 已接受。
- review：不確定是否已送出且安全 retry key 期限已過，需人工到群組核對。若已出現正確訊息，以管理員執行下列方式標為 external_confirmed（請替換日期）：

  ```sql
  update wuwish_notify.outbox set state = 'external_confirmed',
    lease_token = null, lease_until = null, updated_at = now()
  where period = date 'YYYY-MM-01' and state = 'review';
  ```

  只有人工確認確實沒有送達並批准重發後，才可重設該筆 retry key、清除 ambiguity 並排為 pending；保留原群組和文字。先記錄人工查核結果；不能確認就不重發。
- 已明確接受的紀錄不得手動重新送出。Cron SQL 的成功只代表 HTTP 呼叫已入列，不能當作 LINE 已接受；檢查 Edge Function 與 outbox。
- 要緊急停止，執行下面更新；已在途的請求仍可能完成，上線或回滾前務必確認狀態：

  ```sql
  update wuwish_notify.settings set enabled = false where singleton;
  select cron.unschedule('wuwish-line-monthly');
  ```

  保留 outbox 用於去重與稽核，不需修改或刪除前台商品資料。啟用舊排程前先核對新系統所有通知狀態。

## 驗收指令

```sh
node --test tests/line-notification.test.cjs tests/line-notification-db.test.cjs
```

測試使用 mock LINE 與 PGlite，沒有外部訊息發送。正式環境還需真實 Edge Function、Vault、Cron、LINE webhook、群組加入、API 接受與聊天室顯示的端到端驗收。

官方文件：[LINE group chats](https://developers.line.biz/en/docs/messaging-api/group-chats/)、[retry key](https://developers.line.biz/en/docs/messaging-api/retrying-api-request/)、[webhook signature](https://developers.line.biz/en/docs/messaging-api/verify-webhook-signature/)、[Supabase scheduling](https://supabase.com/docs/guides/functions/schedule-functions)。
