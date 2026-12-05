const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const pgSession = require("connect-pg-simple")(session);
const bcrypt = require("bcryptjs");
const path = require("path");
require("dotenv").config();

const pool = require("./db");
const app = express();

const PORT = process.env.PORT || 3000;
const isProduction = process.env.NODE_ENV === "production";

if (!process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET is required");
}

app.set("trust proxy", 1);

app.use(helmet({
  contentSecurityPolicy: false
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
  store: new pgSession({
    pool,
    tableName: "session",
    createTableIfMissing: true
  }),
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    maxAge: 1000 * 60 * 60 * 8
  }
}));

function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) {
    return next();
  }

  res.redirect("/admin-login.html");
}

// Admin login page
app.get("/admin-login", (req, res) => {
  if (req.session.isAdmin) {
    return res.redirect("/admin");
  }

  res.sendFile(path.join(__dirname, "public", "admin-login.html"));
});

// Admin login authentication
app.post("/api/admin/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (
      !username ||
      !password ||
      !process.env.ADMIN_USERNAME ||
      !process.env.ADMIN_PASSWORD_HASH
    ) {
      return res.status(400).json({
        error: "Login details are required."
      });
    }

    const validUsername =
      username === process.env.ADMIN_USERNAME;

    const validPassword = await bcrypt.compare(
      password,
      process.env.ADMIN_PASSWORD_HASH
    );

    if (!validUsername || !validPassword) {
      return res.status(401).json({
        error: "Incorrect username or password."
      });
    }

    req.session.regenerate((err) => {
      if (err) {
        return res.status(500).json({
          error: "Unable to start admin session."
        });
      }

      req.session.isAdmin = true;

      req.session.save((saveError) => {
        if (saveError) {
          return res.status(500).json({
            error: "Unable to save admin session."
          });
        }

        res.json({ success: true });
      });
    });

  } catch (error) {
    console.error("Admin login error:", error);
    res.status(500).json({
      error: "Something went wrong."
    });
  }
});

// Protected admin dashboard
app.get("/admin", requireAdmin, (req, res) => {
  res.sendFile(path.join(__dirname, "public", "admin.html"));
});

// Prevent direct access to the old unprotected dashboard file
app.get("/admin.html", (req, res) => {
  res.redirect("/admin");
});

// Admin logout
app.post("/api/admin/logout", requireAdmin, (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("connect.sid");
    res.json({ success: true });
  });
});

// Store health check
app.get("/api/health", (req, res) => {
  res.json({ status: "SWAG THEORY server is running" });
});

// Public website files
app.use(express.static(path.join(__dirname, "public")));

// Homepage
app.get("/", (req, res) => {
  
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`SWAG THEORY running on port ${PORT}`);
});
