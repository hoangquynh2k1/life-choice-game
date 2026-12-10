# DECISIONS — Sổ quyết định dự án Life Choice Game

**Phiên bản:** 2.0 — 2026-12-10  
**Mục đích:** Ghi lại các quyết định đã được chủ dự án xác nhận trong hội thoại, phân biệt với đề xuất còn mở.  
**Trạng thái:** Hồ sơ quyết định để chuẩn bị cập nhật 8 đặc tả gốc. **Tài liệu chính 01–08 đã được cập nhật theo DEC-001 đến DEC-013; không phải bằng chứng mã nguồn đã triển khai.**

## A. Đã được phê duyệt

| ID | Quyết định | Hệ quả bắt buộc |
|---|---|---|
| DEC-001 | `money` là **điểm tài chính số nguyên**, được phép âm. | Định nghĩa cùng kiểu trong story effects, Game Engine, DB, API và UI. |
| DEC-002 | **Nhân cá nhân** và **duyên gia đình** là hai hệ thống riêng nhưng liên hệ để tạo ra quả. | Không đồng nhất hoàn cảnh gia đình với nghiệp cá nhân; hỗ trợ bối cảnh, điều kiện truyện và kết quả có khai báo. |
| DEC-003 | `burden` tác động **theo nhân quả có điều kiện**, không lấy xác suất ngẫu nhiên làm cơ chế mặc định. | Bổ sung điều kiện cho burden, kịch bản phải khai báo hậu quả; không tự gây biến cố vì điểm burden cao. |
| DEC-004 | Hiệu ứng chỉ số được áp dụng **ngay khi lựa chọn được xác nhận** trên server; người chơi nhận ra về sau. | Cập nhật trạng thái ngay trong transaction; mở chiêm nghiệm không áp dụng lại hiệu ứng. |
| DEC-005 | Nhật ký có biểu tượng **khóa** tại các sự kiện đã chọn; sau mốc mở, nhấn để xem chiêm nghiệm. | Kiểm tra quyền truy cập và điều kiện mở khóa trên server; không gửi nội dung ẩn trước thời điểm. |
| DEC-006 | Chiêm nghiệm hiển thị **xu hướng tăng/giảm và đoạn bình luận ngắn**, không hiện delta hoặc số điểm thô. | Áp dụng cả API và UI khi cuộc đời đang diễn tiến. |
| DEC-007 | Ba phẩm chất độc lập: `morality` (đạo đức), `wisdom` (trí tuệ), `willpower` (nghị lực), **số nguyên 0–100**. | Có ba trường mới, điều kiện và hiệu ứng riêng. Không ép ba phẩm chất biến đổi cùng nhau. |
| DEC-008 | **Loại bỏ `composure`** khỏi mô hình mới. | Không đổi tên máy móc thành `willpower`; thiết kế lại các điều kiện bình tĩnh thông qua `wisdom`, `willpower`, `mind` khi phù hợp. |
| DEC-009 | **Khi cuộc đời kết thúc**, hiện điểm `karma`, `burden`, `morality`, `wisdom`, `willpower` và các dấu mốc nổi bật. | Ngoại lệ của nguyên tắc không công khai số ẩn: chỉ trả dữ liệu tổng kết cho chủ tài khoản đã xác thực, khi `ended`. |
| DEC-010 | Khởi tạo từ **3 hồ sơ nhân cá nhân × 3 hồ sơ duyên gia đình**, chọn **một lần cho mỗi cuộc đời**, lưu cố định. | Có 9 tổ hợp khả dĩ; mỗi cuộc đời mới lấy hồ sơ riêng; không chọn lại khi reload hoặc login. |
| DEC-011 | `karma` và `burden` là **hai số nguyên độc lập 0–1000**, không triệt tiêu lẫn nhau. | Tính độc lập, kiểm tra giới hạn và không dùng `karma-burden` như tổng điểm đạo đức. |
| DEC-012 | Dùng **Story Schema 2.0**; bỏ `composure`, thêm `morality`, `wisdom`, `willpower`. | Schema, validator, engine, DB/API/test phải nâng đồng bộ; không tự áp dụng schema v1 vào code mới. |
| DEC-013 | Chiêm nghiệm mở theo **tuổi truyện tính bằng tháng**, không theo thời gian thực của cooldown. | Mốc tuổi truyện được lưu/kiểm tra tại server; hết cooldown không tự mở chiêm nghiệm. |

