package com.ssafy.jobslab.global.client.careernet;

import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.stream.Collectors;

import org.springframework.web.client.RestClient;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * 커리어넷 직업백과 오픈API. {@code GET /job.json?apiKey=&seq={job_cd}} 로 직업 하나의 상세를 읽는다.
 * 목록 API({@code /jobs.json})는 이름 검색이 되지 않아 쓰지 않는다. 직업 코드는 설정 파일에서 정한다.
 *
 * <p>인증키가 주소(쿼리)에 들어가므로, 호출 실패 예외의 메시지를 그대로 로그에 쓰면 키가 남는다.
 * 실패는 {@link CareerNetException} 으로 감싸고 메시지에는 직업 코드와 원인 종류만 넣는다.
 */
public class CareerNetClient {

	private final RestClient restClient;
	private final String apiKey;

	public CareerNetClient(RestClient restClient, String apiKey) {
		this.restClient = restClient;
		this.apiKey = apiKey;
	}

	/** 직업 상세. 없는 코드면 커리어넷이 빈 상세(baseInfo=null)를 주므로 빈 Optional 을 돌려준다. */
	public Optional<CareerNetJob> fetchJob(int jobCode) {
		JobDetail detail;
		try {
			detail = restClient.get()
					.uri(uri -> uri.path("/job.json")
							.queryParam("apiKey", apiKey)
							.queryParam("seq", jobCode)
							.build())
					.retrieve()
					.body(JobDetail.class);
		} catch (RuntimeException e) {
			throw new CareerNetException(
					"커리어넷 직업 상세 호출 실패: job_cd=" + jobCode + ", 원인=" + e.getClass().getSimpleName());
		}
		if (detail == null || detail.baseInfo() == null || detail.baseInfo().jobName() == null) {
			return Optional.empty();
		}
		String summary = detail.workList() == null ? "" : detail.workList().stream()
				.map(Work::work)
				.filter(Objects::nonNull)
				.map(String::strip)
				.filter(s -> !s.isEmpty())
				.collect(Collectors.joining("\n"));
		return Optional.of(new CareerNetJob(jobCode, detail.baseInfo().jobName(), summary.isEmpty() ? null : summary));
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record JobDetail(List<Work> workList, BaseInfo baseInfo) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record Work(String work) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record BaseInfo(@JsonProperty("job_nm") String jobName) {
	}

}
