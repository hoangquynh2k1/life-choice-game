# 05 — UI/UX SPEC

**Dự án:** Life Choice Game — Game Mô Phỏng Cuộc Đời & Ngã Rẽ  
**Phiên bản tài liệu:** 2.0 — Nhân–Duyên, khóa chiêm nghiệm và ending (2026-12-10) — đặc tả giao diện MVP  
**Trạng thái:** Bản đề xuất triển khai; các lựa chọn chưa được chủ dự án phê duyệt đánh dấu **[CẦN CHỐT]**  
**Ưu tiên:** Mobile-first, tiếng Việt, dễ đọc, cảm xúc kiểu *sổ tay cuộc đời*  
**Tham chiếu:** `01_PROJECT_OVERVIEW.md`, `02_SYSTEM_ARCHITECTURE.md`, `03_GAME_ENGINE_SPEC.md`, `04_DATABASE_API_SPEC.md`, `06_STORY_DATA_SPEC.md`.

> **Mục đích:** Đây là tài liệu để GitHub Copilot triển khai React UI nhất quán với luật Game Engine và API. Tài liệu chỉ xác định trải nghiệm, bố cục và hành vi trình duyệt; **không** cho phép frontend tự tính hiệu ứng, lựa chọn ẩn, kết cục, thời gian mở lượt hay diễn giải các chỉ số bí mật.

---

## Luồng trải nghiệm được chốt cho MVP v2

**Giữ 5 chế độ chính** (đăng nhập, sự kiện, chờ, nhật ký, kết thúc); thêm **trạng thái mở đầu cuộc đời** trước event đầu, không bắt buộc route thứ sáu. Màn mở đầu kể 1–3 câu theo góc nhìn trẻ về duyên gia đình đã chọn, không lộ ID profile, phước/nghiệp hoặc số phẩm chất. Nút **Bắt đầu hành trình** chỉ chuyển UI, không khởi tạo save lần hai.

**Nhật ký có biểu tượng khóa trên các sự kiện đã chọn:**
- `locked`: nhấn khóa chỉ hiển thị thông báo suy ngẫm ngắn không spoiler, **không** trả reflection content.
- `available`: nhấn mở thông tin gồm **xu hướng chữ tăng/giảm/không đổi và một bình luận ngắn**; không có số delta, giới hạn hay chỉ số thô; nội dung gọi qua API kiểm tra quyền mở khóa.
- `viewed`: có thể mở lại không giới hạn, không đổi chỉ số hoặc cooldown.
- Thời điểm mở theo **tháng tuổi truyện** (`storyAgeMonths`), không liên quan đồng hồ chờ thực.

**Kết thúc cuộc đời:** hiện chính xác **năm chỉ số** `karma`, `burden`, `morality`, `wisdom`, `willpower` của save đã kết thúc và **một số sự kiện nổi bật** từ journal; bốn chỉ số đời sống vẫn có thể hiện. Đoạn tổng kết duyên gia đình bằng câu chuyện, không chấm điểm đạo đức cho gia đình. Chỉ chủ tài khoản đã xác thực truy cập ending; tránh công khai thông tin ẩn qua trạng thái share/link.

**Quy tắc bảo mật v2:** `ready/waiting` không được nhận hay render số ẩn, `composure` không tồn tại. Dữ liệu chỉ xuất hiện khi reflection thực sự mở (định tính) hoặc ending (số tổng kết). Các wireframe/DTO ví dụ v1 ở phía dưới **chỉ là nền bố cục**, được mở rộng bằng các phần v2 này; không dùng câu “không bao giờ lộ số ẩn” để che mất ending đã duyệt.

**Chưa chốt:** mẫu cụ thể lời mở đầu ba bối cảnh gia đình, quy tắc chọn highlights, UI cho reflection chưa mở khi kết thúc sớm, tuổi khởi tạo cụ thể.

---

## 1. Mục tiêu thiết kế

### 1.1. Trải nghiệm cần đạt

1. Người chơi hiểu mình đang ở **độ tuổi/giai đoạn nào**, đang đối diện tình huống gì và có thể làm gì tiếp theo.
2. Sự kiện là trọng tâm; giao diện không biến trò chơi kể chuyện thành bảng chỉ số khô cứng.
3. Các quyết định có cảm giác có trọng lượng nhưng không tạo thao tác rườm rà không cần thiết.
4. Trong thời gian chờ, người chơi vẫn có nội dung để đọc: **dư âm** và **nhật ký**.
5. Thông tin chính xác, ổn định khi đổi thiết bị, mất mạng, đổi tab, tải lại trang và hết phiên.
6. Người chơi dùng tốt trên điện thoại bằng một tay, và đọc thoải mái trên máy tính.
7. Thông điệp cảm xúc không mang tính phán xét đạo đức, không tiết lộ máy móc các chỉ số ẩn.

### 1.2. Nguyên tắc thiết kế

- **Story first:** khu vực tình huống và lựa chọn được ưu tiên trong phân cấp thị giác.
- **Warm, restrained:** tông giấy ấm, chữ mực đậm, điểm nhấn xanh trầm, ít hiệu ứng.
- **One clear primary action:** tại mỗi thời điểm chỉ có một nhóm hành động chính theo trạng thái.
- **State follows server:** `ready`, `waiting`, `ended` đến từ `PublicGameState`; URL không có quyền thay đổi trạng thái.
- **No spoilers:** không tiết lộ sự kiện đang khóa, lựa chọn ẩn, nhánh tương lai hoặc cơ chế nhân quả nội bộ.
- **Safe by design:** không gửi PIN rõ vào log; không hiện điều kiện bí mật; không tin đồng hồ client.
- **Accessible by default:** đọc bằng bàn phím/đọc màn hình được; không truyền đạt trạng thái chỉ bằng màu.

### 1.3. Phạm vi MVP

Thiết kế **5 chế độ chính**: (1) Đăng nhập/đăng ký, (2) Chơi sự kiện, (3) Chờ lượt, (4) Nhật ký, (5) Kết thúc. Ngoài ra có các thành phần dùng chung: khung ứng dụng, đầu trang, điều hướng, bốn chỉ số, trạng thái tải/lỗi và hộp xác nhận.

**Ngoài phạm vi:** bảng xếp hạng, chat, avatar tùy biến, cửa hàng, thông báo đẩy, lựa chọn đa người chơi, xem lại các cuộc đời cũ sau khi restart. Bản dữ liệu có thể lưu các cuộc đời cũ, nhưng **04 chưa có API để liệt kê chúng**.

## 2. Nguyên tắc sản phẩm và hợp đồng dữ liệu

### 2.1. Nguồn sự thật cho UI

Frontend tiêu thụ **đúng Public DTO** ở `04_DATABASE_API_SPEC.md`, mục 15:

- `status`: `ready | waiting | ended`.
- `serverTime`, `nextAvailableAt`, `remainingMs`.
- `save`: `id`, `age`, `health`, `money`, `mind`, `social`, `isEnded`.
- `event` (chỉ khi `ready`): `id`, `age`, `stage`, `title`, `storyText`, `characterStage`, `choices` **đã được server lọc**.
- `journal`: `id`, `turnNumber`, `age`, `eventTitle`, `choiceLabel`, `journalNote`, `consequenceText`, `createdAt`.
- `ending` (chỉ khi `ended`): `id`, `title`, `type`, `age`, `summary`.
- `lastConsequence`: `journalEntryId`, `text`, hoặc `null`.

Frontend **không** tự bổ sung trường theo dự đoán; không mong chờ `tags`, `conditions`, `hiddenCondition`, `effects`, `nextEventId`, `cooldownHours`, `storyVersion` xuất hiện trong response. Năm điểm ẩn chỉ có trong `ending.causalitySummary` đã xác thực.

### 2.2. Ma trận trạng thái UI

