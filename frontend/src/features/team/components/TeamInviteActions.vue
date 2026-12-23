<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { acceptInvitation, declineInvitation, teamErrorMessage } from '@/api/teams'
import BaseButton from '@/components/common/BaseButton.vue'
import { useNotifications } from '@/features/notification/composables/useNotifications'
import { useToast } from '@/features/notification/composables/useToast'
import { joinedTeam } from '../joinedTeam'

// 팀 초대 알림의 수락·거절. 답하면 서버가 그 알림을 지우므로 목록을 다시 읽는다. 수락하면 팀 화면으로 간다.
interface Props {
  invitationId: number
}

const { invitationId } = defineProps<Props>()
const emit = defineEmits<{ (e: 'answered'): void }>()
const router = useRouter()
const { refresh } = useNotifications()
const { showToast } = useToast()
const busy = ref<'accept' | 'decline' | null>(null)
const error = ref('')

async function answer(kind: 'accept' | 'decline') {
  if (busy.value) return
  busy.value = kind
  error.value = ''
  try {
    if (kind === 'accept') {
      const team = await acceptInvitation(invitationId)
      joinedTeam.value = team
      showToast({ title: `'${team.name}' 팀에 합류했어요`, placement: 'content' })
      void refresh()
      await router.push('/team')
    } else {
      await declineInvitation(invitationId)
      await refresh()
      emit('answered')
    }
  } catch (e) {
    error.value = teamErrorMessage(toApiError(e))
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="flex gap-2">
      <BaseButton
        size="sm"
        :loading="busy === 'accept'"
        :disabled="!!busy"
        @click="answer('accept')"
        >수락</BaseButton
      >
      <BaseButton
        size="sm"
        variant="secondary"
        :loading="busy === 'decline'"
        :disabled="!!busy"
        @click="answer('decline')"
        >거절</BaseButton
      >
    </div>
    <p v-if="error" class="text-xs text-danger-ink" role="alert">{{ error }}</p>
  </div>
</template>
