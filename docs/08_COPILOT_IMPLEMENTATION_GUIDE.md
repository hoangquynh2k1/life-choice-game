# 08 — COPILOT IMPLEMENTATION GUIDE

**Dự án:** Life Choice Game — Game Mô Phỏng Cuộc Đời & Ngã Rẽ  
**Phiên bản tài liệu:** 2.0 — hướng dẫn theo đặc tả tích hợp (2026-12-10)  
**Trạng thái:** Hướng dẫn triển khai MVP; **không phải xác nhận rằng mã nguồn đã được xây dựng hoặc kiểm thử**  
**Đối tượng:** Chủ dự án, GitHub Copilot trong Visual Studio Code, lập trình viên tham gia triển khai  
**Phạm vi:** Từ kiểm tra tài liệu → khởi tạo workspace → backend → frontend → kiểm thử → bàn giao bản MVP nội bộ

> **Mục tiêu:** Giúp Copilot xây dựng đúng game đã đặc tả, theo các nhiệm vụ nhỏ, có kiểm chứng và có điểm dừng để chủ dự án nghiệm thu. Không dùng tài liệu này để âm thầm bổ sung luật game, dữ liệu kịch bản hoặc tính năng ngoài MVP.

---

## Hướng dẫn triển khai sau khi đồng bộ đặc tả v2

1. **Đọc `docs/DECISIONS.md` trước**; mục đã phê duyệt có hiệu lực, mục mở không được tự bịa cấu hình. Đọc từng tài liệu **theo nhiệm vụ**, không nạp cả 8 file ở mỗi prompt.
2. Schema mới: **3 personal origins × 3 family contexts**, Story Schema `2.0`, `storyAgeMonths`, `reflection`, ba phẩm chất `morality/wisdom/willpower`, không `composure`. `money` int có dấu; `karma/burden` 0–1000 độc lập. Chỉ số ẩn không public trong khi sống, **ngoại lệ ending** trả năm điểm cho chủ save.
3. **Giai đoạn 0:** kiểm tra 9 tổ hợp, duyệt điểm/lời dẫn sáu preset, tuổi bắt đầu, nguồn fixture 2.0, chính sách reflection early ending và quy tắc highlights. Nếu chưa duyệt, đánh dấu `BLOCKED (decision)`; được phép triển khai phần độc lập như workspace/test harness.
4. **Giai đoạn 2:** thêm validator profile/schema 2.0, fixture có `ageMonths` và reflection, test 9 tổ hợp. Mẫu story JSON v1 ở tài liệu 06 chỉ là lịch sử, không dùng cho validator v2.
5. **Giai đoạn 3–5:** DB/API/engine xử lý snapshot preset, effects traits, journal/reflection transaction, endpoint kiểm tra unlock, ending allowlist. Nếu đã có DB/save v1, không drop `composure` hoặc bịa công thức migration; xử lý migration riêng có backup và duyệt.
6. **Giai đoạn 6:** thêm trạng thái lời mở đầu và khóa Nhật ký trong 5 chế độ hiện có; kết thúc có 5 điểm + highlights.
7. **Giai đoạn 7:** chạy nhóm `V2-001`…`V2-020` ở 07, cùng toàn bộ test bảo mật/concurrency cũ; cung cấp bằng chứng terminal và diff.
8. **Git:** mỗi thay đổi có issue, nhánh nhỏ, commit có tên rõ, PR kiểm tra diff; cập nhật `DECISIONS.md` và tài liệu chủ quản khi luật thay đổi. Không tạo `09_...`/`10_...` như tài liệu chính mới nữa.

**Các phần ví dụ v1 trong hướng dẫn dưới đây** có thể vẫn nhắc `composure` hoặc 5 màn hình nguyên bản; phải tham chiếu yêu cầu v2 ở đầu file và đặc tả chủ quản, không dùng các prompt v1 để sinh schema cũ.

---

## 1. Vai trò và nguyên tắc ưu tiên

### 1.1. Vai trò của từng bên

| Vai trò | Trách nhiệm | Không được tự ý làm |
|---|---|---|
| Chủ dự án | Xác nhận yêu cầu, duyệt các quyết định mở, nghiệm thu từng giai đoạn | Không cần kiểm tra mọi dòng code, nhưng cần xác nhận các thay đổi luật game/phạm vi |
| ChatGPT / người thiết kế đặc tả | Soạn và rà soát tài liệu, làm rõ xung đột, hỗ trợ thiết kế test | Không tuyên bố đã kiểm thử mã nguồn trong VS Code khi chưa có bằng chứng |
| GitHub Copilot | Đọc tài liệu, tạo/sửa code, chạy lệnh, kiểm tra, báo cáo và sửa lỗi trong phạm vi được giao | Không tự phê duyệt các mục `[CẦN CHỐT]` hoặc báo PASS khi chưa chạy test |
| Lập trình viên/người vận hành | Xem lại diff, quản lý môi trường, secrets, database và phát hành | Không đưa secret hoặc dữ liệu người dùng thật vào chat, log hay repository |

### 1.2. Nguồn sự thật

1. **Đối với sản phẩm và phạm vi:** `README.md` + `docs/01_PROJECT_OVERVIEW.md`.
2. **Đối với luật chơi:** `docs/03_GAME_ENGINE_SPEC.md`.
3. **Đối với dữ liệu kịch bản/schema:** `docs/06_STORY_DATA_SPEC.md`.
4. **Đối với cấu trúc mã và ranh giới module:** `docs/02_SYSTEM_ARCHITECTURE.md`.
5. **Đối với schema database, request/response và mã lỗi:** `docs/04_DATABASE_API_SPEC.md`.
6. **Đối với giao diện, nội dung hiển thị và tương tác:** `docs/05_UI_UX_SPEC.md`.
7. **Đối với mức độ kiểm thử và điều kiện nghiệm thu:** `docs/07_TESTING_ACCEPTANCE.md`.
8. **Tài liệu này:** quy trình giao việc, thứ tự triển khai và quy tắc báo cáo; không tự tạo luật nghiệp vụ mới.

**Không áp dụng thứ tự ưu tiên đơn giản kiểu “file số nhỏ luôn thắng file số lớn”.** Khi hai tài liệu cùng mô tả một vấn đề và mâu thuẫn, phải chỉ ra đường dẫn + mục liên quan, xác định tài liệu chủ quản, đề xuất cách thống nhất và chờ phê duyệt nếu ảnh hưởng đến hành vi, dữ liệu hoặc bảo mật. Không tự sửa tài liệu để hợp thức hóa code đã viết.

### 1.3. Nguyên tắc thực thi bắt buộc

- Làm **một giai đoạn tại một thời điểm**; trong từng giai đoạn, chia thành thay đổi nhỏ và có thể kiểm thử.
- Đọc file thực tế trong repository trước khi sửa; **không giả định dự án đang trống**.
- Ưu tiên **contract-first** và test cho các bất biến quan trọng.
- Không thay stack, đổi tên public API, mở rộng schema hoặc đổi quyết định nghiệp vụ khi chưa có phê duyệt.
- Mọi thao tác `choose` và `restart` phải chống gửi trùng và cập nhật atomically.
- Server là nguồn dữ liệu có thẩm quyền; frontend chỉ hiển thị dữ liệu được phép xem.
- Không đưa story raw, điều kiện ẩn hoặc hidden effects vào API; không lộ điểm ẩn khi ready/waiting, chỉ trả năm điểm trong ended cho chủ save.
- Không dùng dữ liệu fixture/test để bypass auth, cooldown hoặc validator trong production.
- Không tuyên bố “đã chạy”, “đã PASS”, “đã build” nếu không có đầu ra thực tế.
- Khi bị chặn bởi quyết định chưa chốt, báo `BLOCKED (decision)` và chỉ tiếp tục các phần độc lập.

