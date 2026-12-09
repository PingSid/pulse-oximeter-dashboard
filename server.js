const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.API_KEY || "Sidhu@lechu22";

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Fixed coordinates for Gokulam, Mysuru
const LATITUDE = 12.3334;
const LONGITUDE = 76.6283;

let ambientCache = {
  tempC: null,
  humidity: null,
  fetchedAt: 0
};

function createEmptyReading() {
  return {
    finger: false,
    spo2: null,
    hr: null,
    red: 0,
    ir: 0,
    tempC: null,
    humidity: null,
    updatedAt: null
  };
}

let latestReading = createEmptyReading();
const history = []; // Keeps up to 60 recent samples

async function getAmbientValues() {
  const now = Date.now();
  if (
    ambientCache.tempC !== null &&
    ambientCache.humidity !== null &&
    now - ambientCache.fetchedAt < 60000
  ) {
    return ambientCache;
  }

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${LATITUDE}` +
      `&longitude=${LONGITUDE}` +
      `&current=temperature_2m,relative_humidity_2m`;

    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();

    if (data && data.current) {
      ambientCache = {
        tempC: Number(data.current.temperature_2m),
        humidity: Number(data.current.relative_humidity_2m),
        fetchedAt: now
      };
    }
  } catch (err) {
    console.error("Ambient fetch error:", err.message);
  }

  return ambientCache;
}

// Endpoint for bridge.py to push incoming STM32 sensor packets
app.post("/api/readings", async (req, res) => {
  const key = req.headers["x-api-key"];
  if (key !== API_KEY) {
    return res.status(401).json({ error: "Invalid API key" });
  }

  const { finger, spo2, hr, red, ir } = req.body;
  const now = new Date();

  // Only sync temperature & humidity while live packets arrive from the board
  const ambient = await getAmbientValues();

  latestReading = {
    finger: Boolean(finger),
    spo2: finger && spo2 !== null && spo2 !== undefined ? Number(spo2) : null,
    hr: finger && hr !== null && hr !== undefined ? Number(hr) : null,
    red: Number(red) || 0,
    ir: Number(ir) || 0,
    tempC: ambient.tempC,
    humidity: ambient.humidity,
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
    red: latestReading.red,
    tempC: latestReading.tempC,
    humidity: latestReading.humidity
  });

  if (history.length > 60) {
    history.shift();
  }

  res.json({ ok: true });
});

// Endpoint for the Reset button to clear all stored values
app.post("/api/reset", (req, res) => {
  latestReading = createEmptyReading();
  history.length = 0;
  ambientCache = { tempC: null, humidity: null, fetchedAt: 0 };
  res.json({ ok: true });
});

// Public endpoint polled every second by the dashboard
app.get("/api/latest", (req, res) => {
  res.json({
    latest: latestReading,
    history
  });
});

app.listen(PORT, () => {
  console.log(`Telemetry server running on port ${PORT}`);
});