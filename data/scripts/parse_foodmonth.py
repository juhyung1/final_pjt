"""이달의 식재료 원본 JSON → 적재용 CSV 변환.

사용법 (프로젝트 루트에서):
    python data/scripts/parse_foodmonth.py data/raw/foodmonth_raw_20261116.json data/processed

출력:
    ingredients_seasonal.csv  제철 식재료 123종 (source_fdmt_sn, 이름, 이미지, 설명)
    ingredient_months.csv     식재료별 제철 월
    recipes.csv               레시피 (원천 순번, 제목, 인분, 이미지, 원문 재료)
    recipe_months.csv         레시피가 소개된 월 (참고용)
    recipe_ingredients.csv    레시피 재료 한 줄씩 (섹션, 원문명, 분량, 필수 여부, 정규화명, 매칭)
    recipe_steps.csv          조리 순서
    ingredient_candidates.csv 레시피에 나온 정규화 재료명 빈도 (재료 마스터 큐레이션용)
"""
import csv
import json
import html
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

SECTION_RE = re.compile(r'[▶■●◆]\s*([^:：▶■●◆]{1,15}?)\s*[:：]')
SERVINGS_RE = re.compile(r'^\s*[<(（]\s*([^>)）]{1,20})\s*[>)）]')
# 분량이 정성 표현만 있으면 필수 아님 (숫자가 섞이면 필수)
OPTIONAL_AMOUNTS = ('약간씩', '약간', '적당량', '조금', '기호에 따라', '취향껏', '선택', '생략 가능', '적량')
OPTIONAL_SECTIONS = ('선택 재료', '선택재료', '고명', '도구')

