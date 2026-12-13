const nodemailer = require("nodemailer");
const ApiError = require("../utils/ApiError");

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => {
    const replacements = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return replacements[character];
  });
}

function createEmailService({
  env = process.env,
  createTransport = nodemailer.createTransport,
} = {}) {
  function getTransport() {
    const host = env.SMTP_HOST?.trim();
    const from = env.SMTP_FROM?.trim();
    const port = Number(env.SMTP_PORT ?? 587);
    const hasUser = Boolean(env.SMTP_USER);
    const hasPassword = Boolean(env.SMTP_PASSWORD);
    if (!host || !from || !Number.isInteger(port) || port < 1 || port > 65535) {
      throw new ApiError(503, "Email delivery is not configured.");
    }
    if (hasUser !== hasPassword) {
      throw new ApiError(503, "Both SMTP_USER and SMTP_PASSWORD must be configured together.");
    }

    return createTransport({
      host,
      port,
      secure: String(env.SMTP_SECURE).toLowerCase() === "true",
      ...(env.SMTP_USER && env.SMTP_PASSWORD
        ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } }
        : {}),
    });
  }

  function createActionUrl(parameter, token) {
    let url;
    try {
      url = new URL(env.FRONTEND_BASE_URL ?? "http://localhost:5173");
    } catch {
      throw new ApiError(503, "Frontend URL is not configured correctly.");
    }
    if (
      url.protocol !== "https:" &&
      !["localhost", "127.0.0.1", "::1"].includes(url.hostname)
    ) {
      throw new ApiError(503, "Email action links require an HTTPS frontend URL.");
    }
    url.searchParams.set(parameter, token);
    return url.toString();
  }

  async function sendEmailVerification({ email, name, token }) {
    const verificationUrl = createActionUrl("emailVerificationToken", token);
    const safeName = escapeHtml(name);
    await getTransport().sendMail({
      from: env.SMTP_FROM,
      to: email,
      subject: "Verify your Gatherly email address",
      text: `Hello ${name},\n\nVerify your updated email address:\n${verificationUrl}`,
      html: `<p>Hello ${safeName},</p><p><a href="${escapeHtml(verificationUrl)}">Verify your email address</a></p>`,
    });
  }

  async function sendAccountSetupEmail({ email, name, token }) {
    const setupUrl = createActionUrl("accountSetupToken", token);
    const safeName = escapeHtml(name);
    await getTransport().sendMail({
      from: env.SMTP_FROM,
      to: email,
      subject: "Set up your Gatherly account",
      text: `Hello ${name},\n\nSet up your account using this one-time link:\n${setupUrl}`,
      html: `<p>Hello ${safeName},</p><p><a href="${escapeHtml(setupUrl)}">Set up your account</a></p>`,
    });
  }

  async function sendNotificationEmail({ email, name, title, message }) {
    const safeName = escapeHtml(name);
    const safeTitle = escapeHtml(title);
    const safeMessage = escapeHtml(message);
    await getTransport().sendMail({
      from: env.SMTP_FROM,
      to: email,
      subject: title,
      text: `Hello ${name},\n\n${title}\n\n${message}`,
      html: `<p>Hello ${safeName},</p><h2>${safeTitle}</h2><p>${safeMessage}</p>`,
    });
  }

  return {
    sendAccountSetupEmail,
    sendEmailVerification,
    sendNotificationEmail,
  };
}

module.exports = { createEmailService };
