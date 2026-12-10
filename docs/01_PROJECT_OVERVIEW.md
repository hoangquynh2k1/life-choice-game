# 01. PROJECT OVERVIEW

## Life Choice Game -- Tài liệu tổng quan dự án

-   **Tên dự án:** Life Choice Game
-   **Loại sản phẩm:** Web game mô phỏng cuộc đời, lựa chọn ngã rẽ theo
    thời gian
-   **Phiên bản tài liệu:** 2.0 — đồng bộ quyết định thiết kế (2026-12-10)
-   **Trạng thái:** Bản đặc tả nền tảng
-   **Tài liệu liên quan:** `README.md` và các tài liệu trong thư mục
    `docs/`

------------------------------------------------------------------------

## Quyết định tích hợp — phạm vi MVP hiện hành

- `money` là **điểm tài chính số nguyên**, có thể âm; các delta chỉ số trong Story Schema 2.0 là số nguyên.
- Nhân cá nhân × Duyên gia đình: **3 × 3**, chọn/lưu mỗi save đúng một lần; không bốc lại khi reload.
- Story Schema **2.0**, thời gian truyện theo `ageMonths`, chiêm nghiệm trong Nhật ký; các màn hình gốc giữ nguyên và bổ sung **mở đầu cuộc đời** như một trạng thái trước event đầu.
- Kết thúc hiển thị `karma`, `burden`, `morality`, `wisdom`, `willpower` và một số sự kiện nổi bật.
- **Chưa chốt:** tuổi khởi tạo, điểm nền 4 chỉ số công khai, nội dung và số điểm 6 hồ sơ, cách phân phối, cách chọn dấu mốc nổi bật, chính sách reflection chưa mở khi kết thúc sớm. Không biến ví dụ thành cấu hình sản xuất.

---

## 1. Mục đích tài liệu

Tài liệu này xác định thống nhất mục tiêu, phạm vi, trải nghiệm cốt lõi
và các nguyên tắc sản phẩm của Life Choice Game.

Tài liệu dành cho: - Chủ dự án: xác định sản phẩm cần xây dựng. - Người
thiết kế nội dung: hiểu trải nghiệm và nguyên tắc kể chuyện. - Lập trình
viên và GitHub Copilot: hiểu đúng phạm vi trước khi thiết kế kỹ thuật
hoặc viết mã.

Tài liệu này mô tả **sản phẩm cần có**, không thay thế các đặc tả kỹ
thuật chi tiết về Game Engine, database, API hoặc giao diện.

## 2. Tầm nhìn sản phẩm

Life Choice Game là trò chơi mô phỏng một cuộc đời. Người chơi đi qua
các giai đoạn tuổi tác, đối diện với những sự kiện đời thường hoặc biến
cố quan trọng, sau đó đưa ra lựa chọn.

Mỗi lựa chọn có thể tạo ra hệ quả tức thời hoặc để lại ảnh hưởng âm thầm
đến những sự kiện về sau. Người chơi không chỉ theo đuổi một điểm số hay
chiến thắng duy nhất, mà trải nghiệm cách những quyết định nhỏ, hoàn
cảnh và mối quan hệ góp phần định hình một cuộc đời.

Trọng tâm của trò chơi là:

1.  **Lựa chọn:** người chơi phải quyết định giữa những hướng hành động
    có ý nghĩa.
2.  **Hệ quả:** lựa chọn tạo thay đổi về trạng thái, quan hệ, cơ hội và
    diễn biến tương lai.
3.  **Nhân quả dài hạn:** một hành động có thể chưa bộc lộ hệ quả ngay
    lập tức.
4.  **Chiêm nghiệm:** nhật ký và các đoạn suy ngẫm giúp người chơi nhìn
    lại hành trình.
5.  **Tính không thể đảo ngược:** thời gian trôi về phía trước; một số
    cơ hội hoặc lựa chọn đã qua sẽ không thể lấy lại.

## 3. Đối tượng và trải nghiệm người chơi

### 3.1. Đối tượng hướng đến

