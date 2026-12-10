# LIFE CHOICE GAME — PROJECT HANDBOOK

> **Sổ tay dự án dành cho chủ dự án, lập trình viên, người viết kịch bản, kiểm thử viên và thành viên mới.**  
> **Phiên bản:** 0.1 — 10/12/2026  
> **Căn cứ:** Bộ 8 đặc tả V2 ngày 10/12/2026 và `DECISIONS.md` trong gói `LIFE_CHOICE_GAME_DOCS_V2_2026-12-10.zip`.  
> **Trạng thái:** Tài liệu định hướng / onboarding. **Chưa chứng minh có mã nguồn, bản chạy, migrations hay test tự động.**  
> **Nguyên tắc:** Handbook giải thích *bức tranh tổng thể và cách làm việc*; tài liệu 01–08 là nguồn chi tiết chuyên môn. Không dùng nội dung minh họa ở đây để thay thế quyết định chưa được duyệt.

---

## Cách đọc nhanh

| Bạn là ai? | Đọc trong tài liệu này | Đọc sâu hơn |
|---|---|---|
| Người mới tham gia | Chương 1–4, 7–10 | Tài liệu 01, 02, 08 |
| Frontend developer | Chương 3, 5, 6, 8, 9 | Tài liệu 05 + phần Public DTO trong 04 |
| Backend developer | Chương 3–6, 8, 9 | Tài liệu 02, 03, 04, 06, 07 |
| Người viết kịch bản | Chương 2, 3, 5, 8 | Tài liệu 06 + luật điều kiện trong 03 |
| QA/tester | Chương 3–6, 8, 9 | Tài liệu 07 + hợp đồng 04 |
| Chủ dự án | Toàn bộ, đặc biệt 7–11 | `DECISIONS.md` |

**Khởi đầu một người mới trong 15 phút:** đọc Tóm tắt dự án → Sơ đồ hệ thống → Vòng đời một lựa chọn → Trạng thái & phạm vi → Quy trình Git → đọc đúng đặc tả liên quan đến nhiệm vụ được giao. Không cần đọc toàn bộ 9 file trước khi nhận nhiệm vụ nhỏ.

## 1. Tổng quan dự án

### 1.1. Sản phẩm là gì?

**Life Choice Game (Ngã Rẽ Cuộc Đời)** là web game mô phỏng một cuộc đời thông qua các sự kiện và lựa chọn ở những giai đoạn tuổi khác nhau. Nhân vật khởi đầu với một nền tảng **Nhân cá nhân** và **Duyên gia đình**; các lựa chọn làm thay đổi tình trạng sống, phẩm chất và nhân quả; người chơi có thể nhìn lại hành động cũ qua **Nhật ký / Chiêm nghiệm**; cuộc đời đi tới kết thúc sớm hoặc muộn theo kịch bản và trạng thái.

Trải nghiệm chủ đạo là **đọc – suy nghĩ – lựa chọn – chấp nhận hệ quả – chờ lượt – hồi tưởng – đi tiếp**. Đây là mô hình game có tính triết lý/kể chuyện; các điểm phước, nghiệp là cơ chế mô phỏng trong thế giới game, không phải phép đo đạo đức hoặc bằng chứng cho quy luật nhân quả ngoài đời thực.

### 1.2. Mục tiêu của phiên bản MVP

MVP cần chứng minh được một hành trình **chơi được từ lúc tạo cuộc đời tới kết thúc**, có lưu tiến trình, điều kiện lựa chọn, hiệu ứng được xử lý phía server, thời gian chờ, nhật ký, một số chiêm nghiệm mở muộn và bảng tổng kết. **Chưa có quyết định chính thức về số sự kiện sản xuất**; có thể sử dụng một fixture ngắn để kiểm nghiệm luật trước khi viết nhiều tuyến truyện.

Không thuộc MVP mặc định: multiplayer, chat, shop/thanh toán, CMS biên tập trực tuyến, AI sinh truyện khi chơi, sinh ngẫu nhiên sự kiện / `nextEventRules`, microservices hoặc ứng dụng native riêng. Xem 01 và 02.

### 1.3. Ranh giới sản phẩm

- **Frontend** kể chuyện, hiển thị bốn chỉ số đời sống, trạng thái chờ, Nhật ký và điểm tổng kết khi kết thúc.
- **Backend** quyết định luật chơi, quyền truy cập, thời gian, điều kiện, lựa chọn, hậu quả và lưu trữ.
- **Story pack** là nguồn khai báo câu chuyện riêng của backend, có phiên bản và bộ kiểm tra.
- **Database** lưu phiên đăng nhập, cuộc đời, lựa chọn, chiêm nghiệm và tính nhất quán của giao dịch.

## 2. Ngôn ngữ chung và quy tắc thiết kế đã duyệt

### 2.1. Nhân – Duyên – Quả – Chiêm nghiệm

