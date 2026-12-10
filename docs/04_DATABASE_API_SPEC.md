# 04 — DATABASE & API SPEC

**Dự án:** Life Choice Game — Game Mô Phỏng Cuộc Đời & Ngã Rẽ  
**Phiên bản tài liệu:** 2.0 — nâng DB/API cho Nhân–Duyên–Chiêm nghiệm (2026-12-10) — hợp đồng dữ liệu và HTTP API cho MVP  
**Trạng thái:** Bản đặc tả đề xuất để rà soát và phê duyệt trước khi triển khai  
**Stack tham chiếu:** PostgreSQL + Prisma ORM; Node.js + Express + TypeScript; React + Vite  
**Tài liệu phải đối chiếu:** `01_PROJECT_OVERVIEW.md`, `02_SYSTEM_ARCHITECTURE.md`, `03_GAME_ENGINE_SPEC.md`, `06_STORY_DATA_SPEC.md`

> **Phạm vi:** Tài liệu này quy định cách lưu dữ liệu, tính toàn vẹn giao dịch, phân quyền, phiên đăng nhập, định dạng HTTP request/response và lỗi. Logic nhân quả thuộc `03`; cấu trúc JSON kịch bản thuộc `06`. Các phương án chưa được chủ dự án duyệt đều gắn nhãn **[CẦN CHỐT]**; Copilot không được âm thầm coi chúng là quyết định cuối cùng.

---

## Hợp đồng dữ liệu v2 — thay thế các trường v1 tương ứng

**Bắt buộc trong phiên bản triển khai mới:** `GameSave` có `storyAgeMonths` (integer >=0; nguồn tuổi), `karma`, `burden` (integer 0–1000), `morality`, `wisdom`, `willpower` (integer 0–100), `personalOriginProfileId`, `familyProfileId`, `originConfigVersion`, `originSnapshot` (JSONB), `familyContext` (JSONB). **Không** tạo cột `composure` trong schema v2. `money` là điểm tài chính int32 có dấu.

- `journal_entries` bổ sung `story_age_months` và khóa ghi một lượt; dữ liệu reflection gắn với journal và save.
- Bảng `reflection_entries`: `id uuid PK`, `save_id FK`, `journal_entry_id FK UNIQUE`, `unlock_at_story_month int NOT NULL`, `trends jsonb NOT NULL`, `commentary text NOT NULL`, `viewed_at timestamptz NULL`, `created_at timestamptz NOT NULL`. Index `(save_id, unlock_at_story_month)`; quyền truy cập theo chủ `save`.
- `GET /api/game/state`: bốn chỉ số công khai, `save.age = floor(storyAgeMonths/12)` và có thể thêm `storyAgeMonths` để hiển thị tuổi; `lifeIntroduction` là chuỗi đã biên tập cho save vừa khởi tạo, **không** trả ID preset, family tags hay snapshot.
- Public journal bổ sung `reflectionStatus: "none"|"locked"|"available"|"viewed"` và `reflectionId` không mang thông tin về điểm số; `locked` không trả `trends/commentary`. Status xét theo `save.storyAgeMonths` và quyền chủ save.
- Endpoint mới đề xuất: `GET /api/journal/reflections/:journalEntryId` trả `200 {status:"available"|"viewed", trends:[{dimension,direction,label}],commentary}` khi đủ tháng tuổi; trả `403/404` khi không có quyền hoặc không tồn tại, `423` (hoặc `409` nếu thống nhất hợp đồng lỗi) khi chưa mở. Đọc lại an toàn; ghi `viewedAt` theo transaction/điều kiện nếu đánh dấu đã xem.
- `ending` khi `status="ended"` bổ sung `causalitySummary: { karma, burden, morality, wisdom, willpower }` và `highlights: [{journalEntryId, ageMonths, title, summary}]`. Chỉ cho chủ tài khoản và **chỉ trong ended**. Không có chỉ số ẩn ở `ready/waiting` hoặc trong response lỗi. Các trường DTO cũ trong mục 15 và mẫu 1.0 là baseline v1 phải thêm field/allowlist theo đoạn v2 này trước khi code.
- `POST /api/game/choose`: trong **một transaction** cập nhật stats (clamp), storyAgeMonths, journal, reflection snapshot, cooldown, next event, idempotency. `POST restart`: chọn 1 trong 3 Nhân và 1 trong 3 Duyên, lưu cả ID/version/snapshot atomically; retry không làm sinh save hoặc chọn hồ sơ lần thứ hai.

**Về migration:** Prisma model mục 10 đã được cập nhật **theo cấu trúc v2 dự kiến** nhưng chưa phải migration chạy thật, chưa có CHECK constraints đầy đủ. Phải tạo migration từ model, kiểm tra phiên bản Prisma và test DB/constraint. Một số đoạn mã giả ở các mục khác còn mô tả luồng v1, không được dùng làm contract v2.  Nếu có save v1 thật, backup + chiến lược bảo tồn/migrate có duyệt; **không** tự ánh xạ `composure` thành `willpower` hoặc xóa dữ liệu cũ.

**Chưa chốt:** giá trị điểm của sáu hồ sơ, tuổi bắt đầu/điểm sống nền, phân phối hồ sơ, trạng thái reflection sau early ending và tiêu chí xếp highlights. Các giá trị này không được tự đoán trong DB seed, API và tests.

---

## 1. Mục tiêu và nguyên tắc bắt buộc

1. **Server authoritative:** Trình duyệt không bao giờ được tự sửa trạng thái, chỉ số, event, cooldown hoặc kết cục.
2. **Không rò rỉ thông tin ẩn:** API không trả số thô `karma`, `burden`, `morality`, `wisdom`, `willpower` trong khi cuộc đời đang diễn ra (ngoại lệ ending được xác thực), cũng không trả `effects`, `conditions`, `hiddenCondition`, danh sách nhánh chưa mở hay bản JSON kịch bản gốc.
3. **Giao dịch nguyên tử:** Một lượt chọn làm thay đổi save, thêm journal và ghi idempotency record trong **cùng transaction**; xảy ra lỗi thì rollback toàn bộ.
4. **Chống xử lý trùng:** Hai yêu cầu cùng lúc hoặc retry không được áp dụng hiệu ứng hai lần.
5. **Một cuộc đời hiện hành:** Mỗi user có tối đa một `game_save.is_current = true`, kể cả khi đã kết thúc nhưng chưa restart.
6. **Không đổi truyện giữa chừng:** Save tham chiếu một `story_version` cụ thể, chỉ đọc đúng gói truyện bất biến của phiên bản đó.
7. **Thời gian do server quyết định:** Lưu UTC; GET trả `serverTime` và trạng thái suy ra tại thời điểm xử lý, không tin `Date.now()` từ client.
8. **Tách model nội bộ và DTO công khai:** Không dùng `res.json(prismaRecord)` hay rải `...save` vào response.
9. **Dữ liệu cá nhân:** Số điện thoại chuẩn hóa; PIN không lưu rõ; session có thể thu hồi; API game chỉ truy xuất save thuộc tài khoản đã xác thực.
10. **Lỗi an toàn:** Báo mã lỗi có tính ổn định, không gửi stack trace, hash, token, SQL, điều kiện ẩn hoặc giá trị chỉ số ẩn.

## 2. Phạm vi và các quyết định kiến trúc hiện hành

| Nhóm | Hợp đồng MVP đề xuất |
|---|---|
| Database | PostgreSQL, Prisma ORM + SQL migration bổ sung cho ràng buộc đặc thù |
| Mã nguồn API | Express + TypeScript, validate DTO bằng Zod |
| Số điện thoại | E.164; đầu vào Việt Nam được chuẩn hóa bằng thư viện có dữ liệu quốc gia |
| PIN | Chuỗi 4–6 chữ số, hash bằng Argon2id, rate-limit mạnh |
| Phiên | Random opaque token trong HttpOnly cookie; DB chỉ lưu hash token |
| CSRF | Same-origin + kiểm tra Origin + `X-CSRF-Token` cho các POST sau đăng nhập |
| Game state | Một save hiện hành, các save cũ vẫn lưu lịch sử sau restart |
| Nhật ký | Bảng append-only `journal_entries`, DTO trả `journal: []` |
| Chống retry | Header `Idempotency-Key` cho `choose` và `restart` |
| Truyện | Tra `storyVersion` theo manifest/registry; không lưu raw story trong DB |
| Money | **ĐÃ CHỐT** Số nguyên biểu thị *điểm tài chính* (không phải tiền thật) |

**Ranh giới MVP:** Không có OTP SMS, thanh toán, chat, bảng xếp hạng, API quản trị nội dung hay API công khai để liệt kê toàn bộ story. **Cảnh báo phát hành:** Đăng ký theo số điện thoại mà không xác minh OTP **không chứng minh được quyền sở hữu số**; người khác có thể đăng ký trước. Mô hình này chỉ thích hợp cho thử nghiệm/nội bộ có hạn chế rủi ro. Trước khi phát hành công khai phải bổ sung xác minh và khôi phục tài khoản.

## 3. Quy ước chung về dữ liệu

