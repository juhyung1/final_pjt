-- 실험 후기(REVIEW)도 직무 없이(job_role_id NULL = 직무 무관) 올릴 수 있게 CHECK 를 없앤다.
-- post 표의 CHECK 는 이것 하나뿐이라 MySQL 이 붙인 이름은 post_chk_1 이다. 칸 구조·기존 글은 그대로다.
ALTER TABLE post DROP CHECK post_chk_1;
