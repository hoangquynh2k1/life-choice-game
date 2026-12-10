# 02 — SYSTEM ARCHITECTURE

**Dự án:** Life Choice Game — Game Mô Phỏng Cuộc Đời & Ngã Rẽ  
**Phiên bản tài liệu:** 2.0 — đồng bộ quyết định 2026-12-10  
**Trạng thái:** Bản đặc tả kiến trúc đề xuất cho MVP; những điểm chưa được chủ dự án phê duyệt đánh dấu **[CẦN CHỐT]**  
**Tài liệu tham chiếu:** `README.md`, `01_PROJECT_OVERVIEW.md`, `03_GAME_ENGINE_SPEC.md`, `06_STORY_DATA_SPEC.md`. Các hợp đồng API/DB chính thức sẽ được chốt trong `04_DATABASE_API_SPEC.md`.

> **Vai trò:** Quyết định *hệ thống được chia thành những phần nào, phần nào sở hữu dữ liệu nào, chúng trao đổi ra sao và được triển khai/kiểm thử thế nào*. Tài liệu này không thay đổi luật chơi trong 03 hoặc schema sự kiện trong 06.

---

## Kiến trúc bổ sung — Nhân, Duyên và Chiêm nghiệm (Story Schema 2.0)

- `OriginSelector` (server-side) đọc **3 preset Nhân** và **3 preset Duyên**, chọn mỗi loại một lần trong transaction tạo save; lưu profile ID, config version và snapshot. Test inject selector giả để tái hiện mọi tổ hợp.
- `StoryLoader/Validator` nhận **schemaVersion = "2.0"** và kiểm tra `ageMonths`, điều kiện `minBurden`, `minMorality`, `minWisdom`, `minWillpower`, `requiredFamilyTags`, `excludedFamilyTags`, hiệu ứng `traits` và reflection.
- `GameEngine` là hàm thuần áp dụng delta các chỉ số số nguyên ngay khi choose; `ReflectionService` chỉ đọc quyền mở khóa theo `storyAgeMonths`, **không** cộng lại delta.
- `Public DTO Mapper` chỉ trả bốn chỉ số đời sống khi save đang sống, dữ liệu mở đầu đã lọc, trạng thái khóa Nhật ký; chỉ trả **năm điểm ẩn** trong `ending` đã hoàn tất và đã xác thực chủ save.
- `Journal/ReflectionRepository` lưu bản ghi bất biến và thời điểm mở theo tháng tuổi. Endpoint đọc reflection thực thi kiểm tra save/user/tuổi trên backend.
- Preset/storyVersion bất biến với save đã tạo; không được thay đổi preset cũ đang được tham chiếu. Cooldown UTC theo server **độc lập** với tháng tuổi truyện.

**Luồng tạo đời:** đăng nhập → tạo save một lần → chọn 1 Nhân + 1 Duyên → lưu snapshot và intro → entry event → lựa chọn → cập nhật chỉ số + journal/reflection nguyên tử → mở reflection khi đủ tuổi → ending và tổng kết.

**Chưa phê duyệt:** chi tiết preset, điểm khởi tạo, trọng số chọn và kế hoạch migration đối với dữ liệu thật nếu đã có. Các sơ đồ/model cũ có `composure` ở các mục sau là **mẫu v1 cần thay bằng mô hình v2**, không được sao chép nguyên trạng khi triển khai mới.

---

## 1. Mục tiêu kiến trúc và giới hạn

### 1.1. Mục tiêu

1. Một ứng dụng web **mobile-first**, truy cập bằng trình duyệt điện thoại và máy tính.
2. Đăng nhập/đăng ký bằng **số điện thoại + PIN 4–6 số**; tiến trình được lưu bền vững trên server.
3. Backend là nơi duy nhất quyết định sự kiện, điều kiện mở khóa, effects, kết cục và cooldown.
4. Kịch bản trong JSON riêng, có validator và phiên bản; có thể mở rộng mà không sửa React hoặc viết lại Game Engine.
5. Ghi một lượt chơi **nguyên tử**, chống double-click, request trùng và xử lý đồng thời.
6. Giữ số thô `karma`, `burden`, `morality`, `wisdom`, `willpower` tại backend khi đang sống; chỉ đưa năm điểm lên ending cho chủ save đã xác thực.
7. Có thể build/kiểm thử tự động, triển khai dưới HTTPS và về sau đóng gói Capacitor.

### 1.2. Ngoài phạm vi MVP

- Multiplayer, chat, bảng xếp hạng, cửa hàng và thanh toán.
- CMS chỉnh sửa kịch bản trực tuyến.
- Sinh truyện bằng AI tại thời gian chạy.
- Random tuyến sự kiện, `nextEventRules`, weighted events hoặc event queue (chưa được phê duyệt trong 06).
- Ứng dụng native riêng; Capacitor chỉ là yêu cầu tương thích tương lai.

### 1.3. Nguyên tắc thiết kế

- **Modular monolith:** một backend Express, chia module rõ ràng; không cần microservice trong MVP.
- **Domain tách IO:** luật game là các hàm TypeScript thuần, không phụ thuộc Express/React/ORM hoặc đồng hồ hệ thống.
- **Single source of truth:** trạng thái game ở PostgreSQL; story pack bất biến tại backend; thời gian thuộc server.
- **Contract-first:** định nghĩa API DTO và schema trước khi nối frontend–backend.
- **Fail closed:** dữ liệu story không hợp lệ hoặc save không nhất quán thì không tự sửa, không chọn event thay thế ngẫu nhiên.
- **Least privilege:** backend chỉ trả dữ liệu cần hiển thị; browser không truy cập DB hoặc raw story.
- **Reproducibility:** mỗi save gắn `storyVersion`; cùng save + event + choice + story version cho cùng kết quả.

## 2. Quyết định công nghệ cho MVP

| Lớp | Công nghệ định hướng | Lý do |
|---|---|---|
| Ngôn ngữ | **TypeScript** cho frontend, backend, modules dùng chung | Giảm sai lệch cấu trúc dữ liệu, thuận tiện kiểm thử |
| Frontend | **React + Vite** | Mobile-first SPA, dễ triển khai và bọc Capacitor |
| Định tuyến UI | React Router | Năm màn hình/chế độ và điều hướng rõ ràng |
| Styling | **TailwindCSS** | Đảm bảo responsive và dễ nhất quán giao diện |
| Backend | **Node.js LTS + Express** | API REST nhẹ, hệ sinh thái rộng |
| Database | **PostgreSQL** | Transaction, row lock, ràng buộc dữ liệu và migration |
| Data access | **Prisma ORM** + truy vấn transaction có khóa hàng khi cần | Truy cập kiểu dữ liệu rõ ràng, migration; cho phép SQL có kiểm soát khi ORM chưa đáp ứng locking |
| Validation | **Zod** cho HTTP payload/DTO; **JSON Schema + Ajv** cho story data | Phân biệt hợp đồng API và dữ liệu biên tập |
| Xác thực | **Argon2id** cho PIN; **opaque session token** ngẫu nhiên lưu trong cookie HttpOnly | Hash mạnh, phiên thu hồi được trên server |
| Testing | Vitest (unit), Supertest (API), Playwright (E2E) | Phù hợp TypeScript/React/Express |
| Chạy cục bộ | npm workspaces, PostgreSQL qua Docker Compose (tùy môi trường) | Chạy đồng bộ các package trong một repository |
| CI | GitHub Actions hoặc hệ CI tương đương | Lint, type-check, test, validate story, build |

