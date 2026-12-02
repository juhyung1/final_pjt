<script setup>
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import http, { toApiError } from '@/api/http'

const route = useRoute()
const profile = ref(null)
const error = ref('')
watch(() => route.params.id, async (id) => {
  profile.value = null
  error.value = ''
  try { profile.value = (await http.get(`/users/${id}`)).data }
  catch (e) { error.value = toApiError(e).message }
}, { immediate: true })
</script>

<template>
  <section>
    <p v-if="error" role="alert">{{ error }}</p>
    <template v-else-if="profile">
      <h1>{{ profile.nickname }}님의 프로필</h1>
      <h2>공개 활동</h2>
      <p v-if="!profile.activities?.length">공개 활동이 없어요.</p>
      <ul v-else><li v-for="post in profile.activities" :key="post.id"><RouterLink :to="`/community/${post.id}`">{{ post.title }}</RouterLink></li></ul>
    </template>
    <p v-else>불러오는 중이에요.</p>
  </section>
</template>
