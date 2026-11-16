# data/

명세서 제출물 '활용 데이터셋'(자율 주제 필수)을 두는 곳.

| 파일 | 내용 | 담당 |
|---|---|---|
| `ingredient_regions.csv` (예정) | 재료명, 시도, 시군, adm_code, 근거 URL, 기준년도 | 팀원2 |
| `ingredient_aliases.csv` (예정) | 원문 재료명 → 표준 재료명 별칭 | 팀원1 |
| `match_blocks.csv` (예정) | 부분 일치 오매칭 금지 목록 (겨잣가루≠잣, 고추냉이≠냉이 …) | 팀원1 |

- API 원본 응답 캐시는 `data/raw/`에 두고 커밋하지 않는다(.gitignore).
- CSV는 UTF-8, 첫 줄 헤더.
