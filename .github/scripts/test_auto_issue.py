"""auto_issue.py 테스트. 실행: python -m unittest discover -s .github/scripts -p "test_*.py" """
import unittest

import auto_issue as ai

TEMPLATE_BODY = """## 목적

## 주요 변경

## 검증 결과

- 수행한 명령 또는 시나리오와 실제 결과:
- 미실행 항목과 이유:

## 트러블슈팅

### 한 줄 요약

### 증상

### 원인 (직접 원인 / 근본 원인 / 왜 미리 못 잡았는지)

## 리뷰

- [ ] 중요한 변경이라면 다른 팀원 한 명이 목적, 연결 지점, 검증 근거를 확인한다.
"""

CODEX = 'chatgpt-codex-connector[bot]'


def finding(cid, prio='P2', title='Serialize follower validation', path='FollowController.java', line=42):
    return {'id': cid, 'user': {'login': CODEX}, 'in_reply_to_id': None, 'path': path, 'original_line': line,
            'html_url': f'https://example/discussion_r{cid}',
            'body': f'**<sub><sub>![{prio} Badge](https://img.shields.io/badge/{prio}-yellow)</sub></sub>  {title}**\n\n설명'}


def reply(cid, to, body='반영했습니다 (b17ea63).'):
    return {'id': cid, 'user': {'login': 'inji0212'}, 'in_reply_to_id': to, 'body': body}


def pr(number=54, title='feat: 팔로우 API (W3-01)', body='## 목적\n팔로우\n', merged=True, labels=()):
    return {'number': number, 'title': title, 'body': body, 'merged': merged,
            'labels': [{'name': l} for l in labels], 'user': {'login': 'inji0212'},
            'head': {'ref': 'feature/W3-01-follow', 'sha': 'ccccccc3'}, 'base': {'ref': 'master'},
            'merge_commit_sha': 'abcdef1234', 'created_at': '2026-12-02T08:00:00Z', 'merged_at': '2026-12-02T12:32:52Z'}


class FakeGitHub:
    def __init__(self):
        self.issues, self.labels, self.calls, self.next = {}, {'bug'}, [], 100
        self.comments, self.reviews, self.commits, self.runs = [], [], [{'sha': 'aaaaaaa1'}, {'sha': 'ccccccc3'}], []
        self.jobs, self.logs, self.compare = {}, {}, []
        self.issue_comments, self.attempts, self.missing = {}, {}, set()

    def api(self, path, method='GET', payload=None):
        self.calls.append((method, path, payload))
        if path == '/labels' and method == 'POST':
            self.labels.add(payload['name'])
            return {}
        if path == '/issues' and method == 'POST':
            self.next += 1
            self.issues[self.next] = {'number': self.next, 'state': 'open', **payload}
            return self.issues[self.next]
        if path.endswith('/comments') and method == 'POST':
            return {}
        if path.startswith('/issues/') and method == 'PATCH':
            self.issues[int(path.split('/')[2])].update(payload)
            return {}
        if '/attempts/' in path and method == 'GET':
            parts = path.split('/')
            return self.attempts[(int(parts[3]), int(parts[5]))]
        if path.startswith('/compare/'):
            if path.split('/')[2].split('...')[0] in self.missing:  # force-push로 사라진 커밋
                raise ai.urllib.error.HTTPError(path, 404, 'Not Found', {}, None)
            return {'commits': self.compare}
        raise AssertionError(f'unexpected {method} {path}')

    def pages(self, path, key=None, limit=10):
        if path == '/labels':
            return [{'name': n} for n in self.labels]
        if path.startswith('/issues?'):
            return [dict(i) for i in self.issues.values()]
        if path.startswith('/issues/') and path.endswith('/comments'):
            return self.issue_comments.get(int(path.split('/')[2]), [])
        if path.endswith('/comments'):
            return self.comments
        if path.endswith('/reviews'):
            return self.reviews
        if path.endswith('/commits'):
            return self.commits
        if '/runs?' in path:
            return self.runs
        if path.endswith('/jobs'):
            return self.jobs[int(path.split('/')[3])]
        raise AssertionError(path)

    def text(self, path):
        return self.logs[int(path.split('/')[3])]

    def created(self):
        return [p for m, path, p in self.calls if m == 'POST' and path == '/issues']