| `status` từ server | Hiển thị chính | Quyền tương tác | Dữ liệu không được hiển thị |
|---|---|---|---|
| `ready` | Sự kiện, chỉ số, lựa chọn | Chọn một choice hợp lệ, xem nhật ký, đăng xuất | Điều kiện của choice và effects ẩn |
| `waiting` | Đếm ngược, suy ngẫm, dư âm, chỉ số, nhật ký | Xem nhật ký, đăng xuất, thử đồng bộ | Pending event (server trả `event=null`) |
| `ended` | Kết cục, tổng quan chỉ số, nhật ký | Xem nhật ký, restart, đăng xuất | Event tiếp theo / lựa chọn mới |

Chỉ render lựa chọn từ `event.choices[]` do server trả về. **Không tự tạo placeholder cho choice ẩn, không render choice bị khóa, không thông báo “cần X karma”.**

### 2.3. Dữ liệu nhạy cảm

- PIN hiển thị dạng dấu chấm; không có nút hiển thị PIN mặc định nếu không cần thiết.
- UI chỉ dùng `user.phoneMasked` từ `/api/auth/me` hoặc login response; không đưa số đầy đủ vào tiêu đề, ảnh chụp mặc định hoặc analytics.
- Session được giữ bằng **HttpOnly cookie**; frontend không được đọc/ghi session token vào storage.
- CSRF token nằm trong bộ nhớ runtime phù hợp với 04; sau reload lấy lại qua `/api/auth/me`.
- Không đặt JSON kịch bản thô vào `frontend/public`, import frontend hoặc request inspector dưới dạng endpoint công khai.

## 3. Kiến trúc thông tin và điều hướng

### 3.1. Routes theo 02

| URL | Vai trò | Tình huống truy cập trực tiếp |
|---|---|---|
| `/login` | Đăng nhập/đăng ký | Nếu đã có phiên hợp lệ, lấy state và chuyển đến màn phù hợp |
| `/game` | Sự kiện có thể chơi | Nếu waiting/ended, điều hướng đến `/waiting` hoặc `/ending` |
| `/waiting` | Đếm ngược | Nếu ready/ended, điều hướng đến `/game` hoặc `/ending` |
| `/journal` | Nhật ký cuộc đời hiện tại | Chỉ khi đã đăng nhập; giữ nút trở về ngữ cảnh trước |
| `/ending` | Kết cục cuộc đời | Nếu chưa ended, chuyển về `/game` hoặc `/waiting` |

Quyết định trạng thái phải dựa trên **response từ `/api/game/state`**. Không điều hướng chỉ vì pathname, localStorage, bộ đếm = 0 hoặc dữ liệu UI cũ.

### 3.2. Sơ đồ điều hướng

```mermaid
flowchart TD
    Start[Khởi động hoặc tải lại trang] --> AuthMe[GET /api/auth/me]
    AuthMe -->|401| Login[Đăng nhập/đăng ký]
    AuthMe -->|200| State[GET /api/game/state]
    Login -->|Đăng nhập thành công| State
    State -->|ready| Game[Chơi sự kiện]
    State -->|waiting| Wait[Chờ lượt]
    State -->|ended| Ending[Kết thúc]
    Game -->|Đã commit lựa chọn| State
    Wait -->|Server xác nhận mở lượt| State
    Ending -->|Restart thành công| State
    Game --> Journal[Nhật ký]
    Wait --> Journal
    Ending --> Journal
    Journal --> Back[Trở về ngữ cảnh /game, /waiting, /ending]
    Back --> State
```

### 3.3. Điều hướng chung

- Trên mobile: header gọn với tên game, chỉ báo tuổi (nếu đã có state), nút **Nhật ký** và menu tài khoản; không cần thanh tab 5 mục vì nhiều mục không hợp lệ ở mọi trạng thái.
- Trên desktop: header có tên game, liên kết Nhật ký và menu tài khoản; nội dung đặt trong khung có chiều rộng đọc phù hợp.
- Khi mở `/journal`, nút “Quay lại cuộc đời” trả về trạng thái hiện hành sau khi refresh nếu cần, **không** ép về một route đã lỗi thời.
- Đăng xuất xuất hiện trong menu tài khoản của tất cả màn hình đã xác thực, không ẩn hoàn toàn dưới các menu khó tìm.

## 4. Hệ thống thiết kế (Design System)

### 4.1. Tinh thần thị giác

**Từ khóa:** sổ tay, trang giấy, dấu mốc, hồi ức, bình yên, suy ngẫm. Tránh giao diện đậm chất game arcade, neon, hiệu ứng dồn dập hoặc làm người chơi phải đọc quá nhiều dashboard.

Đề xuất token CSS (có thể chuyển sang Tailwind theme):

| Token | Giá trị đề xuất | Công dụng |
|---|---|---|
| `--color-canvas` | `#F7F3EA` | Nền giấy ấm |
| `--color-surface` | `#FFFCF6` | Card câu chuyện |
| `--color-surface-strong` | `#FFFFFF` | Input, popover, modal |
| `--color-ink` | `#26352E` | Văn bản chính |
| `--color-muted` | `#526257` | Văn bản phụ, mốc thời gian |
| `--color-primary` | `#2E604C` | Nút chính, link quan trọng |
| `--color-primary-hover` | `#224938` | Hover, pressed |
| `--color-border` | `#D9D2C4` | Đường phân tách |
| `--color-track` | `#E8E1D5` | Nền thanh chỉ số |
| `--color-focus` | `#155B9C` | Focus ring rõ ràng |
| `--color-danger` | `#A02E35` | Lỗi/cảnh báo nghiêm trọng |
| `--color-warning-bg` | `#FFF3DB` | Lưu ý nhẹ |

**Lưu ý:** các mã màu là đề xuất. Copilot phải kiểm tra độ tương phản thực tế, nhất là chữ nhỏ và nội dung lỗi; không coi bảng màu là bằng chứng tự động đạt WCAG.

### 4.2. Màu theo chỉ số

| Chỉ số | Màu gợi ý | Nhãn bắt buộc |
|---|---|---|
| Sức khỏe | Xanh lá `#3F7B5A` | `Sức khỏe` |
| Tài chính | Nâu hổ phách `#AA713A` | `Tài chính` |
| Tâm trí | Xanh tím `#6B6FA3` | `Tâm trí` |
| Mối quan hệ | Hồng đất `#A55F70` | `Mối quan hệ` |

Thanh chỉ số **luôn có nhãn và số hiển thị**, không chỉ có màu. Khi `health` gần 0 có thể dùng cảnh báo bằng chữ, không tự suy ra ending trước server.

### 4.3. Chữ, khoảng cách, bán kính

- Font body: `system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif` (ưu tiên Unicode tiếng Việt và tải nhanh).
- Font tiêu đề văn chương: có thể dùng Georgia/serif có fallback nếu hiển thị tiếng Việt tốt; **[CẦN CHỐT — UX-D01]** chọn font thương hiệu sau khi xem prototype.
- Cỡ chữ nội dung truyện: **17–18 px** trên mobile, line-height **1.65–1.8**; trên desktop có thể 18 px.
- Chữ giao diện: 14–16 px; caption tối thiểu 13 px và phải đảm bảo tương phản.
- Tiêu đề sự kiện: 24–28 px mobile, 30–36 px desktop tùy chiều dài.
- Khoảng cách theo thang 4/8/12/16/24/32/48 px.
- Card bo góc 16–20 px; button/input 12–14 px; viền mảnh, bóng đổ rất nhẹ.
- Độ rộng cột **đọc truyện** tối đa khoảng **680–720 px**; không kéo toàn bộ dòng chữ qua màn hình rộng.
- Các nút thao tác chính có vùng chạm tối thiểu **44 × 44 px**.

### 4.4. Icon và hình minh họa

