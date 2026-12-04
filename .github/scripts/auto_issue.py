"""한 번에 통과하지 못한 PR을 병합할 때 GitHub 이슈로 기록한다.

기록 대상 (하나라도 해당하면):
- fix(hotfix) PR: 버그 수정
- PR Validation이 한 번 이상 실패한 뒤 통과한 PR
- Codex 리뷰 지적(P0~P3 배지)이나 사람의 '변경 요청' 리뷰를 받은 PR

동작:
- pull_request closed(병합) 이벤트에서 한 번 실행한다. 이슈를 만들고 바로 닫는다(해결된 기록).
- PR 본문에 `Closes #n`·`Refs #n` 같은 연결 이슈가 있으면 새로 만들지 않고 그 이슈에 같은 기록을 댓글로 단다.
- PR 본문의 `## 트러블슈팅` 절(템플릿)을 원인·해결로 옮기고, CI 실패와 Codex 지적은 자동으로 채운다.
- 끄기: PR 라벨 `no-issue` 또는 본문에 `[no-issue]`.

로컬 소급(읽기 전용, GitHub에 쓰지 않음):
  GITHUB_TOKEN=... python auto_issue.py --backfill --out <폴더> [--from 1] [--to 999]
  → 기록 대상인 과거 병합 PR마다 auto-pr-<번호>.md 초안 파일을 만든다.
"""
import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta

REPO_DEFAULT = 'juhyung1/final_pjt'
VALIDATION_WORKFLOW = 'pr-validation.yml'
CODEX_BOT = 'chatgpt-codex-connector'
LABEL_AUTO = 'auto-issue'
LABEL_TROUBLE = 'troubleshooting'
OPT_OUT_LABEL = 'no-issue'
OPT_OUT_TEXT = '[no-issue]'
MAX_BODY = 60000  # GitHub 이슈 본문 한도 65536자보다 여유 있게

TITLE_TYPE = re.compile(r'^\s*([a-zA-Z]+)(\([^)]*\))?!?\s*:\s*')
LINKED = re.compile(r'(?i)\b(close[sd]?|fix(e[sd])?|resolve[sd]?|refs?)\s*:?\s+#(\d+)\b')
HTML_COMMENT = re.compile(r'<!--.*?-->', re.S)
BADGE = re.compile(r'\b(P[0-3]) Badge')
FINDING_TITLE = re.compile(r'</sub></sub>\s*(.*?)\*\*', re.S)
COMMIT = re.compile(r'(?<![0-9a-zA-Z])[0-9a-f]{7,40}(?![0-9a-zA-Z])')
# 오류 단어, lint 기호, 또는 '파일:줄:열' 위치(oxlint·컴파일러 출력)가 있는 줄
ERROR_HINT = re.compile(r'(?i)(error|failed|failure|exception|✖|×|assert|eslint\(|oxlint|\S+\.\w+:\d+:\d+)')


# ---------- 순수 함수 (테스트 대상) ----------

def marker(number):
    return f'<!-- auto-issue:pr={number} -->'


def is_fix(title):
    m = TITLE_TYPE.match(title or '')
    return bool(m) and m.group(1).lower() in ('fix', 'hotfix')


def strip_type(title):
    return TITLE_TYPE.sub('', title or '', count=1).strip() or (title or '').strip()


def visible(body):
    """PR 템플릿의 안내 주석(<!-- -->)을 뺀 본문. 안내문 속 [no-issue]·Closes #를 작성자 표시로 보지 않는다."""
    return HTML_COMMENT.sub('', body or '')


def opted_out(pr):
    labels = {l.get('name') for l in pr.get('labels') or []}
    return OPT_OUT_LABEL in labels or OPT_OUT_TEXT in visible(pr.get('body'))


def linked_issues(body):
    return sorted({int(m.group(3)) for m in LINKED.finditer(visible(body))})


def kst(iso):
    if not iso:
        return '?'
    t = datetime.strptime(iso[:19], '%Y-%m-%dT%H:%M:%S') + timedelta(hours=9)
    return t.strftime('%Y-%m-%d %H:%M KST')


def sections(body):
    """'## 제목' 단위로 나눈다. 반환: [(제목, 내용)] (HTML 주석 제거)."""
    text = re.sub(r'<!--.*?-->', '', body or '', flags=re.S)
    result, title, buf = [], None, []
    for line in text.splitlines():
        m = re.match(r'^##\s+(?!#)(.+?)\s*$', line)
        if m:
            if title is not None:
                result.append((title, '\n'.join(buf).strip()))
            title, buf = m.group(1).strip(), []
        elif title is not None:
            buf.append(line)
    if title is not None:
        result.append((title, '\n'.join(buf).strip()))
    return result


