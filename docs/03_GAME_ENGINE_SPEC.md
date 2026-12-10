# 03 — GAME ENGINE SPEC

**Dự án:** Life Choice Game — Game Mô Phỏng Cuộc Đời & Ngã Rẽ  
**Phiên bản tài liệu:** 2.0 — đồng bộ luật chơi 2026-12-10 — đặc tả triển khai MVP  
**Trạng thái:** Đề xuất kỹ thuật có thể triển khai; các quyết định cần duyệt được đánh dấu **[CẦN CHỐT]**  
**Phạm vi:** Luật nghiệp vụ Game Engine trên máy chủ. Không đặc tả giao diện, ORM, database vật lý hoặc cấu trúc API đầy đủ.

## 1. Mục tiêu và nguyên tắc bất biến

Game Engine vận hành một cuộc đời từ khởi tạo đến kết thúc. Mỗi lượt hợp lệ phải **xác minh trạng thái → kiểm tra thời gian → xác minh sự kiện/lựa chọn → áp dụng hệ quả → xác định kết cục hoặc sự kiện tiếp theo → lưu nguyên tử → trả dữ liệu an toàn**.

1. **Server authoritative:** Máy chủ sở hữu và quyết định mọi chỉ số, tags, nhánh truyện, thời gian và kết cục. Client chỉ gửi `eventId`, `choiceId`, thông tin xác thực và tùy chọn khóa chống gửi trùng.
2. **Không rò rỉ:** Không gửi giá trị số thô `karma`, `burden`, `morality`, `wisdom`, `willpower` cho client trong khi cuộc đời đang sống (ngoại lệ: tổng kết ending được xác thực).
3. **Lựa chọn một lần:** Một sự kiện đã chọn trong một lượt không được áp dụng hiệu ứng lần thứ hai do nhấn nhanh, retry hay hai thiết bị cùng gửi.
4. **Ghi dữ liệu nguyên tử:** Chỉ số, tags, tuổi, event, nhật ký, cooldown và trạng thái ending cùng thay đổi trong một transaction.
5. **Dữ liệu kịch bản tách rời:** Quy tắc vận hành không hard-code tình tiết; các sự kiện và kết cục được khai báo trong dữ liệu.
6. **Deterministic với cùng đầu vào:** Cùng save, event, choice và phiên bản dữ liệu truyện tạo cùng kết quả. Không bốc thăm tùy ý giữa transaction hoặc khi client tải lại state.
7. **Không rơi vào trạng thái mắc kẹt:** Dữ liệu kịch bản và bộ kiểm tra trước triển khai phải phát hiện các nhánh không có kết nối hoặc không có kết cục khả thi.

## 2. Khái niệm và thuật ngữ

| Thuật ngữ | Định nghĩa |
|---|---|
| **Save / cuộc đời** | Một lượt sống của một tài khoản, chứa trạng thái và nhật ký tại một thời điểm |
| **Event / sự kiện** | Tình huống có `id`, `age`, điều kiện, nội dung, các lựa chọn hoặc thông tin ending |
| **Choice / lựa chọn** | Hành động người chơi quyết định; có điều kiện xuất hiện, hiệu ứng, hệ quả và chuyển tiếp |
| **Turn / lượt** | Một lần người chơi giải quyết một sự kiện đang chờ quyết định |
| **Pending event** | Sự kiện đã được máy chủ chọn và ghi vào save; không được đổi chỉ vì client refresh |
| **Cooldown** | Khoảng thời gian server yêu cầu sau một lựa chọn trước lượt kế tiếp |
| **Tags** | Dấu mốc/cờ bối cảnh, được lưu thành tập chuỗi duy nhất |
| **Ending** | Trạng thái kết thúc không thể đưa ra lựa chọn tiếp theo |
| **Hidden choice** | Lựa chọn chỉ hiển thị khi điều kiện phía server thỏa mãn, không tiết lộ nguyên nhân khi chưa mở |

## 3. Trạng thái và dữ liệu logic

### 3.1. Trạng thái cuộc đời (server-side)

```ts
type GameSave = {
  id: string; userId: string;
  storyAgeMonths: number;                 // tuổi truyện, integer >= 0
  currentEventId: string | null;
  health: number; money: number; mind: number; social: number;
  morality: number; wisdom: number; willpower: number;
  karma: number; burden: number;
  personalOriginProfileId: string; familyProfileId: string;
  originConfigVersion: string;
  originSnapshot: Record<string, unknown>; familyContext: Record<string, unknown>;
  tags: string[]; nextAvailableAt: string | null;
  isEnded: boolean; endingId: string | null; endingTitle: string | null;
  version: number; storyVersion: string; updatedAt: string;
};
```

