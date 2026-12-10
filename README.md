# Life Choice Game

Game mô phỏng cuộc đời theo từng mốc tuổi và sự kiện, trong đó người
chơi đưa ra các lựa chọn, trải nghiệm hệ quả và theo dõi hành trình cuộc
đời qua nhật ký.

README này là tài liệu đầu mối của dự án. Tài liệu mô tả mục tiêu, cấu
trúc thư mục, công nghệ dự kiến và cách phối hợp triển khai. Các quy tắc
chi tiết được quản lý trong thư mục `docs/`.

------------------------------------------------------------------------

## 1. Mục tiêu dự án

Xây dựng một Web App mô phỏng cuộc đời với các đặc điểm chính:

-   Trò chơi diễn tiến qua các mốc tuổi và sự kiện.
-   Mỗi sự kiện có các lựa chọn chính và có thể có lựa chọn ẩn tùy điều
    kiện.
-   Lựa chọn hiện tại có thể ảnh hưởng đến chỉ số, trạng thái, sự kiện
    và kết cục trong tương lai.
-   Có thời gian chờ giữa các lượt; thời gian được xác định và kiểm tra
    ở máy chủ.
-   Người chơi có thể xem nhật ký trong thời gian chờ.
-   Tiến trình được lưu trên máy chủ và có thể tiếp tục sau khi đăng
    xuất hoặc đóng trình duyệt.
-   Có kết thúc sớm và kết thúc tự nhiên ở giai đoạn cuối đời.

Ưu tiên giao diện mobile-first, đồng thời hoạt động tốt trên máy tính.
Cấu trúc frontend cần thuận lợi cho khả năng đóng gói thành ứng dụng
Android bằng Capacitor trong tương lai.

## 2. Nguyên tắc triển khai

1.  **Tách biệt trách nhiệm:** giao diện, API, logic trò chơi, dữ liệu
    kịch bản và kiểm thử phải được tổ chức riêng.
2.  **Server là nguồn dữ liệu có thẩm quyền:** máy chủ quyết định trạng
    thái nhân vật, kết quả lựa chọn và thời điểm được chơi lượt tiếp
    theo.
3.  **Không tin dữ liệu từ client:** không dùng thời gian, chỉ số hoặc
    điều kiện do trình duyệt gửi lên để quyết định kết quả trò chơi.
4.  **Bảo vệ chỉ số ẩn:** `karma`, `burden`, `composure` không được trả
    về client dưới dạng giá trị số thô.
5.  **Kịch bản độc lập với logic:** nội dung sự kiện được lưu trong dữ
    liệu riêng, không nhúng cứng vào các component giao diện hoặc logic
    cốt lõi.
6.  **Có thể mở rộng:** thêm sự kiện, lựa chọn và kết cục mới không yêu
    cầu viết lại Game Engine.
7.  **Kiểm thử trước khi nghiệm thu:** mỗi chức năng quan trọng phải có
    kiểm thử phù hợp.

## 3. Cấu trúc thư mục dự án

Cấu trúc mục tiêu:

``` text
life-choice-game/
├── README.md
├── .gitignore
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
│   ├── public/
│   └── src/
├── backend/
│   ├── src/
│   └── migrations/
├── story/
│   ├── events/
│   ├── endings/
│   └── README.md
├── assets/
│   ├── characters/
│   ├── backgrounds/
│   └── ui/
└── tests/
    ├── unit/
    ├── integration/
    └── e2e/
```

Các thư mục trên là cấu trúc mục tiêu. Trong quá trình khởi tạo, Copilot
có thể bổ sung các thư mục kỹ thuật cần thiết, nhưng phải giữ nguyên
ranh giới trách nhiệm và giải thích thay đổi.

### Chức năng từng thư mục

  -----------------------------------------------------------------------
  Thư mục                             Chức năng
  ----------------------------------- -----------------------------------
  `docs/`                             Lưu tài liệu đặc tả, kiến trúc,
                                      thiết kế và nghiệm thu

  `frontend/`                         Ứng dụng React: màn hình,
                                      component, quản lý trạng thái và
                                      gọi API

  `backend/`                          API, xác thực, xử lý nghiệp vụ,
                                      Game Engine và truy cập cơ sở dữ
                                      liệu

  `story/`                            Dữ liệu sự kiện, lựa chọn, điều
                                      kiện và kết cục

  `assets/`                           Hình ảnh nhân vật, hình nền và tài
                                      nguyên giao diện

  `tests/`                            Unit test, integration test và
                                      end-to-end test
  -----------------------------------------------------------------------

Không lưu PIN dạng rõ, token bí mật, mật khẩu cơ sở dữ liệu hoặc khóa ký
token trong mã nguồn hay các file được commit.

## 4. Công nghệ dự kiến