- Icon chỉ hỗ trợ nội dung (nhật ký, đồng hồ, đăng xuất, trái tim...), không thay thế nhãn.
- Tránh dùng icon trái tim cho `mind` nếu dễ nhầm với `health`.
- Có bốn giai đoạn chân dung `child`, `teen`, `adult`, `senior`. Khi chưa có ảnh, dùng placeholder có hình khối/biểu tượng trung tính và chữ mô tả giai đoạn.
- `characterStage` do API trả về quyết định ảnh. Không tự đoán stage theo `age` phía client.
- Asset theo 02: nguồn trong `assets/characters`; bản được duyệt mới copy/import vào frontend. Không đặt ảnh khóa cứng từ đường dẫn không tồn tại.
- Ảnh trang trí dùng `alt=""`; ảnh mang thông tin cần mô tả ngắn bằng tiếng Việt.

## 5. Responsive và bố cục

### 5.1. Breakpoint mục tiêu

| Vùng | Rộng viewport | Bố cục |
|---|---|---|
| Mobile nhỏ | 320–374 px | Một cột, padding 16 px; tránh tràn ngang |
| Mobile phổ biến | 375–767 px | Một cột, padding 16–20 px |
| Tablet | 768–1023 px | Khung giữa trang; chỉ số có thể xếp 2 × 2 |
| Desktop | ≥1024 px | Nội dung giữa trang; có thể chia cột phụ nhưng cột truyện không quá rộng |

Ngưỡng breakpoint là **gợi ý**, sử dụng CSS responsive theo nội dung, không phụ thuộc một thiết bị cụ thể. Kiểm tra cả chế độ xoay ngang và phóng to 200%.

### 5.2. Quy tắc chiều cao

- Không khóa màn hình theo `100vh` theo cách làm mất nội dung khi bàn phím mobile mở.
- Hỗ trợ `min-height: 100dvh` khi phù hợp và fallback hợp lý.
- Chừa safe-area cho thiết bị có thanh home (`env(safe-area-inset-bottom)`).
- Nội dung truyện luôn cuộn được; không đặt nút cố định che câu chuyện hoặc lựa chọn cuối.
- Tránh layout shift khi ảnh tải, countdown đổi số hoặc lỗi form xuất hiện.

### 5.3. Desktop

Trên màn hình rộng, có thể tách sidebar nhỏ cho tuổi/4 chỉ số và cột truyện chính. Tuy nhiên, **cùng một thứ tự đọc ngữ nghĩa trên DOM** phải hoạt động khi thu về một cột trên mobile. Không dùng hai phiên bản có state khác nhau của cùng form/chọn lựa.

## 6. App Shell, header và điều hướng tài khoản

### 6.1. App Shell đã đăng nhập

- Header: biểu tượng/tên game **Ngã Rẽ Cuộc Đời**, nút **Nhật ký**, menu **Tài khoản**.
- Main: khu vực duy nhất có `h1` phù hợp màn hình.
- Footer gọn (tùy chọn): `Một cuộc đời được viết từ những lựa chọn` hoặc nhắc riêng tư; không che giao diện tương tác.
- Menu tài khoản: `Số điện thoại: <phoneMasked>`, `Đăng xuất`.
- Sau logout: xóa bộ nhớ UI nhạy cảm, invalidate cached state, chuyển `/login`. Không dùng nút Back để lộ game state đã xác thực; API vẫn bắt buộc cookie phiên.

### 6.2. Trạng thái khởi tạo

Khi mở app:

1. Gọi `GET /api/auth/me` để kiểm tra cookie phiên.
2. `401` → màn login.
3. `200` → giữ thông tin user đã mask và CSRF token, sau đó `GET /api/game/state`.
4. Chỉ hiển thị page có nội dung chơi sau khi tải được **state hợp lệ**.
5. Lỗi mạng/server → trang lỗi có nút **Thử lại**, không nhảy sang login trừ khi thật sự là `401`.

Tại giai đoạn khởi tạo, có thể dùng skeleton/nhãn **Đang mở cuốn nhật ký...**; tránh flash trang login cho người dùng đang có phiên.

## 7. Màn hình 1 — Đăng nhập / Đăng ký

### 7.1. Mục tiêu

Người chơi vào cuộc đời đã lưu bằng **số điện thoại + PIN 4–6 chữ số**; tài khoản mới được khởi tạo khi số chưa tồn tại theo API 04.

### 7.2. Thành phần

1. Logo/tên trò chơi và câu mở đầu ngắn.
2. Trường `Số điện thoại` (`type="tel"`, giữ số 0 đầu trong chuỗi nhập).
3. Trường `Mã PIN` (`type="password"`, `inputMode="numeric"`, 4–6 ký tự ASCII số).
4. Nút chính **Bắt đầu / Tiếp tục cuộc đời**.
5. Giải thích: “Số điện thoại mới sẽ tạo tài khoản và bắt đầu cuộc đời mới. Số đã đăng ký sẽ mở tiến trình đã lưu khi nhập đúng PIN.”
6. Vùng thông báo lỗi và nhắc bảo mật ngắn.

Không thêm nút “Đăng ký” hoạt động khác API nếu không có endpoint riêng. Không khuyến khích dùng PIN dễ đoán (ví dụ 0000/1234), nhưng chính sách PIN mạnh phải do backend quyết định.

### 7.3. Wireframe mobile (định hướng)

```text
┌───────────────────────────────────┐
│                                   │
│         NGÃ RẼ CUỘC ĐỜI          │
│     Mỗi lựa chọn, một dấu mốc     │
│                                   │
│   ┌───────────────────────────┐   │
│   │  Bắt đầu hành trình       │   │
│   │                           │   │
│   │  Số điện thoại            │   │
│   │  [ 090...              ]  │   │
│   │                           │   │
│   │  Mã PIN (4–6 số)          │   │
│   │  [ ••••                ]  │   │
│   │                           │   │
│   │  [Bắt đầu / Tiếp tục   ]  │   │
│   └───────────────────────────┘   │
│   Số mới tạo cuộc đời mới...     │
│                                   │
└───────────────────────────────────┘
```

### 7.4. Validation và phản hồi

| Trường hợp | UI |
|---|---|
| Trống số điện thoại | Hiển thị lỗi ngay dưới trường sau submit/blur |
| Sai định dạng phone | Thông báo trung tính; không phỏng đoán tài khoản tồn tại |
| PIN không phải 4–6 chữ số | Lỗi bên dưới trường; không gửi request |
| Đang gửi | Nút loading, chặn gửi lặp trên frontend |
| Đăng ký `201` | Điều hướng theo state vừa tải |
| Đăng nhập `200` | Điều hướng theo state vừa tải |
| `401 INVALID_CREDENTIALS` | “Số điện thoại hoặc mã PIN không hợp lệ.” |
| `429 RATE_LIMITED` | Hiển thị thông báo chung và trạng thái chờ nếu backend cung cấp |
| Mất mạng / `503` | Giữ input, cho thử lại; không kết luận sai PIN |

**Bảo mật sản phẩm:** cơ chế tự đăng ký bằng số điện thoại/PIN **không chứng minh người dùng sở hữu số đó**. Đây là hạn chế MVP cần xử lý bằng OTP/chính sách chống chiếm số trước triển khai công khai, theo tài liệu 04.

## 8. Màn hình 2 — Chơi sự kiện & lựa chọn

### 8.1. Mục tiêu

Đọc bối cảnh, quan sát trạng thái cuộc đời và chọn một hành động. Đây là màn hình có ưu tiên thị giác cao nhất.

### 8.2. Thứ tự nội dung mobile

1. Tuổi và giai đoạn (ví dụ: `18 tuổi · Tuổi trẻ`).
2. Chân dung/placeholder theo `characterStage`.
3. Bốn chỉ số hiển thị.
4. Card sự kiện: tiêu đề và `storyText`.
5. Khu vực `Các ngã rẽ`: danh sách `event.choices` từ API.
6. Trợ giúp ngắn: “Lựa chọn của bạn có thể để lại dư âm trong tương lai.”
7. Truy cập nhật ký/đăng xuất qua App Shell.