**[CẦN CHỐT — AR-D01]** Đây là **stack khuyến nghị**, chưa phải quyết định được chủ dự án phê duyệt. Không thay Express bằng FastAPI, Prisma bằng ORM khác hoặc PostgreSQL bằng MongoDB khi triển khai mà không ghi lại quyết định và ảnh hưởng. Khi chốt, khóa phiên bản thư viện trong `package-lock.json` và dùng Node.js LTS đang được hỗ trợ ở thời điểm triển khai, không hard-code một phiên bản đã hết hỗ trợ.

**Vì sao không dùng SQLite làm production mặc định?** MVP có đăng nhập, lượt chọn nguyên tử và có thể có nhiều thiết bị cùng truy cập. PostgreSQL hỗ trợ tốt việc khóa một save trong transaction và unique index có điều kiện. SQLite có thể dùng thử nghiệm độc lập nếu được phê duyệt, nhưng không được ngầm thay đổi chiến lược concurrency.

## 3. Sơ đồ kiến trúc tổng quan

```mermaid
flowchart TD
    P[Người chơi - Trình duyệt / Mobile] --> FE[React SPA / Vite build]
    FE -->|HTTPS /api, cookie phiên| API[Express API]
    API --> AUTH[Auth & Session Service]
    API --> GAME[Game Application Service]
    GAME --> ENGINE[Pure Game Engine]
    GAME --> REPO[Repositories / Transactions]
    GAME --> PACK[Story Pack Registry / Loader]
    PACK --> JSON[storyManifest.json + storyEvents.json]
    AUTH --> REPO
    REPO --> PG[(PostgreSQL)]
    API --> DTO[Public DTO Mapper]
    DTO --> FE
    VALID[Story Validator / CLI] --> JSON
    CI[CI Pipeline] --> VALID
    CI --> FE
    CI --> API
```

**Quy tắc đường đi:** trình duyệt gọi API, không gọi trực tiếp Game Engine hay DB. `DTO Mapper` là ranh giới lọc dữ liệu bắt buộc. File story JSON chỉ nằm trong artefact backend (hoặc kho nội dung riêng có quyền truy cập server), không nằm trong `frontend/public`, bundle JS, source map public hoặc endpoint tĩnh.

### 3.1. Ranh giới tin cậy

| Vùng | Dữ liệu có thể nắm giữ | Không được làm |
|---|---|---|
| Frontend/browser (không tin cậy) | Chỉ số hiện, sự kiện đã mở, lựa chọn hợp lệ, journal hiển thị, serverTime và cooldown | Không giữ số thô hidden stats, rule conditions, raw story hoặc mã PIN sau khi gửi |
| API/controller | Phiên đăng nhập và request đã validate | Không tự tính effects hoặc tin `remainingMs` client |
| Game application service | Trạng thái save đầy đủ, story pack, transaction | Không trả nguyên object save/story cho client |
| Game Engine thuần | Snapshot save + story event + choice + dữ liệu cấu hình | Không gọi DB, HTTP, `Date.now()` hoặc side effect |
| Database | Users, sessions, saves, journal, idempotency | Không cho frontend kết nối trực tiếp |
| Story pack | Điều kiện, hidden effects, tuyến truyện, ending | Không được host công khai trong static assets |

## 4. Cấu trúc repository mục tiêu

Cấu trúc dưới đây cụ thể hóa `README.md` và tệp nạp story trong `06_STORY_DATA_SPEC.md`.

```text
life-choice-game/
├── README.md
├── .gitignore
├── .env.example                 # Không có giá trị bí mật thực
├── package.json                 # npm workspaces / scripts toàn repo
├── package-lock.json
├── tsconfig.base.json
├── docs/
│   ├── 01_PROJECT_OVERVIEW.md
│   ├── 02_SYSTEM_ARCHITECTURE.md
│   ├── 03_GAME_ENGINE_SPEC.md
│   ├── 04_DATABASE_API_SPEC.md
│   ├── 05_UI_UX_SPEC.md
│   ├── 06_STORY_DATA_SPEC.md
│   ├── 07_TESTING_ACCEPTANCE.md
│   └── 08_COPILOT_IMPLEMENTATION_GUIDE.md
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.ts
│   ├── public/                    # Chỉ asset công khai, KHÔNG có story raw
│   └── src/
│       ├── app/                   # App, router, providers
│       ├── pages/                 # Login, Game, Waiting, Journal, Ending
│       ├── components/            # StatBar, StoryCard, ChoiceButton, ...
│       ├── features/
│       │   ├── auth/
│       │   ├── game/
│       │   └── journal/
│       ├── services/              # API client, xử lý lỗi
│       ├── hooks/                 # useServerClock, hooks đọc API
│       ├── styles/
│       └── main.tsx
├── backend/
│   ├── package.json
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── migrations/
│   ├── src/
│   │   ├── server.ts              # Bind cổng, shutdown
│   │   ├── app.ts                 # Express app và middleware
│   │   ├── config/                # Đọc/validate env, defaults đã duyệt
│   │   ├── api/
│   │   │   ├── routes/
│   │   │   ├── controllers/
│   │   │   ├── middleware/         # auth, validation, error, limits
│   │   │   └── dto/                # Map và whitelist public response
│   │   ├── modules/
│   │   │   ├── auth/               # AuthService, SessionService
│   │   │   ├── game/               # GameService, SaveRepository
│   │   │   └── journal/            # JournalRepository
│   │   ├── domain/
│   │   │   └── game/
│   │   │       ├── conditions.ts
│   │   │       ├── effects.ts
│   │   │       ├── transitions.ts
│   │   │       ├── endings.ts
│   │   │       ├── invariants.ts
│   │   │       └── types.ts
│   │   ├── story/
│   │   │   ├── loadStoryPack.ts
│   │   │   ├── storyRegistry.ts
│   │   │   └── validateStoryPack.ts
│   │   └── infrastructure/
│   │       ├── db/
│   │       ├── clock/
│   │       ├── logging/
│   │       └── security/
│   └── tests/                     # API/integration tests backend
├── shared/
│   ├── package.json
│   └── src/
│       ├── api-contracts/         # Public DTO, error codes, request types
│       └── index.ts
├── story/
│   ├── README.md
│   ├── storyManifest.json
│   ├── storyEvents.json           # Nguồn nạp DUY NHẤT của MVP
│   ├── schema/
│   │   ├── story-event.schema.json
│   │   └── story-manifest.schema.json
│   ├── samples/
│   ├── archive/                  # Snapshot bất biến theo storyVersion
│   ├── events/                   # Tư liệu biên tập tùy chọn; không nạp trực tiếp
│   └── endings/                  # Tư liệu biên tập tùy chọn; không nạp trực tiếp
├── assets/
│   ├── characters/
│   ├── backgrounds/
│   └── ui/
├── scripts/
│   └── validate-story.ts
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── .github/
│   └── workflows/ci.yml
└── docker-compose.yml            # PostgreSQL local, không bắt buộc production
```

