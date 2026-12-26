import { useEffect, useState, useRef, type Dispatch, type SetStateAction } from 'react'
import { ArrowLeft, ArrowRight, FileText, Send, MapPin, Check, Download, RotateCcw } from 'lucide-react'
import { Badge } from './Map'
import {
  cases,
  services,
  tips,
  score,
  requestOk,
  errors,
  stages,
  fresh,
  report,
  date,
  duration,
  type State,
  type RecordState,
} from './model'
type Props = {
  state: State
  set: Dispatch<SetStateAction<State>>
  open: (n: string) => void
  map: (i?: number) => void
  begin: (i: number) => void
  download: (n: string, v: string) => void
  ai: boolean
  api: (url: string, data: unknown) => Promise<{ message: string }>
}
const people = ['Житель', 'Наставник', 'Разбор']
const headings = [
  'Письмо жителя',
  'Зарегистрируйте письмо',
  'Кому принадлежит объект?',
  'Куда направить запрос?',
  'Подготовьте запрос',
  'Как снизить риск?',
  'Ответьте жителю',
  'Проверьте проект',
  'Ответ подписан',
  'Проверьте результат',
  'Дело завершено',
]
const fields = [
  'Что выяснили при осмотре',
  'Правовое основание',
  'Временные меры, работы и срок в днях',
  'Контроль и обратная связь',
]
const done = [
  'Принято письмо',
  'Зарегистрировано письмо',
  'Проверена принадлежность объекта',
  'Выбран исполнитель',
  'Получены акт и план работ',
  'Проверены временные меры',
  'Подготовлен проект ответа',
  'Получена подпись руководителя',
  'Ответ отправлен в симуляции',
  'Подтверждено исполнение',
]
export function Practice({ state, set, open, map, begin, download, api, ai }: Props) {
  const i = state.current,
    r = state.records[i],
    s = r.step,
    c = cases[i],
    remaining = c.days - r.day
  const [message, notify] = useState(''),
    [choice, pick] = useState(''),
    [role, talk] = useState(0),
    [q, ask] = useState(''),
    [busy, wait] = useState(false),
    [checked, verify] = useState(false),
    [review, mark] = useState(false)
  const log = useRef<HTMLDivElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [s, i])
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [role, r.messages])
  function update(patch: Partial<RecordState>) {
    set((v) => ({
      ...v,
      records: v.records.map((prev, j) => (j === i ? { ...prev, ...patch } : prev)),
    }))
  }
  function next() {
    notify('')
    pick('')
    verify(false)
    mark(false)
    update({
      step: s + 1,
      log: [...r.log, date(r.day) + ' · ' + done[s] + (s === 3 ? ' · ' + c.service : '')],
    })
  }
  function wrong(why: string) {
    notify(
      why +
        (r.faults.includes(s) ? ' Баллы повторно не снимаются.' : ' −5 баллов. Попробуйте ещё раз.'),
    )
    if (!r.faults.includes(s))
      update({
        faults: [...r.faults, s],
        log: [...r.log, stages[s] + ' · Выбрано «' + choice + '». ' + why],
      })
  }
  const advance = (text: string, go = next, disabled = false) => (
    <button className="primary" onClick={go} disabled={disabled}>
      {text}
      <ArrowRight />
    </button>
  )
  function choose(values: string[], correct: string, why: string) {
    return (
      <>
        <div className="choices">
          {values.map((v) => (
            <label key={v}>
              <input
                type="radio"
                name="choice"
                value={v}
                checked={choice === v}
                onChange={() => {
                  pick(v)
                  notify('')
                }}
              />
              {v}
            </label>
          ))}
        </div>
        {advance('Подтвердить выбор', () => (choice === correct ? next() : wrong(why)), !choice)}
      </>
    )
  }
  function jump(day: number) {
    update({
      day,
      log: [
        ...r.log,
        date(day) + (day === c.days ? ' · Получен акт исполнения' : ' · Работы продолжаются'),
      ],
    })
  }
  const check = errors(c, r.text)
  const issue = (n: number) =>
    r.log.find((line) => line.startsWith(stages[n] + ' · Выбрано')) || tips[n]
  const sample = [
    c.fact,
    'Рассмотрели ваше обращение по Федеральному закону № 59-ФЗ.',
    c.measure + ' ' + c.plan + ' планируем за ' + duration(c.days) + '.',
    'Проверим акт выполнения работ и сообщим вам результат письмом.',
  ]
  const nextCase = cases
    .map((_, j) => (i + j + 1) % cases.length)
    .find((j) => j !== i && state.records[j].step < 10)
  const plan = (
    <div className="note">
      <strong>Акт обследования</strong>
      <p>{c.fact}</p>
      <strong>План исполнителя</strong>
      <p>
        {c.measure} {c.plan} за {duration(c.days)} после ответа.
      </p>
    </div>
  )
  const task = () => {
    switch (s) {
      case 0:
        return (
          <>
            <div className="author">
              <span>{c.person.split(' ').map((w) => w[0])}</span>
              <div>
                <strong>{c.person}</strong>
                <small>Письмо от 24 октября</small>
              </div>
            </div>
            <p className="letter">{c.letter}</p>
            <p className="secondary">
              Вы специалист по обращениям. Все события вымышлены. Письма остаются в тренажёре.
            </p>
            {advance('Принять обращение')}
          </>
        )
      case 1:
        return (
          <>
            <p>
              {c.person} просит ответить письмом по указанному почтовому адресу. Заявление подписано,
              обратный адрес указан.
            </p>
            <p>Сегодня {date(0)}. Когда регистрируем обращение?</p>
            {choose(
              ['Сегодня, при поступлении', 'После завершения работ', 'В конце следующего месяца'],
              'Сегодня, при поступлении',
              'Регистрацию нельзя откладывать до окончания работ. Сверьтесь со статьёй 8 закона № 59-ФЗ.',
            )}
          </>
        )
      case 2:
        return (
          <>
            <p>{c.address}</p>
            <p className="note">{c.owner}</p>
            {advance('Перейти к выбору исполнителя')}
          </>
        )
      case 3:
        return (
          <>
            <p>{c.owner}</p>
            {choose(
              services,
              c.service,
              'Предложенный исполнитель не обслуживает этот объект. Сверьте сведения о принадлежности.',
            )}
          </>
        )
      case 4:
        return (
          <>
            <p>Кому — {c.service}. Укажите, какие материалы и сведения вам нужны.</p>
            <label>
              Проект запроса
              <textarea
                value={r.request}
                maxLength={1400}
                rows={5}
                onChange={(e) => update({ request: e.target.value })}
              />
            </label>
            {checked && !requestOk(r.request) && (
              <p role="alert">
                Запросите результаты осмотра, меры безопасности и срок работ. Не менее 30 символов.
              </p>
            )}
            <div className="actions">
              {advance('Запросить материалы', () => (requestOk(r.request) ? next() : verify(true)))}
              <button
                className="link"
                disabled={!!r.request.trim()}
                onClick={() =>
                  update({
                    request:
                      'Прошу представить акт осмотра объекта по адресу ' +
                      c.address +
                      ', сообщить о временных мерах безопасности и сроках работ.',
                  })
                }
              >
                Пример запроса
              </button>
            </div>
          </>
        )
      case 5:
        return (
          <>
            {plan}
            {choose(
              [
                'Закрыть дело по плану работ',
                'Подтвердить меры безопасности и оставить дело на контроле',
                'Подождать до конца месяца',
              ],
              'Подтвердить меры безопасности и оставить дело на контроле',
              'Временная мера снижает риск. Работы ещё предстоит проверить.',
            )}
          </>
        )
      case 6:
        return (
          <>
            {plan}
            <p className="secondary">
              Проверка ищет ключевые слова и срок. Содержание и тон обсудите с преподавателем.
            </p>
            {fields.map((f, j) => (
              <label key={f}>
                {f}
                <textarea
                  rows={j === 2 ? 4 : 2}
                  maxLength={1500}
                  value={r.text[j]}
                  onChange={(e) => {
                    update({ text: r.text.map((v, k) => (k === j ? e.target.value : v)) })
                    notify('')
                  }}
                />
                {checked && check[j] && <span role="alert">{check[j]}</span>}
              </label>
            ))}
            <div className="actions">
              {advance('На согласование', () => {
                verify(true)
                if (!check.some(Boolean)) next()
                else notify('Проверьте выделенные поля.')
              })}
              <button
                className="secondaryBtn"
                onClick={() => {
                  verify(true)
                  notify(
                    check.some(Boolean) ? 'Есть замечания к структуре.' : 'Все четыре части заполнены.',
                  )
                }}
              >
                Проверить
              </button>
              <button
                className="link"
                onClick={() => {
                  notify('')
                  update({ text: r.text.map((v, j) => v || sample[j]) })
                }}
              >
                Дополнить по образцу
              </button>
            </div>
          </>
        )
      case 7:
        return (
          <>
            <div className="note">
              {r.text.map((v, j) => (
                <p key={j}>{v}</p>
              ))}
            </div>
            {[
              'Факты и сроки совпадают с актом и планом',
              'Основание указано, полномочия соблюдены',
              'Заявителю понятно, как узнать о результате',
            ].map((l, j) => (
              <label className="tick" key={j}>
                <input
                  type="checkbox"
                  checked={r.checks[j]}
                  onChange={() => update({ checks: r.checks.map((v, k) => (k === j ? !v : v)) })}
                />
                {l}
              </label>
            ))}
            <div className="actions">
              {advance('На подпись руководителю', next, !r.checks.every(Boolean))}
              <button
                className="link"
                onClick={() => update({ step: 6, checks: [false, false, false] })}
              >
                Изменить ответ
              </button>
            </div>
          </>
        )
      case 8:
        return (
          <>
            <p>
              Руководитель согласовал проект. Как отправить ответ с учётом пожелания жителя в письме?
            </p>
            {choose(
              [
                'Опубликовать на странице района',
                'Отправить письмом по указанному адресу',
                'Переслать в общий чат',
              ],
              'Отправить письмом по указанному адресу',
              'Житель указал почтовый адрес для ответа. Открытая публикация не подходит.',
            )}
          </>
        )
      case 9:
        return (
          <>
            <p>
              Ответ отправлен. Плановый срок работ — {date(c.days)}. Это условие задачи, отдельное от
              срока рассмотрения письма.
            </p>
            {remaining ? (
              <>
                <h3>Осталось {duration(remaining)}</h3>
                <div className="actions">
                  {advance('К акту исполнения', () => jump(c.days))}
                  <button className="secondaryBtn" onClick={() => jump(r.day + 1)}>
                    Следующий день
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="note">
                  <b>
                    Акт от {date(r.day)} · {c.address}
                  </b>
                  <p>{c.done}</p>
                </div>
                <label className="tick">
                  <input type="checkbox" checked={review} onChange={(e) => mark(e.target.checked)} />
                  Адрес и выполненные работы сверены с делом
                </label>
                {advance('Подтвердить исполнение', next, !review)}
              </>
            )}
          </>
        )
      case 10:
        return (
          <>
            <div className="score">
              {score(r)} <small>из 100</small>
            </div>
            <p>{c.done}</p>
            {r.faults.length ? (
              r.faults.map((n) => <p key={n}>−5 · {issue(n)}</p>)
            ) : (
              <p>Все решения приняты с первой попытки.</p>
            )}
            <p className="secondary">
              Оценка учитывает решения в тренажёре. За каждый этап с ошибкой вычитается 5 баллов.
              Содержание свободных ответов отдельно оценивает преподаватель.
            </p>
            <div className="actions">
              {nextCase !== undefined
                ? advance('Следующее дело', () => begin(nextCase))
                : advance('На карту', () => map())}
              <button
                className="secondaryBtn"
                onClick={() => download('Дело-' + (i + 1) + '.txt', report(c, r))}
              >
                <Download />
                Отчёт
              </button>
              <button
                className="link"
                onClick={() => {
                  if (confirm('Начать заново? Текущий результат этого дела будет заменён.')) {
                    update({ ...fresh(), attempt: r.attempt + 1, log: ['Повторное открытие'] })
                    talk(0)
                  }
                }}
              >
                <RotateCcw />
                Ещё раз
              </button>
            </div>
          </>
        )
    }
  }
  async function send(question = q) {
    if (!question.trim() || busy) return
    let a =
      role === 0
        ? /адрес|где|место/i.test(question)
          ? c.address
          : /хотите|просьб|нужн/i.test(question)
            ? c.letter
            : c.detail
        : role === 1
          ? tips[s]
          : r.faults.length
            ? 'Разберите ошибку на этапе «' + stages[r.faults.at(-1)!] + '». ' + tips[r.faults.at(-1)!]
            : 'Ошибок пока нет. ' + tips[s]
    if (role === 1) {
      if (/документ|материал/i.test(question))
        a =
          s < 2
            ? 'Начните с письма. После регистрации появится справка об объекте.'
            : s < 5
              ? c.owner + ' Запросите акт обследования и план.'
              : c.fact + ' ' + c.measure + ' ' + c.plan + ' за ' + duration(c.days) + '.'
      if (/срок|дней/i.test(question))
        a =
          'В этом деле отсчитываем 30 дней с регистрации для ответа. ' +
          (s >= 5
            ? 'Отдельно на работы отведено ' + duration(c.days) + '.'
            : 'Срок самих работ узнаем из плана.')
    }
    if (role === 2 && r.faults.length) a = issue(r.faults.at(-1)!)
    wait(true)
    if (ai)
      try {
        a = (
          await api('chat', {
            prompt: [people[role], c.letter, c.detail, tips[s], s >= 5 ? c.fact : '', question].join(
              '\n',
            ),
          })
        ).message
      } catch {
        a = 'Модель недоступна. Подсказка по сценарию. ' + a
      }
    update({ messages: [...r.messages, { role, q: question, a }].slice(-30) })
    ask('')
    wait(false)
  }
  return (
    <main className="work">
      <div className="workTop">
        <button className="link" onClick={() => map()}>
          <ArrowLeft />
          Все обращения
        </button>
        <button className="link" onClick={() => open('docs')}>
          <FileText />
          Документы и право
        </button>
      </div>
      <div className="row workTitle">
        <Badge i={i} />
        <div>
          <h1>{c.title}</h1>
          <button className="address" onClick={() => map(i)}>
            <MapPin />
            {c.address}
          </button>
        </div>
        <span className="deadline">
          {s < 2
            ? 'Новое письмо'
            : s < 9
              ? 'Ответ до ' + date(30)
              : s === 9
                ? 'На контроле'
                : 'Завершено'}
          <small>
            Дело № 0{i + 1} · День {r.day + 1}
          </small>
        </span>
      </div>
      <div className="workGrid">
        <article>
          <div className="progress">
            {stages.map((title, j) => (
              <span key={j} title={title} className={j <= s ? 'filled' : ''} />
            ))}
          </div>
          <div className="step">
            Этап {s + 1} из 11 · {stages[s]}
          </div>
          <h2>{headings[s]}</h2>
          {task()}
          {message && <p role="status">{message}</p>}
        </article>
        <aside>
          <div className="support">
            <h3>Помощь по делу</h3>
            <p>{tips[s]}</p>
            <div className="seg">
              {people.map((p, j) => (
                <button className={role === j ? 'on' : ''} key={p} onClick={() => talk(j)}>
                  {p}
                </button>
              ))}
            </div>
            <div className="chat" ref={log} aria-live="polite">
              <p>
                {
                  [
                    c.person + ' на связи. Что хотите уточнить?',
                    'Могу подсказать, на что обратить внимание.',
                    'Текущая оценка — ' + score(r) + ' из 100.',
                  ][role]
                }
              </p>
              {r.messages
                .filter((m) => m.role === role)
                .map((m, j) => (
                  <div key={j}>
                    <p className="mine">{m.q}</p>
                    <p>{m.a}</p>
                  </div>
                ))}
            </div>
            {!ai && (
              <div className="prompts">
                {[
                  ['Где это?', 'Что вы заметили?'],
                  ['Какие документы?', 'Какие сроки?'],
                  ['Мои ошибки'],
                ][role].map((prompt) => (
                  <button key={prompt} onClick={() => send(prompt)}>
                    {prompt}
                  </button>
                ))}
              </div>
            )}
            <form
              className="ask"
              onSubmit={(e) => {
                e.preventDefault()
                send()
              }}
            >
              <input
                aria-label="Вопрос"
                placeholder="Задать вопрос"
                maxLength={400}
                value={q}
                onChange={(e) => ask(e.target.value)}
              />
              <button title="Отправить вопрос" disabled={busy || !q.trim()}>
                <Send size={18} />
              </button>
            </form>
            <small>
              {ai ? 'Ответит ИИ. Не вводите личные данные.' : 'Ответы по сценарию · без ИИ'}
            </small>
          </div>
          <details>
            <summary>Журнал действий</summary>
            {r.log.map((a, j) => (
              <p key={j}>{a}</p>
            ))}
          </details>
          <details>
            <summary>Все этапы</summary>
            {stages.map((a, j) => (
              <p className="row" key={a}>
                {j + 1}. {a}
                {j < s && <Check size={16} />}
                {j === s && ' • сейчас'}
              </p>
            ))}
          </details>
        </aside>
      </div>
    </main>
  )
}
