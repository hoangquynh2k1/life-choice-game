# 07 — TESTING & ACCEPTANCE SPEC

**Dự án:** Life Choice Game — Game Mô Phỏng Cuộc Đời & Ngã Rẽ  
**Phiên bản tài liệu:** 2.0 — ma trận v2 bổ sung (2026-12-10) — bản đặc tả kiểm thử và nghiệm thu MVP  
**Trạng thái:** Đề xuất triển khai; các quyết định chưa được phê duyệt giữ nhãn **[CẦN CHỐT]**  
**Đối tượng sử dụng:** Chủ dự án, người kiểm thử, lập trình viên và GitHub Copilot  
**Phạm vi:** Frontend React, Backend Express, Game Engine, Story Pack, PostgreSQL, xác thực, bảo mật và luồng chơi hoàn chỉnh.

> **Quan trọng:** Tài liệu này là **kế hoạch kiểm thử và tiêu chí nghiệm thu**, không phải báo cáo kết quả. Các ô kiểm và ca kiểm thử phía dưới **chưa được xác nhận là đạt** cho đến khi có mã nguồn, môi trường chạy, bằng chứng thực thi và người nghiệm thu phê duyệt.

---

## Bộ kiểm thử bổ sung bắt buộc cho Schema 2.0

Các ca dưới đây là **đặc tả test cần viết/chạy**, không phải kết quả đã PASS. Bộ test v1 có `composure`/`minComposure` chỉ còn giá trị hồi quy legacy; khi viết fixture v2 phải cập nhật sang `morality/wisdom/willpower`, `ageMonths`, `reflection`.

| ID | Trường hợp | Kỳ vọng |
|---|---|---|
| V2-001 | 3 Nhân × 3 Duyên | Có đúng 9 tổ hợp hợp lệ; entry event đạt tất cả |
| V2-002 | Tạo save / refresh / đăng nhập lại | Chọn hồ sơ đúng một lần, không bốc lại; lưu ID/version/snapshot |
| V2-003 | Retry/concurrent restart | Chỉ một save hiện hành; không nhân đôi chọn preset |
| V2-004 | Khoảng chỉ số | Karma/burden 0–1000, traits 0–100, money integer có thể âm, không overflow |
| V2-005 | Hai chỉ số nhân quả độc lập | Cùng cao hợp lệ, không trừ lẫn nhau, không tự sinh RNG biến cố |
| V2-006 | Family khác nhau + nhân giống nhau | Family tags/context khác, không tự trừ morality/karma/burden do nghèo/xung đột |
| V2-007 | Condition v2 | `minBurden`, `minMorality`, `minWisdom`, `minWillpower`, family tags dùng AND đúng |
| V2-008 | Reject legacy | Reject `composure`, `minComposure`, `age` v1 trong JSON Schema 2.0 |
| V2-009 | Delta effect | Chỉ nhận integer; rollback toàn bộ khi invalid; cooldownHours hợp lệ |
| V2-010 | 18 tuổi → 18 tuổi 6 tháng | `ageMonths` 216 → 222; reflection khóa/mở đúng tháng |
| V2-011 | Reflection apply-once | Effect có hiệu lực ngay khi chọn, nhấn xem lại không áp dụng lần hai |
| V2-012 | Reflection trước mốc | Không trả `trends/commentary` hoặc delta qua API/journal/network |
| V2-013 | Reflection của người khác | Không đọc được qua ID đoán; kiểm tra user/save trên server |
| V2-014 | Ending summary | Chỉ ended và chủ save mới thấy năm số + highlights |
| V2-015 | Ready/waiting leakage | Không lộ hidden stats, hồ sơ gốc, family tags, effects, điều kiện hoặc raw story |
| V2-016 | Versioning | Save gắn storyVersion/preset snapshot cũ hoạt động sau khi phát hành mới |
| V2-017 | Early ending + reflection khóa | Chạy theo chính sách **chưa chốt** và ghi rõ BLOCKED, không tự đoán |
| V2-018 | 9 tổ hợp E2E | Ít nhất một tuyến hợp lệ và kết thúc cho mỗi tổ hợp preset |
| V2-019 | Trọn vòng chơi | Mở đầu → event → journal khóa → chờ → mở reflection → kết thúc → 5 điểm cuối đời |
| V2-020 | Chi phí phước chính xác | Choice tiêu X karma cần `minKarma >= X`; không âm thầm tiêu ít hơn |

**Gate trước khi code:** cần chốt preset thực tế/tuổi khởi đầu/fixture test và xử lý các `BLOCKED` liên quan. Gate trước công khai: xác minh số điện thoại và phục hồi tài khoản (PIN không có OTP chỉ phù hợp thử nghiệm nội bộ); test auth, CSRF, transaction, versioning, accessibility vẫn giữ nguyên.

---

## 1. Mục tiêu tài liệu

Tài liệu này trả lời năm câu hỏi:

1. Cần kiểm thử những chức năng nào để khẳng định MVP hoạt động đúng?
2. Dữ liệu đầu vào, điều kiện ban đầu và kết quả mong đợi của từng tình huống là gì?
3. Những lỗi nào khiến bản phát hành **không được nghiệm thu**, kể cả giao diện trông vẫn hoạt động?
4. Copilot phải chạy lệnh kiểm thử nào, lưu bằng chứng nào và báo cáo thế nào?
5. Khi có thay đổi code, database hoặc kịch bản, phải chạy lại nhóm kiểm thử nào?

**Kết quả mong đợi:** Một bản MVP ổn định, có thể kiểm chứng được hành trình **đăng ký → chơi → nhận hệ quả → chờ → tiếp tục → kết thúc → khởi tạo cuộc đời mới**, không làm lộ các chỉ số ẩn, không nhân đôi hiệu ứng và không phá hủy dữ liệu cũ.

## 2. Tài liệu nguồn và nguyên tắc ưu tiên

| Tài liệu | Nguồn yêu cầu cần kiểm thử |
|---|---|
| `01_PROJECT_OVERVIEW.md` | Phạm vi sản phẩm, vòng đời, 5 màn hình, tiêu chí trải nghiệm |
| `02_SYSTEM_ARCHITECTURE.md` | Phân tầng, công nghệ, môi trường, CI, bảo mật kiến trúc |
| `03_GAME_ENGINE_SPEC.md` | Bất biến gameplay, điều kiện, effects, nhân quả, ending, cooldown |
| `04_DATABASE_API_SPEC.md` | CSDL, DTO, mã lỗi, HTTP, session, transaction và idempotency |
| `05_UI_UX_SPEC.md` | Giao diện, điều hướng, trạng thái UI, accessibility, responsive |
| `06_STORY_DATA_SPEC.md` | Schema JSON, manifest, tính hợp lệ đồ thị và kịch bản |
| **`07_TESTING_ACCEPTANCE.md`** | Ma trận test, quality gates và quy trình nghiệm thu |

**Ưu tiên khi viết test:** Hợp đồng API công khai theo **tài liệu 04**, luật Game Engine theo **03**, schema story theo **06**, UI theo **05**, kiến trúc theo **02**. Nếu các tài liệu mâu thuẫn, **ghi issue và yêu cầu thống nhất**, không chỉnh test để lách lỗi hoặc tự chọn một yêu cầu không được duyệt.

Các quyết định đánh dấu `[CẦN CHỐT]` trong 02/03/04/05/06 **không tự động trở thành yêu cầu bắt buộc chỉ vì xuất hiện trong tài liệu này**. Có thể viết test theo giả định cấu hình trong môi trường phát triển, nhưng trước nghiệm thu cần ghi rõ quyết định đã phê duyệt.

## 3. Phạm vi kiểm thử

### 3.1. Trong phạm vi MVP

- Xác thực bằng số điện thoại và PIN 4–6 chữ số.
- Lưu phiên, đăng xuất, đăng nhập lại, giới hạn thử sai, CSRF và quyền sở hữu dữ liệu.
- Khởi tạo save đầu tiên và nạp đúng story pack/version.
- `GET /api/game/state` với `ready`, `waiting`, `ended`.
- `POST /api/game/choose` với lựa chọn thường, lựa chọn ẩn, effects, tags, journal, transition.
- Cooldown tính tại server và hiển thị countdown theo server time.
- Ending sớm từ `health <= 0`; ending theo story event, gồm late ending.
- `POST /api/game/restart` và chính sách giữ nguyên save cũ.
- Validator dữ liệu kịch bản; tính hợp lệ ID, đồ thị, điều kiện, phiên bản.
- 5 màn hình web, responsive, accessibility, loading/error/offline.
- Migration, constraint, transaction, xử lý đồng thời, chống gửi trùng và build.

### 3.2. Ngoài phạm vi MVP

Không đưa những tính năng chưa có trong phạm vi vào điều kiện nghiệm thu, ví dụ: OTP SMS, thanh toán, bảng xếp hạng, nhiều người chơi, AI viết kịch bản động, trang quản trị, ứng dụng native và API xem lại mọi cuộc đời đã lưu.

