<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import { cn } from '@/utils/cn'

// 챌린지 이미지. 주소가 없거나 불러오지 못하면 Figma 처럼 연한 파란 칸에 "챌린지 이미지" 글자를 둔다.
// size="card" 는 목록 카드의 가로 꽉 찬 150 높이 띠(S-26), size="hero" 는 상세의 360×200 칸(S-27)이다. 사진은 꽉 채워 자른다.
interface Props {
  src?: string | null
  alt?: string
  size?: 'card' | 'hero'
}

const props = withDefaults(defineProps<Props>(), { src: null, alt: '', size: 'card' })

// 사진은 투명하게 시작해 다 불러오면 150ms 에 걸쳐 나타난다. 칸 크기(h-37.5·h-50)와 연한 파랑 바탕은 처음부터 있어 자리가 움직이지 않는다.
// 캐시에 있던 사진은 load 이벤트가 이미 지나갔을 수 있어서 그릴 때 complete 를 직접 확인한다.
const failed = ref(false)
const isLoaded = ref(false)
const img = ref<HTMLImageElement | null>(null)
function syncLoaded() {
  if (img.value?.complete && img.value.naturalWidth > 0) isLoaded.value = true
}
onMounted(syncLoaded)
watch(
  () => props.src,
  async () => {
    failed.value = false
    isLoaded.value = false
    await nextTick()
    syncLoaded()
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
      ref="img"
      :class="
        cn(
          'block size-full object-cover transition-opacity duration-fast ease-out-soft',
          isLoaded ? 'opacity-100' : 'opacity-0',
        )
      "
      :src="src"
      :alt="alt"
      loading="lazy"
      @load="isLoaded = true"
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