- **Nhân cá nhân:** nền tảng và hành động của chính nhân vật, bao gồm các chỉ số nhân quả/phẩm chất.
- **Duyên gia đình:** môi trường nuôi dưỡng, quan hệ, nguồn lực và cơ hội; không đồng nhất gia đình khó khăn với nghiệp xấu của trẻ.
- **Quả:** kết quả của **lựa chọn + trạng thái nhân vật + điều kiện/kịch bản + duyên**. Không có phép cộng điểm đơn giản `karma - burden`.
- **Chiêm nghiệm:** hiệu ứng áp dụng **ngay** trong giao dịch chọn; người chơi **nhận ra muộn**, theo *tháng tuổi trong truyện*, qua mục Nhật ký đã mở khóa. Mở lại không áp dụng hiệu ứng thêm lần nữa.

**Khởi tạo được duyệt:** mỗi cuộc đời chọn và lưu **một hồ sơ Nhân trong 3 hồ sơ** và **một hồ sơ Duyên trong 3 hồ sơ**, tạo **9 tổ hợp có thể có**. Tên, điểm cụ thể, xác suất/trọng số và lời mở đầu vẫn chưa duyệt.

### 2.2. Hệ chỉ số

| Nhóm | Trường | Miền/hiển thị |
|---|---|---|
| Đời sống | `health`, `money`, `mind`, `social` | Công khai khi đang chơi. `money` là điểm nguyên **có thể âm**; giới hạn cụ thể các chỉ số đời sống theo 03/04 khi chốt. |
| Phẩm chất | `morality`, `wisdom`, `willpower` | Ba chỉ số nguyên **độc lập 0–100**, ẩn khi còn sống. |
| Nhân quả | `karma`, `burden` | Hai chỉ số nguyên **độc lập 0–1000**, ẩn khi còn sống; không triệt tiêu nhau. |
| Duyên gia đình | `familyContext`, profile ID/version/snapshot/tags theo schema | Lưu server-side; chỉ hiển thị lời dẫn/bối cảnh đã biên tập. |
| Trạng thái truyện | `storyAgeMonths`, event ID, tags, storyVersion, cooldown, ending | Server quyết định; không suy đoán từ browser. |

**Bỏ `composure`:** không đổi tên trực tiếp thành `willpower`. Khi cần mô tả bình tĩnh, sử dụng ngữ cảnh và tổ hợp `mind`, `wisdom`, `willpower` theo kịch bản phù hợp. Các ví dụ V1 còn xuất hiện trong đặc tả là tham khảo lịch sử, không được dùng như hợp đồng thực thi V2.

**Tại kết thúc cuộc đời:** chỉ chủ cuộc đời đã xác thực được thấy **5 điểm số ẩn** (`karma`, `burden`, `morality`, `wisdom`, `willpower`) cùng các sự kiện nổi bật. Khi còn sống, chiêm nghiệm chỉ hiển thị **xu hướng chữ + lời bình**, không trả điểm thô.

### 2.3. Quy tắc game đã định hướng

- Story Schema **2.0**, `ageMonths` là tuổi truyện trong event; giao diện có thể hiển thị `floor(storyAgeMonths / 12)`.
- `burden` tác động **theo điều kiện kịch bản**, không tự phát sinh biến cố ngẫu nhiên khi đạt điểm cao.
- Mỗi lựa chọn trỏ tới `nextEventId` tường minh; chưa có `nextEventRules` trong MVP.
- Cooldown được tính bằng thời gian thực của server, **độc lập** với tháng tuổi truyện.
- Thao tác chọn được ghi **nguyên tử**, chống gửi trùng và cạnh tranh request.
- Nhật ký gắn với cuộc đời; chiêm nghiệm có các trạng thái `none`, `locked`, `available`, `viewed`.

## 3. Hành trình người chơi và các màn hình

### 3.1. Luồng người chơi ở mức tổng thể

```mermaid
flowchart TD
  A[Đăng nhập / Đăng ký] --> B[Đọc trạng thái cuộc đời từ server]
  B --> C{Có save hiện tại?}
  C -->|Chưa có| D[Tạo cuộc đời: 1 Nhân + 1 Duyên]
  D --> E[Lời mở đầu cuộc đời]
  E --> F[Trạng thái sẵn sàng]
  C -->|Có| G{Trạng thái server?}
  G -->|ready| F
  G -->|waiting| H[Màn chờ lượt]
  G -->|ended| I[Màn kết thúc]
  F --> J[Đọc sự kiện và chọn]
  J --> K[Backend áp dụng hiệu ứng + ghi Nhật ký]
  K --> L{Đã kết thúc?}
  L -->|Có| I
  L -->|Chưa| H
  H -->|Đủ thời gian| B
  H --> M[Nhật ký]
  F --> M
  I --> M
  M --> N{Chiêm nghiệm đã mở?}
  N -->|Có| O[Đọc xu hướng + lời bình]
  N -->|Chưa| P[Biểu tượng khóa / không tiết lộ]
  O --> B
  P --> B
  I --> Q[Bắt đầu cuộc đời mới]
  Q --> D
```

