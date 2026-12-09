<script setup lang="ts">
import { ROLES } from '../welcomeContent'

// 분석 화면의 4분면 그래프만 가져온 간단한 버전. 칸 이름과 높낮이 문구는 실제 화면(api/analyses.ts)과 같다.
// ready 가 true 가 되면 점이 가운데에서 제자리로 흩어져 들어가고, 그 뒤에는 점이 반짝이고 미확인 원이 숨 쉬듯 커졌다 작아진다.
defineProps<{ ready: boolean }>()

const CELLS = [
  { name: '더 해보기', hint: '선호만 높음', bg: 'var(--ds-color-mint-50)' },
  { name: '다음 후보', hint: '둘 다 높음', bg: 'var(--ds-color-primary-50)' },
  { name: '나중에', hint: '둘 다 낮음', bg: 'var(--ds-color-surface-faint)' },
  { name: '취향 확인', hint: '경험만 높음', bg: 'var(--ds-color-amber-50)' },
]
// x = 해 본 정도, y = 다시 하고 싶은 정도(0~100). 점 모양 색은 직무마다 다르게 해 구분한다.
const DOTS = [
  { role: ROLES[0], x: 78, y: 80, color: 'var(--ds-color-primary-600)', delay: 0 },
  { role: ROLES[1], x: 60, y: 30, color: 'var(--ds-color-indigo-500)', delay: 0.5 },
  { role: ROLES[2], x: 24, y: 70, color: 'var(--ds-color-mint-600)', delay: 1.1 },
]
</script>

<template>
  <figure
    class="qc m-0"
    role="img"
    aria-label="해 본 정도와 다시 하고 싶은 정도로 직무를 네 칸에 놓은 4분면 그래프 예시. 실제 분석 결과가 아닙니다."
  >
    <div class="qc-inner" aria-hidden="true">
    <div class="qc-plot">
      <div class="qc-cells">
        <div v-for="cell in CELLS" :key="cell.name" :style="{ background: cell.bg }">
          <b>{{ cell.name }}</b>
          <span>{{ cell.hint }}</span>
        </div>
      </div>

      <span class="qc-hold" :class="{ 'is-on': ready }"><i></i>QA<em>미확인</em></span>

      <span
        v-for="(dot, i) in DOTS"
        :key="dot.role"
        class="qc-dot"
        :style="{
          left: ready ? `${dot.x}%` : '50%',
          top: ready ? `${100 - dot.y}%` : '50%',
          opacity: ready ? 1 : 0,
          transitionDelay: `${dot.delay}s`,
        }"
      >
        <i v-if="i === 0" class="qc-wave"></i>
        <i class="qc-core" :style="{ background: dot.color, animationDelay: `${dot.delay}s` }"></i>
        <em :class="{ 'is-left': dot.x > 60 }">{{ dot.role }}</em>
      </span>
    </div>
    <span class="qc-axis qc-axis--x">해 본 정도 →</span>
    <span class="qc-axis qc-axis--y">다시 하고 싶은 정도 →</span>
    </div>
  </figure>
</template>