**Không hiển thị** `effects`, thay đổi dự kiến, các ngưỡng bí mật hoặc `nextEventId` trước khi chọn. Không gắn nhãn một choice là “tốt/xấu” trừ khi chính label kịch bản đã thể hiện như vậy.

### 8.3. Wireframe mobile

```text
┌───────────────────────────────────┐
│ Ngã Rẽ Cuộc Đời        Nhật ký ≡ │
├───────────────────────────────────┤
│  Năm 18 tuổi  ·  Tuổi trẻ         │
│  [ Chân dung / teen placeholder ] │
│                                   │
│  Sức khỏe          80 / 100       │
│  ████████░░                       │
│  Tài chính         15 điểm*       │
│  Tâm trí           70 / 100       │
│  Mối quan hệ       60 / 100       │
│                                   │
│  ┌─────────────────────────────┐  │
│  │ CHIẾC VÍ TRƯỚC GIỜ THI     │  │
│  │                             │  │
│  │ Sáng sớm ngày thi...        │  │
│  │                             │  │
│  │ Bạn quyết định thế nào?     │  │
│  └─────────────────────────────┘  │
│                                   │
│  Các ngã rẽ                      │
│  [ Tìm người trả lại ví       ] │
│  [ Cất ví và tập trung đi thi ]  │
│  [ (Lựa chọn thứ ba nếu mở)    ] │
└───────────────────────────────────┘
```

`*` Đơn vị **điểm tài chính** là đề xuất trong tài liệu 04, vẫn **[CẦN CHỐT — DB-D01]**. Chưa duyệt thì dùng nhãn tạm trung tính hoặc thống nhất trước khi triển khai.

### 8.4. Các thành phần và quy tắc

**Chỉ số:**
- `health`, `mind`, `social` hiển thị `n / 100` và thanh tiến trình tỷ lệ tương ứng.
- `money` là số có dấu (`-12`, `0`, `120`); **không hiển thị bằng thanh %** nếu không có thang đo được chủ dự án phê duyệt.
- Không làm tròn hoặc tự clamp giá trị vì server đã chuẩn hóa; nếu DTO vi phạm giới hạn, ghi lỗi kiểm thử/không che giấu lỗi hệ thống.
- Có thể mô tả tình trạng bằng câu chữ cố định ở UI cho **chỉ số hiện**, nhưng tránh sáng tạo quy tắc gameplay từ chúng.

**Câu chuyện:**
- `storyText` được render dạng **plain text có xuống dòng** (như `white-space: pre-line` hoặc tách đoạn an toàn); không `dangerouslySetInnerHTML`.
- Nếu câu chuyện dài, cho phép cuộn tự nhiên, giữ chiều rộng đọc.
- `title` là heading chính; `stage` là nhãn mô tả; tránh nhiều `h1`.

**Lựa chọn:**
- Dùng `<button type="button">`, full-width trên mobile; nhãn dài phải tự xuống dòng.
- Số lựa chọn phụ thuộc response; thường ≥2, có thể có choice ẩn **đã mở**.
- Không lộ choice bị khóa qua disabled placeholder hoặc aria-label.
- Sau khi bấm, disable toàn bộ choice cho đến khi xác định kết quả request.
- Trường hợp API trả `CHOICE_NOT_AVAILABLE`, `EVENT_MISMATCH` hoặc `CONCURRENT_MODIFICATION`: không áp dụng hiệu ứng local; tải lại state.

### 8.5. Có cần xác nhận lựa chọn?

**[CẦN CHỐT — UX-D02]** Đề xuất MVP: khi người chơi bấm choice, mở hộp xác nhận nhẹ với chính nhãn lựa chọn, nút **Xác nhận lựa chọn** / **Quay lại** nhằm tránh chạm nhầm quyết định không thể hoàn tác. Trong prototype có thể A/B với trải nghiệm bấm một lần; **dù chọn cách nào**, request chỉ gửi sau thao tác chủ động cuối cùng và không được tự động gửi khi render.

Nếu sử dụng hộp xác nhận:
- Tập trung bàn phím vào hộp và trả focus về choice khi đóng.
- Không hiện trước hậu quả.
- Đóng bằng nút Hủy/Escape; thao tác Back của trình duyệt không được vô tình submit.
- Không dùng hộp xác nhận để thay thế server validation.

### 8.6. Sau khi chọn

**Phải đợi response đã commit** từ `POST /api/game/choose`:

1. Nhận `PublicGameState` mới.
2. Hiển thị `lastConsequence.text` trong card **Dư âm từ lựa chọn vừa qua**.
3. Nếu `waiting`: chuyển đến trang chờ và giữ card dư âm nhìn thấy ở đầu nội dung.
4. Nếu `ended`: chuyển kết thúc, ưu tiên thông điệp kết cục; có thể hiển thị thêm dư âm của lựa chọn cuối.
5. Nếu `ready` (cooldown = 0): cho người chơi đọc dư âm trước khi chủ động tiếp tục xem sự kiện mới; không tự lướt qua hệ quả ngay lập tức.
6. Dữ liệu chỉ số cập nhật từ save trả về, không giả lập cộng/trừ animation theo effect phía client.

**Gợi ý triển khai bước 5:** một UI overlay/card dư âm trên state mới với nút “Tiếp tục”, **không phải** một trạng thái gameplay/backend mới. Nếu reload, có thể khôi phục nội dung từ `lastConsequence`.

## 9. Màn hình 3 — Chờ lượt (Cooldown)

### 9.1. Mục tiêu

Biến thời gian chờ thành khoảng lặng có ý nghĩa. Người chơi biết **khi nào có lượt mới**, có thể xem lại quá khứ và không cần giữ ứng dụng mở.

### 9.2. Nội dung bắt buộc

1. Tiêu đề: **Một khoảng lặng của cuộc đời**.
2. Tuổi/giai đoạn nếu available qua dữ liệu **đã được phép hiển thị**; không suy diễn tên event tiếp theo.
3. Đếm ngược nổi bật: `HH:MM:SS` hoặc `D ngày HH:MM:SS` nếu kéo dài.
4. Thông điệp: “Lượt tiếp theo sẽ mở khi thời gian chờ kết thúc.”
5. Dư âm của lựa chọn gần nhất (`lastConsequence` nếu có).
6. Câu suy ngẫm ngắn, an toàn và không hé lộ nội dung nhánh kế tiếp.
7. Nút **Mở nhật ký cuộc đời** và **Kiểm tra lại** (khi cần).

### 9.3. Wireframe mobile

```text
┌───────────────────────────────────┐
│ Ngã Rẽ Cuộc Đời        Nhật ký ≡ │
├───────────────────────────────────┤
│                                   │
│    Một khoảng lặng của cuộc đời   │
│                                   │
│             05:48:12              │
│      Đến lượt tiếp theo           │
│                                   │
│  ┌─────────────────────────────┐  │
│  │ Dư âm của lựa chọn vừa qua │  │
│  │ Bạn lỡ giờ thi nhưng...     │  │
│  └─────────────────────────────┘  │
│                                   │
│  “Có những điều chưa thể nhìn     │
│   thấy ngay sau một quyết định.”  │
│                                   │
│  [ Mở nhật ký cuộc đời         ] │
│  [ Kiểm tra lại                ] │
└───────────────────────────────────┘
```

### 9.4. Đồng hồ hiển thị và đồng bộ thời gian

**Nguồn:** `serverTime`, `remainingMs`, `nextAvailableAt` từ API. Không dùng `Date.now()` của thiết bị làm quyền quyết định mở lượt.

Thuật toán trình bày đề xuất:

```ts
// Pseudocode: UI only, KHÔNG dùng để ủy quyền chọn lượt.
const receivedAt = performance.now();
const remainingAtReceive = state.remainingMs;

function displayRemainingMs() {
  const elapsed = performance.now() - receivedAt;
  return Math.max(0, Math.ceil(remainingAtReceive - elapsed));
}
```