**Lưu ý tránh nhầm:** `assets/` chứa nguồn ảnh để quản lý; ảnh đã được phê duyệt có thể được build/copy sang `frontend/public` hoặc import frontend. **Không copy thư mục `story/` như tài nguyên công khai.** Các thư mục chưa sử dụng ngay không cần chứa code giả, có thể để file `.gitkeep`.

**Kiểm soát thay đổi:** Nếu Copilot muốn đổi tên module hoặc dời thư mục, phải giữ đúng ranh giới và cập nhật README, tài liệu này, scripts/tests liên quan. Không tạo song song nhiều folder cùng làm một trách nhiệm.

## 5. Backend: phân tầng và trách nhiệm

### 5.1. API Layer (Express)

- Xác thực session, kiểm tra nguồn request và chống abuse.
- Validate request body/query/header bằng Zod; từ chối input ngoài hợp đồng.
- Nhận `eventId`, `choiceId` và idempotency key — **không nhận effects, hidden stats, tuổi hoặc timestamp do client tự khai**.
- Gọi application service; chuyển kết quả qua Public DTO Mapper.
- Map lỗi có mã nghiệp vụ sang HTTP status mà không để lộ stack trace, điều kiện ẩn hay DB detail.

**Không đặt** phép cộng trừ stats, chọn event hoặc tính cooldown trong controllers.

### 5.2. Application Service

`AuthService` quản lý tài khoản/phiên; `GameService` điều phối vòng chơi; `JournalService`/repository đọc nhật ký.

`GameService.choose` phải:

1. Xác minh user và save current thuộc user.
2. Mở transaction, khóa hàng save hoặc dùng optimistic concurrency có kiểm tra `version`.
3. Chốt thời gian đáng tin cậy từ server qua `Clock` được inject.
4. Kiểm tra `isEnded`, cooldown, event hiện tại, điều kiện event và choice.
5. Áp dụng các hàm pure của Game Engine cho effects và tags.
6. Ghi một journal entry, phân giải ending/`nextEventId`, cập nhật tuổi/cooldown/phiên bản.
7. Lưu idempotency record và commit tất cả cùng transaction.
8. Trả trạng thái đã map sang public DTO.

**Tính nguyên tử:** không được commit nếu phát sinh lỗi validation, ending, transition hoặc ghi journal. Controller không tự mở transaction con rời rạc để cập nhật stats rồi mới ghi journal.

### 5.3. Domain Game Engine (không IO)

Các hợp đồng hàm (tên minh họa để thống nhất trách nhiệm):

```ts
matchesConditions(save: GameSnapshot, condition: Condition): boolean
getAvailableChoices(save: GameSnapshot, event: StoryEvent): PublicChoice[]
applyEffects(save: GameSnapshot, effects: ChoiceEffects): GameSnapshot
resolveTransition(after: GameSnapshot, choice: StoryChoice, pack: StoryPack): TransitionResult
resolveEnding(after: GameSnapshot, target: StoryEvent | null, currentAge: number): EndingResult | null
assertGameInvariants(save: GameSnapshot): void
```

- Input là snapshot bất biến; output là dữ liệu mới.
- Không gọi DB, thư viện React, Express, logger HTTP hoặc `Date.now()`.
- Không dùng `Math.random()` trong MVP.
- Logic clamp `health/mind/social` về 0–100, đơn vị `money` và giới hạn chỉ số ẩn theo **03_GAME_ENGINE_SPEC.md** và các quyết định đã chốt. Các giá trị chưa chốt phải được đặt trong cấu hình/versioned tests thay vì rải magic number.
- `nextEventId` tường minh, không tự quét hoặc random event khác khi đích sai.

### 5.4. Story subsystem

- `loadStoryPack`: đọc manifest và `storyEvents.json`, parse và validate.
- `validateStoryPack`: kiểm tra cấu trúc, tham chiếu, điều kiện, đường đi, tuổi, endings và các fixture đã định nghĩa trong 06.
- `storyRegistry`: truy xuất **đúng** `save.storyVersion`; không thay kịch bản đang chơi khi deploy bản mới.
- Nếu story pack đã tham chiếu bởi save cũ bị thiếu hoặc không hợp lệ: trả lỗi server có giám sát, không lặng lẽ chuyển save sang version mới.

### 5.5. Infrastructure Layer

- Repository/ORM, transaction và row locking.
- `Clock` trừu tượng hóa `now()` phục vụ test cooldown.
- Logging có request ID và redaction.
- Mã hóa/hashing, quản lý cookie và bảo vệ tài khoản.

## 6. Frontend: tổ chức màn hình và trạng thái

### 6.1. Năm màn hình/chế độ

| Màn hình | Route đề xuất | Nguồn dữ liệu |
|---|---|---|
| Đăng nhập/đăng ký | `/login` | Form local; `POST /api/auth/login-or-register` |
| Sự kiện và lựa chọn | `/game` | `GET /api/game/state`, `POST /api/game/choose` |
| Chờ lượt | `/waiting` | `GET /api/game/state`, nội suy đồng hồ trình bày |
| Nhật ký | `/journal` | `GET /api/game/state` (MVP), phân trang sau nếu cần |
| Kết thúc | `/ending` | `GET /api/game/state`; `POST /api/game/restart` |

**Lưu ý:** `waiting`/`ready`/`ended` là trạng thái suy ra từ dữ liệu server, không phải game states do React tự lưu độc lập. URL có thể điều hướng, nhưng người chơi truy cập trực tiếp `/game` khi đang cooldown vẫn phải thấy giao diện chờ; khi đã kết thúc sẽ thấy ending.

### 6.2. Phân lớp frontend

