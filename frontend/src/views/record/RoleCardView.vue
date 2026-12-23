<script setup lang="ts">
import RoleCardOptions from '@/components/analysis/RoleCardOptions.vue'
import RoleCardPreview from '@/components/analysis/RoleCardPreview.vue'
import RoleCardUnavailable from '@/components/analysis/RoleCardUnavailable.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseConfirm from '@/components/common/BaseConfirm.vue'
import BaseStatus from '@/components/common/BaseStatus.vue'
import { analysisLook } from '@/utils/statusMark'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import LoadError from '@/components/record/LoadError.vue'
import { MAX_ROLES, useRoleCard } from '@/features/analysis/composables/useRoleCard'
import { useRoleCardExport } from '@/features/analysis/composables/useRoleCardExport'

// S-28 직무 희망 카드 (JL17, A안). 저장 없이 최신 분석과 완료한 실험으로 카드를 그리고, 이미지 저장·인쇄로 공유한다.
// 상태와 요청은 useRoleCard, 한 줄 소개와 이미지 저장·나가기 확인은 useRoleCardExport 가 맡고 이 파일은 화면을 조립한다. 인쇄할 때는 print:hidden 인 것(컨트롤)이 숨고 카드만 남는다.
const card = useRoleCard()
const { analysis, showNickname, printStampEl } = card
const { intro, cardIntro, cardEl, saving, saveImage, leaveOpen, confirmLeave } = useRoleCardExport(
  () => `직무희망카드_${analysis.value?.periodEnd ?? ''}.png`,
)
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
      <!-- 처음 불러오는 동안에도 버튼 자리는 잠긴 채로 보인다. -->
      <div
        v-if="card.canPrint.value || (card.loading.value && !card.loaded.value)"
        class="flex items-center gap-2"
      >
        <BaseButton
          size="sm"
          variant="secondary"
          :disabled="!card.canPrint.value"
          @click="card.printCard"
        >
          인쇄
        </BaseButton>
        <BaseButton
          size="sm"
          :disabled="!card.canPrint.value || card.skillsLoading.value"
          :loading="saving"
          loading-text="저장 중"
          @click="saveImage"
        >
          이미지 저장
        </BaseButton>
      </div>
    </BasePageHeader>

    <BaseSkeletonArea
      v-if="card.loading.value && !card.loaded.value"
      class="grid items-start gap-5 lg:grid-cols-[7fr_5fr] print:hidden"
    >
      <BaseSkeleton shape="block" size-class="h-140 lg:h-143" />
      <BaseSkeleton shape="block" size-class="h-140" />
    </BaseSkeletonArea>

    <div v-else-if="card.error.value" class="print:hidden">
      <LoadError :message="card.error.value.message" :request-id="card.error.value.requestId">
        <BaseButton variant="secondary" @click="card.load">다시 시도</BaseButton>
      </LoadError>
    </div>

    <!-- 분석 없음 · 오래됨·근거 삭제 · 고를 수 있는 직무 없음(경험 2건·체크아웃 2일 미만) -->
    <RoleCardUnavailable
      v-else-if="!analysis || !card.isCurrent.value || !card.hasSelectable.value"
      class="print:hidden"
      :status="analysis?.status ?? null"
    />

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
      <div class="grid items-start gap-5 lg:grid-cols-[7fr_5fr] print:block">
        <div ref="cardEl" class="min-w-0">
          <RoleCardPreview
            :roles="card.selectedRoles.value"
            :skills="card.skills.value"
            :intro="cardIntro"
            :experiment="card.cardExperiment.value"
            :period-end="analysis.periodEnd"
            :nickname="card.cardNickname.value"
          />
        </div>
        <RoleCardOptions
          v-model:intro="intro"
          v-model:show-nickname="showNickname"
          class="min-w-0 print:hidden"
          :roles="card.roleOptions.value"
          :selected-ids="card.selectedIds.value"
          :max="MAX_ROLES"
          :experiments="card.experimentOptions.value"
          :chosen-experiment-id="card.chosenExperiment.value?.id ?? null"
          :experiments-error="card.experimentsError.value"
          @pick-role="card.pickRole"
          @pick-experiment="card.pickExperiment"
          @retry="card.load"
        />
      </div>
    </template>

    <BaseConfirm
      v-model="leaveOpen"
      title="이 화면을 나갈까요?"
      message="한 줄 소개는 저장되지 않아요. 남기려면 이미지로 저장하거나 인쇄해 주세요."
      confirm-label="나가기"
      @confirm="confirmLeave"
    />
  </div>
</template>
