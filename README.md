# Giám sát mục tiêu

Một hệ **chỉ để quan sát**. Nó tổng hợp nhiều mục tiêu thành một dashboard màu để biết nên chú ý gì.
Muốn xử lý thì bấm tên mục tiêu để sang nơi làm việc thật. Hệ này không can thiệp vào nơi làm việc.

```
Nguồn (chỉ đọc) ─► Importer ─► Sự kiện chuẩn ─► Lõi đánh giá ─► Dashboard (chỉ xem)
```

## Nguyên tắc

1. **Chỉ quan sát.** Importer chỉ đọc nguồn, không bao giờ ghi ngược lại.
2. **Màu luôn do lõi tính** từ sự kiện + cấu hình. Không importer, API hay agent nào được đặt màu.
3. **Chấm điểm tự động là mặc định.** Nhập tay (`trust: self`) chỉ là dự phòng và được đánh dấu "tự khai".
4. **Giám sát cả importer.** Importer lỗi hoặc dữ liệu cũ thì hiện "mất tín hiệu" và màu đóng băng tại lần lấy dữ liệu cuối, không phạt oan.
5. **Mọi thay đổi cấu hình đều ghi nhật ký** (bảng `goal_audit`). Hạ chuẩn để widget xanh lên sẽ để lại dấu vết.

## Chạy

```powershell
npm install
npm run demo     # (tuỳ chọn) tạo 6 mục tiêu demo
npm start        # http://127.0.0.1:4400
```

Muốn mở từ điện thoại trong mạng nội bộ: `$env:HOST="0.0.0.0"; npm start`. Lưu ý là hiện **chưa có đăng nhập**.

Dòng lệnh:

```powershell
npm run check                                     # kiểm tra cấu hình mọi mục tiêu
node src/cli.js status                            # tóm tắt màu
node src/cli.js run <goal|all> [--dry]            # chạy importer (--dry: xem trước, không ghi)
node src/cli.js log <goal> <action> [value] [--score n] [--at "YYYY-MM-DD HH:mm"] [--note "..."]
npm test
```

Xoá demo: xoá `goals/demo-*.yaml`, thư mục `samples/` và `data/monitor.db`.

## Triển khai trên leco

- Thư mục: `~/giam-sat-muc-tieu`, container Docker `giam-sat-muc-tieu` (image `node:22-alpine`, mã nguồn gắn thẳng vào container)
- Lắng nghe `10.7.0.21:4400` (IP WireGuard). Tên miền `db2.nvlit.asia` đi qua nginx trên SVR12 → WireGuard → leco.
- Đăng nhập: tài khoản và mật khẩu nằm trong `~/giam-sat-muc-tieu/.env` trên leco (`DASH_USER`, `DASH_PASS`)
- Cập nhật code từ máy Windows: `bash scripts/deploy-leco.sh` (Git Bash). Sửa `goals/*.yaml` trên leco thì có hiệu lực ngay, không cần khởi động lại.
- Docker trên leco đã hết dải mạng cho network riêng, nên compose dùng `network_mode: bridge`.

## Ba chỉ số của mỗi widget

| Chỉ số | Cách tính |
|---|---|
| **Duy trì** | Nhịp hiện tại đạt `min` thì xanh. Nếu chưa, đếm số nhịp đã đóng bị lỡ liên tiếp: ≥`yellow_after` (1) vàng, ≥`red_after` (2) đỏ, ≥`grey_after` (4) xám. Ngày tạm dừng không tính là lỡ. |
| **Hiệu quả** | Trung bình `min(giá trị / target, 1)` của các nhịp đã đóng *có hoạt động* trong cửa sổ gần nhất (14 ngày / 8 tuần / 6 tháng). ≥90% xanh, ≥60% vàng, thấp hơn là đỏ. |
| **Phụ trách** | `owner` (chủ trì), `assignee` (thực hiện), `guide` (hướng dẫn). Thiếu hướng dẫn sẽ bị cảnh báo. |

Ghép hai trục đầu cho ra lời chẩn đoán: *làm cho có*, *làm tốt nhưng không đều*, *xem lại mục tiêu*, *cần quyết định*.

