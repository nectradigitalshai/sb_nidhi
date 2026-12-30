import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const SESSION_COOKIE = 'arya_nidhi_session'
const SESSION_TTL_MS = 8 * 60 * 60 * 1000
const DATA_DIR = path.join(process.cwd(), '.local-data')
const STORE_PATH = path.join(DATA_DIR, 'store.json')
const SESSIONS_PATH = path.join(DATA_DIR, 'sessions.json')

const ENTRY_TYPES = new Set(['Member', 'Advisor', 'Policy', 'Renewal', 'Deposit', 'Withdrawal'])
const ACCOUNTANT_TYPES = new Set(['Fund', 'Receipt', 'Payment'])
const ALL_TYPES = new Set([
  'Company', 'Branch', 'Designation', 'Plan', 'Backdate', 'Users', 'Permissions',
  'Fees', 'Group', 'Head', 'Opening', 'Member', 'Advisor', 'Employee',
  'Policy', 'Renewal', 'Deposit', 'Withdrawal', 'Rank', 'Introducer',
  'PolicyAdvisor', 'Transfer', 'Reverse', 'Close', 'Voucher', 'Maturity',
  'MIS', 'Generate', 'Pay', 'Advance', 'Salary', 'Deduction', 'Receipt',
  'Payment', 'Fund',
])
const VALID_CATEGORIES = new Set(['DD', 'RD', 'FD', 'MIS', 'Saving'])
const VALID_ACCESS = new Set(['View', 'Operator', 'Accountant'])

let writeQueue = Promise.resolve()
function withLock(fn) {
  const run = writeQueue.then(fn, fn)
  writeQueue = run.catch(() => {})
  return run
}

function emptyImported() {
  return {
    Summary: [], Company: [], Plans: [], Collections: [], Members: [],
    Advisors: [], Upcoming: [], Cash: [], Daily: [], Savings: [], Due: [],
    SavingLedger: [], Paid: [], Maturity: [], Employee: [], Receipts: [],
    Payments: [], Fund: [], BookPostings: [], Books: [], ChainDetail: [],
    Audit: [], Heads: [], Groups: [], Plan: [], Backdate: [], Fees: [],
    Users: [], Permissions: [], FreshPrint: [], RenewPrint: [], SavingPrint: [],
  }
}

function defaultStore() {
  return { version: 1, nextId: 1, records: [], userHashes: {} }
}

function ensureDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true })
}

