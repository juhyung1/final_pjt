<script setup>
/**
 * 보유 재료 선택: 재료명 자동완성(GET /api/ingredients?q=) → 칩으로 추가·삭제.
 * 선택 상태는 owned store(브라우저 저장)에 있다.
 * 키보드: ↑↓로 후보 이동, Enter로 추가, Esc로 닫기
 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { searchIngredients } from '@/api/ingredientApi'
import { useOwnedStore } from '@/stores/owned'

const owned = useOwnedStore()

const keyword = ref('')
const options = ref([])
const open = ref(false)
const active = ref(-1)
const searchError = ref('')

let timer = null
let controller = null

watch(keyword, (q) => {
  clearTimeout(timer)
  const trimmed = q.trim()
  if (!trimmed) {
    controller?.abort()
    options.value = []
    open.value = false
    return
  }
  timer = setTimeout(() => runSearch(trimmed), 200)
})

async function runSearch(q) {
  controller?.abort()
  controller = new AbortController()
  searchError.value = ''
  try {
    options.value = await searchIngredients(q, { signal: controller.signal })
    active.value = options.value.length ? 0 : -1
    open.value = true
  } catch (e) {
    if (e.code === 'ERR_CANCELED') return
    options.value = []
    searchError.value = e.apiError?.message ?? '재료를 찾지 못했습니다.'
  }
}

function pick(opt) {
  owned.add(opt)
  keyword.value = ''
  options.value = []
  open.value = false
}

function onKeydown(e) {
  if (!open.value || options.value.length === 0) return
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    active.value = (active.value + 1) % options.value.length
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    active.value = (active.value - 1 + options.value.length) % options.value.length
  } else if (e.key === 'Enter') {
    e.preventDefault()
    if (active.value >= 0) pick(options.value[active.value])
  } else if (e.key === 'Escape') {
    open.value = false
  }
}

function onBlur() {
  // 목록 클릭(mousedown)이 먼저 처리되도록 살짝 늦게 닫는다
  setTimeout(() => (open.value = false), 120)
}

onBeforeUnmount(() => {
  clearTimeout(timer)
  controller?.abort()
})
</script>

<template>
  <div class="picker">
    <label for="owned-input" class="label">내가 가진 재료</label>
    <div class="combo">
      <input
        id="owned-input"
        v-model="keyword"
        type="text"
        autocomplete="off"
        placeholder="예: 연근, 계란, 두부"
        role="combobox"
        aria-autocomplete="list"
        aria-controls="owned-options"
        :aria-expanded="open"
        :disabled="owned.isFull"
        @keydown="onKeydown"
        @blur="onBlur"
        @focus="options.length && (open = true)"
      />
      <ul v-if="open" id="owned-options" class="options" role="listbox">
        <li v-if="options.length === 0" class="muted empty">일치하는 재료가 없습니다.</li>
        <li
          v-for="(opt, i) in options"
          :key="opt.ingredientId"
          role="option"
          :aria-selected="i === active"
          :class="{ 'is-active': i === active, 'is-owned': owned.has(opt.ingredientId) }"
          @mousedown.prevent="pick(opt)"
        >
          {{ opt.name }}
          <span v-if="owned.has(opt.ingredientId)" class="muted">· 추가됨</span>
        </li>
      </ul>
    </div>
    <p v-if="searchError" class="error small">{{ searchError }}</p>
    <p v-if="owned.isFull" class="muted small">보유 재료는 50개까지 담을 수 있습니다.</p>

    <ul v-if="owned.items.length" class="chips" aria-label="선택한 보유 재료">
      <li v-for="it in owned.items" :key="it.ingredientId" class="chip">
        {{ it.name }}
        <button type="button" :aria-label="`${it.name} 빼기`" @click="owned.remove(it.ingredientId)">×</button>
      </li>
      <li>
        <button type="button" class="link-button muted small" @click="owned.clear()">모두 지우기</button>
      </li>
    </ul>
    <p v-else class="muted small">재료를 담으면 부족한 재료가 적은 레시피부터 보여 드립니다.</p>
  </div>
</template>

<style scoped>
.picker {
  display: grid;
  gap: 0.4rem;
}
.label {
  font-weight: 600;
  font-size: 0.9rem;
}
.combo {
  position: relative;
}
.combo input {
  width: 100%;
}
.options {
  position: absolute;
  z-index: 20;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  max-height: 260px;
  overflow-y: auto;
  margin: 0;
  padding: 0.25rem;
  list-style: none;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  box-shadow: 0 4px 12px rgb(0 0 0 / 0.08);
}
.options li {
  padding: 0.4rem 0.6rem;
  border-radius: 6px;
  cursor: pointer;
}
.options li.is-active {
  background: var(--surface-2);
}
.options li.empty {
  cursor: default;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  padding: 0.1rem 0.2rem 0.1rem 0.65rem;
  border: 1px solid var(--accent);
  border-radius: 999px;
  color: var(--accent);
  font-size: 0.85rem;
}
.chip button {
  padding: 0 0.35rem;
  border: none;
  background: none;
  color: inherit;
  line-height: 1.2;
}
.small {
  font-size: 0.8rem;
  margin: 0;
}
</style>
