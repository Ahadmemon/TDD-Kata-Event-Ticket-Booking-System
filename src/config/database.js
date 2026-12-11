const mongoose = require("mongoose");

async function connectToDatabase(uri = process.env.MONGO_URI) {
  if (!uri) {
    throw new Error("MONGO_URI must be set before starting the server.");
  }

  await mongoose.connect(uri);
}

module.exports = { connectToDatabase };