- `health`, `mind`, `social`, `morality`, `wisdom`, `willpower`: integer **0–100**, clamp khi áp dụng delta. `money`: điểm tài chính integer có dấu (kiểm tra overflow int32). `karma`, `burden`: integer **0–1000**, clamp độc lập; không có `composure` hoặc điểm `karma-burden`.
- `age = floor(storyAgeMonths/12)` chỉ là giá trị hiển thị. Sự kiện đích phải có `ageMonths` không nhỏ hơn tuổi truyện hiện tại; cooldown **không** tự tăng tháng tuổi.
- Tạo save: server chọn **1 trong 3 personal origin × 1 trong 3 family profile** một lần; snapshot giữ nguyên qua refresh/retry. Không tự chấm phẩm chất/nhân quả vì gia đình giàu, nghèo hoặc xung đột.
- **Chưa chốt cấu hình:** tuổi bắt đầu (6 tuổi chỉ là đề xuất cũ), bốn chỉ số đời sống nền, giá trị cụ thể của sáu preset và trọng số chọn. Mọi bản chạy cần một cấu hình mẫu được dán nhãn test và phê duyệt trước production.

### 3.2. Mô hình sự kiện và lựa chọn

Mô hình **Story Schema 2.0** ở tài liệu 06 là nguồn thẩm quyền. Event dùng `ageMonths` (số nguyên), không giữ hai trường `age` và `ageMonths` như hai nguồn thời gian cạnh tranh.

- Điều kiện (AND): `minHealth`, `maxHealth`, `requiredTags`, `excludedTags`, `minKarma`, `minBurden`, `minMorality`, `minWisdom`, `minWillpower`, `requiredFamilyTags`, `excludedFamilyTags` (nullable theo schema). Có thể phối hợp nhiều điều kiện, không thêm RNG hoặc biểu thức thực thi.
- Choice dùng `effects.visible` (health, money, mind, social), `effects.hidden` (karma, burden), `effects.traits` (morality, wisdom, willpower), `addTags`, `removeTags`, `reflection` (nullable), `cooldownHours`, `nextEventId` tường minh.
- Mọi effect delta là integer. `nextEventId` cố định cho mỗi choice; sự khác biệt theo nhân/duyên có thể tạo qua những choice có điều kiện và tuyến rẽ được khai báo. Không thể chọn event khác sau khi nhánh nhập lại chỉ bằng tags nếu thiếu cơ chế chuyển tiếp mới.
- Frontend không nhận điều kiện, delta, ID preset, hidden tags, mốc unlock nội bộ hay nhánh tương lai.

### 3.3. Nhật ký bất biến

```ts
type JournalEntry = {
  id: string;               // ID duy nhất cho từng bản ghi
  turnNumber: number;       // Tăng đơn điệu trong cùng cuộc đời
  eventId: string;          // Internal; có thể bỏ khỏi public DTO
  choiceId: string;         // Internal; có thể bỏ khỏi public DTO
  age: number;              // Tuổi diễn ra sự kiện
  eventTitle: string;
  choiceLabel: string;
  journalNote: string;
  consequenceText: string;  // Lưu để có thể xem lại dư âm sau reload
  createdAt: string;        // Thời điểm máy chủ UTC
};
```

Không ghi giá trị hidden stats hoặc chi tiết điều kiện ẩn vào journal public. Không chỉnh sửa các mục nhật ký cũ khi chỉ số hiện tại thay đổi. **[CẦN CHỐT]** Việc giữ lịch sử nhiều cuộc đời: đề xuất mỗi lần restart tạo `saveId` mới, lưu các save đã kết thúc để xem lại (không ghi đè nhật ký cũ).

## 4. Máy trạng thái (finite state machine)

```text
NEW (tài khoản mới)
  └─ create save + select first event ─► READY

READY (chưa kết thúc, đủ giờ, có pending event)
  ├─ GET state ─► READY (không thay đổi)
  ├─ choose hợp lệ ─► TRANSACTION
  └─ choose lỗi ─► READY (không thay đổi)

TRANSACTION
  ├─ kích hoạt ending ─► ENDED
  └─ còn chơi ─► WAITING nếu cooldown > 0; READY nếu cooldown = 0

WAITING (chưa kết thúc, chưa đủ giờ)
  ├─ GET state ─► WAITING (thời gian còn lại cập nhật)
  ├─ choose ─► từ chối, không thay đổi
  └─ serverNow >= nextAvailableAt ─► READY

ENDED
  ├─ GET state / journal ─► ENDED
  ├─ choose ─► từ chối
  └─ restart ─► NEW SAVE / READY
```

