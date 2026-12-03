'use strict';

/**
 * posts/*.md → dist/*.html 정적 사이트 빌드.
 * Node.js 내장 모듈만 사용한다.
 */

const fs = require('fs');
const path = require('path');
const { parse, escapeHtml } = require('./markdown');

const ROOT = path.resolve(__dirname, '..');
const POSTS_DIR = path.join(ROOT, 'posts');
const SRC_DIR = path.join(ROOT, 'src');
const DIST_DIR = path.join(ROOT, 'dist');
const APPS_DIR = path.join(ROOT, 'apps');

// 웹앱 폴더에서 배포하지 않을 개발용 파일·폴더 (각 앱 폴더 바로 아래 기준)
const APP_EXCLUDE = new Set(['briefs', 'test', 'spec.md', 'review.md', 'app.json']);

const SITE = {
  title: '나의 블로그',
  description: '마크다운으로 쓰는 작은 블로그',
};

const POST_FILE_RE = /^(\d{4}-\d{2}-\d{2})-([a-z0-9][a-z0-9-]*)\.md$/;
const CHARS_PER_MINUTE = 500; // 한국어 평균 읽기 속도(대략)

/* ---------- 유틸 ---------- */

function readTemplate(name) {
  return fs.readFileSync(path.join(SRC_DIR, 'templates', name), 'utf8');
}

// {{key}}를 값으로 치환한다. 값은 호출하는 쪽에서 이미 안전한 HTML이어야 한다.
// 한 번만 훑으므로, 넣은 값 안의 {{...}}는 다시 치환되지 않는다.
function render(template, vars) {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key) => {
    if (!(key in vars)) throw new Error(`템플릿 변수 누락: {{${key}}}`);
    return vars[key];
  });
}