- **Pages:** phối hợp layout và những thành phần trực quan lớn, không tính luật game.
- **Features:** logic giao diện của từng nhóm nghiệp vụ; hooks lấy state và gửi action.
- **Services/apiClient:** định dạng request, cookie credentials, xử lý status và lỗi; không tự tạo dữ liệu story.
- **Shared public contracts:** chỉ import types public an toàn. Không import trực tiếp `backend/src/domain` hay `story/`.
- **Components:** `StatBar`, `CharacterPortrait`, `StoryCard`, `ChoiceList`, `Countdown`, `JournalTimeline`, `EndingSummary`.

### 6.3. Trạng thái tải và đồng bộ

- Bắt buộc có loading skeleton hoặc thông báo tải, empty/error/retry, expired session và network offline.
- Khi submit choice: disable nút để tránh thao tác lặp ở UI; đồng thời **server vẫn phải tự chống gửi trùng**.
- Nếu API lỗi `COOLDOWN_ACTIVE`, `EVENT_MISMATCH` hoặc `CONCURRENT_MODIFICATION`, hiển thị thông báo phù hợp và tải lại state; không sửa state gameplay bằng cách đoán.
- Sau khi chọn, hiển thị `consequenceText` lấy từ kết quả **đã commit** ở backend, không tự tính theo JSON trong trình duyệt.
- Không dùng `localStorage` để lưu PIN, session token, stats hoặc save như dữ liệu có thẩm quyền; có thể dùng cho thiết lập giao diện không nhạy cảm.

### 6.4. Đồng hồ đếm ngược

- API gửi `serverTime`, `nextAvailableAt` và `remainingMs`.
- Frontend dùng `serverTime` làm mốc chỉnh sai lệch đồng hồ thiết bị, rồi giảm dần để hiển thị mượt.
- Khi bộ đếm về 0, tải lại `GET /api/game/state` để xác nhận đã mở lượt; **không tự mở nút chọn chỉ vì clock UI chạm 0**.
- Khi tab được mở lại từ background hoặc kết nối mạng trở lại, refresh state.

## 7. Story pack, phiên bản và phát hành nội dung

### 7.1. Nguồn truyện duy nhất trong MVP

`story/storyManifest.json` xác định `storyVersion`, `schemaVersion`, `entryEventId` và `eventsFile`; `story/storyEvents.json` chứa **mảng event đầy đủ** theo 06. Thư mục `events/` hoặc `endings/` chỉ là nguồn biên tập tùy chọn và **không được runtime nạp đồng thời** để tránh event trùng.

Mẫu manifest (định nghĩa chi tiết thuộc tài liệu 06):

```json
{
  "schemaVersion": "2.0",
  "storyVersion": "1.0.0",
  "entryEventId": "evt_06_first_day",
  "eventsFile": "storyEvents.json",
  "language": "vi-VN"
}
```

### 7.2. Quy tắc version và save

- Mỗi save ghi `storyVersion` khi được tạo.
- Mọi lượt của save truy cập story pack theo chính version đó.
- Không sửa nội dung của một version đã phát hành và đang được saves tham chiếu.
- Bản mới có version mới; chỉ save mới mặc định dùng version mới sau khi đã validate.
- **[CẦN CHỐT — AR-D02]** Cách giữ snapshot version cũ: khuyến nghị lưu versioned immutable pack trong storage/backend deployment; cần có chính sách migration trước khi bỏ support version cũ.
- Không trả `conditions`, `effects`, `nextEventId`, `storyVersion` chi tiết nội bộ hoặc raw story pack cho người chơi nếu không phục vụ hiển thị. `storyVersion` có thể ở metadata chẩn đoán nội bộ khi cần, không phải public field bắt buộc.

### 7.3. Story validation pipeline

Các bước bắt buộc trước deploy:

1. Parse UTF-8 JSON, không comments/trailing comma.
2. Validate manifest schema và event JSON Schema (Ajv).
3. Kiểm tra uniqueness event/choice ID, tags, ranges và references.
4. Kiểm tra `nextEventId` có thật, tuổi không đi ngược trái quy tắc, paths tới ending và unreachable nodes.
5. Chạy các fixture kiểm tra transitions/ending/hidden choices bằng Game Engine.
6. Đối chiếu storyVersion với snapshot cũ và báo lỗi khi tái sử dụng cùng version cho nội dung khác.
7. Thất bại nếu có lỗi nghiêm trọng; không khởi động app bằng cách bỏ qua event lỗi.

**Cảnh báo về đường chuyển tiếp:** Trong MVP, một `choice.nextEventId` chỉ có **một đích cố định**. Nếu đích không thỏa điều kiện sau effects, lượt đó phải rollback và báo lỗi kỹ thuật, không cố chuyển sang một event khác. Bộ validator và fixture phải bắt lỗi này từ trước.

## 8. Thiết kế dữ liệu ở mức kiến trúc

**Nguồn chính:** PostgreSQL. Các bảng bên dưới là mô hình đề xuất; trường, constraint, index và contract chính thức sẽ được khóa ở `04_DATABASE_API_SPEC.md`.

| Thực thể | Trường/ý nghĩa chính | Ghi chú |
|---|---|---|
| `users` | `id`, `phone_e164` unique, `pin_hash`, `created_at` | Không lưu PIN rõ; chuẩn hóa số |
| `auth_sessions` | `id`, `user_id`, `token_hash`, `expires_at`, `revoked_at`, `created_at` | Cookie chứa raw token; DB chỉ lưu hash |
| `game_saves` | `id`, `user_id`, `is_current`, `age`, `current_event_id`, 7 stats, `tags`, `story_version`, `next_available_at`, `is_ended`, ending metadata, `version`, timestamps | Một save = một cuộc đời; giữ save cũ sau restart nếu được chốt |
| `journal_entries` | `id`, `save_id`, `sequence`, `event_id`, `choice_id`, `age`, `event_title`, `choice_label`, `journal_note`, `consequence_text`, `created_at` | Nhật ký append-only; API trả mảng `journal` |
| `idempotency_records` | `id`, `user_id`, `save_id`, `request_key`, `request_fingerprint`, `outcome_reference`, `created_at`, `expires_at` | Chống retry/double processing |

### 8.1. Ràng buộc quan trọng

