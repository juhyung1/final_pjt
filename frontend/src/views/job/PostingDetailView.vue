<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fieldErrorMap, toApiError } from '@/api/http'
import {
  careerLabel,
  createScrap,
  getPosting,
  REQUIREMENT_TYPES,
  requirementTypeLabel,
  safeUrl,
  SCRAP_NOTE_MAX,
  SCRAP_REASON_MAX,
  validateScrap,
} from '@/api/postings'
import { useAuthStore } from '@/stores/auth'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseInput from '@/components/base/BaseInput.vue'
import BaseModal from '@/components/base/BaseModal.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import BaseTextarea from '@/components/base/BaseTextarea.vue'
import DeadlineBadge from '@/components/posting/DeadlineBadge.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-20 공고 상세. 공개 화면이라 비회원도 본다. 스크랩(관심 공고 저장)만 회원 전용이라
// 비회원이 누르면 로그인 화면으로 보낸다(로그인하면 이 공고로 돌아온다).
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const id = computed(() => String(route.params.id))
const posting = ref(null)
const loading = ref(false)
const error = ref(null)

let requestSeq = 0
async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = null
  // 다른 공고로 바뀌면 이전 공고와 저장 결과를 바로 지운다. 화면과 저장 대상이 어긋나지 않게 한다.
  if (posting.value && String(posting.value.id) !== id.value) {
    posting.value = null
    scrapOpen.value = false
    scrapResult.value = null
  }
  try {
    const data = await getPosting(id.value)
    if (seq !== requestSeq) return
    posting.value = data
  } catch (e) {
    if (seq !== requestSeq) return
    posting.value = null
    error.value = toApiError(e)
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

watch(
  id,
  () => {
    if (route.name === 'PostingDetail') load()
  },
  { immediate: true },
)

const link = computed(() => safeUrl(posting.value?.sourceUrl))

// 필수 → 우대 → 구분 없음 순으로 보여 준다.
const requirements = computed(() => {
  const order = REQUIREMENT_TYPES.map((t) => t.value)
  const rank = (type) => {
    const i = order.indexOf(type)
    return i === -1 ? order.length : i
  }
  return [...(posting.value?.requirements ?? [])].sort(
    (a, b) => rank(a.requirementType) - rank(b.requirementType),
  )
})

const expiresText = computed(() => {
  const date = posting.value?.expiresAt
  return typeof date === 'string' ? `마감일 ${date.slice(0, 10)}` : '마감일 없음 (상시 채용)'
})

// --- 관심 공고 저장 ---
const scrapOpen = ref(false)
const scrapForm = reactive({ reason: '', note: '' })
const scrapFieldErrors = ref({})
const scrapError = ref('')
const scrapRequestId = ref(null)
const scrapping = ref(false)
// 저장 결과: null | 'saved' | 'duplicate'. 화면 위에 한 줄로 알린다.
const scrapResult = ref(null)

function askScrap() {
  if (!auth.isLoggedIn) {
    router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  scrapForm.reason = ''
  scrapForm.note = ''
  scrapFieldErrors.value = {}
  scrapError.value = ''
  scrapRequestId.value = null
  scrapOpen.value = true
}

async function onScrap() {
  if (scrapping.value || !posting.value) return
  scrapError.value = ''
  scrapRequestId.value = null
  const payload = {
    postingId: posting.value.id,
    reason: scrapForm.reason.trim(),
    note: scrapForm.note.trim(),
  }
  const problems = validateScrap(payload)
  if (problems.length) {
    scrapFieldErrors.value = fieldErrorMap(problems)
    scrapError.value = '입력한 내용을 확인해 주세요.'
    return
  }
  scrapFieldErrors.value = {}

  scrapping.value = true
  const targetId = posting.value.id
  try {
    await createScrap({ ...payload, note: payload.note || null })
    scrapOpen.value = false
    if (posting.value?.id === targetId) scrapResult.value = 'saved'
  } catch (e) {
    const err = toApiError(e)
    if (err.status === 409) {
      // 이미 저장한 공고다. 모달은 닫고 위쪽에 알린다.
      scrapOpen.value = false
      if (posting.value?.id === targetId) scrapResult.value = 'duplicate'
    } else if (err.status === 403) {
      router.push('/')
    } else {
      scrapRequestId.value = err.requestId
      scrapFieldErrors.value = fieldErrorMap(err.fieldErrors)
      const loose = err.fieldErrors.filter((f) => !['reason', 'note'].includes(f.field))
      scrapError.value =
        err.status === 400 && err.fieldErrors.length && loose.length === 0
          ? '입력한 내용을 확인해 주세요.'
          : [err.message, ...loose.map((f) => f.reason)].join(' ')
    }
  } finally {
    scrapping.value = false
  }
}
</script>

<template>
  <div class="page">
    <nav aria-label="이동">
      <RouterLink :to="{ name: 'PostingList' }">← 공고 검색</RouterLink>
    </nav>

    <div v-if="loading && !posting" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="error"
      :message="error.status === 404 ? '공고를 찾을 수 없어요.' : error.message"
      :request-id="error.requestId"
    >
      <BaseButton v-if="error.status !== 404" variant="secondary" @click="load">
        다시 시도
      </BaseButton>
      <BaseButton variant="secondary" @click="router.push({ name: 'PostingList' })">
        공고 검색으로
      </BaseButton>
    </LoadError>

    <template v-else-if="posting">
      <header class="head">
        <p class="head__company">{{ posting.company }}</p>
        <h1 class="head__title">{{ posting.title }}</h1>
        <p class="head__meta">
          <RouterLink
            v-if="posting.jobRoleId"
            :to="{ name: 'JobDetail', params: { id: posting.jobRoleId } }"
          >
            {{ posting.jobRoleName || '직무 보기' }}
          </RouterLink>
          <span>{{ careerLabel(posting.careerCondition) }}</span>
          <span>{{ expiresText }}</span>
          <DeadlineBadge :end-date="posting.expiresAt" :expired="posting.expired" />
        </p>
      </header>

      <p v-if="scrapResult === 'saved'" class="notice notice--ok" role="status">
        관심 공고에 저장했어요.
        <RouterLink :to="{ name: 'ScrapList' }">관심 공고 보기</RouterLink>
      </p>
      <p v-else-if="scrapResult === 'duplicate'" class="notice" role="status">
        이미 저장한 공고예요.
        <RouterLink :to="{ name: 'ScrapList' }">관심 공고 보기</RouterLink>
      </p>

      <div class="actions">
        <BaseButton :disabled="scrapResult === 'saved'" @click="askScrap">
          {{ scrapResult === 'saved' ? '저장했어요' : '관심 공고 저장' }}
        </BaseButton>
        <BaseButton
          v-if="posting.jobRoleId"
          variant="secondary"
          @click="router.push({ name: 'JobGap', params: { id: posting.jobRoleId } })"
        >
          경험 공백 보기
        </BaseButton>
        <a
          v-if="link"
          class="actions__source"
          :href="link"
          target="_blank"
          rel="noopener noreferrer"
        >
          원문 보기<span class="sr-only"> (새 탭에서 열려요)</span> ↗
        </a>
      </div>
      <p v-if="!auth.isLoggedIn" class="hint">로그인하면 관심 공고로 저장할 수 있어요.</p>

      <BaseCard v-if="posting.body" title="공고 본문">
        <p class="body">{{ posting.body }}</p>
      </BaseCard>

      <BaseCard title="요구 역량">
        <BaseEmpty v-if="requirements.length === 0" message="요구 역량을 검수하고 있어요." />
        <ul v-else class="reqs">
          <li v-for="req in requirements" :key="req.id" class="req">
            <p class="req__head">
              <span class="req__name">{{ req.name }}</span>
              <span class="req__type" :class="`req__type--${req.requirementType.toLowerCase()}`">
                {{ requirementTypeLabel(req.requirementType) }}
              </span>
            </p>
            <blockquote v-if="req.quote" class="req__quote">{{ req.quote }}</blockquote>
          </li>
        </ul>
      </BaseCard>
    </template>

    <BaseModal v-model="scrapOpen" title="관심 공고로 저장" :close-on-backdrop="!scrapping">
      <form id="scrap-form" class="form" novalidate @submit.prevent="onScrap">
        <div v-if="scrapError" class="form__error" role="alert">
          <p>{{ scrapError }}</p>
          <p v-if="scrapRequestId" class="form__request-id">문의 번호 {{ scrapRequestId }}</p>
        </div>
        <BaseInput
          v-model="scrapForm.reason"
          label="저장 이유"
          required
          :maxlength="SCRAP_REASON_MAX"
          :error="scrapFieldErrors.reason"
          hint="예: 지원해 보고 싶어요, 필요한 기술을 확인하려고요"
        />
        <BaseTextarea
          v-model="scrapForm.note"
          label="메모 (선택)"
          rows="3"
          :maxlength="SCRAP_NOTE_MAX"
          :error="scrapFieldErrors.note"
        />
      </form>
      <template #footer>
        <BaseButton variant="secondary" :disabled="scrapping" @click="scrapOpen = false">
          취소
        </BaseButton>
        <BaseButton type="submit" form="scrap-form" :loading="scrapping">저장하기</BaseButton>
      </template>
    </BaseModal>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  max-width: 720px;
  width: 100%;
  margin-inline: auto;
}

.page__center {
  display: flex;
  justify-content: center;
  padding: var(--space-10);
}

.head__company {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-muted);
}

