'use strict';

/**
 * 로컬 미리보기 서버.
 * 시작할 때 한 번 빌드하고, posts/ 또는 src/가 바뀌면 다시 빌드한다.
 * (브라우저 자동 새로고침은 없다. 변경 후 직접 새로고침한다.)
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { build } = require('./build');

const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT) || 3000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function safeBuild() {
  try {
    build();
  } catch (err) {
    console.error(`빌드 실패: ${err.message}`);
  }
}

// 요청 경로 → dist/ 안의 파일 경로. dist/ 밖을 가리키면 null.
function resolveFile(url) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname);
  } catch {
    return null;
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = path.join(DIST_DIR, pathname);
  return file.startsWith(DIST_DIR + path.sep) ? file : null;
}

function send(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const file = resolveFile(req.url);
  if (!file) return send(res, 400, '잘못된 요청');

  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) return send(res, 404, '페이지를 찾을 수 없습니다');
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
});

function watch() {
  let timer = null;
  const rebuild = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      console.log('변경 감지 → 다시 빌드');
      safeBuild();
    }, 100);
  };
  for (const dir of ['posts', 'src', 'apps']) {
    if (!fs.existsSync(path.join(ROOT, dir))) continue;
    try {
      fs.watch(path.join(ROOT, dir), { recursive: true }, rebuild);
    } catch (err) {
      console.warn(`${dir}/ 감시 실패 (수동으로 다시 빌드하세요): ${err.message}`);
    }
  }
}

safeBuild();
watch();
server.listen(PORT, 'localhost', () => {
  console.log(`미리보기: http://localhost:${PORT}`);
});
