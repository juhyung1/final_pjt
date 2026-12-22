import { computed, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { LAB_TABS, labTabOf } from '../labTabs'
import { focusPageHeading } from '@/utils/focusHeading'

/**
 * 실험실에서 지금 보는 탭. 실험실 밖으로 나갈 때는 사라지는 화면이 다른 탭으로 바뀌지 않게 마지막 탭을 붙잡아 둔다.
 * 탭이 바뀌면 화면 전환(AppLayout)이 없으므로 제목 초점 이동을 여기서 한다(본문 안에 있는 초점은 건드리지 않는다).
 */
export function useLabTab() {
  const route = useRoute()
  const router = useRouter()

  const current = shallowRef(labTabOf(route.name) ?? LAB_TABS[0]!)
  watch(
    () => route.name,
    (name) => {
      current.value = labTabOf(name) ?? current.value
    },
  )
  watch(current, () => focusPageHeading(), { flush: 'post' })

  const tab = computed(() => current.value.value)
  function selectTab(value: string) {
    const next = LAB_TABS.find((item) => item.value === value)
    if (next && next.value !== tab.value) router.push({ name: next.routeName })
  }

  return { current, tab, selectTab }
}
