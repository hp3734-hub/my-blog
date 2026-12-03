'use strict';

/**
 * 외부 의존성 없는 마크다운 → HTML 변환기.
 *
 * 지원: 제목(#), 문단, **굵게**, *기울임*, ~~취소선~~, `인라인 코드`,
 *       [링크](url), ![이미지](src), 목록(중첩), 인용문, 수평선,
 *       펜스 코드 블록(```lang), GFM 표
 *
 * 사용: parse(markdown) → html 문자열 (순수 함수)
 */

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

const RE = {
  blank: /^\s*$/,
  fence: /^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)/,
  heading: /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/,
  hr: /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/,
  quote: /^ {0,3}>/,
  list: /^([ \t]*)([-*+]|\d{1,9}[.)])[ \t]+(.*)$/,
};

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

// 제목 텍스트 → id. 한글·영문·숫자만 남기고 공백은 하이픈으로.
function slugify(text) {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

// javascript: 등 위험한 스킴은 막는다. (url은 이미 이스케이프된 상태)
// 브라우저는 URL을 해석할 때 제어 문자·공백(U+0000~U+0020, U+007F)을 떼어 내므로
// 스킴 검사도 그 문자들을 지운 뒤에 한다. 제어 문자는 결과에서도 뺀다.
// (U+0000은 parseInline이 입력에서 미리 지우고 자리표시자로만 쓴다)
function safeUrl(url) {
  const cleaned = String(url).replace(/[\u0001-\u001f\u007f]/g, '');
  return /^(javascript|vbscript|data):/i.test(cleaned.replace(/\s/g, '')) ? '#' : cleaned;
}

function indentWidth(whitespace) {
  return whitespace.replace(/\t/g, '    ').length;
}

/* ---------- 인라인 ---------- */

function parseInline(text) {
  // 완성된 HTML 조각은 자리표시자(\u0000n\u0000)로 빼 두어 이후 규칙이 건드리지 못하게 한다.
  // 원문의 U+0000은 자리표시자와 헷갈리지 않도록 지운다
  text = String(text).replace(/\u0000/g, '');
  const tokens = [];
  const stash = (html) => `\u0000${tokens.push(html) - 1}\u0000`;

  // 1) 인라인 코드: 내용은 마크다운으로 해석하지 않는다
  let s = text.replace(/`([^`\n]+)`/g, (_, code) => stash(`<code>${escapeHtml(code)}</code>`));

  // 2) 나머지 텍스트는 전부 이스케이프한 뒤 변환한다
  s = escapeHtml(s);

  // 3) 이미지, 링크 (URL 안의 * 등이 강조로 해석되지 않도록 태그를 통째로 stash)
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) =>
    stash(`<img src="${safeUrl(src)}" alt="${alt}" loading="lazy">`));
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) =>
    `${stash(`<a href="${safeUrl(href)}">`)}${label}${stash('</a>')}`);

  // 4) 강조 (굵게를 먼저 처리해야 * 하나짜리와 헷갈리지 않는다)
  s = s.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*(?=\S)([^*]*?\S)\*/g, '<em>$1</em>');
  s = s.replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>');

  // 5) 강제 줄바꿈: 줄 끝 공백 2칸 이상 또는 역슬래시
  s = s.replace(/(?: {2,}|\\)\n/g, '<br>\n');

  const restore = (str) => str.replace(/\u0000(\d+)\u0000/g, (_, i) => restore(tokens[Number(i)]));
  return restore(s);
}

/* ---------- 표 ---------- */

function splitRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map((cell) => cell.trim());
}

function isTableStart(lines, i) {
  const next = lines[i + 1];
  if (!lines[i].includes('|') || next === undefined || !next.includes('|')) return false;
  const cells = splitRow(next);
  return cells.length > 0 && cells.every((c) => /^:?-+:?$/.test(c));
}

function renderTable(header, aligns, rows) {
  const cell = (tag, text, col) => {
    const align = aligns[col] ? ` style="text-align:${aligns[col]}"` : '';
    return `<${tag}${align}>${parseInline(text || '')}</${tag}>`;
  };
  const head = `<tr>${header.map((t, c) => cell('th', t, c)).join('')}</tr>`;
  const body = rows
    .map((row) => `<tr>${header.map((_, c) => cell('td', row[c], c)).join('')}</tr>`)
    .join('\n');
  return `<div class="table-wrap"><table>\n<thead>${head}</thead>\n<tbody>\n${body}\n</tbody>\n</table></div>`;
}

/* ---------- 블록 ---------- */

function isBlockStart(lines, i) {
  const line = lines[i];
  return RE.fence.test(line) || RE.heading.test(line) || RE.hr.test(line) ||
    RE.quote.test(line) || RE.list.test(line) || isTableStart(lines, i);
}

function uniqueId(base, ctx) {
  const count = ctx.ids.get(base) || 0;
  ctx.ids.set(base, count + 1);
  return count === 0 ? base : `${base}-${count}`;
}

function parseList(lines, start, ctx) {
  const first = lines[start].match(RE.list);
  const indent = indentWidth(first[1]);
  const ordered = /\d/.test(first[2]);
  const startNum = ordered ? parseInt(first[2], 10) : 1;
  const items = [];
  let i = start;

  while (i < lines.length) {
    const line = lines[i];

    if (RE.blank.test(line)) {
      // 빈 줄 다음에 같은(또는 더 깊은) 수준의 항목이 오면 목록이 이어진다
      let j = i + 1;
      while (j < lines.length && RE.blank.test(lines[j])) j++;
      const next = j < lines.length && lines[j].match(RE.list);
      if (next && indentWidth(next[1]) >= indent) { i = j; continue; }
      break;
    }

    if (RE.hr.test(line)) break;

    const m = line.match(RE.list);
    if (m) {
      const width = indentWidth(m[1]);
      if (width < indent) break;                       // 상위 목록으로 복귀
      if (width >= indent + 2) {                       // 하위 목록
        const child = parseList(lines, i, ctx);
        items[items.length - 1].children.push(child.html);
        i = child.i;
        continue;
      }
      if (/\d/.test(m[2]) !== ordered) break;          // 목록 종류가 바뀌면 새 목록
      items.push({ lines: [m[3]], children: [] });
      i++;
      continue;
    }

    // 목록 기호가 없는 줄: 들여쓰기되어 있거나 새 블록이 아니면 이전 항목에 이어 붙인다
    if (/^\s/.test(line) || !isBlockStart(lines, i)) {
      items[items.length - 1].lines.push(line.trim());
      i++;
      continue;
    }
    break;
  }

  const tag = ordered ? 'ol' : 'ul';
  const startAttr = ordered && startNum !== 1 ? ` start="${startNum}"` : '';
  const lis = items
    .map((item) => `<li>${parseInline(item.lines.join('\n'))}${item.children.join('')}</li>`)
    .join('\n');
  return { html: `<${tag}${startAttr}>\n${lis}\n</${tag}>`, i };
}

function parseBlocks(lines, ctx) {
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (RE.blank.test(line)) { i++; continue; }

    // 펜스 코드 블록
    let m = line.match(RE.fence);
    if (m) {
      const fence = m[1];
      const lang = m[2];
      const close = new RegExp(`^ {0,3}${fence[0]}{${fence.length},}\\s*$`);
      const code = [];
      i++;
      while (i < lines.length && !close.test(lines[i])) code.push(lines[i++]);
      i++; // 닫는 펜스 건너뛰기
      const cls = lang ? ` class="language-${escapeHtml(lang)}"` : '';
      out.push(`<pre><code${cls}>${escapeHtml(code.join('\n'))}</code></pre>`);
      continue;
    }

    // 제목
    m = line.match(RE.heading);
    if (m) {
      const level = m[1].length;
      const id = uniqueId(slugify(m[2]) || 'section', ctx);
      out.push(`<h${level} id="${id}">${parseInline(m[2])}</h${level}>`);
      i++;
      continue;
    }

    // 수평선 (목록보다 먼저 검사: "* * *"는 수평선)
    if (RE.hr.test(line)) { out.push('<hr>'); i++; continue; }

    // 인용문: > 를 벗겨낸 내용을 다시 블록으로 해석
    if (RE.quote.test(line)) {
      const inner = [];
      while (i < lines.length && !RE.blank.test(lines[i])) {
        if (RE.quote.test(lines[i])) inner.push(lines[i].replace(/^ {0,3}> ?/, ''));
        else if (!isBlockStart(lines, i)) inner.push(lines[i]);
        else break;
        i++;
      }
      out.push(`<blockquote>\n${parseBlocks(inner, ctx)}\n</blockquote>`);
      continue;
    }

    // 표
    if (isTableStart(lines, i)) {
      const header = splitRow(lines[i]);
      const aligns = splitRow(lines[i + 1]).map((c) => {
        if (c.startsWith(':') && c.endsWith(':')) return 'center';
        if (c.endsWith(':')) return 'right';
        if (c.startsWith(':')) return 'left';
        return '';
      });
      i += 2;
      const rows = [];
      while (i < lines.length && !RE.blank.test(lines[i]) && lines[i].includes('|')) {
        rows.push(splitRow(lines[i++]));
      }
      out.push(renderTable(header, aligns, rows));
      continue;
    }

    // 목록
    if (RE.list.test(line)) {
      const list = parseList(lines, i, ctx);
      out.push(list.html);
      i = list.i;
      continue;
    }

    // 문단: 빈 줄이나 다른 블록이 나올 때까지
    const para = [line];
    i++;
    while (i < lines.length && !RE.blank.test(lines[i]) && !isBlockStart(lines, i)) {
      para.push(lines[i++]);
    }
    out.push(`<p>${parseInline(para.join('\n').trim())}</p>`);
  }

  return out.join('\n');
}

function parse(markdown) {
  const lines = String(markdown).replace(/\r\n?/g, '\n').split('\n');
  return parseBlocks(lines, { ids: new Map() });
}

module.exports = { parse, parseInline, escapeHtml, slugify };
