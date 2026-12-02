<script setup>
import { onBeforeUnmount, ref, useId, watch } from 'vue'
import { searchSkills } from '@/api/postings'
import BaseInput from '@/components/base/BaseInput.vue'

// 기술을 검색해서 하나 고르는 칸(S-19 기술 필터). 입력을 멈추면 GET /skills?keyword= 로 찾고,
// 결과 버튼을 누르면 select 로 { id, name } 을 알린다. 고른 기술은 칩으로 보이고 ×로 해제한다.
// GET /skills 는 회원 전용이다(비회원 401 은 로그인 화면으로 보내 버린다). 비회원이면 입력칸을 막아 요청을 보내지 않는다.
defineProps({
  skillName: { type: String, default: '' }, // 지금 고른 기술 이름. 없으면 입력칸을 보여 준다
  disabled: { type: Boolean, default: false }, // 비회원처럼 기술을 찾을 수 없는 상태
})

const emit = defineEmits(['select', 'clear'])

const listId = useId()
const query = ref('')
const results = ref([])
const loading = ref(false)
const failed = ref(false)
const searched = ref(false)

let timer = null
let requestSeq = 0

async function search(keyword) {
  const seq = ++requestSeq
  loading.value = true
  failed.value = false
  try {
    const rows = await searchSkills(keyword)
    if (seq !== requestSeq) return
    results.value = rows
    searched.value = true
  } catch {
    if (seq !== requestSeq) return
    results.value = []
    failed.value = true
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

watch(query, (value) => {
  clearTimeout(timer)
  const keyword = value.trim()
  if (!keyword) {
    requestSeq++
    results.value = []
    searched.value = false
    failed.value = false
    loading.value = false
    return
  }
  timer = setTimeout(() => search(keyword), 250)
})

function choose(skill) {
  query.value = ''
  emit('select', skill)
}

onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="picker">
    <div v-if="skillName" class="picker__chosen">
      <span class="picker__label">기술</span>
      <span class="picker__chip">
        {{ skillName }}
        <button
          type="button"
          class="picker__clear"
          aria-label="기술 필터 해제"
          @click="emit('clear')"
        >
          ×
        </button>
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
      <ul v-if="results.length" :id="listId" class="picker__results" aria-label="기술 검색 결과">
        <li v-for="skill in results" :key="skill.id">
          <button type="button" class="picker__option" @click="choose(skill)">
            {{ skill.name }}
          </button>
        </li>
      </ul>
      <p v-else-if="loading" class="picker__note" role="status">찾는 중이에요.</p>
      <p v-else-if="failed" class="picker__note picker__note--error" role="alert">
        기술을 찾지 못했어요. 잠시 뒤에 다시 입력해 주세요.
      </p>
      <p v-else-if="searched" class="picker__note" role="status">맞는 기술이 없어요.</p>
    </template>
  </div>
</template>

<style scoped>
.picker {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
}

.picker__chosen {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.picker__label {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.picker__chip {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  min-height: var(--control-height);
  padding: 0 var(--space-2) 0 var(--space-3);
  background: var(--color-primary-50);
  border-radius: var(--radius-md);
  color: var(--color-primary-700);
  font-weight: var(--font-weight-medium);
}

.picker__clear {
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: var(--radius-full);
  background: transparent;
  font-size: var(--font-size-lg);
  line-height: 1;
  color: inherit;
}

.picker__clear:hover {
  background: var(--color-primary-100);
}

.picker__results {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
}

.picker__option {
  min-height: 32px;
  padding: var(--space-1) var(--space-3);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-full);
  font-size: var(--font-size-sm);
}

.picker__option:hover {
  background: var(--color-neutral-100);
}

.picker__note {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.picker__note--error {
  color: var(--color-danger-600);
}
</style>
