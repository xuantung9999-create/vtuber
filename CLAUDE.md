# Avatar livestream điều khiển bằng khuôn mặt

File này là chỉ dẫn bắt buộc cho Claude Code (Sonnet). Đọc hết trước khi làm. Trả lời chủ dự án (Tùng) bằng tiếng Việt, ngắn gọn.

## 1. Mục tiêu

Webcam quay mặt Tùng, một nhân vật VRM 3D cử động theo, và OBS lấy nhân vật đó với nền trong suốt để livestream. Chạy trên Windows.

**Xong khi:**
1. Bấm đúp `start.cmd` là tracker và server cùng chạy.
2. Trong OBS, avatar hiện trên nền trong suốt, quay và nghiêng đầu, chớp mắt, mở miệng theo mặt thật.
3. Che mặt hoặc rời khỏi khung hình thì avatar từ từ về tư thế nghỉ, không đơ và không giật. Quay lại thì bám tiếp.
4. Chạy liên tục 60 phút cùng OBS mà không crash, độ trễ không tăng dần.

**Ngoài phạm vi bản đầu:** tay và thân người, hướng nhìn của mắt, biểu cảm vui/buồn, lip sync bằng micro, đổi nhân vật trên giao diện, đóng gói `.exe`, Unity, train lại model. Không tự thêm. Thấy đáng làm thì ghi vào `IDEAS.md`.

## 2. Kiến trúc

```
webcam -> facetracker.py --UDP 11573--> server Node --WebSocket--> trang web Three.js -> OBS
          (OpenSeeFace)                 127.0.0.1:8787             /  và  /control
```

- `/`: chỉ có avatar, nền trong suốt. OBS mở trang này.
- `/control`: trạng thái tracker, nút hiệu chỉnh, các thanh độ nhạy. Tùng mở trong Chrome.
- Server giữ cấu hình trong `config.json` và gửi cho cả hai trang. Không dùng `localStorage`, vì OBS và Chrome không dùng chung bộ nhớ đó.

```
CLAUDE.md  start.cmd  README.md  config.json
vendor/OpenSeeFace/     clone, không commit, không sửa
src/shared/             parser gói tin, đổi hệ trục, làm mượt (hàm thuần, có test)
src/server/             nhận UDP, phục vụ web, WebSocket
src/web/                trang avatar, trang control
public/models/          file .vrm
tools/fake-tracker.ts   gửi gói tin giả để test khi không có webcam
tests/
```

**Dữ liệu server gửi sang web** (một kiểu duy nhất, định nghĩa trong `src/shared`):

```ts
type FaceState = {
  seq: number                                  // tăng dần, bỏ gói cũ hơn
  tracking: boolean                            // false khi mất mặt
  head: [number, number, number, number]       // sau hiệu chỉnh, CHƯA soi gương
  offset: [number, number]                     // dx, dy sau hiệu chỉnh, CHƯA soi gương
  eyeOpenLeft: number; eyeOpenRight: number    // của người thật, 0..1
  mouthOpen: number                            // 0..1
}
```

Soi gương và khác biệt giữa VRM 0.x với 1.0 chỉ xử lý ở **một** hàm phía web. Phần điều khiển avatar cũng chỉ có một bản, `/` và `/control` dùng chung.

## 3. Phiên bản

| Thành phần | Phiên bản |
|---|---|
| OpenSeeFace | commit `50c09741897010faad721a218b2bbe14ecad6251` |
| Python | 3.9, do `uv` quản lý. Repo yêu cầu đúng `==3.9.*` |
| Node | 22.12 trở lên trong nhánh 22, hoặc nhánh 24 |
| three, @types/three | 0.187.0 |
| @pixiv/three-vrm | 3.6.1 |
| ws | 8.23.2 |
| vite / typescript / vitest / tsx | 8.4.4 / 7.0.2 / 5.1.2 / 4.23.16 |

Được thêm `@types/ws` và `@types/node`. Ghim đúng phiên bản và commit lockfile. Các gói web ở trên đã được cài, typecheck và build thử cùng nhau trên Linux.

Lệnh cài tracker:

```
git clone https://github.com/emilianavt/OpenSeeFace vendor/OpenSeeFace
git -C vendor/OpenSeeFace checkout 50c09741897010faad721a218b2bbe14ecad6251
cd vendor/OpenSeeFace
uv sync --locked
uv run --locked facetracker.py -l 1
```

