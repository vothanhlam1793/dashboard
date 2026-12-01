// Dòng lệnh — dùng cho người và agent (trước khi có MCP).
//   node src/cli.js check                         kiểm tra toàn bộ cấu hình mục tiêu
//   node src/cli.js status                        tóm tắt màu các mục tiêu
//   node src/cli.js run <goal|all> [--dry]        chạy importer (--dry: chỉ xem sự kiện, không ghi)
//   node src/cli.js log <goal> <action> [value] [--score n] [--at "YYYY-MM-DD HH:mm"] [--note "..."]
import { createCore } from './core.js';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const has = (name) => {
  const i = args.indexOf(`--${name}`);
  if (i >= 0) args.splice(i, 1);
  return i >= 0;
};

const ICON = { green: '🟢', yellow: '🟡', red: '🔴', grey: '⚫', paused: '⏸', pending: '⏳', none: '·' };
const core = createCore();
const [cmd, ...rest] = args;

async function main() {
  switch (cmd) {
    case 'check': {
      const { goals, errors } = core.getGoals();
      for (const g of goals) console.log(`✓ ${g._file}  (${g.actions.length} hành động, importer: ${g.importer?.type ?? 'nhập tay'})`);
      for (const e of errors) {
        console.log(`✗ ${e.file}`);
        for (const i of e.issues) console.log(`    - ${i}`);
      }
      process.exitCode = errors.length ? 1 : 0;
      break;
    }
    case 'status': {
      const s = core.status();
      for (const g of s.goals) {
        const eff = g.effect === null ? '—' : `${Math.round(g.effect * 100)}%`;
        console.log(`${ICON[g.maintenance]} duy trì  ${ICON[g.effectLevel]} hiệu quả ${eff.padStart(4)}  [${g.signal.state}]  ${g.role} / ${g.name}${g.atRisk ? '  ⏰ sắp rớt' : ''}`);
      }
      if (s.errors.length) console.log(`\n${s.errors.length} file cấu hình lỗi — chạy "npm run check"`);
      break;
    }
    case 'run': {
      const dry = has('dry');
      const [id] = rest.filter((a) => !a.startsWith('--'));
      if (!id) throw new Error('Cần id mục tiêu hoặc "all"');
      const ids = id === 'all' ? core.getGoals().goals.filter((g) => g.importer).map((g) => g.id) : [id];
      for (const gid of ids) {
        const r = await core.runNow(gid, { dryRun: dry });
        if (dry && r.ok) {
          console.log(`${gid}: ${r.events.length} sự kiện (chạy thử, không ghi)`);
          console.log(JSON.stringify(r.events.slice(0, 5), null, 2));
          if (r.events.length > 5) console.log(`... và ${r.events.length - 5} sự kiện khác`);
        } else {
          console.log(`${gid}: ${r.ok ? `ok — lấy ${r.fetched}, ghi ${r.saved}` : `LỖI — ${r.error}`}`);
        }
      }
      break;
    }
    case 'log': {
      const score = flag('score');
      const at = flag('at');
      const note = flag('note');
      const [goal, action, value] = args.slice(1);
      if (!goal || !action) throw new Error('Cách dùng: log <goal> <action> [value] [--score n] [--at ...] [--note ...]');
      const ev = { action };
      if (value !== undefined) ev.value = Number(value);
      if (score !== undefined) ev.score = Number(score);
      if (at) ev.at = at;
      if (note) ev.note = note;
      const r = core.logManual(goal, ev);
      if (r.invalid.length) throw new Error(r.invalid[0].issues.join('; '));
      console.log('Đã ghi nhận (tự khai).');
      break;
    }
    default:
      console.log('Lệnh: check | status | run <goal|all> [--dry] | log <goal> <action> [value] [--score n] [--at ...] [--note ...]');
  }
}

main().catch((err) => {
  console.error(`Lỗi: ${err.message}`);
  process.exitCode = 1;
});
