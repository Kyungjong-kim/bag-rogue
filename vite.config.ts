import { realpathSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { searchForWorkspaceRoot } from 'vite'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [tailwindcss()],
  server: {
    port: 5173,
    // Worktrees share the main checkout's node_modules through a symlink; let Vite serve files from its real path.
    fs: { allow: [searchForWorkspaceRoot(process.cwd()), realpathSync(fileURLToPath(new URL('./node_modules', import.meta.url)))] },
  },
  build: {
    rollupOptions: {
      onwarn(warning, warn) {
        // Radix and sonner mark modules "use client" for React Server Components; meaningless in this client-only bundle.
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE') return
        warn(warning)
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
})
