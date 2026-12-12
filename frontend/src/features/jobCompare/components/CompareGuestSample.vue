<script setup lang="ts">
import { ref } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { COMPARE_SOURCE_NOTE } from '@/api/jobCompare'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import type { CompareChip } from '@/types/jobCompare'
import { GUEST_SAMPLE_ORIGIN, guestCompareSample } from '../jobCompareSample'
import CompareEvidenceModal from './CompareEvidenceModal.vue'
import CompareItem from './CompareItem.vue'

// 비회원에게 보여 주는 읽기 전용 샘플(QA 결정 D-5). 고정 데이터만 쓰고 서버·AI는 부르지 않는다.
// 다시 받기·저장·직무 고르기처럼 동작하는 버튼은 두지 않는다. 신입 기준선·불확실한 점은 검토표에 없어 그리지 않는다.
interface Props {
  loginTarget: RouteLocationRaw
}

defineProps<Props>()

const sample = guestCompareSample()

const chip = ref<CompareChip | null>(null)
const chipOpen = ref(false)
function openChip(picked: CompareChip) {
  chip.value = picked
  chipOpen.value = true
}
</script>

<template>
  <section v-if="sample" class="flex flex-col gap-6" aria-label="직무 비교 샘플">
    <BaseCard gap="md" :title="`샘플 · ${sample.roles.a.name} · ${sample.roles.b.name}`">
      <p class="text-body-md text-ink">
        샘플이에요. 로그인하면 내가 고른 두 직무로 받을 수 있어요.
      </p>
      <p class="text-sm text-ink-soft">{{ GUEST_SAMPLE_ORIGIN }}</p>
      <div><BaseButton :to="loginTarget">로그인하고 내 직무로 받기</BaseButton></div>
    </BaseCard>

    <BaseCard v-if="sample.summary" title="한 줄 요약" gap="tight">
      <p class="text-body-md break-words text-ink">{{ sample.summary }}</p>
    </BaseCard>

    <CompareItem
      v-for="item in sample.items"
      :key="item.aspect"
      :item="item"
      :roles="sample.roles"
      @open="openChip"
    />

    <p class="text-xs text-ink-soft">{{ COMPARE_SOURCE_NOTE }}</p>

    <CompareEvidenceModal v-model="chipOpen" :chip="chip" />
  </section>
</template>