## 2. Điều kiện đầu vào trước khi giao Copilot

Chủ dự án kiểm tra các đường dẫn sau có thực sự tồn tại **trong workspace VS Code**:

```text
life-choice-game/
├── README.md
├── docs/
│   ├── 01_PROJECT_OVERVIEW.md
│   ├── 02_SYSTEM_ARCHITECTURE.md
│   ├── 03_GAME_ENGINE_SPEC.md
│   ├── 04_DATABASE_API_SPEC.md
│   ├── 05_UI_UX_SPEC.md
│   ├── 06_STORY_DATA_SPEC.md
│   ├── 07_TESTING_ACCEPTANCE.md
│   └── 08_COPILOT_IMPLEMENTATION_GUIDE.md
└── ... các thư mục hiện có
```

**Lưu ý:** File `README.md` mô tả cấu trúc, không tự tạo thư mục. Không cần tạo lại thư mục/file đã tồn tại. Không xóa nội dung người dùng, không ghi đè tài liệu đặc tả.

### 2.1. Chuẩn bị VS Code

1. Mở **thư mục gốc** `life-choice-game/` bằng **File → Open Folder**.
2. Mở GitHub Copilot Chat; chọn chế độ có quyền đọc và thay đổi workspace khi cần (Agent mode nếu tài khoản/phiên bản VS Code hỗ trợ).
3. Khuyến nghị bật Git và commit trạng thái hiện tại **trước mỗi giai đoạn lớn**.
4. Kiểm tra terminal đang làm việc tại đúng thư mục gốc; không chạy lệnh phá hủy dữ liệu ở thư mục khác.
5. Cho phép Copilot đọc docs và source, nhưng **xem xét cẩn thận trước khi chấp nhận lệnh phá hủy** như xóa thư mục, reset DB, force push, cài đặt package không rõ nguồn hoặc deploy.
6. Môi trường local dùng dữ liệu giả; tuyệt đối không nhập PIN, session token, `.env` hay thông tin người dùng thật vào cuộc trò chuyện Copilot.

### 2.2. Hồ sơ quyết định

Tạo **khi bắt đầu triển khai**, nếu cần, `docs/DECISIONS.md` để lưu các quyết định đã được chủ dự án chấp thuận. File này không thay thế 8 tài liệu đặc tả và không được dùng để tự phê duyệt một đề xuất.

Ví dụ:

```md
| ID | Câu hỏi | Phương án được duyệt | Người duyệt/ngày | Tài liệu cần đồng bộ |
|---|---|---|---|---|
| DB-D01 | Đơn vị money | CHƯA CHỐT | — | 03, 04, 05, 06, 07 |
```

Chỉ đổi `CHƯA CHỐT` thành quyết định khi có xác nhận rõ ràng của chủ dự án. Nếu quyết định làm thay đổi đặc tả, cập nhật **mọi** tài liệu và test liên quan trước khi xây migration hoặc khóa contract.

## 3. Những quyết định phải rà soát ở Giai đoạn 0

Các tài liệu 02–07 hiện ghi **đề xuất** cho nhiều vấn đề. Không coi các con số hoặc lựa chọn kỹ thuật sau đây là đã được phê duyệt chỉ vì xuất hiện trong ví dụ.

| Nhóm / ID tham chiếu | Vấn đề cần chốt | Phương án đang được đề xuất, **chưa phê duyệt** | Không được làm trước khi chốt |
|---|---|---|---|
| `AR-D01` | Stack dự án | React/Vite/TypeScript/Tailwind; Express/TypeScript; PostgreSQL/Prisma | Khóa package stack, migrations chính thức |
| `03-D01/D02`, `DB-D05` | Tuổi/chỉ số khởi tạo | 6 tuổi; visible `80/0/70/60`; hidden `0/0/50` | Assert giá trị init, seed cuộc đời đầu |
| `AR-D04`, `DB-D01`, `SD-D05`, `QA-D02` | Đơn vị và precision `money` | Điểm tài chính **integer**, có thể âm | Chốt Prisma type, engine arithmetic, story JSON Schema và UI formatting |
| `03-D03/D04/D05`, `SD-D02` | Chuyển tiếp & ending | `nextEventId` cố định, ending tự kích hoạt khi đến đích; `endingType` từ story | Đổi luật kết thúc, tự thêm transition rules |
| `AR-D02`, `SD-D04`, `DB-D08` | Phiên bản kịch bản | Snapshot bất biến theo `storyVersion` | Ghi đè story version đang được save sử dụng |
| `AR-D03`, `DB-D06` | Vòng đời cũ | Một current save; giữ lịch sử sau restart | Xóa dữ liệu cuộc đời cũ hoặc tạo nhiều current saves |
| `DB-D02/D03/D04`, `AR-D06` | Session / CSRF / idempotency | Opaque HttpOnly cookie; session 7 ngày; idempotency 48 giờ | Khóa TTL, contracts và security tests |
| `03-D07/D08`, `DB-D09` | Hidden stats và rủi ro | Không random trong MVP; chính sách bounds cần chốt | Tự thêm RNG, clamp vô căn cứ hoặc công thức nghiệp mới |
| `SD-D03/D06/D07/D10` | Tuổi/giai đoạn, độ dài text, cooldown, tags | Cần thống nhất trước khi viết nội dung lớn | Viết hàng trăm event trước khi có validator |
| `UX-D01…D09`, `QA-D06` | Hiển thị và tương tác | Phong cách sổ tay; xác nhận choice; placeholder ảnh | Khóa UI design khi chưa duyệt thiết kế |
| `AR-D05`, `DB-D07`, `QA-D08` | Phát hành công khai | Chỉ thử nghiệm nội bộ khi chưa có OTP + recovery | Gọi sản phẩm production-public ready |
| `QA-D07/D09` | Ngưỡng hiệu năng, coverage | Các giá trị tham khảo ở 07 | Tự tuyên bố đạt release gate |

**Tập trung ưu tiên:** Các quyết định chặn schema/auth/Game Engine (stack, money, tuổi/chỉ số khởi tạo, policy phiên, story version, ending/restart) phải được giải quyết **trước** khi triển khai các phần phụ thuộc. Vấn đề font, ảnh, câu suy ngẫm có thể giải quyết gần giai đoạn UI.

### 3.1. Kiểm tra xung đột đã biết

