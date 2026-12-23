<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  APPLICATION_MEMO_MAX,
  APPLICATION_STATUSES,
  APPLIED_MAX,
  APPLIED_MIN,
  applicationErrorMessage,
} from '@/api/applications'
import BaseDateInput from '@/components/common/BaseDateInput.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseOptionGroup from '@/components/common/BaseOptionGroup.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useToast } from '@/features/notification/composables/useToast'
import { useMyApplication } from '@/features/posting/composables/useMyApplication'
import InterviewScheduleModal from './InterviewScheduleModal.vue'

// S-20 사이드의 "지원 현황" (JL19, 12/22 전 이름은 "내 공고 관리"). 이 공고에 내가 남기는 지원 상태·메모를 저장하고 지운다.
// 회원만 쓴다. 비회원에게는 아무것도 그리지 않고 회원 전용 API 도 부르지 않는다(공개 화면 규칙).
// 저장·삭제 결과는 알림(토스트)으로 보인다. 저장 알림에는 "지원 관리 보기" 버튼이 있다. 실패는 칸 안에 남는다.
// 상태를 "면접"으로 처음 저장하면 면접 일정 만들기 창이 뜬다. 지원 상태는 이 화면과 S-34 "지원 관리"에만 보여 주고 점수·AI 브리핑에는 쓰지 않는다.
// 지원 상태는 버튼 한 줄이고, 고른 뒤에만 지원일·메모·저장이 펼쳐진다(12/23). 지원일(선택)은 날짜 칸이다. 서버 규칙대로 지원 예정이거나 상태를 안 골랐으면 비활성이고, 지원 예정으로 바꾸면 값을 비운다.
interface Props {
  /** 등록 공고 번호. 실시간 공공기관 공고면 주지 않고 livePostingId 를 준다. */
  postingId?: number
  livePostingId?: number
  postingTitle: string
  /** 채용 목록에서 내려간 실시간 공고. 관심 공고 사본도 없으면 지운 뒤 다시 남길 수 없어 삭제 확인창에서 알린다. */
  lastCopy?: boolean
}

const props = defineProps<Props>()

const app = useMyApplication(() =>
  props.livePostingId ? { livePostingId: props.livePostingId } : props.postingId!,
)
const { auth, loading, loadError, saved, saving, deleting, saveError, fieldErrors, form } = app
const { deleteError, confirmOpen } = app
const interviewOpen = ref(false)
const router = useRouter()
const { showToast } = useToast()

function pickStatus(value: string | null) {
  form.status = (value ?? '') as typeof form.status
  app.onEdit('status')
}

async function save() {
  const before = saved.value?.status
  if (!(await app.save())) return
  showToast({
    title: '저장했어요',
    placement: 'content',
    action: {
      label: '지원 관리 보기',
      onClick: () => router.push({ name: 'Schedules' }),
    },
  })
  if (saved.value?.status === 'INTERVIEW' && before !== 'INTERVIEW') interviewOpen.value = true
}

async function remove() {
  if (await app.remove()) showToast({ title: '지웠어요', placement: 'content' })
}
</script>

<template>
  <BaseCard v-if="auth.isLoggedIn" gap="md">
    <template #header>
      <div class="flex items-baseline justify-between gap-3">
        <h2 class="font-heading text-title-sm text-ink">지원 현황</h2>
        <span class="text-xs text-text-muted">나만 볼 수 있어요</span>
      </div>
    </template>

    <!-- 상태를 고르기 전의 버튼 한 줄 높이. 이미 남긴 상태가 있으면 그 아래로 지원일·메모가 펼쳐진다 -->
    <BaseSkeletonArea v-if="loading">
      <BaseSkeleton size-class="h-23.5 min-[390px]:h-11 md:h-8.5" />
    </BaseSkeletonArea>

    <LoadError
      v-else-if="loadError"
      :message="applicationErrorMessage(loadError)"
      :request-id="loadError.requestId"
    >
      <BaseButton variant="secondary" size="sm" @click="app.load">다시 시도</BaseButton>
    </LoadError>

    <form v-else class="flex flex-col gap-4" novalidate @submit.prevent="save">
      <fieldset
        class="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0"
        :disabled="saving || deleting"
      >
        <BaseOptionGroup
          :model-value="form.status || null"
          :options="APPLICATION_STATUSES"
          name="application-status"
          label="지원 상태"
          variant="mini"
          :invalid="Boolean(fieldErrors.status)"
          :described-by="fieldErrors.status ? 'application-status-error' : ''"
          @update:model-value="pickStatus"
        />
        <p
          v-if="fieldErrors.status"
          id="application-status-error"
          class="text-xs text-danger-ink"
          role="alert"
        >
          {{ fieldErrors.status }}
        </p>
      </fieldset>

      <!-- 상태를 고른 뒤에만 나머지 칸이 펼쳐진다 -->
      <template v-if="form.status">
        <BaseDateInput
          v-model="form.appliedAt"
          label="지원일 (선택)"
          :min="APPLIED_MIN"
          :max="APPLIED_MAX"
          :hint="app.appliedAtHint.value"
          :error="fieldErrors.appliedAt"
          :disabled="!app.hasAppliedAt.value || saving || deleting"
          @input="app.onEdit('appliedAt')"
        />

        <BaseTextarea
          v-model="form.memo"
          label="메모 (선택)"
          rows="3"
          placeholder="메모를 적어 주세요"
          :maxlength="APPLICATION_MEMO_MAX"
          :counter="APPLICATION_MEMO_MAX"
          :error="fieldErrors.memo"
          :disabled="saving || deleting"
          @input="app.onEdit('memo')"
        />

        <p
          v-if="saveError"
          class="rounded-row border border-danger-line bg-white px-4 py-3 text-sm text-danger-ink"
          role="alert"
        >
          {{ saveError }}
        </p>

        <div class="flex items-center justify-between gap-3">
          <BaseButton
            v-if="saved"
            variant="ghost"
            :disabled="saving || deleting"
            @click="confirmOpen = true"
          >
            관리 기록 삭제
          </BaseButton>
          <BaseButton
            class="ml-auto"
            type="submit"
            :loading="saving"
            loading-text="저장 중"
            :disabled="deleting || app.isUnchanged.value"
          >
            저장
          </BaseButton>
        </div>
        <p class="text-xs text-text-muted">
          <template v-if="app.updatedText.value">{{ app.updatedText.value }} 저장 · </template>지원
          상태는 지원 관리에도 보여요
        </p>
      </template>
    </form>

    <BaseConfirm
      v-model="confirmOpen"
      title="지원 상태 삭제"
      :message="
        lastCopy
          ? '지금 채용 목록에 없는 공고예요. 관심 공고로 저장해 두지 않았다면 지운 뒤 다시 남길 수 없어요. 삭제할까요?'
          : '이 공고에 남긴 지원 상태와 메모를 삭제할까요?'
      "
      confirm-label="삭제"
      danger
      :loading="deleting"
      loading-text="삭제 중"
      :error="deleteError"
      @confirm="remove"
    />
    <InterviewScheduleModal
      v-model="interviewOpen"
      :posting-id="postingId"
      :live-posting-id="livePostingId"
      :posting-title="postingTitle"
    />
  </BaseCard>
</template>