// 단순한 YAML 형식의 front matter만 지원: key: value, key: [a, b], true/false
function parseFrontMatter(src) {
  const m = src.match(/^﻿?---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { data: {}, body: src };

  const unquote = (s) => s.trim().replace(/^(["'])(.*)\1$/, '$2');
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^(\w+)\s*:\s*(.*)$/);
    if (!kv) continue;
    const [, key, raw] = kv;
    const value = raw.trim();
    if (/^\[.*\]$/.test(value)) {
      data[key] = value.slice(1, -1).split(',').map(unquote).filter(Boolean);
    } else if (value === 'true' || value === 'false') {
      data[key] = value === 'true';
    } else {
      data[key] = unquote(value);
    }
  }
  return { data, body: src.slice(m[0].length) };
}

function formatDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

function readingMinutes(markdown) {
  const chars = markdown.replace(/\s/g, '').length;
  return Math.max(1, Math.round(chars / CHARS_PER_MINUTE));
}

/* ---------- 글 불러오기 ---------- */

function loadPosts() {
  if (!fs.existsSync(POSTS_DIR)) return [];

  return fs.readdirSync(POSTS_DIR)
    .filter((file) => file.endsWith('.md'))
    .map((file) => {
      const m = file.match(POST_FILE_RE);
      if (!m) {
        console.warn(`건너뜀: 파일명은 YYYY-MM-DD-slug.md 형식이어야 합니다 (slug는 영문 소문자·숫자·하이픈) → ${file}`);
        return null;
      }
      const filePath = path.join(POSTS_DIR, file);
      const { data, body } = parseFrontMatter(fs.readFileSync(filePath, 'utf8'));
      if (data.draft === true) return null;

      // date: "YYYY-MM-DD" 또는 시각까지 "YYYY-MM-DD HH:MM" (시각은 같은 날 글의 정렬에만 쓴다)
      const dateTime = String(data.date || m[1]).trim();
      if (!/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/.test(dateTime)) {
        throw new Error(`${file}: date는 YYYY-MM-DD 또는 YYYY-MM-DD HH:MM 형식이어야 합니다 (현재: ${dateTime})`);
      }
      const date = dateTime.slice(0, 10);
      const tags = Array.isArray(data.tags) ? data.tags : data.tags ? [String(data.tags)] : [];

      return {
        slug: m[2],
        title: data.title || m[2],
        description: data.description || '',
        date,
        tags,
        minutes: readingMinutes(body),
        html: parse(body),
        sortKey: dateTime.length === 10 ? `${dateTime} 00:00` : dateTime,
      };
    })
    .filter(Boolean)
    // 날짜·시각 내림차순. 완전히 같으면 slug 순으로 고정 (어느 컴퓨터에서 빌드해도 같은 순서)
    .sort((a, b) => b.sortKey.localeCompare(a.sortKey) || a.slug.localeCompare(b.slug));
}

/* ---------- 웹앱 불러오기 ---------- */

// apps/{앱이름}/app.json이 있는 폴더만 메인 페이지 카드로 보여 준다.
function loadApps() {
  if (!fs.existsSync(APPS_DIR)) return [];

  return fs.readdirSync(APPS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const manifest = path.join(APPS_DIR, entry.name, 'app.json');
      if (!fs.existsSync(manifest)) return null;
      if (!/^[a-z0-9][a-z0-9-]*$/.test(entry.name)) {
        throw new Error(`apps/${entry.name}: 폴더 이름은 영문 소문자·숫자·하이픈만 쓸 수 있습니다`);
      }
      let data;
      try {
        data = JSON.parse(fs.readFileSync(manifest, 'utf8'));
      } catch (err) {
        throw new Error(`apps/${entry.name}/app.json을 읽을 수 없습니다: ${err.message}`);
      }
      if (!data.title) throw new Error(`apps/${entry.name}/app.json: title이 필요합니다`);
      return { slug: entry.name, order: Number(data.order) || 0, ...data };
    })
    .filter(Boolean)
    .sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
}

// 앱 폴더를 dist/apps/로 복사한다. 개발용 파일은 거른다.
function copyApps() {
  if (!fs.existsSync(APPS_DIR)) return;
  fs.cpSync(APPS_DIR, path.join(DIST_DIR, 'apps'), {
    recursive: true,
    filter: (src) => {
      const parts = path.relative(APPS_DIR, src).split(path.sep);
      return !(parts.length >= 2 && APP_EXCLUDE.has(parts[1]));
    },
  });
}

/* ---------- 페이지 렌더링 ---------- */

function renderTags(tags) {
  if (!tags.length) return '';
  const items = tags.map((t) => `<li class="tag">#${escapeHtml(t)}</li>`).join('');
  return `<ul class="tags" aria-label="태그">${items}</ul>`;
}

function renderPage(layout, { title, description, root, content }) {
  return render(layout, {
    title: escapeHtml(title),
    description: escapeHtml(description),
    siteTitle: escapeHtml(SITE.title),
    year: String(new Date().getFullYear()),
    root,
    content,
  });
}

function renderPostItem(post) {
  const desc = post.description ? `<p class="post-item-desc">${escapeHtml(post.description)}</p>` : '';
  return `<li class="post-item">
  <a class="post-link" href="posts/${post.slug}.html">
    <h3 class="post-item-title">${escapeHtml(post.title)}</h3>
    ${desc}
    <p class="post-meta"><time datetime="${post.date}">${formatDate(post.date)}</time> · ${post.minutes}분</p>
  </a>
</li>`;
}

function renderAppCard(app) {
  const href = `apps/${app.slug}/index.html`;
  const preview = app.preview
    ? `<img class="app-preview" src="apps/${app.slug}/${escapeHtml(app.preview)}" alt="${escapeHtml(app.previewAlt || '')}"` +
      `${app.previewWidth ? ` width="${Number(app.previewWidth)}"` : ''}` +
      `${app.previewHeight ? ` height="${Number(app.previewHeight)}"` : ''} loading="lazy">`
    : '';
  const desc = app.description ? `<p class="app-desc">${escapeHtml(app.description)}</p>` : '';
  return `<li class="app-card">
  <a class="app-link" href="${href}">
    ${preview}
    <h3 class="app-title">${escapeHtml(app.title)}</h3>
    ${desc}
    <span class="app-cta">${escapeHtml(app.cta || '플레이하기 →')}</span>
  </a>
</li>`;
}

function renderAppsSection(apps) {
  if (!apps.length) return '';
  return `<section class="apps" aria-labelledby="apps-title">
  <h2 class="section-title" id="apps-title">만든 것</h2>
  <ul class="app-list">
${apps.map(renderAppCard).join('\n')}
  </ul>
</section>`;
}

/* ---------- 빌드 ---------- */

function build() {
  const started = Date.now();
  const layout = readTemplate('layout.html');
  const postTemplate = readTemplate('post.html');
  const indexTemplate = readTemplate('index.html');

  // 글을 먼저 다 읽고 변환한다. 여기서 실패하면 기존 dist/는 그대로 남는다.
  const posts = loadPosts();
  const apps = loadApps();

  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(path.join(DIST_DIR, 'posts'), { recursive: true });
  fs.cpSync(path.join(SRC_DIR, 'css'), path.join(DIST_DIR, 'css'), { recursive: true });
  fs.cpSync(path.join(SRC_DIR, 'js'), path.join(DIST_DIR, 'js'), { recursive: true });
  copyApps();

  for (const post of posts) {
    const root = '../';
    const content = render(postTemplate, {
      root,
      title: escapeHtml(post.title),
      date: post.date,
      dateText: formatDate(post.date),
      minutes: String(post.minutes),
      tags: renderTags(post.tags),
      content: post.html,
    });
    const html = renderPage(layout, {
      title: `${post.title} | ${SITE.title}`,
      description: post.description || SITE.description,
      root,
      content,
    });
    fs.writeFileSync(path.join(DIST_DIR, 'posts', `${post.slug}.html`), html);
  }

  const list = posts.length
    ? posts.map(renderPostItem).join('\n')
    : '<li class="post-empty">아직 글이 없습니다. <code>posts/</code> 폴더에 마크다운 파일을 추가해 보세요.</li>';
  const indexContent = render(indexTemplate, {
    siteTitle: escapeHtml(SITE.title),
    siteDescription: escapeHtml(SITE.description),
    apps: renderAppsSection(apps),
    posts: list,
  });
  fs.writeFileSync(
    path.join(DIST_DIR, 'index.html'),
    renderPage(layout, { title: SITE.title, description: SITE.description, root: './', content: indexContent }),
  );

  console.log(`빌드 완료: 글 ${posts.length}개, 웹앱 ${apps.length}개 → dist/ (${Date.now() - started}ms)`);
}

if (require.main === module) {
  try {
    build();
  } catch (err) {
    console.error(`빌드 실패: ${err.message}`);
    process.exitCode = 1;
  }
}

module.exports = { build, parseFrontMatter };
