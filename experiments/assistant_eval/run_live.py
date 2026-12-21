"""Opt-in live run. Usage: python run_live.py ENV_FILE OUT_JSON SPLIT PROMPT[,PROMPT...] MAX_CALLS [CASE_SET]
CASE_SET 을 생략하면 기존 30문항(cases.json), `posting` 이면 공고 질문 문항(cases_posting.json).
Reads AI_API_KEY from ENV_FILE without printing it. Base URL/model default to backend application.yml."""
import json, os, sys
from pathlib import Path
from evaluation import CallBudget, load_data, run_prompts, quality_summary
from provider import GmsClient

env_file, out, split, prompts, max_calls = sys.argv[1:6]
case_set = sys.argv[6] if len(sys.argv) > 6 else None
key = next(l.split('=', 1)[1].strip().strip('"') for l in Path(env_file).read_text(encoding='utf-8').splitlines() if l.startswith('AI_API_KEY='))
base = os.environ.get('AI_BASE_URL', 'https://gms.ssafy.io/gmsapi/api.openai.com/v1')
model = os.environ.get('AI_MODEL', 'gpt-4o-mini')
cases, sources = load_data(case_set)
cases = [c for c in cases if c['split'] == split]
allp = json.loads((Path(__file__).parent / 'prompts.json').read_text(encoding='utf-8'))
client = GmsClient(base, model, key, enabled=True)
budget = CallBudget(max_calls)  # one budget for ALL prompts of this invocation
result = {'model': model, 'split': split, 'case_set': case_set, 'prompts': {}}
result['prompts'], stop = run_prompts(cases, sources, allp, prompts.split(','), client, budget)
for name, rows in result['prompts'].items():
    print(name, quality_summary(rows), [r['case_id'] for r in rows if r.get('error') or not r['evaluation']['passed']])
if stop:
    print('STOPPED:', stop)
print(f'calls used {budget.used}/{budget.total}')
Path(out).write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