# 정규화: 앞에 붙는 손질·상태 수식어
PREFIXES = [
    '곱게 다진', '굵게 다진', '잘게 다진', '다진', '채 썬', '채썬', '송송 썬', '어슷 썬', '깍둑 썬', '썬',
    '곱게 간', '갈은', '간 ', '삶은', '데친', '볶은', '구운', '찐', '익힌', '불린', '말린', '건조', '냉동',
    '손질한', '손질된', '깐', '껍질 벗긴', '씨 뺀', '으깬', '찢은', '절인', '데쳐 썬', '생 ', '국내산',
]
SUFFIXES = [' 채', '채', ' 다진 것', ' 간 것', ' 썬 것', ' 약간', ' 조금']
# 같은 재료의 다른 이름 (원문 정규화명 → 표준명). 큐레이션하면서 늘린다.
ALIASES = {
    '식용류': '식용유', '홍 파프리카': '파프리카', '노랑 파프리카': '파프리카',
    '계란': '달걀', '달걀노른자': '달걀', '달걀흰자': '달걀', '달걀 노른자': '달걀', '달걀 흰자': '달걀',
    '키위': '참다래', '대파': '파', '쪽파': '파', '실파': '파', '애호박': '애호박',
    '깐 마늘': '마늘', '통마늘': '마늘', '마늘종': '마늘종',
    '청오이': '오이', '백오이': '오이', '다시마물': '다시마',
    '방울 토마토': '방울토마토', '두부(부침용)': '두부', '연두부': '두부', '순두부': '두부',
    '들깻가루': '들깨', '들깨가루': '들깨', '찹쌀가루': '찹쌀', '우리밀가루': '우리밀',
    '돼지고기 앞다릿살': '돼지고기', '돼지 앞다릿살': '돼지고기', '돼지고기 목살': '돼지고기',
    '삼겹살': '돼지고기', '돼지 목살': '돼지고기', '돼지고기 안심': '돼지고기',
    '소고기 홍두깨살': '소고기', '쇠고기': '소고기', '소고기 우둔살': '소고기', '소불고기용': '소고기',
    '닭다릿살': '닭고기', '닭다리살': '닭고기', '닭가슴살': '닭가슴살/닭안심', '닭안심': '닭가슴살/닭안심',
    '표고': '표고버섯', '건표고버섯': '표고버섯', '새송이버섯': '새송이', '팽이': '팽이버섯',
    '배춧잎': '배추', '알배추': '배추', '알배기배추': '배추', '배추잎': '배추',
    '수삼': '인삼(수삼)', '인삼': '인삼(수삼)', '감귤': '귤', '귤껍질': '귤',
    # 큐레이션 1차 (2026-11-16): 같은 재료로 보는 변형
    '홍고추': '고추', '청양고추': '고추', '풋고추': '고추', '청고추': '고추', '꽈리고추': '고추',
    '붉은 고추': '고추', '마른 고추': '고추', '건고추': '고추', '청*홍고추': '고추', '청·홍고추 각각': '고추',
    '청홍고추': '고추', '실고추': '고추',
    '플레인 요거트': '요거트', '플레인요거트': '요거트', '그릭요거트': '요거트', '그릭 요거트': '요거트',
    '천도복숭아': '복숭아', '적양배추': '양배추', '적양파': '양파', '마른 대추': '건대추',
    '새싹 채소': '새싹', '새싹채소': '새싹', '편마늘': '마늘', '달걀물': '달걀', '메밀가루': '메밀',
    '찰흑미': '흑미', '참두릅': '두릅', '옥수수 알갱이': '옥수수', '옥수수알': '옥수수', '초당 옥수수': '옥수수',
    '통조림 옥수수': '옥수수', '닭안심살': '닭가슴살/닭안심', '청포도': '포도', '돼지고기 뒷다릿살': '돼지고기',
    '마른 고춧잎': '고춧잎', '건고춧잎': '고춧잎', '통도라지': '도라지', '마른 표고버섯': '표고버섯',
    '청상추': '상추', '재래상추': '상추', '미니 새송이버섯': '새송이', '알감자': '감자', '습식 찹쌀가루': '찹쌀',
    '오리고기 슬라이스': '오리고기', '미니 단호박': '단호박', '거피들깨가루': '들깨', '찰보리': '보리',
    '대두 풋콩': '풋콩/껍질콩', '거피 녹두': '녹두', '석류 알': '석류', '석류 즙': '석류', '석류즙': '석류',
    '수수가루': '수수', '보리가루': '보리', '단감': '감', '현미밥': '현미', '생강즙': '생강', '유자청': '유자',
    '흑미밥': '흑미', '단호박가루': '단호박', '복숭아즙': '복숭아', '포도즙': '포도', '양파즙': '양파',
    # 큐레이션 2차 (2026-11-16): 공통 재료 표기 통일
    '후춧가루': '후추', '통후추': '후추', '케찹': '케첩', '올리브오일': '올리브유',
    '우리 밀': '우리밀', '우리밀 ': '우리밀', '쇠고기 불고기용': '소고기', '쇠고기 우둔살': '소고기', '차돌박이': '소고기',
    '닭다리': '닭고기', '백미': '쌀', '멥쌀': '쌀', '멥쌀가루': '쌀', '쌀가루': '쌀', '오색미': '쌀',
    '청피망': '피망', '홍피망': '피망', '빨간 파프리카': '파프리카', '노란 파프리카': '파프리카', '노랑파프리카': '파프리카',
    '아몬드 슬라이스': '아몬드', '아몬드슬라이스': '아몬드',
    '모차렐라 치즈': '모차렐라치즈', '슈레드 모차렐라치즈': '모차렐라치즈', '슈레드 모짜렐라치즈': '모차렐라치즈',
    '파르메산치즈가루': '파르메산 치즈가루', '소금약간': '소금', '굵은 소금': '소금', '천일염': '소금', '굵은소금': '소금',
    '진간장': '간장', '맛간장': '간장', '청장': '국간장',
    '뜨거운 물': '물', '찬물': '물', '쌀뜨물': '물', '끓는 물': '물', '미지근한 물': '물',
    '녹말가루': '전분', '감자전분': '전분', '전분물': '전분', '옥수수전분': '전분',
    '매실액': '매실청', '매실액기스': '매실청', '깨소금': '참깨', '통깨': '참깨', '부순 참깨': '참깨', '볶은 참깨': '참깨',
    '어린잎 채소': '어린잎채소', '양송이': '양송이버섯', '슈레드 피자치즈': '피자치즈',
    '탈각 새우': '새우', '칵테일새우': '새우', '새우살': '새우', '새우중하': '새우', '건새우': '마른 새우',
    '잔멸치': '멸치', '국물용 멸치': '멸치', '멸치육수': '멸치', '다시마육수': '다시마',
    '또띠아': '토르티야', '쌀 조청': '조청', '쌀조청': '조청', '마른 김': '김', '김 가루': '김', '김가루': '김',
    '녹인 버터': '버터', '박력분': '밀가루', '중력분': '밀가루', '강력분': '밀가루',
    '발사믹 식초': '발사믹식초', '발사믹글레이즈': '발사믹식초',
    '오리 정육 슬라이스': '오리고기', '훈제오리': '오리고기', '오리가슴살': '오리고기',
    '동치미 무': '무', '무장아찌': '장아찌', '멸치액젓': '액젓', '까나리액젓': '액젓',
    # 큐레이션 3차 (2026-11-16): 재료 분류·알레르기 정리하면서 발견한 표기 변형
    '따뜻한 물': '물', '얼음물': '물', '후추약간': '후추', '흰설탕': '설탕', '맵쌀': '쌀', '박력 쌀가루': '쌀',
    '계피가루': '계핏가루', '부순참깨': '참깨', '닭 가슴살': '닭가슴살/닭안심', '닭': '닭고기', '등갈비': '돼지고기',
    '불고기용 쇠고기': '소고기', '슬라이스치즈': '슬라이스 치즈', '모짜렐라 치즈': '모차렐라치즈',
    '슈레드 모차렐라 치즈': '모차렐라치즈', '파마산치즈': '파르메산 치즈가루', '토마토케첩': '케첩', '게맛살': '맛살',
    '백태': '대두', '노랑 파프리카': '파프리카', '청·홍피망': '피망', '생표고': '표고버섯', '김칫국물': '김치',
    '배추김치': '김치', '대파 푸른 부분': '파', '우리통밀': '우리밀', '거피 들깻가루': '들깨', '건다시마': '다시마',
    '다시마 우린 물': '다시마', '미삼': '인삼(수삼)', '영양부추': '부추', '인스턴트이스트': '이스트', '드라이이스트': '이스트',
    '고추장아찌': '장아찌', '고추장아찌국물': '장아찌', '잣가루': '잣', '콩가루': '대두', '쑥가루': '쑥', '배즙': '배',
    '마른 새우': '새우',
    '새우 중하': '새우', '전분가루': '전분', '볶음참깨': '참깨', '깨': '참깨', '슈레드피자치즈': '피자치즈',
    '덩어리 파르메산치즈': '파르메산 치즈가루', '슈레드 체다치즈': '체다치즈', '붉은 파프리카': '파프리카',
    '노랑&주황 파프리카': '파프리카', '두 가지 색 파프리카': '파프리카', '찌개용 돼지고기': '돼지고기', '소불고기': '소고기',
    '시판용 만두피': '만두피', '시판 만두피': '만두피', '시판 만두': '만두', '쌀밥': '밥', '기장밥': '기장', '흑미밥': '흑미',
    '자숙죽순': '죽순', '쌀식빵': '식빵', '옛날 소시지': '소시지', '비엔나소시지': '소시지', '자숙문 어': '문어',
    '옥수수가루': '옥수수', '닭 다리 살': '닭고기', '카레 가루': '카레가루', '파슬리 가루': '파슬리가루', '후춧가 루': '후추',
    '고운 고춧가루': '고춧가루', '깨소금약간': '참깨', '대패삽겹살': '돼지고기', '쇠고기 구이용': '소고기', '콘옥수수': '옥수수',
    '빨간색·노란색 파프리카': '파프리카', '볶음 현미': '현미', '홍게살': '게', '적 양파': '양파', '청.홍피망': '피망',
    '슈레드모짜렐라치즈': '모차렐라치즈', '슬라이스 체다치즈': '체다치즈', '돼지목살': '돼지고기', '현미쌀': '현미', '고명용 대추': '대추',
    '귀리밥': '귀리', '와사비': '고추냉이', '삼치구이용': '삼치', '연어 스테이크용': '연어', '훈제연어': '연어', '흰깨': '참깨',
    '감말랭이': '감', '배말랭이': '배', '사과말랭이': '사과', '적치커리': '치커리', '도토리가루': '도토리', '건가지나물 불린 것': '가지', '홍시': '감',
    # 큐레이션 4차 (2026-11-19): 레시피 재료 미연결 이름 정리 — 기존 재료로 잇는 별칭
    '.양파': '양파', '양파청': '양파', '양파청소스': '양파', '양파쨈': '양파', '더덕고추장 장아찌': '장아찌', '매실장아찌무침': '장아찌',
    '밤콩 또는 검은콩': '검은콩', '밥물': '물', '생수': '물', '계핏물': '계핏가루', '계피 가루': '계핏가루', '시나몬 가루': '계핏가루',
    '시나몬파우더': '계핏가루', '다시마 3×': '다시마', '다시마 4×': '다시마', '다시마 5×': '다시마', '다시마 10×': '다시마', '다시마 3': '다시마',
    '다시마 물': '다시마', '다시마 우린물': '다시마', '건목이버섯': '목이버섯', '건 목이버섯': '목이버섯', '땅콩잼': '땅콩버터', '움파 흰부분': '움파',
    '미지근한 밥': '밥', '백미밥': '밥', '쌀밥 또는 잡곡밥': '밥', '호박고지': '호박오가리', '애호박고지': '호박오가리', '콩비지': '대두', '대두콩': '대두',
    '날콩가루': '대두', '콩고물': '대두', '건가지': '가지', '채끝등심': '소고기', '쇠고기 등심': '소고기', '쇠고기 잡채용': '소고기',
    '쇠고기 샤브샤브용': '소고기', '등심 샤브샤브용': '소고기', '쇠고기 우둔살 덩어리': '소고기', '슬라이스 쇠고기 우둔살': '소고기', '쇠고기 볶음용': '소고기',
    '쇠고기 국거리용': '소고기', '볶음용 쇠고기': '소고기', '쇠고기 아롱사태': '소고기', '소고기 안심': '소고기', '사골': '소고기', '소갈비': '소고기',
    '발효 겨자': '연겨자', '발아현미': '현미', '피클물': '피클', '민트잎': '애플민트', '애플 민트잎': '애플민트', '미니 치즈식빵': '식빵',
    '통밀 식빵': '식빵', '파르메산가루': '파르메산 치즈가루', '파마산치즈가루': '파르메산 치즈가루', '파마산 치즈': '파르메산 치즈가루', '블랙올리브': '블랙 올리브',
    '일자콩나물': '콩나물', '건 표고버섯': '표고버섯', '건표고': '표고버섯', '버섯 불린 물': '표고버섯', '오리고기 로스용': '오리고기',
    '토막 낸 오리고기': '오리고기', '오리': '오리고기', '오리고기가슴살': '오리고기', '오리고기 슬라이스 또는 오리가슴살': '오리고기', '훈제오리 슬라이스': '오리고기',
    '볶음용 잔멸치': '멸치', '다시멸치': '멸치', '국물용멸치': '멸치', '육수용 멸치': '멸치', '볶음용 멸치': '멸치', '멸치다싯물': '멸치', '디포리': '멸치',
    '거피녹두': '녹두', '녹두가루': '녹두', '청포묵가루': '녹두', '청포묵 가루': '녹두', '청양고추맛 소시지': '소시지', '카레맛 소시지': '소시지',
    '프랑크소시지': '소시지', '청·홍고': '고추', '페페론치니': '고추', '할라피뇨': '고추', '다홍고추': '고추', '물고추': '고추', '마른고추': '고추',
    '오이고추': '고추', '건고추 갈은 것': '고추', '고추가루': '고춧가루', '소금 약간 다진파': '파', '후추 다진파': '파', '대파 파란부분': '파',
    '대파 파란 부분': '파', '대파 흰부분': '파', '대파 잎부분': '파', '대파 뿌리': '파', '영계': '닭고기', '닭 넓적다릿살': '닭고기', '닭날개': '닭고기',
    '닭볶음탕용 닭': '닭고기', '닭고기 안심': '닭가슴살/닭안심', '찰흑미가루': '흑미', '통깨가루': '참깨', '돼지앞다리살': '돼지고기',
    '돼지고기앞다리살': '돼지고기', '돼지고기/삼겹살': '돼지고기', '목살': '돼지고기', '앞다리살 등': '돼지고기', '오겹살': '돼지고기', '통삼겹살': '돼지고기',
    '대패삼겹살': '돼지고기', '돼지등갈비': '돼지고기', '돼지등뼈': '돼지고기', '돼지고기 불고기용': '돼지고기', '돼지고기 탕수육용': '돼지고기',
    '조림맛간장': '간장', '조림맛장': '간장', '양조간장': '간장', '촛물': '간장', '집간장': '국간장', '녹말': '전분', '물전분': '전분',
    '감자 전분 가루': '전분', '감자전분 물': '전분', '모둠견과류': '견과류', '모둠 견과류': '견과류', '황태 머리': '황태', '황태포': '황태',
    '북어': '황태', '코다리': '황태', '토마토 시판소스': '토마토소스', '시판 토마토소스': '토마토소스', '홀 토마토': '토마토', '작은 토마토': '방울토마토',
    '달걀 물': '달걀', '계란 흰자': '달걀', '황백지단': '달걀', '빨강파프리카': '파프리카', '황파프리카': '파프리카', '적파프리카': '파프리카',
    '주황파프리카': '파프리카', '청홍파프리카 각': '파프리카', '스테이크용 연어': '연어', '통조림 연어': '연어', '연어필렛': '연어', '휘핑크림': '생크림',
    '디종머스터드': '머스터드', '머스터드소스': '머스터드', '머스터드 소스': '머스터드', '머스터드겨자': '머스터드', '병어': '흰살생선', '갈치': '흰살생선',
    '도루묵': '흰살생선', '슈거파우더': '슈가파우더', '부순 땅콩': '땅콩', '귀리가루': '귀리', '그린빈스': '풋콩/껍질콩', '줄기콩': '풋콩/껍질콩',
    '머위나물': '머위순', '배 음료': '배', '건 곤드레': '곤드레', '황설탕 또는 흑설탕': '황설탕', '갈색설탕': '황설탕', '주키니호박': '애호박',
    '돼지 호박 쥬키니': '애호박', '슈렐드 모차렐라치즈': '모차렐라치즈', '슈레드 모짜렐라': '모차렐라치즈', '모짜렐라치즈': '모차렐라치즈',
    '후레쉬 모짜렐라치즈': '모차렐라치즈', '슈레드 모짜렐라&체다 믹스치즈': '체다치즈', '체다 믹스치즈': '체다치즈', '묵은김치': '묵은지', '좁쌀': '조',
    '찰수수': '수수', '차조밥': '차조', '양파쌈장': '쌈장', '찹쌀풀': '찹쌀', '찹쌀죽': '찹쌀', '건식 찹쌀가루': '찹쌀', '건식찹쌀가루': '찹쌀',
    '습식 멥쌀가루': '쌀', '박력쌀가루': '쌀', '누룽지': '쌀', '소금물': '소금', '절임용 소금': '소금', '털복숭아': '복숭아', '수제 요구르트': '요거트',
    '플레인요구르트': '요거트', '찰옥수수': '옥수수', '옥수수캔': '옥수수', '알옥수수': '옥수수', '진미 오징어': '진미', '우리밀싹': '우리밀',
    '무염버터': '버터', '초코칩': '사각초콜릿', '다크초콜릿': '사각초콜릿', '샌드위치 햄': '슬라이스햄', '슬라이스 햄': '슬라이스햄', '마늘즙': '마늘',
    '사과즙': '사과', '사과주스': '사과', '포도쥬스': '포도', '참나물즙': '참나물', '수박 흰 부분': '수박', '매실엑기스': '매실청', '매실 발효액': '매실청',
    '검정깨': '검은깨', '흑임자': '검은깨', '흑임자가루': '검은깨', '칵테일 생새우': '새우', '칵테일 새우': '새우', '샐러드용 채소': '어린잎채소',
    '샐러드채소': '어린잎채소', '어린잎': '어린잎채소', '루꼴라 또는 샐러드잎채소': '어린잎채소', '적양상추 또는 적무순': '양상추', '인스턴트 드라이이스트': '이스트',
    '베이킹 파우더': '베이킹파우더', '고구마줄기': '고구마순', '셀러리': '샐러리', '메밀면': '메밀국수', '메밀범벅': '메밀', '각얼음': '얼음', '미림': '맛술',
    '쌀된장': '된장', '밀가루죽': '밀가루', '찰밀가루': '밀가루', '글루텐가루': '밀가루', '쌀가루 또는 밀가루': '밀가루', '튀김옷-튀김가루': '튀김가루',
    '콩배기': '콩', '팥배기': '팥', '허브 가루': '허브가루', '오레가노': '허브가루', '타임': '허브가루', '로즈마리 등': '허브가루', '후춧 가루': '후추',
    '건 무화과': '무화과', '사이다': '탄산수', '탄산음료': '탄산수', '빙수용 팥조림': '팥앙금', '팥 앙금': '팥앙금', '밤앙금': '밤',
    '스테이크 브라운소스': '돈가스소스', '시판 스테이크소스': '돈가스소스', '우스터 소스': '돈가스소스', '올리브 오일': '올리브유', '포도씨 오일': '포도씨유',
    '고춧기름': '고추기름', '모둠 해물': '모둠해물', '기피 들깨가루': '들깨', '들깨 가루': '들깨', '조갯살': '바지락', '모시조개': '바지락',
    '해감된 바지락': '바지락', '갑오징어': '오징어', '유자청 시럽': '유자', '연와사비': '고추냉이', '고추냉이 또는 연겨자': '고추냉이', '대추름': '대추',
    '파인애플링': '파인애플', '늙은 호박 밑동': '늙은 호박', '멸치 액젓': '액젓', '편생강': '생강', '치자물': '치자', '동치미육수': '동치미',
    '동치미 무청': '무', '양송이 버섯': '양송이버섯', '고형카레': '카레가루', '건도토리묵': '도토리', '건 도토리묵': '도토리', '도토리묵': '도토리',
    '적무순': '자색무순', '가루 한천': '한천', '한천가루': '한천', '무가당 두유': '두유', '슬라이스 귤': '귤', '보리 튀밥': '보리',
    '스트링 치즈': '스트링치즈', '떡국떡': '가래떡', '쌀떡': '가래떡', '얼갈이': '배추', '숙주나물': '숙주',
    # 큐레이션 4차: 새로 추가한 재료(curation/ingredient_categories.csv 끝)로 잇는 별칭
    '아주까리': '아주까리잎', '관자': '가리비', '그린올리브': '그린 올리브', '커피 가루': '커피', '빙수용 찰떡': '찹쌀떡', '쌈무': '단무지',
    '핫케이크 가루': '핫케이크가루', '생막걸리': '막걸리', '숏파스타': '파스타', '칼국수': '칼국수면', '통조림 골뱅이': '골뱅이', '통조림 골뱅이 국물': '골뱅이',
    '실곤약': '곤약', '판젤라틴': '젤라틴', '홍갓': '갓', '장어뼈': '장어', '모둠 어묵': '어묵', '사각어묵': '어묵',
    '요거트맛 또는 바닐라맛 아이스크림': '아이스크림', '시판 크림수프': '크림수프', '감자 크림수프': '크림수프',
}
# 음식이 아닌 줄(도구): 레시피 재료 목록에서 뺀다
NON_FOOD = {'꼬치', '나무 꼬치', '나무꼬치', '대나무꼬지'}
# 일부러 별칭을 달지 않은 이름(여러 재료가 섞였거나 성분이 제품마다 크게 다름) — 화면에서 '확인 필요'로 남는다
# '견과류맛 소시지', '고기', '도토리 국수', '땅콩과 호두', '물:양파:마늘:조청:통후추:다시마:대파:건표고버섯:건고추:무 =', '우엉조림', '육수', '절임액', '참치액', '칠리소스', '허니머스타드'
# 부분 일치로 이어지면 안 되는 이름 (schema의 ingredient_match_blocks 시드)
MATCH_BLOCKS = {
    '고추장': '고추 아님', '고추기름': '고추 아님', '고추냉이': '냉이 아님', '포도씨유': '포도 아님',
    '호박씨': '호박 아님', '감자전분': '감자 아님', '토마토케첩': '토마토 아님', '토마토소스': '토마토 아님',
    '딸기잼': '딸기 아님', '건포도': '포도 아님(건과일)', '현미식초': '현미 아님', '두 가지 색 파프리카': '가지 아님',
    '고추장아찌': '고추 아님(장아찌)', '배추김치': '배추 아님(김치)', '열무김치': '열무 아님(김치)', '만두피': '만두 아님',
}


