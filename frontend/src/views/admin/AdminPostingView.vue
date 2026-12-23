<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BasePlusButton from '@/components/common/BasePlusButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useScrollHold } from '@/composables/useScrollHold'
import AdminPostingFilters from '@/features/admin/components/AdminPostingFilters.vue'
import AdminPostingFormModal from '@/features/admin/components/AdminPostingFormModal.vue'
import AdminPostingHead from '@/features/admin/components/AdminPostingHead.vue'
import AdminPostingRow from '@/features/admin/components/AdminPostingRow.vue'
import AdminSummaryModal from '@/features/admin/components/AdminSummaryModal.vue'
import { TABLE_BOX } from '@/features/admin/adminTable'
import { useAdminPostings } from '@/features/admin/composables/useAdminPostings'

// A-01 공고 관리(운영자). 목록·입력창·삭제·AI 추출 상태는 useAdminPostings 가 맡고 이 파일은 화면을 조립한다.
const p = useAdminPostings()
const { form, ai, error, keywordInput } = p
const summaryOpen = ref(false)
// 다시 읽는 동안 목록이 뼈대로 바뀌어 문서가 짧아진다. 그동안 스크롤 자리를 지킨다.
const holdStyle = useScrollHold(useTemplateRef<HTMLElement>('screen'), () => p.loading.value)
</script>

<template>
  <section ref="screen" class="flex flex-col gap-6" :style="holdStyle">
    <!-- 1100px 부터는 버튼을 검색·필터 줄의 오른쪽 끝에 놓는다(DOM 순서는 버튼이 먼저, 사본 없음). -->
    <div
      class="flex flex-col gap-6 min-[1100px]:flex-row min-[1100px]:items-start min-[1100px]:gap-3"
    >
      <BasePageHeader title="공고 관리" class="min-[1100px]:order-last min-[1100px]:shrink-0">
        <BaseButton variant="secondary" @click="summaryOpen = true">요약 만들기</BaseButton>
        <BasePlusButton label="공고 등록" @click="p.create" />
      </BasePageHeader>
      <AdminPostingFilters
        class="min-w-0 min-[1100px]:flex-1"
        v-model:keyword="keywordInput"
        :roles="p.roles.value"
        :job-role-id="p.filters.value.jobRoleId"
        :deadline-status="p.filters.value.deadlineStatus"
        :extract-status="p.filters.value.extractStatus"
        :is-filtered="p.isFiltered.value"
        @search="p.search"
        @change-role="p.changeRole"
        @change-status="p.changeStatus"
        @change-extract="p.changeExtract"
        @reset="p.resetAll"
      />
    </div>

    <BaseSkeletonList v-if="p.loading.value" :count="1" item-class="h-124 md:h-75" />
    <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="() => p.load()">다시 시도</BaseButton>
    </LoadError>
    <BaseEmpty
      v-else-if="!p.items.value.length && p.isFiltered.value"
      title="조건에 맞는 공고가 없어요"
      message="검색어나 직무·마감·추출 상태를 바꿔 보세요."
    >
      <BaseButton variant="secondary" @click="p.resetFilters">필터 초기화</BaseButton>
    </BaseEmpty>
    <BaseEmpty v-else-if="!p.items.value.length" message="등록된 공고가 없어요." />
    <template v-else>
      <p class="sr-only">총 {{ p.total.value }}건</p>
      <div :class="TABLE_BOX">
        <AdminPostingHead />
        <ul class="flex flex-col divide-y divide-line-card">
          <li v-for="item in p.items.value" :key="item.id">
            <AdminPostingRow
              :item="item"
              :ai-busy="p.aiBusy.value"
              :show-ai="p.extractId.value === item.id"
              :ai-status="ai.status.value"
              :ai-error="ai.error.value"
              @edit="p.edit"
              @extract="p.startExtract"
              @retry="ai.retry"
            />
          </li>
        </ul>
      </div>
      <BasePager
        v-if="p.lastPage.value > 0"
        :page="p.page.value"
        :total-pages="p.lastPage.value + 1"
        @change="p.move"
      />
    </template>

    <AdminPostingFormModal
      v-model:form="form"
      :open="p.modalOpen.value"
      :item="p.editingItem.value"
      :is-changed="p.isFormChanged.value"
      :ai-busy="p.aiBusy.value"
      :is-saving="p.saving.value"
      :roles="p.roles.value"
      :roles-error="p.rolesError.value"
      :form-error="p.formError.value"
      :errors="p.errors.value"
      @update:open="p.setModalOpen"
      @save="p.save"
      @reload-roles="p.loadRoles"
      @delete="p.askDelete"
      @extract="p.extractAgain"
    />

    <AdminSummaryModal v-model="summaryOpen" />

    <BaseConfirm
      :model-value="Boolean(p.deleteTarget.value)"
      title="공고를 삭제할까요?"
      :message="`‘${p.deleteTarget.value?.title ?? ''}’ 공고를 삭제해요.\n스크랩이나 추출 기록이 연결된 공고는 삭제할 수 없어요.`"
      confirm-label="삭제"
      danger
      :loading="p.saving.value"
      loading-text="삭제 중…"
      :error="p.formError.value"
      @update:model-value="p.setDeleteOpen"
      @confirm="p.remove"
    />
  </section>
</template>