- `06_STORY_DATA_SPEC.md` hiện cho phép `effects` kiểu JSON `number`; `04_DATABASE_API_SPEC.md` đề xuất `money` và delta lưu dạng **integer**. Phải quyết định cách biểu diễn trước khi tạo validator, Prisma schema hoặc test asserts.
- Tài liệu gốc nêu `users.phone`, `game_saves.journal` trong mô hình khái niệm; tài liệu 04 phân rã thành `phone_e164`, bảng `journal_entries`, `auth_sessions` và `idempotency_records`. Khi lập trình, **04 là hợp đồng database/API chi tiết** nếu đã được chủ dự án duyệt.
- `README.md` có thể chỉ mô tả các thư mục cấp cao; tài liệu 02 có cấu trúc chi tiết hơn, gồm `shared/`, `scripts/` và `backend/prisma/`. **Không tạo hai nơi giữ mã nguồn độc lập**; dùng cấu trúc 02 sau khi chốt.
- Story file chính MVP là `story/storyEvents.json` (mảng) và `story/storyManifest.json`; `story/events/` và `story/endings/` chỉ là tư liệu biên tập tùy chọn, **không phải các nguồn runtime song song**.
- Mặc dù bản đặc tả ý tưởng có nhắc `nextEventRules` như khả năng mở rộng, **MVP không dùng random, weighted events hoặc `nextEventRules`**.
- Dữ liệu `event` khi `status='waiting'` hoặc `status='ended'` phải là `null` trong Public DTO theo tài liệu 04. Không để frontend tự chọn pending event từ raw JSON.

### 3.2. Quy trình xử lý một mâu thuẫn

1. Ghi rõ **file, mục, nội dung và ảnh hưởng** (không chỉ nói “tài liệu chưa thống nhất”).
2. Xác định phần nào thuộc luật game, story schema, API contract hay UI.
3. Nêu **tối đa 2 phương án** hợp lý kèm ảnh hưởng về code, dữ liệu, test.
4. Đánh dấu `BLOCKED (decision)` cho phần phụ thuộc; không tự ngầm chọn.
5. Khi chủ dự án chốt: cập nhật bảng quyết định → các docs liên quan → contract/schema/tests → code.
6. Ghi lại lý do thay đổi, tránh làm mất đường truy vết.

## 4. Kiến trúc và ranh giới Copilot phải giữ

### 4.1. Công nghệ định hướng

Chỉ triển khai sau khi chủ dự án duyệt `AR-D01`:

| Lớp | Định hướng |
|---|---|
| Frontend | React + Vite + TypeScript + TailwindCSS + React Router |
| Backend | Node.js LTS + Express + TypeScript |
| Database | PostgreSQL + Prisma, SQL migrations bổ sung nơi cần khóa hàng/ràng buộc |
| Data validation | Zod cho DTO/API; JSON Schema + Ajv cho Story Pack |
| Authentication | PIN hash Argon2id; random opaque session qua HttpOnly cookie |
| Tests | Vitest, Supertest, Playwright, PostgreSQL test thực |
| Workspace | npm workspaces, lockfile và scripts root |

Không tự chọn phiên bản thư viện bằng kiến thức cũ. Khi cài đặt, chọn phiên bản ổn định tương thích, khóa lockfile, kiểm tra thông báo cài đặt/cảnh báo bảo mật thực tế và ghi lại phiên bản đã dùng.

### 4.2. Quy định phân tầng

```text
React Frontend
    |
    | HTTPS + cookie phiên + public DTO
    v
Express API (validation, auth, error mapping)
    |
    v
Game Application Service (orchestration, transactions)
    |                       \
    v                        v
Pure Game Engine             Story Registry/Validator (private JSON)
    |
    v
Repositories / Prisma / PostgreSQL
```

**Ranh giới:**

- Game Engine là hàm thuần (không Express/DB/React, không `Date.now()` trực tiếp); Service truyền `serverNow` vào.
- Story validator/registry chỉ chạy trên backend hoặc tooling riêng, không ship raw story vào frontend bundle.
- Controller không tự cộng chỉ số hoặc quyết định ending.
- Repository không được trả trực tiếp toàn bộ entity DB ra HTTP; luôn qua DTO allowlist.
- Không triển khai websocket, CMS, microservice hoặc AI tạo truyện runtime nếu MVP chưa yêu cầu.

### 4.3. Cấu trúc mã mục tiêu

Dùng cấu trúc chi tiết ở `02_SYSTEM_ARCHITECTURE.md`, bao gồm:

```text
frontend/src/{app,pages,components,features,services,hooks,styles}/
backend/src/{api,modules,domain,story,infrastructure,config}/
backend/prisma/{schema.prisma,migrations/}
shared/src/api-contracts/
story/{storyManifest.json,storyEvents.json,schema/,samples/,archive/}
scripts/
tests/{unit,integration,e2e}/
.github/workflows/
```

Copilot được tạo thư mục còn thiếu. Không tự di chuyển/xóa code người dùng hiện có nếu chưa đọc và trình bày kế hoạch di chuyển.

## 5. Kế hoạch triển khai toàn dự án

**Quy tắc sử dụng:** Mỗi giai đoạn có **đầu vào, phạm vi, sản phẩm bàn giao, phép kiểm và điều kiện kết thúc**. Không giao lệnh “làm hết game” trong một lượt.

| Giai đoạn | Nội dung | Phụ thuộc | Bàn giao tối thiểu |
|---|---|---|---|
| **0** | Audit tài liệu, xung đột, quyết định | 8 docs | Decision log, blockers, kế hoạch có duyệt |
| **1** | Workspace & môi trường | 0 | npm workspaces, skeleton, env mẫu, scripts thật |
| **2** | Story schema/validator/fixtures | 1, quyết định schema | JSON Schema, loader, CLI validate, test |
| **3** | Database, auth/session, public contracts | 1–2, quyết định DB/auth | Prisma migration, auth, CSRF, DTO, tests |
| **4** | Pure Game Engine | 2–3, quyết định gameplay | conditions/effects/transitions/endings + unit tests |
| **5** | Game Service & REST APIs | 3–4 | `/game/state`, `/choose`, `/restart`, transaction & integration tests |
| **6** | React UI 5 màn hình | 5, quyết định UX | Login, Game, Waiting, Journal, Ending + UI tests |
| **7** | Tích hợp, E2E, CI, hardening | 1–6 | Test report, fixes, build, CI, hướng dẫn chạy |
| **8** | Nghiệm thu và đóng gói MVP nội bộ | 7 | Biên bản nghiệm thu, bản chạy thử, known issues |

Giai đoạn 8 **không đồng nghĩa được phép phát hành công khai**. Trước public launch cần riêng một đợt rà soát sản phẩm, OTP/khôi phục PIN, bảo vệ dữ liệu cá nhân, vận hành, backup/restore và kiểm thử bảo mật.

---

## 6. Giai đoạn 0 — Kiểm tra và khóa quyết định

### 6.1. Nhiệm vụ của Copilot

1. Đọc **toàn bộ README + 8 docs hiện có**, không bỏ qua file được đánh số khác thứ tự.
2. Kiểm tra cấu trúc workspace thực tế; liệt kê file đã có, file thiếu, file trùng hoặc có nội dung chưa khớp.
3. Trích tất cả mục `[CẦN CHỐT]`, nhóm theo mức ảnh hưởng.
4. Đối chiếu tên field, type, event schema, endpoint, status, error code, điều kiện chọn và test cases.
5. Tạo bảng **Requirement → Source → Implementation Module → Test ID** sơ bộ.
6. Chuẩn bị `docs/DECISIONS.md` ở trạng thái cần duyệt nếu được yêu cầu; không tự duyệt.
7. Viết kế hoạch Giai đoạn 1 có danh sách file dự kiến tạo/sửa.

### 6.2. Đầu ra bắt buộc

- `Tài liệu đã đọc`: danh sách đầy đủ.
- `Những điểm nhất quán`: ví dụ status `ready/waiting/ended` và DTO server-only.
- `Mâu thuẫn/phụ thuộc`: chỉ rõ mã quyết định và vị trí.
- `Blockers`: những điểm cần chủ dự án phê duyệt **trước khi code**.
- `Kế hoạch Giai đoạn 1`: phạm vi, file, lệnh kiểm tra.