- `users.phone_e164` unique sau chuẩn hóa.
- Mỗi user có **tối đa một save hiện hành** (`is_current = true`), kể cả khi save đó đã kết thúc nhưng chưa restart. Khuyến nghị PostgreSQL partial unique index `(user_id) WHERE is_current = true`.
- Journal `UNIQUE(save_id, sequence)`; khóa ngoại đến đúng save.
- Chỉ số công khai clamp về 0–100 trong domain; thêm DB check phù hợp cho các invariant chắc chắn. `money` có thể âm.
- `game_saves.version` tăng mỗi lần xử lý lựa chọn/restart liên quan để hỗ trợ concurrency/diagnostics.
- Không xóa save cũ khi restart; trong **một transaction**, đánh dấu save cũ không current và tạo save mới. Chính sách lịch sử nhiều cuộc đời là **[CẦN CHỐT — AR-D03]** (đề xuất giữ).
- `journal_entries` là bảng thay vì JSON lớn trong `game_saves` để append, tìm kiếm và phân trang dễ hơn; **API vẫn trả `journal: []`** theo contract. Việc chọn cách lưu này cần được thể hiện trong 04.
- `idempotency_records` phải có uniqueness theo user/save/key và payload fingerprint; xử lý record và thay đổi save trong cùng transaction.

### 8.2. Kiểu dữ liệu và thời gian

- `id`: UUID/ULID hoặc khóa nhất quán đã chốt; story ID vẫn là chuỗi `evt_...`.
- Timestamps: lưu UTC dưới dạng `timestamptz`, trả ISO 8601 có timezone (`Z`).
- `money`: **[CẦN CHỐT — AR-D04]** dùng integer đơn vị điểm tài chính/đơn vị quy đổi, tránh floating-point khi xử lý giá trị tiền thật. Nếu chuyển sang VNĐ hoặc có phần lẻ, định nghĩa `numeric`/minor units rõ trong 04.
- `tags`: có thể dùng JSONB array hoặc bảng quan hệ; MVP đề xuất JSONB + validate chặt ở backend, không dùng tags do client gửi.
- `next_available_at`: nullable khi đã kết thúc; với save đang chơi luôn có timestamp UTC.
- `current_event_id`: event pending đã được chọn và khóa, không được chọn lại khi `GET state`.
- `ending_id` và `ending_title` được lưu cho ending hệ thống (`ending_health_zero`) hoặc ending story.

## 9. API và hợp đồng dữ liệu công khai

Base path: `/api`. JSON UTF-8, dùng HTTPS khi triển khai, xác thực bằng secure session cookie.

| Method | Path | Chức năng | Bảo vệ |
|---|---|---|---|
| `POST` | `/api/auth/login-or-register` | Tạo user mới nếu chưa có, hoặc kiểm tra PIN và đăng nhập | Rate limit, anti-brute-force, không tiết lộ hash |
| `POST` | `/api/auth/logout` | Thu hồi session và xóa cookie | Cần session; CSRF protection |
| `GET` | `/api/auth/me` | Kiểm tra trạng thái đăng nhập cho SPA | Cần session |
| `GET` | `/api/game/state` | Trả trạng thái save, event đã mở, journal, serverTime | Cần session, DTO allowlist |
| `POST` | `/api/game/choose` | Thực hiện lựa chọn nguyên tử | Cần session, CSRF, idempotency |
| `POST` | `/api/game/restart` | Tạo cuộc đời mới khi save hiện tại đã ended | Cần session, CSRF, transaction |
| `GET` | `/api/health` | Healthcheck kỹ thuật (không chứa secrets) | Hạn chế dữ liệu trả về |

**Lưu ý:** `GET /api/auth/me`, `POST /api/auth/logout` và `/api/health` là **API bổ sung đề xuất** để ứng dụng vận hành đúng. Trong tài liệu 04 cần chốt sự hiện diện và schema của các endpoint này; không bỏ các endpoint cốt lõi đã yêu cầu trong 01/03.

### 9.1. Public state DTO đề xuất

```ts
type PublicGameState = {
  status: 'ready' | 'waiting' | 'ended';
  serverTime: string;               // UTC ISO 8601
  nextAvailableAt: string | null;
  remainingMs: number;
  save: {
    id: string;
    age: number;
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
  ending: null | { id: string; title: string; type: 'early' | 'late'; age: number; summary: string };
};
```

- `ready`: event pending đã mở, chỉ chứa choices vượt qua hiddenCondition.
- `waiting`: `event = null`, vẫn có journal; không trả sự kiện tương lai trước thời hạn.
- `ended`: `event = null`, `remainingMs = 0`, có ending.
- Các trường điểm ẩn **không** xuất hiện khi ready/waiting; ở ended cho phép đúng năm điểm tổng kết. `conditions`, `hiddenCondition`, `effects`, `nextEventId`, `pin_hash` luôn bị loại.
- `lastConsequence` hoặc đoạn hậu quả vừa commit có thể có trong response của `choose`; cấu trúc chính xác sẽ chốt tại 04. Không cần frontend đọc raw story để lấy hậu quả.

### 9.2. Request chọn lựa

```http
POST /api/game/choose
Content-Type: application/json
Idempotency-Key: <uuid-ngau-nhien-theo-thao-tac>

{"eventId":"evt_18_wallet","choiceId":"opt_a"}
```

Body chỉ gồm ID của event hiện tại và choice đã hiển thị; header `Idempotency-Key` sinh cho *một thao tác* và được tái sử dụng khi retry cùng thao tác. Không nhận `cooldownHours`, stats, timestamp, `nextEventId` từ client.

### 9.3. Status và lỗi

- `401`: session sai/hết hạn hoặc PIN sai theo hợp đồng auth.
- `400`: body sai định dạng.
- `409`: `COOLDOWN_ACTIVE`, `EVENT_MISMATCH`, `GAME_ALREADY_ENDED`, `RESTART_NOT_ALLOWED`, xung đột ghi (tên mã từ 03).
- `429`: giới hạn tần suất truy cập, đặc biệt auth.
- `500`: lỗi nội bộ như `STORY_TRANSITION_INVALID` hoặc save không nhất quán; log nội bộ có request ID, response không có dữ liệu bí mật.

**Không suy ra chính xác lựa chọn ẩn thiếu điều kiện từ lỗi.** `CHOICE_NOT_AVAILABLE` được trả thống nhất cho choice không tồn tại hoặc choice không đủ điều kiện.

## 10. Xác thực tài khoản và bảo mật

### 10.1. Chuẩn hóa số điện thoại

- Parse số điện thoại về E.164 (ví dụ `+84...`), bằng thư viện đã được kiểm thử, mặc định vùng Việt Nam nếu sản phẩm hướng tới người dùng trong nước.
- Chỉ tạo unique constraint trên giá trị chuẩn hóa; không cho phép cùng một số dưới nhiều định dạng tạo nhiều tài khoản.
- PIN chỉ gồm **4–6 chữ số**, hash bằng Argon2id với tham số phù hợp phần cứng; không hash bằng SHA-256 đơn giản và không lưu PIN rõ.

### 10.2. Token phiên và cookie

