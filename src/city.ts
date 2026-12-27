import { ferry } from './ferry.ts'
import { monumentView, type Place } from './places.ts'
import * as T from 'three'
import { scenery, structures, span, clamp, type City, type Point } from './scenery'

export type CameraAction =
  | 'in'
  | 'out'
  | 'reset'
  | 'north'
  | 'mode'
  | 'turn'
  | 'trees'
  | 'cars'
  | 'houses'
  | 'whole'
  | 'daylight'
  | 'captions'
  | 'statues'
  | Point
  | Place
export const start: Point = [415, 1340]
export function renderCity(
  el: HTMLDivElement,
  data: City,
  onMove: (a: number, city: boolean, plan: boolean) => void,
) {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  renderer.setPixelRatio(Math.min(1.7, window.devicePixelRatio))
  el.prepend(renderer.domElement)
  const scene = new T.Scene(),
    assets = scenery(),
    loader = new T.TextureLoader()
  const ship = ferry(assets.dusk, assets.clock)
  scene.add(ship.group)
  const camera = new T.PerspectiveCamera(33, 1, 1, 150000)
  const lineGeo = new T.BufferGeometry().setFromPoints(
    data.outline.map(([x, z]) => new T.Vector3(x, 1, z)),
  )
  const edge = new T.Line(
    lineGeo,
    new T.LineBasicMaterial({ color: 0xb6ebff, transparent: true, opacity: 0.85 }),
  )
  scene.add(edge)
  const baseTexture = loader.load('/city/base.webp', () => {
    dirty = true
  })
  const ground = assets.ground(baseTexture, -11 * span, -10 * span, 18 * span, 23 * span)
  scene.add(ground)
  const vector = new T.Vector3(),
    ray = new T.Raycaster(),
    floor = new T.Plane(new T.Vector3(0, 1, 0), 0)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  let s = { x: start[0], z: start[1], zoom: 1, angle: 0, pitch: 0.86, night: 0, elevation: 0 },
    goal = { ...s },
    traffic = !reduced
  let w = 1,
    h = 1,
    left = 0,
    bottom = 0,
    base = 1,
    minScale = 0.02,
    dirty = true,
    frame = 0,
    last = 0,
    moving = 0
  let viewingMonument = false
  let houses = true,
    trees = true,
    names = true,
    statuePins = true,
    disposed = false,
    loading = 0,
    lastMove = 0
  const parent = el.parentElement!
  const cursor = parent.querySelector<HTMLElement>('.mini-cursor')!
  const streetPool = Array.from({ length: 13 }, () => {
    const node = document.createElement('span')
    node.className = 'street floating'
    node.setAttribute('aria-hidden', 'true')
    el.appendChild(node)
    return node
  })
  const labels = data.labels
    .flatMap(([label, points]) => points.map(([x, z, a, l]) => ({ label, x, z, a, l })))
    .sort((a, b) => b.l - a.l)
  type Detail = ReturnType<typeof assets.detail>
  type Tile = {
    i: number
    j: number
    n: number
    x: number
    z: number
    block?: T.Mesh
    detail?: Detail
    loading?: boolean
    until?: number
    dist: number
  }
  const tiles: Tile[] = data.tiles.map(([i, j], n) => ({
    i,
    j,
    n,
    x: (i + 0.5) * span,
    z: (j + 0.5) * span,
    dist: 0,
  }))
  let active = new Set<Tile>()
  function drop(tile: Tile) {
    const item = tile.detail
    if (item) {
      scene.remove(item.tile, item.cars, item.canopy, item.lamps, item.pavement, item.props)
      item.dispose()
      tile.detail = undefined
    }
  }
  async function load(tile: Tile) {
    tile.loading = true
    loading++
    const path = '/city/' + tile.i + '_' + tile.j
    let texture: T.Texture | undefined
    try {
      const response = await fetch(path + '.json')
      if (!response.ok) throw Error('Tile ' + path)
      const { trees: forest, street, road = [] } = await response.json()
      if (disposed || !active.has(tile)) return
      texture = await loader.loadAsync(path + '.webp')
      if (disposed || !active.has(tile)) {
        texture.dispose()
        return
      }
      const part = assets.detail(
        texture,
        tile.i * span,
        tile.j * span,
        forest,
        street,
        tile.n + 5,
        road,
      )
      tile.detail = part
      scene.add(part.tile, part.cars, part.canopy, part.lamps, part.pavement, part.props)
    } catch (e) {
      texture?.dispose()
      tile.until = performance.now() + 15000
      console.warn('Пропущен участок', path, e)
    } finally {
      loading--
      tile.loading = false
      dirty = true
    }
  }
  // Preserve distant geometry while streaming only a bounded set of street textures.
  function updateTiles(k: number, time: number) {
    const range = (Math.hypot(w, h) / k) * 0.78
    for (const t of tiles) t.dist = Math.hypot(t.x - s.x, t.z - s.z)
    const sorted = tiles.slice().sort((a, b) => a.dist - b.dist)
    let made = 0
    for (const t of sorted) {
      const visible = houses && t.dist < range + span
      if (visible && !t.block && data.blocks[t.n].length && made < 3) {
        t.block = new T.Mesh(structures(data, t.n), assets.facade)
        t.block.layers.enable(2)
        scene.add(t.block)
        made++
      }
      if (t.block) t.block.visible = visible
    }
    const cap = w <= 760 ? 5 : 8
    active = new Set(k < 0.29 ? [] : sorted.filter((t) => t.dist < range + 1040).slice(0, cap))
    for (const t of sorted) {
      if (!active.has(t)) {
        drop(t)
        continue
      }
      if (t.detail) {
        t.detail.canopy.visible = trees && t.detail.canopy.count > 0
        t.detail.lod(k > 1.17 && t.dist < 1250, k)
      } else if (!t.loading && loading < 3 && time >= (t.until || 0) && time - lastMove > 50)
        void load(t)
    }
    return made === 3 || time - lastMove <= 50
  }
  function size() {
    w = Math.max(1, el.clientWidth)
    h = Math.max(1, el.clientHeight)
    const box = parent.querySelector('.inbox')?.getBoundingClientRect()
    left = w > 760 ? (box?.right || 0) * 0.94 : 0
    bottom = w <= 760 ? box?.height || 0 : 0
    base = Math.max(0.31, Math.min((w - left - 73) / 790, (h - bottom - 50) / 650))
    minScale = Math.min((w - left - 55) / 28900, (h - bottom - 64) / 34500)
    minScale = clamp(minScale, 0.003, 0.085)
    renderer.setSize(w, h)
    dirty = true
  }
  const observer = new ResizeObserver(size)
  observer.observe(el)
  const drawer = parent.querySelector('.inbox')
  if (drawer) observer.observe(drawer)
  size()
  function limit() {
    goal.zoom = clamp(goal.zoom, minScale / base, Math.max(6, 145 / base))
    const [l, t, r, b] = data.bounds
    goal.x = clamp(goal.x, l, r)
    goal.z = clamp(goal.z, t, b)
    // Snap the target back to the nearest point of the city if panned past the shore or boundary.
    let inside = false,
      best = Infinity,
      X = 0,
      Z = 0
    const p = data.outline
    for (let n = 1; n < p.length; n++) {
      const [u, v] = p[n - 1],
        [x, z] = p[n],
        dx = x - u,
        dz = z - v
      if (v > goal.z !== z > goal.z && goal.x < (dx * (goal.z - v)) / dz + u) inside = !inside
      const t = clamp(((goal.x - u) * dx + (goal.z - v) * dz) / (dx * dx + dz * dz || 1), 0, 1)
      const a = u + dx * t,
        b = v + dz * t,
        d = (a - goal.x) ** 2 + (b - goal.z) ** 2
      if (d < best) {
        best = d
        X = a
        Z = b
      }
    }
    if (!inside) {
      goal.x = X
      goal.z = Z
    }
  }
  function point(x: number, y: number) {
    ray.setFromCamera(new T.Vector2((x / w) * 2 - 1, 1 - (y / h) * 2), camera)
    return ray.ray.intersectPlane(floor, new T.Vector3())
  }
  function zoom(scale: number, x = (w + left) / 2, y = (h - bottom) / 2 + (w <= 760 ? 24 : 0)) {
    const anchor = goal.elevation ? null : point(x, y),
      prev = goal.zoom
    goal.zoom = clamp(prev * scale, minScale / base, Math.max(6, 145 / base))
    if (goal.zoom * base < 3) viewingMonument = false
    if (goal.zoom * base < 1) goal.elevation = 0
    if (anchor) {
      goal.x += (anchor.x - s.x) * (1 - prev / goal.zoom)
      goal.z += (anchor.z - s.z) * (1 - prev / goal.zoom)
    }
    limit()
  }
  el.ondblclick = (e) => {
    const focus = point(e.offsetX, e.offsetY)
    if (!focus) return
    goal.elevation = 0
    goal.x = focus.x
    goal.z = focus.z
    if (goal.zoom * base < 0.1) {
      goal.zoom = 0.46 / base
      goal.pitch = 0.76
    } else goal.zoom *= 2
    limit()
  }
  const pointers = new Map<number, Point>()
  el.onpointerdown = (e) => {
    pointers.set(e.pointerId, [e.offsetX, e.offsetY])
    el.setPointerCapture(e.pointerId)
  }
  el.onpointerup = el.onpointercancel = (e) => pointers.delete(e.pointerId)
  el.oncontextmenu = (e) => e.preventDefault()
  el.onpointermove = (e) => {
    const p = pointers.get(e.pointerId)
    if (!p) return
    const x = e.offsetX,
      y = e.offsetY
    const other = [...pointers.values()].find((v) => v !== p)
    if (other) {
      const [u, v] = other
      zoom(
        Math.hypot(x - u, y - v) / Math.max(1, Math.hypot(p[0] - u, p[1] - v)),
        (x + u) / 2,
        (y + v) / 2,
      )
      const a = Math.atan2(y - v, x - u) - Math.atan2(p[1] - v, p[0] - u)
      goal.angle -= Math.atan2(Math.sin(a), Math.cos(a))
    } else if (e.buttons === 2 || e.shiftKey) {
      goal.angle -= (x - p[0]) * 0.009
      goal.pitch = clamp(goal.pitch + (y - p[1]) * 0.006, 0.001, 1.21)
    } else {
      const a = point(...p),
        b = point(x, y)
      if (a && b) {
        viewingMonument = false
        goal.elevation = 0
        goal.x += a.x - b.x
        goal.z += a.z - b.z
        limit()
      }
    }
    pointers.set(e.pointerId, [x, y])
  }
  el.onwheel = (e) => {
    e.preventDefault()
    zoom(Math.exp(-clamp(e.deltaY, -150, 150) * (e.ctrlKey ? 0.009 : 0.0029)), e.offsetX, e.offsetY)
  }
  function action(cmd: CameraAction) {
    if (typeof cmd === 'object' || cmd === 'reset' || cmd === 'whole')
      viewingMonument = !!(typeof cmd === 'object' && !Array.isArray(cmd) && cmd.monument)
    if (typeof cmd === 'object' && !Array.isArray(cmd)) {
      const width = w <= 760 ? w - 42 : w - 140
      const view = cmd.monument ? monumentView(cmd, w, h) : null
      const k =
        view?.scale ??
        Math.min(
          9,
          width / cmd.span,
          (h - (w <= 760 ? 168 : 150)) / Math.max(cmd.height * 1.5, cmd.span * 0.6),
        )
      const diff = (view?.angle ?? cmd.angle) - goal.angle
      Object.assign(goal, {
        x: cmd.pos[0],
        z: cmd.pos[1],
        zoom: Math.max(0.4, k) / base,
        pitch:
          view?.pitch ??
          (cmd.kind === 'bridge' ? 1.09 : cmd.kind === 'capital' || cmd.mall ? 1.06 : 1.04),
        elevation: view?.elevation ?? cmd.height * (cmd.mall ? 0.2 : 0.43),
        angle: goal.angle + Math.atan2(Math.sin(diff), Math.cos(diff)),
      })
      houses = true
    } else if (Array.isArray(cmd))
      Object.assign(goal, { elevation: 0, x: cmd[0], z: cmd[1], zoom: 1.75, pitch: 0.92 })
    else if (cmd === 'reset')
      Object.assign(goal, { x: start[0], z: start[1], zoom: 1, angle: 0, pitch: 0.86, elevation: 0 })
    else if (cmd === 'whole') {
      const [a, b, x, y] = data.bounds
      Object.assign(goal, {
        x: (a + x) / 2,
        z: (b + y) / 2 + (w > 760 ? 3350 : 1700),
        elevation: 0,
        zoom: minScale / base,
        angle: 0,
        pitch: 0.55,
      })
    } else if (cmd === 'mode') goal.pitch = goal.pitch > 0.1 ? 0.001 : 0.86
    else if (cmd === 'turn') goal.angle += Math.PI / 4
    else if (cmd === 'north') goal.angle = 0
    else if (cmd === 'trees') trees = !trees
    else if (cmd === 'houses') houses = !houses
    else if (cmd === 'cars') traffic = !traffic
    else if (cmd === 'daylight') goal.night = 1 - goal.night
    else if (cmd === 'statues') statuePins = !statuePins
    else if (cmd === 'captions') names = !names
    else zoom(cmd === 'in' ? 1.5 : 1 / 1.5)
    dirty = true
    limit()
  }
  function project(x: number, y: number, z: number) {
    vector.set(x, y, z).project(camera)
    return [((1 + vector.x) * w) / 2, ((1 - vector.y) * h) / 2, vector.z]
  }
  function markers(k: number, a: number) {
    const taken: number[][] = []
    const close = k > 0.27
    onMove(a, !close, s.pitch < 0.1)
    cursor.style.left = ((s.x / span + 11) / 18) * 100 + '%'
    cursor.style.top = ((s.z / span + 10) / 23) * 100 + '%'
    cursor.style.transform = 'translate(-50%,-50%) rotate(' + a + 'rad)'
    for (const node of parent.querySelectorAll<HTMLElement>('[data-pos]')) {
      const [u, v, level] = node.dataset.pos!.split(',').map(Number)
      const [X, Y, depth] = project(u, houses ? level || 0 : 0, v)
      let hide = depth > 1 || depth < 0 || X < 0 || Y < 0 || X > w || Y > h || node.hidden
      if (node.classList.contains('sculpture-pin'))
        hide ||=
          !statuePins ||
          !houses ||
          k < (node.dataset.major === 'yes' ? 1.16 : 2.5) ||
          parent.classList.contains('tour')
      if (node.classList.contains('far')) hide ||= close
      else hide ||= !close
      if (
        !node.classList.contains('destination') &&
        (node.classList.contains('place') || node.classList.contains('far'))
      ) {
        const remote = node.classList.contains('far')
        hide ||= taken.some(
          ([i, j, width]) =>
            Math.abs(X - i) < (remote ? (width + node.offsetWidth) / 2 + 6 : w <= 760 ? 85 : 133) &&
            Math.abs(Y - j) < (remote ? 38 : 56),
        )
      }
      node.style.visibility = hide ? 'hidden' : 'visible'
      if (!hide) {
        taken.push([X, Y, node.offsetWidth])
        node.style.transform = 'translate3d(' + X + 'px,' + Y + 'px,0) translate(-50%,-100%)'
      }
    }
    let used = 0
    if (names && k > 0.36 && k < 18)
      for (const { label, x, z, a, l } of labels) {
        if (used === streetPool.length) break
        if (l * k < 95 || Math.abs(x - s.x) > (w * 1.55) / k || Math.abs(z - s.z) > (h * 2) / k)
          continue
        const [X, Y, depth] = project(x, 1, z)
        if (depth > 1 || depth < 0 || X < left + 65 || X > w - 136 || Y < 45 || Y > h - bottom - 83)
          continue
        if (taken.some(([i, j]) => Math.abs(X - i) < 145 && Math.abs(Y - j) < 80)) continue
        const [X1, Y1] = project(x + Math.cos(a) * 10, 1, z + Math.sin(a) * 10)
        let angle = Math.atan2(Y1 - Y, X1 - X)
        if (Math.abs(angle) > Math.PI / 2) angle += Math.PI
        const node = streetPool[used++]
        node.style.visibility = 'visible'
        node.textContent = label
          .replace('улица ', 'ул. ')
          .replace(' проспект', ' пр-т')
          .replace('проспект ', 'пр-т ')
          .replace(' улица', ' ул.')
        node.style.transform =
          'translate3d(' + X + 'px,' + Y + 'px,0) translate(-50%,-50%) rotate(' + angle + 'rad)'
        taken.push([X, Y])
      }
    for (; used < streetPool.length; used++) streetPool[used].style.visibility = 'hidden'
  }
  function paint(time: number) {
    frame = requestAnimationFrame(paint)
    let change = false
    for (const key of Object.keys(s) as (keyof typeof s)[]) {
      const d = goal[key] - s[key]
      if (!d) continue
      s[key] += reduced || Math.abs(d) < 0.00001 ? d : d * 0.18
      change = true
    }
    if (!dirty && !change && (!traffic || time - last < 48 || active.size === 0)) return
    const { angle: a, x, z } = s,
      // Lift over intervening blocks while moving between distant close-ups.
      remaining = Math.hypot(goal.x - x, goal.z - z),
      k = viewingMonument
        ? Math.min(s.zoom * base, Math.max(0.7, (h * 1.04) / Math.max(0.001, remaining)))
        : s.zoom * base,
      p = s.pitch
    if (change && Math.abs(goal.zoom - s.zoom) * base > 0.06) lastMove = time
    moving += traffic ? Math.min(time - last, 100) : 0
    last = time
    if (dirty || change) {
      const eye = h / (2 * Math.tan((camera.fov * Math.PI) / 360) * k)
      assets.eye.value = eye
      camera.near =
        viewingMonument && k > 3
          ? eye * 0.46
          : Math.min(eye * 0.14, Math.max(eye * 0.035, eye * 0.46 - 85))
      camera.far = eye * 5 + 5000
      camera.setViewOffset(w, h, -left / 2, bottom / 2 - (w <= 760 ? 24 : 0), w, h)
      camera.position.set(
        x + eye * Math.sin(a) * Math.sin(p),
        eye * Math.cos(p) + s.elevation,
        z + eye * Math.cos(a) * Math.sin(p),
      )
      camera.lookAt(x, s.elevation, z)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      assets.dusk.value = s.night
      edge.visible = k < 0.2
      markers(k, a)
      const refresh = dirty
      dirty = updateTiles(k, time)
      const wet = x > 1800 || z > 2200 || z < -3500
      assets.sun.update(renderer, scene, camera, x, z, eye, s.night, refresh && !change, wet)
    }
    assets.clock.value = moving / 1000
    assets.traffic.tick(moving / 1000)
    for (const t of active)
      if (t.detail) {
        t.detail.lamps.visible = s.night > 0.02
        t.detail.drive()
      }
    ship.group.visible = k > 0.22 && Math.hypot(x - 3019, z - 3811) < 2200
    if (ship.group.visible) ship.update(moving / 1000)
    renderer.render(scene, camera)
  }
  paint(0)
  return {
    action,
    dispose() {
      disposed = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      for (const t of tiles) {
        drop(t)
        t.block?.geometry.dispose()
      }
      lineGeo.dispose()
      edge.material.dispose()
      baseTexture.dispose()
      ground.material.dispose()
      ship.dispose()
      assets.dispose()
      renderer.dispose()
      renderer.domElement.remove()
      for (const node of streetPool) node.remove()
    },
  }
}
