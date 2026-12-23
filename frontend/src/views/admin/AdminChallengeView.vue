<script setup lang="ts">
import { ref } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BasePlusButton from '@/components/common/BasePlusButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadError from '@/components/record/LoadError.vue'
import { CHALLENGE_COLUMN, TABLE_BOX, TABLE_HEAD } from '@/features/admin/adminTable'
import AdminChallengeRow from '@/features/admin/components/AdminChallengeRow.vue'
import ChallengeCreateForm from '@/features/admin/components/ChallengeCreateForm.vue'
import { useAdminChallengeList } from '@/features/admin/composables/useAdminChallengeList'

// A-03 챌린지 등록 (F1312, 화면설계서 3.5). 목록이 넓게 보이고 "챌린지 등록"을 누르면 등록 창이 열린다.
// 목록·삭제는 useAdminChallengeList, 등록 폼은 ChallengeCreateForm(useChallengeCreateForm)이 맡는다.
const list = useAdminChallengeList()
const { confirmOpen, loadError, deleteTarget } = list
const createOpen = ref(false)
const isCreating = ref(false)

function onCreated() {
  createOpen.value = false
  void list.refresh()
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <BasePageHeader title="챌린지 등록">
      <BasePlusButton label="챌린지 등록" @click="createOpen = true" />
    </BasePageHeader>

    <!-- 등록용 자료와 같은 10줄 높이. lg 아래에서는 한 줄의 값이 아래로 접혀 폭마다 다르다. -->
    <BaseSkeletonList
      v-if="list.loading.value"
      :count="1"
      item-class="h-314 min-[380px]:h-253 lg:h-172"
    />

    <LoadError v-else-if="loadError" :message="loadError.message" :request-id="loadError.requestId">
      <BaseButton variant="secondary" @click="list.load">다시 시도</BaseButton>
    </LoadError>

    <BaseEmpty v-else-if="!list.items.value.length" message="등록한 챌린지가 없어요" />

    <section v-else :class="TABLE_BOX" aria-label="챌린지 목록">
      <div :class="TABLE_HEAD" aria-hidden="true">
        <span class="min-w-0 flex-1">제목</span>
        <span :class="CHALLENGE_COLUMN.job">직무</span>
        <span :class="CHALLENGE_COLUMN.range">기간</span>
        <span :class="CHALLENGE_COLUMN.status">상태</span>
        <span :class="CHALLENGE_COLUMN.actions" />
      </div>
      <ul class="flex flex-col divide-y divide-line-soft">
        <li v-for="item in list.items.value" :key="item.id">
          <AdminChallengeRow :item="item" @delete="list.askDelete" />
        </li>
      </ul>
    </section>

    <BaseModal v-model="createOpen" title="챌린지 등록" size="wide" :busy="isCreating">
      <ChallengeCreateForm
        v-model:busy="isCreating"
        :job-roles="list.jobRoles.value"
        @created="onCreated"
      />
    </BaseModal>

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
      loading-text="삭제 중"
      :error="list.deleteError.value"
      @confirm="list.confirmDelete"
    />
  </div>
</template>