Lệnh cuối liệt kê camera. Chạy thật, thay `0` bằng số camera:

```
uv run --locked facetracker.py -c 0 -W 640 -H 360 -F 30 -m 1 --model 3 -s 1
```

Thêm `-v 3 -P 1` để hiện cửa sổ xem các điểm trên mặt. Chỉ dùng khi debug.

**Nhân vật mẫu:** `VRM1_Constraint_Twist_Sample.vrm` của pixiv (VRM 1.0). Metadata trong file cho phép mọi người dùng, dùng thương mại, phân phối lại, không bắt buộc ghi nguồn.

- URL: `https://raw.githubusercontent.com/pixiv/three-vrm/52e006029a3180f004a3fcbcdbfe2cb8ee193d89/packages/three-vrm/examples/models/VRM1_Constraint_Twist_Sample.vrm`
- SHA-256: `12c2b97e95e700783a6a550dc0eee2d7880aeedccef9ae67bc4c5a2f0f2631a2`. Sai hash thì dừng.

**Nhân vật thứ hai, để test định dạng VRM 0.x:** `AvatarSample_A` của VRoid Project. Metadata cho phép dùng thương mại và phân phối lại, không bắt buộc ghi nguồn.

- URL: `https://raw.githubusercontent.com/xianfei/SysMocap/cc635b5927677e6530f1b725e9b97dbe7f6405c1/models/SampleA.vrm`
- SHA-256: `82754e287e0b26b5d7a1fd223ed0fd5debcabed81f36549fb2c16b201f3e5ca9`

`config.json` có trường `model` để chọn file trong `public/models/`.

## 4. Dữ kiện kỹ thuật đã kiểm chứng

Các điểm dưới đây lấy từ source và chạy thử ở đúng commit trên. Dùng thẳng, đừng đoán lại.

### 4.1 Gói UDP

Little-endian, không padding, **1785 byte cho mỗi khuôn mặt**. Nhiều mặt thì nối tiếp nhau. Bỏ gói nếu độ dài bằng 0 hoặc không chia hết cho 1785.

| Offset | Kiểu | Nội dung |
|---|---|---|
| 0 | f64 | thời gian, giây Unix |
| 8 | i32 | id khuôn mặt |
| 12, 16 | f32 | rộng, cao của hình |
| 20, 24 | f32 | độ mở mắt **phải**, rồi mắt **trái** (1 mở, 0 nhắm) |
| 28 | u8 | 1 nếu tính được tư thế 3D |
| 29 | f32 | sai số khớp 3D |
| 33 | f32 x4 | quaternion x, y, z, w |
| 49 | f32 x3 | góc Euler, độ (không dùng) |
| 61 | f32 x3 | vị trí |
| 73 | f32 x68 | độ tin cậy từng điểm |
| 345 | f32 x136 | 68 điểm 2D, mỗi điểm x rồi y, pixel |
| 889 | f32 x210 | 70 điểm 3D |
| 1729 | f32 x14 | đặc trưng, theo thứ tự dưới |

14 đặc trưng: `eye_l, eye_r, eyebrow_steepness_l, eyebrow_updown_l, eyebrow_quirk_l, eyebrow_steepness_r, eyebrow_updown_r, eyebrow_quirk_r, mouth_corner_updown_l, mouth_corner_inout_l, mouth_corner_updown_r, mouth_corner_inout_r, mouth_open, mouth_wide`.

"Trái" và "phải" là của người thật, không phải bên trái hay phải màn hình.

### 4.2 Những bẫy dễ dính

- **Mất mặt thì tracker không gửi gì cả.** Server phải tự phát hiện bằng thời gian chờ (mặc định 500 ms).
- **Quaternion lúc nhìn thẳng không phải identity.** Nó gần `(0.7, 0.7, 0, 0)`, và là nghịch đảo của phép xoay chuẩn. Bắt buộc có bước hiệu chỉnh.
- **Các đặc trưng tự học theo người dùng.** Mới bật thì mắt luôn là 1 và miệng luôn là 0, cho tới khi người dùng chớp mắt và mở miệng đủ rõ. Đây không phải bug. `/control` phải nhắc Tùng chớp mắt và há miệng vài lần.
- **Đặc trưng có thể âm** (khoảng -1 đến 1, 0 là mức trung vị). Miệng dùng `clamp(mouth_open, 0, 1)`.
- **Vị trí có độ lệch cố định** dù mặt ở giữa hình. Chỉ dùng hiệu so với lúc hiệu chỉnh.

