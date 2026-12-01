// Importer thư mục: mỗi file khớp mẫu = một lần thực hiện (vd. báo cáo tuần, biên bản họp, tờ khai).
// Thời điểm = ngày sửa file. Dùng được cho ổ mạng (\\server\share\...).
// params:
//   path:      thư mục cần theo dõi (tương đối với dự án hoặc tuyệt đối)
//   action:    id hành động
//   pattern:   mẫu tên file, vd "*.docx" hoặc "bao-cao-*.pdf" (mặc định "*")
//   recursive: có quét thư mục con không (mặc định false)
import fs from 'node:fs';
import path from 'node:path';

const toRegex = (glob) =>
  new RegExp('^' + glob.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i');

function walk(dir, recursive, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) { if (recursive) walk(full, recursive, out); }
    else if (ent.isFile()) out.push(full);
  }
  return out;
}

export async function run({ params, root }) {
  if (!params.path) throw new Error('Thiếu params.path');
  if (!params.action) throw new Error('Thiếu params.action');
  const dir = path.resolve(root, params.path);
  if (!fs.existsSync(dir)) throw new Error(`Không truy cập được thư mục ${dir}`);
  const re = toRegex(params.pattern ?? '*');
  const events = walk(dir, !!params.recursive)
    .filter((f) => re.test(path.basename(f)))
    .map((f) => ({
      action: params.action,
      at: fs.statSync(f).mtime.toISOString(),
      value: 1,
      source_ref: path.relative(dir, f),
      evidence: f,
      note: path.basename(f),
    }));
  return { events };
}