Trò chơi hướng đến người chơi yêu thích: - Game kể chuyện và lựa chọn
phân nhánh. - Mô phỏng cuộc sống, phát triển nhân vật. - Những câu
chuyện có chiều sâu tâm lý và hệ quả dài hạn. - Trải nghiệm chơi chậm,
có thời gian suy ngẫm giữa các lượt.

### 3.2. Trải nghiệm mong muốn

Người chơi cần cảm nhận được: - Mỗi lựa chọn đều có lý do và cái giá
riêng. - Không phải lúc nào cũng có lựa chọn hoàn toàn tốt hoặc hoàn
toàn xấu. - Chỉ số hiển thị giúp hiểu tình trạng nhân vật, nhưng không
tiết lộ toàn bộ cơ chế ẩn. - Những hành động trong quá khứ có thể quay
lại dưới dạng cơ hội, mất mát, quan hệ hoặc biến cố. - Nhật ký là hồ sơ
của một cuộc đời đã sống, không chỉ là danh sách thao tác.

## 4. Vòng lặp gameplay cốt lõi

Một vòng chơi tiêu chuẩn:

1.  Người chơi mở game và tải trạng thái cuộc đời từ máy chủ.
2.  Nếu đang trong thời gian chờ, người chơi xem đồng hồ đếm ngược, nhật
    ký và nội dung suy ngẫm.
3.  Khi đến lượt, game hiển thị sự kiện hiện tại.
4.  Người chơi đọc bối cảnh và xem các lựa chọn đủ điều kiện.
5.  Người chơi chọn một phương án.
6.  Máy chủ xác thực lượt chơi, áp dụng hiệu ứng, cập nhật trạng thái và
    ghi nhật ký.
7.  Máy chủ xác định diễn biến tiếp theo và thời điểm có thể chơi lượt
    mới.
8.  Nếu cuộc đời kết thúc, game chuyển sang màn hình kết cục; nếu chưa,
    vòng lặp tiếp tục.

**Quy tắc quan trọng:** kết quả lựa chọn và thời điểm mở lượt tiếp theo
phải được quyết định ở backend. Frontend chỉ hiển thị và gửi yêu cầu lựa
chọn.

## 5. Nhịp thời gian và cooldown

Game sử dụng nhịp chơi chậm theo thời gian thực.

-   Mỗi lựa chọn có thể quy định thời gian chờ riêng.
-   Thời gian chờ được máy chủ tính và lưu.
-   Người chơi có thể đóng game, đăng xuất hoặc đổi thiết bị mà không
    làm mất mốc thời gian chờ.
-   Khi quay lại, game tải thời gian còn lại từ trạng thái máy chủ.
-   Trong thời gian chờ, người chơi vẫn được xem nhật ký và các nội dung
    được phép truy cập.
-   Người chơi không được bỏ qua cooldown bằng cách chỉnh đồng hồ thiết
    bị hoặc gửi timestamp giả.

Chi tiết thuật toán và quy tắc xử lý nằm trong `03_GAME_ENGINE_SPEC.md`
và `04_DATABASE_API_SPEC.md`.

## 6. Hệ thống trạng thái nhân vật

### 6.1. Chỉ số hiển thị

  -----------------------------------------------------------------------
  Chỉ số                  Ý nghĩa                 Quy tắc hiển thị
  ----------------------- ----------------------- -----------------------
  `health`                Sức khỏe                Hiển thị trực quan,
                                                  giới hạn 0--100

  `money`                 Tài chính               Hiển thị số dư, có thể
                                                  âm

  `mind`                  Tâm trí/hạnh phúc ngắn  Hiển thị trực quan,
                          hạn                     giới hạn 0--100

  `social`                Mối quan hệ             Hiển thị trực quan,
                                                  giới hạn 0--100
  -----------------------------------------------------------------------

### 6.2. Chỉ số ẩn

Hệ thống nhân vật chia thành hai nhóm ẩn; trong khi cuộc đời đang diễn ra, **không** trả số điểm gốc lên frontend:

| Nhóm | Trường | Khoảng và ý nghĩa |
|---|---|---|
| Phẩm chất | `morality` | 0–100, đạo đức, quan tâm và trách nhiệm |
| Phẩm chất | `wisdom` | 0–100, khả năng quan sát và suy xét |
| Phẩm chất | `willpower` | 0–100, nghị lực, kiên trì và tự chủ |
| Nhân quả | `karma` | 0–1000, phước đức cá nhân |
| Nhân quả | `burden` | 0–1000, nghiệp thức/gánh nặng hệ quả |

Ba phẩm chất **độc lập**, không có công thức trí tuệ → đạo đức → nghị lực. Phước và nghiệp cũng độc lập, có thể cùng cao, không trừ lẫn nhau. **Loại bỏ `composure`**: một lựa chọn cần bình tĩnh được biểu diễn bằng điều kiện `wisdom`, `willpower` và/hoặc trạng thái `mind` tùy kịch bản.

**Nhân cá nhân và duyên gia đình** là hai nguồn xuất phát tách biệt. Mỗi cuộc đời chọn **một trong 3 hồ sơ Nhân × một trong 3 hồ sơ Duyên = 9 tổ hợp**, chỉ chọn một lần và lưu cố định. Nhân cung cấp nền tảng điểm ẩn; Duyên tạo bối cảnh, nguồn lực và cơ hội, không tự quy kết đạo đức của trẻ. Tên, mức điểm và trọng số của từng hồ sơ vẫn là **bản nháp cần duyệt**, xem 06.

Hiệu ứng ẩn áp dụng **ngay khi chọn**, nhưng được nhận ra **muộn** qua chiêm nghiệm ở Nhật ký, theo **tháng tuổi trong truyện**. Khi mở khóa, chỉ hiện xu hướng và lời bình ngắn, không hiện delta/số. **Ngoại lệ:** khi cuộc đời kết thúc, hiển thị cả năm điểm ẩn của cuộc đời đó trong trang tổng kết, chỉ cho chủ tài khoản đã xác thực.

### 6.3. Tags

`tags` lưu các dấu mốc và trạng thái đã đạt được, ví dụ: - `student` -
`returned_wallet_18` - `married` - `lost_parent` - `owns_business`

Tags dùng để xác định bối cảnh, điều kiện xuất hiện sự kiện và quan hệ
nhân quả. Quy tắc đặt tên và quản lý tags được quy định trong tài liệu
Game Engine và Story Data.

## 7. Cấu trúc cuộc đời và kết cục

### 7.1. Các giai đoạn tuổi

Game dự kiến mô phỏng các giai đoạn: - Tuổi thơ. - Tuổi thiếu niên. -
Tuổi trưởng thành. - Trung niên. - Tuổi già.

Tên giai đoạn, mốc tuổi và cách phân nhóm sự kiện cần được chuẩn hóa
trong dữ liệu kịch bản. Ảnh nhân vật có thể thay đổi theo các giai đoạn
như `child`, `teen`, `adult`, `senior`.

### 7.2. Kết thúc sớm

Cuộc đời có thể kết thúc trước tuổi già do biến cố hoặc điều kiện đặc
biệt của kịch bản.

Khi đã kết thúc: - Không cho phép tiếp tục chọn lựa trong vòng đời đó. -
Lưu lại kết cục và nhật ký. - Hiển thị loại kết thúc, tên kết cục, tuổi
kết thúc và tổng quan các chỉ số hiển thị. - Cho phép xem lại nhật ký. -
Cho phép bắt đầu một vòng đời mới theo quy tắc được xác định.

### 7.3. Kết thúc muộn

Nếu người chơi đi đến giai đoạn cuối đời và đạt một sự kiện kết thúc,
game hiển thị kết cục cuối đời.

Kết cục không nên chỉ dựa trên một chỉ số đơn lẻ. Có thể xét tổng hợp
hành trình, lựa chọn, tags, quan hệ và trạng thái nhân vật theo quy tắc
kịch bản.

## 8. Nhật ký cuộc đời