| Thành phần | Quy ước |
|---|---|
| PK/FK nội bộ | UUID trong PostgreSQL; chuyển thành string UUID trong JSON |
| Story event ID | String ổn định, ví dụ `evt_18_wallet`; **không** biến thành UUID |
| Choice ID | String trong phạm vi event, ví dụ `opt_a` |
| Ngày giờ | PostgreSQL `timestamptz(3)`, lưu UTC, API ISO 8601 với `Z` |
| Tuổi | **Nguồn chuẩn `storyAgeMonths` integer >=0**; tuổi hiển thị = `floor(storyAgeMonths/12)`; không tự tăng theo cooldown |
| `health`, `mind`, `social` | Integer 0–100 sau clamp |
| Chỉ số ẩn | Integer trong server/DB theo cấu hình MVP đề xuất; không trả ra API |
| `tags` | Mảng string không trùng trong JSONB, remove trước rồi add |
| `nextAvailableAt` | UTC timestamp khi đang chơi; `null` khi đã kết thúc |
| `currentEventId` | Pending event đã khóa khi đang chơi; `null` khi đã kết thúc |
| `serverTime`, `remainingMs` | Tính trên server mỗi request; `remainingMs` là integer không âm |
| JSON API | UTF-8, `camelCase`, chỉ trường nằm trong allowlist |
| Giá trị tiền | **ĐÃ CHỐT:** `money` là số nguyên điểm tài chính có thể âm |

### 3.1. Cần đồng bộ với Story Data Spec

`06_STORY_DATA_SPEC.md` phiên bản hiện tại cho phép hiệu ứng dạng `number`, kể cả số thập phân. **Đã chốt:** Schema 2.0 yêu cầu tất cả delta chỉ số là số nguyên; riêng `cooldownHours` có thể là số thập phân không âm và hữu hạn. Kiểm tra validator theo tài liệu 06.

**[ĐÃ CHỐT — DB-D01]** Đơn vị tài chính và cách lưu. Phương án đề xuất cho MVP: integer “điểm tài chính”, hiển thị `money: number`, không sử dụng tiền thật; nếu cần số lẻ hoặc VNĐ, thay bằng quy tắc *minor units* hoặc `numeric/Decimal` và cập nhật API/engine/story đồng bộ.

## 4. Mô hình quan hệ dữ liệu

```mermaid
 erDiagram
   USERS ||--o{ AUTH_SESSIONS : owns
   USERS ||--o{ GAME_SAVES : lives
   USERS ||--o{ IDEMPOTENCY_RECORDS : submits
   GAME_SAVES ||--o{ JOURNAL_ENTRIES : contains
   GAME_SAVES ||--o{ IDEMPOTENCY_RECORDS : references

   USERS {
     uuid id PK
     varchar phone_e164 UK
     text pin_hash
     timestamptz created_at
   }
   AUTH_SESSIONS {
     uuid id PK
     uuid user_id FK
     char token_hash UK
     timestamptz expires_at
     timestamptz revoked_at
   }
   GAME_SAVES {
     uuid id PK
     uuid user_id FK
     bool is_current
     int age
     varchar current_event_id
     int health
     int money
     int mind
     int social
     int karma
     int burden
     int morality
     int wisdom
     int willpower
     int story_age_months
     jsonb tags
     varchar story_version
     timestamptz next_available_at
     bool is_ended
     varchar ending_id
     varchar ending_title
     varchar ending_type
     text ending_summary
     int version
   }
   JOURNAL_ENTRIES {
     uuid id PK
     uuid save_id FK
     int sequence
     varchar event_id
     varchar choice_id
     text journal_note
     text consequence_text
   }
   IDEMPOTENCY_RECORDS {
     uuid id PK
     uuid user_id FK
     uuid save_id FK
     varchar operation
     varchar request_key
     char request_fingerprint
     jsonb response_body
     timestamptz expires_at
   }
```

**Lưu ý:** Sơ đồ trên tóm tắt các cột chính, không thay thế bảng thuộc tính và Prisma models bên dưới. Những bảng này **không** chứa `storyEvents.json`; story được nạp từ gói nội dung riêng phía server.

## 5. Bảng `users`

| Cột | SQL type | Bắt buộc | Ràng buộc và ý nghĩa |
|---|---|---|---|
| `id` | `uuid` | Có | PK |
| `phone_e164` | `varchar(16)` | Có | UNIQUE, đã chuẩn hóa, ví dụ `+84901234567` |
| `pin_hash` | `text` | Có | Chuỗi hash Argon2id, tuyệt đối không phải PIN rõ |
| `created_at` | `timestamptz(3)` | Có | Thời điểm tạo tài khoản |
| `updated_at` | `timestamptz(3)` | Có | Thời điểm chỉnh sửa metadata/hash |

- Chuẩn hóa điện thoại bằng thư viện như `libphonenumber-js`; với đầu vào nội địa dùng khu vực mặc định `VN`, chấp nhận E.164 cho số quốc tế hợp lệ.
- `phone_e164` là định danh duy nhất của tài khoản; unique index phải quyết định tính trùng, không chỉ check ở app.
- PIN được nhận là **string**, vì `"0000"` là PIN hợp lệ về mặt định dạng và không được mất số 0 đầu.
- Không ghi PIN, hash PIN, số điện thoại đầy đủ vào log thông thường.
- Không tự tạo cơ chế quên PIN bằng cách trả PIN cũ. Khôi phục PIN phải có xác minh riêng khi được thiết kế.

## 6. Bảng `auth_sessions`

| Cột | SQL type | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | `uuid` | Có | PK, dùng nội bộ để ràng buộc CSRF token |
| `user_id` | `uuid` | Có | FK đến `users.id` |
| `token_hash` | `varchar(64)` | Có | UNIQUE, SHA-256 hex của token ngẫu nhiên |
| `expires_at` | `timestamptz(3)` | Có | Hạn cứng của phiên |
| `revoked_at` | `timestamptz(3)` | Không | Đánh dấu thu hồi; không xóa để truy vết ngắn hạn |
| `created_at` | `timestamptz(3)` | Có | Thời điểm phát hành |

**Luồng tạo phiên đề xuất:** Dùng CSPRNG sinh 32 byte ngẫu nhiên, mã hóa base64url để làm raw token; set cookie cho trình duyệt; DB chỉ lưu `SHA-256(rawToken)`. Mỗi request lookup hash, từ chối khi quá hạn hoặc `revoked_at` khác `null`.

