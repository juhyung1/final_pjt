package com.jecheol.member.dto;

import java.util.List;

public record MyAllergensResponse(boolean configured, List<Long> allergenIds) {
}
