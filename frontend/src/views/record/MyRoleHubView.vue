<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import { buildHubCards, scoreLine } from '@/features/myRole/myRoleHub'
import { useMyRoleHub } from '@/features/myRole/useMyRoleHub'

// 내 직무 허브: 찾기 어려운 기능(희망 카드·직무 비교·공유 관리·진행 기록)을 한 화면에서 닿게 한다.
// 상태와 요청은 useMyRoleHub 가 맡고, 카드 목록·비활성 이유는 myRoleHub.ts 가 정한다.
const hub = useMyRoleHub()
const cards = computed(() => buildHubCards(hub.analysis.value !== null))
</script>

<template>
  <div class="flex w-full flex-col gap-6">
    <BasePageHeader
      eyebrow="직무"
      title="내 직무"
      description="희망 직무와 최근 분석을 보고, 카드·비교·공유·진행 기록으로 바로 가요."
    />

    <div v-if="hub.loading.value && !hub.loaded.value" class="flex justify-center p-10">
      <BaseSpinner size="lg" />
    </div>

    <LoadError
      v-else-if="hub.error.value"
      :message="hub.error.value.message"
      :request-id="hub.error.value.requestId"
    >
      <BaseButton variant="secondary" @click="hub.load">다시 시도</BaseButton>
    </LoadError>

    <template v-else>
      <BaseCard title="내 희망 직무">
        <ul v-if="hub.interestRoles.value.length" class="m-0 flex list-none flex-wrap gap-2 p-0">
          <li v-for="role in hub.interestRoles.value" :key="role.id">
            <BaseChip>{{ role.name }}</BaseChip>
          </li>
        </ul>
        <BaseEmpty v-else message="아직 고른 직무가 없어요. 직무를 둘러보고 골라 보세요.">
          <BaseButton variant="secondary" :to="{ name: 'JobList' }">직무 고르기</BaseButton>
        </BaseEmpty>
      </BaseCard>

      <BaseCard title="최근 분석">
        <div v-if="hub.analysis.value" class="flex flex-col gap-3">
          <p class="m-0 text-label text-ink-muted">
            기준
            <time :datetime="hub.analysis.value.periodStart">{{ hub.analysis.value.periodStart }}</time>
            ~
            <time :datetime="hub.analysis.value.periodEnd">{{ hub.analysis.value.periodEnd }}</time>
          </p>
          <ul class="m-0 flex list-none flex-col gap-2 p-0">
            <li v-for="s in hub.analysis.value.scores" :key="s.jobRoleId" class="text-body-md text-ink">
              <span class="font-bold">{{ s.jobRoleName }}</span>
              <span class="text-ink-soft"> · {{ scoreLine(s.experienceScore, s.preferenceScore) }}</span>
            </li>
          </ul>
          <div><BaseButton variant="secondary" :to="{ name: 'Analysis' }">분석 보기</BaseButton></div>
        </div>
        <BaseEmpty v-else message="아직 분석이 없어요. 경험을 기록하고 분석을 시작해 보세요.">
          <BaseButton :to="{ name: 'Analysis' }">분석 시작하기</BaseButton>
        </BaseEmpty>
      </BaseCard>

      <section class="flex flex-col gap-4.5" aria-labelledby="my-role-links">
        <h2 id="my-role-links" class="font-heading text-title-card text-ink">바로가기</h2>
        <ul class="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2">
          <li v-for="card in cards" :key="card.key">
            <BaseCard as="div" padding="md" class="h-full">
              <p class="m-0 text-body-md font-bold text-ink">{{ card.title }}</p>
              <p class="m-0 text-xs text-ink-soft">{{ card.text }}</p>
              <BaseButton
                variant="secondary"
                :to="card.disabledReason ? undefined : card.to"
                :disabled="card.disabledReason !== null"
                :disabled-reason="card.disabledReason ?? undefined"
              >
                열기
              </BaseButton>
            </BaseCard>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
