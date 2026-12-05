<script setup lang="ts">
import { useId } from 'vue'
import BaseCloseButton from '@/components/common/BaseCloseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import { useSkillSearch } from '@/features/posting/composables/useSkillSearch'
import type { Skill } from '@/types/posting'

// 기술을 검색해서 하나 고르는 칸(S-19 기술 필터). 입력을 멈추면 GET /skills?keyword= 로 찾고,
// 결과 버튼을 누르면 select 로 { id, name } 을 알린다. 고른 기술은 칩으로 보이고 ×로 해제한다.
interface Props {
  /** 지금 고른 기술 이름. 없으면 입력칸을 보여 준다 */
  skillName?: string
  /** 기술을 찾을 수 없는 상태 */
  disabled?: boolean
}

const { skillName = '', disabled = false } = defineProps<Props>()
const emit = defineEmits<{
  (e: 'select', skill: Skill): void
  (e: 'clear'): void
}>()

const listId = useId()
const { query, results, loading, failed, searched } = useSkillSearch()

function choose(skill: Skill) {
  query.value = ''
  emit('select', skill)
}
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1">
    <div v-if="skillName" class="flex flex-col gap-1.5">
      <span class="text-label font-semibold text-ink">기술</span>
      <span
        class="inline-flex min-h-10 items-center justify-between gap-2 rounded-control bg-primary-soft pr-1 pl-3 text-body-sm font-semibold text-primary-ink"
      >
        {{ skillName }}
        <BaseCloseButton label="기술 필터 해제" @click="emit('clear')" />
      </span>
    </div>

    <template v-else>
      <BaseInput
        v-model="query"
        label="기술"
        type="search"
        autocomplete="off"
        placeholder="예: Java, React"
        :disabled="disabled"
        :aria-controls="listId"
      />
      <ul
        v-if="results.length"
        :id="listId"
        class="flex flex-wrap gap-1"
        aria-label="기술 검색 결과"
      >
        <li v-for="skill in results" :key="skill.id">
          <button
            type="button"
            class="min-h-8 cursor-pointer rounded-full border border-line bg-white px-3 py-1 text-body-sm text-ink-soft hover:bg-surface-soft"
            @click="choose(skill)"
          >
            {{ skill.name }}
          </button>
        </li>
      </ul>
      <p v-else-if="loading" class="text-body-sm text-ink-muted" role="status">찾는 중이에요.</p>
      <p v-else-if="failed" class="text-body-sm text-danger-ink" role="alert">
        기술을 찾지 못했어요. 잠시 뒤에 다시 입력해 주세요.
      </p>
      <p v-else-if="searched" class="text-body-sm text-ink-muted" role="status">
        맞는 기술이 없어요.
      </p>
    </template>
  </div>
</template>
