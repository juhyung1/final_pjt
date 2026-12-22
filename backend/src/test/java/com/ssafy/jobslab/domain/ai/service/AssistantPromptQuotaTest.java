package com.ssafy.jobslab.domain.ai.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import org.junit.jupiter.api.Test;

import com.ssafy.jobslab.domain.ai.mapper.AssistantPostingMapper;
import com.ssafy.jobslab.domain.ai.mapper.JobCompareMapper;
import com.ssafy.jobslab.domain.job.mapper.JobRoleMapper;
import com.ssafy.jobslab.global.client.ai.AiProperties;

import tools.jackson.databind.json.JsonMapper;

/** 한도 안내(GUIDE-LIMIT)는 설정된 하루 한도(AiProperties.dailyLimit)와 같아야 한다. DB 없이 돈다. */
class AssistantPromptQuotaTest {

	private static AssistantPrompt prompt(Integer dailyLimit) {
		var properties = new AiProperties("k", null, "m", dailyLimit, null, null, null, null, null, null);
		return new AssistantPrompt(mock(JobRoleMapper.class), mock(JobCompareMapper.class),
				new AssistantPostingSearch(mock(AssistantPostingMapper.class)),
				JsonMapper.builder().build(), mock(AssistantSettingService.class), properties);
	}

	@Test
	void 설정한_한도가_근거_원문에_들어간다() {
		var input = prompt(7).build("하루에 몇 번 질문할 수 있나요?");

		assertThat(input.sources().get("GUIDE-LIMIT").text()).contains("하루 AI 작업 7회 한도").doesNotContain("20회");
		assertThat(input.inputJson()).contains("7회 한도").doesNotContain("20회");
	}

	@Test
	void 한도를_따로_정하지_않으면_기본값_20회다() {
		var input = prompt(null).build("하루에 몇 번 질문할 수 있나요?");

		assertThat(input.sources().get("GUIDE-LIMIT").text()).contains("하루 AI 작업 20회 한도");
	}
}