Nhật ký ghi lại các mốc quan trọng đã trải qua. Mỗi bản ghi nên thể hiện
tối thiểu: - Tuổi tại thời điểm xảy ra. - Tên sự kiện. - Lựa chọn đã
chọn. - Ghi chú nhật ký (`journalNote`). - Thời điểm ghi nhận nếu cần
cho giao diện.

Nhật ký phải: - Được lưu bền vững trên máy chủ. - Không bị mất khi đăng
xuất hoặc đổi thiết bị. - Có thể xem trong thời gian cooldown. - Được
giữ lại sau khi cuộc đời kết thúc. - Không tiết lộ giá trị số của các
chỉ số ẩn.

## 9. Các màn hình/chế độ chính

Sản phẩm có 5 khu vực trải nghiệm:

### 9.1. Đăng nhập/đăng ký

-   Đăng nhập bằng số điện thoại và PIN từ 4--6 chữ số.
-   Số điện thoại mới tạo tài khoản và cuộc đời mới.
-   Số điện thoại đã có tài khoản sẽ mở tiến trình đã lưu sau khi xác
    thực.
-   Có chức năng đăng xuất.
-   PIN phải được hash an toàn ở backend; không lưu PIN rõ.

### 9.2. Màn hình sự kiện và lựa chọn

Hiển thị: - Tuổi và giai đoạn cuộc đời. - Hình nhân vật theo giai
đoạn. - Bốn chỉ số hiển thị. - Tiêu đề và nội dung sự kiện. - Các lựa
chọn đủ điều kiện. - Nội dung hệ quả sau khi lựa chọn, nếu có.

### 9.3. Màn hình chờ lượt

Hiển thị: - Thời gian còn lại. - Câu suy ngẫm hoặc nội dung chuyển
nhịp. - Lối truy cập nhanh đến nhật ký.

### 9.4. Nhật ký quá khứ

Hiển thị danh sách các mốc đã qua, lựa chọn và ghi chú tương ứng. Người
chơi có thể mở nhật ký trong thời gian chờ và sau khi kết thúc cuộc đời.

### 9.5. Màn hình kết thúc

Hiển thị: - Tên và loại kết cục. - Tuổi kết thúc. - Tổng quan các chỉ số
hiển thị. - Nút xem lại nhật ký. - Nút bắt đầu cuộc đời mới.

## 10. Phạm vi phiên bản đầu tiên (MVP)

Phiên bản đầu tiên tập trung chứng minh vòng lặp gameplay hoàn chỉnh,
thay vì tạo ngay một thế giới có hàng nghìn sự kiện.

### 10.1. Phải có trong MVP

-   Đăng ký/đăng nhập bằng số điện thoại và PIN.
-   Lưu và khôi phục tiến trình trên server.
-   Bốn chỉ số hiển thị và ba chỉ số ẩn.
-   Tags và điều kiện sự kiện.
-   Lựa chọn chính và lựa chọn ẩn theo điều kiện.
-   Áp dụng hiệu ứng và ghi nhật ký.
-   Cooldown do server quản lý.
-   Sự kiện kế tiếp và xử lý khi không tìm thấy sự kiện phù hợp.
-   Ít nhất một kết thúc sớm và một kết thúc muộn trong bộ dữ liệu mẫu.
-   Nhật ký, màn hình chờ và màn hình kết thúc.
-   Kiểm thử các luồng nghiệp vụ quan trọng.

### 10.2. Chưa bắt buộc trong MVP

Các nội dung sau có thể để giai đoạn sau, trừ khi chủ dự án quyết định
khác: - Chơi nhiều người hoặc tương tác giữa các tài khoản. - Mạng xã
hội, bảng xếp hạng và thành tích trực tuyến. - Thanh toán, vật phẩm hoặc
cửa hàng trong game. - AI tạo kịch bản trực tiếp khi người chơi đang
chơi. - Ứng dụng native iOS/Android. - Hệ thống quản trị nội dung chuyên
biệt.

Không tự ý triển khai các hạng mục ngoài MVP khi chưa được yêu cầu.

## 11. Nền tảng và yêu cầu phi chức năng

