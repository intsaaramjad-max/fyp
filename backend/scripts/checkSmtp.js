require('dotenv').config({ quiet: true });
const email = require('../services/EmailOtp');

async function check() {
  const transport = email.transport();
  try {
    await transport.verify();
    console.log('SMTP connection and authentication succeeded. No email was sent.');
  } finally {
    transport.close();
  }
}

check().catch(error => {
  console.error(error.status === 503
    ? 'Configure SMTP_HOST, SMTP_PORT (465 or 587), SMTP_USER, SMTP_PASS and SMTP_FROM in backend/.env.'
    : 'SMTP verification failed. Check TLS, credentials and connectivity with your mail provider.');
  process.exitCode = 1;
});
