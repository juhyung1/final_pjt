<script setup lang="ts">
import '../components/mocks/mock.css'
import './preview.css'

// 3단계: 직무 목록(S-17)의 직무 카드 모양(이름 · 핵심 역량 칩 · 자세히 →). 직무명은 서비스 직무 4종.
// 요약·핵심 역량은 실제 데이터를 지어내지 않으려고, 앞 단계 기록에서 이어지는 백엔드 카드의 칩만 보여 준다.
const JOBS = ['백엔드', '프론트엔드', '데이터 엔지니어링', 'QA']
</script>

<template>
  <div
    class="wc-mock fm-card"
    role="img"
    aria-label="직무 목록 화면 예시. 백엔드, 프론트엔드, 데이터 엔지니어링, QA 직무 카드가 나란히 있고 백엔드 카드에 Spring Boot 핵심 역량이 보임"
  >
    <p class="fm-eyebrow" aria-hidden="true">직무·공고</p>
    <h4 class="fm-title" aria-hidden="true">직무 목록</h4>
    <ul class="wc-field" style="gap: 8px" aria-hidden="true">
      <li v-for="(job, i) in JOBS" :key="job" class="wc-job" :class="{ 'is-mine': i === 0 }">
        <div class="wc-row" style="justify-content: space-between">
          <span class="fm-title" style="font-size: 15px">{{ job }}</span>
          <span class="wc-job__more">자세히 →</span>
        </div>
        <div v-if="i === 0" class="wc-row">
          <span class="wc-hint">핵심 역량</span>
          <span class="fm-chip fm-chip--primary">Spring Boot</span>
        </div>
      </li>
    </ul>
  </div>
</template>
