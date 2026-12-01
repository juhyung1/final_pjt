"""역량 사전 v1 시드 생성 (W0-09, JL02).

원본 공공데이터 CSV(data/raw/, Git 제외)에서 직무 4종의 역량 사전과 기준선을 뽑아
data/seed/dictionary_v1/ 아래에 CSV 5개와 seed_dictionary_v1.sql 을 만든다.

    python -I data/scripts/build_dictionary_v1.py

규칙
- 역량 = NCS 능력단위. 직무별 5~8개를 아래 ROLE_UNITS 에서 고정한다.
- 같은 능력단위는 가장 높은 버전(vN)만 쓴다. '(구버전)' 단위는 쓰지 않는다.
- 기준선(POSTING)은 구인표준직무기술서의 IT 개발 직종 행을 표준직무내용(능력단위) 기준으로
  직무에 나눈다 (BASELINE_UNIT_ROLES). 같은 직무·능력단위는 한 항목으로 합친다.
- QA 는 구인 데이터가 없어 NCS 능력단위를 기준선으로 쓴다 (baseline_type = NCS).
"""
import csv
import re
from collections import OrderedDict, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data" / "seed" / "dictionary_v1"
NCS_CSV = RAW / "한국산업인력공단_직무능력은행 NCS분류별 계좌 통계 정보_20250914.csv"
POSTING_CSV = RAW / "한국고용정보원_구인표준직무기술서_20250901.csv"
NCS_SOURCE = "한국산업인력공단 NCS 직무능력은행 분류별 계좌 통계 (공공데이터포털)"
POSTING_SOURCE = "한국고용정보원 구인표준직무기술서 (공공데이터포털)"
POSTING_BASE_DATE = "2025-09-01"
DICTIONARY_VERSION = "v1"

# id, 이름, 기준선 종류, 설명
JOB_ROLES = [
    (1, "백엔드", "POSTING", "서버 프로그램과 API를 만들고 데이터베이스와 연동해 서비스의 기능을 구현한다."),
    (2, "프론트엔드", "POSTING", "사용자가 보는 화면을 설계·구현하고 서버 API와 연결한다."),
    (3, "데이터 엔지니어링", "POSTING", "데이터를 수집·저장·처리하는 파이프라인과 데이터베이스를 만들고 품질을 관리한다."),
    (4, "QA", "NCS", "테스트를 계획·설계·실행하고 결과를 관리해 소프트웨어 품질을 확인한다."),
]

# 능력단위 기본 코드(10자리) -> 화면 표현
UNIT_DISPLAY = {
    "2001020211": "서버 프로그램 구현",
    "2001020212": "인터페이스 구현",
    "2001020205": "데이터 입출력 구현",
    "2001020413": "SQL 활용",
    "2001020221": "애플리케이션 설계",
    "2001020227": "애플리케이션 테스트 수행",
    "2001020214": "애플리케이션 배포",
    "2001020225": "화면 구현",
    "2001020224": "화면 설계",
    "2001020708": "UI 구현",
    "2001020709": "UI 테스트",
    "2001020704": "UI/UX 요구 분석",
    "2001020903": "데이터 수집 시스템 개발",
    "2001020904": "데이터 저장 시스템 개발",
    "2001020905": "데이터 처리 시스템 개발",
    "2001020907": "데이터 품질 관리",
    "2001020403": "논리 데이터베이스 설계",
    "2001020412": "데이터 전환",
    "2001040303": "테스트 계획",
    "2001040313": "테스트 설계",
    "2001040314": "테스트 케이스 설계",
    "2001040315": "단위 테스트 실행",
    "2001040316": "통합 테스트 실행",
    "2001040310": "테스트 자동화",
    "2001040319": "테스트 결과 관리",
}

ROLE_UNITS = {
    1: ["2001020211", "2001020212", "2001020205", "2001020413", "2001020221", "2001020227", "2001020214"],
    2: ["2001020225", "2001020224", "2001020708", "2001020709", "2001020212", "2001020704"],
    3: ["2001020903", "2001020904", "2001020905", "2001020907", "2001020413", "2001020403", "2001020412"],
    4: ["2001040303", "2001040313", "2001040314", "2001040315", "2001040316", "2001040310", "2001040319"],
}

# 기준선에 쓰는 구인 직종 (IT 개발 직종). 웹 디자이너는 UI 구현 행만 매핑에 걸린다.
POSTING_OCCUPATIONS = {
    "응용 소프트웨어 개발자",
    "웹 개발자(웹 엔지니어·웹 프로그래머)",
    "웹 개발자",
    "시스템 소프트웨어 개발자(프로그래머)",
    "JAVA 프로그래밍 언어 전문가",
    "C언어 및 그 외 프로그래밍 언어 전문가",
    "모바일 애플리케이션 프로그래머(앱·어플 개발)",
    "범용 응용 소프트웨어 프로그래머(ERP,정보처리,재무관리 등)",
    "데이터 분석가(빅데이터 분석가)",
    "IT 기술지원 전문가",
    "컴퓨터시스템 전문가",
    "웹 디자이너",
}

# 표준직무내용 -> 직무 id. 공통 기초 단위(언어·기초 기술·요구사항)는 백엔드·프론트엔드 둘 다.
BASELINE_UNIT_ROLES = {
    "서버프로그램 구현": [1],
    "네트워크 프로그래밍 구현": [1],
    "제품소프트웨어 패키징": [1],
    "정보시스템 이행": [1],
    "데이터베이스 구현": [1, 3],
    "SQL활용": [1, 3],
    "데이터 입출력 구현": [1, 3],
    "빅데이터 처리시스템 개발": [3],
    "UI 구현": [2],
    "구현 응용": [2],
    "디자인 구성요소 제작": [2],
    "프로그래밍 언어 활용": [1, 2],
    "응용 SW 기초 기술 활용": [1, 2],
    "요구사항 확인": [1, 2],
}

