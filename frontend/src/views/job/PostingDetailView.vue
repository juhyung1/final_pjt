<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fieldErrorMap, toApiError } from '@/api/http'
import {
  careerLabel,
  createScrap,
  getPosting,
  safeUrl,
  SCRAP_NOTE_MAX,
  validateScrap,
} from '@/api/postings'
import { splitRequirements } from '@/api/postingHelper'
import { useAuthStore } from '@/stores/auth'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseModal from '@/components/base/BaseModal.vue'
import ScrapReasonInput from '@/components/posting/ScrapReasonInput.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import BaseTextarea from '@/components/base/BaseTextarea.vue'
import DeadlineBadge from '@/components/posting/DeadlineBadge.vue'
import MyApplicationPanel from '@/components/posting/MyApplicationPanel.vue'
import PostingAiHelper from '@/components/posting/PostingAiHelper.vue'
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

// 필수 · 우대는 2열로, 구분 없음(회사 기술 스택 소개 등 요건인지 우대인지 알 수 없는 것)은 2열 아래 별도 줄로 보여 준다.
const groups = computed(() => splitRequirements(posting.value?.requirements ?? []))
const hasRequirements = computed(() => (posting.value?.requirements?.length ?? 0) > 0)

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
      <div class="layout">
        <div class="main">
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
            <BaseEmpty v-if="!hasRequirements" message="요구 역량을 검수하고 있어요." />
            <div v-else class="reqs">
              <div class="reqs__cols">
                <section class="reqs__col" aria-labelledby="reqs-required">
                  <h3 id="reqs-required" class="reqs__title reqs__title--required">필수</h3>
                  <p v-if="groups.required.length === 0" class="reqs__none">적힌 필수 요건이 없어요.</p>
                  <ul v-else class="reqs__list">
                    <li v-for="req in groups.required" :key="req.id" class="req">
                      <span class="req__name">{{ req.name }}</span>
                      <p v-if="req.quote" class="req__quote">
                        <span class="req__source">출처</span>{{ req.quote }}
                      </p>
                    </li>
                  </ul>
                </section>
                <section class="reqs__col" aria-labelledby="reqs-preferred">
                  <h3 id="reqs-preferred" class="reqs__title reqs__title--preferred">우대</h3>
                  <p v-if="groups.preferred.length === 0" class="reqs__none">적힌 우대 사항이 없어요.</p>
                  <ul v-else class="reqs__list">
                    <li v-for="req in groups.preferred" :key="req.id" class="req">
                      <span class="req__name">{{ req.name }}</span>
                      <p v-if="req.quote" class="req__quote">
                        <span class="req__source">출처</span>{{ req.quote }}
                      </p>
                    </li>
                  </ul>
                </section>
              </div>
              <section
                v-if="groups.unspecified.length"
                class="reqs__other"
                aria-labelledby="reqs-other"
              >
                <h3 id="reqs-other" class="reqs__title">필수·우대 구분이 적히지 않은 기술</h3>
                <ul class="reqs__list">
                  <li v-for="req in groups.unspecified" :key="req.id" class="req">
                    <span class="req__name">{{ req.name }}</span>
                    <p v-if="req.quote" class="req__quote">
                      <span class="req__source">출처</span>{{ req.quote }}
                    </p>
                  </li>
                </ul>
              </section>
            </div>
          </BaseCard>
        </div>

        <!-- 사이드: 위에서 아래로 쌓인다. 모바일에서는 본문 아래로 내려간다. 순서를 바꾸려면 아래 두 줄의 자리만 바꾼다. -->
        <aside class="side" aria-label="공고 도우미">
          <MyApplicationPanel :key="posting.id" :posting-id="posting.id" />
          <PostingAiHelper :posting-id="posting.id" :ready="hasRequirements" />
        </aside>
      </div>
    </template>

    <BaseModal v-model="scrapOpen" title="관심 공고로 저장" :close-on-backdrop="!scrapping">
      <form id="scrap-form" class="form" novalidate @submit.prevent="onScrap">
        <div v-if="scrapError" class="form__error" role="alert">
          <p>{{ scrapError }}</p>
          <p v-if="scrapRequestId" class="form__request-id">문의 번호 {{ scrapRequestId }}</p>
        </div>
        <ScrapReasonInput
          v-model="scrapForm.reason"
          :error="scrapFieldErrors.reason"
          :disabled="scrapping"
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
  max-width: 1040px;
  width: 100%;
  margin-inline: auto;
}

/* 본문 + 오른쪽 사이드. 좁은 화면에서는 사이드가 본문 아래로 내려간다. */
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: var(--space-4);
  align-items: start;
}

.main,
.side {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;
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
  gap: var(--space-5);
}

.reqs__cols {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-5);
}

.reqs__title {
  margin-bottom: var(--space-3);
  padding-bottom: var(--space-2);
  border-bottom: 2px solid var(--color-border-strong);
  font-size: var(--font-size-md);
}

.reqs__title--required {
  border-color: var(--color-primary-700);
  color: var(--color-primary-700);
}

.reqs__title--preferred {
  border-color: var(--color-success-600);
  color: var(--color-success-600);
}

.reqs__none {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.reqs__list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.req__name {
  font-weight: var(--font-weight-medium);
  overflow-wrap: anywhere;
}

.req__quote {
  margin: var(--space-1) 0 0;
  padding: var(--space-1) var(--space-3);
  border-left: 3px solid var(--color-border-strong);
  font-size: var(--font-size-sm);
  color: var(--color-neutral-700);
  overflow-wrap: anywhere;
}

.req__source {
  margin-right: var(--space-2);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-muted);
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

@media (max-width: 900px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 600px) {
  .reqs__cols {
    grid-template-columns: minmax(0, 1fr);
  }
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
