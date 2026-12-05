<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import PostFormFields from '@/features/community/components/PostFormFields.vue'
import RetroImportModal from '@/features/community/components/RetroImportModal.vue'
import { usePostForm } from '@/features/community/composables/usePostForm'
import { useRetroImport } from '@/features/community/composables/useRetroImport'

// S-25 게시글 작성·수정 (회원). 입력·저장은 usePostForm, "회고에서 불러오기"(JL14)는 useRetroImport 가 맡는다.
const router = useRouter()
const post = usePostForm()
const { form, errors, loadError, formError, saving } = post
const retro = useRetroImport(form, errors)
const { importOpen, importPicks } = retro
</script>

<template>
  <div class="flex flex-col gap-4">
    <BasePageHeader :title="post.isEdit.value ? '글 수정' : '글쓰기'" />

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

    <BaseCard v-else as="form" novalidate @submit.prevent="post.submit">
      <PostFormFields
        v-model:form="form"
        :is-review="post.isReview.value"
        :is-saving="saving"
        :roles="post.roles.value"
        :experiment-options="post.experimentOptions.value"
        :errors="errors"
        @experiment-change="post.onExperimentChange"
        @import="retro.openImport"
      />

      <p v-if="formError" class="w-full text-body-sm text-danger-ink" role="alert">
        {{ formError }}
      </p>

      <div class="flex justify-end gap-2">
        <BaseButton variant="ghost" :disabled="saving" @click="post.cancel">취소</BaseButton>
        <BaseButton type="submit" :loading="saving">{{
          post.isEdit.value ? '수정' : '등록'
        }}</BaseButton>
      </div>
    </BaseCard>

    <RetroImportModal
      v-model:open="importOpen"
      v-model:picks="importPicks"
      :is-loading="retro.importLoading.value"
      :has-experiment="retro.importExperiment.value !== null"
      :error="retro.importError.value"
      :choices="retro.importChoices.value"
      :preview="retro.importPreview.value"
      @apply="retro.applyImport"
    />
  </div>
</template>
