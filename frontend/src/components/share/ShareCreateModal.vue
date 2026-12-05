<script setup>
import { computed, reactive, ref, toRefs, watch } from 'vue'
import { toApiError } from '@/api/http'
import {
  DEFAULT_EXPIRY_DAYS,
  EXPIRY_DAYS,
  MAX_OPEN_SHARES,
  VISIBLE_TO_MENTOR,
  buildShareUrl,
  createShare,
  defaultShareRoleId,
  emptyCreateState,
  endCreateSession,
  expiryLabel,
  listMyShares,
  runCreate,
  shareBlockReason,
  shareErrorMessage,
  shareLimitReached,
  shareRoleLabel,
  startCreateSession,
} from '@/api/shares'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseModal from '@/components/base/BaseModal.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import ShareLinkReveal from '@/components/share/ShareLinkReveal.vue'

// S-10 "멘토에게 공유" 모달 (JL15). 직무 하나를 골라 읽기 전용 링크를 만든다.
// 근거 경험 공개와 닉네임 공개는 꺼 둔 것이 기본이다. 한도(열린 5개)와 근거가 지워진 분석은 요청 전에 미리 알려 준다.
// 만든 링크의 토큰 원문은 이 모달이 열려 있는 동안 화면 상태에만 있고, 닫으면 지운다.
const open = defineModel({ type: Boolean, default: false })

const props = defineProps({
  analysis: { type: Object, required: true },
  initialRoleId: { type: Number, default: null },
})

const jobRoleId = ref(null)
const includeExperiences = ref(false)
const showNickname = ref(false)
const expiresInDays = ref(DEFAULT_EXPIRY_DAYS)

// 만드는 중·방금 만든 링크({ url, expiresAt })·오류. 모달이 열려 있는 동안을 한 세션으로 세어(shareFlows.ts),
// 응답을 기다리는 사이에 닫았다 다시 열면 옛 요청(옛 공개 범위)의 응답을 버린다.
const flow = reactive(emptyCreateState())
const { creating, error, created } = toRefs(flow)

// 열려 있는 공유 수를 미리 알려 한도에 닿으면 만들기를 막는다. 서버가 주는 전체 기준 openCount 를 쓴다
// (목록은 만든 순 쪽이라 기록이 50건을 넘으면 열려 있는 링크가 첫 쪽 밖에 있을 수 있다). 한 건만 받으면 된다.
// 못 받으면(null) 막지 않고 서버가 판단한다.
const openCount = ref(null)
let loadSeq = 0
async function loadMine() {
  const seq = ++loadSeq
  try {
    const data = await listMyShares({ page: 0, size: 1 })
    if (seq === loadSeq) openCount.value = data.openCount
  } catch {
    if (seq === loadSeq) openCount.value = null
  }
}

const blockReason = computed(() => shareBlockReason(props.analysis))
const limitReached = computed(() => shareLimitReached(openCount.value))

watch(open, (isOpen) => {
  if (isOpen) {
    jobRoleId.value = defaultShareRoleId(props.analysis, props.initialRoleId)
    includeExperiences.value = false
    showNickname.value = false
    expiresInDays.value = DEFAULT_EXPIRY_DAYS
    startCreateSession(flow)
    loadMine()
  } else {
    loadSeq++
    endCreateSession(flow) // 토큰 원문을 화면 상태에서 지운다
  }
})

async function onCreate() {
  if (blockReason.value || limitReached.value || jobRoleId.value === null) return
  // 보낼 값은 누른 순간의 선택으로 정한다. 응답이 늦게 와도 그 사이에 바뀐 체크박스와 섞이지 않는다.
  const options = {
    analysisId: props.analysis.id,
    jobRoleId: jobRoleId.value,
    includeExperiences: includeExperiences.value,
    showNickname: showNickname.value,
    expiresInDays: expiresInDays.value,
  }
  await runCreate(flow, () => createShare(options), {
    onSuccess: (result) => {
      loadMine()
      return {
        url: buildShareUrl(result.sharePath, window.location.origin),
        expiresAt: result.expiresAt,
      }
    },
    onDiscard: loadMine, // 닫았다 다시 연 뒤에 온 옛 응답: 링크는 서버에 만들어졌으니 열린 개수만 다시 받는다
    onFail: (e) => {
      const err = toApiError(e)
      // 한도 오류면 개수를 다시 받아 둔다
      if (err.code === 'SHARE_LIMIT') loadMine()
      return shareErrorMessage(err)
    },
  })
}
</script>

