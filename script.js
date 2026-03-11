// ---------------- CONFIG ----------------
const WEATHER_API_KEY = "a9a9b77d4977434084d190211250911";
const GOOGLE_API_KEY = "AIzaSyCDVMVdjdGpq868AjOp-ffo4v1AUCpU2OQ";
const OPENAI_API_KEY = "sk-proj-xxx"; // Replace with your OpenAI Key

// ---------------- ELEMENTS ----------------
const locationInput = document.getElementById("locationInput");
const btnSearch = document.getElementById("btnSearch");
const btnDetect = document.getElementById("btnDetect");
const forecastEl = document.getElementById("forecast");
const hourlyCanvas = document.getElementById("hourlyChart");
const hourlySection = document.getElementById("hourlySection");
const cityNameEl = document.getElementById("cityName");
const condTextEl = document.getElementById("condText");
const tempEl = document.getElementById("temp");
const humidityEl = document.getElementById("humidity");
const windEl = document.getElementById("wind");
const precipEl = document.getElementById("precip");
const aqiEl = document.getElementById("aqi");
const weatherIconEl = document.getElementById("weatherIcon");
const stickmanWrap = document.getElementById("stickmanWrap");
const errorMsg = document.getElementById("errorMsg");
let hourlyChart = null;

// ---------------- UTILITIES ----------------
function showError(msg) {
  errorMsg.textContent = msg;
  errorMsg.classList.remove("hidden");
}
function hideError() {
  errorMsg.classList.add("hidden");
}

// ---------------- GOOGLE GEOCODING ----------------
async function resolveCityToCoords(city) {
  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(city)}&key=${GOOGLE_API_KEY}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.results?.length) {
      const loc = data.results[0].geometry.location;
      return `${loc.lat},${loc.lng}`;
    }
  } catch (e) {
    console.warn("Google Geocode failed:", e);
  }
  return city;
}

// ---------------- WEATHER API ----------------
async function fetchWeather(q) {
  try {
    const url = `https://api.weatherapi.com/v1/forecast.json?key=${WEATHER_API_KEY}&q=${encodeURIComponent(q)}&days=5&aqi=yes`;
    const res = await fetch(url);
    const data = await res.json();

    if (!data || data.error) {
      showError("Couldn't find weather for that location.");
      console.log(data);
      return;
    }

    renderWeather(data);
  } catch (e) {
    console.error(e);
    showError("Failed to fetch weather data.");
  }
}

// ---------------- RENDER WEATHER ----------------
function renderWeather(data) {
  hideError();
  const cur = data.current, loc = data.location;

  cityNameEl.textContent = `${loc.name}, ${loc.region}`;
  condTextEl.textContent = cur.condition.text;
  tempEl.textContent = `${cur.temp_c}°C`;
  humidityEl.textContent = `💧 ${cur.humidity}%`;
  windEl.textContent = `🌬️ ${cur.wind_kph} kph`;
  precipEl.textContent = `☂️ ${cur.precip_mm} mm`;
  weatherIconEl.src = `https:${cur.condition.icon}`;
  aqiEl.textContent = `🌫️ AQI: ${cur.air_quality?.["pm2_5"]?.toFixed(0) || "--"}`;
  aqiEl.classList.remove("hidden");

  const category = detectWeatherCategory(cur.condition.text, cur.is_day);
  updateBackground(category);
  stickmanWrap.innerHTML = getStickmanSVG(category);

  renderForecast(data.forecast.forecastday);
  renderHourly(data.forecast.forecastday[0].hour);

  askAI(`The weather in ${loc.name} is ${cur.condition.text}, temperature ${cur.temp_c}°C. Give a short, friendly tip.`);
}

// ---------------- CATEGORY DETECTION ----------------
function detectWeatherCategory(text, isDay) {
  text = text.toLowerCase();
  if (text.includes("thunder") || text.includes("storm")) return "storm";
  if (text.includes("rain") || text.includes("drizzle")) return "rain";
  if (text.includes("snow") || text.includes("sleet")) return "snow";
  if (text.includes("cloud") || text.includes("overcast")) return "cloud";
  return isDay ? "sunny" : "night";
}

// ---------------- BACKGROUND ----------------
function updateBackground(category) {
  const bg = document.getElementById("gradient");
  const bgMap = {
    sunny: "linear-gradient(135deg,#FFD54F,#FFB74D)",
    rain: "linear-gradient(135deg,#4A90E2,#5563DE)",
    storm: "linear-gradient(135deg,#283E51,#485563)",
    cloud: "linear-gradient(135deg,#90A4AE,#B0BEC5)",
    snow: "linear-gradient(135deg,#A1C4FD,#C2E9FB)",
    night: "linear-gradient(135deg,#0F2027,#203A43,#2C5364)",
  };
  bg.style.background = bgMap[category] || bgMap.sunny;
}

// ---------------- FORECAST (Expandable Future Prediction) ----------------
function renderForecast(days) {
  forecastEl.innerHTML = "";

  if (!days || days.length === 0) {
    forecastEl.innerHTML = "<p style='text-align:center;opacity:0.8;'>No forecast data available.</p>";
    return;
  }

  days.forEach((d) => {
    const date = new Date(d.date);
    const dayName = date.toLocaleDateString("en-US", { weekday: "short" });
    const card = document.createElement("div");
    card.className = "forecast-card";

    card.innerHTML = `
      <div style="font-weight:600;">${dayName}</div>
      <img src="https:${d.day.condition.icon}" alt="${d.day.condition.text}" />
      <div style="font-size:20px; font-weight:700;">${Math.round(d.day.avgtemp_c)}°C</div>
      <div style="font-size:13px; opacity:0.85;">${d.day.condition.text}</div>
      <div class="details hidden" style="font-size:12px; margin-top:6px; opacity:0.7;">
        🌡️ Min: ${Math.round(d.day.mintemp_c)}°C | Max: ${Math.round(d.day.maxtemp_c)}°C <br>
        💧 Humidity: ${d.day.avghumidity}% | 🌬️ Wind: ${d.day.maxwind_kph} kph <br>
        ☀️ Sunrise: ${d.astro.sunrise} | 🌙 Sunset: ${d.astro.sunset}
      </div>
    `;

    // Click to toggle details
    card.addEventListener("click", () => {
      const details = card.querySelector(".details");
      details.classList.toggle("hidden");
    });

    forecastEl.appendChild(card);
  });
}

