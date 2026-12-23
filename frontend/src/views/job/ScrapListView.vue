<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import ApplicationMemoModal from '@/features/application/components/ApplicationMemoModal.vue'
import { useAllApplications } from '@/features/application/composables/useAllApplications'
import ScrapDeadlineCalendar from '@/features/posting/components/ScrapDeadlineCalendar.vue'
import ScrapListRow from '@/features/posting/components/ScrapListRow.vue'
import { useScrapDeadlines } from '@/features/posting/composables/useScrapDeadlines'
import { SCRAP_PAGE_SIZE, useScrapList } from '@/features/posting/composables/useScrapList'
import { savedPostingKey } from '@/features/posting/savedPosting'
import type { Scrap } from '@/types/posting'

// S-21 관심 공고. 목록·해제는 useScrapList, 마감 달력은 useScrapDeadlines, 메모는 지원 상태의 메모(useAllApplications)를 함께 쓴다.
const scraps = useScrapList()
const { items, page, total, totalPages, loading, busy, deleteOpen, error, loadError } = scraps
const deadlines = useScrapDeadlines()
const { byDate, failed: calendarFailed } = deadlines
const applications = useAllApplications()
onMounted(() => {
  void deadlines.load()
  void applications.load()
})
// 해제해서 전체 수가 줄면 달력도 맞춘다
watch(total, (now, before) => {
  if (now < before) void deadlines.load()
})

const memoOf = (item: Scrap) =>
  applications.loaded.value ? (applications.find(item)?.memo ?? '') : null
const memoOpen = ref(false)
const memoItem = ref<Scrap | null>(null)
const memoApplication = computed(() => (memoItem.value ? applications.find(memoItem.value) : null))
function openMemo(item: Scrap) {
  memoItem.value = item
  memoOpen.value = true
}
const saveMemo = (memo: string) =>
  memoItem.value
    ? applications.save({ ...memoItem.value, application: memoApplication.value }, { memo })
    : Promise.resolve('')
</script>

<template>
  <div class="flex w-full flex-col gap-6">
    <BasePageHeader title="관심 공고" />

    <p
      v-if="loadError || (error && !deleteOpen)"
      class="flex items-center gap-3 text-sm text-danger-ink"
      role="alert"
    >
      {{ loadError || error }}
      <BaseButton variant="secondary" size="sm" @click="scraps.refresh">다시 시도</BaseButton>
    </p>
    <p
      v-if="applications.error.value"
      class="flex items-center gap-3 text-sm text-danger-ink"
      role="alert"
    >
      메모를 불러오지 못했어요.
      <BaseButton variant="secondary" size="sm" @click="applications.load">다시 시도</BaseButton>
    </p>
    <div v-if="loading" class="flex flex-col gap-6 lg:flex-row lg:items-start">
      <BaseSkeletonList :count="1" item-class="h-80" class="min-w-0 flex-1" />
      <BaseSkeletonList :count="1" item-class="h-80" class="shrink-0 max-lg:hidden lg:w-80" />
    </div>
    <BaseEmpty v-else-if="!items.length && !loadError" message="저장한 공고가 없어요.">
      <BaseButton to="/postings">공고 둘러보기</BaseButton>
    </BaseEmpty>
    <div v-else-if="items.length" class="flex flex-col gap-6 lg:flex-row lg:items-start">
      <div class="flex min-w-0 flex-1 flex-col gap-4">
        <ul
          aria-label="관심 공고 목록"
          class="flex flex-col divide-y divide-line-soft rounded-lg border border-line-card bg-surface"
        >
          <li v-for="item in items" :key="savedPostingKey(item)">
            <ScrapListRow
              :item="item"
              :memo="memoOf(item)"
              @memo="openMemo(item)"
              @delete="scraps.openDelete(item)"
            />
          </li>
        </ul>
        <BasePager
          v-if="total > SCRAP_PAGE_SIZE"
          :page="page"
          :total-pages="totalPages"
          @change="scraps.changePage"
        />
      </div>
      <ScrapDeadlineCalendar v-if="!calendarFailed" class="shrink-0 lg:w-80" :by-date="byDate" />
    </div>

    <ApplicationMemoModal
      v-model="memoOpen"
      :title="memoItem?.title ?? ''"
      :memo="memoApplication?.memo ?? ''"
      :is-new="!memoApplication"
      :save="saveMemo"
    />
    <BaseConfirm
      v-model="deleteOpen"
      title="관심 공고 해제"
      :message="`이 공고를 관심 공고에서 뺄까요?\n자동으로 넣은 마감 일정도 지워져요. 지원 상태·메모와 직접 만들거나 고친 일정은 남아요.`"
      confirm-label="해제"
      :loading="busy"
      loading-text="해제 중…"
      :error="error"
      @confirm="scraps.remove"
    />
  </div>
</template>
