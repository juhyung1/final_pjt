<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ratioText } from '@/api/postings'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseRadar from '@/components/common/BaseRadar.vue'
import BaseValueBar from '@/components/common/BaseValueBar.vue'
import type { RequirementStats } from '@/types/posting'
import { differenceRows, radarRows } from '../requirementCompare'

// 직무 비교 그래프(목업 job-compare.html, 12/23): 왼쪽 겹친 레이더와 고른 축의 수치, 오른쪽 "차이 한눈에" 막대.
// 값은 우리 사이트 공고 중 그 역량을 요구하는 비율이다. 점수가 아니라서 기준을 아래에 적는다.
// 직무를 바꾸면 레이더와 막대가 이전 값에서 새 값으로 이어진다. 막대는 역량이 달라져도 같은 줄끼리 이어지게 줄 번호를 key 로 쓴다.
interface Props {
  a: RequirementStats
  b: RequirementStats
}

const { a, b } = defineProps<Props>()
const rows = computed(() => radarRows(a, b))
const differences = computed(() => differenceRows(a, b))
const active = ref(0)
watch(rows, () => (active.value = 0))
const picked = computed(() => rows.value[active.value])
const roles = computed(() => [
  { key: 'a' as const, name: a.jobRoleName, bar: 'bg-primary-600' },
  { key: 'b' as const, name: b.jobRoleName, bar: 'bg-ink' },
])
</script>

<template>
  <BaseEmpty
    v-if="!rows.length"
    message="두 직무 모두 아직 요구 역량을 확인한 공고가 없어 그래프를 그릴 수 없어요."
  />
  <div v-else class="flex flex-col gap-4">
    <ul class="flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink" aria-label="그래프 색">
      <li v-for="role in roles" :key="role.key" class="flex items-center gap-2">
        <span :class="['size-2.5 rounded-full', role.bar]" aria-hidden="true" />{{ role.name }}
      </li>
    </ul>
    <div class="grid gap-8 lg:grid-cols-2">
      <div class="flex min-w-0 flex-col items-center gap-3">
        <BaseRadar
          v-if="rows.length >= 3"
          v-model:active="active"
          label="요구 역량 비율 비교"
          :axes="rows.map((row) => row.name)"
          :series="[
            { label: a.jobRoleName, values: rows.map((row) => row.a / 100) },
            { label: b.jobRoleName, values: rows.map((row) => row.b / 100) },
          ]"
        />
        <!-- 역량이 두 개 이하면 레이더를 못 그려 축을 고를 수 없으므로 수치를 모두 적는다 -->
        <ul
          v-if="rows.length < 3"
          class="flex w-full flex-col gap-3 text-sm wrap-anywhere text-ink"
        >
          <li v-for="row in rows" :key="row.competencyId">
            <strong class="font-semibold">{{ row.name }}</strong
            ><br />
            {{ a.jobRoleName }} {{ ratioText(row.a) }}(공고 {{ row.aCount }}건) ·
            {{ b.jobRoleName }} {{ ratioText(row.b) }}(공고 {{ row.bCount }}건)
          </li>
        </ul>
        <p v-else-if="picked" class="text-center text-sm wrap-anywhere text-ink" aria-live="polite">
          <strong class="font-semibold">{{ picked.name }}</strong
          ><br />
          {{ a.jobRoleName }} {{ ratioText(picked.a) }}(공고 {{ picked.aCount }}건) ·
          {{ b.jobRoleName }} {{ ratioText(picked.b) }}(공고 {{ picked.bCount }}건)
        </p>
      </div>
      <section class="flex min-w-0 flex-col gap-3" aria-labelledby="compare-difference">
        <h3 id="compare-difference" class="text-body-md font-semibold text-ink">차이 한눈에</h3>
        <ul v-if="differences.length" class="flex flex-col gap-4">
          <li v-for="(row, i) in differences" :key="i" class="flex flex-col gap-1.5">
            <p class="text-sm wrap-anywhere text-ink">{{ row.name }}</p>
            <div v-for="role in roles" :key="role.key" class="flex items-center gap-2">
              <span class="sr-only">{{ role.name }}</span>
              <span class="h-2 min-w-0 flex-1 rounded-full bg-neutral-100" aria-hidden="true">
                <BaseValueBar :class="role.bar" :percent="row[role.key]" />
              </span>
              <span class="w-12 shrink-0 text-right text-xs text-ink-soft">{{
                ratioText(row[role.key])
              }}</span>
            </div>
          </li>
        </ul>
        <p v-else class="text-sm text-ink-muted">두 직무가 요구하는 역량 비율이 같아요.</p>
      </section>
    </div>
    <p class="text-xs text-ink-muted">
      역량은 NCS(국가직무능력표준) 능력단위 · 비율은 fitroute 등록 공고 기준(마감 포함) ·
      {{ a.jobRoleName }} {{ a.postingCount }}건, {{ b.jobRoleName }} {{ b.postingCount }}건 중 그
      역량을 요구한 비율
    </p>
  </div>
</template>