### 6.3. Gate G0

Chỉ chuyển Giai đoạn 1 khi chủ dự án đã xem audit và chấp nhận hướng đi. **G0 không yêu cầu mọi lựa chọn UX/performance đều đã chốt**; chỉ cần xác định rõ những quyết định chặn từng giai đoạn kế tiếp.

### 6.4. Prompt dùng ngay

```text
Bạn là GitHub Copilot Agent trong workspace Life Choice Game.
Hãy đọc README.md và toàn bộ docs/01 đến docs/08.
CHỈ thực hiện GIAI ĐOẠN 0: audit tài liệu, cấu trúc repo và lập danh sách
quyết định [CẦN CHỐT], ưu tiên mâu thuẫn money integer/number,
initial stats, storyVersion, session/CSRF/idempotency, ending/restart.

Trả kết quả dưới dạng: (1) files đã đọc, (2) bảng xung đột theo
file + mục + mức độ, (3) phương án đề xuất nhưng CHƯA coi là duyệt,
(4) những phần có thể triển khai an toàn, (5) kế hoạch Giai đoạn 1.

Không viết chức năng game, không tạo database migration, không thay đổi
bất kỳ tài liệu đặc tả nào khi chưa được tôi chấp thuận.
```

## 7. Giai đoạn 1 — Khởi tạo workspace và công cụ

### 7.1. Phạm vi

- Tạo/hoàn thiện npm workspaces theo cấu trúc đã duyệt.
- Khởi tạo `frontend/`, `backend/`, `shared/` TypeScript.
- Thiết lập ESLint, TypeScript config, format rule nếu đã chốt.
- Tạo `.gitignore`, `.env.example` (không điền secret thật), scripts, lockfile.
- Chuẩn bị PostgreSQL local và hướng dẫn sử dụng Docker Compose **chỉ khi môi trường hỗ trợ**.
- Thêm `GET /api/health` đơn giản, không chứa secret hoặc trạng thái nội bộ nhạy cảm nếu đã chốt phạm vi endpoint.
- Chưa viết nghiệp vụ chọn lựa hay dữ liệu truyện thật.

### 7.2. Scripts mục tiêu

Những tên script sau là **hợp đồng đề xuất** theo 07; cần triển khai script thật trong `package.json`:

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

Các lệnh chưa thể chạy khi module tương ứng chưa tồn tại phải báo `NOT RUN (module chưa được triển khai)`, **không dùng script placeholder `echo PASS`**. Lúc khởi tạo dự án có thể kiểm tra lint/typecheck/build cho skeleton đã tạo và ghi rõ phạm vi.

### 7.3. Gate G1

- Repo cài dependency từ lockfile được.
- Các package được TypeScript nhận diện đúng; có quy tắc import rõ ràng.
- Frontend/backend skeleton chạy được trong môi trường local theo hướng dẫn.
- Có `.env.example` an toàn; không commit `.env`, database dump hoặc credentials.
- Không có file raw story trong `frontend/public/`.
- Có danh sách lệnh đã thực sự chạy, output và các bước chưa chạy.

### 7.4. Prompt

```text
Thực hiện CHỈ GIAI ĐOẠN 1 theo docs/08_COPILOT_IMPLEMENTATION_GUIDE.md.
Đọc cấu trúc repo hiện tại, không xóa hoặc ghi đè file người dùng.
Dựng npm workspaces frontend/backend/shared với stack đã được duyệt;
tạo cấu hình TypeScript, lint, .env.example, .gitignore, script thật,
README hướng dẫn chạy local và backend health endpoint tối giản nếu
contract đã được chấp thuận. Không viết Game Engine, Story Engine,
Prisma domain schema hoặc UI nghiệp vụ.

Trước khi sửa, liệt kê file dự kiến tạo/sửa. Sau khi sửa,
chạy các lệnh khả dụng và báo PASS/FAIL/NOT RUN kèm bằng chứng.
Dừng khi hoàn thành G1 và chờ tôi nghiệm thu.
```

## 8. Giai đoạn 2 — Story Data, JSON Schema và Loader

**Tài liệu chủ quản:** `06_STORY_DATA_SPEC.md`, đối chiếu `03` và `02`.

### 8.1. Đầu ra

- `story/storyManifest.json`, `story/storyEvents.json` dành cho **fixture MVP hợp lệ**.
- `story/schema/story-manifest.schema.json`, `story-event.schema.json` hoặc các file schema tương đương được tài liệu 06 cho phép.
- Validator Ajv có báo cáo rõ lỗi path, event ID, choice ID, missing target, unreachable ending, bất thường đồ thị.
- `backend/src/story/` có loader/registry server-only; tra theo `storyVersion` và từ chối pack không hợp lệ.
- CLI `npm run story:validate` chạy thật, exit khác 0 khi gặp lỗi nghiêm trọng.
- Unit tests cho schema, references, điều kiện lựa chọn ẩn, ending event và version.
- Fixture chứng minh nhân quả giữa tuổi 18 và 20; có tuyến đến early và late ending.

### 8.2. Quy tắc riêng

- MVP dùng `nextEventId` **tường minh**; không có `nextEventRules`, weighted selection hay random.
- Ending event `isEnding=true` không cần choice và phải đúng schema.
- Schema 2.0 đã hỗ trợ `minBurden`; không triển khai `nextEventRules` hoặc RNG sự kiện khi chưa được duyệt.
- Nếu chưa chốt đơn vị money, **không ép `number` thành `integer` rồi âm thầm sửa 06**.
- Story raw không copy vào public bundle/assets và không tạo API trả toàn bộ story.
- Không tạo hàng trăm sự kiện; ưu tiên fixture ít nhưng đủ phủ logic.

### 8.3. Gate G2

- `story:validate` PASS với fixture hợp lệ; FAIL đúng với fixture lỗi.
- Có kiểm tra ID trùng, đích không tồn tại, ending không đúng format.
- Có bằng chứng story file không được phục vụ qua route tĩnh public.
- Đã xác định chính sách phiên bản story hoặc đánh dấu phần phụ thuộc `BLOCKED`.

### 8.4. Prompt

```text
Thực hiện CHỈ GIAI ĐOẠN 2 theo docs/08, sử dụng docs/06 làm chuẩn
schema và docs/03 cho luật chuyển sự kiện.
Tạo Story Manifest, Story Events fixture, JSON Schema/Ajv validator,
loader/registry backend, script story:validate và unit tests.
MVP dùng nextEventId cố định; không random/nextEventRules.
Fixture phải có early ending, late ending, lựa chọn ẩn và hậu quả
lựa chọn tuổi 18 tác động tuổi 20.

Không copy raw story sang frontend. Nếu money type chưa được duyệt,
đánh dấu BLOCKED thay vì tự đổi schema. Chạy validator và test thật,
báo file thay đổi và kết quả; dừng sau G2.
```

## 9. Giai đoạn 3 — Database, Auth, Session và Contracts

**Tài liệu chủ quản:** `04_DATABASE_API_SPEC.md`, đồng bộ `02`, `03`, `07`.

### 9.1. Đầu ra

