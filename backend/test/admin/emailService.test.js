const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createEmailService } = require("../../src/services/emailService");

const verification = {
  email: "applicant@example.com",
  name: "<Applicant>",
  token: "A".repeat(43),
};

test("sends email verification using configured SMTP and an escaped action link", async () => {
  let transportConfig;
  let message;
  const service = createEmailService({
    env: {
      FRONTEND_BASE_URL: "https://events.example",
      SMTP_HOST: "smtp.example",
      SMTP_PORT: "465",
      SMTP_SECURE: "true",
      SMTP_USER: "mailer",
      SMTP_PASSWORD: "test-password",
      SMTP_FROM: "Gatherly <no-reply@example.com>",
    },
    createTransport(config) {
      transportConfig = config;
      return {
        async sendMail(input) {
          message = input;
        },
      };
    },
  });

  await service.sendEmailVerification(verification);
  const url = new URL(message.text.match(/https:\/\/\S+/)[0]);

  assert.equal(transportConfig.host, "smtp.example");
  assert.equal(transportConfig.auth.pass, "test-password");
  assert.equal(message.to, verification.email);
  assert.equal(url.origin, "https://events.example");
  assert.equal(url.searchParams.get("emailVerificationToken"), verification.token);
  assert.match(message.html, /&lt;Applicant&gt;/);
  assert.doesNotMatch(message.html, /<Applicant>/);
});

test("sends a one-time account setup link with an escaped recipient name", async () => {
  let message;
  const service = createEmailService({
    env: {
      FRONTEND_BASE_URL: "https://events.example",
      SMTP_HOST: "smtp.example",
      SMTP_FROM: "no-reply@example.com",
    },
    createTransport() {
      return {
        async sendMail(input) {
          message = input;
        },
      };
    },
  });
  const token = "B".repeat(43);
  await service.sendAccountSetupEmail({
    email: "new@example.com",
    name: "<New User>",
    token,
  });

  const url = new URL(message.text.match(/https:\/\/\S+/)[0]);
  assert.equal(url.searchParams.get("accountSetupToken"), token);
  assert.match(message.html, /&lt;New User&gt;/);
  assert.doesNotMatch(message.html, /<New User>/);
});

test("rejects insecure action links, missing SMTP configuration, and partial auth", async () => {
  const unconfigured = createEmailService({ env: {} });
  await assert.rejects(unconfigured.sendEmailVerification(verification), {
    statusCode: 503,
  });

  const insecure = createEmailService({
    env: {
      FRONTEND_BASE_URL: "http://events.example",
      SMTP_HOST: "smtp.example",
      SMTP_FROM: "no-reply@example.com",
    },
  });
  await assert.rejects(insecure.sendEmailVerification(verification), {
    statusCode: 503,
  });

  const incompleteAuth = createEmailService({
    env: {
      SMTP_HOST: "smtp.example",
      SMTP_USER: "mailer",
      SMTP_FROM: "no-reply@example.com",
    },
  });
  await assert.rejects(incompleteAuth.sendEmailVerification(verification), {
    statusCode: 503,
  });
});
