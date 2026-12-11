const { startServer } = require("./src/server");

startServer().catch((error) => {
  console.error("Failed to start server:", error);
  process.exitCode = 1;
});