import test from 'node:test'
import assert from 'node:assert/strict'
import {
  cases,
  initial,
  valid,
  score,
  requestOk,
  errors,
  duration,
  report,
  status,
} from '../src/model.ts'
for (const [i, c] of cases.entries()) {
  test('Материалы и ответ • ' + c.title, () => {
    const state = initial(),
      r = state.records[i]
    assert.equal(status(r), 'Новое')
    assert.equal(errors(c, r.text).filter(Boolean).length, 4)
    r.request = 'Нужен акт обследования, меры безопасности и план работ со сроками'
    assert(requestOk(r.request))
    assert(!requestOk('Когда ремонт?'))
    r.text = [
      c.fact,
      'Применяется 59-ФЗ.',
      c.measure + ' ' + c.plan + ' за ' + duration(c.days) + '.',
      'Проверим акт и сообщим вам результат письмом.',
    ]
    assert(!errors(c, r.text).some(Boolean))
    assert(
      errors(c, [
        ...r.text.slice(0, 2),
        'Работы будут выполнены за 20 дней в штатном режиме.',
        r.text[3],
      ])[2],
    )
    r.log = ['Начало']
    assert.equal(status(r), 'В работе')
    r.faults = [3, 3, 5]
    assert.equal(score(r), 90)
    r.step = 10
    r.day = c.days
    assert.equal(status(r), 'Завершено')
    assert(report(c, r).includes(c.done))
    assert(valid(JSON.parse(JSON.stringify(state))))
    r.day++
    assert(!valid(state))
  })
}
test('Проверка структуры сохранений', () => {
  assert(!valid({}))
  assert(!valid({ ...initial(), current: -1 }))
  const s = initial()
  s.records[0].text = [45]
  assert(!valid(s))
})