function atomicWriteJson(filePath, value) {
  ensureDir()
  const tmp = `${filePath}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8')
  fs.renameSync(tmp, filePath)
}

function readJson(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'))
  } catch (err) {
    if (err && err.code === 'ENOENT') return fallback
    throw err
  }
}

function readStore() {
  const data = readJson(STORE_PATH, null)
  if (!data || !Array.isArray(data.records)) return defaultStore()
  return {
    version: Number.isInteger(data.version) && data.version > 0 ? data.version : 1,
    nextId: Number.isInteger(data.nextId) && data.nextId > 0 ? data.nextId : data.records.length + 1,
    records: data.records,
    userHashes: data.userHashes && typeof data.userHashes === 'object' ? data.userHashes : {},
  }
}

function readSessions() {
  const raw = readJson(SESSIONS_PATH, {})
  const now = Date.now()
  const active = {}
  for (const [k, v] of Object.entries(raw || {})) {
    if (v && typeof v === 'object' && Number(v.expiresAt) > now && v.user && v.token) {
      active[k] = v
    }
  }
  return active
}

function sha256(str) {
  return crypto.createHash('sha256').update(String(str)).digest('hex')
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

function verifyScrypt(password, stored) {
  if (typeof stored !== 'string' || !stored.includes(':')) return false
  const [salt, expectedHex] = stored.split(':')
  if (!salt || !expectedHex) return false
  const actual = crypto.scryptSync(String(password), salt, 64)
  const expected = Buffer.from(expectedHex, 'hex')
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected)
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a), 'utf8')
  const bufB = Buffer.from(String(b), 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function getEnvAdmin() {
  const user = (process.env.PORTAL_ADMIN_USER || 'admin').trim()
  const password = process.env.PORTAL_ADMIN_PASSWORD || ''
  return { user, password }
}

function businessDate() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' })
}

function isValidDate(d) {
  return typeof d === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(d)
    && Number.isFinite(Date.parse(d))
    && new Date(d).toISOString().slice(0, 10) === d
}

function addMonths(dateStr, months) {
  const mCount = Number(months)
  const d = new Date(`${dateStr}T12:00:00Z`)
  const day = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + mCount)
  const maxDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(day, maxDay))
  return d.toISOString().slice(0, 10)
}

function roundMoney(n) {
  return Math.round((Number(n) + 1e-8) * 100) / 100
}

function latestBy(records, type, key = 'Code') {
  const map = new Map()
  for (const r of records) {
    if (r.Type === type && r[key]) map.set(r[key], r)
  }
  return map
}

function getAccountState(records, account) {
  const policy = [...records].reverse().find(r => r.Type === 'Policy' && r.Account === account)
  if (!policy) return null
  const tx = records.filter(r => r.Account === account)
  const reversed = new Set(records.filter(r => r.Type === 'Reverse').map(r => String(r.Receipt)))
  const closed = tx.some(r => r.Type === 'Close' || r.Type === 'Maturity')
  const renewals = tx.filter(r => r.Type === 'Renewal' && !reversed.has(String(r.Id)))
  const paid = Number(policy.PaidBase ?? 1) + renewals.reduce((s, r) => s + Number(r.Count || 0), 0)
  const balance = roundMoney(
    Number(policy.PrincipalBase ?? policy.Amount ?? 0)
      + renewals.reduce((s, r) => s + Number(r.Count || 0) * Number(policy.Amount || 0), 0)
      + tx.filter(r => r.Type === 'Deposit').reduce((s, r) => s + Number(r.Amount || 0), 0)
      - tx.filter(r => r.Type === 'Withdrawal').reduce((s, r) => s + Number(r.Amount || 0), 0)
  )
  const branch = [...tx].reverse().find(r => r.Type === 'Transfer')?.Destination || policy.Branch
  const advisor = [...tx].reverse().find(r => r.Type === 'PolicyAdvisor')?.Advisor || policy.Advisor || ''
  return { policy, closed, paid, balance, branch, advisor, reversed }
}

function getUserRights(store, username) {
  const { user: adminUser } = getEnvAdmin()
  if (username === adminUser) return '*'
  const perm = latestBy(store.records, 'Permissions', 'Username').get(username)
  return perm && VALID_ACCESS.has(perm.Access) ? perm.Access : 'View'
}

function authenticateCredentials(store, username, password) {
  const trimmedUser = String(username || '').trim()
  const rawPw = String(password || '')
  if (!trimmedUser || !rawPw) return null

  const { user: adminUser, password: adminPassword } = getEnvAdmin()
  if (adminPassword && safeEqual(trimmedUser, adminUser) && safeEqual(rawPw, adminPassword)) {
    return { user: adminUser, rights: '*' }
  }

  const userRec = latestBy(store.records, 'Users', 'Username').get(trimmedUser)
  if (!userRec || userRec.Status !== 'Active') return null
  const storedHash = store.userHashes[trimmedUser]
  if (!storedHash || !verifyScrypt(rawPw, storedHash)) return null
  return { user: trimmedUser, rights: getUserRights(store, trimmedUser) }
}

function getSession(request) {
  const rawCookie = request.cookies.get(SESSION_COOKIE)?.value
  if (!rawCookie) return null
  const sessions = readSessions()
  const session = sessions[sha256(rawCookie)]
  if (!session) return null
  return { key: sha256(rawCookie), ...session }
}

function isSecureRequest(request) {
  return request.headers.get('x-forwarded-proto') === 'https'
    || request.url.startsWith('https://')
}

function sanitizeRecords(records) {
  return records.map(r => {
    if (!Object.hasOwn(r, 'Password') && !Object.hasOwn(r, 'PasswordHash')) return r
    const copy = { ...r }
    delete copy.Password
    delete copy.PasswordHash
    return copy
  })
}

function canSave(rights, type) {
  if (rights === '*') return true
  if (rights === 'Operator') return ENTRY_TYPES.has(type)
  if (rights === 'Accountant') return ACCOUNTANT_TYPES.has(type)
  return false
}

function parsePositive(value, label) {
  const n = Number(value)
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${label} must be greater than zero.`)
  return roundMoney(n)
}

function parseNonNegative(value, label) {
  const n = Number(value === '' || value == null ? 0 : value)
  if (!Number.isFinite(n) || n < 0) throw new Error(`${label} must be zero or greater.`)
  return roundMoney(n)
}

