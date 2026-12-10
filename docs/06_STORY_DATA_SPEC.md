# 06 — STORY DATA SPEC

**Dự án:** Life Choice Game — Game Mô Phỏng Cuộc Đời & Ngã Rẽ  
**Phiên bản tài liệu:** 2.0 — Story Schema 2.0 (2026-12-10) — đặc tả dữ liệu kịch bản MVP  
**Trạng thái:** Bản nền tảng để triển khai; các lựa chọn chưa phê duyệt được đánh dấu **[CẦN CHỐT]**  
**Liên quan:** `01_PROJECT_OVERVIEW.md`, `03_GAME_ENGINE_SPEC.md`, `04_DATABASE_API_SPEC.md`, `07_TESTING_ACCEPTANCE.md`.

> **Mục đích:** Chuẩn hóa cách viết, tổ chức, liên kết, kiểm tra và phát hành dữ liệu sự kiện cuộc đời. Copilot có thể triển khai loader, validator, dữ liệu mẫu và bộ kiểm thử từ tài liệu này mà **không tự sáng tạo thêm luật chơi**.

---

## Trạng thái chuẩn hóa dữ liệu

**Schema 2.0 là phiên bản đích của MVP mới.** Ví dụ ở mục 11 đã được chuyển thành cấu trúc v2 nhưng chỉ là **fixture minh họa tuổi 18 → 20 → 72**, không đại diện hành trình đầy đủ hay bộ hồ sơ 3×3. Chưa có `storyEvents.json` v2 production được nghiệm thu; khi triển khai phải tạo fixture có entry phù hợp cho đủ 9 tổ hợp và kiểm thử ending sớm/muộn.

---

## 1. Mục tiêu và phạm vi

Dữ liệu kịch bản phải đáp ứng các nguyên tắc:

1. **Nội dung tách khỏi mã nguồn:** tên sự kiện, câu chuyện, lựa chọn, hậu quả và tuyến chuyển tiếp nằm trong tệp JSON; Game Engine chỉ diễn giải theo schema.
2. **Có thể phát triển độc lập:** bổ sung sự kiện mà không sửa React component hay logic lõi nếu không thay đổi schema.
3. **Nhân quả kiểm chứng được:** lựa chọn thay đổi chỉ số/tags; sự kiện tương lai đọc những thay đổi đó bằng điều kiện và các tuyến chuyển tiếp đã khai báo.
4. **Không lộ bí mật:** tệp JSON gốc chứa ngưỡng chỉ số ẩn, hiệu ứng và tuyến tương lai **chỉ được nạp ở backend**, không đặt trong bundle/public assets của frontend.
5. **Không tự phát sinh ngã rẽ:** engine không tự suy diễn đạo đức, sinh thêm lựa chọn, chuyển sự kiện ngẫu nhiên hoặc tạo kết cục khi JSON thiếu dữ liệu.
6. **Có thể kiểm chứng trước khi phát hành:** mọi thay đổi kịch bản chạy qua kiểm tra schema, tham chiếu, đồ thị và test các tuyến chính.

**MVP:** chuyển tiếp tường minh bằng `choice.nextEventId`, điều kiện AND, event thường có ít nhất 2 lựa chọn cơ bản, event ending được xử lý tự động. Các cơ chế truyện động nâng cao ở mục 16 chưa nằm trong phạm vi triển khai.

## 2. Thuật ngữ và mô hình nội dung

| Thuật ngữ | Ý nghĩa |
|---|---|
| Story Pack | Một phiên bản tập hợp dữ liệu sự kiện được phát hành cùng nhau |
| Event | Một tình huống cuộc đời có ID riêng và điều kiện hợp lệ |
| Choice | Hành động người chơi chọn tại một event thường |
| Hidden Choice | Choice chỉ hiển thị khi `hiddenCondition` thỏa mãn |
| Effects | Các delta chỉ số và thay đổi tags khi chọn |
| Consequence | Đoạn dư âm sau khi đưa ra lựa chọn |
| Journal Note | Ghi chép về quyết định được lưu vào nhật ký |
| Ending Event | Event có `isEnding=true`, được backend kích hoạt tự động khi tới đích |
| Story Version | Định danh phiên bản nội dung gắn với save để chống thay đổi giữa chừng |
| Entry Event | Event khởi đầu của một cuộc đời mới |

## 3. Cấu trúc lưu trữ và quy tắc nguồn dữ liệu

### 3.1. Cấu trúc đề xuất

```text
story/
├── README.md
├── storyManifest.json          # Điểm vào và phiên bản story pack
├── storyEvents.json            # Tệp chuẩn MVP: mảng tất cả event
├── schema/
│   ├── story-event.schema.json # JSON Schema dùng để validate (Copilot tạo)
│   └── story-manifest.schema.json
├── samples/
│   └── example-story.json      # Tệp mẫu nhỏ cho kiểm thử/biên tập
└── archive/                   # Chỉ dùng khi cần lưu snapshot story pack cũ
```

**Tương thích với README đã tạo:** có thể giữ các thư mục `story/events/` và `story/endings/` để quản trị nội dung, nhưng **MVP sử dụng `story/storyEvents.json` làm nguồn nạp duy nhất**. Không đồng thời nạp nhiều bản sao của cùng event. Nếu biên tập phân tệp, cần một bước build *tất định* kết hợp chúng thành `storyEvents.json` và kiểm tra ID trùng.

### 3.2. Quy tắc triển khai tệp

