import { realpathSync } from 'node:fs'
import { searchForWorkspaceRoot } from 'vite'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  server: {
    port: 5173,
    // Worktrees share the main checkout's node_modules through a symlink; let Vite serve files from its real path.
    fs: { allow: [searchForWorkspaceRoot(process.cwd()), realpathSync('node_modules')] },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
})
