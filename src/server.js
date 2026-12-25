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

// Accept only the four exact files for this album during the initial import.
const albumDigests = new Map([
  ["1.webp", "d25edd6d31e209061406f7b6a7ac28aeb88ba250708ab0270d26e0090b0b2a12"],
  ["2.webp", "f56b534beba6ff272f310fb1cef3b3bd98c72e271c584adf686d7fe767b264d3"],
  ["3.webp", "fb85a46287f5ca357338a8ea3bb25ab355800e7b1c6dc1477bc97e83568a4dbf"],
  ["4.webp", "af08f3ce8d423f5ee4070a6a3c017fbe66182b3f1a0803dae33c478cdbb36587"],
]);
app.put("/noel/ky-niem/:file", express.raw({ type: "image/webp", limit: "450kb" }), async (req, res) => {
  const expected = albumDigests.get(req.params.file);
  if (!expected || !Buffer.isBuffer(req.body)) return res.sendStatus(400);
  const digest = require("node:crypto").createHash("sha256").update(req.body).digest("hex");
  if (digest !== expected) return res.sendStatus(403);
  await mongoose.connection.collection("noelPhotos").updateOne(
    { _id: req.params.file },
    { $setOnInsert: { data: req.body } },
    { upsert: true },
  );
  res.sendStatus(204);
});

app.get("/noel/ky-niem/:file", async (req, res) => {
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
