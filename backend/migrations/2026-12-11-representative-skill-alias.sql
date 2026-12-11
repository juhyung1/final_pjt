-- 기술 이름 정규화(A3) 후속: 요구 시드에 없어 빠졌던 대표 기술 5개와 그 별칭 11개를 넣는다.
-- 대상: Vue(Vue.js·VueJS·뷰·Vue3), Angular(앵귤러), OAuth 2.0(OAuth2·OAuth 2·OAuth2.0), WebSocket(웹소켓·Web Socket),
--       OpenID Connect(OIDC). 별칭을 붙일 대표 기술이 DB 에 없어 05번 시드가 건너뛴 것들이다.
-- 역량: Vue·Angular 는 UI 구현(10, React·Next.js 와 같다), 나머지 셋은 서버 프로그램 구현(1, gRPC·Spring Boot 와 같다).
-- AngularJS 는 검수에서 별개 기술로 정해(KEEP_SEPARATE) 별칭으로 넣지 않는다.
-- 아래 문장은 data/seed/skill_alias_v1/seed_skill_alias_v1.sql 의 같은 줄을 그대로 옮겼다(새 DB 는 시드가 넣는다).
-- 같은 이름의 기술·별칭이 이미 있으면 건너뛰므로 행이 이미 있어도 안전하다.

INSERT INTO skill (competency_id, name) SELECT 10, 'Vue' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM skill WHERE LOWER(name) = LOWER('Vue')) AND NOT EXISTS (SELECT 1 FROM skill_alias WHERE LOWER(alias) = LOWER('Vue'));
INSERT INTO skill (competency_id, name) SELECT 10, 'Angular' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM skill WHERE LOWER(name) = LOWER('Angular')) AND NOT EXISTS (SELECT 1 FROM skill_alias WHERE LOWER(alias) = LOWER('Angular'));
INSERT INTO skill (competency_id, name) SELECT 1, 'OAuth 2.0' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM skill WHERE LOWER(name) = LOWER('OAuth 2.0')) AND NOT EXISTS (SELECT 1 FROM skill_alias WHERE LOWER(alias) = LOWER('OAuth 2.0'));
INSERT INTO skill (competency_id, name) SELECT 1, 'WebSocket' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM skill WHERE LOWER(name) = LOWER('WebSocket')) AND NOT EXISTS (SELECT 1 FROM skill_alias WHERE LOWER(alias) = LOWER('WebSocket'));
INSERT INTO skill (competency_id, name) SELECT 1, 'OpenID Connect' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM skill WHERE LOWER(name) = LOWER('OpenID Connect')) AND NOT EXISTS (SELECT 1 FROM skill_alias WHERE LOWER(alias) = LOWER('OpenID Connect'));

INSERT INTO skill_alias (skill_id, alias) SELECT s.id, '앵귤러' FROM skill s WHERE LOWER(s.name) = LOWER('Angular') AND NOT EXISTS (SELECT 1 FROM skill x WHERE LOWER(x.name) = LOWER('앵귤러')) AND NOT EXISTS (SELECT 1 FROM skill_alias y WHERE LOWER(y.alias) = LOWER('앵귤러'));
INSERT INTO skill_alias (skill_id, alias) SELECT s.id, 'OAuth 2' FROM skill s WHERE LOWER(s.name) = LOWER('OAuth 2.0') AND NOT EXISTS (SELECT 1 FROM skill x WHERE LOWER(x.name) = LOWER('OAuth 2')) AND NOT EXISTS (SELECT 1 FROM skill_alias y WHERE LOWER(y.alias) = LOWER('OAuth 2'));
INSERT INTO skill_alias (skill_id, alias) SELECT s.id, 'OAuth2' FROM skill s WHERE LOWER(s.name) = LOWER('OAuth 2.0') AND NOT EXISTS (SELECT 1 FROM skill x WHERE LOWER(x.name) = LOWER('OAuth2')) AND NOT EXISTS (SELECT 1 FROM skill_alias y WHERE LOWER(y.alias) = LOWER('OAuth2'));
INSERT INTO skill_alias (skill_id, alias) SELECT s.id, 'OAuth2.0' FROM skill s WHERE LOWER(s.name) = LOWER('OAuth 2.0') AND NOT EXISTS (SELECT 1 FROM skill x WHERE LOWER(x.name) = LOWER('OAuth2.0')) AND NOT EXISTS (SELECT 1 FROM skill_alias y WHERE LOWER(y.alias) = LOWER('OAuth2.0'));
INSERT INTO skill_alias (skill_id, alias) SELECT s.id, 'OIDC' FROM skill s WHERE LOWER(s.name) = LOWER('OpenID Connect') AND NOT EXISTS (SELECT 1 FROM skill x WHERE LOWER(x.name) = LOWER('OIDC')) AND NOT EXISTS (SELECT 1 FROM skill_alias y WHERE LOWER(y.alias) = LOWER('OIDC'));
INSERT INTO skill_alias (skill_id, alias) SELECT s.id, 'Vue.js' FROM skill s WHERE LOWER(s.name) = LOWER('Vue') AND NOT EXISTS (SELECT 1 FROM skill x WHERE LOWER(x.name) = LOWER('Vue.js')) AND NOT EXISTS (SELECT 1 FROM skill_alias y WHERE LOWER(y.alias) = LOWER('Vue.js'));
INSERT INTO skill_alias (skill_id, alias) SELECT s.id, 'Vue3' FROM skill s WHERE LOWER(s.name) = LOWER('Vue') AND NOT EXISTS (SELECT 1 FROM skill x WHERE LOWER(x.name) = LOWER('Vue3')) AND NOT EXISTS (SELECT 1 FROM skill_alias y WHERE LOWER(y.alias) = LOWER('Vue3'));
INSERT INTO skill_alias (skill_id, alias) SELECT s.id, 'VueJS' FROM skill s WHERE LOWER(s.name) = LOWER('Vue') AND NOT EXISTS (SELECT 1 FROM skill x WHERE LOWER(x.name) = LOWER('VueJS')) AND NOT EXISTS (SELECT 1 FROM skill_alias y WHERE LOWER(y.alias) = LOWER('VueJS'));
INSERT INTO skill_alias (skill_id, alias) SELECT s.id, '뷰' FROM skill s WHERE LOWER(s.name) = LOWER('Vue') AND NOT EXISTS (SELECT 1 FROM skill x WHERE LOWER(x.name) = LOWER('뷰')) AND NOT EXISTS (SELECT 1 FROM skill_alias y WHERE LOWER(y.alias) = LOWER('뷰'));
INSERT INTO skill_alias (skill_id, alias) SELECT s.id, 'Web Socket' FROM skill s WHERE LOWER(s.name) = LOWER('WebSocket') AND NOT EXISTS (SELECT 1 FROM skill x WHERE LOWER(x.name) = LOWER('Web Socket')) AND NOT EXISTS (SELECT 1 FROM skill_alias y WHERE LOWER(y.alias) = LOWER('Web Socket'));
INSERT INTO skill_alias (skill_id, alias) SELECT s.id, '웹소켓' FROM skill s WHERE LOWER(s.name) = LOWER('WebSocket') AND NOT EXISTS (SELECT 1 FROM skill x WHERE LOWER(x.name) = LOWER('웹소켓')) AND NOT EXISTS (SELECT 1 FROM skill_alias y WHERE LOWER(y.alias) = LOWER('웹소켓'));
