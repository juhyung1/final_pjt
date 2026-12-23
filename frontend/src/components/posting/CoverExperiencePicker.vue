<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChipSelect from '@/components/common/BaseChipSelect.vue'
import type { useCoverWorkspace } from '@/features/posting/composables/useCoverWorkspace'

// 초안과 첨삭에 쓸 경험: 글 아래에 칩으로 가로로 늘어놓고 눌러서 켜고 끈다.
interface Props {
  work: ReturnType<typeof useCoverWorkspace>
}

const { work } = defineProps<Props>()
const { choices, excluded } = work
const options = computed(() => choices.value.map((c) => ({ value: c.id, label: c.name })))
const used = computed({
  get: () => choices.value.map((c) => c.id).filter((id) => !excluded.value.includes(id)),
  set: (ids) => {
    const before = used.value
    choices.value
      .filter((c) => before.includes(c.id) !== ids.includes(c.id))
      .forEach((c) => work.toggleExperience(c.id))
  },
})
</script>

<template>
  <BaseCard v-if="choices.length" padding="md">
    <h2 class="text-title-sm font-semibold text-ink">
      사용할 경험
      <span class="text-xs font-normal text-ink-muted"
        >{{ choices.length }}개 중 {{ used.length }}개 · 누르면 빼거나 넣어요</span
      >
    </h2>
    <BaseChipSelect v-model="used" :options="options" label="사용할 경험" />
  </BaseCard>
</template>