Lược đồ phản ánh nghiệp vụ, không cam kết mọi màn là một URL riêng. Tài liệu 05 là nguồn quyết định chi tiết về UI.

### 3.2. Bản đồ màn hình

| Màn hình / trạng thái | Mục đích | Nguồn dữ liệu |
|---|---|---|
| Đăng nhập / Đăng ký (`/login`) | Số điện thoại + PIN 4–6 số | Auth API / phiên |
| Mở đầu cuộc đời | Lời dẫn phù hợp Nhân–Duyên đã chọn, không lộ hồ sơ nội bộ | Game state / introduction đã lọc |
| Sự kiện (`/game`) | Tuổi, 4 chỉ số công khai, sự kiện và các lựa chọn được phép | `status=ready` |
| Chờ lượt (`/waiting`) | Đồng hồ server, dư âm, truy cập Nhật ký | `status=waiting` |
| Nhật ký (`/journal`) | Lịch sử lựa chọn, khóa chiêm nghiệm, mở nội dung được phép | Journal / Reflection API |
| Kết thúc (`/ending`) | Câu chuyện kết cục, 5 điểm ẩn, một số dấu mốc, restart | `status=ended`, quyền chủ save |

**Lưu ý:** Có **5 route/chế độ chính** theo tài liệu 05; **mở đầu cuộc đời là một trải nghiệm bổ sung**, không nhất thiết là route thứ sáu. Một lựa chọn thành công có thể dẫn về `ready`, `waiting` hoặc `ended`; frontend phải dựa vào trạng thái server.

### 3.3. Quy tắc bảo vệ trải nghiệm

- Không gửi `effects`, điều kiện lựa chọn ẩn, `nextEventId`, preset raw hoặc điểm ẩn xuống browser khi đang sống.
- Khi nhấn khóa ở mục chưa đủ tuổi: chỉ hiển thị nội dung không tiết lộ; API không trả `trends/commentary`.
- Khi chiêm nghiệm đã mở: chỉ có mô tả định tính, không có delta `+/-` bằng số.
- Khi kết thúc: chỉ cung cấp tổng kết số cho **đúng chủ save**; tránh để cache hoặc lịch sử trình duyệt rò rỉ khi logout.
- UI không tự tính số dư, chỉnh đồng hồ, cộng chỉ số hay chọn nhánh truyện.

## 4. Kiến trúc và ranh giới trách nhiệm

### 4.1. Sơ đồ thành phần

```mermaid
flowchart LR
  U[Người chơi] --> FE[React Web — Mobile First]
  FE -->|HTTPS + cookie| API[Express REST API]
  API --> AU[Auth / Session]
  API --> GS[Game Application Service]
  API --> DTO[Public DTO Mapper]
  GS --> GE[Pure Game Engine]
  GS --> OS[Origin Selector]
  GS --> RS[Reflection Service]
  GS --> SR[Story Loader / Validator]
  GS --> REP[Repositories / Transaction]
  AU --> REP
  RS --> REP
  OS --> SR
  SR --> ST[(Private Story Pack v2)]
  REP --> DB[(PostgreSQL)]
  DTO --> FE
```

**Tài liệu chủ sở hữu:** kiến trúc/mô-đun tại `02_SYSTEM_ARCHITECTURE.md`; luật máy trạng thái tại `03_GAME_ENGINE_SPEC.md`; API/DB tại `04_DATABASE_API_SPEC.md`.

### 4.2. Stack kỹ thuật — **định hướng, chưa duyệt chính thức toàn bộ**

| Thành phần | Đề xuất hiện có trong tài liệu 02 |
|---|---|
| Frontend | React + Vite + TypeScript + React Router + TailwindCSS |
| Backend | Node.js LTS + Express + TypeScript |
| Database | PostgreSQL + Prisma |
| Dữ liệu và validation | Zod cho API; JSON Schema + Ajv cho story |
| Xác thực | Argon2id cho PIN, opaque session trong cookie HttpOnly, CSRF |
| Kiểm thử | Vitest, Supertest, Playwright |
| Quản lý mã nguồn | Git + GitHub; CI dự kiến GitHub Actions |

Chủ dự án cần **chốt stack (AR-D01)** trước khi khóa packages và bắt đầu triển khai phụ thuộc. Không tự tuyên bố một thư viện/phiên bản đã được cài đặt.

### 4.3. Luồng xử lý một lựa chọn

