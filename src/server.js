// Web server: dashboard (chỉ xem) + API cho importer kiểu "đẩy" dữ liệu vào.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createCore } from './core.js';
import { startScheduler } from './runner.js';

const PORT = Number(process.env.PORT ?? 4400);
const HOST = process.env.HOST ?? '127.0.0.1';

// Đăng nhập HTTP Basic. Bắt buộc khi mở ra ngoài máy (HOST khác 127.0.0.1/localhost).
const AUTH_USER = process.env.DASH_USER ?? '';
const AUTH_PASS = process.env.DASH_PASS ?? '';
const LOCAL_ONLY = ['127.0.0.1', 'localhost', '::1'].includes(HOST);
if (!LOCAL_ONLY && (!AUTH_USER || AUTH_PASS.length < 10)) {
  console.error('Mở ra ngoài máy thì phải đặt DASH_USER và DASH_PASS (mật khẩu ≥ 10 ký tự).');
  process.exit(1);
}
const sha = (s) => crypto.createHash('sha256').update(s).digest();
function authorized(req) {
  if (!AUTH_USER) return true;
  const m = /^Basic (.+)$/.exec(req.headers.authorization ?? '');
  if (!m) return false;
  const given = Buffer.from(m[1], 'base64').toString('utf8');
  return crypto.timingSafeEqual(sha(given), sha(`${AUTH_USER}:${AUTH_PASS}`));
}

const core = createCore();
const PUBLIC = path.join(core.root, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 1_000_000) { reject(new Error('Dữ liệu quá lớn')); req.destroy(); }
      else chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch { reject(new Error('JSON không hợp lệ')); }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  if (p === '/healthz') return send(res, 200, { ok: true });
  if (!authorized(req)) {
    res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Giam sat muc tieu", charset="UTF-8"', 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Cần đăng nhập');
  }
  try {
    if (req.method === 'GET' && p === '/api/status') return send(res, 200, core.status());

    let m;
    if (req.method === 'GET' && (m = /^\/api\/goals\/([a-z0-9-]+)\/history$/.exec(p))) {
      return send(res, 200, core.history(m[1]));
    }
    // Importer kiểu "đẩy": POST /api/goals/<id>/events  (một sự kiện hoặc mảng; được đánh dấu tự khai)
    if (req.method === 'POST' && (m = /^\/api\/goals\/([a-z0-9-]+)\/events$/.exec(p))) {
      const result = core.logManual(m[1], await readJson(req));
      return send(res, result.invalid.length ? 400 : 200, result);
    }
    // Chạy importer ngay (không đụng tới nguồn ngoài việc đọc)
    if (req.method === 'POST' && (m = /^\/api\/goals\/([a-z0-9-]+)\/run$/.exec(p))) {
      return send(res, 200, await core.runNow(m[1]));
    }

    if (req.method === 'GET') {
      const rel = p === '/' ? 'index.html' : p.slice(1);
      const file = path.resolve(PUBLIC, rel);
      if (file.startsWith(PUBLIC + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
        return send(res, 200, fs.readFileSync(file), TYPES[path.extname(file)] ?? 'application/octet-stream');
      }
    }
    send(res, 404, { error: 'Không tìm thấy' });
  } catch (err) {
    send(res, 400, { error: err.message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Dashboard giám sát: http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  startScheduler(core.db, core.root, core.getGoals);
});
