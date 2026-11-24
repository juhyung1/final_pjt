<script setup>
/**
 * 내 레시피 새로 쓰기(/me/recipes/new)·수정(/me/recipes/:id/edit) — RecipeForm (api-contract 5장)
 * - 재료·단계는 줄 추가/삭제/순서 이동. 저장 시 빈 줄은 빼고 보낸다
 * - 재료 이름을 바꾸면 기존 ingredientId를 버려 서버가 다시 매핑하게 한다
 * - 서버 검증 오류(fieldErrors)는 폼 위에 모아 보여 준다
 */
import { computed, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { createMyRecipe, getMyRecipe, updateMyRecipe } from '@/api/myRecipeApi'
import { useRevealErrors } from '@/utils/revealErrors'
import { isServerUnavailable } from '@/api/http'
import LoadError from '@/components/common/LoadError.vue'

const MAX_INGREDIENTS = 50
const MAX_STEPS = 20

const route = useRoute()
const router = useRouter()

const editId = computed(() => route.params.id ?? null)
const isEdit = computed(() => editId.value != null)

let uid = 0
const newIngredient = () => ({ key: ++uid, name: '', amount: '', ingredientId: null, originalName: '', required: true, section: '' })
const newStep = () => ({ key: ++uid, description: '', imageUrl: '' })

const form = reactive({
  title: '',
  servingsText: '',
  imageUrl: '',
  tip: '',
  ingredients: [newIngredient(), newIngredient()],
  steps: [newStep()],
})

const loading = ref(false)
const loadError = ref('')
const loadRetryable = ref(false) // 서버가 꺼졌던 경우만 [다시 시도]
const saving = ref(false)
const errors = ref([])
useRevealErrors(errors)
let saved = false
// 불러온(또는 빈) 상태와 지금 보낼 내용을 비교해 저장 안 한 변경이 있는지 판단
const snapshot = ref('')
const dirty = computed(() => JSON.stringify(toPayload()) !== snapshot.value)

const FIELD_LABEL = {
  title: '제목',
  servingsText: '분량',
  imageUrl: '대표 이미지 주소',
  tip: '팁',
  ingredients: '재료',
  steps: '만드는 법',
  name: '재료 이름',
  amount: '재료 양',
  section: '재료 묶음',
  description: '단계 설명',
}

async function loadForEdit(id) {
  loading.value = true
  loadError.value = ''
  loadRetryable.value = false
  try {
    const r = await getMyRecipe(id)
    form.title = r.title
    form.servingsText = r.servingsText ?? ''
    form.imageUrl = r.imageUrl ?? ''
    form.tip = r.tip ?? ''
    form.ingredients = r.ingredients.map((i) => ({
      key: ++uid,
      name: i.name,
      amount: i.amount ?? '',
      ingredientId: i.ingredientId,
      originalName: i.name,
      required: i.required,
      section: i.section ?? '',
    }))
    form.steps = r.steps.map((s) => ({ key: ++uid, description: s.description, imageUrl: s.imageUrl ?? '' }))
    if (form.ingredients.length === 0) form.ingredients.push(newIngredient())
    if (form.steps.length === 0) form.steps.push(newStep())
    snapshot.value = JSON.stringify(toPayload())
  } catch (e) {
    loadError.value = e.apiError?.status === 404 ? '없는 레시피이거나 내 레시피가 아닙니다.' : (e.apiError?.message ?? '불러오지 못했습니다.')
    loadRetryable.value = isServerUnavailable(e.apiError)
  } finally {
    loading.value = false
  }
}

watch(editId, (id) => id && loadForEdit(id), { immediate: true })

function move(list, index, delta) {
  const to = index + delta
  if (to < 0 || to >= list.length) return
  const [item] = list.splice(index, 1)
  list.splice(to, 0, item)
}
function removeAt(list, index, factory) {
  list.splice(index, 1)
  if (list.length === 0) list.push(factory())
}

function toPayload() {
  const ingredients = form.ingredients
    .filter((i) => i.name.trim())
    .map((i) => ({
      name: i.name.trim(),
      amount: i.amount.trim() || null,
      // 이름이 처음과 같을 때만 기존 매핑 유지
      ingredientId: i.ingredientId && i.name.trim() === i.originalName ? i.ingredientId : null,
      required: i.required,
      section: i.section.trim() || null,
    }))
  const steps = form.steps
    .filter((s) => s.description.trim())
    .map((s) => ({ description: s.description.trim(), imageUrl: s.imageUrl.trim() || null }))
  return {
    title: form.title.trim(),
    servingsText: form.servingsText.trim() || null,
    imageUrl: form.imageUrl.trim() || null,
    tip: form.tip.trim() || null,
    ingredients,
    steps,
  }
}

function validate(p) {
  const list = []
  if (!p.title) list.push('제목을 입력해 주세요.')
  else if (p.title.length > 100) list.push('제목은 100자 이하로 입력해 주세요.')
  if (p.ingredients.length === 0) list.push('재료를 1개 이상 입력해 주세요.')
  if (p.steps.length === 0) list.push('만드는 법을 1단계 이상 입력해 주세요.')
  if (p.steps.length > MAX_STEPS) list.push(`만드는 법은 ${MAX_STEPS}단계까지입니다.`)
  return list
}

snapshot.value = JSON.stringify(toPayload())

async function submit() {
  const payload = toPayload()
  errors.value = validate(payload)
  if (errors.value.length) return

  saving.value = true
  try {
    const result = isEdit.value ? await updateMyRecipe(editId.value, payload) : await createMyRecipe(payload)
    saved = true
    router.replace({ name: 'my-recipe', params: { id: result.recipeId } })
  } catch (e) {
    const err = e.apiError
    const fieldMessages = (err?.fieldErrors ?? []).map((f) => `${FIELD_LABEL[f.field] ?? f.field}: ${f.reason}`)
    errors.value = fieldMessages.length ? fieldMessages : [err?.message ?? '저장하지 못했습니다.']
  } finally {
    saving.value = false
  }
}

onBeforeRouteLeave(() => {
  if (saved || !dirty.value) return true
  // eslint-disable-next-line no-alert
  return window.confirm('저장하지 않은 내용이 있습니다. 나갈까요?')
})
</script>

<template>
  <section class="form-wrap">
    <p class="crumb">
      <RouterLink v-if="isEdit" :to="{ name: 'my-recipe', params: { id: editId } }">← 레시피로</RouterLink>
      <RouterLink v-else :to="{ name: 'my-recipes' }">← 내 레시피북</RouterLink>
    </p>
    <h1>{{ isEdit ? '레시피 수정' : '새 레시피 쓰기' }}</h1>

    <p v-if="loading" class="muted">불러오는 중…</p>
    <LoadError v-else-if="loadError" :message="loadError" :retry="loadRetryable" @retry="loadForEdit(editId)" />

    <form v-else novalidate @submit.prevent="submit">
      <div v-if="errors.length" class="error-box" role="alert">
        <ul>
          <li v-for="(m, i) in errors" :key="i">{{ m }}</li>
        </ul>
      </div>

      <fieldset class="card">
        <legend>기본 정보</legend>
        <label class="field">
          <span>제목 <em>*</em></span>
          <input v-model="form.title" type="text" maxlength="100" required placeholder="예: 바삭한 연근전" />
        </label>
        <div class="two">
          <label class="field">
            <span>분량</span>
            <input v-model="form.servingsText" type="text" maxlength="50" placeholder="예: 2인분" />
          </label>
          <label class="field">
            <span>대표 이미지 주소</span>
            <input v-model="form.imageUrl" type="url" maxlength="500" placeholder="https://…" />
          </label>
        </div>
      </fieldset>

      <fieldset class="card">
        <legend>재료 <em>*</em></legend>
        <p class="muted small hint">
          재료 이름을 표준 이름(예: 달걀, 연근)으로 쓰면 보유 재료 추천과 알레르기 확인에 쓰여요.
          '약간'처럼 없어도 되는 재료는 '필수'를 끄세요.
        </p>
        <div class="rows">
          <div v-for="(ing, i) in form.ingredients" :key="ing.key" class="ing-row">
            <input v-model="ing.name" type="text" maxlength="100" :aria-label="`재료 ${i + 1} 이름`" placeholder="재료 이름" />
            <input v-model="ing.amount" type="text" maxlength="50" :aria-label="`재료 ${i + 1} 양`" placeholder="양 (예: 100g)" class="amount" />
            <label class="check">
              <input v-model="ing.required" type="checkbox" />
              필수
            </label>
            <span class="row-tools">
              <button type="button" :aria-label="`재료 ${i + 1} 위로`" :disabled="i === 0" @click="move(form.ingredients, i, -1)">↑</button>
              <button type="button" :aria-label="`재료 ${i + 1} 아래로`" :disabled="i === form.ingredients.length - 1" @click="move(form.ingredients, i, 1)">↓</button>
              <button type="button" :aria-label="`재료 ${i + 1} 삭제`" @click="removeAt(form.ingredients, i, newIngredient)">×</button>
            </span>
          </div>
        </div>
        <button
          type="button"
          class="add"
          :disabled="form.ingredients.length >= MAX_INGREDIENTS"
          @click="form.ingredients.push(newIngredient())"
        >
          + 재료 추가
        </button>
      </fieldset>

      <fieldset class="card">
        <legend>만드는 법 <em>*</em> <span class="muted small">({{ form.steps.length }}/{{ MAX_STEPS }})</span></legend>
        <ol class="rows steps">
          <li v-for="(s, i) in form.steps" :key="s.key" class="step-row">
            <textarea v-model="s.description" rows="2" maxlength="1000" :aria-label="`${i + 1}단계 설명`" placeholder="이 단계에서 할 일" />
            <span class="row-tools">
              <button type="button" :aria-label="`${i + 1}단계 위로`" :disabled="i === 0" @click="move(form.steps, i, -1)">↑</button>
              <button type="button" :aria-label="`${i + 1}단계 아래로`" :disabled="i === form.steps.length - 1" @click="move(form.steps, i, 1)">↓</button>
              <button type="button" :aria-label="`${i + 1}단계 삭제`" @click="removeAt(form.steps, i, newStep)">×</button>
            </span>
          </li>
        </ol>
        <button type="button" class="add" :disabled="form.steps.length >= MAX_STEPS" @click="form.steps.push(newStep())">
          + 단계 추가
        </button>
      </fieldset>

      <fieldset class="card">
        <legend>팁</legend>
        <textarea v-model="form.tip" rows="3" maxlength="2000" aria-label="팁" placeholder="바꿔 넣어도 좋은 재료, 보관법 등" />
      </fieldset>

      <div class="submit-row">
        <button type="submit" class="primary" :disabled="saving">{{ saving ? '저장 중…' : '저장' }}</button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.form-wrap {
  max-width: 760px;
  margin-inline: auto; /* 넓은 화면에서 왼쪽에 붙지 않게 가운데로 */
}
.crumb {
  margin: 0 0 0.5rem;
  font-size: 0.9rem;
}
form {
  display: grid;
  gap: 1rem;
}
.card {
  display: grid;
  gap: 0.75rem;
  margin: 0;
  padding: 1.15rem 1.25rem 1.25rem;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
}
/* float을 주면 legend가 테두리 위가 아니라 카드 안 첫 줄에 놓인다 */
legend {
  float: left;
  width: 100%;
  padding: 0;
  font-family: var(--font-serif);
  font-size: 1.1rem;
  font-weight: 700;
}
legend .small {
  font-family: var(--font-sans);
}
em {
  color: var(--danger);
  font-style: normal;
}
.field {
  display: grid;
  gap: 0.3rem;
  font-size: 0.9rem;
}
.field span {
  font-weight: 600;
}
.two {
  display: grid;
  grid-template-columns: 1fr 2fr;
  gap: 0.75rem;
}
@media (max-width: 600px) {
  .two {
    grid-template-columns: 1fr;
  }
}
.hint {
  margin: 0;
}
.rows {
  display: grid;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
}
.ing-row {
  display: grid;
  grid-template-columns: 2fr 1.3fr auto auto;
  gap: 0.4rem;
  align-items: center;
}
@media (max-width: 600px) {
  .ing-row {
    grid-template-columns: 1fr 1fr;
  }
}
.ing-row input[type='text'] {
  min-width: 0;
}
.check {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.85rem;
  white-space: nowrap;
}
.steps {
  list-style: none;
  counter-reset: step;
}
/* li가 grid라 기본 번호가 안 보여서 번호 원을 직접 그린다 */
.step-row {
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 0.5rem;
  align-items: start;
  counter-increment: step;
}
.step-row::before {
  content: counter(step);
  display: grid;
  place-items: center;
  width: 1.75rem;
  height: 1.75rem;
  margin-top: 0.45rem;
  border-radius: 50%;
  background: var(--accent);
  color: #fff;
  font-family: var(--font-serif);
  font-weight: 700;
  font-size: 0.9rem;
}
textarea {
  width: 100%;
  resize: vertical;
}
.row-tools {
  display: inline-flex;
  gap: 0.2rem;
}
.row-tools button {
  padding: 0.3rem 0.55rem;
}
.add {
  justify-self: start;
}
.error-box {
  padding: 0.6rem 0.9rem;
  border: 1px solid var(--danger);
  border-radius: var(--radius-sm);
  background: var(--danger-soft);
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
.small {
  font-size: 0.8rem;
}
</style>