```mermaid
sequenceDiagram
  participant P as Người chơi
  participant FE as Frontend
  participant API as Auth/API
  participant S as Game Service
  participant E as Game Engine
  participant DB as PostgreSQL
  P->>FE: Chọn phương án
  FE->>API: POST /api/game/choose (eventId, choiceId, idempotency key)
  API->>S: Xác thực phiên, payload, CSRF
  S->>DB: Transaction + khóa save
  S->>E: Kiểm tra điều kiện, tính hệ quả (thuần)
  E-->>S: State mới / journal / reflection / ending
  S->>DB: Lưu atomically, cooldown, idempotency
  DB-->>S: Commit
  S-->>API: Public DTO đã lọc
  API-->>FE: ready / waiting / ended
  FE-->>P: Hiển thị kết quả server trả
```

Các nhánh lỗi (hết lượt chưa đủ thời gian, lựa chọn không hợp lệ, request trùng, phiên hết hạn, kịch bản hỏng) do 03, 04, 07 quy định; không được xử lý bằng việc cộng điểm ở frontend.

## 5. Dữ liệu và giao diện API

### 5.1. Các thực thể cốt lõi

| Thực thể | Chức năng | Tham chiếu |
|---|---|---|
| `users` | Tài khoản theo số điện thoại chuẩn hóa | 04 |
| `auth_sessions` | Phiên đăng nhập có thể thu hồi | 04 |
| `game_saves` | Một cuộc đời với trạng thái, profile snapshot, phiên bản story và chỉ số | 03, 04 |
| `journal_entries` | Bản ghi lựa chọn theo thứ tự, phục vụ hồi tưởng và kết thúc | 04 |
| `reflection_entries` | Xu hướng/lời bình, tháng mở khóa, đã xem | 04, 06 |
| `idempotency_records` | Ngăn xử lý lặp một request hợp lệ | 04 |
| Story manifest/events & profiles | Dữ liệu biên tập v2, chỉ nạp phía server | 06 |

**Quan hệ khái niệm:** `User 1—N GameSave`; mỗi save có `N JournalEntry`; một journal có thể có `0..1 ReflectionEntry`; save lưu ảnh chụp hồ sơ Nhân/Duyên và storyVersion để các lần chơi đã tạo không bị thay đổi khi sửa nội dung sau này. Mô hình chính thức, khóa/indices và migration xem **04**.

### 5.2. Các endpoint dự kiến

| Endpoint | Mục đích | Đặc biệt lưu ý |
|---|---|---|
| `POST /api/auth/login-or-register` | Tạo tài khoản/đăng nhập | Phone+PIN, giới hạn thử sai, bảo vệ session |
| `GET /api/auth/me` | Kiểm tra phiên | Không gửi bí mật |
| `POST /api/auth/logout` | Thu hồi phiên | CSRF theo chính sách 04 |
| `GET /api/game/state` | Lấy trạng thái cuộc đời | DTO `ready / waiting / ended`, lọc dữ liệu ẩn |
| `POST /api/game/choose` | Xác nhận lựa chọn | Transaction, idempotency, cooldown |
| `POST /api/game/restart` | Bắt đầu cuộc đời mới | Lưu lịch sử, chọn lại profile một lần |
| `GET /api/journal/reflections/:journalEntryId` | Đọc chiêm nghiệm được mở | Chỉ chủ save, kiểm tra tuổi truyện |
| `GET /api/health` | Kiểm tra sống của dịch vụ | Không chứa dữ liệu nhạy cảm |

Danh sách trên là **thiết kế**, chưa chứng minh các endpoint đã tồn tại. Phần response/error, tên trường và trạng thái chính thức xem `04_DATABASE_API_SPEC.md`; endpoint reflection vẫn có chi tiết mã lỗi cần thống nhất.

### 5.3. Story Schema 2.0

- Manifest khai báo schema/story version và event đầu; dữ liệu events lưu riêng trên backend.
- Event có `ageMonths`, nội dung, điều kiện, ending flag và choices.
- Choice có lời chọn, hệ quả, hiệu ứng, cooldown, `nextEventId` và `reflection` hoặc `null`.
- Effect có các delta số nguyên, tags, chỉ số phẩm chất và nhân quả; định nghĩa chi tiết tại 06.
- Reflection ghi số **tháng tuổi kể từ sự kiện** tới lúc mở, kèm danh sách xu hướng bằng chữ và đoạn bình luận.
- Loader/validator phải phát hiện schema lỗi, tham chiếu event không tồn tại, vòng lặp tuổi sai, điều kiện không hỗ trợ, dữ liệu ngoài giới hạn và nội dung có nguy cơ lộ bí mật.

**Quan trọng:** Story Schema 2.0 là quyết định đã chốt nhưng JSON Schema **thực thi**, fixture đầy đủ cho 9 tổ hợp và migration vẫn chưa có bằng chứng được tạo/chạy.

## 6. Chất lượng, bảo mật và các tình huống rủi ro

### 6.1. Những bất biến không được vi phạm

