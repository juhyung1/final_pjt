<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import MyApplicationPanel from '@/components/posting/MyApplicationPanel.vue'
import PostingAiHelper from '@/components/posting/PostingAiHelper.vue'
import PostingHeader from '@/components/posting/PostingHeader.vue'
import PostingRequirements from '@/components/posting/PostingRequirements.vue'
import ScrapModal from '@/components/posting/ScrapModal.vue'
import LoadError from '@/components/record/LoadError.vue'
import { usePostingDetail } from '@/features/posting/composables/usePostingDetail'
import { useScrapForm } from '@/features/posting/composables/useScrapForm'
import { cn } from '@/utils/cn'

// S-20 공고 상세. 공개 화면이라 비회원도 본다. 불러오기는 usePostingDetail, 관심 공고 저장은 useScrapForm 이 맡는다.
const router = useRouter()
const detail = usePostingDetail()
const { id, posting, loading, error } = detail
const scrap = useScrapForm(posting, id)
const { auth } = scrap
</script>

<template>
  <div class="mx-auto flex w-full max-w-260 flex-col gap-4">
    <nav aria-label="이동">
      <RouterLink class="text-body-sm text-primary" :to="{ name: 'PostingList' }">
        ← 공고 검색
      </RouterLink>
    </nav>

    <div v-if="loading && !posting" class="flex justify-center p-10"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="error"
      :message="error.status === 404 ? '공고를 찾을 수 없어요.' : error.message"
      :request-id="error.requestId"
    >
      <BaseButton v-if="error.status !== 404" variant="secondary" @click="detail.load">
        다시 시도
      </BaseButton>
      <BaseButton variant="secondary" @click="router.push({ name: 'PostingList' })">
        공고 검색으로
      </BaseButton>
    </LoadError>

    <div v-else-if="posting" class="flex flex-col gap-4 md:flex-row md:items-start">
      <div class="flex min-w-0 flex-1 flex-col gap-4">
        <PostingHeader :posting="posting" />

        <p
          v-if="scrap.result.value"
          :class="
            cn(
              'flex flex-wrap gap-x-3 gap-y-2 rounded-row px-4 py-3 text-body-sm',
              scrap.result.value === 'saved'
                ? 'bg-success-soft text-success-ink'
                : 'bg-notice-soft text-notice-ink',
            )
          "
          role="status"
        >
          {{ scrap.result.value === 'saved' ? '관심 공고에 저장했어요.' : '이미 저장한 공고예요.' }}
          <RouterLink class="underline" :to="{ name: 'ScrapList' }">관심 공고 보기</RouterLink>
        </p>

        <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
          <BaseButton :disabled="scrap.result.value === 'saved'" @click="scrap.ask">
            {{ scrap.result.value === 'saved' ? '저장했어요' : '관심 공고 저장' }}
          </BaseButton>
          <BaseButton
            v-if="posting.jobRoleId"
            variant="secondary"
            @click="router.push({ name: 'JobGap', params: { id: posting.jobRoleId } })"
          >
            경험 공백 보기
          </BaseButton>
          <a
            v-if="detail.link.value"
            class="inline-flex min-h-10 items-center text-primary"
            :href="detail.link.value"
            target="_blank"
            rel="noopener noreferrer"
          >
            원문 보기<span class="sr-only"> (새 탭에서 열려요)</span> ↗
          </a>
        </div>
        <p v-if="!auth.isLoggedIn" class="text-body-sm text-ink-muted">
          로그인하면 관심 공고로 저장할 수 있어요.
        </p>

        <BaseCard v-if="posting.body" title="공고 본문">
          <p class="leading-relaxed break-words whitespace-pre-wrap text-ink">{{ posting.body }}</p>
        </BaseCard>

        <PostingRequirements
          :groups="detail.groups.value"
          :has-requirements="detail.hasRequirements.value"
        />
      </div>

      <!-- 사이드: 위에서 아래로 쌓인다. 모바일에서는 본문 아래로 내려간다. 순서를 바꾸려면 아래 두 줄의 자리만 바꾼다. -->
      <aside class="flex min-w-0 flex-col gap-4 md:w-80 md:shrink-0" aria-label="공고 도우미">
        <MyApplicationPanel :key="posting.id" :posting-id="posting.id" />
        <PostingAiHelper :posting-id="posting.id" :ready="detail.hasRequirements.value" />
      </aside>
    </div>

    <ScrapModal
      v-model="scrap.isOpen.value"
      v-model:reason="scrap.form.reason"
      v-model:note="scrap.form.note"
      :is-saving="scrap.isSaving.value"
      :error="scrap.error.value"
      :request-id="scrap.requestId.value"
      :field-errors="scrap.fieldErrors.value"
      @save="scrap.save"
    />
  </div>
</template>