Màu mục tiêu lấy theo hành động tệ nhất. "Sắp rớt màu" bật lên khi đã trôi qua 75% nhịp mà chưa đạt.

## Thêm mục tiêu

Các ngưỡng `yellow_after`, `red_after`, `grey_after` là quy tắc riêng của từng mục tiêu. Ví dụ đặt vàng và đỏ cùng bằng `1` thì kỳ lỡ đầu tiên chuyển thẳng đỏ. Nhịp đầu chưa đến hạn và chưa có bằng chứng đạt có trạng thái chờ; chỉ tính sự kiện đã xảy ra tại mốc đánh giá. Khi importer báo lỗi, bộ chấm giữ mốc đánh giá ở lần đọc thành công gần nhất và hiển thị trạng thái nguồn riêng. Mốc này là giờ chạy importer thành công, chưa phải xác nhận nguồn đã cấp đủ dữ liệu tới thời điểm đó.

Tạo `goals/<id>.yaml`. Tên file phải trùng `id`; file bắt đầu bằng `_` sẽ bị bỏ qua. Ví dụ đầy đủ:

```yaml
id: chay-bo
name: Chạy bộ buổi sáng
role: Bản thân · Sức khoẻ        # nhóm trên dashboard
owner: Tôi                       # chủ trì
assignee: Tôi                    # thực hiện (tuỳ chọn)
guide: https://...               # hướng dẫn / SOP (tuỳ chọn, nên có)
workplace: https://...           # nơi làm việc thật (tuỳ chọn)
start: 2026-12-01
actions:
  - id: chay
    name: Chạy bộ
    period: day                  # day | week | month
    aggregate: sum               # count | sum | max | avg
    field: value                 # value | score (bỏ qua khi count)
    min: 1                       # đạt mới tính là CÓ duy trì
    target: 2                    # đạt mới tính là HIỆU QUẢ
    unit: km
thresholds:                      # tuỳ chọn
  yellow_after: 1
  red_after: 2
  grey_after: 4
  effect_green: 0.9
  effect_yellow: 0.6
  at_risk: 0.75
paused:                          # tuỳ chọn
  - { from: 2026-12-20, to: 2026-12-27, reason: Đi công tác }
importer:                        # bỏ trống = nhập tay
  type: csv                      # tên file trong importers/
  every: 15m                     # chu kỳ chạy
  stale_after: 1h                # quá lâu không lấy được dữ liệu thì mất tín hiệu (mặc định 3 × every)
  params: { file: data/chay.csv, action: chay, value_column: km }
```

Sau khi thêm, chạy `npm run check`, rồi `node src/cli.js run <id> --dry` để xem trước.

## Viết importer mới

Sao chép [importers/_template.js](importers/_template.js) thành `importers/<ten>.js`. Hợp đồng sự kiện nằm trong [src/schema.js](src/schema.js).

Importer có sẵn:
- `csv`: mỗi dòng là một lần thực hiện (cột ngày, giá trị, điểm, ghi chú…)
- `folder`: mỗi file khớp mẫu là một lần thực hiện (báo cáo, biên bản, tờ khai). Dùng được với ổ mạng.

Nguồn muốn tự đẩy dữ liệu vào thì dùng `POST /api/goals/<id>/events`. Sự kiện đi qua đường này được đánh dấu tự khai.

## Cấu trúc

| Đường dẫn | Vai trò |
|---|---|
| `src/schema.js` | Hai hợp đồng chuẩn: cấu hình mục tiêu, sự kiện |
| `src/evaluate.js` | Luật đánh giá chung |
| `src/store.js` | SQLite: sự kiện, nhịp tim importer, nhật ký cấu hình |
| `src/runner.js` | Chạy importer theo lịch |
| `src/core.js` | Lõi dùng chung cho web, CLI và MCP sau này |
| `src/server.js`, `public/` | Dashboard + API |
| `src/cli.js` | Dòng lệnh |
| `importers/` | Importer theo nguồn |
| `goals/` | Cấu hình mục tiêu |
| `data/monitor.db` | Dữ liệu |