1. Không tiết lộ hidden stats, điều kiện ẩn hay raw story trong DTO khi game còn sống.
2. Mỗi lựa chọn hợp lệ chỉ áp dụng hậu quả **một lần** dù gửi lại hoặc bấm liên tục.
3. Cooldown chỉ do server quyết định; client chỉ hiển thị và yêu cầu đồng bộ.
4. Reflection chỉ mở khi `storyAgeMonths` đạt ngưỡng; đọc không cộng điểm.
5. Restart giữ lịch sử cuộc đời cũ; không tạo hai current saves cho một người.
6. Save gắn version/snapshot: đổi story hoặc preset mới không âm thầm sửa quá khứ.
7. Ending chỉ công khai 5 điểm ẩn cho người sở hữu cuộc đời đó.

### 6.2. Chiến lược kiểm thử

| Tầng | Cần xác minh |
|---|---|
| Unit Game Engine | Điều kiện, effects, giới hạn, ending, Nhân–Duyên, chuyển tháng tuổi |
| Story validator | Schema 2.0, IDs, tags, graph, fixture 9 tổ hợp |
| API / Integration | Session, CSRF, DB transaction, row lock, idempotency, quyền đọc reflection/ending |
| Frontend/E2E | Login → khởi tạo → chọn → chờ → Nhật ký → chiêm nghiệm → ending → restart |
| Phi chức năng | Responsive mobile, keyboard/accessibility, lỗi mạng, security, triển khai |

Tài liệu **07** có ma trận kiểm thử chi tiết, nhiều test ID và các quality gate. **Đó là kế hoạch kiểm thử, không phải báo cáo đã chạy**. Không ghi “đã kiểm thử” nếu chưa có lệnh, log, kết quả và ngày thực hiện.

### 6.3. Điều kiện phát hành

- Bản **MVP nội bộ** có thể kiểm tra bằng dữ liệu giả, tài khoản thử nghiệm và hạ tầng được bảo vệ.
- **Không công bố rộng rãi** chỉ dựa trên cơ chế phone+PIN chưa xác minh quyền sở hữu số điện thoại. Cần giải quyết OTP hoặc biện pháp xác thực tương đương và khôi phục tài khoản, cùng các release gate khác trong 02/04/07.
- Không commit `.env`, token thật, PIN thật, database dump có thông tin cá nhân hoặc khóa bí mật lên Git.

## 7. Tình trạng dự án và quyết định còn mở

### 7.1. Tình trạng tại ngày 10/12/2026

| Hạng mục | Trạng thái có thể xác nhận từ tài liệu cung cấp |
|---|---|
| Đặc tả 01–08 V2 | **Đã soạn / hợp nhất** theo DEC-001…DEC-013 |
| `DECISIONS.md` | **Đã có** danh sách quyết định và các OPEN |
| Tổng quan onboarding | **Đã soạn bản Handbook này** |
| Mã nguồn frontend / backend | **Chưa được cung cấp hoặc kiểm tra trong đợt lập Handbook** |
| JSON Schema validator chạy được | **Chưa được xác minh** |
| Database, Prisma migration | **Chưa được xác minh** |
| API, E2E, CI, deploy | **Chưa được xác minh** |
| Git repository / URL GitHub | **Chưa được cung cấp/xác minh** |

Đây là trạng thái **bằng chứng tại thời điểm viết tài liệu**, không phải lời khẳng định rằng không có mã nguồn ở thiết bị của chủ dự án.

### 7.2. Danh sách quyết định còn mở, tác động đến thi công

| Mã | Câu hỏi cần khóa | Ảnh hưởng |
|---|---|---|
| OPEN-01 | Tên/điểm/nội dung 3 hồ sơ Nhân và 3 hồ sơ Duyên | Seed, Story, UI mở đầu |
| OPEN-02 | Cách chọn hồ sơ: đều hay có trọng số; test tái lập | Origin Selector & tests |
| OPEN-03 | Tuổi khởi tạo, tuổi kết thúc, giá trị chỉ số đời sống ban đầu | Game Engine, Story Fixtures, UX |
| OPEN-04 | Quy tắc clamp/báo lỗi và tiêu hao karma | Engine/validator/tests |
| OPEN-05 | JSON Schema 2.0 máy đọc được và fixtures đầy đủ | Story loader / CI |
| OPEN-06 | Reflection khi kết thúc sớm, highlights cuối đời | Backend/UI/QA |
| OPEN-07 | Có save/database đời cũ cần migration không | Prisma/migration strategy |
| OPEN-08 | OTP, session TTL, idempotency retention, story archive | Bảo mật/phát hành |
| OPEN-09 | Nội dung UI mở đầu và privacy ending | UX/API |
| AR-D01 | Chính thức duyệt tech stack định hướng trong 02 | Khởi tạo workspace/packages |

**Không tự lấy các giá trị minh họa trong tài liệu 06 hoặc 09–13 làm mặc định sản xuất.** Khi chốt mục mở: cập nhật `DECISIONS.md` trước, cập nhật file chuyên môn chịu trách nhiệm, thay test/fixture, sau đó mới code.

