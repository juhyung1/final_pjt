<script setup lang="ts">
import { evidenceSourceLabel } from '@/api/jobCompare'
import BaseModal from '@/components/common/BaseModal.vue'
import type { CompareChip } from '@/types/jobCompare'

// 근거 칩의 원문 창. 제목은 근거 이름, 작은 글자는 종류와 출처(직무 표준·기준선 항목·공고 문장)다.
interface Props {
  chip: CompareChip | null
}

defineProps<Props>()
const open = defineModel<boolean>({ default: false })
</script>

<template>
  <BaseModal
    v-model="open"
    size="form"
    :title="chip?.title ?? '근거'"
    :subtitle="chip ? evidenceSourceLabel(chip.type) : ''"
  >
    <p class="text-body-md leading-relaxed break-words whitespace-pre-wrap text-ink">
      {{ chip?.text }}
    </p>
    <p class="text-xs text-ink-muted">
      서버가 모은 원문이에요. AI는 이 원문 안에서만 문장을 썼어요.
    </p>
  </BaseModal>
</template>
