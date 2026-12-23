<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChipSelect from '@/components/common/BaseChipSelect.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import type { JobRole } from '@/types/jobRole'

// 마이페이지 "관심 직무"(Figma S-03): 여러 개 고르는 칩과 저장. 내 정보와 직무 목록을 둘 다 불러왔고 고른 직무가 바뀐 때만 저장할 수 있다.
interface Props {
  roles: JobRole[]
  loaded: boolean
  /** 마지막으로 불러오거나 저장한 값과 다른가. 다를 때만 저장할 수 있다 */
  dirty: boolean
  saving: boolean
  /** 직무 목록을 아직 받는 중이면 칩 자리에 스켈레톤을 둔다 */
  loading?: boolean
}

const { roles, loading = false } = defineProps<Props>()
const selected = defineModel<number[]>({ required: true })
defineEmits<{ (e: 'save'): void }>()

const options = computed(() => roles.map((role) => ({ value: role.id, label: role.name })))
// 직무 이름 길이를 흉내 낸 칩 자리. 높이는 BaseChipSelect 의 칩(39px, 좁은 화면 44px)과 같다.
const CHIP_SIZES = ['w-28', 'w-35', 'w-28', 'w-27']
</script>

<template>
  <form class="flex flex-col gap-4" aria-label="관심 직무" @submit.prevent="$emit('save')">
    <p class="text-label text-ink-soft">여러 개 고를 수 있어요. 홈과 공고 추천에 쓰여요.</p>
    <BaseSkeletonArea v-if="loading" class="flex flex-wrap gap-2">
      <BaseSkeleton
        v-for="(width, index) in CHIP_SIZES"
        :key="index"
        shape="block"
        :size-class="cn('h-9.75 rounded-md max-md:h-11', width)"
      />
    </BaseSkeletonArea>
    <fieldset v-else :disabled="!loaded" class="m-0 min-w-0 border-0 p-0">
      <BaseChipSelect v-model="selected" :options="options" label="관심 직무" />
    </fieldset>
    <div class="flex justify-end">
      <BaseButton
        type="submit"
        :disabled="!loaded || !dirty"
        :loading="saving"
        loading-text="저장 중"
      >
        저장
      </BaseButton>
    </div>
  </form>
</template>
