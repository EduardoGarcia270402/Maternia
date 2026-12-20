require('dotenv').config({ path: require('node:path').resolve(__dirname, '../../../.env') });
process.env.ALLOWED_EMAIL_DOMAIN = 'maternia.test';
process.env.NODE_ENV = 'test';
