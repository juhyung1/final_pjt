<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import {
  COMPETENCY_LEVELS,
  EXPERIENCE_TYPES,
  createExperience,
  getExperience,
  listCompetencies,
  updateExperience,
  validateExperience,
} from '@/api/experiences'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseInput from '@/components/base/BaseInput.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import BaseTextarea from '@/components/base/BaseTextarea.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-07 경험 기록 작성·수정. /experiences/new 는 작성, /experiences/:id/edit 는 수정.
const route = useRoute()
const router = useRouter()

const editId = computed(() => (route.params.id ? String(route.params.id) : null))
const isEdit = computed(() => editId.value !== null)

const FIELD_NAMES = ['doneDate', 'type', 'task', 'outputLink']

function todayString() {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const form = reactive({
  doneDate: todayString(),
  type: '',
  task: '',
  outputLink: '',
  competencies: [], // [{ competencyId, name, level }]
})

const loading = ref(false) // 수정할 기록을 불러오는 중
const loadError = ref(null)
const submitting = ref(false)
const fieldErrors = ref({}) // { doneDate, type, task, outputLink, competencies } → 사유 문자열
const formError = ref('')
const formRequestId = ref(null)
const formRef = ref(null)

// --- 입력 오류 ---
function clearError(field) {
  if (fieldErrors.value[field]) fieldErrors.value = { ...fieldErrors.value, [field]: '' }
}

// 서버·클라이언트 fieldErrors([{ field, reason }])를 입력칸별 문구로 바꾼다.
// competencies, competencies[0].level 같은 이름은 모두 태그 영역 아래에 모은다.
// 칸에 못 붙이는 오류는 폼 위 문구로 보낸다.
function applyFieldErrors(list) {
  const next = {}
  const loose = []
  for (const { field, reason } of list) {
    if (FIELD_NAMES.includes(field)) next[field] = next[field] ?? reason
    else if (
      field === 'competencies' ||
      field.startsWith('competencies[') ||
      field.startsWith('competencies.')
    )
      next.competencies = next.competencies ? `${next.competencies} ${reason}` : reason
    else loose.push(`${field}: ${reason}`)
  }
  fieldErrors.value = next
  return loose
}

async function focusFirstInvalid() {
  await nextTick()
  const form = formRef.value
  // 태그 영역 오류는 입력칸이 아니라서 역량 검색칸으로 포커스를 옮긴다.
  const target =
    form?.querySelector('[aria-invalid="true"]') ??
    (fieldErrors.value.competencies ? form?.querySelector('.tags__search input') : null)
  target?.focus()
}

// --- 불러오기(수정) · 초기화 ---
function resetForm() {
  form.doneDate = todayString()
  form.type = ''
  form.task = ''
  form.outputLink = ''
  form.competencies = []
  fieldErrors.value = {}
  formError.value = ''
  formRequestId.value = null
  loadError.value = null
}

// 불러오는 중에 다른 기록(또는 새 작성)으로 바뀌면 늦게 온 이전 응답은 버린다.
// 그래야 B 기록 폼에 A 기록 값이 채워져 B 로 저장되는 일이 없다.
let requestSeq = 0
async function init() {
  const seq = ++requestSeq
  resetForm()
  loading.value = false
  if (!isEdit.value) return
  loading.value = true
  try {
    const record = await getExperience(editId.value)
    if (seq !== requestSeq) return
    form.doneDate = record.doneDate
    form.type = record.type
    form.task = record.task
    form.outputLink = record.outputLink ?? ''
    form.competencies = record.competencies.map((t) => ({ ...t }))
  } catch (e) {
    if (seq !== requestSeq) return
    const err = toApiError(e)
    if (err.status === 403) router.push('/')
    else loadError.value = err
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

// 저장하고 S-08 로 옮기는 동안에도 :id 가 바뀌어 보이므로, 이 화면의 라우트일 때만 불러온다.
watch(
  () => [route.name, route.params.id],
  () => {
    if (route.name === 'ExperienceNew' || route.name === 'ExperienceEdit') init()
  },
  { immediate: true },
)

// --- 역량 태그: 검색해서 추가 ---
const search = ref('')
const suggestions = ref([])
const searching = ref(false)
const searchError = ref('')

let searchSeq = 0
let searchTimer = null

async function fetchSuggestions() {
  const seq = ++searchSeq
  searching.value = true
  try {
    const rows = await listCompetencies({ keyword: search.value.trim() })
    if (seq !== searchSeq) return
    suggestions.value = rows
    searchError.value = ''
  } catch (e) {
    if (seq !== searchSeq) return
    searchError.value = toApiError(e).message
  } finally {
    if (seq === searchSeq) searching.value = false
  }
}

watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(fetchSuggestions, 250)
})
onMounted(fetchSuggestions)
onBeforeUnmount(() => clearTimeout(searchTimer))

const availableSuggestions = computed(() =>
  suggestions.value.filter((c) => !form.competencies.some((t) => t.competencyId === c.id)),
)

function addTag(competency) {
  if (form.competencies.some((t) => t.competencyId === competency.id)) return
  form.competencies.push({ competencyId: competency.id, name: competency.name, level: null })
  clearError('competencies')
}

function addFirstSuggestion() {
  const first = availableSuggestions.value[0]
  if (first) addTag(first)
}

function removeTag(index) {
  form.competencies.splice(index, 1)
  clearError('competencies')
}

// --- 저장 ---
function buildPayload() {
  return {
    doneDate: form.doneDate,
    type: form.type,
    task: form.task.trim(),
    outputLink: form.outputLink.trim() || null,
    competencies: form.competencies.map((t) => ({ competencyId: t.competencyId, level: t.level })),
  }
}

async function onSubmit() {
  if (submitting.value) return
  formError.value = ''
  formRequestId.value = null

  const payload = buildPayload()
  const problems = validateExperience(payload)
  if (problems.length) {
    applyFieldErrors(problems)
    formError.value = '입력한 내용을 확인해 주세요.'
    focusFirstInvalid()
    return
  }
  fieldErrors.value = {}

  submitting.value = true
  try {
    if (isEdit.value) {
      await updateExperience(editId.value, payload)
      // 수정하면 관련 분석이 오래된 것으로 바뀐다. S-08 이 query.updated 를 보고 안내한다.
      await router.replace({
        name: 'ExperienceDetail',
        params: { id: editId.value },
        query: { updated: '1' },
      })
    } else {
      const { id } = await createExperience(payload)
      // S-08 이 query.checkin=new 를 보고 1분 체크인(S-09)을 연다.
      await router.replace({
        name: 'ExperienceDetail',
        params: { id },
        query: { checkin: 'new' },
      })
    }
  } catch (e) {
    onSaveError(toApiError(e))
  } finally {
    submitting.value = false
  }
}

function onSaveError(err) {
  if (err.status === 403) {
    router.push('/')
    return
  }
  if (err.status === 404 && isEdit.value) {
    loadError.value = err
    return
  }
  const loose = applyFieldErrors(err.fieldErrors)
  if (err.status === 400 && err.fieldErrors.length && loose.length === 0) {
    formError.value = '입력한 내용을 확인해 주세요.'
  } else {
    formError.value = [err.message, ...loose].join(' ')
  }
  formRequestId.value = err.requestId
  focusFirstInvalid()
}

function onCancel() {
  if (window.history.state?.back) router.back()
  else if (isEdit.value) router.push({ name: 'ExperienceDetail', params: { id: editId.value } })
  else router.push({ name: 'ExperienceList' })
}
</script>

<template>
  <div class="page">
    <header class="page__head">
      <h1>{{ isEdit ? '경험 기록 수정' : '경험 기록 작성' }}</h1>
    </header>

    <div v-if="loading" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="loadError"
      :message="loadError.status === 404 ? '기록을 찾을 수 없어요.' : loadError.message"
      :request-id="loadError.requestId"
    >
      <BaseButton v-if="loadError.status !== 404" variant="secondary" @click="init">
        다시 시도
      </BaseButton>
      <BaseButton variant="secondary" @click="router.push({ name: 'ExperienceList' })">
        목록으로
      </BaseButton>
    </LoadError>

    <BaseCard v-else as="div">
      <form ref="formRef" class="form" novalidate @submit.prevent="onSubmit">
        <div v-if="formError" class="form__error" role="alert">
          <p>{{ formError }}</p>
          <p v-if="formRequestId" class="form__request-id">문의 번호 {{ formRequestId }}</p>
        </div>

        <div class="form__row">
          <BaseInput
            v-model="form.doneDate"
            label="날짜"
            type="date"
            required
            :error="fieldErrors.doneDate"
            @input="clearError('doneDate')"
          />
          <BaseSelect
            v-model="form.type"
            label="종류"
            required
            :error="fieldErrors.type"
            @change="clearError('type')"
          >
            <option value="" disabled>선택</option>
            <option v-for="t in EXPERIENCE_TYPES" :key="t.value" :value="t.value">
              {{ t.label }}
            </option>
          </BaseSelect>
        </div>

        <BaseTextarea
          v-model="form.task"
          label="한 일"
          rows="5"
          required
          hint="무엇을 어떻게 했는지 내가 한 일을 적어요."
          :error="fieldErrors.task"
          @input="clearError('task')"
        />

        <BaseInput
          v-model="form.outputLink"
          label="결과물 링크"
          type="url"
          inputmode="url"
          placeholder="https://"
          hint="선택 사항이에요. 저장소·문서·발표 자료 주소를 넣을 수 있어요."
          :error="fieldErrors.outputLink"
          @input="clearError('outputLink')"
        />

        <fieldset class="tags">
          <legend class="tags__legend">
            역량 태그<span class="tags__required" aria-hidden="true"> *</span>
            <span class="tags__legend-hint">1개 이상</span>
          </legend>

          <ul v-if="form.competencies.length" class="tags__selected">
            <li v-for="(tag, index) in form.competencies" :key="tag.competencyId" class="tag-row">
              <span class="tag-row__name">{{ tag.name }}</span>
              <div class="tag-row__levels" role="radiogroup" :aria-label="`${tag.name} 수준`">
                <label v-for="level in COMPETENCY_LEVELS" :key="level.value" class="level">
                  <input
                    v-model="tag.level"
                    class="level__input"
                    type="radio"
                    :name="`level-${tag.competencyId}`"
                    :value="level.value"
                    @change="clearError('competencies')"
                  />
                  <span>{{ level.label }}</span>
                </label>
              </div>
              <BaseButton
                variant="ghost"
                size="sm"
                :aria-label="`${tag.name} 태그 빼기`"
                @click="removeTag(index)"
              >
                빼기
              </BaseButton>
            </li>
          </ul>

          <div class="tags__search">
            <BaseInput
              v-model="search"
              label="역량 검색"
              type="search"
              placeholder="예: SQL"
              autocomplete="off"
              hint="누르면 태그로 추가돼요. Enter 로 첫 번째 결과를 추가할 수도 있어요."
              @keydown.enter.prevent="addFirstSuggestion"
            />
            <p v-if="searchError" class="tags__message tags__message--error" role="alert">
              {{ searchError }}
              <BaseButton variant="ghost" size="sm" @click="fetchSuggestions">다시 시도</BaseButton>
            </p>
            <p v-else-if="searching && !suggestions.length" class="tags__message">
              <BaseSpinner size="sm" /> 불러오는 중이에요.
            </p>
            <p v-else-if="!availableSuggestions.length" class="tags__message">
              추가할 수 있는 역량이 없어요.
            </p>
            <ul v-else class="tags__suggest" aria-label="역량 검색 결과">
              <li v-for="c in availableSuggestions" :key="c.id">
                <button type="button" class="chip" @click="addTag(c)">+ {{ c.name }}</button>
              </li>
            </ul>
          </div>

          <p v-if="fieldErrors.competencies" class="tags__error" role="alert">
            {{ fieldErrors.competencies }}
          </p>
        </fieldset>

        <p v-if="isEdit" class="form__notice">
          저장하면 이 기록으로 만든 분석이 오래된 것으로 바뀌어요.
        </p>

        <div class="form__actions">
          <BaseButton variant="secondary" :disabled="submitting" @click="onCancel">취소</BaseButton>
          <BaseButton type="submit" :loading="submitting">저장하기</BaseButton>
        </div>
      </form>
    </BaseCard>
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

.form {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.form__row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3);
}

