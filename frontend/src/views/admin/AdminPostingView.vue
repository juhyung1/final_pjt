<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { deleteAdminPosting, getAdminPosting, listAdminPostings, saveAdminPosting } from '@/api/adminPostings'
import { listJobRoles } from '@/api/jobRoles'
import { fieldErrorMap, toApiError } from '@/api/http'
import { useAiJob } from '@/composables/useAiJob'
import AiStatus from '@/components/ai/AiStatus.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseInput from '@/components/base/BaseInput.vue'
import BaseModal from '@/components/base/BaseModal.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import BaseTextarea from '@/components/base/BaseTextarea.vue'
import LoadError from '@/components/record/LoadError.vue'

const items = ref([])
const page = ref(0)
const total = ref(0)
const loading = ref(false)
const error = ref(null)
const roles = ref([])
const rolesError = ref('')
const size = 20
const lastPage = computed(() => Math.max(0, Math.ceil(total.value / size) - 1))
const splits = { TUNE: '조정용', EVAL: '평가용', NONE: '미지정' }
const statuses = { PENDING: '대기', RUNNING: '진행 중', SUCCEEDED: '완료', FAILED: '실패' }
const modalOpen = ref(false)
const deleteTarget = ref(null)
const editingId = ref(null)
const saving = ref(false)
const formError = ref('')
const errors = ref({})
const form = reactive({})
const extractId = ref(null)
const ai = useAiJob()
const { status: aiStatus, error: aiError } = ai
const aiBusy = computed(() => ['pending', 'running'].includes(aiStatus.value))

async function load() {
  loading.value = true
  error.value = null
  try {
    const data = await listAdminPostings(page.value, size)
    items.value = data.content
    total.value = data.totalElements
    if (!items.value.length && page.value > 0 && page.value > lastPage.value) {
      page.value = lastPage.value
      return await load()
    }
  } catch (e) {
    error.value = toApiError(e)
  } finally {
    loading.value = false
  }
}
async function loadRoles() {
  try { roles.value = await listJobRoles(); rolesError.value = '' }
  catch { rolesError.value = '직무 목록을 불러오지 못했어요. 다시 시도해 주세요.' }
}
function move(next) { page.value = next; load() }
function blankForm() {
  return { title: '', company: '', jobRoleId: '', careerCondition: 'ANY', sourceUrl: '', body: '', publishedAt: '', expiresAt: '', evalSplit: 'NONE' }
}
// 수정 버튼을 연달아 누르면 상세 응답 순서가 뒤바뀔 수 있다. 마지막으로 누른 요청의 응답만 폼에 넣는다.
let editSeq = 0
function create() {
  if (saving.value) return
  editSeq++
  editingId.value = null
  Object.assign(form, blankForm())
  formError.value = ''
  errors.value = {}
  modalOpen.value = true
}
async function edit(item) {
  if (saving.value) return
  const seq = ++editSeq
  formError.value = ''
  try {
    const data = await getAdminPosting(item.id)
    if (seq !== editSeq) return
    editingId.value = item.id
    Object.assign(form, blankForm(), data)
    for (const key of ['sourceUrl', 'body', 'publishedAt', 'expiresAt']) form[key] ??= ''
    form.evalSplit ??= 'NONE'
    errors.value = {}
    modalOpen.value = true
  } catch (e) { if (seq === editSeq) error.value = toApiError(e) }
}
async function save() {
  if (saving.value) return
  saving.value = true
  formError.value = ''
  errors.value = {}
  try {
    const payload = Object.fromEntries(Object.keys(blankForm()).map((key) => [key, form[key] === '' ? null : form[key]]))
    payload.jobRoleId = Number(payload.jobRoleId)
    await saveAdminPosting(editingId.value, payload)
    modalOpen.value = false
    if (editingId.value == null) page.value = 0
    await load()
  } catch (e) {
    const apiError = toApiError(e)
    formError.value = apiError.message
    errors.value = fieldErrorMap(apiError.fieldErrors)
  } finally { saving.value = false }
}
async function remove() {
  if (saving.value || !deleteTarget.value) return
  saving.value = true
  formError.value = ''
  try {
    await deleteAdminPosting(deleteTarget.value.id)
    deleteTarget.value = null
    await load()
  } catch (e) { formError.value = toApiError(e).message }
  finally { saving.value = false }
}
function askDelete(item) { formError.value = ''; deleteTarget.value = item }
function startExtract(item) {
  if (aiBusy.value) return
  extractId.value = item.id
  ai.startExtract(item.id)
}
watch(aiStatus, (status) => {
  if (status === 'succeeded' || status === 'failed') load()
})
onMounted(() => { load(); loadRoles() })
</script>