- Mỗi lần nhận state mới, đặt lại mốc monotonic và giá trị server.
- Chuyển `ms` thành chuỗi dễ đọc; nếu còn 0 ms nhưng đang chờ xác nhận, hiển thị **Đang kiểm tra lượt mới...** thay vì tự mở sự kiện.
- Khi timer về 0, gọi lại `GET /api/game/state`; chỉ khi server trả `ready` mới điều hướng `/game`.
- Khi tab trở lại foreground (`visibilitychange`), online trở lại hoặc app được resume: refresh state; giảm polling khi ẩn tab.
- Khi mạng mất: đồng hồ có thể tiếp tục **mang tính tham khảo**, kèm nhãn **Chưa kết nối — sẽ đồng bộ khi có mạng**; không tuyên bố lượt đã mở.
- Không phát âm thanh mỗi giây hoặc aria-live thông báo mỗi giây cho trình đọc màn hình.
- Với cooldown = 0, nhận `ready` từ server và đi thẳng tới vòng chơi/dư âm theo 8.6.

### 9.5. Câu suy ngẫm

MVP có thể dùng vài câu suy ngẫm **tĩnh, không chứa dữ liệu kịch bản bí mật**. Không chọn câu dựa trên giá trị số ẩn hoặc tag phía client. Nếu về sau muốn câu suy ngẫm cá nhân hóa theo nhân quả, backend cần API/trường public được thiết kế riêng và cập nhật tài liệu 04.

Ví dụ an toàn:
- “Không phải mọi câu trả lời đều đến ngay hôm nay.”
- “Một quyết định khép lại, hành trình vẫn đang tiếp tục.”
- “Điều còn lại sau mỗi ngã rẽ đôi khi là cách ta nhìn lại.”

## 10. Màn hình 4 — Nhật ký cuộc đời

### 10.1. Mục tiêu

Cho người chơi nhìn lại các lựa chọn đã thực hiện; có thể truy cập khi `ready`, `waiting` và `ended`.

### 10.2. Nội dung từng mục

Dùng chính `PublicJournalEntry` trong API 04:

- Mốc `turnNumber` và `age`: “Lượt 4 · Năm 18 tuổi”.
- `eventTitle`: tên sự kiện.
- `choiceLabel`: lựa chọn đã thực hiện.
- `journalNote`: câu ghi nhớ chính.
- `consequenceText`: đoạn dư âm mở rộng hoặc hiển thị ngay nếu ngắn.
- `createdAt`: mốc ghi nhận (nếu hiển thị); định dạng theo `vi-VN`, nhưng server lưu UTC.

**Lưu ý:** `createdAt` là thời điểm chọn trong đời thực, còn `age` là tuổi nhân vật trong game; không ghép hai giá trị thành một mốc thời gian giả.

### 10.3. Cách sắp xếp

- Khuyến nghị mặc định **mới nhất lên trên**, có nhãn rõ “Những dấu mốc gần đây”.
- Có thể cung cấp nút **Xem từ đầu đời** đổi thứ tự ở client dựa trên `turnNumber`, nếu dữ liệu API đã chứa toàn bộ journal của save hiện tại.
- Không phân trang giả khi API 04 chưa cung cấp `cursor/page`. Khi nhật ký dài, cần thiết kế API phân trang ở phiên bản sau.
- Nếu `journal=[]`: hiển thị empty state “Nhật ký còn trắng. Lựa chọn đầu tiên sẽ mở trang đầu tiên.”

### 10.4. Wireframe

```text
┌───────────────────────────────────┐
│ ← Quay lại cuộc đời              │
│                                   │
│      NHẬT KÝ CUỘC ĐỜI           │
│      Những điều đã chọn          │
│                                   │
│  ● Năm 18 tuổi · Lượt 5         │
│  │ Chiếc ví trước giờ thi        │
│  │ Đã chọn: Tìm người trả ví     │
│  │ “Bạn đã chọn...”              │
│  │ [Đọc dư âm]                   │
│  │                               │
│  ● Năm 16 tuổi · Lượt 4         │
│  │ Một cuộc trò chuyện...        │
│  │ ...                           │
│                                   │
└───────────────────────────────────┘
```

### 10.5. Quy tắc riêng tư và dữ liệu

- Chỉ hiển thị nhật ký của **current save** do `/api/game/state` trả về.
- Khi restart, nhật ký cuộc đời mới bắt đầu trống; **không quảng bá nút “Xem cuộc đời trước”** cho đến khi có API phân quyền xem lịch sử.
- Không render `tags`, delta hidden hoặc điều kiện nhánh trong mỗi journal item.
- Nếu server không cung cấp hậu quả cho một bản ghi lịch sử, dùng fallback nhẹ chứ không tự bịa nội dung.

## 11. Màn hình 5 — Kết thúc cuộc đời

### 11.1. Mục tiêu

Tôn trọng hành trình đã qua, không khiến kết thúc sớm trở thành thông báo lỗi máy móc. Cho người chơi nhìn lại và chủ động bắt đầu hành trình mới.

### 11.2. Nội dung

1. Nhãn phân loại: **Kết thúc sớm** (`early`) hoặc **Khép lại một đời** (`late`).
2. Tên kết cục: `ending.title`.
3. Tuổi kết thúc: `ending.age` (không tự tính từ clock).
4. Lời kết: `ending.summary`.
5. Dư âm từ lựa chọn cuối nếu phù hợp.
6. Bốn chỉ số hiện tại; chỉ số ẩn vẫn **không xuất hiện**.
7. Nút **Xem lại nhật ký**.
8. Nút **Bắt đầu cuộc đời mới**.

Nếu `status='ended'` nhưng `ending` rỗng, coi là lỗi hợp đồng, hiển thị trạng thái không thể tải kết cục và gợi ý thử lại; không tự tạo tên kết cục.

### 11.3. Wireframe

```text
┌───────────────────────────────────┐
│ Ngã Rẽ Cuộc Đời             ≡    │
├───────────────────────────────────┤
│                                   │
│          KHÉP LẠI MỘT ĐỜI        │
│            Một đời bình an        │
│             78 tuổi              │
│                                   │
│  ┌─────────────────────────────┐  │
│  │ Bạn nhìn lại những điều...  │  │
│  └─────────────────────────────┘  │
│                                   │
│  Sức khỏe · Tài chính            │
│  Tâm trí · Mối quan hệ           │
│                                   │
│  [ Xem lại nhật ký            ]  │
│  [ Bắt đầu cuộc đời mới       ]  │
└───────────────────────────────────┘
```

### 11.4. Restart và lịch sử

- Chỉ hiển thị hành động restart khi server trả `ended`; backend vẫn kiểm tra lại.
- Khi nhấn, hiện xác nhận **“Bắt đầu cuộc đời mới?”** và giải thích: “Cuộc đời hiện tại sẽ được lưu trong hệ thống; nhật ký của cuộc đời mới bắt đầu từ trang trắng.”
- **Không hứa** có thể mở lại cuộc đời cũ ngay trong MVP; 04 chưa có endpoint để người chơi xem.
- Sau xác nhận, `POST /api/game/restart` với CSRF và `Idempotency-Key`, đợi response `201` rồi điều hướng theo state mới.
- Nếu `409 RESTART_NOT_ALLOWED`, tải state và hiển thị đúng trạng thái hiện tại.
- Không xóa journal local/hiện success trước khi server commit.

### 11.5. Ngôn ngữ cảm xúc

- Ending sớm: chân thành, không cổ vũ tự trách/phán xét cá nhân.
- Ending muộn: gợi mở nhìn lại, không xếp hạng cuộc đời thành thắng/thua tuyệt đối.
- Không hiển thị nhãn “karma thấp”, “nghiệp nặng”, “chỉ số ẩn thấp” như giải thích kết cục.

## 12. Các component React đề xuất

