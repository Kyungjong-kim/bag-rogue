import js from '@eslint/js'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'playwright-report', 'test-results', '.claude', '.superpowers'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/{core,battle,store,save,flow,prep,menu}/**/*.{ts,tsx}', 'src/game/art/**/*.{ts,tsx}'],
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
  {
    files: ['src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['phaser', 'phaser/*', '**/game/**'], message: 'menus talk to the game only through GameSession and goTo.' }] },
      ],
    },
  },
)
