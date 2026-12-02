# 기능과 기록 찾아보기

기능별 코드 경로와 관련 문서를 찾기 위한 표다. 실제 작업과 기록이 생기면 확인된 항목을 추가한다.

| 기능 | 코드 경로 | 관련 문서 |
|---|---|---|
| 인증 기반·mock | [auth.js](../frontend/src/stores/auth.js) · [SecurityConfig.java](../backend/src/main/java/com/ssafy/jobslab/global/config/SecurityConfig.java) | [프로젝트 기반](ares-0410/2026-12-01-프로젝트-기반과-인증-흐름.md) |
| 로컬 MySQL 8.4 (docker compose) | [docker-compose.yml](../docker-compose.yml) · [.env.example](../.env.example) | [변경 기록](ares-0410/changes/2026-12-02-mysql-docker-compose.md) |
| DB 스키마·직무 조회 | [schema.sql](../schema.sql) · [JobRoleMapper](../backend/src/main/java/com/ssafy/jobslab/domain/job/mapper/JobRoleMapper.java) | [DB 스키마와 첫 Mapper](inji0212/changes/2026-12-01-db-스키마와-첫-mapper.md) |
| AI 작업 재시도 | [useAiJob.js](../frontend/src/composables/useAiJob.js) | [재시도 기록](ares-0410/2026-12-01-ai-작업-재시도-중복-방지.md) |
| 화면 설계·체크인 | [화면 설계서](07_화면설계서.md) | [설계 초안 기록](ares-0410/2026-12-01-화면설계와-체크인-초안.md) |
| 경험 기록 화면 (과거 커밋) | 현재 브랜치 미포함 | [기록](ares-0410/changes/2026-12-01-경험-기록-화면.md) |
| 직무 목록·상세 화면 | [JobListView.vue](../frontend/src/views/job/JobListView.vue) · [JobDetailView.vue](../frontend/src/views/job/JobDetailView.vue) · [jobRoles.js](../frontend/src/api/jobRoles.js) | [변경 기록](ares-0410/changes/2026-12-02-직무-목록-상세-화면.md) |
| 직무 분석·근거 상세 화면 | [AnalysisView.vue](../frontend/src/views/record/AnalysisView.vue) · [analyses.js](../frontend/src/api/analyses.js) · [components/analysis](../frontend/src/components/analysis/) | [변경 기록](ares-0410/changes/2026-12-02-직무-분석-근거-화면.md) |
| 실험 제안·목록·상세 화면 | [ExperimentProposalView.vue](../frontend/src/views/record/ExperimentProposalView.vue) · [ExperimentListView.vue](../frontend/src/views/record/ExperimentListView.vue) · [ExperimentDetailView.vue](../frontend/src/views/record/ExperimentDetailView.vue) · [experiments.js](../frontend/src/api/experiments.js) | [변경 기록](ares-0410/changes/2026-12-02-실험-제안-목록-상세-화면.md) |
| 공고 검색·상세 화면 | [PostingListView.vue](../frontend/src/views/job/PostingListView.vue) · [PostingDetailView.vue](../frontend/src/views/job/PostingDetailView.vue) · [postings.js](../frontend/src/api/postings.js) | [변경 기록](ares-0410/changes/2026-12-02-공고-검색-상세-화면.md) |
| 회고 작성·전후 비교 화면 | [ExperimentRetroView.vue](../frontend/src/views/record/ExperimentRetroView.vue) · [ExperimentCompareView.vue](../frontend/src/views/record/ExperimentCompareView.vue) · [compare.js](../frontend/src/api/compare.js) | [변경 기록](ares-0410/changes/2026-12-02-회고-작성-전후-비교-화면.md) |
| 역량 사전 | [생성 스크립트](../data/scripts/build_dictionary_v1.py) | [설계 결정](juhyung1/decisions/2026-12-01-역량-사전-v1-설계.md) · [변경 기록](juhyung1/changes/2026-12-01-역량-사전-시드.md) |
| 공고 40건 시드 | [생성 스크립트](../data/scripts/build_postings_v1.py) · [공고 데이터](../data/seed/postings_v1/) | [설계 결정](juhyung1/decisions/2026-12-01-공고-40건-시드.md) |
| 직무·역량 API | [JobRoleController.java](../backend/src/main/java/com/ssafy/jobslab/domain/job/controller/JobRoleController.java) · [JobRoleMapper.xml](../backend/src/main/resources/mapper/job/JobRoleMapper.xml) · [schema.sql ② 구역](../schema.sql) | [설계 결정](juhyung1/decisions/2026-12-01-직무-역량-API.md) · [인수인계](juhyung1/handoffs/2026-12-01-직무-역량-API와-로컬-MySQL.md) |
| 2축 분석 API | [AnalysisController.java](../backend/src/main/java/com/ssafy/jobslab/domain/analysis/controller/AnalysisController.java) · [AnalysisCalculator.java](../backend/src/main/java/com/ssafy/jobslab/domain/analysis/service/AnalysisCalculator.java) · [AnalysisMapper.xml](../backend/src/main/resources/mapper/analysis/AnalysisMapper.xml) | [설계 결정](juhyung1/decisions/2026-12-02-2축-분석-API.md) |
| 경험 공백 분석 API | [PostingGapController.java](../backend/src/main/java/com/ssafy/jobslab/domain/posting/controller/PostingGapController.java) · [PostingGapService.java](../backend/src/main/java/com/ssafy/jobslab/domain/posting/service/PostingGapService.java) · [PostingGapMapper.xml](../backend/src/main/resources/mapper/posting/PostingGapMapper.xml) | [설계 결정](juhyung1/decisions/2026-12-02-경험-공백-분석-API.md) |
| AI 브리핑 API (`/api/ai-jobs`) | [AiJobController.java](../backend/src/main/java/com/ssafy/jobslab/domain/ai/controller/AiJobController.java) · [AiJobRunner.java](../backend/src/main/java/com/ssafy/jobslab/domain/ai/service/AiJobRunner.java) · [BriefingPrompt.java](../backend/src/main/java/com/ssafy/jobslab/domain/ai/service/BriefingPrompt.java) · [OpenAiChatClient.java](../backend/src/main/java/com/ssafy/jobslab/global/client/ai/OpenAiChatClient.java) | [설계 결정](juhyung1/decisions/2026-12-02-AI-브리핑-API.md) |
| AI 실험 제안·실험 계획 API (`/api/experiment-proposals`, `/api/experiments`) | [ExperimentController.java](../backend/src/main/java/com/ssafy/jobslab/domain/experiment/controller/ExperimentController.java) · [ExperimentService.java](../backend/src/main/java/com/ssafy/jobslab/domain/experiment/service/ExperimentService.java) · [ExperimentPrompt.java](../backend/src/main/java/com/ssafy/jobslab/domain/ai/service/ExperimentPrompt.java) | [설계 결정](juhyung1/decisions/2026-12-02-AI-실험-제안-API.md) |
| 커리어넷 동기화 | [CareerNetSyncService.java](../backend/src/main/java/com/ssafy/jobslab/domain/job/service/CareerNetSyncService.java) · [CareerNetClient.java](../backend/src/main/java/com/ssafy/jobslab/global/client/careernet/CareerNetClient.java) | [설계 결정](juhyung1/decisions/2026-12-01-커리어넷-동기화.md) |
| 실시간 공공기관 공고 | [LivePostingService.java](../backend/src/main/java/com/ssafy/jobslab/domain/posting/service/LivePostingService.java) · [PublicRecruitmentClient.java](../backend/src/main/java/com/ssafy/jobslab/global/client/publicdata/PublicRecruitmentClient.java) | [설계 결정](juhyung1/decisions/2026-12-01-실시간-공공기관-공고.md) |
| 이전 프로젝트 | 현재 트리에서 삭제됨 | [기능 이력](juhyung1/changes/2026-11-19-이전-프로젝트-기능과-데이터.md) |
| PR 자동 병합 | [워크플로](../.github/workflows/codex-auto-merge.yml) | [기록](juhyung1/changes/2026-12-01-pr-검증과-자동병합.md) |
| 리뷰 알림 | [워크플로](../.github/workflows/codex-review-mattermost.yml) | [알림 기록](juhyung1/changes/2026-12-01-codex-리뷰-알림.md) |
| API 키 관리 | [.env.example](../.env.example) · [ExternalApiKeyChecker.java](../backend/src/main/java/com/ssafy/jobslab/global/config/ExternalApiKeyChecker.java) | [설계 결정](juhyung1/decisions/2026-12-01-api-키-관리.md) |

작업 기록은 확인된 GitHub ID 폴더에 둔다. 현재 확인된 계정: [inji0212](inji0212/README.md) · [juhyung1](juhyung1/README.md). 계정을 확인할 수 없는 변경은 질문 없이 [공용 미지정 기록](미지정/README.md)에 남긴다. 자세한 절차는 [핸드북](TEAM_HANDBOOK.md#ai-작업-절차)을 따른다.
