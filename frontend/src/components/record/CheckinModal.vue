<script setup>
import { ref, watch } from 'vue'
import { createCheckin, updateCheckin } from '@/api/checkins'
import { CHECKIN_REASONS } from '@/api/experiences'
import { listJobRoles } from '@/api/jobRoles'
import { toApiError } from '@/api/http'
import BaseModal from '@/components/base/BaseModal.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseTextarea from '@/components/base/BaseTextarea.vue'

const open = defineModel({ type: Boolean, default: false })
const props = defineProps({ experienceId: { type: [String, Number], required: true }, doneDate: { type: String, required: true }, checkin: { type: Object, default: null } })
const emit = defineEmits(['saved'])
const roles = ref([])
const reason = ref('')
const jobRoleId = ref('')
const immersion = ref('')
const retryIntent = ref('')
const difficulty = ref('')
const error = ref('')
const rolesError = ref('')
const saving = ref(false)

async function loadRoles() {
  rolesError.value = ''
  try { roles.value = await listJobRoles() } catch { rolesError.value = '직무 목록을 불러오지 못했어요.' }
}
watch(open, (value) => {
  if (!value) return
  reason.value = props.checkin?.reason ?? ''
  jobRoleId.value = props.checkin?.jobRoleId ?? ''
  immersion.value = props.checkin?.immersion ?? ''
  retryIntent.value = props.checkin?.retryIntent ?? ''
  difficulty.value = props.checkin?.difficulty ?? ''
  error.value = ''
  loadRoles()
}, { immediate: true })
async function save() {
  if (saving.value) return
  if (!reason.value) { error.value = '경위를 골라 주세요.'; return }
  saving.value = true
  error.value = ''
  const payload = { experienceId: Number(props.experienceId), doneDate: props.checkin?.doneDate ?? props.doneDate, reason: reason.value,
    jobRoleId: jobRoleId.value === '' ? null : Number(jobRoleId.value),
    immersion: immersion.value === '' ? null : Number(immersion.value),
    retryIntent: retryIntent.value === '' ? null : Number(retryIntent.value),
    difficulty: difficulty.value.trim() || null }
  try {
    if (props.checkin) await updateCheckin(props.checkin.id, payload)
    else await createCheckin(payload)
    open.value = false
    emit('saved')
  } catch (e) { error.value = toApiError(e).message } finally { saving.value = false }
}
</script>

<template>
  <BaseModal v-model="open" title="1분 체크인" :close-on-backdrop="!saving">
    <form id="checkin-form" class="form" @submit.prevent="save">
      <BaseSelect v-model="reason" label="어떻게 하게 됐나요?" required>
        <option value="">선택해 주세요</option>
        <option v-for="item in CHECKIN_REASONS" :key="item.value" :value="item.value">{{ item.label }}</option>
      </BaseSelect>
      <BaseSelect v-model="immersion" label="몰입도 (선택)">
        <option value="">선택하지 않음</option><option v-for="n in 5" :key="n" :value="n">{{ n }}</option>
      </BaseSelect>
      <BaseSelect v-model="retryIntent" label="다시 하고 싶은 정도 (선택)">
        <option value="">선택하지 않음</option><option v-for="n in 5" :key="n" :value="n">{{ n }}</option>
      </BaseSelect>
      <BaseTextarea v-model="difficulty" label="어려웠던 이유 (선택)" :maxlength="255" />
      <BaseSelect v-model="jobRoleId" label="관련 직무 (선택)">
        <option value="">선택하지 않음</option><option v-for="role in roles" :key="role.id" :value="role.id">{{ role.name }}</option>
      </BaseSelect>
      <p v-if="rolesError" role="alert">{{ rolesError }} <button type="button" @click="loadRoles">다시 시도</button></p>
      <p v-if="checkin">수정하면 관련 분석이 오래된 상태로 표시돼요.</p>
      <p v-if="error" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <BaseButton variant="secondary" :disabled="saving" @click="open = false">{{ checkin ? '취소' : '건너뛰기' }}</BaseButton>
      <BaseButton type="submit" form="checkin-form" :loading="saving">저장</BaseButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.form { display: flex; flex-direction: column; gap: var(--space-4); }
</style>
