package com.ssafy.jobslab.global.client.ai;

import java.util.List;
import java.util.Locale;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.ConstructorBinding;

/**
 * application.yml 의 {@code app.ai.*}.
 *
 * @param apiKey GMS 키. 값은 .env 의 AI_API_KEY 에서 온다
 * @param baseUrl OpenAI 호환 주소 (SSAFY GMS)
 * @param model 모델 이름
 * @param dailyLimit 사용자 한 명이 하루(Asia/Seoul)에 만들 수 있는 AI 작업 수(운영자는 한도 없음). 넘으면 429
 * @param async false 면 AI 작업을 요청 스레드에서 바로 실행한다 (테스트용)
 * @param allowEvalExtract true 일 때만 평가용(EVAL) 공고 추출을 받는다. 기본 false: 최종 평가 전에 평가용 공고의
 *        추출 결과가 보이지 않게 409 EVAL_POSTING_LOCKED (12/03 공고 6번 노출 뒤)
 * @param extractModel 공고 추출(EXTRACT)만 쓰는 모델. 비우면 model (application.yml 의 운영 기본값은 gpt-4o, 12/08). 도우미(helperModel)를 뺀 다른 AI 기능은 model 을 쓴다
 * @param extractTemperature 공고 추출만 쓰는 temperature. 비우면 0 (12/08 조정용 실험: 0.2 보다 재현율이 높다)
 * @param recoverOnStartup 서버가 뜰 때 이전 프로세스에서 남은 PENDING·RUNNING 작업을 FAILED(AI_JOB_INTERRUPTED)로 바꾼다. 비우면 true
 * @param helperModel 공고 도우미(POSTING_HELPER)만 쓰는 모델. 비우면 model (application.yml 의 운영 기본값은 gpt-4o, 12/23)
 * @param coverModel 자소서 첨삭(COVER_REVIEW)과 다시 쓰기(COVER_REWRITE)만 쓰는 모델. 비우면 model (application.yml 의 운영 기본값은 gpt-4.1, 12/23)
 * @param unlimitedAccounts 하루 한도만 받지 않는 계정(로그인 아이디 또는 인증된 이메일, 대소문자 무시). 운영자 권한은 주지 않는다. 비우면 없음
 */
@ConfigurationProperties("app.ai")
public record AiProperties(String apiKey, String baseUrl, String model, Integer dailyLimit, Boolean async,
		Boolean allowEvalExtract, String extractModel, Double extractTemperature, Boolean recoverOnStartup,
		String helperModel, String coverModel, List<String> unlimitedAccounts) {

	@ConstructorBinding
	public AiProperties {
		dailyLimit = dailyLimit == null ? 20 : dailyLimit;
		async = async == null ? Boolean.TRUE : async;
		allowEvalExtract = allowEvalExtract != null && allowEvalExtract;
		extractModel = extractModel == null || extractModel.isBlank() ? model : extractModel.strip();
		extractTemperature = extractTemperature == null ? 0.0 : extractTemperature;
		recoverOnStartup = recoverOnStartup == null || recoverOnStartup;
		helperModel = helperModel == null || helperModel.isBlank() ? model : helperModel.strip();
		coverModel = coverModel == null || coverModel.isBlank() ? model : coverModel.strip();
		unlimitedAccounts = unlimitedAccounts == null ? List.of()
				: unlimitedAccounts.stream().map(account -> account.strip().toLowerCase(Locale.ROOT))
						.filter(account -> !account.isEmpty()).toList();
	}

	/** 자소서 전용 모델 없이 만든다. */
	public AiProperties(String apiKey, String baseUrl, String model, Integer dailyLimit, Boolean async,
			Boolean allowEvalExtract, String extractModel, Double extractTemperature, Boolean recoverOnStartup,
			String helperModel, List<String> unlimitedAccounts) {
		this(apiKey, baseUrl, model, dailyLimit, async, allowEvalExtract, extractModel, extractTemperature,
				recoverOnStartup, helperModel, null, unlimitedAccounts);
	}

	/** 한도 예외 계정 없이 만든다. */
	public AiProperties(String apiKey, String baseUrl, String model, Integer dailyLimit, Boolean async,
			Boolean allowEvalExtract, String extractModel, Double extractTemperature, Boolean recoverOnStartup,
			String helperModel) {
		this(apiKey, baseUrl, model, dailyLimit, async, allowEvalExtract, extractModel, extractTemperature,
				recoverOnStartup, helperModel, List.of());
	}

	/** 로그인 아이디나 인증된 이메일이 한도 예외 목록에 있는지. */
	public boolean isUnlimitedAccount(String account) {
		return account != null && unlimitedAccounts.contains(account.strip().toLowerCase(Locale.ROOT));
	}

	public boolean hasApiKey() {
		return apiKey != null && !apiKey.isBlank();
	}

}