- JSON thuần UTF-8; không có comment, dấu phẩy cuối hoặc giá trị `NaN`/`Infinity`.
- Backend đọc file bằng đường dẫn cấu hình; frontend **không** import file truyện hoặc đưa file vào `frontend/public`.
- Loader kiểm tra manifest, schema, mọi tham chiếu và phiên bản **trước** khi cho phép nhận lượt chơi.
- Nếu kịch bản lỗi: quá trình khởi động/build báo lỗi rõ ràng; không âm thầm bỏ qua event lỗi.
- Phiên bản đã có save sử dụng không bị ghi đè nội dung mà không có cơ chế migration phù hợp.

## 4. Story Manifest và phiên bản

Dùng manifest đơn giản:

```json
{
  "schemaVersion": "2.0",
  "storyVersion": "1.0.0",
  "entryEventId": "evt_06_first_day",
  "eventsFile": "storyEvents.json",
  "language": "vi-VN"
}
```

| Trường | Bắt buộc | Quy tắc |
|---|---|---|
| `schemaVersion` | Có | Phiên bản cấu trúc dữ liệu, `"2.0"` ở MVP |
| `storyVersion` | Có | ID phát hành nội dung, ví dụ `"1.0.0"` |
| `entryEventId` | Có | Trỏ đến event thường tồn tại, hợp lệ với save ban đầu |
| `eventsFile` | Có | Đường dẫn tệp event tương đối; MVP đặt là `"storyEvents.json"` |
| `language` | Có | `"vi-VN"` trong bản đầu |

`GameSave.storyVersion` trong tài liệu 03 dùng để chọn đúng bản nội dung. **[CẦN CHỐT]** Chính sách lưu trữ nhiều phiên bản story pack (giữ snapshot riêng, migration save hoặc chỉ deploy khi không có save cũ). Cho đến khi có chính sách, **không thay thế một storyVersion cũ bằng nội dung khác**.

## 5. Schema cấp event

`storyEvents.json` là một mảng JSON; mỗi event có `id`, **`ageMonths`** (integer >=0, nguồn tuổi duy nhất), `stage`, `title`, `storyText`, `characterStage`, `conditions`, `isEnding`, `endingType`, `endingTitle`, `choices`. `age` (tuổi nguyên) là giá trị hiển thị suy ra `floor(ageMonths/12)`, **không** là trường schema v2.

- Event thường: ít nhất hai choice cơ bản (`hiddenCondition=null`), và mỗi choice có `nextEventId` hợp lệ.
- Event ending: `isEnding=true`, `choices=[]`, `endingType` = `early|late`, `endingTitle` không rỗng; kích hoạt tự động.
- Entry event phải hợp lệ với cả **9 tổ hợp 3 personal × 3 family** hoặc các tuyến nhập có kiểm chứng; đề xuất một entry chung và lời mở đầu family riêng.
- `additionalProperties=false` cho đối tượng đã có định nghĩa; không cho phép dữ liệu v1 `composure`, `minComposure` hay `age` trong các record v2.

**Sáu hồ sơ khởi tạo — nội dung bản nháp tham chiếu để biên tập (CHƯA DUYỆT điểm, tên hoặc trọng số):**

| Loại | ID dự thảo | Định hướng câu chuyện | Tham số dự thảo, KHÔNG dùng làm seed chính thức |
|---|---|---|---|
| Nhân P1 | `origin_gentle_seed` | Thiện tâm, đồng cảm, cần học đặt giới hạn và quyết đoán | karma 85, burden 35, morality 63, wisdom 46, willpower 42 |
| Nhân P2 | `origin_inquiring_seed` | Ham quan sát, tìm hiểu, học cách chuyển hiểu biết thành hành động | karma 45, burden 55, morality 47, wisdom 65, willpower 48 |
| Nhân P3 | `origin_resilient_seed` | Bền bỉ, kiên trì, cần học tránh cố chấp | karma 60, burden 80, morality 48, wisdom 44, willpower 66 |
| Duyên F1 | `family_warm_sheltered` | Gia đình ấm áp, đôi khi bao bọc | Gợi ý offset visible: money +10, mind +8, social +8 |
| Duyên F2 | `family_conflicted` | Gia đình có nhiều bất đồng, trẻ có thể đề phòng | Gợi ý offset visible: money 0, mind −10, social −5 |
| Duyên F3 | `family_modest_connected` | Gia đình giản dị, nguồn lực hạn chế nhưng gắn bó | Gợi ý offset visible: money −10, mind +4, social +6 |

Các giá trị này chỉ được giữ lại như **phương án thảo luận từ tài liệu nghiên cứu 12 và 13**, không phải quyết định đã phê duyệt; `health` offset nháp bằng 0 cho cả ba family. Chưa chốt **base visible stats**, nên chưa thể cộng offset để ra điểm đầu đời. Gia đình không cộng/trừ karma, burden hoặc phẩm chất cá nhân khi chọn preset. Khả năng tác động từ cách chăm sóc được mô hình hóa bằng các **sự kiện tuổi thơ và lựa chọn cụ thể**. Không mô tả bệnh tật, nghèo khó hoặc xung đột là lỗi/biểu hiện nghiệp xấu của trẻ.

**Ma trận 9 tổ hợp biên tập:** một entry event hợp lệ cho tất cả; bối cảnh Duyên tạo lời dẫn, điều kiện family tags và các choice tương ứng; phẩm chất Nhân có thể mở các choice riêng. Không phải 9 cốt truyện hoàn toàn tách rời. Tác giả phải chứng minh các tuyến đều đến được kết cục.


## 6. Đối tượng điều kiện (`conditions`, `hiddenCondition`)

