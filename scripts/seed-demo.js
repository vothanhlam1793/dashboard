// Tạo dữ liệu demo (tính theo ngày hôm nay) để xem dashboard hoạt động.
// Sinh: goals/demo-*.yaml, samples/*, và vài sự kiện tự khai.
// Xoá demo: xoá goals/demo-*.yaml, thư mục samples/ và data/monitor.db
import fs from 'node:fs';
import path from 'node:path';
import { createCore, ROOT } from '../src/core.js';

const DAY = 86400e3;
const today = new Date(); today.setHours(0, 0, 0, 0);
const t0 = today.getTime();
const pad = (n) => String(n).padStart(2, '0');
const ymd = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const monday = (ms) => { const d = new Date(ms); return ms - ((d.getDay() + 6) % 7) * DAY; };
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const write = (rel, text) => {
  const f = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text, 'utf8');
};

// 1. Chạy bộ — CSV, có duy trì đều nhưng hay chạy thiếu -> duy trì xanh, hiệu quả vàng
{
  const rows = ['date,km'];
  for (let i = 34; i >= 1; i--) {
    if (i === 9) continue;
    const km = rnd() < 0.25 ? 2 + rnd() * 0.8 : 1 + rnd() * 0.6;
    rows.push(`${ymd(t0 - i * DAY)} 06:${pad(Math.floor(rnd() * 50))},${km.toFixed(2)}`);
  }
  write('samples/chay-bo.csv', rows.join('\n') + '\n');
  write('goals/demo-chay-bo.yaml', `# DEMO — dữ liệu lấy từ samples/chay-bo.csv (giả lập file xuất từ đồng hồ chạy bộ)
id: demo-chay-bo
name: Chạy bộ buổi sáng
role: Bản thân · Sức khoẻ
owner: Tôi
start: ${ymd(t0 - 34 * DAY)}
guide: https://vi.wikipedia.org/wiki/Ch%E1%BA%A1y_b%E1%BB%99
actions:
  - id: chay
    name: Chạy bộ
    period: day
    aggregate: sum
    min: 1
    target: 2
    unit: km
importer:
  type: csv
  every: 15m
  params:
    file: samples/chay-bo.csv
    action: chay
    date_column: date
    value_column: km
`);
}

// 2. Đọc sách — nhập tay (tự khai), lỡ hôm qua -> vàng
write('goals/demo-doc-sach.yaml', `# DEMO — không có importer, ghi nhận bằng: node src/cli.js log demo-doc-sach doc <số trang>
id: demo-doc-sach
name: Đọc sách
role: Bản thân · Học tập
owner: Tôi
start: ${ymd(t0 - 30 * DAY)}
actions:
  - id: doc
    name: Đọc sách
    period: day
    aggregate: sum
    min: 10
    target: 30
    unit: trang
`);

// 3. Báo cáo tuần — thư mục, mỗi file = 1 báo cáo -> xanh/xanh
{
  const dir = path.join(ROOT, 'samples', 'bao-cao-tuan');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  for (let w = 10; w >= 0; w--) {
    const fri = monday(t0) - w * 7 * DAY + 4 * DAY + 16 * 3600e3;
    const at = Math.min(fri, Date.now() - 3600e3);
    const f = path.join(dir, `bao-cao-kinh-doanh-${ymd(at)}.docx`);
    fs.writeFileSync(f, 'demo');
    fs.utimesSync(f, at / 1000, at / 1000);
  }
  write('goals/demo-bao-cao-tuan.yaml', `# DEMO — theo dõi thư mục samples/bao-cao-tuan (thực tế có thể là ổ mạng \\\\server\\kinh-doanh\\bao-cao)
id: demo-bao-cao-tuan
name: Báo cáo kinh doanh tuần
role: Công ty · Kinh doanh
owner: Giám đốc
assignee: Trưởng phòng Kinh doanh
start: ${ymd(monday(t0) - 10 * 7 * DAY)}
guide: https://example.com/sop/bao-cao-tuan
workplace: https://example.com/kinh-doanh
actions:
  - id: nop
    name: Nộp báo cáo tuần
    period: week
    aggregate: count
    min: 1
importer:
  type: folder
  every: 30m
  params:
    path: samples/bao-cao-tuan
    action: nop
    pattern: "bao-cao-*.docx"
`);
}