- Production cookie: `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, không đặt `Domain`, nên dùng tên `__Host-life_session` nếu đáp ứng điều kiện HTTPS.
- Localhost HTTP: có thể dùng tên `life_session`, không đặt `Secure` chỉ trong môi trường development.
- **[CẦN CHỐT — DB-D02]** TTL mặc định đề xuất **7 ngày**, phiên không tự gia hạn trong MVP; cookie `Max-Age` khớp với `expires_at`.
- CSRF token không phải raw session token; đề xuất tạo HMAC-SHA256(`session.id` + `user.id`) bằng `CSRF_SECRET` của server, trả cho client qua login và `/auth/me`, kiểm tra bằng so sánh constant-time ở các POST có session.
- CSRF secret thay đổi có thể khiến token CSRF hiện tại không hợp lệ; triển khai rotation/triển khai secrets phải có quy trình riêng.
- Thiết kế cookie same-origin là mặc định Web MVP. Khi bọc Capacitor/WebView cần thiết kế lại luồng session phù hợp, không tự đặt session token vào `localStorage`.

## 7. Bảng `game_saves`

Mỗi bản ghi là **một cuộc đời**. `is_current = true` nghĩa là cuộc đời hiện hành của tài khoản; một cuộc đời đã kết thúc vẫn có thể là current cho đến khi người chơi bấm restart.

| Cột | SQL type | Bắt buộc | Quy tắc |
|---|---|---|---|
| `id` | `uuid` | Có | PK |
| `user_id` | `uuid` | Có | FK đến user |
| `is_current` | `boolean` | Có | Mặc định `true`; mỗi user tối đa một current |
| `story_age_months` | `integer` | Có | `>= 0`, tháng tuổi truyện; `age` hiển thị được suy ra |
| `current_event_id` | `varchar(100)` | Có khi chưa ended | Pending event; `null` khi ended |
| `health` | `integer` | Có | 0–100 |
| `money` | `integer` | Có | Có thể âm; **ĐÃ CHỐT** điểm tài chính có thể âm |
| `mind` | `integer` | Có | 0–100 |
| `social` | `integer` | Có | 0–100 |
| `karma` | `integer` | Có | **Ẩn: 0–1000** |
| `burden` | `integer` | Có | **Ẩn: 0–1000** |
| `morality` | `integer` | Có | **Ẩn, 0–100** |
| `wisdom` | `integer` | Có | **Ẩn, 0–100** |
| `willpower` | `integer` | Có | **Ẩn, 0–100** |
| `personal_origin_profile_id` | `varchar(100)` | Có | ID một trong 3 hồ sơ Nhân |
| `family_profile_id` | `varchar(100)` | Có | ID một trong 3 hồ sơ Duyên |
| `origin_config_version` | `varchar(64)` | Có | Version preset đã chọn |
| `origin_snapshot` | `jsonb` | Có | Dữ liệu snapshot Nhân, nội bộ |
| `family_context` | `jsonb` | Có | Tags và mô tả Duyên, nội bộ |
| `tags` | `jsonb` | Có | Mảng string, mặc định `[]` |
| `story_version` | `varchar(64)` | Có | Phiên bản story cố định của save |
| `next_available_at` | `timestamptz(3)` | Có khi chưa ended | Server tính, `null` khi ended |
| `is_ended` | `boolean` | Có | Mặc định `false` |
| `ending_id` | `varchar(100)` | Có khi ended | Story ending ID hoặc `ending_health_zero` |
| `ending_title` | `varchar(255)` | Có khi ended | Snapshot tiêu đề tại thời điểm kết thúc |
| `ending_type` | `varchar(8)` | Có khi ended | `early` hoặc `late` |
| `ending_summary` | `text` | Có khi ended | Snapshot lời kết để đọc lại sau các lần cập nhật story |
| `version` | `integer` | Có | Optimistic version/diagnostics, khởi tạo `0` |
| `created_at` | `timestamptz(3)` | Có | Thời điểm bắt đầu cuộc đời |
| `updated_at` | `timestamptz(3)` | Có | Thời điểm cập nhật gần nhất |

**Các bất biến phải được bảo vệ:**

1. Save chưa kết thúc: `current_event_id != null`, `next_available_at != null`, mọi trường ending là `null`.
2. Save đã kết thúc: `current_event_id = null`, `next_available_at = null`, đầy đủ `ending_id`, `ending_title`, `ending_type`, `ending_summary`.
3. `health`, `mind`, `social` trong `[0,100]`; không để vượt số nguyên SQL khi cộng delta.
4. `tags` luôn là mảng, các phần tử string hợp lệ, không trùng (phần tử được kiểm bằng ứng dụng/validator).
5. `story_version` không đổi sau khi tạo save; nếu muốn migration phải có quy trình minh bạch.
6. `current_event_id` được xác lập khi tạo save hoặc commit lượt trước; GET không được thay đổi event.
7. `version` tăng đúng một sau lựa chọn thành công; khi restart, save cũ được đánh dấu không current và tăng version, save mới có version `0`.

**Quy tắc tuổi khi ending:** journal ghi tuổi của **sự kiện được chọn**; với `ending_health_zero` tuổi kết thúc chính là tuổi sự kiện vừa xử lý; với story ending, tuổi kết thúc lấy từ `endingEvent.age` đã được xác thực (không giảm tuổi). Cần kiểm thử đoạn chuyển từ lựa chọn cuối sang ending có tuổi khác.

## 8. Bảng `journal_entries`

| Cột | SQL type | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | `uuid` | Có | PK |
| `save_id` | `uuid` | Có | FK đến save |
| `sequence` | `integer` | Có | Số thứ tự lượt trong cuộc đời, bắt đầu từ 1 |
| `event_id` | `varchar(100)` | Có | ID sự kiện đã xử lý |
| `choice_id` | `varchar(100)` | Có | ID lựa chọn đã xử lý |
| `age` | `integer` | Có | Tuổi tại sự kiện đã chọn |
| `event_title` | `text` | Có | Snapshot nội dung đã thấy |
| `choice_label` | `text` | Có | Snapshot lựa chọn đã chọn |
| `journal_note` | `text` | Có | Nhật ký do kịch bản cung cấp |
| `consequence_text` | `text` | Có | Dư âm sau lựa chọn, lưu bền vững |
| `created_at` | `timestamptz(3)` | Có | Server timestamp |

- Ràng buộc `UNIQUE(save_id, sequence)`; một transaction chọn lựa chỉ tạo đúng một dòng journal.
- **Append-only ở tầng nghiệp vụ:** không sửa hoặc xóa một journal entry chỉ vì save thay đổi. Mọi chỉnh sửa dữ liệu lịch sử là tác vụ quản trị có quy trình riêng, không thuộc API MVP.
- Không ghi `karma`, `burden`, `composure`, delta ẩn hoặc điều kiện khóa vào journal.
- Lưu snapshot title/label/note để thay story pack sau này không làm thay đổi lịch sử đã xảy ra.
- API MVP trả `journal` dạng mảng sắp xếp `sequence ASC`. Chưa mở endpoint phân trang riêng; nếu dữ liệu lớn, phải nâng version hợp đồng API có kiểm soát.

## 9. Bảng `idempotency_records`

| Cột | SQL type | Bắt buộc | Ý nghĩa |
|---|---|---|---|
| `id` | `uuid` | Có | PK |
| `user_id` | `uuid` | Có | FK user |
| `save_id` | `uuid` | Có | FK save bị thao tác (đối với restart là save cũ) |
| `operation` | `varchar(16)` | Có | `choose` hoặc `restart` |
| `request_key` | `varchar(128)` | Có | Key client gửi (UUID ngẫu nhiên khuyến nghị) |
| `request_fingerprint` | `varchar(64)` | Có | SHA-256 hex của action + body đã chuẩn hóa |
| `response_body` | `jsonb` | Có | Chỉ chứa **public DTO** của kết quả thành công |
| `created_at` | `timestamptz(3)` | Có | Thời điểm commit |
| `expires_at` | `timestamptz(3)` | Có | Thời hạn giữ bản ghi |

- Unique `(user_id, operation, request_key)` để retry restart vẫn tìm được kết quả **sau khi current save đổi ID**.
- Cùng key + cùng request fingerprint → trả lại **response thành công đã lưu**, không thực hiện mutation lần hai.
- Cùng key + khác fingerprint → `409 IDEMPOTENCY_KEY_REUSED`; không tác động save.
- Fingerprint tính từ route/action và body canonical, **không** sử dụng `serverTime` hoặc `saveId` hiện hành suy ra ở thời điểm retry để fingerprint restart.
- **[CẦN CHỐT — DB-D03]** Giữ bản ghi đề xuất 48 giờ; client phải tạo key mới cho thao tác mới và giữ nguyên key khi retry cùng thao tác.
- Khi replay trả nguyên snapshot thành công ban đầu, `serverTime`/`remainingMs` trong snapshot có thể đã cũ. Frontend **phải GET `/api/game/state` sau replay** để đồng bộ đồng hồ và màn hình.
- Bản ghi idempotency là dữ liệu nhạy cảm do chứa nhật ký/response; không log toàn bộ, không trả qua API tra cứu công khai.
- Lỗi validation/cooldown/conflict không tạo thành công record; xử lý đồng thời phải được khóa để không có hai yêu cầu cùng key đều commit.

## 10. Prisma schema tham chiếu (mẫu v2 cần chạy migration và xác thực theo Prisma được cài)

Đây là **mẫu triển khai** tương thích các bảng ở trên, không phải file `schema.prisma` đã được tạo. Copilot có thể dùng làm cơ sở và phải tạo migration thực sự; không chỉ `db push` trong production.

```prisma
 datasource db {
   provider = "postgresql"
   url      = env("DATABASE_URL")
 }

 generator client {
   provider = "prisma-client-js"
 }

 model User {
   id          String              @id @default(uuid()) @db.Uuid
   phoneE164   String              @unique @map("phone_e164") @db.VarChar(16)
   pinHash     String              @map("pin_hash") @db.Text
   createdAt   DateTime            @default(now()) @map("created_at") @db.Timestamptz(3)
   updatedAt   DateTime            @updatedAt @map("updated_at") @db.Timestamptz(3)
   sessions    AuthSession[]
   saves       GameSave[]
   requests    IdempotencyRecord[]

   @@map("users")
 }

 model AuthSession {
   id         String    @id @default(uuid()) @db.Uuid
   userId     String    @map("user_id") @db.Uuid
   tokenHash  String    @unique @map("token_hash") @db.VarChar(64)
   expiresAt  DateTime  @map("expires_at") @db.Timestamptz(3)
   revokedAt  DateTime? @map("revoked_at") @db.Timestamptz(3)
   createdAt  DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)
   user       User      @relation(fields: [userId], references: [id], onDelete: Restrict)

   @@index([userId, expiresAt])
   @@map("auth_sessions")
 }

 model GameSave {
   id              String              @id @default(uuid()) @db.Uuid
   userId          String              @map("user_id") @db.Uuid
   isCurrent       Boolean             @default(true) @map("is_current")
   storyAgeMonths  Int                 @map("story_age_months")
   currentEventId  String?             @map("current_event_id") @db.VarChar(100)
   health          Int
   money           Int
   mind            Int
   social          Int
   karma           Int
   burden          Int
   morality        Int
   wisdom          Int
   willpower       Int
   personalOriginProfileId String          @map("personal_origin_profile_id") @db.VarChar(100)
   familyProfileId String                @map("family_profile_id") @db.VarChar(100)
   originConfigVersion String             @map("origin_config_version") @db.VarChar(64)
   originSnapshot  Json                  @map("origin_snapshot") @db.JsonB
   familyContext   Json                  @map("family_context") @db.JsonB
   reflections     ReflectionEntry[]
   tags            Json                @default("[]") @db.JsonB
   storyVersion    String              @map("story_version") @db.VarChar(64)
   nextAvailableAt DateTime?           @map("next_available_at") @db.Timestamptz(3)
   isEnded         Boolean             @default(false) @map("is_ended")
   endingId        String?             @map("ending_id") @db.VarChar(100)
   endingTitle     String?             @map("ending_title") @db.VarChar(255)
   endingType      String?             @map("ending_type") @db.VarChar(8)
   endingSummary   String?             @map("ending_summary") @db.Text
   version         Int                 @default(0)
   createdAt       DateTime            @default(now()) @map("created_at") @db.Timestamptz(3)
   updatedAt       DateTime            @updatedAt @map("updated_at") @db.Timestamptz(3)
   user            User                @relation(fields: [userId], references: [id], onDelete: Restrict)
   journalEntries  JournalEntry[]
   requests        IdempotencyRecord[]

   @@index([userId, createdAt])
   @@map("game_saves")
 }

 model JournalEntry {
   id              String   @id @default(uuid()) @db.Uuid
   saveId          String   @map("save_id") @db.Uuid
   sequence        Int
   eventId         String   @map("event_id") @db.VarChar(100)
   choiceId        String   @map("choice_id") @db.VarChar(100)
   storyAgeMonths  Int      @map("story_age_months")
   eventTitle      String   @map("event_title") @db.Text
   choiceLabel     String   @map("choice_label") @db.Text
   journalNote     String   @map("journal_note") @db.Text
   consequenceText String   @map("consequence_text") @db.Text
   createdAt       DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
   save            GameSave @relation(fields: [saveId], references: [id], onDelete: Restrict)
   reflection      ReflectionEntry?

   @@unique([saveId, sequence])
   @@index([saveId, createdAt])
   @@map("journal_entries")
 }

 model ReflectionEntry {
   id                  String       @id @default(uuid()) @db.Uuid
   saveId              String       @map("save_id") @db.Uuid
   journalEntryId      String       @unique @map("journal_entry_id") @db.Uuid
   unlockAtStoryMonth  Int          @map("unlock_at_story_month")
   trends              Json         @db.JsonB
   commentary          String       @db.Text
   viewedAt            DateTime?    @map("viewed_at") @db.Timestamptz(3)
   createdAt           DateTime     @default(now()) @map("created_at") @db.Timestamptz(3)
   save                GameSave     @relation(fields: [saveId], references: [id], onDelete: Restrict)
   journalEntry        JournalEntry @relation(fields: [journalEntryId], references: [id], onDelete: Restrict)

   @@index([saveId, unlockAtStoryMonth])
   @@map("reflection_entries")
 }

 model IdempotencyRecord {
   id                 String   @id @default(uuid()) @db.Uuid
   userId             String   @map("user_id") @db.Uuid
   saveId             String   @map("save_id") @db.Uuid
   operation          String   @db.VarChar(16)
   requestKey         String   @map("request_key") @db.VarChar(128)
   requestFingerprint String   @map("request_fingerprint") @db.VarChar(64)
   responseBody       Json     @map("response_body") @db.JsonB
   createdAt          DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
   expiresAt          DateTime @map("expires_at") @db.Timestamptz(3)
   user               User     @relation(fields: [userId], references: [id], onDelete: Restrict)
   save               GameSave @relation(fields: [saveId], references: [id], onDelete: Restrict)

   @@unique([userId, operation, requestKey])
   @@index([expiresAt])
   @@map("idempotency_records")
 }