- Prisma models/migrations cho `users`, `auth_sessions`, `game_saves`, `journal_entries`, `idempotency_records` theo 04.
- SQL migration cho check constraints và unique index cần PostgreSQL trực tiếp (không chỉ validate tại application).
- Hàm chuẩn hóa số điện thoại sang E.164; PIN nhận dạng string 4–6 số, có thể có số 0 đầu.
- Hash/verify Argon2id; rate limit chống brute-force và xử lý đăng nhập sai an toàn.
- Opaque session token đủ entropy, DB lưu hash token; cookie HttpOnly; policy Secure/SameSite theo môi trường đã duyệt.
- CSRF token và middleware cho các POST sau đăng nhập.
- Các endpoint: `/api/auth/login-or-register`, `/api/auth/me`, `/api/auth/logout` và `/api/health` theo hợp đồng 04.
- Public DTO types/mappers có allowlist; không serialize thẳng DB objects.
- Integration tests dùng PostgreSQL thật cho migrations, unique constraints, login/session/CSRF/ownership.

### 9.2. Quy tắc bổ sung

- Không lưu PIN rõ; không log PIN, session raw token hay secret.
- Không dùng `localStorage` lưu opaque session token.
- `GET /api/game/state` có thể được định nghĩa contract ở giai đoạn này, nhưng xử lý nghiệp vụ được thực hiện trong G5.
- Unique `current save` cần được DB bảo vệ; một user tối đa một current save.
- Quy trình tạo tài khoản mới + current save phải nhất quán; nếu logic engine chưa sẵn sàng, tách interface/test và không tuyên bố hoàn thành login-or-register end-to-end cho đến G5.
- Đừng tự thêm OTP rồi gọi đó là hoàn thành; MVP nội bộ và public launch là hai mốc khác nhau.

### 9.3. Gate G3

- Migration chạy trên DB sạch và có kịch bản nâng cấp DB mẫu.
- PIN sai trả 401 theo hợp đồng, rate limiting hoạt động.
- Cookie/CSRF được kiểm thử bằng HTTP test, không chỉ bằng unit mocks.
- Không truy cập dữ liệu tài khoản khác được.
- Không có số ẩn trong bất kỳ DTO public nào; verify bằng test **deep traversal**.
- Có integration test với PostgreSQL, không chỉ SQLite/in-memory mock.

### 9.4. Prompt

```text
Thực hiện CHỈ GIAI ĐOẠN 3 theo docs/08. Đọc kỹ docs/04.
Khi các quyết định schema/auth đã được chốt, tạo Prisma models,
PostgreSQL migrations/constraints, AuthService, SessionService,
CSRF middleware, Zod request validators, public DTO allowlist,
endpoints auth/me/logout/health và integration tests PostgreSQL.

Không triển khai choose/restart nghiệp vụ trong giai đoạn này.
Không lộ PIN, token hay hidden stats. Không dùng SQLite để giả vờ
đã test PostgreSQL concurrency. Chạy migrations, tests, lint,
typecheck; báo PASS/FAIL/BLOCKED/NOT RUN đúng thực tế.
```

## 10. Giai đoạn 4 — Pure Game Engine

**Tài liệu chủ quản:** `03_GAME_ENGINE_SPEC.md` và `06_STORY_DATA_SPEC.md`.

### 10.1. Các module yêu cầu

| Module | Hành vi | Bất biến quan trọng |
|---|---|---|
| `conditions.ts` | Kiểm tra event và hidden choice trên snapshot **trước lượt** | Không tự tiết lộ điều kiện khóa |
| `effects.ts` | Áp dụng visible/hidden effects | Clamp health/mind/social trong 0–100; money theo chính sách duyệt |
| `tags` utility | Remove tags rồi add tags, bỏ trùng | Không mutate input, output xác định |
| `transitions.ts` | Resolve `nextEventId` và điều kiện đích | Sai đích phải fail, không fallback ngẫu nhiên |
| `endings.ts` | Xử lý early/late ending | `health <= 0` theo thứ tự ưu tiên đã duyệt |
| `invariants.ts` | Validate save snapshot và kết quả | Không thể vừa ended vừa còn pending event |

### 10.2. Thiết kế hàm thuần

- Input gồm snapshot trạng thái, event, choice, story registry/config và `serverNow` **được truyền vào** khi cần.
- Output là kết quả tính toán và dữ liệu để Service commit; **không tự ghi DB**.
- Không gọi network, filesystem, Prisma hay Express trong module domain.
- Không sử dụng `Math.random()` để quyết định cốt truyện MVP.
- Cần unit tests theo fixture và fake clock, không chờ 6 giờ thật.

### 10.3. Gate G4

- Unit tests xác minh chỉ số biên 0/100, money âm, tags trùng, hidden conditions, cooldown 0, ending sớm/muộn, sự kiện không hợp lệ.
- Input không bị mutate ngoài ý muốn.
- Cùng input + story version + `serverNow` tạo cùng kết quả.
- Engine thuần không import Express, React hoặc Prisma.
- Những bài kiểm thử P0 về Game Engine trong 07 được ánh xạ vào test file thực.

### 10.4. Prompt

```text
Thực hiện CHỈ GIAI ĐOẠN 4 theo docs/08, dựa vào docs/03 và docs/06.
Viết Pure Game Engine TypeScript gồm conditions, effects, tags,
transitions, endings, invariants. Không gọi DB/HTTP/Date.now() trong
pure functions. Dùng fixture story đã validate, không random.

Viết unit tests cho các bất biến, boundary và nhân quả tuổi 18→20;
đối chiếu các test P0 trong docs/07. Không implement API/UI ở bước này.
Chạy unit test, lint/typecheck và báo kết quả có bằng chứng.
```

## 11. Giai đoạn 5 — Game Service, Transaction và REST API

**Tài liệu chủ quản:** `04_DATABASE_API_SPEC.md`, `03_GAME_ENGINE_SPEC.md`, `07_TESTING_ACCEPTANCE.md`.

### 11.1. Endpoint cần hoàn thiện

| Method | Endpoint | Trạng thái thành công kỳ vọng |
|---|---|---|
| `POST` | `/api/auth/login-or-register` | `201` mới / `200` cũ |
| `GET` | `/api/auth/me` | `200` |
| `POST` | `/api/auth/logout` | `204` |
| `GET` | `/api/game/state` | `200` |
| `POST` | `/api/game/choose` | `200` |
| `POST` | `/api/game/restart` | `201` |
| `GET` | `/api/health` | `200` |

**Public state DTO** phải có `status: 'ready' | 'waiting' | 'ended'`, `serverTime`, `nextAvailableAt`, `remainingMs`, `save` public fields, `event`, `journal`, `ending`, `lastConsequence` theo đúng tài liệu 04. Không tự thêm `tags`, hidden stats hoặc các trường kịch bản raw vào response.

### 11.2. Luồng `choose` bắt buộc

1. Xác thực session, CSRF, Zod request và `Idempotency-Key`.
2. Xác định user/current save từ session **không nhận `userId`/`saveId` từ request**.
3. Bắt đầu PostgreSQL transaction; khóa save (hoặc concurrency mechanism được duyệt).
4. Kiểm tra key idempotency và payload fingerprint trước khi xử lý; replay cùng key/payload phải an toàn, key trùng/payload khác phải bị từ chối.
5. Lấy giờ server trong transaction, kiểm tra `isEnded`, cooldown, `eventId`, choice, conditions và storyVersion.
6. Gọi Pure Game Engine tính effects/tags/ending/next event.
7. Ghi **đúng một** journal entry, cập nhật save, tính `nextAvailableAt`, tăng version, lưu kết quả idempotent trong cùng giao dịch logic.
8. Commit; trả DTO an toàn + `lastConsequence` từ journal.
9. Nếu bất kỳ bước nào thất bại: **rollback tất cả**, không thay đổi chỉ số lẫn journal.

