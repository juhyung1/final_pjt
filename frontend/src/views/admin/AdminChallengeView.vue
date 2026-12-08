<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import AdminChallengeRow from '@/features/admin/components/AdminChallengeRow.vue'
import AdminTabs from '@/features/admin/components/AdminTabs.vue'
import ChallengeCreateForm from '@/features/admin/components/ChallengeCreateForm.vue'
import { useAdminChallengeList } from '@/features/admin/composables/useAdminChallengeList'

// A-03 챌린지 등록 (F1312, 화면설계서 3.5). 왼쪽 등록 폼 + 오른쪽 목록·삭제(소프트).
// 목록·삭제는 useAdminChallengeList, 등록 폼은 ChallengeCreateForm(useChallengeCreateForm)이 맡는다.
const list = useAdminChallengeList()
const { confirmOpen, loadError, deleteTarget } = list
</script>

<template>
  <div class="flex flex-col gap-6">
    <BasePageHeader eyebrow="운영자" title="챌린지 등록" description="챌린지를 등록하고 지워요." />

    <AdminTabs />

    <div class="flex flex-col items-start gap-6 lg:flex-row">
      <div class="w-full min-w-0 lg:flex-1">
        <ChallengeCreateForm :job-roles="list.jobRoles.value" :reload-items="list.reloadItems" />
      </div>

      <BaseCard
        as="section"
        gap="md"
        class="w-full lg:w-110 lg:flex-none"
        aria-labelledby="challenge-list-title"
      >
        <template #header>
          <div class="flex items-center gap-2">
            <h2 id="challenge-list-title" class="font-heading text-title-sm text-ink">
              챌린지 목록
            </h2>
            <BaseChip v-if="!list.loading.value && !loadError" tone="strong" shape="pill">
              {{ list.items.value.length }}
            </BaseChip>
          </div>
        </template>

        <div v-if="list.loading.value" class="flex justify-center p-6"><BaseSpinner /></div>

        <LoadError
          v-else-if="loadError"
          :message="loadError.message"
          :request-id="loadError.requestId"
        >
          <BaseButton variant="secondary" @click="list.load">다시 시도</BaseButton>
        </LoadError>

        <BaseEmpty v-else-if="!list.items.value.length" message="등록한 챌린지가 없어요" />

        <ul v-else class="flex flex-col divide-y divide-line-card border-t border-line-card">
          <li v-for="item in list.items.value" :key="item.id">
            <AdminChallengeRow :item="item" @delete="list.askDelete" />
          </li>
        </ul>
      </BaseCard>
    </div>

    <BaseConfirm
      v-model="confirmOpen"
      title="챌린지를 삭제할까요?"
      :message="
        deleteTarget
          ? `「${deleteTarget.title}」이(가) 목록과 상세에서 빠져요. 참여·인증 기록은 남아요.`
          : ''
      "
      confirm-label="삭제"
      danger
      :loading="list.deleting.value"
      loading-text="삭제 중…"
      :error="list.deleteError.value"
      @confirm="list.confirmDelete"
    />
  </div>
</template>
