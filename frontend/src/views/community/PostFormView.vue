<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fieldErrorMap, toApiError } from '@/api/http'
import { getExperiment, listExperiments } from '@/api/experiments'
import { listJobRoles } from '@/api/jobRoles'
import {
  BODY_MAX,
  BOARD_TYPES,
  DEFAULT_BOARD,
  POST_ERROR_FIELDS,
  RETRO_PARTS,
  TITLE_MAX,
  appendToBody,
  buildRetroText,
  createPost,
  getPost,
  isBoardType,
  retroParts,
  suggestTitle,
  updatePost,
  validatePost,
} from '@/api/posts'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseInput from '@/components/base/BaseInput.vue'
import BaseModal from '@/components/base/BaseModal.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import BaseTextarea from '@/components/base/BaseTextarea.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-25 게시글 작성·수정 (회원, 후기 부분은 유예린 공동).
// /community/new?board=&experimentId= 로 열면 그 게시판·실험을 미리 고른다. 회고 화면(S-15)의 "후기 공유하기"가 이 주소로 온다.
// 실험은 후기(REVIEW)에서만, 내가 회고까지 마친(COMPLETED) 실험만 연결한다(서버 규칙과 같음).
// "회고에서 불러오기"(JL14): 연결한 실험의 회고 중 공개할 칸을 미리 보고 골라 본문 끝에 붙인다. 결과물 링크는 옮기지 않는다.
const route = useRoute()
const router = useRouter()

const editId = computed(() => (route.name === 'PostEdit' ? route.params.id : null))
const isEdit = computed(() => editId.value !== null)
const one = (v) => (Array.isArray(v) ? (v[0] ?? '') : (v ?? ''))

const form = ref({
  boardType: DEFAULT_BOARD,
  jobRoleId: '',
  experimentId: '',
  title: '',
  body: '',
  anonymous: false,
})
const errors = ref({})
const formError = ref('')
const saving = ref(false)

const loading = ref(false)
const loadError = ref(null)
const notEditable = ref(false)

const isReview = computed(() => form.value.boardType === 'REVIEW')

// --- 선택지: 직무, 회고를 마친 내 실험 ---
const roles = ref([])
const experiments = ref([])
const experimentsLoaded = ref(false)
onMounted(async () => {
  try {
    roles.value = await listJobRoles()
  } catch {
    formError.value = '직무 목록을 불러오지 못했어요. 새로고침해 주세요.'
  }
})

async function loadExperiments() {
  if (experimentsLoaded.value) return
  try {
    const data = await listExperiments({ status: 'COMPLETED', size: 50 })
    experiments.value = data.content
  } catch {
    // 실험 목록을 못 받아도 글은 쓸 수 있다. 연결 선택칸만 비어 있다.
  } finally {
    experimentsLoaded.value = true
  }
}
watch(isReview, (review) => review && loadExperiments(), { immediate: true })

// 실험을 고르면 직무가 비어 있을 때 그 실험의 직무로 채운다.
function onExperimentChange(value) {
  form.value.experimentId = String(value)
  const exp = experiments.value.find((e) => String(e.id) === String(value))
  if (exp && !form.value.jobRoleId && exp.jobRoleId) form.value.jobRoleId = String(exp.jobRoleId)
}

// 지금 연결된 실험이 선택지(최근 50개)에 없을 때도 선택칸에 보이게 한다.
const experimentOptions = computed(() => {
  const list = experiments.value.map((e) => ({ value: String(e.id), label: e.task }))
  const current = form.value.experimentId
  if (current && !list.some((o) => o.value === current)) list.unshift({ value: current, label: `실험 #${current}` })
  return list
})

