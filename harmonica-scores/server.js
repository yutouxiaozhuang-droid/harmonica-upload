/*
 * 口琴训练库 · 本机服务器（零依赖，仅用 Node 内置模块）
 * 运行：node server.js
 * 数据存于同目录 data.json；访问码存于 config.json（首次启动自动生成并打印）
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const CONFIG_FILE = path.join(ROOT, 'config.json');
const DATA_FILE = path.join(ROOT, 'data.json');
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

/* ---------- 配置：访问码 ---------- */
function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { return fallback; }
}
function writeJsonAtomic(file, obj) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

let config = readJson(CONFIG_FILE, null);
if (!config || typeof config.accessCode !== 'string' || !config.accessCode) {
  config = { accessCode: crypto.randomBytes(4).toString('hex').toUpperCase() };
  writeJsonAtomic(CONFIG_FILE, config);
}
const ACCESS_CODE = config.accessCode;

/* ---------- 数据 ---------- */
function defaultData() { return { custom: [], progress: {} }; }
function readData() {
  const d = readJson(DATA_FILE, null);
  if (!d || !Array.isArray(d.custom) || typeof d.progress !== 'object' || d.progress === null) {
    return defaultData();
  }
  return { custom: d.custom, progress: d.progress };
}
function writeData(obj) { writeJsonAtomic(DATA_FILE, obj); }

/* ---------- 工具 ---------- */
function send(res, status, body, type) {
  res.writeHead(status, {
    'Content-Type': type || 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, X-Access-Code',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
  });
  if (Buffer.isBuffer(body)) { res.end(body); return; }
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > 8 * 1024 * 1024) { reject(new Error('请求过大')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch (e) { reject(new Error('JSON 解析失败')); }
    });
    req.on('error', reject);
  });
}
function codeOk(req) {
  const got = String(req.headers['x-access-code'] || '');
  return got.length === ACCESS_CODE.length &&
    crypto.timingSafeEqual(Buffer.from(got), Buffer.from(ACCESS_CODE));
}

/* ---------- 静态文件 ---------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8'
};
const HIDDEN = new Set(['server.js', 'config.json', 'data.json', 'package.json', 'start.bat', 'README.md', '部署说明.md']);
function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  // 防目录穿越
  const full = path.normalize(path.join(ROOT, rel));
  if (!full.startsWith(ROOT + path.sep) && full !== ROOT) { send(res, 403, 'Forbidden', 'text/plain; charset=utf-8'); return; }
  const base = path.basename(full);
  if (HIDDEN.has(base) || base.startsWith('.')) { send(res, 404, 'Not Found', 'text/plain; charset=utf-8'); return; }
  fs.readFile(full, (err, buf) => {
    if (err) { send(res, 404, 'Not Found', 'text/plain; charset=utf-8'); return; }
    send(res, 200, buf, MIME[path.extname(full).toLowerCase()] || 'application/octet-stream');
  });
}

/* ---------- 路由 ---------- */
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost');
  const p = u.pathname;
  if (req.method === 'OPTIONS') { send(res, 204, ''); return; }

  if (p === '/api/ping') {
    send(res, 200, { ok: true, needCode: true, service: 'harmonica-training' });
    return;
  }
  if (p === '/api/data' && req.method === 'GET') {
    if (!codeOk(req)) { send(res, 401, { error: '访问码错误' }); return; }
    send(res, 200, readData());
    return;
  }
  if (p === '/api/data' && req.method === 'POST') {
    if (!codeOk(req)) { send(res, 401, { error: '访问码错误' }); return; }
    try {
      const body = await readBody(req);
      if (!Array.isArray(body.custom) || typeof body.progress !== 'object' || body.progress === null) {
        send(res, 400, { error: '数据格式错误' }); return;
      }
      writeData({ custom: body.custom, progress: body.progress });
      send(res, 200, { ok: true });
    } catch (e) { send(res, 400, { error: e.message }); }
    return;
  }
  if (p.startsWith('/api/')) { send(res, 404, { error: '接口不存在' }); return; }
  serveStatic(req, res, p);
});

server.listen(PORT, HOST, () => {
  const local = `http://localhost:${PORT}`;
  console.log('');
  console.log('  口琴训练库 · 本机服务器已启动');
  console.log('  ────────────────────────────────');
  console.log(`  本机访问：${local}`);
  console.log(`  访问码　：${ACCESS_CODE}`);
  console.log(`  数据文件：${DATA_FILE}`);
  console.log('  停止服务：在此窗口按 Ctrl + C');
  console.log('');
});
