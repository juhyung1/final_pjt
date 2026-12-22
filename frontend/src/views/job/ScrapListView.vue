<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import BaseToggleGroup from '@/components/common/BaseToggleGroup.vue'
import ApplicationListTab from '@/components/posting/ApplicationListTab.vue'
import ScrapEditModal from '@/components/posting/ScrapEditModal.vue'
import ScrapItem from '@/components/posting/ScrapItem.vue'
import { SCRAP_PAGE_SIZE, useScrapList } from '@/features/posting/composables/useScrapList'
import { savedPostingKey } from '@/features/posting/savedPosting'

// S-21 관심 공고 · 지원 현황. 탭·목록·수정·삭제는 useScrapList 가 맡고 이 파일은 화면을 조립한다.
const scraps = useScrapList()
const onTab = (value: string) =>
  scraps.selectTab(value === 'applications' ? 'applications' : 'scraps')
const TABS = [
  { value: 'scraps', label: '관심 공고' },
  { value: 'applications', label: '지원 현황' },
]
const { tab, items, page, total, totalPages, loading, busy, editOpen, deleteOpen, form } = scraps
const { error, loadError } = scraps
</script>

<template>
  <div class="flex w-full flex-col gap-6">
    <BasePageHeader
      :title="tab === 'scraps' ? '관심 공고' : '지원 현황'"
      description="저장한 공고와 지원 상태를 모아 봐요."
    >
      <RouterLink class="text-sm font-semibold text-primary-600" to="/postings"
        >공고 검색하기</RouterLink
      >
      <RouterLink class="text-sm font-semibold text-primary-600" to="/schedules"
        >내 일정 보기</RouterLink
      >
    </BasePageHeader>

    <BaseToggleGroup
      data-tour="scrap-tabs"
      label="공고 모아보기"
      :options="TABS"
      :model-value="tab"
      @update:model-value="onTab"
    />

    <ApplicationListTab v-if="tab === 'applications'" />

    <template v-if="tab === 'scraps'">
      <p
        v-if="loadError || (error && !editOpen && !deleteOpen)"
        class="flex items-center gap-3 text-sm text-danger-ink"
        role="alert"
      >
        {{ loadError || error }}
        <BaseButton variant="secondary" size="sm" @click="scraps.refresh">다시 시도</BaseButton>
      </p>
      <BaseSkeletonList v-if="loading" :count="3" item-class="h-28" />
      <BaseEmpty v-else-if="!items.length && !loadError" message="저장한 공고가 없어요.">
        <BaseButton to="/postings">공고 둘러보기</BaseButton>
      </BaseEmpty>
      <template v-else>
        <ul class="flex flex-col gap-3.5">
          <li v-for="item in items" :key="savedPostingKey(item)">
            <ScrapItem
              :item="item"
              @edit="scraps.openEdit(item)"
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
      </template>

      <ScrapEditModal
        v-model="editOpen"
        v-model:reason="form.reason"
        v-model:note="form.note"
        :busy="busy"
        :error="error"
        @save="scraps.save"
      />
      <BaseConfirm
        v-model="deleteOpen"
        title="관심 공고 삭제"
        :message="`저장한 공고를 삭제할까요?\n저장 이유·메모와 자동으로 넣은 마감 일정이 지워져요. 지원 상태·지원 메모와 직접 만들거나 고친 일정은 남아요.`"
        confirm-label="삭제"
        :loading="busy"
        loading-text="삭제 중…"
        :error="error"
        @confirm="scraps.remove"
      />
    </template>
  </div>
</template>
