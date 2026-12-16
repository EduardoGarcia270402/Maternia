import {readdirSync,mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
const root=process.cwd(), api=resolve(root,'apps/api');
mkdirSync(resolve(root,'coverage'),{recursive:true});
const tests=readdirSync(resolve(api,'src')).filter(x=>x.endsWith('.test.ts')).map(x=>'src/'+x);
const result=spawnSync(process.execPath,[
 '--import','tsx','--experimental-test-coverage',
 '--test-coverage-include=src/**/*.ts','--test-coverage-exclude=**/*.test.ts',
 '--test-coverage-exclude=**/*.integration.ts','--test-coverage-lines=82',
 '--test-coverage-branches=75','--test-coverage-functions=93',
 '--test-reporter=spec','--test-reporter-destination=stdout',
 '--test-reporter=lcov','--test-reporter-destination='+resolve(root,'coverage/backend.lcov'),
 '--test',...tests
],{cwd:api,stdio:'inherit',env:process.env});
if(result.error)console.error(result.error);
process.exit(result.status??1);
