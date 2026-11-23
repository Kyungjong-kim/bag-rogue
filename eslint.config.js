import js from '@eslint/js'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'playwright-report', 'test-results', '.claude', '.superpowers'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/{core,battle,store,save,flow,prep}/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['phaser', 'phaser/*'], message: 'rules, flow and prep logic must stay engine-free (tested without a renderer).' },
            { group: ['react', 'react/*', 'react-dom', 'react-dom/*'], message: 'rules, flow and prep logic must stay UI-free.' },
          ],
        },
      ],
    },
  },
)
