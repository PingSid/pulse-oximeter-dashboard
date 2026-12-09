const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.API_KEY || "Sidhu@lechu22";

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

let latestReading = {
  finger: false,
  spo2: null,
  hr: null,
  red: 0,
  ir: 0,
  updatedAt: null
};

const history = []; // Keeps last 60 valid readings for the live graph

// Endpoint for your USB bridge to push new sensor readings
app.post("/api/readings", (req, res) => {
  const key = req.headers["x-api-key"];
  if (key !== API_KEY) {
    return res.status(401).json({ error: "Invalid API key" });
  }

  const { finger, spo2, hr, red, ir } = req.body;
  const now = new Date().toISOString();

  latestReading = {
    finger: Boolean(finger),
    spo2: spo2 !== null && spo2 !== undefined ? Number(spo2) : null,
    hr: hr !== null && hr !== undefined ? Number(hr) : null,
    red: Number(red) || 0,
    ir: Number(ir) || 0,
    updatedAt: now
  };

  if (latestReading.finger && (latestReading.spo2 || latestReading.hr)) {
    history.push({
      time: new Date().toLocaleTimeString([], { hour12: false }),
      spo2: latestReading.spo2,
      hr: latestReading.hr
    });
    if (history.length > 60) history.shift();
  }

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