**Ngoại lệ phát hành:** Theo tài liệu 04, **không nghiệm thu phát hành công khai** khi chưa có chính sách xác minh quyền sở hữu số điện thoại và khôi phục tài khoản phù hợp. MVP không OTP chỉ được xem xét cho **thử nghiệm nội bộ có kiểm soát**. Đây là *release gate*, không phải yêu cầu Copilot tự triển khai OTP ngoài phạm vi.

## 4. Quy ước mức ưu tiên và đánh giá lỗi

### 4.1. Mức ưu tiên test

| Mức | Ý nghĩa | Cách xử lý |
|---|---|---|
| **P0** | Bất biến nghiệp vụ, bí mật, bảo vệ dữ liệu hoặc khả năng hoàn thành luồng chính | Bắt buộc đạt 100% trước nghiệm thu MVP |
| **P1** | Chức năng thiết yếu và trải nghiệm phổ biến | Bắt buộc đạt trước nghiệm thu MVP, trừ khi có miễn trừ bằng văn bản |
| **P2** | Tinh chỉnh, trường hợp ít gặp, chất lượng bổ sung | Đạt theo ngưỡng đã chốt, không có lỗi nghiêm trọng tồn đọng |

### 4.2. Mức độ lỗi (severity)

| Severity | Ví dụ | Trạng thái nghiệm thu |
|---|---|---|
| **Blocker** | Mất save/journal; có thể bỏ qua cooldown; lộ PIN/hidden stats; nhân đôi lượt | Không được nghiệm thu |
| **Critical** | Không đăng nhập được; sai ending; lỗi quyền truy cập chéo; migration hỏng dữ liệu | Không được nghiệm thu |
| **Major** | Nhật ký sai thứ tự; UI không khôi phục trạng thái sau lỗi mạng | Phải khắc phục hoặc có quyết định chấp thuận ngoại lệ rõ ràng |
| **Minor** | Chênh lệch khoảng cách, văn bản dài chưa đẹp ở một kích thước màn hình | Có thể đưa vào backlog nếu không ảnh hưởng sử dụng |

**Không dùng số test passed để che phủ lỗi Blocker/Critical.** Ví dụ 200 bài test đạt nhưng một lỗi lộ `karma` ra API vẫn là **không đạt**.

## 5. Chiến lược kiểm thử theo tầng

| Tầng | Mục đích | Công cụ đề xuất | Đối tượng |
|---|---|---|---|
| Static/Validation | Phát hiện lỗi sớm | TypeScript, ESLint, Zod/JSON Schema, story validator | Toàn bộ repository |
| Unit | Kiểm tra luật thuần, không IO | Vitest hoặc test runner đã chốt | Conditions, effects, transitions, clock helpers, DTO mappers |
| Integration | Kiểm tra API + DB + story thực | Test runner Node + HTTP harness, PostgreSQL thật | Auth, session, transaction, idempotency, restart |
| Contract | Bảo đảm API/Frontend khớp DTO | Zod/OpenAPI + strict JSON assertions | Thành công và lỗi |
| E2E | Mô phỏng người chơi trên trình duyệt | Playwright (đề xuất) | 5 màn hình và một vòng đời hoàn chỉnh |
| Accessibility | Kiểm tra thao tác bàn phím/ngữ nghĩa | axe-core + kiểm tra thủ công | Login, choices, countdown, journal, ending |
| Security | Kiểm tra lộ dữ liệu và bypass | Automated negative tests + manual review | Auth, CSRF, API, static routes, logging |
| Data/Migration | Kiểm tra bất biến CSDL | PostgreSQL migration/SQL assertions | Index, transaction, backup/restore thử nghiệm |
| Performance/Resilience | Kiểm tra cơ bản và lỗi hạ tầng | Load smoke, fault injection ở môi trường test | Tải trạng thái, chọn lượt, restart, DB lỗi |

**Không thay integration tests bằng mock database** nếu muốn khẳng định lock, unique index, transaction và concurrency thực sự an toàn. Mock chỉ phù hợp cho unit tests.

## 6. Môi trường, cấu hình và dữ liệu kiểm thử

### 6.1. Các môi trường

| Môi trường | Mục đích | Giới hạn |
|---|---|---|
| Local | Phát triển từng module, unit/component tests | Có thể dùng story fixture nhỏ, fake clock |
| CI | Chạy tự động mỗi PR/merge | PostgreSQL riêng, fixtures được reset giữa các test |
| Staging | E2E tích hợp gần production | HTTPS, cookie và reverse proxy tương tự production |
| Production | Health/monitoring, smoke an toàn sau deploy | **Không** seed tài khoản giả tràn lan hoặc sửa chỉ số game thật |

### 6.2. Nguyên tắc tách dữ liệu

- Database test tách vật lý hoặc tách instance/schema kiểm soát rõ với database thật.
- Không chạy `migrate reset`, `truncate` hoặc script seed test vào production.
- Mỗi ca integration cần fixture độc lập và cleanup đảm bảo; ưu tiên mỗi test một user/save riêng hoặc transaction rollback trong phạm vi phù hợp.
- Dùng số điện thoại **giả dành cho kiểm thử**, không gửi SMS. Không sử dụng số thật của người dùng.
- Không đưa PIN, cookie, token CSRF, session raw hoặc log nhạy cảm vào báo cáo CI.
- Story fixture có version riêng, bất biến trong vòng đời test.

### 6.3. Điều khiển thời gian test

**Yêu cầu thiết kế cho Copilot:** Game Engine nhận `now`/`Clock` có thể inject trong môi trường test; trong production phải lấy thời gian đáng tin cậy từ server ở thời điểm xử lý request. Không phụ thuộc `sleep(6 giờ)` hoặc chỉnh giờ hệ điều hành.

Bộ mốc chuẩn:

| Tình huống | `nextAvailableAt` so với serverNow | Kết quả |
|---|---|---|
| Chưa tới giờ | `now + 1 ms` | `waiting`, choose bị chặn |
| Đúng ranh giới | `now` | `ready`, choose được phép |
| Đã quá giờ | `now - 1 ms` | `ready` |
| Cooldown bằng 0 | `now` sau commit | lượt mới sẵn sàng ngay nếu chưa ended |
| Ending | `null` | không còn cooldown |

Không bật endpoint debug để tua thời gian trong production; nếu dùng test-only hook, bắt buộc không được build vào cấu hình phát hành.

### 6.4. Bộ fixture câu chuyện tối thiểu

Chuẩn bị một story pack **chỉ dùng cho test**, tuân thủ tài liệu 06 và có:

1. Sự kiện tuổi thơ hoặc entry tuổi 6, có ít nhất hai lựa chọn thường.
2. Sự kiện tuổi 18 về chiếc ví, hai lựa chọn dẫn tới tags `returned_wallet_18` hoặc `kept_wallet_18`.
3. Sự kiện tuổi 20 có nội dung/đường đi được chứng minh khác nhau theo tag, với **các đích `nextEventId` tường minh**. Vì MVP chưa có `nextEventRules`, việc khác nhau có thể được thể hiện bằng những sự kiện riêng hoặc lựa chọn ẩn hợp lệ.
4. Một choice ẩn mở nhờ `minWisdom`, `minWillpower` hoặc `minKarma`.
5. Một choice hạ `health` về 0 để kiểm tra ending hệ thống.
6. Một ending event loại `early` và một ending event loại `late`, có đường đi hợp lệ tới cuối đời.
7. Một branch có cooldown dương và một branch có cooldown bằng 0.
8. Một fixture cố ý lỗi chuyển tiếp để kiểm tra **rollback ở runtime**; fixture lỗi này không được nhập vào story pack phát hành hợp lệ.

**Tránh test sai mô hình:** Không dùng `nextEventRules` hoặc RNG ở Schema 2.0; `minBurden` đã được hỗ trợ theo điều kiện có cấu trúc. Không bắt test một nhánh `nextEventId` thay đổi động nếu chưa có đặc tả và thay đổi schema được phê duyệt.

### 6.5. Bằng chứng và quyền truy cập fixture

- Fixture source có thể commit nếu **không chứa thông tin cá nhân/bí mật**.
- Lưu các file fixture hợp lệ và fixture lỗi ở thư mục test riêng.
- Mọi dữ liệu giả lập kết quả phải được dán nhãn **fixture**, không phải dữ liệu chơi thật.
- Không sửa trực tiếp save trong production để đáp ứng ca test.

## 7. Ma trận kiểm thử vòng đời và Game Engine

**Quy ước:** Mỗi hàng là một test case có mã ổn định. “Expected” là điều kiện pass bắt buộc, không phải mô tả mơ hồ như “chạy đúng”.

### 7.1. Trạng thái và khởi tạo