def find_section(secs, *names):
    for title, content in secs:
        if any(title.startswith(n) for n in names):
            return content
    return ''


def is_placeholder(content):
    """템플릿 그대로(빈 칸, '- 항목:', 소제목만)면 쓴 내용이 없는 것으로 본다."""
    lines = [l.strip() for l in (content or '').splitlines() if l.strip()]
    meaningful = [l for l in lines if not re.fullmatch(r'[-*]\s*[^:]*:\s*', l)
                  and not re.fullmatch(r'[-*]\s*\[ \].*', l) and not l.startswith('###')]
    return not meaningful


def cell(text, limit=160):
    text = re.sub(r'\s+', ' ', text or '').strip().replace('|', '\\|')
    return text if len(text) <= limit else text[:limit - 1] + '…'


def codex_findings(review_comments):
    """Codex 인라인 지적과 사람 답글을 짝짓는다."""
    replies = {}
    for c in review_comments:
        login = (c.get('user') or {}).get('login', '')
        if c.get('in_reply_to_id') and not login.startswith(CODEX_BOT):
            replies.setdefault(c['in_reply_to_id'], c)
    findings = []
    for c in review_comments:
        login = (c.get('user') or {}).get('login', '')
        badge = BADGE.search(c.get('body') or '')
        if not login.startswith(CODEX_BOT) or not badge or c.get('in_reply_to_id'):
            continue
        title = FINDING_TITLE.search(c['body'])
        reply = replies.get(c['id'])
        reply_body = (reply or {}).get('body') or ''
        findings.append({
            'priority': badge.group(1),
            'title': title.group(1).strip() if title else '(제목 없음)',
            # 표에는 파일 이름과 줄만 둔다. 전체 경로는 지적 링크에서 볼 수 있다.
            'where': os.path.basename(c.get('path') or '?')
                     + (f':{c.get("original_line") or c.get("line")}' if (c.get('original_line') or c.get('line')) else ''),
            'url': c.get('html_url', ''),
            'reply': reply_body,
            'commits': COMMIT.findall(reply_body),
        })
    return sorted(findings, key=lambda f: f['priority'])


def change_requests(reviews):
    return [r for r in reviews if r.get('state') == 'CHANGES_REQUESTED']


def error_lines(log, limit=25):
    """작업 로그에서 오류로 보이는 줄만 뽑는다. 타임스탬프 접두어는 지운다."""
    picked = []
    for raw in (log or '').splitlines():
        line = re.sub(r'^\d{4}-\d{2}-\d{2}T[\d:.]+Z\s?', '', raw).rstrip()
        if line and ERROR_HINT.search(line) and not line.startswith('##[group]'):
            picked.append(line[:300])
    return picked[-limit:]


def reasons(pr, record):
    out = []
    if is_fix(pr.get('title')):
        out.append('fix PR')
    if record['failures']:
        out.append(f'PR 검증 실패 {record["failed_count"]}회')
    if record['findings']:
        out.append(f'Codex 지적 {len(record["findings"])}건')
    if record['change_requests']:
        out.append(f'변경 요청 리뷰 {len(record["change_requests"])}건')
    return out


def should_record(pr, record):
    return bool(reasons(pr, record))


def issue_title(pr):
    prefix = '[버그]' if is_fix(pr.get('title')) else '[트러블슈팅]'
    return f'{prefix} {strip_type(pr.get("title"))} (PR #{pr["number"]})'


def issue_labels(pr):
    return ['bug' if is_fix(pr.get('title')) else LABEL_TROUBLE, LABEL_AUTO]


