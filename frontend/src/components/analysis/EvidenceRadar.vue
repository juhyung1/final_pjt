<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getJobRole } from '@/api/jobRoles'
import BaseRadar from '@/components/common/BaseRadar.vue'
import { competencyLevels } from '@/features/analysis/evidenceLevels'
import type { EvidenceItem } from '@/types/analysis'
import type { JobRoleCompetency } from '@/types/jobRole'

// S-11 레이더(12/23): 축은 직무의 핵심 역량, 값은 근거 경험에 표시한 수준(없음·도움받아 함·혼자 함).
// 핵심 역량을 못 읽거나 세 개보다 적거나 표시한 수준이 하나도 없으면 그리지 않는다. 근거 목록은 그대로 보인다.
interface Props {
  jobRoleId: number
  items: EvidenceItem[]
}

const { jobRoleId, items } = defineProps<Props>()
const LEVELS = ['없음', '도움받아 함', '혼자 함']

const core = ref<JobRoleCompetency[]>([])
const active = ref(0)
let seq = 0
watch(
  () => jobRoleId,
  async (id) => {
    const mySeq = ++seq
    core.value = []
    active.value = 0
    try {
      const role = await getJobRole(id)
      if (mySeq === seq) core.value = role.coreCompetencies
    } catch {
      // 레이더는 덧붙인 그림이라 실패해도 알리지 않는다
    }
  },
  { immediate: true },
)

const rows = computed(() => competencyLevels(core.value, items))
const picked = computed(() => rows.value[active.value])
</script>

<template>
  <div
    v-if="rows.length >= 3 && rows.some((row) => row.level > 0)"
    class="flex flex-col items-center gap-2"
  >
    <BaseRadar
      v-model:active="active"
      label="핵심 역량별 참여 수준"
      :rings="2"
      :axes="rows.map((row) => row.name)"
      :series="[{ label: '내 기록', values: rows.map((row) => row.level / 2) }]"
    />
    <p v-if="picked" class="text-center text-sm text-ink" aria-live="polite">
      {{ picked.name }} · {{ LEVELS[picked.level] }}
    </p>
    <p class="text-center text-xs text-ink-muted">
      역량은 NCS(국가직무능력표준) 능력단위 · 값은 분석 기간의 내 경험 기록 기준
    </p>
  </div>
</template>
