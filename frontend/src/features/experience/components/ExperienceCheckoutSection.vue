<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { scrollBehaviorValue } from '@/utils/motion'
import type { NewRecordCheckin } from '../composables/useNewRecordCheckin'
import ExperienceCheckinFields from './ExperienceCheckinFields.vue'

// 새 경험 기록 작성 화면의 체크아웃 칸. 체크아웃만 저장에 실패한 안내와 전후 비교 반영 중 안내를 저장 버튼 앞에 보여 준다.
interface Props {
  checkout: NewRecordCheckin
}

const props = defineProps<Props>()
const {
  values,
  errors,
  roles,
  rolesLoading,
  rolesError,
  savedId,
  failure,
  failureDetail,
  returning,
  clearError,
  loadRoles,
} = props.checkout

// 아래에 붙어 있는 저장 버튼에 가리지 않게 실패 안내를 화면 가운데로 올린다
const failureBox = ref<HTMLElement | null>(null)
watch(failure, async (message) => {
  if (!message) return
  await nextTick()
  failureBox.value?.scrollIntoView({ block: 'center', behavior: scrollBehaviorValue() })
})
</script>

<template>
  <section
    class="flex flex-col gap-4.5 border-t border-line pt-5"
    aria-labelledby="record-checkin-title"
  >
    <h2 id="record-checkin-title" class="font-heading text-title-sm text-ink">
      1분 체크아웃 · 해 보니 어땠나요?
    </h2>
    <ExperienceCheckinFields
      :model-value="values"
      :errors="errors"
      :roles="roles"
      :roles-loading="rolesLoading"
      :roles-error="rolesError"
      @clear="clearError"
      @retry="loadRoles"
    />
    <div
      v-if="failure"
      ref="failureBox"
      class="rounded-row border border-danger-line p-3.5 text-sm text-danger-ink"
      role="alert"
    >
      <p>{{ failure }}</p>
      <p v-if="failureDetail" class="text-xs">{{ failureDetail }}</p>
      <RouterLink
        v-if="savedId !== null"
        class="mt-1 inline-block font-semibold underline"
        :to="{ name: 'ExperienceDetail', params: { id: savedId } }"
      >
        저장한 기록 보기
      </RouterLink>
    </div>
    <p
      v-if="returning"
      class="m-0 rounded-row bg-chip-neutral px-4 py-3 text-sm text-ink-soft"
      role="status"
    >
      새 기록을 전후 비교에 반영하는 중이에요.
    </p>
  </section>
</template>
