<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { listProposals } from '@/api/experiments'
import { listJobRoles } from '@/api/jobRoles'
import { useAiJob } from '@/composables/useAiJob'
import AiStatus from '@/components/ai/AiStatus.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import ProposalCard from '@/components/experiment/ProposalCard.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-12 AI 실험 제안. 직무를 고르고 "AI 제안 받기"를 누르면 POST /ai-jobs(EXPERIMENT)로 요청하고,
// 끝나면 GET /experiment-proposals?aiJobId= 로 제안 카드를 읽는다.
// 주소 쿼리: ?jobRoleId= 직무 상세·분석에서 넘어올 때 미리 고른 직무, ?aiJobId= 이미 받은 제안.
// 제안을 받으면 주소에 aiJobId 를 남겨서, 새로고침해도 AI 를 다시 부르지 않고 같은 제안을 읽는다.
const route = useRoute()
const router = useRouter()
const ai = useAiJob()

function one(value) {
  return typeof value === 'string' ? value : ''
}

const jobRoleId = computed(() =>
  /^\d+$/.test(one(route.query.jobRoleId)) ? one(route.query.jobRoleId) : '',
)
const aiJobId = computed(() =>
  /^\d+$/.test(one(route.query.aiJobId)) ? one(route.query.aiJobId) : '',
)

// --- 직무 선택지 ---
const roles = ref([])
const rolesError = ref(false)
const roleName = computed(
  () => roles.value.find((r) => String(r.id) === jobRoleId.value)?.name ?? '',
)

onMounted(async () => {
  try {
    roles.value = await listJobRoles()
  } catch {
    // 직무 목록을 못 받으면 직무를 고를 수 없어서 제안도 받을 수 없다(백엔드가 직무를 필수로 받는다).
    rolesError.value = true
  }
})

function onRoleChange(value) {
  if (busy.value) return
  const query = { ...route.query }
  if (value) query.jobRoleId = String(value)
  else delete query.jobRoleId
  router.replace({ name: 'ExperimentProposal', query })
}

// --- 제안 목록 ---
const proposals = ref([])
const availableMinutes = ref(null)
const proposalsLoading = ref(false)
const proposalsLoaded = ref(false)
const proposalsError = ref(null)

let requestSeq = 0
async function loadProposals(id) {
  const seq = ++requestSeq
  proposalsLoading.value = true
  proposalsError.value = null
  try {
    const data = await listProposals(id)
    if (seq !== requestSeq) return
    proposals.value = data.proposals
    availableMinutes.value = data.availableMinutes
    proposalsLoaded.value = true
  } catch (e) {
    if (seq !== requestSeq) return
    const err = toApiError(e)
    if (err.status === 403) {
      router.push('/')
      return
    }
    proposals.value = []
    proposalsLoaded.value = false
    proposalsError.value = err
  } finally {
    if (seq === requestSeq) proposalsLoading.value = false
  }
}

function clearProposals() {
  requestSeq++
  proposals.value = []
  proposalsLoaded.value = false
  proposalsError.value = null
  proposalsLoading.value = false
}

// 주소에 aiJobId 가 있고 지금 이 화면이 요청한 작업이 아니면(새로고침·링크로 들어옴) 그 제안을 읽는다.
watch(
  aiJobId,
  (value) => {
    if (route.name !== 'ExperimentProposal') return
    if (!value) {
      if (!['pending', 'running'].includes(ai.status.value)) clearProposals()
      return
    }
    if (String(ai.jobId.value) === value) return
    ai.cancel()
    loadProposals(value)
  },
  { immediate: true },
)

// --- AI 요청 ---
const busy = computed(() => ['pending', 'running'].includes(ai.status.value))

function requestProposals() {
  // 직무 없이 요청하면 백엔드가 400 JOB_ROLE_REQUIRED 를 준다. 버튼도 막아 두지만 여기서도 한 번 더 막는다.
  if (busy.value || !jobRoleId.value) return
  clearProposals()
  const query = { ...route.query }
  delete query.aiJobId
  router.replace({ name: 'ExperimentProposal', query })
  ai.start('EXPERIMENT', { jobRoleId: Number(jobRoleId.value) })
}

// 작업이 끝나면 제안을 읽고, 주소에 작업 id 를 남긴다.
watch(
  () => ai.status.value,
  (status) => {
    if (status !== 'succeeded' || ai.jobId.value === null) return
    const id = String(ai.jobId.value)
    router.replace({ name: 'ExperimentProposal', query: { ...route.query, aiJobId: id } })
    loadProposals(id)
  },
)