// --- 처음 값: 수정이면 글을 불러오고, 작성이면 쿼리를 쓴다 ---
// 뒤로·앞으로 가기로 다른 글의 수정 화면으로 옮기면 Vue Router 가 이 화면을 다시 쓰고 init 이 겹쳐 돈다.
// 부를 때마다 번호를 올리고, 응답이 왔을 때 번호가 바뀌었으면 버린다(늦게 온 이전 글이 폼을 덮지 않게).
let initSeq = 0
async function init() {
  const seq = ++initSeq
  const current = () => seq === initSeq
  errors.value = {}
  formError.value = ''
  loadError.value = null
  notEditable.value = false
  if (!isEdit.value) {
    loading.value = false
    const board = one(route.query.board)
    const experimentId = /^\d+$/.test(one(route.query.experimentId)) ? one(route.query.experimentId) : ''
    form.value = {
      boardType: experimentId ? 'REVIEW' : isBoardType(board) ? board : DEFAULT_BOARD,
      jobRoleId: '',
      experimentId,
      title: '',
      body: '',
      anonymous: false,
    }
    if (experimentId) {
      await loadExperiments()
      if (current()) onExperimentChange(experimentId)
    }
    return
  }
  loading.value = true
  try {
    const post = await getPost(editId.value)
    if (!current()) return
    // 수정은 작성자만. 서버도 403 으로 막지만 화면은 처음부터 열지 않는다(화면설계서 S-25).
    if (!post.mine) {
      notEditable.value = true
      return
    }
    form.value = {
      boardType: post.boardType,
      jobRoleId: post.jobRoleId ? String(post.jobRoleId) : '',
      experimentId: post.experimentId ? String(post.experimentId) : '',
      title: post.title,
      body: post.body,
      anonymous: post.anonymous,
    }
  } catch (e) {
    if (!current()) return
    const err = toApiError(e)
    if (err.status === 404) notEditable.value = true
    else loadError.value = err
  } finally {
    if (current()) loading.value = false
  }
}
watch(() => [route.name, route.params.id], init, { immediate: true })

// --- 저장 ---
// 저장 응답도 보낼 때의 initSeq 와 비교한다. 저장 중 다른 글 수정 화면으로 옮기거나 화면을 떠났으면
// 이동·오류 표시를 하지 않는다(B 에 쓰던 내용을 A 상세로 끌고 가 버리지 않게).
onBeforeUnmount(() => {
  initSeq++
})

async function submit() {
  const mySeq = initSeq
  formError.value = ''
  errors.value = validatePost(form.value)
  if (Object.keys(errors.value).length) return
  saving.value = true
  try {
    const saved = isEdit.value ? await updatePost(editId.value, form.value) : await createPost(form.value)
    if (mySeq !== initSeq) return
    router.push({ name: 'PostDetail', params: { id: saved.id } })
  } catch (e) {
    if (mySeq !== initSeq) return
    const err = toApiError(e)
    // 400 은 입력 아래에 보인다. 서버 코드로 칸을 찾고, 검증 오류는 fieldErrors 로 찾는다.
    const field = POST_ERROR_FIELDS[err.code]
    if (field) errors.value = { [field]: err.message }
    else if (err.fieldErrors.length) errors.value = fieldErrorMap(err.fieldErrors)
    else if (err.code === 'NOT_AUTHOR') formError.value = '작성자만 고칠 수 있어요.'
    else if (err.code === 'POST_NOT_FOUND') formError.value = '글을 찾을 수 없어요. 이미 지워졌을 수 있어요.'
    else formError.value = err.message
  } finally {
    saving.value = false
  }
}

// --- 회고에서 불러오기 (JL14) ---
const importOpen = ref(false)
const importLoading = ref(false)
const importError = ref('')
const importExperiment = ref(null)
const importPicks = ref([])
const importParts = computed(() => retroParts(importExperiment.value))
const importChoices = computed(() => RETRO_PARTS.filter((p) => importParts.value[p.key]))
const importPreview = computed(() => buildRetroText(importExperiment.value, importPicks.value))

// 창을 닫거나 다시 열거나, 주소·연결 실험이 바뀌면 importSeq 를 올려 받던 응답을 버린다.
// (실험 A 를 불러오다 취소하고 B 로 다시 열었을 때, 늦게 온 A 회고가 B 미리보기를 덮지 않게)
let importSeq = 0
watch(importOpen, (open) => {
  if (!open) importSeq++
})
watch(
  () => [route.fullPath, form.value.experimentId],
  () => {
    importOpen.value = false
  },
)

