'use strict';

/**
 * PreToolUse 훅: 인터넷에서 받은 스크립트를 바로 실행하는 명령을 막는다.
 *   예) curl ... | bash, wget -qO- ... | sh, bash <(curl ...), sh -c "$(curl ...)",
 *       iwr ... | iex (PowerShell)
 *
 * 퍼미션 거부 규칙은 명령의 앞부분만 비교하므로 파이프(|)로 이어진 이런 형태를
 * 확실히 잡지 못한다. 그래서 명령 전체를 정규식으로 검사한다.
 * 막을 때는 종료 코드 2로 끝내고, stderr의 메시지가 Claude에게 전달된다.
 */

const DOWNLOADERS = '(?:curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)';
const SHELLS = '(?:sudo\\s+)?(?:ba|z|da|k|fi)?sh|python3?|node|perl|ruby';

const PATTERNS = [
  // curl ... | bash, wget ... | sudo sh, curl ... | python
  new RegExp(`\\b${DOWNLOADERS}\\b[^\\n]*\\|\\s*(?:${SHELLS})\\b`, 'i'),
  // bash <(curl ...), sh -c "$(curl ...)", bash -c "`wget ...`"
  new RegExp(`\\b(?:ba|z|da|k)?sh\\b[^\\n]*(?:<\\(|\\$\\(|\`)\\s*${DOWNLOADERS}\\b`, 'i'),
  // PowerShell: iwr ... | iex
  new RegExp(`\\b${DOWNLOADERS}\\b[^\\n]*\\|\\s*(?:iex|invoke-expression)\\b`, 'i'),
  // PowerShell: iex (iwr ...), iex (New-Object Net.WebClient).DownloadString(...)
  new RegExp(`\\b(?:iex|invoke-expression)\\b[^\\n]*(?:\\b${DOWNLOADERS}\\b|downloadstring)`, 'i'),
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

  if (PATTERNS.some((re) => re.test(command))) {
    process.stderr.write(
      '차단됨: 인터넷에서 받은 스크립트를 바로 실행하는 명령은 이 프로젝트에서 금지되어 있습니다 ' +
      '(.claude/hooks/block-remote-exec.js). 필요하면 파일로 내려받아 내용을 확인한 뒤 사용자에게 실행을 요청하세요.\n'
    );
    process.exit(2);
  }
  process.exit(0);
});