// 429(요청 한도 초과)는 따로 안내한다. 한도 기준(횟수·기간)이 명세에 없어 구체적인 숫자는 쓰지 않는다.
const aiError = computed(() =>
  ai.error.value?.status === 429
    ? {
        ...ai.error.value,
        message: 'AI 요청 한도를 넘었어요. 잠시 뒤에 다시 시도하거나 직접 작성해 주세요.',
      }
    : ai.error.value,
)

const writeLink = computed(() => ({
  name: 'ExperimentList',
  query: { new: '1', ...(jobRoleId.value ? { jobRoleId: jobRoleId.value } : {}) },
}))

function onAccepted(experiment) {
  router.push({ name: 'ExperimentDetail', params: { id: experiment.id } })
}

const basis = computed(() => {
  const parts = [
    roleName.value ? `기준: ${roleName.value}` : '직무를 고르면 그 직무에 맞춰 제안해요',
  ]
  if (availableMinutes.value) parts.push(`주 ${availableMinutes.value}분`)
  return parts.join(' · ')
})
</script>

<template>
  <div class="page">
    <header class="page__head">
      <div>
        <h1>AI 실험 제안</h1>
        <p class="page__basis">{{ basis }}</p>
      </div>
    </header>

    <BaseCard>
      <div class="ask">
        <div class="ask__role">
          <!-- 제안을 받는 동안에는 직무를 못 바꾸게 한다. 바꾸면 이전 직무의 제안이 새 직무 이름 아래 뜬다. -->
          <BaseSelect
            :model-value="jobRoleId"
            :disabled="busy"
            label="직무"
            :hint="
              rolesError
                ? '직무 목록을 불러오지 못했어요. 새로고침한 뒤 다시 골라 주세요.'
                : jobRoleId
                  ? ''
                  : '제안받을 직무를 먼저 골라 주세요.'
            "
            @update:model-value="onRoleChange"
          >
            <option value="" disabled>직무를 골라 주세요</option>
            <option v-for="role in roles" :key="role.id" :value="String(role.id)">
              {{ role.name }}
            </option>
          </BaseSelect>
        </div>
        <BaseButton
          :loading="busy"
          :disabled="proposalsLoading || !jobRoleId"
          @click="requestProposals"
        >
          {{ proposalsLoaded || ai.status.value !== 'idle' ? '다시 제안 받기' : 'AI 제안 받기' }}
        </BaseButton>
      </div>
    </BaseCard>

    <AiStatus :status="ai.status.value" :error="aiError" @retry="ai.retry()">
      AI 제안이 안 돼도
      <RouterLink :to="writeLink">직접 작성</RouterLink>
      할 수 있어요.
    </AiStatus>

    <div v-if="proposalsLoading" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="proposalsError"
      :message="
        proposalsError.status === 404
          ? '이 제안을 찾을 수 없어요. 새로 받아 볼까요?'
          : proposalsError.message
      "
      :request-id="proposalsError.requestId"
    >
      <BaseButton
        v-if="proposalsError.status !== 404 && aiJobId"
        variant="secondary"
        @click="loadProposals(aiJobId)"
      >
        다시 시도
      </BaseButton>
      <BaseButton v-else variant="secondary" :disabled="!jobRoleId" @click="requestProposals">
        새로 받기
      </BaseButton>
    </LoadError>

    <BaseEmpty
      v-else-if="proposalsLoaded && proposals.length === 0"
      message="이번에는 맞는 제안을 만들지 못했어요."
    >
      <BaseButton :disabled="!jobRoleId" @click="requestProposals">다시 제안 받기</BaseButton>
    </BaseEmpty>

    <ul v-else-if="proposals.length" class="proposals">
      <li v-for="proposal in proposals" :key="proposal.id">
        <ProposalCard :proposal="proposal" @accepted="onAccepted" @forbidden="router.push('/')" />
      </li>
    </ul>

    <p class="page__write">
      직접 정하고 싶다면
      <RouterLink :to="writeLink">직접 작성하기</RouterLink>
    </p>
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

.page__basis {
  margin-top: var(--space-1);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.page__center {
  display: flex;
  justify-content: center;
  padding: var(--space-8);
}

.page__write {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
  text-align: center;
}

.ask {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--space-3);
}

.ask__role {
  flex: 1 1 14rem;
  min-width: 0;
}

.proposals {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}
</style>
