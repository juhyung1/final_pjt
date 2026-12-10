import assert from 'node:assert/strict'
import test from 'node:test'
import process from 'node:process'
import { ref, nextTick } from 'vue'
import { createServer } from 'vite'

test('이미 열린 수동 실험 창은 직무를 불러오고 선택하며 다시 열면 초기화한다', async () => {
  const previousMock = process.env.VITE_USE_MOCK
  process.env.VITE_USE_MOCK = 'true'
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
  try {
    const { useExperimentForm } = await server.ssrLoadModule('/src/features/experiment/composables/useExperimentForm.ts')
    const open = ref(true)
    const form = useExperimentForm(open, () => ({ experiment: null, defaultJobRoleId: 1 }), {
      onSaved() {},
      onConflict() {},
    })
    for (let i = 0; i < 30 && !form.jobRoles.value.length && !form.jobRolesError.value; i++) {
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    assert.equal(form.form.jobRoleId, '1')
    assert.ok(form.jobRoles.value.length > 0, form.jobRolesError.value)

    open.value = false
    await nextTick()
    form.form.task = '이전 입력'
    open.value = true
    await nextTick()
    assert.equal(form.form.task, '')
    assert.equal(form.form.jobRoleId, '1')
  } finally {
    await server.close()
    if (previousMock === undefined) delete process.env.VITE_USE_MOCK
    else process.env.VITE_USE_MOCK = previousMock
  }
})
