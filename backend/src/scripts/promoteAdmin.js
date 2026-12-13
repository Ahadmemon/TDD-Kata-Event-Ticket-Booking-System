const mongoose = require("mongoose");
const { getConfig } = require("../config/config");
const { connectToDatabase } = require("../config/database");
const UserModel = require("../models/User");
const { promoteUserToAdmin } = require("../services/adminProvisioningService");

async function main(email) {
  const config = getConfig();

  try {
    await connectToDatabase(config.mongoUri);
    await promoteUserToAdmin(email, UserModel);
    console.log("The account is now the single event administrator.");
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

if (require.main === module) {
  main(process.argv[2]).catch((error) => {
    console.error("Admin promotion failed:", error.message);
    process.exitCode = 1;
  });
}

module.exports = { main };