Schema điều kiện **v2** dùng AND; `null` nghĩa là không giới hạn, và `0` là ngưỡng hợp lệ:

```json
{
  "minHealth": null, "maxHealth": null,
  "requiredTags": [], "excludedTags": [],
  "minKarma": null, "minBurden": null,
  "minMorality": null, "minWisdom": null, "minWillpower": null,
  "requiredFamilyTags": [], "excludedFamilyTags": []
}
```

- Ngưỡng sức khỏe và phẩm chất là số nguyên 0–100; `minKarma`/`minBurden` là số nguyên 0–1000. Hai mảng tag family đọc từ snapshot duyên gia đình, **không** trộn với tags hành động.
- `requiredTags` và `excludedTags` không giao nhau và không trùng phần tử; quy tắc này cũng áp dụng cho family tags.
- Điều kiện sự kiện và choice đánh giá trước khi lựa chọn; event đích được đánh giá **sau** khi áp dụng hiệu ứng.
- `hiddenCondition=null` nghĩa là choice thường. JSON v1 `minComposure` bị từ chối; `minBurden` là thuộc tính hợp lệ của Schema 2.0.

## 7. Schema cấp lựa chọn (`choices[]`)

| Trường | Kiểu | Bắt buộc | Quy tắc |
|---|---|---|---|
| `id` | string | Có | Duy nhất trong một event, dạng `opt_a`, `opt_b`, `opt_c`... |
| `label` | string | Có | Dòng mô tả hành động người chơi |
| `hiddenCondition` | object/null | Có | `null` = lựa chọn thường; object = lựa chọn ẩn |
| `consequenceText` | string | Có | Đoạn hậu quả/dư âm sau lựa chọn |
| `journalNote` | string | Có | Ghi chép ngắn ở ngôi thứ hai hoặc ngôi kể nhất quán |
| `effects` | object | Có | Thay đổi chỉ số và tags, xem mục 8 |
| `cooldownHours` | number | Có | Số giờ không âm và hữu hạn |
| `nextEventId` | string | Có | ID event đích tồn tại trong cùng story pack |

**MVP không có** `nextEventRules`, random weights, effect script, expression code, hay `nextEventId=null` ở choice thường. Chúng cần quy trình nâng version schema trước khi bổ sung.

## 8. Schema hiệu ứng (`effects`)

Mỗi choice có các delta **số nguyên**, không chứa số thập phân hoặc mã thực thi:

```json
{
  "visible": {"health": 0, "money": 0, "mind": 0, "social": 0},
  "hidden": {"karma": 0, "burden": 0},
  "traits": {"morality": 0, "wisdom": 0, "willpower": 0},
  "addTags": [], "removeTags": []
}
```

Các nhóm `visible`, `hidden`, `traits`, `addTags`, `removeTags` là **bắt buộc** trong Schema 2.0; numeric fields được khai báo đầy đủ kể cả 0. Health/mind/social và traits clamp 0–100; karma/burden clamp 0–1000, độc lập; money là số nguyên điểm tài chính có thể âm (chống overflow). `cooldownHours` ở choice được phép số hữu hạn không âm, kể cả phần thập phân, giới hạn tối đa chờ cấu hình.

Xóa tags trước, thêm tags sau; từ chối một tag vừa add vừa remove. Không cho phép effects sửa tuổi, preset, event, storyVersion hay ending. Tác động được commit ngay cùng journal/reflection; mở chiêm nghiệm sau này **không** áp dụng lại effects. Nếu lựa chọn tiêu thụ *chính xác* X karma phải bảo đảm ngưỡng `minKarma >= X`.

## 9. Quy tắc ID và tags

### 9.1. Định danh event

Đề xuất dùng `evt_{age}_{slug}`, ví dụ:

- `evt_06_first_day`
- `evt_18_wallet`
- `evt_20_parttime`
- `evt_72_final_reflection`

Chỉ dùng chữ thường ASCII, chữ số và dấu gạch dưới; regex đề xuất: `^evt_[a-z0-9_]+$`. ID **không đổi** sau khi phát hành story version có save sử dụng.

### 9.2. Định danh choice

Trong phạm vi từng event: `opt_a`, `opt_b`, `opt_c`...; backend nhận cặp `(eventId, choiceId)` để xác định duy nhất. Không dùng nhãn hiển thị làm ID.

### 9.3. Quy tắc tags

- Dùng `snake_case`, ví dụ `returned_wallet_18`, `kept_wallet_18`, `married`.
- Regex đề xuất `^[a-z][a-z0-9_]*$`.
- Tags mô tả sự kiện/hoàn cảnh, không trực tiếp tiết lộ giá trị chỉ số ẩn.
- Mỗi tag nên có **một định nghĩa ý nghĩa rõ ràng** trong sổ đăng ký tags hoặc tài liệu kịch bản.
- Tránh hai tags loại trừ nhau đồng thời tồn tại trừ khi nội dung có giải thích (ví dụ `returned_wallet_18` và `kept_wallet_18`).
- Không đổi tên tag đã phát hành nếu chưa có chiến lược chuyển đổi save.

## 10. Quy tắc liên kết đồ thị và tuổi

### 10.1. Chuyển tiếp tường minh

- Mỗi choice phải trỏ bằng `nextEventId` đến một event hợp lệ.
- Sau khi áp dụng choice, Game Engine kiểm tra `conditions` của event đích.
- Nếu không đạt điều kiện đích: lỗi cấu hình kịch bản `STORY_TRANSITION_INVALID`, rollback toàn bộ lượt.
- **Không** tự quét danh sách sự kiện theo tuổi, không chọn event ngẫu nhiên và không tự nhảy qua nhánh lỗi.
- Mọi nhánh hợp lệ phải dẫn đến ending hoặc chuỗi sự kiện có đường đến ending.

