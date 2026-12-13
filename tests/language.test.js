import test from 'node:test'
import assert from 'node:assert/strict'
import { language, preference, resolveLanguage, roundLabel, setPreference, subscribeLanguage, t, translateError } from '../src/language.js'

test('regional preferences resolve in device order and default to Spanish', () => {
  assert.equal(resolveLanguage('auto', ['pt-BR', 'en-GB', 'es']), 'en')
  assert.equal(resolveLanguage('auto', ['ES-gt', 'en-US']), 'es')
  assert.equal(resolveLanguage('auto', ['fr']), 'es')
  assert.equal(resolveLanguage('auto', []), 'es')
  assert.equal(resolveLanguage('en', ['es-MX']), 'en')
})

test('changing languages updates labels, generated rounds and interpolated errors', () => {
  const changes = []
  const stop = subscribeLanguage(() => changes.push(preference()))
  try {
    setPreference('es')
    assert.equal(language(), 'es')
    assert.equal(t('Tournament name'), 'Nombre del torneo')
    assert.equal(t('Padel'), 'Pádel')
    assert.equal(t('Game {number}', { number: 2 }), 'Juego 2')
    assert.equal(translateError('Grupo A needs at least two teams.'), 'Grupo A necesita al menos dos parejas.')
    assert.equal(translateError('Play to 15 points, win by two.'), 'Se juega a 15 puntos con dos de ventaja.')
    assert.equal(roundLabel('Quarterfinals'), 'Cuartos de final')
    assert.equal(roundLabel('Round of 32'), 'Ronda de 32')
    assert.equal(translateError('Team Azul needs at least two players.'), 'Team Azul necesita al menos dos jugadores.')
    assert.equal(t('{a} vs {b}', { a: 'English', b: 'Final' }), 'English contra Final')
    setPreference('en')
    assert.equal(t('Tournament name'), 'Tournament name')
    assert.equal(translateError('Team Azul needs at least two players.'), 'Team Azul needs at least two players.')
    setPreference('auto')
    assert.deepEqual(changes, ['es', 'en', 'auto'])
  } finally { stop(); setPreference('auto') }
})