def record_body(pr, record):
    number = pr['number']
    secs = sections(pr.get('body'))
    head = (pr.get('head') or {}).get('ref', '?')
    base = (pr.get('base') or {}).get('ref', '?')
    author = (pr.get('user') or {}).get('login', '?')
    parts = [
        marker(number),
        f'> PR #{number}이 한 번에 통과하지 못해 병합할 때 자동으로 남긴 기록이다. 사유: {" · ".join(reasons(pr, record))}',
        '> 원인·해결은 PR 본문 `## 트러블슈팅` 절에서 옮겼다. 비어 있으면 이 이슈를 직접 고치거나 AI 세션에 이 이슈 번호를 주고 채워 달라고 한다.',
        '',
        f'- PR: #{number} `{head}` → `{base}` · 작성자 {author} · 병합 {kst(pr.get("merged_at"))}'
        f' · 병합 커밋 `{(pr.get("merge_commit_sha") or "")[:7]}`',
        '',
    ]
    trouble = find_section(secs, '트러블슈팅')
    if trouble and not is_placeholder(trouble):
        parts += [trouble, '']
    else:
        parts += ['### 한 줄 요약', '(작성 필요)', '', '### 원인 (직접 원인 / 근본 원인 / 왜 미리 못 잡았는지)', '(작성 필요)', '']
        for name, heading in (('목적', 'PR 목적'), ('주요 변경', '해결 (PR 주요 변경)'), ('선택 이유', '고려한 대안')):
            content = find_section(secs, name)
            if content and not is_placeholder(content):
                parts += [f'### {heading}', content, '']
        parts += ['### 배운 점·재발 방지', '- [ ] (작성 필요)', '']

    if record['findings']:
        parts += ['## Codex 리뷰 지적 (자동)', '', '| 우선순위 | 지적 | 위치 | 답글·반영 |', '|---|---|---|---|']
        for f in record['findings']:
            reply = cell(f['reply'], 200) if f['reply'] else '답글 없음'
            parts.append(f'| {f["priority"]} | [{cell(f["title"], 120)}]({f["url"]}) | `{cell(f["where"], 80)}` | {reply} |')
        parts.append('')
    if record['change_requests']:
        parts += ['## 변경 요청 리뷰 (자동)', '']
        for r in record['change_requests']:
            who = (r.get('user') or {}).get('login', '?')
            parts.append(f'- {who}: {cell(r.get("body"), 300) or "(본문 없음)"} ({r.get("html_url", "")})')
        parts.append('')
    if record['failures']:
        parts += [f'## PR 검증 실패 (자동, 총 {record["failed_count"]}회 중 최근 {len(record["failures"])}회)', '']
        for f in record['failures']:
            parts.append(f'- 실패 run: {f["url"]} (커밋 `{f["sha"][:7]}`, {kst(f["created_at"])})')
            for job in f['jobs']:
                parts.append(f'  - 작업 `{job["name"]}` · 실패 단계: {", ".join(job["steps"]) or "단계 정보 없음"}')
                if job['errors']:
                    parts.append('\n```text\n' + '\n'.join(job['errors']) + '\n```')
        parts += ['', '고친 커밋 (마지막 실패 뒤):']
        parts += [f'- {c}' for c in record['fixes']] or ['- 확인 못 함']
        parts.append('')
    parts += ['## 관련', f'- Refs #{number}']
    return truncate('\n'.join(parts) + '\n')


def truncate(text):
    if len(text) <= MAX_BODY:
        return text
    return text[:MAX_BODY - 40] + '\n\n…(길어서 잘림)\n'


def draft_file(pr, record):
    """소급용 초안: 다른 이슈 초안과 같은 머리말 형식."""
    assignee = (pr.get('user') or {}).get('login', '')
    header = (f'<!--\ntitle: {issue_title(pr)}\nlabels: {",".join(issue_labels(pr))}\n'
              f'assignees: {assignee}\nstate: closed\n-->\n')
    return header + record_body(pr, record)


# ---------- GitHub API ----------

class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class GitHub:
    def __init__(self, token, repo, read_only=False):
        self.token, self.base, self.read_only = token, f'https://api.github.com/repos/{repo}', read_only

    def _request(self, url, method='GET', payload=None, raw=False):
        if self.read_only and method != 'GET':
            raise RuntimeError(f'read-only mode: refused {method} {url}')
        data = None if payload is None else json.dumps(payload).encode()
        req = urllib.request.Request(url, data=data, method=method, headers={
            'Authorization': 'Bearer ' + self.token,
            'Accept': 'application/vnd.github+json',
            'Content-Type': 'application/json',
            'User-Agent': 'final-pjt-auto-issue',
        })
        opener = urllib.request.build_opener(_NoRedirect) if raw else urllib.request.build_opener()
        try:
            with opener.open(req, timeout=30) as res:
                body = res.read()
        except urllib.error.HTTPError as e:
            if raw and e.code in (301, 302, 303, 307, 308):
                # 로그는 저장소 밖 주소로 넘겨준다. 토큰을 그쪽에 보내지 않는다.
                with urllib.request.urlopen(e.headers['Location'], timeout=30) as res:
                    return res.read().decode('utf-8', 'replace')
            raise
        if raw:
            return body.decode('utf-8', 'replace')
        return json.loads(body) if body else None

    def api(self, path, method='GET', payload=None):
        return self._request(self.base + path, method, payload)

    def pages(self, path, key=None, limit=10):
        sep = '&' if '?' in path else '?'
        for page in range(1, limit + 1):
            data = self.api(f'{path}{sep}per_page=100&page={page}')
            rows = data[key] if key else data
            yield from rows
            if len(rows) < 100:
                return

    def text(self, path):
        return self._request(self.base + path, raw=True)


