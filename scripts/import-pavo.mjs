// Usage: AWS_PROFILE=organizer AWS_REGION=region node scripts/import-pavo.mjs TABLE_NAME
import { readFile } from 'node:fs/promises'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb'
import { validateEvent } from '../src/event-validation.js'
import { validateSetup } from '../src/engine.js'

const table = process.argv[2]
if (!table) throw new Error('Supply the tournament DynamoDB table name from your Amplify branch.')
const draft = JSON.parse(await readFile(new URL('../imports/torneo-del-pavo.json', import.meta.url), 'utf8'))
validateEvent(draft)
validateSetup(draft)
if (draft.started || draft.version !== 0) throw new Error('Expected an unpublished, new tournament.')
const db = DynamoDBDocumentClient.from(new DynamoDBClient({}))
try {
  await db.send(new PutCommand({
    TableName: table,
    Item: { ...draft, version: 1 },
    ConditionExpression: 'attribute_not_exists(id)'
  }))
  console.log('Created Torneo del Pavo. Open Tournaments in the organizer dashboard.')
} catch (error) {
  if (error.name !== 'ConditionalCheckFailedException') throw error
  console.log('This tournament ID already exists. Its saved roster and progress were preserved.')
}
