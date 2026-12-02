<script setup>
import { ref, watch } from 'vue'

// 챌린지 이미지. 주소가 없거나 불러오지 못하면 회색 자리 표시로 바꾼다. 비율은 16:9 로 고정하고 꽉 채워 자른다.
const props = defineProps({
  src: { type: String, default: null },
  alt: { type: String, default: '' },
})

const failed = ref(false)
watch(
  () => props.src,
  () => {
    failed.value = false
  },
)
</script>

<template>
  <div class="image">
    <img v-if="src && !failed" :src="src" :alt="alt" loading="lazy" @error="failed = true" />
    <div v-else class="image__placeholder" aria-hidden="true">이미지 없음</div>
  </div>
</template>

<style scoped>
.image {
  width: 100%;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: var(--color-neutral-100);
}

.image img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.image__placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
</style>
