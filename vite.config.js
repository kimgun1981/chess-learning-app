import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

export default defineConfig({
  base: '/chess-learning-app/',
  plugins: [react(), tailwindcss(), {
    name: 'version-offline-files',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const template = readFileSync(new URL('./public/sw.js', import.meta.url), 'utf8')
      const hash = createHash('sha256').update(template)
      for (const file of Object.values(bundle).sort((a, b) => a.fileName.localeCompare(b.fileName))) {
        hash.update(file.fileName).update(file.type === 'chunk' ? file.code : file.source)
      }
      for (const name of ['manifest.webmanifest', 'favicon.svg', 'icon-192.png', 'icon-512.png']) {
        hash.update(readFileSync(new URL(`./public/${name}`, import.meta.url)))
      }
      this.emitFile({ type:'asset', fileName:'sw.js', source:template.replace('__RELEASE__', hash.digest('hex').slice(0, 16)) })
    },
  }],
  server: {
    allowedHosts: true,
    host: true
  }
})
