import type { ReviewItem } from '@/types/requirement'

export interface RequirementGroup {
  postingId: number
  title: string
  company: string
  items: ReviewItem[]
}

/** 한 쪽에 있는 항목을 공고별로 묶는다. 공고 순서와 공고 안의 순서는 받은 순서 그대로다. */
export function requirementGroups(items: ReviewItem[]): RequirementGroup[] {
  const groups = new Map<number, RequirementGroup>()
  for (const item of items) {
    const group = groups.get(item.postingId)
    if (group) group.items.push(item)
    else
      groups.set(item.postingId, {
        postingId: item.postingId,
        title: item.postingTitle,
        company: item.company,
        items: [item],
      })
  }
  return [...groups.values()]
}