### 10.2. Quy tắc tuổi và giai đoạn

- Tuổi của event kế tiếp phải **lớn hơn hoặc bằng** tuổi event hiện tại.
- Các sự kiện cùng tuổi chỉ được dùng khi có mục đích kể chuyện rõ ràng và không tạo chu trình.
- Đồ thị phải **không có chu trình** trong MVP, kể cả chu trình nhiều sự kiện cùng tuổi.
- `age` là tuổi tại sự kiện; không tăng tuổi bằng cách cộng `cooldownHours`.
- `stage` là văn bản hiển thị; `characterStage` chỉ nhận 4 enum đã định nghĩa.
- **[CẦN CHỐT]** Bảng mốc tuổi tương ứng stage/characterStage và tuổi kết thúc cuối đời (không tự cố định ở 80 hoặc 100).

### 10.3. Hai lựa chọn cùng trỏ một đích

Được phép khi event đích có điều kiện phù hợp **với tất cả trạng thái có thể đến**. Ví dụ hai lựa chọn ở tuổi 18 cùng đến `evt_20_parttime`: điều kiện event tuổi 20 không được yêu cầu riêng `returned_wallet_18`, nếu nhánh giữ ví không có tag đó. Nếu muốn kể câu chuyện khác nhau, dùng **event đích riêng theo nhánh**.

## 10A. Reflection và hồ sơ khởi tạo — hợp đồng Schema 2.0

- Mỗi choice bổ sung trường **bắt buộc** `reflection`: `null` hoặc object `{ "unlockAfterStoryMonths": integer >= 0, "trends": [{"dimension":"karma|burden|morality|wisdom|willpower", "direction":"increase|decrease|unchanged", "label":"chuỗi ngắn"}], "commentary":"đoạn bình luận ngắn" }`.
- `unlockAtStoryMonth` do server tính = `event.ageMonths + unlockAfterStoryMonths`, ghi bất biến vào reflection entry của journal tương ứng. `trends` là lời biên tập có kiểm tra nhất quán với delta/tác động, **không chứa số**. Nhấn mở/đọc lại không có effects.
- Preset Nhân (3 ID nháp): `origin_gentle_seed`, `origin_inquiring_seed`, `origin_resilient_seed`; dự thảo điểm cụ thể nằm trong bản nghiên cứu 12, **chưa phê duyệt**. Preset Duyên (3 ID nháp): `family_warm_sheltered`, `family_conflicted`, `family_modest_connected`; draft nội dung/modifier nằm trong bản nghiên cứu 13, **chưa phê duyệt**. Hệ thống chỉ khóa **số lượng 3×3**, không khóa trọng số, tên hoặc số điểm.
- Đề xuất lưu presets trong `story/personalOrigins.json` và `story/familyProfiles.json`, validator đảm bảo đúng 3 hồ sơ mỗi loại, ID duy nhất, giới hạn số và 9 tổ hợp tương thích với entry event. Hai tệp chỉ nạp phía server, gắn `originConfigVersion` riêng storyVersion.

**Ví dụ choice Schema 2.0 (minh họa cấu trúc, chưa có nghĩa giá trị đã được duyệt):**

```json
{
  "id":"opt_a", "label":"Nói lời thật lòng",
  "hiddenCondition":null, "consequenceText":"Bạn đã nói điều mình nghĩ.",
  "journalNote":"Tôi chọn trung thực.",
  "effects":{"visible":{"health":0,"money":0,"mind":2,"social":0},
    "hidden":{"karma":5,"burden":0},
    "traits":{"morality":2,"wisdom":0,"willpower":1},
    "addTags":["told_truth"],"removeTags":[]},
  "reflection":{"unlockAfterStoryMonths":6,
    "trends":[{"dimension":"morality","direction":"increase","label":"Đạo đức được bồi đắp"}],
    "commentary":"Nhìn lại, bạn hiểu vì sao lời nói thật ấy quan trọng."},
  "cooldownHours":1.5, "nextEventId":"evt_next"
}
```

**Ranh giới:** chuyển tiếp vẫn qua `choice.nextEventId` cố định. Không hỗ trợ `nextEventRules`, RNG sự kiện, script tùy ý hay ẩn số nhân quả trong DTO đang sống. Cách chọn và số liệu preset, tuổi bắt đầu, phản hồi chưa đến mốc khi early ending, giới hạn cooldown tối đa vẫn là **mục mở**.

## 11. Mẫu JSON Story Schema 2.0 — chuỗi minh họa tuổi 18 → 20 → 72

Ví dụ dưới đây dùng cấu trúc Schema 2.0, minh họa cách biểu diễn `ageMonths`, `effects.traits`, reflection và ngưỡng `minWisdom`/`minWillpower`. Các mức điểm và lời bình **chỉ là minh họa**, chưa được duyệt để cân bằng game. Entry ở 18 tuổi là fixture rút gọn, **không quyết định tuổi khởi tạo thực tế**. Cần test fixture cho 9 tổ hợp và hành trình từ tuổi bắt đầu sau khi chốt nội dung.

