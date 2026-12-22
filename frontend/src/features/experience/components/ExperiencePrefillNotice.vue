<script setup lang="ts">
// 실험에서 온 새 기록이 무엇으로 채워졌는지(또는 왜 빈 양식인지) 알린다.
interface Props {
  notice: 'filled' | 'failed' | 'missing'
}

defineProps<Props>()

const MESSAGES = {
  filled:
    '실험 내용으로 제목·한 일·날짜를 채웠어요. 내용을 확인하고 고친 뒤 역량 태그를 골라 저장해 주세요.',
  failed: '실험 내용을 불러오지 못해서 빈 양식으로 열었어요. 직접 적어 주세요.',
  missing: '이 실험을 찾을 수 없어서 빈 양식으로 열었어요. 직접 적어 주세요.',
} as const
</script>

<template>
  <p class="m-0 rounded-row bg-chip-neutral px-4 py-3 text-sm text-ink-soft" role="status">
    {{ MESSAGES[notice] }}
  </p>
</template>
