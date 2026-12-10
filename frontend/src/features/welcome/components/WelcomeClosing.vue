<script setup lang="ts">
import { ref } from 'vue'
import { ROLES } from '../welcomeContent'
import FlowPreview from '../closing/FlowPreview.vue'
import HookLines from '../closing/HookLines.vue'
import { useRevealStage } from '../closing/useRevealStage'

// 마지막 구간. 질문(후킹 문구) → 경험 제안 → 서비스 사용 장면 미리보기 → 시작 버튼 순서로 일반 흐름 속에서 이어진다.
// 스크롤을 붙잡지 않고, 요소가 화면 중앙 부근에 오면 한 번씩 등장한다(useRevealStage 가 도달 단계를 보존).
// 보조 링크("예시 먼저 살펴보기")는 비로그인으로 볼 수 있는 예시/데모 라우트가 없어 두지 않았다
// (/jobs 는 공개 화면이지만 사용자 기록 흐름의 예시가 아니라 실제 목록이다).
const root = ref<HTMLElement | null>(null)
const { stage } = useRevealStage(root)
</script>

<template>
  <section
    id="start"
    ref="root"
    class="wc-root relative bg-[var(--w-bg)] text-[var(--w-fg)]"
    aria-labelledby="start-title"
  >
    <h2 id="start-title" class="sr-only">
      내 경험에서 가능성을 발견해보세요. 경험을 기록하고 직무의 단서를 찾는 핏루트를 시작하세요.
    </h2>

    <HookLines :stage="stage" />
    <FlowPreview :stage="stage" />

    <!-- 버튼은 미리보기 바로 아래. 움직이거나 깜박이지 않고 hover 때만 살짝 변한다 -->
    <div class="flex justify-center px-5 pt-14 pb-[18vh] md:pt-20">
      <RouterLink
        :to="{ name: 'Signup' }"
        class="inline-flex min-h-14 items-center justify-center rounded-[999px] bg-[var(--w-accent)] px-10 py-4 font-component text-[1.0625rem] font-bold text-white no-underline transition-[transform,background-color] duration-200 hover:-translate-y-0.5 hover:bg-[#3451d1] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--w-accent)]"
        >내 경험으로 시작하기</RouterLink
      >
    </div>

    <footer
      class="flex justify-between border-t border-[rgb(11_20_38/0.2)] px-5 py-4 w-label text-[10px] tracking-[0.18em] text-[var(--w-mute)] uppercase md:px-10"
    >
      <span>© 2026 Fitroute</span>
      <span class="max-md:hidden">{{ ROLES.join(' · ') }}</span>
    </footer>
  </section>
</template>
