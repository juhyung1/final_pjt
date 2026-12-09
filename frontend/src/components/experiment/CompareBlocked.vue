<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'

// S-16 비교할 수 없을 때의 안내(Figma 상태 메모). reanalyzing: 회고 후 분석이 아직 없어 "다시 분석하는 중이에요"와 새로고침을 보여 준다(자동 새로고침 없음).
// no-before: 시작 전 분석이 없다.
interface Props {
  kind: 'reanalyzing' | 'no-before'
  loading?: boolean
}

const { kind, loading = false } = defineProps<Props>()
defineEmits<{ (e: 'refresh'): void }>()
</script>

<template>
  <BaseCard>
    <div class="flex flex-col items-start gap-2" role="status">
      <template v-if="kind === 'reanalyzing'">
        <p class="m-0 font-semibold text-ink">다시 분석하는 중이에요.</p>
        <p class="m-0 text-sm text-ink-soft">
          회고를 저장하면 새 기록으로 다시 분석해요. 끝나면 비교가 보여요.
        </p>
        <BaseButton
          variant="secondary"
          :loading="loading"
          loading-text="불러오는 중…"
          @click="$emit('refresh')"
        >
          새로고침
        </BaseButton>
      </template>
      <template v-else>
        <p class="m-0 font-semibold text-ink">비교할 이전 분석이 없어요.</p>
        <p class="m-0 text-sm text-ink-soft">
          이 실험을 시작할 때의 분석 기록이 없어서 전후를 비교할 수 없어요.
        </p>
        <BaseButton variant="secondary" :to="{ name: 'Analysis' }">분석 보기</BaseButton>
      </template>
    </div>
  </BaseCard>
</template>