### Nguyên tắc duy trì

- Trong lúc nhân vật **chưa kết thúc**, API/game UI vẫn chỉ công khai bốn chỉ số đời sống: `health`, `money`, `mind`, `social`. Phần chiêm nghiệm được mở chỉ công khai **xu hướng bằng chữ**, không công khai điểm thô.
- Bối cảnh gia đình được dùng để hình thành trải nghiệm, điều kiện và cơ hội; **không tự quy kết** trẻ gặp khó khăn là do nghiệp xấu hoặc tự động gán gia đình khó khăn là đạo đức thấp.
- Luồng `nextEventId` tường minh, cooldown phía server và cập nhật lựa chọn nguyên tử là quy tắc MVP đã có trong đặc tả cũ; chưa có quyết định đổi các nguyên tắc đó.

## B. Chưa chốt — không được tự suy đoán thành yêu cầu chính thức

| ID | Vấn đề còn mở | Phương án đề xuất cần xét | Tài liệu liên quan |
|---|---|---|---|
| OPEN-01 | **Nội dung cụ thể** của 3 hồ sơ nhân và 3 hồ sơ gia đình: ID, mức điểm, tags, lời mở đầu, tác động đầu đời. | Biên tập 6 hồ sơ có kiểm tra 9 tổ hợp; không định kiến hoàn cảnh. | 03, 06, 05 |
| OPEN-02 | **Phân phối khi chọn hồ sơ** và cơ chế tái lập khi test. | Chọn trên server; xác suất đều hoặc trọng số phải được duyệt; test inject selector cố định. | 02, 03, 07 |
| OPEN-03 | **Tuổi bắt đầu**, tuổi kết thúc, các dải chỉ số đời sống/phẩm chất khởi tạo. | 6 tuổi và các dải từ tài liệu 11 vẫn chỉ là đề xuất. | 01, 03, 06 |
| OPEN-04 | **Quy tắc giới hạn hiệu ứng và tiêu hao phước**: clamp, báo lỗi khi không đủ karma, định mức trong kịch bản. | Đề xuất clamp 0–1000; nếu phải trả chính xác X karma cần đủ ngưỡng X. | 03, 06, 07 |
| OPEN-05 | **Chốt JSON Schema 2.0 thực thi và fixture** (các tên trường đã có trong đặc tả 06 nhưng schema máy/validator chưa tạo). | Đặc tả v2 đã xác định `ageMonths`, các điều kiện nhân/duyên, `effects.traits`, `reflection`; cần viết JSON Schema thực thi và validator rồi nghiệm thu. | 03, 06, 04 |
| OPEN-06 | **Chính sách reflection** khi kết thúc sớm, sự kiện không có chiêm nghiệm, trạng thái đã xem và cơ chế xác định dấu mốc nổi bật. | Giữ các reflection chưa đủ tuổi ở trạng thái khóa; chọn highlights từ journal theo cờ biên tập. | 05, 06, 04, 07 |
| OPEN-07 | **Đã tồn tại database/save thật chưa?** | Nếu chưa, tạo schema mới từ đầu; nếu có, cần backup, migration và tương thích bản cũ. | 02, 04, 08 |
| OPEN-08 | **Vận hành/bảo mật:** OTP trước public launch, thời hạn phiên, idempotency retention, story pack archive. | Chốt theo quyết định phát hành; hiện chỉ định hướng MVP nội bộ. | 02, 04, 07, 08 |
| OPEN-09 | **Thiết kế trang mở đầu cuộc đời và tổng kết cuối đời:** chi tiết nội dung, điểm nào hiển thị, và quy tắc privacy khi chia sẻ. | Chỉ kết thúc mới cho xem 5 chỉ số ẩn; cần mockup và API DTO allowlist. | 05, 04 |

