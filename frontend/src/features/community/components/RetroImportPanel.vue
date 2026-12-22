<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCheckbox from '@/components/common/BaseCheckbox.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import type { RetroPart, RetroPartKey } from '@/types/community'

// S-25 오른쪽 "회고에서 불러오기" 카드(후기일 때). 실험을 고르면 그 회고의 칸이 체크박스로 나오고,
// 고른 칸만 "본문에 넣기"로 본문 끝에 붙인다. 상태는 useRetroImport 가 맡는다.
interface Props {
  experimentId: string
  experimentOptions: { value: string; label: string }[]
  isLoading: boolean
  error: string
  choices: RetroPart[]
  canApply: boolean
}

defineProps<Props>()
const picks = defineModel<RetroPartKey[]>('picks', { default: () => [] })
defineEmits<{ (e: 'experiment-change', value: string | number): void; (e: 'apply'): void }>()
</script>

<template>
  <aside
    class="flex flex-col gap-3 rounded-lg border border-line-card bg-surface-soft p-6"
    aria-labelledby="retro-title"
  >
    <div class="flex items-center gap-2">
      <h2 id="retro-title" class="font-heading text-title-sm text-ink">회고에서 불러오기</h2>
      <BaseChip tone="strong" shape="pill">후기일 때</BaseChip>
    </div>
    <p class="text-xs text-ink-soft">
      완료한 실험을 고르면 공개할 부분을 미리 보고 골라요. 개인 메모·링크는 자동으로 복사하지
      않아요.
    </p>

    <BaseSelect
      :model-value="experimentId"
      aria-label="연결할 실험"
      @update:model-value="$emit('experiment-change', $event)"
    >
      <option value="">실험을 골라 주세요 (선택)</option>
      <option v-for="o in experimentOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
    </BaseSelect>

    <BaseSkeletonList v-if="isLoading" item-class="h-6" />
    <fieldset v-else-if="choices.length" class="m-0 flex flex-col gap-2 border-0 p-0">
      <legend class="sr-only">옮길 칸</legend>
      <BaseCheckbox
        v-for="p in choices"
        :key="p.key"
        v-model="picks"
        :value="p.key"
        :label="p.label"
      />
    </fieldset>
    <p v-else-if="!experimentId" class="text-xs text-text-muted">
      회고까지 마친 내 실험만 고를 수 있어요.
    </p>
    <p v-if="error" class="text-label text-danger-600" role="alert">{{ error }}</p>

    <BaseButton variant="secondary" :disabled="!canApply || isLoading" @click="$emit('apply')">
      본문에 넣기
    </BaseButton>
  </aside>
</template>
