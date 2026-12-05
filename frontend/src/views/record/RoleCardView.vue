<script setup lang="ts">
import RoleCardExperimentPicker from '@/components/analysis/RoleCardExperimentPicker.vue'
import RoleCardPreview from '@/components/analysis/RoleCardPreview.vue'
import RoleCardRolePicker from '@/components/analysis/RoleCardRolePicker.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import { MAX_ROLES, useRoleCard } from '@/features/analysis/composables/useRoleCard'
import { chipToneOf } from '@/utils/analysisTone'

// S-28 역할 희망 카드 (JL17, A안). 저장 없이 최신 분석과 완료한 실험으로 카드를 그리고, 브라우저 인쇄·캡처로 공유한다.
// 상태와 요청은 useRoleCard 가 맡고 이 파일은 화면을 조립한다. 인쇄할 때는 print:hidden 인 것(컨트롤)이 숨고 카드만 남는다.
const card = useRoleCard()
const { analysis, showNickname } = card
</script>

<template>
  <div class="flex w-full max-w-192 flex-col gap-4 print:max-w-none">
    <header class="flex flex-wrap items-start justify-between gap-3 print:hidden">
      <div class="flex flex-col gap-1.5">
        <h1 class="font-heading text-display font-bold text-ink">역할 희망 카드</h1>
        <p class="text-body-md text-ink-soft">
          직무 1~2개와 해 본 실험 1건을 한 장으로 모아 멘토·팀원에게 보여 줄 수 있어요.
        </p>
      </div>
      <p
        v-if="analysis"
        class="flex flex-wrap items-center gap-x-3 gap-y-2 text-body-sm text-ink-muted"
      >
        <span>
          기준
          <time :datetime="analysis.periodStart">{{ analysis.periodStart }}</time>
          ~
          <time :datetime="analysis.periodEnd">{{ analysis.periodEnd }}</time>
        </span>
        <BaseChip v-if="card.statusView.value" :tone="chipToneOf(card.statusView.value.tone)">
          {{ card.statusView.value.label }}
        </BaseChip>
      </p>
    </header>

    <div
      v-if="card.loading.value && !card.loaded.value"
      class="flex justify-center p-10 print:hidden"
    >
      <BaseSpinner size="lg" />
    </div>

    <div v-else-if="card.error.value" class="print:hidden">
      <LoadError :message="card.error.value.message" :request-id="card.error.value.requestId">
        <BaseButton variant="secondary" @click="card.load">다시 시도</BaseButton>
      </LoadError>
    </div>

    <!-- 분석 없음 -->
    <BaseCard v-else-if="!analysis" class="print:hidden">
      <BaseEmpty message="분석을 먼저 해 보세요. 분석한 점수로 카드를 만들어 드려요.">
        <RouterLink class="text-body-sm font-semibold text-primary" :to="{ name: 'Analysis' }">
          직무 분석으로 가기
        </RouterLink>
      </BaseEmpty>
    </BaseCard>

    <!-- 오래됨·근거 삭제: 카드를 만들지 않고 다시 분석하도록 안내한다 -->
    <BaseCard v-else-if="!card.isCurrent.value" class="print:hidden">
      <BaseEmpty
        :message="
          analysis.status === 'INVALIDATED'
            ? '근거로 쓴 기록이 지워져서 이 분석으로는 카드를 만들 수 없어요. 다시 분석해 주세요.'
            : '기록이 바뀌었어요. 다시 분석해 주세요.'
        "
      >
        <RouterLink class="text-body-sm font-semibold text-primary" :to="{ name: 'Analysis' }">
          직무 분석에서 다시 분석하기
        </RouterLink>
      </BaseEmpty>
    </BaseCard>

    <!-- 고를 수 있는 직무가 없음: 경험 2건·체크인 2일 미만 -->
    <BaseCard v-else-if="!card.hasSelectable.value" class="print:hidden">
      <BaseEmpty
        message="카드에 쓸 점수가 아직 없어요. 해본 정도는 경험이 2건 이상, 다시 하고 싶은 정도는 체크인이 2일 이상 쌓이면 보여 드려요."
      >
        <RouterLink class="text-body-sm font-semibold text-primary" :to="{ name: 'Analysis' }">
          직무 분석 보기
        </RouterLink>
      </BaseEmpty>
    </BaseCard>

    <template v-else>
      <BaseCard title="카드에 넣을 것" class="print:hidden">
        <form class="flex flex-col gap-5" @submit.prevent>
          <RoleCardRolePicker
            :roles="card.roleOptions.value"
            :selected-ids="card.selectedIds.value"
            :max="MAX_ROLES"
            @toggle="card.toggleRole"
          />
          <RoleCardExperimentPicker
            :options="card.experimentOptions.value"
            :chosen-id="card.chosenExperiment.value?.id ?? null"
            :error="card.experimentsError.value"
            @pick="card.pickExperiment"
            @retry="card.load"
          />
          <div>
            <label class="flex min-h-10 items-start gap-2 py-1 text-body-md text-ink">
              <input v-model="showNickname" class="mt-1 size-4.5 flex-none" type="checkbox" />
              <span>카드에 내 닉네임 보이기</span>
            </label>
            <p class="mt-1 text-body-sm text-ink-muted">
              기본은 숨김이에요. 실명·아이디는 어떤 경우에도 넣지 않아요.
            </p>
          </div>
        </form>
      </BaseCard>

      <RoleCardPreview
        v-if="card.selectedRoles.value.length > 0"
        :roles="card.selectedRoles.value"
        :experiment="card.cardExperiment.value"
        :period-start="analysis.periodStart"
        :period-end="analysis.periodEnd"
        :nickname="card.cardNickname.value"
      />
      <p v-else class="text-body-sm text-ink-muted print:hidden" role="status">
        직무를 하나 이상 골라 주세요.
      </p>

      <div class="flex flex-wrap items-center gap-3 print:hidden">
        <BaseButton :disabled="!card.canPrint.value" @click="card.printCard">인쇄하기</BaseButton>
        <p class="text-body-sm text-ink-muted">
          인쇄 창에서 PDF로 저장하거나 화면을 캡처해 공유할 수 있어요. 카드는 저장되지 않아요.
        </p>
      </div>
    </template>
  </div>
</template>
