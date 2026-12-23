<script setup lang="ts">
import BaseTextButton from '@/components/common/BaseTextButton.vue'

// 설정 한 줄(12/23): 평소에는 이름·값과 작은 "변경"만 보이고, 누르면 그 줄 아래에 입력칸이 펼쳐진다.
interface Props {
  label: string
  value: string
  /** 바꿀 수 없는 값(아이디·이메일)이면 false */
  isEditable?: boolean
  disabled?: boolean
}

const { isEditable = false, disabled = false } = defineProps<Props>()
const open = defineModel<boolean>('open', { default: false })
</script>

<template>
  <div class="flex flex-col gap-4 py-4 first:pt-0 last:pb-0">
    <div class="flex items-center gap-4">
      <span class="w-20 shrink-0 text-label text-ink-soft">{{ label }}</span>
      <span class="min-w-0 flex-1 text-body-md break-words text-ink">{{ value }}</span>
      <BaseTextButton
        v-if="isEditable && !open"
        :disabled="disabled"
        :aria-label="`${label} 변경`"
        :aria-expanded="open"
        @click="open = true"
        >변경</BaseTextButton
      >
    </div>
    <slot v-if="open" />
  </div>
</template>