function prepareRecord(store, raw, actor) {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid entry payload.')
  const type = String(raw.Type || '').trim()
  if (!ALL_TYPES.has(type)) throw new Error('Unsupported entry type.')

  const today = businessDate()
  const date = raw.Date ? String(raw.Date).trim() : today
  if (!isValidDate(date)) throw new Error('Enter a valid date (YYYY-MM-DD).')
  if (date > today) throw new Error('Future posting dates are not allowed.')

  const clean = {}
  for (const [k, v] of Object.entries(raw)) {
    if (['Password', 'PasswordHash', 'Id', 'At', 'By', 'Origin'].includes(k)) continue
    if (typeof v === 'string') clean[k] = v.trim()
    else if (typeof v === 'number' || typeof v === 'boolean') clean[k] = String(v)
    else clean[k] = ''
  }

  clean.Type = type
  clean.Date = date
  clean.Revision = String(raw.Revision || '')

  const { user: adminUser } = getEnvAdmin()

  if (type === 'Users') {
    if (!clean.Username) throw new Error('Username is required.')
    if (!clean.Name) throw new Error('Name is required.')
    if (clean.Username === adminUser) throw new Error('The primary administrator account is managed via .env.local.')
    clean.Status = clean.Status === 'Disabled' ? 'Disabled' : 'Active'
    const pw = typeof raw.Password === 'string' ? raw.Password : ''
    if (!clean.Revision && pw.length < 12) throw new Error('Password must be at least 12 characters.')
    if (pw) {
      if (pw.length < 12) throw new Error('Password must be at least 12 characters.')
      store.userHashes[clean.Username] = hashPassword(pw)
    } else if (!store.userHashes[clean.Username]) {
      throw new Error('Password is required for a new user.')
    }
  } else if (type === 'Permissions') {
    if (!clean.Username) throw new Error('Username is required.')
    if (clean.Username === adminUser) throw new Error('Primary administrator always has full access.')
    if (!VALID_ACCESS.has(clean.Access)) throw new Error('Choose a valid access level.')
  } else if (type === 'Plan') {
    if (!VALID_CATEGORIES.has(clean.Category)) throw new Error('Choose a valid plan category.')
    if (!clean.Code || !clean.Name) throw new Error('Plan code and name are required.')
    const months = Number(clean.Months || 0)
    if (!Number.isInteger(months) || months < 0 || (clean.Category !== 'Saving' && months < 1)) {
      throw new Error('Duration (months) must be a positive whole number.')
    }
    clean.Months = String(months)
    clean.Rate = String(parseNonNegative(clean.Rate, 'Interest %'))
    clean.Late = String(parseNonNegative(clean.Late, 'Late fee'))
    clean.Commission = String(parseNonNegative(clean.Commission, 'Commission %'))
  } else if (type === 'Member') {
    if (!clean.Code || !clean.Branch || !clean.Name) throw new Error('Code, branch and name are required.')
    if (!clean.Revision && latestBy(store.records, 'Member', 'Code').has(clean.Code)) {
      throw new Error('A member with this code already exists.')
    }
  } else if (type === 'Advisor' || type === 'Employee') {
    if (!clean.Code || !clean.Branch || !clean.Name || !clean.Designation) {
      throw new Error('Code, branch, name and designation are required.')
    }
    if (type === 'Employee') clean.Salary = String(parseNonNegative(clean.Salary, 'Salary'))
  } else if (type === 'Policy') {
    if (!clean.Account || !clean.Member || !clean.Branch || !clean.Plan) {
      throw new Error('Account, member, branch and plan are required.')
    }
    if (store.records.some(r => r.Type === 'Policy' && r.Account === clean.Account)) {
      throw new Error('An account with this number already exists.')
    }
    const plan = latestBy(store.records, 'Plan', 'Code').get(clean.Plan)
    if (!plan) throw new Error('Selected plan was not found.')
    const member = latestBy(store.records, 'Member', 'Code').get(clean.Member)
    if (!member) throw new Error('Selected member was not found.')
    const amount = parsePositive(clean.Amount, 'Amount')
    clean.Amount = amount.toFixed(2)
    clean.Category = plan.Category
    clean.PlanName = plan.Name
    clean.Commission = String(Number(plan.Commission || 0))
    clean.Late = String(Number(plan.Late || 0))
    if (plan.Category === 'Saving') {
      clean.Due = ''
      clean.Count = '0'
      clean.PaidBase = '0'
      clean.PrincipalBase = amount.toFixed(2)
      clean.MaturityValue = ''
      clean.MISAmount = ''
    } else {
      const due = addMonths(date, plan.Months)
      clean.Due = due
      clean.PaidBase = '1'
      clean.PrincipalBase = amount.toFixed(2)
      clean.MaturityValue = parsePositive(clean.MaturityValue, 'Maturity amount').toFixed(2)
      if (plan.Category === 'DD') {
        clean.Count = String(Math.max(1, Math.round((Date.parse(due) - Date.parse(date)) / 86400000)))
      } else if (plan.Category === 'RD') {
        clean.Count = String(Math.max(1, Number(plan.Months)))
      } else {
        clean.Count = '1'
      }
      if (plan.Category === 'MIS') {
        clean.MISAmount = parsePositive(clean.MISAmount, 'Monthly MIS').toFixed(2)
      } else {
        clean.MISAmount = ''
      }
    }
  } else if (type === 'Renewal') {
    const state = getAccountState(store.records, clean.Account)
    if (!state || state.closed) throw new Error('Active DD/RD account not found.')
    if (!['DD', 'RD'].includes(state.policy.Category)) throw new Error('Renewals apply to DD/RD accounts only.')
    const count = Number(clean.Count)
    const remaining = Math.max(0, Number(state.policy.Count) - state.paid)
    if (!Number.isInteger(count) || count < 1 || count > remaining) {
      throw new Error(`Enter whole instalments between 1 and ${remaining}.`)
    }
    clean.Count = String(count)
    clean.Amount = parsePositive(clean.Amount, 'Amount').toFixed(2)
    clean.Late = String(parseNonNegative(clean.Late, 'Late fee'))
    clean.Discount = String(parseNonNegative(clean.Discount, 'Discount'))
    clean.Category = state.policy.Category
    clean.Member = state.policy.Member
    clean.Branch = state.branch
    clean.Advisor = state.advisor
    clean.Commission = String(Number(state.policy.Commission || 0))
  } else if (type === 'Deposit' || type === 'Withdrawal') {
    const state = getAccountState(store.records, clean.Account)
    if (!state || state.closed) throw new Error('Active saving account not found.')
    if (state.policy.Category !== 'Saving') throw new Error('Selected account is not a saving account.')
    const amount = parsePositive(clean.Amount, 'Amount')
    if (type === 'Withdrawal' && amount > state.balance) {
      throw new Error(`Insufficient funds. Available balance is ₹${state.balance.toFixed(2)}.`)
    }
    clean.Amount = amount.toFixed(2)
    clean.Category = 'Saving'
    clean.Member = state.policy.Member
    clean.Branch = state.branch
  } else if (type === 'Close') {
    const state = getAccountState(store.records, clean.Account)
    if (!state || state.closed) throw new Error('Active saving account not found.')
    if (state.policy.Category !== 'Saving') throw new Error('Only saving accounts can be archived here.')
    if (state.balance !== 0) throw new Error('Account balance must be zero before archiving.')
    clean.Category = 'Saving'
    clean.Member = state.policy.Member
    clean.Branch = state.branch
  } else if (type === 'Maturity' || type === 'MIS') {
    const state = getAccountState(store.records, clean.Account)
    if (!state || state.closed) throw new Error('Active policy account not found.')
    if (type === 'MIS' && state.policy.Category !== 'MIS') throw new Error('Selected account is not an MIS plan.')
    clean.Amount = parsePositive(clean.Amount, 'Amount').toFixed(2)
    clean.Category = state.policy.Category
    clean.Member = state.policy.Member
    clean.Branch = state.branch
  } else if (type === 'Reverse') {
    const target = store.records.find(r => r.Type === 'Renewal' && String(r.Id) === String(clean.Receipt))
    if (!target) throw new Error('Renewal receipt not found.')
    if (store.records.some(r => r.Type === 'Reverse' && String(r.Receipt) === String(clean.Receipt))) {
      throw new Error('This receipt has already been reversed.')
    }
    clean.Account = target.Account
    clean.Branch = target.Branch
    clean.Member = target.Member
    clean.Category = target.Category
    clean.Amount = target.Amount
  } else if (type === 'PolicyAdvisor') {
    const state = getAccountState(store.records, clean.Account)
    if (!state) throw new Error('Account not found.')
    if (!clean.NewAdvisor) throw new Error('Choose the new advisor.')
    clean.Advisor = clean.NewAdvisor
    clean.Member = state.policy.Member
    clean.Branch = state.branch
  } else if (type === 'Transfer') {
    const state = getAccountState(store.records, clean.Account)
    if (!state) throw new Error('Account not found.')
    if (!clean.Destination) throw new Error('Choose the destination branch.')
    clean.Member = state.policy.Member
    clean.Branch = clean.Destination
  } else if (type === 'Generate') {
    if (!VALID_CATEGORIES.has(clean.Category) || clean.Category === 'Saving') {
      throw new Error('Choose DD, RD, FD or MIS.')
    }
    if (!isValidDate(clean.From) || !isValidDate(clean.To) || clean.From > clean.To) {
      throw new Error('Provide a valid date range.')
    }
  } else if (['Voucher', 'Pay', 'Advance', 'Salary', 'Deduction', 'Receipt', 'Payment', 'Fund', 'Opening'].includes(type)) {
    clean.Amount = parsePositive(clean.Amount, 'Amount').toFixed(2)
  }

  const id = String(store.nextId++)
  return {
    ...clean,
    Id: id,
    At: new Date().toISOString(),
    By: actor,
    Origin: 'Local',
  }
}