def belongs_to(run, pr, shas):
    """같은 브랜치 이름의 run이 이 PR 것인지. 지금 커밋 목록에 있으면 이 PR 것이다.
    force-push로 사라진 커밋의 run은 PR이 열려 있던 동안(생성~병합) pull_request 이벤트로 돈 것이면 이 PR 것으로 본다.
    같은 브랜치 이름을 다시 쓴 다른 PR의 run은 시간 범위가 달라 빠진다."""
    if run.get('head_sha') in shas:
        return True
    opened, merged, at = pr.get('created_at'), pr.get('merged_at'), run.get('created_at')
    return (run.get('event') == 'pull_request' and bool(opened and merged and at)
            and opened <= at <= merged)


def collect(gh, pr):
    """PR 하나의 Codex 지적·변경 요청·CI 실패를 모은다 (읽기만)."""
    number = pr['number']
    findings = codex_findings(list(gh.pages(f'/pulls/{number}/comments')))
    reviews = change_requests(list(gh.pages(f'/pulls/{number}/reviews')))
    shas = {c['sha'] for c in gh.pages(f'/pulls/{number}/commits', limit=3)}
    branch = urllib.parse.quote((pr.get('head') or {}).get('ref', ''), safe='')
    runs = []  # 실패한 시도: (run, 시도 번호). "실패한 작업만 다시 실행"으로 통과한 run은 이전 시도를 본다
    for r in gh.pages(f'/actions/workflows/{VALIDATION_WORKFLOW}/runs?branch={branch}',
                      key='workflow_runs', limit=3):
        if not belongs_to(r, pr, shas):
            continue
        attempt = r.get('run_attempt') or 1
        if r.get('conclusion') == 'failure':
            runs.append((r, attempt))
        for n in range(1, attempt):
            if gh.api(f'/actions/runs/{r["id"]}/attempts/{n}').get('conclusion') == 'failure':
                runs.append((r, n))
    runs.sort(key=lambda x: (x[0]['created_at'], x[1]))
    failures = []
    for r, n in runs[-3:]:
        jobs = []
        for job in gh.pages(f'/actions/runs/{r["id"]}/attempts/{n}/jobs', key='jobs', limit=1):
            if job.get('conclusion') != 'failure':
                continue
            steps = [s['name'] for s in job.get('steps') or [] if s.get('conclusion') == 'failure']
            try:
                errors = error_lines(gh.text(f'/actions/jobs/{job["id"]}/logs'))
            except Exception as e:  # 로그 만료·삭제
                errors = [f'(로그를 읽지 못함: {type(e).__name__})']
            jobs.append({'name': job['name'], 'steps': steps, 'errors': errors})
        url = r['html_url'] + (f'/attempts/{n}' if n != (r.get('run_attempt') or 1) else '')
        failures.append({'url': url, 'sha': r['head_sha'], 'created_at': r['created_at'], 'jobs': jobs})
    fixes = []
    if failures:
        try:
            diff = gh.api(f'/compare/{failures[-1]["sha"]}...{pr["head"]["sha"]}')
            fixes = [f'`{c["sha"][:7]}` {c["commit"]["message"].splitlines()[0]}'
                     for c in diff.get('commits', [])][-10:]
        except urllib.error.HTTPError:
            pass
    return {'findings': findings, 'change_requests': reviews, 'failures': failures,
            'failed_count': len(runs), 'fixes': fixes}


def ensure_labels(gh, names):
    have = {l['name'] for l in gh.pages('/labels')}
    colors = {LABEL_AUTO: 'ededed', LABEL_TROUBLE: 'd93f0b'}
    for name in names:
        if name not in have:
            try:
                gh.api('/labels', 'POST', {'name': name, 'color': colors.get(name, 'cccccc')})
            except urllib.error.HTTPError as e:
                if e.code != 422:  # 동시에 만들어진 경우
                    raise


