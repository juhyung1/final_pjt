<script setup lang="ts">
import { ref } from 'vue'
import { useInView } from '../composables/useInView'
import { scrollToElement } from '../composables/useScrollEngine'

// 첫 장면: 큰 글씨 두 문장. 열면 "경험을 쌓았는데, 방향은 아직인가요?"가 떠오르고, 읽을 시간을 준 뒤
// 저절로 "이제, 내 경험에서 가능성을 발견해보세요."로 바뀐다. 이어지는 화면(WelcomeHero)이 그 답이다.
// 12/10~12/12 의 첫 화면을 되돌린 것이다. 그때는 스크롤을 내려야 문장이 바뀌었지만 지금은 시간으로 재생하고 한 화면만 쓴다.
// 화면에 보일 때 시작한다: 로고를 눌러 다시 만들었을 때 맨 위에 닿기 전에 지나가 버리지 않게 한다.
// 동작 줄이기에서는 두 문장이 위아래로 놓인 정지 화면이다(아래 CSS 의 no-preference 밖이 그 모양이다).
const root = ref<HTMLElement | null>(null)
const { inView } = useInView(root, '0px 0px -30% 0px')
</script>

<template>
  <section
    ref="root"
    class="welcome-hook relative grid min-h-[calc(100svh-4rem)] place-items-center overflow-clip text-center md:min-h-[calc(100svh-5rem)]"
    :class="{ 'is-playing': inView }"
    aria-label="경험을 쌓았는데, 방향은 아직인가요?"
  >
    <div class="hook-act hook-ask">
      <p class="hook-line m-0 font-heading text-[var(--w-fg)]">
        <span class="hook-mask"><span class="hook-text">경험을 쌓았는데,</span></span>
        <span class="hook-mask"><span class="hook-text">방향은 아직인가요?</span></span>
      </p>
      <p class="hook-sub hook-text m-0 text-[var(--w-mute)]">
        공공데이터(NCS)와 생성형 AI로, 내 경험을 직무 근거로 바꿔 드려요.
      </p>
    </div>

    <div class="hook-act hook-answer">
      <p class="hook-line m-0 font-heading text-[var(--w-fg)]">
        <span class="hook-mask"
          ><span class="hook-text">이제, <em>내 경험</em>에서</span></span
        >
        <span class="hook-mask"
          ><span class="hook-text"><em>가능성</em>을 발견해보세요.</span></span
        >
      </p>
      <p class="hook-sub hook-text m-0 text-[var(--w-mute)]">
        <span class="block">작은 경험을 기록하고,</span>
        <span class="block">나에게 맞는 직무의 단서를 찾아보세요.</span>
      </p>
    </div>

    <button
      type="button"
      class="hook-cue absolute bottom-3 left-1/2 -translate-x-1/2 cursor-pointer p-3 w-label text-xs tracking-[0.3em] text-[var(--w-mute)] uppercase"
      @click="scrollToElement('intro')"
    >
      Scroll<span class="sr-only"> 다음 화면으로 내려가기</span>
    </button>
  </section>
</template>

<style scoped>
.hook-act {
  padding-block: 4rem;
}
.hook-line {
  font-size: clamp(1.65rem, 7vw, 6.2rem);
  line-height: 1.26;
  letter-spacing: -0.01em;
}
.hook-line em {
  color: var(--w-accent);
  font-style: normal;
}
.hook-sub {
  margin-top: 4vh;
  font-size: clamp(0.9375rem, 2vw, 1.25rem);
  line-height: 1.7;
}
/* 줄 마스크: 글자가 마스크 아래에서 올라온다. 위아래 여백은 글자 꼬리(ㅈ·ㅂ 받침 등)가 잘리지 않게 한다. */
.hook-mask {
  display: block;
  overflow: hidden;
  padding-block: 0.12em;
  margin-block: -0.12em;
}
.hook-text {
  display: block;
}

/* 재생 순서(초): 질문 0.1 → 부제 0.5 → (읽는 시간) → 질문 나감 3.2 → 제안 3.6 → 보조 문구 4.0. 5초 안에 멈춘다. */
@media (prefers-reduced-motion: no-preference) {
  .hook-act {
    grid-area: 1 / 1;
  }
  .hook-text {
    --in: 0.1s;
    opacity: 0;
  }
  .hook-mask + .hook-mask .hook-text {
    --in: 0.25s;
  }
  .hook-ask .hook-sub {
    --in: 0.5s;
  }
  .hook-answer .hook-text {
    --in: 3.6s;
  }
  .hook-answer .hook-mask + .hook-mask .hook-text {
    --in: 3.75s;
  }
  .hook-answer .hook-sub {
    --in: 4s;
  }
  .is-playing .hook-text {
    animation: hook-in 0.9s cubic-bezier(0.16, 1, 0.3, 1) var(--in) both;
  }
  .is-playing .hook-ask .hook-text {
    animation:
      hook-in 0.9s cubic-bezier(0.16, 1, 0.3, 1) var(--in) both,
      hook-out 0.45s cubic-bezier(0.7, 0, 0.84, 0) 3.2s forwards;
  }
  .is-playing .hook-sub {
    --shift: 24px;
  }
}
@keyframes hook-in {
  from {
    opacity: 0;
    transform: translateY(var(--shift, 110%));
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes hook-out {
  to {
    opacity: 0;
    transform: translateY(calc(-1 * var(--shift, 110%)));
  }
}
</style>