<template>
  <section class="page">
    <header class="page__head"><div><h1>공고 관리</h1><p>등록된 공고와 최근 AI 추출 상태를 확인합니다.</p></div><div class="actions"><BaseButton variant="secondary" :disabled="loading" @click="load">새로고침</BaseButton><BaseButton @click="create">공고 등록</BaseButton></div></header>
    <BaseSpinner v-if="loading" />
    <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId"><BaseButton variant="secondary" @click="load">다시 시도</BaseButton></LoadError>
    <BaseEmpty v-else-if="!items.length" message="등록된 공고가 없어요." />
    <template v-else>
      <p>총 {{ total }}건</p>
      <ul class="list">
        <li v-for="item in items" :key="item.id" class="item">
          <RouterLink :to="{ name: 'PostingDetail', params: { id: item.id } }">{{ item.title }}</RouterLink>
          <p>{{ item.company }} · {{ item.jobRoleName }} · 마감 {{ item.expiresAt || '미정' }}</p>
          <p>{{ splits[item.evalSplit ?? 'NONE'] || item.evalSplit }} · 추출 {{ statuses[item.extractStatus] || (item.extractStatus ?? '실행 전') }}</p>
          <div class="actions">
            <BaseButton size="sm" variant="secondary" @click="edit(item)">수정</BaseButton>
            <BaseButton size="sm" variant="danger" @click="askDelete(item)">삭제</BaseButton>
            <BaseButton size="sm" :disabled="aiBusy || ['PENDING', 'RUNNING'].includes(item.extractStatus)" @click="startExtract(item)">AI 추출 실행</BaseButton>
            <RouterLink :to="{ name: 'AdminRequirement', query: { postingId: item.id } }">추출 검수</RouterLink>
          </div>
          <AiStatus v-if="extractId === item.id" :status="aiStatus" :error="aiError" @retry="ai.retry"><span>검수 화면에서 기존 결과를 확인할 수 있어요.</span></AiStatus>
        </li>
      </ul>
      <nav v-if="lastPage > 0" class="pager" aria-label="쪽 이동">
        <BaseButton variant="secondary" :disabled="page === 0" @click="move(page - 1)">이전</BaseButton>
        <span>{{ page + 1 }} / {{ lastPage + 1 }}</span>
        <BaseButton variant="secondary" :disabled="page >= lastPage" @click="move(page + 1)">다음</BaseButton>
      </nav>
    </template>
    <!-- 저장 중에는 ×·Esc 로 닫지 못하게 한다. 닫고 다른 폼을 연 뒤 앞 저장이 끝나면 새 폼이 닫히기 때문이다. -->
    <BaseModal :model-value="modalOpen" @update:model-value="(open) => { if (open || !saving) modalOpen = open }" :title="editingId == null ? '공고 등록' : '공고 수정'" :close-on-backdrop="false">
      <form class="form" @submit.prevent="save">
        <p v-if="formError" class="error" role="alert">{{ formError }}</p>
        <BaseInput v-model="form.title" label="제목" required maxlength="255" :error="errors.title" />
        <BaseInput v-model="form.company" label="회사" required maxlength="255" :error="errors.company" />
        <BaseSelect v-model="form.jobRoleId" label="직무" required :error="errors.jobRoleId"><option value="">선택해 주세요</option><option v-for="role in roles" :key="role.id" :value="role.id">{{ role.name }}</option></BaseSelect>
        <p v-if="rolesError" class="error">{{ rolesError }} <button type="button" @click="loadRoles">다시 시도</button></p>
        <BaseSelect v-model="form.careerCondition" label="경력 조건" required><option value="ANY">무관</option><option value="NEWCOMER">신입</option><option value="EXPERIENCED">경력</option></BaseSelect>
        <BaseInput v-model="form.sourceUrl" label="원문 링크" type="url" maxlength="2048" :error="errors.sourceUrl" />
        <BaseTextarea v-model="form.body" label="본문" rows="8" :error="errors.body" />
        <BaseInput v-model="form.publishedAt" label="게시일" type="date" :error="errors.publishedAt" />
        <BaseInput v-model="form.expiresAt" label="마감일" type="date" :error="errors.expiresAt" />
        <BaseSelect v-model="form.evalSplit" label="공고 구분"><option value="NONE">미지정</option><option value="TUNE">조정용</option><option value="EVAL">평가용</option></BaseSelect>
        <div class="actions"><BaseButton type="submit" :loading="saving" :disabled="!roles.length">저장</BaseButton><BaseButton variant="secondary" :disabled="saving" @click="modalOpen = false">취소</BaseButton></div>
      </form>
    </BaseModal>
    <BaseModal :model-value="Boolean(deleteTarget)" title="공고 삭제" :close-on-backdrop="false" @update:model-value="(open) => { if (!open && !saving) deleteTarget = null }">
      <p>‘{{ deleteTarget?.title }}’ 공고를 삭제할까요?</p>
      <p>스크랩이나 추출 기록이 연결된 공고는 삭제할 수 없어요.</p>
      <p v-if="formError" class="error" role="alert">{{ formError }}</p>
      <div class="actions"><BaseButton variant="danger" :loading="saving" @click="remove">삭제</BaseButton><BaseButton variant="secondary" :disabled="saving" @click="deleteTarget = null">취소</BaseButton></div>
    </BaseModal>
  </section>
</template>

<style scoped>
.page, .list, .form { display: grid; gap: var(--space-4); }
.page__head, .actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3); }
.actions { justify-content: flex-start; margin-top: var(--space-3); }
.list { padding: 0; list-style: none; }
.item { padding: var(--space-4); border: 1px solid var(--color-border); border-radius: var(--radius-md); }
.item p { margin: var(--space-2) 0; }
.error { color: var(--color-danger-600); }
.pager { display: flex; align-items: center; justify-content: center; gap: var(--space-3); }
</style>
