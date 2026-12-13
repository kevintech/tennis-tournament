import test from 'node:test'
import assert from 'node:assert/strict'
import { handleRequest } from '../amplify/events/handler.ts'

const admin = { token_use: 'access', 'cognito:groups': '[Organizers]' }
function request(routeKey, claims, body) {
  return {
    routeKey,
    pathParameters: { id: 'court-test' },
    requestContext: { authorizer: { jwt: { claims } } },
    body: JSON.stringify(body)
  }
}
function send(routeKey, options = {}) {
  return handleRequest(request(routeKey, options.claims, options.body), {
    send: options.send || (() => assert.fail('Unexpected database access'))
  }, 'events')
}

test('guest reads return identical responses for private drafts and missing events', async () => {
  const route = 'GET /scoreboards/{id}'
  const draft = await send(route, { send: () => ({ Item: { started: false, name: 'Private' } }) })
  const missing = await send(route, { send: () => ({}) })
  assert.equal(draft.statusCode, 404)
  assert.deepEqual(draft, missing)
  const live = { id: 'court-test', started: true }
  assert.deepEqual(JSON.parse((await send(route, { send: () => ({ Item: live }) })).body), live)
})

test('listing and writing require the organizer group and an access token', async () => {
  for (const route of ['GET /events', 'PUT /events/{id}', 'GET /events/{id}']) {
    for (const claims of [undefined, { token_use: 'access' }, { ...admin, token_use: 'id' },
      { ...admin, 'cognito:groups': '[AlmostOrganizers]' }]) {
      assert.equal((await send(route, { claims })).statusCode, 403)
    }
  }
})

test('create and update enforce the supplied version atomically', async () => {
  for (const version of [0, 3]) {
    const body = { id: 'court-test', name: 'Open', venue: '', date: '', bestOf: 1, advance: 1, version, groups: [], started: false, results: {} }
    const response = await send('PUT /events/{id}', { claims: admin, body, send: command => {
      assert.equal(command.input.Item.version, version + 1)
      if (version === 0) assert.equal(command.input.ConditionExpression, 'attribute_not_exists(id)')
      else {
        assert.equal(command.input.ConditionExpression, '#version = :expected AND (#started = :draft)')
        assert.equal(command.input.ExpressionAttributeValues[':expected'], version)
      }
    } })
    assert.equal(response.statusCode, 200)
    assert.equal(JSON.parse(response.body).version, version + 1)
    const conflict = await send('PUT /events/{id}', { claims: admin, body, send: () => {
      throw Object.assign(new Error(), {name: 'ConditionalCheckFailedException'})
    } })
    assert.equal(conflict.statusCode, 409)
  }
})

const liveEvent = {
  id: 'court-test', name: 'Club Open', groups: [{ name: 'A', players: ['Ada', 'Bea'] }],
  results: {}, venue: '', date: '', started: true, version: 1, bestOf: 1, advance: 2
}

test('started tournament writes atomically retain publication, roster and rules', async () => {
  const response = await send('PUT /events/{id}', { claims: admin, body: liveEvent, send: ({ input }) => {
    assert.match(input.ConditionExpression, /#started = :draft OR/)
    assert.match(input.ConditionExpression, /#groups = :groups/)
    assert.match(input.ConditionExpression, /#bestOf = :bestOf/)
    assert.match(input.ConditionExpression, /#advance = :advance/)
    assert.match(input.ConditionExpression, /attribute_not_exists\(#sport\) OR #sport = :sport/)
    assert.match(input.ConditionExpression, /attribute_not_exists\(#discipline\) OR #discipline = :discipline/)
    assert.equal(input.ExpressionAttributeValues[':sport'], 'tennis')
    assert.equal(input.ExpressionAttributeValues[':discipline'], 'singles')
    assert.deepEqual(input.ExpressionAttributeValues[':groups'], liveEvent.groups)
  } })
  assert.equal(response.statusCode, 200)
})

test('malformed draws and scores never reach the database', async () => {
  const result = { a: 'Ada', b: 'Bea', sets: [[6, 2]], at: '2026-06-12T00:00:00Z' }
  for (const change of [
    { groups: [{ name: 'A', players: [null] }] },
    { groups: [{ name: 'A', players: ['Ada', 'ada'] }] },
    { results: { 'g-0-0-1': { ...result, sets: [[6, 5]] } } },
    { results: { 'k-0-0': result } },
    { results: { 'g-0-0-1': { ...result, b: 'Other' } } }
  ]) {
    const response = await send('PUT /events/{id}', { claims: admin, body: { ...liveEvent, ...change } })
    assert.equal(response.statusCode, 400)
  }
})

test('sport rules apply to drafts and published scores before writing', async () => {
  const pickleball = { sport: 'pickleball', pointsToWin: 15, discipline: 'doubles' }
  for (const change of [
    { sport: 'squash' }, { sport: null }, { discipline: 'mixed' },
    { sport: 'padel', discipline: 'singles' }, { sport: 'tennis', pointsToWin: 11 },
    { sport: 'pickleball' }, { ...pickleball, pointsToWin: 10 }, { ...pickleball, pointsToWin: '15' }
  ]) {
    for (const started of [false, true]) {
      const body = { ...liveEvent, ...change, started }
      assert.equal((await send('PUT /events/{id}', { claims: admin, body })).statusCode, 400)
    }
  }
  const result = { a: 'Ada', b: 'Bea', sets: [[11, 5]], at: '2026-06-12T00:00:00Z' }
  const body = { ...liveEvent, ...pickleball, results: { 'g-0-0-1': result } }
  assert.equal((await send('PUT /events/{id}', { claims: admin, body })).statusCode, 400)
  result.sets = [[16, 14]]
  const response = await send('PUT /events/{id}', { claims: admin, body, send: ({ input }) => {
    assert.match(input.ConditionExpression, /#sport = :sport AND #discipline = :discipline AND #points = :points/)
    assert.doesNotMatch(input.ConditionExpression, /attribute_not_exists/)
    assert.equal(input.ExpressionAttributeValues[':points'], 15)
    assert.equal(input.ExpressionAttributeValues[':sport'], 'pickleball')
    assert.equal(input.ExpressionAttributeValues[':discipline'], 'doubles')
  } })
  assert.equal(response.statusCode, 200)
})
