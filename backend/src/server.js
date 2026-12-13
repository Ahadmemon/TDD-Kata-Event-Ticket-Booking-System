const { createApp } = require("./app");
const { connectToDatabase } = require("./config/database");
const { getConfig } = require("./config/config");

async function startServer() {
  const config = getConfig();
  await connectToDatabase(config.mongoUri);

  const app = createApp({
    jwtSecret: config.jwtSecret,
    corsOrigins: config.corsOrigins,
    defaultEventCurrency: config.defaultEventCurrency,
    maxPasswordResets: config.maxPasswordResets,
  });
  return app.listen(config.port, () => {
    console.log(`Server listening on port ${config.port}`);
  });
}

module.exports = { startServer };

if (require.main === module) {
  startServer().catch((error) => {
    console.error("Failed to start server:", error.message);
    process.exitCode = 1;
  });
}