## 8. Kế hoạch triển khai theo chặng (không phải lịch cam kết)

Đây là lộ trình **đề xuất ở tài liệu 08**, với gate rõ ràng. Mỗi giai đoạn chỉ coi là xong khi có đầu ra và bằng chứng test; không dựa vào việc Copilot trả lời “đã xong”.

| Gate | Giai đoạn | Đầu ra mong đợi | Kiểm tra để qua gate |
|---|---|---|---|
| G0 | Khóa quyết định | `DECISIONS.md` phù hợp 01–08, quyết định chặn code được giải quyết | Không còn mâu thuẫn ngăn triển khai |
| G1 | Workspace & Git | Monorepo, scripts, env examples, repo Git | Cài và chạy scripts tối thiểu |
| G2 | Story Data & Validator | JSON Schema 2.0, loader, fixtures, validator | Fixture hợp lệ pass, fixture lỗi fail đúng |
| G3 | Database/Auth | Prisma, migration, API auth, public contract | Migration + auth/session integration tests |
| G4 | Pure Game Engine | Điều kiện, effects, ending, nhân/duyên, chiêm nghiệm | Unit tests từ 03/07 đạt |
| G5 | Application API | State, choose, restart, journal/reflection | API tests; concurrent choose an toàn |
| G6 | React UI | Các route, intro, Nhật ký và kết thúc | Manual UX + E2E trọng yếu |
| G7 | Hệ thống tích hợp | E2E, CI, security fixes, logs | Chạy bộ test nghiệm thu 07 |
| G8 | MVP nội bộ | Bản thử, hướng dẫn sử dụng, biên bản chấp nhận | Chủ dự án chơi thử và duyệt nội bộ |

**Gợi ý để tránh “đặc tả mãi”:** ở mỗi gate tạo một lát cắt chạy được với fixture nhỏ. Ưu tiên chứng minh chu trình lựa chọn → DB commit → Nhật ký → mở chiêm nghiệm trước khi viết số lượng lớn sự kiện. Không mở rộng chức năng mới khi đường đi tối thiểu còn lỗi.

## 9. Quy trình làm việc nhóm và Git

### 9.1. Một nhiệm vụ được xử lý như thế nào?

```mermaid
flowchart LR
  I[Issue: mục tiêu + tiêu chí đạt] --> B[Nhánh feature/...]
  B --> C[Code + cập nhật tests/docs liên quan]
  C --> T[Chạy test & tự kiểm tra]
  T --> PR[Pull Request + mô tả thay đổi]
  PR --> R[Review: người còn lại hoặc chủ dự án]
  R --> M[Merge vào main]
  M --> D[Chạy CI / smoke test]
```

Khi chỉ một người: vẫn nên tạo commit nhỏ có ý nghĩa và chạy test. Khi có 2+ người: ưu tiên nhánh riêng + PR; không cùng sửa trực tiếp `main` đối với thay đổi lớn.

### 9.2. Quy ước ngắn gọn

- **Repository:** một GitHub repository **private** cho tài liệu và code; không tạo repository thứ hai chỉ cho tài liệu trừ khi có lý do rõ ràng.
- **Nhánh:** `main` là nhánh ổn định; ví dụ `feature/story-validator`, `feature/reflection-ui`, `fix/duplicate-choice`, `docs/handbook`.
- **Commit:** viết mô tả thay đổi, ví dụ `docs: explain reflection lifecycle`, `feat: validate story schema v2`.
- **Issue:** có mục tiêu, file liên quan, link đặc tả, điều kiện nghiệm thu, người phụ trách, trạng thái.
- **Pull Request:** ghi `What`, `Why`, `Docs`, `Tests`, `Risks`, ảnh UI nếu có.
- **Review:** người kiểm tra chú ý contract/frontend leakage, dữ liệu ẩn, concurrency, storyVersion, điều kiện tuổi.
- **Definition of Done:** code chạy + test liên quan pass + cập nhật docs nếu thay luật + có người review/được chủ dự án duyệt.

### 9.3. Ví dụ phân công cho hai người

| Vai trò | Công việc phù hợp | Điểm cần phối hợp |
|---|---|---|
| Người A — Backend & Game Engine | DB, auth, loader/schema, luật, choose, reflection service | Chốt DTO và event fixtures trước |
| Người B — Frontend & Story UX | Routes, intro, game/waiting/journal/ending, responsive, copy | Không tự tính chỉ số hoặc dùng raw story |
| Chủ dự án | Nội dung, luật nhân–duyên, phạm vi, nghiệm thu | Phê duyệt quyết định / PR ảnh hưởng gameplay |

Một người có thể kiêm nhiều vai trò; đây là cách chia đề xuất, **không phải phân công đã được chốt**.

### 9.4. Các bước Git lần đầu (VS Code, không cần dòng lệnh)