- Sau đăng nhập hợp lệ: tạo token ngẫu nhiên đủ mạnh (tối thiểu 256-bit entropy); gửi bằng cookie `HttpOnly`, `Secure` (production), `SameSite=Lax` hoặc `Strict` theo luồng đăng nhập, và `Path=/`.
- DB chỉ lưu **hash của session token** cùng user, hạn hết hiệu lực và trạng thái thu hồi; logout revoke và clear cookie.
- Session có thời hạn ngắn/hợp lý được chốt trong 04; nên có quản lý session rotation/expiry. Không giữ token trong `localStorage`.
- POST/PUT/DELETE dùng CSRF protection phù hợp cookie auth (ví dụ CSRF token gắn session kết hợp kiểm tra Origin/Referer); cấu hình CORS danh sách origin cụ thể nếu frontend/backend tách origin.
- Nếu triển khai cùng domain, reverse proxy route `/api` tới backend để đơn giản hóa cookie/CORS.

### 10.3. Chống đoán PIN và lộ tài khoản

- Rate limit theo IP + số điện thoại chuẩn hóa, exponential backoff/temporary lockout và giám sát số lần thử; không dùng giới hạn chỉ ở frontend.
- Đặt giới hạn độ dài request body, validate dữ liệu trước khi xử lý đắt tiền.
- Không log PIN, cookie, token, `pin_hash`, request auth đầy đủ hoặc raw stats ẩn.
- Hạn chế thông báo giúp người lạ dò số điện thoại tồn tại; luồng `login-or-register` cần thiết kế trải nghiệm và phản hồi chống enumeration cân bằng với yêu cầu 401 khi PIN sai.

> **RỦI RO PHẢI GIẢI QUYẾT TRƯỚC KHI MỞ CÔNG KHAI:** Số điện thoại + PIN mà **không xác minh quyền sở hữu số điện thoại** không chứng minh người đăng ký thật sự sở hữu số đó. Người khác có thể đăng ký trước bằng số của nạn nhân. Đề xuất: MVP nội bộ/chạy thử có thể dùng cách hiện tại cùng rate limiting; bản production công khai cần xác minh số qua OTP SMS hoặc cơ chế tương đương, và quy trình khôi phục PIN/tài khoản. **[CẦN CHỐT — AR-D05]** Không triển khai gọi đây là xác thực số điện thoại an toàn nếu chưa có bước xác minh.

### 10.4. An toàn hạ tầng

- HTTPS bắt buộc ở production; HSTS khi phù hợp; proxy trust cấu hình chính xác.
- Biến môi trường giữ ở secret manager/host env, chỉ commit `.env.example`.
- ORM/query có parameter binding; không nối chuỗi SQL từ input.
- Dependency audit, giới hạn version và cập nhật định kỳ.
- Database user ứng dụng chỉ có quyền cần thiết; migration dùng quyền riêng nếu triển khai production.
- Không lưu nguyên JSON stories và nội dung điều kiện ẩn trong response lỗi, source maps công khai hoặc log có quyền truy cập rộng.

## 11. Luồng xử lý nghiệp vụ quan trọng

### 11.1. Đăng nhập/đăng ký

```mermaid
sequenceDiagram
    participant U as Browser
    participant A as API/Auth
    participant D as PostgreSQL
    participant S as Story Registry
    U->>A: POST login-or-register(phone, pin)
    A->>A: Parse E.164 + validate PIN + rate limit
    A->>D: Tìm users theo phone_e164
    alt User tồn tại
        A->>A: Verify PIN hash
    else User mới
        A->>S: Entry event từ story version active
        A->>D: Transaction tạo user + save ban đầu
    end
    A->>D: Tạo session (lưu token hash)
    A-->>U: Cookie phiên + response public
```

Ghi chú: kiểm tra PIN sai phải trả `401`, không tạo save mới. Nếu request đăng ký đồng thời cùng số điện thoại: dùng unique constraint và xử lý conflict an toàn, không tạo hai user.

### 11.2. Lấy trạng thái

```mermaid
sequenceDiagram
    participant U as Browser
    participant A as API
    participant G as Game Service
    participant D as PostgreSQL
    participant S as Story Registry
    U->>A: GET /api/game/state
    A->>G: getState(userId)
    G->>D: Đọc current save và journal
    G->>S: Đọc event theo storyVersion
    G->>G: Tính status từ isEnded, nextAvailableAt, serverNow
    G-->>A: Kết quả nội bộ (chứa stats đầy đủ)
    A->>A: Public DTO allowlist
    A-->>U: ready/waiting/ended + journal + serverTime
```

GET là thao tác đọc, **không tự gán lại pending event hoặc reset cooldown**.

### 11.3. Chọn lựa

```mermaid
sequenceDiagram
    participant U as Browser
    participant A as API
    participant G as Game Service
    participant D as PostgreSQL
    participant E as Pure Engine
    U->>A: POST choose(eventId, choiceId) + Idempotency-Key
    A->>G: choose(userId, ids, key)
    G->>D: BEGIN + lock current save
    G->>D: Kiểm tra idempotency record và snapshot
    G->>G: Kiểm tra cooldown, event và choice
    G->>E: apply effects / resolve transition / ending
    E-->>G: Kết quả mới (không IO)
    G->>D: Update save + insert journal + idempotency
    D-->>G: COMMIT
    G-->>A: Kết quả đã commit
    A->>A: Sanitize DTO
    A-->>U: Consequence + public state
```

Nếu bất cứ bước nào lỗi: **ROLLBACK**. Retry cùng key/payload không tạo entry mới; request đồng thời khóa cùng save phải tuần tự và kiểm tra lại state. Cùng idempotency key nhưng payload khác phải bị từ chối.

### 11.4. Restart

- Chỉ cho restart khi `currentSave.isEnded = true`.
- Trong transaction, khóa current save, đánh dấu save cũ không còn current, tạo save mới theo cấu hình khởi tạo và entry event thuộc story version mới nhất đã phát hành, rồi commit.
- Không xóa nhật ký cũ theo đề xuất giữ lịch sử.
- Có kiểm soát double-submit/retry restart (idempotency hoặc khóa phù hợp) để không tạo 2 cuộc đời mới.

## 12. Bất biến nghiệp vụ và kiểm soát đồng thời

Backend phải bảo toàn tối thiểu:

1. Một user không có hai current saves.
2. Save chưa ended phải có pending event hợp lệ theo `storyVersion`.
3. Event pending không thay đổi khi refresh.
4. `age` tiến theo event đích; không giảm tuổi trái quy tắc story.
5. `health`, `mind`, `social` luôn trong `[0,100]`; `money` có thể âm.
6. Chỉ lựa chọn hiện hữu và đủ điều kiện tại thời điểm commit mới được áp dụng.
7. Một lượt chọn chỉ append **một** entry vào journal.
8. `nextAvailableAt` do server tính khi commit, không từ client.
9. Ending là terminal: sau ended không thể chọn tiếp.
10. Restart tạo save mới; save cũ không bị ghi đè.
11. Phiên bản story của save không tự thay giữa vòng đời.
12. Không có đường API trả raw hidden stats hoặc raw story.