`WAITING` và `READY` là trạng thái *suy ra* từ `isEnded`, `currentEventId`, `nextAvailableAt` và `serverNow`; không bắt buộc lưu thêm enum vào DB. Không dùng `setTimeout` hoặc background timer để chuyển trạng thái. Khi GET hoặc POST, trạng thái được tính theo đồng hồ máy chủ.

## 5. Thuật toán xác định trạng thái khi tải (`GET state`)

1. Xác thực người chơi và chỉ lấy save thuộc user đó.
2. Đọc thời gian server một lần (`serverNow`); lấy trạng thái đã lưu.
3. Nếu `isEnded=true`, trả ending DTO + journal; không có event để chọn.
4. Nếu `serverNow < nextAvailableAt`, trả trạng thái `waiting`, `remainingMs = max(0, nextAvailableAt - serverNow)`, không đưa nội dung/lựa chọn của event tương lai ra client.
5. Nếu đã đủ giờ, trả `ready` và nội dung **pending event đã được khóa trong save**; áp dụng lọc lựa chọn phía server dựa trên chính save hiện tại.
6. Nếu save đang chơi mà `currentEventId` là null/không tồn tại, báo lỗi nhất quán (`INVALID_SAVE_STATE`); **không âm thầm tạo một sự kiện mới trong GET**.
7. Luôn trả `serverTime`, `nextAvailableAt`, chỉ số hiển thị và journal; không trả các chỉ số ẩn, điều kiện ẩn, hoặc danh sách sự kiện chưa mở.

**Quy tắc:** Không tính lại hoặc random pending event mỗi lần tải trang. Đồng hồ client có thể dùng sai lệch `(serverTime - clientNow)` để hiển thị mềm, nhưng API choose luôn tự kiểm tra serverNow.

## 6. Xác định điều kiện

### 6.1. Quy tắc đánh giá

`matchesConditions(save, conditions)` phải là hàm thuần, không sửa state và không đọc đồng hồ hệ thống. Tất cả điều kiện có nghĩa **AND**:

- `minHealth`: `save.health >= minHealth` (nếu có).
- `maxHealth`: `save.health <= maxHealth` (nếu có).
- `requiredTags`: tất cả tag phải tồn tại.
- `excludedTags`: không tag nào được tồn tại.
- `minKarma`: `save.karma >= minKarma` (nếu có).
- `minBurden`, `minMorality`, `minWisdom`, `minWillpower`: xét >= ngưỡng nguyên; các family tags xét qua `familyContext`.

`null` hoặc trường không có nghĩa là không hạn chế; **không dùng truthy-check** (vì `0` là ngưỡng hợp lệ). Nếu một điều kiện mới xuất hiện nhưng engine chưa hỗ trợ, validator phải báo lỗi khi nạp kịch bản, không bỏ qua.

### 6.2. Điều kiện lựa chọn ẩn

- `hiddenCondition = null`: lựa chọn phổ thông, xuất hiện khi sự kiện hợp lệ.
- Có `hiddenCondition`: chỉ trả lựa chọn nếu điều kiện thỏa mãn trên save hiện tại.
- Không trả cả `label`, `id`, số lượng hoặc gợi ý về lựa chọn khóa cho client nếu không được mở.
- Nếu client tự đoán `choiceId` chưa mở, từ chối bằng lỗi `CHOICE_NOT_AVAILABLE` và **không tiết lộ** ngưỡng/giá trị ẩn.
- `minWisdom` và `minWillpower` có thể phối hợp để mở một lựa chọn bình tĩnh/sáng suốt; `minKarma` có thể mở một cách hóa giải biến cố — hiệu ứng cụ thể phải mô tả rõ trong dữ liệu.

## 7. Luồng xử lý lựa chọn (`POST choose`)

### 7.1. Điều kiện tiền đề

