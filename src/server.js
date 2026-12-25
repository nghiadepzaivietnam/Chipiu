const path = require("path");
const express = require("express");
const morgan = require("morgan");
const cors = require("cors");
const mongoose = require("mongoose");
const dotenv = require("dotenv");
const User = require("./models/User");
const AiChatHistory = require("./models/AiChatHistory");
const CounterConfig = require("./models/CounterConfig");
const Journey = require("./models/Journey");
const PeriodTracker = require("./models/PeriodTracker");
const MoodMap = require("./models/MoodMap");
const WaterReminder = require("./models/WaterReminder");
const { userContext } = require("./middleware/userContext");
const { migrateToSharedUser, SHARED_USER_ID } = require("./lib/migrateSharedUserData");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;
const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27017/hdha";

mongoose
  .connect(MONGO_URI)
  .then(async () => {
    console.log("MongoDB connected");
    await Promise.all([
      User.syncIndexes(),
      AiChatHistory.syncIndexes(),
      CounterConfig.syncIndexes(),
      Journey.syncIndexes(),
      PeriodTracker.syncIndexes(),
      MoodMap.syncIndexes(),
      WaterReminder.syncIndexes(),
    ]).catch((err) => {
      console.error("Index sync warning:", err.message || err);
    });
    await migrateToSharedUser()
      .then(() => {
        console.log(`Shared sync ready for userId: ${SHARED_USER_ID}`);
      })
      .catch((err) => {
        console.error("Shared sync warning:", err.message || err);
      });
  })
  .catch((err) => console.error("Mongo error:", err));

app.use(cors());
app.use(express.json());
app.use(morgan("dev"));
app.use("/api", userContext);
app.use("/api", (req, _res, next) => {
  User.updateOne(
    { userId: req.userId || "default" },
    { $set: { lastSeenAt: new Date() }, $setOnInsert: { userId: req.userId || "default" } },
    { upsert: true }
  ).catch(() => {});
  next();
});

app.use("/uploads", express.static(path.join(__dirname, "../uploads")));
app.use(express.static(path.join(__dirname, "../public")));

// Only this exact letter can be imported during the initial rollout.
app.put("/noel/ky-niem/thu-2027.json", async (req, res) => {
  if (!req.is("application/json") || !req.body) return res.sendStatus(400);
  const digest = require("node:crypto").createHash("sha256").update(JSON.stringify(req.body)).digest("hex");
  if (digest !== "229a9828f14fe6ad8cfe2f91f5f8d4ae493be65bb3fad6f31a5273c6d742381b") {
    return res.sendStatus(403);
  }
  await mongoose.connection.collection("noelLetters").updateOne(
    { _id: "2027" },
    { $setOnInsert: req.body },
    { upsert: true },
  );
  res.sendStatus(204);
});

app.get("/noel/ky-niem/thu-2027.json", async (req, res) => {
  res.removeHeader("Access-Control-Allow-Origin");
  res.set({
    "Cache-Control": "private, no-store",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Robots-Tag": "noindex",
  });
  if (req.get("Sec-Fetch-Mode") === "navigate") return res.redirect("/noel/");
  const letter = await mongoose.connection.collection("noelLetters").findOne(
    { _id: "2027" },
    { projection: { _id: 0, recipient: 1, wish: 1, signature: 1 } },
  );
  if (!letter) return res.sendStatus(404);
  res.json(letter);
});

app.get("/noel/ky-niem/:file", async (req, res) => {
  res.removeHeader("Access-Control-Allow-Origin");
  if (!/^[1-4]\.webp$/.test(req.params.file)) return res.sendStatus(404);
  const photo = await mongoose.connection.collection("noelPhotos").findOne({ _id: req.params.file });
  if (!photo) return res.sendStatus(404);
  res.set({
    "Cache-Control": "private, max-age=86400",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Robots-Tag": "noindex",
  });
  res.type("image/webp").send(photo.data.buffer);
});

app.use("/api/moments", require("./routes/moments"));
app.use("/api/status", require("./routes/status"));
app.use("/api/counter-bg", require("./routes/counterBackground"));
app.use("/api/counter-config", require("./routes/counterConfig"));
app.use("/api/period", require("./routes/period"));
app.use("/api/period-ai", require("./routes/periodAi"));
app.use("/api/ai-chat", require("./routes/aiChat"));
app.use("/api/journey", require("./routes/journey"));
app.use("/api/mood-map", require("./routes/moodMap"));
app.use("/api/water-reminder", require("./routes/waterReminder"));
app.use("/api/mail", require("./routes/mail"));

app.get(/^\/(?!api|uploads).*/, (_req, res) => {
  res.sendFile(path.join(__dirname, "../public/index.html"));
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