| ID | Ưu tiên | Tiền đề / thao tác | Kết quả mong đợi |
|---|---|---|---|
| **GE-001** | P0 | Đăng ký phone mới | Có đúng một user + current save; entry event hợp lệ; có thể chơi lượt đầu ngay |
| **GE-002** | P0 | `GET state` lặp 3 lần khi ready | Cùng pending `event.id`, tuổi, stats, journal; không random hoặc cập nhật save |
| **GE-003** | P0 | `GET state` khi waiting | `status=waiting`, `event=null`, `remainingMs>0`, không lộ truyện tiếp theo |
| **GE-004** | P0 | `GET state` khi ended | `status=ended`, `event=null`, `ending!=null`, `nextAvailableAt=null` |
| **GE-005** | P0 | Save chưa ended nhưng thiếu pending event | Báo `INVALID_SAVE_STATE`; không tự gán sự kiện mới |
| **GE-006** | P1 | Cấu hình startAge/stats và entry đã chốt | Save mới dùng đúng cấu hình server, không lấy giá trị từ client |
| **GE-007** | P0 | Tải lại/đổi trình duyệt sau một lượt | Pending event, stats, tags nội bộ, cooldown và journal vẫn giữ nguyên |

### 7.2. Điều kiện sự kiện và lựa chọn

| ID | Ưu tiên | Tiền đề / thao tác | Kết quả mong đợi |
|---|---|---|---|
| **GE-010** | P0 | `minHealth=0` và `health=0` trong unit evaluator | Điều kiện số 0 được xét đúng; không bỏ qua vì falsy |
| **GE-011** | P1 | `minHealth`, `maxHealth` ở đúng bằng ngưỡng | Kết quả inclusive: `>=`/`<=` đúng |
| **GE-012** | P0 | `requiredTags` thiếu một tag | Event/choice không đạt điều kiện |
| **GE-013** | P0 | Có tag trong `excludedTags` | Event/choice không đạt điều kiện |
| **GE-014** | P1 | Điều kiện `null` | Không áp thêm hạn chế cho trường đó |
| **GE-015** | P0 | `minKarma`/`minWisdom`/`minWillpower` dưới và đúng ngưỡng | Choice ẩn chỉ xuất hiện khi đủ điều kiện; không lộ ngưỡng |
| **GE-016** | P0 | Client tự gửi `choiceId` của choice ẩn chưa mở | `409 CHOICE_NOT_AVAILABLE`; save không thay đổi |
| **GE-017** | P0 | Client gửi choiceId không thuộc pending event | `409 CHOICE_NOT_AVAILABLE`; không áp dụng effects |
| **GE-018** | P0 | Client gửi eventId cũ hoặc sai | `409 EVENT_MISMATCH`; không áp dụng effects |
| **GE-019** | P0 | Event đích có điều kiện chỉ đúng sau effects | Transition thành công vì kiểm tra đích trên **post-effects state** |
| **GE-020** | P0 | Event đích không thỏa post-effects state | Lỗi cấu hình/transition; rollback toàn transaction |

### 7.3. Hiệu ứng, tags và nhật ký

| ID | Ưu tiên | Tiền đề / thao tác | Kết quả mong đợi |
|---|---|---|---|
| **GE-030** | P0 | Health 95 + 20; mind 5 - 20; social 0 - 10 | Kết quả lần lượt 100, 0, 0 |
| **GE-031** | P0 | Money 5 - 20 | Money = -15 (không tự clamp về 0) |
| **GE-032** | P0 | Chọn choice có hidden delta | Chỉ số ẩn nội bộ cập nhật đúng; response không có giá trị thô |
| **GE-033** | P1 | `removeTags` và `addTags` với tag đang tồn tại | Thực hiện remove trước add; tags kết quả không trùng |
| **GE-034** | P0 | Một lượt chọn thành công | Save và journal cùng commit; journal tăng đúng 1 mục, sequence liên tục |
| **GE-035** | P0 | Lỗi DB sau khi chuẩn bị effect nhưng trước commit | Không có thay đổi một phần ở stats, tags, cooldown, journal, version |
| **GE-036** | P1 | Reload sau lựa chọn | `lastConsequence` và `journalNote` vẫn đọc từ DB, không bị mất |
| **GE-037** | P1 | Truyện thay đổi ở version phát hành mới | Snapshot journal cũ không đổi; save cũ tiếp tục dùng đúng storyVersion |
| **GE-038** | P0 | Gọi `GET state` nhiều lần | Không nhân thêm journal hoặc cập nhật hiệu ứng lần hai |
| **GE-039** | P1 | Kiểm thử một tuyến nhân quả qua tags tuổi 18 → 20 | Có sự khác biệt đã khai báo trong kịch bản; không chỉ là hai tuyến giống nhau |

### 7.4. Cooldown và ending

| ID | Ưu tiên | Tiền đề / thao tác | Kết quả mong đợi |
|---|---|---|---|
| **GE-050** | P0 | `serverNow = nextAvailableAt - 1 ms` | Choose bị từ chối `COOLDOWN_ACTIVE`, không mutation |
| **GE-051** | P0 | `serverNow = nextAvailableAt` | Choose hợp lệ nếu các điều kiện khác thỏa |
| **GE-052** | P0 | Choice `cooldownHours = 6` | `nextAvailableAt = thời gian server tại lượt + 21.600.000 ms` |
| **GE-053** | P1 | Choice `cooldownHours = 0` | Không ended thì sẵn sàng lượt kế tiếp ngay |
| **GE-054** | P0 | Chọn xong, đóng app, đăng nhập lại | `nextAvailableAt` không bị đặt lại hoặc cộng thêm thời gian |
| **GE-055** | P0 | Gửi timestamp giả hoặc đổi giờ máy client | Không vượt cooldown; backend không dùng thời gian client |
| **GE-056** | P0 | Effects khiến health về 0 đồng thời `nextEventId` trỏ ending khác | Ưu tiên `ending_health_zero` type `early`, vẫn có journal lượt cuối |
| **GE-057** | P0 | Choice trỏ trực tiếp ending event hợp lệ | Tự kết thúc, không yêu cầu người chơi chọn trên ending event |
| **GE-058** | P1 | End bằng story event tuổi cao hơn lượt vừa chọn | Tuổi kết thúc lấy từ ending event; journal lượt cuối giữ tuổi của event vừa chọn |
| **GE-059** | P0 | Choose sau khi ended | `409 GAME_ALREADY_ENDED`, không mutation |
| **GE-060** | P0 | Gọi restart trước ended | `409 RESTART_NOT_ALLOWED`; không thêm save |
| **GE-061** | P0 | Restart sau ended | Save mới current, save cũ archival; nhật ký cũ không bị xóa |
| **GE-062** | P1 | Kiểm tra late ending trên tuyến đi đến tuổi già | `ending.type=late`, tên và tuổi đúng story, state không có event |

## 8. Ma trận kiểm thử Auth, Session và quyền truy cập

| ID | Ưu tiên | Thao tác | Kết quả mong đợi |
|---|---|---|---|
| **AU-001** | P0 | Đăng ký phone mới + PIN đúng định dạng | `201`, tạo user/save/session; PIN lưu hash, không lưu rõ |
| **AU-002** | P0 | Login phone đã tồn tại + PIN đúng | `200`, dùng lại user/save hiện tại, không tạo cuộc đời mới |
| **AU-003** | P0 | Login phone cũ + PIN sai | `401 INVALID_CREDENTIALS`; không tạo session mới/save mới |
| **AU-004** | P0 | PIN là string `"0042"` | Giữ số 0 đầu; hash/verify hoạt động, không cast number |
| **AU-005** | P1 | PIN ngắn hơn 4, dài hơn 6, chữ cái, dấu cách, hoặc number | Trả lỗi validation; không ghi user/session |
| **AU-006** | P0 | `090...` và `+8490...` tương ứng theo chuẩn phone đã chọn | Chuẩn hóa về cùng `phone_e164`, không tạo user trùng |
| **AU-007** | P0 | Hai request đăng ký đồng thời cùng phone | Unique constraint đảm bảo chỉ một user; request còn lại xử lý lỗi an toàn |
| **AU-008** | P0 | Đọc game state không cookie, cookie giả hoặc hết hạn | `401 UNAUTHORIZED`; không lộ save |
| **AU-009** | P0 | Logout rồi gọi state bằng session cũ | `204` logout; subsequent state `401`; cookie bị xóa phù hợp |
| **AU-010** | P0 | Gửi request mutation thiếu/sai CSRF | `403 CSRF_INVALID`; không đổi save |
| **AU-011** | P0 | Login CSRF/Origin không hợp lệ | Bị từ chối theo chính sách 04; không mở session ngoài ý muốn |
| **AU-012** | P0 | Auth brute-force nhiều PIN sai | Kích hoạt rate limit theo policy môi trường; không trả thông tin nhạy cảm |
| **AU-013** | P0 | User A cố tác động save hoặc journal của user B | Không thể truy cập hoặc thay đổi dữ liệu của B |
| **AU-014** | P0 | Kiểm tra session table và response | DB chỉ lưu token hash; raw session không có trong JSON/log/URL/localStorage |
| **AU-015** | P1 | Cookie ở staging/production HTTPS | Có `HttpOnly`, `Secure`, `SameSite`, `Path` và scope đúng thiết kế |
| **AU-016** | P1 | `GET /api/auth/me` với session hợp lệ | Trả identity/public info tối thiểu + CSRF theo hợp đồng, không lộ pin hash |
| **AU-017** | P1 | Thử dùng cookie của user khác trong request cùng tab | Chỉ trả dữ liệu người sở hữu phiên hiện tại, UI xóa dữ liệu cũ khi auth đổi |

