package com.ssafy.jobslab.domain.ai;

import static org.assertj.core.api.Assertions.assertThat;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.PostingQuoteRow;
import com.ssafy.jobslab.domain.ai.mapper.AiJobMapper;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

/** 브리핑·실험 제안이 근거로 쓰는 공고 문장에 평가용(EVAL) 공고가 섞이지 않는다. */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class ReviewedQuotesEvalTest {

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	AiJobMapper mapper;

	@Test
	void 평가용_공고의_승인된_문장은_근거에서_빠진다() {
		long competency = jdbc.queryForObject("SELECT MIN(id) FROM competency", Long.class);
		long tune = posting("TUNE");
		long eval = posting("EVAL");
		long none = posting("NONE");
		long tuneReq = requirement(tune, competency, "조정용 공고 문장");
		requirement(eval, competency, "평가용 공고 문장");
		long noneReq = requirement(none, competency, "일반 공고 문장");

		List<Long> ids = mapper.findReviewedQuotes(1, 100).stream().map(PostingQuoteRow::id).toList();

		assertThat(ids).contains(tuneReq, noneReq);
		assertThat(mapper.findReviewedQuotes(1, 100)).extracting(PostingQuoteRow::postingId).doesNotContain(eval);
	}

	long posting(String split) {
		jdbc.update("INSERT INTO job_posting (provider, title, company, job_role_id, career_condition, eval_split, body)"
				+ " VALUES ('MANUAL', '테스트 공고', '테스트', 1, 'ANY', ?, '본문')", split);
		return jdbc.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
	}

	long requirement(long postingId, long competencyId, String quote) {
		jdbc.update("INSERT INTO posting_requirement (posting_id, competency_id, requirement_type, quote, extracted_by,"
				+ " review_status) VALUES (?, ?, 'REQUIRED', ?, 'AI', 'APPROVED')", postingId, competencyId, quote);
		return jdbc.queryForObject("SELECT MAX(id) FROM posting_requirement", Long.class);
	}

}
