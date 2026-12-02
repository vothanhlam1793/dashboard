// DỮ LIỆU GIẢ cho bản thử hiển thị lead/lag. Không đọc nguồn thật nào.
// Viết dạng script thường (không phải module) để mở thẳng file index.html cũng chạy.
// Mốc "hôm nay" cố định để ảnh chụp các lần chạy giống nhau.
window.MOCK = {
  now: '2026-12-02T09:00:00+07:00',

  // LAG = kết quả.
  //   trajectory: đi từ baseline (ngày start) tới goal (ngày deadline) -> chấm theo đường tiến độ.
  //   level: giữ một mức (vd tỉ lệ ≥ 90%) -> chấm theo ngưỡng, band = độ rộng vùng vàng.
  //   history: số đo theo tuần (cũ -> mới), phần tử cuối = current.
  lags: [
    { id: 'doanh-thu', name: 'Doanh thu sạch Q4', role: 'CRETA', kind: 'trajectory',
      unit: 'tỷ', baseline: 0, goal: 6, start: '2026-10-01', deadline: '2026-12-31',
      history: [0, 0.4, 0.9, 1.3, 1.8, 2.2, 2.7, 3.1, 3.6, 4.15], source: 'DWH · doanh thu sạch' },
    { id: 'can-nang', name: 'Cân nặng', role: 'Sức khỏe', kind: 'trajectory',
      unit: 'kg', baseline: 78, goal: 70, start: '2026-10-01', deadline: '2027-03-31',
      history: [78, 77.8, 77.5, 77.1, 76.8, 76.6, 76.5, 76.4, 76.3, 76.2], source: 'Cân thông minh' },
    { id: 'ticket-sla', name: 'Ticket đúng hạn', role: 'CRETA', kind: 'level',
      unit: '%', goal: 90, band: 5, scaleMin: 50, scaleMax: 100,
      history: [88, 91, 86, 84, 82, 80, 79, 78], source: 'DWH · ticket kỹ thuật' },
    { id: 'khach-moi', name: 'Khách mới / tháng', role: 'CRETA', kind: 'level',
      unit: 'khách', goal: 8, band: 2, scaleMin: 0, scaleMax: 15,
      history: [6, 9, 7, 11], source: 'KiotViet · khách mới' },
    { id: 'cong-no', name: 'Công nợ quá hạn', role: 'CRETA', kind: 'trajectory',
      unit: 'tr', baseline: 800, goal: 300, start: '2026-11-01', deadline: '2026-12-31',
      history: [800, 790, 770, 760, 745, 720], source: 'DWH · công nợ AR' },
  ],

  // LEAD = hành động. history = các kỳ đã đóng (cũ -> mới), current = kỳ đang chạy.
  // drives = lag mà hành động này đẩy (null = lead độc lập).
  leads: [
    { id: 'goi-khach', name: 'Gọi khách cũ', drives: 'doanh-thu', period: 'tuần', unit: 'cuộc',
      min: 15, target: 20, history: [22, 25, 18, 21, 20, 24, 23, 21], current: 9, owner: 'Tôi' },
    { id: 'dts', name: 'Chiến dịch DTS', drives: 'doanh-thu', period: 'tháng', unit: 'lần',
      min: 1, target: 2, history: [2, 2, 1, 2, 2, 2], current: 0, owner: 'Marketing' },
    { id: 'chay-bo', name: 'Chạy bộ 2km', drives: 'can-nang', period: 'tuần', unit: 'buổi',
      min: 2, target: 3, history: [3, 3, 3, 2, 2, 1, 1, 0], current: 0, owner: 'Tôi' },
    { id: 'an-toi', name: 'Ăn tối trước 20h', drives: 'can-nang', period: 'tuần', unit: 'ngày',
      min: 4, target: 5, history: [5, 6, 4, 5, 5, 6, 5, 5], current: 2, owner: 'Tôi' },
    { id: 'check-ticket', name: 'Rà ticket mỗi sáng', drives: 'ticket-sla', period: 'tuần', unit: 'ngày',
      min: 4, target: 5, history: [5, 5, 5, 4, 5, 5, 5, 5], current: 2, owner: 'Nhiên' },
    { id: 'dang-bai', name: 'Đăng bài Facebook', drives: 'khach-moi', period: 'tuần', unit: 'bài',
      min: 2, target: 3, history: [3, 2, 1, 1, 0, 1, 0, 0], current: 0, owner: 'Marketing' },
    { id: 'thien', name: 'Thiền 10 phút', drives: null, period: 'tuần', unit: 'ngày',
      min: 4, target: 6, history: [6, 7, 6, 5, 7, 6, 7, 6], current: 2, owner: 'Tôi' },
  ],
};
