<script setup lang="ts">
import { ref } from 'vue'
import { COMPARE_SOURCE_NOTE } from '@/api/jobCompare'
import AiQuotaNotice from '@/components/ai/AiQuotaNotice.vue'
import AiStatus from '@/components/ai/AiStatus.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import type { CompareChip } from '@/types/jobCompare'
import { AI_STAGES } from '@/utils/aiWaitStages'
import { formatMonthDayTime } from '@/utils/formatDate'
import { useJobCompare } from '../composables/useJobCompare'
import type { JobPair } from '../jobCompareRules'
import CompareBaseline from './CompareBaseline.vue'
import CompareEvidenceModal from './CompareEvidenceModal.vue'
import CompareGuestSample from './CompareGuestSample.vue'
import CompareItem from './CompareItem.vue'
import CompareProblem from './CompareProblem.vue'

// 그래프 아래의 AI 정리. "AI로 차이 정리하기"를 눌러야 요청한다. 관점마다 두 줄만 보이고 전체 문장과 근거는 눌러서 본다.
// 숫자와 "신입 기준선"은 서버가 정한 값이고, AI는 직무마다 문장만 쓴다. 요청·상태는 useJobCompare 가 맡는다.
interface Props {
  pair: JobPair
}

const { pair } = defineProps<Props>()
const { auth, ai, compare, unreadable, isBusy, problem, loginTarget, request } = useJobCompare(
  () => pair,
)

// 근거 칩을 누르면 원문 창을 연다. 닫아도 칩은 남겨 둔다(닫히는 동안 제목이 비지 않게).
const chip = ref<CompareChip | null>(null)
const chipOpen = ref(false)
function openChip(picked: CompareChip) {
  chip.value = picked
  chipOpen.value = true
}
</script>

<template>
  <section class="flex flex-col gap-5" aria-label="AI 정리">
    <!-- 비회원: 서버가 회원 전용이라 요청하지 않고 로그인을 안내한다. 아래에 읽기 전용 샘플을 함께 보여 준다 -->
    <template v-if="!auth.isLoggedIn">
      <div class="flex flex-col gap-3">
        <h3 class="text-body-md font-semibold text-ink">AI 정리는 로그인하면 쓸 수 있어요</h3>
        <p class="text-sm text-ink-soft">
          두 직무의 차이를 AI가 근거를 읽고 정리해 드려요. 그래프는 로그인 없이 계속 볼 수 있어요.
        </p>
        <div class="flex flex-wrap gap-2">
          <BaseButton :to="loginTarget">로그인하기</BaseButton>
        </div>
      </div>
      <CompareGuestSample :login-target="loginTarget" />
    </template>

    <!-- 그래프만으로 충분할 수 있어 누를 때만 AI 한도를 쓴다(12/23). 중단한 작업이 있으면 아래 AiStatus 가 이어 보기를 보인다 -->
    <div
      v-else-if="ai.status.value === 'idle' && !ai.stoppedWaiting.value"
      class="flex flex-col items-start gap-2"
    >
      <BaseButton @click="request()">AI로 차이 정리하기</BaseButton>
      <AiQuotaNotice />
    </div>

    <!-- 서버가 접수를 거절했다(400·404·409): 같은 요청을 다시 보내도 소용없다 -->
    <CompareProblem
      v-else-if="ai.status.value === 'failed' && problem && ai.error.value"
      :error="ai.error.value"
      :rekey="problem === 'rekey'"
      @rekey="request(true)"
    />

    <template v-else-if="ai.status.value !== 'succeeded'">
      <AiStatus
        :status="ai.status.value"
        :error="ai.error.value"
        feature="JOB_COMPARE"
        :stages="AI_STAGES.jobCompare"
        cancelable
        :resumable="ai.stoppedWaiting.value"
        @retry="ai.retry()"
        @cancel="ai.cancel()"
        @resume="ai.resume()"
      >
        AI 비교가 안 돼도 직무 상세는 그대로 볼 수 있어요.
      </AiStatus>
    </template>

    <!-- 결과를 받았지만 직무 두 개를 읽지 못한 경우 -->
    <BaseCard v-else-if="unreadable" gap="md" role="alert">
      <h2 class="font-heading text-title-md text-ink">결과를 읽지 못했어요</h2>
      <p class="text-body-md text-ink-soft">
        받은 내용의 모양이 달라 화면에 그리지 못했어요. 다시 받기를 눌러 한 번 더 시도해 주세요.
      </p>
      <div>
        <BaseButton variant="secondary" @click="request(true)">다시 받기</BaseButton>
        <AiQuotaNotice class="mt-2 block" />
      </div>
    </BaseCard>

    <template v-else-if="compare">
      <BaseCard v-if="compare.summary" title="한 줄 요약" gap="tight">
        <p class="text-body-md break-words text-ink">{{ compare.summary }}</p>
      </BaseCard>

      <CompareItem
        v-for="item in compare.items"
        :key="item.aspect"
        :item="item"
        :roles="compare.roles"
        @open="openChip"
      />

      <CompareBaseline :baseline="compare.baseline" :roles="compare.roles" @open="openChip" />

      <BaseCard v-if="compare.uncertainties.length" title="불확실한 점" gap="tight">
        <ul class="flex list-disc flex-col gap-1.5 pl-5 text-sm text-ink-soft">
          <li v-for="(note, i) in compare.uncertainties" :key="i" class="break-words">
            {{ note }}
          </li>
        </ul>
      </BaseCard>

      <p class="text-xs text-ink-soft">{{ COMPARE_SOURCE_NOTE }}</p>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="text-xs text-ink-muted">
          <template v-if="formatMonthDayTime(ai.finishedAt.value)">
            {{ formatMonthDayTime(ai.finishedAt.value) }} 생성 ·
          </template>
          다시 받으면 오늘 AI 횟수를 1회 써요.
          <AiQuotaNotice />
        </p>
        <BaseButton variant="secondary" :disabled="isBusy" @click="request(true)">
          다시 받기
        </BaseButton>
      </div>
    </template>

    <CompareEvidenceModal v-model="chipOpen" :chip="chip" />
  </section>
</template>
