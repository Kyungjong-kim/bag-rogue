import js from '@eslint/js'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'playwright-report', 'test-results', '.claude', '.superpowers'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/core/**/*.ts', 'src/battle/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['phaser', 'phaser/*'], message: 'core must stay engine-free (rules are tested without a renderer).' },
            { group: ['react', 'react/*', 'react-dom', 'react-dom/*'], message: 'core must stay UI-free.' },
          ],
        },
      ],
    },
  },
)
