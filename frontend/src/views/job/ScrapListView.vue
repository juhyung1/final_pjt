<script setup>
import { onMounted, reactive, ref } from 'vue'
import { listScraps, updateScrap, deleteScrap } from '@/api/scraps'
import { validateScrap, SCRAP_REASON_MAX, SCRAP_NOTE_MAX } from '@/api/postings'
import { toApiError } from '@/api/http'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseInput from '@/components/base/BaseInput.vue'
import BaseTextarea from '@/components/base/BaseTextarea.vue'
import BaseModal from '@/components/base/BaseModal.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import DeadlineBadge from '@/components/posting/DeadlineBadge.vue'
const items = ref([]), page = ref(0), total = ref(0), loading = ref(false), busy = ref(false)
const error = ref(''), editOpen = ref(false), deleteOpen = ref(false), selected = ref(null)
const form = reactive({ reason: '', note: '' })
async function load() {
  loading.value = true; error.value = ''
  try {
    const data = await listScraps(page.value)
    if (!data.content.length && page.value > 0) { page.value--; return await load() }
    items.value = data.content; total.value = data.totalElements
  } catch (e) { error.value = toApiError(e).message } finally { loading.value = false }
}
function edit(item) { selected.value = item; form.reason = item.reason; form.note = item.note || ''; error.value = ''; editOpen.value = true }
async function save() {
  const payload = { reason: form.reason.trim(), note: form.note.trim() || null }
  const problems = validateScrap(payload)
  if (problems.length) { error.value = problems.map((p) => p.reason).join(' '); return }
  busy.value = true; error.value = ''
  try { await updateScrap(selected.value.id, payload); editOpen.value = false; await load() }
  catch (e) { error.value = toApiError(e).message } finally { busy.value = false }
}
async function remove() {
  busy.value = true; error.value = ''
  try { await deleteScrap(selected.value.id); deleteOpen.value = false; await load() }
  catch (e) { error.value = toApiError(e).message } finally { busy.value = false }
}
function changePage(n) { page.value = n; load() }
onMounted(load)
</script>
<template>
  <div class="page">
    <h1>관심 공고</h1><RouterLink to="/postings">공고 검색하기</RouterLink>
    <p v-if="error && !editOpen && !deleteOpen" role="alert">{{ error }} <button @click="load">다시 시도</button></p>
    <BaseSpinner v-if="loading" />
    <BaseEmpty v-else-if="!items.length && !error" message="저장한 공고가 없어요." />
    <template v-else>
      <BaseCard v-for="item in items" :key="item.id">
        <p>{{ item.company }}</p><h2><RouterLink :to="`/postings/${item.postingId}`">{{ item.title }}</RouterLink></h2>
        <DeadlineBadge :end-date="item.expiresAt" /><p>저장 이유: {{ item.reason }}</p><p v-if="item.note">메모: {{ item.note }}</p>
        <div class="actions"><BaseButton variant="secondary" @click="edit(item)">수정</BaseButton><BaseButton variant="secondary" @click="selected = item; error = ''; deleteOpen = true">삭제</BaseButton></div>
      </BaseCard>
      <nav v-if="total > 20" class="actions" aria-label="페이지 이동">
        <BaseButton variant="secondary" :disabled="page === 0" @click="changePage(page - 1)">이전</BaseButton><span>{{ page + 1 }} / {{ Math.ceil(total / 20) }}</span><BaseButton variant="secondary" :disabled="(page + 1) * 20 >= total" @click="changePage(page + 1)">다음</BaseButton>
      </nav>
    </template>
    <BaseModal v-model="editOpen" title="관심 공고 수정" :close-on-backdrop="!busy">
      <form id="edit-scrap" class="form" @submit.prevent="save"><p v-if="error" role="alert">{{ error }}</p><BaseInput v-model="form.reason" label="저장 이유" required :maxlength="SCRAP_REASON_MAX" /><BaseTextarea v-model="form.note" label="메모 (선택)" :maxlength="SCRAP_NOTE_MAX" /></form>
      <template #footer><BaseButton variant="secondary" :disabled="busy" @click="editOpen = false">취소</BaseButton><BaseButton type="submit" form="edit-scrap" :loading="busy">저장</BaseButton></template>
    </BaseModal>
    <BaseModal v-model="deleteOpen" title="관심 공고 삭제" :close-on-backdrop="!busy"><p>저장한 공고를 삭제할까요?</p><p v-if="error" role="alert">{{ error }}</p><template #footer><BaseButton variant="secondary" :disabled="busy" @click="deleteOpen = false">취소</BaseButton><BaseButton :loading="busy" @click="remove">삭제</BaseButton></template></BaseModal>
  </div>
</template>
<style scoped>
.page, .form { display: flex; flex-direction: column; gap: var(--space-4); max-width: 720px; margin-inline: auto; }
.actions { display: flex; gap: var(--space-2); align-items: center; margin-top: var(--space-3); }
h2 { font-size: var(--font-size-lg); overflow-wrap: anywhere; }
p { overflow-wrap: anywhere; }
</style>
