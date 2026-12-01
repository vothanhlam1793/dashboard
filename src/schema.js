// Hai "hợp đồng" chuẩn của hệ giám sát: cấu hình mục tiêu và sự kiện.
// Mọi cửa vào (importer, API, CLI, MCP sau này) đều đi qua đây.
import { z } from 'zod';

const Slug = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'chỉ dùng chữ thường không dấu, số và dấu gạch ngang');
const DateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'dạng YYYY-MM-DD');
const Duration = z.string().regex(/^\d+(m|h|d)$/, 'dạng 15m, 2h, 1d');

export const ActionSchema = z
  .object({
    id: Slug,
    name: z.string().min(1),
    period: z.enum(['day', 'week', 'month']),
    // Gộp các sự kiện trong một nhịp thành một giá trị
    aggregate: z.enum(['count', 'sum', 'max', 'avg']).default('count'),
    // Lấy trường nào của sự kiện để gộp (bỏ qua khi aggregate = count)
    field: z.enum(['value', 'score']).default('value'),
    min: z.number().positive().default(1), // đạt mức này mới tính là CÓ duy trì
    target: z.number().positive().optional(), // đạt mức này mới tính là HIỆU QUẢ (mặc định = min)
    unit: z.string().optional(),
    assignee: z.string().optional(), // người thực hiện riêng cho hành động này
  })
  .strict()
  .refine((a) => a.target === undefined || a.target >= a.min, { message: 'target phải ≥ min', path: ['target'] });

export const GoalSchema = z
  .object({
    id: Slug,
    name: z.string().min(1),
    role: z.string().min(1), // vai trò / nhóm hiển thị trên dashboard
    owner: z.string().min(1), // người chủ trì, chịu trách nhiệm kết quả
    assignee: z.string().optional(), // người thực hiện
    guide: z.string().optional(), // link hướng dẫn / SOP
    workplace: z.string().optional(), // link tới nơi làm việc thật
    note: z.string().optional(),
    start: DateStr, // bắt đầu tính nhịp từ ngày này
    actions: z.array(ActionSchema).min(1),
    thresholds: z
      .object({
        yellow_after: z.number().int().positive().default(1), // lỡ bao nhiêu nhịp thì vàng
        red_after: z.number().int().positive().default(2),
        grey_after: z.number().int().positive().default(4),
        effect_green: z.number().min(0).max(1).default(0.9),
        effect_yellow: z.number().min(0).max(1).default(0.6),
        window: z.number().int().positive().optional(), // số nhịp gần nhất để tính hiệu quả
        at_risk: z.number().min(0).max(1).default(0.75), // đã trôi qua bao nhiêu phần nhịp thì báo "sắp rớt"
      })
      .strict()
      .default({}),
    paused: z
      .array(z.object({ from: DateStr, to: DateStr, reason: z.string().optional() }).strict())
      .default([]),
    importer: z
      .object({
        type: Slug, // tên file trong thư mục importers/
        every: Duration.default('1h'),
        stale_after: Duration.optional(), // quá lâu không lấy được dữ liệu -> mất tín hiệu (mặc định 3 x every)
        params: z.record(z.string(), z.unknown()).default({}),
      })
      .strict()
      .optional(),
    archived: z.boolean().default(false),
  })
  .strict()
  .superRefine((g, ctx) => {
    const t = g.thresholds;
    if (!(t.yellow_after <= t.red_after && t.red_after <= t.grey_after)) {
      ctx.addIssue({ code: 'custom', path: ['thresholds'], message: 'cần yellow_after ≤ red_after ≤ grey_after' });
    }
    if (t.effect_yellow > t.effect_green) {
      ctx.addIssue({ code: 'custom', path: ['thresholds'], message: 'cần effect_yellow ≤ effect_green' });
    }
    const ids = g.actions.map((a) => a.id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', path: ['actions'], message: 'id hành động bị trùng' });
    }
    g.paused.forEach((p, i) => {
      if (p.from > p.to) ctx.addIssue({ code: 'custom', path: ['paused', i], message: 'from phải ≤ to' });
    });
  });

export const EventSchema = z
  .object({
    goal: Slug,
    action: Slug,
    at: z.union([z.string(), z.number()]), // thời điểm xảy ra
    value: z.number().optional(),
    score: z.number().min(0).max(5).optional(),
    actor: z.string().optional(),
    source: z.string().min(1), // importer nào mang về
    source_ref: z.string().min(1), // mã gốc bên nguồn -> chống trùng khi import lại
    evidence: z.string().optional(),
    note: z.string().optional(),
    trust: z.enum(['auto', 'self']).default('auto'), // auto = lấy từ nguồn, self = tự khai
  })
  .strict();

export function formatIssues(error) {
  return error.issues.map((i) => `${i.path.join('.') || '(gốc)'}: ${i.message}`);
}
