process.env.OTP_PEPPER = process.env.OTP_PEPPER || 'a'.repeat(64);
process.env.INTERNAL_SECRET = process.env.INTERNAL_SECRET || 'b'.repeat(64);
process.env.ALLOWED_EMAIL_DOMAIN = 'maternia.test';
require('@nestjs/common').Logger.overrideLogger(false);
