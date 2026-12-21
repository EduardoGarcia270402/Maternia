const { generateKeyPairSync } = require('node:crypto');
require('dotenv').config({ path: require('node:path').resolve(__dirname, '../../../.env') });
// Par de claves exclusivo de la prueba: simula a Identidad sin depender de ella.
const par = generateKeyPairSync('rsa', { modulusLength: 2048 });
process.env.JWT_PUBLIC_KEY = Buffer.from(par.publicKey.export({ type: 'spki', format: 'pem' })).toString('base64');
globalThis.__CLAVE_PRIVADA__ = par.privateKey.export({ type: 'pkcs8', format: 'pem' });
process.env.NODE_ENV = 'test';
