-- 멘토 신청 (WT-07). 회원이 분야·경력·소개를 적어 신청하면 운영자가 승인(역할을 MENTOR 로 변경)하거나 반려한다.
-- 설계: docs/inji0212/changes/2026-12-21-실시간-알림과-멘토-신청.md
-- 여러 번 실행해도 안전하다(IF NOT EXISTS). 표 추가만이라 옛 앱으로 돌아가도 문제없다(옛 앱은 이 표를 읽지 않는다).
-- status 값(PENDING·APPROVED·REJECTED)은 DB CHECK 없이 서버가 검사한다. users 를 가리키는 FK 에 ON DELETE 를 쓰지 않는다(기존 표와 같음).
-- 알림 쪽은 칸을 바꾸지 않는다: notification.type 은 VARCHAR(30) 이라 MENTOR_REVOKED·MENTOR_APPLICATION_REJECTED(27자)가 들어가고,
-- target_type 은 VARCHAR(20) 이라 MENTOR_APPLICATION(18자)이 들어간다.
CREATE TABLE IF NOT EXISTS mentor_application (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  field VARCHAR(30) NOT NULL,
  career VARCHAR(100) NOT NULL,
  intro VARCHAR(500) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  reviewed_by BIGINT NULL,
  reviewed_at DATETIME NULL,
  reject_reason VARCHAR(200) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_mentor_application_user (user_id, id),
  INDEX idx_mentor_application_status (status, id),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (reviewed_by) REFERENCES users(id)
) DEFAULT CHARSET=utf8mb4;
