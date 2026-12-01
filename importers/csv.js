// Importer CSV: mỗi dòng là một lần thực hiện.
// params:
//   file:          đường dẫn file (tương đối với thư mục dự án hoặc tuyệt đối)
//   action:        id hành động (khi file không có cột action)
//   date_column:   cột thời gian (mặc định "date")
//   value_column:  cột giá trị số (tuỳ chọn)
//   score_column:  cột điểm 0–5 (tuỳ chọn)
//   action_column: cột id hành động (tuỳ chọn)
//   actor_column, note_column, id_column (tuỳ chọn; id_column làm source_ref, nếu không có thì băm nội dung dòng)
//   delimiter:     mặc định ","
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function parseLine(line, delim) {
  const out = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === delim) { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const num = (s) => {
  if (s === undefined || s === '') return undefined;
  const n = Number(String(s).replace(',', '.'));
  if (Number.isNaN(n)) throw new Error(`"${s}" không phải số`);
  return n;
};

export async function run({ params, root }) {
  const p = { date_column: 'date', delimiter: ',', ...params };
  if (!p.file) throw new Error('Thiếu params.file');
  const file = path.resolve(root, p.file);
  if (!fs.existsSync(file)) throw new Error(`Không tìm thấy file ${file}`);
  const lines = fs.readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { events: [] };
  const header = parseLine(lines[0], p.delimiter);
  const col = (name) => {
    if (!name) return -1;
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`File CSV không có cột "${name}"`);
    return i;
  };
  const ci = {
    date: col(p.date_column), value: col(p.value_column), score: col(p.score_column),
    action: col(p.action_column), actor: col(p.actor_column), note: col(p.note_column), id: col(p.id_column),
  };
  if (ci.action < 0 && !p.action) throw new Error('Cần params.action hoặc params.action_column');

  const events = lines.slice(1).map((line, n) => {
    const r = parseLine(line, p.delimiter);
    const get = (k) => (ci[k] >= 0 ? r[ci[k]] : undefined);
    try {
      return {
        action: get('action') || p.action,
        at: get('date'),
        value: num(get('value')),
        score: num(get('score')),
        actor: get('actor') || undefined,
        note: get('note') || undefined,
        source_ref: get('id') || crypto.createHash('sha1').update(line).digest('hex').slice(0, 16),
        evidence: `${file}#dòng-${n + 2}`,
      };
    } catch (err) {
      throw new Error(`Dòng ${n + 2}: ${err.message}`);
    }
  });
  return { events };
}
