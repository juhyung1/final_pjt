"""data/processed CSV + data/regions_*.csv → db/seed-data.sql 생성.

사용법 (프로젝트 루트에서, parse_foodmonth.py 실행 후):
    python data/scripts/build_seed_sql.py data/processed data/regions_sgg_20261001.csv db/seed-data.sql

함께 읽는 큐레이션 파일 (data/curation/):
    season_months_15151241.csv  제철농식품 정보(15151241)의 제철 기간 → 재료 연결 (use=Y만 반영)
    ingredient_regions.csv      재료별 산지 (지리적표시 등록 + 채소류 주산지 통계)
    allergens.csv               알레르기 표시 대상 19항목 (식약처 시행규칙 별표)
    ingredient_categories.csv   재료 분류 (원재료성식품 표준데이터 15100065 대분류 기준)
    ingredient_allergens.csv    재료 → 알레르기 (AUTO / REVIEW)
    ingredient_review.csv       재료별 알레르기 검토 상태

ID 규칙 (다시 만들어도 같은 ID):
    제철 재료    ingredient_id = 이달의 식재료 fdmtSn
    공통 재료    ingredient_id = 1001부터 빈도순 (상위 COMMON_LIMIT개)
    레시피       recipe_id     = 이달의 식재료 recipeSn
    지역         region_id     = adm_code 오름차순 1부터
"""
import csv
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

COMMON_LIMIT = 200
COMMON_ID_START = 1001
MONTH_SOURCE_URL = 'https://www.data.go.kr/data/15168024/openapi.do'
SEASON_SOURCE_URL = 'https://www.data.go.kr/data/15151241/fileData.do'
JUNK = {'g', '꼬치', '도구', '물·식초·설탕 각', '돼지고기. 더덕고추장 장아찌', '소금간장', '개', '나무꼬치', '밥물', '계핏물'}


def q(v):
    if v is None or v == '':
        return 'NULL'
    return "'" + str(v).replace('\\', '\\\\').replace("'", "''") + "'"


def rows(path):
    with open(path, encoding='utf-8') as f:
        return list(csv.DictReader(f))


def inserts(out, table, cols, values, chunk=200):
    for i in range(0, len(values), chunk):
        out.append(f"INSERT INTO {table} ({', '.join(cols)}) VALUES")
        out.append(',\n'.join(' (' + ', '.join(v) + ')' for v in values[i:i + chunk]) + ';')