```json
[
  {
    "id": "evt_18_wallet",
    "stage": "Tuổi trẻ",
    "title": "Chiếc ví trước giờ thi",
    "storyText": "Trước giờ thi, bạn nhặt được một chiếc ví có giấy tờ và tiền.",
    "characterStage": "teen",
    "conditions": {
      "minHealth": 0,
      "maxHealth": 100,
      "requiredTags": [],
      "excludedTags": [],
      "minKarma": null,
      "minBurden": null,
      "minMorality": null,
      "minWisdom": null,
      "minWillpower": null,
      "requiredFamilyTags": [],
      "excludedFamilyTags": []
    },
    "isEnding": false,
    "endingType": null,
    "endingTitle": null,
    "choices": [
      {
        "id": "opt_a",
        "label": "Tìm người đánh rơi để trả ví",
        "hiddenCondition": null,
        "consequenceText": "Bạn lỡ giờ thi, nhưng lòng thấy nhẹ nhõm.",
        "journalNote": "Năm 18 tuổi, bạn trả lại chiếc ví dù lỡ kỳ thi.",
        "effects": {
          "visible": {
            "health": 0,
            "money": 0,
            "mind": -10,
            "social": 5
          },
          "hidden": {
            "karma": 20,
            "burden": 0
          },
          "addTags": [
            "returned_wallet_18"
          ],
          "removeTags": [],
          "traits": {
            "morality": 2,
            "wisdom": 0,
            "willpower": 1
          }
        },
        "cooldownHours": 6,
        "nextEventId": "evt_20_parttime",
        "reflection": {
          "unlockAfterStoryMonths": 6,
          "trends": [
            {
              "dimension": "morality",
              "direction": "increase",
              "label": "Đạo đức được bồi đắp"
            }
          ],
          "commentary": "Nhiều năm sau, bạn nhớ lại cảm giác thanh thản khi làm điều mình tin là đúng."
        }
      },
      {
        "id": "opt_b",
        "label": "Giữ chiếc ví và vào phòng thi",
        "hiddenCondition": null,
        "consequenceText": "Bạn kịp giờ thi, nhưng chuyện cũ cứ trở lại trong suy nghĩ.",
        "journalNote": "Năm 18 tuổi, bạn giữ chiếc ví và bước vào phòng thi.",
        "effects": {
          "visible": {
            "health": 0,
            "money": 15,
            "mind": 0,
            "social": 0
          },
          "hidden": {
            "karma": -15,
            "burden": 15
          },
          "addTags": [
            "kept_wallet_18"
          ],
          "removeTags": [],
          "traits": {
            "morality": 0,
            "wisdom": 0,
            "willpower": 0
          }
        },
        "cooldownHours": 6,
        "nextEventId": "evt_20_parttime",
        "reflection": null
      }
    ],
    "ageMonths": 216
  },
  {
    "id": "evt_20_parttime",
    "stage": "Tuổi trẻ",
    "title": "Một lời nhờ vả",
    "storyText": "Người quản lý nhờ bạn làm thêm ca tối vào cuối tuần.",
    "characterStage": "adult",
    "conditions": {
      "minHealth": 0,
      "maxHealth": 100,
      "requiredTags": [],
      "excludedTags": [],
      "minKarma": null,
      "minBurden": null,
      "minMorality": null,
      "minWisdom": null,
      "minWillpower": null,
      "requiredFamilyTags": [],
      "excludedFamilyTags": []
    },
    "isEnding": false,
    "endingType": null,
    "endingTitle": null,
    "choices": [
      {
        "id": "opt_a",
        "label": "Nhận thêm ca để có thu nhập",
        "hiddenCondition": null,
        "consequenceText": "Bạn kiếm được tiền, nhưng cơ thể mệt mỏi.",
        "journalNote": "Năm 20 tuổi, bạn chọn làm thêm để trang trải cuộc sống.",
        "effects": {
          "visible": {
            "health": -10,
            "money": 20,
            "mind": -5,
            "social": 0
          },
          "hidden": {
            "karma": 0,
            "burden": 0
          },
          "addTags": [
            "worked_extra_20"
          ],
          "removeTags": [],
          "traits": {
            "morality": 0,
            "wisdom": 0,
            "willpower": 0
          }
        },
        "cooldownHours": 6,
        "nextEventId": "evt_72_reflection",
        "reflection": null
      },
      {
        "id": "opt_b",
        "label": "Dành thời gian nghỉ ngơi",
        "hiddenCondition": null,
        "consequenceText": "Bạn hồi sức và có một buổi tối yên tĩnh.",
        "journalNote": "Năm 20 tuổi, bạn chọn nghỉ ngơi.",
        "effects": {
          "visible": {
            "health": 5,
            "money": 0,
            "mind": 8,
            "social": 0
          },
          "hidden": {
            "karma": 0,
            "burden": 0
          },
          "addTags": [
            "rested_20"
          ],
          "removeTags": [],
          "traits": {
            "morality": 0,
            "wisdom": 0,
            "willpower": 0
          }
        },
        "cooldownHours": 6,
        "nextEventId": "evt_72_reflection",
        "reflection": null
      },
      {
        "id": "opt_c",
        "label": "Bình tĩnh thương lượng đổi ca",
        "hiddenCondition": {
          "minHealth": null,
          "maxHealth": null,
          "requiredTags": [],
          "excludedTags": [],
          "minKarma": null,
          "minBurden": null,
          "minMorality": null,
          "minWisdom": 55,
          "minWillpower": 55,
          "requiredFamilyTags": [],
          "excludedFamilyTags": []
        },
        "consequenceText": "Bạn thương lượng được lịch làm cân bằng hơn.",
        "journalNote": "Năm 20 tuổi, bạn bình tĩnh đề xuất một lịch làm khác.",
        "effects": {
          "visible": {
            "health": 3,
            "money": 10,
            "mind": 5,
            "social": 5
          },
          "hidden": {
            "karma": 0,
            "burden": 0
          },
          "addTags": [
            "negotiated_shift_20"
          ],
          "removeTags": [],
          "traits": {
            "morality": 0,
            "wisdom": 0,
            "willpower": 0
          }
        },
        "cooldownHours": 6,
        "nextEventId": "evt_72_reflection",
        "reflection": null
      }
    ],
    "ageMonths": 240
  },
  {
    "id": "evt_72_reflection",
    "stage": "Tuổi già",
    "title": "Buổi chiều nhìn lại",
    "storyText": "Ở tuổi 72, bạn nhìn lại những con đường đã đi.",
    "characterStage": "senior",
    "conditions": {
      "minHealth": 0,
      "maxHealth": 100,
      "requiredTags": [],
      "excludedTags": [],
      "minKarma": null,
      "minBurden": null,
      "minMorality": null,
      "minWisdom": null,
      "minWillpower": null,
      "requiredFamilyTags": [],
      "excludedFamilyTags": []
    },
    "isEnding": true,
    "endingType": "late",
    "endingTitle": "Một cuộc đời đã sống",
    "choices": [],
    "ageMonths": 864
  }
]
```

