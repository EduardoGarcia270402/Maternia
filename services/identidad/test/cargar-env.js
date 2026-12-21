require('dotenv').config({ path: require('node:path').resolve(__dirname, '../../../.env') });
process.env.ALLOWED_EMAIL_DOMAIN = 'maternia.test';
process.env.NODE_ENV = 'test';
// Sin .env (como en el CI) la prueba genera su propio par de claves: Identidad firma con la privada y el verificador usa la pública.
if (!process.env.JWT_PRIVATE_KEY || !process.env.JWT_PUBLIC_KEY) {
  const { generateKeyPairSync } = require('node:crypto');
  const par = generateKeyPairSync('rsa', { modulusLength: 2048 });
  process.env.JWT_PRIVATE_KEY = Buffer.from(par.privateKey.export({ type: 'pkcs8', format: 'pem' })).toString('base64');
  process.env.JWT_PUBLIC_KEY = Buffer.from(par.publicKey.export({ type: 'spki', format: 'pem' })).toString('base64');
}