async function openImport() {
  const mySeq = ++importSeq
  const experimentId = form.value.experimentId
  importOpen.value = true
  importError.value = ''
  importExperiment.value = null
  importLoading.value = true
  try {
    const exp = await getExperiment(experimentId)
    if (mySeq !== importSeq) return
    if (!exp.retrospective) {
      importError.value = '이 실험에는 회고가 없어요.'
      return
    }
    importExperiment.value = exp
    importPicks.value = RETRO_PARTS.filter((p) => p.defaultOn && retroParts(exp)[p.key]).map((p) => p.key)
  } catch (e) {
    if (mySeq !== importSeq) return
    importError.value = toApiError(e).message
  } finally {
    if (mySeq === importSeq) importLoading.value = false
  }
}

function applyImport() {
  // 미리보기가 지금 연결된 실험의 회고일 때만 넣는다.
  if (!importExperiment.value || String(importExperiment.value.id) !== String(form.value.experimentId)) return
  const body = appendToBody(form.value.body, importPreview.value)
  if (body.length > BODY_MAX) {
    importError.value = `본문이 ${BODY_MAX}자를 넘어요. 고를 칸을 줄이거나 본문을 줄여 주세요.`
    return
  }
  form.value.body = body
  if (!form.value.title.trim()) form.value.title = suggestTitle(importExperiment.value)
  if (!form.value.jobRoleId && importExperiment.value.jobRoleId) {
    form.value.jobRoleId = String(importExperiment.value.jobRoleId)
  }
  errors.value = { ...errors.value, body: '', title: '' }
  importOpen.value = false
}

function cancel() {
  if (window.history.state?.back) router.back()
  else router.push(isEdit.value ? { name: 'PostDetail', params: { id: editId.value } } : { name: 'CommunityList' })
}
</script>

