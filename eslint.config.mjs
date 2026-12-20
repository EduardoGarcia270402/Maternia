import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import hooks from 'eslint-plugin-react-hooks';
export default tseslint.config(
 {ignores:['**/dist/**','**/node_modules/**','**/coverage/**','**/generated/**','**/test-results/**','**/playwright-report/**']},
 js.configs.recommended,
 ...tseslint.configs.recommended,
 {files:['apps/web/src/**/*.{ts,tsx}'],plugins:{'react-hooks':hooks},rules:{'react-hooks/rules-of-hooks':'error','react-hooks/exhaustive-deps':'warn'}},
 {files:['**/*.js','**/*.cjs'],rules:{'@typescript-eslint/no-require-imports':'off'}},
 {languageOptions:{globals:{...globals.node,...globals.browser}},rules:{
  '@typescript-eslint/no-explicit-any':'off',
  '@typescript-eslint/no-unused-vars':['error',{argsIgnorePattern:'^_',varsIgnorePattern:'^_'}],
  '@typescript-eslint/no-extraneous-class':'off',
  'no-undef':'off'
 }}
);