- Token hợp lệ; save thuộc user.
- `eventId`, `choiceId` là chuỗi định danh hợp lệ.
- Save chưa kết thúc.
- Server đã đến giờ `serverNow >= nextAvailableAt`.
- `eventId === currentEventId`.
- Sự kiện tồn tại và thỏa mãn điều kiện theo save trước lựa chọn.
- Lựa chọn thuộc sự kiện hiện tại và mở khóa theo save trước lựa chọn.
- Sự kiện thông thường phải có lựa chọn hợp lệ; ending event không cho phép chọn nếu được xử lý tự động.

### 7.2. Thứ tự cập nhật nguyên tử

1. Bắt đầu transaction và khóa save theo user/save (hoặc kiểm tra `version` bằng optimistic concurrency).
2. Chốt một `serverNow` trong transaction; kiểm tra lại **toàn bộ điều kiện tiền đề**, tránh gửi đồng thời.
3. Lấy snapshot trước lượt (`before`) và xác định choice từ bản story version tương ứng.
4. Áp dụng `effects.visible`: clamp health/mind/social; cộng/trừ money.
5. Áp dụng `effects.hidden` trên server, theo chính sách giới hạn đã chốt.
6. Xử lý tags theo thứ tự **removeTags rồi addTags**; kết quả không trùng. Validator cần cảnh báo tag nằm đồng thời trong hai danh sách.
7. Thêm đúng **một** journal entry cho lượt, lưu `consequenceText` và `journalNote`.
8. Đánh giá ending theo ưu tiên ở mục 9.
9. Nếu chưa kết thúc, xác định và khóa `nextEventId` hợp lệ bằng thuật toán mục 8; cập nhật `age` bằng tuổi sự kiện tiếp theo.
10. Tính `nextAvailableAt = serverNow + cooldownHours * 3_600_000`; không tin bất kỳ thời gian nào từ client.
11. Tăng `version`, cập nhật `updatedAt`, commit transaction.
12. Trả public state DTO và riêng `lastConsequence` hoặc nội dung dư âm được lưu, đảm bảo vẫn xem được sau refresh.

Nếu một trong các bước thất bại, rollback **toàn bộ**. Không có tình huống chỉ số đổi nhưng journal/next event chưa đổi.

### 7.3. Chống gửi trùng và đồng thời

- Đảm bảo xử lý `choose` tuần tự cho cùng save bằng row lock hoặc kiểm soát `version`.
- Hai yêu cầu đồng thời cho cùng `eventId` không được áp dụng hai lần. Yêu cầu thua cuộc nhận `EVENT_MISMATCH`/`CONFLICT` hoặc kết quả cũ nếu dùng idempotency key.
- **Khuyến nghị MVP:** hỗ trợ `Idempotency-Key` ở request header; key gắn `userId + saveId + eventId + choiceId`, lưu đáp ứng trong giới hạn thời gian; retry cùng key nhận cùng kết quả; cùng key nhưng payload khác bị từ chối.
- Không dựa vào việc disable nút trên frontend để chống gian lận.

## 8. Chuyển tiếp giữa các sự kiện

### 8.1. Quy tắc khuyến nghị cho MVP: chuyển tiếp tường minh

Vì JSON hiện có `choice.nextEventId`, **MVP ưu tiên đồ thị sự kiện tường minh**, không tự quét toàn bộ sự kiện để lấy ngẫu nhiên. Quy tắc:

1. Nếu choice có `nextEventId`, tìm đúng ID trong phiên bản story gắn với save.
2. Kiểm tra sự kiện đích còn phù hợp với save **sau khi áp dụng** effects và tags.
3. Nếu đích hợp lệ, lưu làm `currentEventId`.
4. Nếu không tồn tại/không hợp lệ, **rollback và trả lỗi cấu hình kịch bản (`STORY_TRANSITION_INVALID`)**, không tự chọn một sự kiện tùy ý.
5. Sự kiện đích có `age >= age` của sự kiện vừa chơi; phải tiến triển có ý nghĩa, tránh loop vô hạn. Cùng tuổi chỉ được dùng khi kịch bản chủ ý cho nhiều sự kiện và không tạo chu trình.

**Điểm cần đặc biệt lưu ý:** Trong ví dụ `evt_18_wallet`, cả hai lựa chọn dẫn đến `evt_20_parttime`, nên sự kiện tuổi 20 phải được viết để hoạt động ở cả trạng thái có `returned_wallet_18` lẫn `kept_wallet_18`, hoặc bổ sung các nhánh đích riêng. Nếu không, validator cần báo lỗi.

### 8.2. Nhánh điều kiện trong tương lai — [CẦN CHỐT TRƯỚC KHI MỞ RỘNG]

