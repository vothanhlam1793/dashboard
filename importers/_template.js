// MẪU IMPORTER — sao chép thành importers/<ten-nguon>.js rồi sửa.
//
// Quy tắc:
//  1. Chỉ ĐỌC nguồn. Không bao giờ ghi ngược vào hệ thống làm việc.
//  2. Không tự tính màu. Chỉ trả về sự kiện theo chuẩn (xem src/schema.js -> EventSchema).
//  3. source_ref phải ỔN ĐỊNH và DUY NHẤT trong nguồn (mã bản ghi, đường dẫn file...),
//     để chạy lại nhiều lần không bị nhân đôi.
//  4. Lỗi thì cứ throw — hệ thống sẽ ghi nhịp tim lỗi và báo "mất tín hiệu" trên dashboard.
//
// ctx = {
//   goal,    // cấu hình mục tiêu đã kiểm tra
//   params,  // goal.importer.params trong file YAML
//   state,   // trạng thái lần chạy trước (vd. con trỏ "đã đọc tới đâu"), {} ở lần đầu
//   root,    // thư mục gốc dự án
//   now,     // thời điểm bắt đầu chạy (ms)
// }
//
// Trả về { events: [...], state?: {...} }. Mỗi sự kiện:
// {
//   action: 'chay',              // id hành động trong goal.actions
//   at: '2026-12-01 06:10',      // 'YYYY-MM-DD', 'YYYY-MM-DD HH:mm' (giờ địa phương) hoặc ISO
//   value: 2.1,                  // (tuỳ chọn) giá trị đo được
//   score: 4,                    // (tuỳ chọn) điểm 0–5
//   actor: 'Nguyễn Văn A',       // (tuỳ chọn) ai làm
//   source_ref: 'act_88123',     // mã gốc bên nguồn
//   evidence: 'https://...',     // (tuỳ chọn) link bằng chứng
//   note: '...',                 // (tuỳ chọn)
// }

export async function run(ctx) {
  const events = [];
  // ... đọc nguồn và đẩy sự kiện vào events ...
  return { events, state: ctx.state };
}
