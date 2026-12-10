# Life Choice Game — Ngã Rẽ Cuộc Đời

> **Trạng thái:** Bộ khung M1 đã khởi tạo; đã kiểm tra cài dependencies, TypeScript, build và kết nối API health. Chưa triển khai luật game, đăng nhập hoặc kịch bản.
>
> **Tài liệu tham chiếu:** Bộ đặc tả V2, cập nhật ngày 10/12/2026.

## Giới thiệu

**Life Choice Game** là trò chơi web mô phỏng một cuộc đời qua các sự kiện và lựa chọn theo độ tuổi. Người chơi bắt đầu với một nền tảng **Nhân cá nhân** và **Duyên gia đình**, đưa ra quyết định, trải nghiệm hệ quả, rồi dần nhận ra những thay đổi trong bản thân thông qua **Nhật ký và Chiêm nghiệm**.

Trò chơi hướng đến trải nghiệm **đọc – suy nghĩ – lựa chọn – chấp nhận hệ quả – nhìn lại – tiếp tục**. Phước và nghiệp là các cơ chế mô phỏng trong thế giới trò chơi, không phải phép đo đạo đức con người hay khẳng định một quy luật khoa học ngoài đời thực.

## Những cơ chế cốt lõi đã chốt

- **Khởi tạo Nhân – Duyên:** mỗi cuộc đời chọn một lần **1 trong 3 hồ sơ Nhân cá nhân** và **1 trong 3 hồ sơ Duyên gia đình**, tạo 9 tổ hợp xuất phát có thể có. Kết quả được lưu trên server, không bốc lại khi đăng nhập hoặc tải trang.
- **Chỉ số đời sống hiển thị:** sức khỏe (`health`), tài chính (`money`), tâm trí (`mind`), quan hệ (`social`). `money` là điểm nguyên và có thể âm.
- **Phẩm chất ẩn:** đạo đức (`morality`), trí tuệ (`wisdom`), nghị lực (`willpower`), độc lập trong khoảng **0–100**. Không sử dụng chỉ số `composure` riêng.
- **Nhân quả ẩn:** phước (`karma`) và nghiệp thức (`burden`), hai số nguyên độc lập **0–1000**. Hệ quả được xử lý theo điều kiện kịch bản, không lấy `karma - burden` làm điểm tổng.
- **Lựa chọn và hệ quả:** hiệu ứng được áp dụng ngay ở backend; trình duyệt không quyết định các chỉ số ẩn, điều kiện chọn hay thời gian chờ.
- **Chiêm nghiệm muộn:** Nhật ký có biểu tượng khóa; khi đủ mốc **tháng tuổi trong truyện**, người chơi có thể mở để xem **xu hướng thay đổi bằng chữ và lời bình**, không thấy số điểm ẩn trong khi cuộc đời đang diễn ra.
- **Kết thúc cuộc đời:** hiển thị `karma`, `burden`, `morality`, `wisdom`, `willpower` cùng một số sự kiện nổi bật, chỉ trong phạm vi tài khoản được phép xem.
- **Dữ liệu truyện:** định hướng **Story Schema 2.0**; việc triển khai validator và fixtures có thể chạy vẫn chưa hoàn tất.

> **Chưa chốt:** tên và giá trị cụ thể của sáu hồ sơ Nhân/Duyên, xác suất chọn hồ sơ, tuổi khởi đầu, một số quy tắc cân bằng và chi tiết kết thúc/chiêm nghiệm. Không coi các ví dụ trong đặc tả là cấu hình sản xuất.

## Vòng chơi dự kiến

```text
Đăng nhập / Đăng ký
       │
       ▼
Tạo cuộc đời (chọn Nhân + Duyên một lần)
       │
       ▼
Đọc bối cảnh và sự kiện → Chọn hành động
       │                         │
       │                         ▼
       │                Server áp dụng hệ quả
       │                         │
       └───── Tiếp tục ← Chờ lượt / Nhật ký
                                    │
                                    ▼
                           Mở chiêm nghiệm khi đủ tuổi

Khi cuộc đời kết thúc → Tổng kết nhân quả và các dấu mốc
```

## Kiến trúc định hướng

| Thành phần | Định hướng hiện tại | Trách nhiệm |
|---|---|---|
| Frontend | React + TypeScript, ưu tiên mobile | Hiển thị sự kiện, lựa chọn, Nhật ký, chiêm nghiệm và kết thúc |
| Backend | Node.js + Express + TypeScript | Xác thực, API, Game Engine, xử lý lượt chơi, điều kiện và cooldown |
| Cơ sở dữ liệu | PostgreSQL + Prisma | Lưu người dùng, phiên đăng nhập, cuộc đời, nhật ký, chiêm nghiệm |
| Story pack | JSON riêng ở backend | Khai báo hồ sơ, sự kiện, điều kiện, hiệu ứng và nhánh truyện |

**Lưu ý:** Stack trên là phương án kỹ thuật đang được đặc tả, chưa xác nhận môi trường hoặc mã nguồn đã được thiết lập. Xem [kiến trúc hệ thống](docs/02_SYSTEM_ARCHITECTURE.md) và [hợp đồng Database/API](docs/04_DATABASE_API_SPEC.md).

## Tài liệu dự án

Bắt đầu từ **[PROJECT_HANDBOOK.md](docs/PROJECT_HANDBOOK.md)** nếu bạn mới tham gia hoặc muốn nắm toàn cảnh. Những quyết định được chủ dự án phê duyệt nằm trong **[DECISIONS.md](docs/DECISIONS.md)**.

