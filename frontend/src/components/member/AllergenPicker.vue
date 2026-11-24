<script setup>
/**
 * 알레르기 선택 체크박스 묶음. v-model = 선택한 allergenId 배열.
 * 목록은 GET /api/allergens (식약처 표시 대상 19항목).
 */
import { onMounted, ref } from 'vue'
import { getAllergens } from '@/api/authApi'
import LoadError from '@/components/common/LoadError.vue'

const model = defineModel({ type: Array, default: () => [] })

const allergens = ref([])
const loadError = ref('')

async function load() {
  loadError.value = ''
  try {
    allergens.value = await getAllergens()
  } catch (e) {
    loadError.value = e.apiError?.message ?? '알레르기 목록을 불러오지 못했습니다.'
  }
}
onMounted(load)

function toggle(id, checked) {
  model.value = checked ? [...model.value, id] : model.value.filter((v) => v !== id)
}
</script>

<template>
  <fieldset class="allergen-picker">
    <legend><slot name="legend">알레르기</slot></legend>
    <LoadError v-if="loadError" :message="loadError" @retry="load" />
    <div v-else class="grid">
      <label v-for="a in allergens" :key="a.allergenId" class="chip" :class="{ on: model.includes(a.allergenId) }">
        <input
          type="checkbox"
          :value="a.allergenId"
          :checked="model.includes(a.allergenId)"
          @change="toggle(a.allergenId, $event.target.checked)"
        />
        {{ a.name }}
      </label>
    </div>
    <p class="muted hint">식품의약품안전처 알레르기 표시 대상 기준이에요.</p>
  </fieldset>
</template>

<style scoped>
.allergen-picker {
  margin: 0;
  padding: 0.75rem 1rem;
  border: 1px solid var(--line);
  border-radius: 10px;
}
legend {
  padding: 0 0.25rem;
  font-weight: 600;
}
.grid {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.25rem 0.6rem;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  font-size: 0.9rem;
  cursor: pointer;
}
.chip.on {
  border-color: var(--accent);
  background: var(--surface-2);
  color: var(--accent);
}
.chip input {
  accent-color: var(--accent);
}
.hint {
  margin: 0.5rem 0 0;
  font-size: 0.8rem;
}
</style>
