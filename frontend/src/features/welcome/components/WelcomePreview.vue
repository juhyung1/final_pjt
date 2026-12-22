<script setup lang="ts">
import { ref } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import FlowPreview from '../closing/FlowPreview.vue'
import { useRevealStage } from '../closing/useRevealStage'

// 후크 문장 바로 아래: 서비스 사용 장면 미리보기(1 경험 기록 → 2 분석 단서 → 3 직무 탐색) 카드 세 장과 시작 버튼.
// 카드는 화면에 들어올 때 차례로 등장한다(useRevealStage: IntersectionObserver 기반, 스크롤 리스너 없음).
const root = ref<HTMLElement | null>(null)
const { stage } = useRevealStage(root)
</script>

<template>
  <section
    ref="root"
    class="wc-root relative bg-[var(--w-bg)] py-14 text-[var(--w-fg)] md:py-20"
    aria-labelledby="preview-title"
  >
    <h2 id="preview-title" class="sr-only">
      기록, 분석 단서, 직무 탐색으로 이어지는 서비스 사용 흐름 예시입니다.
    </h2>
    <FlowPreview :stage="stage" />
    <div class="flex justify-center pt-14 md:pt-20">
      <BaseButton :to="{ name: 'Signup' }" size="lg">내 경험으로 시작하기</BaseButton>
    </div>
  </section>
</template>
