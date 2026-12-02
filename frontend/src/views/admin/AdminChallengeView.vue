<script setup>
// A-03 챌린지 등록 (F1312, 화면설계서 3.5). 등록 폼 + 목록·삭제(소프트).
// 이미지는 고르는 즉시 형식·크기를 검사하고 미리보기를 보여 준다. 서버도 파일 앞 바이트로 다시 검사한다.
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'

import {
  createChallenge,
  deleteChallenge,
  imageError,
  listChallenges,
  periodLabel,
} from '@/api/challenges'
import { toApiError } from '@/api/http'
import { listJobRoles } from '@/api/jobRoles'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseConfirm from '@/components/base/BaseConfirm.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseInput from '@/components/base/BaseInput.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import BaseTextarea from '@/components/base/BaseTextarea.vue'
import LoadError from '@/components/record/LoadError.vue'

// 서버 오류 코드 → 오류를 보여 줄 입력칸
const FIELD_OF_CODE = {
  INVALID_TITLE: 'title',
  INVALID_DESCRIPTION: 'description',
  JOB_ROLE_NOT_FOUND: 'jobRoleId',
  INVALID_PERIOD: 'endDate',
  INVALID_TARGET_COUNT: 'targetCount',
  INVALID_IMAGE_TYPE: 'image',
  IMAGE_TOO_LARGE: 'image',
  INVALID_IMAGE: 'image',
}

const items = ref([])
const loading = ref(true)
const loadError = ref(null)
const jobRoles = ref([])

const emptyForm = () => ({
  title: '',
  description: '',
  jobRoleId: '',
  startDate: '',
  endDate: '',
  targetCount: '',
  image: null,
})
const form = reactive(emptyForm())
const errors = reactive({})
const formError = ref('')
const submitting = ref(false)
const preview = ref('')
const fileInput = ref(null)

const deleteTarget = ref(null)
const deleting = ref(false)
const deleteError = ref('')
const confirmOpen = computed({
  get: () => deleteTarget.value !== null,
  set: (open) => {
    if (!open && !deleting.value) deleteTarget.value = null
  },
})

async function load() {
  loading.value = true
  loadError.value = null
  try {
    const [challenges, roles] = await Promise.all([listChallenges(), listJobRoles()])
    items.value = challenges
    jobRoles.value = roles
  } catch (e) {
    loadError.value = toApiError(e)
  } finally {
    loading.value = false
  }
}

function setPreview(file) {
  if (preview.value) URL.revokeObjectURL(preview.value)
  preview.value = file ? URL.createObjectURL(file) : ''
}

function onImage(event) {
  const file = event.target.files?.[0] ?? null
  const message = imageError(file)
  errors.image = message
  if (message) {
    event.target.value = ''
    form.image = null
    setPreview(null)
    return
  }
  form.image = file
  setPreview(file)
}

function clearImage() {
  form.image = null
  errors.image = ''
  setPreview(null)
  if (fileInput.value) fileInput.value.value = ''
}

// 서버 검사와 같은 기준. 먼저 걸러서 왕복을 줄인다.
function validate() {
  for (const key of Object.keys(errors)) errors[key] = ''
  if (!form.title.trim()) errors.title = '제목을 입력해 주세요.'
  else if (form.title.trim().length > 255) errors.title = '제목은 255자 이하로 입력해 주세요.'
  if (form.description.length > 2000) errors.description = '설명은 2,000자 이하로 입력해 주세요.'
  if (!form.jobRoleId) errors.jobRoleId = '직무를 골라 주세요.'
  if (!form.startDate) errors.startDate = '시작일을 골라 주세요.'
  if (!form.endDate) errors.endDate = '종료일을 골라 주세요.'
  else if (form.startDate && form.endDate < form.startDate)
    errors.endDate = '종료일은 시작일과 같거나 뒤여야 해요.'
  const target = Number(form.targetCount)
  if (!Number.isInteger(target) || target < 1 || target > 365)
    errors.targetCount = '목표 횟수는 1~365 사이로 입력해 주세요.'
  errors.image = imageError(form.image)
  return !Object.values(errors).some(Boolean)
}

async function submit() {
  if (submitting.value) return
  formError.value = ''
  if (!validate()) return
  submitting.value = true
  try {
    await createChallenge({ ...form, title: form.title.trim() })
    Object.assign(form, emptyForm())
    clearImage()
    items.value = await listChallenges()
  } catch (e) {
    const err = toApiError(e)
    const field = FIELD_OF_CODE[err.code]
    if (err.status === 413) errors.image = '이미지는 5MB 이하로 올려 주세요.'
    else if (field) errors[field] = err.message
    else formError.value = err.message
  } finally {
    submitting.value = false
  }
}

function askDelete(item) {
  deleteError.value = ''
  deleteTarget.value = item
}

async function confirmDelete() {
  const target = deleteTarget.value
  if (!target || deleting.value) return
  deleting.value = true
  deleteError.value = ''
  try {
    await deleteChallenge(target.id)
    items.value = items.value.filter((c) => c.id !== target.id)
    deleting.value = false
    deleteTarget.value = null
  } catch (e) {
    const err = toApiError(e)
    deleting.value = false
    if (err.status === 404) {
      items.value = items.value.filter((c) => c.id !== target.id)
      deleteTarget.value = null
    } else {
      deleteError.value = err.message
    }
  }
}

onMounted(load)
onBeforeUnmount(() => setPreview(null))
</script>