def body(v):
    return v['response']['body'] if isinstance(v, dict) and 'response' in v else v


def clean(s):
    return re.sub(r'\s+', ' ', (s or '')).strip()


def split_items(text):
    """괄호 밖의 쉼표·'+'로 나누고, 쉼표가 빠진 '홍합(1컵) 양파'도 ')' 뒤에서 나눈다.
    괄호 안('소금물(굵은소금 200g: 물 2Kg)', '소금(약간+1/2t)')은 보호."""
    text = re.sub(r'\*\s*TIP!?.*?(?=▶|$)', '', text)
    text = re.sub(r'\s*TIP\b.*?(?=▶|$)', '', html.unescape(text)).replace('"', '')  # 원문 끝에 붙은 팁 문장, &quot;
    text = re.sub(r'(\d)\s+(' + UNIT + r')(?=[\s,，)）▶]|$)', r'\1\2', text)  # '20 g', '1 작은술' → 붙여 쓰기
    items, buf, depth = [], [], 0
    for i, ch in enumerate(text):
        if ch in '(（[':
            depth += 1
        elif ch in ')）]':
            depth = max(0, depth - 1)
            if depth == 0:
                rest = text[i + 1:]
                m = re.match(r'\s+(?=[^\s(（,，+.\d½¼¾⅓⅔])', rest)
                if m and not re.match(r'\s*[(（]', rest):
                    buf.append(ch)
                    items.append(''.join(buf))
                    buf = []
                    continue
        if ch in ',，+' and depth == 0:
            items.append(''.join(buf))
            buf = []
        else:
            buf.append(ch)
    items.append(''.join(buf))
    out = []
    for it in items:
        it = clean(it).strip('. ')
        if not it:
            continue
        parts = [clean(x) for x in re.split(r'\s*·\s*', it)] if '·' in it and '(' not in it else [it]
        if len(parts) > 1 and all(len(re.sub(r'\s*(약간씩|약간|각각|적당량)$', '', x)) >= 2 for x in parts):
            # 마지막 항목의 분량을 모두에게 나눠 준다: '참기름·통깨 각15g', '소금·깨소금 약간씩', '다진마늘·생강 10g'
            tail = (re.search(r'\s*((?:각각|각)?\s*' + QTY + r'\S*)$', parts[-1])
                    or re.search(r'\s*((?:각각|각)?\s*(?:약간씩|약간|적당량|각각))$', parts[-1]))
            if tail and clean(parts[-1][: tail.start()]):
                amount = clean(tail.group(1))
                parts[-1] = clean(parts[-1][: tail.start()])
                parts[-1] = re.sub(r'\s*(각각|각)$', '', parts[-1])
                # '노랑·홍 파프리카' → 노랑 파프리카, 홍 파프리카
                last_words = parts[-1].split(' ')
                if len(last_words) == 2 and last_words[0] in COLORS:
                    parts = [f'{x} {last_words[1]}' if x in COLORS else x for x in parts[:-1]] + [parts[-1]]
                parts = [f'{x}({amount})' for x in parts]
            out.extend(parts)
        else:
            out.append(it)
    return out


