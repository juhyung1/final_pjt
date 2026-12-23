<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import AiQuotaNotice from '@/components/ai/AiQuotaNotice.vue'
import AiStatus from '@/components/ai/AiStatus.vue'
import { AI_STAGES } from '@/utils/aiWaitStages'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import { aiJobIdParam } from '@/features/posting/aiJobEntry'
import { usePostingHelper } from '@/features/posting/composables/usePostingHelper'
import PostingHelperResult from './PostingHelperResult.vue'

// S-20 사이드의 "AI 공고 도우미". 공백 역량은 서버가 내 경험 기록과 비교해 정한 값이고, AI 는 그 역량마다 문장만 쓴다.
interface Props {
  postingId: number | string
  /** 승인된 요구 역량이 있는 공고만 쓸 수 있다 (서버도 409 로 막는다) */
  ready?: boolean
}

const props = withDefaults(defineProps<Props>(), { ready: true })

const { auth, ai, isBusy, helper, finishedAt, loginTarget, request, openCoverLetter } =
  usePostingHelper(() => props.postingId)

// 알림(?aiJobId=)으로 들어오면 결과가 오른쪽 칸 아래쪽에 있으므로 이 카드까지 내려간다.
const route = useRoute()
const root = useTemplateRef<HTMLElement>('root')
onMounted(() => {
  if (aiJobIdParam(route.query.aiJobId)) root.value?.scrollIntoView({ block: 'start' })
})
</script>

<template>
  <section ref="root" class="min-w-0 scroll-mt-24" aria-label="AI 공고 도우미">
    <BaseCard gap="md">
      <template #header>
        <h2 class="flex items-center gap-2 font-heading text-title-lg text-ink">
          <BaseIcon class="text-primary-600" name="sparkle" />AI 공고 도우미
        </h2>
      </template>
      <div class="flex flex-col gap-3">
        <p class="text-sm text-ink-muted">
          이 공고를 한 줄로 요약하고, 내 기록과 비교한 공백 역량과 예상 면접 질문을 알려 드려요.
          역량과 숫자는 서버가 계산하고, AI는 문장만 써요.
        </p>

        <p v-if="!auth.isLoggedIn" class="text-sm text-ink-muted">
          로그인하면 쓸 수 있어요.
          <RouterLink class="text-primary-600" :to="loginTarget">로그인하기</RouterLink>
        </p>
        <p v-else-if="!ready" class="text-sm text-ink-muted">
          요구 역량을 검수하고 있는 공고라 아직 쓸 수 없어요.
        </p>
        <template v-else>
          <div v-if="!helper">
            <BaseButton
              :disabled="isBusy"
              :loading="isBusy"
              loading-text="도우미 준비 중"
              @click="request()"
            >
              AI 도우미 받기
            </BaseButton>
          </div>

          <!-- 결과가 나온 뒤에도 "다시 만들기"가 횟수를 쓰므로 첫 요청 블록 밖에 둔다 -->
          <AiQuotaNotice class="block" />

          <!-- 도우미 결과가 나온 뒤에도 남긴다 -->
          <p class="flex flex-col items-start gap-1">
            <BaseButton size="sm" variant="secondary" @click="openCoverLetter">
              자소서 초안 만들기
            </BaseButton>
            <span class="text-sm text-ink-muted">
              문항을 넣으면 내 경험으로 초안을 쓰고, 내가 쓴 글도 첨삭해요.
            </span>
          </p>

          <AiStatus
            v-if="ai.status.value !== 'succeeded'"
            :status="ai.status.value"
            :error="ai.error.value"
            feature="POSTING_HELPER"
            :stages="AI_STAGES.posting"
            cancelable
            :resumable="ai.stoppedWaiting.value"
            @retry="ai.retry()"
            @cancel="ai.cancel()"
            @resume="ai.resume()"
          >
            AI 도우미가 안 돼도 공고 본문과 요구 역량은 그대로 보여 드려요.
          </AiStatus>
        </template>

        <PostingHelperResult
          v-if="helper"
          :helper="helper"
          :is-busy="isBusy"
          :finished-at="finishedAt"
          @retry="request(true)"
        />
      </div>
    </BaseCard>
  </section>
</template>