| Component | Nhận dữ liệu | Trách nhiệm |
|---|---|---|
| `AppShell` | Auth user, navigation | Header, main, tài khoản, layout |
| `AuthForm` | Local input, mutation state | Phone/PIN, validation, login |
| `CharacterPortrait` | `characterStage` | Chân dung/placeholder theo giai đoạn |
| `StatGrid` | Public `save` | Bố trí 4 chỉ số |
| `StatMeter` | Label, value, max | Thanh chỉ số health/mind/social |
| `MoneyStat` | `money` | Số tài chính có âm, không tỷ lệ % |
| `StoryCard` | `PublicGameState.event` | Tiêu đề, giai đoạn, chuyện |
| `ChoiceList` | `event.choices` | Các nút lựa chọn, submitting/confirm |
| `ConsequenceCard` | `lastConsequence` | Dư âm sau commit |
| `CooldownClock` | `remainingMs`, mốc nhận | Đếm ngược hiển thị, callback refresh |
| `ReflectionCard` | Câu tĩnh approved | Nội dung suy ngẫm |
| `JournalTimeline` | `journal` | Danh sách mốc tuổi đã qua |
| `JournalEntryCard` | Public journal entry | Lựa chọn, ghi chú, hậu quả |
| `EndingSummary` | `ending`, `save` | Lời kết và tổng quan |
| `ConfirmDialog` | Label, callback | Xác nhận chọn/restart |
| `LoadingState` / `ErrorState` | Trạng thái API | Skeleton, retry, message |

**Tách trách nhiệm:** component chỉ render/thu thập tương tác. Hooks/features gọi API. Không import Game Engine, raw story JSON, DB model hoặc hidden stats vào frontend. Các public types lấy từ `shared/src/api-contracts` theo 02, không sao chép định nghĩa DTO không kiểm soát.

### 12.1. Component properties ví dụ

```ts
type ChoiceListProps = {
  eventId: string;
  choices: Array<{ id: string; label: string }>;
  submitting: boolean;
  onChoose: (eventId: string, choiceId: string) => void;
};

type CooldownClockProps = {
  remainingMs: number;
  serverTime: string;         // chỉ để baseline/hiển thị
  nextAvailableAt: string | null;
  onCountdownElapsed: () => void; // GỌI GET state, không tự cho chơi
};
```

Không tạo `onChoose` nhận chỉ số hoặc delta từ UI. React không cần biết ý nghĩa/điều kiện của choice ẩn.

## 13. Quản lý trạng thái frontend và đồng bộ API

### 13.1. Phân loại state

| Loại state | Nguồn | Ví dụ | Cách quản lý |
|---|---|---|---|
| Server state | `GET /api/game/state` | Chỉ số, status, journal, event | Query cache/in-memory, refetch sau mutation |
| Auth state | `GET /api/auth/me` | User mask, CSRF | In-memory; cookie HttpOnly do server quản |
| Presentation state | React | Dialog đang mở, tab journal, toast | Local component state |
| Timer display state | Server baseline + monotonic clock | Số giây còn lại hiển thị | Hook riêng, reset khi refetch |
| Pending mutation state | UI + idempotency key | `choosing`, `restarting` | Giữ qua retry có kiểm soát, xóa khi rõ kết quả |

### 13.2. Mutations bắt buộc

**Login-or-register:** `POST /api/auth/login-or-register` → lưu thông tin public/CSRF vào memory → `GET state` → điều hướng theo `status`.

**Choose:**

1. Người chơi chọn `choiceId` hiện có trong response (có thể qua dialog xác nhận).
2. Tạo **một** `Idempotency-Key` cho hành động, giữ nguyên khi retry cùng hành động.
3. Gửi `POST /api/game/choose` với `{eventId, choiceId}`, CSRF header và cookie.
4. Khi `200`, cập nhật state bằng DTO đã commit (hoặc invalidate/refetch), render `lastConsequence` và route theo `status`.
5. Khi lỗi 409 đặc thù, phân loại và `GET state`; không giả lập thành công.
6. Khi timeout không biết đã commit hay chưa: **ưu tiên GET state trước**, không cho bấm choice khác khi kết quả chưa xác định; nếu cần retry request cũ thì dùng **cùng key và payload**.

**Restart:** tương tự choose, nhưng chỉ cho phép từ ending; body `{}`, `201` thành công; không đổi current save local trước phản hồi.

**Logout:** `POST /api/auth/logout` với CSRF; nếu session hết hạn, xóa state UI và chuyển login; không giữ dữ liệu private trong cache đã đăng xuất.

### 13.3. Không làm optimistic update nghiệp vụ

**Cấm** tự cộng `health/money/mind/social`, thêm journal entry, suy luận `nextEventId`, thay `status`, hoặc rút ngắn cooldown từ UI trước server. Có thể hiển thị loading, progress spinner hoặc hiệu ứng pressed **thuần giao diện**.

### 13.4. Route lifecycle

- Mỗi lần focus lại tab sau thời gian dài hoặc reconnect: kiểm tra state mới.
- Khi logout: clear query cache/auth data/CSRF state/lastConsequence view state.
- Không lưu public save/JWT/PIN vào localStorage để “tiếp tục offline”; game cần server.
- Nếu cùng tài khoản chơi trên hai thiết bị, response `EVENT_MISMATCH` hoặc `CONCURRENT_MODIFICATION` dẫn về state mới với thông báo “Cuộc đời đã thay đổi ở một phiên khác”.

## 14. Xử lý lỗi, trạng thái rỗng và offline

### 14.1. Nguyên tắc chung

- Mọi lỗi có `error.code`, `error.message`, `requestId` theo 04. Hiển thị message tiếng Việt phù hợp; `requestId` có thể ở vùng chi tiết để hỗ trợ.
- Không in stack trace, chi tiết SQL, payload story hoặc chỉ số ẩn.
- Ưu tiên thông báo **ngay nơi thao tác**, không chỉ toast tự biến mất.
- Các hành động nguy cơ lặp/không rõ kết quả phải đồng bộ lại server trước khi mở nút.

### 14.2. Bảng xử lý lỗi

| HTTP / mã | Hành vi frontend |
|---|---|
| `400 INVALID_REQUEST` | Lỗi input/header; hiển thị rõ để sửa |
| `401 INVALID_CREDENTIALS` | Giữ form, thông báo đăng nhập không hợp lệ |
| `401 UNAUTHORIZED` | Xóa auth state; chuyển login; không lộ game state cache |
| `403 CSRF_INVALID` | Thử khôi phục `/api/auth/me` và token rồi xử lý an toàn; không resend mutation mù |
| `404 SAVE_NOT_FOUND` | Error screen với nút thử lại, không tự reset save |
| `409 COOLDOWN_ACTIVE` | Hiển thị waiting từ thời gian server; gọi GET state |
| `409 EVENT_MISMATCH` | Gọi GET state và thông báo lượt đã thay đổi |
| `409 CHOICE_NOT_AVAILABLE` | Gọi GET state; không tiết lộ điều kiện khóa |
| `409 GAME_ALREADY_ENDED` | Gọi GET state → ending |
| `409 CONCURRENT_MODIFICATION` | Gọi GET state; không retry với lựa chọn khác |
| `409 IDEMPOTENCY_KEY_REUSED` | Dừng gửi lại; thông báo không thể xác nhận thao tác, kiểm tra state |
| `409 RESTART_NOT_ALLOWED` | Đưa về state hiện hành; không reset UI trước commit |
| `429 RATE_LIMITED` | Hiển thị thông báo chờ, tránh vòng lặp gửi liên tục |
| `500` story/save | Error screen, requestId; không bịa state |
| `503 SERVICE_UNAVAILABLE` | Retry có giới hạn, giữ UI ổn định |
| Offline / network timeout | Banner offline, không kích hoạt choice; thử lại an toàn |

### 14.3. Empty state

