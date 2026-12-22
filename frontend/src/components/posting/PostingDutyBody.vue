<script setup lang="ts">
import { computed } from 'vue'
import BaseHighlightText from '@/components/common/BaseHighlightText.vue'
import { parseDutyBody } from '@/features/posting/dutyBlocks'
import type { TextRange } from '@/utils/highlightTerms'

// 상세 요강 원문을 소제목·목록·문단으로 나눠 그린다(features/posting/dutyBlocks.ts). v-html 은 쓰지 않는다.
// 접기(line-clamp)가 줄 수를 셀 수 있게 flex·grid 없이 일반 블록으로만 쌓는다.
interface Props {
  body: string
  /** 굵게 할 구간(원문 안 위치) */
  ranges: TextRange[]
}

const { body } = defineProps<Props>()
const blocks = computed(() => parseDutyBody(body))
</script>

<template>
  <div class="space-y-2">
    <template v-for="(block, i) in blocks" :key="i">
      <ul v-if="block.type === 'list'" class="list-disc space-y-1 pl-5">
        <li v-for="item in block.items" :key="item.start">
          <BaseHighlightText :text="item.text" :ranges="ranges" :offset="item.start" />
        </li>
      </ul>
      <h3
        v-else-if="block.type === 'heading'"
        class="font-body text-sm font-bold text-ink not-first:pt-2"
      >
        {{ block.text }}
      </h3>
      <p v-else class="whitespace-pre-line">
        <BaseHighlightText :text="block.text" :ranges="ranges" :offset="block.start" />
      </p>
    </template>
  </div>
</template>
