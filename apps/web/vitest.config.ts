import {defineConfig} from 'vitest/config';
export default defineConfig({
 test:{
  include:['apps/web/src/**/*.test.{ts,tsx}'],
  environment:'jsdom',
  coverage:{
   provider:'v8',include:['apps/web/src/access.ts','apps/web/src/LoginScreen.tsx'],
   reporter:['text','lcov','html'],reportsDirectory:'coverage/web',
   thresholds:{lines:95,functions:95,branches:90,statements:95}
  }
 }
});