COLORS = ('노랑', '노란', '빨강', '빨간', '빨간색', '노란색', '주황', '초록', '홍', '청', '적', '황')
UNIT = r'(?:g|kg|Kg|KG|mg|ml|mL|L|l|cc|개|컵|큰술|작은술|T|t|Ts|ts|장|쪽|줌|대|뿌리|알|톨|마리|모|공기|봉|봉지|팩|캔|송이|포기|단|스푼|숟가락|cm)'
QTY = r'[\d½¼¾⅓⅔][\d½¼¾⅓⅔/.~\-]*\s*' + UNIT + r'?'


def presplit(item):
    """'연근 500g 호박' 처럼 쉼표가 빠진 경우를 두 항목으로 나눈다."""
    m = re.match(rf'^([^\d(（]+?)\s+({QTY})\s+([^\d(（].*)$', item)
    if m:
        return [f'{m.group(1)} {m.group(2)}'] + presplit(m.group(3))
    return [item]


def parse_item(item):
    """'풋마늘(80g)' → ('풋마늘', '80g') / '연근 1개(200g)' → ('연근', '1개(200g)')
    / '오이 4개' → ('오이', '4개') / '우유200g' → ('우유', '200g') / '소금' → ('소금', None)"""
    m = re.match(r'^(.*?)\s*[(（]([^()（）]*)[)）]\s*$', item)
    if m and m.group(1):
        name, amount = clean(m.group(1)), clean(m.group(2)) or None
        m2 = re.match(rf'^(.*?\D)\s*({QTY})$', name)
        if m2 and re.search(r'\d|½|¼|¾|⅓|⅔', m2.group(2)) and clean(m2.group(1)):
            return clean(m2.group(1)), f'{clean(m2.group(2))}({amount})' if amount else clean(m2.group(2))
        return name, amount
    m = re.match(rf'^(.*?[^\d\s])\s*({QTY}\s*\S*)$', item)
    if m and re.match(r'[\d½¼¾⅓⅔]', m.group(2)):
        return clean(m.group(1)), clean(m.group(2))
    # '깨소금 약간', '후추약간', '소금 적당량'처럼 괄호 없이 정성 분량이 붙은 경우
    m = re.match(r'^(.*?\S)\s*(' + '|'.join(map(re.escape, OPTIONAL_AMOUNTS)) + r')$', item)
    if m and clean(m.group(1)) and clean(m.group(1)) not in ('각', '각각'):
        return clean(m.group(1)), m.group(2)
    return item, None


