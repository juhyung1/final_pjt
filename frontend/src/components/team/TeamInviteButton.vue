<script setup lang="ts">
import { ref } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCopyButton from '@/components/common/BaseCopyButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'

// S-30 "팀원 초대"(12/23): 누르면 초대 코드와 복사 버튼이 창으로 뜬다.
// 초대 코드는 팀원이 보는 비밀이다. 화면에만 보이고 주소·저장소에는 넣지 않는다.
interface Props {
  inviteCode: string
}

defineProps<Props>()
const open = ref(false)
</script>

<template>
  <BaseButton variant="create" @click="open = true">팀원 초대</BaseButton>
  <BaseModal v-model="open" title="팀원 초대" size="sm" :guard-discard="false">
    <div class="flex flex-col gap-4">
      <p class="text-sm text-ink-soft">
        초대 코드를 알려 주면 "내 팀"에서 합류할 수 있어요. 회원의 공개 프로필에서 바로 초대할 수도
        있어요.
      </p>
      <div class="flex items-center justify-between gap-3 rounded-md bg-surface-soft px-4 py-3">
        <code class="font-component text-title-sm tracking-wider text-ink" aria-label="초대 코드">{{
          inviteCode
        }}</code>
        <BaseCopyButton :text="inviteCode" aria-label="초대 코드 복사" />
      </div>
    </div>
  </BaseModal>
</template>