**Chú ý:** Nội dung endpoint `/auth/me`, `/logout`, `/health` và CSRF thuộc nhóm quyết định `DB-D04` cần xác nhận. Nếu chưa phê duyệt, đánh dấu các test tương ứng **blocked by decision**, không tự kết luận fail sản phẩm.

## 9. Ma trận kiểm thử API Contract và bảo mật dữ liệu

### 9.1. Các endpoint chính

| ID | Ưu tiên | Request | Kết quả mong đợi |
|---|---|---|---|
| **AP-001** | P0 | `GET /api/game/state` khi ready | `200`; đủ các field allowlist của `PublicGameState`; `event!=null` |
| **AP-002** | P0 | `GET /api/game/state` khi waiting | `200`; `event=null`; có `serverTime`, `nextAvailableAt`, `remainingMs>0` |
| **AP-003** | P0 | `GET /api/game/state` khi ended | `200`; `ending!=null`, `event=null`, `remainingMs=0` |
| **AP-004** | P0 | `POST /api/game/choose` choice hợp lệ | `200` trả public state mới; `lastConsequence` khớp journal vừa lưu |
| **AP-005** | P0 | `POST /api/game/restart` sau ending | `201` trả public state của save mới, nhật ký rỗng |
| **AP-006** | P0 | Choose body có `health`, `karma`, `nextEventId`, `timestamp`, `userId` hoặc `saveId` | `400 INVALID_REQUEST`, không áp dụng lựa chọn |
| **AP-007** | P0 | Restart body có `initialStats` hoặc `storyVersion` | `400 INVALID_REQUEST`; không đổi save |
| **AP-008** | P0 | Choose thiếu `Idempotency-Key` hoặc key sai định dạng | `400 INVALID_REQUEST`; không mutation |
| **AP-009** | P0 | JSON response trên mọi route game/auth | Không có raw hidden stats trong ready/waiting; không có `effects`, `conditions`, `hiddenCondition`, `nextEventId`, `pinHash`, `tokenHash`; ended đúng allowlist 5 điểm |
| **AP-010** | P0 | Waiting response + lỗi `COOLDOWN_ACTIVE` | Không lộ event title, storyText, choice list hoặc ID nhánh tương lai |
| **AP-011** | P0 | Gửi ID choice chưa mở | Lỗi `CHOICE_NOT_AVAILABLE` không có ngưỡng/mô tả điều kiện ẩn |
| **AP-012** | P0 | Truy cập URL public tới `storyEvents.json`, manifest private hoặc tệp DB | Không được phân phối raw story/save/session qua static routes |
| **AP-013** | P1 | Header response auth/game | Có `Cache-Control: no-store` theo 04 |
| **AP-014** | P1 | Gửi body lỗi/mã lỗi; ép lỗi hệ thống | Có `error.code`, `message`, `requestId`; không stack/SQL/secrets |
| **AP-015** | P0 | Đổi user giữa các request | API luôn dùng user từ session, không tin userId do client giả |
| **AP-016** | P1 | `GET /api/health` | Chỉ thông tin liveness tối thiểu, không phiên bản DB/secret hoặc dump config |

### 9.2. Contract cần assert chính xác

`PublicGameState` được định nghĩa trong `04_DATABASE_API_SPEC.md`, mục 15. Kiểm tra **tập trường được phép** ở cấp root và từng nested object, không chỉ kiểm tra vài thuộc tính tồn tại.

**Tập trường root (MVP):**

```text
status, serverTime, nextAvailableAt, remainingMs,
save, event, journal, ending, lastConsequence
```

`save` public: `id`, `age`, `health`, `money`, `mind`, `social`, `isEnded`.  
`event` public khi ready: `id`, `age`, `stage`, `title`, `storyText`, `characterStage`, `choices[]` với mỗi choice chỉ có `id`, `label`.  
`journal[]` public: `id`, `turnNumber`, `age`, `eventTitle`, `choiceLabel`, `journalNote`, `consequenceText`, `createdAt`.  
`ending`: `id`, `title`, `type`, `age`, `summary`.  
`lastConsequence`: `journalEntryId`, `text`.

Các kiểu/giá trị null và status HTTP phải theo đúng tài liệu 04. Không so khớp tuyệt đối giá trị `serverTime` đã hard-code trong fixture; kiểm tra timestamp hợp lệ và quan hệ thời gian bằng clock kiểm soát.

**Security regression:** Sau mỗi lần chỉnh DTO, response mapper, middleware lỗi hoặc logging, chạy lại toàn bộ `AP-009`–`AP-015`. Test bảo mật cần kiểm tra **khóa JSON lồng nhau và body lỗi**, không chỉ chuỗi in trên màn hình. Chữ “karma” xuất hiện trong văn bản kể chuyện không mặc nhiên là rò rỉ; thứ cần chặn là cấu trúc chỉ số/điều kiện bí mật và dữ liệu chưa được mở.

## 10. Idempotency, giao dịch và cập nhật đồng thời

### 10.1. Nguyên tắc bắt buộc

- Mỗi hành động chọn một choice có **một idempotency key**, giữ nguyên khi retry do timeout.
- Backend tra idempotency theo người dùng, thao tác và key **trước khi đọc trạng thái hiện hành để áp dụng lựa chọn** (trong transaction/lock phù hợp).
- Cùng key + cùng request fingerprint → trả snapshot response đã lưu, **không mutate lại**.
- Cùng key + fingerprint khác → `409 IDEMPOTENCY_KEY_REUSED`.
- Hai request với **key khác nhau** cùng nhằm vào một lượt → tối đa một mutation hợp lệ.
- `choose` và `restart` cần lock theo thứ tự nhất quán (user → current save) như tài liệu 04.
- Lỗi ghi save, journal hoặc idempotency record → rollback tất cả.

### 10.2. Test case concurrency/transaction

| ID | Ưu tiên | Cách tạo tình huống | Kết quả mong đợi |
|---|---|---|---|
| **TX-001** | P0 | Gửi lại choose cùng key/body sau khi request đầu thành công | Không đổi version/stats/journal; nhận response replay |
| **TX-002** | P0 | Cùng key nhưng đổi choiceId | `409 IDEMPOTENCY_KEY_REUSED`, không áp effects mới |
| **TX-003** | P0 | Hai choose đồng thời cùng key/body | Một commit duy nhất; cả hai có phản hồi đúng chính sách replay/wait |
| **TX-004** | P0 | Hai choose đồng thời khác key cùng event | Tối đa một commit; request còn lại bị từ chối/trả state nhất quán |
| **TX-005** | P0 | Giả lập lỗi insert journal | Không update save, cooldown, version và idempotency record |
| **TX-006** | P0 | Giả lập lỗi insert idempotency record | Không giữ stats/journal đã cập nhật một phần |
| **TX-007** | P0 | nextEventId lỗi hoặc không đạt post-condition | Rollback toàn bộ, báo lỗi cấu hình thích hợp |
| **TX-008** | P0 | Gửi restart 2 lần cùng key sau khi save hiện hành đã đổi | Replay kết quả restart đầu; không tạo save thứ ba |
| **TX-009** | P0 | Hai restart khác key đồng thời | Chỉ có một current save mới; request còn lại `RESTART_NOT_ALLOWED` hoặc conflict tương đương đã đặc tả |
| **TX-010** | P0 | Choose và restart cạnh tranh sau ending | Không tái kích hoạt game đã kết thúc, không tạo state nửa vời |
| **TX-011** | P0 | DB partial unique index `(user_id) WHERE is_current` | Không thể tạo hai current saves dù thao tác SQL/app sai |
| **TX-012** | P0 | DB unique `(save_id, sequence)` ở journal | Chặn journal duplicate, service xử lý rollback an toàn |
| **TX-013** | P1 | Tăng version save một lượt thành công | Version tăng đúng một, không có lost update |
| **TX-014** | P1 | Retry cùng key sau khi game chuyển từ waiting → ready | Trả snapshot đã lưu hoặc state theo hợp đồng replay, không tính effects mới |
| **TX-015** | P1 | Idempotency record hết TTL theo cấu hình đã duyệt | Dọn dẹp an toàn; request cũ không thể áp dụng lại lượt đã hoàn tất nhờ event/state checks |

**Cách chạy:** Đồng thời thật ở cấp HTTP với ≥2 kết nối và PostgreSQL thực; không viết test `await requestA; await requestB` rồi gọi đó là race test. Có thể dùng barrier/latch test-only tại tầng service để tái hiện race, nhưng không đưa hook này vào production.

## 11. Kiểm thử Story Data và Story Version

### 11.1. Validation trước khi ứng dụng khởi động/phát hành

