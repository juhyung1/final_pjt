<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BasePager from '@/components/common/BasePager.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import AdminPostingFormModal from '@/features/admin/components/AdminPostingFormModal.vue'
import AdminPostingRow from '@/features/admin/components/AdminPostingRow.vue'
import { useAdminPostings } from '@/features/admin/composables/useAdminPostings'

// A-01 공고 관리(운영자). 목록·입력창·삭제·AI 추출 상태는 useAdminPostings 가 맡고 이 파일은 화면을 조립한다.
const p = useAdminPostings()
const { form, ai, error } = p
</script>

<template>
  <section class="flex flex-col gap-4">
    <BasePageHeader title="공고 관리" description="등록된 공고와 최근 AI 추출 상태를 확인합니다.">
      <BaseButton variant="secondary" :disabled="p.loading.value" @click="p.load"
        >새로고침</BaseButton
      >
      <BaseButton @click="p.create">공고 등록</BaseButton>
    </BasePageHeader>

    <BaseSpinner v-if="p.loading.value" />
    <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="p.load">다시 시도</BaseButton>
    </LoadError>
    <BaseEmpty v-else-if="!p.items.value.length" message="등록된 공고가 없어요." />
    <template v-else>
      <p>총 {{ p.total.value }}건</p>
      <ul class="flex flex-col gap-4">
        <li v-for="item in p.items.value" :key="item.id">
          <AdminPostingRow
            :item="item"
            :ai-busy="p.aiBusy.value"
            :show-ai="p.extractId.value === item.id"
            :ai-status="ai.status.value"
            :ai-error="ai.error.value"
            @edit="p.edit"
            @delete="p.askDelete"
            @extract="p.startExtract"
            @retry="ai.retry"
          />
        </li>
      </ul>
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
      :is-edit="p.editingId.value !== null"
      :is-saving="p.saving.value"
      :roles="p.roles.value"
      :roles-error="p.rolesError.value"
      :form-error="p.formError.value"
      :errors="p.errors.value"
      @update:open="p.setModalOpen"
      @save="p.save"
      @reload-roles="p.loadRoles"
    />

    <BaseModal
      :model-value="Boolean(p.deleteTarget.value)"
      title="공고 삭제"
      :close-on-backdrop="false"
      @update:model-value="p.setDeleteOpen"
    >
      <p>‘{{ p.deleteTarget.value?.title }}’ 공고를 삭제할까요?</p>
      <p>스크랩이나 추출 기록이 연결된 공고는 삭제할 수 없어요.</p>
      <p v-if="p.formError.value" class="text-danger-ink" role="alert">{{ p.formError.value }}</p>
      <div class="flex gap-3">
        <BaseButton variant="danger" :loading="p.saving.value" @click="p.remove">삭제</BaseButton>
        <BaseButton variant="secondary" :disabled="p.saving.value" @click="p.setDeleteOpen(false)">
          취소
        </BaseButton>
      </div>
    </BaseModal>
  </section>
</template>