| Tài liệu | Nội dung |
|---|---|
| [01 — Project Overview](docs/01_PROJECT_OVERVIEW.md) | Mục tiêu sản phẩm và phạm vi |
| [02 — System Architecture](docs/02_SYSTEM_ARCHITECTURE.md) | Kiến trúc và trách nhiệm các module |
| [03 — Game Engine](docs/03_GAME_ENGINE_SPEC.md) | Luật trò chơi, chỉ số, hệ quả |
| [04 — Database & API](docs/04_DATABASE_API_SPEC.md) | Dữ liệu, hợp đồng API và bảo mật |
| [05 — UI/UX](docs/05_UI_UX_SPEC.md) | Các màn hình và trạng thái giao diện |
| [06 — Story Data](docs/06_STORY_DATA_SPEC.md) | Story Schema 2.0, hồ sơ và kịch bản |
| [07 — Testing & Acceptance](docs/07_TESTING_ACCEPTANCE.md) | Chiến lược và điều kiện kiểm thử |
| [08 — Copilot Implementation Guide](docs/08_COPILOT_IMPLEMENTATION_GUIDE.md) | Thứ tự triển khai và hướng dẫn dùng Copilot |

Các tài liệu kỹ thuật là đặc tả, **không phải bằng chứng hệ thống đã được lập trình hoặc kiểm thử thành công**. Một số ví dụ cũ chỉ dùng để tham chiếu lịch sử và đã được đánh dấu tương ứng trong bản V2.

## Cấu trúc thư mục mục tiêu

```text
life-choice-game/
├── README.md                       # Trang vào dự án
├── docs/
│   ├── PROJECT_HANDBOOK.md        # Sổ tay tổng thể
│   ├── DECISIONS.md               # Các quyết định đã duyệt
│   └── 01_... đến 08_...          # Đặc tả kỹ thuật theo chủ đề
├── frontend/                       # React + TypeScript + Vite
├── backend/                        # Express + TypeScript + Prisma
└── shared/                         # Kiểu dữ liệu dùng chung cho workspace
```

Các workspace trên hiện mới là bộ khung M1; chưa có đăng nhập, Game Engine, luật nhân quả hoặc dữ liệu kịch bản.

## Bắt đầu tham gia dự án

**Nếu bạn là thành viên mới:**

1. Đọc README này và [Project Handbook](docs/PROJECT_HANDBOOK.md).
2. Đọc [DECISIONS.md](docs/DECISIONS.md) để phân biệt quyết định đã duyệt với đề xuất còn mở.
3. Chọn tài liệu chuyên môn phù hợp: frontend → 05 và DTO trong 04; backend → 02, 03, 04, 06; người viết truyện → 06; kiểm thử → 07.
4. Nhận một nhiệm vụ có phạm vi cụ thể, làm trên nhánh Git riêng, kiểm thử và gửi Pull Request khi có mã nguồn.

**Nếu bạn là người thiết lập dự án lần đầu:** mở thư mục gốc bằng VS Code; khởi tạo Git nếu chưa có; kiểm tra file trước khi commit; commit một mốc tài liệu; sau đó có thể publish lên repository GitHub **Private**. Không commit file `.env`, token, PIN thật, mật khẩu hoặc khóa bí mật.

## Chạy bộ khung M1

Cần Node.js `>=22.12.0` và npm `>=10`. Sao chép `.env.example` thành `.env`; để chạy PostgreSQL cục bộ, khởi động Docker Compose trước. Backend healthcheck không phụ thuộc cơ sở dữ liệu.

```bash
npm install
docker compose up -d postgres
npm run dev
```

Frontend chạy trên `http://localhost:5173` và chuyển tiếp `/api` tới Backend tại `http://localhost:3001`. Kiểm tra trực tiếp bằng `http://localhost:3001/api/health`. Các lệnh `npm run typecheck` và `npm run build` kiểm tra TypeScript/build. Prisma chỉ được chuẩn bị ở M1; chưa có model gameplay hay migration dữ liệu game.

## Lộ trình tiếp theo

1. Kiểm tra sự nhất quán của tài liệu V2 và xác nhận những quyết định còn mở có ảnh hưởng trực tiếp đến MVP.
2. Tạo Git repository và commit bộ tài liệu nền tảng.
3. Khởi tạo frontend/backend, cơ sở dữ liệu và Story Schema validator.
4. Hoàn thành một vòng chơi mẫu: tạo cuộc đời → sự kiện → lựa chọn → hậu quả → Nhật ký/chiêm nghiệm → kết thúc.
5. Thực hiện kiểm thử tự động, chơi thử và mở rộng nội dung dựa trên kết quả.

Chi tiết theo chặng: [Project Handbook — Kế hoạch triển khai](docs/PROJECT_HANDBOOK.md).

## Nguyên tắc cập nhật

- Một chủ đề có **một tài liệu chịu trách nhiệm chính**; không tạo thêm nhiều bản `V2`, `V3` song song trong thư mục `docs/`.
- Khi một luật game thay đổi, cập nhật tài liệu chuyên môn liên quan, kiểm thử và `DECISIONS.md` nếu đó là quyết định mới.
- Dùng **Git commit** để lưu lịch sử; `README.md` chỉ phản ánh trạng thái chung, không sao chép toàn bộ luật kỹ thuật.
- Chỉ ghi tính năng là **đã hoàn thành** sau khi có triển khai và bằng chứng kiểm thử phù hợp.