1. Đặt `README.md`, `docs/PROJECT_HANDBOOK.md`, `docs/DECISIONS.md` và tám tài liệu gốc đã hợp nhất vào thư mục dự án. Không đưa 09–13 (bản nghiên cứu cũ) vào docs chính.
2. Mở thư mục bằng VS Code → **Source Control** → **Initialize Repository** nếu chưa có Git.
3. Tạo `.gitignore` phù hợp: `.env`, `node_modules/`, `dist/`, logs, các file secrets và dữ liệu riêng; vẫn commit `.env.example` *không chứa bí mật thật*.
4. Chọn file muốn lưu, Stage → Commit với thông điệp `docs: baseline life choice game v2`.
5. Dùng **Publish to GitHub**, chọn **Private**, rồi Push/Sync các commit. **Commit chỉ lưu trên máy; Push mới lên GitHub.**
6. Nếu có đồng đội: mời vào repo private, tạo Issue đầu tiên; người mới clone, làm nhánh, gửi PR.

**Chưa có đường dẫn repo** nên không cung cấp lệnh clone giả. Khi repo thực sự tồn tại, ghi lại URL và lệnh cài đặt đã kiểm chứng vào `README.md`.

## 10. Onboarding thành viên mới

### 10.1. Checklist ngày đầu

- [ ] Có quyền truy cập repo private và chỉ cấp quyền cần thiết.
- [ ] Đọc Handbook và `DECISIONS.md`; hiểu 3×3 và hidden stats.
- [ ] Xác định nhiệm vụ được giao và file nguồn sự thật.
- [ ] Clone repo, cài dependencies theo `README.md` **sau khi scripts đã tồn tại**.
- [ ] Chạy checks thực tế; ghi lỗi môi trường nếu có.
- [ ] Hiểu quy tắc không commit secret và không gửi story pack private ra client.
- [ ] Thử một thay đổi nhỏ qua PR/commit.

### 10.2. Checklist trước khi mở Pull Request

- [ ] Có Issue / yêu cầu được chủ dự án thống nhất.
- [ ] Không tự chốt một mục `OPEN-*` hoặc đổi luật nếu chưa duyệt.
- [ ] Test liên quan được thêm và thực sự đã chạy.
- [ ] Không lộ điểm ẩn trước ending hoặc reflection chưa mở.
- [ ] Phần sửa không gây sai API DTO, event schema hoặc dữ liệu lưu cũ.
- [ ] Cập nhật đặc tả nguồn và `DECISIONS.md` nếu có quyết định mới.
- [ ] PR mô tả rõ cách kiểm tra và những hạn chế còn lại.

## 11. Quản lý tài liệu và thay đổi sau này

### 11.1. Một nguồn sự thật cho từng chủ đề

| Chủ đề | File được quyền định nghĩa chi tiết |
|---|---|
| Mục tiêu, phạm vi, trải nghiệm | `01_PROJECT_OVERVIEW.md` |
| Kiến trúc, module, stack | `02_SYSTEM_ARCHITECTURE.md` |
| Luật, điều kiện, effects, ending | `03_GAME_ENGINE_SPEC.md` |
| DB, HTTP API, security, DTO | `04_DATABASE_API_SPEC.md` |
| Màn hình, UX copy, accessibility | `05_UI_UX_SPEC.md` |
| Story Schema, event và origin presets | `06_STORY_DATA_SPEC.md` |
| Test ID, quality gate, acceptance | `07_TESTING_ACCEPTANCE.md` |
| Thứ tự triển khai và hướng dẫn Copilot | `08_COPILOT_IMPLEMENTATION_GUIDE.md` |
| Quyết định đã được duyệt / còn mở | `DECISIONS.md` |
| Định hướng, onboarding, trạng thái cấp dự án | **`PROJECT_HANDBOOK.md`** |

**Không tạo bản `03_v3_final_new.md` cho mỗi lần thay đổi.** Sửa cùng file, commit lên Git và dùng history/diff để kiểm tra. Handbook chỉ sửa nếu thông tin tổng thể, tiến độ hoặc cách cộng tác thay đổi.

### 11.2. Quy trình thay đổi quy tắc game

1. Ghi yêu cầu mới và lý do (Issue).
2. Phân tích ảnh hưởng tới Engine, Story, DB, API, UI và Tests.
3. Chủ dự án chốt, ghi DEC mới hoặc cập nhật quyết định cũ với lịch sử.
4. Sửa các **nguồn sự thật** chịu ảnh hưởng; sửa test/fixtures; sau đó mới triển khai code/migration.
5. Tạo PR và kiểm tra diff. Nếu ảnh hưởng dữ liệu đã lưu, có kế hoạch migration/rollback trước.
6. Ghi changelog qua Git history hoặc bản phát hành; không tạo thêm hàng loạt file đặc tả song song.

## 12. Những việc tiếp theo (đề xuất ưu tiên)

