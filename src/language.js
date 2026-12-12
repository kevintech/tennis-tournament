import dashboard from './dashboard-es.js'
import forms from './forms-es.js'

const storageKey = 'courtline.language'
const listeners = new Set()
const supported = ['es', 'en']

function readPreference() {
  try {
    const stored = globalThis.localStorage?.getItem(storageKey)
    return supported.includes(stored) ? stored : 'auto'
  } catch {
    return 'auto'
  }
}

let selected = readPreference()
export const preference = () => selected

export function resolveLanguage(choice, languages = []) {
  if (supported.includes(choice)) return choice
  for (const tag of languages) {
    const base = tag.toLowerCase().split('-')[0]
    if (supported.includes(base)) return base
  }
  return 'es'
}

export function language() {
  const browser = globalThis.navigator
  return resolveLanguage(selected, browser?.languages?.length ? browser.languages : [browser?.language || 'es'])
}

function notify() {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = language()
    document.title = language() === 'es' ? 'Courtline · Panel de torneos' : 'Courtline · Tournament desk'
  }
  for (const listener of listeners) listener()
}

export function setPreference(value) {
  if (value !== 'auto' && !supported.includes(value)) return
  selected = value
  try {
    if (value === 'auto') globalThis.localStorage?.removeItem(storageKey)
    else globalThis.localStorage?.setItem(storageKey, value)
  } catch { /* The current tab can still use the selected language. */ }
  notify()
}

export function subscribeLanguage(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

if (typeof window !== 'undefined') {
  window.addEventListener('languagechange', notify)
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) {
      selected = readPreference()
      notify()
    }
  })
  notify()
}

const es = {
  ...dashboard,
  ...forms,
  'Language': 'Idioma',
  'Device language': 'Idioma del dispositivo',
  'Final': 'Final',
  'Semifinals': 'Semifinales',
  'Quarterfinals': 'Cuartos de final',
  'Round of {count}': 'Ronda de {count}',
  'Enter a tournament name.': 'Escribe el nombre del torneo.',
  'Choose one set or best of three sets.': 'Elige un set o al mejor de tres sets.',
  'Add at least one group.': 'Añade al menos un grupo.',
  'Choose a whole number of qualifiers per group.': 'Indica un número entero de clasificados por grupo.',
  '{group} needs at least two players.': '{group} necesita al menos dos jugadores.',
  '{group} has fewer players than qualifying places.': '{group} tiene menos jugadores que plazas de clasificación.',
  'Enter a name for every player in {group}.': 'Escribe el nombre de cada jugador de {group}.',
  'Each player needs a unique name. Check “{player}”.': 'Cada jugador necesita un nombre distinto. Revisa «{player}».',
  'At least two players must qualify.': 'Deben clasificarse al menos dos jugadores.',
  'Enter the completed set scores.': 'Introduce el resultado de los sets terminados.',
  'Remove any sets entered after the match was won.': 'Quita los sets posteriores al que decidió el partido.',
  'Enter two whole game scores for each set.': 'Introduce dos números enteros de juegos por set.',
  'A set must end 6–0 through 6–4, 7–5 or 7–6.': 'El resultado de un set debe ser de 6–0 a 6–4, 7–5 o 7–6.',
  'One player must win one set.': 'Un jugador debe ganar un set.',
  'One player must win two sets.': 'Un jugador debe ganar dos sets.',
  'Start the tournament before recording a score.': 'Inicia el torneo antes de registrar un resultado.',
  'This match needs two confirmed players.': 'Este partido necesita dos jugadores confirmados.',
  'Invalid tournament details.': 'Los datos del torneo no son válidos.',
  'Each group needs a name and a list of player names.': 'Cada grupo necesita un nombre y una lista de jugadores.',
  'A tournament supports up to 128 players.': 'Un torneo admite hasta 128 jugadores.',
  'Start play before recording results.': 'Inicia el torneo antes de registrar resultados.',
  'Invalid match result.': 'El resultado del partido no es válido.',
  'A saved result must match the players in the draw.': 'El resultado debe corresponder a los jugadores del cuadro.',
  'Unable to complete the account sign-in challenge.': 'No se pudo completar la verificación de la cuenta.',
  'This account does not have organizer access.': 'Esta cuenta no tiene permisos de organización.',
  'Enter the demo organizer session.': 'Inicia la sesión de demostración.',
  'Sign in to manage tournaments.': 'Inicia sesión para administrar los torneos.',
  'Unable to access the tournament. Try again.': 'No se pudo acceder al torneo. Vuelve a intentarlo.',
  'This tournament changed in another tab. Refresh before saving again.': 'El torneo cambió en otra pestaña. Actualiza la página antes de volver a guardar.',
  'Organizer access required.': 'Se necesitan permisos de organización.',
  'Tournament unavailable.': 'El torneo no está disponible.',
  'This tournament exceeds the storage limit.': 'El torneo supera el límite de almacenamiento.',
  'Invalid tournament data.': 'Los datos del torneo no son válidos.',
  'Tournament ID mismatch.': 'El identificador del torneo no coincide.',
  'Incorrect username or password.': 'El correo electrónico o la contraseña son incorrectos.',
  'User does not exist.': 'No se encontró la cuenta.',
  'User is not confirmed.': 'La cuenta está pendiente de confirmación.',
  'Temporary password has expired and must be reset by an administrator.': 'La contraseña temporal venció. Pide una nueva al administrador.',
  'Network error': 'Error de conexión. Comprueba tu conexión y vuelve a intentarlo.',
  'Too many attempts': 'Demasiados intentos. Espera un momento antes de volver a intentarlo.',
  'Password requirements': 'Revisa la contraseña. Usa al menos ocho caracteres e incluye mayúsculas, minúsculas, números y símbolos.',
  'Unknown error': 'No se pudo completar la operación. Vuelve a intentarlo.',
}

export function t(key, params = {}) {
  const template = language() === 'es' && Object.hasOwn(es, key) ? es[key] : key
  return template.replace(/\{(\w+)\}/g, (token, name) => Object.hasOwn(params, name) ? String(params[name]) : token)
}

export function roundLabel(round) {
  const match = /^Round of (\d+)$/.exec(round)
  return match ? t('Round of {count}', { count: match[1] }) : t(round)
}

const dynamicErrors = [
  [/^(.+) needs at least two players\.$/, '{group} needs at least two players.', 'group'],
  [/^(.+) has fewer players than qualifying places\.$/, '{group} has fewer players than qualifying places.', 'group'],
  [/^Enter a name for every player in (.+)\.$/, 'Enter a name for every player in {group}.', 'group'],
  [/^Each player needs a unique name\. Check “(.+)”\.$/, 'Each player needs a unique name. Check “{player}”.', 'player'],
]

export function translateError(message) {
  if (!message || language() === 'en') return message
  if (Object.hasOwn(es, message)) return t(message)
  for (const [pattern, template, field] of dynamicErrors) {
    const match = pattern.exec(message)
    if (match) return t(template, { [field]: match[1] })
  }
  if (/fetch|network|load failed/i.test(message)) return t('Network error')
  if (/password.*(?:policy|must|short|length)/i.test(message)) return t('Password requirements')
  if (/too many|attempt limit/i.test(message)) return t('Too many attempts')
  return t('Unknown error')
}
