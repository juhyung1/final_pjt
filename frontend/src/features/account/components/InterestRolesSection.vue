<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChipSelect from '@/components/common/BaseChipSelect.vue'
import type { JobRole } from '@/types/jobRole'

// 마이페이지 "관심 직무"(Figma S-03): 여러 개 고르는 칩과 저장. 내 정보와 직무 목록을 둘 다 불러왔고 고른 직무가 바뀐 때만 저장할 수 있다.
interface Props {
  roles: JobRole[]
  loaded: boolean
  /** 마지막으로 불러오거나 저장한 값과 다른가. 다를 때만 저장할 수 있다 */
  dirty: boolean
  saving: boolean
}

const { roles } = defineProps<Props>()
const selected = defineModel<number[]>({ required: true })
defineEmits<{ (e: 'save'): void }>()

const options = computed(() => roles.map((role) => ({ value: role.id, label: role.name })))
</script>

<template>
  <BaseCard radius="lg" gap="md" title="관심 직무" as="form" @submit.prevent="$emit('save')">
    <p class="text-label text-ink-soft">여러 개 고를 수 있어요. 홈과 공고 추천에 쓰여요.</p>
    <fieldset :disabled="!loaded" class="m-0 min-w-0 border-0 p-0">
      <BaseChipSelect v-model="selected" :options="options" label="관심 직무" />
    </fieldset>
    <div class="flex justify-end">
      <BaseButton
        class="*:self-end"
        type="submit"
        :disabled="!loaded || !dirty"
        :disabled-reason="loaded && !dirty ? '바뀐 내용이 없어요' : ''"
        :loading="saving"
        loading-text="저장 중…"
      >
        저장
      </BaseButton>
    </div>
  </BaseCard>
</template>