<template>
  <div class="page">
    <h1>챌린지 등록</h1>

    <BaseCard as="section" aria-labelledby="challenge-form-title">
      <template #header>
        <h2 id="challenge-form-title" class="section__title">새 챌린지</h2>
      </template>
      <form class="form" novalidate @submit.prevent="submit">
        <BaseInput
          v-model="form.title"
          label="제목"
          :error="errors.title"
          maxlength="255"
          required
        />
        <BaseTextarea
          v-model="form.description"
          label="설명"
          :error="errors.description"
          hint="2,000자 이하"
          rows="4"
        />
        <div class="form__row">
          <BaseSelect v-model="form.jobRoleId" label="직무" :error="errors.jobRoleId" required>
            <option value="" disabled>직무 선택</option>
            <option v-for="r in jobRoles" :key="r.id" :value="r.id">{{ r.name }}</option>
          </BaseSelect>
          <BaseInput
            v-model="form.targetCount"
            type="number"
            label="목표 횟수"
            :error="errors.targetCount"
            min="1"
            max="365"
            required
          />
        </div>
        <div class="form__row">
          <BaseInput
            v-model="form.startDate"
            type="date"
            label="시작일"
            :error="errors.startDate"
            required
          />
          <BaseInput
            v-model="form.endDate"
            type="date"
            label="종료일"
            :error="errors.endDate"
            :min="form.startDate || undefined"
            required
          />
        </div>

        <div class="field">
          <label class="field__label" for="challenge-image">이미지</label>
          <input
            id="challenge-image"
            ref="fileInput"
            class="file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            :aria-invalid="errors.image ? 'true' : undefined"
            aria-describedby="challenge-image-hint"
            @change="onImage"
          />
          <p id="challenge-image-hint" class="field__hint">jpg·png·webp, 5MB 이하 (선택)</p>
          <p v-if="errors.image" class="field__error" role="alert">{{ errors.image }}</p>
          <div v-if="preview" class="preview">
            <img :src="preview" alt="고른 이미지 미리보기" />
            <BaseButton variant="ghost" size="sm" @click="clearImage">이미지 빼기</BaseButton>
          </div>
        </div>

        <p v-if="formError" class="field__error" role="alert">{{ formError }}</p>
        <div class="form__actions">
          <BaseButton type="submit" :loading="submitting">등록</BaseButton>
        </div>
      </form>
    </BaseCard>

    <section class="list-section" aria-labelledby="challenge-list-title">
      <h2 id="challenge-list-title" class="section__title">
        챌린지 목록<span v-if="!loading && !loadError" class="count"> {{ items.length }}건</span>
      </h2>

      <div v-if="loading" class="page__center"><BaseSpinner /></div>

      <LoadError
        v-else-if="loadError"
        :message="loadError.message"
        :request-id="loadError.requestId"
      >
        <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
      </LoadError>

      <BaseEmpty v-else-if="!items.length" message="등록한 챌린지가 없어요" />

      <ul v-else class="list">
        <li v-for="item in items" :key="item.id" class="row">
          <img v-if="item.imageUrl" class="row__thumb" :src="item.imageUrl" alt="" />
          <div v-else class="row__thumb row__thumb--empty" aria-hidden="true"></div>
          <div class="row__body">
            <RouterLink
              class="row__title"
              :to="{ name: 'ChallengeDetail', params: { id: item.id } }"
            >
              {{ item.title }}
            </RouterLink>
            <p class="row__meta">
              <span class="badge" :data-period="item.period">{{ periodLabel(item.period) }}</span>
              {{ item.jobRoleName }} · {{ item.startDate }} ~ {{ item.endDate }} · 목표
              {{ item.targetCount }}회
            </p>
          </div>
          <BaseButton variant="danger" size="sm" @click="askDelete(item)">삭제</BaseButton>
        </li>
      </ul>
    </section>

    <BaseConfirm
      v-model="confirmOpen"
      title="챌린지를 삭제할까요?"
      :message="
        deleteTarget
          ? `「${deleteTarget.title}」이(가) 목록과 상세에서 빠져요. 참여·인증 기록은 남아요.`
          : ''
      "
      confirm-label="삭제"
      danger
      :loading="deleting"
      :error="deleteError"
      @confirm="confirmDelete"
    />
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

.section__title {
  margin: 0;
  font-size: var(--font-size-lg);
}

.count {
  font-size: var(--font-size-sm);
  font-weight: normal;
  color: var(--color-text-muted);
}

.form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.form__row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: var(--space-3);
}

.form__actions {
  display: flex;
  justify-content: flex-end;
}

.field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.field__label {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.field__hint {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.field__error {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-danger-600);
}

.file {
  font-size: var(--font-size-sm);
}

.preview {
  display: flex;
  align-items: flex-end;
  gap: var(--space-3);
}

.preview img {
  max-width: 240px;
  max-height: 160px;
  border-radius: var(--radius-md);
  object-fit: cover;
}

.list-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.row__thumb {
  flex: none;
  width: 64px;
  height: 48px;
  border-radius: var(--radius-sm);
  object-fit: cover;
}

.row__thumb--empty {
  background: var(--color-neutral-100);
}

.row__body {
  flex: 1;
  min-width: 0;
}

.row__title {
  font-weight: var(--font-weight-medium);
  color: var(--color-text);
}

.row__meta {
  margin: var(--space-1) 0 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.badge {
  display: inline-block;
  margin-right: var(--space-1);
  padding: 0 var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--color-neutral-100);
  font-size: var(--font-size-xs);
}

.badge[data-period='ONGOING'] {
  background: var(--color-primary-50);
  color: var(--color-primary-700);
}
</style>
