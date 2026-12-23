<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  GITHUB_LINK_HINT,
  addGithubLink,
  githubLinkErrorMessage,
  parseGithubUrl,
} from '@/api/githubLinks'
import { toApiError } from '@/api/http'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import { useToast } from '@/features/notification/composables/useToast'
import { loadExperiences } from '@/features/progress/loadExperiences'
import type { Experience } from '@/types/experience'
import { experienceTitle } from '@/utils/experienceTitle'

// S-33 "링크 추가" 창: 저장소·PR 주소를 적고 붙일 경험을 고른다. 주소 규칙은 경험 상세의 GitHub 근거와 같다.
const open = defineModel<boolean>({ default: false })
const emit = defineEmits<{ (e: 'added'): void }>()
const { showToast } = useToast()

const url = ref('')
const experienceId = ref<number | string>('')
const experiences = ref<Experience[]>([])
const listError = ref('')
const loadingList = ref(false)
const saving = ref(false)
const urlError = ref('')
const experienceError = ref('')
const formError = ref('')
const hasExperiences = computed(() => experiences.value.length > 0)

async function loadList() {
  loadingList.value = true
  listError.value = ''
  try {
    experiences.value = await loadExperiences()
  } catch (e) {
    listError.value = toApiError(e).message || '경험을 불러오지 못했어요.'
  } finally {
    loadingList.value = false
  }
}

watch(open, (isOpen) => {
  if (!isOpen) return
  url.value = ''
  experienceId.value = ''
  urlError.value = experienceError.value = formError.value = ''
  void loadList()
})
watch(url, () => (urlError.value = ''))
watch(experienceId, () => (experienceError.value = ''))

async function submit() {
  if (saving.value) return
  const parsed = parseGithubUrl(url.value)
  urlError.value = parsed ? '' : GITHUB_LINK_HINT
  experienceError.value = experienceId.value ? '' : '링크를 붙일 경험을 골라 주세요.'
  formError.value = ''
  if (!parsed || !experienceId.value) return
  saving.value = true
  try {
    await addGithubLink(Number(experienceId.value), parsed.url)
    saving.value = false
    open.value = false
    showToast({ title: '링크를 추가했어요', placement: 'content' })
    emit('added')
  } catch (e) {
    formError.value = githubLinkErrorMessage(toApiError(e))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <BaseModal v-model="open" title="GitHub 링크 추가" size="sm" :busy="saving">
    <form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <BaseInput
        v-model="url"
        label="GitHub 저장소 또는 PR 주소"
        type="url"
        inputmode="url"
        autocomplete="off"
        placeholder="https://github.com/owner/repo"
        :error="urlError"
        required
      />
      <BaseSelect
        v-model="experienceId"
        label="붙일 경험"
        :error="experienceError || listError"
        :disabled="loadingList || !hasExperiences"
        required
      >
        <option value="" disabled>
          {{ loadingList ? '불러오는 중…' : hasExperiences ? '경험 선택' : '경험 기록이 없어요' }}
        </option>
        <option v-for="item in experiences" :key="item.id" :value="item.id">
          {{ experienceTitle(item) }}
        </option>
      </BaseSelect>
      <p v-if="formError" class="text-sm text-danger-ink" role="alert">{{ formError }}</p>
      <div class="flex justify-end">
        <BaseButton type="submit" :loading="saving" loading-text="추가 중…">추가</BaseButton>
      </div>
    </form>
  </BaseModal>
</template>
