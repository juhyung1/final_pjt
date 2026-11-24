# data/

명세서 제출물 '활용 데이터셋'(자율 주제 필수)을 두는 곳.

## 출처
- 농촌진흥청 국립식량과학원_농식품 이달의 식재료 (공공데이터포털 15168024) — 식재료·레시피·조리 순서
- 농림수산식품교육문화정보원 제철농식품 정보 (15151241) — 51개 품목의 실제 제철 기간
- 국립농산물품질관리원 지리적표시관리정보 (3055334, 원본은 농림축산식품 공공데이터 포털) — 품목별 등록 지역
- 농림축산식품부 채소류 주산지단지 통계정보 (15151063, 2014년 기준) — 시군별 품목 재배면적
- 산림청 임산물 지리적표시 게시판 (forest.go.kr, 품목별 등록 글) — 곶감·밤·대추·잣·표고·더덕·고사리·곤드레·죽순 등록 지역 (2026-11-24 확인, 글마다 대상지역·등록일 확인, 취소 품목은 등록 현황('26.7 기준) PDF로 확인)
- 제주특별자치도 제주농업기술센터 재배현황 (agri.jeju.go.kr, 2023년산 과실생산량 행정조사) — 제주시·서귀포시 노지감귤·한라봉 재배면적
- 원재료성식품 표준데이터 (15100065, 농촌진흥청·국립수산과학원) — 재료 분류(식품대분류)
- 알레르기 표시 대상: 식품 등의 표시·광고에 관한 법률 시행규칙 [별표 2] (19항목, 조개류에 굴·전복·홍합 포함)
- 통계청 SGIS 행정경계 (공공누리 제1유형)를 가공한 vuski/admdongkor, CC BY 4.0 — 시군구 좌표
  > 본 데이터는 통계청 통계지리정보서비스(SGIS)에서 공공누리 제1유형으로 개방한 행정동 경계를 가공한 것이며(가공: vuski/admdongkor), CC BY 4.0으로 배포됩니다.

## 파일
| 파일 | 내용 |
|---|---|
| `raw/foodmonth_raw_*.json` | API 원본 응답 (커밋하지 않음, .gitignore) |
| `regions_sgg_20261001.csv` | 시군구 256곳: SGIS 코드, 시도, 시군구, 위도·경도(WGS84, 경계 내부 대표점) |
| `processed/ingredients_seasonal.csv` | 제철 식재료 123종 (fdmtSn, 이름, 이미지, 설명) |
| `processed/ingredient_months.csv` | 식재료별 소개 월 |
| `processed/recipes.csv` | 레시피 617개 (인분, 이미지, 재료 원문, 활용 팁) |
| `processed/recipe_ingredients.csv` | 재료 한 줄씩: 섹션, 원문명, 분량, 필수 여부, 정규화명, 제철 매칭 |
| `processed/recipe_steps.csv` | 조리 순서 |
| `processed/recipe_months.csv` | 레시피 소개 월 (참고용) |
| `processed/ingredient_aliases.csv` | 원문 재료명 → 표준 재료명 |
| `processed/ingredient_match_blocks.csv` | 부분 일치 오매칭 금지 목록 (고추장≠고추, 고추냉이≠냉이 …) |
| `processed/ingredient_candidates.csv` | 정규화 재료명 빈도 (재료 마스터 큐레이션용) |
| `curation/season_months_15151241.csv` | 제철농식품 51개 품목 → 우리 재료 연결 (use=Y 19개 반영, 11개월 이상 연중 재배는 제외) |
| `curation/allergens.csv` | 알레르기 19항목 (code, 화면 이름, 표시 순서, 법령 근거) |
| `curation/ingredient_categories.csv` | 재료 372종 분류. NATIONAL = 표준데이터 대분류와 일치, MANUAL = 직접 지정(가공품·표기 차이) |
| `curation/ingredient_allergens.csv` | 재료 → 알레르기 182건. AUTO = 재료 자체(달걀→알류), REVIEW = 가공품이라 제품마다 다름(간장→대두·밀). 2026-11-19 전체 재검토(+20건) + 새 재료 49종(+31건) + 햄·소시지·빵가루·부침가루·튀김가루·그레놀라 보강(+14건). 건대추·무말랭이·호박오가리는 국산 햇볕 건조가 일반적이라 아황산 연결 안 함 |
| `curation/ingredient_review.csv` | 재료별 검토 상태. 2026-11-19 372종 모두 REVIEWED. 새 재료는 UNREVIEWED로 넣으면 화면에서 '확인 필요'로 표시 |
| `curation/ingredient_regions.csv` | 재료별 산지 105행·43종. `source_type` GI = 농산물 지리적표시 등록 지역, JUSANJI = 주산지 통계 재배면적 상위 3곳, FOREST_GI = 산림청 임산물 지리적표시(2026-11-24 추가, URL은 품목별 등록 글), JEJU_STAT = 제주 감귤 생산현황(귤·한라봉, 2023년산). 근거·URL·기준년도 포함. 건대추는 같은 대추라 대추 지리적표시 지역을 씀 |

## 다시 만들기
```
python data/scripts/parse_foodmonth.py data/raw/foodmonth_raw_20261116.json data/processed
python data/scripts/build_seed_sql.py data/processed data/regions_sgg_20261001.csv db/seed-data.sql
```
별칭·매칭 금지 목록은 `parse_foodmonth.py`의 `ALIASES`, `MATCH_BLOCKS`를 고친 뒤 위 두 줄을 다시 실행한다.
꼬치 같은 도구 줄은 `NON_FOOD`에 넣으면 재료 목록에서 빠진다. 2026-11-19 기준 레시피 재료 줄 6,920개 중 미연결 11줄(일부러 남김 — `NON_FOOD` 아래 주석).
재료 마스터 = 제철 123종 + `curation/ingredient_categories.csv`에 있는 공통 재료 249종 (파일 순서대로 ID 1001~, 재파싱해도 ID 유지).
새 공통 재료는 이 CSV 끝에 행을 추가한다(`ingredient_review.csv`도 함께). 큐레이션 파일이 없을 때만 빈도 상위 `COMMON_LIMIT`개를 쓴다.
`curation/` 폴더는 사람이 검토해 만든 파일이라 직접 고쳐도 된다. 고친 뒤 두 번째 줄만 다시 실행하면 된다.

## 알레르기 판정 규칙 (ALL-01)
- 재료가 사용자 알레르기와 연결돼 있으면 '포함 확인' (REVIEW 연결도 보수적으로 포함으로 본다)
- 연결은 없지만 재료가 UNREVIEWED이거나 레시피 재료가 미매핑이면 '확인 필요'
- 그 외 '일치 없음'
- 초안은 `scripts/draft_ingredient_meta.py`로 만들었고, 이후 수정은 `curation/` CSV를 직접 고친다

## 제철 월 규칙
- 이달의 식재료(15168024)의 소개 월 + 제철농식품 정보(15151241)의 제철 기간을 합친다 (152행).
- 화면 문구는 "이달의 제철 식재료"로 하되, 출처는 `ingredient_months.source_url`로 구분한다.

## DB 넣기
- 실사용: `schema.sql` → `dev-users.sql` → `seed-data.sql`
- 검산(가상 데이터): `schema.sql` → `dev-seed.sql`

CSV는 UTF-8, 첫 줄 헤더.
