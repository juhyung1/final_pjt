package com.jecheol.season.controller;

import com.jecheol.season.dto.SeasonResponse;
import com.jecheol.season.service.SeasonService;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * MAP-01 예시 구현. 다른 기능도 이 패키지 구조(controller/service/mapper/dto)를 따른다.
 */
@RestController
@RequestMapping("/api/seasons")
public class SeasonController {

    private final SeasonService seasonService;

    public SeasonController(SeasonService seasonService) {
        this.seasonService = seasonService;
    }

    @GetMapping
    public SeasonResponse findByMonth(
            @RequestParam @Min(value = 1, message = "1~12") @Max(value = 12, message = "1~12") Integer month) {
        return seasonService.findByMonth(month);
    }
}
