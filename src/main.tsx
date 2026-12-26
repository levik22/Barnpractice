import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Map as MapIcon,
  BriefcaseBusiness,
  BookOpen,
  GraduationCap,
  CalendarDays,
  UserRound,
  X,
  Download,
  Upload,
  ChevronRight,
  MapPin,
  LogOut,
  ArrowUpRight,
} from 'lucide-react'
import { CityMap } from './Map'
import { cases, initial, valid, date, duration, status, type State } from './model'
import { Practice } from './Practice'
import './styles.css'
const key = 'city-practice-v1'
function read(id = key) {
  try {
    const s = JSON.parse(localStorage.getItem(id) || '')
    if (valid(s)) return s
  } catch {}
  return initial()
}
async function api(url: string, data?: unknown) {
  const r = await fetch(
    '/api/' + url,
    data
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }
      : {},
  )
  const result = await r.json()
  if (!r.ok) throw Error(result.error || 'Ошибка сервера')
  return result
}
export function download(name: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
type User = { name: string; ai: boolean }
function App() {
  const [state, set] = useState<State>(() => read()),
    [practice, show] = useState(false),
    [focus, select] = useState(-1),
    [panel, open] = useState(''),
    [signup, register] = useState(false),
    [user, identify] = useState<User | null>(null),
    [error, warn] = useState(''),
    [busy, wait] = useState(false),
    [ready, init] = useState(false),
    [failure, fail] = useState('')
  const modal = useRef<HTMLDialogElement>(null),
    revision = useRef(0),
    saved = useRef<State | null>(null),
    queue = useRef(Promise.resolve())
  const current = state.current,
    rec = state.records[current]
  function load(data: User & { rev: number; state: State }) {
    if (data.name) {
      revision.current = data.rev
      const next = valid(data.state) ? data.state : initial()
      saved.current = next
      identify({ name: data.name, ai: data.ai })
      set(next)
      select(-1)
      show(false)
    }
  }
  useEffect(() => {
    api('me')
      .then(load)
      .catch(() => {})
      .finally(() => init(true))
  }, [])
  useEffect(() => {
    if (!ready) return
    if (!user) {
      try {
        localStorage.setItem(key, JSON.stringify(state))
        fail('')
      } catch {
        fail('Хранилище недоступно. Скачайте прогресс.')
      }
      return
    }
    if (saved.current === state) return
    const id = setTimeout(() => {
      queue.current = queue.current.then(async () => {
        try {
          const r = await api('save', { state, rev: revision.current })
          revision.current = r.rev
          saved.current = state
          fail('')
        } catch (e) {
          fail('Не удалось сохранить. ' + (e as Error).message)
        }
      })
    }, 260)
    const before = (e: BeforeUnloadEvent) => {
      if (saved.current !== state) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', before)
    return () => {
      clearTimeout(id)
      window.removeEventListener('beforeunload', before)
    }
  }, [state, user, ready])
  useEffect(() => {
    warn('')
    if (panel) {
      modal.current?.showModal()
      modal.current?.scrollTo(0, 0)
    } else modal.current?.close()
  }, [panel, signup])
  function begin(i: number) {
    set((s) => ({
      ...s,
      current: i,
      records: s.records.map((r, j) =>
        j === i && !r.log.length ? { ...r, log: ['Открыто обращение'] } : r,
      ),
    }))
    open('')
    show(true)
  }
  function map(i = -1) {
    show(false)
    select(i)
    open('')
  }
  async function auth(action: string, form?: HTMLFormElement) {
    wait(true)
    warn('')
    try {
      if (action === 'logout') {
        await queue.current
        if (saved.current !== state) {
          const r = await api('save', { state, rev: revision.current })
          revision.current = r.rev
        }
        await api('logout', {})
        identify(null)
        set(read())
        map()
        fail('')
      } else {
        load(
          await api(action, {
            ...Object.fromEntries(new FormData(form)),
            state: signup ? state : undefined,
          }),
        )
        open('')
      }
    } catch (e) {
      warn((e as Error).message)
    } finally {
      wait(false)
    }
  }
  const titles: Record<string, string> = {
    help: 'Как играть',
    admin: 'Администрация района',
    academy: 'Алтайский филиал РАНХиГС',
    library: 'Материалы',
    account: user ? 'Мой профиль' : signup ? 'Регистрация' : 'Вход',
    docs: 'Документы дела',
  }
  const tabs = [
    ['Карта', MapIcon],
    ['Практика', BriefcaseBusiness],
    ['Материалы', BookOpen],
    ['Академия', GraduationCap],
  ] as const
  return (
    <>
      <header>
        <button className="brand" onClick={() => map()}>
          <img src="/city.svg" alt="" />
          <span>
            Городская практика
            <small>
              <MapPin size={13} />
              Барнаул
            </small>
          </span>
        </button>
        <nav>
          {tabs.map(([name, Icon], i) => (
            <button
              key={name}
              className={i === +practice ? 'on' : ''}
              onClick={() =>
                [() => map(), () => begin(current), () => open('library'), () => open('academy')][i]()
              }
            >
              <Icon size={18} />
              {name}
            </button>
          ))}
        </nav>
        <div className="user">
          <span className="date">
            <CalendarDays size={18} />
            <span>
              {date(rec.day)}
              <small>День {rec.day + 1}</small>
            </span>
          </span>
          <button
            className="login"
            aria-label={user?.name || 'Войти'}
            onClick={() => {
              register(false)
              open('account')
            }}
          >
            <UserRound size={18} />
            <span>{user?.name || 'Войти'}</span>
          </button>
        </div>
      </header>
      {practice ? (
        <Practice key={current} {...{ state, set, open, map, begin, download, api }} ai={!!user?.ai} />
      ) : (
        <CityMap state={state} open={open} begin={begin} focus={focus} setFocus={select} />
      )}
      {failure && (
        <button className="failure" onClick={() => open('account')}>
          {failure}
        </button>
      )}
      <dialog
        ref={modal}
        onCancel={() => open('')}
        aria-labelledby="modal-heading"
        onClick={(e) => {
          if (e.target === modal.current) open('')
        }}
      >
        <section className="inner">
          <div className="row">
            <h2 id="modal-heading">{titles[panel]}</h2>
            <button className="close" title="Закрыть" onClick={() => open('')}>
              <X size={20} />
            </button>
          </div>
          {panel === 'account' && (
            <>
              {user ? (
                <>
                  <p>
                    Вы вошли как <b>{user.name}</b>. Дела сохраняются на сервере клуба.
                  </p>
                  <button className="secondaryBtn" disabled={busy} onClick={() => auth('logout')}>
                    <LogOut /> Выйти
                  </button>
                </>
              ) : (
                <>
                  <p>
                    Гостевые дела остаются в этом браузере. При регистрации они перейдут в новый
                    профиль. Вход в существующий профиль откроет его дела.
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      auth(signup ? 'signup' : 'login', e.currentTarget)
                    }}
                  >
                    {signup && (
                      <label>
                        Имя
                        <input name="name" autoComplete="name" maxLength={60} required />
                      </label>
                    )}
                    <label>
                      Электронная почта
                      <input type="email" name="email" autoComplete="email" required />
                    </label>
                    <label>
                      Пароль
                      <input
                        type="password"
                        placeholder="От 8 символов"
                        name="password"
                        autoComplete={signup ? 'new-password' : 'current-password'}
                        minLength={8}
                        maxLength={128}
                        required
                      />
                    </label>
                    <button disabled={busy || !ready} className="primary wide">
                      {signup ? 'Создать профиль' : 'Войти'}
                    </button>
                  </form>
                  <button className="link" onClick={() => register(!signup)}>
                    {signup ? 'Уже есть профиль? Войти' : 'Зарегистрироваться'}
                  </button>
                </>
              )}
              <hr />
              <h3>Перенос прогресса</h3>
              <div className="actions">
                <button
                  className="secondaryBtn"
                  onClick={() => download('barnaul.json', JSON.stringify(state))}
                >
                  <Download />
                  Скачать
                </button>
                <button
                  className="secondaryBtn"
                  onClick={() => document.getElementById('upload')?.click()}
                >
                  <Upload />
                  Загрузить
                </button>
                <input
                  id="upload"
                  type="file"
                  accept=".json"
                  hidden
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (!file) return
                    try {
                      if (file.size > 480000) throw Error()
                      const v = JSON.parse(await file.text())
                      if (!valid(v)) throw Error()
                      if (confirm('Заменить текущий прогресс данными из файла?')) {
                        set(v)
                        map()
                      }
                    } catch {
                      warn('Файл не подходит. Выберите сохранение «Городской практики».')
                    }
                  }}
                />
              </div>
              {error && <p role="alert">{error}</p>}
            </>
          )}
          {panel === 'library' && (
            <>
              <p>Выберите дело, чтобы посмотреть накопленные материалы.</p>
              {cases.map((c, i) => (
                <details key={i}>
                  <summary>
                    {c.title} · {status(state.records[i])}
                  </summary>
                  <Docs state={state} i={i} />
                  <button className="link" onClick={() => begin(i)}>
                    К делу <ChevronRight />
                  </button>
                </details>
              ))}
              <Law />
              <button className="link" onClick={() => open('help')}>
                Как играть
              </button>
            </>
          )}
          {panel === 'docs' && (
            <>
              <Docs state={state} i={current} />
              <Law />
            </>
          )}
          {panel === 'help' && (
            <>
              <p>
                Вы работаете с обращениями жителей Барнаула. Выберите значок на карте или строку в
                списке. Каждое дело можно пройти отдельно.
              </p>
              <ol>
                <li>Зарегистрируйте письмо и выясните, кто обслуживает объект.</li>
                <li>Запросите документы, проверьте риски и напишите ответ жителю.</li>
                <li>Получите подпись руководителя и проверьте результат по акту.</li>
              </ol>
              <p>
                За ошибочное решение снимается 5 баллов один раз на этапе. Черновики можно менять без
                штрафа.
              </p>
              <h3>Управление картой</h3>
              <p>
                «Весь город» показывает границы Барнаула. Дважды щёлкните по кварталу, чтобы
                приблизиться. Нажмите «Места», чтобы выбрать здание, памятник или ТЦ. Стрелки
                переключают объекты. Нажатие на название возвращает камеру к зданию. Кнопка с солнцем
                включает вечер.
              </p>
              <p>
                Перетаскивайте карту мышью или пальцем. Колесо и щипок меняют масштаб. Для поворота
                используйте правую кнопку мыши или два пальца. Компас возвращает север наверх.
              </p>
              <p className="secondary">
                Все ситуации и документы вымышлены. Высота части зданий, деревья и движение условны.
                Письма остаются в тренажёре. Перенос сохранения доступен через профиль.
              </p>
              <button className="primary" onClick={() => begin(current)}>
                К практике
              </button>
            </>
          )}
          {panel === 'admin' && (
            <>
              <p>Железнодорожный район Барнаула · Красноармейский проспект, 104</p>
              <h3>Специалист по обращениям граждан</h3>
              <p>
                В этом тренажёре вы получаете письма, проверяете факты и готовите проекты ответов.
                Решение принимает учебный руководитель. Внешней отправки нет.
              </p>
              <button className="primary" onClick={() => begin(current)}>
                Открыть практику
              </button>
            </>
          )}
          {panel === 'academy' && <Academy />}
        </section>
      </dialog>
    </>
  )
}
function Docs({ state, i }: { state: State; i: number }) {
  const r = state.records[i],
    c = cases[i]
  return (
    <div>
      {[
        ['Письмо • ' + c.person, c.letter, 0],
        ['Справка об объекте', c.owner, 2],
        ['Запрос', r.request, 5],
        ['Акт обследования', c.fact, 5],
        ['План', c.measure + ' ' + c.plan + ' за ' + duration(c.days) + '.', 5],
        ['Ответ', r.text.join(' '), 7],
        ['Акт исполнения', c.done, r.day === c.days ? 9 : 11],
      ].map(
        ([title, text, n]) =>
          r.step >= Number(n) && (
            <div key={title}>
              <h4>{title}</h4>
              <p>{text}</p>
            </div>
          ),
      )}
      <small>Документы учебные. Новые материалы появятся по ходу дела.</small>
    </div>
  )
}
function Law() {
  return (
    <>
      <h3>Правовые основания</h3>
      <p>
        Общий порядок для письменного обращения в пределах компетенции органа. Игровые сроки ремонта и
        внутренние роли условны.
      </p>
      {[
        'Ст. 8 · Регистрация в течение трёх дней с поступления',
        'Ст. 10 · Рассмотрение по существу и подпись',
        'Ст. 12 · Общий срок 30 дней с регистрации',
      ].map((l, i) => (
        <a
          key={l}
          className="resource"
          target="_blank"
          rel="noreferrer"
          href={
            'https://www.consultant.ru/document/cons_doc_LAW_59999/' +
            [
              '0c7123ee40ad90f89afa6fa544a87ffe76c084c0',
              'ca24c3b3a2032a1f727146f988f406723bf9ea1a',
              '23fb391f3632e3f68a11e40c5a7711f3513cc674',
            ][i] +
            '/'
          }
        >
          59-ФЗ · {l} <ArrowUpRight />
        </a>
      ))}
      <a
        className="resource"
        href="https://www.duma-barnaul.ru/documents/charter/"
        target="_blank"
        rel="noreferrer"
      >
        Устав Барнаула <ArrowUpRight />
      </a>
    </>
  )
}
function Academy() {
  const [level, setLevel] = useState(0)
  const links = (s: string, url: string) => (
    <a className="resource" href={'https://alt.ranepa.ru/' + url} target="_blank" rel="noreferrer">
      {s}
      <ArrowUpRight />
    </a>
  )
  return (
    <>
      <p>Барнаул · ул. Партизанская, 187</p>
      <p>
        В 2001 году в Барнауле появился филиал Сибирской академии государственной службы. Сегодня здесь
        можно изучать муниципальное управление и смежные дисциплины.
      </p>
      <h3>Направления обучения</h3>
      <div className="seg">
        {['Бакалавриат', 'Специалитет', 'Магистратура'].map((l, i) => (
          <button key={l} className={level === i ? 'on' : ''} onClick={() => setLevel(i)}>
            {l}
          </button>
        ))}
      </div>
      <p>
        {
          [
            'Государственное и муниципальное управление, экономика, юриспруденция, психология и медиакоммуникации.',
            'Судебная и прокурорская деятельность.',
            'После первого высшего образования можно продолжить обучение в магистратуре.',
          ][level]
        }
      </p>
      {links('Программы и условия поступления', level < 2 ? 'abitur/bak/' : 'abitur/')}
      <h3>Студенческая жизнь</h3>
      <p>
        Для практики вне занятий можно присоединиться к студенческому совету, научному обществу или
        медиапроектам.
      </p>
      {links('История и возможности филиала', 'academy/about/')}
      {links('Виртуальная экскурсия', 'academy/tour/')}
      {links('Фотоархив', 'pressroom/photo/')}
      {links('Контакты академии', 'contacts/')}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
