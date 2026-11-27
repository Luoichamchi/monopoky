# CLAUDE.md

Cờ cá ngựa anime: TypeScript, Vite client, Node + Socket.IO server. Xem README.md để biết cách chạy và cấu trúc thư mục.

## Quy tắc

### 1. Logic và đồ hoạ phải tách biệt

Luật chơi chỉ nằm ở một chỗ. Phần hiển thị (ngựa, hiệu ứng, âm thanh, UI) chỉ **đọc** trạng thái và **phát lại** sự kiện.

- `src/core/`, `src/ai/`, `src/session.ts`, `src/protocol.ts`, `src/server/` không được import gì từ `src/client/`, `three`, `animejs`, DOM hay Web Audio.
- Luật mới (ô, thẻ, hiệu ứng như đóng băng, khiên…) viết trong `src/core/` và có test trong `test/`. Mọi thay đổi trạng thái đều sinh ra `GameEvent` (khai báo trong `src/core/types.ts`).
- `src/client/` chỉ làm các việc sau:
  - nhận `GameState` qua `sync()` và `GameEvent` qua `animate()`;
  - hỏi `legalActions()` / `target()` để biết người chơi được bấm gì;
  - gửi `Action` đi.
- Client không tự tính luật và không tự sửa `GameState`, kể cả để "hiển thị cho kịp". Nếu UI cần thông tin thì engine phải phát thêm event.
- Renderer (`render/`, `render3d/`) chỉ vẽ và tạo hiệu ứng hình. Âm thanh (`audio/`) được phát từ `ui/game.ts` theo event, không phát trong renderer.
- Một hiệu ứng mới phải có mặt ở mọi renderer: `render/board-view.ts` (2D) và `render3d/board3d.ts` (3D).
- Chuyển động xúc xắc (giữ để lắc, quăng, lăn chậm dần) nằm ở `src/client/dice/` và dùng chung cho mọi skin xúc xắc (`render/dice.ts`, `render3d/dice3d.ts`). Skin chỉ vẽ `Pose`. Mặt xúc xắc vẫn do engine quyết định; cú quăng (`Toss`) chỉ đi kèm action/event để mọi máy phát lại giống nhau.
- `session.ts` được phép biết thời lượng hoạt ảnh (`TIMING`, `animMs`), vì server cần chờ client diễn xong mới cho bot đi tiếp. Không đưa thêm thứ gì khác về đồ hoạ vào đây.

### 2. Model 3D làm trong Blender

- Xuất `.glb` vào `public/models/` rồi chạy `npm run models` (nén meshopt). Avatar (`public/models/avatars/`) là bản gốc; game dùng bản thép SS316 trong `public/models/avatars-steel/`, nên sau khi xuất lại avatar phải chạy thêm `npm run steel`. Code không được giả định toạ độ đỉnh là số thực hay node có transform gốc: đặt vị trí/kích thước node **tương đối** so với giá trị lúc nạp, đọc đỉnh bằng `getX/getY/getZ`.
- Bàn Tinh bàn Thiên Mã được gộp mesh lúc nạp (`render3d/merge.ts`): mesh cùng vật liệu và cùng ghế thành một lần vẽ. Những object game thay đổi riêng phải giữ tên đúng để không bị gộp: `cell_<ô>`, `stable_<ghế>_floor|glow|rim`, `hub_flag`; cha `stable_<ghế>` / `lane_<ghế>` quyết định ghế của mesh. Muốn làm động một chi tiết mới thì thêm tên của nó vào `KEEP` trong `drawAtlas`.
