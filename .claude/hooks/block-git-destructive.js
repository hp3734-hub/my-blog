'use strict';

/**
 * PreToolUse 훅: 되돌리기 어려운 git 명령을 막는다.
 *   - git push --force / -f / --force-with-lease / +브랜치 (강제 푸시)
 *   - git reset --hard
 *
 * 퍼미션 거부 규칙은 명령의 앞부분만 비교하므로
 * `git push origin main --force`처럼 옵션이 뒤에 오는 형태를 놓친다.
 * 그래서 명령 전체를 검사한다. 막을 때는 종료 코드 2로 끝낸다.
 */

// 한 git 명령 안에서만 찾는다 (; & | 줄바꿈에서 끊는다)
const SEG = '[^\\n;&|]*';

const RULES = [
  {
    name: '강제 푸시(git push --force)',
    re: new RegExp(
      `\\bgit\\b${SEG}\\bpush\\b${SEG}` +
      '(?:\\s--force(?:-with-lease|-if-includes)?\\b|\\s-[a-zA-Z]*f[a-zA-Z]*\\b|\\s\\+[^\\s]+)',
      'i'
    ),
  },
  {
    name: 'git reset --hard',
    re: new RegExp(`\\bgit\\b${SEG}\\breset\\b${SEG}\\s--hard\\b`, 'i'),
  },
];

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

  const hit = RULES.find((rule) => rule.re.test(command));
  if (hit) {
    process.stderr.write(
      `차단됨: ${hit.name}은(는) 이 프로젝트에서 금지되어 있습니다 ` +
      '(.claude/hooks/block-git-destructive.js). 꼭 필요하면 사용자에게 직접 실행해 달라고 요청하세요.\n'
    );
    process.exit(2);
  }
  process.exit(0);
});
