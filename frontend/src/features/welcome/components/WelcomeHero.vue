<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { prefersReducedMotion, scrollToElement } from '../composables/useScrollEngine'
import { useBranch } from '../composables/useBranch'
import {
  ENTRANCE_DURATION,
  ENTRANCE_EASE,
  ENTRANCE_RISE_PX,
  HERO_VH,
  entranceDelay,
} from '../hero/branch'

// 두 번째 화면(첫 화면 후크 문장 "…가능성을 발견해보세요."의 답, 로고의 f 줄기 + 가지 + 노드에서 착안). 화면에 올라오면 카피가 한 줄씩 떠오르고(0.15초 간격), 허공에 떠다니던 점과 경험 태그가
// 0.5초 뒤 자석에 이끌리듯 모여 가지 모양의 선과 노드로 재조립된다. 완성되면 메인 노드에 파동이 퍼지고, 마우스를 따라 노드가 기울며,
// CTA 에 올리면 선 전체를 빛이 한 번 스친다. 글자는 모두 HTML 이고 그림은 캔버스(2D)다.
// 스크롤: 섹션은 HERO_VH(340vh) 높이이고 안쪽 한 화면이 sticky 로 붙어 있는 동안 커밋 점이 가지를 따라 흐르고, 가지가 차례로 합쳐져
// master 가 되며, 끝 노드에서 직무가 선택된다. 구간이 끝나면 다음 섹션으로 자연스럽게 이어진다.
// 동작 줄이기 설정이면 모든 모션·sticky 없이 master 로 합쳐지고 직무가 선택된 최종 장면을 보여 준다.
const reduced = prefersReducedMotion()
const canvas = ref<HTMLCanvasElement | null>(null)
const section = ref<HTMLElement | null>(null)
const { shine } = useBranch({ canvas, section })

const entered = ref(false)
let io: IntersectionObserver | null = null
onMounted(() => {
  if (!section.value || reduced) return
  // 아래쪽 30% 를 지나 올라오면 등장. 완전히 화면 아래로 내려가면(top > 0 이고 안 보임) 되돌린다. 위로 지나간 경우는 그대로 둔다.
  io = new IntersectionObserver(
    ([entry]) => {
      if (entry!.isIntersecting) entered.value = true
      else if (entry!.boundingClientRect.top > 0) entered.value = false
    },
    { rootMargin: '0px 0px -30% 0px' },
  )
  io.observe(section.value)
})
onBeforeUnmount(() => io?.disconnect())

/** i 번째 요소의 떠오르는 진입 모션(동작 줄이기면 없음). 0 = 첫 줄, 1 = 둘째 줄, 2 = 서브 카피, 3 = CTA */
function rise(index: number) {
  if (reduced) return undefined
  // 첫 페이지는 후크 문장이라 히어로는 스크롤로 들어온다: 화면에 올라올 때 떠오르고, 아래로 완전히 내려가면 다시 숨겨 올 때마다 재생한다.
  if (!entered.value) return { opacity: 0 }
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
    ref="section"
    class="relative"
    :class="{ 'hero-section--pinned': !reduced }"
    :style="reduced ? undefined : { '--hero-height': `${HERO_VH}vh` }"
    aria-labelledby="welcome-title"
  >
    <div
      :class="
        reduced
          ? 'relative flex min-h-[max(100svh,720px)] flex-col overflow-hidden'
          : 'hero-panel--pinned sticky top-0 flex h-screen flex-col overflow-clip'
      "
    >
      <canvas
        ref="canvas"
        class="absolute right-0 bottom-0 h-[52%] w-full min-[700px]:top-0 min-[700px]:h-full min-[700px]:w-[62%]"
        aria-hidden="true"
      ></canvas>

      <div class="hero-copy pointer-events-none relative z-10 w-full px-5 pt-24 md:px-10 md:pt-32">
        <p class="m-0 w-label text-[12px] tracking-[0.28em] text-[var(--w-mute)] uppercase">
          Job Experiment Lab
        </p>
        <h1
          id="welcome-title"
          class="m-0 mt-5 max-w-[11em] font-heading text-[clamp(2rem,4.4vw,4.1rem)] leading-[1.22] text-[var(--w-fg)]"
        >
          <span class="block" :style="rise(0)">흩어져 있던 경험이</span>
          <span class="block" :style="rise(1)">나의 직무 방향이 됩니다</span>
        </h1>
        <p
          class="m-0 mt-5 max-w-[27em] text-[14px] leading-relaxed text-[var(--w-mute)] md:text-[16px]"
          :style="rise(2)"
        >
          사소한 경험 하나도 놓치지 않도록, 경험을 직무 근거로 연결해 내게 맞을 수 있는 IT 직무를
          이유와 함께 보여 드려요.
        </p>
        <div class="mt-7 md:mt-9" :style="rise(3)">
          <RouterLink
            :to="{ name: 'Signup' }"
            class="hero-cta pointer-events-auto inline-flex items-center rounded-full bg-[var(--w-fg)] px-7 py-3.5 text-[15px] font-extrabold text-white no-underline"
            @pointerenter="shine"
            @focus="shine"
          >
            내 경험으로 직무 찾기
          </RouterLink>
        </div>
      </div>

      <button
        type="button"
        class="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 cursor-pointer border-0 bg-transparent p-2 w-label text-[11px] tracking-[0.3em] text-[var(--w-mute)] uppercase"
        @click="scrollToElement('manifesto')"
      >
        Scroll
      </button>
    </div>
  </section>
</template>

<style scoped>
.hero-section--pinned {
  height: var(--hero-height);
}

@media (max-height: 600px) {
  .hero-section--pinned {
    height: auto;
  }

  .hero-panel--pinned {
    position: relative;
    height: auto;
    min-height: 100svh;
  }

  .hero-panel--pinned .hero-copy {
    padding-block: 2rem 4rem;
  }
}

.hero-cta {
  transition:
    transform 0.3s cubic-bezier(0.16, 1, 0.3, 1),
    background-color 0.3s;
}
.hero-cta:hover,
.hero-cta:focus-visible {
  transform: scale(1.02);
  background-color: var(--w-accent);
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
