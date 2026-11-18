"""재료 분류·알레르기 연결 '초안' 생성 (한 번 실행해 data/curation/ 에 저장한 뒤로는 CSV를 사람이 고친다).

사용법 (프로젝트 루트에서):
    python data/scripts/draft_ingredient_meta.py data/raw/raw_food_15100065.csv ingredients.tsv data/curation

입력:
    raw_food_15100065.csv  전국통합식품영양성분정보(원재료성식품) 표준데이터 (data.go.kr 15100065, cp949)
    ingredients.tsv        DB의 재료 목록 (ingredient_id<TAB>name), 예: mysql -N -e "select ingredient_id,name from ingredients"
출력:
    allergens.csv              식약처 표시 대상 알레르기 19항목(조개류에 굴·전복·홍합 포함 = 흔히 '22종')
    ingredient_categories.csv  재료 → 분류 (NATIONAL = 표준데이터 대분류 일치, MANUAL = 직접 지정)
    ingredient_allergens.csv   재료 → 알레르기 (AUTO = 재료 자체, REVIEW = 가공품이라 제품마다 다를 수 있음)
    ingredient_review.csv      재료별 검토 상태 (REVIEWED / UNREVIEWED)
"""
import csv
import io
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

LAW = '식품 등의 표시·광고에 관한 법률 시행규칙 [별표 2] 알레르기 유발물질 표시 대상'

ALLERGENS = [  # code, 화면 이름, 비고
    ('EGG', '알류(달걀)', '가금류의 알'),
    ('MILK', '우유', ''),
    ('BUCKWHEAT', '메밀', ''),
    ('PEANUT', '땅콩', ''),
    ('SOYBEAN', '대두', ''),
    ('WHEAT', '밀', ''),
    ('MACKEREL', '고등어', ''),
    ('CRAB', '게', ''),
    ('SHRIMP', '새우', ''),
    ('PORK', '돼지고기', ''),
    ('PEACH', '복숭아', ''),
    ('TOMATO', '토마토', ''),
    ('SULFITE', '아황산류', '이산화황 10mg/kg 이상'),
    ('WALNUT', '호두', ''),
    ('CHICKEN', '닭고기', ''),
    ('BEEF', '쇠고기', ''),
    ('SQUID', '오징어', ''),
    ('SHELLFISH', '조개류(굴·전복·홍합 포함)', ''),
    ('PINE_NUT', '잣', ''),
]

# 재료 이름 → [(알레르기, AUTO|REVIEW, 근거)]
A = defaultdict(list)


def add(names, code, basis, why):
    for n in names.split():
        A[n.replace('_', ' ')].append((code, basis, why))


# AUTO: 재료 자체가 표시 대상이거나 원료가 분명함
add('달걀 메추리알', 'EGG', 'AUTO', '가금류의 알')
add('우유 요거트 스트링치즈 리코타치즈 버터 모차렐라치즈 파르메산_치즈가루 피자치즈 생크림 연유 슬라이스_치즈 체다치즈 크림치즈',
    'MILK', 'AUTO', '우유 또는 유제품')
add('메밀 메밀국수 건메밀면', 'BUCKWHEAT', 'AUTO', '메밀 또는 메밀 가공품')
add('땅콩 땅콩버터', 'PEANUT', 'AUTO', '땅콩 또는 땅콩 가공품')
add('대두 두부 콩나물 검은콩 서리태 두유 국간장 된장 쌈장 사각유부', 'SOYBEAN', 'AUTO', '대두 또는 대두 가공품(콩나물·서리태·검은콩은 대두 품종)')
add('우리밀 밀가루 빵가루 부침가루 튀김가루 식빵 바게트 소면 우동면 만두피 페투치네 통밀쿠키 부순_크래커', 'WHEAT', 'AUTO', '밀 또는 밀가루 제품')
add('게', 'CRAB', 'AUTO', '게')
add('새우 새우젓', 'SHRIMP', 'AUTO', '새우 또는 새우 가공품')
add('돼지고기 돼지고기(수제_소시지) 발효생햄 베이컨 햄 슬라이스햄', 'PORK', 'AUTO', '돼지고기 또는 가공품')
add('복숭아', 'PEACH', 'AUTO', '복숭아')
add('토마토 방울토마토 케첩 토마토소스', 'TOMATO', 'AUTO', '토마토 또는 토마토 가공품')
add('호두', 'WALNUT', 'AUTO', '호두')
add('닭고기 닭가슴살/닭안심', 'CHICKEN', 'AUTO', '닭고기')
add('소고기', 'BEEF', 'AUTO', '쇠고기')
add('오징어 진미', 'SQUID', 'AUTO', '오징어(진미채는 오징어 가공품)')
add('굴 전복 바지락 홍합 꼬막 굴소스', 'SHELLFISH', 'AUTO', '조개류(굴소스는 굴 추출물)')
add('잣', 'PINE_NUT', 'AUTO', '잣')

