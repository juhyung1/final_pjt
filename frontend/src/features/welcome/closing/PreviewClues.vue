<script setup lang="ts">
import '../components/mocks/mock.css'
import './preview.css'

// 2단계: 직무 분석(S-10)·근거 패널(S-11)의 실제 용어. 해본 정도(핵심 역량 기준), 다시 하고 싶은 정도(체크아웃 기준), 근거 n건.
// 점수 숫자를 만들어 내지 않으려고 막대 길이로만 보여 주고, 전체가 "예시 화면"으로 표시된다.
</script>

<template>
  <div
    class="wc-mock fm-card"
    role="img"
    aria-label="직무 분석 화면 예시. 백엔드 직무에 해본 정도와 다시 하고 싶은 정도, 근거 1건으로 Spring 로그인 API 구현 기록이 연결됨"
  >
    <p class="fm-eyebrow" aria-hidden="true">직무 분석</p>
    <h4 class="fm-title" aria-hidden="true">백엔드 근거</h4>
    <div class="wc-row" aria-hidden="true">
      <span class="fm-chip fm-chip--primary">백엔드</span>
      <span class="wc-hint">근거 1건</span>
    </div>
    <div class="wc-gauge" aria-hidden="true">
      <div class="wc-row" style="justify-content: space-between">
        <span class="fm-label">해본 정도</span>
        <span class="wc-hint">핵심 역량 기준</span>
      </div>
      <div class="wc-track"><span class="wc-fill" style="width: 62%"></span></div>
    </div>
    <div class="wc-gauge" aria-hidden="true">
      <div class="wc-row" style="justify-content: space-between">
        <span class="fm-label">다시 하고 싶은 정도</span>
        <span class="wc-hint">체크아웃 기준</span>
      </div>
      <div class="wc-track"><span class="wc-fill" style="width: 45%"></span></div>
    </div>
    <div class="wc-field" aria-hidden="true" style="margin-top: auto">
      <span class="fm-label">근거</span>
      <div class="wc-evidence">
        <div class="wc-row">
          <span class="fm-chip">과제</span>
          <span class="wc-hint">Spring Boot · 2 독립</span>
        </div>
        <p class="fm-label" style="font-size: 14px">Spring 로그인 API 구현</p>
      </div>
    </div>
  </div>
</template>
