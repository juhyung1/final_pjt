<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BasePlusButton from '@/components/common/BasePlusButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseViewToggle from '@/components/common/BaseViewToggle.vue'
import LoadError from '@/components/record/LoadError.vue'
import ScheduleFormModal from '@/components/schedule/ScheduleFormModal.vue'
import ApplicationBoard from '@/features/application/components/ApplicationBoard.vue'
import ScheduleCalendarView from '@/features/schedule/components/ScheduleCalendarView.vue'
import ScheduleRow from '@/features/schedule/components/ScheduleRow.vue'
import { useScrollHold } from '@/composables/useScrollHold'
import { cn } from '@/utils/cn'
import { useSchedulePage } from '@/features/schedule/composables/useSchedulePage'
import type { PostingChoice } from '@/types/schedule'
import { dateLabel, defaultNewDate, scheduleErrorMessage } from '@/api/schedules'

// S-34 지원 관리 (JL19·JL20, 회원 전용). 목록: 공고마다 지원 상태와 다음 일정을 한 줄로 보인다. 달력: 마감·면접·직접 넣은 일정을 모두 보인다.
// 일정 상태와 요청은 useSchedulePage, 지원 상태는 ApplicationBoard(useAllApplications)가 맡고 이 파일은 화면을 조립한다.
const route = useRoute()
const router = useRouter()

const isCalendar = computed(() => route.query.view === 'calendar')
const page = useSchedulePage(isCalendar)
// 목록 보기의 첫 줄(지원 상태 탭)은 1100px 부터 버튼과 같은 줄에 놓는다. 달력·알림·오류가 첫 줄이면 버튼 줄을 따로 둔다.
const isBoardFirstRow = computed(
  () => !isCalendar.value && !page.notice.value && !page.upcomingError.value,
)
const holdStyle = useScrollHold(useTemplateRef<HTMLElement>('screen'), isCalendar)
const { formOpen, confirmOpen } = page
function selectView(calendar: boolean) {
  const query = { ...route.query }
  delete query.view
  router.replace({ query: calendar ? { ...query, view: 'calendar' } : query })
}

// 새 일정에 미리 고를 공고. 관심·지원 목록의 선택지 밖일 수 있어 선택지에도 더한다.
const presetPosting = ref<PostingChoice | null>(null)
function openNew(posting: PostingChoice | null = null) {
  presetPosting.value = posting
  page.openForm(null)
}
const choices = computed(() => {
  const preset = presetPosting.value
  const options = page.choiceOptions.value
  if (!preset || options.some((item) => item.postingId === preset.postingId)) return options
  return [preset, ...options]
})
// 저장에 실패해 남겨 둔 새 일정 입력은 같은 공고로 열 때만 되돌린다
const draft = computed(() => {
  const saved = page.formDraft.value
  if (!saved || page.editing.value || !presetPosting.value) return saved ?? undefined
  return saved.postingId === String(presetPosting.value.postingId) ? saved : undefined
})

const NOTICES = {
  created: '일정을 만들었어요.',
  updated: '일정을 바꿨어요.',
  deleted: '일정을 지웠어요.',
} as const
</script>