- `journal=[]`: trang nhật ký trống có thông điệp khuyến khích.
- `event.choices=[]` khi `ready`: **lỗi hợp đồng** đối với event thường; không vẽ nút giả.
- Không có chân dung: render placeholder thân thiện, không ảnh vỡ.
- Lỗi ảnh: fallback placeholder, không làm mất nội dung chính.
- Không có `lastConsequence`: ẩn card dư âm thay vì render dấu `undefined`.

## 15. Khả năng tiếp cận (Accessibility)

### 15.1. Mức yêu cầu

Mục tiêu đáp ứng **WCAG 2.2 AA** đối với các thành phần có liên quan trong MVP. Cần kiểm tra bằng công cụ tự động **và** thao tác thủ công bằng bàn phím/trình đọc màn hình.

### 15.2. Checklist kỹ thuật

- Có `<main>`, `<nav>`, heading đúng thứ bậc và một `h1` trên mỗi màn.
- Form input có `<label>` thật, `aria-describedby` cho lỗi và hướng dẫn, autocomplete thích hợp.
- Tất cả button có accessible name. Không dùng `<div onClick>` thay button.
- Focus indicator rõ và có tương phản; không xóa outline mà không thay thế.
- Modal focus trap, Escape và restore focus (nếu dùng dialog).
- Contrast chữ thường tối thiểu 4.5:1; thành phần UI quan trọng tối thiểu 3:1 theo tiêu chí liên quan.
- Mỗi chỉ số có nhãn và con số; màu chỉ mang tính bổ trợ.
- Countdown không thông báo lại mỗi giây bằng `aria-live` vì gây phiền; chỉ thông báo khi chuyển **đang chờ → đã xác nhận mở lượt**.
- Lỗi thao tác dùng role/aria-live phù hợp, không chỉ đổi màu viền.
- Hỗ trợ phóng to 200% và không yêu cầu cuộn ngang trên viewport phổ biến, trừ nội dung đặc biệt không áp dụng trong MVP.
- Tôn trọng `prefers-reduced-motion`.
- Touch target tối thiểu 44 × 44 px cho các nút chính; các mục nhỏ phải có khoảng cách đủ lớn.
- Tiếng Việt `lang="vi"`; ngày giờ/chữ số phát âm dễ hiểu.

## 16. Chuyển động, thông báo và micro-interactions

- Animation nhẹ: fade/slide 150–250ms cho card chuyển trạng thái, không kéo dài nhịp chơi.
- Không làm hiệu ứng “điểm cộng/trừ” trước commit vì dễ tạo hiểu nhầm hoặc rò logic.
- Khi nhận hậu quả: có thể tạo cảm giác lật trang nhẹ nhưng **không** khiến người dùng bỏ lỡ `consequenceText`.
- Khi hoàn thành cooldown: nhãn đổi sang “Lượt mới đã sẵn sàng” **sau khi GET state xác nhận**.
- Tôn trọng reduced motion: bỏ transform/phóng to, giữ tương phản và thứ bậc thông tin.
- Thông báo lỗi không tự biến mất quá nhanh nếu người dùng cần đọc/sửa.

## 17. Nội dung chữ và giọng điệu (UX writing)

### 17.1. Giọng điệu

Ấm áp, ngắn gọn, chiêm nghiệm, không giáo điều và không áp đặt phán xét đạo đức. Dùng ngôi **“bạn”** nhất quán nếu kịch bản giữ ngôi này.

### 17.2. Bộ câu chữ tham khảo

| Tình huống | Microcopy |
|---|---|
| Login hero | “Mỗi lựa chọn, một dấu mốc.” |
| Nút login | “Bắt đầu / Tiếp tục cuộc đời” |
| Loading lần đầu | “Đang mở cuốn nhật ký...” |
| Trước lựa chọn | “Bạn sẽ làm gì?” |
| Trạng thái gửi choice | “Đang ghi lại lựa chọn...” |
| Dư âm | “Dư âm từ lựa chọn vừa qua” |
| Waiting | “Một khoảng lặng của cuộc đời” |
| Link nhật ký | “Mở nhật ký cuộc đời” |
| Empty journal | “Nhật ký còn trắng. Trang đầu sẽ được viết sau lựa chọn đầu tiên.” |
| Ending early | “Cuộc đời khép lại sớm hơn dự định” |
| Ending late | “Khép lại một đời” |
| Restart | “Bắt đầu cuộc đời mới” |
| Mất mạng | “Kết nối bị gián đoạn. Tiến trình đã lưu trên máy chủ sẽ được đồng bộ khi có mạng.” |
| Lỗi gửi không rõ kết quả | “Chưa xác nhận được lựa chọn. Đang kiểm tra trạng thái cuộc đời...” |

Chỉ dùng những câu trên cho **UI tĩnh**. Lời kể riêng của sự kiện, nhật ký, dư âm và ending lấy từ dữ liệu server; không dùng placeholder mẫu làm nội dung sản phẩm cuối.

## 18. Hướng dẫn xử lý các màn hình theo trạng thái

### 18.1. Điều hướng có tính quyết định

```ts
type GameStatus = 'ready' | 'waiting' | 'ended';

function statusRoute(status: GameStatus): string {
  if (status === 'ended') return '/ending';
  if (status === 'waiting') return '/waiting';
  return '/game';
}
```

Đây chỉ là mapping URL từ `PublicGameState.status`, không tính toán gameplay.

### 18.2. Ma trận hành động

| Nguồn | Hành động | Điểm đến/Phản hồi |
|---|---|---|
| `/login` | Đăng nhập thành công | GET state → status route |
| `/game` | Chọn choice thành công | Hiện dư âm → waiting/ended/ready theo DTO |
| `/game` | Mở nhật ký | `/journal` |
| `/waiting` | Bấm nhật ký | `/journal` |
| `/waiting` | Timer = 0 | GET state → chỉ chuyển khi `ready` |
| `/journal` | Quay lại | GET state → trạng thái hiện hành |
| `/ending` | Xem nhật ký | `/journal` |
| `/ending` | Restart thành công | `ready` với save mới |
| Mọi route có auth | Đăng xuất | `/login`, xóa cache trong bộ nhớ |

## 19. Hướng dẫn kiểm thử UI và E2E

### 19.1. Visual và responsive

1. 320, 375, 390, 768, 1024, 1440 px: không tràn ngang, text không bị cắt.
2. Câu chuyện dài 2.000+ ký tự và choice label dài: cuộn tự nhiên, button vẫn có đủ vùng chạm.
3. Ảnh nhân vật thiếu: placeholder không đổi kích thước bố cục.
4. Tài chính âm, bằng 0, nhiều chữ số: không hiển thị sai dấu hoặc tràn card.
5. Độ tuổi 1–3 chữ số, tên kết cục dài: heading tự xuống dòng đúng.
6. Phóng to 200%, font lớn của thiết bị: các nút vẫn đọc/bấm được.
7. Màu sắc có độ tương phản phù hợp và không dùng màu làm thông tin duy nhất.

### 19.2. State và hợp đồng dữ liệu

8. `ready`: hiển thị `event` và **chỉ** `event.choices` từ DTO.
9. `waiting`: không hiện event tiếp theo (đúng `event=null`).
10. `ended`: không hiện nút chọn và không hiện countdown.
11. Trong trạng thái ready/waiting, DOM/network không có số thô ẩn; trong ended chỉ trả năm điểm của chủ save.
12. `lastConsequence` từ response đã commit hiển thị đúng và tồn tại sau reload nếu server trả lại.
13. Journal hiển thị đủ `age`, `eventTitle`, `choiceLabel`, `journalNote`, `consequenceText`.
14. Reload từ `/waiting`, `/game`, `/ending`, `/journal` xử lý phiên và trạng thái đúng.
15. Đổi tuổi/stage của story: ảnh dựa vào `characterStage`, không đoán từ age.

### 19.3. Interaction, lỗi và concurrency

