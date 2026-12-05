<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import { cn } from '@/utils/cn'
import type { RequirementGroups } from '@/types/posting'
import RequirementList from './RequirementList.vue'

// S-20 요구 역량: 필수 · 우대는 2열로, 구분 없음(요건인지 우대인지 알 수 없는 것)은 2열 아래 별도 줄로 보여 준다.
interface Props {
  groups: RequirementGroups
  hasRequirements: boolean
}

defineProps<Props>()

const TITLE = 'mb-3 border-b-2 pb-2 font-heading text-body-lg font-semibold'
</script>

<template>
  <BaseCard title="요구 역량">
    <BaseEmpty v-if="!hasRequirements" message="요구 역량을 검수하고 있어요." />
    <div v-else class="flex flex-col gap-5">
      <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <section aria-labelledby="reqs-required">
          <h3 id="reqs-required" :class="cn(TITLE, 'border-primary-ink text-primary-ink')">필수</h3>
          <p v-if="groups.required.length === 0" class="text-body-sm text-ink-muted">
            적힌 필수 요건이 없어요.
          </p>
          <RequirementList v-else :items="groups.required" />
        </section>
        <section aria-labelledby="reqs-preferred">
          <h3 id="reqs-preferred" :class="cn(TITLE, 'border-success-ink text-success-ink')">
            우대
          </h3>
          <p v-if="groups.preferred.length === 0" class="text-body-sm text-ink-muted">
            적힌 우대 사항이 없어요.
          </p>
          <RequirementList v-else :items="groups.preferred" />
        </section>
      </div>
      <section v-if="groups.unspecified.length" aria-labelledby="reqs-other">
        <h3 id="reqs-other" :class="cn(TITLE, 'border-line text-ink')">
          필수·우대 구분이 적히지 않은 기술
        </h3>
        <RequirementList :items="groups.unspecified" />
      </section>
    </div>
  </BaseCard>
</template>