-   **Nền tảng ban đầu:** Web App.
-   **Thiết kế:** mobile-first, tương thích màn hình máy tính.
-   **Khả năng mở rộng:** có thể đóng gói bằng Capacitor trong tương
    lai.
-   **Tính nhất quán:** một lựa chọn chỉ được áp dụng một lần.
-   **Tính bền vững dữ liệu:** tiến trình và nhật ký được lưu trên
    server.
-   **Bảo mật:** xác thực, hash PIN, quản lý phiên và giới hạn truy cập.
-   **Quyền riêng tư:** chỉ trả dữ liệu cần thiết cho giao diện; không
    gửi chỉ số ẩn dạng số.
-   **Khả năng bảo trì:** kịch bản độc lập với logic cốt lõi; module có
    trách nhiệm rõ ràng.
-   **Khả năng kiểm thử:** các quy tắc quan trọng có thể kiểm thử tự
    động.

## 12. Tiêu chí hoàn thành ở cấp sản phẩm

MVP được xem là đạt yêu cầu khi:

1.  Người chơi có thể tạo tài khoản, đăng nhập và đăng xuất.
2.  Người chơi có thể bắt đầu một cuộc đời mới.
3.  Người chơi xem được sự kiện và các lựa chọn hợp lệ.
4.  Lựa chọn được xử lý ở server và chỉ áp dụng một lần.
5.  Chỉ số, tags và nhật ký được cập nhật đúng.
6.  Lựa chọn trước có thể ảnh hưởng sự kiện hoặc lựa chọn về sau.
7.  Cooldown vẫn chính xác sau khi đóng trình duyệt hoặc đăng nhập lại.
8.  Người chơi xem được nhật ký trong thời gian chờ.
9.  Các kết cục sớm và muộn hoạt động đúng.
10. Chỉ số ẩn không bị lộ qua API hoặc giao diện.
11. Các luồng chính có kiểm thử và bản build chạy thành công.

## 13. Các quyết định còn cần chốt

Những nội dung dưới đây cần được xác định trong các tài liệu chuyên sâu,
không được Copilot tự suy đoán:

-   Tuổi bắt đầu và tuổi tối đa của một vòng đời.
-   Mốc tuổi và quy tắc chuyển giai đoạn.
-   Quy tắc chọn sự kiện khi có nhiều sự kiện cùng thỏa mãn.
-   Cách xử lý khi không tìm được sự kiện tiếp theo.
-   Công thức hoặc quy tắc giới hạn chỉ số.
-   Quy tắc ưu tiên giữa điều kiện kết thúc và chuyển sự kiện.
-   Chính sách bắt đầu lại và lưu trữ các vòng đời cũ.
-   Múi giờ hiển thị và chuẩn lưu thời gian.
-   Chính sách khôi phục tài khoản khi quên PIN.
-   Quy tắc nội dung và giới hạn độ dài nhật ký.

Các quyết định này sẽ được xử lý trong `03_GAME_ENGINE_SPEC.md`,
`04_DATABASE_API_SPEC.md`, `05_UI_UX_SPEC.md` và
`06_STORY_DATA_SPEC.md`.

------------------------------------------------------------------------

## 14. Chỉ dẫn cho GitHub Copilot

Khi đọc tài liệu này:

1.  Xem đây là mô tả sản phẩm cấp cao và phạm vi MVP.
2.  Không coi các nội dung chưa chốt ở mục 13 là quy tắc đã được quyết
    định.
3.  Không tự ý thay đổi các nguyên tắc cốt lõi: server quản lý trạng
    thái và cooldown; chỉ số ẩn không lộ cho client; dữ liệu kịch bản
    tách khỏi logic game.
4.  Trước khi triển khai, đọc các tài liệu kỹ thuật liên quan trong
    `docs/`.
5.  Nếu tài liệu khác mâu thuẫn với tài liệu này, báo rõ mâu thuẫn và đề
    xuất cách thống nhất; không tự âm thầm chọn một phương án.

**Kết thúc tài liệu tổng quan dự án.**