| Ưu tiên | Việc | Điều kiện hoàn thành |
|---|---|---|
| 1 | Phê duyệt các quyết định chặn G0 (đặc biệt stack, tuổi khởi tạo, profile 3×3, giới hạn effects) | Các quyết định có ID, được đồng bộ vào 03/06/04/07 |
| 2 | Tạo repo Git và đặt 10 file tài liệu (`01–08`, `DECISIONS`, Handbook), README ngắn | Có commit đầu tiên + repo private khi được phép |
| 3 | Viết story fixture **Schema 2.0** và validator | Validator chạy được, fixtures pass/fail đúng |
| 4 | Triển khai game engine thuần và test | Có test cho effects, condition, reflection, ending, 3×3 |
| 5 | Lưu state trong Postgres, API và UI tối thiểu | Chơi xuyên suốt một vòng đời thử nghiệm |
| 6 | Test người chơi thực tế rồi cải tiến | Có feedback, issue và thứ tự ưu tiên sửa |

**Cách cập nhật Handbook:** cuối mỗi mốc G0–G8, sửa Bảng trạng thái ở §7.1, nhiệm vụ ưu tiên §12 và link repo/README nếu đã tồn tại. Tránh làm bảng tiến độ trở thành lời khẳng định thiếu bằng chứng.

---

## Phụ lục A — Bản đồ tài liệu nhanh

```text
life-choice-game/
├── README.md                          # Giới thiệu nhanh, lệnh chạy ĐÃ XÁC MINH
├── docs/
│   ├── PROJECT_HANDBOOK.md             # Bạn đang đọc
│   ├── DECISIONS.md                    # DEC-001..013, OPEN-01..09
│   ├── 01_PROJECT_OVERVIEW.md          # Sản phẩm
│   ├── 02_SYSTEM_ARCHITECTURE.md       # Kiến trúc
│   ├── 03_GAME_ENGINE_SPEC.md          # Luật game
│   ├── 04_DATABASE_API_SPEC.md         # DB/API
│   ├── 05_UI_UX_SPEC.md                # Màn hình
│   ├── 06_STORY_DATA_SPEC.md           # JSON/story
│   ├── 07_TESTING_ACCEPTANCE.md        # Kiểm thử
│   └── 08_COPILOT_IMPLEMENTATION_GUIDE.md
├── frontend/                           # DỰ KIẾN: React
├── backend/                            # DỰ KIẾN: Express
├── shared/                             # DỰ KIẾN: shared contracts
├── story/                              # DỰ KIẾN: nội dung server-side
├── tests/                              # DỰ KIẾN: test code
└── .github/workflows/                  # DỰ KIẾN: CI
```

Các thư mục dự kiến trong sơ đồ **chưa được xác minh đã tồn tại**. Chi tiết cấu trúc module và lệnh chuẩn tham khảo 02 và 08.

## Phụ lục B — Từ vựng

- **MVP:** phiên bản nhỏ nhất đủ chứng minh vòng chơi cốt lõi.
- **Nhân / Duyên / Quả:** cơ chế thế giới game dùng nền tảng cá nhân, gia đình, lựa chọn và điều kiện để xác định hệ quả.
- **Save:** một cuộc đời của người chơi, gồm trạng thái và tiến trình được lưu.
- **Story pack:** bộ JSON có phiên bản, chỉ nạp từ backend.
- **Fixture:** tập dữ liệu cố định để kiểm tra luật và đường đi game.
- **DTO:** phần dữ liệu API được phép trả cho frontend.
- **Cooldown:** thời gian thực phải chờ giữa các lượt (server quyết định).
- **Reflection:** chiêm nghiệm mở theo tuổi truyện; không áp dụng effects lần thứ hai.
- **Idempotency:** cùng một thao tác gửi lại không được xử lý hai lần.
- **Commit / Push / PR:** lưu mốc Git / đồng bộ lên GitHub / đề nghị duyệt và hợp nhất thay đổi.
- **Gate:** điều kiện phải đạt trước khi công nhận một giai đoạn hoàn thành.

## Phụ lục C — Nguồn và phương pháp bảo trì

Handbook này tổng hợp **trực tiếp** từ bộ tài liệu V2 tại ngày 10/12/2026. Những mục có nhãn **đề xuất / dự kiến / chưa duyệt / chưa xác minh** không phải yêu cầu đã được phê duyệt hay sản phẩm thực tế. Trong trường hợp nội dung Handbook xung đột với chi tiết đã duyệt, ưu tiên `DECISIONS.md` và tài liệu chuyên môn đúng chủ đề; tạo Issue để sửa sự không thống nhất, không tự tiện chọn quy tắc mới.

**Điểm bắt đầu tiếp theo:** đọc `DECISIONS.md` → xử lý G0 trong `08_COPILOT_IMPLEMENTATION_GUIDE.md` → tạo Git repo / README → triển khai và kiểm chứng từng gate.