Nếu các cơ chế lưu/replay idempotency phải tách transaction, Copilot cần chứng minh tính đúng dưới concurrent requests bằng integration tests; không chỉ dựa trên kiểm tra ở frontend.

### 11.3. Luồng `state` và `restart`

- `GET state` **không mutate save** hoặc ngẫu nhiên chọn sự kiện mới.
- `waiting`: `event=null`, `remainingMs > 0` trừ thời điểm chuyển trạng thái; không trả nội dung pending event.
- `ready`: chỉ trả event và choices **đủ điều kiện**; client không nhận điều kiện mở khóa ẩn.
- `ended`: `event=null`, `ending!=null`, `nextAvailableAt=null`, `remainingMs=0`.
- `restart`: chỉ cho phép khi cuộc đời hiện tại đã ended; giữ save/journal cũ, tạo current save mới, chống retry và race condition.

### 11.4. Gate G5

- Test P0 về cooldown, event mismatch, ownership, session expiry, hidden choice và replay/idempotency PASS.
- Gửi 2 request `choose` đồng thời cho một save không thể được áp dụng effects hai lần.
- Tạo lỗi có chủ ý giữa update và journal để xác minh rollback.
- Reload state sau choose thấy journal/dư âm còn nguyên; sau restart thấy lịch sử cũ vẫn trong DB.
- API response và error body không lộ chỉ số ẩn, raw story, SQL stack trace, token.
- Migration & integration tests chạy với PostgreSQL thật; không báo PASS nếu DB không khởi động được.

### 11.5. Prompt

```text
Thực hiện CHỈ GIAI ĐOẠN 5 theo docs/08, docs/03, docs/04 và docs/07.
Tích hợp Pure Game Engine vào GameService + repositories, hoàn thiện
GET /api/game/state, POST /api/game/choose, POST /api/game/restart.
Bắt buộc: PostgreSQL transaction/locking, CSRF, Idempotency-Key,
serverNow do backend cung cấp, public DTO allowlist, journal append-only.

Viết integration tests thực cho replay, 2 request concurrent,
cooldown chưa hết, hidden choice giả mạo, rollback lỗi giữa transaction,
early/late ending và restart. Không viết giao diện React.
Báo các test thực sự đã chạy; dừng khi G5 đạt hoặc báo BLOCKED.
```

## 12. Giai đoạn 6 — Frontend React, 5 màn hình

**Tài liệu chủ quản:** `05_UI_UX_SPEC.md` + Public DTO trong `04_DATABASE_API_SPEC.md`.

### 12.1. Phạm vi UI

1. **Login/Register:** số điện thoại + PIN 4–6 số; validation, loading, lỗi, logout.
2. **Game/Choice:** tuổi, stage, ảnh placeholder, 4 chỉ số visible, story, choices đủ điều kiện, xác nhận lựa chọn nếu đã duyệt.
3. **Waiting:** đếm ngược dựa `serverTime` và `nextAvailableAt`, câu suy ngẫm an toàn, nút mở nhật ký.
4. **Journal:** timeline các mốc, lựa chọn, `journalNote`/`consequenceText` theo DTO.
5. **Ending:** ending type/title/age/summary, chỉ số visible, xem nhật ký, restart.

### 12.2. Quy tắc chống lỗi UI

- Frontend không tự tính hiệu ứng và cập nhật chỉ số thật trước khi có response server.
- Không lưu hidden stats hay story raw ở state, cache, source map hoặc localStorage.
- Không lưu PIN sau khi gửi login; session dùng cookie đã thiết kế.
- Nút chọn/restart disabled khi request đang gửi; dùng idempotency key cho retry an toàn.
- Mạng lỗi sau khi bấm chọn: ưu tiên tải lại state/replay với key theo hợp đồng 04, không tạo lựa chọn thứ hai với key mới một cách vô thức.
- Đồng hồ chờ chỉ phục vụ hiển thị; **server** mới quyết định lượt đã sẵn sàng.
- Khi đếm về 0, refresh state thay vì mở khóa choice do frontend tự quyết định.
- `waiting`/`ended` không hiển thị pending event; khi `event=null` không render `event.choices` trực tiếp.
- Có trạng thái skeleton/loading, hết phiên, retry, lỗi kết nối và nội dung rỗng.
- Thiết kế mobile-first, đọc tốt trên điện thoại và hỗ trợ bàn phím/screen reader.

### 12.3. Gate G6

- Năm màn hình hoạt động với API thật, không chỉ mock screenshots.
- Refresh/đăng nhập lại giữ đúng trạng thái, journal và cooldown.
- Không lộ hidden stats trong UI, props, serialized state hoặc bundle.
- Có kiểm thử component/interaction và a11y theo tài liệu 07.
- Frontend build production thành công và responsive trên các breakpoint đã duyệt.

### 12.4. Prompt

```text
Thực hiện CHỈ GIAI ĐOẠN 6 theo docs/08 và docs/05.
Dùng PublicGameState và API contract đã implement ở docs/04;
không đọc storyEvents.json ở frontend. Tạo 5 màn hình Login,
Game, Waiting, Journal, Ending, thiết kế mobile-first dạng sổ tay.
Đảm bảo loading/error/empty/session-expired, server-time countdown,
choice confirmation theo quyết định đã duyệt, idempotent retry.

Không optimistic update chỉ số, không render hidden stats/rules.
Chạy UI tests, typecheck, lint và frontend production build;
báo rõ kết quả, chưa triển khai Capacitor hoặc tính năng ngoài MVP.
```

## 13. Giai đoạn 7 — Tích hợp, kiểm thử E2E, CI và sửa lỗi

**Tài liệu chủ quản:** `07_TESTING_ACCEPTANCE.md`.

### 13.1. Kiểm thử bắt buộc

- **Unit:** Game Engine, hidden conditions, tags, effects, transitions, endings, DTO mapper.
- **Story validation:** schema, tham chiếu, đường đi tới ending, phiên bản pack.
- **API integration:** PostgreSQL transaction, session, CSRF, idempotency, concurrent choices, rollback.
- **E2E Playwright:** đăng ký → chơi → cooldown → nhật ký → ending; early ending/restart; nhân quả tuổi 18→20; logout/login lại; mạng chập chờn; giả mạo hidden choice.
- **Security:** response deep scan không có hidden fields; rate limit và phân quyền; không gửi raw story.
- **Migration:** DB sạch và DB đã có dữ liệu mẫu.
- **Build:** lint, typecheck, story:validate, tests, frontend/backend build.

### 13.2. Thiết kế test an toàn

- Dùng **PostgreSQL riêng cho test**, không dùng production DB.
- Điều khiển `serverNow` qua clock abstraction/test fixture; **không làm endpoint bypass cooldown trong production**.
- Test fixtures cố định; không gọi SMS thật hoặc dịch vụ bên ngoài.
- Trong CI, nếu thiếu PostgreSQL/migration thì integration phải `BLOCKED/FAIL`, không được đánh dấu PASS.
- Với bug về logic, thêm regression test rồi mới đóng issue.
- Secret scan và báo cáo test phải không tiết lộ PIN, token/cookie raw hay số điện thoại thật.

