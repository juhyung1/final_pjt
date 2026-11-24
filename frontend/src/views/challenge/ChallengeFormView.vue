<script setup>
/**
 * 운영자 챌린지 등록 (POST /api/challenges)
 * - 대상 재료는 선택 사항: 자동완성으로 하나 고르거나 비움
 * - 종료일 ≥ 시작일, 목표 1~100일 (서버도 같은 검증)
 */
import { onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { createChallenge } from '@/api/challengeApi'
import { useRevealErrors } from '@/utils/revealErrors'
import { searchIngredients } from '@/api/ingredientApi'

const router = useRouter()

const todayKst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date())

const form = reactive({
  title: '',
  description: '',
  startDate: todayKst,
  endDate: '',
  targetCount: 2,
  imageUrl: '',
})
const ingredient = ref(null) // { ingredientId, name }

const keyword = ref('')
const options = ref([])
let timer = null
let controller = null

watch(keyword, (q) => {
  clearTimeout(timer)
  if (!q.trim()) {
    options.value = []
    return
  }
  timer = setTimeout(async () => {
    controller?.abort()
    controller = new AbortController()
    try {
      options.value = await searchIngredients(q.trim(), { signal: controller.signal })
    } catch {
      options.value = []
    }
  }, 200)
})

function pickIngredient(opt) {
  ingredient.value = opt
  keyword.value = ''
  options.value = []
}

const saving = ref(false)
const errors = ref([])
useRevealErrors(errors)

const FIELD_LABEL = {
  title: '제목',
  description: '소개',
  startDate: '시작일',
  endDate: '종료일',
  targetCount: '목표 일수',
  imageUrl: '대표 이미지 주소',
}

function validate() {
  const list = []
  if (!form.title.trim()) list.push('제목을 입력해 주세요.')
  if (!form.startDate || !form.endDate) list.push('기간을 입력해 주세요.')
  else if (form.endDate < form.startDate) list.push('종료일은 시작일과 같거나 이후여야 합니다.')
  const n = Number(form.targetCount)
  if (!Number.isInteger(n) || n < 1 || n > 100) list.push('목표 일수는 1~100 사이로 입력해 주세요.')
  return list
}

async function submit() {
  errors.value = validate()
  if (errors.value.length) return
  saving.value = true
  try {
    const created = await createChallenge({
      title: form.title.trim(),
      description: form.description.trim() || null,
      ingredientId: ingredient.value?.ingredientId ?? null,
      startDate: form.startDate,
      endDate: form.endDate,
      targetCount: Number(form.targetCount),
      imageUrl: form.imageUrl.trim() || null,
    })
    router.replace({ name: 'challenge', params: { id: created.challengeId } })
  } catch (e) {
    const err = e.apiError
    const fields = (err?.fieldErrors ?? []).map((f) => `${FIELD_LABEL[f.field] ?? f.field}: ${f.reason}`)
    errors.value = fields.length ? fields : [err?.message ?? '등록하지 못했습니다.']
  } finally {
    saving.value = false
  }
}

onBeforeUnmount(() => {
  clearTimeout(timer)
  controller?.abort()
})
</script>

<template>
  <section class="wrap">
    <p class="crumb"><RouterLink :to="{ name: 'challenges' }">← 챌린지 목록</RouterLink></p>
    <h1>챌린지 등록</h1>

    <form class="card" novalidate @submit.prevent="submit">
      <div v-if="errors.length" class="error-box" role="alert">
        <ul>
          <li v-for="(m, i) in errors" :key="i">{{ m }}</li>
        </ul>
      </div>

      <label class="field">
        <span>제목 <em>*</em></span>
        <input v-model="form.title" type="text" maxlength="100" placeholder="예: 11월 연근 요리 2일 인증" />
      </label>

      <label class="field">
        <span>소개</span>
        <textarea v-model="form.description" rows="4" maxlength="2000" placeholder="참여 방법, 인증 기준 등" />
      </label>

      <div class="two">
        <label class="field">
          <span>시작일 <em>*</em></span>
          <input v-model="form.startDate" type="date" />
        </label>
        <label class="field">
          <span>종료일 <em>*</em></span>
          <input v-model="form.endDate" type="date" :min="form.startDate" />
        </label>
      </div>

      <label class="field narrow">
        <span>목표 일수 <em>*</em></span>
        <input v-model="form.targetCount" type="number" min="1" max="100" />
        <small class="muted">기간 안에 서로 다른 날짜로 이만큼 인증하면 달성</small>
      </label>

      <div class="field">
        <span>대상 재료 (선택)</span>
        <div v-if="ingredient" class="picked">
          {{ ingredient.name }}
          <button type="button" class="link-button" aria-label="대상 재료 지우기" @click="ingredient = null">×</button>
        </div>
        <div v-else class="combo">
          <input v-model="keyword" type="text" aria-label="대상 재료 검색" placeholder="재료 이름으로 찾기" autocomplete="off"
            @keydown.esc="options = []" @blur="options = []" />
          <ul v-if="options.length" class="options" role="listbox">
            <li v-for="o in options" :key="o.ingredientId" role="option" @mousedown.prevent="pickIngredient(o)">{{ o.name }}</li>
          </ul>
        </div>
      </div>

      <label class="field">
        <span>대표 이미지 주소</span>
        <input v-model="form.imageUrl" type="url" maxlength="500" placeholder="https://…" />
      </label>

      <div class="submit-row">
        <button type="submit" class="primary" :disabled="saving">{{ saving ? '등록 중…' : '등록' }}</button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.wrap {
  max-width: 640px;
  margin-inline: auto; /* 넓은 화면에서 왼쪽에 붙지 않게 가운데로 */
}
.crumb {
  margin: 0 0 0.5rem;
  font-size: 0.9rem;
}
.card {
  display: grid;
  gap: 0.9rem;
  padding: 1.25rem;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
}
.field {
  display: grid;
  gap: 0.3rem;
  font-size: 0.9rem;
}
.field > span {
  font-weight: 600;
}
.narrow input {
  max-width: 140px;
}
em {
  color: var(--danger);
  font-style: normal;
}
textarea {
  resize: vertical;
}
.two {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem;
}
@media (max-width: 500px) {
  .two {
    grid-template-columns: 1fr;
  }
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
  max-height: 220px;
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
.options li:hover {
  background: var(--surface-2);
}
.picked {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  justify-self: start;
  padding: 0.2rem 0.4rem 0.2rem 0.75rem;
  border: 1px solid var(--accent);
  border-radius: 999px;
  color: var(--accent);
}
.error-box {
  padding: 0.6rem 0.9rem;
  border: 1px solid var(--danger);
  border-radius: 8px;
  background: #fdf3f2;
  color: var(--danger);
}
.error-box ul {
  margin: 0;
  padding-left: 1.1rem;
}
.submit-row {
  display: flex;
  justify-content: flex-end;
}
.primary {
  min-width: 120px;
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
}
</style>
