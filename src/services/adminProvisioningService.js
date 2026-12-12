const { EMAIL_PATTERN } = require("../utils/validation");

async function promoteUserToAdmin(email, UserModel) {
  const normalizedEmail =
    typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!EMAIL_PATTERN.test(normalizedEmail)) {
    throw new Error("A valid user email address is required.");
  }

  const user = await UserModel.findOneAndUpdate(
    { email: normalizedEmail },
    { $set: { role: "admin" } },
    { new: true, runValidators: true },
  ).select("_id");

  if (!user) {
    throw new Error("No account was found for that email address.");
  }
  return user;
}

module.exports = { promoteUserToAdmin };
