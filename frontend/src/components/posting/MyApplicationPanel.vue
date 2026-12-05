<script setup>
import { computed, reactive, ref, toRefs, watch } from 'vue'
import { toApiError } from '@/api/http'
import {
  APPLICATION_MEMO_MAX,
  APPLICATION_NOTE,
  APPLICATION_STATUSES,
  APPLIED_MAX,
  APPLIED_MIN,
  allowsAppliedAt,
  applicationErrorMessage,
  deleteMyApplication,
  emptyApplicationState,
  formFromApplication,
  getMyApplication,
  isSameAsSaved,
  runDeleteApplication,
  runLoadApplication,
  runSaveApplication,
  saveMyApplication,
  updatedAtText,
} from '@/api/applications'
import { useAuthStore } from '@/stores/auth'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseConfirm from '@/components/base/BaseConfirm.vue'
import BaseInput from '@/components/base/BaseInput.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import BaseTextarea from '@/components/base/BaseTextarea.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-20 사이드의 "내 공고 관리" (JL19). 이 공고에 내가 남기는 지원 상태·지원일·메모를 저장하고 지운다.
// 회원만 쓴다. 비회원에게는 아무것도 그리지 않고 회원 전용 API 도 부르지 않는다(공개 화면 규칙).
// 지원 상태는 이 화면과 S-21 "지원 현황" 탭에만 보여 주고 분석 점수·AI 브리핑에는 쓰지 않는다.
// 한 공고에 지원 상태는 한 건이라 "저장"이 없으면 만들고 있으면 통째로 바꾼다. 값 규칙은 applicationRules.js, 겹친 요청 규칙은
// applicationFlows.js 에 있다. 부모(PostingDetailView)가 :key 를 공고 번호로 주므로 다른 공고로 가면 이 컴포넌트가 새로 만들어진다.
const props = defineProps({
  postingId: { type: [Number, String], required: true },
})

const auth = useAuthStore()
const state = reactive(emptyApplicationState())
const { loading, loadError, saved, saving, deleting, saveError, fieldErrors, deleteError, notice } =
  toRefs(state)
const form = reactive(formFromApplication(null))
const confirmOpen = ref(false)

function load() {
  return runLoadApplication(state, () => getMyApplication(props.postingId), toApiError)
}

// 서버 값(불러오기·저장·삭제 결과)이 바뀌면 입력칸을 그 값으로 맞춘다. 저장이 실패하면 saved 가 그대로라 입력은 지워지지 않는다.
watch(saved, (value) => Object.assign(form, formFromApplication(value)))

watch(
  () => auth.isLoggedIn,
  (loggedIn) => {
    if (loggedIn) load()
  },
  { immediate: true },
)

const hasAppliedAt = computed(() => allowsAppliedAt(form.status))
// 저장한 값이 있고 고친 것이 없으면 다시 저장할 필요가 없다. 저장한 값이 없으면 눌러서 무엇이 빠졌는지 알려 준다.
const unchanged = computed(() => saved.value !== null && isSameAsSaved(form, saved.value))
const appliedAtHint = computed(() => {
  if (hasAppliedAt.value) return ''
  return form.status === 'PLANNED'
    ? '지원 예정 상태에는 지원일을 적지 않아요.'
    : '지원 상태를 먼저 골라 주세요.'
})
const memoCount = computed(() => form.memo.trim().length)
const updatedText = computed(() => updatedAtText(saved.value?.updatedAt))

// 지원 예정(또는 상태 미선택)이 되면 지원일 칸을 비운다(서버도 지원 예정에는 지원일을 받지 않는다).
watch(
  () => form.status,
  (status) => {
    if (!allowsAppliedAt(status)) form.appliedAt = ''
  },
)

// 입력을 고치면 지난 결과 문구와 그 칸의 오류를 지운다
function onEdit(field) {
  state.notice = ''
  state.saveError = ''
  if (field && state.fieldErrors[field]) state.fieldErrors = { ...state.fieldErrors, [field]: '' }
}

function onSave() {
  return runSaveApplication(state, form, {
    send: (payload) => saveMyApplication(props.postingId, payload),
    toError: toApiError,
  })
}

async function onDelete() {
  const done = await runDeleteApplication(state, {
    send: () => deleteMyApplication(props.postingId),
    toError: toApiError,
  })
  if (done) confirmOpen.value = false
}
</script>

<template>
  <BaseCard v-if="auth.isLoggedIn" title="내 공고 관리">
    <div v-if="loading" class="mine__center"><BaseSpinner /></div>

    <LoadError
      v-else-if="loadError"
      :message="applicationErrorMessage(loadError)"
      :request-id="loadError.requestId"
    >
      <BaseButton variant="secondary" size="sm" @click="load">다시 시도</BaseButton>
    </LoadError>

    <form v-else class="mine__form" novalidate @submit.prevent="onSave">
      <p class="mine__note">{{ APPLICATION_NOTE }}</p>

      <p v-if="notice === 'saved'" class="mine__result mine__result--ok" role="status">
        저장했어요.
        <RouterLink :to="{ name: 'ScrapList', query: { tab: 'applications' } }">
          지원 현황 보기
        </RouterLink>
      </p>
      <p v-else-if="notice === 'deleted'" class="mine__result" role="status">지웠어요.</p>

      <BaseSelect
        v-model="form.status"
        label="지원 상태"
        :error="fieldErrors.status"
        :disabled="saving || deleting"
        @change="onEdit('status')"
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
        :hint="appliedAtHint"
        :error="fieldErrors.appliedAt"
        :disabled="!hasAppliedAt || saving || deleting"
        @input="onEdit('appliedAt')"
      />

      <BaseTextarea
        v-model="form.memo"
        label="메모 (선택)"
        rows="4"
        :maxlength="APPLICATION_MEMO_MAX"
        :hint="`${memoCount} / ${APPLICATION_MEMO_MAX}자`"
        :error="fieldErrors.memo"
        :disabled="saving || deleting"
        @input="onEdit('memo')"
      />

      <p v-if="saveError" class="mine__error" role="alert">{{ saveError }}</p>

      <div class="mine__actions">
        <BaseButton type="submit" :loading="saving" :disabled="deleting || unchanged">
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
      <p v-if="updatedText" class="mine__meta">마지막 저장 {{ updatedText }}</p>
    </form>

    <BaseConfirm
      v-model="confirmOpen"
      title="지원 상태 삭제"
      message="이 공고에 남긴 지원 상태와 메모를 삭제할까요?"
      confirm-label="삭제"
      danger
      :loading="deleting"
      :error="deleteError"
      @confirm="onDelete"
    />
  </BaseCard>
</template>

<style scoped>
.mine__center {
  display: flex;
  justify-content: center;
  padding: var(--space-4);
}

.mine__form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.mine__note,
.mine__meta {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.mine__result {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-3);
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-warning-50);
  font-size: var(--font-size-sm);
  color: var(--color-warning-600);
}

.mine__result--ok {
  background: var(--color-success-50);
  color: var(--color-success-600);
}

.mine__error {
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-danger-50);
  color: var(--color-danger-700);
  font-size: var(--font-size-sm);
}

.mine__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-3);
}
</style>