export async function GET(request) {
  const session = getSession(request)
  if (!session) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }
  const store = readStore()
  const rights = getUserRights(store, session.user)
  return NextResponse.json({
    imported: emptyImported(),
    records: sanitizeRecords(store.records),
    version: store.version,
    token: session.token,
    rights,
    operator: session.user,
    members: [],
    register: [],
    loans: [],
    reference: null,
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request) {
  const rawBody = await request.text()
  const params = new URLSearchParams(rawBody)

  if (params.get('exit') === '1') {
    const session = getSession(request)
    if (session) {
      await withLock(() => {
        const sessions = readSessions()
        delete sessions[session.key]
        atomicWriteJson(SESSIONS_PATH, sessions)
      })
    }
    const res = NextResponse.json({ ok: true })
    res.cookies.set(SESSION_COOKIE, '', {
      httpOnly: true,
      sameSite: 'strict',
      secure: isSecureRequest(request),
      path: '/',
      maxAge: 0,
    })
    return res
  }

  if (params.has('save')) {
    const session = getSession(request)
    if (!session) {
      return NextResponse.json({ ok: false, error: 'Session expired. Please sign in again.' }, { status: 401 })
    }
    if (!safeEqual(params.get('token') || '', session.token)) {
      return NextResponse.json({ ok: false, error: 'Invalid session token. Reload and retry.' }, { status: 403 })
    }

    return withLock(() => {
      const store = readStore()
      if (String(params.get('version') ?? '') !== String(store.version)) {
        return NextResponse.json({ ok: false, error: 'Register changed in another window. Reload and retry.' }, { status: 409 })
      }
      const rights = getUserRights(store, session.user)
      let payload
      try {
        payload = JSON.parse(params.get('save') || '{}')
      } catch {
        return NextResponse.json({ ok: false, error: 'Malformed JSON payload.' }, { status: 400 })
      }
      if (!canSave(rights, payload?.Type)) {
        return NextResponse.json({ ok: false, error: 'Your account does not have permission for this action.' }, { status: 403 })
      }
      try {
        const record = prepareRecord(store, payload, session.user)
        store.records.push(record)
        store.version += 1
        atomicWriteJson(STORE_PATH, store)
        return NextResponse.json({ ok: true, id: record.Id, version: store.version })
      } catch (err) {
        return NextResponse.json({ ok: false, error: err?.message || 'Could not save entry.' }, { status: 400 })
      }
    })
  }

  const user = params.get('user') || ''
  const pw = params.get('pw') || ''
  const store = readStore()
  const auth = authenticateCredentials(store, user, pw)
  if (!auth) {
    return NextResponse.json({ ok: false, error: 'Invalid administrator credentials.' }, { status: 401 })
  }

  const rawSessionId = crypto.randomBytes(32).toString('hex')
  const csrfToken = crypto.randomBytes(24).toString('hex')
  await withLock(() => {
    const sessions = readSessions()
    sessions[sha256(rawSessionId)] = {
      user: auth.user,
      token: csrfToken,
      expiresAt: Date.now() + SESSION_TTL_MS,
    }
    atomicWriteJson(SESSIONS_PATH, sessions)
  })

  const res = NextResponse.json({ ok: true })
  res.cookies.set(SESSION_COOKIE, rawSessionId, {
    httpOnly: true,
    sameSite: 'strict',
    secure: isSecureRequest(request),
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  })
  return res
}