16. Nhấn choice hai lần rất nhanh: frontend chặn submit chồng; backend vẫn được test riêng để đảm bảo chỉ một commit.
17. API choose bị timeout sau commit: UI GET state và không tạo lượt mới với key khác một cách mù quáng.
18. Hai tab/thiết bị cùng chọn: một tab thấy conflict sẽ cập nhật state hiện tại.
19. Khi chưa hết cooldown: timer chỉ hiển thị, không mở event dù chỉnh giờ thiết bị.
20. Khi timer = 0 mà server vẫn waiting: hiển thị “Đang kiểm tra”, không cho chơi.
21. `401`: quay về login và xóa cached private state.
22. `403 CSRF_INVALID`: không tự gửi lại mutation thiếu kiểm soát.
23. `429` login: UI không tạo vòng lặp tự retry.
24. `500/503`: hiển thị retry và requestId nếu có; không crash.
25. `restart` chỉ hoạt động ở `ended`; sau restart nhật ký cuộc đời mới trống.
26. Browser Back không đưa người dùng vào một route hiển thị dữ liệu sai trạng thái.

### 19.4. Accessibility

27. Tab/Shift+Tab điều hướng đầy đủ; không kẹt focus ngoài modal.
28. Tất cả input có label, lỗi đọc được bằng trình đọc màn hình.
29. Nút choice có tên tiếng Việt; choice ẩn không tồn tại trong DOM.
30. Countdown không liên tục đọc mỗi giây.
31. Reduced motion có hiệu lực; không mất nội dung sau khi tắt animation.
32. Text Story sử dụng DOM an toàn, không chèn HTML từ nguồn dữ liệu.

## 20. Quy tắc nghiệm thu cho Copilot

**UI được coi là hoàn thành** khi:

- [ ] Có đủ 5 màn hình MVP theo đúng routes và điều hướng trạng thái server.
- [ ] Dùng đúng `PublicGameState` của 04, không tự tạo API hoặc public fields không có trong contract.
- [ ] `ready`: tuổi, giai đoạn, chân dung, 4 chỉ số, nội dung truyện và lựa chọn đúng.
- [ ] `waiting`: cooldown từ server, dư âm và nhật ký truy cập được, không hé lộ pending event.
- [ ] `journal`: dữ liệu hiện tại của save, đúng thứ tự/mốc tuổi, rỗng có empty state.
- [ ] `ending`: title/type/age/summary đúng; nút restart xử lý qua API.
- [ ] Form PIN validation, loading, lỗi; không lưu PIN/session token dạng rõ.
- [ ] Mutation dùng CSRF, Idempotency-Key, xử lý race/timeout và không optimistic update game state.
- [ ] Có skeleton/error/empty/offline states; hỗ trợ retry an toàn.
- [ ] UI responsive từ 320 px và kiểm tra keyboard/reduced motion/contrast.
- [ ] Source frontend không chứa raw story JSON, hidden stats hay điều kiện lựa chọn ẩn.
- [ ] Có unit/component tests cho logic trình bày và Playwright E2E cho các luồng chính.
- [ ] Chạy thành công lint, type-check, unit tests, frontend build; báo rõ lệnh/đầu ra thực tế.

## 21. Các quyết định cần chốt trước khi hoàn thiện giao diện

| Mã | Vấn đề | Đề xuất mặc định | Ảnh hưởng |
|---|---|---|---|
| **UX-D01** | Font tiêu đề | Serif có fallback tốt cho tiếng Việt | Tính nhận diện và độ dễ đọc |
| **UX-D02** | Cần xác nhận choice trước commit? | Có dialog xác nhận nhẹ | Giảm chạm nhầm, thêm một thao tác |
| **UX-D03** | Tên hiển thị game | “Ngã Rẽ Cuộc Đời” (working title) | Header/logo và microcopy |
| **UX-D04** | Câu suy ngẫm chờ lượt | Bộ câu tĩnh do biên tập duyệt | Tránh rò thông tin nhân quả |
| **UX-D05** | Có dùng ảnh nhân vật thật ở MVP? | Placeholder trước; thay ảnh sau | Quy mô assets và chất lượng hình ảnh |
| **UX-D06** | Định dạng tài chính | Theo **DB-D01** trong tài liệu 04 | Nhãn đơn vị, định dạng số |
| **UX-D07** | Hiển thị ảnh/endings đặc biệt? | Chỉ dùng nội dung/ảnh chung ở MVP | Không có field ảnh ending trong DTO |
| **UX-D08** | Cách trình bày choice sau khi đã commit với cooldown=0 | Card dư âm và nút tiếp tục | Không bỏ qua cảm xúc sau lựa chọn |
| **UX-D09** | Thời gian `createdAt` trong nhật ký | Theo múi giờ trình duyệt, định dạng `vi-VN` | Tránh nhầm tuổi nhân vật và thời gian thực |

Những quyết định này không làm thay đổi luật Game Engine. Nếu UX muốn thêm dữ liệu mới từ backend (chân dung tùy kết cục, suy ngẫm cá nhân hóa, lịch sử nhiều cuộc đời, nhật ký phân trang...), phải **cập nhật 04 Database/API Spec trước khi triển khai**.

## 22. Thứ tự giao việc cho GitHub Copilot

1. **Nền giao diện:** theme tokens, typography, AppShell, hệ thống button/input/card và layout responsive.
2. **API client và hợp đồng:** dùng shared public types, cookie credentials, CSRF, lỗi theo 04; tạo mock Public DTO **không chứa hidden stats** cho Storybook/tests nếu có.
3. **Auth UI:** form và session restore, error state.
4. **Game UI:** StatGrid, Portrait, StoryCard, ChoiceList, ConsequenceCard.
5. **Waiting UI:** Countdown từ mốc server, refetch sau khi hết hạn, ReflectionCard.
6. **Journal UI:** timeline, empty state, điều hướng trở về.
7. **Ending UI:** kết cục, summary, restart confirmation.
8. **Tích hợp:** route guard từ state, handling offline/conflict/401/403, responsive.
9. **Kiểm thử và rà soát:** component, E2E, a11y, no hidden fields, lint/build.

### Prompt triển khai tham khảo

> Đọc `README.md`, `docs/02_SYSTEM_ARCHITECTURE.md`, `docs/04_DATABASE_API_SPEC.md`, `docs/05_UI_UX_SPEC.md` và các quy tắc bảo mật có liên quan từ `docs/03_GAME_ENGINE_SPEC.md`. Chỉ triển khai **giai đoạn frontend được giao**, không viết Game Engine trong React, không import story JSON thô hoặc trường chỉ số ẩn. Dùng đúng `PublicGameState` từ tài liệu 04. Trước khi code, báo danh sách file dự kiến tạo/sửa; sau khi code, chạy lint, type-check, test và build nếu môi trường hỗ trợ. Ghi rõ các lệnh thực sự đã chạy và lỗi còn tồn tại. Các mục [CẦN CHỐT] không được tự coi là quyết định cuối cùng.

---

## 23. Quy tắc phối hợp và thứ tự ưu tiên

1. **03 Game Engine:** sở hữu luật gameplay; UI không định nghĩa lại.
2. **06 Story Data:** sở hữu nội dung và schema truyện; frontend không được biết raw pack.
3. **04 Database/API:** sở hữu public DTO, hợp đồng endpoint, lỗi, phiên và thời gian.
4. **02 System Architecture:** sở hữu cấu trúc repository, framework và ranh giới các lớp.
5. **05 UI/UX (tài liệu này):** sở hữu layout, hiển thị, microcopy tĩnh, chuyển động và tương tác người dùng.

Nếu có mâu thuẫn giữa các tài liệu, **dừng tại phần mâu thuẫn, ghi rõ vị trí và đề xuất sửa tài liệu gốc**; không tự âm thầm thay đổi API, luật chơi hoặc thêm dữ liệu vào client cho tiện thiết kế.

**Kết thúc tài liệu 05 — UI/UX SPEC v1.0.**
