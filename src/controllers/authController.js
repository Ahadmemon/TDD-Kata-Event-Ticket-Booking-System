const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_ROUNDS = 12;

function createToken(user, jwtSecret) {
  return jwt.sign(
    { sub: String(user._id ?? user.id), role: user.role ?? "user" },
    jwtSecret,
    { expiresIn: "1h" },
  );
}

function publicUser(user) {
  return {
    id: String(user._id ?? user.id),
    name: user.name,
    email: user.email,
    role: user.role ?? "user",
  };
}

function createAuthController({ UserModel, jwtSecret }) {
  async function register(req, res) {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const email =
      typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = req.body.password;

    if (!name || !EMAIL_PATTERN.test(email) || typeof password !== "string" || password.length < 8) {
      return res.status(400).json({
        message: "Name, a valid email, and a password of at least 8 characters are required.",
      });
    }

    const existingUser = await UserModel.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ message: "An account with this email already exists." });
    }

    const hashedPassword = await bcrypt.hash(password, PASSWORD_ROUNDS);
    const user = await UserModel.create({ name, email, password: hashedPassword });
    const token = createToken(user, jwtSecret);

    return res.status(201).json({ user: publicUser(user), token });
  }

  async function login(req, res) {
    const email =
      typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = req.body.password;

    if (!EMAIL_PATTERN.test(email) || typeof password !== "string" || !password) {
      return res.status(400).json({ message: "A valid email and password are required." });
    }

    const user = await UserModel.findOne({ email }).select("+password");
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    const token = createToken(user, jwtSecret);
    return res.status(200).json({ user: publicUser(user), token });
  }

  return { register, login };
}

module.exports = { createAuthController };
