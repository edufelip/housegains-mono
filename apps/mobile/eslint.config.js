// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const tsParser = require('@typescript-eslint/parser');
const tsPlugin = require('@typescript-eslint/eslint-plugin');
const expoConfig = require('eslint-config-expo/flat');
const designSystemConfig = require('./eslint.design-system.cjs');

const typedTypeScriptConfig = tsPlugin.configs['flat/recommended-type-checked'].map((config) => ({
  ...config,
  files: ['**/*.{ts,tsx}'],
  ...(config.rules
    ? {
        rules: Object.fromEntries(
          Object.entries(config.rules).map(([rule, setting]) => [
            rule,
            Array.isArray(setting)
              ? ['warn', ...setting.slice(1)]
              : setting === 'error'
                ? 'warn'
                : setting,
          ]),
        ),
      }
    : {}),
}));

module.exports = defineConfig([
  expoConfig,
  {
    files: ['eslint.config.js'],
    languageOptions: { sourceType: 'commonjs', globals: { __dirname: 'readonly' } },
  },
  { linterOptions: { noInlineConfig: true } },
  {
    ignores: [
      'dist/*',
      '.expo/*',
      '.artifacts/*',
      'artifacts/*',
      'coverage/*',
      'playwright-report/*',
      'test-results/*',
    ],
  },
  // Expo already registers the parser/plugin for TypeScript. Reuse only the
  // type-aware rule layers to avoid registering the plugin twice in flat config.
  ...typedTypeScriptConfig.slice(1),
  {
    files: ['features/**/*.{js,jsx,ts,tsx}'],
    rules: {
      'expo/no-dynamic-env-var': 'warn',
      'react/display-name': 'warn',
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: __dirname,
        ecmaVersion: 'latest',
        sourceType: 'module',
      },
    },
    rules: {
      'import/order': [
        'warn',
        {
          alphabetize: { caseInsensitive: true, order: 'asc' },
          groups: [
            'builtin',
            'external',
            'internal',
            ['parent', 'sibling', 'index'],
            'object',
            'type',
          ],
          'newlines-between': 'never',
        },
      ],
      '@typescript-eslint/consistent-type-imports': 'warn',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-floating-promises': 'warn',
      '@typescript-eslint/no-misused-promises': 'warn',
      '@typescript-eslint/no-unsafe-argument': 'warn',
      '@typescript-eslint/no-unsafe-assignment': 'warn',
      '@typescript-eslint/no-unsafe-call': 'warn',
      '@typescript-eslint/no-unsafe-member-access': 'warn',
      '@typescript-eslint/no-unsafe-return': 'warn',
      '@typescript-eslint/unbound-method': 'warn',
    },
  },
  {
    files: ['{app,housegains-app,features,components,localization}/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: { '@typescript-eslint/no-floating-promises': 'error' },
  },
  {
    files: ['features/household/{firebase-household-client,household-mapping}.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unsafe-assignment': 'error',
      '@typescript-eslint/no-unsafe-member-access': 'error',
      '@typescript-eslint/no-unsafe-call': 'error',
      '@typescript-eslint/no-unsafe-argument': 'error',
      '@typescript-eslint/no-unsafe-return': 'error',
    },
  },
  ...designSystemConfig,
]);