# REVIEW: 가공품·혼합물이라 제품·레시피마다 다를 수 있음 → 기본은 '확인 필요'로 다룬다
add('마요네즈', 'EGG', 'REVIEW', '일반적으로 난황 사용')
add('사각초콜릿 초코볼', 'MILK', 'REVIEW', '유성분이 흔함')
add('간장 고추장 두반장 미숫가루 오곡 풋콩/껍질콩 콩 돈가스소스 장아찌', 'SOYBEAN', 'REVIEW', '대두가 흔히 들어감(제품마다 다름)')
add('굴소스 카레가루 치킨스톡', 'SOYBEAN', 'REVIEW', '대두 성분이 흔함')
add('간장 고추장 메밀국수 건메밀면 토르티야 그레놀라 만두 감자_수제비 카레가루 굴소스 돈가스소스 장아찌',
    'WHEAT', 'REVIEW', '밀이 흔히 들어감(제품마다 다름)')
add('만두 소시지', 'PORK', 'REVIEW', '돼지고기가 흔히 들어감')
add('맛살 모둠해물', 'CRAB', 'REVIEW', '게 성분이 들어갈 수 있음')
add('모둠해물 김치 묵은지 열무김치 파김치', 'SHRIMP', 'REVIEW', '새우(젓갈)가 흔히 들어감')
add('모둠해물', 'SQUID', 'REVIEW', '오징어가 흔히 들어감')
add('모둠해물', 'SHELLFISH', 'REVIEW', '조개류가 흔히 들어감')
add('견과류', 'PEANUT', 'REVIEW', '혼합 견과에 흔함')
add('견과류', 'WALNUT', 'REVIEW', '혼합 견과에 흔함')
add('견과류', 'PINE_NUT', 'REVIEW', '혼합 견과에 흔함')
add('치킨스톡', 'CHICKEN', 'REVIEW', '닭 추출물')
add('건과일 건포도 건크랜베리 곶감 레드와인', 'SULFITE', 'REVIEW', '아황산 처리 제품이 있음')

# 알레르기 표시 대상은 없지만 성분이 제품마다 달라 '확인 필요'로 남길 재료
UNREVIEWED_EXTRA = set('핫소스 머스터드 겨자소스 씨겨자 연겨자 맛술 액젓 생강시럽 피클 팥앙금 백앙금 백설기 '
                       '라이스페이퍼 당면(전분식품) 가래떡 조랭이떡 딸기잼 동치미 오이지 엿기름가루 허브가루 '
                       '슈가파우더 이스트 베이킹파우더 고추기름 통조림_참치 흰살생선 가다랑어포'.replace('_', ' ').split())

# 표준데이터와 이름이 안 맞거나 대분류가 여러 개인 재료의 분류 (표준데이터 대분류 이름을 그대로 쓴다)
CATEGORY = {}


def cat(names, c):
    for n in names.split():
        CATEGORY[n.replace('_', ' ')] = c


cat('보리 옥수수 메밀 오곡 우리밀 흑미 보리쌀 가래떡 조랭이떡 밀가루 빵가루 부침가루 튀김가루 밥 식빵 바게트 오트밀 '
    '토르티야 메밀국수 건메밀면 우동면 소면 만두피 페투치네 라이스페이퍼 통밀쿠키 부순_크래커 그레놀라 미숫가루 백설기 '
    '감자_수제비 보리밥 엿기름가루 차조', '곡류')
cat('고구마 당면(전분식품) 전분', '감자 및 전분류')
# 표준데이터 다수결이 어색한 경우 바로잡기 (쌀→감자 및 전분류, 현미→차류, 파프리카→조미료류로 나옴)
cat('쌀 현미', '곡류')
cat('파프리카 인삼(수삼)', '채소류')
cat('대두 두부 검은콩 서리태 콩 두유 풋콩/껍질콩 완두콩 사각유부 팥앙금 백앙금', '두류')
cat('들깨 밤 견과류 검은깨 땅콩버터 해바라기씨 호박씨', '견과 및 종실류')
cat('마늘 양파 생강 고추냉이 파슬리 깻잎 시래기 묵은나물 새싹 움파 머위순 곤드레 고구마순 늙은_호박 양상추 '
    '어린잎채소 숙주 청경 샐러리 애플민트 식용꽃 연잎 겨자잎 자색무순 호박오가리 무말랭이 콜라비_말랭이 컬리플라워 '
    '라디치오 비타민 바질 아스파라거스 취나물 쑥갓 무순 케이퍼 당근즙', '채소류')
