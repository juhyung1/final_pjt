<script setup lang="ts">
import { computed } from 'vue'
import RoleCardRole from '@/components/analysis/RoleCardRole.vue'
import type { AnalysisScore } from '@/types/analysis'

// S-28 카드 본문(12/23 디자인 v2). 화면과 이미지 저장은 남색 바탕, 인쇄는 흰 바탕(print:)이다.
// 직무 1~2개와 실험 1건을 한 장으로 보여 준다. 직무끼리 순위·차이·우열은 넣지 않는다.
interface CardExperiment {
  task: string
  budgetMinutes: number | null
  completedDate?: string | null
}

interface Props {
  roles: AnalysisScore[]
  /** 직무 번호 → 역량 이름들 */
  skills: Record<number, string[]>
  /** 한 줄 소개. 비어 있으면 줄을 뺀다 */
  intro?: string
  experiment?: CardExperiment | null
  periodEnd?: string
  /** 비어 있으면 카드에 이름을 쓰지 않는다 */
  nickname?: string
}

const {
  roles,
  skills,
  intro = '',
  experiment = null,
  periodEnd = '',
  nickname = '',
} = defineProps<Props>()

const title = computed(() => (nickname ? `${nickname}님의 직무 희망` : '직무 희망 카드'))
</script>

<template>
  <!-- 인쇄 높이 예산: RoleCardView 안쪽 여백 30mm + 카드 240mm = 270mm. 바깥 <main> 의 위·아래 여백(92px ≈ 24mm)은 printPage.ts 가 인쇄할 때 0 으로 둬서
       예산에 넣지 않는다. 이전에는 이 여백까지 합쳐 약 294mm 라 A4(297mm)에 3mm 만 남았고, 쪽 안쪽 높이가 그보다 조금만 낮아도(Letter 높이 279mm 등)
       카드가 통째로 2쪽으로 밀렸다. 쪽 안쪽 높이(100vh)가 더 낮으면 그에 맞춰 줄어든다. -->
  <article
    class="flex flex-col gap-6 rounded-lg bg-ink p-6 text-white sm:p-8 print:min-h-[min(240mm,calc(100vh_-_32mm))] print:break-inside-avoid print:border print:border-line-card print:bg-surface print:text-ink"
    aria-labelledby="role-card-title"
  >
    <header class="flex items-start justify-between gap-4">
      <div class="flex min-w-0 flex-col gap-1">
        <h2 id="role-card-title" class="m-0 font-heading text-title-sm wrap-anywhere">
          {{ title }}
        </h2>
        <p v-if="periodEnd" class="m-0 text-xs text-ink-on print:text-ink-muted">
          <time :datetime="periodEnd">{{ periodEnd }}</time> 기준
        </p>
      </div>
      <!-- 인쇄할 때는 쪽 머리글(RoleCardView)에 "Fitroute" 가 있어 같은 이름이 두 번 나오지 않게 숨긴다. 화면·이미지에서는 그대로 보인다. -->
      <span class="text-body-md font-bold text-primary-300 print:hidden">Fitroute</span>
    </header>

    <p v-if="intro" class="m-0 text-lg wrap-anywhere text-ink-on print:text-ink">{{ intro }}</p>

    <!-- 직무가 둘이면 넓은 화면에서 나란히, 좁은 화면(360px)에서는 위아래로 쌓인다. -->
    <div class="flex flex-wrap gap-x-6 gap-y-8">
      <RoleCardRole
        v-for="role in roles"
        :key="role.jobRoleId"
        :role="role"
        :skills="skills[role.jobRoleId] ?? []"
        :is-compact="roles.length > 1"
      />
    </div>

    <p
      v-if="experiment"
      class="m-0 flex flex-col gap-1.5 border-t border-white/20 pt-5 print:border-line"
    >
      <span class="text-xs font-semibold text-ink-on print:text-ink-muted">해 본 실험</span>
      <span class="text-lg font-semibold wrap-anywhere">{{ experiment.task }}</span>
      <span class="text-xs text-ink-on print:text-ink-muted">
        {{ experiment.budgetMinutes }}분
        <template v-if="experiment.completedDate">
          · <time :datetime="experiment.completedDate">{{ experiment.completedDate }}</time> 완료
        </template>
        <template v-else> · 완료</template>
      </span>
    </p>

    <footer class="mt-auto text-xs text-ink-on print:text-ink-muted">
      직무를 고르기 위한 참고 값이에요. 직무 사이의 순위는 아니에요.
    </footer>
  </article>
</template>