def is_required(amount, section):
    if section and any(s in section.replace(' ', '') for s in (x.replace(' ', '') for x in OPTIONAL_SECTIONS)):
        return False
    if not amount:
        return True
    if re.search(r'\d|½|¼|¾|⅓|⅔', amount):
        return True
    return not any(w in amount for w in OPTIONAL_AMOUNTS)


def normalize(name):
    n = clean(name)
    n = re.sub(r'\s*[(（][^)）]*[)）]', '', n)  # 괄호 설명 제거
    n = n.strip('.(（·* ')  # 원문 오타로 남은 기호 ('.양파', '홍고추(')
    n = re.sub(r'^[가-힣]{1,3}_', '', n)  # '과일_블루베리', '허브_오레가노'
    n = re.sub(r'^(?:' + '|'.join(sorted(COLORS, key=len, reverse=True)) + r')색?\s+(?=\S{2,})', '', n)  # '청 파프리카' → 파프리카
    changed = True
    while changed:
        changed = False
        for p in PREFIXES:
            if n.startswith(p) and len(n) > len(p):
                n = n[len(p):].strip()
                changed = True
        for s in SUFFIXES:
            if n.endswith(s) and len(n) > len(s):
                n = n[: -len(s)].strip()
                changed = True
    seen = set()
    while n in ALIASES and n not in seen:  # 별칭이 다시 별칭을 가리키면 끝까지 따라간다
        seen.add(n)
        n = ALIASES[n]
    return n


