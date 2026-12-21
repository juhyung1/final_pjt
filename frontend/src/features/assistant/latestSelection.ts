/** Account changes, new questions and result selections invalidate earlier awaits. */
export function createLatestSelection() {
  let sequence = 0
  return {
    start: () => ++sequence,
    isCurrent: (token: number) => token === sequence,
    invalidate: () => {
      sequence++
    },
  }
}
