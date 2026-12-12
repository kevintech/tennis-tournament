import { existsSync, readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => {
  const file = new URL('./amplify_outputs.json', import.meta.url)
  const outputs = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null
  if (outputs && (!outputs.auth?.user_pool_id || !outputs.auth?.user_pool_client_id || !outputs.custom?.events_url)) {
    throw new Error('The Amplify outputs are missing the Cognito user pool or tournament API.')
  }
  if (!outputs && (mode === 'hosted' || process.env.AWS_APP_ID)) {
    throw new Error('The hosted build requires amplify_outputs.json from the deployed backend.')
  }
  return { esbuild: { jsx: 'automatic' }, define: { __AMPLIFY_OUTPUTS__: JSON.stringify(outputs) } }
})