Để hỗ trợ nhiều sự kiện phụ thuộc chỉ số/tags hơn, có thể mở rộng từng choice thành `nextEventRules` — danh sách cặp `(conditions, eventId, priority)` và một `fallbackEventId`. Đây là **đề xuất mở rộng**, chưa phải trường bắt buộc của schema MVP. Không triển khai cả hai cơ chế nếu chưa có quy định ưu tiên rõ ràng.

### 8.3. Không có đường đi hợp lệ

Không được âm thầm đưa người chơi về sự kiện đầu hoặc kết thúc với kết cục tự tạo. Bộ kiểm tra story phải phát hiện đích thiếu, dead-end, loop không thoát và ending không thể tiếp cận trong phạm vi phân tích khả thi. Nếu vẫn gặp runtime, ghi log kỹ thuật không chứa PIN hoặc secrets, rollback và trả lỗi hệ thống có thể xử lý.

## 9. Luật kết thúc cuộc đời

### 9.1. Thứ tự ưu tiên (đề xuất cho MVP)

Sau khi áp dụng choice:

1. Nếu `health <= 0` → kết thúc sớm, mã hệ thống `ending_health_zero`; tuổi kết thúc là tuổi **sự kiện vừa xử lý**. Không chuyển sang event tiếp theo.
2. Nếu `nextEventId` chỉ đến một **ending event** → xác thực ending và kết thúc ngay trong cùng transaction. Không yêu cầu người chơi chờ hoặc chọn thêm, trừ khi tài liệu kịch bản quy định kết thúc là một sự kiện tương tác riêng (chưa hỗ trợ trong MVP).
3. Nếu không thuộc trường hợp trên → tiếp tục đến sự kiện bình thường, chờ cooldown.

**Giải thích `isEnding`:** Là cờ của **event kết thúc**, không phải cờ của choice. Khi người chơi chuyển tới event ending, engine ghi nhận ending và không đặt `currentEventId` thành sự kiện có choices để chơi tiếp. Điều này tránh tình trạng truy cập một ending event mà không có hành động kết thúc rõ ràng.

### 9.2. Early/Late ending

- `early`: kết thúc trước chặng cuối đời, do sức khỏe hoặc biến cố đặc biệt.
- `late`: kết thúc sau hành trình đến tuổi già, do sự kiện kịch bản.
- Ending cần có ID, tiêu đề, loại ending và thông điệp kết luận; không dùng nhãn mơ hồ hoặc gán loại từ client.
- **[CẦN CHỐT]** Ngưỡng tuổi phân loại early/late: đề xuất lấy theo loại ending khai báo trong story, không suy ra máy móc từ tuổi để tránh phân loại sai.

### 9.3. Bảo toàn hậu quả và journal

Lựa chọn dẫn đến ending vẫn phải ghi journal đầy đủ; màn hình ending có thể hiển thị dư âm của lựa chọn cuối cùng. `isEnded=true`, `endingId`, `endingTitle` được lưu cùng transaction. Các lệnh choose sau ending đều thất bại.

### 9.4. Khởi động cuộc đời mới

- `restart` chỉ hợp lệ khi save hiện tại đã `isEnded=true`.
- Tạo save mới với ID mới, trạng thái khởi tạo và sự kiện đầu.
- Đảm bảo một user chỉ có **một save active** tại một thời điểm bằng ràng buộc DB/transaction.
- **[CẦN CHỐT]** Save cũ nên giữ lại theo lịch sử; nếu có nhiều save, `GET /state` phải trả active save rõ ràng.

## 10. Cooldown và thời gian server

- `cooldownHours` là số hữu hạn không âm, validator từ chối số âm, NaN hoặc vượt giới hạn cấu hình. Khuyến nghị cho phép số thập phân (ví dụ `0.5` giờ) cho môi trường test.
- Lưu thời điểm dưới dạng UTC; hiển thị theo múi giờ thiết bị/chính sách UI.
- `nextAvailableAt` phải được tính tại thời điểm commit dựa trên `serverNow` lấy trong transaction, không dựa trên timestamp từ trình duyệt.
- Sau mỗi lựa chọn hợp lệ, dù `cooldownHours = 0`, client phải tải state mới và hiển thị đúng `currentEventId`.
- `remainingMs = max(0, nextAvailableAt - serverTime)`; đồng hồ client chỉ mang tính hiển thị, server kiểm tra lại ở lệnh choose.
- `GET state` trong lúc waiting **không làm mới** cooldown và không lựa chọn lại sự kiện.
- Nếu ending xảy ra, cooldown không còn áp dụng; có thể lưu `nextAvailableAt = null` nếu schema hỗ trợ hoặc bỏ qua trường khi `isEnded=true`.