<template>
  <BaseModal v-model="open" title="멘토에게 공유">
    <div v-if="created" class="share__body">
      <ShareLinkReveal :url="created.url" :expires-at="created.expiresAt" />
      <p class="share__hint">
        만든 링크는
        <RouterLink :to="{ name: 'Shares' }" @click="open = false">공유 관리</RouterLink>에서
        회수하거나 다시 만들 수 있어요.
      </p>
    </div>

    <form v-else id="share-create-form" class="share__body" @submit.prevent="onCreate">
      <p class="share__hint">
        멘토가 로그인 없이 읽기만 할 수 있는 링크를 만들어요. {{ VISIBLE_TO_MENTOR }}
      </p>

      <p v-if="blockReason" class="share__notice" role="alert">{{ blockReason }}</p>

      <BaseSelect
        v-model="jobRoleId"
        label="공유할 직무"
        :disabled="Boolean(blockReason) || creating"
      >
        <option v-for="score in analysis.scores" :key="score.jobRoleId" :value="score.jobRoleId">
          {{ shareRoleLabel(score) }}
        </option>
      </BaseSelect>

      <fieldset class="share__options" :disabled="Boolean(blockReason) || creating">
        <legend class="share__legend">공개 범위</legend>
        <label class="share__check">
          <input v-model="includeExperiences" type="checkbox" />
          <span
            >근거가 된 경험도 보여 주기
            <small>(날짜·종류·한 일·역량 태그만, 결과물 링크는 빼요)</small></span
          >
        </label>
        <label class="share__check">
          <input v-model="showNickname" type="checkbox" />
          <span>내 닉네임 보여 주기 <small>(끄면 '익명의 탐색자'로 보여요)</small></span>
        </label>
      </fieldset>

      <BaseSelect
        v-model="expiresInDays"
        label="링크 유지 기간"
        hint="최대 30일이고 늘릴 수 없어요. 다시 필요하면 새로 만들어요."
        :disabled="Boolean(blockReason) || creating"
      >
        <option v-for="days in EXPIRY_DAYS" :key="days" :value="days">
          {{ expiryLabel(days) }}
        </option>
      </BaseSelect>

      <p v-if="limitReached" class="share__notice" role="alert">
        열려 있는 공유가 {{ MAX_OPEN_SHARES }}개예요. 쓰지 않는 링크를
        <RouterLink :to="{ name: 'Shares' }" @click="open = false">공유 관리</RouterLink>에서 회수한
        뒤 만들어 주세요.
      </p>
      <p v-if="error" class="share__notice" role="alert">{{ error }}</p>
    </form>

    <template #footer>
      <RouterLink class="share__manage" :to="{ name: 'Shares' }" @click="open = false"
        >공유 관리</RouterLink
      >
      <BaseButton variant="secondary" @click="open = false">{{
        created ? '닫기' : '취소'
      }}</BaseButton>
      <BaseButton
        v-if="!created"
        type="submit"
        form="share-create-form"
        :loading="creating"
        :disabled="Boolean(blockReason) || limitReached || jobRoleId === null"
      >
        링크 만들기
      </BaseButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.share__body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.share__hint {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.share__notice {
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-warning-50);
  font-size: var(--font-size-sm);
  color: var(--color-warning-600);
}

.share__options {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  border: 0;
}

.share__legend {
  padding: 0;
  margin-bottom: var(--space-1);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.share__check {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  font-size: var(--font-size-sm);
}

.share__check input {
  margin-top: 3px;
}

.share__check small {
  color: var(--color-text-muted);
}

.share__manage {
  margin-right: auto;
  align-self: center;
  font-size: var(--font-size-sm);
}
</style>
