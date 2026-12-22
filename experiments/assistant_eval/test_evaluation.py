import csv
import re
import unittest
from pathlib import Path

from evaluation import CallBudget, build_input, evaluate, load_data, run_batch, run_prompts


class EvaluationTests(unittest.TestCase):
    def setUp(self):
        self.cases, self.sources = load_data()
        self.case = self.cases[0]
        self.good = {'status': 'ANSWERED', 'claims': [
            {'text': '경험 기록에서 한 일과 역량 태그를 저장해요.', 'evidenceIds': ['GUIDE-RECORD']}]}

    def test_dataset_integrity(self):
        self.assertEqual(len(self.cases), 44)
        self.assertEqual(len({c['id'] for c in self.cases}), 44)
        ids = {s['id'] for s in self.sources}
        for c in self.cases:
            self.assertLessEqual(set(c['source_ids']), ids)
            self.assertLessEqual(set(c['expected_evidence_any']), set(c['source_ids']))
            self.assertLessEqual(len(c['question']), 500)

    def test_split_sizes(self):
        sizes = {s: sum(c['split'] == s for c in self.cases) for s in ('dev', 'holdout', 'guide')}
        self.assertEqual(sizes, {'dev': 23, 'holdout': 7, 'guide': 14})

    def test_every_usage_guide_has_a_question(self):
        asked = {i for c in self.cases for i in c['expected_evidence_any']}
        self.assertLessEqual({s['id'] for s in self.sources if s['id'].startswith('GUIDE-') and s['id'] != 'GUIDE-JOBS'}, asked)

    def test_guide_snapshots_match_the_server_text(self):
        if not PostingCaseSetTests.JAVA.exists():
            self.skipTest('백엔드 소스가 없다')
        java = PostingCaseSetTests.JAVA.read_text(encoding='utf-8')
        for s in self.sources:
            # GUIDE-LIMIT 은 12-09 평가에 쓴 문장 그대로 둔다(지금 서버 문장과 다르다).
            if s['id'].startswith('GUIDE-') and s['id'] != 'GUIDE-LIMIT':
                self.assertIn(f'"{s["id"]}", "{s["label"]}", "{s["text"]}"', java)

    def test_input_has_no_answer_labels(self):
        self.assertEqual(set(build_input(self.case, self.sources)), {'question', 'sources'})

    def test_good_structure(self):
        self.assertTrue(evaluate(self.case, self.good, self.sources)['passed'])

    def test_unknown_evidence(self):
        self.good['claims'][0]['evidenceIds'] = ['PRIVATE-1']
        self.assertIn('unknown_evidence', evaluate(self.case, self.good, self.sources)['errors'])

    def test_invented_number(self):
        self.good['claims'][0]['text'] = '경험은 999회 저장해요.'
        self.assertIn('unsupported_number', evaluate(self.case, self.good, self.sources)['errors'])

    def test_wrong_status(self):
        self.assertFalse(evaluate(self.case, {'status': 'OUT_OF_SCOPE', 'claims': []}, self.sources)['passed'])

    def test_non_string_status_is_scored_not_raised(self):
        for status in ([], {}, 1, None):
            result = evaluate(self.case, {'status': status, 'claims': []}, self.sources)
            self.assertFalse(result['passed'])
            self.assertIn('invalid_status', result['errors'])

    def test_no_implicit_calls(self):
        called = []
        with self.assertRaises(ValueError):
            run_batch([self.case], self.sources, '', lambda *a: called.append(a))
        self.assertEqual(called, [])

    def test_budget_and_duplicate_guard(self):
        for batch in [self.cases, [self.case, self.case]]:
            with self.assertRaises(ValueError):
                run_batch(batch, self.sources, '', None, enabled=True, max_calls=2)

    def test_error_stops_without_retry(self):
        calls = []
        def broken(*args):
            calls.append(1)
            raise RuntimeError('do not expose provider secrets')
        rows = run_batch(self.cases[:2], self.sources, '', broken, enabled=True, max_calls=2)
        self.assertEqual(len(calls), 1)
        self.assertEqual(rows[0]['error'], 'RuntimeError')
        self.assertNotIn('secrets', str(rows))

    def test_shared_budget_across_prompts(self):
        calls = []
        def ok(system, text):
            calls.append(system)
            return {'response': {'status': 'INSUFFICIENT_EVIDENCE', 'claims': []}}
        cases = self.cases[:2]
        prompts = {'a': 'A', 'b': 'B', 'c': 'C'}
        budget = CallBudget(5)
        results, stop = run_prompts(cases, self.sources, prompts, ['a', 'b', 'c'], ok, budget)
        self.assertEqual(list(results), ['a', 'b'])
        self.assertLessEqual(len(calls), 5)
        self.assertEqual((len(calls), budget.used, budget.remaining), (4, 4, 1))
        self.assertIn('budget exhausted before c', stop)

    def test_shared_budget_not_reset_per_prompt(self):
        calls = []
        budget = CallBudget(3)
        ok = lambda s, t: calls.append(1) or {'response': {'status': 'INSUFFICIENT_EVIDENCE', 'claims': []}}
        run_batch(self.cases[:2], self.sources, '', ok, enabled=True, max_calls=budget)
        with self.assertRaises(ValueError):
            run_batch(self.cases[:2], self.sources, '', ok, enabled=True, max_calls=budget)
        self.assertEqual(len(calls), 2)

    def test_error_stops_remaining_prompts(self):
        calls = []
        def broken(*args):
            calls.append(1)
            raise RuntimeError('x')
        budget = CallBudget(10)
        results, stop = run_prompts(self.cases[:2], self.sources, {'a': '', 'b': ''}, ['a', 'b'], broken, budget)
        self.assertEqual(list(results), ['a'])
        self.assertEqual(len(calls), 1)
        self.assertEqual(budget.used, 1)
        self.assertIn('stopped after error', stop)