**Chi tiết cơ chế:** ưu tiên `SELECT ... FOR UPDATE` đối với current save trong transaction PostgreSQL. Prisma có thể cần `$queryRaw` tham số hóa và transaction API thích hợp; không dùng `findUnique` rồi `update` tách rời mà thiếu khóa khi xử lý concurrent choices. Test 2 request đồng thời phải chứng minh chỉ một request áp dụng hiệu ứng. Không giữ transaction mở trong lúc chờ gọi mạng ngoài.

## 13. Cấu hình và môi trường

### 13.1. Biến môi trường dự kiến

```dotenv
# Ví dụ tên biến, KHÔNG điền secret thật vào repository
NODE_ENV=development
PORT=3001
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/life_choice_game
FRONTEND_ORIGIN=http://localhost:5173
SESSION_TTL_HOURS=168
STORY_PACK_PATH=../story
LOG_LEVEL=info
```

- `.env.example` phải dùng placeholder rõ ràng; không để password thật hoặc secret có thể dùng được.
- Validate env khi khởi động. Fail fast nếu thiếu `DATABASE_URL`, `STORY_PACK_PATH` hoặc cấu hình security bắt buộc ở production.
- `STORY_PACK_PATH` phải resolve thành đường dẫn cố định do server kiểm soát; không để client truyền file path/`storyVersion` tùy ý.
- **[CẦN CHỐT — AR-D06]** TTL session, retention, backup và biến môi trường production chính thức.

### 13.2. Development vs. Production

| Vấn đề | Development | Production |
|---|---|---|
| React | Vite dev server | Static build qua hosting/reverse proxy |
| API | Express local | Node process/service có giám sát |
| DB | PostgreSQL local/Compose | Managed PostgreSQL hoặc DB được vận hành/backup |
| Cookie | Có thể không `Secure` trên HTTP localhost | `HttpOnly`, `Secure`, SameSite, HTTPS |
| Story | Dữ liệu fixture/pack đang biên tập | Pack đã validate, release bất biến |
| Cooldown | Test dùng fake clock hoặc fixture cấu hình | Đồng hồ server; không có nút bypass |
| Log | Chi tiết kỹ thuật đã redacted | Structured logs, bảo vệ dữ liệu nhạy cảm |

## 14. Build, chạy thử và các lệnh chuẩn

Đề xuất `npm workspaces` ở root gồm `frontend`, `backend`, `shared`. Các lệnh root sau là **hợp đồng mục tiêu**, Copilot phải tạo script thật và xác minh chạy được; **không được ghi README như thể đã chạy thành công nếu chưa có code**:

```bash
npm install
npm run dev                  # Chạy frontend + backend cục bộ
npm run lint                 # Lint tất cả workspaces
npm run typecheck            # TypeScript compile/check
npm run story:validate       # Story validator cho pack hiện tại
npm run test                 # Unit + integration tests phù hợp
npm run test:e2e             # Playwright (cần môi trường chạy)
npm run build                # Build frontend và backend
npm run db:migrate           # Migration database đã được kiểm soát
```

Tổ chức script không buộc phải y hệt nếu có lý do thực tiễn; nhưng root README phải hướng dẫn các lệnh tương đương. Không dùng `prisma db push` thay migration trên production nếu chưa có quy trình thay đổi schema được phê duyệt.

## 15. Chiến lược kiểm thử và CI

### 15.1. Unit tests

- Conditions: required/excluded tags, min/max health, min karma/burden/morality/wisdom/willpower và family tags, tất cả AND.
- Hidden choice chỉ xuất hiện nếu đủ điều kiện; public mapper không gửi hidden rules.
- Effects: cộng trừ chỉ số, clamp, tags add/remove, không mutate input.
- Transitions: đúng `nextEventId`, sai đích rollback ở service; ending health 0 ưu tiên.
- Cooldown: fake clock, 0 giờ, giờ thập phân, boundary chính xác.
- Story validator: ID trùng, reference thiếu, choice sai, đồ thị invalid.

### 15.2. Integration tests (PostgreSQL thực)

- Tạo user, đăng nhập lại, sai PIN, định dạng điện thoại trùng sau chuẩn hóa.
- `GET state` không thay đổi save.
- Submit choice: một transaction cập nhật stats/tags/journal/next event/cooldown.
- Hai request đồng thời cùng save: chỉ một cập nhật hợp lệ.
- Retry cùng idempotency key: không nhân đôi; key khác payload trả conflict.
- Lỗi story transition: rollback toàn bộ.
- Restart khi chưa ended bị từ chối; restart sau ended tạo đúng một save mới.
- Không API ready/waiting nào có điểm ẩn số thô; chỉ ending có năm điểm tổng kết theo allowlist. Không API nào trả `hiddenCondition` hoặc `effects`.
- Không thể truy cập story raw qua static route/frontend build.

### 15.3. E2E tests

- Đăng nhập → đọc story → chọn → thấy hậu quả → waiting → nhật ký.
- Trở lại sau cooldown → sự kiện tiếp theo.
- Đăng xuất/đăng nhập lại không mất trạng thái.
- Lựa chọn ẩn hiện đúng trong tình huống đủ điều kiện.
- Kết thúc sớm/kết thúc muộn → journal → restart.
- Mobile viewport và desktop viewport; loading/error/retry cơ bản.

### 15.4. CI pipeline mục tiêu

1. Install dependency bằng lockfile (`npm ci`).
2. Lint + typecheck.
3. Validate Story Pack.
4. Unit tests.
5. Integration tests với PostgreSQL service.
6. Build frontend/backend.
7. E2E smoke tests khi môi trường cho phép.
8. Chỉ chấp nhận PR/release nếu các gate bắt buộc đều xanh.

## 16. Quan sát, vận hành và bảo trì

- Gán **request ID** cho mỗi API request; structured logs ghi mã lỗi, method/path, latency, save ID dạng an toàn nếu cần.
- Không log PIN, session cookie, token, raw hidden stats hoặc nội dung conditions.
- Theo dõi số lỗi `STORY_TRANSITION_INVALID`, `INVALID_SAVE_STATE`, conflict, rate-limit auth và API latency.
- Có healthcheck/liveness và readiness kiểm tra DB + active story pack đã load; healthcheck public không tiết lộ schema hoặc secrets.
- Backup PostgreSQL định kỳ, kiểm tra khả năng khôi phục; quy trình migration/rollback có phiên bản.
- Snapshot story pack đã phát hành phải được lưu và có thể phục hồi đồng bộ với save sử dụng version tương ứng.
- Các chỉ tiêu uptime, retention nhật ký và backup RPO/RTO: **[CẦN CHỐT — AR-D07]**.

