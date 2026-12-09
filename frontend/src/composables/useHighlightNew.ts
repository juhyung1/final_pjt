import { onScopeDispose, reactive } from 'vue'

// 방금 만든 줄을 1초 동안 강조한다(main.css 의 animate-highlight). 만든 항목의 id 를 mark 하면 isNew(id) 가 1초 동안 true 다.
// 줄에는 `:class="isNew(item.id) && 'animate-highlight'"` 로 건다. 목록을 다시 불러와도 id 가 같으면 같은 줄이 강조된다.
const HIGHLIGHT_MS = 1000

export function useHighlightNew() {
  const marked = reactive(new Set<string | number>())
  const timers = new Map<string | number, ReturnType<typeof setTimeout>>()

  function mark(id: string | number | null | undefined) {
    if (id === null || id === undefined) return
    clearTimeout(timers.get(id))
    marked.add(id)
    timers.set(
      id,
      setTimeout(() => {
        marked.delete(id)
        timers.delete(id)
      }, HIGHLIGHT_MS),
    )
  }

  const isNew = (id: string | number) => marked.has(id)

  onScopeDispose(() => timers.forEach((timer) => clearTimeout(timer)))
  return { mark, isNew }
}