def already_recorded(gh, number):
    for issue in gh.pages(f'/issues?state=all&labels={LABEL_AUTO}'):
        if 'pull_request' not in issue and (issue.get('body') or '').startswith(marker(number)):
            return issue
    return None


def handle_merged(gh, pr):
    number = pr['number']
    if not pr.get('merged'):
        print(f'PR #{number}: closed without merge, skip')
        return
    if opted_out(pr):
        print(f'PR #{number}: opted out')
        return
    if already_recorded(gh, number):
        print(f'PR #{number}: already recorded')
        return
    record = collect(gh, pr)
    if not should_record(pr, record):
        print(f'PR #{number}: passed at once, nothing to record')
        return
    body = record_body(pr, record)
    linked = linked_issues(pr.get('body'))
    if linked:
        # 같은 작업을 다시 실행해도 댓글이 두 번 달리지 않게 표식을 확인한다
        if any((c.get('body') or '').startswith(marker(number))
               for c in gh.pages(f'/issues/{linked[0]}/comments')):
            print(f'PR #{number}: already recorded on #{linked[0]}')
            return
        gh.api(f'/issues/{linked[0]}/comments', 'POST', {'body': body})
        print(f'PR #{number}: recorded as comment on #{linked[0]}')
        return
    labels = issue_labels(pr)
    ensure_labels(gh, labels)
    payload = {'title': issue_title(pr), 'body': body, 'labels': labels}
    author = (pr.get('user') or {}).get('login')
    if author:
        payload['assignees'] = [author]
    try:
        issue = gh.api('/issues', 'POST', payload)
    except urllib.error.HTTPError as e:
        if e.code != 422 or 'assignees' not in payload:  # 담당자로 지정할 수 없는 계정
            raise
        payload.pop('assignees')
        issue = gh.api('/issues', 'POST', payload)
    gh.api(f'/issues/{issue["number"]}', 'PATCH', {'state': 'closed', 'state_reason': 'completed'})
    print(f'PR #{number}: recorded as issue #{issue["number"]} ({", ".join(reasons(pr, record))})')


def backfill(gh, out, start, end):
    os.makedirs(out, exist_ok=True)
    count = 0
    for item in gh.pages('/pulls?state=closed&sort=created&direction=asc'):
        number = item['number']
        if not (start <= number <= end) or not item.get('merged_at'):
            continue
        pr = gh.api(f'/pulls/{number}')
        if opted_out(pr):
            continue
        record = collect(gh, pr)
        if not should_record(pr, record):
            continue
        path = os.path.join(out, f'auto-pr-{number:03d}.md')
        with open(path, 'w', encoding='utf-8', newline='\n') as f:
            f.write(draft_file(pr, record))
        count += 1
        print(f'PR #{number}: {", ".join(reasons(pr, record))} -> {path}')
    print(f'{count} drafts written')


def main(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument('--backfill', action='store_true')
    parser.add_argument('--out')
    parser.add_argument('--from', dest='start', type=int, default=1)
    parser.add_argument('--to', dest='end', type=int, default=10 ** 9)
    args = parser.parse_args(argv)
    sys.stdout.reconfigure(encoding='utf-8')  # Windows 콘솔에서 한글 로그가 깨지지 않게
    repo = os.environ.get('GITHUB_REPOSITORY', REPO_DEFAULT)
    if args.backfill:
        if not args.out:
            parser.error('--backfill needs --out')
        backfill(GitHub(os.environ['GITHUB_TOKEN'], repo, read_only=True), args.out, args.start, args.end)
        return
    with open(os.environ['GITHUB_EVENT_PATH'], encoding='utf-8') as f:
        event = json.load(f)
    if os.environ.get('GITHUB_EVENT_NAME') != 'pull_request' or event.get('action') != 'closed':
        print('skip: not a closed pull_request event')
        return
    handle_merged(GitHub(os.environ['GITHUB_TOKEN'], repo), event['pull_request'])


if __name__ == '__main__':
    try:
        main()
    except urllib.error.HTTPError as e:
        # 토큰·본문을 찍지 않고 상태만 남긴다.
        print(f'GitHub API error {e.code} {e.reason}', file=sys.stderr)
        sys.exit(1)
