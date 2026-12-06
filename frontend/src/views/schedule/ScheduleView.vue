<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import ScheduleFormModal from '@/components/schedule/ScheduleFormModal.vue'
import ScheduleItemCard from '@/features/schedule/components/ScheduleItemCard.vue'
import ScheduleMonthNav from '@/features/schedule/components/ScheduleMonthNav.vue'
import { useSchedulePage } from '@/features/schedule/composables/useSchedulePage'
import {
  SCHEDULE_NOTE,
  dateLabel,
  defaultNewDate,
  monthLabel,
  scheduleErrorMessage,
} from '@/api/schedules'

// S-34 내 일정 (JL20, 회원 전용). 공고 마감·면접 같은 내 일정을 달 단위로 모아 날짜별로 보고, 만들고 고치고 지운다.
// 상태와 요청은 useSchedulePage 가 맡고 이 파일은 화면을 조립한다.
const page = useSchedulePage()
const { formOpen, confirmOpen } = page

const NOTICES = {
  created: '일정을 만들었어요.',
  updated: '일정을 바꿨어요.',
  deleted: '일정을 지웠어요.',
} as const
</script>

<template>
  <div class="mx-auto flex w-full max-w-180 flex-col gap-4">
    <BasePageHeader title="내 일정">
      <BaseButton @click="page.openForm(null)">일정 추가</BaseButton>
    </BasePageHeader>
    <p class="text-sm text-ink-muted">{{ SCHEDULE_NOTE }}</p>
    <p class="flex flex-wrap gap-x-4 gap-y-2 text-sm">
      <RouterLink class="font-semibold text-primary-600" to="/scraps"
        >관심 공고·지원 현황</RouterLink
      >
      <RouterLink class="font-semibold text-primary-600" to="/postings">공고 검색하기</RouterLink>
    </p>

    <ScheduleMonthNav
      :month="page.month.value"
      :is-this-month="page.month.value === page.thisMonth"
      :can-prev="page.canPrev.value"
      :can-next="page.canNext.value"
      @move="page.goMonth"
      @today="page.goThisMonth"
    />

    <p
      v-if="page.notice.value"
      class="rounded-row bg-success-50 px-4 py-3 text-sm text-success-600"
      role="status"
    >
      {{ NOTICES[page.notice.value] }}
    </p>

    <div v-if="page.loading.value && page.items.value.length === 0" class="flex justify-center p-6">
      <BaseSpinner />
    </div>

    <LoadError
      v-else-if="page.error.value"
      :message="scheduleErrorMessage(page.error.value)"
      :request-id="page.error.value.requestId"
    >
      <BaseButton variant="secondary" size="sm" @click="page.load">다시 시도</BaseButton>
    </LoadError>

    <BaseEmpty
      v-else-if="page.groups.value.length === 0"
      :message="`${monthLabel(page.month.value)}에는 일정이 없어요.`"
    >
      <BaseButton variant="secondary" size="sm" @click="page.openForm(null)">일정 추가</BaseButton>
    </BaseEmpty>

    <div v-else class="flex flex-col gap-6" :aria-busy="page.loading.value || undefined">
      <section
        v-for="g in page.groups.value"
        :key="g.date"
        class="flex flex-col gap-2"
        :aria-label="g.label"
      >
        <h3 class="font-heading text-title-sm font-bold text-ink">{{ g.label }}</h3>
        <ul class="flex flex-col gap-3">
          <li v-for="item in g.items" :key="item.id">
            <ScheduleItemCard :item="item" @edit="page.openForm" @remove="page.askDelete" />
          </li>
        </ul>
      </section>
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
      :error="page.deleteError.value"
      @confirm="page.onDelete"
    />
  </div>
</template>