| ID | Ưu tiên | Fixture | Kết quả mong đợi |
|---|---|---|---|
| **SD-001** | P0 | JSON sai cú pháp hoặc thiếu trường bắt buộc | Validator fail, nêu file/event/field lỗi |
| **SD-002** | P0 | Event ID trùng | Từ chối story pack |
| **SD-003** | P0 | Choice ID trùng trong một event | Từ chối |
| **SD-004** | P0 | `nextEventId` trỏ ID không có | Từ chối |
| **SD-005** | P0 | Event thường có dưới 2 choice thường | Từ chối |
| **SD-006** | P0 | Ending event có choice hoặc thiếu endingTitle/type | Từ chối |
| **SD-007** | P0 | `minHealth > maxHealth` | Từ chối |
| **SD-008** | P0 | Điều kiện legacy như `minComposure` | Từ chối trong schema 2.0; chấp nhận `minBurden` hợp lệ |
| **SD-009** | P0 | Delta là string, NaN/Infinity hoặc cooldown âm | Từ chối dữ liệu không hợp lệ |
| **SD-010** | P0 | `requiredTags` giao với `excludedTags` | Từ chối |
| **SD-011** | P0 | Trùng/đụng nhau trong addTags/removeTags | Từ chối theo schema 06 |
| **SD-012** | P0 | Entry ID không tồn tại, là ending hoặc không thỏa initial save | Từ chối pack |
| **SD-013** | P0 | Chu trình hoặc cạnh giảm tuổi trái nguyên tắc MVP | Từ chối |
| **SD-014** | P1 | Event không thể tới từ entry | Validator cảnh báo/failed theo mức được thống nhất; có báo cáo rõ |
| **SD-015** | P1 | Ending không có đường vào hoặc đường từ event tới ending không khả thi | Có cảnh báo hoặc fail theo quy tắc validation; không âm thầm bỏ qua |
| **SD-016** | P0 | Choice ẩn đã/không đủ điều kiện | Render đúng từ engine; không lộ schema điều kiện |
| **SD-017** | P0 | Transition có post-effects không khớp event đích | Scenario validation bắt lỗi trước phát hành hoặc runtime rollback |
| **SD-018** | P0 | Đổi/xóa event đang được save cũ tham chiếu | CI/deploy chặn hoặc có migration tương thích được duyệt |
| **SD-019** | P0 | Save đang chơi storyVersion cũ | Load đúng pack version cũ; không ép chuyển sang pack mới |
| **SD-020** | P1 | Kiểm tra các tuyến chính bằng scenario runner | Mỗi tuyến mẫu đi tới ending, journal/tags/effects khớp kỳ vọng |

### 11.2. Đánh giá chất lượng nội dung thủ công

Ngoài JSON hợp lệ, người biên tập cần xem xét:

- Hai lựa chọn thường thực sự khác nhau về hành động/đánh đổi; không chỉ thay cách diễn đạt.
- Hệ quả phù hợp với hành động; không định kiến hoặc trừng phạt đạo đức máy móc.
- Nhật ký ngắn gọn, dễ đọc và nhất quán tuổi/giai đoạn.
- Kịch bản có nhân quả dài hạn được chứng minh bằng đường đi cụ thể.
- Lựa chọn ẩn không lộ trước điều kiện; khi mở, ngôn từ tự nhiên, không xuất hiện “cần karma ≥ 20”.
- Ending sớm/muộn có lời kết và tuổi hợp lý.
- Tránh mô tả gây hiểu nhầm trò chơi cổ vũ hành vi nguy hiểm; phù hợp đối tượng người chơi được chủ dự án chốt.

**Lưu ý:** Duyệt nội dung là bước thủ công; không thay bằng test pass 100%.

## 12. Kiểm thử giao diện và trải nghiệm người chơi

### 12.1. Điều hướng, 5 màn hình, tình huống chức năng

| ID | Ưu tiên | Kịch bản UI | Kết quả mong đợi |
|---|---|---|---|
| **UI-001** | P0 | Mở app khi chưa đăng nhập | Hiển thị form đăng nhập; không lộ dữ liệu game từ phiên cũ |
| **UI-002** | P1 | Nhập phone/PIN không hợp lệ | Thông báo dễ hiểu ngay trên form, không gửi request sai nếu kiểm tra được client |
| **UI-003** | P0 | Đăng nhập thành công, state ready | Vào màn chơi, tuổi/giai đoạn/ảnh placeholder/4 stats/event/choices đúng DTO |
| **UI-004** | P0 | Chọn choice, xác nhận theo UX đã chốt | Chỉ một request mutation; hiển thị hệ quả từ response server |
| **UI-005** | P0 | Lượt sau đang waiting | Hiện countdown + suy ngẫm + nút Nhật ký; không lộ event tiếp theo |
| **UI-006** | P0 | Countdown đạt 0 rồi gọi lại state | Chỉ hiện event sau khi server xác nhận ready; không tự unlock bằng đồng hồ client |
| **UI-007** | P0 | Mở Nhật ký trong waiting và quay lại | Nhật ký đúng thứ tự, không làm reset cooldown |
| **UI-008** | P0 | Refresh sau khi chọn | Hiện lại `lastConsequence`; không mất journal và trạng thái |
| **UI-009** | P0 | Game ended | Hiện tên/loại kết cục, tuổi kết thúc, chỉ số hiển thị, Nhật ký và Restart |
| **UI-010** | P0 | Bấm Restart sau ended | Sau server commit mới thay UI sang save mới; không tự reset trước |
| **UI-011** | P0 | Nhấn liên tục nút chọn/xác nhận | UI ngăn gửi trùng trong lúc mutation; backend vẫn bảo vệ tuyệt đối |
| **UI-012** | P1 | Đăng xuất | Xóa cache state, về login; back/reload không hiện lại dữ liệu trước |
| **UI-013** | P1 | `journal=[]` | Có empty state dễ hiểu, không lỗi render |
| **UI-014** | P1 | Nội dung sự kiện/journal dài | Tự xuống dòng, không cắt mất nút hành động hoặc gây tràn ngang |
| **UI-015** | P1 | Thay đổi user A → B trên cùng thiết bị | Không lẫn tên, event, journal hay consequence giữa hai account |

### 12.2. Lỗi mạng, session và đồng hồ

| ID | Ưu tiên | Kịch bản | Kết quả mong đợi |
|---|---|---|---|
| **UI-020** | P0 | Timeout ngay sau POST choose; chưa biết server đã commit chưa | UI không gửi hành động mới mù; retry dùng **cùng key** hoặc GET state để đối chiếu |
| **UI-021** | P1 | API `401 UNAUTHORIZED` | Xóa auth/client cache và quay về login với thông báo |
| **UI-022** | P1 | API `403 CSRF_INVALID` | Khôi phục token theo API rồi xử lý retry an toàn; không nhân đôi mutation |
| **UI-023** | P0 | API `409 COOLDOWN_ACTIVE` | Đồng bộ lại trạng thái/thời gian chờ, không mở choice |
| **UI-024** | P0 | API `409 EVENT_MISMATCH` | Lấy lại state, không hiển thị lựa chọn cũ như còn hiệu lực |
| **UI-025** | P1 | API `409 CONCURRENT_MODIFICATION` | Reload state; không cố áp lại choice khác |
| **UI-026** | P1 | Server `500/503` hoặc offline | Hiện lỗi/Retry phù hợp; giữ dữ liệu đã biết không bịa kết quả |
| **UI-027** | P0 | Chỉnh thời gian máy client tiến 24 giờ | Countdown có thể thay đổi hiển thị tạm thời nhưng **không thể mở lượt** nếu backend chưa cho phép |
| **UI-028** | P1 | Tab bị background rồi quay lại | Countdown re-sync theo server khi cần, không tạo nhiều interval rò rỉ |
| **UI-029** | P1 | Request state về sai thứ tự (response cũ đến sau response mới) | Không ghi đè trạng thái mới bằng dữ liệu cũ một cách gây chơi sai |
| **UI-030** | P1 | Màn hình loading, disabled, error | Có trạng thái rõ ràng; không để UI trống vô thời hạn |

### 12.3. Responsive và accessibility

| ID | Ưu tiên | Bối cảnh | Kết quả mong đợi |
|---|---|---|---|
| **UX-001** | P1 | Viewport 360×800 CSS px | Không tràn ngang; nút chọn và chỉ số dùng được |
| **UX-002** | P1 | Viewport 390×844 CSS px | Bố cục mobile dễ đọc; không che nút bởi fixed/footer |
| **UX-003** | P1 | Viewport 768×1024 CSS px | Tablet hiển thị hợp lý, không vỡ grid |
| **UX-004** | P1 | Viewport 1280×800 CSS px | Nội dung có max-width hợp lý, không trải dòng quá dài |
| **UX-005** | P1 | Zoom 200% / font chữ tăng | Nội dung không bị mất hoặc chồng lấn nghiêm trọng |
| **UX-006** | P1 | Dùng bàn phím: Tab, Enter, Escape | Điều hướng và lựa chọn hoạt động, focus dễ nhận biết |
| **UX-007** | P1 | Dùng trình đọc màn hình | Form có label, lỗi có liên kết phù hợp, lựa chọn có tên rõ ràng |
| **UX-008** | P1 | Mở hộp xác nhận choice | Focus đi vào modal, bị giới hạn hợp lý và trở về đúng vị trí sau đóng |
| **UX-009** | P1 | Bật reduced motion | Animation không gây khó chịu hoặc là điều kiện để đọc nội dung |
| **UX-010** | P1 | Thanh chỉ số và nút | Không chỉ phụ thuộc màu; có nhãn và tên accessible |
| **UX-011** | P1 | Countdown cập nhật mỗi giây | Không làm screen reader đọc liên tục gây quá tải |
| **UX-012** | P2 | Kiểm tra contrast và kích thước vùng chạm | Đạt ngưỡng accessibility đã chốt trong tài liệu 05 |

