<script setup lang="ts">
import { ref } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import { prefersReducedMotion, scrollToElement } from '../composables/useScrollEngine'
import { useBranch } from '../composables/useBranch'
import {
  ENTRANCE_DURATION,
  ENTRANCE_EASE,
  ENTRANCE_RISE_PX,
  entranceDelay,
} from '../hero/branch'

// 첫 화면(로고의 f 줄기 + 가지 + 노드에서 착안). 열자마자 시간으로 재생된다: 질문 → 핵심 문구 → 부제 → 버튼이 0.15초 간격으로 떠오르고,
// 허공에 떠다니던 점과 경험 태그가 0.5초 뒤 자석에 이끌리듯 모여 가지 모양의 선과 노드가 된다. 그 뒤 커밋 점이 가지를 따라 흐르고
// 가지가 합쳐져 master 가 되며 끝 노드에서 직무가 선택된다(스크롤과 무관하게 자동 재생, 한 화면 안에서 끝난다).
// 예전에는 긴 고정 구간을 스크롤하며 이 장면이 진행됐지만 이제 스크롤 길이를 차지하지 않는다.
// 마우스를 따라 노드가 기울고, 버튼에 올리면 선 전체를 빛이 한 번 스친다. 글자는 모두 HTML 이고 그림은 캔버스(2D)다.
// 동작 줄이기 설정이면 모든 모션 없이 master 로 합쳐지고 직무가 선택된 최종 장면과 글자를 바로 보여 준다.
const reduced = prefersReducedMotion()
const canvas = ref<HTMLCanvasElement | null>(null)
const { shine } = useBranch({ canvas })

/** i 번째 요소의 떠오르는 진입 모션(동작 줄이기면 없음). 0 = 질문, 1 = 첫 줄, 2 = 둘째 줄, 3 = 부제, 4 = 버튼 */
function rise(index: number) {
  if (reduced) return undefined
  return {
    animationName: 'hero-rise',
    animationDuration: `${ENTRANCE_DURATION}s`,
    animationTimingFunction: ENTRANCE_EASE,
    animationDelay: `${entranceDelay(index)}s`,
    animationFillMode: 'both',
    '--rise': `${ENTRANCE_RISE_PX}px`,
  }
}
</script>

<template>
  <section
    class="relative flex min-h-[calc(100svh-4rem)] flex-col overflow-clip md:min-h-[calc(100svh-5rem)]"
    aria-labelledby="welcome-title"
  >
    <canvas
      ref="canvas"
      class="absolute right-0 bottom-0 h-[44%] w-full min-[700px]:top-0 min-[700px]:h-full min-[700px]:w-[62%]"
      aria-hidden="true"
    ></canvas>

    <div class="hero-copy pointer-events-none relative z-10 w-full px-5 pt-8 pb-10 md:px-10 md:pt-16">
      <p class="m-0 w-label text-[13px] tracking-[0.02em] text-[var(--w-mute)] md:text-[15px]" :style="rise(0)">
        경험을 쌓았는데, 방향은 아직인가요?
      </p>
      <h1
        id="welcome-title"
        class="m-0 mt-4 max-w-[11em] font-heading text-[clamp(2rem,4.4vw,4.1rem)] leading-[1.22] text-[var(--w-fg)]"
      >
        <span class="block" :style="rise(1)">흩어져 있던 경험이</span>
        <span class="block" :style="rise(2)">나의 직무 방향이 됩니다</span>
      </h1>
      <p
        class="m-0 mt-5 max-w-[27em] text-[14px] leading-relaxed text-[var(--w-mute)] md:text-[16px]"
        :style="rise(3)"
      >
        공공데이터(NCS)와 생성형 AI로, 사소한 경험 하나도 놓치지 않고 직무 근거로 연결해 내게 맞을 수 있는
        IT 직무를 이유와 함께 보여 드려요.
      </p>
      <div
        class="pointer-events-auto mt-7 flex flex-wrap items-center gap-3 md:mt-9"
        :style="rise(4)"
      >
        <BaseButton
          :to="{ name: 'Signup' }"
          size="lg"
          class="hero-cta"
          @pointerenter="shine"
          @focus="shine"
        >
          내 경험으로 직무 찾기
        </BaseButton>
        <BaseButton variant="secondary" size="lg" @click="scrollToElement('flow')">
          서비스 흐름 보기
        </BaseButton>
      </div>
    </div>
  </section>
</template>

<style>
.welcome-root .hero-cta {
  transition:
    transform 0.3s cubic-bezier(0.16, 1, 0.3, 1),
    background-color 0.3s;
}
.welcome-root .hero-cta:hover,
.welcome-root .hero-cta:focus-visible {
  transform: scale(1.02);
}
@media (prefers-reduced-motion: reduce) {
  .welcome-root .hero-cta {
    transition: none;
  }
  .welcome-root .hero-cta:hover,
  .welcome-root .hero-cta:focus-visible {
    transform: none;
  }
}
</style>

<style>
/* 진입 모션: 아래에서 위로 떠오르며 나타난다(scoped 가 아니어야 인라인 animation-name 이 키프레임을 찾는다). */
@keyframes hero-rise {
  from {
    opacity: 0;
    transform: translateY(var(--rise, 16px));
  }
  to {
    opacity: 1;
    transform: none;
  }
}
</style>
