import path from 'node:path'
import { defineBackend } from '@aws-amplify/backend'
import { HttpApi, HttpMethod, CorsHttpMethod } from 'aws-cdk-lib/aws-apigatewayv2'
import { HttpUserPoolAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers'
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations'
import { Table, AttributeType, BillingMode } from 'aws-cdk-lib/aws-dynamodb'
import { Runtime } from 'aws-cdk-lib/aws-lambda'
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs'
import { auth } from './auth/resource'

const backend = defineBackend({ auth })
const { userPool, userPoolClient, cfnResources } = backend.auth.resources
cfnResources.cfnUserPool.addPropertyOverride('AdminCreateUserConfig.AllowAdminCreateUserOnly', true)

const stack = backend.createStack('tournament-api')
const table = new Table(stack, 'Events', {
  partitionKey: { name: 'id', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true }
})
const fn = new NodejsFunction(stack, 'TournamentHandler', {
  entry: path.resolve('amplify/events/handler.ts'),
  runtime: Runtime.NODEJS_22_X,
  environment: { EVENTS_TABLE: table.tableName },
  bundling: { bundleAwsSDK: true, minify: true }
})
table.grant(fn, 'dynamodb:GetItem', 'dynamodb:PutItem', 'dynamodb:Scan')

const api = new HttpApi(stack, 'HttpApi', {
  corsPreflight: {
    allowOrigins: ['*'],
    allowHeaders: ['authorization', 'content-type'],
    allowMethods: [CorsHttpMethod.GET, CorsHttpMethod.PUT]
  }
})
const integration = new HttpLambdaIntegration('EventsIntegration', fn)
const authorizer = new HttpUserPoolAuthorizer('OrganizerPool', userPool, { userPoolClients: [userPoolClient] })
api.addRoutes({ path: '/scoreboards/{id}', methods: [HttpMethod.GET], integration })
api.addRoutes({ path: '/events', methods: [HttpMethod.GET], integration, authorizer })
api.addRoutes({ path: '/events/{id}', methods: [HttpMethod.GET, HttpMethod.PUT], integration, authorizer })
backend.addOutput({ custom: { events_url: api.apiEndpoint } })
