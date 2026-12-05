<script setup lang="ts">
import {
  APPLICATION_MEMO_MAX,
  APPLICATION_NOTE,
  APPLICATION_STATUSES,
  APPLIED_MAX,
  APPLIED_MIN,
  applicationErrorMessage,
} from '@/api/applications'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import ApplicationNotice from './ApplicationNotice.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useMyApplication } from '@/features/posting/composables/useMyApplication'

// S-20 사이드의 "내 공고 관리" (JL19). 이 공고에 내가 남기는 지원 상태·지원일·메모를 저장하고 지운다.
// 회원만 쓴다. 비회원에게는 아무것도 그리지 않고 회원 전용 API 도 부르지 않는다(공개 화면 규칙).
// 지원 상태는 이 화면과 S-21 "지원 현황" 탭에만 보여 주고 분석 점수·AI 브리핑에는 쓰지 않는다.
interface Props {
  postingId: number | string
}

const props = defineProps<Props>()

const app = useMyApplication(() => props.postingId)
const {
  auth,
  loading,
  loadError,
  saved,
  saving,
  deleting,
  saveError,
  fieldErrors,
  deleteError,
  notice,
  form,
  confirmOpen,
} = app
</script>

<template>
  <BaseCard v-if="auth.isLoggedIn" title="내 공고 관리">
    <div v-if="loading" class="flex justify-center p-4"><BaseSpinner /></div>

    <LoadError
      v-else-if="loadError"
      :message="applicationErrorMessage(loadError)"
      :request-id="loadError.requestId"
    >
      <BaseButton variant="secondary" size="sm" @click="app.load">다시 시도</BaseButton>
    </LoadError>

    <form v-else class="flex flex-col gap-4" novalidate @submit.prevent="app.save">
      <p class="text-body-sm text-ink-muted">{{ APPLICATION_NOTE }}</p>

      <ApplicationNotice :notice="notice" />

      <BaseSelect
        v-model="form.status"
        label="지원 상태"
        :error="fieldErrors.status"
        :disabled="saving || deleting"
        @change="app.onEdit('status')"
      >
        <option value="" disabled>상태를 골라 주세요</option>
        <option v-for="s in APPLICATION_STATUSES" :key="s.value" :value="s.value">
          {{ s.label }}
        </option>
      </BaseSelect>

      <BaseInput
        v-model="form.appliedAt"
        label="지원일 (선택)"
        type="date"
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
        rows="4"
        :maxlength="APPLICATION_MEMO_MAX"
        :hint="`${app.memoCount.value} / ${APPLICATION_MEMO_MAX}자`"
        :error="fieldErrors.memo"
        :disabled="saving || deleting"
        @input="app.onEdit('memo')"
      />

      <p
        v-if="saveError"
        class="rounded-row border border-danger-line bg-white px-4 py-3 text-body-sm text-danger-ink"
        role="alert"
      >
        {{ saveError }}
      </p>

      <div class="flex flex-wrap gap-x-3 gap-y-2">
        <BaseButton type="submit" :loading="saving" :disabled="deleting || app.isUnchanged.value">
          저장
        </BaseButton>
        <BaseButton
          v-if="saved"
          variant="secondary"
          :disabled="saving || deleting"
          @click="confirmOpen = true"
        >
          삭제
        </BaseButton>
      </div>
      <p v-if="app.updatedText.value" class="text-body-sm text-ink-muted">
        마지막 저장 {{ app.updatedText.value }}
      </p>
    </form>

    <BaseConfirm
      v-model="confirmOpen"
      title="지원 상태 삭제"
      message="이 공고에 남긴 지원 상태와 메모를 삭제할까요?"
      confirm-label="삭제"
      danger
      :loading="deleting"
      :error="deleteError"
      @confirm="app.remove"
    />
  </BaseCard>
</template>
