<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { listCompetencies } from '@/api/experiences'
import { REQUIREMENT_TYPES, requirementTypeLabel } from '@/api/postings'
import {
  listRequirements,
  REVIEW_STATUSES,
  reviewRequirement,
  reviewStatusLabel,
} from '@/api/requirements'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import SkillPicker from '@/components/posting/SkillPicker.vue'
import LoadError from '@/components/record/LoadError.vue'

// A-02 추출 검수 (JL05). AI 가 뽑은 요구 역량을 승인·수정·제외한다. 운영자 전용.
// 조건은 주소 쿼리(?status=&postingId=&page=)에 둔다. A-01 에서 공고 하나만 보고 올 때 postingId 를 쓴다.
// 처리한 카드는 지금 보는 상태와 달라지면 목록에서 빠진다.
const PAGE_SIZE = 20

const route = useRoute()
const router = useRouter()

function one(value) {
  return typeof value === 'string' ? value : ''
}

const status = computed(() => {
  const s = one(route.query.status)
  return REVIEW_STATUSES.some((r) => r.value === s) ? s : 'PENDING'
})
const postingId = computed(() =>
  /^\d+$/.test(one(route.query.postingId)) ? one(route.query.postingId) : '',
)
const page = computed(() => Math.max(0, Number.parseInt(one(route.query.page), 10) || 0))

function setQuery(patch) {
  const query = { ...route.query, ...patch }
  if (!('page' in patch)) delete query.page
  for (const key of Object.keys(query)) {
    if (query[key] === '' || query[key] === null || query[key] === 0) delete query[key]
  }
  if (query.status === 'PENDING') delete query.status
  router.push({ name: 'AdminRequirement', query })
}

// --- 목록 ---
const items = ref([])
const total = ref(0)
const loading = ref(false)
const loadError = ref(null)
let loadSeq = 0

async function load() {
  const seq = ++loadSeq
  loading.value = true
  loadError.value = null
  try {
    const result = await listRequirements({
      reviewStatus: status.value,
      postingId: postingId.value,
      page: page.value,
      size: PAGE_SIZE,
    })
    if (seq !== loadSeq) return
    items.value = result.items
    total.value = result.total
  } catch (error) {
    if (seq !== loadSeq) return
    items.value = []
    total.value = 0
    loadError.value = toApiError(error)
  } finally {
    if (seq === loadSeq) loading.value = false
  }
}

watch(() => [status.value, postingId.value, page.value], load)

const lastPage = computed(() => Math.max(0, Math.ceil(total.value / PAGE_SIZE) - 1))

// --- 역량 선택지 (수정할 때만 쓴다) ---
const competencies = ref([])
const competencyError = ref('')

async function loadCompetencies() {
  try {
    competencies.value = await listCompetencies()
    competencyError.value = ''
  } catch {
    competencyError.value = '역량 목록을 불러오지 못했어요. 기술로 고르거나 새로고침해 주세요.'
  }
}

onMounted(() => {
  load()
  loadCompetencies()
})

// --- 카드 처리 ---
const busyId = ref(null)
const cardErrors = reactive({}) // id → 문구
const editingId = ref(null)
const form = reactive({ skill: null, competencyId: '', requirementType: '' })

function startEdit(item) {
  editingId.value = item.id
  form.skill = item.skillId ? { id: item.skillId, name: item.skillName } : null
  form.competencyId = item.competencyId ?? ''
  form.requirementType = item.requirementType
  delete cardErrors[item.id]
}

function cancelEdit() {
  editingId.value = null
}

// 기술이 있으면 기술만 보낸다(역량은 서버가 기술의 역량으로 맞춘다). 기술을 지우면 역량을 보낸다.
function editPayload(item) {
  const payload = { reviewStatus: 'APPROVED' }
  if (form.skill) {
    if (form.skill.id !== item.skillId) payload.skillId = form.skill.id
  } else {
    if (!form.competencyId) return { error: '기술이 없으면 역량을 골라 주세요.' }
    if (item.skillId || Number(form.competencyId) !== item.competencyId) {
      payload.competencyId = Number(form.competencyId)
    }
  }
  if (form.requirementType !== item.requirementType) payload.requirementType = form.requirementType
  return { payload }
}

// 서버는 offset 쪽 나누기라 카드를 빼기만 하면 다음 쪽 첫 항목을 건너뛴다.
// 그래서 뺀 만큼 이 쪽 바로 뒤 항목을 한 건씩 채운다 (size=1 이면 page 가 곧 offset).
async function refill(seq) {
  const offset = page.value * PAGE_SIZE + items.value.length
  if (items.value.length >= PAGE_SIZE || offset >= total.value) return
  const result = await listRequirements({
    reviewStatus: status.value,
    postingId: postingId.value,
    page: offset,
    size: 1,
  })
  if (seq !== loadSeq) return
  const next = result.items[0]
  if (next && !items.value.some((i) => i.id === next.id)) items.value.push(next)
  total.value = result.total
}

