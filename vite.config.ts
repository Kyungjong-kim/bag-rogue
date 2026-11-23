import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { searchForWorkspaceRoot } from 'vite'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  server: {
    port: 5173,
    // Worktrees share the main checkout's node_modules through a symlink; let Vite serve files from its real path.
    fs: { allow: [searchForWorkspaceRoot(process.cwd()), realpathSync(fileURLToPath(new URL('./node_modules', import.meta.url)))] },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
})
