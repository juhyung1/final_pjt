<script setup>
/**
 * 레시피 본문 (공개 레시피 상세·내 레시피 상세 공용).
 * props.recipe: RecipeDetail (docs/api-contract.md 4장)
 * - 알레르기 판정 상자: 포함 / 확인 필요 / 일치 없음 / 미설정 안내 (상세는 제외하지 않고 사유만)
 * - 재료는 원문 섹션별로 묶고 보유 재료는 ✓
 * - 활용 팁 원문은 '- ' 로 항목이 나뉘어 있어 목록으로
 * 제목 옆 버튼 등은 slot "actions" 로 받는다.
 */
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useOwnedStore } from '@/stores/owned'
import CoverImage from '@/components/common/CoverImage.vue'
import { hasImage, markBroken } from '@/utils/image'

const props = defineProps({
  recipe: { type: Object, required: true },
})

const route = useRoute()
const auth = useAuthStore()
const owned = useOwnedStore()

const sections = computed(() => {
  const groups = []
  for (const ing of props.recipe.ingredients) {
    const name = ing.section || '재료'
    let g = groups.find((x) => x.name === name)
    if (!g) groups.push((g = { name, items: [] }))
    g.items.push(ing)
  }
  return groups
})

const tips = computed(() =>
  (props.recipe.tip ?? '')
    .split(/(?:^|\s)-\s/)
    .map((s) => s.trim())
    .filter(Boolean),
)

const allergy = computed(() => props.recipe.allergy)
const verdictLabel = {
  CONTAINS: '내 알레르기 재료가 들어 있어요',
  NEEDS_CHECK: '알레르기 확인이 필요한 재료가 있어요',
  NO_MATCH: '내 알레르기와 일치하는 재료가 없어요',
}

const ownedCount = computed(
  () => new Set(props.recipe.ingredients.filter((i) => i.ingredientId && owned.has(i.ingredientId)).map((i) => i.ingredientId)).size,
)

function isOwned(ing) {
  return ing.ingredientId != null && owned.has(ing.ingredientId)
}
</script>

<template>
  <article>
    <header class="hero">
      <CoverImage :src="recipe.imageUrl" :name="recipe.title" :tone="recipe.recipeId" :alt="recipe.title" class="hero-img" />
      <div class="hero-body">
        <h1>{{ recipe.title }}</h1>
        <p class="meta muted">
          <span v-if="recipe.dishType">{{ recipe.dishType }}</span>
          <span v-if="recipe.cookMethod">{{ recipe.cookMethod }}</span>
          <span v-if="recipe.servingsText">{{ recipe.servingsText }}</span>
        </p>

        <div class="actions"><slot name="actions" /></div>

        <div class="allergy" :class="`is-${(allergy.verdict ?? 'none').toLowerCase()}`" role="status">
          <template v-if="allergy.filter === 'APPLIED'">
            <strong>{{ verdictLabel[allergy.verdict] }}</strong>
            <ul v-if="allergy.matches.length" class="reasons">
              <li v-for="m in allergy.matches" :key="m.allergen + m.ingredientName">
                {{ m.ingredientName }} — {{ m.allergen }}
              </li>
            </ul>
            <p v-if="allergy.needsCheck.length" class="small">
              확인 필요: {{ allergy.needsCheck.join(', ') }}
              <span class="muted">(가공품이거나 재료 정보가 확인되지 않음)</span>
            </p>
            <p class="small muted notice">
              알레르기 판정은 일반적인 시판 제품을 기준으로 해요. 같은 재료라도 제품마다 성분이 다르니
              {{ allergy.notice || '사용할 제품의 표시사항을 확인하세요.' }}
            </p>
          </template>
          <template v-else-if="auth.isLoggedIn">
            알레르기를 설정하면 이 레시피의 알레르기 재료를 알려 드려요.
            <RouterLink :to="{ name: 'me' }">알레르기 설정</RouterLink>
          </template>
          <template v-else>
            <RouterLink :to="{ name: 'login', query: { redirect: route.fullPath } }">로그인</RouterLink>
            하면 알레르기 재료를 확인해 드려요.
          </template>
        </div>
      </div>
    </header>

    <div class="cols">
      <div class="block">
        <h2>
          재료
          <span v-if="owned.items.length" class="muted small">(보유 {{ ownedCount }}가지)</span>
        </h2>
        <div v-for="g in sections" :key="g.name" class="section">
          <h3 v-if="sections.length > 1 || g.name !== '재료'">{{ g.name }}</h3>
          <ul class="ingredients">
            <li v-for="ing in g.items" :key="ing.lineNo" :class="{ 'is-owned': isOwned(ing) }">
              <span class="ing-name">
                <span v-if="isOwned(ing)" class="check" aria-label="보유">✓</span>
                <RouterLink v-if="ing.ingredientId" :to="{ name: 'ingredient', params: { id: ing.ingredientId } }">
                  {{ ing.name }}
                </RouterLink>
                <template v-else>{{ ing.name }}</template>
                <span v-if="!ing.required" class="muted small">(선택)</span>
              </span>
              <span class="muted">{{ ing.amount }}</span>
            </li>
          </ul>
        </div>
      </div>

      <div class="block">
        <h2>만드는 법</h2>
        <ol class="steps">
          <li v-for="s in recipe.steps" :key="s.stepNo">
            <p>{{ s.description }}</p>
            <img v-if="hasImage(s.imageUrl)" :src="s.imageUrl" @error="markBroken(s.imageUrl)" alt="" loading="lazy" />
          </li>
        </ol>

        <template v-if="tips.length">
          <h2>활용 팁</h2>
          <ul class="tips">
            <li v-for="(t, i) in tips" :key="i">{{ t }}</li>
          </ul>
        </template>
      </div>
    </div>
  </article>