<style scoped>
.qc {
  --ease: cubic-bezier(0.2, 0.8, 0.2, 1);
  container-type: inline-size;
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  border: 1px solid var(--ds-color-line-card);
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 24px 60px -24px rgb(11 20 38 / 28%);
  font-family: var(--ds-font-body);
  color: var(--ds-color-ink);
}
/* cqw 는 가장 가까운 "조상" 컨테이너 기준이라, 안쪽 여백은 컨테이너(.qc) 안의 이 요소에 준다. */
.qc-inner {
  position: relative;
  width: 100%;
  height: 100%;
  padding: 4cqw 4cqw 9cqw 9cqw;
}
.qc-plot {
  position: relative;
  width: 100%;
  height: 100%;
}
.qc-cells {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template: 1fr 1fr / 1fr 1fr;
  overflow: hidden;
  border: 1px solid var(--ds-color-line);
  border-radius: 10px;
}
.qc-cells div {
  padding: 3cqw 3.4cqw;
  border: 0.5px solid var(--ds-color-line);
}
.qc-cells b {
  display: block;
  font-size: 3.6cqw;
  font-weight: 800;
  color: var(--ds-color-ink-soft);
}
.qc-cells span {
  display: block;
  margin-top: 0.6cqw;
  font-size: 2.7cqw;
  color: var(--ds-color-ink-muted);
}
.qc-axis {
  position: absolute;
  font-size: 3cqw;
  font-weight: 800;
  color: var(--ds-color-ink-soft);
  white-space: nowrap;
}
.qc-axis--x {
  left: 50%;
  bottom: 2.4cqw;
  transform: translateX(-50%);
}
.qc-axis--y {
  left: 4.4cqw;
  top: 50%;
  transform: translate(-50%, -50%) rotate(-90deg);
}
.qc-dot {
  position: absolute;
  width: 0;
  height: 0;
  transition:
    left 1.2s var(--ease),
    top 1.2s var(--ease),
    opacity 0.6s;
}
.qc-core {
  position: absolute;
  left: -2.2cqw;
  top: -2.2cqw;
  width: 4.4cqw;
  height: 4.4cqw;
  border-radius: 50%;
  border: 0.7cqw solid #fff;
  box-shadow: 0 0 3cqw 0.4cqw rgb(67 97 238 / 45%);
  animation: qc-twinkle 2.6s ease-in-out infinite;
}
.qc-wave {
  position: absolute;
  left: -5cqw;
  top: -5cqw;
  width: 10cqw;
  height: 10cqw;
  border: 0.5cqw solid var(--ds-color-primary-600);
  border-radius: 50%;
  background: var(--ds-color-select-ring);
  animation: qc-wave 2.4s var(--ease) infinite;
}
.qc-dot em {
  position: absolute;
  top: -1.8cqw;
  left: 3.6cqw;
  font-style: normal;
  font-size: 3.2cqw;
  font-weight: 800;
  white-space: nowrap;
}
.qc-dot em.is-left {
  left: auto;
  right: 3.6cqw;
}
.qc-hold {
  position: absolute;
  left: 8%;
  bottom: 9%;
  display: flex;
  align-items: center;
  gap: 1.6cqw;
  font-size: 3cqw;
  font-weight: 800;
  color: var(--ds-color-ink-muted);
  opacity: 0;
  transition: opacity 0.8s 1.6s;
}
.qc-hold.is-on {
  opacity: 1;
}
.qc-hold i {
  width: 5cqw;
  height: 5cqw;
  border: 0.6cqw dashed var(--ds-color-dot-hold);
  border-radius: 50%;
  animation: qc-pulse 2.4s ease-in-out infinite;
}
.qc-hold em {
  font-style: normal;
  font-weight: 700;
  font-size: 2.6cqw;
  padding: 0.4cqw 1.6cqw;
  border-radius: 99px;
  background: var(--ds-color-chip-neutral);
}
@keyframes qc-twinkle {
  0%,
  100% {
    transform: scale(1);
    box-shadow: 0 0 3cqw 0.4cqw rgb(67 97 238 / 45%);
  }
  50% {
    transform: scale(1.25);
    box-shadow: 0 0 5cqw 1.2cqw rgb(67 97 238 / 70%);
  }
}
@keyframes qc-wave {
  0% {
    transform: scale(0.4);
    opacity: 0.9;
  }
  100% {
    transform: scale(1.5);
    opacity: 0;
  }
}
@keyframes qc-pulse {
  50% {
    transform: scale(1.3);
    opacity: 0.6;
  }
}
@media (prefers-reduced-motion: reduce) {
  .qc-core,
  .qc-wave,
  .qc-hold i {
    animation: none;
  }
  .qc-dot,
  .qc-hold {
    transition: none;
  }
}
</style>
