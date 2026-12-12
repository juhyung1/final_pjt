"""Opt-in live run. Usage: python run_live.py ENV_FILE OUT_JSON SPLIT PROMPT[,PROMPT...] MAX_CALLS
Reads AI_API_KEY from ENV_FILE without printing it. Base URL/model default to backend application.yml."""
import json, os, sys
from pathlib import Path
from evaluation import load_data, run_batch, quality_summary
from provider import GmsClient

env_file, out, split, prompts, max_calls = sys.argv[1:6]
key = next(l.split('=', 1)[1].strip().strip('"') for l in Path(env_file).read_text(encoding='utf-8').splitlines() if l.startswith('AI_API_KEY='))
base = os.environ.get('AI_BASE_URL', 'https://gms.ssafy.io/gmsapi/api.openai.com/v1')
model = os.environ.get('AI_MODEL', 'gpt-4o-mini')
cases, sources = load_data()
cases = [c for c in cases if c['split'] == split]
allp = json.loads((Path(__file__).parent / 'prompts.json').read_text(encoding='utf-8'))
client = GmsClient(base, model, key, enabled=True)
budget = int(max_calls); result = {'model': model, 'split': split, 'prompts': {}}
for name in prompts.split(','):
    rows = run_batch(cases, sources, allp[name], client, enabled=True, max_calls=budget)
    result['prompts'][name] = rows
    print(name, quality_summary(rows), [r['case_id'] for r in rows if r.get('error') or not r['evaluation']['passed']])
Path(out).write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
