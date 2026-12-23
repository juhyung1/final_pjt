<script setup lang="ts">
import { useId } from 'vue'
import BaseInput from '@/components/common/BaseInput.vue'
import { useSkillSearch } from '@/features/posting/composables/useSkillSearch'
import type { SkillOption } from '@/features/posting/types/view'
import type { Skill } from '@/types/posting'

// 기술을 검색해서 여러 개 고르는 칸(S-19 기술 필터). Figma: 입력칸 아래에 고른 기술이 "Java ×" "SQL ×" 칩으로 줄지어 붙는다.
// 입력을 멈추면 GET /skills?keyword= 로 찾고, 결과 버튼을 누르면 select 로 { id, name } 을 알린다. 칩을 누르면 그 기술만 뺀다(remove).
// 고른 기술은 모두 서버로 보내고, 서버는 그 기술을 모두 요구하는 공고만 돌려준다.
interface Props {
  /** 지금 고른 기술들. 없으면 칩을 그리지 않는다 */
  skills?: SkillOption[]
}

const { skills = [] } = defineProps<Props>()
const emit = defineEmits<{
  (e: 'select', skill: Skill): void
  (e: 'remove', id: string): void
}>()

const listId = useId()
const { query, results, loading, failed, searched } = useSkillSearch()

function choose(skill: Skill) {
  query.value = ''
  emit('select', skill)
}
</script>

<template>
  <div class="flex min-w-0 flex-col gap-2">
    <BaseInput
      v-model="query"
      label="기술"
      type="search"
      enterkeyhint="search"
      autocomplete="off"
      placeholder="기술 검색 (예: Docker)"
      :aria-controls="listId"
    />
    <ul
      v-if="results.length"
      :id="listId"
      class="flex flex-wrap gap-1.5"
      aria-label="기술 검색 결과"
    >
      <li v-for="skill in results" :key="skill.id">
        <button
          type="button"
          class="min-h-8 cursor-pointer rounded-full border border-line bg-white px-3 py-1 text-chip text-ink-soft transition-colors duration-fast ease-out-soft hover:bg-surface-soft"
          @click="choose(skill)"
        >
          {{ skill.name }}
        </button>
      </li>
    </ul>
    <p v-else-if="loading" class="text-xs text-text-muted" role="status">찾는 중이에요.</p>
    <p v-else-if="failed" class="text-xs text-danger-ink" role="alert">
      기술을 찾지 못했어요. 잠시 뒤에 다시 입력해 주세요.
    </p>
    <p v-else-if="searched" class="text-xs text-text-muted" role="status">맞는 기술이 없어요.</p>
    <!-- 고른 기술 칩: 들어올 때 .95 배에서 커지며 나타나고, 빠질 때 줄며 사라진다. 이웃 칩은 transform 으로 자리를 옮긴다(chip 전환). -->
    <TransitionGroup
      v-if="skills.length"
      tag="ul"
      name="chip"
      class="relative flex flex-wrap gap-1.5"
      aria-label="고른 기술"
    >
      <li v-for="skill in skills" :key="skill.id">
        <button
          type="button"
          class="inline-flex cursor-pointer items-center rounded-chip bg-primary-50 px-2.5 py-1 text-xs font-semibold text-primary-800"
          :aria-label="`기술 ${skill.name || skill.id} 필터 해제`"
          @click="emit('remove', skill.id)"
        >
          {{ skill.name || `기술 ${skill.id}` }} ×
        </button>
      </li>
    </TransitionGroup>
  </div>
</template>