```

**Lưu ý phiên bản Prisma:** cú pháp `datasource.url` trong ví dụ theo Prisma hỗ trợ cấu hình URL trong schema; nếu phiên bản được chọn yêu cầu `prisma.config.ts` thì phải điều chỉnh theo hướng dẫn của phiên bản **được cài thật** và ghi rõ thay đổi. Không đưa `DATABASE_URL` thật vào tài liệu hoặc source.

### 10.1. SQL migration bổ sung bắt buộc

Prisma schema không biểu diễn đủ một số PostgreSQL check/partial unique index. Thêm **migration SQL đã review**:

```sql
-- Một user chỉ có tối đa một current save (bao gồm save đã ended).
CREATE UNIQUE INDEX game_saves_one_current_per_user
  ON game_saves(user_id)
  WHERE is_current = TRUE;

ALTER TABLE game_saves
  ADD CONSTRAINT game_saves_stats_check
  CHECK (
    age >= 0 AND version >= 0 AND
    health BETWEEN 0 AND 100 AND
    mind BETWEEN 0 AND 100 AND
    social BETWEEN 0 AND 100
  );

ALTER TABLE game_saves
  ADD CONSTRAINT game_saves_tags_array_check
  CHECK (jsonb_typeof(tags) = 'array');

ALTER TABLE game_saves
  ADD CONSTRAINT game_saves_lifecycle_check
  CHECK (
    (
      is_ended = FALSE
      AND current_event_id IS NOT NULL
      AND next_available_at IS NOT NULL
      AND ending_id IS NULL
      AND ending_title IS NULL
      AND ending_type IS NULL
      AND ending_summary IS NULL
    ) OR (
      is_ended = TRUE
      AND current_event_id IS NULL
      AND next_available_at IS NULL
      AND ending_id IS NOT NULL
      AND ending_title IS NOT NULL
      AND ending_type IN ('early', 'late')
      AND ending_summary IS NOT NULL
    )
  );

ALTER TABLE journal_entries
  ADD CONSTRAINT journal_entries_sequence_check
  CHECK (sequence >= 1 AND age >= 0);

ALTER TABLE idempotency_records
  ADD CONSTRAINT idempotency_operation_check
  CHECK (operation IN ('choose', 'restart'));
```

**Không** thêm DB check cấm `money < 0`, vì nợ là hành vi hợp lệ. Nếu cần giới hạn tiền/chỉ số ẩn để tránh tràn `integer`, chốt ngưỡng cấu hình và kiểm tra trước khi cập nhật. Trong DB, constraint kiểm tra tags chứa toàn string không thuận tiện: validator server phải đảm bảo chính xác, và migration nâng cao có thể bổ sung check phù hợp.

### 10.2. Migration và dữ liệu mẫu

- Sử dụng `prisma migrate dev` ở local; production sử dụng `prisma migrate deploy` trong quy trình đã kiểm soát.
- Migration phải tạo đủ các constraint SQL thêm ở trên; integration test kiểm chứng bằng PostgreSQL thật.
- Tạo test fixtures/story fixtures riêng; không seed tài khoản người thật với PIN mặc định dễ đoán.
- Không xóa bảng game/journal để "sửa lỗi" triển khai. Trước migration production cần backup và đánh giá tương thích data.

## 11. Quy tắc xác thực và bảo vệ API

### 11.1. Số điện thoại và PIN

- Request chứa `phone` (string) và `pin` (string khớp `^[0-9]{4,6}$`). Cần từ chối số Ả Rập, chữ cái, khoảng trắng trong PIN; **không** cast PIN sang number.
- Phone được trim/chuẩn hóa E.164 bởi server, kiểm tra hợp lệ theo vùng/quốc gia.
- New phone → tạo user, hash PIN bằng Argon2id theo cấu hình hiệu năng đã kiểm thử, tạo save và session.
- Existing phone → verify PIN bằng thư viện; sai trả `401 INVALID_CREDENTIALS`.
- Thêm rate limiting kết hợp IP/phone và khóa thử tạm thời khi brute-force; vì PIN chỉ 4–6 chữ số, chỉ hash mà không giới hạn thử là **không đủ**.
- Trên nhiều instance production, giới hạn phải chia sẻ trạng thái (DB/Redis/gateway); in-memory limiter chỉ chấp nhận cho local một process.
- Có thể cân nhắc secret pepper phía server cho PIN; nếu áp dụng, phải chốt cơ chế lưu/rotation và khôi phục trước khi làm thật.

### 11.2. Session và CSRF

- Browser gửi cookie phiên tự động trên cùng origin, không cần token ở `localStorage` hoặc URL.
- API game phải kiểm tra session, `expires_at`, `revoked_at` và chủ sở hữu user.
- Dùng `Cache-Control: no-store` cho responses chứa thông tin người chơi.
- Với `POST /api/game/choose`, `/restart`, `/auth/logout`: kiểm tra session, `Origin` đáng tin cậy và `X-CSRF-Token` hợp lệ.
- Với `POST /api/auth/login-or-register`: kiểm tra `Origin`/Fetch Metadata để chống login CSRF; route không có session CSRF trước login.
- Mặc định triển khai web **cùng origin** với reverse proxy (`/api` → backend). Trong local Vite dùng dev proxy; không cấu hình CORS `*` khi có cookie credentials.
- Mọi thông tin đăng nhập phải đi qua HTTPS khi triển khai production.

### 11.3. Phân quyền

- Người chơi chỉ có thể xem trạng thái của **current save thuộc chính user từ session**.
- Các route game MVP **không nhận `userId`/`saveId` từ client** để chọn tài khoản/cuộc đời khác.
- Journal và replay idempotency phải được lọc theo user session trước khi đọc.
- Không tạo API `GET /users`, `GET /game_saves/:id` hoặc `GET /storyEvents.json` trong MVP.

## 12. Quy ước REST API

**Base URL:** `/api`  
**Body:** JSON UTF-8; `Content-Type: application/json` khi có body  
**Auth:** opaque session token trong HttpOnly cookie  
**POST sau đăng nhập:** header `X-CSRF-Token`  
**POST choose/restart:** thêm `Idempotency-Key`  
**Time format:** ISO 8601 UTC `Z`  
**Không cache:** `Cache-Control: no-store` với game/auth response

| Method | Path | Auth | Thành công | Chức năng |
|---|---|---|---|---|
| POST | `/api/auth/login-or-register` | Không | `201` đăng ký / `200` đăng nhập | Tạo tài khoản hoặc đăng nhập |
| GET | `/api/auth/me` | Có | `200` | Kiểm tra session + cấp CSRF token |
| POST | `/api/auth/logout` | Có + CSRF | `204` | Thu hồi session, xóa cookie |
| GET | `/api/game/state` | Có | `200` | Trạng thái, event đã mở, nhật ký |
| POST | `/api/game/choose` | Có + CSRF + Idempotency | `200` | Xử lý một lựa chọn |
| POST | `/api/game/restart` | Có + CSRF + Idempotency | `201` | Bắt đầu cuộc đời mới sau ended |
| GET | `/api/health` | Không (giới hạn nội dung) | `200` | Liveness, không lộ secrets |

`/auth/me`, `/auth/logout`, `/health` là các endpoint hỗ trợ đã được đề xuất trong tài liệu 02, được đặc tả ở đây như API MVP. **[CẦN CHỐT — DB-D04]** xác nhận ba endpoint bổ sung và chính sách `Origin`/CSRF.

## 13. `POST /api/auth/login-or-register`

### 13.1. Request

```http
POST /api/auth/login-or-register
Content-Type: application/json
Origin: https://your-domain.example

