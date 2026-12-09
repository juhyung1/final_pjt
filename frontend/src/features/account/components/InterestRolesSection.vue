<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChipSelect from '@/components/common/BaseChipSelect.vue'
import type { JobRole } from '@/types/jobRole'

// 마이페이지 "관심 직무"(Figma S-03): 여러 개 고르는 칩과 저장. 내 정보와 직무 목록을 둘 다 불러온 뒤에만 저장할 수 있다.
interface Props {
  roles: JobRole[]
  loaded: boolean
  saved: boolean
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
    <BaseChipSelect v-model="selected" :options="options" label="관심 직무" />
    <div class="flex items-center justify-end gap-3">
      <p v-if="saved" class="text-label font-bold text-success-600" role="status">저장했어요</p>
      <BaseButton
        type="submit"
        :disabled="!loaded"
        :loading="saving"
        loading-text="저장 중…"
        :success="saved"
        success-text="저장됨"
      >
        저장
      </BaseButton>
    </div>
  </BaseCard>
</template>