async function submit(item, payload) {
  // 요청 중에 탭·필터·쪽을 바꾸거나 목록을 다시 불러왔으면 응답으로 지금 목록을 고치지 않는다.
  // 처리는 한 번에 하나만 한다 (busyId 를 같이 쓰고, 겹치면 건수가 두 번 줄 수 있다).
  if (busyId.value !== null) return
  const seq = loadSeq
  busyId.value = item.id
  delete cardErrors[item.id]
  try {
    const saved = await reviewRequirement(item.id, payload)
    if (seq !== loadSeq) return
    // 다른 카드를 처리했을 때는 열어 둔 수정 폼을 닫지 않는다.
    if (editingId.value === item.id) editingId.value = null
    if (saved.reviewStatus !== status.value) {
      items.value = items.value.filter((i) => i.id !== item.id)
      total.value = Math.max(0, total.value - 1)
      try {
        await refill(seq)
      } catch {
        // 채우기 실패는 다음 쪽 이동·새로고침 때 맞춰진다.
      }
      // 마지막 쪽을 다 처리했으면 앞 쪽으로 간다.
      if (seq === loadSeq && !items.value.length && total.value > 0) {
        setQuery({ page: lastPage.value })
      }
    } else {
      items.value = items.value.map((i) => (i.id === item.id ? saved : i))
    }
  } catch (error) {
    if (seq !== loadSeq) return
    const e = toApiError(error)
    cardErrors[item.id] =
      e.status === 404 ? '이미 지워진 항목이에요. 목록을 새로고침해 주세요.' : e.message
  } finally {
    busyId.value = null
  }
}

function approve(item) {
  submit(item, { reviewStatus: 'APPROVED' })
}

function exclude(item) {
  submit(item, { reviewStatus: 'EXCLUDED' })
}

function saveEdit(item) {
  const { payload, error } = editPayload(item)
  if (error) {
    cardErrors[item.id] = error
    return
  }
  submit(item, payload)
}

function competencyText(item) {
  return item.competencyName || '역량 없음'
}
</script>