def is_color(w):
    return w in COLORS or (w.endswith('색') and w[:-1] in COLORS)


def expand_shared(name, amount):
    """괄호 분량이 붙어 split_items에서 못 나눈 묶음 이름을 나눈다.
    '청·홍·황 파프리카 각각'(1/2개) → 청 파프리카, 홍 파프리카, 황 파프리카 (각각 1/2개)
    '청·홍고추 각'(1개) → 청고추, 홍고추 / '물·식초·설탕 각'(10g) → 물, 식초, 설탕"""
    m = re.match(r'^(.*?\S)\s*(각각|각)$', name)
    if m and '·' in m.group(1):
        name = m.group(1)
        amount = f'{m.group(2)} {amount}' if amount else m.group(2)
    if '·' not in name:
        return [(name, amount)]
    parts = [clean(x) for x in name.split('·')]
    if any(not x for x in parts):
        return [(name, amount)]
    last = parts[-1]
    if all(is_color(x) for x in parts[:-1]):
        lw = last.split(' ', 1)
        if len(lw) == 2 and is_color(lw[0]):
            noun, sep = lw[1], ' '
        else:
            c = next((c for c in sorted(COLORS, key=len, reverse=True) if last.startswith(c)), None)
            noun, sep = (last[len(c):], '') if c else ('', '')
        if len(noun) < 2:  # '청·홍고' 같은 원문 오타는 그대로 둔다
            return [(name, amount)]
        return [(f'{x}{sep}{noun}', amount) for x in parts[:-1]] + [(last, amount)]
    if all(len(x) >= 1 for x in parts):
        return [(x, amount) for x in parts]
    return [(name, amount)]


