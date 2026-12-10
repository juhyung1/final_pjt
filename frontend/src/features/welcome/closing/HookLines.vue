<script setup lang="ts">
import './closing.css'

// 후킹 문구 3개. 각 문장은 줄마다 마스크(overflow hidden) 안에서 올라온다.
// 줄바꿈은 span 으로 직접 나눠 모바일에서도 어색하게 꺾이지 않는다(글자 크기는 clamp 로 폭에 맞춘다).
// data-reveal 번호는 useRevealStage 가 읽는 순서다(1 첫 문장 · 2 다음 문장 · 3 보조 문구).
defineProps<{ stage: number }>()
</script>

<template>
  <div class="px-5 text-center md:px-10">
    <!-- 문장 사이 세로 여백은 화면 높이의 60vh(위아래 30vh씩): 각 문장은 고정하지 않고 일반 흐름 속에서 읽는다 -->
    <div class="flex flex-col items-center py-[30vh]">
      <p
        class="m-0 font-heading text-[clamp(1.65rem,7vw,4.5rem)] leading-[1.28] tracking-[-0.01em]"
        :class="{ 'is-in': stage >= 1 }"
        data-reveal="1"
        data-reveal-at="0.66"
      >
        <span class="wc-line"><span>경험을 쌓았는데,</span></span>
        <span class="wc-line"><span style="--wc-d: 0.14s">방향은 아직인가요?</span></span>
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
  </div>
</template>