cat('참다래 건과일 건대추 건포도 건크랜베리 레몬즙 백년초가루 딸기칩 건블루베리 블랙_올리브 아보카도 오렌지 크랜베리', '과일류')
cat('새송이', '버섯류')
cat('한천', '해조류')
cat('요거트 스트링치즈 리코타치즈 버터 모차렐라치즈 파르메산_치즈가루 피자치즈 생크림 연유 슬라이스_치즈 체다치즈 크림치즈',
    '우유류')
cat('달걀 메추리알', '난류')
cat('닭가슴살/닭안심 발효생햄 돼지고기(수제_소시지) 베이컨 햄 슬라이스햄 소시지', '육류')
cat('새우젓 액젓 명란젓 맛살 흰살생선 황태 가다랑어포 통조림_참치 진미 모둠해물', '어패류 및 기타 수산물')
cat('식초 맛술 고추장 간장 국간장 된장 쌈장 굴소스 케첩 연겨자 겨자소스 머스터드 씨겨자 두반장 돈가스소스 핫소스 '
    '토마토소스 카레가루 계핏가루 파슬리가루 허브가루 월계수잎 발사믹식초 현미식초 사과식초 딸기식초 치킨스톡 '
    '베이킹파우더 베이킹소다 이스트 마요네즈 치자 생강시럽', '조미료류')
cat('식용유 고추기름 카놀라유 포도씨유 들기름 참기름 올리브유', '유지류')
cat('올리고당 물엿 조청 매실청 오미자청 모과청 슈가파우더 딸기잼 흑설탕 황설탕 사각초콜릿 초코볼', '당류')
cat('만두 김치 묵은지 열무김치 파김치 동치미 장아찌 오이지 피클', '김치·절임·가공')
cat('물 얼음 탄산수 청주 레드와인 생강술', '음료·주류·기타')


def main(raw_csv, ings_tsv, out_dir):
    out = Path(out_dir)
    rows = list(csv.DictReader(io.StringIO(Path(raw_csv).read_bytes().decode('cp949'))))
    idx = defaultdict(Counter)
    for r in rows:
        for key in {r['대표식품명'], re.sub(r'류$', '', r['대표식품명']), r['식품중분류명'], re.sub(r'류$', '', r['식품중분류명'])}:
            if key:
                idx[key][r['식품대분류명']] += 1
    ings = [line.split('\t') for line in Path(ings_tsv).read_text(encoding='utf-8').splitlines() if line.strip()]

    with open(out / 'allergens.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['allergen_id', 'code', 'name', 'display_order', 'note', 'basis'])
        for i, (code, name, note) in enumerate(ALLERGENS, 1):
            w.writerow([i, code, name, i, note, LAW])

    cats, al, rv = [], [], []
    missing_cat = []
    for iid, name in ings:
        nat = None
        for c in [name] + [p.strip() for p in re.split(r'[/()]', name) if p.strip()]:
            if c in idx:
                nat = (c, idx[c].most_common(1)[0][0])
                break
        if name in CATEGORY:
            src = 'NATIONAL' if nat and nat[1] == CATEGORY[name] else 'MANUAL'
            cats.append([name, CATEGORY[name], src, nat[0] if nat else ''])
        elif nat:
            cats.append([name, nat[1], 'NATIONAL', nat[0]])
        else:
            missing_cat.append(name)
            cats.append([name, '', 'MISSING', ''])
        links = A.get(name, [])
        for code, basis, why in links:
            al.append([name, code, basis, why])
        needs = any(b == 'REVIEW' for _, b, _ in links) or name in UNREVIEWED_EXTRA
        rv.append([name, 'UNREVIEWED' if needs else 'REVIEWED'])

    unknown = sorted(set(A) - {n for _, n in ings})
    with open(out / 'ingredient_categories.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['ingredient_name', 'category', 'source', 'national_match'])
        w.writerows(cats)
    with open(out / 'ingredient_allergens.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['ingredient_name', 'allergen_code', 'basis', 'evidence'])
        w.writerows(al)
    with open(out / 'ingredient_review.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['ingredient_name', 'allergen_review'])
        w.writerows(rv)
    print({'ingredients': len(ings), 'category_national': sum(c[2] == 'NATIONAL' for c in cats),
           'category_manual': sum(c[2] == 'MANUAL' for c in cats), 'category_missing': missing_cat,
           'allergen_links': len(al), 'auto': sum(a[2] == 'AUTO' for a in al), 'review': sum(a[2] == 'REVIEW' for a in al),
           'unreviewed': sum(r[1] == 'UNREVIEWED' for r in rv), 'names_not_in_master': unknown})


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3])
