<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import ExperimentStatusTabs from '@/components/experiment/ExperimentStatusTabs.vue'
import type { Gap, GapItem } from '@/types/posting'
import GapRow from './GapRow.vue'

// S-22 역량 목록(12/23): 상자 하나에 밑줄 탭 "전체 / 공백 / 근거 있음". 공고 수가 많은 순으로 처음 8개만 보이고 "더 보기"로 모두 편다.
interface Props {
  gap: Gap
  jobRoleId: string
}

const { gap, jobRoleId } = defineProps<Props>()
defineEmits<{ (e: 'fill', item: GapItem): void }>()

const FIRST = 8
const TABS = [
  { value: '', label: '전체' },
  { value: 'gap', label: '공백' },
  { value: 'evidenced', label: '근거 있음' },
]
const EMPTY_TEXT: Record<string, string> = {
  '': '아직 요구 역량이 없어요.',
  gap: '기록이 없는 요구 역량이 없어요. 모두 근거가 있어요.',
  evidenced: '아직 근거가 확인된 역량이 없어요.',
}

const tab = ref('')
const isExpanded = ref(false)
const rows = computed(() =>
  [
    ...gap.gaps.map((item) => ({ item, kind: 'gap' as const })),
    ...gap.evidenced.map((item) => ({ item, kind: 'evidenced' as const })),
  ].sort(
    (a, b) =>
      b.item.postingCount - a.item.postingCount || a.item.competencyId - b.item.competencyId,
  ),
)
const counts = computed(() => ({
  '': rows.value.length,
  gap: gap.gaps.length,
  evidenced: gap.evidenced.length,
}))
const filtered = computed(() => rows.value.filter((row) => !tab.value || row.kind === tab.value))
const shown = computed(() => (isExpanded.value ? filtered.value : filtered.value.slice(0, FIRST)))
watch(tab, () => (isExpanded.value = false))
</script>

<template>
  <section
    class="flex flex-col rounded-lg border border-line-card bg-surface px-6 pt-3 pb-5"
    aria-label="요구 역량"
  >
    <ExperimentStatusTabs v-model="tab" :options="TABS" :counts="counts" label="역량 나눠 보기" />
    <ul v-if="shown.length" class="divide-y divide-line-soft">
      <GapRow
        v-for="row in shown"
        :key="row.item.competencyId"
        :item="row.item"
        :kind="row.kind"
        :job-role-id="jobRoleId"
        @fill="$emit('fill', $event)"
      />
    </ul>
    <p v-else class="py-6 text-sm text-ink-muted">{{ EMPTY_TEXT[tab] }}</p>
    <BaseButton
      v-if="filtered.length > shown.length"
      class="mt-3 self-center"
      variant="secondary"
      size="sm"
      @click="isExpanded = true"
    >
      더 보기 {{ filtered.length - shown.length }}
    </BaseButton>
    <p class="mt-3 text-xs text-ink-muted">공고 수가 많은 순이에요.</p>
  </section>
</template>
