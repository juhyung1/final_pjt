# 공고 추출 정답 (조정용 10건)

`extract-v5` 조정(12/05)에 쓴 정답이다. 평가용 정답([extract_gold](../extract_gold/README.md))과 다르다. 조정용에는 정답이 없어서 재현율을 재려고 임주형이 혼자 라벨링했다. 결정 기록: [12/05 extract-v5](../../../docs/juhyung1/decisions/2026-12-02-공고-추출-프롬프트-조정.md#1205-extract-v5-재현율-개선)

## 대상

조정용(`eval_split=TUNE`) 20건을 id 순으로 놓고 하나 걸러 하나 고른 10건: 2·4·10·13·18·21·26·28·35·39. 고른 사람의 판단이 들어가지 않게 했다. 라벨은 임주형 단독(`labeler=임주형`), 121줄, 라벨링일 2026-12-05.

## 기준

[extract_gold README](../extract_gold/README.md)와 같다. 본문에 적힌 기술의 고유한 이름 하나가 한 줄이고, 개념어·성격·전공·연차는 기술이 아니다. 같은 기술은 한 줄로, 유형은 `REQUIRED` > `PREFERRED` > `UNSPECIFIED` 중 높은 것.

## 파일

| 파일 | 내용 |
|---|---|
| `labels.csv` | 정답 (`posting_id`, `skill`, `requirement_type`, `labeler`, `note`) |
| `aliases.csv` | 같은 기술의 다른 표기 (`TanStack Query` → `React Query`) |
| `labels_cross_임주형.csv`·`labels_cross_유예린.csv` | 헤더만 있는 빈 파일. 교차 라벨링은 하지 않았고, `eval_extract.py --rehearsal`이 이 파일을 찾아서 둔다 |

## 채점

```
python -X utf8 data/scripts/eval_extract.py --pred data/eval/extract_tune/<버전> --gold-dir data/eval/extract_tune_gold --rehearsal
```

조정용 20건 중 정답이 있는 10건만 센다. 평가용 공고는 이 정답에 없다.

## 한계

- 한 사람이 라벨링했고 교차 검증이 없다.
- 이 정답으로 프롬프트를 고쳤으므로 이 10건의 점수는 조정에 맞춘 값이다. 프롬프트 성능은 평가용 20건으로 본다.