class PureTest(unittest.TestCase):
    def test_fix_and_title(self):
        self.assertTrue(ai.is_fix('fix(scrap): 마감'))
        self.assertFalse(ai.is_fix('feat: 홈'))
        self.assertEqual(ai.issue_title(pr(title='fix: 경력 무관 누락')), '[버그] 경력 무관 누락 (PR #54)')
        self.assertEqual(ai.issue_title(pr()), '[트러블슈팅] 팔로우 API (W3-01) (PR #54)')

    def test_codex_findings_pair_replies(self):
        rows = [finding(1), finding(2, 'P1', 'Hide private posts'), reply(3, 1),
                {'id': 4, 'user': {'login': CODEX}, 'in_reply_to_id': None, 'body': '일반 코멘트'}]
        found = ai.codex_findings(rows)
        self.assertEqual([f['priority'] for f in found], ['P1', 'P2'])
        self.assertEqual(found[1]['title'], 'Serialize follower validation')
        self.assertEqual(found[1]['commits'], ['b17ea63'])
        self.assertEqual(found[0]['reply'], '')

    def test_template_only_is_placeholder(self):
        self.assertTrue(ai.is_placeholder(ai.find_section(ai.sections(TEMPLATE_BODY), '트러블슈팅')))

    def test_kst_and_cell(self):
        self.assertEqual(ai.kst('2026-12-02T12:32:52Z'), '2026-12-02 21:32 KST')
        self.assertEqual(ai.cell('a|b\nc'), 'a\\|b c')

    def test_error_lines(self):
        log = '2026-12-02T08:00:00.1Z ok\n2026-12-02T08:00:01.2Z  × eslint(no-unused-vars): never used\n'
        self.assertEqual(ai.error_lines(log), [' × eslint(no-unused-vars): never used'])

    def test_body_uses_troubleshooting_section(self):
        body = ('## 목적\n팔로우 정리\n\n## 선택 이유와 고려한 대안\n락 대신 유니크 키로 중복을 막았다\n\n'
                + TEMPLATE_BODY.replace('### 증상\n', '### 증상\n탈퇴 뒤 팔로우가 남음\n'))
        record = {'findings': [], 'change_requests': [], 'failures': [], 'failed_count': 0, 'fixes': []}
        text = ai.record_body(pr(title='fix: 팔로우', body=body), record)
        self.assertIn('탈퇴 뒤 팔로우가 남음', text)
        self.assertIn('## 기술적 고찰\n\n락 대신 유니크 키로 중복을 막았다', text)
        self.assertNotIn('(작성 필요)', text)
        self.assertNotIn('팔로우 정리', text)  # PR 목적 요약은 넣지 않는다
        self.assertTrue(text.startswith(ai.marker(54)))

    def test_draft_header(self):
        record = {'findings': [], 'change_requests': [], 'failures': [], 'failed_count': 0, 'fixes': []}
        text = ai.draft_file(pr(title='fix: 팔로우'), record)
        self.assertTrue(text.startswith('<!--\ntitle: [버그] 팔로우 (PR #54)\nlabels: bug,auto-issue\n'))