</template>

<style scoped>
.hero {
  display: flex;
  flex-wrap: wrap;
  gap: 1.25rem;
  align-items: flex-start;
}
.hero-img {
  width: 320px;
  max-width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  border-radius: var(--radius);
  border: 1px solid var(--line);
  box-shadow: var(--shadow);
}
.hero-body {
  flex: 1;
  min-width: 240px;
}
.meta {
  display: flex;
  gap: 0.6rem;
  margin: 0 0 0.5rem;
}
.actions:empty {
  display: none;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
}
.allergy {
  padding: 0.75rem 1rem;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface-2);
  font-size: 0.9rem;
}
.allergy p {
  margin: 0.35rem 0 0;
}
.allergy.is-contains {
  border-color: var(--danger);
  background: var(--danger-soft);
}
.allergy.is-contains strong {
  color: var(--danger);
}
.allergy.is-needs_check {
  border-color: #b7791f;
  background: #fdf8ec;
}
.allergy.is-no_match {
  border-color: var(--accent);
}
.reasons {
  margin: 0.35rem 0 0;
  padding-left: 1.1rem;
}
/* minmax(0, …): 띄어쓰기 없는 긴 단계·재료 글이 있어도 칸이 화면 밖으로 밀려나지 않게 */
.cols {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  gap: 2rem;
  margin-top: 1.5rem;
}
@media (max-width: 760px) {
  .cols {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
  }
}
.block h2 {
  margin-top: 0;
}
.steps + h2 {
  margin-top: 1.75rem;
}
.cols > .block:first-child {
  align-self: start;
  padding: 1.25rem 1.35rem;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
}
@media (min-width: 761px) {
  .cols > .block:first-child {
    position: sticky;
    top: 80px;
  }
}
.section h3 {
  margin: 0.9rem 0 0.3rem;
  font-family: var(--font-sans);
  font-size: 0.8rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--point);
}
.ingredients {
  margin: 0;
  padding: 0;
  list-style: none;
}
.ingredients li {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.35rem 0;
  border-bottom: 1px dashed var(--line);
}
.ing-name {
  min-width: 0;
}
.ingredients li.is-owned .ing-name {
  font-weight: 600;
}
.check {
  margin-right: 0.25rem;
  color: var(--accent);
}
.steps {
  margin: 0;
  padding: 0;
  list-style: none;
  counter-reset: step;
}
.steps li {
  position: relative;
  margin-bottom: 0.9rem;
  padding: 0.85rem 1rem 0.85rem 3.4rem;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  counter-increment: step;
}
.steps li::before {
  content: counter(step);
  position: absolute;
  left: 0.9rem;
  top: 0.8rem;
  display: grid;
  place-items: center;
  width: 1.8rem;
  height: 1.8rem;
  border-radius: 50%;
  background: var(--accent);
  color: #fff;
  font-family: var(--font-serif);
  font-weight: 700;
  font-size: 0.95rem;
}
.steps p {
  margin: 0;
}
.tips {
  margin: 0;
  padding: 0.9rem 1rem 0.9rem 2.1rem;
  border-left: 3px solid var(--point);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  background: var(--point-soft);
}
.steps img {
  max-width: 100%;
  margin-top: 0.4rem;
  border-radius: 8px;
}
.small {
  font-size: 0.8rem;
}
</style>