// ---------------- HOURLY CHART ----------------
function renderHourly(hours) {
  const labels = hours.map((h) => new Date(h.time).getHours() + ":00");
  const temps = hours.map((h) => h.temp_c);
  if (hourlyChart) hourlyChart.destroy();
  hourlyChart = new Chart(hourlyCanvas, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Temperature °C",
          data: temps,
          fill: true,
          borderColor: "#fff",
          backgroundColor: "rgba(255,255,255,0.1)",
          tension: 0.4,
        },
      ],
    },
    options: {
      plugins: { legend: { display: false } },
      scales: {
        y: { ticks: { color: "#fff" }, grid: { color: "rgba(255,255,255,0.1)" } },
        x: { ticks: { color: "#fff" }, grid: { color: "rgba(255,255,255,0.1)" } },
      },
    },
  });
  hourlySection.classList.remove("hidden");
}

// ---------------- STICKMAN SVG ANIMATIONS ----------------
function getStickmanSVG(cat) {
  const base = `<circle cx="60" cy="40" r="10" fill="#fff"/><line x1="60" y1="50" x2="60" y2="130" stroke="#fff" stroke-width="4"/>`;
  switch (cat) {
    case "rain":
      return `<svg width="120" height="160">${base}<path d="M30 60 Q60 30 90 60 Z" fill="none" stroke="#fff" stroke-width="3">
        <animateTransform attributeName="transform" type="rotate" values="3;-3;3" dur="2s" repeatCount="indefinite"/></path></svg>`;
    case "snow":
      return `<svg width="120" height="160">${base}<text x="50" y="110" font-size="20" fill="#fff">❄️</text>
        <animateTransform attributeName="transform" type="translate" values="0;3;0;-3;0" dur="1s" repeatCount="indefinite"/></svg>`;
    case "storm":
      return `<svg width="120" height="160">${base}<polygon points="60,60 75,60 60,95 80,95 65,130" fill="#fff">
        <animate attributeName="opacity" values="1;0;1" dur="0.6s" repeatCount="indefinite"/></polygon></svg>`;
    case "cloud":
      return `<svg width="120" height="160">${base}<ellipse cx="60" cy="60" rx="30" ry="10" fill="#fff">
        <animateTransform attributeName="transform" type="translate" values="0;3;0;-3;0" dur="4s" repeatCount="indefinite"/></ellipse></svg>`;
    case "night":
      return `<svg width="120" height="160">${base}<circle cx="85" cy="25" r="6" fill="#fff" opacity="0.8">
        <animate attributeName="opacity" values="0.3;0.8;0.3" dur="3s" repeatCount="indefinite"/></circle></svg>`;
    default:
      return `<svg width="120" height="160">${base}<circle cx="90" cy="40" r="4" fill="#7fd3ff">
        <animate attributeName="cy" values="40;55;40" dur="1s" repeatCount="indefinite"/></circle></svg>`;
  }
}

// ---------------- AI ASSISTANT ----------------
async function askAI(prompt) {
  if (!OPENAI_API_KEY) return;
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: "You are a friendly, helpful weather assistant named Weather Buddy." },
          { role: "user", content: prompt },
        ],
        max_tokens: 100,
      }),
    });
    const data = await res.json();
    const reply = data.choices?.[0]?.message?.content || "Stay safe and hydrated!";
    speak(reply);
    showChatBubble(reply);
  } catch (e) {
    console.warn("AI failed:", e);
  }
}

// ---------------- SPEECH OUTPUT ----------------
function speak(text) {
  const msg = new SpeechSynthesisUtterance(text);
  msg.lang = "en-IN";
  window.speechSynthesis.speak(msg);
}

// ---------------- CHAT BUBBLE ----------------
function showChatBubble(message) {
  let bubble = document.getElementById("chatBubble");
  if (!bubble) {
    bubble = document.createElement("div");
    bubble.id = "chatBubble";
    bubble.style.cssText = `
      position: fixed; bottom: 20px; right: 20px; background: rgba(255,255,255,0.15);
      color: #fff; padding: 12px 16px; border-radius: 16px; max-width: 240px;
      backdrop-filter: blur(10px); font-size: 14px; box-shadow: 0 4px 10px rgba(0,0,0,0.3);
    `;
    document.body.appendChild(bubble);
  }
  bubble.textContent = message;
  bubble.classList.add("show");
  setTimeout(() => bubble.classList.remove("show"), 8000);
}

// ---------------- EVENTS ----------------
btnSearch.addEventListener("click", async () => {
  const city = locationInput.value.trim();
  if (!city) return showError("Enter a city name.");
  const q = await resolveCityToCoords(city);
  fetchWeather(q);
});

btnDetect.addEventListener("click", () => {
  if (!navigator.geolocation) return showError("Geolocation not supported.");
  navigator.geolocation.getCurrentPosition((pos) => {
    const q = `${pos.coords.latitude},${pos.coords.longitude}`;
    fetchWeather(q);
  });
});

// Auto load on start
window.addEventListener("load", () => fetchWeather("New Delhi"));