{"phone":"0901234567","pin":"0042"}
```

Validation: chỉ hai trường `phone`, `pin`; từ chối unknown properties; giới hạn độ dài raw phone; PIN phải khớp regex 4–6 ký tự ASCII-digit.

### 13.2. Response: đăng ký lần đầu `201`

```json
{
  "kind": "registered",
  "user": {
    "id": "2cd9d0ea-0f17-4f2a-a8c9-15bdcf0954ca",
    "phoneMasked": "+84******567"
  },
  "csrfToken": "<opaque-csrf-token>",
  "serverTime": "2026-12-05T15:00:00.000Z"
}
```

Kèm `Set-Cookie` session, HttpOnly; trường `csrfToken` là token CSRF được phép dùng trong JS, **không** phải session cookie và không chứa secret của người chơi. Frontend gọi `GET /api/game/state` tiếp theo để lấy cuộc đời mới.

### 13.3. Response: đăng nhập tài khoản cũ `200`

Cùng cấu trúc trên, nhưng `"kind":"logged_in"`.

### 13.4. Lỗi

- `400 INVALID_REQUEST`: body hoặc số điện thoại/PIN sai định dạng.
- `401 INVALID_CREDENTIALS`: số đã tồn tại nhưng PIN sai; không tiết lộ hash hay chi tiết xác thực.
- `429 RATE_LIMITED`: vượt hạn mức theo IP hoặc số điện thoại.
- `503 SERVICE_UNAVAILABLE`: DB/session store không sẵn sàng; không tạo tài khoản nửa chừng.

**Race đăng ký cùng số:** Dựa vào UNIQUE `users.phone_e164` để xử lý. Nếu hai request tạo cùng số chạy đồng thời, chỉ một tạo thành công; yêu cầu còn lại đi qua luồng xác thực hiện có (hoặc lỗi retry phù hợp). **Không** ghi đè PIN/save của tài khoản đã được tạo.

## 14. `GET /api/auth/me` và `POST /api/auth/logout`

### 14.1. `GET /api/auth/me` → `200`

```json
{
  "user": {
    "id": "2cd9d0ea-0f17-4f2a-a8c9-15bdcf0954ca",
    "phoneMasked": "+84******567"
  },
  "csrfToken": "<opaque-csrf-token>",
  "serverTime": "2026-12-05T15:00:00.000Z"
}
```

- Trả `401 UNAUTHORIZED` nếu không có session/hết hạn/bị thu hồi.
- Dùng để restore authenticated UI sau reload; không gửi raw token phiên hoặc PIN/hash.

### 14.2. `POST /api/auth/logout` → `204 No Content`

- Request không cần body; cần cookie, Origin hợp lệ và `X-CSRF-Token`.
- Server đặt `revoked_at` cho session và gửi `Set-Cookie` hết hạn để xóa cookie.
- Không xóa `game_saves`, journal hay cooldown.
- Gọi khi không xác thực được → `401 UNAUTHORIZED`; frontend vẫn phải xóa trạng thái đăng nhập trong bộ nhớ giao diện.

## 15. Public Game State DTO — Hợp đồng chính thức cho MVP

```ts
export type PublicJournalEntry = {
  id: string;
  turnNumber: number;
  age: number;
  storyAgeMonths: number;
  reflectionStatus: 'none' | 'locked' | 'available' | 'viewed';
  reflectionId: string | null;
  eventTitle: string;
  choiceLabel: string;
  journalNote: string;
  consequenceText: string;
  createdAt: string;
};

export type PublicGameState = {
  status: 'ready' | 'waiting' | 'ended';
  serverTime: string;
  nextAvailableAt: string | null;
  remainingMs: number;
  save: {
    id: string;
    age: number;
    storyAgeMonths: number;
    lifeIntroduction: string | null;
    health: number;
    money: number;
    mind: number;
    social: number;
    isEnded: boolean;
  };
  event: null | {
    id: string;
    age: number;
    stage: string;
    title: string;
    storyText: string;
    characterStage: 'child' | 'teen' | 'adult' | 'senior';
    choices: Array<{ id: string; label: string }>;
  };
  journal: PublicJournalEntry[];
  ending: null | {
    id: string;
    title: string;
    type: 'early' | 'late';
    age: number;
    summary: string;
    causalitySummary: {karma:number; burden:number; morality:number; wisdom:number; willpower:number};
    highlights: Array<{journalEntryId:string; ageMonths:number; title:string; summary:string}>;
  };
  lastConsequence: null | {
    journalEntryId: string;
    text: string;
  };
};
```

**DTO bắt buộc dùng explicit allowlist**, ví dụ `toPublicSave(save)`, `toPublicEvent(event, visibleChoices)`, `toPublicJournal(entry)`. Không dùng `JSON.stringify` rồi xóa các khóa ẩn sau đó; whitelist an toàn hơn.

- `lastConsequence` lấy từ journal mới nhất, để người chơi đọc lại dư âm sau reload; không chứa hiệu ứng ẩn.
- `save.id` là ID của cuộc đời (không phải `user.id`); frontend không được dùng ID này để truy cập save người khác.
- `status` suy ra từ dữ liệu: `ended` ưu tiên, `waiting` khi `now < nextAvailableAt`, còn lại `ready`.
- Nếu waiting: `event=null`, **không trả title/choices/storyText của pending event**.
- Nếu ended: `event=null`, `nextAvailableAt=null`, `remainingMs=0`, `ending!=null`.
- Nếu ready: `event!=null`, `ending=null`, `remainingMs=0`.
- Không gửi `tags` trong public save của MVP; các dấu mốc đủ để thể hiện bằng journal/câu chuyện.

### 15.1. Ví dụ `ready` (minh họa v1 rút gọn; thêm `storyAgeMonths`, `lifeIntroduction`, `reflectionStatus` theo DTO v2)

```json
{
  "status": "ready",
  "serverTime": "2026-12-05T15:00:00.000Z",
  "nextAvailableAt": "2026-12-05T14:00:00.000Z",
  "remainingMs": 0,
  "save": {
    "id": "dd648188-8577-4b7a-8b10-16626c0e9ba4",
    "age": 18,
    "health": 80,
    "money": 15,
    "mind": 70,
    "social": 60,
    "isEnded": false
  },
  "event": {
    "id": "evt_18_wallet",
    "age": 18,
    "stage": "Tuổi trẻ",
    "title": "Chiếc ví trước giờ vào phòng thi",
    "storyText": "Sáng sớm ngày thi, bạn thấy một chiếc ví...",
    "characterStage": "teen",
    "choices": [
      { "id": "opt_a", "label": "Tìm người trả lại ví" },
      { "id": "opt_b", "label": "Cất ví và tập trung đi thi" }
    ]
  },
  "journal": [],
  "ending": null,
  "lastConsequence": null
}
```

Đây là ví dụ trạng thái **giả lập ở tuổi 18**, không thay đổi `entryEventId` ban đầu tuổi 6 của bản sản phẩm chính.

### 15.2. Ví dụ `waiting` (minh họa v1 rút gọn; cần bổ sung các trường v2) (rút gọn trong mô tả)

```json
{
  "status": "waiting",
  "serverTime": "2026-12-05T15:00:00.000Z",
  "nextAvailableAt": "2026-12-05T21:00:00.000Z",
  "remainingMs": 21600000,
  "save": {
    "id": "dd648188-8577-4b7a-8b10-16626c0e9ba4",
    "age": 20,
    "health": 80,
    "money": 15,
    "mind": 60,
    "social": 65,
    "isEnded": false
  },
  "event": null,
  "journal": [
    {
      "id": "54007521-adce-4ea1-9865-4dd13a8f7adb",
      "turnNumber": 1,
      "age": 18,
      "eventTitle": "Chiếc ví trước giờ vào phòng thi",
      "choiceLabel": "Tìm người trả lại ví",
      "journalNote": "Năm 18 tuổi, bạn quyết định trả chiếc ví.",
      "consequenceText": "Bạn lỡ giờ thi nhưng lòng nhẹ nhõm.",
      "createdAt": "2026-12-05T15:00:00.000Z"
    }
  ],
  "ending": null,
  "lastConsequence": {
    "journalEntryId": "54007521-adce-4ea1-9865-4dd13a8f7adb",
    "text": "Bạn lỡ giờ thi nhưng lòng nhẹ nhõm."
  }
}
```

### 15.3. Ví dụ `ended` (minh họa v1; cần bổ sung 5 điểm ending và highlights v2) (rút gọn trong mô tả)

```json
{
  "status": "ended",
  "serverTime": "2026-12-05T15:00:00.000Z",
  "nextAvailableAt": null,
  "remainingMs": 0,
  "save": {
    "id": "dd648188-8577-4b7a-8b10-16626c0e9ba4",
    "age": 78,
    "health": 45,
    "money": 20,
    "mind": 82,
    "social": 88,
    "isEnded": true
  },
  "event": null,
  "journal": [],
  "ending": {
    "id": "evt_78_peaceful_ending",
    "title": "Một đời bình an",
    "type": "late",
    "age": 78,
    "summary": "Bạn nhìn lại những lựa chọn và điều đã giữ được."
  },
  "lastConsequence": null
}
```

Ví dụ cuối chỉ minh họa **schema**; trong cuộc đời thật đã có nhiều lựa chọn, `journal` phải chứa các dòng tương ứng. `ending.summary` lấy từ `storyText` của ending event tại thời điểm commit, hoặc từ lời kết hệ thống nếu `ending_health_zero`.

## 16. `GET /api/game/state`

### 16.1. Luồng xử lý

1. Xác thực session và xác định `userId` từ server.
2. Đọc một snapshot nhất quán của current save và journal thuộc user (nên dùng read-only transaction `REPEATABLE READ` khi cần tránh ghép dữ liệu từ hai commit khác nhau).
3. Nếu không có current save hợp lệ → lỗi `SAVE_NOT_FOUND`; không tự tạo save mới trong GET.
4. Lấy `serverTime` từ đồng hồ server; tính `status`.
5. Nếu waiting: chỉ trả DTO `event=null`, journal và thời gian chờ.
6. Nếu ready: load đúng gói truyện `storyVersion`, kiểm tra pending event, lọc các choice đủ điều kiện bằng engine, trả allowlisted event.
7. Nếu ended: trả snapshot ending đã lưu, không yêu cầu còn truy cập file story cũ để xem kết cục.
8. Gán `Cache-Control: no-store` và trả `PublicGameState`.

### 16.2. Thời gian chờ

```ts
remainingMs = Math.max(0, nextAvailableAtMs - serverTimeMs);
```

Đơn vị **mili-giây** và integer; không làm tròn lên thành số giờ trước khi gửi. React dùng offset từ `serverTime` để vẽ countdown, nhưng backend **luôn** kiểm tra lại `now >= nextAvailableAt` cho POST choose.

## 17. `POST /api/game/choose`

### 17.1. Request

```http
POST /api/game/choose
Content-Type: application/json
Cookie: __Host-life_session=<cookie-session>
X-CSRF-Token: <opaque-csrf-token>
Idempotency-Key: 0a05434a-c189-49aa-a16b-9f597d6bf4a5