### 13.3. Quy tắc nghiệm thu theo 07

- **P0:** 100% được chạy và PASS; **P0 còn BLOCKED thì chưa nghiệm thu**.
- **P1:** 100% PASS để nghiệm thu chức năng; ngoại lệ phải được chủ dự án duyệt bằng văn bản kèm đánh giá rủi ro.
- Không còn Blocker/Critical; không bỏ qua lỗi mất dữ liệu, lộ thông tin hoặc phá cooldown.
- Coverage là mục tiêu tham khảo **[CẦN CHỐT]**, không thay cho test hành vi.
- CI phải FAIL khi P0 fail; không `continue-on-error` để che kết quả.

### 13.4. Gate G7

Đã có CI hoặc bộ lệnh chạy lại được, test results đầy đủ, tất cả P0/P1 theo điều kiện trên, tài liệu chạy local cập nhật và danh sách lỗi tồn đọng được phân loại.

### 13.5. Prompt

```text
Thực hiện CHỈ GIAI ĐOẠN 7. Dùng docs/07 làm chuẩn nghiệm thu.
Lập traceability matrix requirement -> test ID -> test file -> result.
Tích hợp unit, PostgreSQL integration và Playwright E2E với story
fixtures, chạy các script thực tại root repository, bổ sung GitHub
Actions CI nếu đã chốt cấu hình.

Ưu tiên test P0: login/session, server cooldown, hidden stats,
idempotency/concurrency/rollback, nhân quả tuổi 18→20, early/late
ending, restart, reload và journal. Không sửa production code để
bypass auth/cooldown/validator. Báo pass/fail/blocked/not run kèm log.
Dừng và nêu lỗi/decision blocker nếu chưa đạt gate.
```

## 14. Giai đoạn 8 — Bàn giao và nghiệm thu MVP nội bộ

### 14.1. Bộ bàn giao

- Cấu trúc repository và source code có thể cài lại từ lockfile.
- `.env.example`, hướng dẫn chạy local và cấu hình PostgreSQL/migrations.
- Hướng dẫn backup/restore dữ liệu thử nghiệm; không đưa credentials thật vào repo.
- Hướng dẫn tạo tài khoản thử nghiệm, kiểm tra cooldown/nhật ký/kết cục.
- Báo cáo test, danh sách bugs/known limitations, phiên bản story và version ứng dụng.
- Biên bản nghiệm thu theo `07_TESTING_ACCEPTANCE.md`, ghi rõ phạm vi **MVP nội bộ**.

### 14.2. Điều kiện không được ghi “Production-ready”

**Chưa được coi là sẵn sàng phát hành công khai** nếu thiếu một trong các nhóm sau:

- Xác minh quyền sở hữu số điện thoại (OTP hoặc phương án được duyệt) và khôi phục tài khoản an toàn.
- Quy trình backup/restore và migration production có kiểm chứng.
- Chính sách quyền riêng tư, dữ liệu người chơi, lưu trữ và xóa dữ liệu phù hợp nơi triển khai.
- HTTPS, cookie/security headers, rate limiting, secret management và kiểm tra lỗ hổng.
- Kiểm thử bảo mật và giám sát, logging an toàn; quy trình xử lý sự cố.
- Các chỉ tiêu hiệu năng và ngưỡng release đã được chủ dự án duyệt.

### 14.3. Prompt

```text
Thực hiện CHỈ GIAI ĐOẠN 8 theo docs/08 và docs/07.
Rà soát nghiệm thu MVP nội bộ, hoàn thiện README hướng dẫn cài đặt,
chạy app, seed dữ liệu giả, migration, backup/restore test và các
lệnh kiểm thử. Tổng hợp phiên bản ứng dụng/story pack, known issues,
P0/P1 test results, điều kiện chưa đạt cho public launch.

Không deploy public, không sử dụng data người chơi thật, không tự
xác nhận nghiệm thu thay tôi. Tạo biên bản để tôi xem và phê duyệt.
```

## 15. Mẫu câu lệnh điều phối Copilot dùng chung

**Prompt mở đầu cho mỗi phiên làm việc:**

```text
Dự án này có 8 tài liệu đặc tả ở docs/ và README.md.
Đọc trước docs/08_COPILOT_IMPLEMENTATION_GUIDE.md, sau đó đọc đầy đủ
các tài liệu được tham chiếu cho giai đoạn hiện tại.
Tôi giao GIAI ĐOẠN [N] — [TÊN] (không làm giai đoạn khác).

Trước khi sửa code:
1. Tóm tắt yêu cầu/gate của giai đoạn.
2. Kiểm tra code hiện tại, không ghi đè tùy tiện.
3. Liệt kê file tạo/sửa và các quyết định còn thiếu.
4. Nếu có blocker liên quan schema/luật game/bảo mật, báo ngay.

Sau khi sửa:
1. Chạy lint/typecheck/test/build phù hợp.
2. Báo thay đổi theo file, lệnh đã chạy, PASS/FAIL/BLOCKED/NOT RUN.
3. Đối chiếu gate và tự sửa lỗi trong phạm vi được giao.
4. Dừng lại, không tự chuyển Giai đoạn [N+1] khi tôi chưa duyệt.
```

**Prompt rà soát một lỗi đã phát hiện:**

```text
Lỗi: [mô tả chính xác + cách tái hiện].
Tìm nguồn lỗi trong code và đối chiếu docs liên quan.
Trước khi sửa, tạo hoặc cập nhật regression test phản ánh lỗi.
Sửa tối thiểu trong module sở hữu trách nhiệm, không đổi contract
hay bỏ qua validation/auth/cooldown. Chạy test liên quan và test
regression, báo kết quả thực, file đã sửa và rủi ro còn lại.
```

**Prompt kiểm tra không rò rỉ dữ liệu:**

```text
Rà soát tất cả API responses, UI state, source maps, frontend assets,
logs và debug output để tìm đường rò rỉ raw story, hidden conditions,
các chỉ số ẩn khi đang sống, PIN hoặc session token. Ending trả năm điểm theo allowlist đã xác thực. Viết test tự động
kiểm tra public DTO theo allowlist và deep traversal; không chỉ
kiểm tra bằng cách tìm text trong một component. Báo vị trí lỗi,
nguy cơ và kết quả test thực tế. Không thay đổi logic gameplay.
```

## 16. Ma trận truy vết tối thiểu

Copilot phải duy trì ma trận này hoặc một file test traceability tương đương sau khi bắt đầu triển khai. **Các đường dẫn test dưới đây là ví dụ mục tiêu, không khẳng định đã tồn tại.**

