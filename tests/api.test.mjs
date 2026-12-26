import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { initial } from '../src/model.ts'
test(
  'Вход, черновик, конфликт версий, выход и восстановление на другом сеансе',
  { timeout: 15000 },
  async (t) => {
    const folder = await mkdtemp(path.join(os.tmpdir(), 'city-test-'))
    const child = spawn(process.execPath, ['server.mjs'], {
      env: { ...process.env, PORT: '15487', HOST: '127.0.0.1', DATA_DIR: folder },
    })
    t.after(async () => {
      child.kill()
      await rm(folder, { recursive: true, force: true })
    })
    const [ok] = await Promise.race([once(child.stdout, 'data'), once(child.stderr, 'data')])
    assert.match(String(ok), /запущена/)
    let cookie = ''
    const send = async (url, data, code = 200) => {
      const response = await fetch('http://127.0.0.1:15487/api/' + url, {
        method: data ? 'POST' : 'GET',
        headers: { cookie, 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      assert.equal(response.status, code)
      cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie
      return response.json()
    }
    const state = initial(),
      form = { name: 'Тест', email: 'test@example.invalid', password: 'Example-password-032', state }
    await send('save', { state, rev: 0 }, 401)
    await send('signup', form)
    assert.equal((await send('me')).name, form.name)
    state.records[2].request = 'Проверить участок'
    await send('save', { state, rev: 0 })
    await send('save', { state, rev: 0 }, 409)
    await send('logout', {})
    assert.deepEqual(await send('me'), {})
    await send('login', { ...form, password: 'wrong-pass' }, 401)
    assert.deepEqual((await send('login', form)).state, state)
  },
)