{"eventId":"evt_18_wallet","choiceId":"opt_a"}
```

- `eventId`, `choiceId` là string theo định dạng/độ dài của schema 06.
- `Idempotency-Key` **bắt buộc theo hợp đồng đề xuất của 04**; key gắn với *một hành động người chơi*, không sinh key mới khi retry do timeout.
- Không nhận fields `health`, `karma`, `tags`, `nextEventId`, `cooldownHours`, `timestamp`, `userId`, `saveId` từ client.
- Nếu body có field lạ → `400 INVALID_REQUEST` (strict Zod schema).

### 17.2. Response thành công `200`

Trả **toàn bộ `PublicGameState` theo mục 15** sau commit. `lastConsequence` chứa hệ quả từ journal entry mới nhất. Nếu cooldown lớn hơn 0, status sẽ là `waiting`, không lộ event tiếp theo. Nếu ending xảy ra, status là `ended` và không có thời gian chờ.

### 17.3. Thuật toán transaction bắt buộc

```text
Auth middleware -> Validate CSRF + input + Idempotency-Key
BEGIN transaction (PostgreSQL)
  LOCK user row FOR UPDATE                 # thứ tự lock nhất quán
  FIND idempotency(userId, 'choose', key)
    - nếu có cùng fingerprint: trả response_body đã lưu; không cập nhật save
    - nếu có khác fingerprint: 409 IDEMPOTENCY_KEY_REUSED
  LOAD current save thuộc user; LOCK save row FOR UPDATE
  GET serverNow sau khi có lock; kiểm tra invariants
  CHECK !isEnded; serverNow >= nextAvailableAt
  CHECK eventId == currentEventId
  LOAD story pack theo save.storyVersion (đã validate)
  CHECK event conditions, choice existence + hiddenCondition
  GAME ENGINE: effects visible + hidden + tags; journal payload
  GAME ENGINE: ưu tiên ending_health_zero, rồi story ending, rồi nextEventId
  CHECK event đích hợp lệ sau effects, không random/fallback
  COMPUTE nextAvailableAt từ serverNow và cooldown của choice
  UPDATE save + version; INSERT journal (sequence tiếp theo)
  CREATE public response DTO (chỉ public fields)
  INSERT idempotency record cùng fingerprint, public response_body
COMMIT
RETURN public response
```

**Về lock:** Mọi route mutation ảnh hưởng save (`choose`, `restart`) nên khóa `users` trước, rồi `game_saves` theo cùng thứ tự; cách này tuần tự hóa thao tác của cùng một user, bao gồm retry key và restart. Có thể dùng Prisma interactive `$transaction` + `$queryRaw` tham số hóa cho `SELECT ... FOR UPDATE`; không tạo câu SQL bằng nối chuỗi đầu vào. Không giữ transaction mở để gọi HTTP/SMS, chờ timer hoặc xử lý tốn thời gian ngoài DB.

**Về engine:** Các phép tính effect, điều kiện và chuyển tiếp nằm trong domain service/engine, không nằm trong controller hoặc SQL. Có thể chuẩn bị dữ liệu story trước giao dịch, nhưng phải xác thực đúng `storyVersion` của save đã khóa ở bước xử lý.

**Về `sequence`:** Sau khi đã khóa user/save, lấy số journal hiện tại hoặc `MAX(sequence)` rồi tăng 1 trong cùng transaction; constraint `UNIQUE(save_id, sequence)` bảo vệ tầng DB.

**Về thời gian:** Tính `cooldownMs = Math.round(cooldownHours * 3_600_000)` trên giá trị hữu hạn đã qua validator, không dùng thời gian client. Đọc server clock một lần **sau khi khóa** để tránh hàng đợi khóa làm thời gian kiểm tra bị cũ.

**Về idempotency replay:** Nếu phát hiện bản ghi đã commit, trả `response_body` đã lưu; không mở thêm journal entry, không tính lại effects/cooldown. Frontend tiếp tục `GET state` để đồng bộ trạng thái mới nhất.

**Về lỗi giữa transaction:** Lỗi ở bất kỳ bước nào đều rollback. Đặc biệt nếu đích `nextEventId` không tồn tại, không hợp điều kiện hoặc có story pack sai phiên bản thì trả lỗi hệ thống và **không** ghi journal/chỉ số/cooldown nửa chừng.

### 17.4. Thứ tự kết thúc

1. Apply effects, clamp và tags; ghi một journal entry.
2. Nếu `health <= 0`: `ending_health_zero`, type `early`, tuổi là tuổi event vừa chọn; current event và cooldown thành `null`.
3. Nếu không, resolve `choice.nextEventId`; nếu đích là ending event hợp lệ thì kết thúc tự động, lưu `endingId`, `endingTitle`, `endingType`, `endingSummary`, tuổi từ ending event.
4. Nếu không ended: lưu đúng `nextEventId`, tuổi event đích và `nextAvailableAt = serverNow + cooldownMs`.

**Lưu ý:** `isEnding=true` là thuộc tính của event đích; ending event có `choices=[]` và không được trình duyệt xử lý như lượt chọn mới.

### 17.5. Các lỗi thường gặp

| HTTP | Mã | Tình huống |
|---|---|---|
| 400 | `INVALID_REQUEST` | Body/header sai định dạng hoặc thiếu key |
| 401 | `UNAUTHORIZED` | Session không hợp lệ |
| 403 | `CSRF_INVALID` | Thiếu/sai CSRF hoặc nguồn request không hợp lệ |
| 404 | `SAVE_NOT_FOUND` | Không có current save |
| 409 | `GAME_ALREADY_ENDED` | Đã kết thúc, không được chọn |
| 409 | `COOLDOWN_ACTIVE` | Chưa đến giờ theo server |
| 409 | `EVENT_MISMATCH` | Event gửi lên không đúng pending event |
| 409 | `CHOICE_NOT_AVAILABLE` | Choice không tồn tại hoặc chưa mở (không nói lý do) |
| 409 | `CONCURRENT_MODIFICATION` | Race/serialization conflict sau retry an toàn |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Trùng key, khác fingerprint |
| 500 | `STORY_TRANSITION_INVALID` | Story cấu hình không hợp lệ; rollback |
| 500 | `INVALID_SAVE_STATE` | Save không nhất quán |

### 17.6. Ví dụ lỗi cooldown `409`

```json
{
  "error": {
    "code": "COOLDOWN_ACTIVE",
    "message": "Bạn chưa đến lượt tiếp theo.",
    "requestId": "req_f92065"
  },
  "serverTime": "2026-12-05T15:00:00.000Z",
  "nextAvailableAt": "2026-12-05T21:00:00.000Z",
  "remainingMs": 21600000
}
```

Không gửi `currentEventId`, title, số choice ẩn hay điều kiện dẫn đến nhánh tương lai trong lỗi cooldown.

## 18. `POST /api/game/restart`

### 18.1. Request

```http
POST /api/game/restart
Content-Type: application/json
X-CSRF-Token: <opaque-csrf-token>
Idempotency-Key: bbd82227-396b-4979-8f03-2fc5729cc091

