import http from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import { readFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
const dev = process.argv.includes('--dev')
const vite = dev
  ? await (
      await import('vite')
    ).createServer({
      server: {
        hmr: false,
        middlewareMode: true,
        fs: { deny: ['**/.data/**', '**/.env*', '**/.git/**', '**/*.sqlite*', '**/*.pem'] },
      },
      appType: 'spa',
    })
  : null
const folder = process.env.DATA_DIR || '.data'
await mkdir(folder, { recursive: true, mode: 0o700 })
const db = new DatabaseSync(path.join(folder, 'city.sqlite'))
db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT,email TEXT UNIQUE,salt TEXT,pwd TEXT,state TEXT,rev INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER,expires INTEGER);`)
const sql = (q) => db.prepare(q)
const digest = (t) => createHash('sha256').update(t).digest('hex')
const random = () => randomBytes(32).toString('hex')
const ai = Boolean(process.env.MODEL_URL && process.env.MODEL_NAME)
const attempts = new Map()
async function api(req, res, url) {
  const reply = (status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(data))
  }
  const fail = (msg, code = 400) => reply(code, { error: msg })
  const token = digest(req.headers.cookie?.match(/(?:^|; )city=([a-f0-9]+)/)?.[1] || '')
  const user = sql(
    'SELECT id,name,state,rev FROM users JOIN sessions ON uid=id WHERE token=? AND expires>?',
  ).get(token, Date.now())
  const profile = (u) => ({ name: u.name, state: JSON.parse(u.state), rev: u.rev, ai })
  if (url === '/api/me' && req.method === 'GET') return reply(200, user ? profile(user) : {})
  if (
    req.method !== 'POST' ||
    !req.headers['content-type']?.startsWith('application/json') ||
    (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)
  )
    return fail('Запрос отклонён', 403)
  let raw = '',
    data
  req.setEncoding('utf8')
  for await (const part of req) {
    raw += part
    if (raw.length > 500000) return fail('Слишком много данных', 413)
  }
  try {
    data = JSON.parse(raw)
  } catch {
    return fail('Неверный формат')
  }
  if (!data || typeof data !== 'object') return fail('Нет данных')
  const cookie = (t, age) =>
    res.setHeader(
      'Set-Cookie',
      'city=' +
        t +
        '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' +
        age +
        (process.env.SECURE_COOKIE === '1' ? '; Secure' : ''),
    )
  if (url === '/api/logout') {
    sql('DELETE FROM sessions WHERE token=?').run(token)
    cookie('', 0)
    return reply(200, {})
  }
  if (['/api/login', '/api/signup', '/api/chat'].includes(url)) {
    const key = req.socket.remoteAddress,
      now = Date.now(),
      times = (attempts.get(key) || []).filter((t) => t > now - 60000)
    if (times.length >= 25) return fail('Попробуйте через минуту', 429)
    attempts.set(key, [...times, now])
  }
  if (url === '/api/login' || url === '/api/signup') {
    const email = String(data.email || '')
        .trim()
        .toLowerCase(),
      name = String(data.name || '').trim(),
      password = data.password
    if (
      email.length > 180 ||
      !/^\S+@\S+\.\S+$/.test(email) ||
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > 128
    )
      return fail('Проверьте почту и пароль (8–128 символов)')
    let row = sql('SELECT * FROM users WHERE email=?').get(email)
    const salt = row?.salt || random(),
      key = await promisify(scrypt)(password, salt, 64)
    if (url === '/api/signup') {
      if (!name || name.length > 60) return fail('Укажите имя до 60 символов')
      if (
        !sql('INSERT OR IGNORE INTO users (name,email,salt,pwd,state) VALUES(?,?,?,?,?)').run(
          name,
          email,
          salt,
          key.toString('hex'),
          JSON.stringify(data.state || null),
        ).changes
      )
        return fail('Эта почта уже зарегистрирована', 409)
      row = sql('SELECT * FROM users WHERE email=?').get(email)
    } else if (!row || !timingSafeEqual(Buffer.from(row.pwd, 'hex'), key))
      return fail('Почта или пароль не подошли', 401)
    const t = random()
    sql('DELETE FROM sessions WHERE expires<? OR token=?').run(Date.now(), token)
    sql('INSERT INTO sessions VALUES (?,?,?)').run(digest(t), row.id, Date.now() + 604800000)
    cookie(t, 604800)
    return reply(200, profile(row))
  }
  if (!user) return fail('Войдите снова', 401)
  if (url === '/api/save') {
    if (!data.state || typeof data.state !== 'object') return fail('Некорректное сохранение')
    if (
      !sql('UPDATE users SET state=?,rev=rev+1 WHERE id=? AND rev=?').run(
        JSON.stringify(data.state),
        user.id,
        data.rev,
      ).changes
    )
      return fail('На другом устройстве есть изменения. Скачайте свою копию и обновите страницу.', 409)
    return reply(200, { rev: user.rev + 1 })
  }
  if (url === '/api/chat' && ai) {
    try {
      const response = await fetch(process.env.MODEL_URL, {
        method: 'POST',
        signal: AbortSignal.timeout(18000),
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.MODEL_KEY ? { Authorization: 'Bearer ' + process.env.MODEL_KEY } : {}),
        },
        body: JSON.stringify({
          model: process.env.MODEL_NAME,
          max_tokens: 300,
          messages: [
            {
              role: 'system',
              content:
                'Учебный тренажёр муниципального управления. Ответь по-русски кратко в указанной роли, опирайся только на факты ситуации, не давай юридических консультаций. Никаких внешних действий.',
            },
            { role: 'user', content: String(data.prompt).slice(0, 3200) },
          ],
        }),
      })
      const message = (await response.json()).choices[0].message.content
      if (typeof message !== 'string') throw Error()
      return reply(200, { message: message.slice(0, 1200) })
    } catch {
      return fail('Модель недоступна', 503)
    }
  }
  return fail('Не найдено', 404)
}
const mime = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript',
  css: 'text/css',
  json: 'application/json',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  woff2: 'font/woff2',
}
http
  .createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost').pathname
      if (url.startsWith('/api/')) return await api(req, res, url)
      if (vite) return vite.middlewares(req, res)
      const file = url === '/' ? 'index.html' : url.slice(1)
      if (!/^[a-zA-Z0-9_.\/-]+$/.test(file) || file.includes('..')) throw Error()
      const body = await readFile(path.join('dist', file))
      res.writeHead(200, { 'Content-Type': mime[file.split('.').pop()] || 'application/octet-stream' })
      res.end(body)
    } catch {
      res.writeHead(404)
      res.end('Not found')
    }
  })
  .listen(Number(process.env.PORT || 5173), process.env.HOST || '127.0.0.1', () =>
    console.log('Городская практика запущена на порту', process.env.PORT || 5173),
  )