**Giới hạn của fixture:** đây là ví dụ tuyến ngắn để thử cấu trúc, lựa chọn ẩn, hiệu ứng, reflection và ending; **chưa** mô tả chuỗi sự kiện dài, ending sớm theo nhánh, hay mức độ nhân quả phong phú đủ cho game thật. Không sử dụng fixture này như bộ truyện sản xuất.

## 12. Cách mô tả nhân quả dài hạn trong MVP

Tập trung vào **tag và đường chuyển tiếp**, tránh dùng câu chữ làm tín hiệu điều kiện:

1. Event A tạo tags/điều chỉnh chỉ số ở tuổi 18.
2. Trong ví dụ v2 ở mục 11, event B ở tuổi 20 mở lựa chọn thương lượng nếu đạt cả `minWisdom` và `minWillpower`. Ngưỡng chỉ là ví dụ để kiểm thử.
3. Để phản ánh tag `returned_wallet_18` ở tuổi 35, thiết kế nhánh sự kiện riêng, ví dụ `evt_35_reunion_returned` với `requiredTags=["returned_wallet_18"]`, rồi đảm bảo lựa chọn ở sự kiện trước đó trỏ đúng nhánh theo trạng thái hợp lệ.
4. Vì MVP chỉ có **một `nextEventId` trên mỗi choice**, không thể tự động đổi đích dựa trên tag ở thời điểm chuyển tiếp nếu cả hai lựa chọn cùng trỏ một ID. Muốn rẽ nhánh ở giai đoạn xa, phải thiết kế chuỗi đường dẫn tường minh, hoặc nâng schema lên cơ chế `nextEventRules` sau khi phê duyệt.
5. Các tác động bằng chỉ số ẩn có thể tạo phản hồi thông qua lựa chọn ẩn; không cần hiển thị ngưỡng cho người chơi.

**Quy tắc biên tập:** đối với mỗi tuyến nhân quả quan trọng, ghi được rõ **nguồn nguyên nhân → tag/chỉ số được thay đổi → event/choice chịu tác động → kết quả**.

## 13. Quy tắc biên tập nội dung

- Kể chuyện tự nhiên, gần gũi, có bối cảnh và khó khăn thực tế; tránh phân loại tốt/xấu một chiều.
- Hai lựa chọn thường phải **thật sự khác nhau** về hành động hoặc cái giá phải trả.
- Lựa chọn ẩn là phương án đặc biệt có điều kiện, không nhất thiết luôn tối ưu.
- `label` ngắn, rõ hành động; `storyText` cung cấp đủ dữ kiện để người chơi quyết định.
- `consequenceText` mô tả tác động tức thì, không hứa một kết cục tương lai chưa được dữ liệu bảo đảm.
- `journalNote` ghi điều đã xảy ra, không bình luận về chỉ số ẩn hoặc kể sai lựa chọn.
- Ngôn ngữ nhất quán trong một story pack (khuyến nghị ngôi thứ hai “bạn”).
- Biến cố nhạy cảm như bệnh tật, mất mát hoặc tử vong được thể hiện có chừng mực; không dùng mô tả gây sốc chỉ để tạo cao trào.
- Tránh câu chuyện ngầm khẳng định mọi khổ đau đều là “trừng phạt” đạo đức. Karma/burden là cơ chế hư cấu của game, không phải nhận định về cuộc sống ngoài đời.
- Không sử dụng ảnh có bản quyền khi chưa có quyền khai thác; ảnh nhân vật dùng khóa `characterStage` để ánh xạ qua tầng UI.

## 14. Trình tự xây dựng một tuyến truyện

**Bước 1 — Xác định điểm đến.** Đặt một hoặc nhiều ending dự kiến cùng thông điệp trải nghiệm.  
**Bước 2 — Phác bản đồ tuổi.** Chọn những mốc tuổi và biến cố có lý do tồn tại.  
**Bước 3 — Tạo event.** Mỗi event có tình huống cụ thể và ít nhất hai lựa chọn thường.  
**Bước 4 — Gắn hệ quả.** Xác định effects, tags, cooldown, nhật ký.  
**Bước 5 — Nối đồ thị.** Mọi choice trỏ đúng một event, event đích hợp lệ sau effects.  
**Bước 6 — Thêm lựa chọn ẩn.** Áp dụng một số điều kiện có ý nghĩa, không làm lộ số ẩn.  
**Bước 7 — Viết test tuyến.** Chứng minh được các biến cố quan trọng và ít nhất một đường đến ending.  
**Bước 8 — Chạy validator và review nội dung.** Sau đó mới tăng `storyVersion` và phát hành.

