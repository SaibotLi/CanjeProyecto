import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { cwd } from 'node:process'

// Isolated visual build; never writes into the deployable application dist.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    outDir: resolve(tmpdir(), 'cards-ui-qa'),
    emptyOutDir: false,
    rollupOptions: {input: resolve(cwd(), 'tests/ui-preview.html')},
  },
})