CODE_RE = re.compile(r"^(\d{10})_(\d{2})v(\d+)$")


def read_csv(path):
    with open(path, encoding="cp949", errors="replace", newline="") as f:
        return list(csv.DictReader(f))


def load_ncs_units():
    wanted = set(UNIT_DISPLAY)
    rows = read_csv(NCS_CSV)
    snapshot = max(r["생성일자"] for r in rows)
    best = {}
    for r in rows:
        if r["생성일자"] != snapshot:
            continue
        m = CODE_RE.match(r["NCS분류코드"])
        if not m or m.group(1) not in wanted or "구버전" in r["능력단위명"]:
            continue
        if r["NCS세분류코드명"] == "N/A" or r["능력단위수준"] in ("", "0"):  # 원본의 빈 중복 행
            continue
        key = (int(m.group(3)), int(m.group(2)))  # 버전 vN, 개발 연도
        if m.group(1) not in best or key > best[m.group(1)][0]:
            best[m.group(1)] = (key, r, f"{m.group(2)}v{m.group(3)}")
    missing = wanted - set(best)
    if missing:
        raise SystemExit(f"NCS 원본에 없는 능력단위: {sorted(missing)}")
    return snapshot, {base: (r, ver) for base, (_, r, ver) in best.items()}


def build():
    snapshot, units = load_ncs_units()
    unit_order = list(OrderedDict.fromkeys(u for role in sorted(ROLE_UNITS) for u in ROLE_UNITS[role]))
    unit_id = {base: i for i, base in enumerate(unit_order, start=1)}

    ncs_rows, comp_rows = [], []
    for base in unit_order:
        r, ver = units[base]
        i = unit_id[base]
        ncs_rows.append([i, r["NCS분류코드"], r["NCS세분류코드명"], r["능력단위명"], r["능력단위정의"],
                         int(r["능력단위수준"]), ver, snapshot])
        comp_rows.append([i, i, UNIT_DISPLAY[base], DICTIONARY_VERSION])

    role_comp_rows = [[role, unit_id[base]] for role in sorted(ROLE_UNITS) for base in ROLE_UNITS[role]]

    # 기준선 (POSTING): 직무·능력단위별로 직종과 능력 요소를 합친다
    merged = OrderedDict()
    for r in read_csv(POSTING_CSV):
        occ, unit = r["직종"].strip(), r["표준직무내용"].strip()
        if occ not in POSTING_OCCUPATIONS or unit not in BASELINE_UNIT_ROLES:
            continue
        for role in BASELINE_UNIT_ROLES[unit]:
            item = merged.setdefault((role, unit), {"occ": OrderedDict(), "elem": OrderedDict()})
            item["occ"][occ] = None
            for e in r["표준직무능력내용"].split(","):
                if e.strip():
                    item["elem"][e.strip()] = None

    baseline_rows = []
    for (role, unit), item in sorted(merged.items(), key=lambda kv: kv[0][0]):
        baseline_rows.append([None, role, ", ".join(item["occ"])[:255], unit, ", ".join(item["elem"])[:255],
                              "POSTING", POSTING_SOURCE, POSTING_BASE_DATE])
    # 기준선 (NCS): 구인 데이터가 없는 직무는 역량 사전의 능력단위를 그대로 쓴다
    for role_id, _, btype, _ in JOB_ROLES:
        if btype != "NCS":
            continue
        for base in ROLE_UNITS[role_id]:
            r, _ = units[base]
            baseline_rows.append([None, role_id, f"NCS {r['NCS세분류코드명']}", r["능력단위명"], "",
                                  "NCS", NCS_SOURCE, snapshot])
    for i, row in enumerate(baseline_rows, start=1):
        row[0] = i

    tables = {
        "job_role": (["id", "name", "baseline_type", "description"], [list(j) for j in JOB_ROLES]),
        "ncs_unit": (["id", "ncs_code", "sub_class_name", "unit_name", "definition", "level", "version", "base_date"], ncs_rows),
        "competency": (["id", "ncs_unit_id", "display_name", "dictionary_version"], comp_rows),
        "role_competency": (["job_role_id", "competency_id"], role_comp_rows),
        "baseline_job_ability": (["id", "job_role_id", "occupation_name", "unit_name", "element_name",
                                  "baseline_type", "source", "base_date"], baseline_rows),
    }
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (cols, rows) in tables.items():
        with open(OUT / f"{name}.csv", "w", encoding="utf-8", newline="") as f:
            w = csv.writer(f)
            w.writerow(cols)
            w.writerows(rows)
    write_sql(tables)
    for name, (_, rows) in tables.items():
        print(f"{name}: {len(rows)}")


def sql_value(v):
    if v is None or v == "":
        return "NULL"
    if isinstance(v, int):
        return str(v)
    return "'" + str(v).replace("\\", "\\\\").replace("'", "''") + "'"


def write_sql(tables):
    lines = [
        "-- 역량 사전 v1 시드 (W0-09). data/scripts/build_dictionary_v1.py 가 생성한다. 직접 고치지 않는다.",
        "SET NAMES utf8mb4;",
        "",
    ]
    for name, (cols, rows) in tables.items():
        lines.append(f"INSERT INTO {name} ({', '.join(cols)}) VALUES")
        lines.append(",\n".join("  (" + ", ".join(sql_value(v) for v in row) + ")" for row in rows) + ";")
        lines.append("")
    (OUT / "seed_dictionary_v1.sql").write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    build()
