const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.API_KEY || "Sidhu@lechu22";

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function createEmptyReading() {
  return {
    finger: false,
    spo2: null,
    hr: null,
    red: 0,
    ir: 0,
    updatedAt: null
  };
}

let latestReading = createEmptyReading();
const history = []; // Stores up to 60 recent samples

// Endpoint for bridge.py to push new STM32 sensor readings
app.post("/api/readings", (req, res) => {
  const key = req.headers["x-api-key"];
  if (key !== API_KEY) {
    return res.status(401).json({ error: "Invalid API key" });
  }

  const { finger, spo2, hr, red, ir } = req.body;
  const now = new Date();

  latestReading = {
    finger: Boolean(finger),
    spo2: finger && spo2 !== null && spo2 !== undefined ? Number(spo2) : null,
    hr: finger && hr !== null && hr !== undefined ? Number(hr) : null,
    red: Number(red) || 0,
    ir: Number(ir) || 0,
    updatedAt: now.toISOString()
  };

  history.push({
    time: now.toLocaleTimeString([], {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    }),
    spo2: latestReading.spo2,
    hr: latestReading.hr,
    ir: latestReading.ir,
    red: latestReading.red
  });

  if (history.length > 60) {
    history.shift();
  }

  res.json({ ok: true });
});

// Endpoint for the dashboard Reset button to clear all stored values
app.post("/api/reset", (req, res) => {
  latestReading = createEmptyReading();
  history.length = 0;
  res.json({ ok: true });
});

// Public endpoint polled by the web dashboard every second
app.get("/api/latest", (req, res) => {
  res.json({
    latest: latestReading,
    history
  });
});

app.listen(PORT, () => {
  console.log(`Pulse Oximeter server running on port ${PORT}`);
});