## 15. Bộ kiểm tra kịch bản bắt buộc

Validator nên chạy từ CLI (ví dụ `npm run story:validate`) và trong CI, thoát khác 0 khi phát hiện lỗi nghiêm trọng.

### 15.1. Kiểm tra cấu trúc

- JSON parse được, UTF-8, đúng schema version.
- Mảng event không rỗng; ID sự kiện không trùng.
- Có đúng các trường và kiểu đã nêu; không có thuộc tính lạ.
- Choice ID không trùng trong một event; có đủ 2 lựa chọn thường với event không kết thúc.
- `hiddenCondition` và `conditions` dùng đúng schema đã hỗ trợ.
- Delta/cooldown là số hữu hạn và không âm cho cooldown.
- Tags không trùng, đúng cú pháp, không xung đột trong cùng hiệu ứng.
- Ending có type/title và `choices=[]`; event thường có `endingType=null`, `endingTitle=null`.
- `entryEventId` tồn tại, không phải ending và hợp lệ với cấu hình save ban đầu.

### 15.2. Kiểm tra tham chiếu và đồ thị

- Mọi `nextEventId` có đích tồn tại trong story pack.
- Mọi đường dẫn không giảm tuổi; không có chu trình trong MVP.
- Có ít nhất một ending có thể đi tới từ entry; mỗi event có thể tới từ entry đều có đường ra ending (*structural reachability*).
- Cảnh báo event không thể tới từ entry, event ending không bao giờ được trỏ đến, tag được kiểm tra nhưng không có nguồn tạo.
- Phát hiện các xung đột điều kiện hiển nhiên (vừa yêu cầu vừa loại trừ một tag, ngưỡng sức khỏe vô lý).
- Cảnh báo lựa chọn ẩn không bao giờ có cơ hội mở trong các fixture đã kiểm thử.

### 15.3. Kiểm chứng theo trạng thái

**Quan trọng:** đồ thị nối đúng về mặt ID không đảm bảo event đích thỏa điều kiện. Validator phải có **scenario tests** mô phỏng trạng thái trước/sau effects trên những tuyến chủ yếu; kiểm tra rằng mỗi choice được kiểm thử đều tới event hợp lệ. Với các chỉ số số học và nhiều tags, phân tích đầy đủ mọi trạng thái có thể rất tốn kém; không được báo “đã chứng minh mọi đường hợp lệ” chỉ dựa trên duyệt đồ thị.

**Trường hợp kiểm thử tối thiểu:**

| Mã | Tình huống | Kết quả mong đợi |
|---|---|---|
| SD-01 | JSON sai cú pháp | Validator báo lỗi |
| SD-02 | Event ID trùng | Từ chối |
| SD-03 | Choice trỏ event không tồn tại | Từ chối |
| SD-04 | Event thường chỉ có 1 lựa chọn cơ bản | Từ chối |
| SD-05 | Ending có choices | Từ chối |
| SD-06 | `minHealth=90`, `maxHealth=20` | Từ chối |
| SD-07 | Điều kiện lạ `minBurden` | Từ chối |
| SD-08 | Delta là chuỗi `"20"` | Từ chối |
| SD-09 | Cooldown âm | Từ chối |
| SD-10 | Có chu trình event | Từ chối |
| SD-11 | Entry là ending | Từ chối |
| SD-12 | Choice ẩn chưa đủ điều kiện | Không trả về client |
| SD-13 | Choice ẩn đủ điều kiện | Trả về client như choice thường, không lộ điều kiện |
| SD-14 | Event đích không thỏa trạng thái sau choice | Rollback và lỗi cấu hình |
| SD-15 | Chọn làm health về 0 | Ending hệ thống; không chuyển event |
| SD-16 | Lựa chọn kết thúc đời thường | Ghi journal rồi kết thúc, không cooldown |
| SD-17 | Reload trước/sau cooldown | Không đổi pending event |
| SD-18 | Story version bị thay đổi giữa cuộc đời | Dùng snapshot đúng hoặc chặn deploy theo chính sách |
| SD-19 | `requiredTags` và `excludedTags` giao nhau | Từ chối |
| SD-20 | Gửi trùng choice cùng lúc | Chỉ áp dụng đúng một lần (integration test engine) |

## 16. Các cơ chế mở rộng — CHƯA THUỘC MVP

Những chức năng dưới đây **không được Copilot tự ý triển khai** bằng cách thêm trường JSON không có trong schema 2.0:

| Mở rộng | Lợi ích | Điều cần thiết kế trước |
|---|---|---|
| `nextEventRules` | Chọn event đích theo trạng thái sau hiệu ứng | Thứ tự priority, trường fallback, xử lý xung đột |
| `minBurden`/`maxBurden` | Khai thác hệ quả burden trực tiếp | Schema, phạm vi chỉ số, bộ test |
| Sự kiện ngẫu nhiên có trọng số | Tạo các cuộc đời đa dạng | PRNG seed cố định, lưu kết quả, độ công bằng |
| Nội dung văn bản theo điều kiện | Một event phản hồi khác nhau tùy quá khứ | Schema biến thể text, chính sách chống lộ dữ liệu |
| Chuỗi event phụ / hàng chờ | Trải nghiệm nhiều biến cố trong một giai đoạn | Trật tự, tuổi, cooldown và đồng bộ |
| Hệ thống tác giả nội dung | Chỉnh sửa sự kiện bằng giao diện | Phân quyền, review, publish và rollback |
| Nhiều ngôn ngữ | Địa phương hóa | Key nội dung, fallback, quản lý bản dịch |

