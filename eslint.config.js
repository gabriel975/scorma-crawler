import js from '@eslint/js';
import globals from 'globals';

/** Flat ESLint config — matches existing Scorma conventions (ESM, 2-space, semicolons). */
export default [
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'artifacts/**',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  js.configs.recommended,
  {
    files: ['src/**/*.js', 'scripts/**/*.{js,mjs}', '*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
        Phaser: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': ['warn', {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_',
      }],
      'no-empty': ['warn', { allowEmptyCatch: true }],
      'no-constant-condition': ['warn', { checkLoops: false }],
      'no-redeclare': 'warn',
      // Game code uses intentional fall-throughs and sparse equals in places.
      'no-fallthrough': 'off',
      'no-console': 'off',
      eqeqeq: 'off',
      'prefer-const': 'warn',
      'no-regex-spaces': 'off',
    },
  },
];
