const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.API_KEY || "Sidhu@lechu22";

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Default weather location (can also be updated live from the dashboard UI)
let weatherConfig = {
  city: process.env.WEATHER_CITY || "Bengaluru",
  latitude: Number(process.env.WEATHER_LAT) || 12.9716,
  longitude: Number(process.env.WEATHER_LON) || 77.5946
};

let weatherCache = {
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
    city: weatherConfig.city,
    updatedAt: null
  };
}

let latestReading = createEmptyReading();
const history = []; // Keeps up to 60 recent samples

// Fetches online temperature & humidity ONLY when called by an incoming IoT reading
async function getOnlineWeather() {
  const now = Date.now();
  if (
    weatherCache.tempC !== null &&
    weatherCache.humidity !== null &&
    now - weatherCache.fetchedAt < 60000
  ) {
    return weatherCache;
  }

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${weatherConfig.latitude}` +
      `&longitude=${weatherConfig.longitude}` +
      `&current=temperature_2m,relative_humidity_2m`;

    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();

    if (data && data.current) {
      weatherCache = {
        tempC: Number(data.current.temperature_2m),
        humidity: Number(data.current.relative_humidity_2m),
        fetchedAt: now
      };
    }
  } catch (err) {
    console.error("Weather fetch error:", err.message);
  }

  return weatherCache;
}

// Endpoint for bridge.py to push live STM32 sensor packets
app.post("/api/readings", async (req, res) => {
  const key = req.headers["x-api-key"];
  if (key !== API_KEY) {
    return res.status(401).json({ error: "Invalid API key" });
  }

  const { finger, spo2, hr, red, ir } = req.body;
  const now = new Date();

  // Fetch online temperature & humidity ONLY because the IoT board just sent data
  const weather = await getOnlineWeather();

  latestReading = {
    finger: Boolean(finger),
    spo2: finger && spo2 !== null && spo2 !== undefined ? Number(spo2) : null,
    hr: finger && hr !== null && hr !== undefined ? Number(hr) : null,
    red: Number(red) || 0,
    ir: Number(ir) || 0,
    tempC: weather.tempC,
    humidity: weather.humidity,
    city: weatherConfig.city,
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

// Endpoint to change the online weather city directly from the web dashboard
app.post("/api/location", async (req, res) => {
  const cityQuery = String(req.body.city || "").trim();
  if (!cityQuery) {
    return res.status(400).json({ error: "City name is required" });
  }

  try {
    const geoUrl =
      `https://geocoding-api.open-meteo.com/v1/search` +
      `?name=${encodeURIComponent(cityQuery)}&count=1&language=en&format=json`;
    const geoRes = await fetch(geoUrl);
    const geoData = await geoRes.json();

    if (!geoData.results || geoData.results.length === 0) {
      return res.status(404).json({ error: "City not found" });
    }

    const match = geoData.results[0];
    weatherConfig = {
      city: match.name,
      latitude: match.latitude,
      longitude: match.longitude
    };
    weatherCache.fetchedAt = 0;
    latestReading.city = match.name;

    res.json({ ok: true, city: match.name });
  } catch (err) {
    res.status(500).json({ error: "Failed to resolve city" });
  }
});

// Endpoint for the Reset button to clear all stored values
app.post("/api/reset", (req, res) => {
  latestReading = createEmptyReading();
  history.length = 0;
  weatherCache = { tempC: null, humidity: null, fetchedAt: 0 };
  res.json({ ok: true });
});

// Public endpoint polled every second by the web dashboard
app.get("/api/latest", (req, res) => {
  res.json({
    latest: latestReading,
    history,
    city: weatherConfig.city
  });
});

app.listen(PORT, () => {
  console.log(`Pulse Oximeter server running on port ${PORT}`);
});