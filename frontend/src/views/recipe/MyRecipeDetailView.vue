<script setup>
/**
 * 내 레시피 상세: 본문(RecipeBody) + 수정·삭제, 담은 레시피면 원본 링크
 * 삭제는 버튼을 한 번 더 눌러 확정 (브라우저 confirm 창 대신 화면 안에서)
 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { deleteMyRecipe, getMyRecipe } from '@/api/myRecipeApi'
import RecipeBody from '@/components/recipe/RecipeBody.vue'
import LoadError from '@/components/common/LoadError.vue'

const route = useRoute()
const router = useRouter()

const recipe = ref(null)
const loading = ref(false)
const errorMessage = ref('')
const notFound = ref(false)
const confirmingDelete = ref(false)
const deleting = ref(false)
const deleteError = ref('')

let controller = null
let confirmTimer = null

async function load(id) {
  controller?.abort()
  controller = new AbortController()
  loading.value = true
  errorMessage.value = ''
  notFound.value = false
  try {
    recipe.value = await getMyRecipe(id, { signal: controller.signal })
  } catch (e) {
    if (e.code === 'ERR_CANCELED') return
    recipe.value = null
    notFound.value = e.apiError?.status === 404
    errorMessage.value = e.apiError?.message ?? '불러오지 못했습니다.'
  } finally {
    loading.value = false
  }
}

async function onDelete() {
  if (!confirmingDelete.value) {
    confirmingDelete.value = true
    clearTimeout(confirmTimer)
    confirmTimer = setTimeout(() => (confirmingDelete.value = false), 5000)
    return
  }
  deleting.value = true
  deleteError.value = ''
  try {
    await deleteMyRecipe(recipe.value.recipeId)
    router.replace({ name: 'my-recipes' })
  } catch (e) {
    deleteError.value = e.apiError?.message ?? '삭제하지 못했습니다.'
    confirmingDelete.value = false
  } finally {
    deleting.value = false
  }
}

watch(() => route.params.id, (id) => id && load(id), { immediate: true })
onBeforeUnmount(() => {
  controller?.abort()
  clearTimeout(confirmTimer)
})
</script>

<template>
  <section>
    <p class="crumb"><RouterLink :to="{ name: 'my-recipes' }">← 내 레시피북</RouterLink></p>

    <p v-if="loading && !recipe" class="muted">불러오는 중…</p>

    <LoadError
      v-else-if="errorMessage"
      :message="notFound ? '없는 레시피이거나 내 레시피가 아닙니다.' : errorMessage"
      :retry="!notFound"
      @retry="load(route.params.id)"
    />

    <template v-else-if="recipe">
      <p v-if="route.query.copied" class="notice" role="status">내 레시피북에 담았어요. 내 입맛대로 고쳐 보세요.</p>

      <RecipeBody :recipe="recipe">
        <template #actions>
          <RouterLink :to="{ name: 'my-recipe-edit', params: { id: recipe.recipeId } }" class="button">수정</RouterLink>
          <button type="button" :class="{ danger: confirmingDelete }" :disabled="deleting" @click="onDelete">
            {{ deleting ? '삭제 중…' : confirmingDelete ? '한 번 더 누르면 삭제' : '삭제' }}
          </button>
          <RouterLink v-if="recipe.sourceRecipeId" :to="{ name: 'recipe', params: { id: recipe.sourceRecipeId } }" class="source-link">
            원본 레시피 보기
          </RouterLink>
          <span v-if="deleteError" class="error small">{{ deleteError }}</span>
        </template>
      </RecipeBody>
    </template>
  </section>
</template>

<style scoped>
.crumb {
  margin: 0 0 0.5rem;
  font-size: 0.9rem;
}
.notice {
  padding: 0.6rem 0.9rem;
  border: 1px solid var(--accent);
  border-radius: 8px;
  background: var(--surface-2);
}
.button {
  display: inline-block;
  padding: 0.45rem 0.9rem;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text);
  text-decoration: none;
}
.danger {
  border-color: var(--danger);
  background: var(--danger);
  color: #fff;
}
.source-link {
  align-self: center;
  font-size: 0.9rem;
}
.small {
  font-size: 0.8rem;
  align-self: center;
}
</style>