## 17. Khả năng chuyển sang Capacitor

Kiến trúc frontend chuẩn SPA và API HTTPS giữ được khi đóng gói Android sau này.

- Không dùng API Node/DB trong code React.
- Tách cấu hình `API_BASE_URL` để web và APK trỏ tới backend phù hợp.
- Ưu tiên cookie phiên an toàn; khi dùng WebView/cross-origin, phải kiểm thử kỹ cookie policies và CSRF, không tự chuyển sang token trong localStorage.
- Hình nhân vật và tài nguyên UI có thể đóng gói; **raw story không được đóng gói vào APK** nếu cần giữ chỉ số/điều kiện ẩn.
- Cooldown tiếp tục dựa vào backend, không dựa vào thời gian hệ điều hành thiết bị.
- Chưa triển khai Capacitor trong MVP; chỉ tránh kiến trúc cản trở việc tích hợp.

## 18. Quyết định kiến trúc cần chốt

| Mã | Câu hỏi còn mở | Đề xuất | Ảnh hưởng |
|---|---|---|---|
| AR-D01 | Chốt stack | React/Vite/TS/Tailwind; Express/TS; PostgreSQL/Prisma | Cấu trúc source, migration, CI |
| AR-D02 | Lưu story versions cũ | Snapshot bất biến theo `storyVersion` | Save đang chơi và deploy |
| AR-D03 | Lịch sử nhiều cuộc đời | Một current save, giữ saves đã kết thúc | Schema/restart/UI lịch sử |
| AR-D04 | Đơn vị money | Điểm tài chính integer | Schema, giao diện, story effects |
| AR-D05 | Xác minh quyền sở hữu số điện thoại | OTP/verification bắt buộc trước public production | Auth và chống chiếm số |
| AR-D06 | Phiên đăng nhập | Opaque cookie session; TTL/rotation/CSRF policy | Login/logout và API security |
| AR-D07 | Vận hành | Backup, retention, logging và migration có quy trình | Production readiness |
| AR-D08 | Hosting | Frontend và backend sau cùng origin qua reverse proxy | Cookies, CORS, cấu hình |
| AR-D09 | Phạm vi `/api/auth/me`, `/logout`, `/health` | Bổ sung các endpoint hỗ trợ vận hành | Contract 04 |
| AR-D10 | Config stats khởi tạo và tuổi | Theo đề xuất tài liệu 03 nhưng phải phê duyệt | Seed save, tests, story entry |

**Không coi cột “Đề xuất” là quyết định đã phê duyệt.** Trước khi Copilot triển khai chức năng chịu ảnh hưởng trực tiếp, ghi lại phương án được chọn. Có thể tạo interface/config và test dựa trên giả định được gắn nhãn, nhưng không âm thầm coi đó là luật game chính thức.

## 19. Tiêu chí nghiệm thu kiến trúc

- [ ] Repository có cấu trúc frontend/backend/shared/story/docs/tests rõ ràng.
- [ ] Cài dependency bằng lockfile và chạy các lệnh build/type-check/lint/test thực sự.
- [ ] Backend xác thực/session và PostgreSQL hoạt động; có migration.
- [ ] Game Engine thuần không phụ thuộc HTTP, DB, clock thực hoặc React.
- [ ] GameService xử lý choice bằng transaction và khóa/save version đúng.
- [ ] Story Loader chỉ nạp JSON private, validate và tra theo `storyVersion`.
- [ ] Public DTO mapper được dùng cho **mọi** response game.
- [ ] Không có raw hidden stats, rules, raw story trong frontend bundle hoặc public API.
- [ ] Có idempotency/race tests; concurrency không gây áp dụng effects hai lần.
- [ ] GET state, choose, restart trả đúng trạng thái theo 03.
- [ ] Có xử lý session lỗi, loading/retry và cooldown theo server time.
- [ ] Story validator, unit, integration, E2E smoke và production build có báo cáo thật.
- [ ] Có `.env.example` an toàn, `.gitignore`, hướng dẫn migration/backup và tài liệu cập nhật.

## 20. Thứ tự thực hiện và hướng dẫn giao Copilot

### 20.1. Trình tự triển khai kỹ thuật

1. **Chốt các quyết định ảnh hưởng schema và bảo mật** (ít nhất AR-D01, D03, D04, D05, D06) cùng tài liệu 03/06.
2. **Thiết kế `04_DATABASE_API_SPEC.md`** để khóa kiểu dữ liệu, unique/index và public API request/response/error.
3. Tạo workspace/frontend/backend/shared/story skeleton, `.env.example`, scripts.
4. Implement Story Schemas + Validator/Registry; có fixture hợp lệ.
5. Tạo DB schema/migrations, Auth/Session, repository và DTO allowlist.
6. Implement Pure Game Engine và unit tests.
7. Implement GameService transaction, API state/choose/restart và integration tests.
8. Implement React 5 màn hình, kết nối API và đồng hồ cooldown.
9. E2E, kiểm tra bảo mật, build production, cập nhật README và hướng dẫn deploy.

### 20.2. Prompt Copilot đề xuất (sau khi duyệt tài liệu)

> Đọc `README.md`, `docs/01_PROJECT_OVERVIEW.md`, `docs/02_SYSTEM_ARCHITECTURE.md`, `docs/03_GAME_ENGINE_SPEC.md` và `docs/06_STORY_DATA_SPEC.md`. Chưa viết toàn bộ game. Trước tiên, rà soát các quyết định `[CẦN CHỐT]`, đối chiếu các điểm phụ thuộc `04_DATABASE_API_SPEC.md` và liệt kê blocker. Sau khi các quyết định liên quan được phê duyệt, chỉ khởi tạo workspace và cấu trúc thư mục/phần cấu hình nền tảng cho Giai đoạn 1. Không đưa raw story vào frontend, không viết logic game trong controller, không tự thêm `nextEventRules` hoặc random. Chạy lint/typecheck/build cho phần đã tạo, báo kết quả thực tế và chỉ ra những phần chưa triển khai.

---

**Tuyên bố kiến trúc:** *Frontend trình bày; API xác thực và lọc dữ liệu; Application Service điều phối transaction; Pure Game Engine thực thi luật; Story Pack định nghĩa nội dung và đường chuyển tiếp; PostgreSQL lưu trạng thái cuộc đời. Server là nguồn chân lý duy nhất.*
