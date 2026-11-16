package com.jecheol.global.response;

/**
 * page(1부터), size(기본 20, 최대 50) 정규화. Mapper에는 limit/offset을 넘긴다.
 * 예: PageRequest p = PageRequest.of(page, size); mapper.findAll(p.limit(), p.offset());
 */
public record PageRequest(int page, int size) {

    public static final int DEFAULT_SIZE = 20;
    public static final int MAX_SIZE = 50;

    public static PageRequest of(Integer page, Integer size) {
        int p = (page == null || page < 1) ? 1 : page;
        int s = (size == null || size < 1) ? DEFAULT_SIZE : Math.min(size, MAX_SIZE);
        return new PageRequest(p, s);
    }

    public int limit() {
        return size;
    }

    public int offset() {
        return (page - 1) * size;
    }
}