<template>
  <div ref="screen" class="flex w-full flex-col gap-6" :style="holdStyle">
    <BasePageHeader
      title="지원 관리"
      :class="
        cn(
          isBoardFirstRow &&
            'min-[1100px]:z-10 min-[1100px]:-mb-17 min-[1100px]:h-11 min-[1100px]:self-end',
        )
      "
    >
      <BaseViewToggle data-tour="schedule-view" :is-calendar="isCalendar" @change="selectView" />
      <BasePlusButton label="일정 추가" @click="openNew()" />
    </BasePageHeader>

    <p
      v-if="page.notice.value"
      class="rounded-row bg-success-50 px-4 py-3 text-sm text-success-600"
      role="status"
    >
      {{ NOTICES[page.notice.value] }}
    </p>

    <LoadError
      v-if="isCalendar && page.error.value"
      :message="scheduleErrorMessage(page.error.value)"
      :request-id="page.error.value.requestId"
    >
      <BaseButton variant="secondary" size="sm" @click="page.load">다시 시도</BaseButton>
    </LoadError>

    <ScheduleCalendarView
      v-else-if="isCalendar"
      :month="page.month.value"
      :today="page.today"
      :items="page.items.value"
      :loading="page.loading.value"
      @move="page.goMonth"
      @add="openNew()"
      @edit="page.openForm"
      @remove="page.askDelete"
    />

    <LoadError
      v-if="!isCalendar && page.upcomingError.value"
      :message="scheduleErrorMessage(page.upcomingError.value)"
      :request-id="page.upcomingError.value.requestId"
    >
      <BaseButton variant="secondary" size="sm" @click="page.retryList">다시 시도</BaseButton>
    </LoadError>

    <!-- 목록은 감추기만 한다. 다시 만들면 지원 현황을 불러오는 동안 문서가 짧아져 스크롤이 위로 당겨진다. -->
    <ApplicationBoard
      v-show="!isCalendar"
      :upcoming="page.upcoming.value"
      :schedules-loading="page.upcomingLoading.value"
      :schedules-failed="page.upcomingError.value !== null"
      :is-new-schedule="page.isNewSchedule"
      @add-schedule="openNew"
      @edit-schedule="page.openForm"
      @remove-schedule="page.askDelete"
      @schedules-changed="page.refresh"
    >
      <template #others="{ items }">
        <section v-if="items.length" class="flex flex-col gap-3" aria-label="그 밖의 일정">
          <h2 class="font-heading text-title-sm text-ink">그 밖의 일정</h2>
          <ul class="flex flex-col gap-2">
            <li v-for="item in items" :key="item.id">
              <ScheduleRow
                :item="item"
                :is-new="page.isNewSchedule(item.id)"
                @edit="page.openForm"
                @remove="page.askDelete"
              />
            </li>
          </ul>
        </section>
        <div class="flex flex-col gap-3">
          <BaseButton class="self-start" variant="ghost" size="sm" @click="page.togglePast">
            {{ page.showPast.value ? '지난 일정 접기' : '지난 일정 보기' }}
          </BaseButton>
          <template v-if="page.showPast.value && page.pastError.value">
            <!-- 위에 같은 오류가 있으면 되풀이하지 않는다. 위의 다시 시도가 지난 일정도 함께 받는다. -->
            <LoadError
              v-if="!page.upcomingError.value"
              :message="scheduleErrorMessage(page.pastError.value)"
              :request-id="page.pastError.value.requestId"
            >
              <BaseButton variant="secondary" size="sm" @click="page.loadPast">
                다시 시도
              </BaseButton>
            </LoadError>
          </template>
          <ul v-else-if="page.showPast.value" class="flex flex-col gap-2" aria-label="지난 일정">
            <li v-for="item in page.past.value" :key="item.id">
              <ScheduleRow :item="item" past @edit="page.openForm" @remove="page.askDelete" />
            </li>
            <li v-if="page.past.value.length === 0" class="text-sm text-text-muted">
              최근 90일에는 지난 일정이 없어요.
            </li>
          </ul>
        </div>
      </template>
    </ApplicationBoard>

    <ScheduleFormModal
      v-model="formOpen"
      :schedule="page.editing.value ?? undefined"
      :default-date="defaultNewDate(page.month.value, page.today)"
      :default-posting-id="presetPosting?.postingId"
      :draft="draft"
      :choices="choices"
      :choices-loading="page.choiceState.loading"
      :choices-failed="page.choiceState.failed"
      :saving="page.saving.value"
      :save-error="page.saveError.value"
      :field-errors="page.fieldErrors.value"
      @submit="page.onSubmit"
      @edit="page.onEdit"
      @blur="page.onBlurField"
    />

    <BaseConfirm
      v-model="confirmOpen"
      title="일정 삭제"
      :message="
        page.deleteTarget.value
          ? `${dateLabel(page.deleteTarget.value.scheduleDate)} '${page.deleteTarget.value.title}' 일정을 삭제할까요?`
          : ''
      "
      confirm-label="삭제"
      danger
      :loading="page.deleting.value"
      loading-text="삭제 중"
      :error="page.deleteError.value"
      @confirm="page.onDelete"
    />
  </div>
</template>
