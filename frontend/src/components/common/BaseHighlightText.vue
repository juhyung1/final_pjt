<script setup lang="ts">
import { computed } from 'vue'
import { splitByTerms } from '@/utils/highlightTerms'

// 글 안에서 terms 에 든 이름만 굵게 그린다. 글을 감싸는 상자 없이 조각만 이어 그려서 부모 글줄에 그대로 섞인다
// (줄바꿈 보존은 부모의 whitespace-pre-line 을 쓴다). v-html 대신 <strong> 으로 그려서 글 속 HTML 은 실행되지 않는다.
interface Props {
  text: string
  terms: string[]
  /** 같은 이름은 처음 나온 곳만 굵게 한다. */
  firstOnly?: boolean
}

const { text, terms, firstOnly = false } = defineProps<Props>()
const pieces = computed(() => splitByTerms(text, terms, { firstOnly }))
</script>

<template>
  <template v-for="(piece, i) in pieces" :key="i"
    ><strong v-if="piece.strong" class="font-semibold text-ink">{{ piece.text }}</strong
    ><template v-else>{{ piece.text }}</template></template
  >
</template>