<template>
  <div class="page">
    <header class="page__head">
      <h1>추출 검수</h1>
      <div class="tabs" role="group" aria-label="검수 상태">
        <button
          v-for="s in REVIEW_STATUSES"
          :key="s.value"
          type="button"
          class="tabs__btn"
          :aria-pressed="status === s.value"
          @click="setQuery({ status: s.value })"
        >
          {{ s.label }}
        </button>
      </div>
    </header>

    <p class="page__meta">
      <span v-if="!loading && !loadError">{{ reviewStatusLabel(status) }} {{ total }}건</span>
      <span v-if="postingId" class="chip">
        공고 #{{ postingId }}만 보는 중
        <button
          type="button"
          class="chip__clear"
          aria-label="공고 조건 해제"
          @click="setQuery({ postingId: '' })"
        >
          ×
        </button>
      </span>
    </p>

    <div v-if="loading" class="page__center"><BaseSpinner /></div>

    <LoadError v-else-if="loadError" :message="loadError.message" :request-id="loadError.requestId">
      <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
    </LoadError>

    <BaseEmpty
      v-else-if="!items.length"
      :message="
        status === 'PENDING' ? '검수할 항목이 없어요' : `${reviewStatusLabel(status)} 항목이 없어요`
      "
    />

    <ul v-else class="list">
      <li v-for="item in items" :key="item.id">
        <BaseCard as="article" :aria-busy="busyId === item.id ? 'true' : undefined">
          <template #header>
            <div class="item__head">
              <RouterLink
                class="item__title"
                :to="{ name: 'PostingDetail', params: { id: item.postingId } }"
              >
                {{ item.postingTitle }}
              </RouterLink>
              <span class="item__sub">{{ item.company }} · {{ item.jobRoleName }}</span>
            </div>
          </template>

          <dl class="item__facts">
            <div>
              <dt>역량</dt>
              <dd>{{ competencyText(item) }}</dd>
            </div>
            <div>
              <dt>기술</dt>
              <dd>{{ item.skillName || '없음' }}</dd>
            </div>
            <div>
              <dt>구분</dt>
              <dd>
                <span class="badge" :class="`badge--${item.requirementType.toLowerCase()}`">
                  {{ requirementTypeLabel(item.requirementType) }}
                </span>
              </dd>
            </div>
            <div v-if="item.reviewStatus !== 'PENDING'">
              <dt>상태</dt>
              <dd>{{ reviewStatusLabel(item.reviewStatus) }}</dd>
            </div>
          </dl>
          <blockquote class="item__quote">{{ item.quote }}</blockquote>

          <form v-if="editingId === item.id" class="edit" @submit.prevent="saveEdit(item)">
            <SkillPicker
              :skill-name="form.skill?.name ?? ''"
              @select="(skill) => (form.skill = skill)"
              @clear="form.skill = null"
            />
            <BaseSelect
              v-model="form.competencyId"
              label="역량"
              :disabled="Boolean(form.skill)"
              :hint="form.skill ? '기술을 고르면 역량은 그 기술의 역량을 따라요.' : ''"
              :error="form.skill ? '' : competencyError"
            >
              <option value="">역량 고르기</option>
              <option v-for="c in competencies" :key="c.id" :value="c.id">{{ c.name }}</option>
            </BaseSelect>
            <BaseSelect v-model="form.requirementType" label="필수/우대">
              <option v-for="t in REQUIREMENT_TYPES" :key="t.value" :value="t.value">
                {{ t.label }}
              </option>
            </BaseSelect>
            <div class="actions">
              <BaseButton
                type="submit"
                size="sm"
                :loading="busyId === item.id"
                :disabled="busyId !== null && busyId !== item.id"
              >
                수정해서 승인
              </BaseButton>
              <BaseButton
                variant="ghost"
                size="sm"
                :disabled="busyId === item.id"
                @click="cancelEdit"
              >
                취소
              </BaseButton>
            </div>
          </form>

          <p v-if="cardErrors[item.id]" class="item__error" role="alert">
            {{ cardErrors[item.id] }}
          </p>

          <template v-if="editingId !== item.id" #footer>
            <div class="actions">
              <BaseButton
                size="sm"
                :loading="busyId === item.id"
                :disabled="busyId !== null && busyId !== item.id"
                @click="approve(item)"
              >
                승인
              </BaseButton>
              <BaseButton
                variant="secondary"
                size="sm"
                :disabled="busyId !== null"
                @click="startEdit(item)"
              >
                수정
              </BaseButton>
              <BaseButton
                variant="danger"
                size="sm"
                :disabled="busyId !== null"
                @click="exclude(item)"
              >
                제외
              </BaseButton>
            </div>
          </template>
        </BaseCard>
      </li>
    </ul>

    <nav v-if="!loading && !loadError && lastPage > 0" class="pager" aria-label="쪽 이동">
      <BaseButton
        variant="secondary"
        size="sm"
        :disabled="page === 0"
        @click="setQuery({ page: page - 1 })"
      >
        이전
      </BaseButton>
      <span class="pager__now">{{ page + 1 }} / {{ lastPage + 1 }}</span>
      <BaseButton
        variant="secondary"
        size="sm"
        :disabled="page >= lastPage"
        @click="setQuery({ page: page + 1 })"
      >
        다음
      </BaseButton>
    </nav>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.page__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.page__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.page__center {
  display: flex;
  justify-content: center;
  padding: var(--space-6);
}

.tabs {
  display: inline-flex;
  padding: 2px;
  background: var(--color-neutral-100);
  border-radius: var(--radius-md);
}

.tabs__btn {
  min-height: 36px;
  padding: var(--space-1) var(--space-4);
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.tabs__btn[aria-pressed='true'] {
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text);
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  padding: var(--space-1) var(--space-3);
  background: var(--color-primary-50);
  border-radius: var(--radius-full);
  color: var(--color-primary-700);
}

.chip__clear {
  border: 0;
  background: transparent;
  color: inherit;
  font-size: var(--font-size-sm);
  cursor: pointer;
}

.list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.item__head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-2);
}

.item__title {
  font-weight: var(--font-weight-medium);
  color: var(--color-link);
}

.item__sub {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.item__facts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-5);
  margin: 0;
  font-size: var(--font-size-sm);
}

.item__facts div {
  display: flex;
  gap: var(--space-2);
}

.item__facts dt {
  color: var(--color-text-muted);
}

.item__facts dd {
  margin: 0;
  font-weight: var(--font-weight-medium);
}

.item__quote {
  margin: var(--space-3) 0 0;
  padding: var(--space-2) var(--space-3);
  border-left: 3px solid var(--color-primary-500);
  background: var(--color-neutral-50);
  font-size: var(--font-size-sm);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.item__error {
  margin: var(--space-2) 0 0;
  font-size: var(--font-size-sm);
  color: var(--color-danger-600);
}

.badge {
  padding: 0 var(--space-2);
  border-radius: var(--radius-full);
  background: var(--color-neutral-100);
  font-size: var(--font-size-xs);
}

.badge--required {
  background: var(--color-primary-50);
  color: var(--color-primary-700);
}

.badge--preferred {
  background: var(--color-success-50);
  color: var(--color-success-600);
}

.edit {
  display: grid;
  gap: var(--space-3);
  margin-top: var(--space-3);
  padding-top: var(--space-3);
  border-top: 1px solid var(--color-border);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);
}

.pager__now {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
</style>
