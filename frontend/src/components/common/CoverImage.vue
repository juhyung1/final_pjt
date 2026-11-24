<script setup>
/**
 * 사진, 또는 사진이 없을 때의 표지(.cover-mark: 이름 첫 글자)
 * - 사진 주소가 없거나, 못 불러오거나, 죽은 주소면(utils/image) 표지로 그린다
 * - tone: 숫자(보통 id)를 넘기면 솔잎·감·미색 중 하나로 정해져 목록과 상세에서 같은 색이 나온다
 * - 크기·모양은 부모가 class로 정한다 (예: <CoverImage class="thumb" ... />)
 */
import { computed } from 'vue'
import { coverMark, hasImage, markBroken } from '@/utils/image'

const props = defineProps({
  src: { type: String, default: null },
  name: { type: String, default: '' }, // 표지에 쓸 이름 (첫 글자)
  mark: { type: String, default: null }, // 첫 글자 대신 쓸 글 (예: 챌린지의 '11월')
  tone: { type: Number, default: 0 },
  alt: { type: String, default: '' },
})

const text = computed(() => props.mark ?? coverMark(props.name))
const toneClass = computed(() => `tone-${Math.abs(props.tone) % 3}`)
</script>

<template>
  <img v-if="hasImage(src)" :src="src" :alt="alt" loading="lazy" @error="markBroken(src)" />
  <div v-else class="cover-mark" :class="toneClass" aria-hidden="true">{{ text }}</div>
</template>
