<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseStickyActions from '@/components/common/BaseStickyActions.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import DraftNotice from '@/components/common/DraftNotice.vue'
import DraftSavedStatus from '@/components/common/DraftSavedStatus.vue'
import LoadError from '@/components/record/LoadError.vue'
import PostFormFields from '@/features/community/components/PostFormFields.vue'
import RetroImportPanel from '@/features/community/components/RetroImportPanel.vue'
import { DRAFT_LEAVE_MESSAGE, DRAFT_LEAVE_TITLE } from '@/composables/useDraft'
import { usePostForm } from '@/features/community/composables/usePostForm'
import { useRetroImport } from '@/features/community/composables/useRetroImport'

// S-25 게시글 작성·수정 (회원). 입력·저장은 usePostForm, 본문 위 "회고 가져오기" 창(JL14)은 useRetroImport 가 맡는다.
const router = useRouter()
const post = usePostForm()
const { form, errors, loadError, formError, saving } = post
const retro = useRetroImport(form, errors)
const { importPicks } = retro
const importOpen = ref(false)

// 본문에 넣었으면 창을 닫고, 글자 수를 넘으면 창 안에 이유를 남긴다
function applyRetro() {
  retro.applyImport()
  if (!retro.importError.value) importOpen.value = false
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <BasePageHeader :title="post.isEdit.value ? '글 수정' : '글쓰기'" />

    <DraftNotice v-if="post.draftRestored.value" @discard="post.discardDraft" />
    <DraftSavedStatus :saved-at="post.draftSavedAt.value" />

    <BaseSkeletonList v-if="post.loading.value" :count="1" item-class="h-229 md:h-169" />

    <LoadError
      v-else-if="post.notEditable.value"
      message="이 글은 고칠 수 없어요. 작성자만 수정할 수 있어요."
    >
      <BaseButton variant="secondary" @click="router.push({ name: 'CommunityList' })">
        목록으로
      </BaseButton>
    </LoadError>

    <LoadError v-else-if="loadError" :message="loadError.message" :request-id="loadError.requestId">
      <BaseButton variant="secondary" @click="post.init">다시 시도</BaseButton>
    </LoadError>

    <div v-else class="flex flex-col">
      <BaseCard as="form" class="w-full min-w-0" novalidate @submit.prevent="post.submit">
        <PostFormFields
          v-model:form="form"
          :is-review="post.isReview.value"
          :is-saving="saving"
          :roles="post.roles.value"
          :can-pin="post.canPin.value"
          :errors="errors"
          @blur="post.onBlur"
        >
          <template v-if="post.isReview.value" #before-body>
            <div
              class="flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface-soft px-4 py-3"
            >
              <p class="text-sm text-ink-soft">내 실험 회고를 불러올 수 있어요</p>
              <BaseButton variant="secondary" size="sm" @click="importOpen = true"
                >회고 가져오기</BaseButton
              >
            </div>
          </template>
        </PostFormFields>

        <p v-if="formError" class="w-full text-sm text-danger-ink" role="alert">
          {{ formError }}
        </p>

        <BaseStickyActions>
          <BaseButton variant="secondary" :disabled="saving" @click="post.cancel">취소</BaseButton>
          <BaseButton type="submit" :loading="saving" loading-text="저장 중…">{{
            post.isEdit.value ? '수정' : '등록'
          }}</BaseButton>
        </BaseStickyActions>
      </BaseCard>
    </div>

    <BaseModal v-model="importOpen" title="회고 가져오기" size="sm" :guard-discard="false">
      <RetroImportPanel
        v-model:picks="importPicks"
        :experiment-id="form.experimentId"
        :experiment-options="post.experimentOptions.value"
        :is-loading="retro.importLoading.value"
        :error="retro.importError.value"
        :choices="retro.importChoices.value"
        :can-apply="Boolean(retro.importPreview.value)"
        @experiment-change="post.onExperimentChange"
        @apply="applyRetro"
      />
    </BaseModal>

    <BaseConfirm
      v-model="post.leaveOpen.value"
      :title="DRAFT_LEAVE_TITLE"
      :message="DRAFT_LEAVE_MESSAGE"
      confirm-label="나가기"
      cancel-label="계속 쓰기"
      @confirm="post.confirmLeave"
    />
  </div>
</template>