class MergedTest(unittest.TestCase):
    def test_passed_at_once_records_nothing(self):
        gh = FakeGitHub()
        ai.handle_merged(gh, pr())
        self.assertEqual(gh.created(), [])

    def test_fix_pr_is_recorded_and_closed(self):
        gh = FakeGitHub()
        ai.handle_merged(gh, pr(title='fix: 경력 무관 누락'))
        [issue] = gh.created()
        self.assertEqual(issue['labels'], ['bug', 'auto-issue'])
        self.assertEqual(gh.issues[101]['state'], 'closed')
        self.assertIn('(작성 필요)', issue['body'])

    def test_codex_findings_are_recorded(self):
        gh = FakeGitHub()
        gh.comments = [finding(1), reply(2, 1)]
        ai.handle_merged(gh, pr())
        [issue] = gh.created()
        self.assertEqual(issue['labels'], ['troubleshooting', 'auto-issue'])
        self.assertEqual(issue['title'], '[기술 트러블슈팅] 팔로우 API (W3-01) (PR #54)')
        self.assertIn('Codex 지적 1건', issue['body'])
        self.assertIn('| P2 | [Serialize follower validation](https://example/discussion_r1)', issue['body'])
        self.assertIn('반영했습니다 (b17ea63).', issue['body'])

    def test_ci_failure_then_pass_is_recorded(self):
        gh = FakeGitHub()
        gh.runs = [{'id': 5, 'conclusion': 'failure', 'head_sha': 'aaaaaaa1', 'created_at': '2026-12-02T08:37:44Z',
                    'html_url': 'https://run/5'},
                   {'id': 6, 'conclusion': 'failure', 'head_sha': 'zzzzzzz9', 'created_at': '2026-12-01T00:00:00Z',
                    'html_url': 'https://run/6'},  # 같은 브랜치 이름의 다른 PR 커밋
                   {'id': 7, 'conclusion': 'success', 'head_sha': 'ccccccc3', 'created_at': '2026-12-02T09:00:00Z'}]
        gh.jobs[5] = [{'id': 9, 'name': 'Frontend lint and build', 'conclusion': 'failure',
                       'steps': [{'name': 'Lint', 'conclusion': 'failure'}]}]
        gh.logs[9] = "src/api/mock/postings.js:773:20: Parameter 'skillId' is declared but never used\n×1 error\n"
        gh.commits.append({'sha': 'ddddddd4'})
        gh.compare = [{'sha': 'ddddddd4', 'commit': {'message': 'fix: skillId 이름 변경\n\n본문'}}]
        ai.handle_merged(gh, pr())
        [issue] = gh.created()
        for text in ('PR 검증 실패 뒤 코드 수정 1회', 'https://run/5', 'Frontend lint and build', 'Lint',
                     "'skillId' is declared but never used", '`ddddddd` fix: skillId 이름 변경'):
            self.assertIn(text, issue['body'])
        self.assertNotIn('https://run/6', issue['body'])

    def test_change_request_review_is_recorded(self):
        gh = FakeGitHub()
        gh.reviews = [{'state': 'CHANGES_REQUESTED', 'user': {'login': 'juhyung1'}, 'body': '검증 추가 부탁',
                       'html_url': 'https://review/1'}, {'state': 'APPROVED', 'user': {'login': 'ares-0410'}}]
        ai.handle_merged(gh, pr())
        [issue] = gh.created()
        self.assertIn('변경 요청 리뷰 1건', issue['body'])
        self.assertIn('juhyung1: 검증 추가 부탁', issue['body'])

    def test_linked_issue_gets_comment_instead(self):
        gh = FakeGitHub()
        ai.handle_merged(gh, pr(title='fix: 버그', body='Closes #12'))
        self.assertEqual(gh.created(), [])
        self.assertIn(('POST', '/issues/12/comments'), [(m, p) for m, p, _ in gh.calls])

    def test_skip_unmerged_optout_and_duplicate(self):
        for p in (pr(title='fix: a', merged=False), pr(title='fix: a', labels=['no-issue']),
                  pr(title='fix: a', body='[no-issue]')):
            gh = FakeGitHub()
            ai.handle_merged(gh, p)
            self.assertEqual(gh.created(), [])
        gh = FakeGitHub()
        ai.handle_merged(gh, pr(title='fix: a'))
        ai.handle_merged(gh, pr(title='fix: a'))
        self.assertEqual(len(gh.created()), 1)

    def test_template_comment_is_not_opt_out(self):
        body = '<!-- 기록하지 않으려면 [no-issue]를 적는다. 이슈가 있으면 Closes #번호 -->\n## 목적\n'
        self.assertFalse(ai.opted_out(pr(body=body)))
        self.assertTrue(ai.opted_out(pr(body=body + '[no-issue]')))
        self.assertEqual(ai.linked_issues('<!-- Closes #3 -->'), [])
        gh = FakeGitHub()
        ai.handle_merged(gh, pr(title='fix: a', body=body))
        self.assertEqual(len(gh.created()), 1)

    def test_no_jira_key_in_record(self):
        record = {'findings': [], 'change_requests': [], 'failures': [], 'failed_count': 0, 'fixes': []}
        self.assertNotIn('Jira', ai.record_body(pr(title='fix: a'), record))

    def test_linked_issue_comment_is_not_repeated(self):
        gh = FakeGitHub()
        gh.issue_comments[12] = [{'body': ai.marker(54) + '\n기존 기록'}]
        ai.handle_merged(gh, pr(title='fix: 버그', body='Closes #12'))
        self.assertNotIn(('POST', '/issues/12/comments'), [(m, p) for m, p, _ in gh.calls])

    def test_rerun_same_commit_then_pass_is_not_recorded(self):
        # 같은 커밋을 다시 실행해 통과: master 변경·외부 오류라 이 PR의 트러블슈팅이 아니다 (PR #155)
        gh = FakeGitHub()
        gh.runs = [{'id': 7, 'conclusion': 'success', 'run_attempt': 2, 'head_sha': 'ccccccc3',
                    'created_at': '2026-12-02T09:00:00Z', 'html_url': 'https://run/7'}]
        gh.attempts[(7, 1)] = {'conclusion': 'failure'}
        ai.handle_merged(gh, pr())
        self.assertEqual(gh.created(), [])

    def test_rerun_passed_then_later_commit_is_not_recorded(self):
        # 커밋 A가 재실행으로 통과한 뒤 README만 바꾼 B를 더해도 A의 실패는 코드 문제가 아니다 (PR #201 Codex P2)
        gh = FakeGitHub()
        gh.runs = [{'id': 7, 'conclusion': 'success', 'run_attempt': 2, 'head_sha': 'aaaaaaa1',
                    'created_at': '2026-12-02T09:00:00Z', 'html_url': 'https://run/7'},
                   {'id': 8, 'conclusion': 'success', 'head_sha': 'ccccccc3',
                    'created_at': '2026-12-02T10:00:00Z', 'html_url': 'https://run/8'}]
        gh.attempts[(7, 1)] = {'conclusion': 'failure'}
        gh.compare = [{'sha': 'ccccccc3', 'commit': {'message': 'docs: README'}}]
        ai.handle_merged(gh, pr())
        self.assertEqual(gh.created(), [])

    def test_master_merge_only_then_pass_is_not_recorded(self):
        gh = FakeGitHub()
        gh.runs = [{'id': 5, 'conclusion': 'failure', 'head_sha': 'aaaaaaa1', 'created_at': '2026-12-02T08:37:44Z',
                    'html_url': 'https://run/5'}]
        # compare는 git log 실패..head라 master에서 들어온 일반 커밋(PR 커밋 목록에 없음)도 섞인다 (PR #201 Codex P2)
        gh.compare = [{'sha': 'mmmmmmm1', 'commit': {'message': 'feat: 다른 팀원의 master 커밋'}},
                      {'sha': 'ccccccc3', 'parents': [{}, {}],
                       'commit': {'message': "Merge branch 'master' into feature/W3-01-follow"}}]
        ai.handle_merged(gh, pr())
        self.assertEqual(gh.created(), [])

    def test_team_review_comment_is_collaboration(self):
        gh = FakeGitHub()
        gh.comments = [{'id': 1, 'user': {'login': 'juhyung1'}, 'path': 'src/a/FollowService.java',
                        'body': '여기 트랜잭션 경계가 컨트롤러와 다릅니다', 'html_url': 'https://c/1'},
                       {'id': 2, 'user': {'login': 'inji0212'}, 'body': '작성자 메모', 'path': 'x'},
                       {'id': 3, 'user': {'login': 'juhyung1'}, 'in_reply_to_id': 2, 'body': '답글'},
                       {'id': 4, 'user': {'login': 'some-app[bot]'}, 'body': '봇', 'path': 'x'}]
        ai.handle_merged(gh, pr())
        [issue] = gh.created()
        self.assertEqual(issue['title'], '[협업 트러블슈팅] 팔로우 API (W3-01) (PR #54)')
        self.assertIn('팀원 리뷰 의견 1건', issue['body'])
        self.assertIn('의견 · juhyung1 `FollowService.java`: 여기 트랜잭션 경계가 컨트롤러와 다릅니다', issue['body'])

    def test_written_troubleshooting_alone_is_recorded(self):
        gh = FakeGitHub()
        body = TEMPLATE_BODY.replace('### 증상\n', '### 증상\nmaster와 같은 마이그레이션 번호가 충돌함\n')
        ai.handle_merged(gh, pr(body=body))
        [issue] = gh.created()
        self.assertIn('작성자 트러블슈팅 기록', issue['body'])
        self.assertIn('마이그레이션 번호가 충돌함', issue['body'])

    def test_force_pushed_failed_commit_is_recorded(self):
        gh = FakeGitHub()
        gh.missing = {'gone0000'}
        gh.runs = [{'id': 8, 'event': 'pull_request', 'conclusion': 'failure', 'head_sha': 'gone0000',
                    'created_at': '2026-12-02T09:30:00Z', 'html_url': 'https://run/8'},  # force-push로 사라진 커밋
                   {'id': 9, 'event': 'pull_request', 'conclusion': 'failure', 'head_sha': 'old00000',
                    'created_at': '2026-11-30T09:30:00Z', 'html_url': 'https://run/9'}]  # 같은 브랜치 이름의 예전 PR
        gh.jobs[8] = [{'id': 12, 'name': 'Backend build and test', 'conclusion': 'failure', 'steps': []}]
        gh.logs[12] = 'BUILD FAILED\n'
        ai.handle_merged(gh, pr())
        [issue] = gh.created()
        self.assertIn('https://run/8', issue['body'])
        self.assertNotIn('https://run/9', issue['body'])

    def test_read_only_client_refuses_writes(self):
        gh = ai.GitHub('token', 'o/r', read_only=True)
        with self.assertRaises(RuntimeError):
            gh.api('/issues', 'POST', {})


if __name__ == '__main__':
    unittest.main()