FRACTION = r'[\d½¼¾⅓⅔][\d½¼¾⅓⅔/.]*'
# 원문 괄호·구분자 오타 보정 (순서대로 적용, 2026-11-19 전체 원문 기준 6건)
TYPO_FIXES = [
    (re.compile(r'[(（]{2,}'), '('),  # '홍고추((½개)'
    (re.compile(rf'[(（]({FRACTION})[)）]({UNIT})'), r'(\1\2)'),  # '사과(½)개' → 사과(½개)
    (re.compile(r'[(（]([^()（）,]*?)\s*,\s*[)）]'), r'(\1), '),  # '소금(약간, )간장' → 소금(약간), 간장
    (re.compile(r'[)）]\.\s+(?=[가-힣])'), '), '),  # '돼지고기(…). 더덕…' → 쉼표
    (re.compile(rf'([가-힣][(（][^()（）]*{FRACTION}[^()（）]*[)）])(?=[가-힣])'), r'\1, '),  # '마늘(1작은 술)다진 생강'
]


def fix_typos(text):
    for pat, rep in TYPO_FIXES:
        text = pat.sub(rep, text)
    return text


def close_parens(chunk):
    """섹션 끝에서 닫히지 않은 괄호를 닫는다: '빙수용 찰떡(3큰술' → 빙수용 찰떡(3큰술)"""
    missing = chunk.count('(') + chunk.count('（') - chunk.count(')') - chunk.count('）')
    return chunk.rstrip() + ')' * missing if missing > 0 else chunk


def parse_parts(matrl):
    text = fix_typos(clean(matrl))
    servings = None
    m = SERVINGS_RE.match(text)
    if m:
        servings = clean(m.group(1))
        text = text[m.end():]
    marks = list(SECTION_RE.finditer(text))
    chunks = []
    if not marks:
        chunks.append((None, text))
    else:
        if marks[0].start() > 0 and clean(text[: marks[0].start()]):
            chunks.append((None, text[: marks[0].start()]))
        for i, mk in enumerate(marks):
            end = marks[i + 1].start() if i + 1 < len(marks) else len(text)
            chunks.append((re.sub(r'\s+', ' ', mk.group(1)).strip(), text[mk.end(): end]))
    lines = []
    for section, chunk in chunks:
        for item in (p for it in split_items(close_parens(chunk)) for p in presplit(it)):
            name, amount = parse_item(item)
            if not name:
                continue
            for nm, am in expand_shared(name, amount):
                lines.append((section, nm, am))
    return servings, lines