## 11. Logic chỉ số ẩn và nhân quả

1. **Nhân – Duyên – Quả:** Hồ sơ Nhân cá nhân và Duyên gia đình độc lập. Duyên ảnh hưởng điều kiện cơ hội và hoàn cảnh truyện; không có công thức tự động biến hoàn cảnh gia đình thành điểm đạo đức, phước hoặc nghiệp.
2. **Hai trục nhân quả:** `karma`, `burden` độc lập, integer 0–1000; chỉ đổi theo delta đã khai báo. `burden` không tự gây tai nạn hay xác suất bất lợi. Quả phát sinh qua lựa chọn/nhánh có điều kiện rõ trong story graph.
3. **Ba phẩm chất:** `morality`, `wisdom`, `willpower` độc lập, integer 0–100. Thiếu trí tuệ không tự động trừ đạo đức; thiếu nghị lực không tự động trừ phước. Không có `composure` riêng. Bình tĩnh có thể đòi `mind`, `wisdom`, `willpower` theo ngữ cảnh.
4. **Chiêm nghiệm muộn:** Khi `choose`, cập nhật chỉ số, journal và reflection snapshot **trong cùng transaction**. `unlockAtStoryMonth = event.ageMonths + reflection.unlockAfterStoryMonths`. Mở journal sau khi tuổi truyện đạt ngưỡng chỉ **đọc** xu hướng và lời bình; không áp dụng lại hiệu ứng. Chưa đủ tuổi: server không trả nội dung.
5. **Tiết lộ theo vòng đời:** Ready/waiting không trả số ẩn; chỉ ở ended và chỉ cho chủ save đã xác thực mới trả năm điểm ẩn cuối đời, kèm các dấu mốc nổi bật. Trạng thái reflection `locked/available/viewed` không để lộ giá trị delta.
6. **Tiêu hao có điều kiện:** Choice tiêu `karma` X như một chi phí chính xác cần có `minKarma >= X`; nếu không, validator từ chối hoặc biểu đạt như thay đổi giảm thông thường với clamp, không được hứa chi phí chính xác rồi chỉ trừ phần còn lại.

## 12. API public DTO (mô hình khái niệm)

Ví dụ khi **ready**:

```json
{
  "status": "ready",
  "serverTime": "2026-12-05T15:00:00.000Z",
  "nextAvailableAt": "2026-12-05T14:00:00.000Z",
  "remainingMs": 0,
  "save": {
    "id": "save_001",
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
  "journal": []
}
```

Ví dụ khi **waiting**: `status="waiting"`, `remainingMs > 0`, `event=null`; vẫn có `save`, `journal`, `serverTime`, `nextAvailableAt`.

Ví dụ khi **ended**: `status="ended"`, `event=null`, `remainingMs=0`, `ending={"id","title","type","age","summary"}`; chỉ số ẩn không xuất hiện.

**Chú ý:** Đây là bản minh họa DTO. Chốt tên trường cuối trong `04_DATABASE_API_SPEC.md`. Không bao giờ gửi raw DB save hoặc raw story JSON bằng cách `res.json(save)` / `res.json(event)`.

## 13. Mã lỗi nghiệp vụ và hành vi dự kiến

| Mã lỗi | Khi nào | Hành vi |
|---|---|---|
| `UNAUTHORIZED` | Chưa xác thực/phiên không hợp lệ | 401; không thay đổi save |
| `SAVE_NOT_FOUND` | Không có save active hợp lệ | 404 hoặc trạng thái nghiệp vụ thống nhất |
| `GAME_ALREADY_ENDED` | Chọn sau khi đã kết thúc | 409; không thay đổi save |
| `COOLDOWN_ACTIVE` | Chưa đến giờ | 409 hoặc 429; trả `serverTime`, `remainingMs` |
| `EVENT_MISMATCH` | `eventId` khác pending event | 409; yêu cầu reload state |
| `CHOICE_NOT_AVAILABLE` | Choice sai ID hoặc không đủ điều kiện | 400/403 thống nhất; không tiết lộ điều kiện ẩn |
| `CONCURRENT_MODIFICATION` | Xung đột ghi đồng thời | 409, reload hoặc trả kết quả theo idempotency |
| `STORY_TRANSITION_INVALID` | Đích sự kiện sai/không phù hợp | Lỗi server, rollback; log nội bộ |
| `INVALID_SAVE_STATE` | Save đang chơi thiếu event | Lỗi server; không đoán hoặc tự sửa im lặng |
| `RESTART_NOT_ALLOWED` | Restart khi cuộc đời chưa kết thúc | 409; không thay đổi dữ liệu |