.form__error {
  padding: var(--space-3) var(--space-4);
  background: var(--color-danger-50);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  color: var(--color-danger-700);
}

.form__request-id {
  font-size: var(--font-size-xs);
}

.form__notice {
  padding: var(--space-3) var(--space-4);
  background: var(--color-warning-50);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  color: var(--color-warning-600);
}

.form__actions {
  display: flex;
  justify-content: space-between;
  gap: var(--space-3);
}

.tags {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.tags__legend {
  padding: 0;
  margin-bottom: var(--space-2);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.tags__required {
  color: var(--color-danger-600);
}

.tags__legend-hint {
  margin-left: var(--space-2);
  font-weight: var(--font-weight-regular);
  color: var(--color-text-muted);
}

.tags__selected {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-4);
  padding: var(--space-2) var(--space-3);
  background: var(--color-primary-50);
  border-radius: var(--radius-md);
}

.tag-row__name {
  flex: 1 1 8rem;
  min-width: 0;
  font-weight: var(--font-weight-medium);
  color: var(--color-primary-700);
}

.tag-row__levels {
  display: flex;
  gap: var(--space-4);
}

.level {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--control-height);
  font-size: var(--font-size-sm);
  cursor: pointer;
}

.level__input {
  accent-color: var(--color-primary-600);
}

.tags__search {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.tags__message {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.tags__message--error {
  color: var(--color-danger-600);
}

.tags__suggest {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  max-height: calc(var(--space-16) * 2);
  overflow-y: auto;
}

.chip {
  min-height: 32px;
  padding: var(--space-1) var(--space-3);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-full);
  font-size: var(--font-size-sm);
}

.chip:hover {
  background: var(--color-primary-50);
  border-color: var(--color-primary-500);
}

.tags__error {
  font-size: var(--font-size-sm);
  color: var(--color-danger-600);
}

@media (max-width: 480px) {
  .form__row {
    grid-template-columns: minmax(0, 1fr);
  }

  .form__actions > * {
    flex: 1;
  }
}
</style>
