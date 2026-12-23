<script setup lang="ts">
import RoleCardExperimentPicker from '@/components/analysis/RoleCardExperimentPicker.vue'
import RoleCardPreview from '@/components/analysis/RoleCardPreview.vue'
import RoleCardRolePicker from '@/components/analysis/RoleCardRolePicker.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseCheckbox from '@/components/common/BaseCheckbox.vue'
import BaseStatus from '@/components/common/BaseStatus.vue'
import { analysisLook } from '@/utils/statusMark'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import LoadError from '@/components/record/LoadError.vue'
import { MAX_ROLES, useRoleCard } from '@/features/analysis/composables/useRoleCard'

// S-28 직무 희망 카드 (JL17, A안). 저장 없이 최신 분석과 완료한 실험으로 카드를 그리고, 브라우저 인쇄·캡처로 공유한다.
// 상태와 요청은 useRoleCard 가 맡고 이 파일은 화면을 조립한다. 인쇄할 때는 print:hidden 인 것(컨트롤)이 숨고 카드만 남는다.
const card = useRoleCard()
const { analysis, showNickname, printStampEl } = card
</script>

<template>
  <!-- 인쇄: 용지 여백을 0 으로 둬서(printPage.ts) 브라우저 머리글·바닥글이 빠지므로, 카드 둘레 여백은 여기서 준다. -->
  <div class="flex w-full flex-col gap-6 print:relative print:max-w-none print:p-[15mm]">
    <BasePageHeader class="print:hidden" title="직무 희망 카드">
      <p
        v-if="analysis"
        class="m-0 flex flex-wrap items-center gap-x-3 gap-y-2 text-label text-ink-muted"
      >
        <span>
          기준
          <time :datetime="analysis.periodStart">{{ analysis.periodStart }}</time>
          ~
          <time :datetime="analysis.periodEnd">{{ analysis.periodEnd }}</time>
        </span>
        <BaseStatus v-if="card.statusView.value" v-bind="analysisLook(analysis.status)">
          {{ card.statusView.value.label }}
        </BaseStatus>
      </p>
      <BaseSkeleton v-else-if="card.loading.value" size-class="h-5 w-60" />
    </BasePageHeader>

    <BaseSkeletonArea
      v-if="card.loading.value && !card.loaded.value"
      class="flex flex-col items-start gap-5 lg:flex-row print:hidden"
    >
      <BaseSkeleton shape="block" size-class="h-177 md:h-151 lg:h-156 lg:w-105 lg:shrink-0" />
      <BaseSkeleton shape="block" size-class="h-92 md:h-88 lg:min-w-0 lg:flex-1" />
    </BaseSkeletonArea>

    <div v-else-if="card.error.value" class="print:hidden">
      <LoadError :message="card.error.value.message" :request-id="card.error.value.requestId">
        <BaseButton variant="secondary" @click="card.load">다시 시도</BaseButton>
      </LoadError>
    </div>

    <!-- 분석 없음 -->
    <BaseCard v-else-if="!analysis" class="print:hidden">
      <BaseEmpty message="분석을 먼저 해 보세요. 분석한 점수로 카드를 만들어 드려요.">
        <RouterLink class="text-sm font-semibold text-primary-600" :to="{ name: 'Analysis' }">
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
        <RouterLink class="text-sm font-semibold text-primary-600" :to="{ name: 'Analysis' }">
          직무 분석에서 다시 분석하기
        </RouterLink>
      </BaseEmpty>
    </BaseCard>

    <!-- 고를 수 있는 직무가 없음: 경험 2건·체크아웃 2일 미만 -->
    <BaseCard v-else-if="!card.hasSelectable.value" class="print:hidden">
      <BaseEmpty
        message="카드에 쓸 점수가 아직 없어요. 해 본 정도는 경험이 2건 이상, 다시 하고 싶은 정도는 체크아웃이 2일 이상 쌓이면 보여 드려요."
      >
        <RouterLink class="text-sm font-semibold text-primary-600" :to="{ name: 'Analysis' }">
          직무 분석 보기
        </RouterLink>
      </BaseEmpty>
    </BaseCard>

    <template v-else>
      <!-- 인쇄 전용 머리글 줄: 화면에는 없고, 인쇄할 때 쪽 윗부분(안쪽 여백 안)에 떠서 카드 높이를 늘리지 않는다(A4 한 쪽).
           왼쪽 시각은 인쇄 직전(beforeprint)에 useRoleCard 가 이 <time> 에 바로 쓴다. -->
      <p
        v-if="card.selectedRoles.value.length > 0"
        class="m-0 hidden justify-between text-xs text-ink-muted print:absolute print:top-[6mm] print:right-[15mm] print:left-[15mm] print:flex"
      >
        <time ref="printStampEl" />
        <span class="font-bold">Fitroute</span>
      </p>
      <div class="flex flex-col items-start gap-5 lg:flex-row print:block">
        <BaseCard title="카드에 넣을 것" class="w-full lg:w-105 lg:shrink-0 print:hidden">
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
              <BaseCheckbox v-model="showNickname" label="카드에 내 닉네임 보이기" />
              <p class="mt-1 text-xs text-ink-muted">
                기본은 숨김이에요. 실명·아이디는 어떤 경우에도 넣지 않아요.
              </p>
            </div>
            <div class="flex flex-col items-start gap-3">
              <BaseButton size="lg" :disabled="!card.canPrint.value" @click="card.printCard">
                인쇄하기
              </BaseButton>
              <p class="text-xs text-ink-muted">
                브라우저 인쇄·캡처로 공유해요. 따로 저장하지 않아요.
              </p>
            </div>
          </form>
        </BaseCard>

        <div class="w-full min-w-0 lg:flex-1">
          <RoleCardPreview
            v-if="card.selectedRoles.value.length > 0"
            :roles="card.selectedRoles.value"
            :experiment="card.cardExperiment.value"
            :period-end="analysis.periodEnd"
            :nickname="card.cardNickname.value"
          />
          <p v-else class="text-sm text-ink-muted print:hidden" role="status">
            직무를 하나 이상 골라 주세요.
          </p>
        </div>
      </div>
    </template>
  </div>
</template>
