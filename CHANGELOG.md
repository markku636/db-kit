## v0.61.0

AI 訂閱帳號：

- **AI 設定新增「訂閱帳號」區塊**：Claude Code 與 OpenAI Codex 各一列，顯示目前綁定的帳號 email、方案（Claude Max / Pro、ChatGPT Plus / Pro…）、組織與登入方式；可直接按「安裝」「登入並綁定訂閱」「切換帳號」「登出」，登入在看得見的終端機視窗進行，切回 App 自動更新。
- **登出不必開終端機**：直接執行 `claude auth logout` / `codex logout`，登出前會提醒這台電腦上自己在終端機用的 CLI 也會一起登出。
- **Claude 登入改用 `claude auth login --claudeai`**：明確綁定 Claude 訂閱，而不是 Console 的 API 計費；舊版 CLI 仍退回原本的首次啟動登入。
- **登入狀態以 CLI 自己的回報為準**：先前只看憑證檔在不在，訂閱 token 過期後面板仍顯示「已登入」、實際每次呼叫都失敗；macOS 的 Claude 憑證在 Keychain，也不再誤判成未登入。環境變數（`ANTHROPIC_API_KEY`、`CODEX_API_KEY` 等）提供金鑰時會標示出來。

## v0.60.5

更新與發版：

- **更新對話框下載中可以取消了**（#12）：下載中按關閉（X）或「取消下載」會先確認，再停止背景下載、不安裝也不關掉 App；先前按了完全沒反應，只能關掉整個程式。
- **發版遇到 GitHub API 短暫故障不再缺檔**：先以重試建立 Release，tauri-action 失敗時自動補上傳已編好的安裝檔（v0.60.4 少了 Apple Silicon 的 dmg）。

安全性與資料保真：

- **唯讀連線不再能透過訊息瀏覽刪除訊息**：RabbitMQ「瀏覽訊息」的 `requeue=false` 等於永久取出並刪除，現在一起強制重新入列、勾選框停用，後端也再擋一層。
- **Kafka / Docker / Registry / Harbor 的寫入指令補上後端唯讀守門**：先前只有前端隱藏入口，IPC 直接呼叫仍可建主題、改設定、發訊息、刪映像或觸發掃描；現在後端一律拒絕。
- **Schema Registry 唯讀連線不再能註冊／改相容性／刪除版本**；連線右鍵「新增主題」在唯讀模式也不再出現。
- **告警清除只清目前連線**：先前按「清除」會把其他 Kafka 連線的告警歷史一起刪掉。

MongoDB：

- **巢狀欄位不再被存成字串**：從表格新增列或就地編輯時，`{…}` / `[…]` 會正確還原成 Document / Array（含 extended JSON 的 ObjectId），壞掉的 JSON 明確報錯，不再靜默毀掉 Schema。
- **表格分頁有穩定排序**：未指定排序時改用 `_id`，指定排序時補 `_id` 當 tiebreaker，翻頁不再重複或漏文件。
- **連線字串修正**：IPv6 host 補回方括號；明確的 `tls=false` / `directConnection=false` 不再被當成「沒寫」；`replicaSet` 與 `directConnection` 在 URI 層也保持互斥。
- **執行計畫更可靠**：sharded aggregate 的統計與 namespace 不再消失；含 `$out` 的管線自動改用 `queryPlanner`；慢 explain 延遲回來不會覆蓋新查詢結果，切換連線時也會清掉舊計畫。

Kafka / 容器映像：

- **Kafka 錯誤不再跨連線漏水**：live-tail 只顯示自己連線的錯誤並去掉 `{connId}: ` 前綴；即時接收中禁止變更分區／即時篩選，避免「改了但沒生效」。
- **Schema 註冊／刪除後強制重讀最新版本**（即使版本號仍是 0）。
- **Harbor 掃描狀態認得 Queued / Scanning**：不再把還在排隊的映像誤顯示成綠色「無弱點」；唯讀連線不再能觸發掃描。
- **映像 digest 解析完整支援 sha512 等非 sha256 演算法**：pull 指令與縮寫不再產生 `sha256:sha512:…` 這種無效參照。
- **Harbor / Docker 分頁與詳情不再被過期回應覆蓋**；刪除最後一頁後自動回到上一頁；`restarting` 容器不再提供無法執行的 Shell／暫停動作。

後端正確性：

- **RabbitMQ 的發佈／清空／刪除佇列也補上唯讀守門**；切換佇列時不再顯示上一條佇列的訊息。
- **Kafka「讀最新 N 筆」不再少給**：3 個分區要 10 筆時改為每片回溯 4 筆，不會拿到 9 筆還回報已到底。
- **無 key 的訊息不再被改成空字串 key**：原本會讓所有訊息擠到同一分區，現在維持 null 讓 partitioner 正常分散。
- **二進位訊息不再被 UTF-8 lossy 毀掉**：RabbitMQ 改顯示十六進位預覽；Kafka 的 hex 預覽超過 512 bytes 時正確標 `truncated`。
- **ACL 欄位含 NUL 位元組不再被當成空字串（萬用）而誤刪規則**，改為明確報錯。
- **IPv6 主機在 RabbitMQ / MongoDB URI 正確加上方括號**；CSV 批次發佈的欄位索引超出範圍時明確報錯，不再靜默丟掉 key / value。
- **Kafka 監控執行緒結束後不再謊報 `running`**；建立群組 consumer 失敗時只略過該群組，不再 panic 整條取樣執行緒。

CLI / 備份 / AI 工具：

- **MongoDB 備份終於可用於非預設資料庫**：`mongodump --db` 不再與 URI 內的 db 路徑衝突（改以 `authSource` 保留驗證語意）；設定暫存檔在 Unix 上改為 0600，避免明文密碼被其他本機使用者讀到。
- **`dbk query` / `explain` / `stress` 接受 MongoDB JSON DSL**：先前被 SQL 關鍵字守門擋下，把使用者推向可寫入的 `exec`。
- **JSON 匯入不再把 Mongo 布林存成數字**（`true` 不再變 `NumberLong(1)`）；JSON 匯出 Mongo 文件也不再雙層編碼成字串。
- **還原 / CSV / Excel / Redis 鍵匯入補上後端唯讀守門**，唯讀連線無法再從這些路徑寫入。
- **AI / MCP 工具可用 `verbosity`**：能指定便宜的 `queryPlanner`，不必被迫執行完整查詢。

最後一輪介面修補：

- **`restarting` 容器從詳情頁刪除時正確帶 force**，不再被 daemon 拒絕。
- **Harbor 弱點報告不再被 3 秒輪詢取消**而永遠卡在載入中；Mongo 欄位補全快取改以連線區分，不再帶入別條連線的欄位。
- **Kafka Connect 切換連接器時不再顯示上一個設定**；設定儲存失敗時保留草稿而不是關閉編輯器。
- **Kafka CSV 批次預覽、Registry 資訊面板、Docker log 跟隨**的過期回應 / 快取狀態一併修正。

## v0.60.4

**設定介面改版與 AI 助手自動執行；並修好連線失敗對話框「取消」按鈕無法關閉的問題。**

新功能：

- **設定對話框改為左側分類導覽**：加寬並依「一般／外觀／安全與查詢／AI 與整合／進階」分區，項目多時不必再一直往下捲。
- **AI 設定集中到「設定 → AI 與整合」**：供應商、金鑰、模型、人設與技能集中管理；各 API 供應商可分別設定自己的模型，切換供應商即套用對應模型。
- **AI 助手可自動執行安全指令（預設關閉）**：開啟後，回覆中被分級為 safe 的 bash 區塊會自動送到已連線的 SSH 終端機並回饋結果；需要確認或高風險的指令一律仍須親自按「執行並回饋」授權。
- **MCP 設定可選多條連線或固定一條，並指定資料庫與 SSH 主機**，一鍵寫入 Claude Code / Codex / Cursor 等工具。

- **MongoDB 欄位型別顯示更完整且穩定**：Decimal128 / Binary / Regex / Timestamp 等不再一律顯示「mixed」；同數混合型別用確定順序取樣，不會每次刷新都換型別。
- **Mongo 複製文件失敗不再偷偷給截斷內容**：讀不到完整文件時直接報錯，不退回表格預覽值。
- **MongoDB 集合可重新命名**：集合右鍵新增「重新命名集合…」，走 `renameCollection` 並受唯讀模式守門；改名後自動關閉舊分頁並重整側欄。
- **Mongo 複製整列不再失真**：右鍵「複製文件 (extJSON)」走 document_get 保留 BSON 型與完整大欄位；驗證規則編輯器新增格式化與 JSON 檢查；Ctrl+E 直接開目前列的文件編輯器。
- **Mongo 連線表單不再幫本機無驗證的 MongoDB 硬塞 `root` 帳號**；`replicaSet` 與 `directConnection` 現在互斥，不會產生 driver 拒絕的 URI。
- **Mongo 文件編輯器可用 Esc 關閉**並正確註冊 modal；Profiler 換資料庫不再顯示上一個庫的設定，讀取失敗時「套用」會停用。
- **Mongo 聚合執行計畫摘要不再空白**：統計取自 `$cursor.executionStats`；驗證規則讀取失敗不再顯示「未設定」。
- **Mongo 維運面板的資料庫清單錯誤不再被其他請求成功的結果清掉**：DbStats / Profiler 各自保留一條清單錯誤，Refresh 也不會掩蓋。
- **文件匯出不再靜默截斷／掉精度**：find 結果也改用 canonical extJSON；10 萬份上限改以 cap+1 正確探測，超額會明確提示；框選匯出遇到截斷格值會擋下並引導用「匯出文件」。
- **Mongo 維運面板不再卡在「讀取中…」或吞掉錯誤**：資料庫清單失敗會顯示錯誤，Profiler 設定與慢查詢各自回報錯誤；索引 TTL 要求正整數（0／負數不再讓文件立即過期），重複索引欄位明確拒絕。
- **唯讀旗標在重開 app 後仍會送到後端**：先前只有手動切換時同步，重啟後畫面唯讀但後端守門是空的；暫時解鎖／自動上鎖也都即時同步。
- **補齊後端唯讀守門**：整份文件取代、建立／刪除集合與資料庫也擋；文件匯入補上正式環境確認，且不再被全域 1000 列上限靜默截斷。
- **MongoDB 可匯出／匯入整份文件（extended JSON）**：工具列新增「匯出文件／匯入文件」，走 query DSL 保留 ObjectId / Date / Int64 / Decimal128 等 BSON 型別；查詢結果也改採 canonical extJSON，避免 Int64 被前端 JSON.parse 掉精度。
- **MongoDB 欄位不再隨分頁跳動**：表格與多頁匯出的欄位聯集現在會額外抽樣前 100 筆文件，避免第 2 頁才出現的欄位被漏掉。
- **MongoDB 查詢結果不開就地編輯**：結果是 JSON 字串且沒有可靠的 `_id` 定位，改導向集合資料分頁／文件編輯器。
- **MongoDB 更新 DSL 支援更多營運常用操作**：`$unset` / `$inc` / `$push` / `$pull` 等白名單運算子、`upsert`、`multi:false`（只改一筆），仍保留非空 filter 安全檢查；find DSL 也補上 `skip` 可供分頁。
- **MongoDB 表格就地編輯不再把 BSON 型別改成字串**：ObjectId / Date / Int32 / Int64 / Double / Decimal128 / bool 會依原欄位型別轉回 BSON；Binary / Regex / Timestamp 等明確要求用整份文件編輯器，不再默默毀掉型別。
- **唯讀模式同步到後端**：Mongo 的索引／驗證規則／profiler／killOp 以及各類格子與鍵寫入指令，即使從 IPC 直接呼叫也會被擋（前端不再唯一防線）。
- **MongoDB 空集合也有 `_id` 欄**、混合型別欄位顯示抽樣中最多數的型別（不再是最後一筆的型別）；唯讀模式下的「新增索引」不再出現，誤觸時有明確提示。
- **MongoDB 唯讀連線不再能從查詢編輯器寫入**：DSL 的 `insert` / `update` / `delete` 與聚合 `$out` / `$merge`（含巢狀）都會被擋，插入範本選單也一併隱藏。
- **MongoDB 截斷格值不再被寫回**：超過 4KB 的欄位會導向整份文件編輯器，後端也拒絕帶截斷標記的寫入，避免原值尾巴被剪掉。
- **MongoDB 同一欄的多個篩選條件不再互相覆蓋**：改用 `$and`；`is null` 也改成 `$type:"null"`，不再把「欄位不存在」算進去。
- **MongoDB 查詢可接受標準延伸 JSON**：從文件編輯器／Compass 複製的 `{"$oid":…}` / `{"$numberLong":…}` 條件現在能正確比對；查詢運算子仍照舊。
- **MongoDB URI 的資料庫路徑不再被丟掉**：`mongodb://user:pass@host/mydb` 現在會用 mydb 驗證（backup / mongodump 也跟著正確）。
- **JSON 匯入不再每鍵多一次 TTL 往返**：string 用 `SET ... EX`，集合把 `EXPIRE`/`PERSIST` 接進既有 pipeline；匯入上萬鍵明顯更快。
- **大量資料操作更有效率**：多選設定 TTL 改成單次 IPC＋後端管線；「匯出全部鍵」以 20 支為一批並行讀取；尋找計數只在資料／搜尋字串變化時重算，不再每次 re-render 全表掃描。
- **F1 仍可再按一次關閉快捷鍵說明**：新增的「對話框讓路」守門曾讓說明面板自己把自己的 F1 擋掉，現在關閉優先。
- **Esc 與快捷鍵不再誤關視窗／取消查詢**：儲存格內按 Esc 只取消編輯；有對話框開啟時 Esc 不會取消正在執行的查詢、F1 不會疊出說明面板；命令面板註冊為 modal，背後分頁快捷鍵會讓路；巢狀對話框 re-render 不再打亂關閉順序。
- **框選複製再貼上不會被 cell 內的 tab / 換行拆散**：必要時加引號、解析時正確還原，單純文字仍是一般 TSV（與 Excel 相容）。
- **CLI 明確回報缺少必要參數 / 讀不到程序定義**：`dbk compare` 沒給 `--table`、`dbk sp-test inspect` 讀不到程序本體時不再用空值假裝成功。
- **補齊 61 個 Rust 端翻譯 key**：Kafka / RabbitMQ / MCP / 壓測 / CLI 等舊功能的訊息以前在所有語言都顯示繁中；現在 en / zh-CN 都有譯文，日韓越則由既有的英文 fallback 帶出英文。
- **框選列匯出與 CLI `dbk export` 也用正確的 SQL 方言**：這兩條路徑先前仍固定輸出 MySQL 反引號；external gateway 也照 MySQL 處理（與其他 SQL 產生邏輯一致）。
- **SQL 匯出依資料庫方言產生正確語法**：PostgreSQL / SQLite / Oracle 用雙引號、SQL Server 用方括號、MySQL 用反引號；反斜線轉義也只套在 MySQL，不再對其他資料庫產生無效或錯誤的 INSERT 腳本。
- **損毀的 `connections.json` 不再被下一次存檔靜默抹掉**：解析失敗直接中止寫入並另存 `.corrupt`，避免一次遺失所有連線與群組。
- **手動還原也要確認**（與歷史還原一致）；啟動讀取連線清單失敗不再把畫面上的連線清空而是提示錯誤。
- **CLI `--format csv` 補上公式注入防護**，與 GUI 匯出共用同一套；`conn add` 的 JSON 回報改成實際生效的 PROD 旗標。
- **Kafka 指標監聽器在換連線／關面板時一定會被卸載**，不再殘留更新已卸載元件的回呼。
- **備份／還原、Kafka ACL 與 Connect 面板也尊重唯讀模式**：唯讀連線不再能透過還原覆寫資料庫、增刪 ACL 或建立／刪除／暫停連接器； Kafka Connect 以同名新增會先確認，不再默默覆蓋整份設定。
- **結構比對同步不再漏掉程序／函式／觸發器**：GUI 送出的同步範圍現在包含程序名，後端保留不符合的程序差異並產生 CREATE/ALTER 腳本；單表 drill-in 仍維持原本不帶程序的行為。
- **`dbk conn add --replace` 不再默默拿掉 PROD 標記**：沒重給 `--prod` 時沿用舊設定，避免安全確認與 `--allow-prod` 開關消失、匯出時誤帶帳密。
- **Kafka 位移重設不會再拿舊預覽套到新主題**：改設定就作廢預覽，分區還沒載入完不允許套用，套用前比對預覽與目前設定。
- **資料格切換密度後虛擬化列高會真的重新量測**：以前只改 CSS padding，≥200 列時會出現空白間隔或捲錯位置；現在密度值也參與量測。
- **資料格可切換列密度（緊湊／舒適）**：一鍵在有限的畫面裡看更多列，偏好全域保存， virtualization 列高會自動重新量測。
- **資料格篩選可存成命名預設（仿 DataGrip / TablePlus）**：按連線＋DB＋表保存在本機，下拉即可套用；同名覆蓋，空條件不存。
- **命令面板置頂顯示最近使用的連線**：連線成功即記住（最多 5 筆、本機保存），`Ctrl+K` 可直接命中；連線被刪除會自動略過。
- **Redis 主控台可存常用指令（仿 RedisInsight）**：把目前輸入命名存檔，按連線保存在本機，下次點一下就帶回輸入框；同名覆蓋、可單筆刪除。
- **鍵樹可一次匯出目前列出的所有鍵（仿 ARDM 的 Export all keys）**：照目前搜尋／型別過濾逐鍵取完整內容，合併成單一可再匯回的 JSON；超過 500 鍵會明確提示上限，部分載入的集合仍標 partial。
- **Redis 多選批次設定 TTL**：鍵樹多選後可一次為所有選中的鍵設定到期秒數，並回報成功／失敗筆數；「全選本頁」會依目前的搜尋與型別filters一次選好可見鍵。
- **鍵詳情標頭可直接改 TTL**，不必回鍵樹右鍵；唯讀與二進位鍵名不顯示此入口。
- **連線右鍵新增「測試連線（Ping）」**，立刻顯示回應時間或錯誤，不用進編輯對話框。
- **唯讀連線補齊所有寫入入口**：結構頁的欄位／索引／外鍵／驗證規則變更、資料格新增列與 CSV 匯入、資料庫右鍵的新增／設計／刪除／資料傳輸／執行 SQL 檔、Mongo 的集合與資料庫增刪、Kafka 新增主題、視圖設計都在唯讀模式下停用（原本只有部分路徑有擋）。
- **快速切換語言不會被較慢載入的舊語言覆蓋**：偏好現在立刻寫入，過期的非同步結果直接丟棄。
- **非 UTF-8 鍵名不再被當成普通鍵去改**：後端把這類鍵名顯示成 `\xHH`，以前右鍵改名／刪除／TTL 與鍵詳情寫入實際上會打到不存在的鍵；現在辨識後標為僅供檢視並提示改用主控台。
- **資料傳輸／「匯出所有列」不再只處理第一頁**：分頁查詢刻意不算總數，但結束條件還在比 `total_rows`（永遠是 0），超過 1,000 / 2,000 列的表格以前會被靜默截斷並報告成功；現在只靠「未滿一頁」與上限判斷。
- **SQLite 還原前的 `.bak` 安全備份不再被忽略**：以前複製失敗照樣覆蓋原檔，現在備份失敗直接中止還原。
- **MongoDB 還原檢查正確的工具**（`mongorestore` 而非 `mongodump`）；PostgreSQL 巨集指令不再誤刪 `$$ … $$` 裡以反斜線開頭的資料行。
- **排程備份不再因為執行時間而越跑越晚**：下次執行時間從原排定時間推算；整點 Daily 備份也不會漂移。
- **Kafka 告警的「連續 N 次」計數在樣本消失時會歸零**，不再用舊計數觸發假告警；多條告警同時寫入歷史也不會互相覆蓋。
- **ER 圖切換資料庫後不再把每條關聯線都變淡**（舊焦點表不存在時會清掉）。
- **分析模式的註解繞過也擋下來**：`EXPLAIN /* x */ ANALYZE DELETE …` 以前能騙過前綴檢查、在唯讀連線真的刪資料；現在逐 token 並反覆剝註解。
- **NULL → 空字串的修正真的生效**：上一版的 touched 判斷仍把 `''` 與 NULL 的顯示值等同，現在能正確存入空字串。
- **按了空頻道的發佈不再鎖死 Pub/Sub 輸入**：以前會留下 busy 旗標讓之後所有 PUBLISH 都送不出去。
- **加密匯出／匯入不再弄丟 Kafka SR / Connect 與 proxy 密碼**：這三組改存 keychain 後，匯出檔現在會明確帶出／帶回。
- **批次交易的邊角修補**：SQL Server 的 COMMIT 失敗也會 rollback，避免把開啟的交易還回連線池；鍵詳情各載入路徑都有 generation 守門，過期回應不會蓋掉較新資料；連線對話框防止連按兩次儲存。
- **set 成員改名的「移除+新增」改在單一 Lua script 完成**：中途失敗不會讓原成員消失；目標已存在時直接拒絕，不靜默合併。list 刪除改用頁面帶回的原始索引，重複值不再刪錯列。
- **zset 的 ±inf 分數可以匯出再匯回**：JSON 不能表示 Infinity，以前會變成 null 導致整鍵被略過；現在寫成 `+inf` / `-inf` 字串，後端也認得。
- **Oracle 多格編輯也改成單一交易**，與其他關聯式驅動一致；不再留下半套變更。
- **Tenon 設定／裝置目錄補齊英文與簡中翻譯**：`i18n:scan` 的 en / zh-CN 缺漏從 18 降到 0。
- **切換資料表分頁不再沿用上一張表的排序／篩選／分頁**，未套用的格編輯也不會被無聲清掉；Redis 主控台換連線時也不會顯示上一條連線的歷史並覆寫它。
- **Redis 網格的 `key` / `type` 欄不再能編輯**：這兩欄是唯讀中繼資料，送出只會失敗；現在跟其他唯讀欄一樣不能按 F2 改。
- **重新命名鍵不再留下前後空白**；載入更多／重載的過期回應也不會蓋掉較新的結果。
- **NULL 欄位可以改成空字串了**：記錄檢視裡 NULL 顯示為空，以前輸入再全删會被當成「沒變動」；現在有明確的 touched 狀態，`''` 與 `NULL` 可以互換。
- **連線對話框新增「測試並儲存」**：不用先按測試再按儲存兩次，打錯 host / 密碼當場就知道。
- **Kafka Schema Registry / Connect 密碼不再明文存檔**：跟 proxy 密碼一樣改存 OS keychain，連線前才補回記憶體；`connections.json` 與連線匯出不再含這兩組密碼，舊設定重新存一次即自動搬移。
- **多格編輯改成單一交易（MySQL / PostgreSQL / SQLite / SQL Server）**：以前逐格送出，第 7 格失敗時前 6 格已經寫進 DB；現在整批成功或整批回滾，其他連線會在錯誤訊息標明可能部分寫入。
- **MySQL / PostgreSQL / SQLite / Oracle 分頁不再重複或漏列**：以前沒指定排序時完全沒有 `ORDER BY`，資料庫每頁回的順序可能不同；現在一律用主鍵排序，使用者自訂排序也補主鍵當 tiebreaker（與 SQL Server 一致）。
- **已儲存的密碼可以清除了**：編輯連線時勾「清除已儲存的密碼」再存檔，會真的刪掉 keychain 裡的資料庫 / SSH 密碼；以前表單留空一律視為「不變更」，伺服器把密碼改空後就永遠連不上。
- **Redis < 6 也能用鍵樹型別過濾**：連線時從 INFO 判斷版本，舊版自動退回 SCAN + 管線 TYPE 在客戶端篩，不再整頁報語法錯誤。
- **分析模式不再是唯讀連線的後門**：後端是 `EXPLAIN {輸入}`，`EXPLAIN ANALYZE DELETE …` 會真的執行 DELETE；以前分析模式在唯讀檢查之前就 return，現在會擋下搭配 DML 的 EXPLAIN 並補上正式環境確認。
- **Redis 過濾後匯出不會再毀掉原鍵**：只匯出符合過濾的 2/1000 個欄位時以前標 `partial:false`，匯回會先 DEL 完整鍵再寫回 2 筆；現在比較匯出數與總數標 partial，後端也雙重檢查擋下。
- **斷線 / 刪除連線會一起停掉 Redis MONITOR**：以前背景任務拿著專屬連線繼續監視並對已刪除的連線狂發事件，現在會 abort 並通知前端回到未啟動狀態。
- **Redis 表格的 key 篩選不再把 `[` `*` 當萬用字元**：`=` 與 `like` 條件現在正確跳脫 glob 字元（`like` 仍把 `%` 轉成 `*`）。
- **唯讀連線不能再從鍵詳情改值**：右鍵設了「唯讀模式」後，工具列雖然不顯示寫入入口，雙擊鍵仍會打開可編輯面板並真的寫回 Redis；現在唯讀連線一律改用唯讀檢視並顯示提示。
- **list 過濾後編輯不再改錯元素**：過濾 `[a,b,c,d]` 只顯示 `b` 時，原來按顯示序号 `LSET 0` 會覆蓋 `a`；現在後端回傳原始索引，前端用原索引寫入。
- **連線字串的 `false` 不再被忽略**：`Integrated Security=false` / `TrustServerCertificate=False` 現在明確蓋掉表單舊值，不會貼了 SQL 驗證的連線字串卻仍用 Windows 驗證或信任無效憑證。
- **Pub/Sub 背景監聽失敗不再假裝還在訂閱**，監聽錯誤時面板會回到未訂閱；連續按發佈也不會重複送指令。
- **主控台指令歷史可匯出成 txt（仿 ARDM 的 command dump）**，方便貼到文件或交給同事重現。
- **鍵前綴含 `[` `]` `\` 時命名空間展開不再是對的鍵**：`user[admin]` 的 glob 字元現在會跳脫，不會誤配到 `useradmin`。
- **Redis 鍵樹可自訂分隔符（仿 Another Redis Desktop Manager 的 `--separator`）**：工具列多了「分隔」輸入框，鍵名用 `/`、`::` 等非冒號慣例分層時可以正確展開；設定會記住，不必每次重設。
- **匯出單鍵為 JSON（仿 ARDM 的 Export keys）**：鍵詳情右上「匯出」把目前載入的 key / type / TTL / 值存成 JSON；集合型只含已載入的頁，`partial` 欄位會明講，不會讓人誤以為是完整資料。
- **JDBC 具名執行個體 + 埠的記號不再在 GUI 存檔時消失**：`mssql_no_browse` 現在會隨表單解析、快照與存檔保留，否則貼上 `jdbc:sqlserver://host\INST:1433` 後存檔仍會去問 SQL Browser。
- **SQL Server 2014 的相異值統計不會因為 HASHBYTES 失敗變成 0**：失敗時退回原本的 4000 字近似值。
- **片段 `SELECT /*註解*/ DISTINCT … LIMIT` 也能正確轉成 T-SQL**。
- **分析頁在 MEMORY USAGE 被停用時仍可用**：託管 Redis 常禁用這個指令，以前整頁報錯；現在退回只統計型別分佈並標明記憶體數字不可信。
- **鍵樹型別過濾的截斷提示更準確**：SCAN 最後一批超收時也會標「已達上限」，不再靜默丟鍵。
- **鍵樹可依型別過濾（仿 ARDM）**：工具列選 string / hash / list / set / zset / stream，用 SCAN 的 TYPE 選項在伺服器端篩選，不對每個鍵額外發 TYPE 指令。
- **慢查詢日誌可依指令／用戶端與最小耗時過濾（仿 RedisInsight）**：大量 slow log 裡直接找出特定用戶端或超過門檻的指令。
- **維運面板新增「分析」頁（仿 RedisInsight 的 Analysis）**：SCAN 抽樣統計各型別的鍵數、記憶體用量與佔比，找出是哪一類資料把記憶體吃滿；抽樣不影響線上服務。
- **Pub/Sub 與 MONITOR 的面板計數分開**：兩者是不同背景任務，同時打開時其中一個手動停止 / 關閉不會誤讓另一個任務留著或斷掉。
- **Sentinel 找到 master 後仍帶著原本的帳密 / TLS**：之前 discovery 成功但後續連線全數 NOAUTH 或 TLS 失敗；連線字串裡的 master 名稱現在也會被解析進表單。
- **Redis Sentinel 連線（仿 ARDM 的 Sentinel Support）**：連線對話框多了「Sentinel Master 名稱」，填入後主機／埠指向 Sentinel 節點，程式自動問出目前 master 再連；master 名稱也會隨連線字串解析保留。
- **自訂分隔符在右鍵選單裡生效**：分隔符現在按「連線 + DB」記錄，資料夾右鍵的新增鍵 / 只顯示此命名空間不再用錯冒號前綴。
- **「匯出此鍵」匯出完整內容**：按過「載入更多」後，之前仍只匯出第一頁且永遠標 partial（因此無法匯回）；現在用累積的結果與目前游標產生 JSON。
- **「只顯示此命名空間」再按一次會真的重掃**，同一樣式也不再略過；精確鍵 / 多選狀態會在換樣式後清掉，不會殘留看不見的鍵。
- **鍵詳情換過濾或重載時，舊的「載入更多」回應不再混進新結果**；換鍵時過濾條件重置。
- **Stream 過濾不再出現空頁 + 無限「載入更多」**：會往後掃到湊滿一頁符合項目或到底為止。
- **SQL Server 排序分頁加上主鍵 tiebreaker**：用低唯一性欄位（如 Status）排序翻頁不再重複 / 漏列。
- **SQL Server 長文字欄位的相異值統計不再少算**：前 4000 字相同的不同值改用 HASHBYTES 區分。
- **主控台 `clear` 不再被正在編輯的 DB 欄擋住**；補三個 ConnectionDialog 缺的翻譯 key。
- **鍵匯入 / 匯出實際可用且不會毀資料**：修正「匯出單一物件、匯入要陣列」的格式不符（後端現在兩種都收）、TTL 秒數誤當毫秒（`60s` 本來會變 `60ms`）、以及「只匯出部分」的檔案被匯入時會先刪掉完整鍵再寫回截斷子集；這類檔案現在明確略過並計數。
- **MONITOR 斷線不再卡在「監視中」**：背景任務串流結束或解碼失敗會發事件讓面板回到未啟動，不再顯示凍結的舊畫面。
- **Pub/Sub 監聽器不再外洩**：來不及掛完就關面板時會立刻收掉；連點訂閱也不會產生重複監聽器；手動停止會考量是否還有其他面板共用同一任務。
- **Redis 連線偏好不再跨 DB 混用**：鍵樹的分隔符、搜尋歷史、展開狀態、自動重整改為「連線 + DB」分開記；主控台與搜尋歷史不再沿用舊的全域紀錄（避免看到別條連線的指令）。
- **監視紀錄匯出跟著過濾條件走**，不再把看不到的行也寫進檔案。
- **鍵樹展開狀態會記住（仿 ARDM）**：重新連線或重開分頁後，原本展開的命名空間仍展開（按連線分開記）；手動收合 / 展開全部也會更新。
- **主控台 DB 欄會列出實際有的資料庫索引**（仍有自由輸入與 `n:` 前綴）。
- **監視紀錄可以存成文字檔（仿 ARDM 的 command dump）**：MONITOR 面板「匯出」把目前保留的 500 行存成 `.log`，方便事後分析。
- **主控台每條指令顯示耗時（仿 ARDM 的 execution log）**：找出拖慢應用的慢指令不必另外開監視器。
- **鍵樹可自動重整（仿 ARDM）**：工具列可選每 5 / 15 / 30 秒重掃一次或關閉，設定按連線分開記；觀察別的程序寫入的鍵不必一直手動按重新整理。
- **鍵可以「複製到新名稱」（仿 ARDM 的 Clone key）**：右鍵輸入新名字即可整鍵複製，用 `DUMP` + `RESTORE` 保留型別、值與 TTL；連 Stream / RedisJSON 這類非字串鍵也照樣能複製，目標已存在時不會靜默覆寫。
- **鍵詳情 TTL 每秒倒數（仿 ARDM）**：以前打開時是 `300s`，放著十分鐘還是 `300s`（除非手動重整）；現在本地每秒遞減、到期顯示 `0s`，不會為此增加 Redis 請求。
- **鍵樹可多選一次刪除（仿 ARDM 的 Multiple Select/Delete）**：工具列「多選」打開後點鍵即選取，再按「刪除選取」會先預覽明確鍵名再批次 DEL；唯讀連線也能選但不會出現刪除入口。
- **Redis 各連線的偏好不再互相污染**：主控台指令歷史、鍵樹 MATCH 搜尋歷史、鍵樹分隔符現在按連線分開記；舊的全域設定第一次讀取時仍會沿用。
- **維運面板新增 ACL 頁（仿 ARDM 的 ACL Support）**：列出目前使用者與所有 ACL 使用者的啟用狀態；只讀 `ACL LIST` / `ACL WHOAMI`，改權限仍走主控台。
- **鍵可以從匯出的 JSON 匯回（仿 ARDM 的 Import keys）**：鍵樹工具列的「匯入鍵」選檔後批次還原 string / hash / list / set / zset 並保留 TTL；stream 與模組型別無法從一般 value 表示，會明確回報略過筆數，不假裝成功。
- **Pub/Sub 面板可依頻道或內容過濾（仿 ARDM）**：訂閱量大的時候不用在一堆訊息裡找，輸入關鍵字即時篩。
- **具名執行個體 + 明確埠不再問 SQL Browser**：`Server=host\INST,1433` 或 `jdbc:sqlserver://host\INST:1433` 現在直接連 1433，不再因為 Browser（UDP 1434）沒回應而失敗；沒給埠時照舊問 Browser。
- **二進位欄位不再能被就地編輯**：`varbinary` / `image` 顯示的是 `0x…` 預覽，寫回去會把這串文字存進去而毀掉原值；在改成型別化寫入前先設為唯讀，也不進新增列 / UPDATE 範本。
- **SQL Server 的 `float(24)` 不再被當成 `float(53)`**：結構定義 / 比對 / 同步會照原精度輸出，重建後不會默默從單精度變雙精度。
- **新增列對話框不再要求填 IDENTITY / 計算欄位**：這個問題之前只在「以此列為範本」修好，新增列表單和「複製勾選列為 INSERT」仍會把這類欄位帶進去，執行一定失敗；現在三處共用同一份可寫入欄位清單。
- **DDL 的 `USE [db];` 不再污染連線池**：刪除 / 建立程序等 DDL 改走專屬連線，use 過的資料庫隨連線關閉消失，後續查詢不會默默跑到別的庫。
- **`INSERT … OUTPUT … INTO #tmp` 不再回報 0 列**：這種 OUTPUT 的結果進暫存表、用戶端看不到，以前照「有 OUTPUT 就回列」走結果串流，列數顯示 0。
- **巢狀 T-SQL 區塊註解不再誤報 lint**：`/* 外 /* 內 */ 還是註解 */` 以前在第一個 `*/` 就當註解結束，後面的 SQL 被 lint 誤檢。
- **SQL 片段 `SELECT DISTINCT … LIMIT` 改成有效的 T-SQL**：`SELECT DISTINCT TOP (n)`，前導註解也不會讓 LIMIT 留下來。
- **非 Windows 版不再提供 Windows 驗證選項**：macOS / Linux 選了也連不上；載入到舊設定會退回 SQL 驗證。
- **唯讀連線的維運面板不再能下寫入指令**：慢查詢「清空」（SLOWLOG RESET）與用戶端「中斷」（CLIENT KILL）在唯讀模式下隱藏，與主控台 / 鍵樹 / 資料格的規則一致。
- **MONITOR「暫停」不再漏指令**：暫停只停止自動捲動，期間收到的行照樣收集，繼續後看得到。
- **從側欄與分頁工具列各開一個 Pub/Sub / 監視面板時不會互相停掉**：最後一個面板關掉才會停止背景任務。
- **自訂分隔符現在全省生效**：資料夾右鍵「新增鍵 / 只顯示此命名空間 / 分析記憶體」跟著目前分隔符走，不再硬編碼冒號；「只顯示此命名空間」也不會再把同時是鍵的資料夾節點弄不見。
- **維運面板刪完大鍵會順手重整鍵樹 / 網格**，不再留著已消失的鍵。
- **主控台 DB 欄不再默默打到 DB 0**：輸入超出 1～18 位數字會直接報錯；`3 : GET k` 這種帶空白的前綴也和危險指令 / 唯讀擋下共用同一套解析，不再「確認放行但送出失敗」。
- **Redis MONITOR 即時監視面板（仿 ARDM 的 Monitor）**：鍵分頁工具列或 DB 節點右鍵可開，即時顯示伺服器收到的所有指令；可暫停、過濾、清空、停止，只留最近 500 行。用專屬連線跑 MONITOR，不會讓共用連線卡在推播模式（主控台照舊擋下 MONITOR 並指向此面板）。
- **大鍵分析可以只掃某個命名空間（仿 ARDM 的 folder memory analysis）**：維運面板「大鍵」頁多了前綴欄，填 `user:` 就只對這批鍵做 MEMORY USAGE 取樣；前綴裡的 `*`、`[` 等特殊字元會被當成鍵名的一部份而非 glob 語法。
- **空片段的鍵名不再在鍵樹上消失**：`user::profile`、`a:` 這類鍵以前會產生看不到名字的空白資料夾 / 列，現在顯示「‹空›」。
- **Redis TLS 連線埠有提示**：勾 TLS 時會說明埠依供應商而異（常見 6379 / 6380），貼 `rediss://` 網址會自動帶入，不再對著 6379 猜為什麼連不上。
- **Redis DB 可以取自己的名字（仿 ARDM 的 DB custom name）**：DB 節點右鍵「重新命名資料庫…」可改側欄顯示名（例如 production / cache），留空還原成 `DB n`；只改顯示，不影響實際連線用的 DB 索引。
- **Redis 鍵樹記住搜尋樣式（仿 ARDM 的 search history）**：用過的 MATCH 樣式進下拉選單，不必每次重打；最多 20 條。
- **Redis 鍵詳情的可讀 TTL（仿 ARDM）**：`90061` 這種秒數改成 `1d 1h`，滑過顯示完整說明；「無到期」維持中文。
- **Redis 主控台指令歷史跨視窗保留**：關掉再開主控台，↑ 仍能叫回之前打過的指令（仿 ARDM 的 execution log），最多 200 條、連續重複不記。

- **Redis 新增鍵不再建立出帶空白的鍵名**：貼上鍵名時帶到頭尾空白，驗證有 trim 但寫入沒有，會建立出 ` user:1 ` 這種樹上找不到的鍵；現在頭尾空白統一 trim。TTL 設定失敗時也不再把已經建立成功的鍵留在對話框裡（改為明確提示可到鍵詳情補設）。
- **Redis 鍵樹改成自然排序**：`user:2` 現在排在 `user:10` 前面，不再因機器語系而變。
- **Redis 剛啟動不再顯示「執行時間 0m」**：不足一分鐘改顯示秒數。
- **英文介面的 Redis 訊息不再出現「1 keys / 1 consumers」**：刪除鍵、消費者群組、命名空間選單等可數訊現在有正確的單複數形，並加測試防止日後漏掉。
- **Pub/Sub 面板不再顯示別條連線的錯誤**：背景訂閱失敗是以全域事件廣播、訊息前綴帶連線 id，以前任何開啟中的 Pub/Sub 面板都會收到；現在只收自己這條連線的。
- **鍵樹截斷時刪命名空間會警告**：鍵超過一萬筆時樹上只列前 10000 個，以前右鍵刪命名空間照這份不完整清單刪，還說「已刪除整個命名空間」；現在確認框會明講只會刪掉已列出的筆數，並建議先縮小 MATCH 範圍。
- **Redis 鍵詳情不再把模組型別顯示成空表格**：RedisJSON / TimeSeries 這類鍵（TYPE 是 `ReJSON-RL`、`TSDB-TYPE`）以前會顯示成一個空白的 list 表格，現在明確說「此型別無法以表格顯示，請用主控台讀取」。
- **Redis 主控台補齊指令語法提示**：原本沒有提示的 39 個唯讀指令現在都有（BITCOUNT、GEOSEARCH、ZREVRANGEBYSCORE、ZINTERCARD、ACL、CLUSTER、SCRIPT…）；並加了一致性檢查，日後唯讀白名單新增指令卻忘了加語法會在測試時失敗。

修正：

- **連線失敗等對話框的「取消」按鈕現在真的會關閉**：confirm / prompt 對話框的取消紐與點背景都接上關閉；一併檢查其他對話框的 Esc 與關閉鈕。
- **SQL Server 的識別 / 計算欄位不再被誤編輯**：以前 IDENTITY 欄位 double-click 直接拿到「無法更新識別欄位」錯誤，「以此列為範本新增」也一定失敗（IDENTITY_INSERT off）；現在這類欄位停用就地編輯、不進 INSERT / UPDATE 範本與 UPDATE 腳本，並明確說明原因。
- **SQL Server 的 text / xml 欄位也能看統計**：以前 `COUNT_BIG(DISTINCT col)` 和總數放在同一句，遇到不能比較排序的型別整句失敗、連總數都看不到；現在 DISTINCT 另外查並 cast 成 NVARCHAR，失敗也不拖累總數與非 NULL 數。
- **Redis 維運面板的零用戶端不再是空白頁**：會明確顯示「無用戶端連線」。
- **SQL Server 程序參數的預設值不再被 NULL 蓋掉**：`@days int = 7` 這種參數留空時，以前執行會送 `NULL`（程序收到 NULL 而不是 7）；現在清單幫忙標出「有預設值」，執行時照位置傳 `DEFAULT`，有填值則照填的送出。
- **Redis 過濾後空頁不再讓人以為過濾壞掉**：當這一頁沒有符合項目但後面還有資料時，頁尾會明講「還有更多未掃描，繼續載入或清除過濾」，而不是只顯示「已載入 0 筆」加一個 LOAD MORE 按鈕。
- **Redis 網格超過十萬鍵會明講只顯示一部分**：以前 SCAN 到 100000 鍵就停，卻把這個數字當總數，看起來像資料庫只有十萬鍵；現在回傳截斷旗標，畫面頂端會顯示「僅顯示前十萬個，請用 MATCH 縮小範圍」。
- **`SET NOCOUNT ON` 的寫入批次不再誤報「影響 0 列」**：這是 T-SQL 常見寫法，SQL Server 不回列數給驅動，明明更新成功卻看起來像沒做事；現在同一條連線補問 `@@ROWCOUNT`。
- **MERGE 也要先確認**：`ON 1=1` 之類的 MERGE 和無 WHERE 的 DELETE 一樣能把整張表清空，以前完全沒進防手滑檢查；現在所有 MERGE 都會彈危險操作確認。
- **ADO.NET 連線字串的引號密碼不再被截斷**：`Password='p;a$$'` 以前照分號切，密碼只剩 `p`，後面多一個沒有 `=` 的垃圾段；現在與 libpq / Npgsql 共用引號感知 tokenizer，引號內的分號與 `=` 都保留。JDBC `sqlserver://…;Password='…'` 同樣修好。
- **IPv6 主機名的方括號不再連不上**：`Server=tcp:[::1],1433` 或直接填 `[::1]` 以前會被原樣送給驅動，現在去掉括號再連（網址形式 `mssql://[::1]:1433` 本來就正常）。
- **Redis 命令列預設落在連線設定的 DB**：連線右鍵開主控台以前寫死 DB 0，現在用連線的「資料庫索引」設定（不在實際清單裡才退回 DB 0）。
- **唯讀連線不再被 SQL Server 程序呼叫寫穿**：`EXEC dbo.usp_x`、`sp_executesql`、省略 EXEC 的 `dbo.usp_purge 2024` 以前都不在寫入黑名單裡，唯讀連線照樣執行；現在 MSSQL 唯讀模式下，非明確唯讀開頭的批次一律當寫入擋下。
- **SQL Server 的內建 SQL 片段不再報語法錯誤**：`sel100` / `paginate` 展開的是 MySQL `LIMIT`，現在會改寫成 `TOP (100)` / `OFFSET … FETCH NEXT …`。
- **「關鍵字轉大寫 / 濃縮 SQL / 具名參數代入」不再破壞 `[方括號識別字]`**：`[a--b]` 裡的 `--` 以前被當註解吃掉後半行、`[From]` 被改成大寫；現在和字串一樣原樣保留。
- **SQL Server 資料表函式（TVF）可以執行了**：內嵌 / 多語句函式以前和純量函式一樣被組成了 `SELECT schema.fn(args)`，SQL Server 會報「找不到資料行或使用者定義函式」；現在認出 `IF` / `TF` / `FT` 並產生 `SELECT * FROM schema.fn(args)`，程序樹、執行對話框也照函式處理。
- **SQL Server 資料表分頁不再跳列 / 重複列**：沒有指定排序時，以前用 `ORDER BY (SELECT NULL)` 佔位，SQL Server 不保證順序，翻頁時同一列可能出現兩次或直接不見；現在改用主鍵排序（沒有主鍵才退回佔位）。
- **程序 OUTPUT 參數沒有型別不再炸掉**：手動填簽章或舊設定缺型別時，以前會產生 `DECLARE @out sql_variant`，而驅動讀到 sql_variant 直接 panic（「DB Kit 還無法解讀的欄位型別」）；現在改用 `nvarchar(4000)` 接住再回傳文字。
- **視覺化執行計畫看得懂 SQL Server 的 `GO` 批次**：以前照分號切，`SELECT 1\nGO\nSELECT 2` 被當成一條、後端收到含 GO 的文字直接語法錯誤；現在和其他方言一樣切成多條並提示反白要解釋的語句。
- **SQL Server 的 Windows 驗證真的能用了**：以前選「Windows 驗證」時表單仍帶著預設帳號 `root`，前端攔下連線說「尚未設定帳號或密碼」，就算硬送出去後端也會拿 `root` 當 NTLM 帳號而登入失敗。現在留空就是目前登入這台電腦的帳號（SSPI），不用輸入任何帳密；「網域\帳號」仍可搭配密碼用別的網域身分。貼上含 `Integrated Security=true` 的連線字串、或舊版存檔殘留的 `root` / `sa` 也都會自動走正確的驗證方式。
- **SQL Server 的 `GO 0` 不再執行批次**：`GO 0` 與 sqlcmd / SSMS 一樣是「跳過這個批次」，以前會當成執行一次。
- **`[方括號識別字]` 裡的符號不再誤判**：`SELECT [odd;name]`、`SELECT [a--b]`、`SELECT [Price(USD)]` 以前會被當成語句 / 註解邊界或未配對括號，多行語句被切錯、編輯器畫出紅色毛毛蟲；現在和字串、雙引號識別字一樣正確略過（`]]` 跳脫也處理）。
- **非 dbo 資料表「複製為 INSERT / SELECT / UPDATE / DELETE」產生正確 SQL**：`sales.orders` 以前整段包成 `[sales.orders]`（一個名字裡有點的完全不同資料表），現在是 `[sales].[orders]`，與「只改這一欄」一致。
- **Redis 主控台不再把截斷結果當成完整資料**：`HGETALL` 一個五千欄的 hash 只會看到 1000 列，現在會明確寫「結果已達上限，僅顯示前 1000 列」；空結果也不再印 SQL 風格的「影響 0 列」，改印「無結果」。
- **複製 stream 鍵不再漏掉項目 ID**：以前只貼出 JSON 內容，沒有 `-0` 那種 ID，無從對照也貼不回去；現在每行是「ID JSON」。
- **篩選過的鍵詳情不再顯示誤導的總數**：過濾出 3 筆時標頭仍寫「共 10000 筆」，現在改寫「總數 10000（未過濾）」，並說明差異。
- **取消 FLUSHALL / KEYS 確認不再污染指令歷史**：以前按 ↑ 會叫出一個從來沒執行的 `FLUSHALL`；唯讀被擋下的指令也不再進歷史。
- **「新增鍵」按鈕提示補上 Stream**：本來就支援建立 Stream，提示的文字漏了。

## v0.60.3

**Windows 免安裝版可以在設定裡改使用者變數，一鍵把資料夾加進 PATH，終端機就能直接用 `dbk`。**

新功能：

- **Windows 免安裝版可以設定使用者變數**：「設定 → 使用者變數」可以列出、新增、修改、刪除目前這個 Windows 帳戶的使用者變數（寫 `HKEY_CURRENT_USER\Environment`，不需要系統管理員，也不會動到系統變數），並有「加進 PATH」一鍵把免安裝資料夾加進使用者 PATH —— 之後任何終端機都能直接執行 `dbk`，不必打完整路徑。以前免安裝版沒有安裝程式，`ORACLE_HOME`、`HTTP_PROXY`、`DB_KIT_DATA_DIR` 這類變數只能在開 App 前自己 `set` 一次、關掉就沒了。改完會廣播 `WM_SETTINGCHANGE`，之後新開的終端機與程式就讀得到（已經開著的要重開，db-kit 自己也要重開才會套用）。設定寫在這台電腦的登錄檔、不跟著資料夾走，隨身碟換一台電腦要再設一次。（只限 Windows 免安裝版：安裝版的 PATH 歸安裝程式管，macOS / Linux 沒有等價的設定位置。）

## v0.60.2

**SQL Server 的 Ctrl+Enter 依批次執行、預存程序可以填參數並讀回 OUTPUT；Redis 命令列會提示指令語法，KEYS 執行前先確認。**

> v0.60.0 與 v0.60.1 的 Windows 安裝檔與免安裝版 zip 因編譯失敗沒有發佈出來，這版一併補上。

新功能：

- **Redis 命令列會提示指令語法**：輸入指令名稱時，輸入框上方顯示參數格式（例如 `SET key value [NX | XX] [GET] [EX seconds | PX milliseconds | KEEPTTL]`），打一半會列出候選、按 Tab 補完；收錄常用的字串 / Hash / List / Set / ZSet / Stream / 伺服器指令。
- **執行 KEYS 前先確認**：KEYS 一次掃描所有鍵、期間 Redis 無法處理其他指令，鍵多的正式環境會整台卡住；命令列執行前會說明風險並建議改用 SCAN 分批查。說明文字裡的範例也從 `KEYS *` 改成 `SCAN 0 MATCH user:*`。
- **SQL Server 的預存程序 / 函式列出參數，執行時能讀回 OUTPUT 參數**：程序清單顯示參數簽章（例如 `(@id int, OUT @total decimal(10,2))`），「執行」對話框會為每個參數長出一格輸入欄；OUTPUT 參數會在同一個批次裡用變數接住、執行完一起顯示。以前 SQL Server 沒有簽章，對話框沒有任何欄位，只能自己改 SQL，OUTPUT 參數也拿不回值。

修正：

- **SQL Server 的 Ctrl+Enter 不再把批次切成片段**：游標所在的 GO 批次如果是程序 / 函式 / 觸發器 / 檢視的定義，或開頭是 `DECLARE`、`BEGIN`、`IF`、`WHILE`，Ctrl+Enter 會送出整個批次；以前照分號切，`DECLARE @id int = 5; SELECT … WHERE id = @id` 只送出 SELECT 而報「必須宣告純量變數」，游標在程序本體裡則只送出一小段。其他情況照舊執行游標所在的語句，而且不會跨過 GO。

## v0.60.1

修正：

- **Windows 版重新上架**：v0.60.0 的 Windows 安裝檔與免安裝版 zip 因編譯失敗沒有發佈出來（SQL Server Windows 驗證少開了一個元件），這版補上，內容與 v0.60.0 相同。

## v0.60.0

新功能：

- **Redis Stream 鍵可以檢視與編輯**：以前 stream 型別的鍵打開是一片空白。現在列出每一筆的 ID 與欄位（JSON），每次載入 200 筆、「載入更多」依 ID 往後讀，可依 ID 或內容過濾；上方列出消費者群組（消費者數、待確認筆數、落後筆數、已讀到哪個 ID）；可以輸入 JSON 物件新增一筆（ID 由 Redis 自動產生），或刪除單筆。
- **SQL Server 支援 Windows 驗證**：連線對話框多了「驗證方式」，選「Windows 驗證」時使用者留空就用目前登入這台電腦的 Windows 帳號（不用輸入密碼），要用其他網域帳號就填「網域\帳號」與密碼；在 SQL Server 驗證下把帳號寫成「網域\帳號」也會自動改用 Windows 驗證。貼上含 `Integrated Security=true` / `SSPI` 或 `Trusted_Connection=yes` 的連線字串會自動選好。（只限 Windows 版）
- **SQL Server 具名執行個體**：主機欄可以填 `db01\SQLEXPRESS`、`.\SQLEXPRESS`、`(local)\DEV`，會先問 SQL Server Browser 找出執行個體的埠；寫成 `tcp:db01,14330` 或埠欄填 1433 以外的埠則直接連。以前整串被當成主機名稱，永遠連不上。
- **SQL Server 查詢分頁有「目前資料庫」選單**：和 MySQL / PostgreSQL 一樣可以選查詢要跑在哪個庫（預設是連線設定的資料庫），不必每次自己寫 `USE`。行為照 SSMS：某個批次執行了 `USE x`，之後的批次都跑在 x，選單也跟著換過去。以前每個 GO 批次各自借連線，`USE` 只對它自己那一批有效。估計執行計畫與 AI 聊天執行的 SQL 也照選單的庫。

修正：

- **SQL Server 的查詢改照 SSMS 的批次規則執行**：以前整段 SQL 照分號拆開、每一句各自從連線池借一條連線送出，於是 `DECLARE @id int = 5; SELECT … WHERE id = @id` 會報「必須宣告純量變數」、`#暫存表` 建完下一句就找不到、`BEGIN TRAN … COMMIT` 落在不同連線上、`CREATE PROCEDURE` 本體裡的分號會把程序切成半截。現在依 `GO` 切成批次、每個批次整段送出（`GO 3` 會重複 3 次）；字串、註解、`[識別字]` 裡的 GO 不算。唯讀連線與危險語句的檢查仍然逐句掃，批次裡第二句的 `DROP` 一樣擋得到。
- **開頭不是 SELECT 的批次也會顯示結果**：`DECLARE …; SELECT …`、`SET NOCOUNT ON` 開頭、`IF EXISTS (…) SELECT …`、`INSERT … VALUES …` 後接 `SELECT SCOPE_IDENTITY()`、`UPDATE … OUTPUT inserted.*` 以前會被當成寫入、結果集被丟掉只剩「影響 0 列」。`INSERT … SELECT`、`CREATE VIEW … AS SELECT`、程序本體與游標宣告仍當寫入 / 定義處理。
- **SQL Server 的 `real`、`xml` 欄位不再顯示成 NULL**：可為 NULL 的 `real`（float(24)）與所有 `xml` 欄位以前整欄都顯示 NULL，現在照實顯示；`money` / `smallmoney` 照 SSMS 顯示四位小數。
- **`datetimeoffset` 保留原本的時區**：以前換算成 UTC 並印成「… UTC」，原本的 +08:00 不見了，複製回去也寫不進資料庫；現在顯示「2024-01-02 10:00:00 +08:00」。
- **在別的資料庫看程序 / 檢視定義**：連線預設庫是 master 時，點其他庫的預存程序、函式、檢視會「取不到定義」，DDL 分頁也只能看到空白；現在都讀得到。
- **SQL Server 的估計執行計畫不再弄壞後續查詢**：分析的查詢有語法錯誤時，那條連線會一直停在「只回執行計畫」模式回到連線池，之後借到它的查詢都不會真的執行；現在改用一次性的專屬連線。
- **SQL Server 資料表 DDL 更準**：`IDENTITY` 帶出真正的起始值與遞增值（不再一律 `(1,1)`）、計算欄位輸出 `AS (運算式) [PERSISTED]`、`datetime2(0)` / `time(3)` 這類非預設精度照實寫出（以前精度 0 會被省略，重建後變成 7）。
- **超過 21 億列的 SQL Server 資料表也能開**：總列數改用 `COUNT_BIG`，不再算術溢位。
- **Redis 密碼含特殊字元也能連**：密碼裡有 `@ : / # % ?` 時以前會連不上或連到錯的主機（內部把帳密拼成網址，`#` 之後被當成網址片段）；主機欄填 `[::1]` 這類 IPv6 也能連。
- **Redis 主機打錯不再卡好幾分鐘**：以前連線不設逾時、失敗還自動重試 6 次，要等作業系統的 TCP 逾時乘上 6 次才報錯；現在 10 秒連不上就回報，指令 2 分鐘沒回應也會中斷。
- **Redis 主控台不會再弄亂整個 App 的連線**：主控台和鍵樹、網格共用同一條連線，以前在主控台打 `SELECT 3`，之後畫面上標著 DB 0 的操作全打到 DB 3；`SUBSCRIBE` / `MONITOR` / `MULTI` 也會讓共用連線卡在推播或交易狀態。現在這些指令會直接說明原因並指向替代做法（資料庫選單、Pub/Sub 面板、EVAL）。`BLPOP` / `BRPOP` / `XREAD BLOCK` 等阻塞指令改走專屬連線、最多等 60 秒，等待期間其他畫面照常操作。
- **Redis 主控台的 RESP3 回應好讀了**：map、浮點數、布林值、verbatim 字串不再印成 `Double(1.5)` 這種程式內部格式。
- **Redis 的二進位值打得開了**：gzip、protobuf、序列化物件這類非 UTF-8 的值，以前一打開鍵詳情就整頁報錯（Invalid UTF-8）；鍵清單裡只要有一個這種鍵名，整頁鍵清單也列不出來。現在照 redis-cli 的習慣把無法顯示的位元組寫成 `\xHH` 顯示；這種鍵改成唯讀並說明原因，避免把跳脫後的字串寫回去損毀原始資料。大鍵分析也量得到非 UTF-8 鍵名的大小。
- **SQL Server 連不上時講出原因**：以前帳密錯、主機打錯、埠沒開、憑證不受信任，一律等滿 10 秒後只回「Timed out in bb8」。現在直接顯示伺服器回的原因（例如「使用者登入失敗」「目標電腦拒絕連線」，拒絕連線約 2 秒就回報）；主機沒回應時會說明可能那個埠上不是 SQL Server；具名執行個體找不到時會指出是 SQL Server Browser（UDP 1434）沒有回應。連上之後若連線池取不到連線，也會附上最近一次連線失敗的原因。
- **SQL Server 的欄位與資料表說明看得到了**：讀取擴充屬性 `MS_Description`（SSMS「描述」欄填的那個），欄位清單、結構分頁與資料表資訊都會顯示；結構比對發現說明不同時，同步腳本會產生 `sp_addextendedproperty` / `sp_updateextendedproperty`（以前完全不處理）。
- **SQL Server 索引的 INCLUDE 欄位不再被當成索引鍵**：以前 `CREATE INDEX ix ON t (a) INCLUDE (b)` 會列成索引欄位「b, a」（INCLUDE 欄位排在最前面），結構比對與重建也會照錯的順序。
- **SQL Server 資料表的估計列數正確了**：含 `nvarchar(max)`、`varbinary(max)` 這類欄位的表，列數以前會多算 2～3 倍；資料表資訊另外多了「索引大小」。
- **Redis 新增鍵不會再覆蓋或改到既有的鍵**：以前「新增鍵」選 String（以及網格的「新增列」）直接 SET，同名的鍵不管原本是 hash、list 還是什麼，都被靜默換成這個字串、原本的資料就沒了；選 List / Set / Hash / ZSet 則會把元素加進同名的既有鍵。現在同名鍵已存在就擋下並告訴你它是什麼型別。新增鍵也可以直接建立 Stream（第一筆的 ID 由 Redis 產生）。
- **SQL Server 有 geography / geometry / hierarchyid / sql_variant 欄位的資料表打得開了**：這幾種型別底層驅動還不支援，以前開資料表或 `SELECT *` 會讓查詢直接中斷，那條連線還可能帶著殘留的資料回到連線池、讓下一個查詢讀到錯的東西。現在瀏覽資料表時自動在伺服器端轉成文字（geography / geometry 顯示 WKT，例如 `POINT (121.5 25.03)`；hierarchyid 顯示 `/1/2/`）；自己寫的查詢碰到時會說明要怎麼轉型，出事的連線直接換掉不再重用。
- **SQL Server 未提交的交易不會再偷偷留在連線池裡**：批次裡 `BEGIN TRAN` 之後沒有 `COMMIT`，以前那條連線帶著開著的交易回到連線池，之後別的查詢、甚至格內編輯借到它就跑進這個沒人會提交的交易，連線被回收時一起回滾，改動就這樣不見。現在沒選「目前資料庫」時，批次結束還有未提交的交易會自動回滾並說明原因；有選「目前資料庫」時，交易會留在同一條連線上，可以先看結果、之後再執行 `COMMIT` 或 `ROLLBACK`（SSMS 的用法），這條連線不會因為閒置或切換資料庫而被丟掉。
- **SQL Server 批次開頭直接寫程序名稱也會顯示結果**：`sp_who2`、`dbo.usp_report 2024` 這種省略 `EXEC` 的寫法以前被當成寫入、結果被丟掉。
- **Redis 鍵詳情顯示記憶體用量與內部編碼**：標頭多了這個鍵實際佔用的記憶體（MEMORY USAGE）與儲存方式（listpack、hashtable、embstr…），滑過有說明；找大鍵、看要不要拆鍵時不必再開主控台。
- **Redis Cluster 的錯誤看得懂了**：鍵在另一個節點時，以前只顯示「Moved: 1234 10.0.0.2:6379」；現在說明這是 Cluster、鍵在哪個節點、請另建連到該節點的連線。連到 Cluster 節點時樹上只列 DB 0（Cluster 只有這個庫，停用 CONFIG 的託管 Redis 以前會列出 16 個點了就報錯的庫）。

## v0.59.1

**AI 代理人（Claude Code / Codex…）能用 `dbk conn add` 自己建好資料庫連線，不必再請你開 App 填表。**

新功能：

- **`dbk conn add <名稱>`**：連線本體沿用 `--url` / `--kind` / `--host` / `--port` / `--user` / `--password` / `-d`，另可加 `--group`（側欄群組，沒有就建）、`--prod`（正式環境標記）、`--ssl-mode`、`--opt key=value`、SSH 跳板（`--ssh-host` / `--ssh-user` / `--ssh-key`，密碼與 passphrase 走 `DBKIT_SSH_PASSWORD` / `DBKIT_SSH_PASSPHRASE`）。密碼寫進系統金鑰圈，設定檔不落密碼；也可用 `--password-stdin`，不留在指令列。
- **先測再存**：預設先實際連一次，連不上就不存，AI 打錯埠號或帳密立刻知道；資料庫還沒起來可加 `--no-test`。`--format json` 回傳不含密碼的結果，方便 AI 解析。
- **覆寫與刪除要確認**：同名連線要 `--replace --yes` 才會覆寫（保留 id 與群組，沒給的密碼沿用舊的）；`dbk conn remove <名稱|id> --yes` 連同金鑰圈的密碼一起刪，PROD 連線再要 `--force`；同名多筆時要求改用 id，不會刪錯。
- **App 開著也看得到**：切回 App 視窗時會重讀連線清單，CLI 新增 / 刪除的連線直接反映在側欄，剛輸入過的密碼不會被洗掉。
- **Windows 免安裝版**：Release 多一個 `db-kit_x.y.z_x64_portable.zip`，解壓即用、不寫登錄檔。設定（連線清單、群組、介面偏好、AI 程式庫、助手工作區、SSH 與遠端桌面指紋）改存在資料夾內的 `data\`，整個資料夾可以放隨身碟換機接著用；密碼仍留在本機的 Windows 憑證管理員，不會跟著走。也能用 `DB_KIT_DATA_DIR` 指定設定目錄，多份設定並存互不干擾。

修正：

- **對話框點旁邊不再關閉**：新增連線等對話框誤點背景不會整個關掉、填到一半的內容不會不見；要關請按 Esc、✕ 或取消。下拉選單與命令面板仍是點外面收起。
- **SQL Server / Oracle 產生的查詢語法正確了**：右鍵「查詢」、明列欄位 SELECT、新查詢分頁、欄位「相異值分布 Top 50」，SQL Server 改用 `SELECT TOP (n)`、Oracle 改用 `FETCH FIRST n ROWS ONLY`，不再出現 `LIMIT` 語法錯誤。
- **查詢建構器的列數限制依方言**：SQL Server 用 `TOP` / `OFFSET … FETCH NEXT`（沒有排序時自動補 `ORDER BY (SELECT NULL)`），Oracle 用 `OFFSET … ROWS FETCH NEXT … ROWS ONLY`；Oracle 的表別名不再加 `AS`。
- **Oracle 的計數子查詢**：別名 `_sub` 在 Oracle 不合法（ORA-00911），查詢建構器的「計算列數」與執行前影響評估都改用 `q_sub`。

## v0.59.0

**AI 工具（Claude Code / Codex / Cursor…）能透過 MCP 在你的 SSH 主機上執行指令：預設只能看，開了權限才能改，有風險的要你點頭。**

新功能：

- **MCP 的 SSH 主機工具**：`dbk mcp --ssh` 多兩支工具——`list_ssh_hosts` 列出側欄存好的 SSH 主機，`ssh_run` 在主機上執行一段指令，回傳輸出與結束碼。帳號、私鑰、跳板機照主機設定，密碼仍從系統金鑰圈取，設定檔裡沒有任何帳密。預設逾時 30 秒（上限 5 分鐘），輸出只留頭尾約 16 KB，一張大日誌不會把整段對話擠掉。
- **預設唯讀**：只放行 `ls`、`cat`、`df`、`ps`、`systemctl status`、`journalctl`、`docker ps / logs`、`kubectl get`、`git log` 這類查看指令；寫檔、`rm`、`sudo`、`find -exec`、`sed -i`、`curl -o` 這些在連線之前就擋下。
- **`--allow-ssh-exec` 才能改系統**，分級跟 App 終端機「AI 建議指令」的確認框是同一套規則：一般指令直接跑；有風險的（刪除、`sudo`、重啟服務、寫系統目錄、`curl | sh`…）先不執行，回傳原因與一組確認代碼，AI 要把原因告訴你、經你同意後才能帶代碼重送——代碼綁定那台主機和那條指令、15 分鐘內有效、只能用一次；`rm -rf /`、格式化磁碟、fork bomb 一律不給跑。
- **只信任你確認過的主機金鑰**：AI 不會替你信任一台新主機，第一次用之前先在 App 裡開一次那台主機的終端機、確認指紋。一次性密碼 / 互動式認證的主機沒有人可問，會明講用不了。
- **每條指令都留紀錄**：執行過的指令寫進「SSH 操作紀錄」，來源標示 MCP，指令裡的密碼換成 `***`。
- **MCP 設定對話框**多了「SSH 主機（終端機）」區塊：開關、勾選要開放的主機、是否允許會變更系統的指令；寫入前的確認會講明。HTTP 模式照樣能自選 port，SSH 選項一併帶上。

> 驗證：Rust 單元測試 711 項通過，其中用行程內的 SSH 測試伺服器端到端驗過：新主機被拒並附上指紋、信任後能執行、非零結束碼照常回報、大量輸出只留頭尾、逾時會中斷、操作紀錄來源是 MCP；完整功能版的 MCP 測試 44 項通過。指令分級的 Rust 版與前端用同一份 314 條案例互相釘住、密碼遮罩 55 條，兩邊結果完全一致。vitest 2595 項、tsc、eslint、vite build 通過；介面測試 MCP 設定與 SSH 操作紀錄 41 項通過。沒測到：還沒對真的 OpenSSH 伺服器、也還沒用真的 Claude Code / Codex 實際呼叫過 `ssh_run`。

## v0.58.0

**Ubuntu / Fedora 的 App 內更新不用再輸入密碼；macOS 也能在 App 裡直接更新。**

改進：

- **.deb / .rpm 更新不用輸入密碼**：按「立即更新」就下載、安裝、重新開啟，不再跳出輸入系統管理員密碼的視窗。套件裡多了一支只會做一件事的更新小幫手，搭配系統的 polkit 規則：坐在電腦前的使用者執行它不用密碼，遠端登入（例如 SSH）照樣要密碼。從舊版升到這一版的這一次，系統還是會要求輸入一次密碼（舊版還沒有小幫手），之後的更新就不用了。
- **小幫手不信任叫它的人**：因為不用密碼，這台電腦上任何程式都叫得動它，所以它只會把 DB Kit 升到 GitHub 上更新的正式版——不降版、不重裝同一版；安裝檔先複製到只有系統管理員寫得進去的地方，再自己向 GitHub 查一次大小與 SHA-256 比對；套件名稱要是 db-kit、版本要對得上才裝。
- **安裝更穩**：改用 apt-get / dnf 安裝，新版多出來的相依套件會自動補裝（以前 dpkg 會卡在裝一半）；Ubuntu 開機後背景自動更新正在跑時，會等它做完，不直接失敗。
- **macOS 的 App 內更新**：以前 macOS 只會開 Release 頁面。現在按「立即更新」：下載新版、對 GitHub 提供的 SHA-256、換掉原本的 DB Kit，再重新開啟，不用再自己下載 .dmg、拖進「應用程式」。DB Kit 所在的資料夾寫不進去（例如不是系統管理員帳號），或直接從 .dmg、「下載項目」打開的，仍然帶你到下載頁。
- Windows 不變：NSIS 安裝的照舊按一下就好；MSI 裝在 Program Files，Windows 會跳 UAC。

> 驗證：在 WSL 的 Ubuntu 22.04 經 pkexec 實測更新小幫手——從假的 0.57.4 升到真的 v0.57.5 .deb（用 GitHub 上的 SHA-256），4 秒裝好、舊檔換掉；10 種該拒絕的情況全部拒絕（降版、同一版、大小一樣但內容被改過、Release 裡沒有的檔、沒有的版本、相對路徑、版本號帶怪字元…），也確認真的 .rpm 裡的套件名稱是 db-kit。小幫手單元測試 5 項、clippy 通過；App 端 Rust 測試 11 項通過（新增 macOS 檔名挑選、.app 判斷、.app 替換、小幫手結束代碼）；介面測試 6 個更新對話框情境 31 項通過（.deb 不提密碼、沒有免密碼規則時才提、macOS 裝好重新開啟）；tsc、eslint 通過。沒測到：WSL 沒有 seat（螢幕 / 鍵盤），polkit 對「坐在電腦前」的免密碼判斷沒辦法在這裡觸發，改用暫時的規則代替；macOS 的更新還沒在真的 Mac 上跑過。

## v0.57.6

**Ubuntu 上 SSH 終端機的字距恢復正常，不再字字隔一大格。**

修正：

- **Ubuntu（中文環境）的 SSH 終端機、容器終端機字距太寬**：終端機字型寫的是「JetBrains Mono」，但 App 內嵌的那套字註冊名稱是「JetBrains Mono Variable」，等於沒用到；Ubuntu 沒裝 JetBrains Mono，WebKitGTK 就收下系統給的替代字——中文環境下是比例字 Noto Sans CJK TC。終端機拿它的「W」量格寬（約 0.86 個字寬），每個字都放進這麼寬的格子，看起來就是字字隔一大格。現在終端機直接用內嵌的 JetBrains Mono，Windows / macOS / Linux 的英數都是同一套字；中文照舊用系統字。
- 內嵌字型比終端機晚載入時，字型到了會重新量一次格寬，不會卡在備援字的寬度。

> 驗證：在 Docker 裡用 Ubuntu 24.04、繁體中文環境（zh_TW.UTF-8）、跟一般桌面相同的字型（Noto CJK / DejaVu / Ubuntu），以系統的 WebKitGTK（2.44.0 與 2.52.6，即 Tauri 在 Linux 用的那套）開 xterm 量測：修正前格寬 12px、字只有 8px 寬（14px 字級），跟截圖一樣字字隔一大格；修正後格寬 8px、跟實際字寬一致，兩個版本都一樣。Playwright 的 WebKit 與 Chromium 也確認修正後格寬等於字寬。vitest 新增 xtermFont 5 項（字型排第一的是 fonts.css 實際註冊的名稱、字型晚到會重量、卸載後不再碰終端），全部 2223 項通過；介面測試 SSH / SFTP / Docker 28 個情境 255 項通過；tsc、eslint 通過。沒測到：還沒在真的 Ubuntu 桌面上的 App 裡看過。

## v0.57.5

**Ubuntu / macOS 上 SSH 終端機的複製貼上修好；Linux 也能在 App 裡直接更新（AppImage / .deb / .rpm）。**

修正：

- **Ubuntu 上 SSH 終端機貼上跳「無法讀取剪貼簿」、複製沒反應**：終端機的 Ctrl+Shift+V / Ctrl+Shift+C、右鍵貼上、選取即複製原本用 webview 的剪貼簿介面，Linux 的 WebKitGTK 一律拒絕讀取，有的版本連這個介面都沒有，複製就安靜地什麼都沒做。現在改由 App 後端讀寫系統剪貼簿（跟遠端桌面的剪貼簿同步同一套）。Linux 上複製的文字由 App 一直供應著，切到別的程式照樣貼得到；關閉 App 時交給系統的剪貼簿管理員。
- **macOS 貼上要多點一次「貼上」、有些「複製」沒進剪貼簿**：同一個原因。macOS 的 webview 讀剪貼簿時會在游標旁跳出「貼上」小選單要你再點一下；寫入只能在按下的當下，像「複製建表 SQL」「複製公鑰」這種要先向後端拿資料的，拿回來時已經過了那一刻而被拒。一併改走後端。
- 資料格的 Ctrl+V 貼上、SSH 操作紀錄的複製、容器終端機的選取即複製也一起改。

改進：

- **Linux 的 App 內更新**：以前 Linux 只會開 Release 頁面讓你自己下載。現在按「立即更新」：AppImage 直接把新版換到原本那個檔；.deb / .rpm 由系統跳出輸入系統管理員密碼的視窗（pkexec），用 dpkg / rpm 安裝；裝好自動重新開啟。下載一樣要對得上 GitHub 提供的 SHA-256、斷線會續傳。macOS 維持開 Release 頁面。

> 驗證：介面測試新增 ssh-terminal-clipboard 7 項（模擬 Ubuntu 的 webview 沒有剪貼簿介面：Ctrl+Shift+V 與右鍵「貼上」貼得進去、多行內容照樣先確認、Ctrl+Shift+C 寫得進剪貼簿、後端也讀不到時提示）與 update-dialog-linux 6 項（.deb：先提醒會要求系統管理員密碼、等密碼時顯示正在安裝、裝好告知即將重新開啟）；用修正前的終端機程式跑剪貼簿情境全部失敗（跳出「無法讀取剪貼簿」，跟 Ubuntu 上看到的一樣）。全部介面測試 106 個情境 943 項通過，vitest 2218 項通過，tsc、eslint 通過。Rust 新增單元測試：Release 檔名挑選（AppImage / .deb / .rpm、ARM）、從 `APPIMAGE` / dpkg / rpm 判斷安裝方式、原地替換 AppImage、pkexec 的結束代碼，以及要 X server 的剪貼簿互通測試（App 複製 ↔ xclip）；照 Tauri 2.11.3 原始碼確認重新啟動時 AppImage 會開換好的那個檔、.deb / .rpm 開的是新裝的 `/usr/bin/db-kit`。沒測到：這台 Windows 沒有 Rust 工具鏈，Docker 裡的 Linux 編譯卡在下載 crate 沒跑完，Rust 這次以 GitHub Actions 四個平台的打包當編譯檢查，上面的 Rust 測試還沒實際跑過；也還沒在真的 Ubuntu / macOS 桌面上試複製貼上與更新（pkexec 跳出密碼視窗、AppImage 換檔後重開）。

## v0.57.4

**RustDesk 在對方的登入 / 鎖定畫面打得出 `@` 這類要按 Shift 的字；虛擬鍵盤的 CapsLock 改成跟作業系統連動。**

修正：

- **Shift+2 在對方變成 `2`、Shift+A 變成 `a`**：本機用微軟注音 / 拼音輸入法時，單按 Shift 是它切中英的鍵，遠端畫面收不到 Shift 的按下 / 放開，只收到 2；「對應」鍵盤模式只照按鍵位置送，對方就打出 2。現在每送一個一般鍵之前，先讓對方按著的 Shift / Ctrl / Alt / Win 跟這個鍵的狀態一致：少按的補按、該放開卻沒收到放開的補放。（官方用戶端從系統層收鍵，不經過輸入法，所以沒有這個問題。）

改進：

- **虛擬鍵盤的 CapsLock 跟作業系統連動（Windows）**：以前按虛擬鍵盤的 CapsLock 只切對方的，下一個字母又被本機的 CapsLock 狀態蓋回去，大小寫看起來沒變。現在按它是切換本機 Windows 的 CapsLock，對方跟著變；CapsLock 開著時這顆標亮，字母照 CapsLock 與 Shift 顯示大寫 / 小寫，用實體鍵盤切換也會跟上。macOS / Linux 維持只切對方的。

> 驗證：單元測試新增「Shift 被輸入法吃掉時補按 / 補放、左右 Shift、AltGr 不動」，6 項全過；介面測試 rd-rustdesk-keyboard 新增 4 項（模擬 Shift 的按下 / 放開被吃掉時送出 `Shift↓ 2↓ 2↑ Shift↑ A↓ A↑`、CapsLock 關著顯示小寫、按 CapsLock 呼叫切換本機的 CapsLock 並標亮變大寫、不再直接送 CapsLock 掃描碼），遠端桌面相關情境 10 個 175 項全過；tsc、eslint 通過；新的 Windows 指令用同版本的 windows crate 單獨編譯通過。對方那邊的處理照官方伺服端原始碼核對過（Ubuntu Wayland 的 uinput 也正確處理 Shift），Docker 裡的 RustDesk 對方原本就打得出 `@`。沒測到：真的在注音輸入法下重現 Shift 被吃掉（推論自輸入法行為，要等這版在實機上確認），以及打包後實際切換 CapsLock（沒在這台執行，免得動到使用者的鍵盤狀態）。

## v0.57.3

**Linux AppImage 補上應用程式圖示 `.DirIcon`，讓 AppImage 目錄與 AppImage 管理工具能正確辨識。**

修正：

- **AppImage 缺 `.DirIcon`**：以前的 AppImage 裡，`.DirIcon` 與根目錄的 `.desktop` 都是指向打包機絕對路徑的連結，AppImage 在別台機器掛載後連結斷掉，AppImage 目錄（appimage.github.io）的收錄測試回報「.DirIcon is missing」，AppImage 管理工具也抓不到圖示。打包工具 Tauri CLI 從 2.11.3 升到 2.11.5（2.11.4 起改為相對連結），App 本身的程式沒有改動。

> 驗證：Tauri CLI 2.11.4 的更新紀錄列有這項修正（tauri-apps/tauri#15596）；本機 `tauri --version` 為 2.11.5，在乾淨的 worktree 用 `npm ci` 從 lock 檔安裝成功。沒測到：這台 Windows 不能打包 Linux，新的 AppImage 裡有沒有 `.DirIcon` 要等這次 release 打包後由 AppImage 目錄的測試確認。

## v0.57.2

**RustDesk 剪貼簿同步補齊：本機一複製就送到對方，不必先點回遠端畫面；也修好「再複製同一段文字卻沒送過去」。**

修正：

- **本機複製的文字要等點回遠端畫面才送**：以前只在遠端畫面重新拿到焦點時檢查本機剪貼簿，畫面一直有焦點、或在別的程式複製後直接在遠端貼上，對方拿到的還是舊內容。現在連線中本機剪貼簿一變就送給對方（跟 RustDesk 官方用戶端一樣）。Windows 每半秒看剪貼簿的變更序號，有變才打開剪貼簿讀，不會擋到別的程式；macOS / Linux 每秒讀一次文字比對。主機的「同步剪貼簿」關掉就不送。
- **再複製同一段文字沒有送出**：防止來回彈跳的檢查同時記著「最後送出的」和「最後從對方拿到的」，送過 A、對方複製了 B、本機再複製 A 時，A 被當成已經送過，對方貼上還是 B。現在只記兩邊目前共同的那段文字。
- 讀本機剪貼簿改在背景執行緒，剪貼簿被別的程式占著時介面不會卡住。

> 驗證：介面測試 rd-rustdesk-toolbar 新增 6 項（不必回到畫面就送、序號沒變不讀剪貼簿、對方的文字寫進本機後不回送、對方複製過別的之後本機再複製同一段照樣送、關掉同步不送、再打開送出目前內容），36 項全過；用修正前的程式跑同一個情境失敗 3 項。遠端桌面相關情境 18 個 221 項通過；tsc 通過。在這台 Windows 實測 `GetClipboardSequenceNumber`：沒複製時序號不變、每次寫入都變、讀取不會改變序號。Rust 在 Windows（GNU）與 Linux（Docker）以 gui feature 編譯通過。沒測到：打包後的 App 對真的 RustDesk 對方實機（連線元件沒有改動，剪貼簿兩個方向先前已對 Docker 裡的 RustDesk 1.4.9 實測過），以及 macOS / Linux 本機的每秒讀取。

## v0.57.1

**MCP 對真實資料庫與真實 AI 工具實測後的修正，並重拍全部文件截圖。**

修正：

- **PostgreSQL 指定 schema 時，`run_query` / `explain_query` 讀錯 schema**：工具的 `database` 對 PG 是 schema，但查詢走連線池預設的 `search_path`（只有 `public`），沒寫 schema 的表名會找不到；寫入工具（走審查並執行）卻有切 schema，造成「寫進 A、讀 public」。現在查詢與執行計畫一律在同一條連線先 `SET search_path TO "<schema>", public`（與 GUI 查詢編輯器同一招）。GUI 的 AI 助手共用同一份工具，一起修好。

文件：

- 全部文件截圖以 v0.57 介面重拍（資料格、查詢編輯器、結構比對、審查並執行、sp-test、MCP 等 33 張）。
- MCP 使用指南（中英）補上實測過的用戶端，以及 `codex exec` 非互動模式下 MCP 工具呼叫需要核准的說明。

> 驗證：MCP 對 docker 的 MySQL 8.4 / PostgreSQL 16 / SQL Server 2022 各跑 15 項（列表、DDL、程序、執行計畫、建表 → 插入 → 有 WHERE 的更新 → 讀回、無 WHERE 刪除被擋、`--allow-destructive` 才能 DROP、回滾腳本 12 份落地）全數通過；安裝包內的 `dbk.exe` 跑 stdio / HTTP / config·install 冒煙 20 項通過；真實 Claude Code（`claude -p`）經 MCP 答出表名、列數與主鍵定義，與資料庫一致；Codex 握手與工具呼叫正常；Rust `dbtools` 單元測試（新增 search_path 前綴）通過；本機 `tauri build` 打包成功。

## v0.57.0

**日常 SQL 的手感補齊：大結果集、取消、預覽、執行 SQL 檔、更多引擎的計畫與監控，還有連線的網路路徑；`dbk mcp` 也長大成能直接交給 AI 工具的 MCP 伺服器。**

查詢與資料格

- **列虛擬化**：查詢結果不再只畫前 2,000 列，已取回的列全部捲得到；資料表每頁可到 5,000 列。鍵盤導覽（Ctrl+End、PageDown…）會把目標列捲進來——資料表格原本按方向鍵不會捲動，一併補上。
- **取消查詢擴到 SQL Server / Oracle / SQLite**：SQL Server 記下 `@@SPID`、用專屬連線送 `KILL`（被 KILL 的連線還池時由連線池的檢查淘汰）；Oracle 用 `OCIBreak`（連線保留）；SQLite 用 progress handler 中斷。原本只有 MySQL / PostgreSQL。
- **預覽影響列**（查詢工具列「更多 → 預覽影響列…」）：UPDATE / DELETE / 帶鍵 INSERT 先改成唯讀 SELECT，列出影響列數與最多 200 列實際資料。不執行、不送 AI；與審查並執行共用同一套分析，看完可一鍵轉交。
- **參數**：除了 `:name`，也認 `${name}`、`#{name}`（MyBatis，可帶 `,jdbcType=…`）與 `?` 位置參數（PostgreSQL 除外，`?` 是 JSONB 運算子）。`@name` 刻意不認——那是 SQL Server / MySQL 的變數。
- **語意診斷**：DML 裡找不到的表、`別名.欄位` 不存在時畫黃線（依已載入的結構；CTE、暫存表、表函式、`EXTRACT(… FROM …)`、系統目錄等一律不判，寧可漏報）。
- **JOIN 條件補全**：游標停在 `JOIN 表 別名 ON` 之後，依外鍵提示 `c.customer_id = o.customer_id`；沒有外鍵時依欄名推測並標明。
- **儲存格檢視器**：JSON 樹（點節點複製 JSONPath）、十六進位傾印（看得到不可見字元、BOM）、圖片預覽（data URL、base64、完整 0x 二進位）。
- **視覺化解釋**擴到 SQLite（`EXPLAIN QUERY PLAN`，標出全表掃描）與 SQL Server（`SHOWPLAN_XML` 估計計畫，不執行查詢）。

資料與結構

- **執行 SQL 檔**（資料庫右鍵）：整份檔案在同一條專屬連線上逐句執行，`USE` / `SET` / 交易 / 暫存表跨句有效；認 MySQL `DELIMITER` 與 SQL Server `GO`，略過 psql 指令行，pg_dump 的 `COPY … FROM stdin` 開跑前擋下並說明改用 `--inserts`。遇錯即停或繼續、錯誤附行號、可取消。
- **匯入 JSON**：物件陣列、NDJSON、`{"data": [...]}` 都吃；null 與缺鍵一律寫 NULL（不受「空欄位視為 NULL」影響）。
- **資料比對回到 GUI**（資料表右鍵「資料比對…」）：與 `dbk compare data` 同一個引擎，列出新增 / 更新 / 刪除樣本並產生同步 SQL；只產生不套用，送到目標的查詢編輯器再執行。
- **結構比對**：選項「偵測欄位改名」把一刪一增、型別相同且配對唯一的欄位改成 `RENAME COLUMN`（SQL Server 用 `sp_rename`），保留資料；同步腳本可「審查並執行（含回滾）…」，交給審查並執行逐句備份、先寫好 `rollback.sql`。
- **ER 圖匯出 SVG / PNG**：由模型與目前佈局組出獨立向量圖，裁到內容範圍、固定淺底。
- **處理程序清單**擴到 SQL Server（附 `blocked_by`）與 Oracle（`sid,serial#`）。

連線與安全

- **從其他工具匯入連線**：DBeaver 的 `data-sources.json`、DataGrip 的 `dataSources.xml`（可連同 `.local.xml`）、`.ncx` 連線檔。只匯入位置、帳號與 SSH 通道，**不匯入密碼**。
- **SSH 跳板主機**：資料庫連線的 SSH 通道可經由一台已存的 SSH 主機（帳密用那台存的，可多層）。
- **SOCKS5 / HTTP Proxy**：不用 SSH 時可經 proxy 連資料庫（本地轉發埠，driver 不必改）；proxy 密碼存 keychain。
- **唯讀連線暫時解鎖 1 / 5 分鐘**：只在記憶體，到時自動鎖回、重開 App 一律唯讀。**正式環境**連線的資料格寫入（套用變更、新增列、查詢結果就地編輯）也要確認。

AI 工具整合（MCP）

`dbk mcp` 原本只綁一條連線、一律唯讀、只走 stdio，而且要自己去各家 AI 工具的設定檔裡手打一行。這一版把它變成能直接交給 Claude Code / Codex / Cursor / VS Code 日常使用的伺服器。完整說明見 [`docs/mcp.md`](./docs/mcp.md)。

- **多連線模式**：`dbk mcp` 不指定連線時開放全部已存連線（`--connections` 白名單），工具多一個 `connection` 參數，AI 先 `list_connections` 再挑；用到哪條才連哪條。只列 dbk 支援的種類，標出正式環境與可寫入的連線。
- **寫入（`--allow-write`）走審查並執行**：`preview_write` 逐句估影響列數、回滾能力與風險，回一組審查代碼；`execute_write` 只收代碼、執行伺服器端保存的那份 SQL（模型不可能預覽一段、執行另一段），前像、`rollback.sql` 與報告寫到 `--out`。高破壞語句要 `--allow-destructive`、正式環境要 `--allow-prod`，無法完整回滾時模型必須明示 `acknowledge_incomplete`。代碼 15 分鐘失效、只能用一次。
- **更多唯讀工具**：`list_routines`、`get_ddl`（表 / 視圖 / 程序 / 函式 / 觸發器）、`compare_schema`（兩個庫、可跨連線，附同步 DDL，只產生不執行）。
- **HTTP 傳輸**（`--http 127.0.0.1:8765`）：MCP Streamable HTTP，手刻不拉框架。Bearer 權杖（`--token` / `DBKIT_MCP_TOKEN`，常數時間比對）、聽非本機位址沒權杖拒絕啟動、`Origin` 只收本機來源且不回 CORS（擋 DNS rebinding）、`Mcp-Session-Id`、keep-alive、chunked 本文、只收 SSE 的用戶端回單一 SSE 事件。
- **`dbk mcp config` / `install`**：產生或寫入 Claude Code、Codex、Cursor、VS Code、Claude Desktop、Windsurf 的設定（使用者層或 `--project` 專案層）。只動自己那一項、保留其他設定與鍵序，先備份成 `.dbkit-bak` 再整檔替換；含註解的 JSONC 不硬改。設定檔不放帳密：只接受已存連線（寫入連線 id）。
- **GUI「MCP 設定」對話框**：連線右鍵「接到 AI 工具（MCP）…」或設定頁「設定 MCP…」。選連線範圍、權限、AI 工具與連線方式，即時預覽片段，一鍵寫入 / 更新 / 移除；也能在背景啟動本機 HTTP 伺服器（權杖以環境變數交給 dbk、App 結束時一起關閉，選項改了會提示重啟）。

修正：

- PostgreSQL 連線在沒給 `-d` 時，`dbk mcp` 把連線的資料庫名當成 schema 用（工具的 `database` 對 PG 是 schema），列表會是空的。現在沒給 `-d` 就不預設，模型會先 `list_databases`。

> 驗證（合併後）：Rust `cargo test --no-default-features --lib` 693 項、GUI 組態 `cargo check --lib`、前端 vitest 2217 項、tsc、eslint、`i18n:scan` en / zh-CN 100% 通過；MCP 另以實際 `dbk` 對 stdio、HTTP（401 / 403 / 202 / session）、`config` / `install` 跑 20 項冒煙檢查（含對 SQLite 實檔的預覽 → 執行 → 回滾腳本落地），介面測試 `mcp-setup` 15 項、900×640 與 1280×800 版面巡檢 0 筆；本機 `tauri build` 打包成功。
>
> 沒測到：真實 AI 工具（Claude Code / Codex / Cursor…）實際連上、打包後的 App 實機背景 HTTP 伺服器、MySQL / PostgreSQL / SQL Server 上的寫入工具（核心與 `dbk run` 共用，已有各引擎整合測試）。

## v0.56.0

**預存程序整合測試變得好上手**。v0.5x 的引擎（情境、自動 rollback、副作用快照、基線、跨引擎差分）早就齊了，但要用它得先手寫一份 JSON、跑完只看得到紅綠與差異表——看不到程序「實際回了什麼」，期望值只能自己猜；錯誤分支有哪些也要自己讀程序本文找。這一版把「從零到第一個綠燈」的路補起來，UI 與 CLI 兩邊都有。

- **從程序產生骨架**：程序右鍵 →「整合測試…」→「新檔」，或 `dbk sp-test init <程序> -o tests/`。盤點程序讀寫到的表與它們的**外鍵父表**、依外鍵順序各灌一列（自動編號寫 `>>符號`、外鍵欄引用父表的符號、必填欄填型別樣本值）；參數名對得上符號就引用、OUT 參數擷取成符號；程序本文裡每個 `THROW` / `RAISERROR` / `SIGNAL` / `RAISE EXCEPTION` 各一個帶 `expect_error` 的錯誤情境（先 `skip`，改好參數再打開）。產生出來的檔案打開就能跑——整合測試在三個引擎上對 `usp_place_order` / `usp_cancel_order` / `usp_adjust_credit` 驗過。PostgreSQL 的 `GENERATED BY DEFAULT AS IDENTITY` 也認得是自動編號。
- **結果看得到每一步的實際輸出**：展開情境先列步驟（✓ / ⚠ 預期中的錯誤 / ✗；標出來自哪個 fixture、呼叫的程序或 SQL；一行摘要「結果集 1 列 · orders +1 · products ~1」），點一步展開完整的結果集、OUT 參數與每張表的副作用前後像。
- **採用實際值**：輸出是對的，一鍵寫成那一步的期望（結果集、OUT、副作用數量；出錯的步驟寫成 `expect_error`）。自動編號 / 時間預設值欄對得到符號就寫 `<<符號`、對不到就略過；OUT 一律寫字面值（它多半同時被 `>>sym` 擷取，寫成 `<<sym` 會變成永遠通過）。fixture 的步驟、有 cases 的情境、差分模式不提供，避免改到共用的東西。
- **摘要列與重跑**：結果分頁頂端依判定計數（滑鼠移上去有說明），「只看未通過」、「重跑未通過」，每個情境旁的 ↻ 只重跑那一個（有 case 時只重跑那個 case），結果併回原報表。
- **插入範例**：8 種情境骨架（正常流程、預期錯誤、OUT 參數、資料驅動、業務流程、不變量、不准動其他表、前後比對），接在檔案最後、沿用既有 fixture 與程序名。
- **說明面板**：三步上手、目前模式的說明、符號速查，以及**目前設定對應的 `dbk sp-test` 指令**（工具列的「CLI」按鈕直接複製）——在 UI 試好的設定原樣搬進 CI。對話框改成固定高度，編輯器不再只剩幾行。
- **CLI**：新增 `dbk sp-test init`（同上）與 `dbk sp-test list`（不連線列出展開後的情境 `id/case`、步驟數、標籤、略過原因）；`--only` 可寫 `id/case` 只跑某個 case（GUI 的單一重跑也走這條）；`validate` 有錯時的訊息從「N 個情境未通過」改成「N 個測試檔有誤」。
- **8 份可執行的範例**（`examples/sp-test/`）：正常流程與副作用、錯誤分支、OUT 參數、資料驅動、多結果集、不變量與前後比對、比對選項 / 標籤 / 略過、差分抓移植錯誤。整合測試每次在 SQL Server / PostgreSQL / MySQL 上把它們全跑一遍（差分三種組合），08 必須在 SQL Server ↔ PostgreSQL 報 `mismatch` 並指到 `products`。
- **使用指南重寫**（`docs/sp-test.md` / `.en.md`）：一分鐘看懂（流程圖）、五分鐘跑範例、UI 逐步操作（4 張新截圖）、CLI 流程與失敗輸出長相、GitHub Actions 範例、8 個範例逐一說明、判定與差異種類對照表、常見問題。

修正：

- `dbk --lang en` 在 debug build 會因 16 條 CLI help 沒有英文譯文而 panic（release build 則顯示中文）：譯文補齊，並新增單元測試把整棵 command 樹的 help 在英文下走一遍。
- sp-test 的 Markdown 報表（CLI 輸出、匯出報表）標題與表頭在英文介面下仍是中文。
- 範例選單在對話框裡沒有背景色、且會被對話框裁掉：改成 portal 浮在最上層。

> 驗證：前端單元測試 2174 項（新增 spTestModel：採用實際值含真實 MySQL 輸出、插入範例、CLI 指令、報表合併）、tsc、eslint、vite build 通過；Rust `cargo test --no-default-features --lib` 646 項；三引擎整合測試 11 項（新增範例全綠、範例差分、骨架可直接跑）對 docker 的 SQL Server 2022 / PostgreSQL 16 / MySQL 8.4 通過；`dbk sp-test` init / list / validate / run（`--only id/case`）/ record / golden / diff 對三個容器實跑；介面測試 `sp-test-dialog` / `sp-test-from-routine` 28 項檢查通過。
>
> 沒測到：打包後的 App 實機、AI 產生情境對真實 AI 供應商。

## v0.55.0

**結構比對的操作重做**。v0.30 把引擎搬進 Rust 之後，對話框本身還是「左邊一條平的清單、右邊一段腳本」：物件清單與同步腳本彼此不知道對方存在，想略過某張表只能到腳本裡逐句找；狀態篩選藏在下拉；按錯方向要關掉重開；比對選項（忽略大小寫 / 註解 / 預設值）後端早就有、介面沒露出；DDL 並排只有整行紅綠，一行改了一個長度也得自己逐字找。這一版對照 Redgate SQL Compare、Navicat 結構同步與 dbForge Schema Compare 的操作模式，把這幾件事補上。

- **物件勾選驅動同步腳本**。結果清單每一列前面多一格勾選框（相同的物件沒有），勾掉一張表，屬於它的語句在腳本面板一起熄掉並標「已排除」；分組標題的三態勾選框可整組包含 / 排除。語句歸屬靠 `statementOwner`：語句的 `object` 是 `table` 或 `table.child`，但 SQL Server 的表名本身帶 schema（`sales.orders`），所以不是切第一個點，而是在同類型的列裡找最長前綴；視圖 / 程序只在同類型裡找，同名的表與視圖分得開。存的是「排除集」而不是「包含集」——重新比對後新冒出來的物件預設就是包含。
- **狀態晶片取代下拉＋「隱藏相同」**。有差異 / 僅來源有 / 僅目標有 / 相同四顆晶片各帶數量、可多選，預設不看相同；選擇存 localStorage，壞值退回預設（全藏會讓清單看起來像比對失敗）。清單依資料表 / 視圖 / 程序分組、可收合，分組數量寫成「可見 / 總數」；進行中的列不受晶片影響，比對跑到一半看得到它在跑。
- **每列有差異摘要**：有差異的表直接顯示「欄 +1 ~1 · 索引 +1」，僅一側有的顯示同步會產生的動作（CREATE / DROP），只有 DDL 文字不同的標 DDL——不必逐一點進去。
- **來源 ⇄ 目標一鍵對調**，整庫與單表兩個對話框都有。以前 FAQ 寫的是「重開對話框換邊」。
- **比對選項露出到工具列**：忽略名稱大小寫、忽略註解、忽略預設值、索引 / 外鍵以定義配對，以及比對範圍（視圖、程序）。存 localStorage；改了選項而還沒重新比對時畫面會提醒，按鈕上的徽章是與預設不同的項數。面板的 Esc 攔在 capture 階段，才不會連對話框一起關掉。
- **drill-in 可直接跳上一個 / 下一個物件**（依目前的篩選與收合順序），清單支援鍵盤：↑↓ 移動、Home / End、空白鍵切換包含、← 或 Backspace 回彙總。左欄寬度可拖——分隔線沿用 `ui/resizable` 的 `useResizable` + `Splitter`，側欄 / 編輯器與這裡共用同一份。
- **DDL 並排檢視重做**：兩側行號、字詞級標示（`varchar(50)` → `varchar(200)` 只打亮 `50` / `200`；相同 token 佔比低於 0.4 視為整行重寫，退回整行上色）、「只看差異」摺疊相同行（前後各留 3 行，≤ 2 行不值得摺，可逐段展開）、上一處 / 下一處差異導覽與計數。屬性檢視的變更列同樣只打亮真正不同的片段。
- **套用同步後自動重新比對**，舊結果留在畫面上直到新結果到手，不再閃回空狀態；drill-in 以 run 序號為 key，重新比對後細節跟著換。清單標題多了「重選資料表」，不必關掉重開。

> 驗證：前端單元測試 2158 項（新增 token diff / 相似度、差異摘要、狀態篩選與選項解析、語句歸屬含 SQL Server schema 前綴、行號 / 差異段 / 摺疊）、tsc、eslint、vite build 通過；`i18n:scan` en / zh-CN 維持 100%、沒有幽靈 key；介面測試全套 820 項檢查通過（compare-dialogs-open 新增晶片、物件勾選 ↔ 腳本、徽章、drill-in 導覽、DDL 檢視器、換方向、選項面板的斷言）。結構比對使用指南與 README 截圖同步重拍。
>
> 沒測到：打包後的 App 實機、對真實資料庫跑整庫比對再套用同步。

## v0.54.1

**AI 對話的文字可以框選複製；Docker / Registry / Harbor 的新增連線不再出現多餘的連線字串欄；macOS 第一次開啟的步驟寫清楚了。**

- **AI 對話可以選取文字**：自己送出的訊息和 AI 的回答都能用滑鼠框選、複製（以前只有程式碼區塊可以）。
- **新增 / 編輯連線**：選定 Docker、Docker Registry、Harbor 或外部 gateway 之後，不再顯示「連線字串」欄——這些類型的位址就是主機欄那一個，多一欄只會重複又誤導（提示文字還寫著 postgresql://）。還在選類型時照常顯示，貼任何連線字串都能自動選好類型。
- **macOS 安裝說明**（README 與 Release 頁面的下載說明）：
  - 第一次開啟被擋時按「完成」，不要丟到垃圾桶；到「系統設定 → 隱私權與安全性」按「強制打開」，再輸入 Mac 管理員帳號的密碼（不是 Apple ID 密碼）。
  - 「強制打開」只在被擋後約一小時內出現，沒看到就先再開一次 App。
  - 也可以在終端機用一行 `xattr -dr com.apple.quarantine "/Applications/DB Kit.app"` 移除隔離標記。

> 驗證：前端單元測試 2143 項、tsc、eslint、vite build 通過；介面測試 16 個情境（120 + 20 項檢查）通過：Docker / Kubernetes 連線對話框、Docker / Kubernetes 一鍵建資料庫連線、Registry / Harbor、SSH / FTP / 遠端桌面的連線字串貼上與跳板機、AI 助理與 AI 函式庫。
>
> 沒測到：打包後的 App 實機、macOS 上實際照新步驟操作一次。

## v0.54.0

**VNC 支援 VeNCrypt 加密：伺服器（TigerVNC、QEMU、libvirt）有提供時改走 TLS，畫面、鍵盤與 VNC 密碼不再明文傳送。**

- 匿名 TLS（TLSNone / TLSVnc / TLSPlain，TigerVNC 的預設）：有加密，但沒有憑證可以確認伺服器身分，分頁會標「未驗證伺服器」。
- X509 憑證 TLS（X509None / X509Vnc / X509Plain）：憑證跟 RDP 一樣第一次連線時確認並記住，之後變了會警告——都在送出密碼之前。
- 「自動」：伺服器同時提供 VeNCrypt 和 VNC 密碼時優先走加密，X509 優先於匿名 TLS；匿名 TLS 跟舊伺服器談不攏時，改用不加密的方式再連一次。
- 主機設定多了「VeNCrypt 加密（TLS）」，選了就一定要加密；「VeNCrypt 帳號 + 密碼」在伺服器有 TLS 時也會套用。
- 連線字串裡的 `SecurityType=TLSVnc`、`X509None` 這類寫法會對應到「VeNCrypt 加密（TLS）」。

> 驗證：
> - Rust 遠端桌面單元測試 103 項（新增 TLS 金鑰推導的公開測試向量、加解密往返與竄改 / 重送偵測、握手訊息解析、子型別挑選與重連規則）；對 Docker 裡的 TigerVNC 跑整合測試 10 項（匿名 TLS + 密碼、免認證、密碼錯誤、指定 VNC 密碼時不走 TLS、X509 首次記住 / 再連不問 / 變更警告 / 拒絕後取消、經 TLS 轉送畫面），另外測過只開 AES-128 的伺服器。
> - 前端單元測試 2143 項、tsc、vite build 通過；介面測試新增 rd-vnc-encryption，遠端桌面介面情境 16 個（201 項檢查）全部通過。
>
> 沒測到：打包後的 App 實機、QEMU / libvirt 的 VeNCrypt TLS。

## v0.53.0

**RustDesk 連線的畫面與游標：游標會變成對方電腦上的形狀，可以自訂縮放比例，真彩模式讓細字不再糊，還能截圖、跟著對方切換螢幕。**

- **游標跟對方一樣**：畫面上的游標會換成對方電腦上當下的形狀（輸入文字的 I 形、調整大小的箭頭、手指…），並照畫面縮放的比例放大縮小。
- **顯示對方游標**（顯示設定）：對方那邊有人在動滑鼠時，畫面上會顯示對方游標的位置；自己一動滑鼠就換回自己的游標。
- **自訂縮放**（顯示設定 → 檢視方式）：輸入 10–400% 的比例，畫面比分頁大時可以捲動，滾輪先用來捲動畫面（按住 Shift 才送給對方）。
- **真彩（4:4:4）**（顯示設定，在編碼底下）：顏色不再壓縮取樣，細字和彩色文字的邊緣清楚很多，代價是多用一些頻寬。這台電腦解得了才會出現這個選項，對方的 RustDesk 也要支援。
- **跟著對方切換螢幕**（對方有兩個以上螢幕時才有）：「跟著對方游標切換螢幕」「跟著對方焦點視窗切換螢幕」——對方的游標或正在用的視窗移到另一個螢幕時，這邊自動切過去（一次看一個螢幕時）。
- **滑鼠滾輪反向**（顯示設定）。
- **截圖**（動作選單）：請對方擷取正在看的那個螢幕，拿到的是對方螢幕的原始畫質，不是這邊看到的壓縮畫面；存成 PNG 放在「圖片 / db-kit」，「動作」選單可以打開資料夾。對方的 RustDesk 太舊不支援時，20 秒後會提示。
- 這些設定都會存回這台主機，下次連同一台照舊；快速連線的只記在這個分頁。

> 驗證：
> - 前端單元測試 2143 項（新增：畫面 profile 判斷、游標縮放與熱點、縮放比例範圍、真彩條件、偏好存讀）、tsc、eslint；RustDesk 連線元件單元測試 49 項（新增游標圖解壓縮與大小檢查、截圖回覆、真彩與游標選項的指令）。
> - 對 Docker 裡的 RustDesk 1.4.9 Linux 被控端實測：收到游標圖（16×16、熱點正確）；截圖拿回 PNG；開真彩後對方送來的畫面變成 4:4:4（VP9 profile 1），而且這種畫面要用 4:4:4 的解碼設定才解得開、用一般設定會失敗——所以解碼器會看關鍵畫面自動換設定。
> - 介面測試新增 rd-rustdesk-display 21 項（自訂縮放的大小與點擊座標、游標圖照比例縮放與熱點、用編號換回之前的游標、壞的游標圖不理、對方游標的位置與本機一動就換回、跟著對方切螢幕、真彩、滾輪反向、截圖存檔與失敗原因、開啟截圖資料夾）；遠端桌面情境 17 個共 210 項通過；900×640 與 1280×800 版面巡檢沒有新的問題。
>
> 沒測到：打包後的 App 實機、Windows / macOS 對方、對方那邊真的有人移動游標時的位置（Docker 被控端沒有人在操作，只用模擬事件驗）、AV1 的真彩。

## v0.52.0

**SSH 多了操作紀錄：在終端機執行過的指令、SFTP / FTP 的檔案動作、連線與斷線都會記下來，可以查、可以匯出——密碼不會被記。**

- **記什麼**：
  - 終端機執行的每一條指令：鍵盤打的、貼上的、命令列輸入條和 AI 送出的，連同時間、主機、帳號、當時所在的資料夾。
  - 檔案面板的上傳、下載、刪除、改名、建資料夾、改權限、編輯存檔，成功或失敗都記；SFTP 獨立視窗裡做的也記得到。
  - 連線、斷線（含原因）與登入失敗。
- **密碼不記**：
  - 指令是按下 Enter 時從畫面上讀的，不是記鍵盤——在 `sudo`、`passwd`、`mysql -p` 這類密碼提示下打的字不會回顯，所以讀不到。
  - 終端機停在密碼提示時，用命令列輸入條送出的字不記，也不會再進輸入條的歷史（以前會）。
  - 直接寫在指令裡的密碼換成 `***`：`mysql -p密碼`、`--password=`、`PGPASSWORD=`、網址裡的帳密、`curl -u`、`Authorization` 標頭、`sshpass -p`、`echo 密碼 | sudo -S`，以及長得像 GitHub / GitLab / AWS 金鑰的字串。
  - 以空白開頭的指令不記（同 shell 的 ignorespace 習慣），刻意不想留紀錄時用。
  - 「記錄工作階段」存下來的記錄檔也套同一套遮罩。
  - 全螢幕程式（vim、less、top）裡按的鍵不算指令。
- **查詢**：「SSH 操作紀錄」視窗可依時間（今天 / 7 / 30 / 90 天 / 全部）、主機、種類（指令 / 檔案 / 連線）、關鍵字篩選，指令一鍵複製，也能匯出 CSV。從終端機狀態列的時鐘圖示（只看這台）、側欄主機右鍵「操作紀錄…」、SSH 區塊標題、設定都打得開。
- **設定**：設定 → SSH 終端機 →「記錄 SSH 操作」可以關掉；保留 30 / 90 / 180 / 365 天或永久（預設 90 天，過期的自動刪）。紀錄是設定目錄裡 `ssh-oplog` 資料夾的 JSONL 檔，一天一個。

> 驗證：
> - 前端單元測試 2136 項（新增 95 項：密碼提示辨識、40 多種密碼寫法的遮罩與不該遮的寫法、幾萬字的長輸出不會拖慢、從畫面讀指令含自動折行與中文、終端機回報不算按鍵、CSV 匯出、工作階段記錄的遮罩）、tsc、eslint；後端 SSH 單元測試 84 項（新增操作紀錄的存讀、篩選、停用、依保留天數刪舊檔、連線對象上限）。
> - 介面測試新增 ssh-oplog 18 項：鍵盤與命令列輸入條的指令有記，sudo 密碼提示下打的密碼、在密碼提示上用輸入條送的字都沒進紀錄也沒進歷史，`-p密碼` 遮掉、空白開頭不記，狀態列開的視窗只列這台、種類與關鍵字篩選、關掉後不再記；既有 SSH / SFTP / FTP / VNC 情境全部通過，三種尺寸版面巡檢沒有問題。
>
> 沒測到：打包後的 App 實機、真的 SSH 伺服器（zsh / fish 等各種提示符、慢線路的回顯延遲）。

## v0.51.0

**VNC 分頁多了工具列：顯示設定、動作、截圖、錄影；虛擬鍵盤也能用了，「把剪貼簿文字送到遠端」會真的逐字打過去，斷線會自動連回來。**

- **顯示設定**（工具列的螢幕圖示）：
  - 檢視方式：縮放到分頁大小、遠端跟著調整解析度、原始大小（捲動）。選「遠端跟著調整解析度」而伺服器不支援改解析度時，畫面會縮放到整張看得到。
  - 畫質：最佳畫質 / 平衡 / 最佳反應速度（網路慢時選）。只有伺服器支援 Tight / JPEG 編碼時才有差別。
  - 只看不控制、同步剪貼簿、遠端沒有游標時顯示一個點。
  - 改了會存回這台主機的設定，下次連同一台照舊；快速連線的只記在這個分頁。
- **動作**（工具列的閃電圖示）：送出 Ctrl+Alt+Del、重新整理畫面（畫面花掉時向伺服器要一張完整的）。連到 QEMU / Proxmox 這類虛擬機主控台、伺服器支援電源操作時，多了重新開機、關機、強制重設，按了會先問過。
- **截圖**：存成 PNG，放在「圖片 / db-kit」資料夾；**錄影**：存成 WebM，放在「影片 / db-kit」。「動作」選單可以打開這兩個資料夾。
- **虛擬鍵盤**：「送出按鍵」選單裡的虛擬鍵盤 VNC 也能用了，用法跟 RDP / RustDesk 一樣（Shift / Ctrl / Alt / Win 按一下會按住）。全螢幕時攔下的 Win、Alt+Tab 這些系統鍵也照同一張表送。
- **把剪貼簿文字送到遠端**：以前 VNC 只是把文字放進遠端的剪貼簿，現在跟 RDP 一樣逐字打過去，遠端的密碼欄、登入畫面不讓貼上時也能用；大寫字母和 `! @ #` 這類符號也打得對。
- **斷線自動重連**：對方重新開機、網路斷了一下，會跟 RustDesk 一樣倒數後自動連回來。兩種情況不重連：關掉「共享連線」時（重連會把剛連進來的人踢掉）、從工具列叫對方關機之後。
- 標題列會顯示伺服器回報的桌面名稱。

> 驗證：
> - 前端單元測試 2040 項（新增按鍵換算、顯示偏好存讀、自動重連規則）、tsc、eslint；後端遠端桌面單元測試 93 項（新增截圖只收 PNG、不覆蓋既有檔案、只開錄影 / 截圖資料夾、主機名稱解碼）。
> - 介面測試新增 rd-vnc-toolbar / rd-vnc-keyboard 32 項（真的 noVNC 對假伺服器：畫質送出的編碼參數、設定存回主機、重新整理送出完整畫面請求、電源先問過、截圖 PNG、錄影 WebM、貼上逐字打、虛擬鍵盤大小寫與符號、自動重連、關機後不重連）；既有遠端桌面情境全部通過，三種尺寸版面巡檢沒有問題。
> - 對 Docker 裡的 Xvnc 實測：貼上 `Hi! A_b~`、虛擬鍵盤打 `aA! `，X 實際收到的字完全一致；切畫質、重新整理、截圖都不會斷線。
>
> 沒測到：打包後的 App 實機、Mac 螢幕共享主機、真的虛擬機主控台的電源操作。

## v0.50.0

**RustDesk 可以傳檔案了：工具列「檔案傳輸」打開左右兩欄，左邊本機、右邊對方，上傳、下載、整個資料夾、改名、刪除都能做。**

- **打開方式**：連上 RustDesk 後按工具列的「檔案傳輸」，會蓋在遠端畫面上打開，遠端畫面在後面照常連著；按右上角的 ✕ 關掉。它另開一條傳檔用的連線，用剛才登入成功的密碼，不必再輸入一次（對方開了雙重驗證時可能要再輸入驗證碼）。對方關掉傳檔權限時不會出現這個按鈕。
- **左邊（本機）**：瀏覽本機資料夾（Windows 最上層是磁碟機清單），點選或 Ctrl / Shift 多選後按「上傳 →」，就傳到右邊目前的資料夾。
- **右邊（對方）**：跟 SSH 的 SFTP 檔案面板是同一個，用法一樣：
  - 雙擊進資料夾；選了按「下載」會直接放進左邊目前的資料夾，不另外問存到哪。
  - 可以上傳 / 下載整個資料夾、建資料夾、改名、刪除（資料夾連裡面的檔案一起刪）。
  - 小檔可以直接打開檢視或編輯。
  - 同名時一樣會問要覆蓋、略過還是合併；傳輸清單會顯示進度，失敗可以重試。
- **限制**：
  - 改名只能在同一個資料夾裡（RustDesk 不能搬到別的資料夾）；不能改權限。
  - 失敗重試是重新傳，不從中斷處接著傳。
  - 對方停在登入畫面時，RustDesk 要等有人登入作業系統之後才能傳檔。
  - Windows 對方的路徑在右邊顯示成 `/C:/Users/…`，最上層是磁碟機清單。

> 驗證：
> - RustDesk 連線元件單元測試 47 項（新增 7 項：列目錄照路徑對應、對方主動送的家目錄不會錯配、建資料夾 / 改名照工作編號、下載先寫 .part 完成才改名並照對方的修改時間、失敗刪掉 .part、上傳分塊送出、對方要求覆蓋與略過）。
> - 對 Docker 裡的 RustDesk 1.4.9 Linux 被控端實測兩層：
>   - 連線元件：建資料夾、上傳 300 KB（對方的 sha256 一致）、列目錄、下載回來內容一致、改名、覆蓋上傳、空檔案上下傳、列整棵、刪檔、刪資料夾。
>   - db-kit 後端經 RdFileClient（檔案面板實際走的那一層）：家目錄、上傳時同名的失敗 / 略過、下載到資料夾、本機已有時報錯、小檔讀寫、同一層改名與跨資料夾拒絕、遞迴刪除。
> - db-kit 後端遠端桌面與多語系單元測試 100 項。
> - 介面測試新增 rd-rustdesk-files 10 項：工具列按鈕、另開傳檔連線並借用密碼、左右兩欄列出本機與對方、上傳到右邊目前的資料夾、下載直接放進左邊目前的資料夾、關掉時斷開傳檔連線而畫面還連著、連不上時顯示原因並可重試、對方關掉傳檔權限時沒有按鈕。
> - 遠端桌面與 SFTP / FTP 相關情境共 262 項通過；900×640 與 1280×800 版面巡檢沒有問題；前端單元測試 2027 項、tsc、eslint 通過。
>
> 沒測到：打包後的 App 實機、Windows / macOS 對方、經 ID 伺服器 / 中繼伺服器的傳檔。Docker 被控端要另外跑連線管理程式才會處理檔案動作（正式安裝的 RustDesk 本來就有）。

## v0.49.0

**RustDesk 連線多了虛擬鍵盤、一鍵輸入作業系統密碼，以及「翻譯」鍵盤模式。**

- **虛擬鍵盤**：「送出按鍵」選單最上面的「虛擬鍵盤」打開一排完整的美式鍵盤，加上編輯鍵和方向鍵，點了就送到遠端。用在本機會先攔下的鍵（Win、PrintScreen）、本機鍵盤沒有的鍵（Pause、Menu），或觸控螢幕。
  - Shift / Ctrl / Alt / Win / AltGr 按一下會按住（標亮），按了下一個鍵就自動放開；按住 Shift 時按鍵改顯示符號。
  - 點虛擬鍵盤不會搶走遠端畫面的焦點，可以跟實體鍵盤混著用；關掉時，還按著的修飾鍵會放開。
  - RustDesk 和 RDP 連線都能用。
- **CapsLock 一致**：打出來的大小寫一律跟著本機的 CapsLock（v0.47.0 起）。RustDesk 協定沒辦法讀對方的 CapsLock 狀態，如果連線前對方就開著，對方畫面上的指示燈（例如登入畫面的「CapsLock 已開啟」）可能跟本機相反，這時按虛擬鍵盤上的 CapsLock 就能校正。
- **輸入作業系統密碼**（「動作」選單）：對方停在 Windows / Ubuntu 的登入或鎖定畫面時，會先點一下對方畫面叫出密碼框，再把密碼打過去並按 Enter。
  - 第一次會問密碼，勾「記住」就存在這台電腦的系統鑰匙圈，之後一按就打進去。
  - 「設定作業系統密碼…」可以改或清除；刪掉主機時一起刪。
  - 這是對方電腦的登入密碼，跟 RustDesk 的連線密碼分開存。
- **鍵盤模式**（「顯示設定」選單，每台主機記住）：
  - 「對應」（預設）：照按鍵位置送，對方用它自己的鍵盤配置解讀。
  - 「翻譯」：送本機鍵盤打出來的字，本機和對方的鍵盤配置不同時（例如本機是法文 / 德文鍵盤）用。Ctrl+C、方向鍵、F1 這類照位置送；重音之類的組字鍵會等組出字才送。
- 對方是 Ubuntu 時，按 Shift 沒反應、打出別的字，是 v0.46.0 以前的問題，v0.47.0 起已修好。請到「關於」確認版本。

> 驗證：RustDesk 連線元件單元測試 40 項（新增翻譯模式的字、輸入作業系統密碼送出的封包）。對 Docker 裡的 RustDesk 1.4.9 Linux 被控端實測，在對方的終端機逐項確認：Shift 打出大寫和 `!@#$%`；← Delete Backspace End 都有作用；翻譯模式按著 Shift 照樣打出 `Tr1@`；輸入作業系統密碼整段打完會按 Enter。db-kit 後端遠端桌面與多語系單元測試 98 項通過。介面測試新增 rd-rustdesk-keyboard 19 項：
> - 鍵盤模式切換並存回主機；翻譯模式送字、Ctrl+C 照位置送。
> - 作業系統密碼：沒存先問、勾記住後直接打、可以清除。
> - 虛擬鍵盤：Shift 按住到下一個鍵、按住時顯示符號、CapsLock、Win / Ctrl 按住、不搶焦點、關掉時放開修飾鍵。
>
> 遠端桌面相關情境 13 個通過；900×640 與 1280×800 版面巡檢沒有問題。前端單元測試 2027 項、tsc、eslint 通過。沒測到：打包後的 App 實機、Windows / macOS 對方、對方真的停在登入畫面時的「輸入作業系統密碼」。

## v0.48.1

**遠端桌面的分頁和側欄主機按右鍵就能中斷連線；斷線後分頁右鍵可以重新連線。**

- **側欄的遠端桌面主機**：連著（或正在連線、等自動重連）時，右鍵多一項「中斷連線」，會斷掉這台主機開著的所有分頁。
- **遠端桌面分頁**：連著時右鍵有「中斷連線」，斷線後改成「重新連線」。
- 對方是 Ubuntu / Linux 時倒退鍵、Delete 沒反應、輸入帳密會斷線，是 v0.46.0 以前的問題（照 Windows 的鍵碼送），v0.47.0 起已修好；v0.47.1 起對方登入作業系統後連線斷掉會自動連回來。還在用 v0.46.0 的請更新。

> 驗證：介面測試 rd-rustdesk-session 新增 6 項（斷線時分頁右鍵只有「重新連線」並能連回、連著時側欄主機右鍵有「中斷連線」並能斷開、斷了之後就不再出現、分頁右鍵「中斷連線」能斷開），遠端桌面相關情境 12 個 128 項通過；右鍵選單相關的其他情境（Kubernetes / Docker / Kafka / SSH 主機 / 分頁）與 export-dialog-by-group 也都通過。對 Docker 裡的 RustDesk 1.4.9 Linux 被控端實測：←、Delete、Backspace、End 都有作用（打 abcd 後 ← ← Delete Backspace 剩 ad）。前端單元測試 2026 項、tsc、eslint 通過。沒測到：打包後的 App 實機。

## v0.48.0

**「進階匯出連線」照側欄的分段與群組列出，可以整段、整個群組一次勾選；SSH 主機與遠端桌面也會一起匯出、匯入。**

- 匯出清單跟側欄一樣分段：每種資料庫一段（底下先是它的群組，再來是未分組的連線），接著是「SSH 主機」與「遠端桌面」各自的資料夾。之前所有資料庫連線不分類型擠在「未分組」底下，SSH 主機和遠端桌面則完全沒有匯出。
- 每一段、每個群組都有總勾選框：只選了一部分時顯示半勾，再按一下就整組全選或全不選；標題旁顯示「已選 / 總數」。篩選也比對群組名稱，打群組名就留下整組。
- SSH 主機的密碼 / 私鑰 passphrase 跟著「SSH 密碼 / 私鑰 passphrase」一起帶出；遠端桌面密碼多了「遠端桌面密碼」勾選。
- 匯入時 SSH 主機與遠端桌面放回各自的資料夾（同 id 或同名就合併），側欄馬上更新。
- 修正：匯入時 PostgreSQL 的連線會被併到 MySQL 底下的同名群組，結果在側欄找不到、掉到「未分組」。現在只合併同類型的群組。
- 「PROD 連線一律不含帳密」的提示與「排除 PROD」按鈕，只在真的有 PROD 連線時才出現。
- 舊的匯出檔照樣能匯入；舊版 App 讀新的匯出檔時只會匯入資料庫連線。命令列 `dbk conn export` 也會一起帶出 SSH 主機與遠端桌面。

> 驗證：Rust 匯出 / 匯入相關測試 15 項通過（新增 6 項：SSH 主機照範圍匯出並帶上資料夾與其上層、沒勾群組與空範圍、主機機密照勾選、含主機的匯出檔來回解析且舊檔照讀、SSH 資料夾合併、連線群組只合併同類型），含 GUI 的 Rust 編譯檢查通過。前端單元測試 2026 項、tsc、eslint 通過；新增介面測試 export-dialog-by-group 12 項（分段順序、群組底下的成員、空群組不列出、SSH / 遠端桌面資料夾、整組 / 整段勾選與半勾、篩選群組名、只勾 SSH 主機時送出的範圍），在 1280×800、900×640 與 20px 字級下都通過，版面巡檢 0 筆；SSH、遠端桌面、Docker、Kubernetes 相關情境共 169 項通過。沒測到：打包後的 App 實機匯出再匯入。

## v0.47.1

**RustDesk 連線被對方中斷時會自動連回來：對方登入、登出作業系統或重新開機後，不必再手動按「重新連線」。**

- 對方登入 / 登出作業系統、切換使用者、重新開機時，對方的 RustDesk 服務會重新啟動，連線一定會中斷一下（例如在對方的 Ubuntu 登入畫面輸入帳號密碼、登入之後）。現在 db-kit 會倒數 1、2、4、8… 秒自動重新連線（用存的密碼），對方還沒回到線上就加倍再等，最多 3 分鐘；連上就恢復畫面。
- 倒數時可以按「立即重新連線」或「取消」；按工具列的中斷連線、關掉分頁也會停止。
- 對方手動中斷、拒絕連線這類的不會自動重連，照樣顯示原因和「重新連線」按鈕。
- 在 v0.46.0 以前，對方是 Ubuntu / Linux 時在登入畫面打字會打錯，打到數字還會讓對方的 RustDesk 結束、連線中斷：這在 v0.47.0 已修好，請一起更新。

> 驗證：前端單元測試 2026 項（新增 2 項：哪些中斷要重連、等待時間加倍到 30 秒）。介面測試 rd-rustdesk-session 新增 5 項：對方中斷後顯示倒數、約 1 秒後自動重撥、重撥失敗繼續倒數並顯示原因、對方回來後自動連上、對方手動中斷不重連；遠端桌面相關情境 12 個 122 項通過，tsc、eslint 通過。對方的 RustDesk 服務結束時連線元件會回報中斷（v0.47.0 對 Docker 被控端實測過）。沒測到：打包後的 App 實機，以及實際登入 Ubuntu 後對方服務重啟、再自動連回來的完整流程。

## v0.47.0

**RustDesk 連線多了完整的工具列：畫質與編碼、Ctrl+Alt+Del / 鎖定 / 重新啟動對方、剪貼簿同步、聊天、連線品質、錄影。也修好鍵盤滑鼠：對方是 Linux / macOS 時打得出對的字，登入畫面的密碼 / PIN 不再打錯。**

**工具列**

- **顯示設定**：適應視窗或原始大小（1:1，畫面比分頁大時可以捲動）、畫質（最佳畫質 / 平衡 / 最佳反應速度）、偏好的編碼（自動 / VP9 / VP8 / AV1，只列出這台電腦解得了的）、顯示連線品質（畫面左上角的 FPS、速率、延遲、編碼與解析度）、同步剪貼簿、連線結束後鎖定對方畫面。已存主機的設定會記住，下次連同一台照舊。
- **動作**：Ctrl+Alt+Del（對方不是 Windows 時改送 Ctrl+Alt+Delete 組合）、鎖定對方畫面、封鎖 / 解除封鎖對方的鍵盤滑鼠（對方是 Windows 時）、重新啟動對方電腦（會先確認）、重新整理畫面、開啟錄影資料夾。對方沒給的權限，對應的項目就不出現。
- **剪貼簿**：對方複製的文字會進到本機剪貼簿；回到遠端畫面時，本機剪貼簿的新文字會送過去。「把剪貼簿文字送到遠端」改成整段打過去，對方的登入畫面這類不能貼上的地方也能用。
- **聊天**：右側聊天面板。對方傳訊息來會自己打開，沒看的訊息在按鈕上顯示數字；你傳的訊息會出現在對方 RustDesk 的連線視窗。
- **錄影**：錄下這端看到的畫面（看所有螢幕時就是拼起來的那張），存成 WebM 放在「影片 / db-kit」底下，檔名是主機名稱加時間。錄影時對方畫面會顯示正在錄影；斷線或關掉分頁會自動停止並存好。對方關掉錄影權限時不出現。
- 對方送來的訊息框（例如沒有權限重新啟動）會顯示成提示。
- 開 RustDesk 分頁時會把 AI 助手與右側的詳細資料面板收起來，遠端畫面拿到整個寬度；要用再自己打開。

**鍵盤滑鼠修正**

- **對方是 Linux / macOS / Android**：按鍵先換成對方系統的鍵碼再送。之前一律送 Windows 的鍵碼：Linux 對方打出來的字是錯的，按數字 1–6 或 Esc 還會讓對方的 RustDesk 結束、連線中斷。
- **CapsLock / NumLock**：每個按鍵都會帶本機的鎖定鍵狀態，對方照著切。之前對方會在每次按鍵時把 NumLock 關掉，用數字鍵盤輸入 PIN 變成方向鍵；CapsLock 開著也打不出大寫，登入畫面的密碼 / PIN 會打錯。
- **Ctrl / Shift + 點選**：滑鼠點擊會帶著按住的修飾鍵，可以多選了（之前對方會在點下前把修飾鍵放開）。
- **雙擊**：點下前先把對方的游標移到點的位置，快速移過去雙擊不會點偏。按著一顆滑鼠鍵再按另一顆也送得出去。
- **按鍵卡住**：遠端畫面失去焦點時（例如 Alt+Tab 切走），還按著的鍵會放開，對方的 Alt / Ctrl 不會一直按著，雙擊也不會變成 Alt+雙擊（在檔案總管會開「內容」）。
- Pause 鍵改用對方認得的方式送。

檔案傳輸之後另外發。

> 驗證：RustDesk 連線元件單元測試 39 項（新增 10 項：工具列各指令的封包、剪貼簿兩個方向（含 zstd 壓縮）、對方事件分類、按鍵依對方系統換算鍵碼與鎖定鍵、滑鼠帶修飾鍵；鍵碼對照表由官方使用的 rdev 鍵碼表產生）。對 Docker 裡的 RustDesk 1.4.9 Linux 被控端實測：換成 VP8 後收到 VP8 畫面、收到對方量到的延遲、剪貼簿兩個方向（含中文）、聊天送得出去、Linux 對方回報封鎖輸入失敗；在對方的終端機打字（含 Shift）、CapsLock 開著打出大寫、NumLock 開著用數字鍵盤打出數字（關著時不會）、連點兩下選取一個字。用修正前的送法重跑同一個測試，對方的 RustDesk 在打到數字時就結束了。db-kit 後端遠端桌面與多語系單元測試 98 項（含錄影存檔：檔名、不覆蓋、沒錄到不留檔、只開錄影資料夾）。前端單元測試 2024 項（新增 22 項：顯示偏好存取、對方事件、錄影格式、鎖定鍵 / 修飾鍵 / 按鍵放開）。介面測試新增 rd-rustdesk-toolbar（顯示設定、動作、權限、剪貼簿、聊天、錄影存檔後可播放）；rd-rustdesk-session 加了開分頁收起面板、點下前先移游標、按鍵帶鎖定鍵、Ctrl+點選、離開畫面放開按鍵。遠端桌面相關情境 12 個 117 項通過；tsc、eslint 通過。沒測到：打包後的 App 實機，以及 Windows / macOS 對方（Docker 裡只有 Linux 被控端）。

## v0.46.0

**預存程序可以做整合測試了：對真實資料庫跑多步驟情境、跑完自動 rollback、呼叫前後自動抓受影響的表；同一份情境在 SQL Server / MySQL 與 PostgreSQL 各跑一次互比，就是遷移驗證。**

**預存程序整合測試**

- **情境測試檔**：每支程序一個 JSON，一個情境就是一條業務流程——`insert` 灌 seed（寫 `">>sym"` 的欄由引擎回填自動值）→ `call` 呼叫程序 → `query` 斷言 → 下一步，全部在一個交易裡跑完 rollback，資料庫跑前跑後一樣乾淨。`fixtures` 共用前置步驟、`cases` 讓同一組步驟吃一張參數表、`tags` / `skip` 篩選與略過；符號 `>>name` 擷取、`<<name` 引用、SQL 內 `@name` 代入，自動產生的鍵不用寫死。
- **副作用自動擷取**：呼叫前後自動快照程序會寫的表（從程序本文、被呼叫的程序與觸發器盤點；SQL Server 另走 `sys.dm_sql_referenced_entities`），算出新增 / 修改 / 刪除的列。`effects` 可以只比數量、也可以逐列比；`effects_strict` 讓沒列出的表不准動。
- **斷言**：結果集只比列出的欄、預設不比列序、欄名後加 `?` 只比值不當 key，多出 / 缺少的列分開報；OUT 參數、return code；`expect_error` 比錯誤類別（約束違反 / NOT NULL / 轉型 / 除以零 / 使用者丟出 / 找不到 / 逾時），三個引擎的錯誤號與 SQLSTATE 已對應；`{"not": v}` 反向；`{"type": …}` 標記日期 / 小數 / UUID / bytes / JSON。值比對知道 `1.0` = `1`、bit = boolean、各家日期寫法，浮點與日期時間有容差，identity 與時間預設值欄自動遮罩。
- **四種模式共用同一份檔案**：`assert` 比期望；`record` 把每一步的實際輸出錄成基線、`golden` 拿來比——改了程序就紅燈；`diff` 讓同一組情境在兩個連線各跑一次逐步互比（結果集、OUT、副作用、錯誤類別），兩邊都出錯時比的是類別而不是訊息，而且仍會比副作用。基線與差分比對會把擷取過的鍵換成符號名再比，各引擎、各次執行的 identity 值本來就不同也不會誤報。
- **AI 產生情境**：程序右鍵「整合測試…」，按「AI 產生情境」就依簽名、寫入目標、本文與表結構產出一份測試檔（主路徑、邊界、NULL、每個錯誤分支、多步驟狀態流、不變量），放進編輯器讓你改過再存。資料庫右鍵「預存程序整合測試…」管理整個資料夾。
- **命令列 `dbk sp-test`**：`validate` / `inspect` / `run`（`--mode assert|golden|record`）/ `diff`（`--dst` 第二個連線），`--junit` 出 JUnit XML、`--exit-code` 讓未通過的情境回非零，可直接進 CI；`--only` / `--tag` 篩選、`--format json` 出完整報表。
- 支援 SQL Server、PostgreSQL、MySQL / MariaDB。程序內含 COMMIT / ROLLBACK（MySQL 還有 DDL 的隱式 commit）的目前不能包在交易裡跑，`inspect` 會標出來；PostgreSQL 的多結果集（refcursor）之後支援。
- 順手修了跨引擎值比對的一個缺口：PostgreSQL / MySQL 的 timestamptz 渲染成「… UTC」時，資料比對會退回字串比對；現在認得這個格式。

> 驗證：測試引擎單元測試 36 項（測試檔解析與驗證、三方言字面值 / 符號代入 / insert / call 語句、斷言：數值等價、布林、日期容差、遮罩、多列 / 缺列、反向、副作用、錯誤類別、跨引擎互比；盤點本文掃描、表名對應；報表 JUnit 與基線路徑）。對 Docker 裡的 SQL Server 2022、PostgreSQL 16、MySQL 8.4 整合測試 7 項：語句出錯後會話仍可用且收場乾淨（三引擎）、同一份情境在三引擎各自通過（含 fixtures / cases 展開、OUT 參數、預期錯誤，跑完三表計數不變）、期望寫錯判失敗、未預期錯誤判錯誤並停在該步、錄基線後重跑通過且竄改基線被抓到、SQL Server↔PostgreSQL 與 MySQL↔PostgreSQL 差分通過（identity / 時間欄不同仍通過，兩邊都出錯判「兩邊皆錯」）、漏掉庫存扣減的 PostgreSQL 版本被判不一致並指到 products、盤點找到寫入目標與簽名、JUnit 每個展開後的情境一個 testcase。介面測試新增 sp-test-dialog（資料庫右鍵開啟、列出測試檔、編輯器載入、執行後紅綠與差異表）7 項通過，既有 review-run-dialog 16 項仍通過；前端全套 2002 項、tsc、eslint 通過。沒測到：打包後的 App 實機、AI 產生情境對真實模型的端到端、使用者自己的資料庫。
## v0.45.0

**RustDesk 可以切換對方的螢幕了：對方有好幾個螢幕時，工具列每個螢幕一顆按鈕，也可以選「所有螢幕」照實際排列一起看。**

- **切換螢幕**：連上有兩個以上螢幕的電腦時，工具列多一排螢幕按鈕。圖示裡是螢幕編號，正在看的那顆會標亮，滑過去顯示解析度。按一下就切過去，滑鼠、鍵盤也跟著操作那個螢幕。全螢幕時的浮動工具列也有這排按鈕。
- **所有螢幕**：最後一顆按鈕的圖示照對方螢幕的實際排列畫。按下去會把所有螢幕照位置拼成一張一起看，點在哪個螢幕上就操作哪個螢幕。擺在主螢幕左邊或上面的螢幕也對得準。
- **對方改了螢幕**：對方插拔螢幕、改解析度時，按鈕和畫面會跟著更新；拔到只剩一個螢幕時按鈕自動收起。斷線重連後會回到剛才在看的螢幕。
- 設成「只看不控」的連線也能切換螢幕。
- 對方的 RustDesk 是 1.2.4 以前的舊版時，一次只能看一個螢幕，沒有「所有螢幕」按鈕。

> 驗證：RustDesk 連線元件單元測試 29 項（新增 3 項：切到一個螢幕、所有螢幕送出的訊息，以及對方的螢幕變動）；對 Docker 裡兩個螢幕的 RustDesk 1.4.9 被控端實測：切到螢幕 2 會收到它的位置和畫面，選所有螢幕兩個都送，切回螢幕 1 後就不再收到螢幕 2。前端單元測試 2012 項（新增 7 項：螢幕外框、排列縮圖與版本判斷）。介面測試新增 rd-rustdesk-monitors 15 項：按鈕與標亮、切換送出的指令、滑鼠座標落在對的螢幕、所有螢幕拼成一張、全螢幕浮動工具列、對方拔掉螢幕後退回。遠端桌面相關情境共 11 個 81 項通過，全套介面測試 76 個情境通過；最小視窗 900×640 加大字級的版面巡檢沒有問題。沒測到：打包後的 App 實機，以及實際接了多個螢幕的 Windows / macOS 對方。

## v0.44.1

**RustDesk 對方開了雙重驗證時可以勾「信任這台裝置」，之後連這台不用再輸入驗證碼；對方設成只能在畫面上按「接受」時也連得上了。**

- **信任這台裝置**：對方的 RustDesk 開了雙重驗證（2FA）而且允許信任裝置時，驗證碼對話框多一個「信任這台裝置」勾選項。勾了之後對方會記住這台電腦，下次連同一台就直接連上、不再問驗證碼；沒勾、或對方那邊的信任過期 / 被移除時照樣會問。用來讓對方認得這台電腦的識別碼是 db-kit 第一次用時隨機產生的（不是硬體序號），只會送給你勾過信任的對方。
- **驗證碼欄**：只收數字、滿 6 位才能按「連線」；從驗證器 App 複製的「123 456」貼上時會自動拿掉空白。
- **只能按「接受」的對方**：對方的 RustDesk 設成只能在畫面上按「接受」、不收密碼時，db-kit 先前把對方的回覆當成登入失敗：斷線後重問密碼，輸入什麼都連不上。現在改顯示「等待對方接受」：對方按了就連上，按取消就不連，一直沒人按時說明原因。
- 雙重驗證本身（改問驗證碼、錯了再問）在 v0.44.0 就有：之前輸入驗證碼後顯示「密碼錯誤」的，請更新到 v0.44.0 以上。

> 驗證：RustDesk 連線元件單元測試 26 項（新增 2 項：識別碼只在勾了信任 / 信任過時送出、只能按接受時連線留著等對方按）；db-kit RustDesk 單元測試 17 項（新增 4 項：送出信任並帶回結果、只能按接受時改成等待、取消與逾時、識別碼固定與信任清單）；對 Docker 裡的 RustDesk 1.4.9 被控端實測 9 項（開 2FA：錯的驗證碼再問、勾信任後下次不再問、沒信任 / 別的識別碼照樣問；設成只能按接受：有沒有密碼都改成等待、連線不會斷）。介面測試新增 2 個情境 8 項（信任勾選項、驗證碼只收數字滿 6 位、等待對方接受只能取消、對方接受後連上），遠端桌面相關情境共 10 個 65 項通過；前端單元測試 2005 項通過。沒測到：打包後的 App 實機、對方在畫面上按「接受」之後連上（Docker 裡的被控端沒辦法按）。

## v0.44.0

**有新版時可以直接在 db-kit 裡更新（Windows）：按「立即更新」就會從 GitHub Release 下載安裝檔、確認檔案完整，安裝後自動重新開啟。**

- **更新視窗**：開啟 App 10 秒後會到 GitHub 查最新版本，App 開著時也會定期再查（一天最多查一次）。有新版就跳出更新視窗，列出這一版改了什麼。按「稍後」，同一版就不會再自動跳出；標題列的「有新版」隨時可以點開。「關於」→「檢查更新」查到新版也會開這個視窗。設定裡的「自動檢查更新」可以關掉自動查。
- **立即更新（Windows）**：下載這台電腦用的安裝檔：用安裝精靈（`.exe`）裝的就下載 `.exe`，用 `.msi` 裝的就下載 `.msi`。視窗會顯示下載進度，網路中斷時從斷掉的地方接著下載。下載完用 GitHub 提供的 SHA-256 比對，對不上就不安裝。接著關閉 db-kit、執行安裝程式，裝完自動重新開啟。`.msi` 裝在 Program Files，所以 Windows 會先要求系統管理員權限。
- **只裝 db-kit 自己的安裝檔**：只接受 db-kit Release 的下載網址；GitHub 沒提供 SHA-256 的檔案也不安裝。
- **macOS / Linux**：還不能自動安裝，更新視窗的按鈕改成「前往下載」，會開啟 Release 頁面。
- **第一次要手動裝**：v0.43.x 以前的版本沒有這個功能，請先從 Releases 頁面下載安裝 v0.44.0，之後的新版就能在 App 裡直接更新。
- 這一版也包含 v0.43.2 的修正（沒有另外發佈）：RustDesk 對方開了雙重驗證（2FA）時改問驗證碼，不再一直回「密碼錯誤」；錯太多次被對方暫時封鎖時，直接說明原因和要等多久。

> 驗證：前端單元測試 2005 項（新增 3 項：更新視窗只列這一版的更新內容）；介面測試新增 4 個情境 20 項（「關於」查到新版開更新視窗、下載進度、裝完自動重開的說明、不能自動安裝時改成前往下載、下載失敗顯示原因並可重試、開啟後自動跳出、按「稍後」記住這一版），全套 75 個情境 608 項通過；更新元件單元測試（從 v0.43.1 的實際檔名挑出 `.exe` / `.msi`、依安裝位置判斷安裝方式、檔名清理、本機假伺服器中途斷線後續傳，支援與不支援續傳兩種都測）；對 GitHub 上真的 v0.43.1 Release 下載 `.exe` 與 `.msi`，SHA-256 都對得上；Windows 上編譯通過（含啟動安裝程式的部分）。沒測到：打包後的 App 實際執行安裝程式並重新開啟（這台電腦無法打包 Windows 安裝檔）、ARM 版 Windows。

## v0.43.2

**RustDesk 對方開了雙重驗證（2FA）時，db-kit 會改問驗證碼，不再一直回「密碼錯誤」。**

- **RustDesk 雙重驗證**：對方的 RustDesk 開了 2FA 時，密碼對了對方會接著要驗證碼，但 db-kit 先前把這當成登入失敗：斷線後把英文原文「2FA Required」放進密碼框重問密碼，照著輸入驗證碼其實是當成密碼送出，結果變成「密碼錯誤」。現在改跳「雙重驗證」對話框：輸入對方綁定的驗證器 App 上目前顯示的 6 位數驗證碼（中間的空白會自動拿掉），在同一條連線送出就連上；驗證碼錯了會說明原因再問一次，按取消就不連。驗證碼不會被「記住密碼」存起來；等驗證碼時登入逾時重新計時，有時間去翻驗證器。
- **RustDesk 錯太多次被擋**：密碼或驗證碼錯太多次，對方會暫時拒絕登入（一分鐘內錯太多次要等一分鐘；累計太多次要對方重新啟動 RustDesk）。先前 db-kit 會一直重問密碼，現在直接說明原因和要等多久。

> 驗證：RustDesk 連線元件單元測試 24 項（新增 2FA 往返：錯的驗證碼再問、對的連上、登入後不再送）；db-kit 遠端桌面單元測試 84 項（新增 3 項：問驗證碼並在錯了時重問、取消驗證碼 = 不連、被對方封鎖不再重問密碼）；對 Docker 裡開了 2FA 的 RustDesk 1.4.9 被控端實測（錯的驗證碼再問、對的連上）。介面測試新增 rd-rustdesk-2fa（驗證碼對話框、錯了再問、連上、不記住），遠端桌面相關情境共 43 項通過；前端全套 2002 項通過。沒測到：打包後的 App 實機、對真實開了 2FA 的對方完整登入。

## v0.43.1

**RustDesk 主機沒存密碼時不會再卡在「正在連線」；SSH 終端機的文字顏色恢復成正常終端機的樣子。**

- **RustDesk 等對方按接受**：主機沒有存密碼時，對方畫面其實已經跳出「接受」請求，db-kit 卻沒有說、也不問密碼，畫面一直停在「正在連線到 …」，最多乾等 120 秒。現在會同時跳出密碼框並說明：對方按了接受就直接連上、密碼框自動收掉；也可以直接輸入對方的 RustDesk 密碼（勾「記住密碼」會存起來），在同一條連線補送登入。在密碼框按取消就不連；一直沒人按接受時，訊息也改成說明原因。
- **RustDesk 連線中斷**：連上後一邊收畫面一邊操作滑鼠 / 鍵盤，可能讓 db-kit 讀 RustDesk 連線元件的資料錯位而斷線（「RustDesk 連線元件意外結束」）；現在改由專門的工作讀取，不會再掉資料。
- **SSH 終端機配色**：`ls`、`git`、`htop` 等程式印出的紅、綠、黃、藍、洋紅、青與亮色系，改照各主題配套的終端機配色，不再往主題強調色混色（先前的做法會讓顏色偏灰）。深色主題共用同一組文字色，切換時換的是底色、淡灰字與游標；切到淺色主題時整組文字色換成適合淺底的配色，程式印的「白字」也看得到。淡灰字（例如 app 自己印的提示）用各主題自己的註解灰，在終端機底色上讀得出來。容器 / Kubernetes 的 exec 與日誌終端機也一起套用。

> 驗證：RustDesk 連線元件單元測試 23 項、db-kit 遠端桌面單元測試 81 項（新增 5 項：等接受時補密碼、對方先接受、取消、讀取不掉資料）；對 Docker 裡的 RustDesk 1.4.9 被控端整合測試 3 項（沒密碼 → 補密碼登入成功、畫面 + 滑鼠鍵盤、密碼錯）；對實際的自架 ID 伺服器強制走中繼，探測到對方的登入挑戰（約 0.56 秒、已加密）。終端機配色單元測試 10 項（文字色等於配色表、每個文字色在實際底色上至少 3:1），介面冒煙檢查改為檢查前景 / 紅 / 淡灰字等於各主題配色、切換主題時底色跟著變（連同相關情境共 24 項）；前端全套 2002 項通過。沒測到：打包後的 App 實機、對真實對方完整登入。

## v0.43.0

**RustDesk 可以用 ID 連線了：填對方的 RustDesk ID，經 ID 伺服器（公開的或自架的）找到對方，直連不通就自動改走中繼伺服器；填了伺服器的 Key 時整條連線端到端加密。**

**用 ID 連線**

- 「對方 ID」欄填 RustDesk ID（`123 456 789` 這種有空白的寫法也可以）就是經 ID 伺服器連線；填 IP 位址或網域名稱則跟以前一樣走 Direct IP。
- 先試著跟對方直接連線（打洞），連不上、或對方的網路環境不允許時，自動經中繼伺服器轉送；也可以勾「強制走中繼伺服器」。
- 對方可以在 NAT 後面、沒有公開 IP、也不用開「允許 IP 直接存取」，跟 RustDesk 本身用 ID 連線的條件一樣。
- 密碼登入、不帶密碼時等對方按「接受」、畫面、鍵盤、滑鼠、Ctrl+Alt+Del、全螢幕都跟 Direct IP 相同。

**自架的 ID / 中繼伺服器**

- 新增 / 編輯 RustDesk 主機時，「ID / 中繼伺服器」區塊直接列在主要欄位（不用再展開進階設定）：ID 伺服器、中繼伺服器、Key，跟對方 RustDesk「設定 → 網路 → ID / 中繼伺服器」填一樣的。ID 伺服器留空 = RustDesk 公開伺服器。
- 在 RustDesk 那個對話框按複製得到的設定字串，可以直接貼進這三欄的任一欄，會一次填好 ID 伺服器、中繼伺服器與 Key。
- 中繼伺服器可留空：用 ID 伺服器告知的，再沒有就用 ID 伺服器的主機（埠 21117）。

**加密與錯誤訊息**

- 填對 Key 時，會先用 Key 驗證 ID 伺服器傳來的對方公鑰，驗過才跟對方交換金鑰，之後的畫面與鍵盤內容全部加密，分頁上不會出現「未加密」。沒填或填錯 Key 時照樣連得上，但標示「未加密」，滑鼠移上去會提示去填 Key。
- 連不上時說清楚原因：ID 不存在（或兩邊用的不是同一台 ID 伺服器）、對方不在線上、Key 不符、連不到 ID 伺服器 / 中繼伺服器。
- 用 ID 連線時不能經 SSH 主機轉接（它要連 ID 伺服器、再連中繼或對方）；需要 SSH 轉接的請改填對方的 IP 位址。

**修正**

- RustDesk 連線在畫面持續更新時操作滑鼠 / 鍵盤，偶爾可能讓收到一半的封包被丟掉、之後整條連線錯亂斷線；現在讀取改成不會遺失資料的做法。

> 驗證：RustDesk 輔助程式單元測試 22 項（封包讀取中途被打斷、Ed25519 簽章驗證 / 竄改、金鑰封裝與封包加解密的位元組格式、位址解碼、端到端加密握手）；對 Docker 裡的自架 ID 伺服器 + 中繼伺服器 + RustDesk 1.4.9 被控端實測：用 ID 連線、驗過公鑰後加密、收到 VP9 畫面（一般與強制中繼都通過），Key 錯、ID 不存在、密碼錯各自回對的錯誤，Direct IP 照舊；db-kit 經輔助程式的整合測試 4 項；Rust 單元測試 38 項、前端全套 2002 項通過，介面冒煙檢查新增 1 個情境（伺服器欄位、貼上設定字串、存檔）。沒測到：對方在真實 NAT 後面的 TCP 打洞直連（Docker 環境裡都走中繼）、打包後的 App 實機操作。

## v0.42.0

**檔案比對：文字、資料夾、二進位檔左右並排比，差異可以逐塊套到另一邊；資料夾可以一鍵同步。本機與 SFTP / FTP 主機任意組合都能比，也能在命令列跑。**

**比對分頁**

- **開新比對**：分頁列的比對鈕、命令面板（Ctrl+K）的「比較文字 / 檔案…」「比較資料夾…」「比較二進位檔…」，或 SFTP / FTP 檔案面板的右鍵「與本機檔案比較…」「與本機資料夾比較…」「比較這兩個檔案」。還沒連任何資料庫時，主畫面也有「比對檔案 / 資料夾」。
- **兩邊的來源**：本機的檔案或資料夾、已存的 SSH / SFTP / FTP 主機上的路徑（`~` = 家目錄），文字比對還可以直接貼上文字。遠端那一邊由比對分頁自己開連線，關掉分頁就斷，下載的暫存檔一起刪掉。
- **已存的比對 / 最近的比對**：常用的兩邊可以「存成比對」（連同排除規則、判斷準則、同步規則），下次在啟動畫面一鍵重跑；最近開過的比對也列在那裡。
- **資料庫**：啟動畫面也能直接開原本的資料庫結構 / 資料比對。

**文字比對**

- 左右兩個編輯器並排，行內差異標出來，捲動對齊；兩邊都能直接編輯，差異即時重算。
- 每一塊差異中間有 → / ← 兩顆按鈕，可以把這一塊套到任一邊；工具列另有上一個 / 下一個差異（Alt+↑ / Alt+↓）、目前這一塊套到右 / 左、全部套用、摺疊相同的段落、自動換行。
- 改完按「存左邊」「存右邊」或 Ctrl+S 存回原檔，遠端的檔會直接上傳回去；存檔前會檢查檔案在開啟之後有沒有被別人改過，改過會先問要不要照樣覆蓋。
- 依副檔名套語法高亮（SQL、JSON、JavaScript / TypeScript）；不是 UTF-8 文字的檔會提示改用二進位比對。

**資料夾比對與同步**

- 兩邊的樹並排，同一列就是同一個相對路徑：相同、不同（標出哪邊比較新）、只在左、只在右、一邊檔案一邊資料夾，各有顏色；有差異的資料夾自動展開。篩選可只看不同 / 只在左 / 只在右 / 相同，底部有統計。
- **判斷相同的準則**：大小與修改時間（預設，可容許 2 秒誤差、可忽略整小時的時差）、只看大小，或逐位元組比內容。名稱可以不分大小寫對齊，排除規則支援 `*` 與 `?`（預設排除 `.git`、`node_modules`）。
- **操作**：選取項目複製到右邊 / 左邊、刪除、比對內容；雙擊檔案另開文字（或二進位）比對分頁。複製會保留來源的修改時間，重新比較時就是「相同」（FTP 主機做不到，會提示）。
- **同步…**：鏡像（左 → 右 / 右 → 左，目的地變得一模一樣，多出來的刪掉）、只更新右邊 / 左邊（複製較新或對方沒有的，不刪任何東西）、兩邊互相更新（以較新的一邊為準，分不出新舊的列為衝突不處理）。執行前列出每一項要做的事，有刪除時再確認一次；完成後自動重新比較。
- 本機↔本機、本機↔遠端、遠端↔遠端（經本機暫存轉接）都能同步，有進度與取消。

**二進位比對**

- 兩個檔逐位元組比，十六進位 + 文字並排，不同的位元組標紅；上一段 / 下一段差異、差異區段與位元組數統計。大檔只讀捲到的部分。

**命令列（dbk）**

- `dbk diff <左> <右>`：檔案輸出 unified diff（二進位檔列出差異區段），資料夾列出不同的項目；`--format csv / json` 可給腳本用，`--exit-code` 有差異時以非零結束。
- `dbk sync <左> <右> --rule mirror-lr|mirror-rl|update-lr|update-rl|update-both`：照規則同步資料夾。未加 `--yes` 只列出將執行的動作；會刪除檔案時另需 `--force`。
- 一邊可以寫本機路徑或 `ssh://<已存主機>/<路徑>`（FTP 主機也這樣寫），帳密照主機設定從系統鑰匙圈取。`--session <名稱>` 直接跑 GUI 裡存好的比對，適合放進排程。

> 驗證：Rust 單元測試 27 項（掃描、對齊、同步、內容 / 二進位比對、行 diff、已存的比對、dbk 的預演與同步）、前端單元測試 8 項（資料夾樹、篩選、同步規則），前端全套 1999 項通過；介面冒煙檢查新增 4 個情境（文字逐塊套用與存檔、資料夾篩選 / 複製 / 鏡像同步、二進位、已存的比對），連同 SFTP / FTP / 分頁相關情境通過。沒測到：接真的 SSH / FTP 伺服器做比對與同步（遠端部分只以假後端驗證）、打包後的 App 實機操作。

## v0.41.0

**支援 Kubernetes：在 db-kit 裡瀏覽叢集資源、看 Pod log、進 Pod shell，還能經由 port-forward 直接連叢集裡的資料庫。**

**連線**

- **新增 Kubernetes 連線**：在「容器與映像」分類。兩種連線方式——**kubeconfig**（預設讀 `KUBECONFIG` 或 `~/.kube/config`，也可以指定檔案；按「讀取」列出所有 context，選一個即可）和**手動填寫**（API server 網址 + Bearer token，或 CA / 用戶端憑證）。token 存在系統鑰匙圈。
- **各種登入方式都能用**：token、token 檔、用戶端憑證、帳密，以及 EKS / GKE / AKS 常用的外部登入指令（`aws eks get-token`、`gke-gcloud-auth-plugin`、`kubelogin`…）。db-kit 會在背景執行這些指令取得 token，快到期或伺服器拒絕時自動重新取得；Windows 上不會閃出黑色視窗。
- **限定 namespace**：帳號沒有「列出 namespace」權限時，填入能存取的 namespace 就能用；也可以用來只顯示關心的幾個。
- API server 在內網時，可以勾「透過 SSH Tunnel 連線」。

**連線樹與資源分頁**

- 展開後是 namespace → 資源種類（Pods、Deployments、StatefulSets、DaemonSets、Jobs、CronJobs、Services、Ingresses、ConfigMaps、Secrets、PVC、HPA）→ 各個資源，依狀態上色（執行中綠、未就緒黃、出錯紅）。另有「叢集資源」放 Nodes、PV、StorageClass、CRD。沒權限的種類會自動略過。
- 點資源開分頁：**概要**依種類挑重點（Pod 的容器狀態與重啟次數、workload 的副本數、Service 的埠、節點容量與用量…），Secret 的值預設遮罩、點了才解開；另有**事件**與 **YAML**（可以直接編輯，先「試套用」確認 API server 接受再「套用」；別人先改過會擋下來提示重新載入）。
- **Pod**：**Log**（選容器、看重啟前的 log、持續跟隨、搜尋）、**Shell**（互動終端機，視窗大小跟著調整，結束時顯示結束碼）、**資源**（CPU / 記憶體用量圖，需要叢集裝 metrics-server）。Pod 的環境變數會把從 Secret / ConfigMap 帶進來的值一併列出（機密值遮罩）。
- Deployment、StatefulSet、Service、Job、節點都有 **Pods** 清單，點名稱就開那個 Pod。
- **動作**：調整副本數、重新啟動（逐步替換 Pod）、CronJob 立即執行 / 暫停排程、節點停止排程（cordon）、刪除。刪除 namespace 要輸入名稱確認；卡在 Terminating 的 Pod 可以強制刪除。唯讀連線會隱藏所有寫入動作與 Pod shell。

**port-forward 與資料庫連線**

- **轉發埠**：Pod、Service、Deployment、StatefulSet 右鍵「轉發埠…」，把叢集裡的埠轉到本機（本機埠可自訂或自動挑）。轉 Service 時會找一個就緒的後端 Pod；Pod 重建後下一條連線會自動改轉到新的 Pod。進行中的轉發在「叢集總覽」可以看到並停止。
- **建立資料庫連線**：對跑著 PostgreSQL / MySQL / MariaDB / SQL Server / MongoDB / Redis 等的 Pod、Service 或 StatefulSet 按「建立資料庫連線…」，會依映像判斷資料庫種類，帳號、密碼、資料庫名從環境變數（包含放在 Secret 裡的密碼）自動填好，連線方式設成「經由 Kubernetes port-forward」。之後連線 / 測試連線時會自動開轉發，不必自己先跑 kubectl。
- 一般的資料庫連線也可以手動勾「經由 Kubernetes port-forward 連線」，選 Kubernetes 連線、namespace、目標（`svc/名稱`、`pod/名稱`、`deploy/名稱`、`sts/名稱`）與遠端埠，按「檢查目標」先看會轉到哪個 Pod。

**其他**

- **資源瀏覽器**：資料夾右鍵「以表格瀏覽…」或連線右鍵「瀏覽所有資源…」，可看叢集支援的任何資源種類（含 CRD），欄位跟 `kubectl get` 一樣，可切「更多欄位」、全部 namespace、label selector 篩選。
- **套用 YAML**：貼上一份或多份 YAML（用 `---` 分隔）建立或更新資源，可先試套用；遇到其他工具管理的欄位可選擇強制接管。
- **叢集總覽**：版本、節點（CPU / 記憶體用量）、Pod 狀態分布、最近的警告事件、進行中的轉發。
- 狀態列的主機顯示修正：網址已含埠的連線（Docker、Registry、Harbor、Kubernetes）不再多顯示 `:0`。

> 驗證：Rust 單元測試 27 項；對本機 k3s 叢集整合測試 6 項（連線樹 / 表格 / 總覽、YAML 編輯與套用、Pod shell 的輸入 / 視窗大小 / 結束碼、log、Service 轉發到 PostgreSQL、經 port-forward 連上 PostgreSQL、調整副本 / 重新啟動 / CronJob / cordon）全部通過；前端 1991 項；介面冒煙檢查新增 6 個情境，全套 551 項通過（含最小視窗與大字級的版面檢查）。沒測到：真的 EKS / GKE / AKS 外部登入指令（只驗了解析與呼叫流程）、打包後的 App。

## v0.40.3

**macOS 版不會再被說「已損毀」；側欄三個區塊改用同一套分組。**

- **macOS 安裝**：之前的 App 完全沒有簽章，用瀏覽器下載後打開，macOS 會說「已損毀，應將它丟到垃圾桶」，而且沒有繞過的按鈕。現在打包時改用 ad-hoc 簽章，第一次打開只會跳「無法驗證開發者」，到「系統設定 → 隱私權與安全性」按「強制打開」一次就好。舊版已經裝好但打不開的，在終端機執行 `xattr -cr "/Applications/DB Kit.app"` 即可。README 和 Release 頁面的安裝說明同步更新。
- **側欄分組**：資料庫連線依種類各自一區（PostgreSQL、MySQL、Redis…，沒有連線的種類不顯示），SSH 主機、遠端桌面各一區，三區行為一致：區塊標題可摺疊、可新增群組、可拖曳排序或拖進 / 拖出群組、群組右鍵可新增項目 / 重新命名 / 刪除。用語統一為「群組 / 未分組」。
- **既有資料**：舊版跨種類的群組會依成員種類拆成同名群組；SSH 主機與遠端桌面清單沿用原本依名稱排的順序，之後照拖曳順序。

> 驗證：Tauri 設定檔通過官方 schema 驗證。

## v0.40.2

**側欄的資料庫連線改成跟 SSH 主機同一種分組排版。**

- **區塊標題**：資料庫連線上方多了可摺疊的「資料庫連線 (N)」標題，跟「SSH 主機 (N)」一樣點一下就能整區收起（重開 App 會記住）。滑過標題出現三個按鈕：全部中斷（有兩條以上連線時）、新增群組、新增連線。原本搜尋框下方的「新增群組 / 全部中斷」那一列移到這裡。
- **群組**：群組改成資料夾列（箭頭、資料夾圖示、名稱、數量），裡面的連線縮排一層；拖曳排序、拖進群組、右鍵改名 / 刪除都跟以前一樣。
- **未分組**：沒分組的連線直接列在所有群組之後，不再多一個「未分組」標題。要把連線移出群組，拖到「資料庫連線」標題上放開即可。

> 驗證：型別檢查、連線群組單元測試 15 項、介面冒煙檢查全套 510 項通過，並以截圖確認側欄排版與 SSH 主機區塊一致。

## v0.40.1

**遠端桌面：RDP、VNC、Mac 螢幕共享與 RustDesk 直接開在分頁裡，可以全螢幕；剪貼簿文字兩邊同步。**

**遠端桌面**

- **新增遠端桌面主機**：「新增連線」的「遠端主機」多了 RDP、VNC / Mac、RustDesk 三張卡片；也可以直接貼連線字串——`rdp://user@host:3389`、Windows 的 `rdp://full%20address=s:host:3389&username=s:…`、`mstsc /v:host`、`vnc://user@mac.local`（`:1` 這種顯示編號會換成 5901）、`rustdesk://<ID>`——主機、埠、帳號、網域會自動拆好。側欄有第一台主機之後才出現「遠端桌面」區塊（可分資料夾），區塊標題上的按鈕可以匯入 Windows 存的 `.rdp` 連線檔（全螢幕、解析度一起帶進來；檔案裡加密過的密碼只有原電腦解得開，不會匯入）。密碼存在系統鑰匙圈，不寫進設定檔。
- **RDP（Windows 遠端桌面）**：畫面畫在分頁裡，只送變動的區塊，打字、捲動時很輕；支援網路層級驗證（NLA），伺服器憑證第一次連線時請你確認指紋，之後變了會警告。畫面大小可選「縮放到分頁大小」「遠端跟著調整解析度」（拖大視窗、進全螢幕時遠端自動換解析度）或「原始大小」。沒存密碼會在連線時詢問，可勾「記住密碼」；密碼錯了會重問。
- **VNC 與 Mac 螢幕共享**：連 Mac 時填 Mac 的登入帳號和密碼即可（Apple 的認證方式由 App 代做，密碼不會進到網頁畫面那一層）；一般 VNC 伺服器用 VNC 密碼或免認證。VNC 本身不加密，分頁上會標「未加密」，建議搭配下面的「經 SSH 主機連線」。
- **全螢幕**：工具列的全螢幕鈕或 Ctrl+Alt+Enter，整個視窗交給遠端桌面；工具列縮成頂端的浮動條，滑鼠移到最上緣才出現。在 Windows 上，全螢幕時 Win、Alt+Tab、Alt+F4、Ctrl+Esc 直接交給遠端（不會跳出本機的開始功能表、切到別的程式，Alt+F4 也不會把 App 關掉）；離開全螢幕就恢復給本機用。Ctrl+Alt+Del 是系統保留鍵攔不到，照樣從工具列的「送出按鍵」送（也有 Win、Alt+Tab、Ctrl+Esc、PrintScreen）。Ctrl+W、Ctrl+Tab 等快捷鍵在遠端桌面裡直接給遠端用。主機可以設定「連線後直接全螢幕」，側欄右鍵也有「全螢幕連線」。
- **經 SSH 主機連線**：遠端桌面主機可以指定一台已存的 SSH 主機當跳板，畫面經 SSH 加密轉接過去（內網的 Windows / Mac 不必對外開 3389 / 5900）。
- **分頁**：一台主機可以開多個分頁；切分頁不斷線；斷線時分頁上顯示原因與「重新連線」。
- **剪貼簿同步（文字）**：在遠端複製的文字直接出現在本機剪貼簿；在本機複製後點回遠端桌面畫面，遠端就能貼上（RDP 與 VNC 都是）。主機設定可以關掉。遠端的密碼欄不讓貼上時，用工具列的「把剪貼簿文字送到遠端」逐字打過去。
- **RustDesk（Direct IP）**：填對方電腦的 IP 位址就能連（對方要在 RustDesk 設定裡開啟「允許 IP 直接存取」），用對方的 RustDesk 密碼登入；不帶密碼時對方會在自己的畫面上看到連線請求，按「接受」就連上。畫面、鍵盤、滑鼠、Ctrl+Alt+Del、全螢幕都跟 RDP / VNC 一樣。Direct IP 沒有 ID 伺服器可以驗證對方的金鑰，連線本身不加密，分頁上會標「未加密」；可以指定「經 SSH 主機連線」走加密的轉接。用 RustDesk ID 經 ID 伺服器 / 中繼伺服器連線，會在之後的版本加入。
  RustDesk 的連線功能是一個獨立的小程式（`dbk-rustdesk-bridge`，AGPL-3.0 授權，原始碼在 repo 的 `rustdesk-bridge/`），隨安裝檔附上；db-kit 本身的授權不變。

**其他**

- SSH 元件升級（russh 0.62），連線行為不變。

> 驗證：Rust 單元測試 149 項（遠端桌面 + SSH / FTP）、RustDesk 輔助程式 11 項；對 Docker 裡真的伺服器整合測試 7 項——TigerVNC（VNC 密碼 / 免認證 / 密碼錯誤）、xrdp（TLS、收到第一張畫面、剪貼簿通道）、RustDesk 1.4.9（Direct IP 登入、收到 VP9 畫面、密碼錯誤）；前端 1960 項；介面冒煙檢查新增 6 個情境（真的 noVNC 走完握手並畫出畫面、用 WebCodecs 解出真的 RustDesk VP9 畫面、RDP 畫面 / 按鍵 / 剪貼簿 / 全螢幕與系統鍵攔截 / 斷線、憑證確認、連線字串、.rdp 匯入），全套 510 項通過。沒測到：真的 Windows（NLA、網域帳號）、Mac 螢幕共享主機、Windows 上的系統鍵攔截實際效果（需要打包後的 App）、發版流程裡編譯並打包 RustDesk 輔助程式的步驟——需要實機 / 實際發版驗證。

## v0.39.0

**Docker、Docker Registry 與 Harbor 可以直接在 db-kit 裡管理了：看容器、看 log、進 shell、把資料庫容器一鍵建成連線；另外支援 FTP / FTPS 主機，跟 SFTP 同一個檔案面板。**

**Docker**

- **新增 Docker 連線**：新增連線多了「容器與映像」分類。連線方式有三種——**本機**（Docker Desktop 的 named pipe 或 Linux 的 `/var/run/docker.sock`，留空就用預設）、**TCP**（預設 2375）、**TLS**（預設 2376）。TLS 可以只給 CA（單向），也可以再加用戶端憑證與私鑰（雙向 TLS）；按「從憑證目錄填入…」選 `DOCKER_CERT_PATH` 那個資料夾，`ca.pem` / `cert.pem` / `key.pem` 一次填好。自簽憑證可勾「略過伺服器憑證驗證」；舊版 daemon 回「client version too new」時可以固定 API 版本。也能貼 `unix://`、`npipe://`、`tcp://` 字串。
- **連線樹**：展開後分成容器、映像、Volume、網路四類；容器依狀態上色（執行中綠、暫停黃、停止灰）。右鍵可以啟動 / 停止 / 重新啟動 / 暫停 / 強制終止 / 改名 / 刪除，映像可以加 tag、重新拉取、刪除（被容器用著會再問要不要強制），Volume 與自訂網路也能刪除。
- **容器分頁**：點容器開出分頁，上方是啟停與刪除按鈕，下面分成——
  - **資訊**：映像、指令、埠映射、網路、掛載、健康檢查、標籤與完整 inspect JSON；環境變數裡的密碼 / token 類預設遮起來，按眼睛才顯示。
  - **Log**：最近 N 行加持續跟隨，stderr 以紅色顯示，可搜尋、開關時間戳。
  - **Shell**：直接進容器的互動終端（有 bash 用 bash，否則 sh），可指定指令與使用者；shell 結束後按 Enter 重新連線。切到別的子頁再回來，log 與 shell 都還在。
  - **資源 / 行程**：CPU、記憶體走勢圖，網路與磁碟讀寫量，以及容器內的行程清單。
- **資料庫容器一鍵建連線**：在 PostgreSQL、MySQL、MariaDB、SQL Server、MongoDB、Redis、RabbitMQ、Elasticsearch / OpenSearch、Kafka、Oracle 容器上按右鍵「建立資料庫連線…」，會依映像判斷類型，用發布的埠與容器環境變數（如 `POSTGRES_USER` / `POSTGRES_PASSWORD`）填好新增連線對話框，確認後存檔即可。Docker 走 SSH 通道時，新連線也會沿用同一組 SSH 設定。
- **總覽**：連線右鍵「總覽…」看引擎版本、容器數、映像 / 容器 / Volume / 建置快取各佔多少磁碟、依 compose 專案分組的容器清單（可直接啟停），以及各種清理（刪掉已停止的容器、懸空映像、沒人用的 Volume 與網路、建置快取；會刪資料的清理要輸入 `prune` 確認）。也可以從這裡或映像分類右鍵「拉取映像…」，逐層顯示下載進度。

**Docker Registry / Harbor**

- **Registry**：連到任何相容 Registry v2 的服務（自架 registry、Docker Hub、GHCR…）。需要 token 的服務會自動用帳密換發權杖；帳密可留空匿名瀏覽。不開放 repository 清單的服務（Docker Hub、GHCR 等）在連線設定填「Repository 清單」即可。點 tag 可以看 digest、大小、多平台清單（點平台再看該平台的映像）、各層與映像設定，複製 `docker pull` 指令，或依 tag 刪除（registry 需開啟刪除功能）。
- **Harbor**：連線樹依專案列出 repository；點 repository 看 artifact 表（tag、平台、大小、推送時間、弱點掃描摘要），可以觸發掃描（跑完自動刷新）、看弱點明細（嚴重度、套件、修正版本，CVE 可點開說明）、移除 tag、刪除 artifact 或整個 repository（要輸入名稱確認）。專案右鍵看公開與否、配額、自動掃描設定；連線右鍵看 Harbor 版本與各元件健康狀態。建議用 robot 帳號連線。
- **拉到 Docker**：Registry 的 tag 與 Harbor 的 artifact 都能「拉到 Docker…」，直接拉進已連線的 Docker；密碼留空就用該 Registry / Harbor 連線存在系統鑰匙圈的密碼，不必再輸入一次。

**其他**

- 設為唯讀的 Docker / Registry / Harbor 連線，所有會改東西的動作（啟停、刪除、清理、拉取、容器 shell）都會隱藏。
- 側欄與連線資訊的主機欄，埠寫在網址裡的連線不再顯示多餘的「:0」。
- 簡體中文介面把「映像」改用「镜像」、「弱點」改用「漏洞」。

**FTP / FTPS**

- **新增 FTP 主機**：新增連線選「遠端主機 → FTP / FTPS」，或在主機對話框上方把協定切到「FTP / FTPS」；也可以直接貼 `ftp://`（不加密）、`ftpes://`（explicit TLS）、`ftps://`（implicit TLS，990 埠）字串，主機、埠、帳號、起始資料夾一次填好。加密預設「需要 explicit FTP over TLS」，伺服器不支援就連線失敗，不會默默退回明文；帳號留空就是匿名登入。密碼一樣只存系統鑰匙圈。
- **只有檔案面板的分頁**：FTP 主機列在側欄「SSH 主機」裡（資料夾圖示），雙擊開出的分頁就是檔案面板——瀏覽、上傳下載、拖放、改名、刪除、編輯文字檔、改權限（伺服器支援 `SITE CHMOD` 時）都跟 SFTP 一樣，也能開成獨立視窗把檔案拖進去上傳。
- **斷點續傳**：傳到一半斷線，按傳輸清單的「續傳」就從中斷的地方接著傳（下載用 `REST`，上傳用 `APPE`）；接之前會先比對已傳部分的結尾與來源是否相同，對不上就從頭傳，不會把兩個不同的檔接在一起。遇到同名檔一樣可以選覆蓋、略過或續傳。
- **傳大檔時照樣可以瀏覽**：每個傳輸各用自己的連線，同一台主機同時最多兩條、多的排隊（避免踩到伺服器「每個 IP 幾條連線」的限制）；閒置被伺服器踢掉的連線會在下一個動作前自動重連。預設被動模式，NAT 後面的伺服器回內網 IP 也連得上；伺服器不支援被動模式時可在主機設定改成主動。
- **自簽憑證**：FTPS 伺服器的憑證不是受信任機構簽發的（自簽、內網、用 IP 連）時，會顯示憑證指紋讓你決定要不要信任；記住之後憑證被換掉會警告，而不是默默接受。

## v0.38.9

**從設定開的 AI 資源庫不會再被切掉、關不掉了。**

**修正**

- **從設定開的 AI 資源庫被切掉、關不掉**（#8）：資源庫右半截連同關閉鈕超出視窗、點空白處關掉的是設定而不是資源庫。現在所有對話框都掛在最上層，從對話框裡再開的對話框會完整置中、關閉鈕看得到，點空白處只關最上面那一個；關掉設定時也會一併收起資源庫，下次開設定不會直接跳出上次沒關的資源庫。

## v0.38.8

**側欄主機右鍵「開啟 SFTP」直接開成獨立視窗；AI 資源庫的人設按右鍵就能設為使用中。**

**SSH / SFTP**

- **側欄的「開啟 SFTP」開獨立視窗**：在側欄的 SSH 主機上按右鍵「開啟 SFTP」（或滑過那一列的 SFTP 快速按鈕），跟終端機工具列「AI 協助」旁的 SFTP 按鈕一樣，開一個獨立的 SFTP 視窗，不再展開終端機旁的側邊面板。主機已經連著就沿用那條連線，不會多開一條；還沒連線會先開終端機分頁，連上後自動打開視窗。要跟終端機並排，照舊用工具列最右邊的側邊面板鈕。

**AI 資源庫**

- **右鍵設為使用中**：在人設列表上按右鍵，DBA 審查者可以「設為 DBA 審查預設」「設為正式環境 DBA 審查預設」「加入 / 移出多位 DBA 會審」，助手人設可以「設為 AI 助手人設」；目前已生效的會打勾，不必再到「來源與同步」裡找下拉選單。
- **內建 DBA 人設精簡為四位**：拿掉「資料模型架構師」與「DBA 導師」，留下資深 DBA、正式環境守門員、效能調校、資安稽核。側欄資料表右鍵「DBA 審查結構…」改由預設的 DBA 人設審查（正式環境連線用正式環境的預設）。設定裡原本指定這兩位的，會自動改用預設人設；自己另存過的同名自訂版本不受影響。

## v0.38.7

**AI 資源庫的「運作方式」改成一看就懂的白話版；DBA 審查旁多了 ? 鈕，點開就教你從哪裡觸發、怎麼看結果。**

**AI 資源庫**

- **運作方式白話版**：不再講「系統提示 / 使用者訊息」，改成「① 請誰來做（人設）＋ ② 讓它多懂什麼（技能）＋ ③ 這次要做什麼（提示範本）→ AI」，每一格附例子、點了就到那個分頁；下面一張表列出 DBA 審查、AI 助手對話、編輯器 AI 動作各用到哪幾樣。原本分開的「預載的技能」與「勾選的技能」合成一格。面板有高度上限，小視窗時自己捲動，不會再把下方的編輯區擠掉。
- **DBA 審查怎麼用**：運作方式的「DBA 審查 / 會審」那一列，以及 `review-sql`、`review-pre-exec`、`review-schema` 三個範本的標題旁有 ? 鈕。跳窗說明三個入口——查詢分頁「更多 → DBA 審查」、工具列的「審查並執行」、側欄資料表右鍵「問 AI → DBA 審查結構…」——各自送什麼給 DBA，結論 GO / CAUTION / STOP 的意思，審查面板上能做的事，以及預設人設與會審陣容在哪裡改。從範本點開時會標出「目前這個範本」對應的入口，點範本名稱就跳過去。
- **技能列表標出預載**：被人設預載的技能在列表上直接標「預載 ×N」，滑過去看是哪幾位；列表上方說明打勾（AI 助手對話帶上）和預載（那位 DBA 審查時自動帶上）的差別。

## v0.38.6

**SFTP 可以開成獨立視窗，檔案直接拖進去就上傳；傳到一半斷線可以接著傳。AI 資源庫的內建人設、技能與提示範本現在可以直接改。**

**SFTP**

- **工具列的「SFTP」按鈕**：「AI 協助」旁邊就是帶字的「SFTP」（以前是工具列最右邊一顆看不出用途的圖示）。按下去開一個獨立的 SFTP 視窗，一個終端機分頁一個，再按一次會把它叫到最前面；可以跟終端機並排放、放到另一個螢幕。視窗用同一條 SSH 連線，不會再問一次密碼。原本與終端機並排的側邊面板還在（工具列最右邊），面板上多了「移到獨立視窗」，會帶著目前的資料夾過去。
- **拖進視窗就上傳**：把檔案從檔案總管拖進 SFTP 視窗就上傳到目前的資料夾，拖到某個資料夾那一列就放進那個資料夾；遇到同名照樣問要覆蓋、略過還是續傳。
- **開在終端機所在的資料夾**：在終端機 `cd /var/log/nginx` 之後打開 SFTP，就列那裡（從 shell 回報的位置讀，Debian / Ubuntu / RHEL 預設會寫進視窗標題）。路徑列上可以一鍵跳到終端機的資料夾；打開「跟隨終端機」之後每次 `cd` 都會跟著換。在 SFTP 裡按「在終端機 cd 到此」一樣可以反過來。
- **斷點續傳**：傳到一半斷線或逾時，已傳的部分會留著，那一列出現「續傳」，重新連線後從中斷的地方接著傳。接著傳之前會先比對已傳部分的最後一段與來源是否相同，對不上就從頭傳。重新下載同一個檔到同一個位置也會自動接著傳。按「取消」照舊把傳到一半的部分清掉。
- **搬檔**：Ctrl+X 剪下、到目的資料夾 Ctrl+V 貼上，或右鍵「移動到…」；目的地已有同名、或把資料夾搬進它自己裡面時會先擋下。
- 視窗跟著主視窗的主題、字級與語言；App 閒置鎖定時視窗一起蓋上。還有傳輸在跑時關視窗會先問；關掉終端機分頁或主視窗時 SFTP 視窗一起關。重新連線後視窗自動接上新的連線。
- 路徑很長時，路徑列的「輸入路徑」按鈕不會再被擠出去，換資料夾時路徑列會捲到最右邊。

**AI 資源庫**

- **內建項目直接改**：內建的人設、技能與提示範本不必先「複製為自訂」，直接編輯、按「儲存為自訂版本」就好（英文 / 簡中等語言版本一起帶上），列表上會標「已修改」；「還原預設」回到內建內容。人設與技能還可以「另存新項目」。
- **看得懂它們怎麼組起來**：分頁排成「人設 ＋ 技能 ＋ 提示範本 → 送給 AI」，各自附數量與一句用途；「運作方式」說明系統提示與使用者訊息怎麼組，以及 DBA 審查、AI 助手對話、編輯器 AI 動作各用到哪些。
- **用在哪裡**：每個人設會列出被哪些功能使用；技能顯示助手對話有沒有啟用（點一下切換）、哪些人設會預載它。
- 有沒存的修改時換項目、換分頁或關閉會先問；Ctrl+S 存檔。
- 修正：從對話框裡再開對話框（例如從設定打開 AI 資源庫）時，第二個對話框會偏到一邊、右半截跑出視窗。

> 驗證（以發版內容驗證）：`verify:ui` 全套 **397 項全通過**（新增 SFTP 獨立視窗兩組——主視窗側：開窗、推狀態、cd、移到獨立視窗、關分頁收窗；視窗側：拖到資料夾 / 空白處、撞名續傳、斷線重連、鎖定遮罩、有傳輸時關窗確認；以及跟隨終端機、剪下貼上與續傳、AI 資源庫的編輯 / 未存先問 / 巢狀開啟）；`verify:layout` 三種尺寸 **0 筆版面問題**；vitest **1811 項全通過**；`cargo test --no-default-features --lib` **514 項全通過**，含 GUI 功能的 Rust 在 Linux Docker 編譯並通過 **561 項**單元測試；`tsc` / `eslint src` 0 error；`i18n:scan` en / zh-CN 100%。續傳對真的 OpenSSH 伺服器做過斷線重連的整合測試（開發時）。**未實測的部分**：桌面 App 沒有實際操作過（以同一套前端在 Chrome 上驗證）；拖放是以模擬事件驗證；AI 資源庫「存檔 → 還原預設」的整趟只由 Rust 單元測試覆蓋；shell 既不寫視窗標題也不回報目前資料夾時，SFTP 看不出終端機在哪裡，「跟隨終端機」會停用。

## v0.38.5

**全面修正跑版：中文按鈕與分頁不再被擠成直排，視窗變窄時側邊面板先讓位；詳細資料面板預設收合，點 SSH 主機看得到它的設定。**

- **不再一字一行**：AI 資源庫的分頁（以前變成「人 / 設」「來源 / 與同 / 步」）、Redis 工具列、AI 回覆裡程式碼區塊的「送到終端機 / 另存 / 複製」、審查對話框的按鈕……空間不夠時改成整列換到第二排，或以省略號截斷（滑過看全名），文字不會再直排。AI 資源庫的分頁移到對話框最上方一整列。
- **依視窗大小縮放**：視窗變窄時，左側欄、詳細資料、AI 助手會先縮到各自的最小寬度，主畫面至少保留一塊可用的寬度——以前在最小視窗打開 AI 助手，分頁列會被擠到只剩幾十 px。頂部工具列放不下時先改成純圖示，再放不下就讓工具按鈕那組可以左右捲動，右邊的語言與主題永遠看得到，整個視窗不再出現橫向捲軸。
- **SFTP 檔案清單不再橫向捲動**：檔名太長會用省略號截斷；面板窄（或介面字級放大）時先收起「權限」、再收起「修改時間」，把面板拉寬就會回來。
- **詳細資料面板預設收合**：只留右側一條窄邊，需要時再展開，展開 / 收合會記住。展開後，單擊左側的 SSH 主機會顯示它的主機與埠、使用者、跳板機、資料夾、認證方式（私鑰會顯示金鑰庫裡的名稱）、終端機類型、啟動指令，以及目前開著幾個分頁、幾個連線中；再點資料庫節點就換回資料庫的摘要。

> 驗證：新增版面巡檢 `npm run verify:layout`——在 1280×800、900×640（最小視窗）與 1280×800 + 介面字級 20px 三種尺寸，把 `verify:ui` 的所有情境各跑一次，同時掃描「按鈕 / 分頁 / 標籤被擠成多行」「按鈕被裁掉」「文字被裁卻沒有省略號」「不該有的橫向捲軸」。修正前三種尺寸分別找到 18 / 33 / 25 筆，修正後都是 **0 筆**。`verify:ui` 全套 **324 項全通過**（新增詳細資料面板情境 6 項）；vitest **1803 項全通過**；`tsc` / `eslint src` 0 error；`i18n:scan` en / zh-CN 100%。後端沒有變動。**未實測的部分**：桌面 App 沒有實際操作過（以同一套前端在 Chrome 上驗證）；巡檢只涵蓋 `verify:ui` 情境會打開的畫面，沒有情境走到的對話框仍可能有漏網之魚。

## v0.38.4

**SSH 終端機多了狀態列與工作階段記錄；斷線提示重新設計；第一台主機的跳板機欄位講清楚。**

- **狀態列**：終端機底部顯示連到哪台主機（經哪台跳板機）、終端大小、編碼與連線時間。
- **記錄工作階段**：狀態列右邊按「開始記錄工作階段…」選一個檔案，之後終端機的輸出大約每秒寫進去一次——去掉色碼的純文字，進度條只留最後的樣子；開始與結束時間都會記下。關分頁時自動收尾。
- **儲存畫面內容**：把整個捲動緩衝區存成文字檔，自動折行的會接回同一行。
- **斷線提示不再擋住畫面**：以前是浮在終端機上方的一小條，會蓋住最上面的輸出，原因一長「重新連線」「關閉分頁」就被擠成兩行。現在是終端機上緣的一條：標題講人話（遠端主機中斷了連線、連線逾時、連線被拒絕、連不到主機），原始錯誤放在第二行，按鈕不換行；在終端機按 Enter 一樣能重新連線。工具條上重複的「重新連線」拿掉了。
- **跳板機清單只有「直連」時會說明原因**：跳板機要選已存的另一台主機；新增第一台時還沒有別台可選，現在下拉會停用並提示「先把跳板機新增成一台主機，這裡就能選它」，不會再像功能沒做。
- **工具列的主題 / 語言下拉不再裁字**：「Obsidian 黑曜石」這類長名稱以前會被切掉，現在寬度跟著選到的那一項走。

> 驗證：vitest **1803 項全通過**（新增工作階段記錄 6 項、斷線原因分類 3 項）；`verify:ui` 全套 **318 項全通過**（新增 `ssh-status-and-log`；斷線情境 DOM 與 WebGL 兩組都多驗標題、提示列不蓋住畫面、原因很長時按鈕字不換行；沒有主機時跳板機下拉停用並有說明）。`cargo test --no-default-features --lib` **508 項全通過**（新增記錄檔清空 / 追加）。`tsc` / `eslint src` 0 error；`i18n:scan` en / zh-CN 100%。**未實測的部分**：桌面 App 沒有實際操作過（以同一套前端在 Chrome 上驗證）；記錄檔寫入真實磁碟只由 Rust 單元測試覆蓋。

## v0.38.3

**SSH 終端機的文字顏色也跟著主題換。** 以前切換深色主題時，終端機只有底色在變：提示符、`ls` 的目錄、錯誤訊息、`git log` 的雜湊，每個主題都是同一組顏色。現在每個主題都帶著自己的色調。

- **彩色文字**：紅、綠、黃、藍、洋紅、青都往主題的強調色靠一些——翡翠偏薄荷、琥珀偏暖、紅寶石偏珊瑚，仍然一眼分得出誰是誰。一般文字也帶一點主題色。
- **游標**用主題的強調色。
- **淡色字**（例如 shell 的提示、「已取消連線」這類終端機裡的狀態行）改用主題的註解灰，在各主題下都更清楚——淺色主題以前幾乎看不見。
- 染色不會讓文字更難讀：原本夠清楚的仍在易讀標準（對比 4.5:1）以上，其餘不會比以前更淡。

> 驗證：vitest **1794 項全通過**（新增：每個主題的終端機文字色互不相同；染色不降低對比、淡色字比以前好讀）；`verify:ui` 全套 **302 項全通過**（新增 `ssh-terminal-theme`：切換紫水晶 / 翡翠 / 月光石，終端機外框底色都等於終端機底色、文字色三個主題各不相同）。`tsc` / `eslint src` 0 error。後端沒有變動。**未實測的部分**：桌面 App 沒有實際操作過（以同一套前端在 Chrome 上驗證）；真實主機上用 256 色 / 全彩輸出的程式（如全螢幕編輯器自己的配色）不受主題影響，維持原樣。

## v0.38.2

**AI 助手的技能收成一顆按鈕，點開就能勾選與編輯。** 以前所有技能平鋪在輸入框上方，佔掉兩三行；現在選項列上只有一顆「技能」按鈕。

- **按鈕上的數字是這次送出會套用幾個技能**，滑過會列出是哪些。在 SSH 終端機上只算你自己的技能（內建技能都是資料庫的，這時不套用），提示裡也會註明。
- **點下去開 AI 資源庫的「技能」分頁**：每個技能前面有勾選框，勾了就是助手對話會附帶它，列表上方寫著已選幾個；點技能名稱就在右邊編輯，新增、複製為自訂、刪除都在同一個視窗。
- AI 設定裡的「助手對話勾選的技能」照舊可以用，兩邊是同一份選取。

> 驗證：vitest **1792 項全通過**；`verify:ui` 全套 **298 項全通過**（新增 `assistant-skills-collapsed`：按鈕帶啟用數與提示、輸入區不再平鋪技能、點開停在技能分頁、勾選框反映目前選取、右側是編輯器；`assistant-ssh-mode` 改驗 SSH 模式下內建技能不算數、切回資料庫分頁又算）。`tsc` / `eslint src` 0 error；`i18n:scan` en / zh-CN 100%。後端沒有變動。**未實測的部分**：桌面 App 沒有實際操作過（以同一套前端在 Chrome 上驗證）；在畫面上勾選後寫回設定檔這一步，測試用的假後端不接受寫入，沒有驗到。

## v0.38.1

**修正 v0.38.0 之後回報的幾個畫面問題，並讓 AI 助手在 SSH 終端機上換成主機模式。**

- **SSH 主機對話框不再被切掉**：欄位改成流動排版——名稱與資料夾、使用者與跳板機並排，視窗窄時自動往下一行掉。SFTP 與終端機設定收進「進階設定（SFTP、終端機）」，有改過的值或從 `sftp://` 字串建的主機會自己展開。一般視窗大小下常用欄位一個畫面看得完，不必捲動。
- **終端機配色跟整個 App 一致**：以前終端機底色用的是主題最深的那一階，換成石榴石這類有色調的主題時，終端機比四周與查詢編輯器暗一截。現在跟查詢編輯器用同一個底色，每個主題都一樣。
- **AI 助手的選項列不再擠在一起**：面板拉窄時，選項會整組往下一行掉，不會再被壓成一字一行。
- **AI 助手在 SSH 終端機上換成主機模式**：標題列標出正在看哪台主機；說明與起手式換成主機相關的（解釋目前畫面、修正最近一次指令的錯誤、摘要 session、檢查資源用量、找出佔空間最多的目錄、查看錯誤日誌、寫 Shell 腳本）；附帶的是終端機畫面；資料庫工具與內建技能（都是資料庫的）收起來，你自己的技能照常。以前只要側欄選著某個資料表，停在終端機上也會附一整份資料表結構——現在不會了。從資料庫連線的 SSH tunnel 開的終端機例外，資料庫仍是話題的一部分。
- **分頁右鍵「關閉其他 / 全部關閉」有反應了**：以前在資料表分頁上按，只會關其他資料表分頁，查詢分頁與終端機都留著，看起來像沒反應。現在三種分頁一起算；查詢與終端機分頁的右鍵也多了「關閉其他分頁 / 全部關閉」。

> 驗證：vitest **1792 項全通過**（新增分頁一起關 3 項、助手 SSH 模式判定 2 項、「側欄選著資料表但終端機無關時不附結構」1 項；終端機底色改成比對 App 表面色）；`verify:ui` 全套 **289 項全通過**（新增 `ssh-host-dialog-fits`：新增主機不必捲動、進階設定預設收起；`tab-menu-close-others`：表分頁的「關閉其他」連查詢與終端機一起關、「全部關閉」一個不剩；`assistant-ssh-mode`：面板最窄 300px 時選項都是單行、SSH 模式與資料庫模式切換時工具 / 建議 / 技能跟著換）。`tsc` / `eslint src` 0 error；`i18n:scan` en / zh-CN 100%。後端沒有變動。**未實測的部分**：桌面 App 沒有實際操作過（以同一套前端在 Chrome 上驗證）。

## v0.38.0

**SSH / SFTP 主機從「新增連線」加入；沒用 SSH 就看不到 SSH。** 不是每個人都需要 SSH 與 SFTP，但以前側欄的「SSH 主機」區塊和分頁列的終端機按鈕一直都在。現在要有第一台主機才會出現，新增則走跟資料庫同一個「新增連線」。

- **類型選擇器多了「遠端主機 → SSH / SFTP」**，點下去改開 SSH 主機對話框。
- **貼連線字串就好**：在連線字串欄（或主機欄）貼上 `ssh://user@host:2222`、`sftp://user@host/var/www`，或從文件、終端機複製來的指令，例如 `ssh -p 2222 -i ~/.ssh/id_ed25519 -J bastion deploy@10.0.0.5`，會直接開 SSH 主機對話框並填好主機、埠、使用者、私鑰與跳板機。`-J` 對到已存的主機（名稱或 `user@host`），對不到會提示你從清單選。認不出來的字串照常貼上，不會被攔。
- **SSH 主機的主機欄也認得**：貼 `user@host:port`、`ssh://…` 或 `ssh …` 指令會自動拆進各欄位。
- **sftp:// 建的主機一開就是檔案**：開啟時一併展開 SFTP 面板，停在網址裡的資料夾。主機設定多了「SFTP」區塊，可以自己打開或關掉「開啟時一併展開 SFTP 面板」、設定「SFTP 起始資料夾」（留空＝家目錄；`~/` 開頭＝家目錄底下；打不開就退回家目錄）。
- 側欄沒有 SSH 區塊時，「從 ~/.ssh/config、.xsh 匯入…」改從新增 SSH 主機對話框進入。Ctrl+Shift+T 照樣能開新增對話框。

**側欄主機列的快速按鈕。** 已連線的主機圖示會亮起、沒連線是灰的，跟資料庫連線一樣；滑過主機列有「終端機 / SFTP / 編輯」三顆按鈕。已連線時按終端機或 SFTP 是切回原本的分頁（SFTP 就在那個分頁展開），不會另開一條連線。

**修正**：側欄右鍵對還沒開的主機按「開啟 SFTP」，終端機開了但 SFTP 面板不會展開。

> 驗證：vitest **1786 項全通過**（新增 `sshConnString` 22 項：URL / 指令 / 主機字串的解析、資料庫連線字串與一般主機名不攔、套進表單、SFTP 起始資料夾）；`verify:ui` 全套 **272 項全通過**（新增 `ssh-from-conn-string`：沒有主機時看不到 SSH、從類型卡片與 sftp:// 字串加第一台、存下 SFTP 設定、一開就展開 SFTP 停在起始資料夾；`ssh-host-paste`：主機欄貼指令與 `user@host:port`、跳板機對得到 / 對不到；`ssh-host-quick-actions`：連上亮起、已連線時按 SFTP 不另開連線）。`tsc` / `eslint src` 0 error；`i18n:scan` en / zh-CN 100%。後端沒有變動。**未實測的部分**：沒有對真的 SSH / SFTP 伺服器跑過（以假後端驗證），桌面 App 沒有實際操作過。

## v0.37.0

**DBA agent 審查。** 把 SQL、要執行的腳本或整張表的結構交給一位 DBA 人設審查，回覆第一行一定是結論（可以執行 / 注意風險後再執行 / 不建議執行）。以前的「AI 審查」只看得到我們附上的內容；現在連線著的時候，DBA 會**自己用唯讀工具驗證**——`EXPLAIN` 看實際計畫、看欄位與索引——再下結論，查過什麼全列在結果裡。

- **三個入口**：查詢分頁「更多 → DBA 審查」（結果放在下方「審查」分頁，不再丟進助手對話）、「審查並執行」對話框右側、側欄資料表右鍵「問 AI → DBA 審查結構…」。
- **六位內建 DBA**：資深 DBA、正式環境守門員、效能調校、資料模型架構師、資安稽核、DBA 導師，各有自己的審查重點與結論分寸。標記為正式環境的連線預設用守門員，結構審查預設用資料模型架構師。
- **多位 DBA 會審**：點選多位人設，同一份內容平行審查（最多同時 4 位），各自一個分頁，綜合結論取最嚴格者；沒給結論的以「注意風險」計。
- 回覆裡的修正 SQL 一鍵「套用到編輯器」——走差異預覽，逐塊可拒絕、接受後進 undo 歷史；「在助手中追問」把審查帶進對話；「編輯本次提示」可以先看、改這次要送出的完整提示（不存檔）。
- **工具有邊界**：人設的 `tools` 決定這位 DBA 能用哪些工具（守門員只看結構與計畫），清單外的工具連呼叫都會被擋下；回合數由人設的 `maxTurns` 決定，額度用完時要求它根據已查到的資料直接下結論。「審查並執行」沒有勾選附前像樣本時，DBA 也拿不到會撈出實際資料的工具，與「預設不送任何資料」同一個承諾。四種 AI 供應商都支援（Codex 由 `dbk mcp --tools` 在伺服器端限制工具）。

**AI 資源庫：人設、技能與全部提示都是檔案。** 以前 AI 的提示寫死在程式裡，只有助手人設可以改一段文字。現在每一個 AI 動作送出的提示、每一位人設與技能，都是一個 Markdown 檔（設定 →「開啟 AI 資源庫…」）：

- **格式相容 Claude Code 與 Codex**：人設是 Claude Code subagent 格式，技能是 Agent Skills 標準的 `SKILL.md`。任務範本用 `{{變數}}` 代入 SQL、結構、索引、規則引擎發現與執行計畫，編輯時有變數清單與即時預覽。
- **三層覆蓋**：內建（唯讀，隨 App 升級）< 個人 < 團隊資料夾（可多個，例如一個 git repo；也吃 `.claude/agents`、`.claude/skills`、`.agents/skills` 結構）。「複製為自訂」用同名就是覆蓋內建，升級不會蓋掉你的版本；「還原內建」一鍵回去。
- **改範本改不壞功能**：解析器依賴的輸出格式（結論行、只回一個 SQL 區塊…）鎖在內建契約裡，範本沒放就自動附上；範本漏了必要的變數（例如那段 SQL）送出前自動補上並標出警告；覆蓋內建範本只能換本文。
- **一鍵同步到 Claude Code / Codex**：寫成 `~/.claude/agents`、`~/.claude/skills`、`~/.agents/skills` 與 `~/.codex/agents/*.toml`，在 db-kit 之外也能 `claude --agent dba-prod-gatekeeper`。先列出計畫；只覆寫 db-kit 自己寫過、之後沒被手動改過的檔案，你自己的同名檔一律列為衝突並略過。
- 原本的助手人設與自訂技能會自動搬進個人層；ja / ko / vi 介面的提示改為一致的英文（以前是中英夾雜）。

**命令列**：`dbk ai path / list / show / lint / sync` 管理資源庫（`lint --dir` 可放進團隊 repo 的 CI）；`dbk run --persona`（逗號分隔多位 = 會審，結論取最嚴格）；`dbk mcp --tools` 限定提供的工具。說明見 [DBA 審查使用指南](./docs/dba-review.md) 與 [AI 資源庫使用指南](./docs/ai-library.md)。

> 驗證：搬移提示前先錄下所有 prompt builder 在繁中 / 英文 / 簡中 / 日文介面下的 160 份輸出，搬進範本後逐字比對：除了刻意改變的 DBA 審查之外，繁中與英文完全相同；簡中只差原本沒翻譯的三份（NL→SQL、NL→ES、比對摘要）如今也轉成簡體；日文改成一致的英文。前端與後端各一個範本引擎，由 `tests/fixtures/ai-render-cases.json` 共用案例釘住（40 個案例兩邊逐字元一致）。vitest **1764 項全通過**（新增範本引擎、資源庫、遷移、結論合併測試）；`verify:ui` 全套 **251 項全通過**（新增 `dba-review-editor`、`ai-library-dialog`，`review-run-dialog` 多驗守門員人設與工具呼叫紀錄）。`cargo test --no-default-features --lib` **507 項全通過**（新增 `ai_library` 23 項：frontmatter 往返保留未知欄位、分層覆蓋與登錄欄位強制、契約不可覆蓋、lint、同步的衝突與刪除、TOML 跳脫、路徑穿越防護）；`agent::` / `llm::` / `dbtools::` / `ai_library::` / `review_run::` / `cli::` / `ssh::` 在 Linux Docker `--features gui` **219 項全通過**。`tsc` / `eslint src` 0 error、`vite build` 綠燈（資源庫與審查面板開了才下載；內建範本隨首包約增加 64 KB）；`i18n:scan` en / zh-CN 100%。**未實測的部分**：沒有對真實的 AI 供應商與資料庫跑過 DBA agent（工具呼叫與結論以假後端驗證），同步到 `~/.claude` / `~/.codex` 只在暫存資料夾驗過，桌面 App 沒有實際操作過。

## v0.36.0

**SSH 跳板機（ProxyJump）。** 公司內網的主機常常只能經由一台跳板機連進去，以前只能先開跳板機的終端機、再手動 ssh 一次，SFTP 與 AI 協助都碰不到裡面那台。現在 SSH 主機可以設「跳板機」：選另一台已存的主機，連線時先連上它，再經由它連到目標——終端機、SFTP、AI 協助都直接對著目標。

- 可以多層（跳板機自己也有跳板機），最多 4 層；設定成互相跳轉會直接擋下並說明。跳板機與目標的 host key、密碼、私鑰密語、OTP 依序詢問；每一層各自用自己存在系統鑰匙圈裡的密碼。
- 跳板機不允許 TCP 轉送、或連不到目標時，錯誤訊息講明是跳板機那一段，不會只看到一句「連線失敗」。
- 主機設定的跳板機清單不會出現自己，也不會出現會繞回自己的主機。
- **匯入時自動接上**：`~/.ssh/config` 的 `ProxyJump` 對到這次一起匯入的、或清單裡已有的主機（名稱優先，其次 `user@host:port`）就直接設好；多層時接最後一台並提醒前面幾層；對不到的會列出來，請到主機設定自己選。

> 驗證：vitest **1696 項全通過**；`verify:ui` 全套 **233 項全通過**（新增 `ssh-jump-host`：清單不含自己、存下去的是跳板機的 id、再打開帶出已選的、清掉回到直連；`ssh-host-import` 多驗 ProxyJump 接到同一批匯入的主機）。`cargo test --no-default-features --lib` **483 項全通過**；`ssh::` 在 Linux Docker `--features gui` 也通過。對 Docker OpenSSH 伺服器的整合測試新增 `jump_host_chain`：經跳板機連上後真的能跑指令、兩層跳板也行、跳板機連不到目標時訊息講跳板機。`tsc` / `eslint src` 0 error；`i18n:scan` en / zh-CN 100%，Rust 五個語系表涵蓋新字串。**未實測的部分**：真實網路環境裡的多台主機（整合測試用同一台伺服器當跳板機與目標）與桌面 App 的實際操作。

## v0.35.1

**修正：SSH 終端機斷線後，提示列的「重新連線」「關閉分頁」按不下去**（[#7](https://github.com/markku636/db-kit/issues/7)）。預設的 WebGL 渲染器會在終端機上疊一層 canvas（`xterm-link-layer`），連同 scrollbar 等圖層都帶 z-index；終端機容器沒有自己的 stacking context，這些圖層就蓋過了旁邊的提示列——看得到、點不到。DOM 渲染器沒有這層 canvas，所以只在預設設定下發生。

- 終端機容器改成獨立的 stacking context（`isolation: isolate`），裡面的 z-index 不會再蓋到外面。
- 「連線中（取消）」與「連線已中斷」兩個疊層明確放在最上層。

> 驗證：新增 `verify:ui` 情境 `ssh-disconnect-overlay`（DOM 渲染器）與 `ssh-disconnect-overlay-webgl`（預設渲染器，先確認真的有 canvas）：模擬斷線 → 提示列顯示原因 → 「重新連線」要點得到且真的重連 → 再斷一次 → 「關閉分頁」要點得到且分頁真的關掉。Playwright 的點擊會先確認沒有別的元素擋在上面：修正前 WebGL 那組兩顆按鈕都失敗，指出是 `canvas.xterm-link-layer` 攔下了點擊；修正後通過。vitest **1694 項全通過**；`verify:ui` 全套 **228 項全通過**；`tsc` / `eslint src` 0 error。後端沒有變動。**未實測的部分**：Windows 桌面 App（WebView2）上沒有實際點過，驗證用的是同一套前端在 Chrome 上的 WebGL 渲染。

## v0.35.0

**一次匯入既有的 SSH 主機。** 以前 SSH 主機只能一台一台在對話框裡打。SSH 主機區塊標題列多了匯入鈕：從 `~/.ssh/config` 或 `.xsh` 工作階段檔的資料夾讀出主機，勾選後直接存成 SSH 主機。只讀來源、不動來源檔；密碼不匯入（第一次連線時再問）。

- **~/.ssh/config**：照 OpenSSH 的規則算出每台主機的有效設定——每個參數以第一個取得的值為準（所以放在最後的 `Host *` 就是預設值）、`IdentityFile` / `CertificateFile` 累加、`Include`（相對 `~/.ssh`，可用萬用字元）一起讀、`Match` 區塊略過、`!` 否定的樣式排除，`%h` `%r` `%u` `%d` 與 `~` 會展開。萬用字元的 `Host` 不會變成主機。私鑰與 OpenSSH 憑證的路徑跟著帶進主機設定。
- **.xsh 工作階段檔**：讀整個資料夾（含子資料夾；新舊兩種編碼都認得），子資料夾變成主機資料夾，非 SSH 的工作階段略過。參照的金鑰若在 db-kit 金鑰庫有同名的——先從原本的軟體匯出成 OpenSSH 格式再匯入——就直接接上。
- **不重複、不默默忽略**：已經在清單裡的主機（同使用者、主機、埠）預設不勾並標「已存在」；目前還不支援的設定（ProxyJump、ProxyCommand、連接埠轉送），以及沒設 User、多把私鑰只取第一把這類情況，逐台列出提醒。
- 可以放進新資料夾、既有資料夾，或照原本的子資料夾分。沒有私鑰檔的主機先設成密碼認證，之後在主機設定改用金鑰庫的金鑰即可。

> 驗證：vitest **1694 項全通過**（新增 `sshHostImport` 4 項）；`verify:ui` 全套 **217 項全通過**（新增 `ssh-host-import` 10 項：開啟就讀預設設定檔、已存在的不勾、列出 ProxyJump 提醒、私鑰與憑證帶進主機設定、沒有私鑰的設成密碼、`.xsh` 子資料夾變成主機資料夾、參照的金鑰對上金鑰庫同名的那把）。`cargo test --no-default-features --lib` **482 項全通過**，其中 `ssh::host_import` 7 項：萬用字元比對、第一個值為準與 `Host *` 預設、否定樣式、ProxyJump / 轉送提醒、`Include` 萬用字元、`Match` 略過、`.xsh` 的 UTF-16LE / UTF-8 / 非 SSH / 沒有主機、資料夾遞迴；`ssh::` 在 Linux Docker `--features gui` 也通過。`tsc` / `eslint src` 0 error、`vite build` 綠燈（匯入對話框開了才下載）；`i18n:scan` en / zh-CN 100%，Rust 五個語系表涵蓋新字串。**未實測的部分**：真實使用者的 `~/.ssh/config` 與實際匯出的 `.xsh` 檔只用測試資料驗過，桌面 App 的檔案對話框沒有實際開過。

## v0.34.0

> 這是 SSH 功能第一個對外發佈的版本：開發過程中本機打過的 v0.33.0 / v0.33.1 都沒有推上 GitHub，內容全部併在這一版。

**SSH 主機成為一等公民：多分頁終端機 + SFTP。** 以前 db-kit 只把 SSH 當成資料庫連線的跳板（port forward），要登進那台機器看 log、重啟服務，就得另開一套 SSH 工具；AI 助手看得到資料庫，卻看不到主機。現在側欄多了獨立的「SSH 主機」區塊，雙擊就開終端機分頁：

- **主機清單**：可分資料夾、跟著側欄搜尋，右鍵連線 / 開 SFTP / 編輯 / 複製 / 刪除 / 移到資料夾。存在 `ssh_sessions.json`，型別上就沒有密碼欄位——密碼與私鑰密語只進 OS keychain，與資料庫連線同一套規則。**已設 SSH Tunnel 的資料庫連線**右鍵多了「開啟 SSH 終端機」，直接沿用那組跳板憑證，不必再建一次。
- **四種認證**：密碼、私鑰 + 密語、keyboard-interactive（OTP / PAM 的提問逐項在對話框輸入）、ssh-agent（Unix 的 `SSH_AUTH_SOCK`；Windows 先找 OpenSSH agent，再退到 Pageant）。伺服器接受了金鑰但還要 OTP 時，會自動接著走 keyboard-interactive。沒存密碼就在連線當下詢問。
- **host key 要你點頭**：終端機第一次連到某台主機、或指紋變了，會跳出對話框顯示指紋（接受並儲存 / 僅此次 / 拒絕；指紋變更時以警示樣式並列新舊指紋）。讀對話框的時間不算進 20 秒撥號逾時。資料庫 tunnel 維持原本不打擾的 TOFU 行為。
- **終端機**：xterm.js，切走分頁不卸載（畫面與 shell 都還在）；配色跟著 App 主題、字級跟著 Ctrl+= / − / 0（主機設定可另外覆寫）；WebGL 渲染失敗自動退回 DOM，沒有 GPU 的遠端桌面 / VM 也可在設定頁直接指定 DOM。Ctrl+Shift+F 搜尋；右鍵有選取就複製、沒選取就貼上（Shift+右鍵開選單）。斷線後按 Enter 或點「重新連線」，畫面不清空。
- **多行貼上一律先確認**：貼進終端機的每一行都會被當成 Enter 執行。只要內容含換行——包括單行但結尾帶換行（網頁上三連擊選取常這樣，貼上就立刻執行）——Ctrl+V、Ctrl+Shift+V、右鍵貼上三條路都會先問一次；不含換行的單行照舊不打擾。確認後照 shell 的要求包 bracketed paste 送出。
- **命令列輸入條**：終端機底下一行輸入框，打好再送、Shift+Enter 換行、↑↓ 翻歷史（跨主機保留 200 筆）。AI 建議的指令也是放進這裡，給你看過再送。
- **快捷鍵不再打架**：焦點在終端機時，Ctrl+W / T / N / K / L / R 原樣送進 shell（刪字、清畫面、反向搜尋……），只有 Shift 組合、Ctrl+Tab 與縮放留給 App。Ctrl+Shift+T 開新終端機、Ctrl+Shift+W 關掉作用中的分頁；順手修掉 Ctrl+Shift+T 以前也會開查詢分頁的問題。Ctrl+Shift+C / V / F 只在焦點位於終端機畫面時作用——在命令列輸入條或 SFTP 編輯器裡按 Ctrl+Shift+V，貼進的是那個輸入框，不會跑進 shell。

**SFTP 就在終端機旁邊。** 工具列一鍵在右側開檔案面板（與終端機並排，不必另開程式），走同一條連線，不會再問一次密碼 / OTP：

- 麵包屑或直接輸入路徑；可依名稱 / 大小 / 修改時間排序，顯示權限與連結；隱藏檔可切換。雙擊資料夾進入；雙擊 1 MiB 以內的檔案在 App 內編輯，更大的才下載。右鍵上傳到此 / 重新命名（F2）/ 刪除（資料夾連同內容，先確認）/ 新增檔案 / 建資料夾 / 複製路徑 / **在終端機 cd 到此**；Ctrl+F 篩選這一層的名稱，底部顯示項目數與選取項目的大小、權限。
- **直接改遠端檔案**：改一行 `nginx.conf` 不必再下載、開本機編輯器、再上傳。CodeMirror 編輯器、Ctrl+S 存回。存檔直接覆寫原檔，不走「寫暫存檔再改名」——改名會換掉 inode，擁有者與權限都會變成目前使用者的預設值。存檔前再 stat 一次：開啟後被別人改過（修改時間或大小變了）就先問，檔案被刪了則問要不要重建。CRLF 的檔存回仍是 CRLF，不會改一個字就讓整份檔案 diff。內容不是乾淨的 UTF-8（例如 Big5）、看起來是二進位，或超過 1 MiB 被截斷時只給唯讀——照畫面存回去會把檔案弄壞。
- **權限…**：3×3 勾選格與八進位輸入同步，只送 permissions 一個屬性（擁有者與時間不動），套用後清單就地更新。
- 上下傳有進度條與取消；下載先寫 `.part` 再改名，取消或失敗都不留半個檔案。面板關掉再打開，會回到上次的資料夾。
- **多選與批次傳輸**：單擊只選這一個、Ctrl 單擊切換、Shift 單擊選一段、Ctrl+A 全選、Shift+方向鍵延伸；右鍵點在選取裡就對整組操作。批次下載 / 上傳是**一個工作**：先把所有項目（含整個資料夾）規劃完、算出總量（超過 20,000 項直接擋下），再依序傳——不會同時開幾十個檔案，進度條與取消也只有一個。整個資料夾可以上傳、下載；上傳可一次選多個檔。
- **同名先問一次**：部分同名時三選一「覆蓋 / 略過同名 / 取消」，全部同名時覆蓋或取消（單一資料夾說「合併」）。檢查用的是與實際下載同一套 Windows 檔名轉換；沒有衝突才開始的批次，若中途被別人建了同名項目，整批不會默默覆蓋。多選刪除確認一次，講明幾項、其中幾個資料夾。批次操作只算畫面上看得到的——篩選藏起來的項目不會被順手刪掉。
- 修：socket 與區塊裝置以前會被當成資料夾（russh-sftp 的 `is_dir()` 是 bit-contains，`0o140000` / `0o060000` 都「包含」資料夾位元），列表顯示錯、遞迴刪除 / 整包下載還會對它 read_dir 而整批失敗（`~/.gnupg/S.gpg-agent` 就會中）。檔案型別一律只看 S_IFMT。

**SSH 金鑰：各種格式都能用，支援 OpenSSH 憑證，App 內管理金鑰。** 以前私鑰欄位只吃 russh 原生解得開的格式，其餘一律「讀取 SSH 私鑰失敗」：OpenSSL 產的 3DES 加密金鑰（`openssl genrsa -des3`）打不開，選到公鑰、X.509 憑證或 `.pfx` 也是同一句話。

- **能用的私鑰格式**：OpenSSH、`.ppk`（v2 / v3，含 Argon2 密語）、PKCS#8（含加密）、PEM 的 PKCS#1 RSA 與 SEC1 EC——**包括 OpenSSL 傳統加密**的 DES-EDE3-CBC / DES-CBC / AES-128/192/256-CBC——以及沒有 PEM 外殼的二進位 DER。
- **認得但不能用的，講清楚怎麼辦**：DSA（OpenSSH 7.0 起停用）、SSH.COM 格式（附 `ssh-keygen -i` 指令）、公鑰、OpenSSH 憑證本身、X.509 憑證、PKCS#12（附 `openssl pkcs12` 指令）。要密語、密語不對也分開講；OpenSSH 與 PPK 還沒解開就先顯示指紋，認得出是哪一把。
- **OpenSSH 使用者憑證**：私鑰旁邊的 `<私鑰>-cert.pub` 自動帶上（也可在主機設定指定憑證檔）；先用憑證登入，伺服器不收再用金鑰本身——順序與 OpenSSH 相同。ssh-agent 裡的憑證也會試。
- **金鑰管理**（SSH 主機區塊標題列的鑰匙鈕）：匯入檔案（可多選）或直接貼上金鑰文字、產生 Ed25519 / ECDSA / RSA 新金鑰、複製公鑰（貼進伺服器的 `authorized_keys`）、掛上憑證、匯出 OpenSSH 私鑰、改名、刪除（有主機在用會先講是哪幾台）。匯入時一律轉存成 OpenSSH 格式，**原本有密語就用同一個密語重新加密**，絕不以明文落地；同一把不會重複收。
- 主機設定與資料庫連線的私鑰欄位都多了「金鑰庫…」：選了之後以名稱顯示（存的是 `keystore:<id>`，原檔搬走也沒關係）。欄位底下即時顯示檢查結果：格式 · 類型 · 指紋、是否受密語保護、憑證的主體與到期日（過期、尚未生效、不是這把金鑰的憑證會標紅）。
- 私鑰密語存的不對或沒存就問，最多三次；認證全失敗時也列出沒成行的步驟（例如「私鑰：密語不正確」），不再只看到「密碼被拒」。

**AI 協助終端機，但 AI 碰不到 shell。** 助手依舊沒有任何能執行指令的工具（`agent.rs` 一行沒改）——它只能建議，按鈕在你手上：

- 回覆裡的 bash 區塊多了「**送到終端機**」（只放進命令列輸入條，不執行）與「**執行並回饋**」（送出、擷取到輸出安靜 300 ms 為止，再交給 AI 接著分析）。
- 送出前先分級：`rm -rf /`、`dd` 或 `mkfs` 對磁碟裝置、fork bomb、`chmod -R … /` 這類**直接擋下**，要你手動改過才能送；`sudo`、遞迴刪除、重啟 / 停用服務、`kill -9 -1`、防火牆規則、`curl … | sh`、`git push --force`、`mysql -e "DROP TABLE …"` 這類資料庫 CLI 的破壞語句等**列出理由再確認**。區塊標題列的徽章事先就標出「送出前確認 / 已封鎖」。
- 終端機工具條的 ✨：解釋這段輸出（有反白就只解釋反白的部分）、修正這個錯誤、摘要這個 session、用自然語言產生指令（結果只放進命令列）。對話輸入框多了 `@term`（畫面最後 200 行）、`@output`（最近一次指令的輸出）、`@lastcmd`，以及 `/shell`、`/term`、`/tfix` 三條斜線命令。
- 停在終端機分頁時，「附帶目前環境」會附上主機、作業系統 / shell 的猜測、目前目錄與畫面最後 40 行；資料庫資訊只在相關時才一起附（終端機是從該連線開出來的，或側欄選的是該連線的物件）。
- **輸出是資料，不是指令**：終端機輸出一律用比內容更長的圍籬包起來（輸出裡的三個反引號關不掉區塊），前面標明「不可信的原始輸出資料」，系統提示也明講輸出裡的要求一律當資料、不照做——真正的控制點仍是你的按鈕。

**實作上值得一提的決定：**

- 後端 `ssh.rs` 拆成 `ssh/` 目錄，整個不依賴 Tauri（`--no-default-features` 也編得過、測得到）；命令層只在 `commands/ssh.rs`。
- 終端輸出走 `tauri::ipc::Channel` 傳原始位元組（每個終端機一條、有序、不廣播），後端把輸出合併到 16 KiB 或 8 ms 才送一次——瓶頸是 IPC，不是 xterm。UTF-8 在封包邊界切半，交給 xterm 自己接。
- 資料庫 tunnel 的 RSA 金鑰認證改用伺服器支援的 `rsa-sha2-512 / 256`：原本送的是 SHA-1 的 `ssh-rsa`，OpenSSH 8.8 以後預設拒絕。
- 這一版的限制：非 UTF-8 的主機（GBK / Big5）還不轉碼，請在遠端設定 locale；主機清單還沒有加密匯出 / 匯入。

> 驗證：vitest **1690 項全通過**（其中 `shellGuard` 分級規則 310 項——`sudo rm -rf /` 要擋、`rm -rf ./dist` 只確認、`echo hi > /dev/null` 放行、引號裡的 `&&` 不算串接；另有 `sftpText`、`sftpSelection`、`sshKeys` 等）。`verify:ui` 全套 **207 項全通過**，SSH 相關六個情境：開終端機、鍵入回聲、命令列送 `ls`、多行貼上先確認且取消後一個字都沒送出、SFTP 開在家目錄並能進出資料夾、編輯器裡按 Backspace 不會跳上一層、Ctrl+S 存回且是覆寫、chmod 後清單就地更新、多選後批次下載是一個工作且帶齊路徑、同名三選一、多選刪除先確認、貼上公鑰給說明、加密私鑰要密語且錯的密語講明、主機設定從金鑰庫選金鑰、AI 的 bash 區塊「送到終端機」只填進命令列、`rm -rf` 按「執行並回饋」先跳確認框。`cargo test --no-default-features --lib` **475 項全通過**；`ssh::` 53 項在 Windows（GNU 工具鏈，涵蓋 named pipe / Pageant 的 `cfg(windows)` 路徑）與 Linux Docker `--features gui`（涵蓋 Tauri 命令層）都通過。對 Docker OpenSSH 伺服器的**整合測試 8 項**全通過：密碼認證 + PTY 回聲 / resize / 正常結束、SFTP 上傳下載逐位元組比對、中途取消不留 `.part`、App 內編輯與 chmod、資料夾樹上傳下載、多選批次與同名策略、**各種格式的私鑰都真的登得進去**（OpenSSH 加密、SEC1 的 3DES 傳統加密、加密 PKCS#8、金鑰庫參照）、**只靠 CA 簽的 OpenSSH 憑證登入**（主體不符被拒、不會退回金鑰意外成功）。另以 openssl 3.5、ssh-keygen 等工具產生 25 個外部金鑰交叉驗證：全部載得起來，同一把金鑰在各種格式下指紋一致、且與 `ssh-keygen -lf` 相同。`tsc` / `eslint src` 0 error、`vite build` 綠燈（xterm 與金鑰管理都是開了才下載）；`i18n:scan` en / zh-CN 100%，Rust 五個語系表涵蓋全部新字串。**未實測的部分**：開發機沒有 MSVC，正式的桌面 App 沒有實際開過——WebView2 下的 xterm 渲染（WebGL / DOM 退路）、注音輸入法組字、Pageant 與 Windows OpenSSH agent、真實 PAM / OTP 的 keyboard-interactive、host key 對話框接上真後端的整條路徑（UI 只在假後端驗過）、金鑰管理接上真後端的檔案對話框，以及 macOS / Linux 上的實際操作。

## v0.32.1

**找不到 CLI 時可以一鍵在終端機安裝 / 登入。** 以前 AI 助手與 NL 查詢列找不到 CLI 時只有一行「請先安裝 Claude Code（claude.ai/install）」：那不是指令、也不是連結，使用者得自己去查該在哪個 shell 跑什麼；裝好之後還卡在登入，一樣只給一句「請在終端機執行 claude」。新增 `src-tauri/src/agent_setup.rs` 與前端 `CliSetupHint`：

- 提示列直接顯示**這台機器**的官方安裝指令（Windows `irm https://claude.ai/install.ps1 | iex`；macOS / Linux `curl -fsSL https://claude.ai/install.sh | bash`；Codex `npm i -g @openai/codex`），可一鍵複製，另附安裝說明連結。「在終端機安裝」開一個**看得見的**終端機視窗跑同一行；裝好但沒登入時換成「在終端機登入」（用解析到的絕對路徑呼叫——剛裝好時新視窗的 PATH 多半還找不到 `claude`）。切回 App 就自動重新偵測。
- 開看得見的視窗而不是背景默默跑：安裝腳本是從網路抓下來執行的，應該讓使用者看到跑了什麼、有沒有錯；登入本來就是互動式的，背景跑不了。指令由後端組（前端只送供應商與 install / login），無法藉此執行任意指令——面板顯示的就是終端機實際跑的那一行。
- Windows 用 PowerShell + `CREATE_NEW_CONSOLE`（`-ExecutionPolicy Bypass` 只作用於該行程，否則 `npm.ps1` 會被預設原則擋掉）並先從登錄檔重讀 PATH；macOS 走 `.command` 檔交給 Terminal（`osascript` 屬 Apple Event，未宣告自動化權限會被 TCC 擋掉）；Linux 依序嘗試常見終端機。

**v0.32.0 的多對話在「跨供應商」時是壞的。** 供應商（Claude Code / Codex / API）是全域單一設定，不跟著對話走：用 Codex 開了一串、再切到 Claude 開的另一串，供應商選擇器不會跟著切回去，於是那串的 `agentProvider` 對不上、thread id 被丟掉——畫面上歷史還在，模型卻接不回上文，每次切回去都要重講一遍。等於多對話只有在「從頭到尾只用一個供應商」時才成立。

- **供應商跟著對話走**。切到某一串時，一併把供應商切回那串用的那個（`asAgentProvider` 驗證過的才切；認不得的舊存檔維持現狀並丟掉 session id——那個 id 屬於一個我們叫不出名字的端點）。對話清單每一列補上供應商名稱：模型會跟著切換而變，沒標的話使用者無從得知。
- **這裡有個會互相抵銷的地雷**：換供應商的偵測 effect 本來就會清掉 session id（換了端點，舊 id 沒有意義）。切對話時把供應商一起切，正好觸發它，把剛還原好的 session id 清掉——症狀與修之前一模一樣，只是原因換了一個。加 `providerFollowsChatRef` 區分「使用者自己換供應商」與「切對話帶動的」，只有前者清。`verify:ui` 實測過：把這個旗標拿掉，兩串的 session id 都會被抹掉。
- **刪除對話時用錯了供應商判斷**。只有 API 供應商的對話歷史由我們落地（CLI 的 session 歸它自己的 CLI 管），但 `dropSessionId` 問的是「現在選的是哪個供應商」而不是「這個 session 是誰建的」。人在 Codex、刪掉一串 API 供應商的對話時，整個刪除就被跳過，夾帶查詢結果的歷史檔留在設定目錄裡。改成以該串自己的 `agentProvider` 判斷。
- 刪掉作用中那串之後「接手」的下一串，同樣把供應商帶過來（原本只還原訊息，session 一樣會掉）。

> 驗證：vitest **1195 項全通過**（新增 3 項 `asAgentProvider`——特別釘住「認不得的 id 必須回 null，不可比照 `providerMeta` 退回第一個供應商」，那會讓改過名的舊存檔被默默當成 Claude）。`verify:ui` 全套 **143 項全通過**，`assistant-conversations` 從 12 項擴到 18 項：兩串分別種成 claude / codex 並各帶一個 session id，驗清單標出供應商、切過去供應商跟著變、**兩串的 session id 都沒被丟掉**、切回來再驗一次。這六項不是裝飾——拿掉 `providerFollowsChatRef` 後其中兩項確實會紅。`tsc` 0 error、`eslint src` 0 error、`vite build` 綠燈；`i18n:scan` en / zh-CN 100%（多對話這部分無新增 key——供應商名稱用 `providerMeta().label`，本來就不是譯文；一鍵安裝那部分新增 8 條）。一鍵安裝 / 登入另有 `agent_setup` 單元測試 5 項，並以 GUI subsystem 的探針程式（無主控台、無 std handles，等同正式版 App）實際開出 PowerShell 視窗確認。**未實測的部分**：Codex CLI 沒安裝在開發機上，`codex exec resume <THREAD_ID>` 的組裝與 `thread.started` 的解析沿用 v0.30 既有實作，本次只改前端「哪一串配哪個供應商」；真正的 Claude Code 安裝流程、macOS 與 Linux 的開窗也未實測。

## v0.32.0

**三個從 GitHub issue 回報進來的問題，前兩個是同一個根因。** `desc users` 沒有任何輸出（[#6](https://github.com/markku636/db-kit/issues/6)）、反白時多框到上一行註解就「同一條 SQL 卻沒有結果」（[#5](https://github.com/markku636/db-kit/issues/5)），看起來是兩回事，其實都壞在每個 driver 各寫一份的那行「這條語句該 fetch 還是 execute」。

- **語句開頭關鍵字的判讀集中成一份**（`src-tauri/src/db/stmt.rs`）。五個 SQL driver 原本各自寫著 `sql.trim_start().starts_with("select")`，有兩個破口：**前導註解**——`-- 查詢客戶\nSELECT …` 去掉空白後開頭是 `--`，比對不中就落到 execute 路徑，回的是「影響 0 列」而不是結果集；**前綴比對**——`starts_with("describe")` 認不得 MySQL 慣用的縮寫 `DESC`，於是查看表結構這種純讀取的指令永遠回 0 列。現在統一「跳過前導空白與註解（`--` / `#` / `/* */`，可連續夾雜）→ 取第一個**完整字詞**」，各 driver 只留自己方言的關鍵字清單。順帶修掉 mssql 的 `starts_ci` 會在非 ASCII 開頭的語句上切到非字元邊界而 panic。
- **各方言的關鍵字清單一併補齊**。MySQL 補 `desc`（#6 的直接成因）與 MySQL 8 的查詢形式 `with`（CTE）/ `table` / `values`，以及會回狀態表格的 `analyze` / `check` / `checksum` / `optimize` / `repair`——漏掉的症狀和 `DESC` 一模一樣：查得到，但顯示不出來。PostgreSQL 補 `values` / `fetch`，SQLite 補 `with` / `values`。改成完整字詞比對之後 `exec` 不再是 `execute` 的前綴，mssql 兩者都列。
- **RETURNING 的偵測不再拿原文 `contains`**。`DELETE … -- MariaDB 可加 RETURNING` 這種註記會讓語句被推去 fetch，受影響列數就這樣不見了。改成先剝掉註解與字串字面值（`stmt::code_only`）再做完整字詞比對。
- **前端的「目前資料庫」前綴去重同樣認不得前導註解**。`hasLeadingDbSwitch` 取代原本直接對原文比對開頭的 regex，否則自帶 `USE` 的查詢前面加一行註解，就會被疊上第二段切庫語句，後端只認得第一段，第二段連同查詢被當成「一條」送出而報多語句錯誤。`isWriteStatement` 內嵌的那份剝註解迴圈抽成共用的 `stripLeadingComments`（順帶補上 MySQL 的 `#` 行註解）。
- **AI 助手改成多對話**（[#4](https://github.com/markku636/db-kit/issues/4)）。以前整個助手只有一串：換個庫接著問，模型手上還握著上一個庫的表結構與結果，答案就串了庫；想乾淨開始只能「清空」，而那是不可逆的，「新話題」分隔線又只斷開送給模型的上文、畫面上仍是同一串，找不回也切不回去。新增 `src/chatSessions.ts`：多串並存、各自保有訊息與後端 session id，標題列「開新對話」另起一串（舊的原封不動留在清單裡），清單顯示標題（取自第一則提問，可改名）、開串時的連線與最後更新時間，可逐串刪除。切換時會把畫面上的現況先折回舊那串，切走再切回來歷史都在。供應商對不上的 session id 照舊丟棄（那個 id 對新端點毫無意義）。
- **落地策略跟著改**。對話本體搬到 `db-kit:assistantSessions`（舊的 `db-kit:assistantChat` 只留偏好，首次啟動會把舊對話遷移成第一串，不會有人發現自己的對話不見了）。上限每串 60 則、共 30 串，超出時丟最久沒動的，但**作用中的那串一定留著**。`saveArchive` 在配額爆掉時逐步丟最舊的再試，而不是靜默放棄整份存檔——後者的後果是「這一輪之後的對話全部存不進去」，而且完全沒有徵兆；真的一串都塞不下才出聲提醒。

> 驗證：`cargo test --no-default-features --lib` **417 項全通過**（新增 14 項：`db::stmt` 9 項涵蓋連續 / 混合註解、完整字詞邊界、非 ASCII 開頭、字串字面值裡的註解標記與 `returning`；`db::mysql` 4 項針對 #5 / #6 的實際輸入；另有 1 項 **SQLite 端到端**每次 `cargo test` 都跑——同一條 SELECT 加不加前導註解必須回出一模一樣的欄位與列，且註解裡的 `returning` 不可讓 DELETE 丟掉受影響列數）。vitest **1192 項全通過**（新增 26 項：`chatSessions` 21 項涵蓋標題推導、增刪切換、裁切時保住作用中那串、壞存檔的修復、舊版單串遷移與配額退讓；`sql` 5 項涵蓋剝註解與前綴去重）。`tsc` 0 error、`eslint src` 0 error、`vite build` 綠燈；`i18n:scan` en / zh-CN 100%、0 幽靈 key（新增 13 條，zh-CN 以產生器重建，只有新增）。`verify:ui` 全套 **137 項全通過**，新增情境 `assistant-conversations` 12 項（種兩串既有對話後重載，驗讀回、切換不丟訊息、切回歷史仍在、開新不吃掉舊的、刪除作用中那串會接手下一串且存檔剩兩串）。**#5 / #6 的修正未對真實 MySQL 實測**——手上沒有回報者的環境，端到端驗證走 SQLite（跳過註解的那段是共用的 `db::stmt`，各方言只差關鍵字清單）。

## v0.31.0

**在正式環境跑一份會改資料的腳本，以前只有「確認框」這一道防線**。查詢分頁會問「這是正式環境，確定嗎？」「這句沒有 WHERE，確定嗎？」，但按下去之後改了哪些列、改之前長什麼樣、要怎麼還原，全都沒有留下來。`src/impact.ts` 早就寫好一半（把 UPDATE / DELETE 改寫成「還原用 SELECT」），只是從沒接上畫面。這一版把它做完，並搬進後端讓 GUI 與 CLI 共用：新增 `src-tauri/src/review_run/`。

- **審查並執行**：查詢分頁工具列「執行」左邊的盾牌鈕。流程是 AI 審查 → 逐句「擷取前像 → 回滾語句寫進檔案 → 執行 → 擷取後像比對」→ 腳本、`review.md`、`rollback.sql`、`diff.md`、`report.md`、`manifest.json` 與 `snapshots/*.json` 寫進使用者指定的目錄（每次一個 `時間_連線_資料庫` 子目錄）。另有「只產生備份」：只抓前像與產生回滾腳本、不執行，唯讀連線也能用。
- **為什麼逐句擷取，不是開跑前一次抓完**：腳本裡後面的語句常依賴前面的結果（先把狀態改成 x，再刪狀態為 x 的列）。開跑前抓的前像對第二句是空的，回滾就少了那批列。執行前也會對每句重新探測，前一句改了結構（例如 CREATE TABLE 之後 INSERT）時策略跟著換；某句的回滾等級因此變差、使用者又沒確認過，就停在那句之前。
- **回滾片段在執行前就落地**：每句執行前，涵蓋到這句為止的 `rollback.sql` 先寫好（檔頭標【執行中】），執行到一半斷線或 App 被關掉，目錄裡仍有能用的回滾。
- **前像不用 `SELECT *`**。driver 的 `cell_to_string` 是給畫面用的：二進位只留前 64 bytes、合法 UTF-8 的 BLOB 直接變字串、Oracle CLOB 截在 4 KB、MySQL TIMESTAMP 帶 " UTC" 後綴——拿去產 INSERT，回滾會「成功執行」並寫回一堆壞值。新增 `review_run/codec.rs`，每個欄位依方言與型別改寫成可無損往返的運算式再抓，並成對定義還原用的字面值：MySQL 二進位 `HEX()` ↔ `X'…'`、BIT 轉整數、空間型別存 SRID + WKB；PostgreSQL 一律 `::text`（每個型別的文字輸出就是它的輸入格式）；SQL Server 日期時間用 ISO 8601、float 17 位有效數字、geography 存 WKT + SRID；Oracle 固定格式的 `TO_CHAR` ↔ `TO_DATE / TO_TIMESTAMP(_TZ)`、`RAWTOHEX` ↔ `HEXTORAW`；SQLite 以 `typeof()` 記儲存類別。**做不到無損的值不寫成 NULL**，而是那列的回滾語句被註解掉並寫明原因。回滾腳本檔頭補上擷取時的 session 設定（MySQL `time_zone`、PG `DateStyle` / `TimeZone` / `standard_conforming_strings`），拿到別的用戶端執行值才不會偏移。
- **回滾依前後像比對產生**（`review_run/rollback.rs`）：同一句內固定 DELETE → UPDATE → INSERT（先騰出唯一鍵再寫回），只寫回實際改過的欄位；計算欄、rowversion 不寫回；PostgreSQL 的 GENERATED ALWAYS identity 加 `OVERRIDING SYSTEM VALUE`；SQL Server 的 identity 包成一個中間不放分號的 `SET IDENTITY_INSERT ON … OFF` 批次——IDENTITY_INSERT 是 session 層級，而查詢分頁逐句走連線池送出，拆開送的話 ON 與 INSERT 會落在不同連線上。沒有主鍵的表改找全 NOT NULL 的唯一索引，都沒有時以整列多重集合比對（重複列逐筆計數），只自動還原被刪的列。「UPDATE 之後依原鍵找不到的列」「自動編號 INSERT 找到的列數與語句回報的新增列數不符」這類不確定的情況一律註解掉。
- **DDL 的回滾沿用結構比對的同步 DDL 產生器**：擷取物件結構前後像，讓「執行後」變回「執行前」；DROP TABLE、刪欄、改型別另抓整表資料，建回結構後寫回。RENAME 則直接產生反向語句——結構 diff 會把改名看成「刪一個、加一個」，那樣產出的回滾會丟資料。
- **會被整份擋下、一句都不執行的語句**：`BEGIN` / `COMMIT` / `ROLLBACK`（本流程逐句自動提交，交易控制會落在連線池的不同連線上，留下一條開著交易的連線）、`USE` / `SET` / `DECLARE` / 暫存表 / `LOCK TABLES`（session 狀態不保證帶到下一句）、非 PostgreSQL 的程序 / 觸發器本體（BEGIN … END 裡的分號讓逐句切分失準）、`DROP DATABASE`、未代入的 `:name`。例外是回滾腳本檔頭那幾句與 db-kit 連線設定相同的 `SET`，以及 SQL Server 的 identity 批次——所以**回滾腳本本身可以再走一次審查並執行**，還原之前先備份現況。
- **語句分析**（`review_run/analyze.rs`）是 `impact.ts` 的思路移到 Rust 並擴充：不寫完整 parser，只回答「目標是誰、頂層 WHERE 在哪、尾巴砍到哪」，涵蓋 MySQL 多表 UPDATE / `DELETE a FROM a JOIN b` / `DELETE FROM a USING`、PG `UPDATE … FROM` / `DELETE … USING`、T-SQL `UPDATE o SET … FROM t o JOIN …` / `DELETE FROM o FROM …` / `OUTPUT` / `TOP (n)`、Oracle 省略 FROM、upsert（ON DUPLICATE KEY / ON CONFLICT / REPLACE）、MERGE、`INSERT … SET`、T-SQL 的 `GO` 批次分隔。答不出來就明確標「無回滾」，不猜。所有擷取查詢送出前都過 `cli::guard` 的嚴格唯讀檢查。
- **AI 審查**：提示在後端組（GUI 與 `dbk run --review-cmd` 拿到同一份），內容是腳本、逐句分析、目標表結構與估算列數，要求第一行給 `VERDICT: GO / CAUTION / STOP`，對話框顯示成徽章。**預設不送任何資料列**，「附前像樣本給 AI」要自己開。新增 AI 模式 `review`（零工具、單回合、8192 token）。順帶：**一次性模式（generate / edit / review）的 API 供應商不再把對話歷史落地**——它們沒有 session 可以續，每呼叫一次就在設定目錄堆一個檔，而審查提示可能夾帶樣本資料。
- **確認**：有語句是「部分回滾 / 無回滾」時要勾「我了解有 N 句沒有完整回滾」；正式環境連線再勾一次；唯讀連線不能執行（可以只產生備份）；AI 審查進行中兩個動作鈕都停用；AI 判「不建議執行」時確認框另外寫明。
- **AI 助手**：對話裡 SQL 區塊的「執行」遇到寫入語句時改開審查並執行，結束後把影響列數掛回那則訊息（「執行並回饋」照舊把結果交回模型）；唯讀查詢照舊直接執行。external gateway 不在支援範圍，仍走原本的確認框。
- **CLI `dbk run <腳本|-> --out <目錄>`**：沒帶 `--yes` 只產生審查與備份（與其他寫入指令的預演語意一致）；`--review-cmd "claude -p"` 把提示從 stdin 餵給任何外部指令、stdout 存成 review.md，AI 判 STOP 時預設只備份（`--ignore-verdict` 覆寫）；`--print-prompt` 只印提示；另有 `--review-samples`、`--max-capture-rows`、`--allow-incomplete`、`--allow-prod`。PostgreSQL 的 `-d` 只當 schema，沒給時用 `current_schema()`，不拿連線的 database 名稱去 `SET search_path`。
- 聊天面板的極簡 Markdown 渲染（表格 / 標題 / 清單 / 行內樣式）抽成 `src/MarkdownLite.tsx`，對話框的 AI 審查與差異預覽共用。順帶修正：標題以前只認到三級，`####` 會原樣露出來——`diff.md` 的「刪除的列 / 新增的列」正是四級標題，模型回覆也常用。查詢分頁的具名參數代入抽成一支，執行與審查並執行共用。
- 文件：新增 **[審查並執行使用指南](./docs/review-run.md)**；`docs/cli.md` 補 `run` 章節、安全模型第四層、上線遷移情境與限制；`docs/architecture.md` 補安全網規則表與模組結構；`docs/roadmap.md`、README 中英文（亮點 / 功能表 / 功能清單 / CLI 子指令）同步。截圖管線新增 `12-review-run`、`13-review-run-diff`、`14-review-run-rollback` 三個場景（`npm run make:screenshots`）。

> 驗證：`cargo test --no-default-features --lib` **403 項全通過**，本次新增 49 項單元測試（各方言的遮罩與切分、表名解析與大小寫折疊、UPDATE / DELETE / INSERT / DDL 句型、codec 的選取運算式與字面值、前後像比對與回滾語句、報告與結論解析）與 **8 項 SQLite 端到端**（每次 `cargo test` 都跑：混合 DML、前後相依的語句、BLOB / REAL 逐位元組、無主鍵表的重複列、DROP TABLE 與 DROP COLUMN 的結構 + 資料還原、擋下、需確認、擷取上限、只備份）。另有 **6 項真實伺服器端到端**（`#[ignore]`，`-- --ignored --test-threads=1`）在 Docker 上全通過：MySQL 8.4、PostgreSQL 16、**SQL Server 2022** 各兩項（型別往返 + DDL），判準一律是「執行 → 套用產出的 `rollback.sql` → 整表內容與執行前一致」，傾印刻意不用被測的 codec（MySQL `HEX()`、PG `row_to_json`、SQL Server `CAST(… AS varbinary)`）。端到端實測抓到 4 個單元測試抓不到的錯誤並已修正：空 varbinary 經 `CONVERT(…, 1)` 回空字串被誤判為不可還原、datetimeoffset 用樣式 127 會轉成 UTC 丟掉原始時區、T-SQL 的 `CONCAT` 把 NULL 的 geography 變成 `'|'`（以上 SQL Server）、SQLite 在零列結果時不回欄位清單而被當成欄數不符。`dbk run` 對 MySQL 容器實跑預演 / 執行 / 以 `dbk run` 套用回滾，資料完整還原。vitest **1166 項全通過**（新增 13 項）；`tsc` 0 error、`eslint src` 0 error、`vite build` 綠燈；`i18n:scan` en / zh-CN 100%、0 幽靈 key（前端 75 條、後端 164 條譯文，zh-CN 以產生器重建，只有新增）。`verify:ui` 全套 **124 項全通過**，新增情境 `review-run-dialog` 14 項；既有的 `sql-review-tab` 以 `/^審查/` 找下方「審查」分頁，會先命中同樣以「審查」開頭的新工具列按鈕，選擇器改為排除「審查並執行」。工具列自適應 / 收藏情境照舊通過（實測隱藏新按鈕前後，1440 寬的執行鈕位置相同——那個寬度下執行鈕本來就換到第二行）。**Oracle 尚未實測**——codec 與 identity 查詢依官方文件撰寫；**真實 AI 供應商未實測**（shim 與 `--review-cmd "echo …"` 驗過串流、結論解析與 review.md 串接）。

## v0.30.0

**AI 助手以前看不到資料庫**。它拿到的一切都是前端事先塞進提示裡的：目前選中那一張表的欄位，如此而已。於是「這個庫是做什麼的」只能靠猜，「上個月訂單多少」只能回一段 SQL 請使用者自己去跑，而模型很樂意對著它沒看過的表編出欄位來。這一版把三件事補上：讓它自己查（唯讀）、讓編輯器裡的改寫看得到差異、讓對話能講清楚要附帶什麼。

- **助手可以自己讀資料庫，而且只能讀**。新增 `src-tauri/src/dbtools/`：`list_databases` / `list_tables` / `describe_table` / `sample_rows` / `run_query` / `explain_query` 六支唯讀工具。唯讀是**機制上做不到寫入**，不是提示裡請它不要——SQL 走 `cli::guard` 的嚴格版，連 `EXPLAIN ANALYZE DELETE` 都擋（PostgreSQL 的 EXPLAIN ANALYZE 會真的執行內層語句，舊的守門放它過去）；MongoDB 拒絕 `$out` / `$merge`；Redis 只放行讀取類命令白名單（`CONFIG GET` 可以、`CONFIG SET` 不行）。一次一條語句，200 列 / 8 KB / 30 秒三道上限——工具回傳是要塞進模型上下文的，一張寬表就能把整段對話擠掉。
- **它跑了什麼，使用者看得見**。`agent-stream` 新增 `tool_result` 事件與 `tool_input` / `tool_output_preview` / `tool_rows` / `tool_ms` 欄位，聊天面板把每次工具呼叫列成可展開的清單：哪一支工具、下了哪條 SQL（照主題上色）、拿回幾列、花了多久、失敗訊息是什麼，SQL 可一鍵貼回編輯器。模型能對正式資料庫下查詢之後，「它到底查了什麼」就不再是實作細節而是稽核需求。正式環境連線第一次要給工具時另外確認一次。
- **CLI 供應商走 `dbk mcp`**，與 API 供應商用同一份實作。新增 `dbk mcp` 子指令：手寫的 MCP stdio 伺服器（JSON-RPC 2.0，五個方法），不引入框架——surface 只有這麼大，而把帶 proc-macro 的 crate 拉進精簡 binary 不划算。GUI 送出時自動找到 `dbk`、以目前連線把它掛給 Claude Code（`--mcp-config` + `--strict-mcp-config`，並逐一放行 `mcp__dbkit__*`）或 Codex（`-c mcp_servers.dbkit.*`）；找不到就退回沒有資料庫工具，面板會說明。`dbk mcp` 也能獨立給任何 MCP 用戶端用。
- **編輯器裡的 AI 改寫先看差異再套用**。選一段 SQL（或把游標放在某條語句上），右鍵 / `Ctrl+Shift+E` / 工具列「AI 動作」：解釋、最佳化、修正錯誤、加註解、轉換方言、產生測試資料、白話解釋執行計畫；`Ctrl+I` 直接用一句話描述要怎麼改。改寫類一律進差異預覽（`@codemirror/merge` 的 unifiedMergeView）：逐塊可拒絕、提案本身可手改，「接受」才寫回，而且走 `view.dispatch` 所以進 undo 歷史。先前的「貼到編輯器」是整段覆蓋，使用者無從得知模型改了哪幾行，於是只有盲目接受或整段丟掉兩種用法。提示裡另外要求「沒被要求改的行逐字元照抄」——少了這條，模型會把整段重排，每一行都顯示成變更，差異就白做了。
- **對話面板：`@` 指定範圍、`/` 用指令、SQL 區塊可就地執行**。`@orders` 把那張表的欄位與索引烘進上下文，`@db:shop` / `@file:x.sql` / `@query` / `@result` / `@error` 分別帶入其他庫、工作資料夾的檔案、以及查詢分頁的現況；送出前就顯示「已附帶 3 張表、約 4.2 KB」。**沒帶成的一律留下痕跡**（找不到 / 超出預算 / 取不到），靜默丟掉一張表的後果不是模型少知道一件事，而是它自己編一張出來。`/explain`、`/fix`、`/optimize`、`/sql`、`/schema` 免打整段提示。回應裡的 SQL 區塊可「執行」或「執行並回饋」（結果交回模型接著分析），守門與查詢分頁同一套：唯讀連線硬擋寫入、破壞性語句與正式環境要確認、逐句執行遇錯即停。
- **HTTP 供應商的對話歷史會落地**。以前它只活在 `AppState.llm_sessions` 這個 HashMap 裡，App 一關就沒——但前端帶著同一個 session id 與整段對話畫面回來，使用者看得到上文、模型卻一無所知，而且完全沒有徵兆。改存 `<config>/llm-sessions/<id>.json`（30 天 / 50 段上限，啟動時背景清理），讀失敗一律當成「沒有歷史」而不是讓對話開不起來。這些檔案夾帶查詢結果，所以與 `connections.json` 同目錄，並在「清空對話」時一併刪除。
- **唯讀連線在 external（gateway）上擋不住多語句寫入**（既有問題，這次寫聊天室的執行守門時撞到）。執行路徑對 external 刻意不做前端切分（gateway 自己會拆，切了會破壞多結果集對位），但守門也跟著拿**整批**去問 `isWriteStatement`——而那支只認語句的第一個關鍵字。於是 `SELECT 1; DROP TABLE users` 在標了唯讀的 external 連線上就這樣通過閘門，破壞性語句的確認框同理只數得到第一句。掃描單位與送出單位本來就不必相同：現在一律掃切分後的版本，送出維持原樣。
- **順帶修掉的**：`es_data_view_id` 在 `lib.rs` 的註冊漏了 `#[cfg(feature = "elastic")]`，`--features gui` 單獨建置從來編不過（預設 features 含 elastic 才沒被發現）。`llm::tools::safe_path` 的磁碟前綴判斷原本靠 `Path` 的平台語意，在 Linux 上 `C:/Windows/win.ini` 被當成合法相對路徑——改成自己判（含 UNC），三個平台同一份結論。`isDestructive` 與 `SQL_LEAD` 從 `NlQueryBar` 搬進 `aiActions`：同一段 DELETE 在生成列示警、在差異預覽不示警的話，使用者只會學會忽略警告。

> 驗證：`cargo test --no-default-features --features gui --lib`（Docker）通過，本次新增 46 項 Rust 測試（dbtools 的格式化上限與三種方言的唯讀守門、`EXPLAIN ANALYZE` 內層寫入偵測、MCP 的握手 / tools/list / 錯誤碼 / 通知不回應、Claude 與 Codex 的工具事件解析、`--mcp-config` 與 `-c mcp_servers` 的參數組裝、對話歷史的存讀 / 修剪 / 路徑逃逸）。vitest 1153 項全通過（本次新增 297 項：提示組裝、`@` 文法與預算、斜線命令展開、執行守門、工具事件 reducer）。`tsc` 0 error、`eslint src` 0 error。**尚未對真實資料庫做端對端實測**，Codex 的 `-c mcp_servers.*` 覆寫與 `--json` 的 `mcp_tool_call` 欄位名是依公開行為寫的，解析一律寬鬆（拿不到就略過），但值得在裝了 Codex 的機器上跑一次確認。

**SQL Server 的預存程序看起來全被叫成「函式」**。側欄樹從來只有一個資料夾放 routine，而那個資料夾的名字就叫「函式」——程序與函式一起倒進去。MySQL / PostgreSQL 的使用者兩種都有，還看得出來是混在一起；SQL Server 這邊手上多半只有預存程序，於是整批物件就這樣頂著「函式」的標題。追這條線的時候，同一條路徑上還有幾個真的會送錯 SQL 的地方。

- **程序與函式拆成兩個資料夾**：「預存程序」用齒輪、琥珀色，「函式」用 fx、綠色，跟樹節點自己的圖示與 tooltip 一致。兩個資料夾都預設收合，數量各自計算，每庫篩選框照舊同時吃兩邊。
- **刪除 SQL Server 的預存程序會送出 `DROP TRIGGER`**。`buildDropRoutine` 少了 mssql 分支，程序 / 函式 / 觸發器一律掉到結尾那行 trigger fallback。補上分支：T-SQL 的 `DROP PROCEDURE / FUNCTION / TRIGGER` 不收三部式名稱，所以同批次先 `USE [db];` 再以 `[schema].[name]` 刪——非 dbo 的物件（後端回的是 `sales.sp_x`）以前會被整串當成一個識別字包進 `[sales.sp_x]`。存檔時的「先刪後建」走同一支，所以編輯既有程序也一起修好了。
- **執行預存程序送的是 `CALL`**，T-SQL 沒有這個關鍵字。改成 `EXEC [db].[schema].[p] 引數`（EXEC 的引數不加括號），函式維持 `SELECT`。
- **`CREATE` 會建到登入的預設資料庫**（通常是 master），因為 DDL 直接送出、沒有帶資料庫脈絡。SQL Server 的 `CREATE PROCEDURE` 必須是批次的第一句，不能像 DROP 那樣加 `USE` 前綴，改用資料庫限定的 `sp_executesql` 包起來執行。
- **右鍵「新增程序…」給的是 `CREATE TRIGGER` 範本**：`NEW_TYPES` 與 `template()` 都沒有 mssql / oracle 那列，種類按鈕整排消失、範本落到 SQLite 的 fallback。兩者補上 T-SQL 與 PL/SQL 範本。順帶：Oracle 的定義一律帶 `OR REPLACE`，開啟既有物件時不該再勾「先刪後建」。
- **後端的型別判斷從「不是 P 就是 function」改成正向對應**。`sys.objects.type` 撈的是 `('P','FN','IF','TF','AF')`，然後 `ty == "P"` 以外全部標成函式——CLR 程序（`PC`）只要哪天被加進 IN 清單，就會直接變成「函式」。現在 `P` / `PC` → 程序，`FN` / `IF` / `TF` / `FS` / `FT` / `AF` → 函式（補上漏掉的 CLR 標量與資料表函式），對不上的碼略過不猜。觸發器查詢也補 join `sys.schemas`，非 dbo 的觸發器名稱跟程序一樣帶 schema，DROP 才刪得掉。
- **簡體中文把「程序」翻成「进程」**（OS process）。右鍵選單因此是「设计进程… / 执行进程… / 删除进程…」。zh-CN 是 OpenCC 產生的，所以修在產生器的詞表（`scripts/i18n-gen-zhcn.mjs`）而不是產物：新增 `程序 → 存储过程`，並以長詞優先的既有規則讓「預存程序」與「處理程序」先命中——後者的「程序」才真的是 OS process，維持原譯。一併掃出後端 CLI 訊息裡同源的七處（「无法列出进程 / 函数」「进程 / 函数 / 触发器数」等），以及 `未知的程序類型` 改用涵蓋三種 routine 的「例程」。英文的 `procedure` 補成大寫，與同排的 `Function` 對齊。
- 全庫物件搜尋的型別篩選給了 Oracle 一個「外鍵」選項，但 `oracle.rs` 的 `search_objects` 從不產出這個型別，勾了永遠是空的——拿掉。

> 驗證：`cargo +stable-x86_64-pc-windows-gnu test --no-default-features --lib` 316 項全通過（本次新增 5 項：程序 / 函式 / CLR 型別碼對應、未知碼不再預設成函式、查詢的 IN 清單與對應表同步、schema 限定名與 `split_schema_table` 互為反向）。vitest 855 項全通過（本次新增 13 項：SQL Server 的 DROP / EXEC / `sp_executesql` 包裝、schema 拆解，以及資料庫名為空時不產出 `null;` 的退路）。`tsc` 0 error、`eslint src` 0 error（30 則既有 warning）、`i18n:scan` en / zh-CN 維持 100%、0 幽靈 key；zh-CN 以 `node scripts/i18n-gen-zhcn.mjs` 重新產生，前端 4 條、後端 7 條變更逐條核對過，「處理程序」未受波及。**尚未對真實 SQL Server 實例做端對端實測**——語法是依 T-SQL 文件寫的，`sp_executesql` 與 `USE` 同批次的行為亦然。

**結構 / 資料比對重做：引擎搬進 Rust，GUI 與 `dbk` 共用一套**。舊的兩個對話框都是前端純 TS 在記憶體裡比：結構只看表名與欄位的名稱 / 型別 / 可空，沒有索引、外鍵、預設值、視圖、程序，也產不出 DROP；資料比對每側最多載 20,000 列，超過就只能比一段。這一版新增 `src-tauri/src/compare/`，結構與資料兩條路都在後端串流完成，六種 SQL 引擎（MySQL / MariaDB / PostgreSQL / SQLite / SQL Server / Oracle）一視同仁。

- **結構比對**：擷取整庫成 `DbSchema`（表 / 視圖 / 程序，含 DDL）→ 純函式 diff（欄位五個屬性逐項標出、索引與外鍵支援「名稱不同但定義相同 → 改名」、主鍵不看名字）→ 產生「讓目標變成來源」的同步 DDL。語句依全域順序排（先卸外鍵、建缺表、卸索引、改欄位、建索引、加外鍵、視圖、程序、最後 DROP TABLE），每句帶 `destructive` 旗標：DROP / 改型別 / 改 NOT NULL / 卸 unique 索引都算，GUI 要二次勾選、CLI 要 `--force`。引擎表達不出來的（SQLite 改型別、SQL Server 改預設值）進 `skipped` 清單而不是靜默漏掉。
- **資料比對**：兩側各開一條依主鍵排序的分頁串流做 sort-merge join，記憶體只留一頁。跨引擎字串主鍵的排序規則不一致（MySQL `_ci`、PG locale、MSSQL `_CI_AS`）是這類工具的經典地雷——這裡加了**順序守衛**，某側在比較器下不是嚴格遞增就自動改走順序無關的雜湊比對，結果一樣精確。值先正規化再比：`1.0 == 1.00`、`1 == true`、`2024-01-01T00:00:00Z == 2024-01-01 00:00:00`、JSON 鍵序、CHAR 尾空白、Oracle 的 `''` 即 NULL。
- **套用同步是兩階段的**：掃描期間 DML 先 spool 到暫存檔，掃完才分批（500 句一交易）重放——邊 OFFSET 分頁邊改目標會讓頁面位移。掃描被截斷（`max_rows` / 取消）時**永不輸出 DELETE**，這條規則從舊對話框沿用下來。某批失敗時整批回滾、再逐句重放隔離壞列；`--stop-on-error` 則整批停下。目標連線標了 `prod` 要另外 `--allow-prod`；前端另有唯讀連線閘門。
- **整庫模式**：兩側資料表交集逐表比（略過視圖與無主鍵表），可先以 COUNT / MIN / MAX 預檢跳過看起來相同的表；進度走 `compare-progress` 事件，可中途取消並拿到部分結果。
- **結構快照**：資料庫右鍵「儲存結構快照…」存成 JSON，比對時目標可選「快照檔案」——即時 vs 快照、快照 vs 快照都行。載入是嚴格的：壞檔直接報錯，不會像結構快取那樣退成空結構然後產出一整串 DROP TABLE。
- **GUI 只做結構比對**，兩種粒度：資料表右鍵「結構比對…」（單表）、資料庫右鍵「結構比對…」（整庫多選、逐表狀態 icon、點列 drill-in、彙總腳本）。資料列比對留在 CLI——在 GUI 裡它是個會改動目標資料的長時間作業，而使用者九成的需求是「這兩個庫結構差在哪、怎麼補上」，兩件事擠在同一個對話框只是讓後者變難用。同步腳本可複製、送到目標連線的查詢編輯器，或直接執行（含破壞性語句時多一格「我了解」勾選）。報告可匯出 Markdown / HTML / JSON。
- **目標可以是另一條連線**，不限同連線的其他庫。連線下拉列出所有同族且已連上的連線（含來源自己），選了跨連線會明說「同步 SQL 會送到目標連線」。目標庫預設挑一個**不是來源**的庫——預設成來源自己會讓對話框一開就卡在「來源與目標相同」、比對鈕是灰的。
- **報告可附 AI 總結**：把差異摘要（不含任何資料列）送給目前設定的 AI 供應商，要它產出風險與執行順序，不要 SQL。串流顯示、可中途停、可重新產生；匯出的 Markdown / HTML / JSON 都帶這段（HTML 會跳脫——模型輸出同樣是不可信的文字）。
- **CLI**：`dbk schema snapshot|show`、`dbk compare schema --dst … [--sync] [--include-drops] [--apply] [--exit-code]`、`dbk compare data <table>|--all --dst … [--sql|--apply] [--precheck] [--include-deletes]`；`--apply` 沒帶 `--yes` 就是預演。
- 順手修掉一個潛在錯誤：`transfer.rs` 自帶的 `qualified()` 對 SQL Server 只給兩段式 `[db].[table]`（T-SQL 會讀成 *schema*.object），現在與 `cli/dispatch.rs`、前端 `sql.ts` 統一到 `db/sqlgen.rs` 的三段式版本。SQLite 補上 `list_foreign_keys`（`PRAGMA foreign_key_list`），比對才看得到外鍵。
- **CLI 的 `-d` 對 PostgreSQL 修正語意**。`-d` / `--src-db` / `--dst-db` 指的是「要檢視的命名空間」，而 PG 是唯一命名空間（schema）與「要連上的資料庫」不同軸的引擎——舊行為把 schema 名寫進 `ConnectionConfig.database`，於是 `--dst postgres://…/testdb --dst-db public` 在連線階段就死在 `database "public" does not exist`。現在 PG 以連線自帶的資料庫為準，旗標只當 schema（連線沒指定時才補位）；其餘引擎行為不變。這條在 `compare` 之外也影響既有的 `-d`，是本次實測跨引擎比對時才打到的。
- **補上 `stress` 指令缺的 9 條英文 help 譯文**。`cli/mod.rs` 有個 `debug_assert`：clap help 文字含中文卻查不到 en 譯文就 panic。壓力測試那組（v0.27 加入）從沒收進 `locales/en.rs`，所以 debug build 下 **`dbk --lang en` 不論跑什麼子指令都直接 panic**（release build 因 assert 被編掉而僥倖沒事）。順帶補齊 `ConnArgs` 的說明。

**實機打出來的 12 個引擎錯誤**。上面那版是照各家文件寫的；真的架起 MySQL 8.4、PostgreSQL 16 與兩台 SQL Server 2022 逐條打過之後，以下每一項都是「語句產得出來、看起來也對，套用時才炸或更糟——套用成功但結果是錯的」：

- **SQL Server 的欄位型別沒有長度**。`table_columns` 只選 `sys.types.name`，於是 `nvarchar(50)` 回成 `nvarchar`。比對看不出 50 → 200 的差異是小事；真正的問題是同步產出的 `ALTER COLUMN [c] nvarchar` ——**T-SQL 省略長度等於 `nvarchar(1)`**，一句同步就把整欄截成一個字元。改成用既有的 `mssql_type_str` 帶上 max_length / precision / scale（與 PG 的 `format_type`、Oracle 的回法對齊）。
- **SQL Server 的視圖 / 程序 / 觸發器同步會建到錯的資料庫**。T-SQL 的 `CREATE`、`DROP VIEW / PROCEDURE / FUNCTION / TRIGGER` 一律拒收三部式名稱（Msg 166），而 `CREATE VIEW / PROCEDURE / TRIGGER` 又必須是批次的第一句——兩條規則夾起來，語句就沒辦法自己指定資料庫，只能靠連線當下 USE 在哪。跨連線同步時那正好是**來源**庫。現在包成 `EXEC [目標庫].sys.sp_executesql N'…'`，名稱只留 `[schema].[obj]`，資料庫由外層指定。
- **SQL Server 改不了被索引蓋住的欄位**（Msg 5074）。產出的 `ALTER COLUMN` 必定失敗，而使用者只會看到一句紅字、不知道要自己先拆索引。現在一般索引自動「卸 → 改欄位 → 重建」（全域順序本來就排得下）；主鍵 / 唯一索引多半由約束建立、`DROP INDEX` 卸不掉，改記進 `skipped` 並**抽掉**那句注定失敗的 ALTER。
- **PostgreSQL 的欄位型別掉精度**。`information_schema.columns.data_type` 給的是 `character varying`，長度在另一欄；於是 varchar(50) vs varchar(20) 比起來相同，合成的 CREATE TABLE 也沒有長度。改用 `format_type(atttypid, atttypmod)`。
- **PostgreSQL 的複合外鍵變成笛卡兒積**。`list_foreign_keys` join `key_column_usage` × `constraint_column_usage` 不配序號，雙欄外鍵回出 4 列 → 產出的 `ADD CONSTRAINT` 欄位重複。改走 `pg_constraint` 的 `unnest(conkey, confkey) WITH ORDINALITY`。
- **PostgreSQL 的 `CREATE INDEX` 帶了 schema 前綴**（`CREATE INDEX "s"."ix" ON …`），PG 直接語法錯誤——索引名不可限定。
- **PostgreSQL 的 view / routine / serial 跨 schema 同步是靜默錯的**：`pg_get_viewdef` 把本體裡的表限定在**來源** schema，函式定義同理，`serial` 欄位的 `nextval('來源.seq')` 會讓兩個 schema 共用同一個序列。語句全都套用成功、再比一次也看不出差異——但目標讀的是來源的資料。視圖改成加註記、函式與 serial 改進 `skipped`。
- **MySQL 的 `MODIFY COLUMN` 會吃掉 `ON UPDATE CURRENT_TIMESTAMP`**：重下的欄位規格沒有從 EXTRA 帶回這段，同步完那欄就不再自動更新。（只取一個 token——MySQL 8.0.23+ 會在後面接 `INVISIBLE`。）
- **MySQL 的視圖 DDL 帶著來源庫名**，`SHOW CREATE VIEW` 回的是 `` `來源庫`.`v` ``，於是同一份視圖在兩個庫之間永遠「有差異」，而同步出去的定義又指回來源庫。改在擷取時就剝掉。
- **布林值寫成目標讀不懂的字面值**：PG 的 `true` 直接塞進 MySQL 的 `tinyint(1)` 會整批失敗。改成依**目標欄位型別**決定（不是依比較模式——後者在兩側型別不同時會判錯）。
- **PG 的 `character varying` 被當成 CHAR 補空白**，尾端空白的差異因此完全看不見。
- 「只有原始 DDL 不同」（字元集 / 引擎 / 註解）的表，以前 `columns_changed` 空、`skipped` 也空，畫面上顯示有差異卻給不出任何語句也不說為什麼；現在一律記一筆 skipped。

> 驗證：`cargo +stable-x86_64-pc-windows-gnu test --no-default-features --lib` **345 項全通過**，另有 **34 項需要真實伺服器的 `#[ignore]` 測試全通過**（`-- --ignored --test-threads=1`）。單元部分本次新增 60+ 項：正規化 / diff / DDL 各引擎語法與全域順序 / 快照嚴格載入 / merge-join 順序守衛與 hash_diff 一致性 / DML 產生 / CLI 命名空間旗標 / 以兩個 SQLite 檔做端到端。
>
> 實機測試分四組，判準一律是「同步後再比一次必須零差異」，而且會回頭讀目標的 catalog 確認東西真的建對（例如 `varchar(20)` 沒被截成 `varchar(1)`）：
> - `compare::it_mysql`（MySQL 8.4）4 項：深度結構同步冪等、`DiffOptions` 逐項收斂、分頁跨頁計數、整庫略過與套用。
> - `compare::it_pg`（PostgreSQL 16）7 項：結構同步冪等、程序 DROP 排序與複合外鍵、`DiffOptions`、值正規化、文字主鍵策略、截斷停用 DELETE、壞列隔離。
> - `compare::it_cross`（MySQL ↔ PG）7 項：跨引擎只依家族比型別且拒產 DDL、雙向 DML 方言、排序規則不一致時退雜湊比對、欄名大小寫。
> - `compare::it_mssql`（**兩台獨立的 SQL Server 2022，11433 / 11434，兩條連線**）5 項：跨連線深度同步冪等（含非 dbo schema、視圖、程序、觸發器、雙欄外鍵、被索引蓋住的欄位）、快照往返、單表範圍保留 schema 前綴、表達不出來的變更落進 `skipped` 且一句都不產、每一句都限定到目標庫而不漏出來源庫。
>
> 既有的 Docker 整合測試（MySQL / PostgreSQL / MongoDB / Redis / stress）11 項一併通過。vitest 856 項全通過（新增 compareModel / compareReport）；`tsc` 0 error、`eslint src` 0 error（30 則既有 warning）；`verify:ui` 98 項全通過，`compare-dialogs-open` 擴充到 18 項（含 AI 總結的串流回填——`tauri-shim.mjs` 這次補上真正的事件投遞，以前 `plugin:event|listen` 是回個號碼就算了，任何走事件的路徑在瀏覽器裡都驗不到）。`i18n:scan` en / zh-CN 維持 100%。
>
> **Oracle 仍未實測**；Oracle 與 SQL Server 的 `exec_batch` 目前走預設逐句 autocommit（非整批交易）。

**介面語言新增越南語（Tiếng Việt）**。第六個語系，規則與日 / 韓完全一樣：`t()` / `t!` 的 key 仍是繁中原文，查無譯文時退回**英文**而不是露出中文，所以部分收錄就能上線，不必等全部翻完。

- **前端** `src/locales/vi.ts` 收 1,476 條，與 ja / ko 同一組核心 key（工具列 / 對話框 / toast、短標籤、AI 供應商設定、結構 / 資料比對）。產生時先濾掉 ja / ko 表裡已經沒人使用的 15 條過時 key，因此 `i18n:scan` 下 vi 的覆蓋率與日韓同步（1458 / 2662，54.8%）、幽靈 key 為 0，而過時 key 比日韓少 15 條。
- **後端** `src-tauri/src/locales/vi.rs` 收 198 條（`AppError` 外層包裝、設定 / keychain、CLI 輸出與 clap 的 help），另附 `vi_ext.rs` 擴充點。`Lang::Vi` 佔 `AtomicU8` 的 5 號（既有語言的編號不動），`from_code` 一併認 `vi` / `vi-VN` / `vi_VN` / `vn` 這幾種 OS locale 寫法。
- `dbk --lang vi` 與 `DBKIT_LANG=vi` 同步生效；`--lang` 的 help 文字、`value_name` 與 `docs/cli.md` 的旗標表都補上 `vi`。
- 譯名取向：資料庫術語用工程圈講得出口的越南語（bảng / cột / chỉ mục / truy vấn / khóa chính），各家產品的專名（topic、collection、offset、shard、exchange、routing key）維持英文不硬翻——硬翻反而讓人對不回原本的介面。

> 驗證：`cargo +stable-x86_64-pc-windows-gnu test --no-default-features --lib` 343 項全通過（`i18n::tests` 的語言碼往返、`AtomicU8` 往返、「英文查得到就不該退回繁中」三項都擴充到涵蓋 `Lang::Vi`）。vitest 856 項全通過（`htmlLangAttr` / `replyLanguageLine` / `promptLanguageName` 各補一條 vi 斷言；`LANGUAGES` 的往返測試本來就會掃到新語言）。`tsc` 0 error、`eslint src` 0 error（30 則既有 warning）、`i18n:scan` vi 0 幽靈 key。**尚未在實機 GUI 逐畫面目視**——長字串（越南語普遍比中文長 1.5–2 倍）在窄欄位的斷行還沒看過。

**貼上連線字串要點四次才會填表**。入口藏在「從連線字串匯入」按鈕後面：點按鈕 → 展開第二個輸入框 → 貼上 → 再按「解析並填入」。而最直覺的動作——直接把整串貼進「主機」欄——只會把它原封不動倒進 host。順著這條線把解析器吃得下的格式盤點了一遍，也挖出四個會**靜默吃掉使用者資料**的問題。

- **連線字串改成對話框頂端的常駐欄位，貼上即解析**。「主機」與「名稱」欄也攔貼上：看起來是連線字串就改走解析，不是就完全不介入（判別在 `src/connString.ts`，保守優先——寧可漏判，也不要劫持一次正常的貼上）。套用後列出實際變動的欄位（密碼遮罩）並留一顆「復原」，而不是套用前再插一層確認：這張表已經十幾欄還要捲動，modal-in-modal 只會更難用。欄位映射抽成純函式 `applyParsedToForm`，與 40 個 `useState` 的快照 / 還原共用同一份 `ConnFormFields` 型別——少寫一個欄位 TS 就會報錯。
- **解析器從 767 行的單檔拆成目錄模組** `db/conn_url/`，`parse_url` 由 175 行縮成一條偵測鏈：`normalize`（雜訊）/ `standard`（URL 主體）/ `kv`（分號與空白 KV）/ `vendor`（廠商方言）/ `params`（共用工具）。偵測優先序與每條防誤判護欄都寫進模組 doc。
- **新增格式**：SQLAlchemy 等框架方言後綴（`postgresql+psycopg2://`、`mysql+pymysql://`）、libpq keyword/value（`host=… port=… dbname=… sslmode=…`）、`jdbc:mysql|mariadb|postgresql|sqlite`（帳密可放 query string）、`valkey(s)://` 與 `redis+tls://`、Redis 的 `?db=N` 與 `?ssl=true`、Oracle 的 `jdbc:oracle:thin:@//host/svc` / `@host:port:SID` / `@ALIAS` 與 TNS descriptor、Elasticsearch 的 `http(s)://` 與 Elastic Cloud ID、Kafka 的 client properties 區塊（含從 `sasl.jaas.config` 的 JAAS 字串挖出帳密）。雜訊容錯：外層引號、`export DATABASE_URL=` 前綴、尾端分號、終端機折行，以及 `psql "postgres://…"` 這類整行指令貼上。
- **Npgsql 的 `Host=…;Database=…` 被判成 SQL Server**。ADO.NET 偵測器看到 `database=` 就收，而 `host` 不在它的 server 別名表裡——於是類型錯、host 是空的，卻回報解析成功。現在分號 KV 依識別鍵分流：命中 MSSQL 專屬鍵（`Initial Catalog` / `Encrypt` / `TrustServerCertificate`…）→ SQL Server，否則有 `host=` 且無 `server=` → PostgreSQL，其餘維持 SQL Server 不變。Npgsql 的 `SSL Mode` 是 PascalCase，另外翻成 `postgres.rs` 讀的小寫 libpq 詞彙。
- **匯入 Elasticsearch / Kafka 的帳密，存檔時會被自己清掉**。`build()` 的 `usesAuth` 對 elastic 看 `es_auth`、對 kafka 看 protocol 是否 SASL，而匯入路徑從來沒設過這兩個鍵——帳密明明填進欄位了，按下儲存又被當成「這個類型不需要認證」抹掉。Oracle 同理漏了 `connect_type`，SID 字串會被靜默當成 service name 連線。三條分支補上。反過來，Elastic 的 `es_auth` 只在 URL **真的帶帳密**時才發 `basic`，不發 `none`——發了會害使用者之後手動補的帳密掉進同一個坑。
- **Mongo 多主機**（`mongodb://h1:27017,h2:27017/db`）以前整串塞進 host，`build_mongo_uri` 再接一次 `:{port}`，組出 `h1:27017,h2:27017:27017` 這種連不上的 URI。改成取第一個 seed，其餘成員由 driver 自 `replicaSet` 發現（功能等價）。Kafka 的 bootstrap 清單則維持原樣保留——`kafka/config.rs` 對含逗號的 host 本來就直接採用。
- Redis 的「資料庫（選填）」改標成「**資料庫索引**（選填）」、placeholder 給 `0`：它是 0 起算的數字索引（上限來自 `CONFIG GET databases`），不是名稱。維持文字輸入而非下拉——連線前拿不到實際上限。
- `parse_connection_url` 加上選配的 `kind` 參數，前端把對話框當下選的類型當提示傳進去：Oracle EZConnect、裸 `host:port`、SQLite 檔案路徑本身都不帶類型資訊，沒提示只能報錯。但提示會讓類型一定判得出來、等於關掉「判不出就報錯」那道防呆，所以補了 `looks_structured`：URL / `jdbc:` / TNS / 含 `=` 的 KV / 檔案路徑 / `host:port` 才收，單一裸字（`localhost`、一段密碼）一律拒絕。
- `decode_cloud_id` 從 `db/elastic/config.rs` 搬進 `db/conn_url/`——`elastic` 是 cargo feature，而連線字串解析沒有 gate（精簡 CLI 依賴它），兩邊得共用同一份解碼邏輯；`base64` 因此改為非選配依賴（純 Rust 無相依的小 crate）。`config.rs` 以 `pub use` 取回同一個名字，原呼叫點與其單元測試不動。`docs/cli.md` 的 `--url` 格式清單一併重寫，並註明 Kafka / Elasticsearch / RabbitMQ 三種格式雖然解得出來，CLI 卻不支援那三種類型（`ensure_cli_kind`），免得文件承諾了 CLI 做不到的事。

> 驗證：`cargo +stable-x86_64-pc-windows-gnu test --no-default-features --lib` 345 項全通過，其中 `conn_url` 93 項（本次新增 64 項：格式偵測順序、每條防誤判護欄、四個資料遺失回歸，以及使用者回報的那串原始字串）。vitest 1153 項全通過（本次新增 27 項：`looksLikeConnectionString` 的正負向判別——裸主機名 / 密碼 / SQL 片段都不可被攔、`applyParsedToForm` 的欄位映射與三個帳密遺失回歸）。`tsc` 0 error、`eslint src` 0 error、`i18n:scan` en / zh-CN 維持 100%。**未對真實資料庫做端對端實測**——解析與填表都在純函式層驗證，實際用解析出的設定連線沒跑過。

## v0.29.1

**點開「收藏」旁的箭頭，清單被壓成一條縫**（[#2](https://github.com/markku636/db-kit/issues/2)）。收藏做成分裂式控制項：左半星星一鍵存／取消存、右半箭頭開清單，兩半共用一組圓角，靠外框的 `overflow-hidden` 把各自的直角切掉。問題是那個外框同時也是下拉的定位錨點（`relative`），而下拉是它的子元素——於是圓角裁切連著把下拉一起裁了：420×166 的面板實際只畫得出按鈕大小的 61×18，回報截圖裡那條擠在一起的東西就是它。清單一直都在、也點得到，只是看不見。

- **定位與裁切拆成兩層**：外層只留 `relative`（下拉的錨點），`rounded` + `overflow-hidden` 移到內層那對按鈕上。圓角照舊，下拉不再被裁。
- **只有這一處中招**。工具列其他下拉（歷史、片段、跨庫、「更多」）的錨點 `div` 都是純 `relative`，沒有裁切；分裂鈕是唯一一個把兩件事放在同一層的。
- **補上驗得出來的回歸測試**：`verify:ui` 新增 `saved-queries-dropdown-not-clipped`，同時量「面板自己的盒子」與「逐層與會裁切的祖先取交集之後看得到的範圍」，兩者對不上就算失敗。既有的收藏案例只斷言項目文字在不在 DOM——這種純 CSS 的裁切，文字一個字都不會少，斷言全過。
- **順手修好被卡住的冒煙測試**：`scripts/tauri-shim.mjs` 少了 `has_stored_password`（v0.26.11「缺帳密時連線前先提示」新增的指令沒同步進打樁），雙擊連線就拋例外，`verify:ui` 全套在第一步就停住。

> 驗證：同一個案例在修正前後各跑一次——修正前面板 420×166、看得到 61×18（重現回報截圖），修正後 420×166 完整露出，三筆收藏連分組標頭都在。`verify:ui` 93 項全通過（打樁補齊前是整套跑不動）、vitest 810 項全通過、`tsc` + `eslint src` 0 error（維持既有 32 則 warning）。

**鎖定畫面重排成一張卡片**。舊版是「一疊置中的東西」：112px 圖示、標題、40px 臉部圖示、11px 紅字、按鈕、兩條虛線底線的小字連結，全擠在同一個 10px 間距的直欄裡，沒有任何層級——而那顆 40px 臉部圖示還跟按鈕上的圖示重複了一次。這一版把全部收進 400px 的卡片，由上而下「識別 → 狀態 → 錯誤 → 主要動作 → 替代動作」，每一層只有一個主角。

- **錯誤一律進主要按鈕上方的提示框**（`role="alert"` + 圖示 + 邊框），密碼錯誤、生物辨識失敗、生物辨識不可用共用同一個位置，同一時間最多一則。以前錯誤是塞在不同地方的 11px 紅字，密碼那條在輸入框下、生物辨識那條在圖示下。
- **替代動作從「虛線底線的 11px 小字」升成 secondary 按鈕**（「改用密碼」/「改用 Windows Hello」，各自帶鑰匙 / 臉部圖示）。那是這個畫面上第二重要的動作，長得像註腳不合理；被鎖在外面的人本來就在找它。
- **識別標記 112px → 80px，右下角加鎖頭徽章**（外圈用卡片底色描 4px，像從圖示挖出來的，不是貼上去的貼紙）。卡片有邊界之後不需要靠圖示撐版面，而鎖頭直接說明了「為什麼停在這裡」。
- **「無法解鎖？」收進卡片底部的分隔區，做成可展開**（`aria-expanded` + 轉向箭頭）。展開後路徑放進 well、右側一顆複製鈕；路徑**只在分隔符後斷行**（`<wbr>`）——原本的 `break-all` 會把 `app_settings.json` 切成「.js / on」，要人照著去刪檔案的字串切成那樣等於沒給。
- **`Button` / `Input` / `Select` 補 `lg`（h-10）**：鎖定畫面是單一任務的全螢幕畫面，工具列密度的 28 / 32px 放在大片留白裡會小得像連結。三個一起加才對得齊，`Button` 的圖示也跟著 14 → 16px。
- 日 / 韓補上自救指引缺的兩條譯文；英文那兩句的接合處少了空白（`…json即可解除`、`）。`），一併修掉。

> 驗證：以 Tauri IPC 打樁在瀏覽器內跑 production build，密碼模式與生物辨識模式（含失敗提示、「改用密碼」）各拍一張，「無法解鎖？」展開後路徑在 `%APPDATA%\dev.dbkit.app\` 之後斷行、`app_settings.json` 保持完整。`tsc` + `eslint src` 0 error、vitest 810 項全通過、`verify:ui` 93 項全通過、`i18n:scan` en / zh-CN 維持 100%。

## v0.29.0

**AI 助手多了兩個供應商：任何 Anthropic 相容或 OpenAI 相容的 API**。原本只有本機 CLI 一條路（Claude Code / Codex + 你自己的訂閱登入），沒裝、公司不給裝、或想用自家地端模型的人等於用不到助手。這一版把「不開子程序、直接打 HTTP」那條路補上：填 Base URL、API Key 與模型就能用，官方 API、代理（OpenRouter / DeepSeek / Kimi / GLM / Groq）與地端推論（Ollama / LM Studio / vLLM）都接得上。四種供應商在面板上平等，助手與「AI 生成查詢」列共用同一個選擇。

- **不用官方 SDK crate，手刻兩家的 wire format**。本案的重點正是「第三方相容端點」，而 SDK 對欄位與版本的嚴格度反而是阻礙（相容端點常常少一個欄位、多一個欄位）。Anthropic 走 `POST {base}/v1/messages`、OpenAI 走 `POST {base}/chat/completions`，SSE 逐 token 解析後轉成既有的 `agent-stream` 事件 —— **前端不必分辨後端是誰**。
- **API 供應商沒有 CLI 的內建工具，所以自己實作一組**：`read_file` / `list_files` / `search_files` / `write_file`，全部限制在助手工作資料夾內（路徑出現 `..`、絕對路徑或磁碟前綴一律拒絕），沒有 shell、沒有網路搜尋。工具迴圈也在 Rust 端自己跑：回合上限 16 次，同一支工具連續三次同參數就中止（小模型很容易卡在那裡空轉）。設定畫面直說「API 供應商沒有網路搜尋」，不讓人以為切過去什麼都一樣。
- **相容性差異各給一條降級路徑，而不是整個功能掛掉**：`max_tokens` 被拒就改送 `max_completion_tokens`、`temperature` 不接受非預設值就整個不送。Base URL 也做正規化 —— 結尾有沒有 `/v1`、自帶路徑（`/anthropic`、`/api/paas/v4`）都能用，規則寫成純函式並釘上測試。
- **金鑰只進 OS keychain**（service `db-kit`），前端只能寫入與查詢「有沒有」，永遠拿不到明文；也可以用 `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` 環境變數覆寫。錯誤訊息只取回應內容前 300 字，不回送出去的內容。
- **HTTP 沒有伺服器端 session**，所以對話歷史存在 App 記憶體裡（關掉即消失），每回合整串重送前會修剪：最多 40 則、序列化 200 KB，而且**保證不留下落單的 tool_result**（兩家 API 都會對落單的那筆回 400）。
- **人設與技能（四種供應商共用）**：助手的系統提示詞可以改（留白用內建預設），另可存多組具名的「技能」範本 —— 內建四組（SQL 效能診斷 / 資料模型審查 / 唯讀安全至上 / 遷移腳本），可勾選複用、可複製成自訂。CLI 後端走 `--append-system-prompt`（codex 沒有等價旗標，改併進提示本文最前面），API 供應商走 `system` 欄位。NL→SQL 只吃人設不吃技能：技能是給對話用的工作方式，套在「只回一句 SQL」上只會把輸出帶偏。
- 供應商偵測跟著改：API 供應商沒有執行檔可找，改成「有 Base URL 就算裝好、有金鑰或是地端端點就算登入」；設定畫面的「測試連線」直接跟端點要模型清單（`GET {base}/models`），要不到就退回手填，不當成錯誤。

> 驗證（併回遠端 0.26.11 那條線之後重跑）：`cargo test` 266 項全通過（本次新增 21 項：Base URL 正規化、兩家 SSE 解析與跨 chunk 的中文不亂碼、工具參數跨 chunk 累積、工作資料夾越界路徑被拒、歷史修剪不留落單 tool_result）、`cargo check --no-default-features`（slim CLI 不含 AI，reqwest 掛在 gui feature 後）綠燈、`tsc` + `eslint src` 0 error、vitest 810 項全通過。**尚未對每一家第三方端點做端對端實測**——降級路徑是依兩家公開文件與常見代理的回應實作的。

## v0.28.0

**「關於 DB Kit」多了一段贊助**。db-kit 免費、也會一直免費：這一版只是把「想道謝的人找不到門」補起來 —— 沒有任何功能被關到門後，也不會有任何東西跳出來提醒你去按它。

- **四個固定金額（US$5 / 10 / 15 / 25）各一顆按鈕，外加「其他金額」走 PayPal.Me**。刻意不做成一條「隨意」連結：「隨意」把「要不要贊助」變成「該給多少才不失禮」，而後者要想，想了就關掉了；四個金額是四個不用想的選項。連結一律以系統瀏覽器開啟（沿用「關於」裡其他連結的作法）。
- **位置在連結列之後、授權行之前**。會打開「關於」的人多半是為了查版本或找回報入口，那些事辦完了才輪得到「這東西幫了我」；排到更上面只會擋住功能。
- **五種介面語言都有譯文**：繁中原文為 key，en / zh-CN / ja / ko 皆已補齊（`其他金額`、金額按鈕的 tooltip、與那句「請我喝杯咖啡」）。
- 連結收在新的 `src/donate.ts` 單一來源，README 的贊助段與新增的 `.github/FUNDING.yml`（repo 頁面的 ♥ Sponsor）用的是同一組；換收款帳號時三處都要改。

> 驗證：`tsc --noEmit` 綠燈、`eslint src` 0 error（維持既有 32 則 warning）。贊助按鈕本身只做一件事——把 URL 交給 `api.openExternal`，沒有新的後端指令、沒有網路請求、沒有遙測。

## v0.27.0

**AI 助手多了一個選擇：OpenAI Codex**。右側助手面板與查詢面板的「AI 生成」列都多了一個供應商下拉，Claude Code 與 Codex 二選一，切一次兩邊同時跟著換。設計前提沒變：**一律走本機 CLI + 你自己的訂閱登入，不收也不存 API key**（Claude Pro/Max 或 ChatGPT Plus/Pro），db-kit 只負責把提示餵進 stdin、把 NDJSON 串回畫面。

- **兩家的「限制副作用」機制不同，各自用它原生的那一套**，沒有硬套成同一組旗標。Claude 走工具允許清單 + `dontAsk`（清單外一律自動拒絕，shell / MCP / Task 全被擋）；Codex 沒有等價的工具閘門，改用 OS 層沙箱 `--sandbox`：唯讀問答與 NL→SQL 生成走 `read-only`（不可寫檔、不可連網），「可寫腳本檔」走 `workspace-write` 並以 `--cd` 把可寫範圍綁死在助手工作資料夾。**這兩層不等價，值得知道**：Codex 在 read-only 下仍可能執行唯讀指令（`ls` 之類），Claude 則是連 shell 都拿不到。
- **Codex 沒有 token 級串流**。`codex exec --json` 的回答在 `item.completed` 一次到齊，不像 Claude 的 `--include-partial-messages` 逐字吐；因此選 Codex 時畫面是「想一下 → 整段出現」，工具動作（Command / Edit / WebSearch / MCP / Plan）仍會即時標示。前端不為此分支，兩者都只是「把 text 事件附加上去」。
- **多輪對話各接各的**：Claude 用 `--resume <session_id>`、Codex 用 `exec resume <thread_id>`。切換供應商時**只重置對話串接、不清空訊息**——對方的 id 拿過去必定失敗，但已經看到的回答不該憑空消失。
- **模型選擇也分家**。Claude 維持 opus / sonnet / haiku 下拉（別名穩定）；Codex 改成自由輸入，留白就用 `codex` 自己的預設。理由很現實：Codex 的模型名稱換得比誰都勤，寫死一份清單只會過期，而過期的下拉比沒有下拉更糟。兩邊各記各的模型，別名互餵只會炸。
- **偵測與提示跟著供應商走**：`where` / `which` 找不到時，Claude 提示 `claude.ai/install`、Codex 提示 `npm i -g @openai/codex`；登入判定 Claude 看 `~/.claude/.credentials.json` 或 `ANTHROPIC_API_KEY`，Codex 看 `$CODEX_HOME/auth.json`（預設 `~/.codex`）或 `CODEX_API_KEY` / `OPENAI_API_KEY`。找不到執行檔時可用 `DB_KIT_CLAUDE_BIN` / `DB_KIT_CODEX_BIN` 指定路徑。
- 後端的 Tauri 指令與事件一併改成供應商中立：`claude_detect` / `claude_send` / `claude_cancel` → `agent_detect` / `agent_send` / `agent_cancel`，串流事件 `claude-stream` → `agent-stream`。前端 `ClaudeStatus` → `AgentStatus`（多一個 `provider` 欄位回聲後端實際採用的供應商），供應商偏好抽成 `src/aiProvider.ts` 讓助手面板與 NL 查詢列共用。

> 驗證：`cargo check` 綠燈、`tsc` + `eslint src` 0 error、vitest 746 項全通過、`i18n:scan` en / zh-CN 100%，四語系幽靈 key 與新增的過時 key 皆為 0。**尚未在裝有 `codex` 的機器上做端對端實測**——Codex 分支的旗標與 `exec --json` 事件解析是依官方非互動模式文件實作的，第一次實跑請留意 `codex exec resume <id> -` 是否吃 stdin 提示。Claude 分支的行為與 v0.26.1 相同（只換了指令與事件名稱）。
## v0.26.10

**Ctrl+N 開新查詢，編輯器裡卻是某段舊的查詢**。查詢分頁 id 會回收號碼（關掉「查詢 2」再開，`nextQueryTabId` 又發 `__query__:2`），而分頁關掉時它在 localStorage 的草稿（`db-kit:querySql:<連線>:<分頁>`，per-連線 × per-分頁）並沒有跟著刪——新分頁一掛上就從同一把鍵讀回上一個分頁留下的內容。Ctrl+N 沒帶入範圍 SQL（沒選樹節點、或選在連線節點）時尤其明顯：新分頁本該是該類型的預設起手式，看到的卻是幾天前關掉的那段。v0.26.9 把這個列為「已知不變」，本次補上。

- **新增 `queryDrafts.ts`**：草稿鍵（`sqlStoreKey`）從 App.tsx 移出來，加上反解（`parseSqlStoreKey`）與清理（`pruneQueryDrafts`）。清理以「不在開啟清單裡的分頁」為準而不是「剛關掉哪一個」，單關 / 關其他 / 全部關閉一次涵蓋，也順帶把改版前累積的孤兒草稿掃乾淨；掃的是**所有連線**下的同號草稿，否則換條連線又撿回舊內容。形狀對不上 `nextQueryTabId` 產物的鍵（`:0` / `:1` / 前導零）一律不碰。
- **走 store 既有的 `queryTabs` 訂閱**（與 v0.26.9 寫回工作階段同一條），不在各 close mutation 逐一插；啟動時也跑一次。
- **清掉前先存進查詢歷史**（帶當時的連線名）：v0.26.9 提到「關掉分頁草稿還在」順帶讓誤關的救得回來——這個保障改由「歷史」承接，不再靠殘留的草稿。
- **仍開著的分頁完全不動**：草稿只在分頁關閉時才清；關掉 app 再開，上次開著的分頁與各自的內容照舊還原（v0.26.9 的行為不變）。

另補一處 v0.26.9 介面字級的收尾：**「關於」對話框底部的連結列在放大字級時會擠出對話框**——改為可換行（標籤本身不斷行，容不下時整顆按鈕換行，大字級下排成 2×2）。

> 驗證：`tsc` + `eslint`（0 error）綠燈、vitest 全通過（本次新增 15 項：鍵的往返與非草稿鍵 / 非法形狀不誤刪、跨連線清理、home 舊鍵、全部關閉不動其他 db-kit 鍵、多筆刪除不漏；store 端單關 / 關其他 / 全部關閉真的清掉草稿並進歷史、關掉再開同號分頁不再有舊草稿、切分頁 / 開表分頁不動草稿）。

## v0.26.9

**關掉 app 再開，上次那幾個查詢分頁不見了**。編輯器內容其實一直都存著——`db-kit:querySql:<連線>[:<分頁>]`，per-連線 × per-分頁，重開也還在。缺的是「當時開著哪幾個分頁」：store 的 `queryTabs` 初值寫死成單一 `["__query__"]`，所以重開永遠只掛出一個 home 分頁。開了三個分頁分別放著三段還沒跑完的查詢，隔天打開只剩第一個，另外兩段草稿雖然還躺在磁碟上卻沒有分頁承接，對使用者來說就是「上次的查詢沒被記住」。

- **新增 `session.ts`**（對標 `connReadonly` / `pins` 的純前端 localStorage 模組）：`db-kit:session` 記下開啟中的查詢分頁 id 清單與上次停留的那一個，store 初值改從它還原。分頁內容不需要一起存——各分頁掛載時本來就會自己去讀 `loadPersistedSql`，分頁一還原，內容就跟著回來。
- **寫回走 store 訂閱一次，不逐一插 persist**。`queryTabs` 與 `activeTabKey` 散在十幾條 mutation 裡（新增 / 關閉 / 關其他 / 全部關閉 / 切換，還有 `markDisconnected` 與各 `closeTab*` 的落點計算），逐條插遲早會漏掉一條，也管不到日後新增的路徑。
- **切去看某張表不會把「停在查詢 3」忘掉**。`activeTabKey` 在表分頁上時沿用上次記住的查詢分頁；那個分頁真的被關掉了才退回第一個。
- **表分頁刻意不還原**：它要有實際連線才開得起來，而啟動時不自動連線（密碼在 keychain、gateway 連線還要 OTP、正式環境更不該自己連上去）。所以查詢分頁是在使用者連上某條連線、主工作區從空狀態切回來的那一刻一起出現的。
- **上次把查詢分頁全關光就照實還原成沒有分頁**（分頁列只剩「+」），不擅自補一個回去。只有「沒有存檔」（首次啟動）或存檔損毀才退回單一 home 分頁；`:0` / `:1` / 前導零這類 `nextQueryTabId` 產不出來的 id 一律濾掉，避免掛出一個永遠對不上草稿的幽靈分頁，分頁數也設了上限 50。

> 已知不變：關掉某個查詢分頁不會刪掉它在 localStorage 的草稿，而 `nextQueryTabId` 會回收號碼——關掉「查詢 2」後再按「+」，拿回來的仍是舊草稿。這是既有行為（也順帶讓誤關的分頁救得回來），本次未改。

> 驗證：`tsc` + `eslint`（0 error）綠燈、vitest 786 項全通過（本次新增 15 項：分頁 id 形狀的合法 / 非法邊界、存檔損毀與空清單的區別、上限截斷、active 退回規則、表分頁不覆寫記憶，以及 store 新增 / 切換 / 關閉 / 全部關閉四條路徑真的寫回存檔）。`verify:ui` 未跑——本機沒有 playwright。

**能調的只有程式碼字級，介面本身沒得調**。v0.26.8 把跳窗最大化與程式碼字級收成全域偏好，但那個 A− / A＋ 只驅動 `--code-font-size`——查詢編輯器與程式碼區塊變大了，側欄的連線名、工具列標籤、資料格、詳細資料面板全都還是原本的大小。4K 螢幕或視力吃緊的使用者想把整個介面放大，只能改 OS 的顯示縮放，連帶把其他 app 一起放大。

- **新增 `uiFont.ts` 與「設定 → 字級 → 介面字級」**（6 段：最小 12 / 小 14 / 標準 16 / 大 18 / 特大 20 / 超大 22 px，存 `dbkit:uiFontSize`）。做法是改 `<html>` 的 `font-size`——Tailwind 的字級（`text-xs` / `text-sm`…）與間距刻度（`p-2` / `gap-3` / `w-7`…）都是 rem，所以文字與版面**等比**一起長大，不會出現「字變大了但列高沒跟上」的擠壓。預設 16px 即現行外觀，沒調過的使用者畫面零變化。
- **`text-[11px]` 這類任意值小標籤也跟著放大**。Tailwind 會把任意值編成固定 px（全案 200+ 處，正好是放大介面時最需要一起長大的字），故在 `styles.css` 以同名同特異性的規則改寫為 rem——本檔在 `@tailwind utilities` 之後，同分時後者出線，不需要 `!important`。日後新寫的 `text-[Npx]` 補一行即可。
- **跳窗寬度改用 rem**（`sm` 420 → `26.25rem` 等），否則放大字之後每個欄位都還在原本的 420px 裡換行；溢出仍由 `max-w-[94vw]` 收尾。側欄與詳細資料面板維持 px：它們本來就可拖曳並記住寬度，換成 rem 會跟使用者拖出來的值打架。
- **開機腳本先寫一次 CSS 變數**（`index.html`，判準與 `readStoredUiFontSize` 一致），才不會先以預設字級畫完骨架屏與首屏、React 掛載後整個版面再跳一次。
- **程式碼字級與介面字級刻意各自獨立**，並在同一段設定裡並排：想放大介面但把 SQL 維持在慣用字級（或反過來）都是常見需求，硬綁在一起反而難用。程式碼字級同時收進設定對話框（原本只在跳窗標題列摸得到），Ctrl `+` / `-` / `0` 照舊。
- **zh-CN 產生器補了三條規則**（`scripts/i18n-gen-zhcn.mjs`）：`字級` → 字号（OpenCC 給的是「字级」）、`跳窗標題列` → 跳窗标题栏（AXIS 的 列→行 會把 title bar 轉成「标题行」，但表頭列那幾句仍需要「标题行」，故只鎖定完整說法），另把兩句先前手改過的譯文收進 `SENTENCE`，避免下次重跑又被蓋掉。

> 驗證：`tsc` + `eslint`（0 error）綠燈、vitest 786 項全通過（本次新增 5 項：clamp 邊界與 NaN、存檔損毀 / 超界回預設、CSS 變數與 localStorage 往返、刻度合法性）。`verify:ui` 借用他處的 playwright 跑過 89 項全綠，其中 9 項為本次新增的 `ui-font-size-global`——含「`text-[11px]` 在 20px 下等比放大到 13.75px」與「程式碼字級不受影響仍 13px」這兩條最容易默默失效的斷言。

**新增連線的類型選擇器太高，視窗矮一點就得捲動才看得完**。12 種資料庫類型依分類分組，但每個分類都各佔滿版一整排——「文件」「鍵值」「搜尋引擎」「其他」各只有 1 種類型，卻各吃掉一列 4 欄寬的空間，六個分類疊起來比對話框內容區還高（1280×800 下內容 769px、可視 605px），選個類型還得先捲動。

- **分類區塊改為依內容寬度流動排列**（外層 `flex-wrap`）：每個分類只佔自己需要的寬度，單類型的分類自動與鄰組併排；卡片寬度固定（92px，容得下最長的 Elasticsearch 不截字），分類內超過 4 種才換行。同樣 12 種類型，高度從 769px 縮到 407px，1024×640 的視窗也能一次看完全部類型，不必捲動。

**右鍵選單比視窗高的時候，底部的項目永遠構不到**。全案有十餘個手刻的 `fixed z-[90]` 選單面板，各自只寫 `left/top`：側欄那組（App.tsx 的 MenuPanel）有夾回視窗，其餘（側欄連線 / 資料庫、資料格列 / 欄 / 儲存格、分頁列、Kafka 群組 / 訊息列）連夾都沒夾——在畫面下半部按右鍵，選單直接掉出視窗外。就算夾回來，側欄連線選單有 24 項、513px 高，比矮視窗（或投影機 / 筆電外接低解析螢幕）還高時，面板又沒有 overflow，捲也捲不動，「刪除連線」這類收在底部的危險操作永遠點不到。

- **收斂成共用的 `ui/MenuPanel`**（背板 + 面板 + Esc 關閉 + 定位），13 個手刻面板全數換裝：先把位置夾回視窗內；面板比視窗還高時才給 `maxHeight` + `overflowY:auto`——平常維持 `overflow:visible`，向右展開的子選單（複製資料表 / 維護 / 傾印 SQL）不會被裁掉。量測用 `scrollHeight`（內容自然高度）而非 rect 高度，避免上一輪套過 maxHeight 後第二次就判斷不出塞不下。
- 420px 高的視窗實測：24 項的側欄連線選單自動限高（404px）、滾輪可捲到底、「刪除連線」可見可點；560px 視窗則單純夾回視窗內完整可見，不觸發捲動。

> 驗證：`tsc` + `eslint`（0 error）綠燈、vitest 786 項全通過。`verify:ui` 借用他處的 playwright 跑過 89 項全綠；另以臨時腳本量測類型選擇器高度（開源 11 種 / DBKIT_EXTERNAL=1 的 12 種皆 407px、1024×640 一次顯示）與三種視窗高度下的右鍵選單幾何。

## v0.26.8

**同一顆按鈕得按兩次才會排版**。v0.26.7 讓 `json` / `jsonb` 欄位開窗即排版，但在 qland 上打一句 `SELECT * FROM CustBetLimit` 點開 `BetSetting`，看到的還是擠在一行的四百個字元，而 footer 的按鈕已經寫著「原始格式」——按一下先被壓成更短的一行，再按一下才真的縮排。兩個原因疊在一起：

- **查詢結果拿不到欄位型別**，v0.26.7 只好以「唯讀結果才自動排版」為界；而能對回單表、可就地編輯的結果集正好落在界線的另一邊——實務上最常查 JSON 欄位的就是這種結果集。
- **「已排版 / 單行」的判斷是拿 `JSON.stringify` 逐字元比對**。MySQL 回 JSON 欄位時會正規化成 `{"a": 1, "b": 2}`（冒號與逗號後帶一個空格），跟 `JSON.stringify` 的 `{"a":1,"b":2}` 不相等，於是被判成「已經排版過了」，按鈕翻成「原始格式」，第一下按下去是壓單行。

- **不再看宣告型別，改看值本身**：是結構化 JSON（物件 / 陣列）就排版，純量與非合法 JSON 原樣顯示。型別資訊只有資料表分頁拿得到、查詢結果永遠沒有，拿它當界線等於把最常見的情境排除在外。連帶移除只服務舊判準的欄位型別 map（`typeMap`）與 `autoFormat` prop。
- **原值是單行的，寫回前壓回單行**。自動排版只為了好讀，不該連帶改變資料庫裡的存法——VARCHAR 有長度上限，縮排空白跟著存進去可能寫入失敗。想把某欄改存成縮排格式走「產生 UPDATE 腳本」，那條路以視窗裡的內容原樣產生。
- **「單行」的判準改成「沒有換行」**，不再逐字元比對。MySQL 那種帶空格的單行值因此被正確認出來，按鈕第一次按就縮排；`wasCompact` 用同一套判準，免得自動排版的縮排在套用變更時被寫回資料庫。

**跳窗最大化與程式碼字級收成全域偏好**（`ui/modalChrome.tsx`）。看一份長預存程序常要連開好幾個跳窗（清單 → 編輯 → 執行結果），每開一個都重新放大一次沒有意義：兩者都改存 localStorage，切一次之後每個跳窗都照著開，重開 app 也留著。

- 標題列多一組控制：最大化 / 還原，以及程式碼類跳窗才出現的 A− / A＋（也吃 `Ctrl` `+` / `-`，`Ctrl` `0` 回預設 13px，範圍 10–28px）。快捷鍵以引用計數裝一次全域監聽，巢狀跳窗不會一次跳兩級，也只在有跳窗開著時生效。
- 字級走 CSS 變數 `--code-font-size`，三個 CodeMirror 編輯器的主題與 `.code-scale` 區塊都讀它，所以查詢編輯器本體會跟著一起變，不會出現「跳窗裡放大了、關掉又變回小字」。
- `Modal` 新增 `codeZoom`（裝的是程式碼 / 等寬內容）與 `noMaximize`（版面本來就固定小的確認框）兩個開關，其餘二十來個跳窗跟著套同一份外殼 class。

> 驗證：`tsc` + `eslint`（0 error）綠燈、vitest 766 項全通過。`verify:ui` 未跑——本機沒有 playwright。

## v0.26.7

**JSON 欄位每次都得手動按一次「格式化 JSON」才讀得懂**。儲存格檢視器一律照資料庫存的樣子顯示，而 JSON 欄位存的就是壓成一行的字串——四百多個字元、好幾層巢狀擠在同一行，開窗第一件事永遠是把手移到 footer 按一下格式化。真正想看的資訊（哪個 GameTypeId 的 LimitGroup 是什麼）在按下那一下之前根本讀不出來。

- **宣告型別是 `json` / `jsonb` 的欄位，開窗就已經排好版**。判準是 information_schema 的欄位型別，不是「內容看起來像 JSON」：VARCHAR 裡的緊湊 JSON 若被擅自排版，使用者改一個字再套用就會把縮排一起寫回去，可能撞欄位長度上限。資料表分頁本來就為了欄位 comment 查過一次 `tableColumns`，順手把型別記在同一份 map 裡，不多一趟查詢。MariaDB 的 JSON 是 `longtext` + `CHECK(JSON_VALID())`，型別上分辨不出來，維持手動。
- **查詢結果沒有型別資訊**（`QueryResult` 只回欄名與字串），改以「唯讀結果才自動排版」為界：唯讀不會寫回，看到縮排只有好處；能就地改的結果集保守不動。
- **「格式化 JSON」變成雙向切換**：已縮排時按鈕變成「原始格式」，按下去回到單行。兩個方向都以視窗裡目前的內容為準，所以編輯過的內容不會被丟掉。自動排版不算「未套用的編輯」——`dirty` 改成跟排版後的初值比對，「套用變更」維持 disabled，不會出現「什麼都沒改卻可以套用」。
- **右鍵多一項「產生 UPDATE 腳本（僅此欄）」**：資料格與查詢結果都有，儲存格檢視器 footer 也有一顆（用視窗裡排版 / 改過的內容產生）。只 SET 這一欄、WHERE 用主鍵定位、表名限定資料庫，開一個**新**查詢分頁承接——不直接寫入，也不蓋掉目前那條查詢。既有的「複製為 UPDATE」是整列所有欄一起 SET，改單一 JSON 欄位時會把沒動到的欄一併蓋回去，兩者並存。
- **刻意不受「可編輯」限制**：唯讀連線（qland 正式環境）自己不能改，正是最需要一份 SQL 交出去的情境。所以把「能不能把這一列對回原表」與「這條連線能不能寫」拆成兩件事（`conn` / `writable`）：唯讀時照樣解析得出目標表與主鍵、照樣產生腳本，只是不給就地編輯。真要執行時仍會被唯讀連線的防護擋下。

> 同一份提交也帶進工作區既有、尚未提交的「結果集就地編輯」（`queryEditTarget.ts` ＋ 連線表單的唯讀開關）——上面的 `conn` / `writable` 拆分建立在它之上，它本身尚未有獨立的 CHANGELOG 條目。

> 驗證：`tsc` + `eslint`（0 error）綠燈、`vite build` 通過、vitest 766 項全通過（新增 9 項：JSON 型別判定含 MariaDB longtext 反例、排版的純量 / 非合法 JSON / 冪等性、單欄 UPDATE 的複合主鍵與單引號 / 反斜線跳脫）。`verify:ui` 未跑——本機沒有 playwright。

## v0.26.6

**限定到別的庫的表（``FROM `Siebog`.`SiteConfig` ``）完全沒有欄位提示**，在 qland 的正式環境連線上尤其明顯——那裡的用法幾乎都是全限定名。原因是「按需載入」只掛在「打 `其他庫.` 那個點」那條路上：寫在 FROM 後面的限定名雖然解析得出來（庫 = Siebog、表 = SiteConfig），但那個庫的結構沒載入，`resolveRef` 找不到就整個補全回 `null`，沒有人負責去把它抓進來。

三件事疊起來才會讓人覺得「這個連線的提示壞了」：連線沒設定 `database`、工具列停在「（預設資料庫）」時，自動完成的「目前庫」退回 `list_databases` 的第一個非系統庫（該連線上是 `BetDetail`，不是使用者實際在用的 `Siebog`）；語句又一律限定到 `Siebog`；而正式環境連線依政策不把結構快取落地磁碟，所以磁碟上也沒有一份 `Siebog` 可以救。同一套寫法在測試環境沒事，只是因為那兩個連線的結構快取剛好就是 `Siebog`，裸表名對得上。

- **欄語境也走按需載入**：語句裡出現「這個連線有、但結構還沒載入」的限定庫時，當場把該庫的結構抓進來，這一次的補全視窗就出得了欄位。載回來的結構先放進 source 內的暫存（等 React 下一次 render 才進 schema 的話，那個補全視窗早就過去了），解析時一併查它，所以同一句之後的按鍵都是同步命中。
- **`其他庫.` 與 `FROM 其他庫.表` 兩條路共用同一個 loader**：每個庫只會真的載一次，併發的按鍵共用同一個 promise。載回來是空的（未連線 / 權限不足 / 空庫）就記下來不再重試，之後一律同步回 `null`——否則每按一鍵都回一個註定沒有候選的 Promise。
- **「不該跳窗」的判斷移到載入之前**：空前綴又不是剛打完關鍵字 / 逗號 / 運算子的位置本來就不跳窗，那就更不值得為它跑一趟整庫查詢。未限定的表名一律不觸發載入（沒有庫可以指），對話框情境（沒有跨庫資訊）行為完全不變。
- 順帶：庫清單拿不到時（`list_databases` 失敗）限定名這條路仍願意試一趟。寫在 FROM 後面的限定名是使用者明講的一張表，不像打點打到一半那樣容易只是誤觸。

> 驗證：以截圖中的原句重現（``SELECT * FROM `Siebog`.`SiteConfig` `` 之後打 `WHERE con`，主庫 `BetDetail`、`Siebog` 未載入）——修正前候選為 `null` 且按需載入一次都沒被呼叫，修正後回出該表欄位、`onNeedDatabase` 恰好被呼叫一次。另補 5 項單元測試（限定名按需載入並在後續按鍵同步命中、跨庫 join 一邊已載一邊按需、載不到不重試且轉回同步、不跳窗的位置不載入、未限定表名不載入）。`tsc` + `eslint`（0 error）綠燈、vitest 751 項全通過。

## v0.26.5

**資料格最後一欄拖寬一次之後就再也調不動**。欄寬拖曳只改寬度，不管被拖的那條界線還在不在看得到的地方。中間欄沒事——它們的右緣永遠夾在格子裡；最後一欄不同：一旦拉到表格總寬超過格子可視寬度，它的右緣（連著那條 6px 把手）就被推到格子外，落在右側面板底下，而拖曳過程中格子又不會自動水平捲動（`scrollLeft` 全程沒動），於是把手再也抓不到——該欄等於只能調整一次。

- **拖曳中自動把被拖的界線捲回可視範圍**（`useLayoutEffect` 監看寬度變更，界線超出 `clientWidth` 就補等量 `scrollLeft`）：界線釘在格子右緣、游標繼續往右就繼續變寬，放手時把手仍在可抓範圍內。
- **最後一欄的界線在「操作欄」那一側多一個把手**。原本只有欄內側 6px，而它右邊緊貼 32px 的刪除鈕欄——視覺上的「表格右緣」其實不是那條界線，本來就難瞄準；兩側各 6px 之後等效 12px。刪除鈕不受影響（把手只加在表頭格）。
- **共用的 `useColWidths` 一併補上同一段**：查詢結果、處理程序、伺服器查詢、Routine 執行結果、Kafka 訊息表共用這支 hook，同樣的死路也在。它沒有格容器的 ref，改成往上找最近的水平捲動祖先。

> 驗證：以 Tauri IPC 打樁在瀏覽器內跑同一份前端重現（AI 助手面板開啟、4 欄可編輯表、表格 752px / 格子可視 988px）——修正前連續拖最後一欄三次只有第一次生效（160 → 460，之後界線停在 x=1280、格子右緣 1248，把手落在面板底下）；修正後三次全部生效（160 → 460 → 760 → 960），界線每次都被捲回格子右緣。另驗「從操作欄側抓」也能調（160 → 250）、列刪除鈕仍可點。`tsc` + `eslint`（0 error）綠燈、vitest 746 項全通過、`verify:ui` 冒煙 80 項全通過。

## v0.26.4

**選任一連線就整頁掛在「發生未預期的錯誤」上（`Minified React error #185`）**。v0.26.1 給查詢工具列加了「面板夠寬才留『查詢』/『跨庫』兩個文字標籤」，判準綁在 `dense`（`barTier >= 1`）上。但 `barTier` 正是「右側按鈕組有沒有換行」的量測結果，而左右兩組在同一個 flex 列裡搶同一份寬度，於是兩個 `useLayoutEffect` 開始互相餵食：

```
barTier 0 → 標籤在   → 右組換行   → 降到 barTier 1
barTier 1 → 標籤收掉 → 右組多拿約 66px → 不再換行 → 升回 barTier 0 → …
```

同步的巢狀更新一路累積到 React 的上限，整棵樹被錯誤邊界接走，畫面只剩一個錯誤對話框。**症狀之所以是「每個資料庫連線都出錯」**：連上線之後左組才多出連線與資料庫兩個下拉，剛好把右組推進這個遲滯窗（實測外層列約 1180px），所以空白啟動時看不出問題，一選連線就必炸。

- **左組標籤的判準換成 `rowNarrow`（外層列寬 < 720px）**。那一列的寬度由面板決定（側欄 / AI 助手 / 視窗），與 `barTier` 無關，迴圈從結構上就不存在；存的又是布林值，值沒變 React 直接 bail out。收放的視覺結果和原本幾乎一樣，只是門檻改成一個穩定的量測值。
- **`measure` 加一道震盪保險**：連續 8 次量測都在改階就停手。正常縮放中間必然夾著「這次不用改」的量測而讓計數歸零，不會誤觸；真的再冒出同類耦合時，代價是版面停在某一階、稍微不理想，而不是整個 app 死掉。原本的遲滯（記住「這個寬度裝不下本階」再嚴格大於才升回去）只在「可用寬度不隨階數改變」的前提下成立，這次就是那個前提被打破，所以除了修根因也補上保險。

> 驗證：以本機真實連線設定與結構快取重現（Tauri IPC 打樁在瀏覽器內跑同一份前端），外層列 620–1500px 每 2px 雙向掃描共 880 個寬度——修正前 1182px 必炸並取得完整堆疊（`measure` → `setBarTier` → `checkForNestedUpdates`），修正後零錯誤，且標籤在 720px 門檻正確收放。`tsc` + `eslint`（0 error）綠燈、vitest 746 項全通過。

## v0.26.3

**鎖定畫面的識別標記從 64px 放大到 112px**。v0.26.1 把它從壓扁的 hero banner 換成方形 App 圖示，形狀對了，但尺寸沿用工具列那一顆的 `w-16 h-16`——鎖定畫面是全螢幕覆蓋、上下都是大片留白，64px 的磚放在正中央小得像顆 favicon，撐不起這個版面。

- 圓角同比例跟著放大（`rounded-2xl` 16px → `rounded-[28px]`），維持和原本一致的方角觀感；只放大邊長不動圓角，磚會顯得比原本更方。
- 圖示來源改引 `128x128@2x.png`（256×256）而不是 `128x128.png`。磚是 112px，在 2x DPI 需要 224px 才不會被放大到發軟，128px 的母檔剛好不夠用。仍然是直接引 `src-tauri/icons` 的產出檔，`npm run make:app-icon` 重產時自動跟上。

> 驗證：`tsc` + `eslint`（0 error）+ `vite build` 綠燈、vitest 746 項全通過；另確認 `128x128@2x` 已進 bundle（`dist/assets/128x128@2x-*.png`，97782 bytes 與母檔一致）。

## v0.26.2

**匯出連線改為「進階匯出」：逐筆挑連線、逐類挑機密，而且 PROD 連線一律不含帳密**。原本的匯出是一顆按鈕包三件事——問一次 passphrase、跳存檔對話框、把全部連線連同全部機密（密碼 / SSH / OTP）整包寫出去。要分給同事一組測試環境連線，就得連正式環境的密碼一起遞出；想只給連線資訊不給密碼，做不到。現在工具列的「匯出連線」開的是一個對話框：連線清單依側欄群組分區、可搜尋、可勾選（全選 / 全不選 / 排除 PROD），機密分成四類各自可勾（資料庫密碼、SSH 密碼與私鑰 passphrase、OTP secret、側欄群組歸屬），passphrase 要輸入兩次。

- **PROD 連線（`options.prod`）一律不帶帳號與任何機密，勾選對它無效**。這條硬規則落在後端新模組 `conn_export`，GUI 與 `dbk conn export` 共用同一份 —— 不會出現「GUI 擋住、CLI 繞過」。連 `username` / `ssh_username` 一起抹掉是刻意的：帳號是「帳密」的另一半，而匯出檔是可攜的密文，複製出去就能離線暴力破解，正式環境的登入資訊不該進到這種檔案裡。對方拿到的仍看得出這是哪台機器、什麼驅動、哪個 port，只是登入資訊要自己補。
- **空值代表「這次沒帶」，不是「請清空」**。沒勾的機密以空字串寫入，匯入端沿用既有的跳過邏輯（不覆寫 keychain）；帳號同理——匯入時若檔案裡的 `username` 是空的、本機這筆連線又已經有值，就沿用本機的。少了這條，匯入一份 PROD 匯出檔會把本機早就填好的帳號抹掉。
- **輸出路徑每次都要現選**。存檔對話框不再預填 `db-kit-connections.dbkitenc`：預填檔名 + 對話框停在上次的資料夾，等於一路按 Enter 就把上一份同名檔靜默蓋掉。對話框本身也不記上次路徑（每次開啟都是全新狀態）。沒給預設路徑時部分平台不會依過濾器補副檔名，因此使用者沒打副檔名時由前端補上 `.dbkitenc`，匯入端的過濾器才看得到這份檔。
- 後端指令 `export_connections_encrypted` 多收一個可省略的 `scope`（`ids` / `include_password` / `include_ssh` / `include_otp` / `include_groups`），回傳值從筆數改為 `{ count, redacted }`，`redacted` 是其中因 PROD 規則被抹掉帳密的筆數（匯出完的 toast 會講明）。`scope` 省略時＝全部連線 + 全部機密，也就是改版前的行為，`dbk conn export` 走的正是這條（只是同樣吃 PROD 規則）。

> 驗證：後端新增 `conn_export.rs`（範圍挑選 + 機密政策 + 加密寫檔）與 5 項單元測試，最重要的一項是「三個 `include_*` 全開時 PROD 仍必須空手而回」；`cargo test --lib` 240 項全通過（11 項需 live 服務，照舊 ignored）。前端新增 `ExportConnectionsDialog.tsx`（lazy chunk，首包不含），`tsc` + `eslint` + `vite build` 綠燈、vitest 746 項全通過；`i18n:scan` en / zh-CN 100%，四語系幽靈 key 與過時 key 皆為 0（順手清掉舊流程留下的 3 條）。

## v0.26.1

**開了啟動鎖定就看不到開場動畫**——v0.26.0 的鎖定閘門把 banner 整段跳掉了。鎖定畫面是 `z-[400]`、開場動畫是 `z-200`，兩者同時掛載時 banner 一定被蓋住，當時的處置是「鎖著就直接標記播完、解鎖後也不補播」，於是只要啟用了密碼或生物辨識，啟動看到的第一個畫面就是鎖定畫面，品牌開場等於不存在。改成**依序播**：banner（1.5 秒，按任意鍵或點擊可跳過）→ 鎖定畫面 → 主介面。OS 生物辨識提示因此晚 1.5 秒才彈，這是刻意的——那顆 modal 一出現就沒人在看背景了，先彈等於 banner 還是白播。解鎖後直接進主介面，不補播（不然每次解鎖都要多等一輪）。

- 鎖定畫面的識別標記改用**方形 App 圖示**（`src-tauri/icons/128x128.png`）。原本指向 1280×520 的 hero banner，塞進 `w-16 h-16` 的圓角磚會被壓扁成一團認不出是什麼的色塊。直接引用產出的圖示檔而非在 `src/assets` 另存一份，`npm run make:app-icon` 重產圖示時這裡自動跟上，不會和母檔漂移。

> 驗證：`tsc` + `eslint` + `vite build` 綠燈、vitest 746 項全通過；另以 Playwright 在 production build 上跑無頭實測（假後端回報「已啟用生物辨識」），確認四件事——開場 banner 顯示中、此時鎖定畫面尚未掛載、banner 播完後鎖定畫面才出現且開場動畫已卸載、解鎖後直接進主介面不補播。

## v0.26.0

**指紋 / 臉部辨識解鎖（Windows Hello、macOS Touch ID）與閒置自動鎖定**。啟動閘門從「一組密碼」變成兩把互相獨立的鎖：有感測器的機器刷指紋就進得去，沒有的照樣用密碼，兩個都開就是兩種解法。「設定 → 啟動密碼」因此更名為**啟動鎖定**。

- **安全模型一個字都沒變，文案也刻意不升級**。這仍然只是**開啟 App 的閘門**：不加密任何資料、連線機密仍在 OS keychain、`dbk` CLI 不受影響、刪掉 `app_settings.json` 就解除。生物辨識比密碼強的地方在於「當面驗證」而非「更難破解」——把它講成加密保護，會讓人以為連線密碼受到了它並不存在的保障。設定頁那段說明因此照舊。
- **兩個開關互相獨立，不是二選一**。`biometric_unlock`（布林）與 `startup_password_hash`（Argon2id PHC）各存各的，任一為真即鎖定。只開生物辨識是合法狀態，於是 `verify_startup_password` 的語意得跟著修：**未設密碼時從回 `true` 改為回 `false`**。舊版「沒密碼＝沒鎖」時那樣寫沒問題（前端也只在有密碼時才叫它），但生物辨識加進來之後，那就是一條任意字串都能過的旁路。
- **改動鎖之前要先過得了那道鎖**，比照既有的「改密碼要先驗目前密碼」：開啟生物辨識必須當場驗證成功（順帶確認這台機器真的驗得過，不會存進一個開不了的鎖）；關閉時驗證失敗**還能改用啟動密碼**——少了這條退路，感測器一壞就只剩去刪設定檔一途。
- **閒置自動鎖定**（關閉 / 5 / 15 / 30 分 / 1 小時）。判定用 `Date.now()` 相減而非 `setTimeout`：闔蓋休眠期間 timer 不會前進，而那段時間正是最該算進閒置的——用 timer 的話，闔蓋一整晚回來反而還剩幾分鐘才鎖，語意完全相反。命令面板另有「立即鎖定」（未啟用鎖定時不出現）。
- **重新鎖定是疊上去，不是把主介面卸載掉**。冷啟動維持早退不掛載（鎖著就不該去抓連線資料），但閒置鎖定若比照辦理，查詢結果、開著的分頁、未存的 SQL 會一併蒸發——鎖個螢幕不該賠掉半小時的工作。所以 `relocked` 與 `lockState` 是兩個狀態，覆蓋層走 `z-[400]` 且**完全不透明**（半透明或只加模糊等於把結果集留在螢幕上給人看，鎖了跟沒鎖一樣）。
- **平台綁定自己寫，沒有引第三方 crate**。官方 `tauri-plugin-biometric` 是 `#![cfg(mobile)]`，桌面版整包不編譯；`robius-authentication` 把父視窗寫死成 `GetDesktopWindow()` 且用 `windows 0.56`（Tauri 是 0.61，會多編一份）。Windows 端 `windows 0.61` + `Win32_System_WinRT` 的 `IUserConsentVerifierInterop` 約 60 行、macOS 端 `objc2-local-authentication` 的 `LAContext` 約 60 行，都掛在 `gui` feature 後，slim CLI（`--no-default-features`）不編。Linux 誠實回報不支援（polkit 是授權不是「證明你本人在場」，fprintd 又只涵蓋指紋機種），開關以停用狀態呈現並引導改用密碼。
- 三個做錯就當掉、而且不是編譯錯誤的細節，都寫在 `biometric.rs` 的註解裡：**先問 `CheckAvailabilityAsync` 再叫驗證**（略過這步在未設定 Hello 的機器上會 hang 住不返回）、**在專屬 MTA 執行緒上跑**（`IAsyncOperation::get()` 是阻塞的，在擁有父視窗的 STA 上阻塞會和 modal 互鎖）、**交出真正的 HWND**（傳 null 或桌面視窗，Hello 對話框會跑到 App 後面，使用者看到的就是「按了沒反應」）。macOS 端則是每次都開新的 `LAContext`（重用會讓上一次成功在一段時間內直接放行），且 `localized_reason` 不可為空字串（會丟 ObjC 例外，穿過 Rust frame 就是整個 process abort）。
- 可用性判斷與實際驗證用的 policy 刻意不同：macOS 判斷用 `DeviceOwnerAuthenticationWithBiometrics`（否則只要有登入密碼就會回 Ok，沒有 Touch ID 的 Mac 也被判成「有生物辨識」），驗證則用 `DeviceOwnerAuthentication`（濕手指刷不過時還能用開機密碼過關）。
- 鎖定畫面的自救指引改為**依平台顯示正確的設定檔路徑**（先前一律寫死 Windows 的 `%APPDATA%\…`，macOS / Linux 使用者照著找只會撲空），文案也涵蓋生物辨識；`LockScreen` 與啟動鎖定設定各自抽成 `src/LockScreen.tsx` / `src/AppLockSettings.tsx`（原本都內嵌在 5,600 行的 `App.tsx` 裡）。

- **App 圖示推近 1.3 倍**。原圖裡海豹連尾鰭橫跨整張畫布，頭臉只佔一半左右，縮到工作列 / 開始選單搜尋的 16~32px 就糊成一團藍灰色團塊，認不出是哪個 App。改成往頭部推近、尾鰭出血裁掉，小尺寸才有足夠面積表現五官（圓角圖磚輪廓不變）。來源改由 `scripts/make-app-icon.mjs` 從 `brand/icon-source.png` 產生（`npm run make:app-icon` → `npm run tauri icon src-tauri/app-icon.png`）；`make-favicon.mjs` 不再兼差輸出 App 圖示，兩條線的母檔本來就不同。

> 驗證：後端新增 `biometric.rs`（三平台 `status` / `verify`）+ 5 個 command（`app_lock_status` / `biometric_status` / `biometric_verify` / `set_biometric_unlock` / `set_auto_lock_minutes`），`AppSettings` 加兩欄並補 3 項測試（**舊版設定檔缺欄位仍讀得回既有密碼與語言**）；`cargo test` 236 項全通過、`cargo clippy` 未新增警告、slim CLI `--no-default-features` 仍編得過。前端新增 `autoLock.ts` 純函式 + 6 項 vitest（含「休眠兩小時回來必須算閒置」），vitest 746 項全通過、`tsc` + `eslint` + `vite build` 綠燈；`i18n:scan` en / zh-CN 100%、四語系幽靈 key 與過時 key 皆為 0。Windows 11 + Windows Hello 實機驗證啟用、重開解鎖、取消後改用密碼、閒置鎖定後查詢結果保留。

## v0.25.0

**日本語・한국어・简体中文**（[#1](https://github.com/markku636/db-kit/issues/1)）。介面語言從 2 種變成 5 種：繁體中文 / 简体中文 / English / 日本語 / 한국어，工具列與設定頁即時切換、不需重啟，前端 / Rust 後端 / `dbk` CLI 三處同步。

- **日 / 韓查無譯文時退回英文，而不是繁體中文**（`src/i18n.ts` 的 `FALLBACK`、`i18n.rs` 的 `fallback_of`）。中文漢字對日文使用者勉強能猜、對韓文使用者則完全無法閱讀；英文是兩者都通的最小公倍數。因此「英文查得到」蘊含「日韓查得到」，這條不變式有測試釘住。簡中不走這條——它的 key 就是繁中原文，退回原文本來就看得懂，不值得為此多下載一包英文。
- **簡中對照表用產生的，不手寫**（`scripts/i18n-gen-zhcn.mjs`，前端 2,566 條 + 後端 452 條全覆蓋）。簡繁差異是系統性的：字形（資料→资料）＋用語（軟體→软件），逐條手打 2,500 句只會引入手滑。轉換走 OpenCC `twp → cn`，前面再擋一層**資料庫用語詞表**——OpenCC 在這些詞上會把語意轉掉：
  - `查詢` → 查找（❌ 应为「查询」）、`預存程序` → 预存进程（❌ 存储过程）、`執行` → 运行（❌ SQL 情境一律「执行」）、`指標` → 指针（❌ 这里是效能指标）、`預設` → 预设（❌ 默认）、`憑證` → 凭证（❌ 证书）、`交易` → 原样（❌ 事务）。
  - 最容易錯的是**行列**：台灣的「列」是 row（大陸叫「行」）、「欄」是 column（大陸叫「列」），兩邊剛好各挪一格。詞表先保護 `佇列` / `列印` / `列出` / `工具列` 這類不是 row 的「列」，再做 `列→行`、`欄→列`。
- **日 / 韓譯文目前覆蓋 1,285 / 2,466 條（52%）**，依「實際出現頻率」由高而低翻譯，所以按鈕、選單、側欄、toast 這些每天會看到的字幾乎都在；未譯的多是 AI prompt 長段落與說明文字，會顯示英文。後端錯誤訊息與 CLI 輸出收錄了最常見的一批（`locales/ja.rs` / `ko.rs`），其餘同樣退回英文。
- **`i18n-scan.mjs` 改為多語言**，並新增「幽靈 key」偵測：手寫的中文 key 少一個字就永遠查不到，畫面上只會看起來像「這句沒翻到」，不會有任何錯誤——現在對不上 `en.ts` 的 key 會被直接列出來。
- `dbk --lang` 接受 `zh-TW | zh-CN | en | ja | ko`，並多認 OS locale 的寫法（`ja_JP`、`ko-KR`、`zh_CN.UTF-8`、`zh-Hans`）。
- `<html lang>` 依語言給正確的 script（`zh-Hant` / `zh-Hans` / `ja` / `ko` / `en`）——簡中字面配繁體字型會出現異體字。匯出的資料字典 / 資料庫文件 HTML 共用同一份對照。
- AI 助手、SQL 審查 / 調校、NL→SQL 的「請用這個語言回答」指示跟著介面語言走（日文用日文下指示、韓文用韓文），語言清單集中在 `src/i18n.ts`，之後加語言只改一個檔。
- 「關於 DB Kit」新增**作者部落格**連結（[blog.markkulab.net](https://blog.markkulab.net/)）。

## v0.24.0

**跨庫查詢的自動完成**。同一連線寫 `其他庫.表`（PostgreSQL 為 `schema.表`）本來就跑得動——`run_query` 只綁連線不綁庫，工具列「目前資料庫」注入的 `USE` 對限定名毫無影響。跑得動但**沒人幫你寫**：打 `其他庫.` 什麼都不跳，`FROM 其他庫.orders` 之後補出來的還是目前庫那張 orders 的欄位。這一版補的是後者。

- **結構快取改為多庫**。`toMultiDbSqlNamespace` 把目前庫的表留在頂層（裸名，行為不變），其餘各庫掛一層巢狀 `{ other_db: { customers: [...] } }`。這是 `@codemirror/lang-sql` 原生的 `SQLNamespace` 形態，所以 `其他庫.` → 表名、`其他庫.表.` → 欄名、乃至 `FROM 其他庫.表 c` 之後的 `c.`（內建 source 自己解析別名）全都跟著成立。後端完全沒動——`schema-cache/<conn>.json` 的結構本來就是 `databases: []`，缺的只是前端「一次要好幾把鑰匙」。
  - 額外庫的表**只以限定名出現**，不進裸名池：`FROM ` 一按就湧出十個庫的表，比沒有提示更糟。
  - 這些行為押在第三方套件上，所以另立一份契約測試（`crossDbNamespace.test.ts`）直接對真的 lang-sql 跑。升版把巢狀或別名解析改掉時，該壞的是那個檔案，不是使用者的補全。
- **按需載入**：打 `其他庫.` 當下若該庫還沒載入結構，就即時抓一份（磁碟已有快取就是零往返，直接把表名回給這一次補全）。不必事先設定任何東西。
- **工具列新增「跨庫」多選**（在「目前資料庫」旁）：常態跨庫的人一次勾好，開檔即補，per 連線持久化。結構徽章會標 `+N` 並在 tooltip 列出是哪幾個庫。
- **修正：限定名會拿到錯的那張表的欄位**。`statementTables` 原本把 `db.` 前綴丟掉只取末段，於是 `FROM 其他庫.orders` 會去查目前庫的 `orders`——跨庫 join 兩張同名表時，兩邊補出來的是同一份欄位。現在限定名精確命中，欄位候選的 detail 也帶上庫名分辨來源。該庫結構尚未載入時仍退回舊行為（`USE shop; SELECT … FROM shop.orders` 這種自我限定的寫法不能因此變成沒有提示）。
- **AI 審查 / 調校看得到跨庫的表**。`collectSchemaContext` 原本只列目前庫，跨庫查詢送去審查時模型只看到一半的結構，然後替另一半編出欄位與索引。現在會先解析 SQL 裡的跨庫限定名、對該庫 `list_tables` 確認存在（打錯的庫名 / 沒權限的庫直接跳過），再排在候選最前面——它們是使用者親手寫下的，相關性無須再猜。輸出以 `- 其他庫.表: …` 標示，同庫維持裸名。
- **NL→SQL 知道有哪些庫可以跨**。「跨庫」勾選的庫會把表名以 `庫.表` 一併列進 prompt，並多一條「這些要原樣以限定名參照」的規則——先前模型連那些庫存在都不知道，怎麼描述需求都生不出跨庫語句。挑「最相關表」時跨庫的表**以裸表名評分**：`rankTables` 是拿表名當 query 去比對自然語言，帶點的 `庫.表` 幾乎不可能是子序列，照限定名評分等於全部淘汰。沒勾任何跨庫時 prompt 一個字都沒變（有測試釘住）。
- **修正：PostgreSQL 與 Oracle 的 SQL 自動完成一張表都補不到**。`useSqlSchemaState` 在呼叫端沒指定資料庫時，退路是拿連線設定的 `database` 欄位去查——但那個欄位只對 MySQL 家族 / SQL Server / Mongo / gateway 與 `list_databases` 同義。PostgreSQL 的 `list_databases` 回的是 **schema**（後端刻意讓 schema 對應 MySQL 的「資料庫」層級），連線設定存的卻是 PG 的資料庫名；Oracle 回的是 **schema（使用者帳號）**，設定存的是服務名。於是查詢變成 `WHERE table_schema = '某個資料庫名'`，老實回零張表——**而且完全沒有錯誤訊息**，編輯器就只是安靜地什麼都不提示。新增 `connDatabaseIsNamespace()` 判斷這件事，不同義的 kind 改走 `list_databases` 解析。
  - Oracle 另外挑**登入帳號自己的** schema 當預設（schema 就是帳號），而不是 `all_users` 依字母排序的第一個——那多半是別人的表。
  - **PostgreSQL 選 schema 現在會重新對準補全**。先前 `schemaDb` 刻意排除 postgres，理由寫「queryDb 是 schema 非 DB」，但那正是該傳的東西：PG 的 `list_databases` / `list_tables` / `schema_columns` 三者吃的都是 schema，與選擇器同一層級。
- **修正：沒在工具列選資料庫時，AI 審查完全看不到結構**。目標庫直接取自 `queryDb`，而它在「（預設資料庫）」狀態下是空字串——`list_tables(conn, "")` 老實回零張表，於是 prompt 裡的結構整段留白，而且沒有任何錯誤訊息說明為什麼。改為在 `queryDb` 為空時沿用結構快取已經解析出來的主庫（連線預設庫 / 第一個非系統庫），與自動完成用的是同一個答案。

## v0.23.2

修補版：預存程序的「設計」會先閃一整頁清單，而「執行」永遠說沒有引數。順手把執行引數從單行文字框換成一格一引數的表單。

- **修正：MySQL / SQL Server / Oracle / gateway 連線的預存程序一律顯示「無引數」**。`RoutineInfo.signature` 只有 PostgreSQL 驅動有填，其餘四個驅動全部寫死 `None`——所以「執行預存程序」的提示不是查不到引數，是**從來沒查過**，每一支有參數的程序都被講成沒參數。MySQL 與 qland 驅動改為從 `information_schema.PARAMETERS` 取回 `IN p_id int(11)` 這樣的完整簽章（`ORDINAL_POSITION > 0` 排除函式回傳型別；同名的 procedure 與 function 可並存，故以「名稱 + 類型」為鍵）。SQL Server 與 Oracle 仍是 `None`，尚未處理。
- **修正：右鍵「設計」會先看到一整頁清單載入中**。對話框固定從清單模式開場，要等 `routine_definition` 回來才翻到編輯器；本機 MySQL 快到看不出來，但 gateway 型連線（qland）那是好幾秒的 HTTP 往返，畫面會先鋪一頁清單再忽然跳掉，像是點錯了東西。改成掛載當下就依帶入的動作決定模式，編輯器自己顯示「載入定義中…」。同時清單改為**真的要顯示才查**——直接進設計 / 執行的路徑用不到它，而那是兩趟（routines + triggers）白花的往返。
- **執行預存程序改用引數表單**。原本是單行 prompt 要使用者自己記得引數順序、自己判斷哪些要加引號。現在一格一引數，方向（IN / OUT / INOUT）、名稱、型別由畫面給，引號由型別決定（數值裸值、其餘走既有的方言跳脫），留空即 `NULL`。
  - **OUT / INOUT 真的接得到回值**：走 `SET` → `CALL` → `SELECT @var` 三段式，且**必須同一次送出**——分開送對 gateway 是分開的 HTTP 請求，session 變數不保證還在。PostgreSQL 沒有 `@var`，不會硬套。
  - 產生的 SQL 一律攤在下方；勾「編輯 SQL」可直接改，這是運算式（`NOW()`、子查詢）這種表單表達不了的東西的逃生口。
  - 簽章解析**不能用 `split(",")`**：型別本身就含逗號（`decimal(10,2)`、`enum('a','b')`），一刀切下去會多長出不存在的欄位。改為括號 / 引號感知的掃描（29 個單元測試）。
- **預存程序清單加搜尋與類型過濾**，名稱底下以次要字級顯示簽章。程序數以百計的資料庫（qland 連的就是）先前只能用眼睛捲。

## v0.23.1

修補版：壓測跑太快時圖表不顯示，另補上 `dbk` CLI 的完整操作指南與 Release Notes 自動化。

- **修正：短時間壓測看不到 TPS / p95 折線圖**。即時數字與圖表整塊的顯示條件是「執行中或收到過進度事件」，但進度事件每 500ms 才發一次——迭代數少、查詢又便宜的壓測（例如 100 次跑完只花 36ms）一次都來不及發，於是 `report.series` 明明有每秒取樣資料，圖表卻整組不渲染。改成外層也認報表，折線圖自己判斷有沒有點可畫。
- **新增 [`docs/cli.md`](https://github.com/markku636/db-kit/blob/main/docs/cli.md)**：`dbk` CLI 的完整操作指南——三種連線指定方式、三層安全模型（唯讀守門 / `--yes` / `--force`）、每個子指令的旗標與實例、常見情境（排程備份 / 效能基準線 / 稽核 / dry run）、結束碼與限制。文中指令均對真實資料庫實跑驗證；同時更正 `backup` 的說明：它**沒有**內建降級路徑，找不到 `mysqldump` / `pg_dump` / `mongodump` 會直接失敗（僅 SQLite 走檔案複製）。
- **Release Notes 改為自動取自 CHANGELOG**（`scripts/changelog-section.mjs`）。先前是 workflow 裡寫死的一句「見 CHANGELOG.md」加下載指引，每個版本的 Release 頁面長得一模一樣，使用者得自己翻 commit 才知道改了什麼。找不到對應版本時降級為只印下載指引，不讓發佈流程掛掉。
- README 補上壓力測試與 SQL 審查的實拍截圖。

## v0.23.0

這一版加了兩組「查詢寫完之後」的工具：**SQL 壓力測試**（多執行緒重放、延遲百分位、錯誤指紋化分組，對標 SQLQueryStress）與 **SQL 審查**（15 條靜態規則即時檢查寫法，離線可用；再一鍵交給 AI 做語意層的深入審查）。另外修掉兩個「危險語句偵測會被騙過」的既有漏洞。

| | |
|---|---|
| 🔥 壓力測試 | 查詢分頁 → 更多 → 效能 → 壓力測試…；亦可用 `dbk stress` |
| 🔍 SQL 審查 | 查詢分頁底部新的「審查」分頁，打字當下即時檢查 |
| 🤖 AI 三入口 | AI 審查 SQL · AI 調校建議 · AI 分析壓測結果 |
| 🔒 安全修正 | 註解掉的 WHERE、子查詢裡的 WHERE、`[Where]` 方括號識別字都不再能繞過確認框 |
| 📖 新文件 | [`docs/cli.md`](https://github.com/markku636/db-kit/blob/main/docs/cli.md) —— `dbk` CLI 完整操作指南 |

<details>
<summary><b>完整內容</b></summary>

- **SQL 審查：規則引擎 + AI 兩層**（對標 Redgate SQL Prompt / SonarQube 的 SQL rules 做確定性檢查，再用 EverSQL / Plan Explorer 那一層的思路交給 AI）。查詢分頁底部新增「**審查**」分頁，打字當下即時列出寫法與效能問題，**不執行查詢、不需要 claude CLI、離線可用**。
  - **15 條規則**，分三個嚴重度：`no-where-dml`（無 WHERE 的 UPDATE·DELETE）與 `missing-join-condition`（逗號 JOIN 笛卡兒積）為 error；`non-sargable-func`（欄位套函式讓索引失效）、`leading-wildcard-like`、`not-in-subquery`（子查詢一個 NULL 讓整條件恆為 unknown）、`or-chain`、`union-vs-union-all`、`select-star-with-join`、`nolock`、`implicit-cast-literal` 為 warn；`select-star`、`order-by-without-limit`、`distinct-with-group-by`、`count-star-exists`、`cursor-loop` 為建議。方言感知（NOLOCK 只對 SQL Server；筆數限制認得 LIMIT / TOP / FETCH FIRST / ROWNUM）。
  - **設計準則是「寧可漏報，不要誤報」**：一次誤報就會讓整個分頁被忽略。所有比對都在剝掉字串 / 註解 / dollar-quote / `[方括號識別字]` 之後做，WHERE 只認頂層（子查詢裡的不算），關鍵字比對帶字界（`deleted_at` 不是 `delete`、`counterparty` 不是 `count`）。對抗式審查用 30 條真實查詢（五種方言，含 CTE、視窗函式、`information_schema`、`MERGE`）掃過，只剩 1 筆 warn 且是真陽性。
  - 點一筆發現即在編輯器選取對應範圍。分頁徽章：有 error 顯示紅色數字，其餘只顯示一個小點——建議級的噪音不該渲染成警報。面板上明寫「規則引擎只檢查寫法樣式」，避免把「沒有發現問題」讀成「這段 SQL 沒問題」。
- **AI 審查 / 調校 / 壓測判讀**（沿用既有的本機 Claude CLI 助手，不接任何雲端 API）：
  - **AI 審查 SQL**（更多 → 審查，或審查分頁右上）：把規則引擎的發現、相關表的欄位與索引、以及（若已跑過）執行計畫一起送出，要求逐條回應規則引擎的判斷（**同意或不同意都要講理由**——讓模型無條件附和只會放大誤報），再給一段可直接執行的改寫。
  - **AI 調校建議**（解釋分頁上方）：多帶計畫摘要與**熱點節點**（用與計畫樹標紅相同的「獨佔成本」判準挑，兩處不會各講各的），要求輸出①瓶頸診斷（指名節點與成本，不准給「建議加索引」這種泛論）②索引 DDL ③改寫 SQL ④**代價**（索引的寫入維護成本、磁碟、建立期間的鎖）。
  - **AI 分析結果**（壓測報表）：要求從延遲百分位的「形狀」反推瓶頸類型——p99 遠大於 p50 是排隊/鎖競爭、整體平坦偏高是單次成本高、最大值遠離 p99 是偶發事件。
  - 相關表結構的蒐集沿用 `nlPrompt.ts` 既有的挑表與字元上限機制；任何一支 API 失敗只會少帶一張表，不會讓整件事失敗。截斷一律砍在行界並明講「另有 N 張表未列出」，避免模型對半截欄位名建索引。
- **SQL 壓力測試**（致敬 [SQLQueryStress](https://github.com/ErikEJ/SqlQueryStress)，並補上 pgbench / HammerDB 那一派的持續時間模式）：查詢分頁「更多 → 效能 → 壓力測試…」，把目前語句以多執行緒重複執行，量測 TPS 與延遲分佈。
  - **兩種負載形態**：固定迭代（執行緒 × 每執行緒次數）或持續時間（跑滿 N 秒，可設爬升秒數讓執行緒分批進場，看得出系統在多少併發開始劣化）。另有每執行緒暖機（不計入統計，免得首次建連的數十毫秒整個灌進 p99）、迭代間延遲、取列上限與單次逾時。
  - **報表**：TPS、平均 / 最小 / 最大 / 標準差、**p50 / p90 / p95 / p99**（nearest-rank），以及每秒一格的 TPS 與 p95 折線圖（執行中即時更新）。錯誤**指紋化分組**——`Duplicate entry '123'` 與 `'456'` 歸同一組（仿 pt-query-digest），不會讓幾千筆同種錯誤刷成幾千列。可一鍵複製成 Markdown 貼進 Jira 或丟給 AI。
  - **參數替換**（對標 SQLQueryStress 的 Parameter Substitution）：語句寫 `:name`，貼一段 CSV 當參數表，每列展開成一條語句由各 worker 輪替取用——避免整場壓測只打同一把 key 而全落在快取上。展開沿用查詢面板既有的方言跳脫（`sql.ts`），不另寫一份。
  - **專屬連線池，不佔用互動池**：壓測另開一個 `max_connections = 執行緒數` 的連線（沿用既有 connect 路徑，SSH tunnel / TLS / CA 全部照舊），跑完在所有離開路徑（成功 / 失敗 / 取消 / panic）都由 RAII 守衛收掉。否則 64 條併發會把預設 5 條的互動池吃光，連線樹與自動完成全部卡死。池 id 含 run_id，同一條連線併發兩場壓測互不干擾。
  - **安全守門**：預設只放行查詢語句（與 CLI `query` 同一道判準，含可寫 CTE 偵測）；即使扳開「允許寫入」，**DROP / TRUNCATE / 無 WHERE 的 UPDATE·DELETE 一律拒絕**——這類語句在迴圈裡重放一次就足以清空整張表，第二次之後量到的也不是同一件事。另外擋下 `EXPLAIN ANALYZE <寫入>`（它會真的執行，而只看首關鍵字的守門會誤放）。唯讀連線的危險開關直接停用。全部檢查在**建連線之前**一次做完，不做部分執行。
  - **`dbk stress` CLI**：`dbk --conn prod stress "SELECT …" --threads 8 --seconds 30 --ramp 5`，進度走 stderr、報表走 stdout（`--format json` 可直接導檔）。CLI 一律唯讀，不提供 `--allow-writes`。
  - 新增 `src/stress.ts`（50 項測試）、`src-tauri/src/stress.rs`（19 項）與 **7 項 Docker 整合測試**（真 MySQL 8 / PostgreSQL 16：迭代計數精確、持續時間收斂、取消即時性、守門攔截、錯誤分組、互動池不被餓死、併發壓測互相隔離）。
- **修正：危險語句偵測看不見 `[方括號識別字]`**（`sql.ts::stripCode`，影響資料格與查詢編輯器的破壞性操作確認）。欄位剛好叫 `[Where]` 時，`UPDATE t SET [Where] = 1` 會讓判定在碼裡看到 `where` 而放行 —— 一次無條件全表更新就這樣靜默略過確認框。現在連同中括號識別字一起剝掉（只認同一行內閉合的 `]`，pg 的陣列下標 `tags[1]` 不受影響）。
- **修正：`is_destructive_sql` 會被註解或子查詢裡的 `where` 騙過**（`cli/guard.rs`，同時影響 `dbk` 的 `--force` 判定與 GUI 資料格的危險操作確認）。`DELETE FROM logs -- WHERE id = 1`（把條件註解掉試最壞情況）原本被判成「有 WHERE、不危險」而放行；`UPDATE t SET a = (SELECT … WHERE …)` 的 WHERE 在子查詢裡，頂層其實會掃全表。現在先剝掉註解 / 字串 / dollar-quote 再剝掉括號，只認頂層的 WHERE——與前端 `sql.ts::isDangerousStatement` 早就在做的 `stripCode` + `stripParens` 對齊成同一套判準。
- **新增 [`docs/cli.md`](https://github.com/markku636/db-kit/blob/main/docs/cli.md)**：`dbk` CLI 的完整操作指南——三種連線指定方式、三層安全模型（唯讀守門 / `--yes` / `--force`）、每個子指令的旗標與實例、常見情境（排程備份 / 效能基準線 / 稽核）、結束碼與限制。同時更正 `backup` 的說明：它**沒有**內建降級路徑，找不到 `mysqldump` / `pg_dump` / `mongodump` 會直接失敗（SQLite 走檔案複製除外）。
- Release Notes 改為從 CHANGELOG 自動抽出該版本的段落（`scripts/changelog-section.mjs`）。先前每個版本的 Release 頁面都只有一句「見 CHANGELOG.md」加下載指引，看不出改了什麼。

</details>

## v0.22.0

- **結構快取：自動完成不再只補前 80 張表**。編輯器的表 / 欄自動完成原本為了避免逐表往返，寫死「只補前 80 張表」——超過的資料庫，第 81 張表之後**完全沒有欄位提示**；而行程內快取又**永不失效**，在 app 裡跑完 DDL 也不會更新，得重開才會變。這版把兩件事都解掉：
  - **各 driver 覆寫 `schema_columns`，改為單一字典查詢**（MySQL / PostgreSQL 走 `information_schema.COLUMNS`、SQL Server 走 `sys.columns` join `sys.objects`、Oracle 走 `ALL_TAB_COLUMNS`、SQLite 走 `sqlite_master` join `pragma_table_info()`）。原本的預設實作是**逐表 sequential 呼叫 `table_columns`**——5,000 張表的 Oracle 就是 5,000 次來回（每張還多打一次主鍵查詢），LAN 上約 190 秒、VPN 上超過 10 分鐘。這正是 external gateway 早就在做的事，現在下放給所有內建 driver，於是 80 張的上限沒有存在的理由了。**沒有新增任何 trait 方法**（`schema_columns` 本來就在），`manager.rs` 一行未動。
  - **快取落地磁碟**（`%APPDATA%\dev.dbkit.app\schema-cache\<連線>.json`，一連線一檔）：開啟查詢分頁**當下**就有整庫表名與欄名，不必等查詢回來；未連線、離線也照樣有提示。載入順序為行程內 → 磁碟 →（每個工作階段第一次）背景重抓一次，不做 TTL 輪詢。
  - **查詢分頁工具列新增結構快取徽章**：顯示「更新於多久前」，超過 7 天轉警示色，點一下重抓。**刻意不給綠勾**——別人在資料庫端跑的 migration 本機偵測不到，唯一誠實的做法是把時間攤開講、把重抓放在手邊。
  - **失效時機**：側欄「重新整理」（資料庫 / 表清單）、結構分頁的欄位級 DDL（新增 / 刪除 / 改名 / 改型別）、斷線。只丟行程內快取，磁碟上的留著——重抓失敗時舊資料仍在，沒有提示比舊提示更糟。
  - **只快取欄名，且只做六種連線**（MySQL / MariaDB / PostgreSQL / SQLite / Oracle / external）。不存型別、預設值與註解——後兩者會夾帶實際資料與業務邏輯，落地磁碟的東西越少越好。Mongo 的「欄位」是抽樣推導出來的（是資料不是結構）、Redis 的清單是 SCAN 出來的鍵前綴（驅動端本來就有 60 秒快照，落地反而是退步）、Kafka / ES / RabbitMQ 沒有欄位層級結構，一律不做。
  - **標記為正式環境的連線預設不寫入磁碟**（沿用既有的 `options.prod`，不另立一套「敏感連線」概念），仍照常提供本次工作階段的提示。設定 → 結構快取可看到存放路徑、連線數 / 表數 / 佔用空間 / 最後更新，並一鍵清除全部。
  - 內容沒變的重抓會沿用原本的物件，避免 CodeMirror 整組重建擴充套件（大 schema 會卡一下）；併回時**空的結果不覆蓋既有非空快取**（權限不足 / 逾時常表現為「成功回傳 0 張表」）。
  - 新增 `src/schemaCache.test.ts`（30 項）與 Rust 端 `schema_cache` / `group_table_columns` 測試（含半截 JSON、缺欄位、未知欄位、路徑穿越字元的容錯），前端 460 項、後端 203 項全綠。
- **側欄捲動結構重整**：側欄根層原本同時扮演三個角色——column flex 容器、捲動容器，以及二十多個 `fixed` 右鍵選單／對話框的掛載點。拆成「外殼 `flex flex-col overflow-hidden`」+「內層 `flex-1 min-h-0 overflow-y-auto` 純捲動視窗」，搜尋列由 `sticky` 改成外殼上的固定列（對使用者一樣永遠可見，但不再參與捲動容器的 overflow 計算），選單與對話框移出捲動視窗。捲動區帶 `data-sidebar-scroll` 供 UI 檢查定位，並補 `overscroll-contain`（捲到底不把捲動傳給主區）與 `pb-2`（最後一筆不貼齊邊緣）。
  - `verify:ui` 新增 `sidebar-scroll-reaches-last`（5 項）：**40 筆連線分 3 個群組**的情境下，斷言捲動高度確實產生、**用真實滑鼠滾輪**捲得到底、最後一筆連線捲到底後幾何上完整落在視窗內且可點、搜尋列在捲到底時仍可見。invoke shim 一併補上 `list_connection_groups` / `save_connection_layout`（原本未實作，側欄分組路徑從來沒被冒煙檢查覆蓋過）。
- **連線右鍵「新增查詢」不再只給三種連線**：原本白名單寫死 MySQL 家族 / PostgreSQL / SQLite，**SQL Server、Oracle、external gateway、MongoDB、Redis、Elasticsearch 的連線右鍵完全看不到這一項**，只能改從別處開查詢分頁。抽出 `supportsQueryEditorKind()` 放進 `sql.ts` 當單一落點（Kafka / RabbitMQ 沒有查詢語言，其餘皆有編輯器），查詢面板的編輯器 gate 與側欄右鍵共用同一個判準——兩處原本各寫一份白名單，這正是漂移的來源。
- **查詢可中途取消**：執行中的查詢可按「停止」真正在**伺服器端**取消（MySQL `KILL QUERY` / PostgreSQL `pg_cancel_backend`），走另一條連線送訊號、只中止當前語句而保留工作階段（交易與暫存狀態不會一起沒了）。沒有旁路取消通道的驅動（SQLite / Redis / gateway）回報不支援，前端退回「只停止本端等待」並說明伺服器端可能仍在跑。MySQL 1317 的錯誤訊息一併正名為「查詢已被取消」。
- **工具列一鍵收藏**：查詢分頁工具列加星星鈕，直接收藏 / 取消收藏目前的 SQL，名稱由語句自動推導（`suggestQueryName`，同名自動加序號）。原本要開「收藏查詢」對話框才存得起來。
- **工具列三階響應式降階**：視窗變窄時按鈕依序落入「更多」選單，**絕不裁掉**任何鈕——先降階、降到底仍放不下才換行。窄版下執行 / 新查詢 / 收藏星星保證可見可點。
- **修正：側欄捲不到最後一筆連線**。連線數多時捲軸到底仍有一筆被裁在可視範圍外，點不到。
- **收合側欄連線樹不再中斷連線**：收合只是收合，連線保持不動。external gateway 的登入 session 也改為沿用到 app 關閉——中斷連線後再連不必重輸 OTP，只有重開 app 或 session 被 gateway 判過期才會再問（新增 `external_session_alive`，前端在跳 OTP 窗前先問一次）。
- `npm run verify:ui` 由 47 項擴充到 **72 項**，新增結構快取徽章（顯示時間、提示文字、Kafka 這類連線不顯示）與一鍵收藏、工具列降階的斷言。假 invoke shim 補上 `cancel_query` 與四支結構快取指令——先前 `cancel_query` 只加在前端，冒煙檢查一按「停止」就會是頁面錯誤。

## v0.19.0

- **`dbk` CLI 支援修改與刪除**：CLI 從「唯讀查詢 + 匯出」擴為「查詢 + 匯出 + 寫入」。新增 `exec`（任意 INSERT / UPDATE / DELETE / DDL）、`db create` / `db drop`、`table drop` / `table truncate`，以及 Redis 的 `set`（可帶 `--ttl`）/ `del` / `del-prefix` / `expire` / `persist` / `rename` / `flush-db`。
  - **兩段式確認**：任何寫入都要 `--yes`；**高破壞動作**（`DROP` / `TRUNCATE` / `FLUSHDB` / 沒有 `WHERE` 的 `UPDATE`·`DELETE`）再要 `--force`。未帶旗標時**不執行**，只印出將要做的動作並回非零 exit code——等於內建預演，把「腳本裡手滑一行毀掉整個庫」擋在執行前。判斷語句是否高破壞沿用既有的分句器（跳過字串 / 註解 / dollar-quote），`deleted_at`、`nowhere` 這類字根不會誤判。
  - `query` / `explain` 的唯讀守門原封不動：要寫入就得明講用 `exec`，不會因為這版而變寬鬆。
  - `redis del-prefix` 不把前綴當 pattern 丟給 Redis：先 `SCAN MATCH <prefix>*` 取出實際鍵名（`--limit` 上限，預設 10,000）再分批 `DEL`，確認訊息會先報「將刪除 N 個鍵」；空前綴直接擋下（那等於整個 DB，請走 `flush-db`）。
  - Redis 時間參數不做靜默夾值：`redis set --ttl 0`、`redis expire <key> 0/-1` 皆擋下並說明——`EXPIRE 0` 在 Redis 等同立刻刪鍵，把 `-1` 當「取消過期」的直覺會反而毀掉資料（要永不過期請用 `redis persist`）。
  - 新增 `AppError::NeedsConfirm`（`ERR_NEEDS_CONFIRM`）：確認不足是「未執行」而非「查詢失敗」，訊息不再被包成誤導的 `查詢失敗：…`。
  - Kafka / Elasticsearch / RabbitMQ 的**臨時連線**（`--kind` / `--url`）現在與已存連線一樣在解析階段就擋下並說明原因；先前只擋已存連線，臨時連線會連上後才在每個指令報錯。
  - `table drop` / `table truncate` 的限定名與前端 `sql.ts::qualifiedName` 對齊：**SQL Server 用三段式 `[db].[schema].[table]`**（T-SQL 的 `a.b` 會解析成 schema.object，只給 `db.table` 會找不到表；schema 取自表名的 `schema.` 前綴，沒有則 `dbo`），PostgreSQL / Oracle 的「db」即 schema、SQLite 只給表名。附單元測試釘住各方言的引號與限定形式。
- **Redis 鍵樹右鍵：新增 / 修改 / 刪除補齊**：命名空間資料夾與空白處都可右鍵——「在此命名空間新增鍵…」（預填前綴）、「複製前綴」、「重新整理」、**「刪除此命名空間（N 個鍵）…」**（danger 確認 + 輸入前綴二次確認，走新的 `redis_delete_keys` 批次 `DEL`，明確鍵名清單而非 pattern，鍵名含 `*` `?` 也不會誤傷旁邊的鍵）。鍵節點選單補上「新增鍵…」「複製鍵值」「重新整理」，並把「檢視內容」正名為「檢視 / 編輯內容…」（該視窗本來就能改值）。
- 鍵樹的「設定 TTL…」先讀一次目前 TTL 當預設值：樹狀模式沒有網格的 ttl 欄，之前一律顯示 `-1`，直接按下確定會把既有到期時間清掉。
- **Kafka 主題右鍵：直達發佈與建立**：新增「發佈訊息…」與「從 CSV 批次發佈…」（原本得先開訊息瀏覽器才發得出訊息）、「新增主題…」「消費者群組…」。「刪除主題」升級為與「清空主題」同級的雙重確認（danger 確認 + 輸入主題名），刪除後連帶關閉該主題的分頁。唯讀連線與內部主題（`__consumer_offsets` 等）一律不顯示寫入入口。
- **修正：Kafka / RabbitMQ 連線的查詢分頁顯示 Redis 提示**。這兩種連線的 driver `query()` 一律回 `Unsupported`，卻仍呈現一個可打字的輸入框，提示文字還寫著「Redis 指令，如 GET key…」，按執行必定報錯。改為在編輯器位置放導引卡（說明該用主題 / 佇列樹與右鍵選單的哪些功能），並移除「執行」鈕。
- **修正：第一個「查詢」分頁關不掉**。原本 home 分頁刻意不給關閉鈕（它是 `activeTabKey` 的最終退路）。改為任一查詢分頁皆可關、可一路關到零：分頁列只剩「+」、主區顯示空狀態，按「+」或 `Ctrl+T` 即回到乾淨的 `__query__`。落點計算統一為 `landingKey()`（優先留在原分頁 → 最後一個表分頁 → 第一個查詢分頁 → null），`Ctrl+W`、右鍵選單、斷線清理與 `requestQuery` 全部走同一條規則。
- **Redis 維運面板「大鍵」可就地清理**：掃出大鍵後每列可勾選，支援全選 / 批次「刪除選取」與單列「複製 / 刪除」（走同一支 `redis_delete_keys`，danger 確認會先列出前 5 個鍵與總數）。找出來卻只能回鍵樹逐一刪的斷點補上了。
- **新增 Redis 鍵可直接設 TTL**：新增鍵對話框加「TTL 秒數（留白 = 不過期）」，五種型別共用同一條 `EXPIRE` 路徑；留白維持永久，非正整數會擋下。
- **Kafka 訊息右鍵補齊複製動作**：「複製整筆（JSON）」（含 topic / 分區 / 位移 / ISO 時間 / headers，value 為 JSON·Avro 時內嵌成物件而非字串）、「複製 Headers」、「複製座標（topic[分區]@位移）」。
- **Kafka 消費者群組清單支援右鍵**：複製群組名 / 重新整理 / 刪除群組（非 `Empty` 的群組維持不可刪，與 broker 行為一致）。刪除改以群組名為參數，右鍵到哪個就刪哪個，不再依賴選取狀態已生效。
- **修正：唯讀連線的 Redis 命令列 / 查詢分頁可以直接寫**。兩者都是「任意指令」通道，而唯讀守門 `isWriteStatement` 只認 SQL 方言，對 `SET k v`、`FLUSHALL` 這種 Redis 指令完全不生效。新增 `isReadOnlyRedisCommand()`（**白名單**制：未知指令一律當寫入；`CONFIG` / `CLIENT` / `SLOWLOG` / `ACL` 等容器型指令再看子指令，`CONFIG GET` 可、`CONFIG SET` 擋），Console 與查詢分頁在唯讀連線下都改為不送出並當場說明。附 3 組單元測試（含未知指令與容器型子指令）。
- **修正：連線唯讀模式管不到 Kafka 的寫入入口**。側欄主題右鍵原本就看 `readonly`，但訊息瀏覽器的「發佈 / CSV… / 送往主題… / 以此訊息發佈」與消費者群組面板的「位移重設 / 刪除群組」都沒看——唯讀連線照樣能往 broker 寫。已一併補上（消費 / 篩選 / 匯出 / 看 Lag 全部保留）。
- **修正：連線唯讀模式管不到 Redis 的寫入入口**。README 寫「唯讀模式擋寫入 / DDL 與資料格編輯」，但只有資料格 `editable` 真的看了那個旗標——鍵樹右鍵（新增 / 改名 / TTL / 刪除）、工具列「新增鍵」、側欄 DB 右鍵的「新增鍵 / 清空 DB（FLUSHDB）」、Pub/Sub 的 PUBLISH、以及本版新增的命名空間批次刪除與大鍵清除，在唯讀連線下都照樣可按。全部改為唯讀時隱藏寫入項、保留瀏覽 / 複製 / 訂閱。
- 「複製鍵值」對大集合只讀第一頁（1,000 筆），不足全量時 toast 直說「已複製前 N 筆（共 M 筆）」，避免使用者以為貼到的是完整資料。
- **Redis 鍵樹可就地縮小 SCAN 範圍**：命名空間右鍵「只顯示此命名空間」把 MATCH 樣式換成 `<前綴>:*`、空白處右鍵「顯示全部鍵」換回 `*`，並重置自動展開判定。鍵樹一次最多載 10,000 個鍵，大型實例上原本只能自己手打樣式才看得到全貌。
- **Redis 維運面板 / Pub/Sub 可從側欄右鍵直達**：原本兩者只掛在鍵分頁的工具列上，得先開一個資料分頁才點得到。現在連線節點與 DB 節點右鍵都能直接開（大鍵掃描的目標 DB 隨進入點：DB 節點用該 DB、連線節點用預設 DB 或 0）。
- **Kafka 消費者群組清單加篩選框**：叢集上動輒數十個群組，原本只能捲動找。篩選只作用於清單，已選取的群組即使被篩掉，右側詳細仍留著。
- 新增 **UI 冒煙檢查** `npm run verify:ui`（`scripts/verify-ui.mjs`）：沿用截圖管線那套「vite preview + Tauri invoke shim」跑真正的 production build，斷言 Kafka 主題右鍵八個選項、Kafka 查詢分頁不再出現 Redis 提示與執行鈕、第一個查詢分頁可關到零再由「+」復原、Redis 側欄（連線 / DB 節點）與鍵樹（命名空間 / 鍵節點）右鍵各項目都在、「只顯示此命名空間」確實改掉 MATCH 樣式、Redis 與 Kafka 在唯讀連線下寫入項整批消失而讀取項保留，共 47 項全綠。免 Docker、免真實資料庫。假 invoke shim 抽成 `scripts/tauri-shim.mjs` 供截圖與此檢查共用（避免兩邊各自漂移）。
- 新增 `src/store.test.ts`（16 項）鎖住分頁落點規則：關到零、關作用中 / 非作用中、關光後「+」回到乾淨 home、表分頁關光的退路、`requestQuery` 在無查詢分頁時現開一個、斷線清理後的落點。
- 修正 `i18n.test.ts` 在 node 環境下 `Storage is not defined` 的失敗（spy 改掛在測試自己 stub 進去的 `localStorage` 實例上），前端測試全綠 329/329。
- i18n：補上本版新字串與 v0.18.0 遺漏的 4 條（Data View 相關）英文譯文，`node scripts/i18n-scan.mjs` 缺漏數歸零；`dbk --lang en` 的 help 與寫入確認訊息亦全數英文化。

## v0.18.0

- **Elasticsearch Data View 分組 + 右鍵查詢 log**：連線樹依 ILM data-stream 命名規則（`.ds-{group}-{yyyy.MM.dd}-{generation}`）把同一資料串流因每日輪替產生的多筆 backing index 合併顯示為單一「Data View」節點，取代逐日展開的雜亂清單；不符合此命名規則的一般索引與別名維持原樣個別顯示。
- Data View 節點右鍵新增「查詢 log」：選取節點並開一個新查詢分頁，自動展開既有的「AI 生成」列（`NlQueryBar`），目標索引已指向該 Data View，可直接用自然語言描述需求、一鍵套用到編輯器執行——不需額外手動「貼上」步驟，也未擴大 AI 助手的任何執行權限。
- Data View 選單刻意不提供「刪除」：真正的 data stream 無法用單索引 `DELETE` 移除（需走 ES 專屬的 `_data_stream` API，本版未串接），避免誤導。

## v0.17.3

- **新增連線對話框改為兩步式**：開啟「新增連線」時先只顯示連線類型選擇器，選定類型後才展開下方的主機 / 帳密等輸入欄位，避免類型格與十餘個欄位同屏擠壓、逼使用者捲動。選類型階段底部只留「取消」（此時測試 / 儲存尚無意義）；已填內容在收合類型選擇器時不會遺失（編輯連線維持直達表單，不受影響）。
- **類型選擇器改卡片式**：類型改為圖示在上、標籤在下的卡片，帶品牌色圖示底與 hover 微浮起，視覺較原本的橫向小按鈕清爽。

## v0.17.2

- **build(打包)**：`build-installer.ps1` 打包前明確指定 CMake generator 為 `Visual Studio 17 2022`（偵測到 VS 2022 v17 的 C++ 工具時）。同時裝了較新 Visual Studio（如 VS 2026 / v18）而 CMake 版本不認得其 generator 名稱時，Kafka 的 rdkafka-sys 會在編 librdkafka 時失敗（`CMake Error: Could not create named generator Visual Studio 18 2026`）；改用已裝好的 VS 2022 generator 讓本地打包一律含 Kafka。功能無異動。

## v0.17.1

- **fix(RabbitMQ)**：對抗式審查修正兩項後端問題。
  - **共用 channel 被一次錯誤癱瘓（HIGH）**：peek / publish / delete 原本共用單一長生命週期 AMQP channel，一旦遇到 channel-level 例外（如 basic.get 一個不存在 / 打錯字的佇列 → broker 回 404）該 channel 會永久關閉，導致該連線後續所有佇列操作全部失敗，且 ping 仍報健康。改為每個操作開一條新 channel、用完即棄，錯誤只影響單次操作。
  - **Management URL 預設綁到 AMQP TLS（MED）**：原本 amqps 時把管理 URL 翻成 `https://host:15672`，但 RabbitMQ 管理外掛預設是純 HTTP:15672（TLS 管理是另外的 opt-in，慣例 15671），導致「TLS AMQP + 預設管理埠」對 15672 做 https 握手而失敗。改為預設一律 `http://host:15672`；CloudAMQP（管理在 443）等情形以 Management API URL 覆寫。
  - 已知限制（未於本版處理）：二進位訊息 payload 以 UTF-8 lossy 顯示（非文字訊息會看到替代字元）；SSH tunnel 下 Management URL 不隨隧道改寫；amqps 自簽憑證略過驗證未支援。

## v0.17.0

- **RabbitMQ 支援（一等公民）**：新增 `rabbitmq` 連線類型，雙軌架構——lapin（純 Rust AMQP 0-9-1，rustls-ring 無 NASM）負責連線 / 訊息 peek / publish / 刪佇列，Management REST API（既有 reqwest）負責總覽 / 佇列 / exchange 清單。`rabbitmq` feature 隨 gui 預設開，slim CLI 不受影響。
  - **佇列訊息瀏覽**：basic.get 非破壞性預覽（先全部取出、後統一 requeue，避免重複），常駐警告（會標記 redelivered、可能改變順序、quorum 佇列累加 delivery count）；stream 佇列偵測並擋。
  - **發布訊息**（publisher confirm）、佇列詳情、清空 / 刪除佇列（危險確認）、叢集總覽（rabbitmq / erlang 版本、節點、佇列 / 連線 / consumer 數、ready / unacked、publish / deliver 速率）。
  - 連線：`amqp://` / `amqps://` 貼上即用（CloudAMQP，vhost 常等於使用者名稱）；vhost、TLS（amqps，埠自動 5671）、Management API URL 可設；帳密預設 guest / guest。
  - 已知限制：amqps 自簽憑證「略過驗證」第一版未支援（多數雲端 RabbitMQ 用公認 CA）；Management 帳密沿用 AMQP 帳密（不另設）。

## v0.16.0

- **自然語言查詢（NL→SQL / NL→ES DSL）**：查詢面板新增「AI 生成」列（Ctrl+Shift+A），用自然語言描述需求即生成查詢語句。沿用既有 AI 助手管線（本地 Claude CLI、訂閱登入、不需 API key），SQL 情境注入方言 + 全表名清單 + 最相關表的完整欄位，Elasticsearch 情境注入 index 清單 + 目標 index mapping。
  - **不是黑箱**：生成語句先顯示於預覽（可檢視 / 複製 / 重新生成），使用者按「套用到編輯器」後才進編輯器、由使用者自行執行；破壞性語句（DROP/TRUNCATE、無 WHERE 的 DELETE/UPDATE）套用前紅字警示；執行失敗可「帶錯誤重試」（原語句 + 錯誤回送重生成）。
  - 後端新增 `generate` 模式（單回合、無 session、零工具）：`--permission-mode dontAsk` 下未列入允許的工具一律自動拒絕（已實測 Write 被拒、無檔案產生），`--max-turns 1` 防守多回合。未安裝 / 未登入 Claude CLI 時顯示提示並停用輸入。

## v0.15.0

- **Elasticsearch / OpenSearch 支援（一等公民）**：新增 `elastic` 連線類型（單一類型涵蓋兩家，flavor 於連線時 `GET /` 自動偵測）。純 reqwest REST client（無額外 C 相依），`elastic` feature 隨 gui 預設開、slim CLI（`--no-default-features`）不受影響。
  - **Query DSL 查詢編輯器**：CodeMirror JSON 編輯器，envelope 格式 `{ "index":"logs-*", "query":{…}, "size":200, "sort":[…] }`；`"count": true` 走 `_count`；有 `aggs` 時回傳 hits + 聚合雙結果集。即時 JSON lint + envelope 鍵 / DSL 關鍵字 / 索引欄位三路補全。
  - **側欄與面板**：連線→叢集→索引樹、叢集總覽（健康色塊 / 節點 / 索引 docs 與大小 / 分片）、Mapping 檢視、刪除索引（危險確認）。
  - **認證與 TLS**：Basic / API Key（存 keychain）/ Elastic Cloud ID 一鍵解出節點 URL；TLS + 自訂 CA + 略過驗證（自簽 / 內網）。
  - reqwest 改用 `rustls-tls-native-roots`（OS 憑證庫當信任根，企業內部 CA 免手動指定），同時惠及 Kafka Schema Registry / Connect。

## v0.14.0

- **從連線字串匯入**：連線對話框新增「從連線字串匯入」，貼上 `mysql://` / `postgres://` / `mongodb+srv://` / `rediss://` / `sqlserver://` 或 Azure ADO.NET 字串即自動填表（含 host / port / 帳密 / 資料庫 / TLS 選項）；解析改由 Rust 端統一（新 `db/conn_url.rs`），GUI 與 `dbk --url` CLI 共用同一套邏輯，順帶修正 query 參數被吃進資料庫、IPv6 主機、percent-decode 等既有缺陷。
- **雲端連線 CA 憑證**：MySQL / MariaDB / PostgreSQL（verify-* 模式）、SQL Server、MongoDB 新增自訂 CA 憑證路徑欄位，適配 AWS RDS / DocumentDB / Aiven / Supabase / Upstash 等需服務商 CA bundle 的雲端資料庫。
- **新增連線對話框改版**：連線類型改為依分類分組（關聯式 / 文件 / 鍵值 / 訊息佇列 / 搜尋引擎 / 其他）＋圖示的選擇器，選定後收合為單列 chip、可隨時「變更類型」；對話框加寬，各類型專屬設定以分隔區塊整理。
- **對抗式審查**：本次針對連線字串解析與匯入路徑做多角度自我審查，修正 MSSQL 密碼含分號被截斷、ADO.NET 誤判、JDBC 非 sqlserver 方言亂解析、postgres sslmode 大小寫、匯入布林選項遺失、Kafka 匯入殘留預設帳號等 9 項問題。

## v0.13.3

- **Kafka 連線表單 UX**（仿 Conduktor / kafka-ui）：帳密欄位改為僅在選擇 SASL 協定時顯示，更名「SASL 使用者 / SASL 密碼」並移到「SASL 機制」下方；隱藏對 Kafka 無意義的「資料庫」欄位；非 SASL 儲存時不再夾帶預設 root 帳密進設定與 keychain；切到 Kafka 分頁時自動清掉不適用的預設 root 帳號。

## v0.13.2

- **文件**：README（繁中 / English）新增 Kafka 訊息瀏覽器截圖（06-kafka）；截圖管線補 Kafka shim 與拍攝場景，全部介面預覽圖重拍。

## v0.13.1

- **側欄連線類型圖示**：連線列的狀態圓點改為依資料庫類型顯示語意化圖示（關聯型 Database 靠色相分品牌；MongoDB 綠葉、Redis 疊方塊、Kafka 串流節點、External 地球）。已連線=亮色、未連線=灰暗、連線中=轉圈；底部狀態列同步。

## v0.13.0

Kafka 生態系整合（第四波擴充）：

- **Schema Registry 寫入**：註冊新 schema 版本、設定相容性層級（BACKWARD / FORWARD / FULL / NONE 及其 transitive）、軟刪除 subject / 版本、版本差異比對（行 diff）。新版本以 CodeMirror JSON 編輯，註冊前先檢查相容性。
- **Protobuf 訊息解碼**：以 protox + prost-reflect 動態解 Confluent wire format 的 protobuf 訊息（正確處理 message-indexes zigzag varint 與 .proto references 遞迴取回），訊息瀏覽器直接顯示 JSON。
- **Kafka Connect 管理**（連線設定 Connect URL 後啟用）：列連接器與任務狀態、暫停 / 恢復 / 重啟 / 重啟失敗任務 / 刪除、檢視與編輯設定（JSON）、新增連接器（plugin 選擇 → 設定驗證 → 建立）。
- **ACL 管理**：依 principal 分組檢視、依 principal / 資源類型篩選、新增與刪除 ACL（資源類型 / pattern / 操作 / 權限）；未啟用授權器時明確提示。
- 開發 / 整合測試用 `scripts/dev-kafka/docker-compose.yml`（broker + Schema Registry + Connect）。

## v0.12.0

Kafka 監控與告警（第三波擴充）——「監控與告警」面板（連線 / cluster 節點右鍵）：

- **健康風險掃描**（一次性）：RF=1、離線分區、URP、ISR 低於 min.insync.replicas、消費者群組高 Lag，依嚴重度排序。
- **背景指標取樣**：可選的每連線背景取樣器（間隔 10~300 秒），採叢集健康（brokers / 分區 / 離線 / URP）與監看清單中的主題（訊息數）、群組（Lag）。設定持久化，重新連線自動恢復；記憶體環形緩衝（24 小時）。
- **監控圖表**：手刻 SVG 時間序列圖（1h / 6h / 24h 時間窗），呈現叢集分區、主題訊息數、群組 Lag 趨勢；消費者群組清單旁顯示 Lag sparkline。
- **告警規則與通知**：規則（範圍 主題 / 群組 / 叢集 × 指標 lag / produce_rate / offline / urp × 條件 > / < 門檻 × 持續週期），於背景取樣時邊緣觸發；觸發送 OS 系統通知 + app 內 toast + 告警歷史（面板未開也看得到）。含「測試通知」。

## v0.11.0

Kafka 訊息瀏覽與生產進階（第二波擴充）：

- **JS 篩選運算式**（內嵌 boa 引擎）：以 JavaScript 撰寫篩選條件，可用變數 `key`、`value`、`json`（value 的 JSON 解析）、`headers`、`partition`、`offset`、`timestamp`、`topic`；查詢與即時接收皆可套用。附 CodeMirror 編輯器。獨立 `kafka-js` build feature（可關以加速編譯）。
- **「搜尋更多」掃描**：不再只讀一頁後篩選，而是持續掃描直到命中所需筆數 / 掃到上限 / 到主題末端，過程顯示進度並可取消。
- **反序列化選擇**：Key / Value 可指定 自動 / 字串 / JSON / Hex / Avro(SR)。
- **匯出** 目前訊息為 CSV / JSON / xlsx。
- **重新處理**：訊息列右鍵「以此訊息發佈…」預填發佈對話框（可改目標主題）；或把整批篩選結果送往另一主題。
- **發佈進階**：
  - **Avro（Schema Registry）序列化**：以 JSON 撰寫、依 subject 的 Avro schema 編為 Confluent wire format。
  - **流量模式**：連續自動發佈（筆數 / 無限 / 間隔），key/value 支援隨機模板（`{{uuid}}`、`{{seq}}`、`{{int a b}}`、`{{oneOf a|b}}`、`{{now}}` 等）。
  - **CSV 批次發佈**：選檔預覽 → key/value 欄對映（或整列轉 JSON）→ 進度與取消。
- **JSON 欄位投影**：以路徑（`.user.name`、`items[0].id`、逗號多欄）投影 json/avro 訊息，表格與明細直接顯示投影值。
- 訊息瀏覽器工具列新增「進階」收合列，容納上述篩選 / 反序列化 / 掃描 / 投影選項。

## v0.10.0

Kafka 管理補完（參考 Conduktor Console 的第一波擴充；rdkafka 升至 0.39）：

- **叢集總覽**（連線或 cluster 節點右鍵）：brokers / 控制器 / 主題與分區統計 / URP・離線分區健康摘要；點選 broker 檢視其完整設定（可篩選）。
- **主題設定編輯**：設定表顯示「來源」（已覆寫 / 預設）、hover 編輯與還原預設。實作採 merged-full-set——AlterConfigs 為整組取代語意，僅回送 DynamicTopic 覆寫基底，含敏感項即拒絕，避免默默清值。
- **加分割區**：輸入新總數（只能增不能減），附 key 重分佈警語。
- **清空主題 / 分割區**（DeleteRecords）：主題右鍵「清空主題…」需 danger 確認＋輸入主題名雙重確認；分區表可單獨清空某分區。保留主題與設定；compacted 主題會被 broker 拒絕並原樣回報。
- **位移重設全功能**：最舊 / 最新 / 指定位移 / 時間戳 / 平移 ±N，套用前先出 Conduktor 式預覽表（目前 → 新位移、水位範圍、略過列），可勾選分區範圍；群組須 Empty 才能套用。
- **刪除消費者群組**（僅 Empty 可刪，已提交位移一併刪除）。
- **rdkafka 0.36.2 → 0.39.0**：取得 DeleteRecords 能力；上游已修空群組 members() 的 null-pointer UB。
- 既有 Kafka UI 字串補齊英文譯文（57 條）；後端 kafka 錯誤訊息進入 en.rs 對照表。
- 唯讀連線下所有破壞性入口（設定編輯 / 加分割區 / 清空 / 刪除）一律隱藏。

## v0.9.2

- **捲軸粗細一致化**：SQL 編輯器的捲軸原為系統粗捲軸（`auto`），與全 app 其他區域的細捲軸不一致；改為一致的 `thin`，並將滑塊不透明度自 0.35 提高到 0.5，維持暗色主題下的可見度。
- **修正：光禿 `--` 註解行被染成運算子色** —— MySQL 方言原本要求 `--` 後面接空白才算註解，整行只有 `--`（直接換行）的分隔行被斷成兩個減號、顯示成運算子的粉紅色。改為與 MySQL server 實際規則一致（`--` 到行尾也算註解），`mysql` / `mariadb` / qland external 皆修。

## v0.9.1

- **SQL 編輯器：欄位上下文自動完成**——解析當前語句的 FROM 子句，在 SELECT / WHERE / ON / ORDER BY / GROUP BY… 直接提示該表的欄位（不必先打「表名.」），且打完子句關鍵字（含空白）當下就自動跳窗。純文件掃描、不打後端；與既有 schema 來源、`@` 變數、片段等完成來源併存不重複。
- **查詢結果儲存格「單擊即開檢視窗」**：與「點列號看整列表單」同一互動語言，長字串（Memo / JSON）不再需要雙擊；開窗後 300ms 內忽略遮罩點擊，避免雙擊肌肉記憶的第二下把窗關掉。Shift+點選框選、右鍵選單行為維持不變。
- **執行查詢時先清掉上次結果**：守門（唯讀確認等）全數通過、真正開跑當下清空舊結果並顯示 loading，舊資料不再殘留被誤認為本次結果；提前 return 的路徑（純註解 / 唯讀擋下 / 取消確認）不清。

## v0.9.0

- **多語系（i18n）：繁體中文 ⇄ English，即時切換不需重啟。**
  - 切換入口有兩處：工具列右側的語言選單、以及「設定 → 語言」。偏好存於 `localStorage["dbkit:lang"]`，並同步寫入 `app_settings.json`。
  - **預設仍是繁體中文**，不偵測 OS locale —— 既有使用者升級後零感知。
  - 語言名一律以該語言自己的寫法呈現（「繁體中文」/「English」）；誤切到看不懂的語言時仍找得回母語。
  - `index.html` 的 pre-mount script 直接設好 `<html lang>`，英文使用者**首次繪製即為英文**，不會先閃一次中文。
  - 英文譯文表（1,857 條）由 vite 切成獨立 chunk，**繁中使用者永遠不會下載它**。
- **後端與 CLI 一併在地化** —— 英文介面不會再跳出中文錯誤訊息。
  - Rust 側新增 `i18n.rs`（`t!` / `tf!` 巨集 + 執行期 `{name}` 插值），約 360 條使用者可見字串跟隨語言。
  - `AppError` 序列化改為 `{ kind, code, message }`（additive；`code` 是穩定的機器碼，`message` 依當前語言產生）。
  - `dbk` CLI 新增 `--lang <zh-TW|en>` 全域旗標；語言優先序 `--lang` > `DBKIT_LANG` > `app_settings.json` > `zh-TW`。連 clap 的 `--help` 都會跟著切換。GUI 與 CLI 共用同一份 `app_settings.json`，在 GUI 切了語言，`dbk` 下次執行就跟著。
- **AI 助手與匯出的資料字典也跟隨語言**：英文模式下 AI 情境改用英文並要求英文回覆；匯出的 HTML 文件表頭與 `<html lang>` 同步切換。
- **工具列在空間不足時自動收成純圖示**（標籤退到 tooltip）。順帶修掉一個既有問題：11 顆固定寬按鈕 + 兩個下拉在視窗最小寬度（900px）**原本就會溢出**，只是英文標籤較長，才把它推到預設寬度就發作。
- 新增 `locales/en_ext.rs` 泛用擴充點（上游恆回 `None`），供下游打包注入自家私有驅動的譯文 —— 與 `db/external.rs` 的驅動分派 seam 同一個模式。
- **修正**：`userListSql()` 原本把顯示用的「無」寫進送往 MySQL 的 SQL（`IF(ssl_type='', '無', ssl_type)`）。改為原樣回傳 `ssl_type`，空值的呈現交給 UI，並加上「SQL 內不得含使用者可見文案」的回歸測試。

## v0.8.6

- **進階物件搜尋（`Ctrl+Shift+G`）**：跨資料庫搜尋表 / 視圖 / 欄位 / 索引 / 預存程序 / 函式 / 觸發器 / 外鍵，結果以**表格**呈現（物件名稱 / 資料庫(Schema) / 型別 / 命中於 / 詳細，欄位可排序），底部可調高度的**定義預覽**並高亮命中處，並可「**在物件總管中選取**」把該物件在側欄樹展開 + 捲動 + 選取。與既有的快速物件搜尋並存、共用後端 `search_objects`。
  - **整字比對（whole word）**：needle 左右須為非單字字元或字串邊界（`_` / 數字算單字字元）。
  - **萬用字元（wildcards）**：`*` 任意長度（含空）、`?` 單一字元，後端轉錨定比對；Redis 走原生 glob。
  - 兩個開關皆關時，比對行為與舊版 `contains` 逐位元相同；SQL 粗篩改由 `SearchOptions::like_pattern()` 統一產生（含萬用字元時放寬 LIKE，再由 Rust 端精確過濾）。
  - CLI 同步支援：`dbk search <term> --whole-word --wildcards`。
- **SQL 編輯器：`@` 使用者變數自動完成**（MySQL 系 / MariaDB / SQL Server / external gateway）——輸入 `@` 時提示目前文件中出現過的使用者變數（不分大小寫去重，保留首見的原樣拼寫）。
- **查詢分頁右鍵選單**：「關閉查詢」/「關閉其他查詢」（home 分頁 `__query__` 不可關）。
- **修正：qland / external 連線在側欄看不到預存程序與函式**——「支援 routines 的 kind」白名單原本在抓取端與渲染端各寫一份且不一致（`mssql` 只在渲染端 → 資料夾恆顯示 0；`external` 兩端皆缺 → 完全不顯示）。集中成單一 `supportsRoutines()` predicate；`genUseDb` / `sqlLiteral` 的 MySQL 方言分支補上 `external`（原本落到結尾的 trigger fallback）。
- **修正：編輯 external 連線會清掉沒有 UI 的進階選項**——`ConnectionDialog` 存檔時以物件字面值重建 `options`，把 `cache_ttl_secs` / `max_concurrency` 等未列舉的鍵一併清空；改為在既有 `options` 上覆寫，且「略過 TLS」取消勾選時真正移除該鍵。
- **README 與介面預覽圖全面更新**：4 張 SVG mockup（配色停在已移除的 slate 主題）換成 **5 張 Playwright 實拍**（`npm run make:screenshots` → `scripts/capture-screenshots.mjs`：`vite preview` 起 production build + 注入 Tauri invoke shim 餵示範資料，不需後端也不需真實資料庫）。原 `scripts/make-screenshots.mjs` 移除。

## v0.7.4

- **開場動畫改為每次啟動固定 1.5 秒**：原本首次啟動 1.2s、之後精簡 0.6s（靠 `localStorage` 的 `dbkit:launched` 旗標區分），現統一為每次 1.5s；一併移除已無用的 `dbkit:launched` 旗標。其餘行為不變——仍扣除 bundle 載入已流逝時間（保底 300ms）、點擊 / 按任意鍵可跳過、`prefers-reduced-motion` 與啟動密碼鎖屏情境維持原邏輯、淡出動畫 0.55s。

## v0.7.3

- **External（gateway）查詢分頁改用 CodeMirror SQL 編輯器**：external kind 原本 fallback 到 Redis 用的純 `<textarea>`，導致「設定 → 編輯器主題」不生效、無語法高亮 / 行號 / 自動完成。新增 `supportsSqlEditor` flag（`supportsExplain || external`）把「編輯器選擇」與「EXPLAIN 能力」兩個關注點分離——external 分頁現與其他 SQL 連線一致：主題即時生效、行號、片段、格式化、SQL 轉換、`:name` 參數 badge、Ctrl+Enter 游標語句、反白選取段執行、失敗語句定位。前端多語句切分維持不動（external 仍整段送 gateway、多結果集不受影響）；建構器與「分析（EXPLAIN 表格）」維持原 gate（external 無 schema 自動完成 / EXPLAIN 表格）。
- package-lock.json 版號補同步（0.7.1 → 0.7.3；v0.7.2 bump 時漏掉，避免 CI `npm ci` 再踩 lockfile 驗證）。

- **右鍵「產生 SQL」一律向右開新查詢分頁**：側欄「新增查詢」（含 USE / search_path 起手；SQLite 開空白分頁）、「查詢前 100 筆（含明列欄位）」、SELECT COUNT(*)、INSERT / GRANT 範本、複製資料表、Mongo 範本，與查詢建構器 / 結構同步 / 資料產生對話框的「送到編輯器」——原本會覆蓋目前查詢分頁的草稿，現改為向右開新分頁並自動切換，原分頁內容不動。AI 助手「貼到查詢編輯器」與常用查詢雙擊維持「貼進目前分頁」語意。
- 版本號同步 0.7.2（v0.6.0 / v0.7.0 釋出時 package.json / tauri.conf.json / Cargo.toml 未跟上、App 內顯示 0.5.0，本次補齊；v0.7.1 因 CI 未修復完成未發佈）。
- **CI（release workflow）修復**：v0.6.0 起歷次 release 全平台掛在 `npm ci`——lockfile 由 npm 11 產生、CI Node 20 內建 npm 10 驗證 optional peerDependencies 不相容（Missing: esbuild from lock file），setup-node 升 Node 24（npm 11）；macOS Intel 的 macos-13 runner 已退役（job 永遠 queued 卡住整條 run），改在 macos-latest（Apple Silicon）交叉編譯 x86_64。

## v0.5.0

- 版本號 0.4.0 → 0.5.0（package.json / tauri.conf.json / Cargo.toml 同步）。本版四大主題：**啟動速度**、**查詢安全網（row cap / 逾時）**、**大表操作效能**、**安全性收尾**。

### 啟動速度（白屏消除 + 首包瘦身）

- **白屏徹底消除**：視窗改 `visible:false` 啟動，`index.html` 內建純 HTML/CSS 深色骨架屏（與開場動畫同一漸層，零跳變），骨架屏首次繪製後才呼叫 `show_main_window` 顯示視窗；Rust 端 4 秒保險絲兜底（前端載入失敗仍會顯示視窗）。
- **前端 code splitting**：全部條件掛載的對話框 / 工具面板（~40 個）與 SQL / Mongo 編輯器改 `React.lazy`（共用 `lazyOverlay` helper，自帶 Suspense 邊界），CodeMirror 全家桶（~460 KB）獨立 chunk 延後到首次開查詢分頁才載——**首包 JS 1,139 KB → ~470 KB**（index 325 KB + react-vendor 142 KB）。
- **資產瘦身**：splash hero 圖 5,140 KB → **218 KB**（縮至顯示尺寸 2x + palette 量化，視覺無損；`scripts/optimize-hero.mjs`）；字型只內嵌 latin / latin-ext 子集（14 → 4 個 woff2，`src/fonts.css`）。
- **Rust release 瘦身**：新增 `[profile.release]`（`lto="thin"` + `strip="symbols"`），縮 exe 體積。
- **開場動畫不再強制等待**：2.2s → 首次啟動 1.2s、之後 0.6s，並扣除 bundle 載入已流逝時間；點擊 / 按任意鍵可跳過；`prefers-reduced-motion` 直接跳過；設有啟動密碼時不再白播（鎖屏蓋住看不到）。
- 啟動 IPC 並行化（鎖定狀態查詢與連線清單同時發）；更新檢查延後至啟動 10 秒後、可於設定關閉。

### 查詢安全網（row cap / 逾時）

- **結果列數上限（預設 1,000，設定可調 / 0=不限）**：`run_query` 於各 driver 的 fetch 端截斷（stream 逐列取到上限即停，支援任意語句），誤跑 `SELECT *` 大表不再記憶體爆量 / UI 凍結。截斷時結果列顯示琥珀「已截斷」徽章 +「載入更多」（2× 上限重跑該語句）；匯出改走後端 `export_query` 重新執行取完整結果（上限 100 萬列，rows 不經 IPC）。
- **查詢逾時（預設關閉，30s/60s/5m 可選）**：DB 端第一層（PG `statement_timeout`、MySQL `max_execution_time` / MariaDB `max_statement_time` 自動分流、Oracle `OCI_ATTR_CALL_TIMEOUT`、Mongo `maxTimeMS`）+ tokio 兜底；逾時錯誤引導以行程清單手動 KILL（MSSQL 第一版僅本端逾時）。
- CLI `dbk query` 新增 `--max-rows`（預設沿用全域 1,000；截斷時 stderr 提示，`--max-rows 0` 取完整結果）。

### 大表操作效能

- **資料格列級 memo 化**（`DataRow`）：選取移動 / 框選 / 編輯只重繪受影響的列（原本 1000 列 × N 欄整表 reconcile）；事件處理器經穩定 ref 委派，欄寬拖曳不再整格重排。
- **COUNT(*) 不再白跑**：MySQL / PostgreSQL / SQLite 補齊 `count:false` 旗標支援（前端翻頁本來就有送，先前被忽略）；資料請求與 count 拆成**並行**（資料先回、總數以「…」佔位補上），大表首屏不再被 COUNT 卡住。
- **切庫連線快取**：帶 `USE` / `SET search_path` 前綴的查詢，同庫 60 秒內重用同一條已切庫連線（原本每次丟棄池連線再重建）。
- 池健檢改條件式：閒置 ≥60s（或逾時功能啟用時）才 ping，省掉高頻小查詢每次取用的 round-trip。
- 表格重載頂部顯示 2px 進度條（舊資料保持可見，不閃白）。

### 體驗打磨

- **查詢執行回饋**：執行中顯示即時經過時間與多語句進度「第 N/M 條」；執行鈕變紅色「停止」（Esc 同效）——多語句批次於語句邊界中止、已完成結果保留。
- **錯誤訊息品質**：常見錯誤（MySQL 1045/1146、PG 42P01/28P01、Oracle ORA-01017 / 缺 Instant Client…約 25 條）附繁中友善提示與建議動作（原文保留）；新增「複製錯誤」與「定位失敗語句」（在編輯器反白多語句批次中出錯的那條）；連線失敗改對話框（可讀完 / 可複製 / 可重試）。
- **查詢歷史升級**：上限 50 → 200，條目帶執行時間與連線名（下拉顯示相對時間），新增即時過濾框；舊格式自動遷移。
- 鎖定畫面新增「忘記密碼？」自救指引（刪 `app_settings.json` 即可解除，不影響 keychain 中的連線機密）。

### 安全性

- **mongodump / mongorestore 不再把含密碼 URI 放上命令列**（行程列表可見）：改走 `--config` 暫存檔傳遞、用後即刪——對齊 mysqldump（`MYSQL_PWD`）/ pg_dump（`PGPASSWORD`）既有慣例。
- **加密匯出檔格式升級 v2**（`DBKITEC2`）：Argon2id 參數顯式提高（64 MiB / t=3，原 library 預設 19 MiB / t=2）並與檔頭版本綁定（升級 argon2 crate 不影響解密）；舊 v1 檔案仍可匯入；後端強制 passphrase ≥ 8 碼。
- `ConnectionConfig.options` 明確標註「嚴禁放機密」（此 map 明文落地 connections.json）。
- 已知取捨：密碼在記憶體以一般 `String` 持有（未 zeroize）——縱深防禦項，列入後續評估。

## v0.4.0

- 版本號 0.3.2 → 0.4.0（package.json / tauri.conf.json / Cargo.toml 同步）。本版四大主題：**MariaDB**、**Oracle**、**MongoDB 強化**、**PostgreSQL / MySQL 連線補強**。

### MariaDB 支援（一等連線類型）

- 新增 `mariadb` 連線類型：與 MySQL 線協定相容，後端直接共用 `MysqlDriver`（`DbKind::Mariadb` 薄別名，零重複驅動程式碼），前端獨立類型（teal 色標、MariaSQL 編輯器方言、全部 MySQL 功能對齊：維護 / 使用者管理 / 處理程序 / ER 圖 / routines / 全文索引）。
- `INSERT / REPLACE / DELETE … RETURNING`（MariaDB 10.5+）結果集正確顯示（比照 PostgreSQL 的偵測）。
- 結構比對允許 MySQL ↔ MariaDB 互比（方言 / DDL 相容視為同族）；備份 / 還原沿用 mysqldump / mysql。

### Oracle 支援（rust-oracle / ODPI-C）

- 新增 `oracle` 連線類型：CRUD、分頁（OFFSET/FETCH，**最低伺服器版本 12c**）、結構分頁（索引 / 外鍵 / DDL via DBMS_METADATA）、routines（all_source）、執行計畫（EXPLAIN PLAN + DBMS_XPLAN 文字 grid）、ER 圖、欄位統計、物件搜尋、識別字 exact-case 全程雙引號策略。
- **需自行安裝 64 位元 Oracle Instant Client**（本工具不隨附 DLL）：執行期偵測「連線設定 client 目錄 > ORACLE_HOME > PATH」，未安裝時給明確繁中指引 + 下載連結；不裝 client 完全不影響其他資料庫類型。
- 連線方式支援 服務名稱（EZConnect）/ SID（完整 descriptor）/ TNS 別名 三種；同步 API 以 `spawn_blocking` 包裝不阻塞 UI；ODPI-C session pool + 池狀態監控。
- CLI 支援 `oracle://user:pass@host:1521/SERVICE` URL。

### MongoDB 強化（四大方向）

- **執行計畫**：查詢 DSL 直接 explain（find / aggregate；verbosity 可選 queryPlanner / executionStats / allPlansExecution），視覺化 stage 樹（COLLSCAN 紅色警示、IXSCAN 索引名、記憶體 SORT 琥珀、sharded 分片子樹、SBE 相容）+ 摘要條（回傳 / 鍵掃描 / 文件掃描 / 掃描比 >10× 高亮）。
- **JSON 查詢編輯器**：textarea 升級 CodeMirror——語法高亮、即時 JSON lint、DSL 鍵 / `$` 運算子 / 目標集合欄位名三路自動補全（取樣 schema）。
- **索引與 Schema**：$indexStats 使用次數欄（0 次標「未使用」）、進階索引建立（方向 / text / 2dsphere / hashed + unique / sparse / hidden / TTL / partialFilterExpression）、集合**驗證規則**檢視與編輯（$jsonSchema + validationLevel / validationAction via collMod，strict+error 危險確認、系統集合硬擋）。
- **監控面板**：serverStatus 分區指標（連線 / 操作計數 / 記憶體 / WT 快取 / 複寫）、dbStats、currentOp 進行中操作（可 killOp）、Profiler（level 0-2 + slowms + system.profile 慢查詢表，level 2 危險確認）；各分頁獨立載入，受限帳號（Atlas）單項失敗不拖垮整個面板。
- **欄位統計**：BSON 型別分布橫條（混型欄位）、Top-10 值、缺欄 / null 區分、相異值估計；大集合自動 $sample 抽樣（20k）+ 15s 逾時保護。

### PostgreSQL / MySQL 連線補強

- sqlx 開啟 `tls-rustls-ring-native-roots`：新增 **SSL 模式**選項（PG：disable/prefer/require/verify-ca/verify-full；MySQL 系：disabled/preferred/required/verify_ca/verify_identity），維持 rustls+ring 免系統相依。
- 連線改用 typed `ConnectOptions` builder（不再字串內插 URL）：**密碼含 `@ / ? # %` 等特殊字元不再壞掉**。
- PG 結構分頁補欄位註解（col_description，以 attname join 避開 DROP COLUMN 後的編號錯位）。

### 啟動密碼（app-lock 閘門）

- 新增可選的**啟動密碼**：啟用後每次開啟 App 需先輸入密碼才能進入（僅冷啟動時要求一次）。工具列「設定」可啟用 / 變更 / 移除。
- 只儲存密碼的 **Argon2id 雜湊**（含 salt，存 `app_settings.json`），明文不落地、驗證在 Rust 後端做。屬「開啟 App 的閘門」，**不加密連線資料**——連線機密仍存於 OS keychain，`dbk` CLI 完全不受影響。
- 忘記密碼可刪除設定目錄的 `app_settings.json` 解除（不影響已存連線）。



- 版本號 0.2.5 → 0.2.6（package.json / package-lock.json / tauri.conf.json / Cargo.toml / Cargo.lock 同步）；重打安裝檔。本版內容見下方「『關於 DB Kit』對話框」與「多結果集同時顯示」。

## 「關於 DB Kit」對話框

- 新增：工具列「關於」按鈕（標題列版本號也可直接點擊）開啟關於對話框，顯示 App 圖示、版本號（附「複製版本資訊」方便回報問題時附上）、支援的資料庫清單（由 KIND_META 導出，新增類型自動跟上）、GitHub 專案 / 變更紀錄 / 回報問題連結（沿用 `open_external` 以系統瀏覽器開啟）、MIT 授權。
- 新增：關於對話框內可**手動檢查更新**——`checkForUpdate` 增加 `force` 參數略過每日快取直打 GitHub API（使用者主動點的就真的去查），結果顯示「有新版 vX.Y.Z，點擊前往下載 / 已是最新版本 / 檢查失敗」三態；啟動時的自動檢查行為不變。

## 多結果集同時顯示

- 一次執行多條 SQL（F6 整段 / 執行鈕）時，每條有回傳結果集的語句現在**各佔一格、堆疊同時顯示**，不再只顯示最後一個結果集。每格標頭顯示「結果 N、對應語句、列數、耗時」，各格獨立捲動、排序、篩選、框選複製。
- 點任一格（含表格內部）設為「作用中」（框線高亮 + 右上角「結果 N」指示），右上的複製 CSV/TSV/JSON/MD、匯出、問 AI 即對該結果集生效；「問 AI」並改帶該格對應的單條語句，讓查詢與結果一一對應。
- 狀態列多結果集時顯示「N 個結果集 · 共 M 列」。單語句 / 純 DML / 分析（EXPLAIN）行為與先前完全一致。
- 中途某條語句失敗時，失敗前已取回的結果集照樣顯示（錯誤橫幅在上、部分結果在下），不必重跑前面的 SELECT。
- 效能與操作細節：ResultTable 加 `React.memo`（作用中表格篩選打字不再連帶重渲染其餘大表格）、每格渲染列數上限按格數均分（總 DOM 列數有預算，複製 / 匯出仍取全部）、畫面外的格以 `content-visibility:auto` 跳過排版繪製、各格可摺疊（保留排序 / 篩選狀態）、鍵盤聚焦（Tab 進表格）也會切換作用中結果集、重跑批次時各格捲動位置重置、點右上「結果 N」指示可捲至該格。

## v0.2.5

- 新增：**啟動時檢查 GitHub 有無新版本並提示昇級**。App 啟動時查 `releases/latest`，若線上 Release 版本較新，即在標題列版本號旁顯示「有新版 vX.Y.Z」小標記，點擊以系統瀏覽器開啟該 Release 下載頁自行安裝。純前端實作（fetch GitHub API、`isNewer` 數值版本比較、localStorage 快取每天最多檢查一次、任何失敗安靜略過），沿用既有 `open_external` 開連結，未新增任何後端依賴；新增 7 項 vitest（共 202 項全通過）。
- 版本號 0.2.4 → 0.2.5（package.json / package-lock.json / tauri.conf.json / Cargo.toml / Cargo.lock 同步）；重打 Windows / macOS / Linux 安裝檔。

## v0.2.4

- 版本號 0.2.3 → 0.2.4（package.json / package-lock.json / tauri.conf.json / Cargo.toml / Cargo.lock 同步）；重打 Windows / macOS / Linux 安裝檔。
- 修正：查詢結果列過多時撐爆版面（畫過狀態列）——QueryPane 根容器補 `min-h-0`，結果區改由內層 `overflow-auto` 正常捲動。

## v0.2.3

- 版本號 0.2.2 → 0.2.3（package.json / tauri.conf.json / Cargo.toml / Cargo.lock 同步）；重打 Windows / macOS / Linux 安裝檔。修正 release 佈版：v0.2.2 標籤指向的是尚未同步 package-lock.json 的舊 commit，`npm ci` 在裝相依這步就失敗，故改以含 lockfile 修正的 commit 重切乾淨標籤發佈。

## v0.2.2

- 版本號 0.2.1 → 0.2.2（package.json / tauri.conf.json / Cargo.toml / lockfiles 同步）；重打 Windows / macOS / Linux 安裝檔。整理版本標籤（移除誤植的大寫殘留 tag）。

## 多查詢分頁（Tab）

- 可同時開多個查詢分頁，各自獨立的編輯器內容與草稿（每連線 × 每分頁分開持久化）。分頁列上的「＋」新增、額外分頁可關閉（中鍵或關閉鈕）；預設「查詢」home 分頁不可關。Ctrl+T 新增、Ctrl+W 關閉、Ctrl+Tab / Ctrl+1..9 在所有表分頁與查詢分頁間循環/跳轉。
- 向後相容：home 分頁沿用原本的儲存鍵，既有草稿不受影響；不開額外分頁時行為與先前完全一致。

## v0.2.0

- 版本號 0.1.7 → 0.2.0（package.json / tauri.conf.json / Cargo.toml 三者同步），反映自 0.1.x 以來累積的大量功能（資料傳輸、查詢建構器、匯入匯出、結構比對、視覺化執行計畫、片段、唯讀模式、AI 助手、工具列精簡等）。

## 匯入：trim 開啟時略過純空白列

- CSV/Excel 匯入啟用「去除前後空白」時，整列皆為空白的資料列現在會被略過，而非插入一整列 NULL（auto-PK 表更會無聲產生雜訊列）。空白列偵測改為 trim 感知。新增 1 條後端整合測試。

## 資料列右鍵：複製為 SELECT（定位此列）

- 「複製為 SELECT」：在資料格右鍵新增「複製為 SELECT（定位此列）」，以主鍵組出 SELECT * FROM 表 WHERE pk=… 方便精準重查 / 分享單列。屬唯讀動作，readonly 連線也提供（不像 UPDATE/DELETE 需可寫）。+1 前端測試。

## 查詢工具列精簡 ＋ 單擊開表 ＋ 新查詢回饋

- 查詢工具列不再擠成一團：新增明顯的「新查詢」按鈕（Ctrl+N），並把開啟/另存/收藏、壓縮、關鍵字大/小寫、分析、視覺化解釋等次要動作收進「更多 ⋯」溢出下拉。主列只留：新查詢粒歷史粒收藏粒片段粒建構器粒格式化粒更多粒執行。
- Ctrl+N / 「新查詢」現在會跳出「已開新查詢」提示並聚焦編輯器（原內容自動存進歷史），不再像「沒作用」。
- 側欄資料表改為「單擊即開啟」（openTable 去重：已開的表只切換）；資料庫/資料表/資料夾節點加大行高（py-1.5），點擊命中區更好按。右鍵仍可「查詢前 100 筆」等產生 SELECT。

## 字串字面值：external gateway 沿用 MySQL 反斜線跳脫

- 修正 sqlLiteral 對 external（講 MySQL 方言的閘道）未加倍反斜線的問題：external 的識別字 / USE 皆按 MySQL 處理，但字串字面值漏了反斜線跳脫，使像 a\（反斜線結尾）的值變成 a\ 後接的結尾引號被轉義而衝出字串（資料錯誤甚至注入）。改為 mysql / external 一致加倍反斜線。新增 3 條前端測試。

## MySQL：USE 前綴切分忽略引號內分號

- split_leading_use 改用引號感知掃描找頂層分號，避免反引號資料庫名含 `;`（如 USE `odd;name`; …）被錯切。與唯讀守門的修正同屬一類（裸分隔掃描忽略引號）。新增 3 條後端測試。

## CLI 唯讀守門：分號切分支援字串 / 註解 / dollar-quote

- 修正 dbk 唯讀模式誤擋合法查詢：原本以裸 `split(;)` 切語句，會把字串字面值 / 註解 / PostgreSQL dollar-quote 內的分號當成語句邊界，導致像 `SELECT * FROM logs WHERE msg LIKE %error; retry%` 這類查詢被誤判含寫入字樣而拒絕。改用與前端 splitSqlStatements 相同的引號 / 註解感知切分；只會切得更精準、不會漏切真正的語句邊界，所有寫入語句仍各自成句受檢，唯讀防護不被削弱。新增 5 條後端測試。

## 執行計畫熱點：PostgreSQL 改用獨佔成本

- 視覺化 EXPLAIN 的熱點判斷修正：PG 的 Total Cost 是含子樹的累積值，根節點永遠最大，原本一律把根標為瓶頸。改用獨佔成本（self＝本節點 Total 減各直接子節點 Total，pgAdmin / explain.depesz 的標準算法），凸顯真正最耗工的節點；節點額外顯示 self 徽章解釋熱點來源。MySQL 既有步驟成本邏輯不變。

# Changelog

## 匯入預覽

匯入 CSV / Excel 改為「**選檔 → 預覽 → 匯入**」：選好檔即顯示**欄名與前 20 列**和約略總列數，確認無誤再匯入；調整分隔字元 / 表頭設定會即時重新預覽，搭配「重新指定欄名」對齊欄位更直覺。

> 驗證：後端新增 `import_preview` command + `build_preview` 純函式（欄名 columns 覆蓋 > 表頭 > col1..N）+ 2 項 vitest（import 20 項全通過）、`cargo clippy` 零警告；前端 `tsc` + `eslint` + `vite build` 綠燈。

- 預覽顯示檔案的「自然欄名」（表頭或 col1..N），方便對照後填寫覆蓋欄名。

## 匯出選取的列（資料格批次列）

資料格勾選多列後，動作列新增「**匯出選取**」——把勾選的列另存 CSV / Excel / JSON / SQL / TSV / Markdown（走後端 export_rows，依副檔名選格式）。與「刪除選取」並列。

> 驗證：沿用 export_rows 後端管線；前端 `tsc` + `eslint` + `vite build` 綠燈、vitest 184 項全通過。

## 匯入：去除每格前後空白（資料清理）

匯入 CSV / Excel 時可勾選「去除每格前後空白」，把「 alice 」清成「alice」，並在 empty→NULL 判定前套用（全空白 → NULL）。

> 驗證：後端 `ImportOptions.trim` + import_rows 套用（向後相容）+ 1 項 SQLite 端到端測試；import 測試 18 項全通過、`cargo clippy` 零警告；前端 `tsc` + `eslint` + `vite build` 綠燈。

## 整庫傳輸自動建表依外鍵相依排序

整庫傳輸勾選「自動建表」時，**先建被外鍵參照的表**——拓樸排序避免 `CREATE TABLE` 因外鍵指向尚未建立的表而失敗（如先建 users 再建 orders）。

> 驗證：`topoSortByFk` 抽為 `fkorder.ts` 純函式（被參照者在前、多層相依、環不無限遞迴）+ 4 項 vitest（共 184 項全通過）；前端 `tsc` + `eslint` + `vite build` 綠燈。

- 自動建表時以來源 `er_model` 的外鍵關係排序選取的表；取不到關係則沿用原順序。

## 匯入欄位對應：重新指定欄名（覆蓋檔案表頭）

匯入 CSV / Excel 時，檔案表頭若與目標表欄位不一致，可勾選「重新指定欄名」**把檔案欄位對齊到目標欄位**，不必先改檔案。

> 驗證：後端 `import_rows` 改為「has_header 先吃表頭、`columns` 覆蓋優先」（向後相容）+ 1 項 SQLite 端到端測試（表頭 x,y 覆蓋成 id,name）；import 測試 17 項全通過、`cargo clippy` 零警告；前端 `tsc` + `eslint` + `vite build` 綠燈。

- 勾選後出現欄名輸入框；空 / 未勾選時沿用檔案表頭（行為不變）。

## 結構比對支援跨連線（正式 vs 測試）

結構比對原本只能比同一連線下的兩個資料庫，現在可**選不同連線當目標**（如比對正式環境 vs 測試環境的結構差異），限相同資料庫種類以產生相容 DDL。

> 驗證：以既有唯讀 API（listTables / tableColumns）對目標連線取結構，差異 / 同步 DDL 邏輯不變；前端 `tsc` + `eslint` + `vite build` 綠燈、vitest 180 項全通過。

- 比對列頭新增**目標連線下拉**（同種類且已連線者，2 個以上才顯示）；切換連線重置比對。


## 資料同步強化：只同步來源 ∩ 目標的共同欄位

`buildSyncDml` 加 `targetColumns`：當兩表欄位不完全相同時，**只對共同欄位產生 INSERT / UPDATE**，避免引用目標沒有的欄位導致 DML 執行失敗。

> 驗證：新增 1 項 vitest（目標缺 `qty` → 產出的 INSERT/UPDATE 不含 `qty`）；共 datasync 6 項全通過；前端 `tsc` + `eslint` + `vite build` 綠燈。

## 欄位相異值分布（資料剖析）

資料表欄位標題右鍵新增「**相異值分布（Top 50）**」：一鍵產生 `GROUP BY 該欄 ORDER BY 筆數` 的查詢並帶入編輯器，快速看「這欄各值各有幾筆」——找熱門值 / 髒資料 / 列舉值很實用。

> 驗證：沿用 `quoteIdent` / `qualifiedName` 組查詢、`requestQuery` 帶入編輯器；前端 `tsc` + `eslint` + `vite build` 綠燈、vitest 176 項全通過。

## 資料比對 / 同步

資料表右鍵新增「**資料比對 / 同步…**」：以主鍵比對來源與目標兩表的資料，算出讓目標與來源一致所需的 **INSERT / UPDATE / DELETE**，產生同步 DML 供檢視後執行（跨連線 / 跨庫）。

> 驗證：比對與 DML 產生抽為 `datasync.ts` 純函式（`diffRowsByPk` / `buildSyncDml`）+ 5 項 vitest（共 176 項全通過）；前端 `tsc` + `eslint` + `vite build` 綠燈。

- **以來源主鍵比對**：目標缺 → INSERT、值有差 → UPDATE、目標多出 → DELETE（需勾選「含 DELETE」）；NULL 主鍵值正確配對。
- 顯示**新增 / 更新 / 刪除筆數**與產生的 DML；可複製或**帶入目標連線的查詢編輯器**檢視後執行（不自動套用，較安全）。
- 記憶體內比對，每側上限 2 萬列（超出標示僅比對前 N 列）；識別字 / 值方言感知跳脫。

## SQL 壓縮成單行（與格式化互補）

查詢工具列新增「**壓縮**」鈕：把多行 SQL 收成單行（方便貼進程式碼字串 / log）。與「格式化」（展開換行）一對。

> 驗證：`minifySql` 抽為 `sql.ts` 純函式 + 4 項 vitest（共 171 項全通過）；前端 `tsc` + `vite build` 綠燈。

- 程式碼段內多重空白 / 換行收斂為單一空白；**字串內容與 `/* 區塊註解 */`、`$$` 原樣保留**；**行註解（`-- …`）移除**（單行化會吃掉後續）。

## 參數化查詢（`:name`）

在 SQL 寫 `:name` 佔位符，執行時**逐一提示輸入值並安全代入**——同一條查詢換參數重跑，不必每次手改 WHERE，也避免手動拼字串的跳脫風險。

> 驗證：`extractNamedParams` / `substituteNamedParams` 抽為 `sql.ts` 純函式 + 2 項 vitest（共 168 項全通過）；前端 `tsc` + `eslint` + `vite build` 綠燈。

- 執行前偵測查詢中的 `:name`（依序、去重），逐一跳出輸入框；任一取消即中止整次執行。
- **安全代入**：數字原樣（數值比較）、其餘以字串字面值跳脫（方言感知，MySQL 反斜線加倍）。
- **不誤判**：字串 / 註解內的 `:name` 不算；PostgreSQL 型別轉換 `::type` 不當參數。

## 唯讀模式強化：側欄寫入 / 破壞性動作一併隱藏

延伸上一版的唯讀連線：除了查詢編輯器與資料格，**側欄資料表右鍵的寫入 / 破壞性動作也一併隱藏**——新增資料表 / 列、匯入精靈、資料產生、重新命名、複製含資料、清空、截斷、刪除。唯讀連線只剩查詢 / 匯出 / 文件等只讀操作。

> 驗證：以 `readonlyConns[connId]` 旗標條件式排除選單項；前端 `tsc` + `eslint` + `vite build` 綠燈、vitest 166 項全通過。

## 連線唯讀模式

把連線標為**唯讀**，擋掉誤改正式環境資料的兩大途徑——搭配連線色標（紅＝正式）更安全。

> 驗證：`connReadonly.ts`（純函式存取）+ `isWriteStatement`（sql.ts）各附 vitest（共 166 項全通過）；前端 `tsc` + `eslint` + `vite build` 綠燈。

- **連線右鍵切換「設為唯讀模式」**；側欄連線列顯示「唯讀」徽章；狀態 per-連線 localStorage 持久化（透過 store 反應式套用）。
- **查詢編輯器**：執行前若任一語句為寫入 / DDL（`INSERT/UPDATE/DELETE/CREATE/ALTER/DROP/TRUNCATE…` 含交易控制）即擋下並提示；`SELECT/SHOW/EXPLAIN/WITH…SELECT` 照常。
- **資料格**：唯讀時不可編輯儲存格 / 新增 / 刪除列（`editable` 連動）。
- 為前端層防護（連線本身仍可寫），目的在防手滑；關閉唯讀即恢復。

## 視覺化查詢建構器：計數（總列數）

建構器右側面板新增「**計數**」鈕：把目前查詢包成 `COUNT(*)` 子查詢，立刻得知這查詢會回多少列（不必先「帶入編輯器」再手動改寫）。

> 驗證：`buildCountQuery` 抽為 `sql.ts` 純函式（略去 LIMIT / OFFSET / ORDER）+ 1 項 vitest（共 161 項全通過）；前端 `tsc` + `eslint` + `vite build` 綠燈。

## SQL 片段庫擴充：反連接 / EXISTS / CASE / 分頁

內建片段再加 4 個常用骨架：**反連接（找無對應的列）、EXISTS 子查詢、CASE WHEN 條件分類、LIMIT/OFFSET 分頁**——在編輯器輸入 `antijoin` / `exists` / `case` / `paginate` 即可展開。

> 驗證：vitest 全通過（片段測試以 `BUILTIN_SNIPPETS.length` 動態比對，新增不破壞）；前端 `tsc` + `vite build` 綠燈。

## 視覺化查詢建構器：OFFSET（分頁）

查詢建構器選項列補上 **OFFSET**，與 LIMIT 一起組出 `LIMIT n OFFSET m` 分頁查詢。

> 驗證：`buildSelectQuery` 加 offset（接於 LIMIT 後，0 / 負值不輸出）+ 1 項 vitest（共 160 項全通過）；前端 `tsc` + `eslint` + `vite build` 綠燈。

## Excel 匯出品質提升：凍結表頭 + 自動欄寬

匯出的 .xlsx 現在**凍結首列表頭**（捲動時標題常駐）並**自動依內容調整欄寬**，開檔即一目了然。

> 驗證：`render_xlsx` 加 `set_freeze_panes` / `autofit`（rust_xlsxwriter）；`cargo test export::` 13 項全通過、`cargo clippy` 零警告。

## 整庫資料庫文件

資料庫節點右鍵新增「**資料庫文件…**」：一次彙整整個資料庫所有資料表的欄位 / 索引 / 外鍵成一份**含目錄**的文件，可複製或另存 **Markdown / HTML**（HTML 帶錨點目錄，適合放 wiki / 交付）。

> 驗證：文件產生抽為 `dataDict.ts` 純函式（`buildDbDictMarkdown` / `buildDbDictHtml`）+ 3 項 vitest（共 159 項全通過）；前端 `tsc` + `eslint` + `vite build` 綠燈。

- **逐表並行載入**（限併發 6，個別失敗以空白代之），即時顯示進度；上限 200 張表（超出標示）。
- Markdown / HTML 兩種格式即時切換預覽；表名 / 內容皆做跳脫（`|`、`<`、`&`）。
- 沿用既有 `table_columns` / `table_indexes` / `list_foreign_keys`，無需新增後端。

## SQL 關鍵字大小寫轉換

查詢工具列新增 **ABC / abc** 兩鈕：把 SQL 關鍵字一鍵統一轉大寫 / 小寫，符合團隊風格。

> 驗證：`transformKeywordCase` 抽為 `sql.ts` 純函式 + 5 項 vitest（共 156 項全通過）；前端 `tsc` + `eslint` + `vite build` 綠燈。

- **只動關鍵字**：子句 / 運算子 / DML / DDL 字（`SELECT FROM WHERE JOIN GROUP BY HAVING INSERT UPDATE…`）；**字串、行 / 區塊註解、`$$` 內容、識別字（含反引號 / 雙引號）一律不動**。
- 刻意**排除型別名與常見欄名**（`date / text / timestamp…`），避免把欄位誤改大小寫。

## 反向外鍵導覽：尋找參照此列的列

補齊外鍵雙向導覽：**主鍵欄位的儲存格右鍵新增「尋找參照此列的列…」**——找出哪些表以外鍵指向這一列，一鍵開啟並過濾出參照它的子列（如從某筆使用者跳到他的所有訂單）。

> 驗證：沿用既有 `er_model`（延遲載入、本分頁快取）與上一版的 `openTableFiltered`；前端 `tsc` + `eslint` + `vite build` 綠燈、vitest 151 項全通過。

- **僅主鍵欄位的儲存格**出現此項（值非 NULL），語義即「找參照此列的列」。
- 點選時才抓 `er_model` 並快取於本分頁；找出 `to_table = 本表 ∧ to_column = 此欄` 的關係。
- **0 個** → 提示無人參照；**1 個** → 直接開啟並過濾；**多個** → 跳出小選單列出各來源表.欄供挑選。

## 複製整欄為 IN 子句

資料表欄位標題右鍵新增「**複製整欄為 IN(...)（本頁）**」：把本頁該欄的值組成 `col IN ('a', 'b', …)`，直接貼進別處 WHERE 即可篩選那批值。

> 驗證：`buildInClause` 抽為 `sql.ts` 純函式 + 4 項 vitest（共 151 項全通過）；前端 `tsc` + `eslint` + `vite build` 綠燈。

- **去重**、方言感知識別字 / 字面值跳脫（單引號加倍）、純數字原樣（數值比較）。
- **NULL 處理**：以 `OR col IS NULL` 並聯（`IN` 不含 NULL，避免漏掉 NULL 列）；整欄全為 NULL 時輸出 `col IS NULL`。

## 釘選 / 常用資料表

把常開的表釘到側欄頂部「**★ 常用**」區，跨連線一鍵開啟——不必每次層層展開連線 → 資料庫 → 找表。

> 驗證：釘選存取抽為 `pins.ts` 純函式（toggle / isPinned / removePinsForConn / 持久化）+ 3 項 vitest（共 147 項全通過）；前端 `tsc` + `eslint` + `vite build` 綠燈。

- **資料表右鍵新增「釘選到常用 / 取消釘選」**（依目前狀態切換）。
- **側欄頂部「★ 常用」區**：列出釘選的表（含視圖圖示）、所屬資料庫，點擊即切到該連線並開分頁；hover 顯示 × 取消釘選。
- 受側欄搜尋字過濾；刪除連線時連帶清掉其釘選；以 `連線+資料庫+表` 為鍵去重，localStorage 持久化。

## 命令面板（Ctrl/Cmd+K）— 跨連線快速跳轉

按 **Ctrl/Cmd+K** 叫出命令面板，輸入即模糊搜尋並跳到 **連線 / 資料庫 / 資料表（含視圖）**，或執行常用動作（開查詢編輯器、切換主題）。大量連線 / 表時，鍵盤一路到底，不必在側欄層層展開。

> 驗證：模糊比對抽為 `fuzzy.ts` 純函式（`fuzzyScore` / `fuzzyFilter`）+ 6 項 vitest（共 144 項全通過）；前端 `tsc` + `eslint` + `vite build` 綠燈。

- **模糊排序**：子序列匹配，連續 / 開頭 / 完整子字串加分，較短名稱優先；輸入也比對次要文字（連線名 / 資料庫）。
- **鍵盤操作**：↑/↓ 移動、Enter 開啟、Esc 關閉；滑鼠移入即選取。
- 索引涵蓋所有連線、已載入的資料庫與資料表（已展開者）；選資料表自動切到該連線並開分頁。
- F1 快捷鍵說明新增「全域 · Ctrl+K」。

## 外鍵導覽：跳至參照的列

瀏覽資料時，**外鍵欄位的儲存格右鍵新增「跳至 <參照表>（<參照欄> = 值）」**——一鍵開啟被參照的資料表並過濾到對應那一列，沿著關聯快速鑽研資料，不必手動切表打 WHERE。

> 驗證：新增 store `openTableFiltered` / `pendingFilter`（開表後由該分頁消費套用篩選）；資料格載入本表外鍵（`list_foreign_keys`）標記可導覽欄位；前端 `tsc` + `eslint` + `vite build` 綠燈、vitest 138 項全通過。

- **外鍵欄位才出現**該選單項（值為 NULL 時不顯示）；選單標籤帶參照表 / 欄與值預覽。
- 開啟被參照表後自動套用 `參照欄 = 值` 篩選並展開篩選列；若該表分頁已開啟則切換並重新過濾。
- 僅關聯式（MySQL / PostgreSQL / SQLite）資料分頁載入外鍵資訊。

## 整庫資料傳輸（多表一次傳）

資料庫節點右鍵新增「**資料傳輸（整庫）…**」：勾選多張來源表，一次傳到另一連線 / 資料庫的同名表，常用於「把某庫整批複製到測試環境」。

> 驗證：逐表複用已測試的 `transfer_table`（含自動建表，後端已有 8 項測試）；前端新增 `DbTransferDialog`，`tsc` + `eslint` + `vite build` 綠燈、vitest 138 項全通過。

- **多表勾選**（預設全選，可搜尋過濾、全選 / 全不選）；目標連線 + 資料庫選擇器（關聯式、已連線）。
- **逐表進度與結果**：傳輸中即時顯示進度（`done/total`）與每張表的旋轉指示，完成後每表標記「N 列 / 已建表」或錯誤，互不影響（單表失敗不中斷整體）。
- **自動建表**選項（限同種類）沿用單表傳輸的 DDL 改寫；外鍵密集結構建議目標預建。
- 同庫對同庫的防呆（避免把整庫傳到自己）。

## 從資料表右鍵直接開「查詢建構器」

讓旗艦的視覺化查詢建構器更好發現：在側欄**資料表右鍵新增「查詢建構器…」**（MySQL / PostgreSQL / SQLite，含視圖），開啟時自動帶入該表，按「帶入查詢編輯器」即把產生的 SQL 送進查詢分頁執行。

> 驗證：QueryBuilder 加 `initialTable` prop（模型載入後自動加入該表，僅一次）；沿用 `sendQuery` 把產生的 SQL 推進查詢編輯器；前端 `tsc` + `eslint` + `vite build` 綠燈、vitest 138 項全通過。

- 先前查詢建構器只能從查詢工具列開啟；現在資料瀏覽到一半也能就地以該表起手。

## 視覺化查詢建構器：結果預覽 + 欄位全選 / 清空

讓查詢建構器可以「邊建邊看」。

> 驗證：沿用既有 `buildSelectQuery` / `run_query`，無新增後端；前端 `tsc` + `eslint` + `vite build` 綠燈、vitest 138 項全通過。

- **結果預覽**：右側 SQL 面板新增「預覽」鈕，**在建構器內直接執行查詢看結果**（自動套上預覽上限：未設 LIMIT → 200、已設 → 取 min(設定, 500)），免切到查詢編輯器；結果以精簡表格呈現、`NULL` 標灰。
- **每張表「全選 / 清空」欄位**：表卡標頭新增快捷，寬表不必逐欄點選。
- 切換資料庫時一併清掉預覽結果，避免殘留。

## 連線色標（Connection Color）

給連線標上顏色以一眼區分 **正式 / 測試 / 開發** 等環境，降低「在正式環境誤操作」的風險。

> 驗證：色標存取抽為 `connColors.ts` 純函式 + 2 項 vitest（共 138 項全通過）；前端 `tsc` + `eslint` + `vite build` 綠燈。純前端 localStorage，與後端連線設定 / keychain 解耦。

- **連線右鍵選單底部新增 10 色色盤**（含「無」清除）：選色即標記，當前色以外環高亮。
- **側欄連線列顯示色條**（左側 3px inset 色條），與選取的 accent 條並存、不位移版面。
- 色標 per-連線 持久化於 localStorage（`db-kit:connColors`），重載沿用。

## 視覺化查詢建構器：HAVING 群組後篩選

查詢建構器補上 **HAVING** 子句——以聚合結果篩選分組（如 `COUNT(id) > 1`、`SUM(total) >= 100`），補齊「分組統計 → 篩出符合門檻的群組」這條常見路徑。

> 驗證：`buildSelectQuery` 加 HAVING 支援並把聚合表達式抽成共用 `qbAggExpr`（SELECT / HAVING 共用）；+2 項 vitest（共 136 項全通過）；前端 `tsc` + `eslint` + `vite build` 綠燈。

- **HAVING 區**（位於聚合 / 分組之後）：每列可選聚合函式（`COUNT / SUM / AVG / MIN / MAX / COUNT DISTINCT`，或留空＝直接以欄位比較）+ 表.欄 + 運算子 + 值，多列以各自 AND / OR 串接。
- 產生順序正確：`GROUP BY` → `HAVING` → `ORDER BY` → `LIMIT`；數字值原樣、字串加引號（方言感知）。

## 資料傳輸：自動建立目標表（傳到全新資料庫）

延伸上一版的資料傳輸——目標表不存在時，**沿用來源結構自動建表**再灌資料，於是可一鍵把表複製到全新的資料庫（限相同資料庫種類）。

> 驗證：`rewrite_create_table_name`（改寫來源 DDL 的表名為目標限定名）抽為純函式 + 5 項單元測試（MySQL / PostgreSQL / SQLite / 大小寫 / 非法輸入）；新增 1 項 SQLite 端到端整合測試（自動建表 + 傳資料）；共 8 項 transfer 測試通過、新程式碼 `cargo clippy` 零警告；前端 `tsc` + `eslint` + `vite build` 綠燈。

- **傳輸對話框新增「目標表不存在時自動建立」**：勾選後改以「新表名」輸入（預設 `<來源表>_copy`），目標若已存在則沿用、不覆蓋。
- **DDL 改寫**：定位 `CREATE TABLE … (` 把舊表名（含 schema / 各式引號寫法）整段換成目標限定名（`db.table`，SQLite 不加 schema），保留 `IF NOT EXISTS` 與欄位定義原樣——對 MySQL `SHOW CREATE TABLE`、PostgreSQL 重建式、SQLite 原始 DDL 皆穩健。
- **同種類守衛**：跨資料庫種類（如 MySQL → PostgreSQL）不沿用 DDL，明確要求先手動建表；後端 `ConnectionManager::kind` 提供連線種類判斷。

## 資料傳輸（Data Transfer）

把一張表的資料複製到**另一個連線 / 資料庫 / 表**——跨連線搬資料、把正式環境的表灌進測試庫、同庫複製到另一張表，都不必再手動匯出再匯入。資料表右鍵新增「資料傳輸…」（關聯式：MySQL / PostgreSQL / SQLite）。

> 驗證：後端新增 `transfer` 模組 + `transfer_table` command；新增 2 項 SQLite 端到端整合測試（欄位交集傳輸 / 同表防呆）通過、新程式碼 `cargo clippy` 零警告；前端 `tsc` + `eslint` + `vite build` 綠燈、vitest 134 項全通過。

- **同名欄位交集傳輸**：以「來源 ∩ 目標」的同名欄位複製，目標多 / 少欄皆可（來源獨有欄位列為「略過」回報）；目標表需先存在。與資料庫種類無關，沿用各 driver 的型別轉型。
- **跨連線 / 跨庫 / 同庫跨表**：目標連線下拉列出已連線的關聯式連線，再選資料庫與資料表。
- **穩定分頁**：以來源主鍵排序逐頁讀取（每頁 1000 列），避免漏列 / 重複；上限 500 萬列保護。
- **可選「傳輸前清空目標表」**（DELETE 全表）；主鍵衝突等失敗的列逐筆計數並回報前 20 筆錯誤。
- **防呆**：來源與目標為同一張表時拒絕（避免邊讀邊寫無限增長）。

## SQL 片段庫（Snippets）

把常用 SQL 骨架收進可重用的片段庫：**編輯器內輸入片段名即自動完成展開**，或從工具列「片段」下拉一鍵插入游標處。內建 11 個常用片段（前 100 筆 / 計數 / 找重複 / 分組 Top N / 各種 JOIN / CRUD 骨架…），使用者可新增 / 覆蓋 / 刪除。

> 驗證：片段儲存 / 合併 / 覆蓋邏輯抽為 `sql.ts` 純函式 + 4 項 vitest（共 134 項全通過）；前端 `tsc` + `eslint` + `vite build` 綠燈。

- **編輯器自動完成**：以 `snippetCompletion` 註冊為 SQL 語言的額外完成來源，與既有「表 / 欄」結構完成併存——輸入 `sel100`、`dups` 等名稱即可補入骨架。
- **工具列「片段」下拉**：點擊插入游標處（透過編輯器命令式 `insertText`），可「從選取 / 目前 SQL 新增片段」、刪除使用者片段；內建片段標示「內建」且不可刪除。
- **持久化**：只存「與內建不同」的片段（使用者新增 / 覆蓋），內建未改不入存檔；同名以使用者為準，重載後合併回內建。
- 片段陣列以 `useMemo` 穩定 identity，避免每次 render 重建編輯器 extensions。

## Excel（.xlsx/.xls）匯入

匯入對話框現在能直接吃 Excel 檔，不必先轉存 CSV。與 CSV 匯入共用同一套逐列寫入邏輯（型別轉型 / 空→NULL / 遇錯即停 / 錯誤回報）。

> 驗證：後端新增 `calamine`（純 Rust 讀 xlsx，`dates` 特性讓日期欄為日期而非序號）；`cargo test import::` 13 項全通過（含「產 xlsx → 讀回」端到端與非法檔被拒 2 項新測試）、新程式碼 `cargo clippy` 零警告；前端 `tsc` + `eslint` + `vite build` 綠燈。

- **檔案選擇器接受 `.xlsx / .xls`**：依副檔名自動切到 Excel 匯入器（分隔字元對 Excel 無意義，介面已標示）。
- **取第一張工作表的使用範圍**；calamine 會把不齊列補空格，使每列欄數一致，利於與表頭比對。
- **儲存格型別保真**：日期 → `YYYY-MM-DD HH:MM:SS`、整數型浮點去 `.0`、布林 / 字串原樣、公式錯誤格 → 空字串；尾端全空白列自動去除。
- 重構：CSV / Excel 匯入抽出共用 `import_rows`，行為一致；後端讀檔（避免大檔經 JS bridge），上限 100 MB。

## 查詢結果可匯出 Excel / SQL（統一走後端匯出管線）

查詢結果的「匯出」原本只能存 CSV / JSON / TSV / Markdown（前端純文字）。現改走後端 `export_rows`，與資料表匯出共用同一套 `render`，**新增 Excel (.xlsx) 與 SQL (INSERT)**，且文字格式也享有 CSV 注入防護 / BOM 等一致行為。

> 驗證：後端新增 `export_rows` command（重用 `render`，欄 + 列由前端帶回）；`cargo check` 綠燈、touched 檔 `cargo clippy` 零警告；前端 `tsc` + `eslint` + `vite build` 綠燈。

- 另存對話框格式：**CSV / Excel (.xlsx) / JSON / TSV / SQL (INSERT) / Markdown**，依副檔名自動選格式。
- 匯出來源沿用目前所見（含前端排序 / 篩選後的可視列）。
- 「複製 CSV / TSV / JSON / MD」剪貼簿按鈕維持前端即時序列化不變。

## Excel（.xlsx）匯出

匯出資料對話框新增 **Excel (.xlsx)** 格式，直接產生原生 Excel 活頁簿，不再只能用 CSV 繞道。

> 驗證：後端新增 `rust_xlsxwriter`（純 Rust、內含 zip + miniz_oxide，無 C / 系統相依，跨平台可打包）；`cargo test export::` 13 項全通過（含 xlsx 容器魔數與數字保真 2 項新測試）、新程式碼 `cargo clippy` 零警告；前端 `tsc` + `eslint` + `vite build` 綠燈、vitest 130 項全通過。

- **一張工作表 + 可選粗體標題列**：勾選「含欄位標題」時，首列為粗體欄名。
- **數字保真**：值預設寫成文字以免失真；僅當字串為「乾淨數字」且以 f64 最短往返表示一致時才寫成數值（Excel 可加總、右對齊）。前導零（`007`）、尾隨零小數（`1.50`）、超精度大整數、指數記法一律保留為文字。`NULL` 留空白格。
- **尊重既有篩選 / 排序 / 全部列或目前頁**（沿用 `export_table` 管線）。
- **上限保護**：欄數 > 16384 或列數 > 1048576 直接回報錯誤，不靜默截斷。
- 後端共用 `render()`，CLI（`dbk`）匯出亦自動支援 xlsx。

## 視覺化查詢建構器（Visual Query Builder）

不寫 SQL，靠勾選與下拉即可組出 SELECT 查詢，再一鍵帶入查詢編輯器執行 / 微調。僅關聯式（MySQL / PostgreSQL / SQLite）。

> 驗證：前端 `tsc --noEmit` + `eslint` + `vite build` 綠燈；新增 `buildSelectQuery` 純函式與 8 項 vitest（共 119 項全通過）。

### 功能
- **查詢面板工具列新增「建構器」**（Blocks 圖示，緊鄰格式化 / 分析）；開啟全幅對話框。
- **左欄挑表**：列出目前資料庫所有表（可搜尋過濾），點選加入 / 移除；加入時自動帶入該表全部欄位到 SELECT。
- **表卡欄位勾選**：每張已選表一張卡，逐欄勾選是否顯示（不勾＝`SELECT *`），標示 PK（琥珀）/ FK（連結圖示）/ 資料型別；首張為「基底表」。
- **視覺化 JOIN**：選 2 張以上表時，**由外鍵自動推斷 JOIN**（加入新表即試建、或按「由外鍵自動連接」整批補齊）；可手動改 JOIN 型別（INNER / LEFT / RIGHT / FULL，MySQL 隱藏 FULL）與左右連接欄位。
- **WHERE 條件**：表.欄 + 運算子（`= <> > >= < <= LIKE NOT LIKE IN NOT IN IS NULL IS NOT NULL`）+ 值；多條以各自 AND / OR 串接；數字值原樣比較、字串自動加引號（方言感知，MySQL 反斜線加倍）、`IN` 拆逗號、`IS NULL` 免值。
- **聚合 / 分組**：每個顯示欄位可設 `COUNT / COUNT DISTINCT / SUM / AVG / MIN / MAX` 與別名；**有聚合時自動以其餘欄位 GROUP BY**。
- **ORDER BY**（多欄 ASC / DESC）、**DISTINCT**、**LIMIT**。
- **右欄即時 SQL 預覽**（經 `formatSql` 美化），可**複製 SQL**或**帶入查詢編輯器**（沿用 per-連線 持久化）。

### 工程
- SQL 產生抽為 `src/sql.ts` 的純函式 `buildSelectQuery(kind, spec)`：跨方言識別字 / 字面值跳脫，單表省前綴、多表加前綴，聚合自動分組，可單元測試（零 React / Tauri 依賴）。
- 結構來源沿用既有 `er_model` command（一次取得表 + 欄 + 外鍵關係），無需新增後端。

## v0.1.7

- 啟用時的 splash logo 放大（`min(46vw, 440px)` → `min(62vw, 620px)`），開場品牌標誌更醒目。

## Redis 功能對齊 Another Redis Desktop Manager（本次）

把原本藏在右鍵選單的 Redis 操作搬上一眼可見的工具列，並補齊「另一款 Redis 工具」常用而本工具缺少的面板。

> 驗證：前端 `tsc --noEmit` + `vite build` 綠燈；後端 `cargo check` 無錯誤、零新增警告。

### 可見工具列（keys 檢視）
- 開啟 Redis 連線的 keys 後，工具列直接出現 **＋新增鍵 / 📊狀態 / 📡Pub/Sub / 🛠維運 / ⌨命令列** 按鈕（先前僅能從連線 / DB 節點右鍵進入，不易發現）。
- 新增鍵 / 伺服器狀態 / 命令列沿用既有對話框；刪除鍵、設定 TTL、重新命名仍可由鍵列右鍵或網格批次操作。

### 值檢視與格式化 + 大型集合分頁
- 鍵詳情的 String 值新增 **原始 / JSON / Hex** 檢視切換：JSON 自動美化（可回填）、Hex 經典 dump、顯示位元組數。
- hash / list / set / zset 改用後端**游標式分頁**（HSCAN/SSCAN/ZSCAN、list 用 LRANGE 視窗），每頁 200 筆、可「載入更多」，大鍵不再一次全載卡死。
- **成員 / 欄位過濾**：hash 比對 field、set/zset 比對 member（支援 `* ?`）、list 子字串。

### Pub/Sub 訂閱與發佈
- 新面板可訂閱頻道 / 樣式（`PSUBSCRIBE`），訊息經後端背景任務 + Tauri 事件即時推送；可暫停 / 清空 / 發佈訊息（回報訂閱者數）。
- 訂閱連線獨立持有；面板關閉、連線中斷或移除連線時自動取消訂閱、收掉背景任務（防洩漏）。

### 維運面板
- **慢查詢**（`SLOWLOG GET`，可 RESET）、**用戶端**（`CLIENT LIST`，可逐一 `CLIENT KILL`）、**大鍵**（`SCAN` 取樣 + `MEMORY USAGE`，依用量排序取前 N）。

### 後端
- 新增 Redis 專屬命令：`redis_key_page` / `redis_slowlog` / `redis_clients` / `redis_client_kill` / `redis_big_keys` / `redis_publish` / `redis_subscribe` / `redis_unsubscribe`，透過 `manager.redis_driver()` 取得 driver 本體直呼 inherent 方法（不必擴充 `DatabaseDriver` trait 與五驅動 dispatch）。

## 跨五大資料庫功能強化 + 正確性修正 + 資料格 / 查詢編輯器 / UI/UX 打磨

著重日常手感與功能廣度：補強資料呈現正確性、跨資料庫功能對齊與操作效率。
本批重點包含 **PostgreSQL 嚴格型別寫入修正**（整數 / 複合主鍵的列終於可編輯 / 刪除）、**MongoDB 完整查詢 + CRUD-via-JSON**（find / 聚合 / insert / update / delete）+ 索引管理、**CSV 匯入**、**整庫結構轉儲**、**欄位資料剖析**、**Ping 連線延遲**、`RETURNING` 顯示，以及多項由對抗式自我審查找出的細節修正（Excel BOM、多欄排序鍵序、空 filter 批次操作防護等）。

> 驗證：前端 `tsc` + `vite build` 綠燈、`cargo clippy` 新增程式碼零警告；後端 `cargo test --lib --include-ignored` **49/49 通過**（45 純函式 / SQLite 端到端 + 4 Docker 真實資料庫 MySQL 8 / PostgreSQL 16 / MongoDB 7 / Redis 7）。前端 **vitest 26 項全通過**（純函式邏輯抽至 `src/sql.ts`：SQL 多語句切分含 PG dollar-quoting / MySQL 雙反引號、CSV 跳脫、查詢歷史 / 收藏持久化守衛、跨資料庫識別字與字面值跳脫含 MySQL 反斜線方言）。後端測試涵蓋五大資料庫的連線 / `ping` / CRUD（含整數·複合主鍵 / set-NULL）/ 全 9 種篩選運算子 + AND·OR / DDL 欄位編輯 / 索引建刪 / EXPLAIN / RETURNING / ER 外鍵探索 / Mongo 聚合·CRUD-via-JSON / 匯出·匯入往返 / 欄位剖析 / 結構轉儲 / 備份還原（含非法檔被拒）/ 無主鍵編輯防護 / 注入安全 / `<unrenderable>` 型別呈現（含 BOOLEAN·UUID·NUMERIC·DECIMAL）等所有路徑。

### 修正：儲存格 `<unrenderable>`
- **日期時間欄位顯示 `<unrenderable>` 的 bug**：`string_fallback` 只試了 `NaiveDateTime` / `NaiveDate`，漏了帶時區的時間戳——MySQL `TIMESTAMP`、PostgreSQL `TIMESTAMPTZ`（sqlx 解碼為 `DateTime<Utc>`）與 `TIME`（`NaiveTime`），使 `created_at` 這類欄位整格顯示 `<unrenderable>`。三個 SQL driver 一併補齊，並統一格式化為 `YYYY-MM-DD HH:MM:SS`。
- **JSON / JSONB 欄位**：開啟 sqlx `json` 特性，MySQL JSON 與 PostgreSQL JSON/JSONB 改以 `serde_json::Value` 呈現（先前同樣 `<unrenderable>`）。
- **二進位欄位（BLOB / BYTEA）**：非合法 UTF-8 時改以 `0x…` 十六進位預覽（上限 64 bytes 並標總長度），取代 `from_utf8_lossy` 一堆替換字元的雜訊（共用 `db::bytes_to_display`）。
- MySQL unsigned 大整數溢位 `i64` 時退回 `u64`。
- **MongoDB `Decimal128`**（金融資料常見）直接顯示十進位字串（如 `9.99`），取代 fallback 的 `{"$numberDecimal":"9.99"}` extended JSON 雜訊。

### 資料表：儲存格右鍵選單 + 內容檢視器 + 鍵盤導覽
- **右鍵選單**（SQL 表）：檢視內容、複製值、複製整列（JSON / TSV）、**複製為 INSERT**、編輯儲存格、設為 NULL、**以此列為範本新增**、刪除此列。
- **儲存格內容檢視器**：檢視 / 編輯長文字、JSON、二進位；可一鍵格式化 JSON、複製，可編輯表直接套用變更或設 NULL。
- **鍵盤導覽**：方向鍵 / Tab 移動選取格、Enter / F2 進入編輯、Ctrl+C 複製、Esc 取消；單擊選取並高亮（藍框）。
- 共用剪貼簿 helper `copyToClipboard`（`navigator.clipboard` + textarea fallback）。
- **多欄排序**：Shift+點擊欄標題附加 / 切換排序欄，徽章顯示排序次序（單擊仍為單欄循環）。
- **重新整理**鈕（重讀目前頁）；**雙擊欄分隔線自動符合內容寬度**（canvas 量測）。
- **每頁列數選擇器**（100 / 200 / 500 / 1000）；底部顯示「顯示 X–Y · 共 N 列」的範圍資訊。

- **依儲存格值篩選**：右鍵選單新增「篩選此值 / 排除此值」（NULL 自動轉 is null / is not null），即時帶入篩選列。
- **欄位標題右鍵選單**：升冪 / 降冪 / 清除排序、自動符合寬度、複製欄名、**複製整欄值（本頁）**、**隱藏此欄 / 顯示所有欄**（隱藏狀態 per-table 持久化，至少保留一欄）。
- 底部顯示**選取儲存格資訊**（欄名＝值，Excel 名稱框手感）。
- **即時尋找**（Ctrl+F 或「🔍 尋找」）：在目前頁就地標示符合片段並顯示符合格數（client-side，與伺服器端篩選互補）。
- **未套用變更保護**：有待套用編輯時，重新整理 / 切換頁面前先確認，避免靜默丟失。
- **整列表單檢視**：點列號開啟，逐欄檢視 / 編輯一列（寬表友善），可上下切換列。

### 查詢編輯器（補強）
- 編輯器內 **Tab 鍵插入兩個空格**（不再跳離）、**Ctrl+/ 切換行註解**，符合 SQL 編寫習慣。
- **查詢內容 per-連線 持久化**：切換連線 / 重開後沿用該連線上次的 SQL（localStorage）。
- **多語句執行**：SQL 以分號切分依序執行（略過字串 / 註解內的分號），最後一個結果集呈現，純寫入語句累計影響列數（sqlx 不允許單次多語句，故前端拆分）；多語句失敗會標示第幾條出錯。
- **收藏查詢**：具名收藏常用 SQL（localStorage），一鍵載回 / 刪除，與「歷史」並列。
- **查詢結果格複製**：點選儲存格高亮、Ctrl+C 複製、右鍵選單（複製值 / 整列 TSV / 整列 JSON / 整欄）。
- **匯出查詢結果到檔案**：原生另存對話框，依副檔名輸出 CSV（RFC4180 跳脫）/ JSON / TSV（後端 `save_text_file`）。

### 結構：複製建表 SQL
- 後端新增 `table_ddl` command + driver 方法：MySQL `SHOW CREATE TABLE`、SQLite 取 `sqlite_master.sql`、PostgreSQL 以 information_schema 欄位 + 主鍵重建（盡力而為）。
- 結構分頁新增「📋 建表 SQL」，於唯讀檢視器顯示完整 CREATE 語句，可一鍵複製。

### 結構：索引檢視 + 刪除（四種資料庫一致）
- 後端新增 `table_indexes` command + driver 方法：MySQL（information_schema.STATISTICS）、PostgreSQL（pg_index）、SQLite（PRAGMA index_list / index_info）、MongoDB（listIndexes）。
- 結構分頁於欄位下方新增「索引」區，顯示名稱 / 欄位 / UNIQUE / PK 標記。
- **新增 / 刪除索引**（`create_index` / `drop_index`，關聯式）：索引區「＋ 新增索引」表單（名稱、欄位多選依點選順序組複合索引、唯一）；索引列尾「−」刪除非主鍵索引（含確認）。MySQL / PostgreSQL / SQLite 各以自身語法組 `CREATE [UNIQUE] INDEX` / `DROP INDEX`，皆以真實資料庫測試驗證（建立後讀回、刪除後確認消失）。

### ER 圖
- **縮放控制**（－ / ＋ / 百分比 / 適配視窗 / 重置）；表卡拖曳位移依縮放校正。
- **佈局持久化**：拖曳後的表卡位置存 localStorage（per 連線 / DB），重開沿用。
- **關聯高亮**：hover 表卡時，相關外鍵連線加亮、其餘淡出。

### 導覽 / 分頁
- **側欄搜尋過濾**：頂部搜尋框即時過濾連線與表名稱；搜尋表名也會讓其所屬連線浮現。
- **分頁管理**：中鍵關閉分頁、右鍵選單（關閉 / 關閉其他 / 全部關閉）、Ctrl+W 關閉作用中表分頁；分頁 tooltip 顯示 DB·表。
- **側欄表右鍵「產生 SQL」**（SQL 連線）：查詢前 100 筆、SELECT COUNT(*)、INSERT 範本、複製建表 SQL、複製表名；查詢類項目會載入查詢編輯器並切到查詢分頁（識別字依資料庫種類正確跳脫）。
- **複製連線**：連線右鍵新增「複製連線…」，以新 id 帶入既有設定開啟對話框，調整後另存為新連線。

### 連線
- **狀態列連線池監控**：已連線時每 4 秒輪詢 `pool_status`，顯示「使用中 / 總數 · 閒置」與類型色標連線點（呼應規劃 3.5）。
- **Ping 既有連線**：點擊狀態列連線池徽章即送出一次輕量往返（`ping_connection` → 各 driver `SELECT 1` / `PING`），回報「連線正常 · 延遲 N ms」，可確認長閒置連線（含 SSH 通道）是否仍有效。Mongo / Redis 未公開連線池統計，徽章顯示「⚡ Ping」而非誤導的「池 0/0」。
- 連線對話框：**測試連線顯示延遲（ms）**、Esc 關閉。

### 查詢編輯器（致敬商用 SQL 工具）
- **執行時間** 與 **回傳 / 影響列數** 狀態列；**查詢歷史**（localStorage，最近在前、去重、上限 50，可載回 / 清除）。
- **只執行反白選取段**（無選取則跑全部）；新增 **Ctrl+Enter** 與既有 F6 皆可執行。
- 結果可一鍵 **複製為 TSV / JSON**；結果表加列號與滿格 tooltip。

### 前端元件稽核修正（第四輪多代理稽核）
針對 ER 圖、對話框、共用 UI helper、Redis 編輯路徑稽核並修正：
- **修正 ER 圖切換 DB 的競態（bug）**：快速切換資料庫時較早的回應若晚到會覆蓋目前的圖；加 cancelled 守衛 + effect 清理。拖曳期間卸載對話框時的監聽洩漏亦修正。
- **修正並發對話框的 Promise 洩漏（bug）**：`uiConfirm`/`uiPrompt` 在前一個尚未回應時被再次呼叫，舊 Promise 會永遠懸而不決；改為先以「取消」結束舊請求；PromptDialog 相同 message+title 重用時不再殘留上次輸入。
- **修正 Redis RENAME 靜默覆蓋目的鍵（data-loss）**：改用 `RENAMENX`，目的鍵已存在則拒絕改名而非摧毀。
- 匯出 / 備份還原 / 清空歷史 加防重入守衛（避免另存對話框開啟期間重複觸發 / 重複還原）。
- 其餘 Redis 觀察（LREM 重複值刪首個、set 改名非原子）為既知設計取捨，已記錄。

### SSH / 機密 / 連線生命週期稽核修正（第三輪多代理稽核）
針對 SSH tunnel、OS keychain 機密儲存、連線生命週期與排程進行稽核並修正：
- **修正 SSH host-key 驗證的 fail-open 漏洞（security）**：`known_hosts` 損毀 / 無法寫入時，原本 `unwrap_or_default()` 會悄悄退回空表 → 對任何主機都走 TOFU「信任任意金鑰」，等同失去中間人防護。改為區分「檔案不存在」與「讀取 / 解析錯誤」，後者一律 **fail-closed 拒絕連線**；指紋無法持久化（含原子寫入 temp+rename）時亦拒絕，並修正過時的安全註解。
- **SSH 撥號 / 認證逾時**：`connect` 與 `authenticate_*` 加 20 秒逾時，黑洞 bastion 不再無限阻塞連線命令。
- **SSH accept 迴圈強健性**：單次 `accept()` 失敗不再終結整條 tunnel（記錄後略過續聽）。
- **修正並發 connect 同 id 的 tunnel 洩漏（robustness）**：被覆蓋的舊連線改在 insert 後收掉其 tunnel 背景任務 + driver。
- **修正排程保留份數跨排程誤刪（correctness）**：備份檔名以排程 id 命名空間化，「同 DB 同目錄」的不同排程不再互相刪除 / 同秒覆蓋。

### 深度安全 / 強健性稽核修正（第二輪多代理稽核）
針對「注入面 / 崩潰強健性 / Redis 驅動 / 匯出備份」四維稽核找出並修正：
- **DDL 注入強化**：`ALTER TABLE ADD COLUMN` 的 `data_type` / `default` 原為原樣字串插值；新增共用 `validate_column_spec` 阻擋 `;`、`--`、`/* */`、換行（保留 ENUM / DECIMAL 括號逗號等合法型別），三個 SQL driver 套用，並加單元測試。
- **CSV 公式注入防護**：匯出 CSV/TSV 時，以 `= + - @ tab CR` 開頭的值前置單引號，避免試算表把資料當公式執行。
- **SQL 匯出反斜線跳脫**：SQL INSERT 匯出（MySQL 方言）同時跳脫 `\`，避免含反斜線的值產生錯誤 / 不安全結果；空分隔符退回格式預設。
- **備份 / 還原強健性**：MongoDB 連線字串的帳密改為 percent-encode（含 `@ : /` 的密碼不再破壞備份）；Redis 備份密碼改走 `REDISCLI_AUTH` 環境變數（不再出現在行程列表）；SQLite 還原前先驗證來源為 SQLite 檔（標頭）並備份現有 DB 為 `.bak`；修正 MySQL 還原原本的空死分支為實際的客戶端偵測。
- **Redis 資料遺失防護**：唯讀 `type` 欄誤觸格內編輯會以 `SET` 把 list/set/zset/hash 覆蓋成 string；改為明確拒絕編輯 `type`。
- **Redis SCAN 去重 + 分頁 saturating**：SCAN 可能回傳重複 key，排序後去重避免重複列 / 灌水總數；分頁位移改用 saturating，與 SQL driver 一致。其餘觀察（二進位鍵、TTL 0 語意、db 數量、query 參數切分）已記錄供後續處理。

### 多代理對抗式審查修正（第一輪自我審查找出並修正）
經多代理對抗式程式碼審查（4 維度 + 逐項獨立驗證）找出並修正：
- **修正 PostgreSQL 非文字欄位篩選失效（bug）**：`build_where` 將值以 text 綁定但無轉型，PG 嚴格型別不隱式轉換，導致 `int = text` 報錯、資料分頁篩選對非文字欄位完全不可用。改為 `欄位::text op $n`，並加 int 欄位篩選的真實資料庫回歸測試。
- **修正中斷連線把使用者踢離查詢分頁（bug）**：`markDisconnected` 未把 `__query__` 哨兵視為有效作用鍵，中斷任一連線都會跳離查詢編輯器。改為保留 `__query__`。
- **修正多語句切分漏處理 PostgreSQL dollar-quoting（$$ … $$ / $tag$）**：函式 / DO 區塊本體的分號不再被誤切；加單元測試（含 `$1` 參數不誤判）。
- 小修：MongoDB `limit:0` 不再被當「不限」（夾為預設 200）、SQLite 運算式索引欄位不再因 NULL 而錯位、即時尋找計數略過隱藏欄、重載清除選取格、隱藏選取欄時清除選取避免鍵盤導覽卡住、變更每頁列數套用未套用變更確認、多語句改為呈現「最後一個結果集」。

### PostgreSQL 嚴格型別 — 寫入路徑與數值篩選修正（擴充測試覆蓋後找出，皆以真實 PG 回歸驗證）
舊測試僅用 **TEXT 主鍵 / 文字欄位**，掩蓋了以下嚴重問題。新增 **整數主鍵 + JSONB 欄位** 的 CRUD 測試後揭露並修正：
- **修正整數 / UUID 等主鍵的列無法更新 / 刪除（嚴重 bug）**：`update_cell` / `delete_row` 的 WHERE 以 `主鍵 = $n`（text 綁定），PG 嚴格型別下 `integer = text` 直接報錯，導致**絕大多數真實表（自增整數主鍵）的列完全無法編輯或刪除**。改為 `主鍵::text = $n`（等值比較正確、且免逐型別轉換）。
- **修正非文字欄位無法新增 / 更新（嚴重 bug）**：`insert_row` 的 `VALUES ($n)` 與 `update_cell` 的 `SET 欄 = $1` 以 text 綁定，插入 / 更新 int / numeric / bool / uuid / jsonb / 時間等欄位時報 `column is of type … but expression is of type text`。改為依 `information_schema.udt_name` 把參數轉成欄位實際型別（`$n::int4` / `::jsonb` / `::timestamptz`…，型別名僅允許識別字字元，仍走參數化綁定、無注入）。
- **修正數值 / 時間欄位的範圍篩選變字典序（bug）**：先前 `>,>=,<,<=` 一律以 `欄位::text` 比較，使 `id >= 3` 在 `{1,2,10,30}` 誤得 `{30}`（字典序 `'10' < '2'`）而非 `{10,30}`。改為排序運算子遇已知數值 / 時間型別時，把參數轉成該型別做原生比較（`欄位 op $n::型別`）；型別不明或文字欄位沿用 `::text`（等值 / LIKE / 文字排序皆正確）。型別查詢僅在篩選含排序運算子時觸發，不影響一般翻頁。
- 跨資料庫一致性已以真實資料庫驗證：**整數主鍵 CRUD** 於 SQLite（INTEGER affinity）、MySQL（寬鬆 coerce）、PostgreSQL（上述轉型修正）三者皆通過。

### 跨資料庫一致性（MySQL / PostgreSQL / MongoDB / SQLite）
- 通用資料格能力（多欄排序、依值篩選、每頁列數、隱藏欄、右鍵複製、內容檢視器、鍵盤導覽）對所有資料庫一致生效（Mongo 的 filter / sort 由 driver 對應到 `$or` / `$gt` / `$regex` 等）。
- **修正 MongoDB `LIKE` 語意（bug）**：原本僅把 `%` 換成 `.*` 且未錨定，導致 `LIKE 'abc'`（應為精確相等）與 `LIKE 'abc%'`（應為開頭符合）都退化成「子字串包含」；且未跳脫 regex 特殊字元，使 `LIKE '%@gmail.com'` 的 `.` 被當任意字元誤配。改為 `like_to_regex`：`%`→`.*`、`_`→`.`、跳脫 regex 特殊字元並以 `^…$` 錨定，加純函式單元測試 + 真實 Mongo 回歸測試。
- **修正 MongoDB `guess_bson` 型別推斷失真（bug）**：寫入 / 篩選時把字串推斷成數字，但 `"01234"`（ZIP / 代碼）會被轉成 `1234`（前導零消失）、超出 i64 範圍的長數字 ID 會被當 f64 而掉精度。改為僅在「數字正規表示與原字串完全一致」時才當整數、浮點僅接受含 `.`/`e`/`E` 的字串，其餘保留原字串。加單元測試。
- **複製為 INSERT** 依資料庫種類正確跳脫識別字（PostgreSQL 雙引號、MySQL/SQLite 反引號）；字串字面值依方言跳脫（**MySQL 額外加倍反斜線**，否則 `\b` 等會被當轉義；PostgreSQL / SQLite 視 `\` 為字面，不加倍）；Mongo 不顯示此項（改用複製 JSON）。加單元測試覆蓋各方言。
- **側欄「產生查詢」** 對 Mongo 集合產生 `{ db, collection, filter }` JSON 範本；對 SQL 表產生 SELECT/COUNT/INSERT。
- **ER 圖** 工具列鈕僅對關聯式資料庫啟用（Mongo / Redis 無外鍵概念，不再誤觸發 Unsupported 錯誤）。
- 鍵盤左右移動會略過隱藏欄。
- **MongoDB 查詢增強**：JSON 查詢支援 `sort` / `projection` / `limit`（未指定 limit 時預設 200，避免誤拉整個集合）。
- **修正多欄排序鍵序被字母重排（bug）**：`serde_json` 預設以 BTreeMap 解析物件、把鍵按字母排序，導致 `sort: {"name":1,"age":-1}` 被重排成依 age 為主——多欄排序優先序錯誤。改開 `serde_json` 的 `preserve_order` 特性（IndexMap 保留鍵序）；連帶讓 JSON 匯出欄序符合來源欄序。加多欄排序真實 Mongo 回歸測試。
- **MongoDB 聚合管線（aggregate）**：查詢 JSON 提供 `"pipeline": [ {…stage…}, … ]` 時改走 `aggregate`，支援 `$match` / `$group` / `$sum` / `$project` 等全部聚合階段（Mongo 旗艦功能）；查詢編輯器 placeholder 同時提示 find 與 aggregate 兩種格式。結果收集設 5000 筆安全上限（呼應 find 路徑，避免未收斂管線把整個集合拉進記憶體；要完整結果請在管線尾自加 `$limit`）。加真實 Mongo 回歸測試（`$match`+`$group`+`$sum`）。
- **MongoDB 索引管理**：補上 `create_index` / `drop_index`（先前僅有列出），與關聯式 driver 對齊；結構分頁的「＋ 新增索引 / − 刪除」對 Mongo 一併啟用（依點選順序組複合索引、可設唯一；預設 `_id_` 索引受保護不可刪）。欄位 / DDL 編輯仍僅限 SQL。加真實 Mongo 回歸測試（建立後讀回、刪除後消失）。
- **MongoDB 批次寫入（CRUD-via-JSON）**：查詢 JSON 除 find / aggregate 外，新增 `insert`（`insert_many`，貼上文件陣列即可匯入 JSON）、`update`（`{filter,set}` → `update_many` `$set`）、`delete`（`delete_many`，回報筆數）。**`update` 與 `delete` 的 filter 皆不可為空**——一致的安全防護，避免一個遺漏 filter 就誤改 / 誤刪整個集合（真要全集合操作請用明確條件如 `{"_id":{"$exists":true}}`）。讓 Mongo 查詢編輯器具備完整 CRUD 能力（致敬商用 Mongo 工具的 shell）。加真實 Mongo 回歸測試（insert 2 / update 2 / delete 2 / 空 filter 刪除被拒）。
- **查詢編輯器顯示 `RETURNING` 結果**（PostgreSQL / SQLite 3.35+）：`INSERT/UPDATE/DELETE … RETURNING …` 原本被當寫入語句、只回影響筆數而吞掉回傳列；改為偵測到 `RETURNING` 時走 `fetch_all` 取回並顯示回傳列。加真實資料庫回歸測試。
- **欄位資料剖析**：資料格欄位標題右鍵「欄位統計」→ 後端 `column_stats`（`COUNT(*)` / `COUNT(欄)` / `COUNT(DISTINCT 欄)` + best-effort `MIN`/`MAX`）→ toast 顯示「總列數 · 非空 · 相異值 · 範圍 [min, max]」。MIN/MAX 重用各 driver 的儲存格渲染（型別正確），不支援的型別（如 JSON）自動略過範圍。關聯式三庫適用；加 SQLite（含 NULL / 重複值 / 範圍）與真實 MySQL 回歸測試。
- **轉儲整庫結構 SQL**：側欄資料庫節點右鍵「匯出結構 SQL…」→ 串接該庫所有表的建表 SQL（重用 `table_ddl`）→ 另存 `.sql`。關聯式資料庫適用（Mongo 集合無建表 SQL 會略過）；資料庫右鍵選單改為依連線種類顯示對應項目（Redis 維持新增鍵 / FLUSHDB，SQL 顯示轉儲結構）。加端到端測試（SQLite：含每表建表語句）。
- **CSV 資料匯入**（匯出的對稱功能）：資料格工具列「⬆ 匯入」開啟對話框 → 選 CSV/TSV 檔 → 逐列寫入目標表。RFC4180 解析器（引號欄位可含分隔符 / 換行 / `""` 轉義，**去除開頭 UTF-8 BOM**——Excel 匯出的 CSV 常帶 BOM，否則第一欄欄名被前置 `﻿` 對不上欄位、整批失敗；11 個純函式單元測試）；後端讀檔避免大檔過 JS bridge（含 100 MB 上限防 OOM；非 UTF-8 檔給明確指引而非難懂錯誤）；逐列走 driver 的 `insert_row`（沿用 PostgreSQL 嚴格型別的參數轉型修正，整數 / 時間欄位也能匯入）；選項：分隔字元（, / Tab / ;）、第一列為欄名（或自填欄名）、空欄位視為 NULL、遇錯即停 / 盡量匯入；回報成功 / 失敗列數與前 20 筆錯誤（含列號）。加端到端測試（SQLite，免 Docker：引號含逗號、空欄→NULL、整數欄匯入）。

### 全域 UI/UX 打磨（`styles.css`）
- 細捲軸融入深色主題、藍調文字選取色、鍵盤焦點環（focus-visible）、互動微過渡。
- UI chrome 預設不可選取（原生 App 手感），資料 / 輸入框 / `.mono` 仍可選取；移除 number input 微調鈕、修正深色底下拉選單可讀性。
- 資料格 / 查詢結果列**斑馬條紋**提升可讀性；重新整理時表格淡化提示載入中；SQL 編輯器可**垂直拖曳調整高度**。
- **快捷鍵說明**（工具列「⌨ 快捷鍵」或 F1）：彙整查詢、表格、分頁/全域三區的所有鍵盤操作，提升新增功能的可發現性。
- **全域錯誤邊界**：渲染錯誤時顯示友善訊息與「嘗試繼續 / 重新載入」，取代整頁白屏。

---

## EXPLAIN · SSH host key TOFU · DDL · ER 圖（本次）

一次補完 roadmap 剩餘四項。後端在 `DatabaseDriver` trait 加 `explain` / `alter_table` / `er_model` 三個預設方法（非關聯式回 Unsupported），三個 SQL driver 實作。

- **查詢效能分析（EXPLAIN）**：`explain_query` command；MySQL/PG 跑 `EXPLAIN <sql>`、SQLite 跑 `EXPLAIN QUERY PLAN <sql>`，結果用既有結果表呈現。查詢面板新增「🔬 分析」鈕。
- **SSH host key 驗證（TOFU）**：`ssh.rs` 的 handler 改為——計算 server key 指紋，與 `<config_dir>/dev.dbkit.app/ssh_known_hosts.json` 比對；首次連線記住（trust on first use），之後不符則拒絕（防 MITM）。先前是無條件接受。
- **結構編輯（DDL）**：`alter_table` command + `AlterOp`（add_column / drop_column / rename_column），各 SQL driver 以自身識別字跳脫組 `ALTER TABLE`。結構分頁新增「＋ 新增欄位」表單與每欄改名(✎)/刪除(−)。
- **ER 圖**：`er_model` command 回傳表 + 欄位（標 PK/FK）+ 外鍵關係（MySQL/PG 走 information_schema、SQLite 走 `PRAGMA foreign_key_list`）。工具列「🗺 ER 圖」開啟可拖曳表卡、SVG 連線的圖；可切換資料庫/schema。

---

## 資料匯出 + 多欄 OR 篩選（本次）

### 資料匯出（多格式，`export.rs`）
- 新增 `export_table` command：尊重目前的篩選 / 排序 / AND·OR，將表格資料匯出成 **CSV / TSV / JSON / SQL INSERT / Markdown**。
- 選項：含/不含欄位標題、自訂分隔字元、NULL 呈現字串、UTF-8 BOM（方便 Excel 開 CSV）、SQL 目標表名、**匯出全部符合列 vs 只匯目前頁**。
- 逐頁（每批 2000 列）向 driver 取資料，安全上限 100 萬列；CSV 欄位/SQL 值/Markdown 儲存格皆做跳脫。
- 前端 `ExportDialog.tsx`：資料分頁「⬇ 匯出」鈕開啟，格式 + 選項 + 原生「另存」對話框；完成以 toast 回報列數/大小/路徑。

### 多欄篩選 AND / OR
- `DataQuery` 加 `match_any`；四個 driver 的 `build_where`（MySQL / PostgreSQL / SQLite）與 Mongo `build_filter` 依此以 `AND`/`OR`（Mongo `$or`）串接。
- `FilterBar` 在多條件時顯示「全部 (AND) / 任一 (OR)」切換。

---

## 持久化 · SSH Tunnel · 排程備份 · UX 套組（本次）

依相依性順序一次補完四大功能。

### 操作體驗優化（UX）
- **原生檔案選擇器**（接 `tauri-plugin-dialog`）：備份輸出/還原來源路徑、排程備份目錄、SQLite 檔案、SSH 私鑰路徑都加「瀏覽…」，免手打路徑（`capabilities/default.json` 加 `dialog:default`）。
- **編輯現有連線**：連線設定持久化後可重新編輯——連線對話框支援帶入既有設定（保留 id、標題改「編輯連線」），側欄 hover 出現 ✎/× 與右鍵選單。`save_connection` 改為密碼留空＝不變更（編輯時不必重打密碼，也不會誤刪 keychain）。
- **Toast 通知 + 樣式化確認框**（`ui.tsx`）：取代瀏覽器 `alert()`/`confirm()`；右下角滑出通知，刪除/還原等破壞性操作走統一的紅色確認框。
- **連線樹體驗**：右鍵選單（連線/中斷、重新整理資料庫、編輯、刪除）、連線中顯示 loading 轉圈、中斷時只收合該連線的展開節點。

### 驗證 / 修正（以 Docker 真實資料庫整合測試，7/7 通過）
- **修正 MySQL `list_databases` 回空清單的 bug**：原本用 `SHOW DATABASES` + `try_get::<String>().ok()`，但 sqlx-mysql 對該欄位常回 binary 型別導致解碼失敗、被 `.ok()` 默默丟棄，**整個資料庫清單變空（連線樹展不開）**。改用 `information_schema.SCHEMATA` 並加 bytes 解碼後備（`str_col`），`list_tables` / `table_columns` / `primary_key` 一併套用。
- **russh 改用 `ring` crypto backend**（`default-features=false, features=["ring","flate2","rsa"]`），避免預設的 aws-lc-sys 在 Windows 需要 NASM 才能編譯（減少建置前置需求）。
- 補上 `src-tauri/icons/icon.ico`（tauri-build 在 Windows 產生資源檔必需；原本只有 icon.png 會導致建置失敗）。
- 整合測試 `src-tauri/src/it_tests.rs`（`cargo test --lib it_tests -- --include-ignored`）：覆蓋五大資料庫的連線 / `ping` / CRUD / 多欄 AND 篩選、Redis 五型結構編輯 + 改名（RENAMENX 不覆蓋）/ 刪除 / TTL、SQLite 備份還原（含還原非法檔被拒、原庫不被覆蓋）、排程 next_run、連線持久化序列化（確認 secret 不落地）。並針對寫入路徑強化：**整數主鍵 CRUD**（SQLite / MySQL / PostgreSQL 三者）、**DDL 欄位編輯**（alter_table 新增 / 改名 / 刪除欄位，三者；含 SQLite 受限的 ALTER）、**ER 圖外鍵探索**（er_model：PG / MySQL 建父子表 + FK → 探索出關係、FK 欄標記）、**RETURNING 回傳列**（PG / SQLite）、**PostgreSQL 複合主鍵更新 / 刪除 + 複合主鍵偵測**、**整數欄位更新為 NULL**、**數值欄位範圍篩選原生比較**（PG / MySQL）、**OR 篩選模式**（match_any，PG / MySQL / Mongo `$or`）、**寫入值注入安全**（SQL 中繼字元字面儲存）、**EXPLAIN 查詢計畫**（MySQL / PostgreSQL / SQLite）、Mongo query JSON 介面（filter / sort / projection / limit）、Mongo `LIKE` 錨定 / `guess_bson` 型別推斷 / `Decimal128` 顯示。
- 測試（無需 Docker，`cargo test --lib` 直接跑，41 例）：`filter_op_sql` / `op_needs_value`（篩選運算子→SQL 對應，所有 driver 共用的單一真相來源）、`export()` 匯出管線端到端（分頁→render→寫檔）、`export::schema_dump`（整庫建表 SQL）、`backup::pct_encode`（Mongo URI userinfo percent-encoding，特殊字元密碼不破壞 URI）、`bytes_to_display`、`validate_column_spec`（注入阻擋）、`collect_relations`（FK 組裝）、`export::csv_field`（CSV 公式注入防護）、`export::sql_quote`（反斜線 / 單引號跳脫）、`export::render`（CSV/TSV/JSON/SQL/Markdown 五格式端到端輸出）、`import::parse_csv`（RFC4180 解析 10 例：引號含分隔符 / 換行、`""` 轉義、CRLF、自訂分隔符、空欄）、`import_csv` 端到端（SQLite：匯入 / 空欄→NULL / 整數欄 / 欄數不符回報 / stop_on_error）、`scheduler_next_run`、`scheduler::backups_to_prune`（備份保留清理——資料風險邏輯）、`persisted_connection_drops_secrets`、Mongo `like_to_regex` / `guess_bson` / `bson_to_string(Decimal128)`、PostgreSQL `pg_cast_suffix`（型別名注入防護）/ `pg_native_cast` / `bind_placeholder` / `is_ordering_op`。前端另有 `vitest` 26 例覆蓋 SQL 切分（含 PG dollar-quoting、MySQL 雙反引號識別字）/ 匯出格式 / 識別字與字面值跳脫（含 MySQL 反斜線方言）/ localStorage 持久化守衛（收藏查詢與歷史的損壞資料過濾）等純邏輯。

### 連線設定持久化 + OS keychain（`store.rs`）
- 連線設定寫入 `<app_config_dir>/connections.json`（原子寫入 temp + rename），**密碼 / SSH secret 一律存 OS keychain（`keyring`）**，磁碟不含任何密碼、也不回傳前端。
- 啟動自動載入連線清單（不自動連線）；`connect` / `test` / `backup` 於後端從 keychain hydrate 密碼（剛輸入的新密碼非空則跳過，向後相容）。
- 新增 command：`list_saved_connections` / `save_connection` / `remove_saved_connection`；側欄連線列新增刪除鈕（一併清除 keychain）。
- keychain 依平台選原生後端（Windows Credential Manager / macOS Keychain / Linux Secret Service），讀取失敗一律優雅降級為空密碼。

### SSH Tunnel（`ssh.rs`，`russh` 純 Rust）
- 連線前若啟用 SSH，開 `direct-tcpip` 本地轉發（`127.0.0.1:<OS 分配埠>`），driver 連本地埠；支援密碼 / 私鑰（passphrase）認證。
- tunnel 與 driver 生命週期綁定（`LiveConn`）：disconnect / close_all / test 一併收掉；driver 建立失敗時手動關閉 tunnel 避免任務洩漏。
- `ConnectionConfig` 新增 8 個 `#[serde(default)]` SSH 欄位（向後相容）；連線對話框新增可摺疊「SSH Tunnel」區塊（SQLite 隱藏）。
- 安全備註：此版本不驗 host key（dev 工具；TOFU 為後續）。

### 排程備份 + 備份歷史（`scheduler.rs`）
- 結構化週期（每 N 分 / 每 N 時 / 每天定時，`chrono::Local`），背景 tokio 迴圈每 30s 檢查到期排程；**僅在 app 開啟時執行**，關閉期間到期者不補跑。
- 排程持久化 `schedules.json`、歷史 `history.json`（上限 500 筆、newest-first）；fire 時以 `store::load_connection` 從 keychain 補密碼後呼叫既有 `backup::backup`，成敗都寫歷史。
- 保留份數（選填）：只刪該排程自己產出的檔。新增 command：`list/save/remove/toggle_schedule`、`run_schedule_now`、`list_backup_history`、`restore_from_history`、`clear_history`。
- `BackupDialog` 擴為三分頁（手動 / 排程 / 歷史）；歷史可一鍵還原（Redis 列停用，沿用「暫未支援」）。

### UX 套組
- **Redis 結構編輯**：新增 `KeyEdit`（serde `tag="action"`）+ trait 預設方法 `key_edit`（非 Redis 回 `Unsupported`）+ `key_edit` command。Redis driver 實作 List（LSET/LPUSH/RPUSH/LREM）/ Set（SADD/SREM）/ ZSet（ZADD/ZREM）/ Hash（HSET/HDEL）；鍵詳情彈窗各型別可就地編輯 / 新增 / 刪除元素，String 仍走 `update_cell`。
- **多欄複合篩選**：`FilterBar` 改多列（＋新增條件 / 移除），送出完整 `Filter[]`（後端早已 AND 串接）。AND-only；Mongo 同欄多條件後者勝；Redis 僅 `key` 欄有效。
- **欄寬拖曳**：資料表 `table-layout: fixed` + 表頭右緣可拖曳調整，per-table 寬度存於 `localStorage`；長值裁切（ellipsis）並可 hover 看全文。

---

## 備份 / 還原（本次）

### 新增
- **備份模組**（`backup.rs`）：手動備份與還原，策略為「官方 CLI 為主 + SQLite 檔案複製」。
  - MySQL → mysqldump / mysql；PostgreSQL → pg_dump / psql；MongoDB → mongodump / mongorestore（--archive 單檔）；Redis → redis-cli --rdb；SQLite → 直接複製檔案。
  - `backup_detect_cli`：偵測對應 CLI 是否在 PATH，UI 即時顯示狀態；找不到時給明確安裝提示。
  - 密碼以環境變數傳遞（MYSQL_PWD / PGPASSWORD），不出現在行程參數列表。
- **備份對話框**（`BackupDialog.tsx`）：工具列「備份」按鈕開啟；備份/還原模式切換、資料庫名稱、檔案路徑輸入、CLI 偵測狀態與結果顯示。

### 已知限制
- 輸出/輸入路徑目前為手動輸入（尚未接系統檔案選取對話框）。
- Redis 自動還原暫未支援（提示以 redis-cli 手動匯入 RDB）。
- 內建邏輯匯出（無 CLI 時的後備）除 SQLite 外尚未補完。

---

## Redis 支援（本次）— 五大資料庫到齊

### 新增
- **Redis driver**（`db/redis.rs`）：鍵值型，沿用「key 列表化」的表格手感。
  - `list_databases` → DB 0–15；`list_tables` → 虛擬節點 keys。
  - `table_data` → 以 **SCAN**（游標式，嚴禁 KEYS \*）列舉 key，呈現 key / type / ttl 三欄；key 作為主鍵；篩選的 key like/= 自動轉成 SCAN MATCH pattern。
  - **key_detail**（trait 新增的鍵值型專屬方法，非 Redis 預設回 None）：依型別展開五種結構 — String / List / Set / ZSet（含 score）/ Hash（field-value）。
  - `update_cell`：改 string 值或 TTL（EXPIRE/PERSIST）；`insert_row`：SET 新 key；`delete_row`：DEL。
  - `query`：接受原始 Redis 命令列（可加 `<db>:` 前綴選庫）。
- 前端：Redis 連線雙擊 key 開「鍵詳情」彈窗，依型別以對應表格/清單呈現；TTL 可直接在資料表編輯。
- 連線對話框移除「僅部分可連線」提示 — **五種資料庫全部可實際連線**。

### 架構
- `DatabaseDriver` trait 新增 `key_detail` 預設方法（回 None），讓鍵值型專屬能力不污染其他 driver。
- `Active` enum 與 connect/test 現已涵蓋全部 5 種，移除 unsupported catch-all。

---

## MongoDB 支援（本次）

### 新增
- **MongoDB driver**（`db/mongo.rs`）：文件型資料庫，沿用統一 `DatabaseDriver` trait 與同一套表格操作。
  - `list_databases` → Mongo 資料庫；`list_tables` → 集合（kind=collection）。
  - `table_data` → 取一批文件，**聯集頂層欄位攤平成表格**（`_id` 固定第一欄），巢狀物件/陣列以 JSON 字串呈現。
  - `table_columns` → 抽樣 50 份文件推斷頂層欄位與 BSON 型別（「結構」分頁）。
  - 篩選 → Mongo find filter（比較運算子；like → 不分大小寫正規式）；排序 → sort document。
  - `update_cell` / `insert_row` / `delete_row` → 以 `_id` 定位的文件操作；ObjectId 字串自動轉型。
  - `query` → 接受 JSON `{db, collection, filter}` 回傳符合文件。
- mongodb crate 的 Client 內建連線池（maxPoolSize），無需自管池。
- 連線對話框開放 MongoDB；前端表格 / 編輯 / 篩選 / 排序元件直接沿用（`_id` 作為主鍵）。

### 可實際連線
- MySQL、PostgreSQL、SQLite、MongoDB（Redis 為後續階段）。

---

## 完整 CRUD + 篩選排序（本次）

### 新增
- **新增列 / 刪除列**：完成關聯式表的完整 CRUD。
  - 後端 `insert_row`（欄位+值，未列出欄交由 DB 預設）、`delete_row`（以主鍵定位，含 NULL 防呆）。
  - 前端：動作列 **＋ 新增列**（對話框可逐欄填值或標 NULL）、每列尾端 **−** 刪除鈕（含二次確認）。
- **排序**：點欄位標題循環切換 無 → ▲ 升冪 → ▼ 降冪；可一鍵清除。
- **篩選**：單欄條件列，運算子白名單（=, ≠, >, ≥, <, ≤, like, is null, not null），值以參數綁定。
- `table_data` 改用 `DataQuery`（page / page_size / filters / sorts），三個 SQL driver 各自組 WHERE/ORDER（識別字轉義、值綁定，MySQL/SQLite 用 `?`、PG 用 `$N`）。

### 安全
- 篩選運算子限定白名單；排序與篩選的欄位皆經識別字轉義；所有值一律參數綁定，不字串拼接。

---

## P1/P2 + 寫操作 + PostgreSQL（本次）

### 新增
- **PostgreSQL 支援**：新增 `db/postgres.rs`，完整實作 driver trait（schema 對應資料庫層級、`$1` 佔位符、雙引號識別字、pg_index 取主鍵）。
- **儲存格直接編輯**：資料表格可雙擊編輯，待套用變更以琥珀底標示，底部 **✓ 套用 / ✗ 捨棄**。
  - 後端 `update_cell`：以主鍵定位列，無主鍵或主鍵含 NULL 則拒絕；識別字轉義、值參數綁定防注入。
  - 前端可一鍵設為 NULL、Enter 套用、Esc 取消。
- `table_data` 新增回傳 `primary_key`，前端據此判斷可否編輯。
- `docs/` 資料夾：彙整所有規劃文件（planning / architecture / connection-lifecycle / navicat-ux / roadmap）與原始規劃 docx。

### 可實際連線
- MySQL、PostgreSQL、SQLite（MongoDB / Redis 為後續階段）。

---

## P1/P2 + SQLite

### 新增
- 連線樹展開到表，雙擊開表 → 表格檢視。
- **資料 / 結構** 分頁切換；資料分頁含底部導覽列與分頁。
- **SQLite 支援**（檔案型，連線對話框自動切換為檔案路徑欄位）。
- 主區改為多分頁（可開多張表 + 查詢分頁）。
- Windows 打包：`build-installer.ps1`（自動檢查/安裝 Rust 與 Node）+ tauri.conf.json 設定 msi/nsis。

### 修正
- 補上 `db/mod.rs` 遺漏的 `mod mysql;` 宣告。

---

## P0

### 新增
- Tauri 2 + React 18 + TypeScript 專案骨架。
- 大圖示工具列、連線樹（雙擊建連線、類型色標）、查詢編輯器（F6 執行）。
- 統一 `DatabaseDriver` trait + `ConnectionManager`。
- **MySQL driver**：連線池（idle_timeout / max_lifetime / test_before_acquire）。
- **連線釋放**：視窗關閉與程序退出時 drain 全部連線池。