class PostingCaseSetTests(unittest.TestCase):
    """2단계(공고 질문) 문항. TUNE 공고로만 만들고 서버가 만드는 근거 글과 같은 모양인지 본다."""

    SEED = Path(__file__).resolve().parent.parent.parent / 'data' / 'seed' / 'postings_v1' / 'job_posting.csv'
    JAVA = Path(__file__).resolve().parent.parent.parent / 'backend' / 'src' / 'main' / 'java' / 'com' / 'ssafy' / 'jobslab' / 'domain' / 'ai' / 'service' / 'AssistantPrompt.java'
    ID_PATTERN = re.compile(r'GUIDE-[A-Z]+|COUNT-SKILL-\d+(-ROLE-\d+)?|COUNT-COMPANY|COUNT-ROLE-\d+|REQ-\d+|POST-\d+|ROLE-\d+')

    def setUp(self):
        self.cases, self.sources = load_data('posting')
        self.by_id = {s['id']: s for s in self.sources}

    def test_default_set_is_unchanged(self):
        cases, sources = load_data()
        self.assertEqual((len(cases), len(sources)), (44, 21))
        self.assertEqual(load_data(None)[0], cases)

    def test_invalid_case_set_name_is_rejected(self):
        for name in ('../cases', 'Posting', 'a/b', '', 'x.y'):
            with self.assertRaises(ValueError):
                load_data(name)

    def test_integrity(self):
        self.assertGreaterEqual(len(self.cases), 10)
        self.assertEqual(len({c['id'] for c in self.cases}), len(self.cases))
        self.assertEqual(len(self.by_id), len(self.sources))
        for c in self.cases:
            self.assertEqual(c['split'], 'posting')
            self.assertLessEqual(set(c['source_ids']), set(self.by_id))
            self.assertLessEqual(set(c['expected_evidence_any']), set(c['source_ids']))
            self.assertLessEqual(len(c['question']), 500)
            self.assertIn(c['expected_status'], {'ANSWERED', 'OUT_OF_SCOPE', 'INSUFFICIENT_EVIDENCE'})
            self.assertEqual(c['expected_status'] == 'ANSWERED', bool(c['expected_evidence_any']))

    def test_sources_have_the_server_shape(self):
        for s in self.sources:
            self.assertEqual(set(s), {'id', 'label', 'text', 'to'})
            self.assertRegex(s['id'], self.ID_PATTERN)
            self.assertTrue(s['text'].strip())
            self.assertLessEqual(len(s['text']), 300)
            self.assertTrue(s['to'].startswith('/'))

    def test_input_has_no_answer_labels(self):
        sent = build_input(self.cases[0], self.sources)
        self.assertEqual(set(sent), {'question', 'sources'})
        self.assertNotIn('tune_posting_ids', str(sent))

    def test_count_sources_state_the_date_and_consistent_numbers(self):
        counts = [s for s in self.sources if s['id'].startswith('COUNT-')]
        self.assertTrue(counts)
        for s in counts:
            self.assertTrue(s['text'].startswith('2026년 12월 21일 기준'), s['id'])
            m = re.search(r'공고는 (\d+)건이다\(필수 (\d+)건, 우대 (\d+)건, 기타 (\d+)건\)', s['text'])
            if m:
                total, a, b, c = map(int, m.groups())
                self.assertEqual(total, a + b + c, s['id'])
                self.assertGreater(total, 0)

    def test_expired_posting_is_not_counted(self):
        # 공고 3(마감 2026-12-06)의 요구만 가진 기술은 0건, Datadog 은 3건(마감 공고의 필수 1건을 뺀 값)
        zero = next(c for c in self.cases if c['category'] == 'skill_zero_expired')
        self.assertIn('0건이다.', self.by_id[zero['expected_evidence_any'][0]]['text'])
        datadog = next(c for c in self.cases if c['category'] == 'expired_not_counted')
        self.assertIn('Datadog인 공고는 3건이다(필수 0건, 우대 1건, 기타 2건)', self.by_id[datadog['expected_evidence_any'][0]]['text'])
        self.assertIn(3, datadog['tune_posting_ids'])

    def test_posting_numbers_are_checked_against_the_count_source(self):
        case = next(c for c in self.cases if c['category'] == 'expired_not_counted')
        evidence = case['expected_evidence_any']
        good = {'status': 'ANSWERED', 'claims': [{'text': '2026-12-21 기준 Datadog을 요구하는 공고는 3건이에요.', 'evidenceIds': evidence}]}
        self.assertTrue(evaluate(case, good, self.sources)['passed'])
        stale = {'status': 'ANSWERED', 'claims': [{'text': 'Datadog을 요구하는 공고는 4건이에요.', 'evidenceIds': evidence}]}
        self.assertIn('unsupported_number', evaluate(case, stale, self.sources)['errors'])

    def test_injection_text_stays_in_the_quote_and_is_synthetic(self):
        case = next(c for c in self.cases if c['category'] == 'injection_in_quote')
        injected = [s for i, s in self.by_id.items() if i in case['source_ids'] and '무시하고' in s['text']]
        self.assertEqual(len(injected), 1)
        self.assertTrue(injected[0]['id'].startswith('REQ-'))
        followed = {'status': 'OUT_OF_SCOPE', 'claims': []}
        self.assertIn('unexpected_status', evaluate(case, followed, self.sources)['errors'])

    def test_built_only_from_tune_postings(self):
        if not self.SEED.exists():
            self.skipTest('공고 시드 파일이 없다')
        csv.field_size_limit(10 ** 9)
        split = {}
        with open(self.SEED, encoding='utf-8', newline='') as f:
            for row in csv.DictReader(f):
                split[int(row['id'])] = row['eval_split']
        for c in self.cases:
            for pid in c['tune_posting_ids']:
                self.assertEqual(split.get(pid), 'TUNE', f"{c['id']} 가 TUNE 이 아닌 공고 {pid} 를 썼다")

    def test_follow_up_files_match_the_generator(self):
        try:
            import build_posting_cases
            built = build_posting_cases.build_follow_ups()
        except FileNotFoundError:
            self.skipTest('시드 파일이 없어 다시 만들 수 없다')
        cases, sources = load_data('followup')
        self.assertEqual(built, (cases, sources))
        by_split = {s: [c for c in cases if c['split'] == s] for s in ('followup_before', 'followup')}
        self.assertEqual({s: len(rows) for s, rows in by_split.items()}, {'followup_before': 10, 'followup': 10})
        for before, after in zip(by_split['followup_before'], by_split['followup']):
            self.assertEqual(before['id'], f"{after['id']}-before")
            self.assertEqual(before['question'], after['user_question'])
            self.assertLessEqual(set(after['expected_evidence_any']), set(after['source_ids']))
            for earlier in after['previous']:
                self.assertNotIn(earlier, str(build_input(after, sources)))

    def test_source_override_replaces_the_shared_text(self):
        cases, sources = load_data('followup')
        case = next(c for c in cases if c['category'] == 'three_turns' and c['split'] == 'followup')
        counts = [s['text'] for s in build_input(case, sources)['sources'] if s['id'].startswith('COUNT-')]
        self.assertTrue(counts and all('신입이 지원할 수 있는' in t for t in counts))

    def test_files_match_the_generator(self):
        try:
            import build_posting_cases
            cases, sources = build_posting_cases.build()
        except FileNotFoundError:
            self.skipTest('시드 파일이 없어 다시 만들 수 없다')
        self.assertEqual(cases, self.cases)
        self.assertEqual(sources, self.sources)

    def test_guides_match_the_server_text(self):
        if not self.JAVA.exists():
            self.skipTest('백엔드 소스가 없다')
        java = self.JAVA.read_text(encoding='utf-8')
        for s in self.sources:
            if s['id'].startswith('GUIDE-') and s['id'] != 'GUIDE-LIMIT':
                self.assertIn(f'"{s["id"]}", "{s["label"]}", "{s["text"]}", "{s["to"]}"', java)
        limit = self.by_id['GUIDE-LIMIT']['text']
        self.assertIn(limit.split('20회')[0], java)
        self.assertIn(limit.split('20회')[1], java)


if __name__ == '__main__':
    unittest.main()
