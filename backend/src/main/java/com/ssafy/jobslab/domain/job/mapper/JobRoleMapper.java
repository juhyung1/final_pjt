package com.ssafy.jobslab.domain.job.mapper;

import java.util.List;

import org.apache.ibatis.annotations.Mapper;

import com.ssafy.jobslab.domain.job.dto.JobRole;

@Mapper
public interface JobRoleMapper {
    List<JobRole> findAll();
}
