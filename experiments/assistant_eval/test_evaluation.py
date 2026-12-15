import unittest
from evaluation import CallBudget, build_input, evaluate, load_data, run_batch, run_prompts


class EvaluationTests(unittest.TestCase):
    def setUp(self):
        self.cases, self.sources = load_data()
        self.case = self.cases[0]
        self.good = {'status': 'ANSWERED', 'claims': [
            {'text': '경험 기록에서 한 일과 역량 태그를 저장해요.', 'evidenceIds': ['GUIDE-RECORD']}]}

    def test_dataset_integrity(self):
        self.assertEqual(len(self.cases), 30)
        self.assertEqual(len({c['id'] for c in self.cases}), 30)
        ids = {s['id'] for s in self.sources}
        for c in self.cases:
            self.assertLessEqual(set(c['source_ids']), ids)
            self.assertLessEqual(set(c['expected_evidence_any']), set(c['source_ids']))
            self.assertLessEqual(len(c['question']), 500)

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


if __name__ == '__main__':
    unittest.main()
