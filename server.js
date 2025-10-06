const express = require("express");
const { MongoClient } = require("mongodb");
const dotenv = require("dotenv");
const path = require("path");


dotenv.config();
const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, "public"))); // Serve frontend

// MongoDB Connection
let db;
const client = new MongoClient(process.env.MONGO_URI);
client
  .connect()
  .then(() => {
    db = client.db(process.env.DB_NAME);
    console.log("✅ MongoDB Connected");
  })
  .catch((err) => console.error("❌ MongoDB Connection Error:", err));

console.log("MONGO_URI:", process.env.MONGO_URI); // Debug

// Chat Route
app.post("/chat", async (req, res) => {
  try {
    const { userId = "guest", message } = req.body;
    if (!message) return res.status(400).json({ error: "Message required" });

    const chatCol = db.collection("conversations");
    await chatCol.insertOne({
      userId,
      role: "user",
      text: message,
      ts: new Date(),
    });

    // ✅ Debug: log LLaMA URL
    console.log("Calling LLaMA server at:", process.env.MODEL_URL);
    // Call LLaMA model
    let data;
    try {
      const response = await fetch(process.env.MODEL_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: message,
          max_tokens: 200,
          temperature: 0.7,
        }),
      });

      if (!response.ok) {
        throw new Error(`Model server returned status ${response.status}`);
      }

      data = await response.json();
    } catch (err) {
      console.error("Chat error:", err);
      return res
        .status(500)
        .json({ reply: "Model server is not available. Try again later." });
    }

    const replyText =
      data.text || data.choices?.[0]?.text || "No reply from model";

    await chatCol.insertOne({
      userId,
      role: "assistant",
      text: replyText,
      ts: new Date(),
    });

    res.json({ reply: replyText });
  } catch (err) {
    console.error("Chat error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Start the server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () =>
  console.log(`🚀 Server running at http://localhost:${PORT}`)
);
