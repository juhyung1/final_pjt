<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import ApplicationListTab from '@/components/posting/ApplicationListTab.vue'
import ScrapEditModal from '@/components/posting/ScrapEditModal.vue'
import ScrapItem from '@/components/posting/ScrapItem.vue'
import { SCRAP_PAGE_SIZE, useScrapList } from '@/features/posting/composables/useScrapList'

// S-21 관심 공고 · 지원 현황. 탭·목록·수정·삭제는 useScrapList 가 맡고 이 파일은 화면을 조립한다.
const scraps = useScrapList()
const { tab, items, page, total, totalPages, loading, busy, error, editOpen, deleteOpen, form } =
  scraps
</script>

<template>
  <div class="mx-auto flex w-full max-w-180 flex-col gap-4">
    <BasePageHeader :title="tab === 'scraps' ? '관심 공고' : '지원 현황'">
      <RouterLink class="text-body-sm text-primary" to="/postings">공고 검색하기</RouterLink>
      <RouterLink class="text-body-sm text-primary" to="/schedules">내 일정 보기</RouterLink>
    </BasePageHeader>

    <div class="flex gap-2" role="group" aria-label="공고 모아보기">
      <BaseButton
        :aria-pressed="tab === 'scraps'"
        :variant="tab === 'scraps' ? 'primary' : 'secondary'"
        @click="scraps.selectTab('scraps')"
      >
        관심 공고
      </BaseButton>
      <BaseButton
        :aria-pressed="tab === 'applications'"
        :variant="tab === 'applications' ? 'primary' : 'secondary'"
        @click="scraps.selectTab('applications')"
      >
        지원 현황
      </BaseButton>
    </div>

    <ApplicationListTab v-if="tab === 'applications'" />

    <template v-if="tab === 'scraps'">
      <p
        v-if="error && !editOpen && !deleteOpen"
        class="flex items-center gap-3 text-body-sm text-danger-ink"
        role="alert"
      >
        {{ error }}
        <BaseButton variant="secondary" size="sm" @click="scraps.load">다시 시도</BaseButton>
      </p>
      <div v-if="loading" class="flex justify-center p-6"><BaseSpinner /></div>
      <BaseEmpty v-else-if="!items.length && !error" message="저장한 공고가 없어요." />
      <template v-else>
        <ScrapItem
          v-for="item in items"
          :key="item.id"
          :item="item"
          @edit="scraps.openEdit(item)"
          @delete="scraps.openDelete(item)"
        />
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
        message="저장한 공고를 삭제할까요?"
        confirm-label="삭제"
        :loading="busy"
        :error="error"
        @confirm="scraps.remove"
      />
    </template>
  </div>
</template>
