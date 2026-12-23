<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { APPLICATION_STATUS_FILTERS, applicationStatusLabel } from '@/api/applications'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import ExperimentStatusTabs from '@/components/experiment/ExperimentStatusTabs.vue'
import InterviewScheduleModal from '@/components/posting/InterviewScheduleModal.vue'
import { useQueryState } from '@/composables/useQueryState'
import { useToast } from '@/features/notification/composables/useToast'
import type { PostingChoice, Schedule } from '@/types/schedule'
import { parseOneOf } from '@/utils/queryState'
import { applicationRows, statusCounts, type ApplicationRow } from '../applicationBoard'
import { useAllApplications } from '../composables/useAllApplications'
import ApplicationBoardRow from './ApplicationBoardRow.vue'
import ApplicationMemoModal from './ApplicationMemoModal.vue'

// S-34 지원 관리의 목록(12/23 사용자 결정): 지원 현황과 내 일정을 공고마다 한 줄로 합친다. 상태는 줄에서 바로 바꾼다.
// 위의 "전체 4 · 지원 예정 2"를 누르면 그 상태만 보인다. 일정은 부모(ScheduleView)가 불러오고 고친다.
interface Props {
  upcoming: Schedule[]
  schedulesLoading: boolean
  /** 일정을 못 불러왔는지. 줄이 없어도 "남긴 공고가 없어요"라고 하지 않는다(부모가 오류를 보인다). */
  schedulesFailed: boolean
  isNewSchedule: (id: number) => boolean
}

const { upcoming, schedulesLoading, schedulesFailed } = defineProps<Props>()
const emit = defineEmits<{
  (e: 'add-schedule', posting: PostingChoice): void
  (e: 'edit-schedule', item: Schedule): void
  (e: 'remove-schedule', item: Schedule): void
  (e: 'schedules-changed'): void
}>()

const { items, loading, loaded, error, savingKeys, load, save } = useAllApplications()
const { showToast } = useToast()
onMounted(load)

const statusValues = APPLICATION_STATUS_FILTERS.map((item) => item.value)
const status = useQueryState('status', {
  fallback: '',
  parse: (raw) => parseOneOf(raw, statusValues, ''),
  serialize: String,
})
const board = computed(() => applicationRows(items.value, upcoming))
const rows = computed(() =>
  status.value
    ? board.value.rows.filter((row) => row.application?.status === status.value)
    : board.value.rows,
)
// "전체"는 일정만 있는 공고도 함께 보이므로 줄 수로 센다
const counts = computed<Record<string, number | null>>(() =>
  loaded.value
    ? {
        ...Object.fromEntries(statusValues.map((value) => [value, 0])),
        ...statusCounts(items.value),
        '': board.value.rows.length,
      }
    : {},
)
const isFirstLoad = computed(
  () => !error.value && !board.value.rows.length && (loading.value || schedulesLoading),
)

const active = ref<ApplicationRow | null>(null)
const memoOpen = ref(false)
const interviewOpen = ref(false)

async function changeStatus(row: ApplicationRow, next: string) {
  const message = await save(row, { status: next })
  if (message) {
    showToast({ title: '상태를 바꾸지 못했어요', description: message, placement: 'content' })
  } else if (next === 'INTERVIEW' && !row.schedules.some((item) => item.type === 'INTERVIEW')) {
    active.value = row
    interviewOpen.value = true
  }
}

function openMemo(row: ApplicationRow) {
  active.value = row
  memoOpen.value = true
}

function addSchedule(row: ApplicationRow) {
  if (row.postingId) {
    emit('add-schedule', { postingId: row.postingId, title: row.title, company: row.company })
    return
  }
  // 실시간 공고에 이을 수 있는 일정은 면접뿐이다(서버 규칙)
  active.value = row
  interviewOpen.value = true
}

const saveMemo = (memo: string) =>
  active.value ? save(active.value, { memo }) : Promise.resolve('')
</script>

<template>
  <section class="flex min-w-0 flex-col gap-4" aria-label="지원 현황">
    <ExperimentStatusTabs
      label="지원 상태로 거르기"
      :options="APPLICATION_STATUS_FILTERS"
      :counts="counts"
      :model-value="status"
      @update:model-value="status = $event"
    />

    <p v-if="error" class="flex flex-wrap items-center gap-3 text-sm text-danger-ink" role="alert">
      {{ error }}
      <BaseButton variant="secondary" size="sm" @click="load">다시 시도</BaseButton>
    </p>

    <BaseSkeletonList v-if="isFirstLoad" :count="4" item-class="h-20" gap-class="gap-2" />

    <BaseEmpty
      v-else-if="!rows.length && !error && (status || !schedulesFailed)"
      :message="
        status
          ? `'${applicationStatusLabel(status)}' 상태인 공고가 없어요.`
          : '아직 지원 상태나 일정을 남긴 공고가 없어요.'
      "
    >
      <BaseButton v-if="status" variant="secondary" @click="status = ''">전체 보기</BaseButton>
      <BaseButton v-else to="/postings">공고 둘러보기</BaseButton>
    </BaseEmpty>

    <ul
      v-if="rows.length"
      aria-label="지원 관리 목록"
      class="flex flex-col divide-y divide-line-soft rounded-lg border border-line-card bg-surface"
    >
      <li v-for="row in rows" :key="row.key">
        <ApplicationBoardRow
          :row="row"
          :locked="!loaded || savingKeys.has(row.key)"
          :is-new-schedule="isNewSchedule"
          @status="changeStatus(row, $event)"
          @memo="openMemo(row)"
          @add-schedule="addSchedule(row)"
          @edit-schedule="$emit('edit-schedule', $event)"
          @remove-schedule="$emit('remove-schedule', $event)"
        />
      </li>
    </ul>

    <slot v-if="!isFirstLoad" name="others" :items="status ? [] : board.others" />

    <ApplicationMemoModal
      v-model="memoOpen"
      :title="active?.title ?? ''"
      :memo="active?.application?.memo ?? ''"
      :is-new="!active?.application"
      :save="saveMemo"
    />
    <InterviewScheduleModal
      v-model="interviewOpen"
      :posting-id="active?.postingId ?? undefined"
      :live-posting-id="active?.livePostingId ?? undefined"
      :posting-title="active?.title ?? ''"
      @created="$emit('schedules-changed')"
    />
  </section>
</template>
