<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseStickyActions from '@/components/common/BaseStickyActions.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import DraftNotice from '@/components/common/DraftNotice.vue'
import DraftSavedStatus from '@/components/common/DraftSavedStatus.vue'
import LoadError from '@/components/record/LoadError.vue'
import PostFormFields from '@/features/community/components/PostFormFields.vue'
import RetroImportPanel from '@/features/community/components/RetroImportPanel.vue'
import { DRAFT_LEAVE_MESSAGE, DRAFT_LEAVE_TITLE } from '@/composables/useDraft'
import { usePostForm } from '@/features/community/composables/usePostForm'
import { useRetroImport } from '@/features/community/composables/useRetroImport'

// S-25 게시글 작성·수정 (회원). 입력·저장은 usePostForm, 오른쪽 "회고에서 불러오기"(JL14)는 useRetroImport 가 맡는다.
const router = useRouter()
const post = usePostForm()
const { form, errors, loadError, formError, saving } = post
const retro = useRetroImport(form, errors)
const { importPicks } = retro
</script>

<template>
  <div class="flex flex-col gap-6">
    <BasePageHeader
      :eyebrow="post.isEdit.value ? '커뮤니티 · 글 수정' : '커뮤니티 · 글쓰기'"
      :title="post.isEdit.value ? '글 수정' : '글쓰기'"
    />

    <DraftNotice v-if="post.draftRestored.value" @discard="post.discardDraft" />
    <DraftSavedStatus class="self-end" :saved-at="post.draftSavedAt.value" />

    <div v-if="post.loading.value" class="flex justify-center p-6"><BaseSpinner size="lg" /></div>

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

    <div v-else class="flex flex-col items-start gap-6 lg:flex-row">
      <BaseCard as="form" class="w-full min-w-0 lg:flex-1" novalidate @submit.prevent="post.submit">
        <PostFormFields
          v-model:form="form"
          :is-review="post.isReview.value"
          :is-saving="saving"
          :roles="post.roles.value"
          :can-pin="post.canPin.value"
          :errors="errors"
          @blur="post.onBlur"
        />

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

      <RetroImportPanel
        v-if="post.isReview.value"
        v-model:picks="importPicks"
        class="w-full lg:w-100 lg:flex-none"
        :experiment-id="form.experimentId"
        :experiment-options="post.experimentOptions.value"
        :is-loading="retro.importLoading.value"
        :error="retro.importError.value"
        :choices="retro.importChoices.value"
        :can-apply="Boolean(retro.importPreview.value)"
        @experiment-change="post.onExperimentChange"
        @apply="retro.applyImport"
      />
    </div>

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
