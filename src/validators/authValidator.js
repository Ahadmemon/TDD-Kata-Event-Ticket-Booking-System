const ApiError = require("../utils/ApiError");
const { EMAIL_PATTERN } = require("../utils/validation");
const MAX_NAME_LENGTH = 100;
const MAX_EMAIL_LENGTH = 254;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72;

function getRegistrationInput(body = {}) {
  const input =
    body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const email =
    typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = input.password;
  const errors = [];

  if (!name || name.length > MAX_NAME_LENGTH) {
    errors.push(`Name is required and must be at most ${MAX_NAME_LENGTH} characters.`);
  }

  if (email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    errors.push("A valid email address is required.");
  }

  if (
    typeof password !== "string" ||
    password.length < MIN_PASSWORD_LENGTH ||
    Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES
  ) {
    errors.push("Password must be 8 to 72 bytes long.");
  }

  if (errors.length > 0) {
    throw new ApiError(
      400,
      "Name, a valid email, and a password of at least 8 characters are required.",
      errors,
    );
  }

  return { name, email, password };
}

function getLoginInput(body = {}) {
  const input =
    body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const email =
    typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = input.password;
  const errors = [];

  if (email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    errors.push("A valid email address is required.");
  }

  if (
    typeof password !== "string" ||
    password.length === 0 ||
    Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES
  ) {
    errors.push("A password of at most 72 bytes is required.");
  }

  if (errors.length > 0) {
    throw new ApiError(400, "A valid email and password are required.", errors);
  }

  return { email, password };
}

module.exports = { getLoginInput, getRegistrationInput };
