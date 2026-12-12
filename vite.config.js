import { existsSync, readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

export default defineConfig(({ mode, command }) => {
  const file = new URL('./amplify_outputs.json', import.meta.url)
  const outputs = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null
  if (outputs && (!outputs.auth?.user_pool_id || !outputs.auth?.user_pool_client_id || !outputs.custom?.events_url)) {
    throw new Error('The Amplify outputs are missing the Cognito user pool or tournament API.')
  }
  if (!outputs && (mode === 'hosted' || process.env.AWS_APP_ID)) {
    throw new Error('The hosted build requires amplify_outputs.json from the deployed backend.')
  }
  const localDraftFile = new URL('./imports/torneo-del-pavo.json', import.meta.url)
  const localDraft = command === 'serve' && !outputs && existsSync(localDraftFile)
    ? JSON.parse(readFileSync(localDraftFile, 'utf8')) : null
  return { esbuild: { jsx: 'automatic' }, define: { __LOCAL_DRAFT__: JSON.stringify(localDraft), __AMPLIFY_OUTPUTS__: JSON.stringify(outputs) } }
})
