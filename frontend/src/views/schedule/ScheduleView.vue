<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSegmentedControl from '@/components/common/BaseSegmentedControl.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import ScheduleFormModal from '@/components/schedule/ScheduleFormModal.vue'
import ApplicationListTab from '@/components/posting/ApplicationListTab.vue'
import ScheduleCalendarView from '@/features/schedule/components/ScheduleCalendarView.vue'
import ScheduleRow from '@/features/schedule/components/ScheduleRow.vue'
import { useScrollHold } from '@/composables/useScrollHold'
import { useSchedulePage } from '@/features/schedule/composables/useSchedulePage'
import { dateLabel, defaultNewDate, scheduleErrorMessage } from '@/api/schedules'

// S-34 내 일정 · 지원 현황 (JL19·JL20, 회원 전용). 목록으로 보기: 왼쪽 다가오는 일정 + 오른쪽 지원 현황. 달력으로 보기: 마감·면접 일정 달력.
// 일정 상태와 요청은 useSchedulePage, 지원 현황은 ApplicationListTab(useApplicationList)이 맡고 이 파일은 화면을 조립한다.
const route = useRoute()
const router = useRouter()

const isCalendar = computed(() => route.query.view === 'calendar')
const page = useSchedulePage(isCalendar)
const holdStyle = useScrollHold(useTemplateRef<HTMLElement>('screen'), isCalendar)
const { formOpen, confirmOpen } = page
const VIEWS = [
  { value: 'list', label: '목록으로 보기' },
  { value: 'calendar', label: '달력으로 보기' },
]
const selectView = (value: string) =>
  router.replace({ query: value === 'calendar' ? { view: 'calendar' } : {} })

const NOTICES = {
  created: '일정을 만들었어요.',
  updated: '일정을 바꿨어요.',
  deleted: '일정을 지웠어요.',
} as const
</script>

<template>
  <div ref="screen" class="flex w-full flex-col gap-6" :style="holdStyle">
    <BasePageHeader
      title="내 일정 · 지원 현황"
      description="마감과 면접 일정, 공고별 지원 상태를 한곳에서 봐요."
    >
      <BaseButton @click="page.openForm(null)">일정 추가</BaseButton>
    </BasePageHeader>

    <BaseSegmentedControl
      data-tour="schedule-view"
      label="보기 방식"
      :options="VIEWS"
      :model-value="isCalendar ? 'calendar' : 'list'"
      @select="selectView"
    />

    <p
      v-if="page.notice.value"
      class="rounded-row bg-success-50 px-4 py-3 text-sm text-success-600"
      role="status"
    >
      {{ NOTICES[page.notice.value] }}
    </p>

    <LoadError
      v-if="page.error.value"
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
      @add="page.openForm(null)"
      @edit="page.openForm"
      @remove="page.askDelete"
    />

    <!-- 목록은 감추기만 한다. 다시 만들면 지원 현황을 불러오는 동안 문서가 짧아져 스크롤이 위로 당겨진다. -->
    <div
      v-show="!isCalendar && !page.error.value"
      class="flex flex-col gap-8 lg:flex-row lg:items-start"
    >
      <section class="flex w-full shrink-0 flex-col gap-3 lg:w-140" aria-label="다가오는 일정">
        <h2 class="font-heading text-title-lg text-ink">다가오는 일정</h2>
        <div
          v-if="page.upcomingLoading.value && page.upcoming.value.length === 0"
          class="flex justify-center p-6"
        >
          <BaseSpinner />
        </div>
        <BaseEmpty v-else-if="page.upcoming.value.length === 0" message="다가오는 일정이 없어요.">
          <BaseButton variant="secondary" size="sm" @click="page.openForm(null)"
            >일정 추가</BaseButton
          >
        </BaseEmpty>
        <ul v-else class="flex flex-col gap-3.5">
          <li v-for="item in page.upcoming.value" :key="item.id">
            <ScheduleRow
              :item="item"
              :is-new="page.isNewSchedule(item.id)"
              @edit="page.openForm"
              @remove="page.askDelete"
            />
          </li>
        </ul>
        <BaseButton class="self-start" variant="ghost" size="sm" @click="page.togglePast">
          {{ page.showPast.value ? '지난 일정 접기' : '지난 일정 보기' }}
        </BaseButton>
        <ul v-if="page.showPast.value" class="flex flex-col gap-3.5" aria-label="지난 일정">
          <li v-for="item in page.past.value" :key="item.id">
            <ScheduleRow :item="item" past @edit="page.openForm" @remove="page.askDelete" />
          </li>
          <li v-if="page.past.value.length === 0" class="text-sm text-text-muted">
            최근 90일에는 지난 일정이 없어요.
          </li>
        </ul>
      </section>

      <ApplicationListTab />
    </div>

    <ScheduleFormModal
      v-model="formOpen"
      :schedule="page.editing.value ?? undefined"
      :default-date="defaultNewDate(page.month.value, page.today)"
      :draft="page.formDraft.value ?? undefined"
      :choices="page.choiceOptions.value"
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
      loading-text="삭제 중…"
      :error="page.deleteError.value"
      @confirm="page.onDelete"
    />
  </div>
</template>
