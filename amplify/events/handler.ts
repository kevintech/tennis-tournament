import { formatOf } from '../../src/sports.js'
import { validateEvent } from '../../src/event-validation.js'
import type { APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, GetCommand, PutCommand, ScanCommand } from '@aws-sdk/lib-dynamodb'

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}))
type GatewayRequest = APIGatewayProxyEventV2WithJWTAuthorizer
function reply(statusCode: number, value: unknown) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    body: JSON.stringify(value)
  }
}

function isOrganizer(request: GatewayRequest) {
  const claims = request.requestContext.authorizer?.jwt?.claims
  const groups = claims?.['cognito:groups']
  // HTTP API JWT authorizers may serialize a list as "[GroupA GroupB]".
  const names = Array.isArray(groups) ? groups : String(groups ?? '').split(/[\s\[\]",]+/)
  return claims?.token_use === 'access' && names.includes('Organizers')
}

function writeCondition(event: { version: number, started: boolean, groups: unknown[], bestOf: number, advance: number, sport?: string, discipline?: string, pointsToWin?: number }) {
  if (!event.version) return { ConditionExpression: 'attribute_not_exists(id)' }
  const names: Record<string, string> = { '#version': 'version', '#started': 'started' }
  const values: Record<string, unknown> = { ':expected': event.version, ':draft': false }
  let lock = '#started = :draft'
  if (event.started) {
    // A draft may start with its final setup. A published event must keep its original draw.
    Object.assign(names, { '#groups': 'groups', '#bestOf': 'bestOf', '#advance': 'advance' })
    Object.assign(values, { ':groups': event.groups, ':bestOf': event.bestOf, ':advance': event.advance })
    const { sport, discipline, pointsToWin } = formatOf(event)
    Object.assign(names, { '#sport': 'sport', '#discipline': 'discipline' })
    Object.assign(values, { ':sport': sport, ':discipline': discipline })
    // Only the original tennis singles defaults can match missing attributes.
    const sportLock = sport === 'tennis' ? '(attribute_not_exists(#sport) OR #sport = :sport)' : '#sport = :sport'
    const disciplineLock = discipline === 'singles'
      ? '(attribute_not_exists(#discipline) OR #discipline = :discipline)' : '#discipline = :discipline'
    let rules = `${sportLock} AND ${disciplineLock}`
    if (pointsToWin !== undefined) {
      names['#points'] = 'pointsToWin'
      values[':points'] = pointsToWin
      rules += ' AND #points = :points'
    }
    lock += ` OR (#groups = :groups AND #bestOf = :bestOf AND #advance = :advance AND ${rules})`
  }
  return { ConditionExpression: `#version = :expected AND (${lock})`, ExpressionAttributeNames: names, ExpressionAttributeValues: values }
}

export async function handleRequest(request: GatewayRequest, client: DynamoDBDocumentClient, tableName: string) {
  const route = request.routeKey
  const publicRead = route === 'GET /scoreboards/{id}'
  if (!publicRead && !isOrganizer(request)) return reply(403, { message: 'Organizer access required.' })
  const id = request.pathParameters?.id
  if (route !== 'GET /events' && (!id || !/^[\w-]{1,128}$/.test(id))) {
    return reply(404, { message: 'Tournament unavailable.' })
  }
  try {
    if (publicRead || route === 'GET /events/{id}') {
      const { Item } = await client.send(new GetCommand({ TableName: tableName, Key: { id }, ConsistentRead: true }))
      if (!Item || (publicRead && Item.started !== true)) return reply(404, { message: 'Tournament unavailable.' })
      return reply(200, Item)
    }
    if (route === 'GET /events') {
      const after = request.queryStringParameters?.after
      const page = await client.send(new ScanCommand({
        TableName: tableName, ConsistentRead: true, Limit: 16,
        ExclusiveStartKey: after ? { id: after } : undefined
      }))
      return reply(200, { events: page.Items ?? [], after: page.LastEvaluatedKey?.id })
    }
    if (route === 'PUT /events/{id}') {
      const raw = request.isBase64Encoded ? Buffer.from(request.body ?? '', 'base64').toString() : request.body ?? ''
      if (Buffer.byteLength(raw) > 350_000) return reply(413, { message: 'This tournament exceeds the storage limit.' })
      let event
      try { event = JSON.parse(raw) } catch { return reply(400, { message: 'Invalid tournament data.' }) }
      if (event?.id !== id) return reply(400, { message: 'Tournament ID mismatch.' })
      try { validateEvent(event) } catch (error) {
        return reply(400, { message: error instanceof Error ? error.message : 'Invalid tournament data.' })
      }
      const item = { ...event, version: event.version + 1 }
      const condition = writeCondition(event)
      await client.send(new PutCommand({ TableName: tableName, Item: item, ...condition }))
      return reply(200, item)
    }
    return reply(404, { message: 'Tournament unavailable.' })
  } catch (error) {
    if (error instanceof Error && error.name === 'ConditionalCheckFailedException') {
      return reply(409, { message: 'This tournament changed in another tab. Refresh before saving again.' })
    }
    console.error('Tournament database request failed', error instanceof Error ? error.name : 'UnknownError')
    return reply(500, { message: 'Unable to access the tournament. Try again.' })
  }
}

export function handler(request: GatewayRequest) {
  return handleRequest(request, db, process.env.EVENTS_TABLE!)
}
