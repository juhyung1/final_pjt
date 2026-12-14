-- 경험 종류 추가(INTERN 인턴, ACTIVITY 대외활동, CONTEST 공모전, CERT 자격증·교육, PARTTIME 아르바이트, OTHER 기타). 기존 4개 값은 그대로.
-- 처음 CHECK 는 이름 없이 만들어져 MySQL 이 experience_chk_1 로 붙였다. 한 문장으로 바꿔서 중간에 끊기지 않게 한다.
ALTER TABLE experience DROP CHECK experience_chk_1, ADD CONSTRAINT experience_type_chk CHECK (type IN ('CLASS','ASSIGNMENT','PROJECT','SELF','INTERN','ACTIVITY','CONTEST','CERT','PARTTIME','OTHER'));
