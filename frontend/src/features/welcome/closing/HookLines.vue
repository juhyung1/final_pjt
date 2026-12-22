<script setup lang="ts">
import { ref } from 'vue'
import './closing.css'
import { useRevealStage } from './useRevealStage'

// 랜딩 맨 위의 후크 문장. 일반 스크롤 흐름에 놓이고, 화면의 기준선에 닿으면 줄마다 마스크(overflow hidden) 안에서 올라온다.
//   "경험을 쌓았는데, / 방향은 아직인가요?"  →(스크롤하면 위로 지나감)→  "이제, 내 경험에서 / 가능성을 발견해보세요." + 보조 문구
// data-reveal 번호는 useRevealStage 가 읽는 순서다(1 첫 문장 · 2 다음 문장 · 3 보조 문구).
// 줄바꿈은 span 으로 직접 나눠 모바일에서도 어색하게 꺾이지 않는다. 동작 줄이기에서는 처음부터 다 보인다.
const root = ref<HTMLElement | null>(null)
const { stage } = useRevealStage(root)
</script>

<template>
  <section ref="root" class="wc-root text-center">
    <!-- 문장 사이 세로 여백은 화면 높이의 60vh(위아래 30vh씩): 각 문장은 고정하지 않고 일반 흐름 속에서 읽는다 -->
    <div
      class="flex flex-col items-center py-[30vh]"
      :class="{ 'is-in': stage >= 1 }"
      data-reveal="1"
      data-reveal-at="0.66"
    >
      <h1
        class="m-0 font-heading text-[clamp(1.65rem,7vw,4.5rem)] leading-[1.28] font-normal tracking-[-0.01em]"
      >
        <span class="wc-line"><span>경험을 쌓았는데,</span></span>
        <span class="wc-line"><span style="--wc-d: 0.14s">방향은 아직인가요?</span></span>
      </h1>
      <!-- 서비스 한 줄 소개: 공공데이터와 생성형 AI를 첫 화면에서 말한다 -->
      <p
        class="wc-fade m-0 mt-[4vh] text-[clamp(0.9375rem,2vw,1.25rem)] leading-[1.7] text-[var(--w-mute)]"
        :class="{ 'is-in': stage >= 1 }"
        style="--wc-d: 0.28s"
      >
        공공데이터(NCS)와 생성형 AI로, 내 경험을 직무 근거로 바꿔 드려요.
      </p>
    </div>

    <div class="flex flex-col items-center pt-[30vh] pb-[24vh]">
      <p
        class="m-0 font-heading text-[clamp(1.65rem,7vw,4.5rem)] leading-[1.28] tracking-[-0.01em]"
        :class="{ 'is-in': stage >= 2 }"
        data-reveal="2"
        data-reveal-at="0.66"
      >
        <span class="wc-line"
          ><span>이제, <em class="text-[var(--w-accent)] not-italic">내 경험</em>에서</span></span
        >
        <span class="wc-line"
          ><span style="--wc-d: 0.14s"
            ><em class="text-[var(--w-accent)] not-italic">가능성</em>을 발견해보세요.</span
          ></span
        >
      </p>
      <p
        class="wc-fade m-0 mt-[7vh] text-[clamp(1rem,2.4vw,1.4rem)] leading-[1.7] text-[var(--w-mute)]"
        :class="{ 'is-in': stage >= 3 }"
        data-reveal="3"
        data-reveal-at="0.85"
      >
        <span class="block">작은 경험을 기록하고,</span>
        <span class="block">나에게 맞는 직무의 단서를 찾아보세요.</span>
      </p>
    </div>
  </section>
</template>