**Tiêu chuẩn tham chiếu:** WCAG 2.2 AA là mục tiêu đề xuất cho các thành phần và tương tác chính; yêu cầu cụ thể và ngoại lệ cần được ghi rõ trong kế hoạch nghiệm thu UI. Công cụ tự động không thay kiểm thử bàn phím/thủ công.

## 13. Cơ sở dữ liệu, migration và phục hồi

| ID | Ưu tiên | Thao tác | Kết quả mong đợi |
|---|---|---|---|
| **DB-001** | P0 | Migration trên PostgreSQL trống | Thành công, tạo đúng bảng/index/check constraints của tài liệu 04 |
| **DB-002** | P0 | Migration trên DB đang chứa fixture save hợp lệ | Không mất save, journal, storyVersion hoặc quan hệ |
| **DB-003** | P0 | Insert hai users cùng `phone_e164` | DB unique chặn trùng |
| **DB-004** | P0 | Insert hai current saves cùng `user_id` | Partial unique index chặn trùng |
| **DB-005** | P0 | Insert health/mind/social ngoài 0–100 | DB constraint ngăn dữ liệu sai |
| **DB-006** | P0 | Insert ended save thiếu ending info hoặc còn currentEventId | DB constraint ngăn trạng thái bất nhất |
| **DB-007** | P0 | Insert duplicate `(save_id, sequence)` journal | DB unique chặn trùng |
| **DB-008** | P0 | Delete/rollback sai trong transaction choose | Không làm mất journal hoặc save cũ |
| **DB-009** | P1 | Truy cập story version không tồn tại/pack thiếu | Không phục hồi bằng random pack mới; trả lỗi và ghi log nội bộ |
| **DB-010** | P1 | Test backup → restore trên database test | Dữ liệu save/journal/session metadata sau restore đúng phạm vi đã được định nghĩa |
| **DB-011** | P1 | Kiểm tra độ dài/giới hạn dữ liệu bất thường | Validation trước DB hoặc DB constraint chặn input nguy hiểm |
| **DB-012** | P1 | Ảnh hưởng migration tới chỉ số money | Kiểu dữ liệu và precision đúng quyết định `DB-D01` đã chốt |

**Chưa chốt backup policy:** RPO/RTO, lịch backup, lưu giữ và xóa dữ liệu phải được chủ dự án phê duyệt trước phát hành công khai; test restore chỉ xác nhận **cơ chế** hoạt động, không tự công bố đã đáp ứng một SLA chưa được định nghĩa.

## 14. Security và quyền riêng tư — release gates

### 14.1. Checklist bắt buộc

- [ ] Không trả raw hidden stats khi ready/waiting, trong error/log/journal; cho phép năm điểm riêng trong `ending` của chủ save đã xác thực.
- [ ] Không trả `hiddenCondition`, `conditions`, `effects`, `nextEventId`, toàn bộ story pack hoặc nội dung event chưa tới giờ.
- [ ] Không lưu PIN rõ; không gửi raw session token trong JSON, URL hoặc localStorage.
- [ ] Chống đoán PIN bằng rate limit có hiệu lực tại mô hình triển khai thực tế.
- [ ] Không thể xem/chọn/restart save của user khác.
- [ ] CSRF/Origin protection hoạt động với cookie session trên các route mutation liên quan.
- [ ] Không thể thao túng stats, cooldown, nextEventId, tuổi hoặc ending qua JSON request.
- [ ] Có `Cache-Control: no-store` cho response cá nhân.
- [ ] Không public raw story JSON nếu file chứa điều kiện/lựa chọn chưa mở.
- [ ] Lỗi HTTP không chứa stack trace, SQL query, env, secrets hoặc PII không cần thiết.
- [ ] Đã rà soát cấu hình HTTPS/cookie/security headers phù hợp staging/production.
- [ ] Không có credential hoặc secret thật trong repository và artifact CI.

### 14.2. Phân biệt test tự động và kiểm tra thủ công

- **Tự động:** API leak checks, session/CSRF, auth bypass, lỗi validation, cache headers, cookie flags, route exposure, race tests.
- **Thủ công:** Review code nhạy cảm, chính sách lưu log, backup/retention, xác minh cấu hình production, bảo vệ tài khoản dựa trên số điện thoại.

**Điều kiện chặn phát hành công khai:** Không có OTP/biện pháp xác minh số và quy trình khôi phục tài khoản được phê duyệt → chỉ nghiệm thu **nội bộ**, không tự đánh dấu “production/public-ready”.

## 15. Hiệu năng, độ ổn định và vận hành

MVP ưu tiên **đúng nghiệp vụ và bảo toàn dữ liệu** trước khi tối ưu hiệu năng. Chưa có SLA được phê duyệt nên không gán tùy ý chỉ tiêu p95/throughput bắt buộc.

### 15.1. Các phép đo cần thực hiện

| ID | Ưu tiên | Bài đo | Tiêu chí |
|---|---|---|---|
| **PR-001** | P1 | Đo latency p50/p95/p99 của GET state trên staging | Có số liệu đo và phương pháp đo; ngưỡng pass sau khi chủ dự án chốt |
| **PR-002** | P1 | Đo latency POST choose với DB thực | Không lỗi dữ liệu; ghi lại p95 và error rate |
| **PR-003** | P1 | Gửi N request GET state song song, N được cấu hình | Không mutation/lộ dữ liệu; thông báo sức chịu tải và giới hạn quan sát |
| **PR-004** | P0 | DB tạm unavailable khi choose | Không có commit dở; API báo lỗi an toàn; có thể khôi phục sau khi DB hoạt động |
| **PR-005** | P1 | Restart server giữa cooldown | Cooldown/save không mất; không phụ thuộc timer trong RAM |
| **PR-006** | P1 | Refresh/nhiều tab trong lúc waiting | Không tạo số request vô hạn; app giữ trạng thái đúng |
| **PR-007** | P1 | Story pack validator fail khi startup/deploy | Không phục vụ story sai; có thông điệp/log cho vận hành |
| **PR-008** | P1 | Kiểm tra log của route nhạy cảm | Có requestId, mã lỗi/timing phù hợp; không chứa PIN/token/hidden stats |

### 15.2. Ngưỡng cần chốt trước nghiệm thu kỹ thuật

- Mục tiêu p95 GET state và POST choose ở staging.
- Lượng user đồng thời/kỳ vọng số request mỗi phút.
- Thời gian downtime chấp nhận được.
- Ngưỡng CPU/RAM/DB connections cho hạ tầng dự kiến.
- Chính sách retry/lỗi tạm thời và cảnh báo vận hành.

Không đánh dấu những hạng mục này **PASS** chỉ vì chưa có ngưỡng; trạng thái đúng là **BLOCKED — CẦN CHỐT** hoặc **MEASURED — NO THRESHOLD**.

## 16. Hành trình E2E bắt buộc

### E2E-01 — Một cuộc đời đến kết thúc muộn (P0)

**Given:** Có story fixture hợp lệ với entry tuổi 6, tuyến nhân quả và late ending; DB test sạch; clock kiểm soát.  
**When:** Tạo tài khoản mới → vào màn chơi → chọn một choice → thấy hệ quả → vào waiting → mở nhật ký → tới thời gian cho phép → chơi tiếp → đi theo tuyến đã định đến late ending.  
**Then:**

1. Người chơi thấy đúng 5 chế độ/màn hình qua quá trình.
2. Từng choice chỉ tác động một lần; nhật ký tăng theo số lượt thành công.
3. Countdown không cho phép vào lượt trước server.
4. Ending type `late` và tuổi chính xác.
5. Chỉ số ẩn không xuất hiện trên UI hoặc API.
6. Refresh ở bất kỳ bước nào không làm lệch pending event/cooldown/journal.

### E2E-02 — Kết thúc sớm và restart (P0)

**Given:** Save đang ở event có lựa chọn làm health về 0.  
**When:** Chọn nhánh đó → xem kết thúc sớm → xem journal → restart.  
**Then:** Có journal lượt cuối, ending `early`, `event=null`, cooldown bị vô hiệu; restart tạo save mới chỉ sau khi backend commit; save/journal cũ còn trong DB.

### E2E-03 — Nhân quả tuổi 18 → 20 (P0)

**Given:** Hai account/test saves có cùng initial state, mỗi account chọn nhánh ví khác nhau.  
**When:** Cho cả hai đến sự kiện tuổi 20 theo story fixture đã xây.  
**Then:** Ít nhất một nội dung/choice/đích chuyển hợp lệ khác nhau được chứng minh là do tag/hidden stat đã thiết kế, không phải do random.

### E2E-04 — Mạng chập chờn khi chọn (P0)

