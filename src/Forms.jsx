import React, { useEffect, useId, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Check,
  ClipboardList,
  KeyRound,
  MapPin,
  Plus,
  Save,
  Trophy,
  X,
} from 'lucide-react'
import { formatOf, pointTargets, sports } from './sports.js'
import { matches, updateScore, validateSetup } from './engine.js'
import { changePassword, isDemo, login } from './store.js'
import { roundLabel, t, translateError } from './language.js'
import { LanguageSelect } from './LanguageSelect.jsx'
import './forms.css'

function localizeFieldError({ target }) {
  const { validity } = target
  let message
  if (validity.badInput) message = t(target.type === 'date' ? 'Enter a valid date.' : 'Enter a number.')
  else if (validity.valueMissing) message = t('Complete this field.')
  else if (validity.typeMismatch) message = t('Enter a valid email address.')
  else if (validity.rangeUnderflow) message = t('Enter a value of {min} or more.', { min: target.min })
  else if (validity.rangeOverflow) message = t('Enter a value of {max} or less.', { max: target.max })
  else if (validity.stepMismatch) message = t('Enter a whole number.')
  target.setCustomValidity(message || '')
}

function Dialog({ title, icon: Icon, onClose, busy, wide = false, children }) {
  const ref = useRef(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    const previousFocus = document.activeElement
    const previousOverflow = document.body.style.overflow
    dialog.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      document.body.style.overflow = previousOverflow
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [])

  return (
    <dialog
      className={`court-dialog${wide ? ' court-dialog-wide' : ''}`}
      ref={ref}
      aria-labelledby={titleId}
      onInvalid={localizeFieldError}
      onInput={(e) => e.target.setCustomValidity('')}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onClose()
      }}
    >
      <div className="court-dialog-header">
        <span className="court-dialog-icon">
          <Icon size={22} aria-hidden="true" />
        </span>
        <h2 id={titleId}>{title}</h2>
        <button
          type="button"
          className="court-icon-button"
          onClick={onClose}
          disabled={busy}
          aria-label={t('Close dialog')}
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

function FormError({ error }) {
  return error ? (
    <div className="court-error" role="alert">
      <AlertCircle size={18} aria-hidden="true" />
      {translateError(error)}
    </div>
  ) : null
}

function defaultDate() {
  const now = new Date()
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
}

function groupName(index) {
  return t('Group {label}', { label: index < 26 ? String.fromCharCode(65 + index) : index + 1 })
}

function groupMatchLabel(count) {
  return t(count === 1 ? '{count} group match' : '{count} group matches', { count })
}

function randomId() {
  if (crypto.randomUUID) return crypto.randomUUID()
  // Local network previews can use getRandomValues even over HTTP.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function editableGroup(group) {
  return { key: randomId(), name: group.name, roster: group.players.join('\n') }
}