### 4.3 Đổi góc đầu sang Three.js

Với avatar VRM 1.0 nhìn về +Z, camera Three.js đặt ở phía +Z. `q` là quaternion trong gói, `q0` là giá trị lúc hiệu chỉnh:

```
d      = conjugate(q) * q0                  // Three: q.clone().conjugate().multiply(q0)
head   = (  d.y, -d.x,  d.z, d.w )          // không soi gương
mirror = ( head.x, -head.y, -head.z, head.w )

dx = -(t.y - t0.y)    // sang phải của khung hình; soi gương thì đổi dấu
dy =   t.x - t0.x     // lên trên
```

Test bắt buộc, dùng số đo thật (ảnh thứ hai là ảnh đầu xoay 8 độ ngược chiều kim đồng hồ):

```
q0 = (0.599, 0.777, 0.049, -0.188)
q  = (0.539, 0.822, 0.049, -0.179)
head, dạng vector xoay tính bằng độ: khoảng (1.4, 0.9, 8.5), sai số cho phép 0.5
q = q0 -> identity
```

Sửa ngày 2026-12-21: bản trước đảo dấu x, y. Đo trên mặt thật (705 khung, so góc đầu với vị trí mũi, tương quan -0.93 ở cả trái/phải lẫn ngẩng/cúi). Ảnh dùng kiểm chứng trước đó chỉ có đầu nghiêng nên không lộ lỗi.

`fake-tracker.ts` cần phép ngược lại, để tạo gói từ một góc đầu `h` (không soi gương):

```
q = q0 * conjugate( (-h.y, h.x, h.z, h.w) )
```

Mặc định **soi gương**. Khi soi gương phải đổi cả mắt: mắt phải của người điều khiển `blinkLeft` của avatar và ngược lại.

### 4.4 Điều khiển VRM

- Xoay đầu qua `vrm.humanoid.getNormalizedBoneNode(...)`. Chia góc khoảng 70% cho `head`, 30% cho `neck`.
- Expression: `blinkLeft`, `blinkRight`, `aa`. Cả hai model mẫu có đủ. Model khác thiếu `blinkLeft`/`blinkRight` thì dùng `blink` với giá trị trung bình hai mắt; thiếu `aa` thì báo trên `/control`.
- Dùng tên xương và expression chuẩn của `@pixiv/three-vrm`. Thư viện tự đổi tên cũ của VRM 0.x.
- Model mặc định đứng chữ T. Hạ tay bằng `leftUpperArm.rotation.z` khoảng -1.2 và `rightUpperArm.rotation.z` khoảng +1.2, rồi nhìn hình để chỉnh.
- Gọi `vrm.update(delta)` mỗi frame, sau khi đặt xương và expression.
- Khung hình nửa thân trên. Renderer bật `alpha: true`, clear alpha bằng 0, `html` và `body` trong suốt.
- Khung hình tính từ vị trí thật của xương `head` sau khi tải model, không ghi cứng chiều cao, để đổi nhân vật không bị lệch.
- `setPixelRatio(1)` trên trang `/`: OBS đã quy định kích thước, vẽ lớn hơn chỉ tốn GPU.

**Hỗ trợ cả VRM 0.x và 1.0.** Kiểm tra `vrm.meta.metaVersion === '0'`. Với VRM 0.x:

```
VRMUtils.rotateVRM0(vrm)                          // quay mặt về +Z
xoay của mọi xương: (x, y, z, w) -> (-x, y, -z, w)  // áp dụng SAU bước soi gương
```

Vì vậy góc hạ tay cũng đổi dấu: trái +1.2, phải -1.2. Mắt và miệng không đổi.

**Ngay sau khi tải model:**
- `VRMUtils.removeUnnecessaryVertices(gltf.scene)` rồi `VRMUtils.combineSkeletons(gltf.scene)`. Không dùng `removeUnnecessaryJoints`, hàm này đã bị đánh dấu bỏ.
- Đặt `frustumCulled = false` cho mọi `SkinnedMesh`. Thiếu bước này, quần áo có thể biến mất khi nhân vật cử động. SysMocap từng dính lỗi này (issue 76).

### 4.5 Chuyển động

