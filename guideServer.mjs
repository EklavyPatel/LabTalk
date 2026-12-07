import {loadEnv} from 'vite'
import {createGeminiHandler,cleanScan} from './server/gemini.mjs'
export {createGeminiHandler,cleanScan}

function setup(server) {
  const env = { ...loadEnv(server.config.mode, server.config.root, 'GEMINI_'), ...process.env }
  server.middlewares.use(createGeminiHandler(env))
}
export default { name: 'saathi-guide', configureServer: setup, configurePreviewServer: setup }
