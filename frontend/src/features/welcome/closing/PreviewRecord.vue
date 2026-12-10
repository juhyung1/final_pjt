<script setup lang="ts">
import '../components/mocks/mock.css'
import './preview.css'

// 1단계: 경험 기록 작성 화면(ExperienceFormFields · CompetencyTagEditor)의 실제 필드명 그대로.
// 장식이라 안쪽은 aria-hidden, 의미는 role="img" 설명 한 줄로 전한다.
</script>

<template>
  <div
    class="wc-mock fm-card"
    role="img"
    aria-label="경험 기록 작성 화면 예시. 제목 Spring 로그인 API 구현, 한 일 JWT 필터를 붙여 로그인 요청을 검증했다, 역량 태그 Spring Boot, 수준 2 독립"
  >
    <p class="fm-eyebrow" aria-hidden="true">경험 기록</p>
    <h4 class="fm-title" aria-hidden="true">경험 기록 작성</h4>
    <div class="wc-field" aria-hidden="true">
      <span class="fm-label">종류</span>
      <div class="fm-input" style="justify-content: space-between">
        과제 <span style="color: var(--ds-color-ink-muted)">▾</span>
      </div>
    </div>
    <div class="wc-field" aria-hidden="true">
      <span class="fm-label">제목 (선택)</span>
      <div class="fm-input">Spring 로그인 API 구현</div>
    </div>
    <div class="wc-field" aria-hidden="true">
      <span class="fm-label">한 일</span>
      <div class="fm-input" style="min-height: 56px; align-items: flex-start">
        JWT 필터를 붙여 로그인 요청을 검증했다
      </div>
    </div>
    <div class="wc-field" aria-hidden="true">
      <span class="fm-label">역량 태그</span>
      <div class="wc-row">
        <span class="fm-chip fm-chip--primary">Spring Boot</span>
        <span class="wc-hint" style="margin-left: auto">수준</span>
        <span class="fm-opt">1 도움 받아</span>
        <span class="fm-opt is-sel">2 독립</span>
      </div>
    </div>
    <div class="wc-row" style="justify-content: flex-end; margin-top: auto" aria-hidden="true">
      <span class="fm-btn fm-btn--secondary">취소</span>
      <span class="fm-btn">저장하기</span>
    </div>
  </div>
</template>