<template>
  <div class="page">
    <h1>{{ isEdit ? '글 수정' : '글쓰기' }}</h1>

    <div v-if="loading" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError v-else-if="notEditable" message="이 글은 고칠 수 없어요. 작성자만 수정할 수 있어요.">
      <BaseButton variant="secondary" @click="router.push({ name: 'CommunityList' })">목록으로</BaseButton>
    </LoadError>

    <LoadError v-else-if="loadError" :message="loadError.message" :request-id="loadError.requestId">
      <BaseButton variant="secondary" @click="init">다시 시도</BaseButton>
    </LoadError>

    <BaseCard v-else as="form" class="form" novalidate @submit.prevent="submit">
      <!-- 저장하는 동안 입력을 잠근다. 저장 중 더 고친 내용이 상세로 넘어가면서 사라지지 않게 한다. -->
      <fieldset class="fields" :disabled="saving">
        <fieldset class="boards">
          <legend class="boards__legend">게시판</legend>
          <label v-for="b in BOARD_TYPES" :key="b.value" class="boards__option">
            <input v-model="form.boardType" type="radio" name="boardType" :value="b.value" />
            {{ b.label }}
          </label>
          <p v-if="errors.boardType" class="field-error" role="alert">{{ errors.boardType }}</p>
        </fieldset>

        <BaseSelect
          v-model="form.jobRoleId"
          label="직무"
          :required="isReview"
          :hint="isReview ? '실험 후기는 직무를 골라야 해요.' : '선택하면 직무별로 모아 볼 수 있어요.'"
          :error="errors.jobRoleId"
        >
          <option value="">{{ isReview ? '직무를 골라 주세요' : '고르지 않음' }}</option>
          <option v-for="role in roles" :key="role.id" :value="String(role.id)">{{ role.name }}</option>
        </BaseSelect>

        <BaseSelect
          v-if="isReview"
          :model-value="form.experimentId"
          label="연결할 실험 (선택)"
          hint="회고까지 마친 내 실험만 연결할 수 있어요. 회고 내용은 아래 버튼으로 골라서 옮겨요."
          :error="errors.experimentId"
          @update:model-value="onExperimentChange"
        >
          <option value="">연결하지 않음</option>
          <option v-for="o in experimentOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
        </BaseSelect>
        <div v-if="isReview && form.experimentId" class="import">
          <BaseButton variant="secondary" size="sm" @click="openImport">회고에서 불러오기</BaseButton>
        </div>

        <BaseInput
          v-model="form.title"
          label="제목"
          required
          :maxlength="TITLE_MAX"
          :hint="`${form.title.trim().length} / ${TITLE_MAX}`"
          :error="errors.title"
        />

        <BaseTextarea
          v-model="form.body"
          label="본문"
          required
          rows="12"
          :maxlength="BODY_MAX"
          :hint="`${form.body.length} / ${BODY_MAX}`"
          :error="errors.body"
        />

        <label class="check">
          <input v-model="form.anonymous" type="checkbox" />
          익명으로 쓰기
          <span class="check__hint">다른 사람에게 닉네임과 프로필 링크가 보이지 않아요. 댓글은 익명이 아니에요.</span>
        </label>
      </fieldset>

      <p v-if="formError" class="field-error" role="alert">{{ formError }}</p>

      <div class="actions">
        <BaseButton variant="ghost" :disabled="saving" @click="cancel">취소</BaseButton>
        <BaseButton type="submit" :loading="saving">{{ isEdit ? '수정' : '등록' }}</BaseButton>
      </div>
    </BaseCard>

    <BaseModal v-model="importOpen" title="회고에서 불러오기">
      <div class="import-modal">
        <div v-if="importLoading" class="page__center"><BaseSpinner /></div>
        <template v-else-if="importExperiment">
          <p class="import-modal__lead">
            공개할 칸만 골라 주세요. 본문 끝에 붙고, 붙인 뒤에도 고칠 수 있어요. 결과물 링크는 옮기지 않아요.
          </p>
          <fieldset class="import-modal__parts">
            <legend class="boards__legend">옮길 칸</legend>
            <label v-for="p in importChoices" :key="p.key" class="check">
              <input v-model="importPicks" type="checkbox" :value="p.key" />
              {{ p.label }}
            </label>
          </fieldset>
          <p class="boards__legend">미리 보기</p>
          <pre v-if="importPreview" class="import-modal__preview">{{ importPreview }}</pre>
          <p v-else class="import-modal__empty">고른 칸이 없어요.</p>
        </template>
        <p v-if="importError" class="field-error" role="alert">{{ importError }}</p>
      </div>
      <template #footer>
        <BaseButton variant="ghost" @click="importOpen = false">취소</BaseButton>
        <BaseButton :disabled="!importPreview || importLoading" @click="applyImport">본문에 넣기</BaseButton>
      </template>
    </BaseModal>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.page__center {
  display: flex;
  justify-content: center;
  padding: var(--space-6);
}

.form :deep(.card__body) {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.fields {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.boards {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-4);
  margin: 0;
  padding: 0;
  border: 0;
}

.boards__legend {
  width: 100%;
  margin-bottom: var(--space-1);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.boards__option,
.check {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  min-height: 36px;
}

.check {
  flex-wrap: wrap;
}

.check__hint {
  width: 100%;
  padding-left: calc(1em + var(--space-1));
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.field-error {
  width: 100%;
  font-size: var(--font-size-sm);
  color: var(--color-danger-600);
}

.import {
  margin-top: calc(-1 * var(--space-2));
}

.import-modal {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.import-modal__lead,
.import-modal__empty {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.import-modal__parts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-4);
  margin: 0;
  padding: 0;
  border: 0;
}

.import-modal__preview {
  max-height: 16rem;
  margin: 0;
  padding: var(--space-3);
  overflow: auto;
  background: var(--color-neutral-50);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  font-family: inherit;
  font-size: var(--font-size-sm);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-2);
}
</style>