Thông báo lỗi cho người chơi phải ngắn gọn, dễ hiểu, không gửi stack trace, chỉ số ẩn hoặc nội dung nhánh chưa mở.

## 14. Bộ kiểm tra dữ liệu kịch bản trước khi chạy

Bắt buộc có một validator độc lập với frontend, được chạy trước khi dùng story data mới:

- Tất cả `event.id` và `choice.id` là duy nhất trong phạm vi tương ứng; không có ID trùng.
- Trường bắt buộc tồn tại, đúng kiểu; không chấp nhận field lạ trong `conditions`.
- Chỉ số hiệu ứng là số hữu hạn; `cooldownHours` không âm.
- `minHealth <= maxHealth`; ngưỡng chỉ số hợp lệ.
- `requiredTags` và `excludedTags` không xung đột.
- `effects.addTags`/`removeTags` là mảng chuỗi hợp lệ; không trùng lặp bất thường.
- Sự kiện ending phải có `isEnding=true`, `endingType`, `endingTitle` hợp lệ và không chứa lựa chọn cần chơi tiếp trong MVP.
- Mọi `nextEventId` phải trỏ tới ID tồn tại và không tạo chuyển tiếp ngược tuổi trái thiết kế.
- Không có vòng lặp không kết thúc hoặc nhánh terminal không phải ending.
- Có sự kiện đầu và có ít nhất một ending sớm, một ending muộn trong bộ dữ liệu kiểm thử.
- Phân tích tính khả thi điều kiện của các nhánh; những trường hợp không chứng minh được bằng static validator phải có integration test riêng.
- Tương thích phiên bản kịch bản với save đã có: không xóa/đổi ID đang được active save tham chiếu mà không có migration.

## 15. Kiểm thử bắt buộc cho Game Engine

### 15.1. Unit tests

1. Clamp health/mind/social ở 0 và 100; tiền âm vẫn hợp lệ.
2. Điều kiện `minHealth=0` được xét đúng (không bỏ qua do falsy).
3. Điều kiện required/excluded tags; `null` được coi là không giới hạn.
4. Hidden choice hiện/ẩn đúng theo morality/wisdom/willpower, karma/burden và family tags; không lộ điều kiện.
5. Áp dụng removeTags trước addTags và loại bỏ trùng.
6. Chỉ số ẩn tác động đúng vào nhánh; public DTO không có raw hidden stats.
7. `health` giảm đến 0 tạo ending sớm và nhật ký cuối vẫn ghi.
8. Điều kiện chuyển tiếp được xét trên **save sau effects**.
9. Cooldown tính đúng ở ranh giới `serverNow == nextAvailableAt`.
10. Ending event tự kết thúc, không xuất hiện dưới dạng lượt lựa chọn rỗng.

### 15.2. Integration tests

11. Đăng ký → chơi sự kiện đầu → đợi lượt → chơi sự kiện tiếp theo.
12. Đóng trình duyệt/đăng nhập lại giữ nguyên pending event, journal và cooldown.
13. Hai POST choose đồng thời không nhân đôi hiệu ứng hoặc journal.
14. Retry với cùng idempotency key không áp dụng hiệu ứng lần hai.
15. POST chọn lựa ẩn bằng cách đoán ID bị từ chối.
16. POST khi cooldown còn hiệu lực trả lỗi và `remainingMs` tính từ server.
17. Chuyển tiếp tới event đích không hợp lệ rollback toàn bộ.
18. Restart trước ending bị từ chối; sau ending tạo save mới, không phá hủy lịch sử theo chính sách đã chốt.
19. Không có raw chỉ số ẩn khi ready/waiting và mọi response lỗi; ngoại lệ ending cho chủ save đã xác thực.
20. Kiểm thử kết thúc muộn theo một đường đi thực sự đến tuổi già.

### 15.3. Bộ dữ liệu mẫu để chứng minh nhân quả

Thiết kế tối thiểu:

