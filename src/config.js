// Nạp cấu hình mục tiêu: mỗi mục tiêu một file goals/<id>.yaml
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { GoalSchema, formatIssues } from './schema.js';

export function loadGoals(root) {
  const dir = path.join(root, 'goals');
  fs.mkdirSync(dir, { recursive: true });
  const goals = [];
  const errors = [];
  const files = fs.readdirSync(dir).filter((f) => /\.ya?ml$/i.test(f) && !f.startsWith('_')).sort();
  for (const file of files) {
    try {
      const raw = YAML.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      const r = GoalSchema.safeParse(raw);
      if (!r.success) {
        errors.push({ file, issues: formatIssues(r.error) });
        continue;
      }
      const stem = file.replace(/\.ya?ml$/i, '');
      if (r.data.id !== stem) {
        errors.push({ file, issues: [`id "${r.data.id}" phải trùng tên file "${stem}"`] });
        continue;
      }
      goals.push({ ...r.data, _file: file });
    } catch (err) {
      errors.push({ file, issues: [err.message] });
    }
  }
  return { goals, errors };
}