def main(proc_dir, regions_csv, out_path):
    p = Path(proc_dir)
    seasonal = rows(p / 'ingredients_seasonal.csv')
    months = rows(p / 'ingredient_months.csv')
    cands = rows(p / 'ingredient_candidates.csv')
    aliases = rows(p / 'ingredient_aliases.csv')
    blocks = rows(p / 'ingredient_match_blocks.csv')
    recipes = rows(p / 'recipes.csv')
    lines = rows(p / 'recipe_ingredients.csv')
    steps = rows(p / 'recipe_steps.csv')
    regions = sorted(rows(regions_csv), key=lambda r: r['adm_code'])
    cur = Path(proc_dir).parent / 'curation'
    season_extra = rows(cur / 'season_months_15151241.csv')
    ing_regions = rows(cur / 'ingredient_regions.csv')
    allergens = rows(cur / 'allergens.csv')
    categories = {r['ingredient_name']: r['category'] for r in rows(cur / 'ingredient_categories.csv')}
    ing_allergens = rows(cur / 'ingredient_allergens.csv')
    review = {r['ingredient_name']: r['allergen_review'] for r in rows(cur / 'ingredient_review.csv')}

    # 재료 마스터
    name_to_id = {}
    ing_vals = []
    for s in seasonal:
        iid = int(s['source_fdmt_sn'])
        name_to_id[s['name']] = iid
        ing_vals.append([str(iid), q(s['name']), 'NULL', q(s['source_fdmt_sn']), q(s['description']), q(s['image_url'])])
    # 큐레이션 파일이 있으면 그 목록·순서로 고정한다(재파싱으로 빈도가 바뀌어도 ID 유지).
    # 새 공통 재료는 curation/ingredient_categories.csv 끝에 행을 추가하면 된다.
    common = [n for n in categories if n not in name_to_id]
    for c in ([] if common else cands):
        n = c['name_norm']
        if (c['seasonal_fdmt_sn'] or n in name_to_id or n in JUNK or re.search(r'\d|각각|[:=]|또는', n)
                or len(n) > 50 or not re.match(r'[가-힣A-Za-z]', n)):
            continue
        common.append(n)
        if len(common) == COMMON_LIMIT:
            break
    for i, n in enumerate(common):
        name_to_id[n] = COMMON_ID_START + i
        ing_vals.append([str(COMMON_ID_START + i), q(n), 'NULL', 'NULL', 'NULL', 'NULL'])

    id_to_name = {}
    for v in ing_vals:
        id_to_name[int(v[0])] = v[1][1:-1].replace("''", "'")
    for v in ing_vals:
        n = id_to_name[int(v[0])]
        v[2] = q(categories.get(n, ''))
        v.append(q(review.get(n, 'UNREVIEWED')))

    alias_vals = []
    for a in aliases:
        target = name_to_id.get(a['ingredient_name'])
        if target and a['alias'] not in name_to_id and len(a['alias']) <= 50:
            alias_vals.append([str(target), q(a['alias'])])

    # 레시피 재료 매핑
    by_recipe = defaultdict(list)
    for ln in lines:
        iid = int(ln['seasonal_fdmt_sn']) if ln['seasonal_fdmt_sn'] else name_to_id.get(ln['name_norm'])
        by_recipe[ln['source_recipe_sn']].append((ln, iid))

    rec_vals, ri_vals = [], []
    complete = 0
    for r in recipes:
        sn = r['source_recipe_sn']
        items = by_recipe.get(sn, [])
        ok = bool(items) and all(iid for ln, iid in items if ln['is_required'] == '1')
        complete += ok
        rec_vals.append([sn, "'PUBLIC'", "'FOODMONTH'", q(sn), q(r['title'][:100]), q(r['servings_text'][:50]),
                         q(r['image_url']), q(r['parts_raw']), q(r['tip']), 'TRUE' if ok else 'FALSE'])
        for ln, iid in items:
            ri_vals.append([sn, ln['line_no'], q(ln['name_raw'][:100]), q(ln['amount_text'][:50]),
                            str(iid) if iid else 'NULL', 'TRUE' if ln['is_required'] == '1' else 'FALSE',
                            q(ln['section'][:30])])
    step_vals = [[s['source_recipe_sn'], s['step_no'], q(s['description'])] for s in steps]

    out = [
        '-- =========================================================',
        '-- 실제 데이터 시드 (자동 생성 — 직접 고치지 말고 스크립트를 다시 실행)',
        '-- 출처: 농촌진흥청 국립식량과학원_농식품 이달의 식재료 (data.go.kr 15168024)',
        '--       농림수산식품교육문화정보원 제철농식품 정보 (15151241)',
        '--       국립농산물품질관리원 지리적표시관리정보 (3055334), 농림축산식품부 채소류 주산지단지 통계 (15151063)',
        '--       SGIS 행정경계 가공 (vuski/admdongkor, CC BY 4.0)',
        '-- 생성: data/scripts/parse_foodmonth.py → data/scripts/build_seed_sql.py',
        '-- 순서: schema.sql → dev-users.sql → seed-data.sql  (dev-seed.sql과 함께 넣지 않음)',
        '-- =========================================================',
        'USE jecheol;',
        'SET NAMES utf8mb4;',
        'START TRANSACTION;',
        '',
    ]
    inserts(out, 'allergens', ['allergen_id', 'code', 'name', 'display_order'],
            [[a['allergen_id'], q(a['code']), q(a['name']), a['display_order']] for a in allergens])
    inserts(out, 'ingredients', ['ingredient_id', 'name', 'category', 'source_fdmt_sn', 'description', 'image_url',
                                 'allergen_review'], ing_vals)
    allergen_id = {a['code']: a['allergen_id'] for a in allergens}
    ia_vals = [[str(name_to_id[r['ingredient_name']]), allergen_id[r['allergen_code']],
                q(f"[{r['basis']}] {r['evidence']}")] for r in ing_allergens]
    inserts(out, 'ingredient_allergens', ['ingredient_id', 'allergen_id', 'evidence'], ia_vals)
    inserts(out, 'ingredient_aliases', ['ingredient_id', 'alias'], alias_vals)
    inserts(out, 'ingredient_match_blocks', ['pattern', 'note'], [[q(b['pattern']), q(b['note'])] for b in blocks])
    month_rows = {(int(m['source_fdmt_sn']), int(m['month'])): MONTH_SOURCE_URL for m in months}
    for e in season_extra:
        if e['use'] != 'Y':
            continue
        iid = name_to_id[e['ingredient_name']]
        for mth in e['months'].split():
            month_rows.setdefault((iid, int(mth)), SEASON_SOURCE_URL)
    inserts(out, 'ingredient_months', ['ingredient_id', 'month', 'source_url'],
            [[str(i), str(m), q(u)] for (i, m), u in sorted(month_rows.items())])
    region_id = {r['adm_code']: i for i, r in enumerate(regions, 1)}
    inserts(out, 'regions', ['region_id', 'adm_code', 'sido_name', 'sigungu_name', 'latitude', 'longitude', 'coord_source'],
            [[str(i), q(r['adm_code']), q(r['sido_name']), q(r['sigungu_name']), r['latitude'], r['longitude'],
              q(r['coord_source'])] for i, r in enumerate(regions, 1)])
    ir_vals = [[str(name_to_id[r['ingredient_name']]), str(region_id[r['adm_code']]), q(r['source_url']), r['base_year']]
               for r in ing_regions]
    inserts(out, 'ingredient_regions', ['ingredient_id', 'region_id', 'source_url', 'base_year'], ir_vals)
    inserts(out, 'recipes', ['recipe_id', 'type', 'source_type', 'source_key', 'title', 'servings_text', 'image_url',
                             'parts_raw', 'tip', 'mapping_complete'], rec_vals, chunk=100)
    inserts(out, 'recipe_ingredients', ['recipe_id', 'line_no', 'name_raw', 'amount_text', 'ingredient_id',
                                        'is_required', 'section'], ri_vals, chunk=500)
    inserts(out, 'recipe_steps', ['recipe_id', 'step_no', 'description'], step_vals, chunk=200)
    out += ['', 'COMMIT;', '']
    Path(out_path).write_text('\n'.join(out), encoding='utf-8')

    mapped = sum(1 for v in ri_vals if v[4] != 'NULL')
    req = [v for v in ri_vals if v[5] == 'TRUE']
    print(json.dumps({
        'ingredients': len(ing_vals), 'seasonal': len(seasonal), 'common': len(common), 'aliases': len(alias_vals),
        'blocks': len(blocks), 'months': len(month_rows), 'ingredient_regions': len(ir_vals), 'allergens': len(allergens),
        'ingredient_allergens': len(ia_vals), 'unreviewed': sum(v[-1] == "'UNREVIEWED'" for v in ing_vals), 'regions': len(regions), 'recipes': len(rec_vals),
        'recipe_lines': len(ri_vals), 'lines_mapped_pct': round(mapped / len(ri_vals) * 100, 1),
        'required_mapped_pct': round(sum(1 for v in req if v[4] != 'NULL') / len(req) * 100, 1),
        'mapping_complete': complete, 'steps': len(step_vals),
    }, ensure_ascii=False))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3])
