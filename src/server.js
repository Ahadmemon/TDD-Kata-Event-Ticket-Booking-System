require("dotenv").config();

const { createApp } = require("./app");
const { connectToDatabase } = require("./config/database");

async function startServer() {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET must be set before starting the server.");
  }

  await connectToDatabase();

  const port = Number(process.env.PORT) || 3000;
  const app = createApp();
  return app.listen(port, () => {
    console.log(`Server listening on port ${port}`);
  });
}

module.exports = { startServer };