- Sự kiện tuổi 18: trả lại ví hoặc giữ ví.
- Sự kiện tuổi 20: diễn biến và/hoặc lựa chọn phụ thuộc tag `returned_wallet_18`/`kept_wallet_18`.
- Một lựa chọn đặc biệt chỉ mở khi wisdom/willpower/karma đạt ngưỡng.
- Một biến cố dẫn đến ending sớm (ví dụ health về 0).
- Một chuỗi dẫn đến ending cuối đời.

**Tránh:** dữ liệu mẫu chỉ nối thẳng các tuổi mà không có bất kỳ hậu quả dài hạn nào — như vậy chưa chứng minh được đặc trưng cốt lõi của game.

## 16. Các quyết định cần chủ dự án xác nhận

| Mã | Vấn đề | Phương án đề xuất cho MVP | Ảnh hưởng nếu đổi |
|---|---|---|---|
| D01 | Tuổi bắt đầu | 6 tuổi | Cấu hình khởi tạo, story |
| D02 | Chỉ số khởi tạo | 80/0/70/60 và hidden 0/0/50 | Cân bằng game, test |
| D03 | Cách chuyển sự kiện | `nextEventId` tường minh, lỗi nếu không hợp lệ | Story schema, engine |
| D04 | Ending event | Tự kết thúc khi chuyển đến; không có lượt lựa chọn riêng | Engine, UI |
| D05 | Nguyên tắc phân loại early/late | Theo `endingType` trong story | Story data |
| D06 | Lưu lịch sử vòng đời | Giữ save đã kết thúc; restart tạo save mới | Database |
| D07 | Giới hạn chỉ số ẩn | Chưa clamp, chỉ chấp nhận số hữu hạn; sẽ chốt khi cân bằng game | Engine |
| D08 | Cơ chế burden tăng rủi ro | Dùng nhánh điều kiện có khai báo, không dùng RNG trong MVP | Story engine |
| D09 | Chế độ test cooldown | Có cấu hình test riêng, không bypass production | Test, an toàn |
| D10 | Đơn vị money | Điểm tài chính trong game, không mặc định là VND | UI, story, API |

**Yêu cầu Copilot:** Không xem các phương án **[CẦN CHỐT]** là quyết định cuối cùng của chủ dự án. Có thể tạo interface/config hoặc test dựa trên giả định ghi rõ, nhưng phải xin quyết định trước khi xây dựng dữ liệu kịch bản chính thức và chốt schema.

## 17. Phân chia trách nhiệm khi triển khai

- **Story Validator:** Xác thực cú pháp, ID, tham chiếu, loại trường và khả năng chuyển tiếp.
- **Condition Evaluator:** Hàm thuần đánh giá điều kiện event/choice.
- **Effect Resolver:** Hàm thuần áp dụng effects, tags và clamp.
- **Transition Resolver:** Xác định đích hợp lệ và ending.
- **Game Service:** Điều phối transaction, kiểm soát cooldown, đồng thời, cập nhật journal/save.
- **Public DTO Mapper:** Chỉ lựa chọn các trường an toàn để trả client.
- **Repository/Data Layer:** Đọc/ghi save, journal và transaction.

Tên file/class cụ thể được chốt trong `02_SYSTEM_ARCHITECTURE.md` để không ép kiến trúc sớm ở tài liệu nghiệp vụ.

## 18. Tiêu chí nghiệm thu tài liệu và triển khai

Tài liệu được xem là đủ để bắt đầu lập trình Game Engine khi các quyết định D01–D10 đã được chốt hoặc được ghi rõ như giả định có thể cấu hình; và `06_STORY_DATA_SPEC.md` thống nhất schema. Mã Game Engine đạt yêu cầu khi:

- Tuân thủ luồng transaction và máy trạng thái trong tài liệu.
- Không tạo bất kỳ API response nào làm lộ chỉ số ẩn hoặc điều kiện khóa.
- Chịu được retry, request đồng thời và refresh mà không sinh lỗi nhân đôi.
- Có validator và các test quan trọng từ mục 15.
- Có báo cáo test/build thực tế; không ghi “đã test” nếu chưa chạy.

---

**Liên kết tài liệu:** `01_PROJECT_OVERVIEW.md` (mục tiêu sản phẩm) → **`03_GAME_ENGINE_SPEC.md` (luật vận hành)** → `06_STORY_DATA_SPEC.md` (schema) → `02_SYSTEM_ARCHITECTURE.md` (thiết kế module) → `04_DATABASE_API_SPEC.md` (cách lưu và giao tiếp).