Công nghệ định hướng ban đầu:

  -----------------------------------------------------------------------
  Thành phần                          Công nghệ
  ----------------------------------- -----------------------------------
  Frontend                            React + Vite

  Ngôn ngữ frontend                   TypeScript

  Giao diện                           TailwindCSS hoặc CSS module có tổ
                                      chức

  Backend                             Node.js + Express + TypeScript

  Cơ sở dữ liệu                       PostgreSQL

  Truy cập dữ liệu                    ORM hoặc query layer được chọn
                                      trong tài liệu kiến trúc

  Xác thực                            Token phiên; PIN được hash bằng
                                      Argon2id hoặc bcrypt

  Kiểm thử                            Công cụ phù hợp với từng tầng ứng
                                      dụng

  Đóng gói tương lai                  Capacitor
  -----------------------------------------------------------------------

Đây là lựa chọn định hướng. Trước khi cài đặt thư viện và tạo mã nguồn,
Copilot phải đối chiếu với `docs/02_SYSTEM_ARCHITECTURE.md`. Không tự ý
thay đổi stack nếu chưa nêu lý do và được chấp thuận.

## 5. Các tài liệu đặc tả

Tất cả tài liệu thiết kế chi tiết đặt trong `docs/`:

  --------------------------------------------------------------------------
  File                                   Nội dung
  -------------------------------------- -----------------------------------
  `01_PROJECT_OVERVIEW.md`               Mục tiêu, phạm vi và trải nghiệm
                                         tổng thể

  `02_SYSTEM_ARCHITECTURE.md`            Kiến trúc hệ thống, công nghệ,
                                         module và cấu trúc mã nguồn

  `03_GAME_ENGINE_SPEC.md`               Luật trò chơi, điều kiện, lựa chọn,
                                         chỉ số, tags, nhân quả và kết thúc

  `04_DATABASE_API_SPEC.md`              Mô hình dữ liệu, API, xác thực,
                                         phân quyền và xử lý lỗi

  `05_UI_UX_SPEC.md`                     Luồng màn hình, bố cục, thành phần
                                         và trạng thái giao diện

  `06_STORY_DATA_SPEC.md`                Schema kịch bản, quy tắc viết sự
                                         kiện và kiểm tra dữ liệu

  `07_TESTING_ACCEPTANCE.md`             Kế hoạch kiểm thử và tiêu chí
                                         nghiệm thu

  `08_COPILOT_IMPLEMENTATION_GUIDE.md`   Hướng dẫn Copilot đọc tài liệu và
                                         triển khai theo giai đoạn
  --------------------------------------------------------------------------

Không tự tạo nội dung giả định cho các tài liệu đặc tả còn thiếu. Có thể
tạo file khung với tiêu đề và ghi chú `TODO`, sau đó chờ nội dung được
thống nhất.

## 6. Các nguyên tắc nghiệp vụ quan trọng

### 6.1. Chỉ số nhân vật

Chỉ số hiển thị:

-   `health`: sức khỏe, giới hạn 0--100.
-   `money`: tài chính, có thể âm.
-   `mind`: tâm trí/hạnh phúc ngắn hạn, giới hạn 0--100.
-   `social`: quan hệ xã hội, giới hạn 0--100.

Chỉ số ẩn:

-   `karma`: phước đức.
-   `burden`: gánh nặng/nghiệp thức.
-   `composure`: tâm tính/định lực.

Client chỉ nhận thông tin cần thiết để hiển thị trạng thái và câu
chuyện. Tuyệt đối không gửi giá trị số thô của các chỉ số ẩn đến trình
duyệt.

### 6.2. Sự kiện và lựa chọn

Dữ liệu kịch bản phải độc lập với mã nguồn xử lý. Mỗi sự kiện cần có ID
duy nhất, điều kiện xuất hiện, nội dung, danh sách lựa chọn và quy tắc
chuyển tiếp.

Game Engine phải kiểm tra điều kiện, áp dụng hiệu ứng, cập nhật tags,
ghi nhật ký và xác định sự kiện tiếp theo theo các quy tắc được mô tả
trong `03_GAME_ENGINE_SPEC.md`.

### 6.3. Cooldown

-   Máy chủ là nguồn thời gian duy nhất.
-   Máy chủ tự tính `next_available_at`.
-   Client chỉ hiển thị thời gian còn lại dựa trên thông tin máy chủ.
-   Đóng trình duyệt hoặc đăng xuất không làm mất thời gian chờ.
-   Không chấp nhận timestamp từ client để bỏ qua cooldown.

### 6.4. Lưu tiến trình

Tiến trình của mỗi người chơi phải được lưu bền vững trên cơ sở dữ liệu.
Các thao tác chọn lựa cần được bảo vệ khỏi gửi lặp, cập nhật đồng thời
và ghi nhận dữ liệu dở dang. Cần dùng transaction hoặc cơ chế tương
đương cho các cập nhật quan trọng.