**Given:** Người chơi nhấn một choice; client bị timeout sau khi server có thể đã commit.  
**When:** UI đồng bộ lại hoặc retry cùng Idempotency-Key.  
**Then:** Chỉ một journal record và một lần cộng stats, không có hai cooldown hoặc hai sự kiện khác nhau.

### E2E-05 — Đăng xuất, đổi người dùng, đăng nhập lại (P0)

**Given:** Account A có journal/cooldown; account B có dữ liệu khác.  
**When:** Logout A → login B → logout → login A.  
**Then:** Không rò dữ liệu giữa account; A tiếp tục đúng save và thời gian chờ đã lưu.

### E2E-06 — Lựa chọn ẩn và quyền API (P0)

**Given:** Hai save khác mức wisdom/willpower/karma; một đủ ngưỡng, một chưa.  
**When:** Mở cùng event, kiểm tra choices và thử giả `choiceId` từ account chưa đủ.  
**Then:** Client chưa đủ không thấy choice ẩn; POST giả bị từ chối an toàn, không trả lý do/giá trị ẩn.

### E2E-07 — Lỗi cấu hình story và rollback (P0)

**Given:** Có test-only fixture transition không hợp lệ ở runtime.  
**When:** Gửi choose với event/choice dẫn tới đích không thỏa.  
**Then:** Backend trả lỗi hệ thống an toàn, không thay đổi bất kỳ field nghiệp vụ hoặc journal nào. Fixture lỗi không được deploy sang story production.

## 17. Chỉ tiêu coverage và các quality gates

### 17.1. Điều kiện bắt buộc, không được miễn trừ tự động

- **100% P0 cases được thực thi và PASS**, ngoại trừ test bị BLOCKED do yêu cầu chưa chốt: khi còn BLOCKED P0, **chưa được nghiệm thu MVP**.
- **100% P1 cases được thực thi và PASS** để nghiệm thu chức năng; một ngoại lệ chỉ hợp lệ nếu có chủ dự án chấp thuận bằng văn bản, phân tích rủi ro và thời hạn sửa.
- Không còn lỗi severity **Blocker/Critical**; không có rủi ro mất dữ liệu hoặc lộ bí mật chưa xử lý.
- `typecheck`, `lint`, `story:validate`, `test:unit`, `test:integration`, `test:e2e` (smoke P0), `build` đều chạy thực tế thành công theo các script đã được thiết lập.
- Migration trên DB sạch và nâng cấp từ DB có dữ liệu mẫu chạy thành công.
- Ít nhất một lượt chơi đầu→late ending và một nhánh early ending→restart đã kiểm chứng bằng E2E.
- Không công bố production-ready khi chưa đáp ứng điều kiện phát hành công khai về điện thoại/khôi phục tài khoản.

### 17.2. Mục tiêu coverage code — **[CẦN CHỐT]**

Đề xuất cho MVP (không thay việc test hành vi):

| Thành phần | Mục tiêu tham khảo |
|---|---|
| Các module thuần Game Engine: conditions/effects/transitions | ≥ 90% branch coverage |
| Public DTO mapper, business validation | ≥ 90% branch coverage |
| Các module backend còn lại | ≥ 80% line coverage |
| UI components | Ưu tiên E2E interaction và accessibility; ngưỡng line coverage chốt sau |

Phạm vi tính coverage, cách exclude code sinh tự động và công cụ phải được thống nhất trước khi dùng các con số này làm hard gate. **Không đạt mục tiêu phần trăm nhưng vẫn PASS mọi test quan trọng ≠ tự động cho qua; cần phân tích khoảng trống thực tế.**

### 17.3. Definition of Done theo module

Một module chỉ được coi là hoàn thành khi:

1. Có code và kiểu dữ liệu phù hợp kiến trúc.
2. Có test cho happy path, failure path và ít nhất một boundary/negative case liên quan.
3. Không vượt ranh giới bảo mật hoặc gọi server logic từ client.
4. Có kết quả chạy lint/typecheck/test phù hợp, kèm output hoặc link CI.
5. Được tích hợp qua interface/contract đã thống nhất, không tạo API riêng tùy ý.
6. Có mô tả thay đổi ngắn gọn, các quyết định/giới hạn còn tồn đọng.

## 18. Luồng kiểm thử trong CI/CD và lệnh chuẩn

### 18.1. Chuỗi kiểm tra đề xuất

```text
Pull Request / Merge
  ├─ install dependencies (lockfile)
  ├─ lint + typecheck
  ├─ validate story pack + scenario fixtures
  ├─ unit tests + coverage
  ├─ start isolated PostgreSQL
  ├─ apply migrations + seed test data
  ├─ integration + API contract + concurrency tests
  ├─ frontend production build
  ├─ E2E smoke (Playwright) với app test
  ├─ scan secrets/dependency alerts (nếu đã cấu hình)
  └─ publish sanitized test report + artifacts
```

Nếu một bước P0 fail, pipeline fail; không `continue-on-error` để che kết quả.

### 18.2. Các script mục tiêu

Đề xuất thống nhất tại root repository (khi đã tạo npm workspace theo 02):

```bash
npm ci
npm run lint
npm run typecheck
npm run story:validate
npm run test:unit
npm run test:integration
npm run test:e2e
npm run build
```

**Các lệnh trên là giao ước dự kiến, chưa phải lệnh đã chạy.** Copilot phải bổ sung script thật trong `package.json`, không được tuyên bố đạt nếu script chỉ in `echo success` hoặc trả exit code 0 nhưng không chạy kiểm thử. Nếu kiến trúc đã chốt tên script khác, cập nhật tài liệu 02/07/08 và README đồng bộ.

### 18.3. Cấu trúc test đề xuất

```text
tests/
├── fixtures/
│   ├── stories/             # pack hợp lệ và cố ý lỗi
│   ├── users/               # test accounts giả, không PII thật
│   └── expected/            # snapshots contract đã duyệt
├── unit/
│   ├── conditions/
│   ├── effects/
│   ├── transitions/
│   ├── story-validation/
│   └── public-dto/
├── integration/
│   ├── auth/
│   ├── game-state/
│   ├── choose/
│   ├── idempotency/
│   ├── concurrency/
│   ├── restart/
│   └── migrations/
├── contract/
├── e2e/
│   ├── life-cycle.spec.ts
│   ├── hidden-choice.spec.ts
│   ├── offline-retry.spec.ts
│   └── accessibility.spec.ts
└── reports/                 # gitignored
```

Có thể đặt unit tests gần source (`*.test.ts`) nếu phù hợp kiến trúc đã chốt. **Không nhân đôi hai cây test khiến chạy thiếu hoặc khó bảo trì.**

## 19. Mẫu báo cáo kết quả cho Copilot

Sau mỗi giai đoạn hoặc PR, Copilot cần trả lời theo mẫu:

```md
### Báo cáo kiểm thử — <tên giai đoạn/PR>
- Commit / branch:
- Phạm vi thay đổi:
- Môi trường: local / CI / staging
- Runtime và PostgreSQL version:
- Story fixture/version:
- Lệnh đã chạy (nguyên văn):
- Kết quả thực tế: PASS / FAIL / BLOCKED / NOT RUN
- Số test thực thi / pass / fail / skip:
- P0 còn lỗi:
- P1 còn lỗi:
- Defect IDs và mức độ:
- Bằng chứng: đường dẫn log, report, screenshot (đã loại bí mật)
- Quyết định [CẦN CHỐT] ảnh hưởng tới kết quả:
- Những phần chưa kiểm thử hoặc chưa thể khẳng định:
- Đề xuất bước tiếp theo:
```

**Bắt buộc trung thực:** Nếu chưa cài Playwright, chưa có PostgreSQL thực hoặc không chạy được test, ghi `NOT RUN`/`BLOCKED` và lý do. Không tự điền `PASS` chỉ vì code trông hợp lý.

### 19.1. Định dạng báo lỗi (bug report)

```md
- Bug ID:
- Severity / Priority:
- Môi trường / commit:
- Điều kiện ban đầu / fixture:
- Bước tái hiện:
- Kết quả thực tế:
- Kết quả mong đợi (mã test / tài liệu mục):
- Bằng chứng đã che PII/secrets:
- Phạm vi ảnh hưởng:
- Trạng thái / người xử lý:
- Kết quả retest:
```

Mỗi bug sửa xong cần có **regression test** tương ứng nếu lỗi có thể được tự động hóa.

## 20. Các mốc nghiệm thu theo giai đoạn

