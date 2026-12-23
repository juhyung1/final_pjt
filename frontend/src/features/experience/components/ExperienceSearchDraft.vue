<script setup lang="ts">
import { ref } from 'vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseToggleGroup from '@/components/common/BaseToggleGroup.vue'

// 디자인 비교용 초안: 목업 v2의 검색칸과 직무 칩. 목록을 거르지 않는다(경험 API에 제목 검색·직무 조건이 없다).
const keyword = ref('')
const role = ref('')
const ROLES = [
  { value: '', label: '전체' },
  { value: 'backend', label: '백엔드' },
  { value: 'frontend', label: '프론트' },
  { value: 'data', label: '데이터' },
  { value: 'qa', label: 'QA' },
]
</script>

<template>
  <div class="flex flex-wrap items-center gap-3">
    <div class="min-w-50 flex-1">
      <BaseInput
        v-model="keyword"
        type="search"
        aria-label="경험 검색어(디자인 초안)"
        placeholder="제목·키워드 검색"
      />
    </div>
    <BaseToggleGroup v-model="role" :options="ROLES" label="직무(디자인 초안)" size="sm" />
  </div>
</template>