- Tracker gửi khoảng 30 lần/giây, web vẽ 60 fps. Trong vòng lặp vẽ, nội suy bằng `1 - exp(-k * delta)`, không dùng hệ số cố định mỗi frame.
- Mắt và miệng cần phản ứng nhanh hơn đầu.
- Giới hạn `delta` tối đa 0.1 giây trước khi gọi `vrm.update`. Trang bị ẩn rồi hiện lại sẽ có delta rất lớn, làm tóc và váy văng loạn.
- **Mắt phải nhắm được hẳn.** Tín hiệu hiếm khi về đúng 0, nên dùng hai ngưỡng: dưới `eyeClosed` (mặc định 0.2) là nhắm hẳn, trên `eyeOpen` (mặc định 0.8) là mở hẳn, ở giữa thì nội suy. Chỉnh được trên `/control`.
- **Hai mắt gần giống nhau thì cho chớp cùng nhau** (chênh dưới 0.2: lấy trung bình). Khi đầu quay ngang quá 25 độ, mắt ở phía xa không đáng tin: dùng giá trị mắt gần camera cho cả hai.
- Giới hạn góc đầu: ngang 45 độ, dọc 30 độ, nghiêng 30 độ.
- Bỏ khung có byte thành công bằng 0, có NaN hoặc Infinity.
- Chỉ giữ trạng thái mới nhất, không xếp hàng gói cũ. Xếp hàng sẽ làm trễ tăng dần.
- Mất mặt: về tư thế nghỉ trong khoảng 1 giây, có thở nhẹ và tự chớp mắt.

### 4.6 OBS

- Thêm Browser Source, URL `http://127.0.0.1:8787/`, kích thước 1080x1080, FPS 60. Giữ CSS mặc định của OBS.
- Trang phải tự nối lại WebSocket. Nếu OBS mở trước server thì trang không tải được: ghi trong README là chạy `start.cmd` trước, hoặc bấm Refresh ở source.
- Không thấy avatar thì kiểm tra tăng tốc phần cứng cho Browser Source trong cài đặt OBS.
- OBS và tracker có thể tranh webcam. Không thêm webcam đó làm source trong OBS khi tracker đang chạy.

## 5. Các bước làm

Làm lần lượt. Cuối mỗi bước: chạy kiểm tra, commit, báo kết quả. **Các bước có dấu [DỪNG] phải chờ Tùng xác nhận mới đi tiếp.**

1. **Kiểm tra máy.** Xem đã có git, uv, Node đúng phiên bản chưa. Thiếu gì thì hỏi trước khi cài.
2. **Chạy tracker gốc. [DỪNG]** Cài theo mục 3, liệt kê camera, hỏi Tùng dùng camera nào rồi mới bật. Xong khi Tùng thấy các điểm bám đúng trên mặt mình.
3. **Parser và phép đổi trục.** Viết test trước. Phải có: gói 1785 byte, gói hai mặt, gói sai độ dài, NaN, và test số ở mục 4.3.
4. **Server và tracker giả.** `fake-tracker.ts` gửi đúng định dạng: quay đầu ba trục, chớp từng mắt, mở miệng, và ngừng gửi 3 giây. Có chế độ giữ nguyên từng tư thế để chụp màn hình.
5. **Avatar với tracker giả. [DỪNG]** Chụp màn hình từng tư thế ở mục 6 với **cả hai model**, tự đối chiếu chiều, rồi nhờ Tùng xem.
6. **Nối mặt thật, hiệu chỉnh. [DỪNG]** Tùng thử theo danh sách ở mục 6.
7. **OBS, `start.cmd`, README. [DỪNG]** `start.cmd` mở hai cửa sổ, một cho tracker, một cho server. Đóng cửa sổ là dừng.
8. **Chạy bền 60 phút.** Ghi RAM, CPU của từng tiến trình, số gói mỗi giây ở phút 1, 30, 60.

## 6. Danh sách kiểm tra với mặt thật

Khi đang soi gương:

| Tùng làm | Avatar phải |
|---|---|
| Quay đầu sang trái mình | quay về phía trái màn hình |
| Nghiêng đầu về vai trái | nghiêng về phía trái màn hình |
| Ngẩng lên, cúi xuống | ngẩng, cúi đúng chiều |
| Nhắm riêng mắt trái | nhắm con mắt nằm bên trái màn hình |
| Há miệng | há miệng, ngậm lại thì khép hẳn |
| Che mặt 5 giây | về tư thế nghỉ, rồi bám lại khi bỏ tay |