**Phân biệt quan trọng:** DEC-011 chốt *miền giá trị lưu* 0–1000, **không** mặc nhiên phê duyệt các *giá trị khởi tạo cụ thể*. DEC-012 chốt hướng schema 2.0, **không** đồng nghĩa đã duyệt từng trường và cú pháp JSON đề xuất ở OPEN-05.

## C. Bản đồ duy trì 8 đặc tả (đã cập nhật quy tắc v2, còn mục mở cần phê duyệt)

1. **Khóa hợp đồng nghiệp vụ:** `03_GAME_ENGINE_SPEC.md` — mô hình nhân/duyên, ba phẩm chất, thang karma/burden, thời gian truyện, điều kiện ending và reflection.
2. **Khóa dữ liệu kịch bản:** `06_STORY_DATA_SPEC.md` — JSON Schema 2.0, hồ sơ đầu đời, `ageMonths`, `traits`, `reflection`, family conditions, ví dụ và validator.
3. **Khóa kiến trúc/dữ liệu:** `02_SYSTEM_ARCHITECTURE.md` và `04_DATABASE_API_SPEC.md` — OriginSelector, reflection engine, DB migrations, hợp đồng API riêng cho `ended` và mở khóa.
4. **Đồng bộ trải nghiệm:** `05_UI_UX_SPEC.md` — mở đầu cuộc đời, biểu tượng khóa trong Nhật ký, điểm số và các dấu mốc ở ending.
5. **Đồng bộ tổng quan và chất lượng:** `01_PROJECT_OVERVIEW.md`, `07_TESTING_ACCEPTANCE.md` và `08_COPILOT_IMPLEMENTATION_GUIDE.md` — mục tiêu mới, test cho các cơ chế mới, trình tự phát triển.
6. **Rà soát chéo:** rà lại field names, type, trạng thái, dữ liệu ẩn, quyền truy cập, các ví dụ JSON và test IDs. Chỉ chuyển cho Copilot sau khi tài liệu đạt tính nhất quán.

## D. Nguồn tham chiếu

- 8 tài liệu gốc trong `docs/` (chưa sửa trong đợt quyết định này).
- `09_CAUSALITY_REFLECTION_DESIGN.md` — thiết kế chiêm nghiệm (đề xuất).
- `10_CHARACTER_STATS_DESIGN.md` — thiết kế phẩm chất (đề xuất).
- `11_INITIALIZATION_CAUSALITY_SCHEMA_PROPOSAL.md` — đề xuất khởi tạo và nâng schema.
- Quyết định phê duyệt mới nhất của chủ dự án trong hội thoại.

> **Cảnh báo triển khai:** Không dùng tệp này để tự ý đổi dữ liệu người chơi thật hoặc kết luận migration đã chạy. Chỉ sửa code, migration hoặc tài liệu gốc theo đợt cập nhật được phê duyệt.

## E. Cách đọc bản hợp nhất

- Các tài liệu 01–08 trong gói này được nâng lên bản **2.0** với những luật đã phê duyệt. Những ví dụ v1 vẫn được giữ ở một vài vị trí nhằm đối chiếu lịch sử, và được **đánh dấu không còn là hợp đồng v2**, nhất là Prisma mẫu và story fixture cũ.
- **Chưa phải code**: chưa tạo migration, JSON Schema chạy được, bộ story fixtures v2, endpoint hoặc test executable. Khi triển khai phải thay thế tất cả ví dụ legacy bằng bản thực thi và kiểm chứng bằng test.
- Hồ sơ cá nhân/gia đình trong 12/13 là bản nháp nghiên cứu; **chưa duyệt tên, giá trị điểm, trọng số và nội dung văn bản**. Không đặt bản nghiên cứu 09–13 vào thư mục docs chính.