.head__title {
  margin-top: var(--space-1);
  font-size: var(--font-size-xl);
  overflow-wrap: anywhere;
}

.head__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-3);
  margin-top: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.notice {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-3);
  padding: var(--space-3) var(--space-4);
  background: var(--color-warning-50);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  color: var(--color-warning-600);
}

.notice--ok {
  background: var(--color-success-50);
  color: var(--color-success-600);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
}

.actions__source {
  display: inline-flex;
  align-items: center;
  min-height: var(--control-height);
}

.hint {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.body {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.6;
}

.reqs {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.req__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.req__name {
  font-weight: var(--font-weight-medium);
  overflow-wrap: anywhere;
}

.req__type {
  padding: 2px var(--space-2);
  border-radius: var(--radius-full);
  background: var(--color-neutral-100);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  color: var(--color-neutral-700);
}

.req__type--required {
  background: var(--color-primary-50);
  color: var(--color-primary-700);
}

.req__type--preferred {
  background: var(--color-success-50);
  color: var(--color-success-600);
}

.req__quote {
  margin: var(--space-2) 0 0;
  padding: var(--space-2) var(--space-3);
  border-left: 3px solid var(--color-border-strong);
  font-size: var(--font-size-sm);
  color: var(--color-neutral-700);
  overflow-wrap: anywhere;
}

.form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.form__error {
  padding: var(--space-3);
  background: var(--color-danger-50);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  color: var(--color-danger-600);
}

.form__request-id {
  font-size: var(--font-size-xs);
}

@media (max-width: 480px) {
  .actions > * {
    flex: 1 1 100%;
  }

  .actions__source {
    justify-content: center;
  }
}
</style>