| Yêu cầu | Nguồn chủ quản | Module chính | Bằng chứng kiểm thử bắt buộc |
|---|---|---|---|
| PIN + session an toàn | 04, 07 | AuthService / SessionService | Login sai/đúng, expiry, CSRF, rate limit |
| Một current save/user | 04 | Prisma + Repository | Unique constraint, concurrent restart |
| Condition & hidden choice | 03, 06 | Engine conditions | Unit test + API forged choice |
| Clamp visible stats | 03 | Engine effects | Unit boundary 0/100 |
| Cooldown server | 03, 04 | GameService + Clock | Test `before/at/after` deadline |
| Journal append-only | 03, 04 | JournalRepository | Transaction tests + reload state |
| Idempotent choose | 04 | GameService | Replay cùng key; conflict khác payload |
| Không double apply | 04, 07 | Locking/Transaction | Hai concurrent POST trong PostgreSQL |
| Ending & restart | 03, 04 | Endings + GameService | Early/late E2E, archive old save |
| Nhân quả tuổi 18→20 | 03, 06, 07 | Story fixtures + Engine | E2E hai nhánh khác nhau |
| Không lộ chỉ số ẩn | 02, 04, 05, 07 | Public DTO + Frontend | Deep scan API/UI bundle |
| Waiting không lộ pending event | 04, 05 | State DTO Mapper | Response contract test |
| Story version nhất quán | 02, 06 | Registry/Repository | Mở lại save khi dùng pack cũ |
| Five-screen responsive UI | 05, 07 | React pages | Component + Playwright + a11y |

## 17. Hợp đồng báo cáo sau mỗi giai đoạn

Copilot phải trả một báo cáo theo mẫu **ngắn nhưng có thể kiểm chứng**:

```md
# BÁO CÁO GIAI ĐOẠN [N] — [TÊN]

## Phạm vi
- Yêu cầu được giao:
- Các tài liệu đã đọc:
- Ngoài phạm vi (chưa làm):

## File đã tạo/sửa
| Path | Tác động | Lý do |
|---|---|---|

## Lệnh đã chạy và kết quả
| Lệnh | PASS / FAIL / BLOCKED / NOT RUN | Bằng chứng / lỗi |
|---|---|---|

## Test cases
| Test ID | Mô tả | Kết quả | Ghi chú |
|---|---|---|---|

## Gate
- Tiêu chí đạt:
- Tiêu chí chưa đạt:
- Blockers / quyết định còn cần duyệt:
- Bugs / rủi ro còn lại:

## Kết luận
- ĐỀ XUẤT NGHIỆM THU / CHƯA ĐẠT / BLOCKED
- Chờ chủ dự án xác nhận trước khi chuyển giai đoạn.
```

Không dùng bảng báo cáo để **tự tạo bằng chứng**. Nếu chưa chạy command, ghi `NOT RUN`; nếu môi trường không sẵn sàng, ghi `BLOCKED` và chỉ rõ phụ thuộc.

## 18. Quy định Git và quản lý thay đổi

- Trước khi triển khai giai đoạn mới, ưu tiên một commit/checkpoint có thể quay lại.
- Mỗi thay đổi tập trung vào một phạm vi: `chore/workspace`, `feat/story-validator`, `feat/auth`, `feat/game-engine`, `feat/game-api`, `feat/ui`, `test/e2e`, ...
- Không commit `node_modules/`, `.env`, token, private keys, production dumps, raw user records.
- Không chạy `git reset --hard`, `git clean -fd`, xóa migrations hoặc force push khi chưa có xác nhận rõ ràng của người dùng.
- Database migrations đã phát hành phải được quản lý có phiên bản; tránh sửa migration cũ đã được áp dụng ở môi trường có dữ liệu.
- Nếu thay contract/API/schema phải cập nhật docs, shared types và test cùng thay đổi.
- Sau khi sửa lỗi, nêu danh sách file đã tác động; tránh refactor toàn repo ngoài yêu cầu.

## 19. Các lỗi Copilot cần chủ động tránh

| Lỗi thường gặp | Cách phòng tránh |
|---|---|
| Viết toàn bộ game trong một prompt | Giao theo giai đoạn và gate |
| Tự chọn luật còn `[CẦN CHỐT]` | Audit + decision log trước khi implement |
| Tạo frontend trước contract backend | Duyệt public DTO/API trước |
| Để `storyEvents.json` trong public | Chỉ loader backend + validator CLI |
| Tự cộng chỉ số ở React | Server xử lý trong engine/service |
| Tính cooldown bằng giờ thiết bị | Server kiểm tra; UI chỉ đếm hiển thị |
| Double click cộng chỉ số hai lần | Idempotency + DB lock + transaction test |
| Chọn event khác khi `nextEventId` sai | Fail closed + rollback và sửa story |
| Đồng bộ sai integer/decimal money | Chốt DB-D01, đồng bộ 03/04/05/06/07 |
| Lưu nhật ký ở localStorage | Append-only DB, public journal DTO |
| Gửi toàn bộ DB save ra API | DTO allowlist |
| Dùng mock DB để nói đã test concurrent | Integration thật trên PostgreSQL |
| Tuyên bố `npm test` PASS nhưng script rỗng | Kiểm tra script/test runner và output |
| Bỏ qua test P0 để kịp tiến độ | Gate không được bỏ qua tự động |
| Triển khai public bằng đăng ký phone+PIN chưa OTP | Chỉ MVP nội bộ; public launch cần xác minh + recovery |

## 20. Checklist nghiệm thu tài liệu hướng dẫn số 08

### 20.1. Đã có trong tài liệu

- [x] Quy định vai trò, nguồn sự thật và xử lý tài liệu mâu thuẫn.
- [x] Bảng quyết định mở, mức ảnh hưởng và điều kiện dừng.
- [x] Kế hoạch Giai đoạn 0–8 với mục tiêu và điều kiện nghiệm thu.
- [x] Prompt Copilot cụ thể cho từng giai đoạn.
- [x] Ranh giới Game Engine / Story Pack / API / UI.
- [x] Kiểm soát dữ liệu nhạy cảm, cooldown, giao dịch, idempotency và bảo mật.
- [x] Bộ lệnh kiểm thử mục tiêu, traceability và mẫu báo cáo.
- [x] Phân biệt nghiệm thu MVP nội bộ với sẵn sàng phát hành công khai.

### 20.2. Chưa được thực hiện chỉ bằng việc tạo tài liệu

- [ ] Chủ dự án duyệt các quyết định nghiệp vụ và kỹ thuật chặn triển khai.
- [ ] Audit dự án thực tế trong VS Code.
- [ ] Tạo mã nguồn, database, UI và story validator.
- [ ] Chạy lint, typecheck, migration, test và build trên mã nguồn thật.
- [ ] Nghiệm thu MVP bằng bằng chứng thực tế.
- [ ] Rà soát các yêu cầu phát hành công khai.

---

## 21. Cách bắt đầu ngay sau khi thêm file này vào VS Code

1. Lưu file vào `life-choice-game/docs/08_COPILOT_IMPLEMENTATION_GUIDE.md`.
2. Mở Copilot Chat ở **thư mục gốc của dự án**.
3. Sao chép **prompt ở mục 6.4** để thực hiện **Giai đoạn 0**.
4. Xem báo cáo `[CẦN CHỐT]` và duyệt các quyết định ảnh hưởng trực tiếp đến giai đoạn sắp triển khai.
5. Sau khi chốt, dùng **prompt ở mục 7.4** để bắt đầu **Giai đoạn 1**, không yêu cầu lập trình toàn bộ game ngay.
6. Mỗi lần kết thúc giai đoạn, yêu cầu Copilot xuất báo cáo theo **mục 17** và đối chiếu gate trước khi chuyển giai đoạn.

**Quy tắc cuối cùng:** Copilot hỗ trợ triển khai mã nguồn; **chủ dự án sở hữu quyết định về sản phẩm và nghiệm thu**. Một giai đoạn chỉ hoàn thành khi có đủ thay đổi, kiểm thử thực tế và xác nhận phù hợp — không phải chỉ vì Copilot thông báo “đã xong”.
