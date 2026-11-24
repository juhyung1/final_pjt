<script setup>
/**
 * REC-02 공개 레시피 상세 + ALL-01 알레르기 판정 사유 (본문은 RecipeBody)
 * - '내 레시피북에 담기': 로그인 필요. 복사 후 내 레시피 화면으로 이동
 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getRecipe } from '@/api/recipeApi'
import { copyToMyRecipes } from '@/api/myRecipeApi'
import RecipeBody from '@/components/recipe/RecipeBody.vue'
import { useAuthStore } from '@/stores/auth'
import LoadError from '@/components/common/LoadError.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const recipe = ref(null)
const loading = ref(false)
const errorMessage = ref('')
const notFound = ref(false)
const copying = ref(false)
const copyError = ref('')

let controller = null

async function load(id) {
  controller?.abort()
  controller = new AbortController()
  loading.value = true
  errorMessage.value = ''
  notFound.value = false
  try {
    recipe.value = await getRecipe(id, { signal: controller.signal })
  } catch (e) {
    if (e.code === 'ERR_CANCELED') return
    recipe.value = null
    notFound.value = e.apiError?.status === 404
    errorMessage.value = e.apiError?.message ?? '불러오지 못했습니다.'
  } finally {
    loading.value = false
  }
}

async function copy() {
  if (!auth.isLoggedIn) {
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  copying.value = true
  copyError.value = ''
  try {
    const mine = await copyToMyRecipes(recipe.value.recipeId)
    router.push({ name: 'my-recipe', params: { id: mine.recipeId }, query: { copied: 1 } })
  } catch (e) {
    copyError.value = e.apiError?.message ?? '담지 못했습니다.'
  } finally {
    copying.value = false
  }
}

watch([() => route.params.id, () => auth.user?.userId], ([id]) => id && load(id), { immediate: true })
onBeforeUnmount(() => controller?.abort())
</script>

<template>
  <section>
    <p v-if="loading && !recipe" class="muted">불러오는 중…</p>

    <LoadError
      v-else-if="errorMessage"
      :message="notFound ? '없는 레시피입니다.' : errorMessage"
      :retry="!notFound"
      @retry="load(route.params.id)"
    >
      <RouterLink :to="{ name: 'recipes' }">레시피 목록으로</RouterLink>
    </LoadError>

    <template v-else-if="recipe">
      <RecipeBody :recipe="recipe">
        <template #actions>
          <button type="button" class="primary" :disabled="copying" @click="copy">
            {{ copying ? '담는 중…' : '내 레시피북에 담기' }}
          </button>
          <span v-if="copyError" class="error small">{{ copyError }}</span>
        </template>
      </RecipeBody>

      <footer class="sources muted small">
        출처:
        <a v-if="recipe.sourceUrl" :href="recipe.sourceUrl" target="_blank" rel="noopener">원문 보기</a>
        <a v-else href="https://www.data.go.kr/data/15168024/openapi.do" target="_blank" rel="noopener">농촌진흥청 이달의 식재료</a>
      </footer>
    </template>
  </section>
</template>

<style scoped>
.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
}
.primary:disabled {
  opacity: 0.6;
}
.small {
  font-size: 0.8rem;
  align-self: center;
}
.sources {
  margin-top: 1.5rem;
}
</style>
