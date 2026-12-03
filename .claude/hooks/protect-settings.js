'use strict';

/**
 * PreToolUse 훅: 권한 설정 파일과 훅 파일을 셸 명령으로 바꾸지 못하게 막는다.
 *   보호 대상: .claude/settings.json, .claude/settings.local.json, .claude/hooks/
 *   (프로젝트와 사용자 홈의 ~/.claude 모두)
 *
 * Edit/Write 도구는 settings.json의 거부 규칙(Edit(...))이 막는다.
 * 이 훅은 sed -i, echo >, cp, rm, git checkout 같은 셸 우회 경로를 막는다.
 * 보호 대상을 언급하는 명령은 읽기 전용 명령일 때만 통과시킨다.
 */

const PROTECTED = /\.claude[\\/]+(?:settings(?:\.local)?\.json|hooks\b)/i;

// 보호 파일을 읽기만 하는 명령 (첫 단어 기준, 소문자)
const READ_ONLY = new Set([
  'cat', 'type', 'head', 'tail', 'less', 'more', 'ls', 'dir', 'stat', 'wc', 'file',
  'grep', 'rg', 'findstr', 'diff', 'jq',
  'get-content', 'gc', 'get-childitem', 'gci', 'get-item', 'gi', 'select-string', 'sls',
  'test-path', 'get-filehash',
]);
// git은 파일을 바꾸지 않는 하위 명령만 허용 (checkout, restore, rm, mv 등은 차단)
const GIT_READ_ONLY = new Set(['status', 'diff', 'log', 'show', 'add', 'commit', 'ls-files', 'blame']);

function isReadOnly(segment) {
  if (/>|\btee\b|\bout-file\b|\bset-content\b|\badd-content\b/i.test(segment)) return false;
  const words = segment.trim().split(/\s+/).filter((w) => !/^\w+=/.test(w)); // VAR=값 건너뛰기
  const cmd = (words[0] || '').toLowerCase().replace(/^.*[\\/]/, '');
  if (cmd === 'git') {
    // git -C 폴더 같은 옵션을 건너뛰고 하위 명령을 찾는다
    let i = 1;
    while (i < words.length && words[i].startsWith('-')) i += words[i] === '-C' || words[i] === '-c' ? 2 : 1;
    return GIT_READ_ONLY.has((words[i] || '').toLowerCase());
  }
  return READ_ONLY.has(cmd);
}

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => { input += chunk; });
process.stdin.on('end', () => {
  let command = '';
  try {
    command = (JSON.parse(input).tool_input || {}).command || '';
  } catch {
    process.exit(0); // 입력을 읽을 수 없으면 판단하지 않고 통과
  }

  // ; & | 줄바꿈으로 나눈 각 명령마다 검사
  const blocked = command
    .split(/\n|;|&&|\|\||\||&/)
    .some((segment) => PROTECTED.test(segment) && !isReadOnly(segment));

  if (blocked) {
    process.stderr.write(
      '차단됨: 권한 설정 파일(.claude/settings*.json)과 훅(.claude/hooks/)은 이 프로젝트에서 수정할 수 없습니다 ' +
      '(.claude/hooks/protect-settings.js). 바꿔야 하면 사용자에게 직접 수정해 달라고 요청하세요.\n'
    );
    process.exit(2);
  }
  process.exit(0);
});
