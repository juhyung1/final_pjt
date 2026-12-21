package com.ssafy.jobslab.domain.ai.mapper;

import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/** 운영자가 바꾸는 설정(app_setting). 쿼리는 resources/mapper/ai/AppSettingMapper.xml 에 있다. */
@Mapper
public interface AppSettingMapper {

	/** 행이 없으면 빈 값이다(호출한 쪽이 기본값을 정한다). */
	Optional<String> findValue(@Param("key") String key);

	/** 없으면 만들고 있으면 값·수정 시각·수정자를 바꾼다. updatedBy 는 null 일 수 있다. */
	void upsert(@Param("key") String key, @Param("value") String value, @Param("updatedBy") Long updatedBy);

}
