<script setup lang="ts">
import { ref } from 'vue'
import FlowPreview from '../closing/FlowPreview.vue'
import { useRevealStage } from '../closing/useRevealStage'

// 후크 문장 바로 아래: 서비스 사용 장면 미리보기(1 경험 기록 → 2 분석 단서 → 3 직무 탐색) 카드 세 장.
// 카드는 화면 위치로 등장하고, 스크롤을 올리면 다시 사라진다(useRevealStage 가 단계를 매 프레임 새로 계산한다).
const root = ref<HTMLElement | null>(null)
const { stage } = useRevealStage(root)
</script>

<template>
  <section
    ref="root"
    class="wc-root relative bg-[var(--w-bg)] py-[20vh] text-[var(--w-fg)]"
    aria-labelledby="preview-title"
  >
    <h2 id="preview-title" class="sr-only">
      기록, 분석 단서, 직무 탐색으로 이어지는 서비스 사용 흐름 예시입니다.
    </h2>
    <FlowPreview :stage="stage" />
  </section>
</template>
