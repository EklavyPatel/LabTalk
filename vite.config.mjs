import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import guide from './guideServer.mjs'
import telegram from './server/telegram-http.mjs'
export default defineConfig({plugins:[react(),guide,telegram],preview:{allowedHosts:['report-saathi']}})