## 7. Thứ tự triển khai đề xuất

Copilot cần triển khai theo từng giai đoạn, không tạo toàn bộ ứng dụng
trong một lần:

1.  **Khởi tạo dự án:** kiểm tra tài liệu, tạo cấu trúc thư mục, cấu
    hình môi trường và công cụ phát triển.
2.  **Backend nền tảng:** kết nối cơ sở dữ liệu, xác thực, quản lý phiên
    và API trạng thái.
3.  **Game Engine:** điều kiện sự kiện, lựa chọn, hiệu ứng chỉ số, tags,
    nhật ký, cooldown và kết thúc.
4.  **Story data:** tạo schema, dữ liệu mẫu và bộ kiểm tra tính hợp lệ
    của kịch bản.
5.  **Frontend:** đăng nhập, màn hình chơi, cooldown, nhật ký và màn
    hình kết thúc.
6.  **Tích hợp:** kết nối frontend/backend và xử lý các trạng thái tải,
    lỗi, hết phiên.
7.  **Kiểm thử:** chạy kiểm thử tự động, build production và sửa lỗi.
8.  **Tài liệu bàn giao:** cập nhật hướng dẫn cài đặt, chạy ứng dụng,
    cấu hình môi trường và kết quả kiểm thử.

Chỉ chuyển sang giai đoạn tiếp theo khi các tiêu chí nghiệm thu của giai
đoạn hiện tại đạt yêu cầu.

## 8. Quy tắc làm việc dành cho GitHub Copilot

Khi làm việc trong repository này, Copilot phải tuân thủ:

-   Đọc README và các tài liệu đặc tả liên quan trước khi sửa mã nguồn.
-   Không tự ý thay đổi quy tắc nghiệp vụ đã được thống nhất.
-   Không tự tạo thêm tính năng ngoài phạm vi nếu chưa được yêu cầu.
-   Không để logic nghiệp vụ quan trọng chỉ tồn tại ở frontend.
-   Không để lộ chỉ số ẩn, PIN rõ, token hoặc bí mật cấu hình.
-   Không hard-code nội dung kịch bản vào component giao diện.
-   Ưu tiên code rõ ràng, module hóa, có kiểu dữ liệu và dễ kiểm thử.
-   Xử lý đầy đủ trạng thái loading, lỗi và trường hợp dữ liệu không hợp
    lệ.
-   Sau mỗi phần việc, chạy kiểm tra phù hợp: lint, type-check, test và
    build.
-   Nếu gặp yêu cầu mâu thuẫn hoặc thiếu quy tắc nghiệp vụ, dừng ở điểm
    đó, nêu rõ vấn đề và đề xuất phương án; không âm thầm tự quyết định.
-   Không tuyên bố đã kiểm thử thành công nếu chưa thực sự chạy lệnh
    kiểm thử và xem kết quả.

## 9. Cách chạy dự án

Hướng dẫn cài đặt và chạy cụ thể sẽ được cập nhật sau khi cấu trúc
workspace và công cụ quản lý package được thống nhất.

Các file cấu hình môi trường phải có mẫu an toàn, ví dụ `.env.example`.
Không commit file `.env` chứa thông tin bí mật.

Khi hoàn thiện, README cần có tối thiểu:

-   Phiên bản runtime cần thiết.
-   Lệnh cài đặt dependency.
-   Lệnh chạy frontend và backend.
-   Lệnh migration/seed cơ sở dữ liệu.
-   Lệnh chạy test, lint, type-check và build.
-   Hướng dẫn cấu hình biến môi trường.

## 10. Trạng thái dự án

Các trạng thái dưới đây được cập nhật trong quá trình phát triển:

-   [ ] Hoàn thiện bộ tài liệu đặc tả.
-   [ ] Khởi tạo cấu trúc repository.
-   [ ] Hoàn thiện backend và database.
-   [ ] Hoàn thiện Game Engine.
-   [ ] Hoàn thiện dữ liệu kịch bản mẫu.
-   [ ] Hoàn thiện frontend.
-   [ ] Tích hợp toàn hệ thống.
-   [ ] Hoàn thành kiểm thử và nghiệm thu.
-   [ ] Chuẩn bị triển khai môi trường thực tế.

------------------------------------------------------------------------

**Nguyên tắc cốt lõi:** README xác định bản đồ dự án; các tài liệu trong
`docs/` xác định yêu cầu chi tiết; mã nguồn phải triển khai đúng các yêu
cầu đã thống nhất. Khi có khác biệt giữa code và tài liệu, không tự suy
đoán: cần xác định yêu cầu nào là chuẩn và cập nhật có kiểm soát.
