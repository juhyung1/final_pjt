<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import ExperimentFormModal from '@/components/experiment/ExperimentFormModal.vue'
import ExperimentListItem from '@/components/experiment/ExperimentListItem.vue'
import ExperimentStatusTabs from '@/components/experiment/ExperimentStatusTabs.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useExperimentList } from '@/features/experiment/composables/useExperimentList'
import { cn } from '@/utils/cn'

// S-13 실험 목록. 상태 탭·쪽·불러오기·직접 작성 모달은 useExperimentList 가 맡고 이 파일은 화면을 조립한다.
const router = useRouter()
const list = useExperimentList()
const {
  items,
  totalElements,
  loading,
  loaded,
  error,
  status,
  page,
  totalPages,
  formOpen,
  defaultJobRoleId,
} = list
</script>

<template>
  <div class="flex flex-col gap-4">
    <BasePageHeader title="실험">
      <BaseButton @click="router.push({ name: 'ExperimentProposal' })">AI 제안 받기</BaseButton>
      <BaseButton variant="secondary" @click="list.openForm">직접 작성</BaseButton>
    </BasePageHeader>

    <ExperimentStatusTabs :model-value="status" @update:model-value="list.selectStatus" />

    <p v-if="loaded && !error" class="text-body-sm text-ink-muted" aria-live="polite">
      총 {{ totalElements }}건
    </p>

    <div v-if="loading && !loaded" class="flex justify-center p-6"><BaseSpinner size="lg" /></div>

    <LoadError v-else-if="error && !loaded" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="list.load">다시 시도</BaseButton>
    </LoadError>

    <template v-else>
      <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="list.load">다시 시도</BaseButton>
      </LoadError>

      <BaseEmpty
        v-else-if="items.length === 0 && !loading && status === ''"
        message="아직 실험이 없어요. 작게 시작해 볼까요?"
      >
        <BaseButton @click="router.push({ name: 'ExperimentProposal' })">AI 제안 받기</BaseButton>
      </BaseEmpty>

      <BaseEmpty v-else-if="items.length === 0 && !loading" message="이 상태의 실험이 없어요.">
        <BaseButton variant="secondary" @click="list.selectStatus('')">전체 보기</BaseButton>
      </BaseEmpty>

      <div v-if="loading" class="flex justify-center p-6"><BaseSpinner /></div>

      <ul
        v-if="items.length"
        :class="cn('flex flex-col gap-3', loading && 'opacity-60')"
        :aria-busy="loading"
      >
        <li v-for="item in items" :key="item.id"><ExperimentListItem :item="item" /></li>
      </ul>

      <BasePager
        v-if="totalPages > 1"
        :page="page"
        :total-pages="totalPages"
        @change="list.goToPage"
      />
    </template>

    <ExperimentFormModal
      v-model="formOpen"
      :default-job-role-id="defaultJobRoleId"
      @saved="list.onSaved"
    />
  </div>
</template>
