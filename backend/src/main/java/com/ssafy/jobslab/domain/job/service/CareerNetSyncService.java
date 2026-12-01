package com.ssafy.jobslab.domain.job.service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.ssafy.jobslab.domain.job.mapper.JobRoleMapper;
import com.ssafy.jobslab.global.client.careernet.CareerNetClient;
import com.ssafy.jobslab.global.client.careernet.CareerNetException;
import com.ssafy.jobslab.global.client.careernet.CareerNetJob;
import com.ssafy.jobslab.global.client.careernet.CareerNetProperties;

/**
 * 커리어넷 직업백과 설명을 받아 {@code job_role_external} 에 저장한다.
 * 직무 하나가 실패해도 나머지는 계속한다. 실패한 직무는 이전에 저장한 설명이 그대로 남는다.
 */
@Service
public class CareerNetSyncService {

	private static final Logger log = LoggerFactory.getLogger(CareerNetSyncService.class);

	private final CareerNetClient client;
	private final CareerNetProperties properties;
	private final JobRoleMapper mapper;

	public CareerNetSyncService(CareerNetClient client, CareerNetProperties properties, JobRoleMapper mapper) {
		this.client = client;
		this.properties = properties;
		this.mapper = mapper;
	}

	public SyncResult sync() {
		if (!properties.hasApiKey()) {
			log.warn("CAREERNET_API_KEY 가 비어 있어 커리어넷 동기화를 건너뜁니다.");
			return new SyncResult(true, List.of(), List.of());
		}
		LocalDateTime syncedAt = LocalDateTime.now().withNano(0);
		List<Long> synced = new ArrayList<>();
		List<Long> failed = new ArrayList<>();
		// 직무 id 순서로 돌려 로그를 읽기 쉽게 한다.
		for (Map.Entry<Long, Integer> entry : new TreeMap<>(properties.jobCodes()).entrySet()) {
			long jobRoleId = entry.getKey();
			int jobCode = entry.getValue();
			try {
				Optional<CareerNetJob> job = client.fetchJob(jobCode);
				if (job.isEmpty()) {
					log.warn("커리어넷에 직업 코드가 없습니다: jobRoleId={}, job_cd={}", jobRoleId, jobCode);
					failed.add(jobRoleId);
					continue;
				}
				mapper.upsertCareerNet(jobRoleId, String.valueOf(jobCode), job.get().jobName(), job.get().summary(),
						syncedAt);
				synced.add(jobRoleId);
			} catch (CareerNetException e) {
				// 메시지에는 키가 없다. 원본 예외(요청 주소 포함)는 남기지 않는다.
				log.warn("{} (jobRoleId={})", e.getMessage(), jobRoleId);
				failed.add(jobRoleId);
			}
		}
		log.info("커리어넷 동기화 끝: 성공 {}건 {}, 실패 {}건 {}", synced.size(), synced, failed.size(), failed);
		return new SyncResult(false, List.copyOf(synced), List.copyOf(failed));
	}

	/**
	 * @param skipped 키가 없어 아무것도 하지 않았으면 true
	 * @param syncedJobRoleIds 저장한 직무 id
	 * @param failedJobRoleIds 호출 실패나 없는 코드로 건너뛴 직무 id
	 */
	public record SyncResult(boolean skipped, List<Long> syncedJobRoleIds, List<Long> failedJobRoleIds) {
	}

}
