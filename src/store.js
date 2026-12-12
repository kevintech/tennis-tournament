import { validateEvent } from './event-validation.js'

// Vite reads the generated deployment outputs during the build.
const outputs = __AMPLIFY_OUTPUTS__
export const isDemo = outputs === null

const eventPrefix = 'courtline.demo.event.'
const adminKey = 'courtline.demo.organizer'
let authModule
function cloudAuth() {
  authModule ??= Promise.all([import('aws-amplify'), import('aws-amplify/auth')]).then(([{ Amplify }, auth]) => {
    Amplify.configure(outputs)
    return auth
  })
  return authModule
}

let initialized
async function initDemo() {
  initialized ??= import('./sample.js').then(({ sampleEvent }) => {
    const events = [sampleEvent]
    if (__LOCAL_DRAFT__) events.push({ ...__LOCAL_DRAFT__, version: 1 })
    for (const event of events) {
      const key = eventPrefix + event.id
      if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(event))
    }
  })
  await initialized
}

export async function getAdmin() {
  if (isDemo) return sessionStorage.getItem(adminKey) !== 'off'
  const auth = await cloudAuth()
  const { tokens } = await auth.fetchAuthSession()
  return tokens?.accessToken.payload['cognito:groups']?.includes('Organizers') ?? false
}

async function completeLogin(result) {
  if (result.nextStep.signInStep === 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED') return 'NEW_PASSWORD_REQUIRED'
  if (!result.isSignedIn) throw new Error('Unable to complete the account sign-in challenge.')
  if (!(await getAdmin())) {
    await logout()
    throw new Error('This account does not have organizer access.')
  }
  return true
}

export async function login(email, password) {
  if (isDemo) {
    if (!email || !password) throw new Error('Enter the demo organizer session.')
    sessionStorage.setItem(adminKey, 'on')
    return true
  }
  const auth = await cloudAuth()
  return completeLogin(await auth.signIn({ username: email.trim(), password }))
}

export async function changePassword(password) {
  const auth = await cloudAuth()
  return completeLogin(await auth.confirmSignIn({ challengeResponse: password }))
}

export async function logout() {
  if (isDemo) sessionStorage.setItem(adminKey, 'off')
  else await (await cloudAuth()).signOut()
}

async function request(path, { publicRead = false, event } = {}) {
  const headers = {}
  if (!publicRead) {
    const { tokens } = await (await cloudAuth()).fetchAuthSession()
    if (!tokens) throw new Error('Sign in to manage tournaments.')
    headers.authorization = 'Bearer ' + tokens.accessToken.toString()
  }
  if (event) headers['content-type'] = 'application/json'
  const response = await fetch(outputs.custom.events_url + path, {
    method: event ? 'PUT' : 'GET', headers, cache: 'no-store',
    body: event ? JSON.stringify(event) : undefined
  })
  if (response.status === 404) return null
  const result = await response.json()
  if (!response.ok) throw new Error(result.message || 'Unable to access the tournament. Try again.')
  return result
}

export async function listEvents() {
  if (isDemo) {
    if (!(await getAdmin())) throw new Error('Sign in to manage tournaments.')
    await initDemo()
    return Object.keys(localStorage).filter(key => key.startsWith(eventPrefix)).map(key => JSON.parse(localStorage.getItem(key)))
  }
  const events = []
  let after
  do {
    const page = await request('/events' + (after ? '?after=' + encodeURIComponent(after) : ''))
    events.push(...page.events)
    after = page.after
  } while (after)
  return events
}

export async function loadEvent(id, { publicOnly = false } = {}) {
  const publicRead = publicOnly || !(await getAdmin())
  if (isDemo) {
    await initDemo()
    const event = JSON.parse(localStorage.getItem(eventPrefix + id))
    return publicRead && !event?.started ? null : event
  }
  return request((publicRead ? '/scoreboards/' : '/events/') + encodeURIComponent(id), { publicRead })
}

export async function saveEvent(event) {
  validateEvent(event)
  const version = event.version ?? 0
  if (!isDemo) return request('/events/' + encodeURIComponent(event.id), { event: { ...event, version } })
  if (!(await getAdmin())) throw new Error('Sign in to manage tournaments.')
  await initDemo()
  const key = eventPrefix + event.id
  function save() {
    const existing = JSON.parse(localStorage.getItem(key))
    if ((existing?.version ?? 0) !== version) {
      throw new Error('This tournament changed in another tab. Refresh before saving again.')
    }
    const saved = { ...event, version: version + 1 }
    localStorage.setItem(key, JSON.stringify(saved))
    return saved
  }
  return navigator.locks ? navigator.locks.request(key, save) : save()
}
