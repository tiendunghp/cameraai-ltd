# CameraAi.LTD — Pro Camera meets AI Studio (for iPhone)

Ứng dụng chụp ảnh, quay video và hậu kỳ **AI Studio** thiết kế theo triết lý **Thumb-Zone First (Thao tác 1 tay tối ưu)** nhằm thay thế ứng dụng Camera mặc định trên mọi đời iPhone.

Dự án bao gồm **2 phiên bản hoàn chỉnh**:
1. **`web-pwa/`** — Phiên bản **iPhone PWA / Web App** (React + TypeScript + WebGL2 + Geolocation + Web Speech API): chạy ngay trên máy Windows và cài trực tiếp lên màn hình chính iPhone qua Safari (`Share -> Add to Home Screen`) để dùng camera thật.
2. **`ios-native/`** — Mã nguồn **iOS Native chuẩn Xcode** (Swift / SwiftUI / Metal 60fps / AVFoundation / CoreLocation / CoreMotion / Vision / CoreImage / AppIntents): hỗ trợ mở nhanh từ Action Button & Lock Screen, chụp ProRAW 48MP, quay Apple Log, và biên dịch trên macOS Xcode hoặc GitHub Actions CI.

---

## Tính năng nổi bật

### 1. Chụp ảnh & Quay video (Camera Viewfinder — Thumb-Zone First)
- **Giả lập màu theo hãng máy ảnh theo thời gian thực (Live Real-Time Preview trên khung ngắm)**:
  - **Natural Look**: Tắt làm nét quá đà (oversharpening/Smart HDR), giữ hạt phim và chuyển màu tự nhiên.
  - **Fujifilm**: `Classic Chrome`, `PROVIA / Std`, `Velvia / Vivid`, `Classic Neg`, `ETERNA Cinema`, `ACROS +R`.
  - **Canon**: `Canon Portrait`, `Canon Landscape`, `Canon Faithful`, `Canon CineStyle`.
  - **Sony**: `Sony Look FL`, `Sony Look IN`, `Sony S-Cinetone`, `Sony Look VV`.
  - **Nikon**: `Rich Tone Portrait`, `Nikon Vivid`, `Nikon Dream`, `Nikon Morning`.
  - **Film Lab**: `Kodak Portra 400`, `Ricoh GR Positive`, `Cine Teal & Orange`.
- **Hiển thị & Gắn dấu Vị trí (Tọa độ GPS), Địa điểm & Ngày giờ trực tiếp khi chụp**:
  - Hỗ trợ 3 kiểu dấu ảnh: `Glass HUD`, `Film Quartz` (chữ cam kiểu máy film), `Studio Bar` (viền studio kèm tên hãng giả lập & thông số EXIF).
- **Điều khiển 1 tay & Pro Manual (`M`)**:
  - Chạm để khóa nét + kéo dọc chỉnh EV; vuốt ngang giữa khung ngắm để chuyển nhanh bộ màu giả lập.
  - Dải tiêu cự thích ứng theo đời iPhone (`0.5 | 1x | 2x | 5x`) + bánh xe zoom tiêu cự lẻ (`24mm`, `35mm`, `50mm`, `85mm`, `120mm`).
  - Bánh xe chỉnh tay `Shutter Speed | ISO | WB | EV | Focus Peaking (báo nét tay)`.
  - Chế độ `VIDEO` (Live LUT + Audio Focus), `PHOTO`, `PRO RAW`, `LONG EXP` (gộp khung hình phơi sáng dài AI), và `AI STUDIO`.
- **AI Composition Guide & Electronic Level**: Thước thủy điện tử và khung gợi ý tỷ lệ vàng trực tiếp.
- **UX Cao cấp**: Phản hồi xúc giác phân cấp (Haptics), tự động ẩn HUD khi kéo thanh trượt, và **chế độ thuận tay trái (Left-Handed)**.

### 2. Chỉnh sửa ảnh bằng AI (AI Studio Editor)
- **Voice-to-Edit**: Bấm Micro để nói hoặc gõ tiếng Việt/Anh (VD: *"Ấm kiểu chiều hoàng hôn"*, *"Màu Fujifilm Classic Chrome"*, *"Đánh sáng từ bên trái"*, *"Xóa người phía sau"*).
- **AI Magic 1 chạm**: `Auto Enhance`, `Magic Eraser` (tô lên vật thể thừa để xóa), `Expand` (mở rộng viền ảnh), `Relight 3D` (kéo quả cầu ánh sáng 3D ảo trên ảnh), `Denoise & Upscale`.
- **LOOKS / ADJUST / RETOUCH**: Đổi bộ màu hãng máy ảnh với thanh cường độ `0–100%`, thanh trượt Ruler Dial rung nhẹ, làm mịn da tự nhiên, và giữ ảnh để so sánh **Before / After**.
- **On-device 100% + Tùy chọn Cloud API**: Chạy ngay không cần API key; có sẵn ô cấu hình **Gemini API / OpenAI API** trong phần Cài đặt.

---

## Cách chạy bản Web / iPhone PWA ngay trên Windows

```powershell
cd e:\Antigravity\CAMERA-LTD\web-pwa
npm install
npm run dev
```

- Mở trình duyệt trên Windows tại: `http://localhost:5173`
- Để mở camera thật trên iPhone cùng mạng Wi-Fi (iOS Safari yêu cầu HTTPS cho Camera & GPS qua mạng LAN), có thể dùng tunnel như Cloudflare Tunnel / ngrok trỏ về cổng `5173`, sau đó bấm **Share -> Add to Home Screen** trên Safari iPhone để dùng toàn màn hình như app Native.

---

## Cách mở & build bản iOS Native trên Xcode (macOS)

```bash
cd ios-native
brew install xcodegen
xcodegen generate
open CameraAiLTD.xcodeproj
```

Hoặc đẩy lên GitHub để workflow `.github/workflows/ios-build.yml` tự động sinh project và kiểm tra biên dịch trên runner `macos-15`.
