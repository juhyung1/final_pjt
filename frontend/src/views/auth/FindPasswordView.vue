<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import { useFindPassword } from '@/features/account/composables/useFindPassword'

// 비밀번호 찾기: 로그인 화면과 같은 가운데 카드(meta.layout 'auth'). 규칙은 useFindPassword 가 맡는다.
const { email, error, submitting, isSent, waitSeconds, submit } = useFindPassword()
</script>

<template>
  <BaseCard class="w-full max-w-120">
    <form class="flex w-full flex-col gap-5.5" novalidate @submit.prevent="submit">
      <div class="flex flex-col gap-3">
        <h1 class="font-heading text-hero text-ink">비밀번호 찾기</h1>
        <p class="text-title-sm text-ink-soft">
          가입한 이메일로 새 비밀번호를 정하는 링크를 보내 드려요.
        </p>
      </div>
      <BaseInput
        v-model="email"
        type="email"
        label="이메일"
        autocomplete="email"
        autocapitalize="none"
        spellcheck="false"
        enterkeyhint="send"
        placeholder="가입한 이메일"
        required
        :error="error"
      />
      <p v-if="isSent" class="text-sm text-ink-soft" role="status">
        가입한 이메일이라면 메일을 보냈어요. 링크는 30분 동안 한 번만 쓸 수 있어요. 메일이 안
        보이면 스팸함을 확인해 주세요.
      </p>
      <BaseButton
        type="submit"
        block
        :disabled="waitSeconds > 0"
        :loading="submitting"
        loading-text="보내는 중…"
      >
        {{ waitSeconds > 0 ? `다시 받기 ${waitSeconds}초` : '링크 받기' }}
      </BaseButton>
      <p class="text-sm text-text-muted">
        이메일 인증 없이 아이디로 가입한 계정과 Google 계정은 비밀번호 찾기를 쓸 수 없어요.
      </p>
      <div>
        <BaseButton to="/login" variant="plain">‹ 로그인으로</BaseButton>
      </div>
    </form>
  </BaseCard>
</template>
