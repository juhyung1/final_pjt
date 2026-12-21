package com.ssafy.jobslab.domain.ai.mapper;

import java.time.LocalDate;
import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/**
 * 도우미(챗봇)의 공고 질문용 조회. 쿼리는 resources/mapper/ai/AssistantPostingMapper.xml 에 있다.
 * 모든 쿼리가 같은 공개 자료 규칙을 쓴다: 평가용(EVAL) 공고 제외, 마감 전(또는 마감일 없음) 공고만, 확정된 요구만.
 * 개수는 저장하지 않고 질문받을 때마다 센다. 공고가 계속 늘고 마감되기 때문이다.
 */
@Mapper
public interface AssistantPostingMapper {

	/** 기술 이름과 별칭 전부(질문에서 기술을 찾는 데 쓴다). 이름 한 줄 + 별칭마다 한 줄. */
	List<SkillTermRow> findSkillTerms();

	/** 평가용(EVAL)이 아닌 공고에 나온 회사 이름(중복 없이). 마감된 공고의 회사도 포함한다. */
	List<String> findPublicCompanies();

	/** 기술 S 를 확정 요구로 가진 공개 공고 수. jobRoleId 가 null 이 아니면 그 직무 공고만. 공고는 한 번만 센다. */
	SkillCountRow countSkillPostings(@Param("skillId") long skillId, @Param("jobRoleId") Long jobRoleId,
			@Param("today") LocalDate today, @Param("career") String career);

	/** 기술 S 의 요구 문장 예시. 필수 먼저, 마감이 가까운 순(마감일 없음은 뒤), id 순. 공고당 한 줄만. */
	List<SkillExampleRow> findSkillExamples(@Param("skillId") long skillId, @Param("jobRoleId") Long jobRoleId,
			@Param("today") LocalDate today, @Param("limit") int limit, @Param("career") String career);

	long countCompanyPostings(@Param("company") String company, @Param("today") LocalDate today,
			@Param("career") String career);

	/** 회사의 공개 공고. 마감이 가까운 순(마감일 없음은 뒤), id 순. */
	List<CompanyPostingRow> findCompanyPostings(@Param("company") String company, @Param("today") LocalDate today,
			@Param("limit") int limit, @Param("career") String career);

	/** 공고의 확정된 기술 이름(중복 없이). 필수 먼저, id 순. */
	List<String> findPostingSkillNames(@Param("postingId") long postingId, @Param("limit") int limit);

	/** career 가 null 이 아니면(NEWCOMER·EXPERIENCED) 그 경력 조건과 경력 무관(ANY) 공고만 센다. 아래 개수·목록 쿼리도 같다. */
	long countRolePostings(@Param("jobRoleId") long jobRoleId, @Param("today") LocalDate today,
			@Param("career") String career);

	record SkillTermRow(long skillId, String skillName, String term) {
	}

	/** total = 필수 + 우대 + 기타. 한 공고에 같은 기술이 여러 종류로 있으면 가장 센 종류(필수 > 우대 > 기타) 하나로만 센다. */
	record SkillCountRow(long total, long required, long preferred) {
		public long other() {
			return total - required - preferred;
		}
	}

	record SkillExampleRow(long requirementId, long postingId, String company, String title, String requirementType,
			String quote, LocalDate expiresAt) {
	}

	record CompanyPostingRow(long postingId, String title, String jobRoleName, LocalDate expiresAt) {
	}

}
