<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { prefersReducedMotion, subscribeFrame } from '../composables/useScrollEngine'
import {
  HOOK_HINT,
  HOOK_LEAD,
  HOOK_LINES,
  HOOK_SUB,
  HOOK_VH,
  hookLine,
  rangeProgress,
  sectionProgress,
} from './progress'

// 첫 페이지: 후크 문장. 한 화면이 고정된 채 스크롤에 따라 문장이 바뀐다.
//   "경험을 쌓았는데, / 방향은 아직인가요?"  →(스크롤)→  "이제, 내 경험에서 / 가능성을 발견해보세요."  → 다음 화면(브랜치 히어로)이 답처럼 이어진다.
// 보이는 모양은 스크롤 진행도 p 만으로 정해지는 순수 함수(closing/progress.ts)라서 스크롤을 올리면 같은 모양으로 되감겨 사라진다.
// 열자마자 첫 문장은 시간 기반으로 한 줄씩 떠오른다(0.15초 간격). 동작 줄이기에서는 고정 없이 두 문장이 차례로 놓인 정적 화면이다.
const reduced = prefersReducedMotion()
const root = ref<HTMLElement | null>(null)
let stop: (() => void) | null = null

const INTRO_START = 0.1
const INTRO_GAP = 0.15
const INTRO_TIME = 0.9

onMounted(() => {
  const el = root.value
  if (!el || reduced) return
  const targets = Array.from(el.querySelectorAll<HTMLElement>('[data-hook]'))
  const t0 = performance.now() / 1000
  let last = -1
  function apply(vh: number) {
    const rect = el!.getBoundingClientRect()
    const p = sectionProgress(rect.top, rect.height, vh, HOOK_LEAD)
    const since = performance.now() / 1000 - t0
    const introDone = since > INTRO_START + INTRO_GAP * 2 + INTRO_TIME
    if (introDone && Math.abs(p - last) < 1e-5) return
    last = p
    for (const t of targets) {
      const key = t.dataset.hook!
      const line =
        key === 'hint' ? HOOK_HINT : key === 'sub' ? HOOK_SUB : HOOK_LINES[Number(key)]!
      const s = hookLine(p, line)
      // 첫 두 줄(0, 1)만 열 때 한 번 떠오른다
      const idx = Number(key)
      const intro =
        idx === 0 || idx === 1
          ? rangeProgress(since, [
              INTRO_START + idx * INTRO_GAP,
              INTRO_START + idx * INTRO_GAP + INTRO_TIME,
            ])
          : 1
      const alpha = s.alpha * intro
      const y = s.y + (1 - intro)
      t.style.opacity = alpha.toFixed(3)
      t.style.transform = t.dataset.mask
        ? `translateY(${(y * 110).toFixed(2)}%)`
        : `translateY(${(y * 24).toFixed(2)}px)`
    }
  }
  apply(window.innerHeight)
  stop = subscribeFrame(({ vh }) => apply(vh))
})
onBeforeUnmount(() => stop?.())
</script>

<template>
  <section
    ref="root"
    class="relative bg-[var(--w-bg)] text-[var(--w-fg)]"
    :style="reduced ? undefined : { height: `${HOOK_VH}vh` }"
    aria-label="경험을 쌓았는데, 방향은 아직인가요? 이제, 내 경험에서 가능성을 발견해보세요."
  >
    <div
      :class="
        reduced
          ? 'flex flex-col items-center gap-[18vh] px-5 py-[22vh] text-center md:px-10'
          : 'sticky top-0 grid h-screen place-items-center overflow-clip px-5 text-center md:px-10'
      "
    >
      <!-- 1막: 질문 + 서비스 한 줄 소개(공공데이터와 생성형 AI를 첫 화면에서 말한다) -->
      <div :class="reduced ? '' : 'col-start-1 row-start-1'">
        <p
          class="hook-line m-0 font-heading text-[clamp(1.65rem,7vw,6.2rem)] leading-[1.26] tracking-[-0.01em]"
        >
          <span class="wc-line"><span data-hook="0" data-mask="1">경험을 쌓았는데,</span></span>
          <span class="wc-line"><span data-hook="1" data-mask="1">방향은 아직인가요?</span></span>
        </p>
        <p
          data-hook="sub"
          class="m-0 mt-[4vh] text-[clamp(0.9375rem,2vw,1.25rem)] leading-[1.7] text-[var(--w-mute)]"
        >
          공공데이터(NCS)와 생성형 AI로, 내 경험을 직무 근거로 바꿔 드려요.
        </p>
      </div>

      <!-- 2막: 제안 + 보조 문구 -->
      <div :class="reduced ? '' : 'col-start-1 row-start-1'">
        <p
          class="hook-line m-0 font-heading text-[clamp(1.65rem,7vw,6.2rem)] leading-[1.26] tracking-[-0.01em]"
        >
          <span class="wc-line"
            ><span data-hook="2" data-mask="1" :style="reduced ? undefined : { opacity: 0 }"
              >이제, <em class="text-[var(--w-accent)] not-italic">내 경험</em>에서</span
            ></span
          >
          <span class="wc-line"
            ><span data-hook="3" data-mask="1" :style="reduced ? undefined : { opacity: 0 }"
              ><em class="text-[var(--w-accent)] not-italic">가능성</em>을 발견해보세요.</span
            ></span
          >
        </p>
        <p
          data-hook="4"
          class="m-0 mt-[5vh] text-[clamp(1rem,2.2vw,1.4rem)] leading-[1.7] text-[var(--w-mute)]"
          :style="reduced ? undefined : { opacity: 0 }"
        >
          <span class="block">작은 경험을 기록하고,</span>
          <span class="block">나에게 맞는 직무의 단서를 찾아보세요.</span>
        </p>
      </div>

      <div
        v-if="!reduced"
        class="absolute inset-x-0 bottom-3 flex justify-center"
        aria-hidden="true"
      >
        <span
          data-hook="hint"
          class="p-2 w-label text-[11px] tracking-[0.3em] text-[var(--w-mute)] uppercase"
          >Scroll</span
        >
      </div>
    </div>
  </section>
</template>

<style scoped>
/* 줄 마스크: 글자가 마스크 아래에서 올라온다. 위아래 여백은 글자 꼬리(ㅈ·ㅂ 받침 등)가 잘리지 않게 한다 */
.wc-line {
  display: block;
  overflow: hidden;
  padding-block: 0.12em;
  margin-block: -0.12em;
}
.wc-line > span {
  display: block;
  will-change: transform, opacity;
}
</style>
