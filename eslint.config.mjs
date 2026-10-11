import js from '@eslint/js';
import tseslint from 'typescript-eslint';

/**
 * Flat config shared by both apps. Conventions: docs/09-CONVENCOES.md.
 *
 * The rules here enforce the two conventions that are easy to violate by
 * accident: no `any`, and no unused code left behind. Everything else in that
 * document is a review concern, not a linter concern.
 */
export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/.next/**',
      '**/node_modules/**',
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'separate-type-imports' },
      ],
    },
  },

  {
    files: ['apps/api/**/*.ts'],
    rules: {
      // A Nest module class with only decorator metadata has an empty body.
      '@typescript-eslint/no-extraneous-class': 'off',

      /**
       * Off for the API, deliberately — and not a style preference.
       *
       * NestJS resolves constructor injection from the runtime type metadata
       * that `emitDecoratorMetadata` writes. `import type` erases the import,
       * the metadata becomes `Object`, and DI fails at runtime with a
       * "can't resolve dependency" that looks nothing like its cause.
       *
       * The rule cannot tell an injected provider apart from a type-only
       * import, so it reports every provider import as fixable. Applying that
       * fix breaks the app. It stays on for web and shared, where no decorator
       * metadata is involved.
       */
      '@typescript-eslint/consistent-type-imports': 'off',
    },
  },
);