def parse_steps(text):
    t = clean(text)
    steps, pos, n = [], [], 1
    while True:
        m = re.search(rf'(?:^|(?<=[\s.!?다요]))\s*{n}\s*[.)]\s*', t[pos[-1][1] if pos else 0:])
        if not m:
            break
        start = (pos[-1][1] if pos else 0) + m.start()
        end = (pos[-1][1] if pos else 0) + m.end()
        pos.append((start, end))
        n += 1
    if not pos:
        return [t] if t else []
    for i, (s, e) in enumerate(pos):
        nxt = pos[i + 1][0] if i + 1 < len(pos) else len(t)
        d = clean(t[e:nxt])
        if d:
            steps.append(d)
    return steps


def main(src, outdir):
    d = json.load(open(src, encoding='utf-8'))
    out = Path(outdir)
    out.mkdir(parents=True, exist_ok=True)
    lists = d['lists']

    # 식재료
    food_months, food_img, food_name = defaultdict(set), {}, {}
    for month, items in lists['foodList'].items():
        for x in items:
            food_months[x['fdmtSn']].add(int(month))
            food_img[x['fdmtSn']] = x.get('fdmtImgUrl')
            food_name[x['fdmtSn']] = clean(x['fdmtNm'])
    seasonal_by_name = {}
    with open(out / 'ingredients_seasonal.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['source_fdmt_sn', 'name', 'image_url', 'description'])
        for sn in sorted(food_name, key=int):
            info = body(d['foodCont'].get(sn, {})).get('stdInfo', {})
            w.writerow([sn, food_name[sn], food_img[sn], clean(info.get('ctvtIndcDtl'))])
            base = food_name[sn]
            seasonal_by_name[base] = sn
            for part in re.split(r'[/]', re.sub(r'\s*[(（][^)）]*[)）]', '', base)):
                seasonal_by_name.setdefault(part.strip(), sn)
    with open(out / 'ingredient_months.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['source_fdmt_sn', 'month'])
        for sn in sorted(food_months, key=int):
            for mth in sorted(food_months[sn]):
                w.writerow([sn, mth])

    # 레시피
    rec_months, rec_img = defaultdict(set), {}
    for month, items in lists['recipeList'].items():
        for x in items:
            rec_months[x['recipeSn']].add(int(month))
            rec_img[x['recipeSn']] = x.get('recipeImgUrl')
    cand = Counter()
    stats = Counter()
    fr = open(out / 'recipes.csv', 'w', newline='', encoding='utf-8')
    fi = open(out / 'recipe_ingredients.csv', 'w', newline='', encoding='utf-8')
    fs = open(out / 'recipe_steps.csv', 'w', newline='', encoding='utf-8')
    fm = open(out / 'recipe_months.csv', 'w', newline='', encoding='utf-8')
    wr, wi, ws, wm = csv.writer(fr), csv.writer(fi), csv.writer(fs), csv.writer(fm)
    wr.writerow(['source_recipe_sn', 'title', 'servings_text', 'image_url', 'parts_raw', 'tip', 'seasonal_line_count'])
    wi.writerow(['source_recipe_sn', 'line_no', 'section', 'name_raw', 'amount_text', 'is_required',
                 'name_norm', 'seasonal_fdmt_sn'])
    ws.writerow(['source_recipe_sn', 'step_no', 'description'])
    wm.writerow(['source_recipe_sn', 'month'])
    for sn in sorted(d['recipeCont'], key=int):
        info = body(d['recipeCont'][sn])['stdInfo']
        servings, lines = parse_parts(info.get('matrlInfo'))
        seasonal_cnt = 0
        lines = [ln for ln in lines if normalize(ln[1]) not in NON_FOOD]
        for no, (section, name, amount) in enumerate(lines, 1):
            norm = normalize(name)
            req = is_required(amount, section)
            fdmt = seasonal_by_name.get(norm, '')
            if fdmt:
                seasonal_cnt += 1
            cand[norm] += 1
            stats['lines'] += 1
            stats['seasonal'] += bool(fdmt)
            stats['optional'] += not req
            wi.writerow([sn, no, section or '', name[:100], (amount or '')[:50], int(req), norm, fdmt])
        steps = parse_steps(info.get('ckngMthInfo'))
        for no, s in enumerate(steps, 1):
            ws.writerow([sn, no, s])
        stats['steps'] += len(steps)
        stats['recipes'] += 1
        stats['no_seasonal'] += seasonal_cnt == 0
        wr.writerow([sn, clean(info['recipeNm']), servings or '', rec_img.get(sn, ''),
                     clean(info.get('matrlInfo')), clean(info.get('grpMlsvApplc')), seasonal_cnt])
        for mth in sorted(rec_months.get(sn, ())):
            wm.writerow([sn, mth])
    for fh in (fr, fi, fs, fm):
        fh.close()
    with open(out / 'ingredient_candidates.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['name_norm', 'count', 'seasonal_fdmt_sn'])
        for n, c in cand.most_common():
            w.writerow([n, c, seasonal_by_name.get(n, '')])
    with open(out / 'ingredient_match_blocks.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['pattern', 'note'])
        for k, v in MATCH_BLOCKS.items():
            w.writerow([k, v])
    with open(out / 'ingredient_aliases.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['alias', 'ingredient_name'])
        for k, v in sorted(ALIASES.items()):
            if k != v:
                w.writerow([k, v])
    stats['distinct_names'] = len(cand)
    print(json.dumps(stats, ensure_ascii=False))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