// 4. Họp giao ban — CSV có điểm chất lượng; họp tốt nhưng bỏ 2 tuần gần nhất -> đỏ + hiệu quả xanh
{
  const rows = ['date,score,note'];
  for (let w = 12; w >= 3; w--) rows.push(`${ymd(monday(t0) - w * 7 * DAY)} 08:30,${rnd() < 0.7 ? 5 : 4},Biên bản đầy đủ`);
  write('samples/giao-ban.csv', rows.join('\n') + '\n');
  write('goals/demo-giao-ban.yaml', `# DEMO — điểm chất lượng buổi họp (0–5) lấy từ samples/giao-ban.csv
id: demo-giao-ban
name: Họp giao ban đầu tuần
role: Công ty · Quản trị
owner: Giám đốc
assignee: Thư ký
start: ${ymd(monday(t0) - 12 * 7 * DAY)}
guide: https://example.com/sop/giao-ban
actions:
  - id: hop
    name: Họp giao ban
    period: week
    aggregate: max
    field: score
    min: 3
    target: 5
    unit: điểm
importer:
  type: csv
  every: 1h
  params:
    file: samples/giao-ban.csv
    action: hop
    score_column: score
    note_column: note
`);
}

// 5. Tiếng Anh — bỏ từ lâu -> xám
{
  const rows = ['date,minutes'];
  for (let w = 16; w >= 8; w--) for (const d of [0, 2, 4]) if (rnd() < 0.85) rows.push(`${ymd(monday(t0) - w * 7 * DAY + d * DAY)},${30 + Math.round(rnd() * 20)}`);
  write('samples/tieng-anh.csv', rows.join('\n') + '\n');
  write('goals/demo-tieng-anh.yaml', `# DEMO — đã bỏ khoảng 2 tháng -> xám, cần quyết định
id: demo-tieng-anh
name: Học tiếng Anh
role: Bản thân · Học tập
owner: Tôi
start: ${ymd(monday(t0) - 16 * 7 * DAY)}
actions:
  - id: hoc
    name: Buổi học 30 phút
    period: week
    aggregate: count
    min: 2
    target: 3
    unit: buổi
importer:
  type: csv
  every: 1h
  params:
    file: samples/tieng-anh.csv
    action: hoc
`);
}

// 6. Tờ khai thuế — importer trỏ tới thư mục không tồn tại -> mất tín hiệu; chưa có hướng dẫn
write('goals/demo-to-khai-thue.yaml', `# DEMO — thư mục nguồn không tồn tại để minh hoạ "mất tín hiệu"
id: demo-to-khai-thue
name: Nộp tờ khai thuế tháng
role: Công ty · Kế toán
owner: Giám đốc
assignee: Kế toán trưởng
start: ${ymd(t0 - 120 * DAY)}
actions:
  - id: nop
    name: Nộp tờ khai
    period: month
    aggregate: count
    min: 1
importer:
  type: folder
  every: 1h
  params:
    path: samples/ke-toan/to-khai-khong-ton-tai
    action: nop
    pattern: "*.xml"
`);

// Sự kiện tự khai cho "Đọc sách"
const core = createCore();
const events = [];
for (let i = 30; i >= 2; i--) {
  if ([25, 17, 11].includes(i)) continue;
  events.push({ action: 'doc', at: `${ymd(t0 - i * DAY)} 21:30`, value: 12 + Math.round(rnd() * 25), source_ref: `demo-${i}` });
}
const r = core.logManual('demo-doc-sach', events);
console.log(`Đã tạo 6 mục tiêu demo, ${r.saved} sự kiện tự khai. Chạy "npm start" rồi mở http://127.0.0.1:4400`);
