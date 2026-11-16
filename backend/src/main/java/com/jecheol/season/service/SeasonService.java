package com.jecheol.season.service;

import com.jecheol.season.dto.SeasonResponse;
import com.jecheol.season.mapper.SeasonMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class SeasonService {

    private final SeasonMapper seasonMapper;

    public SeasonService(SeasonMapper seasonMapper) {
        this.seasonMapper = seasonMapper;
    }

    public SeasonResponse findByMonth(int month) {
        return SeasonAssembler.assemble(month, seasonMapper.findByMonth(month));
    }
}
