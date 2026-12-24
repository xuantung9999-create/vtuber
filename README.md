# Avatar livestream điều khiển bằng khuôn mặt

## Dùng hằng ngày

1. Bấm đúp `start.cmd`. Hai cửa sổ mở ra: **server** và **tracker**.
2. Mở OBS (sau `start.cmd`).
3. Chỉnh trong Chrome: http://127.0.0.1:8787/control
4. Dừng: đóng cả hai cửa sổ.

Mỗi lần bật tracker, hãy chớp mắt và há miệng thật rõ vài lần để nó học khuôn mặt.
Đổi chỗ ngồi hoặc đổi vị trí webcam thì nhìn thẳng và bấm **Hiệu chỉnh**.

## Thêm vào OBS

1. Sources → **+** → **Browser**.
2. URL `http://127.0.0.1:8787/`, Width `1080`, Height `1080`, FPS `60` (bật "Use custom frame rate").
3. Giữ nguyên CSS mặc định. Nền sẽ trong suốt.

Không thêm webcam đang dùng cho tracker làm source trong OBS: hai chương trình sẽ tranh camera.

## Trục trặc

| Hiện tượng | Cách xử lý |
|---|---|
| OBS không hiện avatar | Chạy `start.cmd` trước, rồi bấm **Refresh** ở source. Vẫn không được thì kiểm tra Settings → Advanced → bật tăng tốc phần cứng cho Browser Source |
| "Không thấy mặt" trên trang control | Xem cửa sổ tracker có lỗi không, webcam có đang bị app khác dùng không |
| Cửa sổ server báo không mở được cổng | Đang có một bản khác chạy, đóng nó đi |
| Mắt không nhắm hẳn | Kéo **Ngưỡng nhắm mắt** lên |
| Mắt lim dim khi đang mở | Kéo **Ngưỡng mở mắt** xuống |

## Bám tay

`start.cmd` chạy `trackers/pose/capture.py`: đọc webcam một lần, đưa hình cho OpenSeeFace (mặt) và MediaPipe (vai, khuỷu, cổ tay).

- Khuỷu tay phải nằm trong khung hình webcam, không thì tay avatar hạ xuống.
- Cánh tay và cẳng tay đi theo hướng 3D. Chiều sâu do một webcam đoán nên kém chính xác hơn trái/phải, lên/xuống. Cổ tay và ngón tay chỉ bám khi bàn tay hiện rõ trong hình; ngón chỉ co duỗi, chưa xoè/khép.
- Tắt trong trang control bằng ô **Bám tay**.

Phần nghiêng, xoay thân lấy từ [sunya9/vrm-camera](https://github.com/sunya9/vrm-camera) (MIT), xem `src/shared/arm.ts`.

## Bám chân, hiện toàn thân

Bật ô **Bám chân, hiện toàn thân** trong trang control. Khung hình đổi sang toàn thân; tắt thì về nửa thân trên.

- Webcam phải thấy cả người, từ đầu tới bàn chân. Đặt webcam ngang hông, đừng chúc hay ngửa nhiều, không thì chân bị nghiêng theo.
- Chân nào khuất gối hoặc cổ chân thì chân đó đứng thẳng.
- Bàn chân thấp nhất luôn chạm sàn, nên ngồi xổm thì nhân vật hạ xuống, nhưng nhảy thì không bay lên.
- Phòng tối thì webcam tự giảm fps, nhân vật cử động giật: bật thêm đèn. Cửa sổ tracker in fps thật mỗi 5 giây, nên gần 30.
- Đứng xa thì mặt nhỏ trong hình, mắt và miệng bám kém hơn khi ngồi gần.

## Đổi camera

Liệt kê camera, rồi sửa dòng `set CAMERA=0` trong `start.cmd`:

```powershell
cd vendor\OpenSeeFace
$env:UV_PYTHON_INSTALL_DIR = "$PWD\..\uv-python"
uv run --locked facetracker.py -l 1
```

Để xem các điểm trên mặt khi debug, thêm `-v 3 -P 1` vào dòng chạy tracker.

## Đổi nhân vật

Chép file `.vrm` vào `public/models/`, rồi chọn trong trang control. Kiểm tra giấy phép của model trước khi livestream.

## Cài trên máy mới

Cần Git, uv và Node 24 (`winget install -e --id Git.Git`, `astral-sh.uv`, `OpenJS.NodeJS.24`). Sau đó, trong thư mục dự án:

```powershell
git clone https://github.com/emilianavt/OpenSeeFace vendor/OpenSeeFace
git -C vendor/OpenSeeFace checkout 50c09741897010faad721a218b2bbe14ecad6251
$env:UV_PYTHON_INSTALL_DIR = "$PWD\vendor\uv-python"
cd vendor/OpenSeeFace
uv sync --locked
cd ../../trackers/pose
uv sync --locked
cd ../..
curl.exe -L -o vendor/pose_landmarker_full.task https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task
(Get-FileHash vendor/pose_landmarker_full.task).Hash   # 5134A3AAD27A58B93DA0088D431F366DA362B44E3CCFBE3462B3827A839011B1
curl.exe -L -o vendor/hand_landmarker.task https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
(Get-FileHash vendor/hand_landmarker.task).Hash        # FBC2A30080C3C557093B5DDFC334698132EB341044CCEE322CCF8BCF3607CDE1
npm ci
```

## Cho người sửa code

```powershell
npm test
npm run typecheck
npm run fake                    # tracker giả, không cần webcam
npm run fake -- --pose yawLeft  # giữ một tư thế
```