{}
```

Strict empty body `{}`; không cho client gửi `initialStats`, `startAge`, `storyVersion` hay `userId`.

### 18.2. Điều kiện

- Session và CSRF hợp lệ.
- Save hiện tại **đã kết thúc** (`isEnded = true`).
- Gói story mặc định cho save mới phải tồn tại và được validate; entry event hợp lệ với initial stats của server.
- Một user chỉ có một current save sau commit.

### 18.3. Transaction

1. `BEGIN`, lock user row `FOR UPDATE`.
2. Lookup idempotency theo `(userId, 'restart', key)` **trước** khi tra current save. Nếu cùng request đã thành công, replay response; nếu khác fingerprint, conflict.
3. Lock current save, xác thực `isEnded=true`.
4. `UPDATE` save cũ `is_current=false`, tăng `version`; **không xóa** journal cũ.
5. `INSERT` save mới với stats mặc định, tags mặc định, `storyVersion` đang phát hành, `currentEventId=entryEventId`, `nextAvailableAt<=serverNow`.
6. Build public response cho save mới, insert idempotency record trỏ về **save cũ** và public body.
7. Commit tất cả. Hai request restart khác key đồng thời: chỉ một thành công; request thứ hai thấy save mới chưa kết thúc → `RESTART_NOT_ALLOWED`.

### 18.4. Response `201`

Trả toàn bộ `PublicGameState` của **save mới**, `status="ready"`, `journal=[]`, `ending=null`, `lastConsequence=null`.

### 18.5. Lỗi

- `409 RESTART_NOT_ALLOWED`: current save chưa kết thúc.
- `404 SAVE_NOT_FOUND`: current save không tồn tại.
- `409 IDEMPOTENCY_KEY_REUSED`: key trùng nhưng payload khác.
- `500 STORY_PACK_UNAVAILABLE`: pack/entry phục vụ khởi tạo sai hoặc thiếu; rollback.

**Giới hạn MVP:** Không có endpoint liệt kê/xem lịch sử nhiều cuộc đời; DB vẫn giữ các cuộc đời cũ để mở rộng sau. Nếu chủ dự án muốn người chơi xem lịch sử nhiều cuộc đời ngay trong MVP, phải thiết kế thêm API có phân quyền trong tài liệu sửa đổi.

## 19. `GET /api/health`

- Liveness công khai có thể trả `200 {"status":"ok"}`.
- Nếu cần readiness kiểm tra DB và active story registry, triển khai endpoint nội bộ có hạn chế truy cập, ví dụ `/internal/ready`, không đổ chi tiết bảng, cấu hình DB hay secrets ra Internet.
- `/api/health` không trả các thông tin cá nhân, session, story hoặc stack trace.

## 20. Chuẩn hóa response lỗi

Mọi lỗi nghiệp vụ và HTTP phải theo cấu trúc thống nhất:

```ts
type ApiErrorResponse = {
  error: {
    code: string;
    message: string;      // Thông điệp tiếng Việt an toàn cho UI
    requestId: string;    // ID đối chiếu log nội bộ
  };
  serverTime?: string;
  nextAvailableAt?: string;
  remainingMs?: number;
};
```

Ví dụ PIN sai:

```json
{
  "error": {
    "code": "INVALID_CREDENTIALS",
    "message": "Số điện thoại hoặc mã PIN không hợp lệ.",
    "requestId": "req_785c8b"
  }
}
```

| Trường hợp | HTTP | `error.code` | Frontend xử lý |
|---|---|---|---|
| Body sai/thiếu header | 400 | `INVALID_REQUEST` | Hiển thị lỗi nhập liệu |
| PIN sai | 401 | `INVALID_CREDENTIALS` | Hiển thị thông báo chung, không đoán account |
| Cookie hết hạn | 401 | `UNAUTHORIZED` | Chuyển về đăng nhập |
| CSRF sai | 403 | `CSRF_INVALID` | Lấy lại `/auth/me` nếu session còn hợp lệ |
| Save không có | 404 | `SAVE_NOT_FOUND` | Thông báo hỗ trợ, không tự reset |
| Chưa đủ giờ | 409 | `COOLDOWN_ACTIVE` | Dùng serverTime/remainingMs, GET state |
| Event cũ | 409 | `EVENT_MISMATCH` | GET state và hiển thị hiện trạng |
| Choice không hợp lệ | 409 | `CHOICE_NOT_AVAILABLE` | GET state, không lộ điều kiện ẩn |
| Ended | 409 | `GAME_ALREADY_ENDED` | GET state, điều hướng ending |
| Restart sớm | 409 | `RESTART_NOT_ALLOWED` | Không thay đổi game |
| Idempotency key khác payload | 409 | `IDEMPOTENCY_KEY_REUSED` | Báo lỗi thao tác, không tự gửi với key mới khi chưa kiểm tra |
| Conflict/serialization | 409 | `CONCURRENT_MODIFICATION` | GET state hoặc retry có kiểm soát với cùng key |
| Login bị giới hạn | 429 | `RATE_LIMITED` | Thông báo thử lại, không tiết lộ giới hạn cụ thể |
| Story thiếu/sai | 500 | `STORY_TRANSITION_INVALID` / `STORY_PACK_UNAVAILABLE` | Thông báo lỗi hệ thống, ghi requestId |
| Dữ liệu save hỏng | 500 | `INVALID_SAVE_STATE` | Không âm thầm sửa dữ liệu |
| Hệ thống quá tải | 503 | `SERVICE_UNAVAILABLE` | UI retry có giới hạn |

**Chống lộ thông tin:** Không trả tên biến `minKarma`, `hiddenCondition`, effects, stack trace, SQL, PIN, `tokenHash`, raw token hoặc danh sách choice bị khóa trong `error.message`, `details`, `requestId` hay response headers.

## 21. Mã giả service và ranh giới trách nhiệm

```ts
// Controller: chỉ nhận request, validate, gọi service, serialize DTO.
async function chooseController(req: Request, res: Response) {
  const input = chooseSchema.parse(req.body);
  const key = requireIdempotencyKey(req.header('Idempotency-Key'));
  const csrf = requireCsrf(req);
  const session = requireSession(req);

  const output = await gameService.choose({
    userId: session.userId,
    eventId: input.eventId,
    choiceId: input.choiceId,
    idempotencyKey: key,
    csrfValidated: csrf,
  });

  res.status(200).set('Cache-Control', 'no-store').json(output);
}
```

Các phần quan trọng **không nằm ở controller**:

- `AuthService`: hash/verify PIN, cấp/thu hồi session, kiểm soát attempt.
- `GameService`: transaction, lock, story version lookup, idempotency, journal.
- `GameEngine`: điều kiện, effects, tags, ending, chuyển event (hàm thuần).
- `StoryRegistry`: nạp/validate/lấy đúng story pack private theo version.
- `PublicDtoMapper`: đóng gói allowlist ra client.
- `Repository`: persistence với Prisma, SQL locks có tham số hóa.
- `Clock`: nguồn server time có thể inject fake clock cho tests.

Đoạn mã trên là **mã giả**, chưa thay thế đầy đủ middleware Express/error handler. `requireSession` và CSRF thường được thực hiện ở middleware; cần chọn một cách nhất quán khi code, tránh validate hai lần không cần thiết.

## 22. Khởi tạo save và cấu hình mặc định

**Đã chốt:** server chọn một hồ sơ Nhân trong 3 và một Duyên trong 3, lưu ID, version và snapshot cố định; `karma`/`burden` **không khởi tạo 0 cho tất cả**; storyAgeMonths dùng integer. Không tự chọn lại trên reload/retry. 9 tổ hợp phải có event đầu hợp lệ.

**Chưa chốt:** tuổi bắt đầu (6 tuổi là **ví dụ cũ**), bốn chỉ số đời sống nền, điểm khởi tạo cụ thể của sáu hồ sơ, trọng số phân phối. Bản JSON `startAge=6/karma=0/burden=0/composure=50` của v1 **bị hủy**; không dùng làm seed cho Schema 2.0.

Luồng khởi tạo: xác thực user → lock một current save (hoặc tạo trong transaction) → chọn 1 personal và 1 family qua selector server → kiểm tra preset và entry event → lưu state/snapshot/intro → commit → trả DTO đã lọc. Idempotency bảo vệ tạo lại cuộc đời.

## 23. Kiểm thử bắt buộc cho Database & API

### 23.1. Auth/session

- [ ] Chuẩn hóa `090...` và `+8490...` vào cùng `phone_e164`.
- [ ] PIN `"0042"` giữ nguyên leading zero; không chấp nhận float/number PIN.
- [ ] PIN sai trả 401, không thay đổi user/save, không tạo session.
- [ ] Session token chỉ lưu hash trong DB, cookie có thuộc tính đúng ở production.
- [ ] Hết hạn/thu hồi phiên trả `UNAUTHORIZED`.
- [ ] Thiếu/sai CSRF bị từ chối; không thay đổi save.
- [ ] Rate-limit auth hoạt động khi nhiều yêu cầu sai; test đúng loại limiter đã dùng.

### 23.2. Game state và bảo mật

- [ ] `GET state` không thay save và không random pending event.
- [ ] Waiting: `event=null`, không lộ event tương lai.
- [ ] Ready: chỉ chứa các choice đủ điều kiện.
- [ ] Ended: ending đầy đủ, `nextAvailableAt=null`.
- [ ] Không có raw điểm ẩn trong ready/waiting, chỉ số ẩn chỉ có ở ending đã xác thực; không có `effects`, `conditions`, `hiddenCondition`, `nextEventId` trong public JSON.
- [ ] Không truy cập được raw `storyEvents.json` qua static/public route.
- [ ] Không thể truy cập save/journal của người khác bằng cách đoán UUID.

### 23.3. Transaction, concurrency, cooldown

- [ ] Một choose thành công: đúng một lần cập nhật effects, một journal entry, một idempotency record.
- [ ] Hai choose đồng thời trên cùng save: chỉ một request gây mutation thành công.
- [ ] Retry cùng Idempotency-Key + body: trả kết quả đã ghi, **không** cộng lại effects.
- [ ] Cùng key khác body: 409 `IDEMPOTENCY_KEY_REUSED`.
- [ ] Lỗi transition khiến toàn bộ stats/tags/journal/cooldown rollback.
- [ ] Khi `serverTime == nextAvailableAt`, được chọn; sớm hơn 1 ms thì bị chặn.
- [ ] `cooldownHours = 0` hợp lệ và tiếp tục `ready` ngay.
- [ ] Tắt ứng dụng/đăng nhập lại không đổi thời gian chờ.
- [ ] Các điều kiện ẩn chỉ được đánh giá trên server; client đoán ID không bypass được.

### 23.4. Kết thúc và restart

- [ ] Health 0 ưu tiên early ending; vẫn ghi journal lượt cuối.
- [ ] Chuyển tới story ending tự kết thúc; không xuất hiện event có `choices=[]` để chọn.
- [ ] Restart khi chưa ended → 409 và không tạo save.
- [ ] Restart sau ended → một current save mới, save/journal cũ còn nguyên.
- [ ] Retry restart cùng key sau khi current save đã đổi vẫn replay được kết quả cũ.
- [ ] Hai restart khác key chạy đồng thời không tạo 2 current saves.
- [ ] DB constraint partial unique chặn 2 current saves kể cả khi bug trong code.

### 23.5. Contract và môi trường

- [ ] OpenAPI/Zod types thống nhất các DTO trong mục 15–20.
- [ ] Request body strict; client gửi stats, timestamp hoặc saveId bị từ chối.
- [ ] Tất cả responses tài khoản/game gửi `Cache-Control: no-store`.
- [ ] Migration chạy được trên DB mới; constraint vi phạm phải bị DB chặn.
- [ ] `npm run lint`, `typecheck`, `test`, `build` báo kết quả thực tế.
- [ ] Integration tests chạy với PostgreSQL thật, không dùng mock để khẳng định locking đúng.

## 24. Phụ thuộc, điểm cần chốt và xử lý mâu thuẫn

| ID | Cần quyết định | Đề xuất hiện tại | Liên quan |
|---|---|---|---|
| **DB-D01** | Đơn vị money và precision | Integer điểm tài chính (có thể âm), thống nhất effect delta integer | AR-D04; tài liệu 03/06 |
| **DB-D02** | Session TTL và renew | 7 ngày, không rolling; opaque cookie | AR-D06 |
| **DB-D03** | TTL idempotency | 48 giờ, snapshot public response | AR-D06/vận hành |
| **DB-D04** | API bổ sung và CSRF | `/auth/me`, `/auth/logout`, `/health`; same-origin + token CSRF | AR-D08/09 |
| **DB-D05** | Stats/tuổi khởi tạo | Age 6, stats 80/0/70/60/0/0/50 | AR-D10; 03 |
| **DB-D06** | Lịch sử nhiều cuộc đời | Giữ save và journal cũ, chỉ một current | AR-D03 |
| **DB-D07** | Phát hành công khai khi chưa có OTP | **Không công khai** trước khi có xác minh số và recovery | AR-D05 |
| **DB-D08** | Story version cũ | Giữ immutable versioned packs còn save sử dụng | AR-D02; 06 |
| **DB-D09** | Hạn mức chỉ số/tiền và cooldown | Cấu hình giới hạn rõ, không tự chọn giá trị tùy ý | 03/06 |
| **DB-D10** | Backup, retention, privacy | Cần chính sách lưu/xóa, backup/restore và vận hành trước production | AR-D07 |

**Nguyên tắc quyết định:** Cột “Đề xuất” **không phải phê duyệt chính thức**. Với phần nào ảnh hưởng trực tiếp đến code/schema, phải chốt trước khi xây migration/API tương ứng. Nếu cần sửa tài liệu 02/03/06, ghi thay đổi đồng bộ thay vì tự chọn âm thầm.

### 24.1. Điểm nhất quán cần giữ qua toàn bộ tài liệu

- **03 ↔ 04:** `health <= 0` kết thúc sớm trước khi kiểm tra next event; cooldown từ server; choice chỉ áp dụng một lần.
- **06 ↔ 04:** MVP có `choice.nextEventId` cố định, không có random hay `nextEventRules`; **có `minBurden`** theo Story Schema 2.0.
- **02 ↔ 04:** backend modular monolith Express/Prisma/PostgreSQL, session cookie, database transactions và public DTO mapper.
- **01 ↔ 04:** năm màn hình, nhật ký vẫn xem được trong lúc chờ, không hiện chỉ số ẩn.
- **Đặc biệt:** Kiểm tra kỹ quyết định money integer so với các trường `number` trong 06 trước khi tạo JSON Schema thật.

## 25. Hướng dẫn giao việc cho GitHub Copilot

**Chỉ sử dụng prompt sau khi chủ dự án chốt các mục ảnh hưởng trực tiếp đến triển khai:**

> Đọc `README.md`, `docs/01_PROJECT_OVERVIEW.md`, `docs/02_SYSTEM_ARCHITECTURE.md`, `docs/03_GAME_ENGINE_SPEC.md`, `docs/04_DATABASE_API_SPEC.md` và `docs/06_STORY_DATA_SPEC.md`. Trước tiên hãy liệt kê các điểm `[CẦN CHỐT]` và mọi mâu thuẫn giữa tài liệu, đặc biệt là đơn vị money. Sau khi được phê duyệt, triển khai **chỉ tầng Database + Auth/API contracts**: Prisma models, migration PostgreSQL gồm partial unique/check constraints, repositories, session middleware, CSRF middleware, DTO mapper, Zod schemas và API routes theo tài liệu 04. Không triển khai UI hoặc tạo hàng trăm sự kiện ở bước này. Không đưa raw stats ẩn/story JSON tới frontend; không đặt game logic trong controller. Thêm integration tests dùng PostgreSQL thật cho duplicate login, choose idempotency, đồng thời, rollback, restart và API privacy. Chạy migrate/lint/typecheck/test/build; báo rõ những lệnh đã chạy và kết quả, không báo hoàn thành nếu còn lỗi.

---

## 26. Checklist nghiệm thu tài liệu 04

- [ ] Mô hình 5 bảng được phê duyệt và không mâu thuẫn tài liệu 02.
- [ ] Kiểu dữ liệu money, delta và giới hạn được chốt, cập nhật đồng bộ tài liệu 06.
- [ ] Cơ chế PIN, session, CSRF, rate limiting phù hợp môi trường triển khai.
- [ ] Đã chốt API chính và response DTO đủ cho React 5 màn hình.
- [ ] Đã chốt chính sách idempotency, transaction và concurrency.
- [ ] Kiểm thử theo mục 23 được đưa vào `07_TESTING_ACCEPTANCE.md`.
- [ ] Đã thống nhất xử lý lịch sử save và storyVersion trước khi migration.
- [ ] Không có API nào trả raw hidden stats hoặc raw story.

**Kết luận:** Tài liệu 04 là hợp đồng dữ liệu/HTTP cho MVP. Mọi thay đổi sau khi chốt cần cập nhật phiên bản tài liệu, migration, DTO schemas, tests và các tài liệu liên quan trước khi triển khai.
