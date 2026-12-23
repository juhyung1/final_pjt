<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import BaseLinkTabs from '@/components/common/BaseLinkTabs.vue'
import { isChildActive, MY_PAGE_MENU } from './navMenus'

// 마이페이지 오른쪽 상자의 밑줄 탭(12/23). 내 팀·커뮤니티 활동·GitHub 연결은 자기 주소를 그대로 쓰므로 탭도 링크다.
const route = useRoute()
const items = computed(() =>
  (MY_PAGE_MENU.children ?? []).map((item) => ({
    to: item.to,
    title: item.title,
    active: isChildActive(item, route.path, route.fullPath),
  })),
)
</script>

<template>
  <BaseLinkTabs :label="`${MY_PAGE_MENU.label} 메뉴`" :items="items" />
</template>
