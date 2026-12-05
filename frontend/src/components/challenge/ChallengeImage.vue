<script setup lang="ts">
import { ref, watch } from 'vue'

// 챌린지 이미지. 주소가 없거나 불러오지 못하면 회색 자리 표시로 바꾼다. 비율은 16:9 로 고정하고 꽉 채워 자른다.
interface Props {
  src?: string | null
  alt?: string
}

const props = withDefaults(defineProps<Props>(), { src: null, alt: '' })

const failed = ref(false)
watch(
  () => props.src,
  () => {
    failed.value = false
  },
)
</script>

<template>
  <div class="aspect-video w-full overflow-hidden bg-chip-neutral">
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
      class="flex size-full items-center justify-center text-body-sm text-ink-muted"
      aria-hidden="true"
    >
      이미지 없음
    </div>
  </div>
</template>
