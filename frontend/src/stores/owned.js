import { defineStore } from 'pinia'

const STORAGE_KEY = 'jecheol.ownedIngredients'
const MAX_OWNED = 50 // 서버 ownedIds 최대 개수와 맞춤

function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((v) => v && Number.isInteger(v.ingredientId) && v.name) : []
  } catch {
    return []
  }
}

/**
 * 보유 재료 (REC-01). 이 브라우저에만 저장되는 편의 기능이라 localStorage를 쓴다.
 * items: [{ ingredientId, name }]
 */
export const useOwnedStore = defineStore('owned', {
  state: () => ({ items: loadSaved() }),
  getters: {
    ids: (s) => s.items.map((v) => v.ingredientId),
    has: (s) => (id) => s.items.some((v) => v.ingredientId === id),
    isFull: (s) => s.items.length >= MAX_OWNED,
  },
  actions: {
    add(item) {
      if (this.has(item.ingredientId) || this.isFull) return
      this.items.push({ ingredientId: item.ingredientId, name: item.name })
      this.save()
    },
    remove(id) {
      this.items = this.items.filter((v) => v.ingredientId !== id)
      this.save()
    },
    clear() {
      this.items = []
      this.save()
    },
    save() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.items))
      } catch {
        // 저장이 막힌 환경(시크릿 창 등)에서는 이번 접속 동안만 유지
      }
    },
  },
})