| Gate | Điều kiện đạt | Không đạt khi |
|---|---|---|
| **G0 — Quyết định & tài liệu** | Giải quyết các quyết định blocking, schema 03↔04↔06 thống nhất | Có xung đột trực tiếp chưa xử lý về money, auth hoặc story |
| **G1 — Repository/CI** | Cài được, scripts thật, lint/typecheck/build và DB test chạy | Script giả hoặc chưa chạy được migration |
| **G2 — Story & Engine** | Unit GE/SD P0 pass, fixtures có early/late/hidden/causality | Chỉ có hard-coded story trong UI, logic sai boundary |
| **G3 — Auth/DB/API** | AU/AP/TX/DB P0 pass trên PostgreSQL thật | Lộ chỉ số ẩn, race, session bypass, mất dữ liệu |
| **G4 — Frontend** | UI/UX P0+P1 pass, responsive và keyboard tests | Chọn được trước giờ, state sai sau refresh/logout |
| **G5 — E2E/Staging** | 7 luồng E2E bắt buộc pass; smoke/migration/observability đạt | Không có bằng chứng đầu-cuối hoặc lỗi severity cao |
| **G6 — Phê duyệt MVP nội bộ** | Chủ dự án xem demo, nhận báo cáo, không có P0/P1 blocker | Nợ quyết định chặn, test chưa chạy hoặc bug critical |
| **G7 — Phát hành công khai** | Có thêm xác minh phone/recovery, privacy/backup/ops review và các ngưỡng vận hành đã duyệt | Chưa có kiểm soát tài khoản bằng phone phù hợp |

Các gate **G0–G6** dùng cho mục tiêu MVP thử nghiệm nội bộ. **G7 là bước riêng**, không nên đánh đồng với “demo chạy tốt”.

## 21. Quy trình nghiệm thu thủ công của chủ dự án

Sau khi Copilot báo các automated gates đạt, chủ dự án thực hiện theo thứ tự:

1. Tạo tài khoản test hoàn toàn mới; kiểm tra PIN và trạng thái lượt đầu.
2. Đọc một sự kiện, kiểm tra nội dung có thể hiểu và các choice thực sự khác nhau.
3. Chọn một nhánh, đọc hệ quả và xác minh bốn chỉ số hiển thị thay đổi hợp lý.
4. Mở màn chờ và Nhật ký; xác minh thời gian không bị reset do reload.
5. Đi tiếp một chuỗi nhân quả bằng fixture rút ngắn cooldown trong môi trường test.
6. Kiểm tra một nhánh có lựa chọn ẩn, một kết thúc sớm và một kết thúc muộn.
7. Mở nhật ký sau ending; restart và xác minh một cuộc đời mới.
8. Xem bản chạy trên màn hình điện thoại và desktop, thao tác bàn phím cơ bản.
9. Xem báo cáo P0/P1, bug tồn đọng, rủi ro tài khoản và quyết định chưa chốt.
10. Ký kết quả: **ĐẠT MVP NỘI BỘ**, **ĐẠT CÓ ĐIỀU KIỆN** hoặc **CHƯA ĐẠT**; không dùng từ “phát hành công khai” nếu chưa đạt G7.

### 21.1. Biên bản nghiệm thu rút gọn

```md
# BIÊN BẢN NGHIỆM THU — LIFE CHOICE GAME
Ngày:
Phiên bản / commit:
Môi trường kiểm tra:
Story pack version:
Các gate đã đạt:
P0 PASS / total:
P1 PASS / total:
Số defect còn mở theo severity:
Các yêu cầu chưa quyết định:
Kết quả demo thủ công:
Phạm vi chấp thuận: MVP nội bộ / staging / public
Kết luận: ĐẠT / ĐẠT CÓ ĐIỀU KIỆN / CHƯA ĐẠT
Điều kiện kèm theo / người phê duyệt:
```

## 22. Các quyết định cần chốt trước khi đóng test plan

| Mã | Quyết định | Trạng thái / ảnh hưởng đến kiểm thử |
|---|---|---|
| **QA-D01** | Tuổi/stats khởi tạo (03-D01/D02; 04-DB-D05) | Chốt trước khi assert các giá trị cụ thể ở GE-001/006 |
| **QA-D02** | Money nguyên/decimal và giới hạn (04-DB-D01; 06) | Chốt trước migration, schema validator và DB-012 |
| **QA-D03** | Session TTL, CSRF, idempotency TTL (04-DB-D02/03/04) | Chốt trước auth/tx contract tests |
| **QA-D04** | Ngưỡng ẩn, ending, restart archive (03-D04/D06/D07) | Chốt fixture và ending/restart expectations |
| **QA-D05** | Danh sách routes/API bổ sung (04-DB-D04) | Chốt trước AU-016/AP-016 và UI auth refresh |
| **QA-D06** | Breakpoints, xác nhận choice, accessibility target (05) | Chốt trước visual/a11y acceptance |
| **QA-D07** | Ngưỡng p95/throughput, backup RPO/RTO | Chốt trước performance/public release gate |
| **QA-D08** | Xác minh phone, khôi phục PIN, quyền riêng tư cho phát hành công khai | Chốt trước G7; nếu chưa có, chỉ MVP nội bộ |
| **QA-D09** | Ngưỡng coverage và quy tắc ngoại lệ P1 | Chốt trước đặt hard gate CI |
| **QA-D10** | Phạm vi xem lịch sử cuộc đời cũ: DB lưu nhưng MVP chưa có API | Không viết E2E xem nhiều cuộc đời cho đến khi mở scope |

**Điểm phải đồng bộ ngay trước khi code:** Tài liệu 06 hiện cho phép `number` trong delta, còn 04 đề xuất money/integer. Không gán PASS cho validator đã tự thắt kiểu; trước tiên cần phê duyệt QA-D02 rồi cập nhật 03/04/06 và tests cùng lúc.

## 23. Hướng dẫn trực tiếp dành cho GitHub Copilot

1. Đọc `README.md`, `docs/03_GAME_ENGINE_SPEC.md`, `docs/04_DATABASE_API_SPEC.md`, `docs/05_UI_UX_SPEC.md` và `docs/06_STORY_DATA_SPEC.md` trước khi viết test.
2. Lập **traceability matrix** ánh xạ requirement → testcase ID → file test → kết quả thực tế. Không xóa test P0 vì khó làm.
3. Tạo fixture story test độc lập, hợp lệ theo schema 06 và có đường đi tới early/late ending.
4. Tạo unit tests trước cho condition/effects/transition/DTO mappers; đặc biệt kiểm tra mốc `0`, `null`, boundary time và tags.
5. Tạo integration tests với PostgreSQL thật cho session, CSRF, transaction, idempotency và concurrency.
6. Tạo E2E Playwright cho luồng chơi chính, retry, nhật ký, cooldown, ending và restart.
7. Không sửa production code chỉ để cho test pass bằng cách bỏ qua auth, bỏ cooldown, vô hiệu validator hoặc hardcode fixture.
8. Với vấn đề chưa được chốt, ghi `BLOCKED (decision)`; có thể đề xuất phương án cụ thể, **không tự xem đề xuất là quyết định**.
9. Mọi lần sửa bug phải thêm regression test trước khi báo hoàn tất.
10. Sau mỗi giai đoạn, cung cấp lệnh đã chạy và số liệu test thật, phân loại PASS/FAIL/BLOCKED/NOT RUN như mục 19.

### Prompt giao việc gợi ý (sử dụng sau khi khóa quyết định)

> Đọc `README.md` và toàn bộ tài liệu trong `docs/`, đặc biệt `07_TESTING_ACCEPTANCE.md`. Hãy tạo test infrastructure và test fixtures theo kiến trúc đã chốt. Triển khai test P0 theo thứ tự: Story/Engine → Auth/API/DB → Transaction/Concurrency → UI/E2E. Chỉ viết code và test nằm trong phạm vi giai đoạn được giao. Không giả lập kết quả pass. Chạy các script kiểm thử thực tế và báo cáo số test pass/fail/blocked cùng defect IDs. Nếu thấy yêu cầu mâu thuẫn hoặc chưa chốt, nêu vấn đề thay vì tự thay đổi đặc tả.

## 24. Checklist chốt tài liệu số 07

- [x] Có chiến lược kiểm thử theo từng tầng, phân biệt mock và PostgreSQL thực.
- [x] Có test case cụ thể cho Game Engine, state, effects, tags, nhân quả, cooldown và ending.
- [x] Có test case cụ thể cho login, session, CSRF, quyền truy cập và giới hạn PIN.
- [x] Có test case cho public DTO và điều kiện không lộ chỉ số ẩn.
- [x] Có test case transaction, idempotency và concurrency có thể tái hiện.
- [x] Có test case validator, story version và rollback khi chuyển sự kiện lỗi.
- [x] Có test case 5 màn hình, responsive, accessibility và lỗi mạng.
- [x] Có luồng E2E đi trọn một cuộc đời, ending sớm và restart.
- [x] Có quality gates, checklist nghiệm thu và mẫu báo cáo Copilot.
- [x] Các quyết định còn thiếu được đánh dấu `[CẦN CHỐT]`.
- [ ] **Chưa thực thi test** — cần có code/app, môi trường test và fixtures.
- [ ] **Chưa có kết quả nghiệm thu** — chỉ có thể đánh giá sau khi chạy test và review.

---

**Kết luận:** `07_TESTING_ACCEPTANCE.md` quy định **cách xác minh sản phẩm**, không tự chứng minh sản phẩm đã hoàn thành. Copilot chỉ được tuyên bố “đạt nghiệm thu” sau khi có kết quả kiểm thử thực tế, quyết định blocking đã được xử lý và chủ dự án xác nhận phạm vi phát hành.