export function Setup({ event, onSave, onClose }) {
  const [original] = useState(
    () =>
      event || {
        id: randomId(),
        name: '',
        venue: '',
        date: defaultDate(),
        started: false,
        bestOf: 1,
        advance: 1,
        groups: [0, 1].map((i) => ({ name: groupName(i), players: [] })),
        results: {},
        version: 0,
      },
  )
  const [details, setDetails] = useState(() => ({
    name: original.name,
    venue: original.venue || '',
    date: original.date || '',
    sport: original.sport ?? 'tennis',
    discipline: original.discipline ?? 'singles',
    pointsToWin: original.pointsToWin ?? 11,
    bestOf: original.bestOf,
    advance: original.advance,
  }))
  const [groups, setGroups] = useState(() => original.groups.map(editableGroup))
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const locked = original.started
  const doubles = details.discipline === 'doubles'
  const pickleball = details.sport === 'pickleball'
  const disciplines = sports[details.sport].disciplines

  function changeSport(sport) {
    setDetails((prev) => ({
      ...prev, sport, discipline: sports[sport].disciplines[0],
      bestOf: sport === 'padel' ? 3 : 1,
    }))
    setError('')
  }

  const rosters = groups.map((group, i) => ({
    name: group.name.trim() || groupName(i),
    players: group.roster
      .split('\n')
      .map((name) => name.trim())
      .filter(Boolean),
  }))
  const matchesPerGroup = rosters.map(({ players }) => players.length * (players.length - 1) / 2)
  const groupMatches = matchesPerGroup.reduce((total, count) => total + count, 0)
  const qualifyingPlaces = groups.length * Number(details.advance || 0)

  function editDetail(field, value) {
    setDetails((prev) => ({ ...prev, [field]: value }))
    setError('')
  }

  function editGroup(key, field, value) {
    setGroups((prev) => prev.map((group) => (group.key === key ? { ...group, [field]: value } : group)))
    setError('')
  }

  function addGroup() {
    setGroups((prev) => {
      const used = new Set(prev.map((group) => group.name.trim().toLowerCase()))
      let next = 0
      while (used.has(groupName(next).toLowerCase())) next++
      return [...prev, editableGroup({ name: groupName(next), players: [] })]
    })
  }

  async function submit(e) {
    e.preventDefault()
    if (busy || locked) return
    const start = e.nativeEvent.submitter?.value === 'start'
    const next = {
      ...original,
      ...details,
      name: details.name.trim(),
      venue: details.venue.trim(),
      advance: Number(details.advance),
      started: start,
      groups: rosters,
    }
    if (!pickleball) delete next.pointsToWin
    setError('')
    try {
      if (!next.name) throw new Error('Enter a tournament name.')
      if (!Number.isInteger(next.advance) || next.advance < 1)
        throw new Error('Enter at least one qualifier per group.')
      if (start) validateSetup(next)
      setBusy(start ? 'start' : 'draft')
      await onSave(next)
    } catch (err) {
      setError(err.message || 'The tournament could not be saved. Try again.')
    } finally {
      setBusy('')
    }
  }

  return (
    <Dialog
      title={t(locked ? 'Tournament details' : event ? 'Edit tournament' : 'New tournament')}
      icon={ClipboardList}
      busy={!!busy}
      onClose={onClose}
      wide
    >
      <form onSubmit={submit} className="court-form">
        <div className="court-dialog-body">
          <fieldset className="court-section" disabled={!!busy || locked}>
            <legend>{t('Event details')}</legend>
            <label className="court-field">
              {t('Tournament name')}
              <input
                autoComplete="off"
                value={details.name}
                onChange={(e) => editDetail('name', e.target.value)}
                placeholder={t('e.g. Riverside Open')}
                required
              />
            </label>
            <div className="court-pair">
              <label className="court-field">
                {t('Venue')}
                <span className="court-input-icon">
                  <MapPin size={16} aria-hidden="true" />
                  <input
                    value={details.venue}
                    onChange={(e) => editDetail('venue', e.target.value)}
                    placeholder={t('Club or location')}
                  />
                </span>
              </label>
              <label className="court-field">
                {t('Tournament date')}
                <input
                  type="date"
                  value={details.date}
                  onChange={(e) => editDetail('date', e.target.value)}
                />
              </label>
            </div>
          </fieldset>
          <fieldset className="court-section" disabled={!!busy || locked}>
            <legend>{t('Match format')}</legend>
            <div className="court-pair">
              <label className="court-field">
                {t('Sport')}
                <select value={details.sport} onChange={(e) => changeSport(e.target.value)}>
                  {Object.entries(sports).map(([key, sport]) => (
                    <option key={key} value={key}>{t(sport.label)}</option>
                  ))}
                </select>
              </label>
              <label className="court-field">
                {t('Discipline')}
                <select value={details.discipline} disabled={disciplines.length === 1}
                  onChange={(e) => editDetail('discipline', e.target.value)}>
                  {disciplines.map((key) => (
                    <option key={key} value={key}>{t(key === 'doubles' ? 'Doubles' : 'Singles')}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="court-pair">
              <label className="court-field">
                {t(pickleball ? 'Games per match' : 'Sets per match')}
                <select value={details.bestOf} onChange={(e) => editDetail('bestOf', Number(e.target.value))}>
                  <option value={1}>{t(pickleball ? 'Single game' : 'Single tiebreak set')}</option>
                  <option value={3}>{t(pickleball ? 'Best of three games' : 'Best of three tiebreak sets')}</option>
                </select>
              </label>
              {pickleball && (
                <label className="court-field">
                  {t('Points per game')}
                  <select value={details.pointsToWin} onChange={(e) => editDetail('pointsToWin', Number(e.target.value))}>
                    {pointTargets.map((points) => (
                      <option key={points} value={points}>{t('{points} points, win by two', { points })}</option>
                    ))}
                  </select>
                </label>
              )}
              <label className="court-field">
                {t('Qualifiers per group')}
                <input
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  value={details.advance}
                  onChange={(e) => editDetail('advance', e.target.value)}
                  required
                />
              </label>
            </div>
          </fieldset>
          <fieldset className="court-section" disabled={!!busy || locked}>
            <legend>{t(doubles ? 'Groups & teams' : 'Groups & players')}</legend>
            <p className="court-hint">
              {t(doubles ? 'Enter one fixed team per line, e.g. Alex / Sam.' : 'Enter one player per line.')}{" "}
              {t(pickleball
                ? 'Rank by match wins, then game differential, then point differential.'
                : 'Rank by match wins, then set differential, then game differential.')}{" "}
              {t('Roster order breaks an exact tie.')}
            </p>
            {groups.map((group, i) => (
              <div className="court-group" key={group.key}>
                <div className="court-group-header">
                  <label className="court-field">
                    {t('Group name')}
                    <input
                      value={group.name}
                      placeholder={groupName(i)}
                      onChange={(e) => editGroup(group.key, 'name', e.target.value)}
                    />
                  </label>
                  {groups.length > 1 && !locked && (
                    <button
                      className="court-icon-button"
                      type="button"
                      aria-label={t('Remove {name}', { name: group.name || groupName(i) })}
                      onClick={() => setGroups((prev) => prev.filter((item) => item.key !== group.key))}
                    >
                      <X size={17} />
                    </button>
                  )}
                </div>
                <label className="court-field">
                  {t(doubles ? 'Teams' : 'Players')}
                  <textarea
                    rows={3}
                    value={group.roster}
                    onChange={(e) => editGroup(group.key, 'roster', e.target.value)}
                  />
                </label>
                <div className="court-hint">
                  {t(doubles
                    ? (rosters[i].players.length === 1 ? '{count} team' : '{count} teams')
                    : (rosters[i].players.length === 1 ? '{count} player' : '{count} players'), {
                    count: rosters[i].players.length,
                  })} · {groupMatchLabel(matchesPerGroup[i])}
                </div>
              </div>
            ))}
            {!locked && (
              <button className="court-button court-secondary court-add" type="button" onClick={addGroup}>
                <Plus size={16} /> {t('Add group')}
              </button>
            )}
          </fieldset>
          <div className="court-summary">
            <Trophy size={20} aria-hidden="true" />
            <div>
              <strong>
                {groupMatchLabel(groupMatches)} ·{' '}
                {t(qualifyingPlaces === 1 ? '{count} qualifying place' : '{count} qualifying places', {
                  count: qualifyingPlaces,
                })}
              </strong>
              <p>{t('Starting play locks the roster and format and opens the public scoreboard.')}</p>
            </div>
          </div>
        </div>
        <FormError error={error} />
        <div className="court-dialog-footer">
          {locked ? (
            <button className="court-button court-primary" type="button" onClick={onClose}>
              {t('Done')}
            </button>
          ) : (
            <>
              <button type="submit" className="court-button court-secondary" value="draft" disabled={!!busy}>
                <Save size={16} />
                {t(busy === 'draft' ? 'Saving…' : 'Save draft')}
              </button>
              <button type="submit" className="court-button court-primary" value="start" disabled={!!busy}>
                {t(busy === 'start' ? 'Starting…' : 'Start tournament')} <ArrowRight size={16} />
              </button>
            </>
          )}
        </div>
      </form>
    </Dialog>
  )
}

export function Score({ event, match, onSave, onClose }) {
  const [original] = useState(event)
  const [pairing] = useState(match)
  const { pickleball, doubles, pointsToWin } = formatOf(original)
  const hasResult = !!original.results[pairing.id]
  const [rows, setRows] = useState(() =>
    Array.from({ length: original.bestOf }, (_, i) =>
      (original.results[pairing.id]?.sets[i] || ['', '']).map(String),
    ),
  )
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)

  function editCell(setIndex, playerIndex, value) {
    setRows((prev) =>
      prev.map((row, i) => (i === setIndex ? row.map((cell, j) => (j === playerIndex ? value : cell)) : row)),
    )
    setError('')
  }

  async function submit(e) {
    e.preventDefault()
    if (busy) return
    setError('')
    try {
      let result = preview
      if (!result) {
        const last = rows.reduce((end, row, i) => (row.some((cell) => cell !== '') ? i + 1 : end), 0)
        const played = rows.slice(0, last)
        if (played.some((row) => row.some((cell) => cell === '')))
          throw new Error(pickleball ? 'Enter both point totals for each played game.' : 'Enter both game totals for each played set.')
        result = updateScore(
          original,
          pairing.id,
          played.map((row) => row.map(Number)),
        )
        if (result.cleared.length) {
          setPreview(result)
          return
        }
      }
      setBusy(true)
      await onSave(result.event)
    } catch (err) {
      setError(err.message || 'The score could not be saved. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const previousMatches = preview ? matches(original) : []
  return (
    <Dialog
      title={t(preview ? 'Confirm correction' : hasResult ? 'Correct score' : 'Enter score')}
      icon={Trophy}
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={submit} className="court-form">
        <div className="court-dialog-body">
          <p className="court-context">{pairing.group === null ? roundLabel(pairing.round) : pairing.round}</p>
          {preview ? (
            <div className="court-confirm">
              <p>{t('This correction changes the draw. The following results will be cleared when you save.')}</p>
              <ul>
                {preview.cleared.map((id) => {
                  const prior = previousMatches.find((m) => m.id === id)
                  return (
                    <li key={id}>
                      <strong>{prior ? roundLabel(prior.round) : t('Knockout match')}</strong>
                      <span>{prior ? t('{a} vs {b}', { a: prior.a, b: prior.b }) : id}</span>
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : (
            <>
              <div className="court-scores" style={{ '--set-count': rows.length }}>
                <span className="court-col-label">{t(doubles ? 'Team' : 'Player')}</span>
                {rows.map((_, i) => (
                  <span className="court-col-label" key={i}>
                    {t(pickleball ? 'Game {number}' : 'Set {number}', { number: i + 1 })}
                  </span>
                ))}
                {[pairing.a, pairing.b].map((player, j) => (
                  <React.Fragment key={player}>
                    <strong>{player}</strong>
                    {rows.map((row, i) => (
                      <input
                        key={i}
                        className="court-game"
                        type="number"
                        inputMode="numeric"
                        min="0"
                        max={pickleball ? undefined : 7}
                        step="1"
                        placeholder="–"
                        aria-label={t(pickleball ? '{player}, game {number} points' : '{player}, set {number} games', { player, number: i + 1 })}
                        value={row[j]}
                        onChange={(e) => editCell(i, j, e.target.value)}
                        disabled={busy}
                      />
                    ))}
                  </React.Fragment>
                ))}
              </div>
              <p className="court-hint">
                {pickleball ? (
                  <>{t('Enter points for each completed game.')} {t('Play to {points} points, win by two.', { points: pointsToWin })}</>
                ) : (
                  <>{t('Enter games won in each completed set.')} {t('A set ends at 6–0 through 6–4, 7–5 or 7–6.')}</>
                )}{' '}
                {rows.length > 1 && t(pickleball ? 'Leave any unplayed game blank.' : 'Leave any unplayed set blank.')}
              </p>
            </>
          )}
        </div>
        <FormError error={error} />
        <div className="court-dialog-footer">
          <button
            type="button"
            className="court-button court-secondary"
            disabled={busy}
            onClick={
              preview
                ? () => {
                    setPreview(null)
                    setError('')
                  }
                : onClose
            }
          >
            {t(preview ? 'Back to score' : 'Cancel')}
          </button>
          <button type="submit" className="court-button court-primary" disabled={busy}>
            <Check size={17} />
            {t(busy ? 'Saving…' : preview ? 'Confirm correction' : 'Save result')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

export function Login({ onSuccess, onClose }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      let result
      if (newPassword) result = await changePassword(password)
      else if (isDemo) result = await login('demo', 'demo')
      else result = await login(email.trim(), password)
      if (result === 'NEW_PASSWORD_REQUIRED') {
        setPassword('')
        setNewPassword(true)
      } else {
        await onSuccess()
      }
    } catch (err) {
      setError(err.message || 'Sign-in failed. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      title={t(newPassword ? 'Set your password' : 'Organizer sign-in')}
      icon={KeyRound}
      onClose={onClose}
      busy={busy}
    >
      <form className="court-form" onSubmit={submit}>
        <div className="court-dialog-body">
          <LanguageSelect />
          {isDemo && !newPassword ? (
            <p className="court-copy">
              {t('Open the demo organizer account to manage tournaments and enter scores on this device.')}
            </p>
          ) : (
            <>
              {newPassword ? (
                <p className="court-copy">{t('Choose a permanent password for your organizer account.')}</p>
              ) : (
                <label className="court-field">
                  {t('Email address')}
                  <input
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={busy}
                  />
                </label>
              )}
              <label className="court-field">
                {t(newPassword ? 'New password' : 'Password')}
                <input
                  key={newPassword ? 'new' : 'current'}
                  type="password"
                  autoComplete={newPassword ? 'new-password' : 'current-password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={busy}
                />
              </label>
            </>
          )}
        </div>
        <FormError error={error} />
        <div className="court-dialog-footer">
          <button type="button" className="court-button court-secondary" disabled={busy} onClick={onClose}>
            {t('Cancel')}
          </button>
          <button type="submit" className="court-button court-primary" disabled={busy}>
            {t(busy ? 'Signing in…' : newPassword ? 'Set password' : isDemo ? 'Enter demo' : 'Sign in')}
            <ArrowRight size={16} />
          </button>
        </div>
      </form>
    </Dialog>
  )
}
