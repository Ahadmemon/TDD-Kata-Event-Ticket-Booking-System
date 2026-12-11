require("dotenv").config();

function getConfig(env = process.env) {
  const port = Number(env.PORT ?? 3000);
  const jwtSecret = env.JWT_SECRET;
  const mongoUri = typeof env.MONGO_URI === "string" ? env.MONGO_URI.trim() : "";

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }

  if (
    typeof jwtSecret !== "string" ||
    Buffer.byteLength(jwtSecret, "utf8") < 32
  ) {
    throw new Error("JWT_SECRET must be set to a random value of at least 32 bytes.");
  }

  if (!mongoUri) {
    throw new Error("MONGO_URI must be set before starting the server.");
  }

  const corsOrigins = String(env.CORS_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return { corsOrigins, jwtSecret, mongoUri, port };
}

module.exports = { getConfig };
