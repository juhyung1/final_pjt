<script setup lang="ts">
import { ref, watch } from 'vue'
import { cn } from '@/utils/cn'

// 챌린지 이미지. 주소가 없거나 불러오지 못하면 Figma 처럼 연한 파란 칸에 "챌린지 이미지" 글자를 둔다.
// size="card" 는 목록 카드의 가로 꽉 찬 150 높이 띠(S-26), size="hero" 는 상세의 360×200 칸(S-27)이다. 사진은 꽉 채워 자른다.
interface Props {
  src?: string | null
  alt?: string
  size?: 'card' | 'hero'
}

const props = withDefaults(defineProps<Props>(), { src: null, alt: '', size: 'card' })

const failed = ref(false)
watch(
  () => props.src,
  () => {
    failed.value = false
  },
)
</script>

<template>
  <div
    :class="
      cn(
        'overflow-hidden bg-primary-50',
        size === 'card' ? 'h-37.5 w-full' : 'h-50 w-full rounded-lg md:w-90 md:flex-none',
      )
    "
  >
    <img
      v-if="src && !failed"
      class="block size-full object-cover"
      :src="src"
      :alt="alt"
      loading="lazy"
      @error="failed = true"
    />
    <div
      v-else
      class="flex size-full items-center justify-center text-xs font-semibold text-primary-600"
      aria-hidden="true"
    >
      챌린지 이미지
    </div>
  </div>
</template>
