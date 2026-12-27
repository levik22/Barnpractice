import { places, statues, placeGroup, type Place } from './places'
import { useEffect, useRef, useState } from 'react'
import {
  SlidersHorizontal,
  PersonStanding,
  ShoppingBag,
  ChevronLeft,
  Sun,
  Moon,
  Search,
  Globe2,
  X,
  PanelLeftClose,
  Mail,
  MapPin,
  ChevronRight,
  ArrowRight,
  ArrowLeft,
  Plus,
  Minus,
  LocateFixed,
  Layers,
  Landmark,
  GraduationCap,
  Check,
  Navigation2,
  ChevronDown,
  Lightbulb,
  Construction,
  TreeDeciduous,
  Trash2,
  FerrisWheel,
  CircleHelp,
} from 'lucide-react'
import { cases, status, duration, type State } from './model'
import type { CameraAction } from './city'
import type { City, Point } from './scenery'
export const icons = [Lightbulb, Construction, TreeDeciduous, FerrisWheel, Trash2]
export function Badge({ i }: { i: number }) {
  const Icon = icons[i],
    color = cases[i].color
  return (
    <span className="badge" style={{ background: color + '1a', color }}>
      <Icon size={22} strokeWidth={2.2} />
    </span>
  )
}
const spots: [string, Point][] = [
  ['Центр', [415, 1340]],
  ['Нагорный парк', [1850, 4229]],
  ['Солнечная Поляна', [-7547, -86]],
  ['Площадь Победы', [21, 838]],
  ['Старый базар', [2338, 2941]],
  ['Новосиликатный', [-9344, 5747]],
  ['Затон', [2993, 6846]],
  ['Новый рынок', [246, -352]],
  ['Площадь Советов', [1242, 1211]],
  ['Парк «Лесная сказка»', [-5025, 88]],
  ['Динамо', [2041, 2323]],
  ['Академия', [436, 2821]],
]
const normalize = (q: string) => q.trim().toLowerCase().replaceAll('ё', 'е')
const options = ['Все обращения', 'Новые', 'В работе', 'Завершённые']
type Props = {
  state: State
  open: (s: string) => void
  begin: (i: number) => void
  focus: number
  setFocus: (i: number) => void
}
export function CityMap({ state, open, begin, focus, setFocus }: Props) {
  const [night, setNight] = useState(false),
    [far, setFar] = useState(false),
    [hidden, hide] = useState(false)
  const [streets, addresses] = useState<City['labels']>([]),
    [query, search] = useState(''),
    [target, locate] = useState<[string, Point] | null>(null)
  const [category, group] = useState(0),
    [sight, visit] = useState<Place | null>(null)
  const results: [string, Point, Place?][] = []
  const q = normalize(query)
  for (const p of places) {
    if (category && category !== placeGroup(p)) continue
    const index = normalize(
      [
        p.title,
        p.aliases,
        p.sign,
        p.mall ? 'тц торговый центр' : p.monument ? 'памятник статуя скульптура мемориал' : '',
      ].join(' '),
    )
    if (q.split(/\s+/).every((word) => index.includes(word))) results.push([p.title, p.pos, p])
  }
  if (!category) results.push(...spots.filter(([name]) => normalize(name).includes(q)))

  if (!category && q)
    for (const [name, positions] of streets)
      if (normalize(name).includes(q)) results.push([name, [positions[0][0], positions[0][1]]])
  const matches = results
  const pending = useRef<CameraAction[]>([])

  const node = useRef<HTMLDivElement>(null),
    compass = useRef<HTMLSpanElement>(null)
  const api = useRef<{ action: (a: CameraAction) => void; dispose: () => void } | null>(null)
  const [filter, setFilter] = useState(0),
    [popup, setPopup] = useState(''),
    [flat, setFlat] = useState(false),
    [failed, setFailed] = useState(false),
    [small, setSmall] = useState(false)
  const [layers, setLayers] = useState([
    true,
    true,
    !matchMedia('(prefers-reduced-motion: reduce)').matches,
    true,
    true,
  ])
  const list = cases
    .map((_, i) => i)
    .filter(
      (i) => !filter || status(state.records[i]) === ['', 'Новое', 'В работе', 'Завершено'][filter],
    )
  const selected = cases[focus],
    rec = state.records[focus]
  const action = (a: CameraAction) => {
    if (api.current) api.current.action(a)
    else pending.current.push(a)
  }
  function travel(dest: [string, Point, Place?] | null) {
    visit(dest?.[2] || null)
    if (dest?.[2]) {
      setPopup('')
      locate(null)
      setFocus(-1)
      hide(true)
      search('')
      setLayers((old) => [true, ...old.slice(1)])
      const place = dest[2]
      requestAnimationFrame(() => action(place))
      return
    }
    setPopup('')
    locate(dest ? [dest[0], dest[1]] : null)
    search('')
    setFocus(-1)
    setSmall(true)
    const command: CameraAction = dest ? dest[1] : 'whole'
    requestAnimationFrame(() => action(command))
  }
  const choose = (i: number) => {
    node.current?.parentElement?.querySelector('.inbox')?.scrollTo(0, 0)
    visit(null)
    hide(false)
    locate(null)
    setSmall(false)
    setPopup('')
    if (i < 0) action('reset')
    else if (i === focus) action(cases[i].pos)
    setFocus(i)
  }
  useEffect(() => {
    let cancel = false
    Promise.all([import('./city'), fetch('/city/index.json').then((r) => r.json())])
      .then(([m, d]) => {
        if (cancel) return
        addresses(d.labels)
        api.current = m.renderCity(node.current!, d, (a, wide, flat) => {
          setFar(wide)
          setFlat(flat)
          if (compass.current) compass.current.style.transform = 'rotate(' + a + 'rad)'
        })
        for (const command of pending.current) api.current.action(command)
        pending.current = []
      })
      .catch((e) => {
        console.error(e)
        if (!cancel) setFailed(true)
      })
    return () => {
      cancel = true
      api.current?.dispose()
    }
  }, [])
  useEffect(() => {
    if (selected) action(selected.pos)
  }, [focus])
  const first =
    list.includes(state.current) && state.records[state.current].step < 10
      ? state.current
      : (list.find((i) => status(state.records[i]) === 'В работе') ??
        list.find((i) => state.records[i].step < 10) ??
        list[0])
  function step(delta: number) {
    if (!sight) return
    const pool = places.filter((p) => placeGroup(p) === placeGroup(sight))
    const p = pool[(pool.indexOf(sight) + delta + pool.length) % pool.length]
    travel([p.title, p.pos, p])
  }
  const toggle = (s: string) => setPopup(s === popup ? '' : s)
  return (
    <main
      className={
        'map ' +
        (night ? 'night ' : '') +
        (far ? 'far-view ' : '') +
        (hidden ? 'immersive ' : '') +
        (sight ? 'tour' : '')
      }
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          if (popup) setPopup('')
          else {
            choose(-1)
          }
        }
      }}
    >
      <div
        className="terrain"
        ref={node}
        onPointerDown={() => setPopup('')}
        aria-label="Интерактивная карта Барнаула"
      />
      {!failed && (
        <>
          {cases.map((c, i) => {
            const Icon = state.records[i].step === 10 ? Check : icons[i]
            return (
              <button
                key={c.title}
                data-pos={c.pos.join(',')}
                aria-label={c.title + ' на карте'}
                className={'pin ' + (focus === i ? 'active' : '')}
                hidden={!list.includes(i)}
                style={{ color: c.color }}
                onClick={() => choose(i)}
              >
                <span>
                  <Icon size={24} strokeWidth={2.3} />
                </span>
                <i />
                <b>{c.title}</b>
              </button>
            )
          })}
          <button data-pos="420,1270,48" className="place" onClick={() => open('admin')}>
            <Landmark size={19} />
            Администрация района
          </button>
          <button data-pos="436,2821,26" className="place" onClick={() => open('academy')}>
            <GraduationCap size={19} />
            РАНХиГС
          </button>
          {statues.map((p, i) => (
            <button
              key={p.title}
              data-pos={[...p.pos, p.height + 0.45].join(',')}
              data-major={i < 15 ? 'yes' : 'no'}
              className="place sculpture-pin"
              aria-label={p.title + ' на карте'}
              title={p.title}
              onClick={() => travel([p.title, p.pos, p])}
            >
              <PersonStanding size={18} strokeWidth={2.3} />
            </button>
          ))}
          {spots
            .filter((_, i) => [0, 1, 2, 5, 6, 7, 9].includes(i))
            .map(([name, pos]) => (
              <button
                key={name}
                data-pos={pos.join(',')}
                className="far"
                onClick={() => travel([name, pos])}
              >
                {name}
              </button>
            ))}
          <button
            data-pos={target?.[1].join(',') || '0,0'}
            hidden={!target}
            className="place destination"
            onClick={() => locate(null)}
          >
            <MapPin size={16} />
            {target?.[0]} <X size={14} />
          </button>
          <div className="mapdock glass">
            <button
              title="Найти улицу, здание или памятник"
              aria-expanded={popup === 'search'}
              onClick={() => {
                group(0)
                search('')
                toggle('search')
              }}
            >
              <Search size={19} />
              <span>Поиск</span>
            </button>
            <button
              onClick={() => {
                if (far) {
                  choose(-1)
                } else travel(null)
              }}
              aria-label={far ? 'К обращениям' : 'Весь город'}
            >
              <Globe2 size={19} />
              {far ? 'К обращениям' : 'Весь город'}
            </button>
            <button
              aria-pressed={night}
              title={night ? 'Включить день' : 'Включить вечер'}
              onClick={() => {
                setNight(!night)
                action('daylight')
              }}
            >
              {night ? <Moon size={19} /> : <Sun size={20} />}
              <span>{night ? 'Вечер' : 'День'}</span>
            </button>
            <button
              aria-label="Места"
              title="Здания, торговые центры и памятники"
              onClick={() => {
                group(sight ? placeGroup(sight) : 1)
                search('')
                toggle('search')
              }}
            >
              <Landmark size={19} />
              <span>Места</span>
            </button>
            {popup === 'search' && (
              <section className="find glass">
                <div className="find-head">
                  <div className="row">
                    <input
                      type="search"
                      autoFocus
                      aria-label="Улица или место"
                      placeholder={
                        ['Улица или место', 'Название здания', 'Название ТЦ', 'Имя или памятник'][
                          category
                        ]
                      }
                      value={query}
                      onChange={(e) => {
                        search(e.target.value)
                        e.target.closest('section')!.scrollTop = 0
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && matches.length) travel(matches[0])
                      }}
                    />
                    <button title="Закрыть поиск" onClick={() => setPopup('')}>
                      <X size={18} />
                    </button>
                  </div>
                  <div className="find-options">
                    {['Все', 'Здания', 'ТЦ', 'Памятники'].map((name, i) => (
                      <button
                        key={i}
                        aria-pressed={category === i}
                        onClick={(e) => {
                          group(i)
                          e.currentTarget.closest('section')!.scrollTop = 0
                        }}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                </div>
                {matches.map(([title, pos, point], i) => (
                  <button key={i} onClick={() => travel([title, pos, point])}>
                    {point ? (
                      point.monument ? (
                        <PersonStanding size={18} />
                      ) : point.mall ? (
                        <ShoppingBag size={16} />
                      ) : (
                        <Landmark size={16} />
                      )
                    ) : (
                      <MapPin size={16} />
                    )}
                    {title}
                  </button>
                ))}
                {!matches.length && <p>Место не найдено. Попробуйте часть названия.</p>}
              </section>
            )}
          </div>
          {sight && (
            <div className="tourbar glass">
              <button title="Предыдущее место" onClick={() => step(-1)}>
                <ChevronLeft size={19} />
              </button>
              <button
                className="tour-title"
                title="Вернуть исходный ракурс"
                onClick={() => travel([sight.title, sight.pos, sight])}
              >
                {sight.monument && (
                  <small>
                    Памятники · {statues.indexOf(sight) + 1} из {statues.length}
                  </small>
                )}
                {sight.title}
              </button>
              <button title="Следующее место" onClick={() => step(1)}>
                <ChevronRight size={19} />
              </button>
              <button
                title="Закрыть просмотр"
                onClick={() => {
                  if (sight.monument) action(sight.pos)
                  visit(null)
                  hide(false)
                  setSmall(true)
                }}
              >
                <X size={17} />
              </button>
            </div>
          )}
          <button
            className="mini glass"
            title="Обзор Барнаула"
            aria-label="Обзор Барнаула"
            onClick={(e) => {
              if (e.detail === 0) {
                travel(null)
                return
              }
              const rect = e.currentTarget.getBoundingClientRect()
              const x = (((e.clientX - rect.x) / rect.width) * 18 - 11) * 1458,
                z = (((e.clientY - rect.y) / rect.height) * 23 - 10) * 1458
              visit(null)
              setFocus(-1)
              setPopup('')
              locate(null)
              action([x, z])
            }}
          >
            <i className="mini-cursor">
              <Navigation2 size={15} fill="currentColor" />
            </i>
          </button>
          <aside className="tools">
            <button
              className="round glass"
              title="Ориентировать на север"
              onClick={() => action('north')}
            >
              <span ref={compass} className="compass">
                <Navigation2 size={26} fill="currentColor" />
              </span>
            </button>
            <div className="glass group">
              <button title="Приблизить" onClick={() => action('in')}>
                <Plus />
              </button>
              <button title="Отдалить" onClick={() => action('out')}>
                <Minus />
              </button>
            </div>
            <button
              title="Вернуться к району"
              className="round glass"
              onClick={() => {
                choose(-1)
              }}
            >
              <LocateFixed />
            </button>
            <button
              className="round glass"
              title="Сменить вид карты"
              onClick={() => {
                setFlat(!flat)
                action('mode')
              }}
            >
              {flat ? '3D' : '2D'}
            </button>
            <button
              className="round glass"
              title="Слои карты"
              aria-expanded={popup === 'layers'}
              onClick={() => toggle('layers')}
            >
              <Layers size={21} />
            </button>
            {popup === 'layers' && (
              <div className="popover glass layer">
                <strong>Слои карты</strong>
                <button
                  onClick={() => {
                    setPopup('')
                    travel(null)
                  }}
                >
                  Обзор города
                </button>
                {['Здания', 'Деревья', 'Движение и волны', 'Названия улиц', 'Метки памятников'].map(
                  (l, i) => (
                    <label key={l}>
                      {l}
                      <input
                        type="checkbox"
                        checked={layers[i]}
                        onChange={() => {
                          setLayers(layers.map((v, j) => (j === i ? !v : v)))
                          action((['houses', 'trees', 'cars', 'captions', 'statues'] as const)[i])
                        }}
                      />
                    </label>
                  ),
                )}
                <button onClick={() => action('turn')}>Повернуть на 45°</button>
                <button
                  onClick={() => {
                    visit(null)
                    setFocus(-1)
                    locate(null)
                    setSmall(true)
                    action([436, 2821])
                    setPopup('')
                  }}
                >
                  К зданию академии
                </button>
              </div>
            )}
          </aside>
        </>
      )}
      {hidden && (
        <button
          className="show-list glass"
          onClick={() => {
            if (sight) choose(-1)
            else hide(false)
          }}
        >
          <Mail size={18} />
          Обращения
        </button>
      )}
      <aside className={'glass inbox ' + (small ? 'small' : '') + (selected ? ' detail' : '')}>
        <button
          className="handle"
          aria-label="Свернуть или раскрыть панель"
          onClick={() => setSmall(!small)}
        >
          <i />
        </button>
        {selected ? (
          <>
            <button className="back" onClick={() => choose(-1)}>
              <ArrowLeft size={17} /> Все обращения
            </button>
            <div className="row">
              <Badge i={focus} />
              <span className="secondary">
                {status(rec)} · План на {duration(selected.days)}
              </span>
            </div>
            <h1>{selected.title}</h1>
            <div className="address">
              <MapPin />
              {selected.address}
            </div>
            <blockquote>{selected.letter}</blockquote>
            <strong>{selected.person}</strong>
            <button className="primary wide" onClick={() => begin(focus)}>
              {rec.step === 10
                ? 'Открыть итог'
                : rec.log.length
                  ? 'Продолжить дело'
                  : 'Принять в работу'}
              <ArrowRight />
            </button>
          </>
        ) : (
          <>
            <div className="row">
              <h1>Обращения</h1>
              <span className="count">{list.length}</span>
              <button
                className="collapse"
                title="Скрыть обращения"
                onClick={() => {
                  setPopup('')
                  hide(true)
                }}
              >
                <PanelLeftClose size={18} />
              </button>
              <button
                className={'filter ' + (filter ? 'chosen' : '')}
                aria-expanded={popup === 'filter'}
                title="Фильтр обращений"
                onClick={() => {
                  setSmall(false)
                  toggle('filter')
                }}
              >
                <SlidersHorizontal size={19} />
              </button>
              <button
                className="fold"
                onClick={() => setSmall(!small)}
                title="Свернуть или раскрыть список"
              >
                <ChevronDown size={19} />
              </button>
            </div>
            <div className="address">
              <MapPin />
              Железнодорожный район
            </div>
            {popup === 'filter' && (
              <div className="glass popover filters">
                {options.map((l, i) => (
                  <button
                    onClick={() => {
                      setFilter(i)
                      setPopup('')
                    }}
                    key={l}
                  >
                    {l}
                    {filter === i && <Check size={17} />}
                  </button>
                ))}
              </div>
            )}
            <div className="rows">
              {list.map((i) => (
                <button
                  key={i}
                  className="case"
                  aria-label={
                    cases[i].title + ', ' + cases[i].address + ', ' + status(state.records[i])
                  }
                  onClick={() => choose(i)}
                >
                  <Badge i={i} />
                  <span>
                    <strong>{cases[i].title}</strong>
                    <small>{cases[i].address}</small>
                  </span>
                  {state.records[i].step === 10 ? (
                    <Check color="#17a66b" />
                  ) : state.records[i].log.length ? (
                    <em>{state.records[i].step + 1}/11</em>
                  ) : (
                    <ChevronRight size={17} />
                  )}
                </button>
              ))}
              {!list.length && <p>По этому фильтру обращений нет.</p>}
            </div>
            <button
              className="primary wide"
              onClick={() => (first === undefined ? setFilter(0) : begin(first))}
            >
              {first === undefined
                ? 'Показать все'
                : state.records[first].step === 10
                  ? 'Посмотреть итог'
                  : state.records[first].log.length
                    ? 'Продолжить практику'
                    : 'Начать практику'}
              <ArrowRight size={19} />
            </button>
          </>
        )}
      </aside>
      <button className="help glass" aria-label="Как играть" onClick={() => open('help')}>
        <CircleHelp size={18} />
        Как играть
      </button>
      {failed && <p className="failed glass">Для карты нужен WebGL. Все дела доступны в списке.</p>}
      <div className="credits">
        Учебные ситуации ·{' '}
        <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">
          OpenFreeMap
        </a>{' '}
        ·{' '}
        <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">
          OpenMapTiles
        </a>{' '}
        ·{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          © OpenStreetMap
        </a>
      </div>
    </main>
  )
}
