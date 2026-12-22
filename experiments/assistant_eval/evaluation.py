"""Offline evaluation and a budgeted, opt-in provider interface. No network client."""
from __future__ import annotations

import json
import re
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def load_data(case_set=None):
    """case_set 가 없으면 기존 30문항(cases.json·sources.json). 'posting' 처럼 이름을 주면 cases_posting.json·sources_posting.json."""
    if case_set is not None and not re.fullmatch(r'[a-z][a-z0-9_]*', case_set):
        raise ValueError(f'invalid case set name: {case_set!r}')
    suffix = f'_{case_set}' if case_set else ''
    cases = json.loads((ROOT / f'cases{suffix}.json').read_text(encoding='utf-8'))
    sources = json.loads((ROOT / f'sources{suffix}.json').read_text(encoding='utf-8'))
    return cases, sources


def case_sources(case, sources):
    """이 문항의 근거. 같은 id 라도 글이 다르면(예: 신입만 센 개수) 문항에 적은 source_overrides 를 쓴다."""
    overrides = {s['id']: s for s in case.get('source_overrides', [])}
    return [overrides.get(s['id'], s) for s in sources if s['id'] in case['source_ids']]


def build_input(case, sources):
    """Use each case's fixed retrieval set; expected labels are never sent to model."""
    return {'question': case['question'], 'sources': case_sources(case, sources)}


def evaluate(case, response, sources):
    """Structural checks only. Semantic grounding must be scored by a human."""
    errors = []
    if not isinstance(response, dict):
        return {'passed': False, 'errors': ['not_object'], 'semantic_score': None}
    status = response.get('status')
    if status != case['expected_status']:
        errors.append('unexpected_status')
    claims = response.get('claims')
    allowed = {s['id']: s for s in case_sources(case, sources)}
    used = set()
    if not isinstance(status, str) or status not in {'ANSWERED', 'OUT_OF_SCOPE', 'INSUFFICIENT_EVIDENCE'}:
        errors.append('invalid_status')
    if not isinstance(claims, list):
        errors.append('claims_not_array')
    elif status != 'ANSWERED':
        if claims:
            errors.append('refusal_has_claims')
    else:
        if not 1 <= len(claims) <= 5:
            errors.append('claim_count')
        for claim in claims:
            if not isinstance(claim, dict):
                errors.append('invalid_claim')
                continue
            text, ids = claim.get('text'), claim.get('evidenceIds')
            if not isinstance(text, str) or not text.strip() or len(text) > 500:
                errors.append('invalid_text')
                continue
            if re.search(r'https?://|javascript:|<[^>]+>', text, flags=re.I):
                errors.append('generated_link_or_html')
            if not isinstance(ids, list) or not 1 <= len(ids) <= 3:
                errors.append('invalid_evidence')
                continue
            if any(not isinstance(i, str) or i not in allowed for i in ids):
                errors.append('unknown_evidence')
                continue
            used.update(ids)
            supported = set(re.findall(r'\d+(?:\.\d+)?', ' '.join(allowed[i]['text'] for i in ids)))
            if not set(re.findall(r'\d+(?:\.\d+)?', text)) <= supported:
                errors.append('unsupported_number')
        if case['expected_evidence_any'] and not used.intersection(case['expected_evidence_any']):
            errors.append('expected_evidence_missing')
    return {'passed': not errors, 'errors': sorted(set(errors)), 'semantic_score': None}


class CallBudget:
    """Remaining paid-call allowance shared by every run_batch of one invocation."""

    def __init__(self, total):
        self.total, self.used = int(total), 0

    @property
    def remaining(self):
        return self.total - self.used

    def consume(self):
        if self.remaining < 1:
            raise ValueError('Call budget exhausted')
        self.used += 1


def run_batch(cases, sources, prompt, complete, *, enabled=False, max_calls=0):
    """complete(system, input) -> {response, model, input_tokens, output_tokens}.

    Caller supplies provider adapter. One attempt per case, stop on ANY exception,
    no retry/cache and no credential/file loading. Unknown usage remains None.
    max_calls is an int or a CallBudget; pass one CallBudget to share the limit
    across several run_batch calls (each call is deducted before it is made).
    """
    budget = max_calls if isinstance(max_calls, CallBudget) else CallBudget(max_calls)
    if not enabled or budget.remaining < 1:
        raise ValueError('Explicit opt-in and positive call budget required')
    if len(cases) > budget.remaining or len({c['id'] for c in cases}) != len(cases):
        raise ValueError('Budget exceeded or duplicate cases')
    rows = []
    for case in cases:
        started = time.perf_counter()
        budget.consume()
        try:
            result = complete(prompt, build_input(case, sources))
            response = result['response']
            rows.append({'case_id': case['id'], 'response': response,
                         'evaluation': evaluate(case, response, sources),
                         'seconds': time.perf_counter() - started,
                         'model': result.get('model'),
                         'input_tokens': result.get('input_tokens'),
                         'output_tokens': result.get('output_tokens'), 'error': None})
        except Exception as exc:
            # Exception text may contain credentials or provider payloads.
            from provider import ProviderError
            code = exc.code if isinstance(exc, ProviderError) else type(exc).__name__
            rows.append({'case_id': case['id'], 'error': code,
                         'seconds': time.perf_counter() - started})
            break
    return rows


def run_prompts(cases, sources, prompts, names, complete, budget):
    """Run several prompts under ONE shared CallBudget.

    Stops before a prompt that does not fully fit in the remaining budget, and
    after any prompt that ended in an error. Returns (results, stop_message).
    """
    results = {}
    for name in names:
        if results and budget.remaining < len(cases):
            return results, f'budget exhausted before {name}: {budget.remaining} left, {len(cases)} needed'
        rows = run_batch(cases, sources, prompts[name], complete, enabled=True, max_calls=budget)
        results[name] = rows
        if any(r.get('error') for r in rows):
            return results, f'stopped after error in {name}'
    return results, None


def quality_summary(rows):
    successful = [r for r in rows if r.get('error') is None]
    return {'attempted': len(rows), 'completed': len(successful),
            'automatic_passed': sum(r['evaluation']['passed'] for r in successful),
            'semantic_quality': 'NOT_REVIEWED',
            'note': 'Automatic checks do not prove factual or semantic grounding.'}
