package com.jecheol.season.mapper;

import com.jecheol.season.dto.SeasonRow;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface SeasonMapper {

    /** SQL: resources/mappers/season/SeasonMapper.xml */
    List<SeasonRow> findByMonth(@Param("month") int month);
}