Sai chiều thì tìm xem mục 4.3 bị làm khác ở đâu. Không thử đổi dấu ngẫu nhiên cho tới khi trông đúng.

## 7. Giới hạn

**Không được:**
- Sửa file trong `vendor/OpenSeeFace`, hay nâng `numpy`, `onnxruntime`, `opencv` của nó.
- Đổi kiến trúc, đổi thư viện, hoặc thay OpenSeeFace bằng MediaPipe hay thứ khác.
- Thêm thư viện ngoài mục 3.
- Mở server ra mạng. Chỉ bind `127.0.0.1`, và kiểm tra cả `Host` lẫn `Origin` cho HTTP và WebSocket: chỉ nhận `127.0.0.1:8787` và `localhost:8787` (Origin được phép vắng với HTTP thường).
- Lưu, commit hoặc gửi đi hình hay video từ webcam. Không gọi dịch vụ ngoài khi chạy.
- Tải model VRM ngoài hai file ở mục 3. Các model khác trong SysMocap có file cấm phân phối lại hoặc cấm dùng thương mại.
- Chép code từ SysMocap (xem mục 10).
- `git push`, tạo repo từ xa, xóa file ngoài thư mục dự án, sửa registry, PATH, firewall hay driver.
- Xóa hoặc nới test để cho qua. Không nói "đã chạy được" nếu chưa chạy.

**Phải dừng và hỏi Tùng khi:**
- Cần cài phần mềm vào máy hoặc cần quyền admin.
- Cần bật webcam lần đầu, hoặc có nhiều camera.
- Một dữ kiện ở mục 4 không khớp với thực tế. Nêu bằng chứng, đừng âm thầm sửa.
- Cùng một lỗi đã thử 3 cách khác nhau mà chưa xong. Báo đã thử gì, kết quả ra sao, đề xuất gì.
- Yêu cầu chưa rõ và lựa chọn sẽ làm thay đổi thứ Tùng nhìn thấy.

Khi hỏi: một câu mỗi lần, kèm 2-3 lựa chọn và lựa chọn đề xuất. Chi tiết code nhỏ thì tự quyết và ghi lại trong báo cáo.

**Cách viết code:** TypeScript strict, không `any` trong `src/shared`. Phần toán và parser là hàm thuần, tách khỏi Three.js scene và mạng. Không làm lớp trừu tượng cho nhu cầu chưa có.

## 8. Mẫu báo cáo cuối mỗi bước

```
Bước N: xong / chưa xong
Đã kiểm tra: lệnh đã chạy và kết quả thật
Chưa kiểm tra được: ...
Tự quyết: ...
Cần Tùng: ...
```

## 9. Mức độ kiểm chứng

**Đã thử:** tracker chạy trên Linux với ảnh tĩnh. Công thức mục 4.3 và 4.4 đã dựng hình trong Chromium với cả hai model: quay, nghiêng, ngẩng, nhắm mắt trái và há miệng đều đúng chiều như bảng mục 6.

**Chưa thử:** webcam trên Windows, chớp mắt và mở miệng trên video thật, hiển thị trong OBS, chạy dài. Các ngưỡng ở mục 4.5 là giá trị khởi đầu, cần chỉnh với mặt thật. Kiểm tra sớm các điểm này.

## 10. Tham khảo: SysMocap

`https://github.com/xianfei/SysMocap`, commit `cc635b5927677e6530f1b725e9b97dbe7f6405c1`. App Electron làm việc tương tự bằng MediaPipe Holistic, có thêm tay và thân người. **Chỉ đọc để hiểu cách làm, không chép code:** file nguồn theo MPL 2.0, file chép sang phải giữ giấy phép đó.

Nên xem:
- `src/render/avatarRenderer.js`: tải VRM, xoay xương, mắt và miệng.
- `webserv/public/vrmRig.js`: bỏ qua giá trị NaN, sửa lỗi mất quần áo.
- `webserv/server.js`: kiểm tra `Host` và `Origin`.

Không làm theo:
- Nội suy hệ số cố định 0.3 mỗi frame. Tốc độ chuyển động sẽ đổi theo fps.
- Chiều cao camera ghi cứng.
- Hai bản code điều khiển avatar riêng cho app và cho OBS.
- Electron, chứng chỉ SSL đi kèm repo, mở ra mạng LAN.

Phép đổi trục của SysMocap dành cho dữ liệu Kalidokit, **không** dùng được cho gói OpenSeeFace. Luôn theo mục 4.3.
