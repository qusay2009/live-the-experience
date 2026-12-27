import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/', '.wrangler/', 'node_modules/', 'supabase/functions/'] },
  js.configs.recommended,
  { rules: { 'no-unused-vars': ['error', { ignoreRestSiblings: true }], 'no-eval': 'error', 'no-implied-eval': 'error', eqeqeq: ['error', 'smart'] } },
  { files: ['src/js/**'], languageOptions: { globals: { ...globals.browser, __PHOTOS__: 'readonly', __ART__: 'readonly' } } },
  { files: ['server/**', 'functions/**'], languageOptions: { globals: { ...globals.serviceworker } } },
  { files: ['scripts/**', 'tests/**', 'database/**'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
];