**Ưu tiên mở rộng khuyến nghị:** nếu cần hàng trăm sự kiện với nhân quả dài hạn, nên thiết kế `nextEventRules` thành phiên bản schema 1.1 trước khi viết lượng lớn kịch bản. Điều này tránh việc phải nhân bản quá nhiều sự kiện chỉ để rẽ nhánh theo tags.

## 17. Các quyết định cần chủ dự án chốt

| Mã | Câu hỏi | Phương án đề xuất (chưa phê duyệt) |
|---|---|---|
| SD-D01 | Tuổi bắt đầu | 6 tuổi, đồng bộ tài liệu 03 |
| SD-D02 | Tuổi/cuộc đời kéo dài đến đâu | Do ending điều khiển; không hard-code tuổi tối đa |
| SD-D03 | Bộ tên giai đoạn và phạm vi tuổi | Chuẩn hóa bảng riêng trước khi viết truyện thật |
| SD-D04 | Chính sách phát hành và giữ story pack cũ | Lưu snapshot bất biến theo `storyVersion` |
| SD-D05 | Đơn vị tài chính | Chọn đơn vị trừu tượng nhất quán hoặc VNĐ |
| SD-D06 | Độ dài văn bản | Đặt giới hạn UX sau khi có wireframe |
| SD-D07 | Cooldown nội dung thật | Có thể 6 giờ/lượt ở đầu, điều chỉnh theo tuổi và trải nghiệm |
| SD-D08 | Mức độ phân nhánh sau MVP | Duyệt `nextEventRules` trước khi mở rộng nội dung lớn |
| SD-D09 | Có lưu phiên bản câu chữ vào journal không | Nên lưu snapshot `journalNote`/event title tại thời điểm chọn |
| SD-D10 | Cơ chế thống nhất tags | Sổ đăng ký tags hoặc validator sinh danh mục tự động |

Những nội dung trên là đề xuất để thảo luận. **Không tự động xem các phương án ở cột cuối là quyết định đã chốt.**

## 18. Phân công trách nhiệm giữa Story Data, Engine, API và UI

| Thành phần | Trách nhiệm |
|---|---|
| **Story Data** | Định nghĩa tình huống, nội dung, conditions, effects, tags, nextEventId, ending metadata |
| **Story Validator** | Kiểm tra cấu trúc, tham chiếu, đồ thị và các fixture nghiệp vụ |
| **Game Engine** | Đánh giá điều kiện; thực hiện hiệu ứng; quản lý ending, tuổi, cooldown, journal; giao dịch nguyên tử |
| **Backend API** | Xác thực, phân quyền, lọc dữ liệu public, trả lỗi an toàn |
| **Frontend** | Hiển thị nội dung đã lọc, gửi lựa chọn, đồng hồ chờ và nhật ký |

**Tuyệt đối tránh:** frontend trực tiếp đọc `storyEvents.json`; validator tự sửa nội dung truyện không hỏi; engine tự chọn ngẫu nhiên khi `nextEventId` sai.

## 19. Tiêu chí nghiệm thu triển khai Story Data

- [ ] Có `storyManifest.json` và `storyEvents.json` theo schema 2.0.
- [ ] Có JSON Schema hợp lệ cho manifest/event/choice/effects/conditions.
- [ ] Có loader backend kiểm tra schema và khóa đúng storyVersion.
- [ ] Có CLI `story:validate`, chỉ báo thành công khi mọi lỗi nghiêm trọng được xử lý.
- [ ] Có cảnh báo/cơ chế kiểm tra đồ thị không trùng, không chu trình, có kết cục.
- [ ] Có fixture minh họa lựa chọn thường, lựa chọn ẩn, tag, nhánh và ending.
- [ ] Có test thể hiện lỗi transition được rollback nguyên tử.
- [ ] File dữ liệu gốc không xuất hiện ở frontend bundle hoặc public API.
- [ ] Có báo cáo số event, số choice, số ending, event không tới được và vấn đề đã phát hiện.
- [ ] Copilot đã thực sự chạy validator/test và ghi lại kết quả, không chỉ mô tả bằng lời.

## 20. Hướng dẫn giao việc cho GitHub Copilot

Dùng yêu cầu sau **sau khi tài liệu này đã được duyệt**:

> Đọc `README.md`, `docs/01_PROJECT_OVERVIEW.md`, `docs/03_GAME_ENGINE_SPEC.md` và `docs/06_STORY_DATA_SPEC.md`. Chỉ triển khai tầng dữ liệu kịch bản MVP: `story/storyManifest.json`, `story/storyEvents.json` (fixture hợp lệ), JSON Schemas, loader/backend module, script `story:validate` và unit tests. Tuân thủ schema 2.0, không thêm `nextEventRules` hay logic random. Không để file truyện gốc trong frontend/public. Sau khi code, chạy validator và test, báo các lỗi còn lại. Nếu có nội dung `[CẦN CHỐT]` ảnh hưởng trực tiếp đến triển khai, ghi rõ giả định tạm và không biến giả định đó thành luật chính thức.

---

**Nguyên tắc kết luận:** dữ liệu kịch bản mô tả **điều gì xảy ra và lựa chọn dẫn đến đâu**; Game Engine quyết định **khi nào và bằng cách nào hệ quả được áp dụng**. Hai phần phải đồng bộ nhưng không phụ thuộc lẫn nhau ở cấp mã nguồn giao diện.
