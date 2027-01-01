import js from '@eslint/js';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Attributes shown to the user or read out by a screen reader: their text goes through i18n. An
 * empty `alt` is no text: it says that a picture is there for decoration.
 */
const USER_FACING_ATTRIBUTES = '/^(aria-label|aria-placeholder|alt|placeholder|title)$/';

const noLiteralAttribute = (valueSelector) => ({
  selector: `JSXAttribute[name.name=${USER_FACING_ATTRIBUTES}] > ${valueSelector}`,
  message: "User-facing text goes through i18n: pass t('key') rather than a literal.",
});

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'src/protocol'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: { ecmaVersion: 2022, globals: globals.browser },
    plugins: { react, 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      'react/jsx-no-literals': ['error', { noStrings: true, ignoreProps: true }],
      'no-restricted-syntax': [
        'error',
        noLiteralAttribute("Literal[value!='']"),
        noLiteralAttribute('JSXExpressionContainer > Literal'),
        noLiteralAttribute('TemplateLiteral'),
        noLiteralAttribute('JSXExpressionContainer > TemplateLiteral'),
      ],
    },
  },
  {
    // Throwaway copy in a fake screen: none of it ships.
    files: ['**/*.test.{ts,tsx}', 'src/test/**'],
    rules: { 'react/jsx-no-literals': 'off', 'no-restricted-syntax': 'off' },
  },
);
