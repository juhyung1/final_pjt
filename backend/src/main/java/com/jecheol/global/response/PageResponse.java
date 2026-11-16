package com.jecheol.global.response;

import java.util.List;

/** 목록 공통 응답: { items, page, size, totalCount } */
public record PageResponse<T>(List<T> items, int page, int size, long totalCount) {

    public static <T> PageResponse<T> of(List<T> items, int page, int size, long totalCount) {
        return new PageResponse<>(items, page, size, totalCount);
    }
}
