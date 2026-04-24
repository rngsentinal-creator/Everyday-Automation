/**
 * DailyBot — Everyday Automation Discord Bot
 * ============================================
 * Commands:
 *   /weather <city>        — Current weather + forecast
 *   /news [topic]          — Top tech/topic headlines (NewsAPI)
 *   /word                  — Word of the day with definition
 *   /nasa                  — NASA Astronomy Picture of the Day
 *   /track add <book>      — Add a book to reading list
 *   /track done <book>     — Mark a book as finished
 *   /track list            — Show reading progress
 *   /reminder <mins> <msg> — Set a one-time reminder
 *   /joke                  — Random programming joke
 *   /quote                 — Inspirational quote
 *   /help                  — Full command reference
 */

require("dotenv").config();

const { Client, GatewayIntentBits, EmbedBuilder, Colors } = require("discord.js");
const fetch = require("node-fetch");
const fs = require("fs");
const path = require("path");

// ─── CONFIG ──────────────────────────────────────────────────────────────────

const TOKENS = {
  DISCORD:  process.env.DISCORD_TOKEN,
  WEATHER:  process.env.OPENWEATHER_API_KEY,   // openweathermap.org — free tier
  NEWS:     process.env.NEWS_API_KEY,           // newsapi.org         — free tier
};

const DATA_FILE = path.join(__dirname, "data", "reading.json");

// ─── DISCORD CLIENT ──────────────────────────────────────────────────────────

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
  ],
});

// ─── PERSISTENT READING STORE ────────────────────────────────────────────────

function loadReading() {
  try {
    if (!fs.existsSync(DATA_FILE)) return {};
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch {
    return {};
  }
}

function saveReading(data) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// ─── UTILITIES ────────────────────────────────────────────────────────────────

/** Wraps any async handler — catches errors and replies with a formatted message */
async function safe(message, fn) {
  try {
    await fn();
  } catch (err) {
    console.error("[ERROR]", err.message);
    const embed = errorEmbed(
      "Something went wrong",
      err.userMessage || "An unexpected error occurred. The API may be temporarily down — please try again in a moment.",
      err.hint
    );
    await message.reply({ embeds: [embed] });
  }
}

/** Fetch with timeout + structured error */
async function apiFetch(url, label = "API") {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      const err = new Error(`${label} returned ${res.status}`);
      err.userMessage = `The ${label} returned an error (HTTP ${res.status}).`;
      err.hint = "This may be a rate-limit or invalid API key. Check your .env file.";
      throw err;
    }
    return res.json();
  } catch (e) {
    clearTimeout(timer);
    if (e.name === "AbortError") {
      const err = new Error(`${label} timed out`);
      err.userMessage = `The ${label} took too long to respond (>8s timeout).`;
      err.hint = "Try again in a moment.";
      throw err;
    }
    throw e;
  }
}

function requireKey(key, service, signupUrl) {
  if (!TOKENS[key]) {
    const err = new Error(`Missing API key: ${key}`);
    err.userMessage = `The **${service}** API key is not configured.`;
    err.hint = `Add \`${key}\` to your \`.env\` file. Get a free key at ${signupUrl}`;
    throw err;
  }
}

// ─── EMBED BUILDERS ──────────────────────────────────────────────────────────

function errorEmbed(title, description, hint = null) {
  const e = new EmbedBuilder()
    .setColor(Colors.Red)
    .setTitle(`❌ ${title}`)
    .setDescription(description);
  if (hint) e.addFields({ name: "💡 Hint", value: hint });
  return e;
}

function successEmbed(title, color = Colors.Blue) {
  return new EmbedBuilder().setColor(color).setTitle(title);
}

// ─── COMMAND HANDLERS ────────────────────────────────────────────────────────

/**
 * /weather <city>
 * Uses OpenWeatherMap free API — no credit card required.
 */
async function handleWeather(message, args) {
  requireKey("WEATHER", "OpenWeatherMap", "https://openweathermap.org/api");

  const city = args.join(" ");
  if (!city) {
    return message.reply({ embeds: [errorEmbed("Missing city", "Usage: `/weather London`", "Provide a city name, e.g. `Dubai`, `Tokyo`, `New York`")] });
  }

  const base = "https://api.openweathermap.org/data/2.5";
  const key  = TOKENS.WEATHER;

  const [current, forecast] = await Promise.all([
    apiFetch(`${base}/weather?q=${encodeURIComponent(city)}&appid=${key}&units=metric`, "OpenWeatherMap"),
    apiFetch(`${base}/forecast?q=${encodeURIComponent(city)}&appid=${key}&units=metric&cnt=9`, "OpenWeatherMap"),
  ]);

  if (current.cod === "404") {
    const err = new Error("City not found");
    err.userMessage = `City **${city}** was not found.`;
    err.hint = "Double-check the spelling or try a nearby major city.";
    throw err;
  }

  const iconUrl = (code) => `https://openweathermap.org/img/wn/${code}@2x.png`;
  const weatherEmoji = { Clear: "☀️", Clouds: "☁️", Rain: "🌧️", Drizzle: "🌦️", Thunderstorm: "⛈️", Snow: "❄️", Mist: "🌫️", Fog: "🌫️" };
  const emoji = weatherEmoji[current.weather[0].main] || "🌡️";

  // Build 3-step forecast (every 8hrs = 3 entries of 3h intervals apart)
  const steps = forecast.list.slice(0, 3).map(f => {
    const time = new Date(f.dt * 1000).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
    const e2 = weatherEmoji[f.weather[0].main] || "🌡️";
    return `**${time}** ${e2} ${Math.round(f.main.temp)}°C — ${f.weather[0].description}`;
  });

  const embed = new EmbedBuilder()
    .setColor(Colors.Blue)
    .setTitle(`${emoji} Weather in ${current.name}, ${current.sys.country}`)
    .setThumbnail(iconUrl(current.weather[0].icon))
    .setDescription(`**${current.weather[0].description}**`)
    .addFields(
      { name: "🌡️ Temperature",  value: `${Math.round(current.main.temp)}°C (feels like ${Math.round(current.main.feels_like)}°C)`, inline: true },
      { name: "💧 Humidity",     value: `${current.main.humidity}%`,                           inline: true },
      { name: "💨 Wind",         value: `${Math.round(current.wind.speed * 3.6)} km/h`,        inline: true },
      { name: "👁️ Visibility",   value: `${(current.visibility / 1000).toFixed(1)} km`,        inline: true },
      { name: "🌅 Sunrise",      value: new Date(current.sys.sunrise * 1000).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }), inline: true },
      { name: "🌇 Sunset",       value: new Date(current.sys.sunset  * 1000).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }), inline: true },
      { name: "📅 Next 24hrs",   value: steps.join("\n") }
    )
    .setFooter({ text: "Powered by OpenWeatherMap" })
    .setTimestamp();

  await message.reply({ embeds: [embed] });
}

/**
 * /news [topic]
 * Uses NewsAPI free tier (100 req/day).
 * Falls back to top tech headlines if no topic given.
 */
async function handleNews(message, args) {
  requireKey("NEWS", "NewsAPI", "https://newsapi.org");

  const topic = args.join(" ") || "technology";
  const key   = TOKENS.NEWS;
  const url   = `https://newsapi.org/v2/everything?q=${encodeURIComponent(topic)}&sortBy=publishedAt&pageSize=5&language=en&apiKey=${key}`;

  const data = await apiFetch(url, "NewsAPI");

  if (data.status !== "ok") {
    const err = new Error(data.message || "NewsAPI error");
    err.userMessage = data.message || "NewsAPI returned an error.";
    throw err;
  }

  const articles = (data.articles || []).filter(a => a.title && a.title !== "[Removed]").slice(0, 5);

  if (!articles.length) {
    return message.reply({ embeds: [errorEmbed("No results", `No recent news found for **${topic}**.`, "Try a broader topic like `AI`, `science`, or `sports`.")] });
  }

  const lines = articles.map((a, i) => {
    const source = a.source?.name || "Unknown";
    const ago    = timeAgo(new Date(a.publishedAt));
    return `**${i + 1}. [${a.title}](${a.url})**\n*${source} · ${ago}*`;
  });

  const embed = new EmbedBuilder()
    .setColor(Colors.Orange)
    .setTitle(`📰 Top News: "${topic}"`)
    .setDescription(lines.join("\n\n"))
    .setFooter({ text: `NewsAPI · ${articles.length} articles · Use /news <topic> for custom searches` })
    .setTimestamp();

  await message.reply({ embeds: [embed] });
}

/**
 * /word — Word of the Day via Free Dictionary API (no key needed)
 */
async function handleWord(message) {
  // Pick a daily word from a curated list (rotates by day-of-year)
  const words = [
    "ephemeral","serendipity","loquacious","mellifluous","sonder",
    "petrichor","soliloquy","hiraeth","querencia","meraki",
    "eudaimonia","vellichor","kenopsia","chrysalism","monachopsis"
  ];
  const word = words[Math.floor(Date.now() / 86400000) % words.length];

  const data = await apiFetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${word}`, "Dictionary API");

  const entry    = data[0];
  const meaning  = entry.meanings[0];
  const def      = meaning.definitions[0];
  const example  = def.example ? `\n> *"${def.example}"*` : "";
  const synonyms = (def.synonyms || meaning.synonyms || []).slice(0, 5);

  const embed = new EmbedBuilder()
    .setColor(Colors.Purple)
    .setTitle(`📖 Word of the Day: ${entry.word}`)
    .addFields(
      { name: "Part of speech", value: meaning.partOfSpeech, inline: true },
      { name: "Phonetic",       value: entry.phonetic || "—",  inline: true },
      { name: "Definition",     value: def.definition + example },
      ...(synonyms.length ? [{ name: "Synonyms", value: synonyms.join(", ") }] : [])
    )
    .setFooter({ text: "Free Dictionary API · Rotates daily" })
    .setTimestamp();

  await message.reply({ embeds: [embed] });
}

/**
 * /nasa — NASA Astronomy Picture of the Day (free, no key required for basic)
 * If NASA_API_KEY is set, uses the official endpoint; else uses public mirror.
 */
async function handleNasa(message) {
  const nasaKey = process.env.NASA_API_KEY || "DEMO_KEY"; // DEMO_KEY = 30 req/hr free
  const data = await apiFetch(
    `https://api.nasa.gov/planetary/apod?api_key=${nasaKey}`,
    "NASA APOD"
  );

  const isVideo = data.media_type === "video";

  const embed = new EmbedBuilder()
    .setColor(Colors.DarkBlue)
    .setTitle(`🔭 NASA: ${data.title}`)
    .setDescription(data.explanation.length > 1000 ? data.explanation.slice(0, 997) + "…" : data.explanation)
    .addFields({ name: "📅 Date", value: data.date, inline: true })
    .setFooter({ text: `NASA APOD${data.copyright ? ` · © ${data.copyright}` : ""}` })
    .setTimestamp();

  if (!isVideo) embed.setImage(data.hdurl || data.url);
  if (isVideo) embed.addFields({ name: "▶️ Video", value: data.url });

  await message.reply({ embeds: [embed] });
}

/**
 * /joke — Random programming joke (JokeAPI, no key)
 */
async function handleJoke(message) {
  const data = await apiFetch(
    "https://v2.jokeapi.dev/joke/Programming?blacklistFlags=nsfw,racist,sexist",
    "JokeAPI"
  );

  let text;
  if (data.type === "single") {
    text = data.joke;
  } else {
    text = `**${data.setup}**\n\n||${data.delivery}||`; // spoiler tag for punchline
  }

  const embed = new EmbedBuilder()
    .setColor(Colors.Yellow)
    .setTitle("😄 Programming Joke")
    .setDescription(text)
    .setFooter({ text: "JokeAPI · Reveal the spoiler for the punchline!" });

  await message.reply({ embeds: [embed] });
}

/**
 * /quote — Motivational quote (ZenQuotes, no key)
 */
async function handleQuote(message) {
  const data = await apiFetch("https://zenquotes.io/api/random", "ZenQuotes");
  const { q: quote, a: author } = data[0];

  const embed = new EmbedBuilder()
    .setColor(Colors.Green)
    .setTitle("💭 Quote of the Moment")
    .setDescription(`*"${quote}"*`)
    .addFields({ name: "— Author", value: author || "Unknown" })
    .setFooter({ text: "ZenQuotes API" });

  await message.reply({ embeds: [embed] });
}

/**
 * /track add|done|list
 * Persistent per-user reading tracker (stored in data/reading.json)
 */
async function handleTrack(message, args) {
  const sub     = (args[0] || "").toLowerCase();
  const bookArg = args.slice(1).join(" ").trim();
  const userId  = message.author.id;
  const store   = loadReading();

  if (!store[userId]) store[userId] = { reading: [], finished: [] };
  const user = store[userId];

  if (sub === "add") {
    if (!bookArg) {
      return message.reply({ embeds: [errorEmbed("Missing book title", "Usage: `/track add The Pragmatic Programmer`")] });
    }
    if (user.reading.includes(bookArg)) {
      return message.reply({ embeds: [errorEmbed("Already tracked", `**${bookArg}** is already in your reading list.`)] });
    }
    user.reading.push(bookArg);
    saveReading(store);

    const embed = successEmbed("📚 Book Added", Colors.Green)
      .setDescription(`**${bookArg}** added to your reading list!`)
      .addFields({ name: "Currently reading", value: `${user.reading.length} book(s)` });
    return message.reply({ embeds: [embed] });

  } else if (sub === "done") {
    if (!bookArg) {
      return message.reply({ embeds: [errorEmbed("Missing book title", "Usage: `/track done The Pragmatic Programmer`")] });
    }
    const idx = user.reading.findIndex(b => b.toLowerCase() === bookArg.toLowerCase());
    if (idx === -1) {
      return message.reply({ embeds: [errorEmbed("Book not found", `**${bookArg}** isn't in your reading list.`, "Use `/track list` to see your current books.")] });
    }
    const [finished] = user.reading.splice(idx, 1);
    user.finished.push({ title: finished, completedAt: new Date().toISOString() });
    saveReading(store);

    const embed = successEmbed("🎉 Book Finished!", Colors.Gold)
      .setDescription(`Congrats on finishing **${finished}**!`)
      .addFields(
        { name: "📚 Total finished",     value: `${user.finished.length} book(s)`, inline: true },
        { name: "📖 Still reading",      value: `${user.reading.length} book(s)`,  inline: true }
      );
    return message.reply({ embeds: [embed] });

  } else if (sub === "list") {
    const readingList  = user.reading.length  ? user.reading.map((b, i) => `${i + 1}. 📖 ${b}`).join("\n") : "*Nothing in progress*";
    const finishedList = user.finished.length ? user.finished.slice(-5).map(b => `✅ ${b.title}`).join("\n") : "*No books finished yet*";

    const embed = new EmbedBuilder()
      .setColor(Colors.Blurple)
      .setTitle("📚 Your Reading Tracker")
      .setDescription(`Hello, **${message.author.username}**! Here's your reading progress:`)
      .addFields(
        { name: `📖 Currently Reading (${user.reading.length})`,     value: readingList },
        { name: `✅ Recently Finished (${user.finished.length} total)`, value: finishedList }
      )
      .setFooter({ text: "Use /track add <book> or /track done <book>" });
    return message.reply({ embeds: [embed] });

  } else {
    return message.reply({ embeds: [errorEmbed(
      "Unknown subcommand",
      "Valid subcommands: `add`, `done`, `list`",
      "Example: `/track add Clean Code`"
    )] });
  }
}

/**
 * /reminder <minutes> <message>
 * Sets a one-shot reminder delivered via DM or channel reply.
 */
async function handleReminder(message, args) {
  const mins = parseInt(args[0], 10);
  const text = args.slice(1).join(" ").trim();

  if (isNaN(mins) || mins < 1 || mins > 1440) {
    return message.reply({ embeds: [errorEmbed(
      "Invalid time",
      "Minutes must be a number between 1 and 1440 (24hrs).",
      "Example: `/reminder 30 Review pull requests`"
    )] });
  }
  if (!text) {
    return message.reply({ embeds: [errorEmbed(
      "Missing reminder message",
      "Usage: `/reminder <minutes> <message>`",
      "Example: `/reminder 25 Take a break and stretch!`"
    )] });
  }

  const fireAt = new Date(Date.now() + mins * 60_000);
  const embed  = successEmbed("⏰ Reminder Set!", Colors.Green)
    .setDescription(`I'll remind you about: **${text}**`)
    .addFields({ name: "⏱️ Fires at", value: fireAt.toLocaleTimeString() });

  await message.reply({ embeds: [embed] });

  setTimeout(async () => {
    const reminderEmbed = new EmbedBuilder()
      .setColor(Colors.Gold)
      .setTitle("🔔 Reminder!")
      .setDescription(`Hey <@${message.author.id}>! You asked me to remind you:\n\n**${text}**`)
      .setFooter({ text: `Set ${mins} minute(s) ago` })
      .setTimestamp();
    try {
      await message.channel.send({ embeds: [reminderEmbed] });
    } catch {
      // Channel may no longer be accessible; silently drop
    }
  }, mins * 60_000);
}

/**
 * /help
 */
async function handleHelp(message) {
  const embed = new EmbedBuilder()
    .setColor(Colors.Blurple)
    .setTitle("🤖 DailyBot — Command Reference")
    .setDescription("Your everyday automation companion. All commands start with `/`.")
    .addFields(
      {
        name: "🌤️ Weather",
        value: [
          "`/weather <city>` — Current conditions + 24hr forecast",
          "Example: `/weather Dubai`",
        ].join("\n"),
      },
      {
        name: "📰 News",
        value: [
          "`/news [topic]` — Latest headlines (default: technology)",
          "Examples: `/news AI`  `/news space`  `/news sports`",
        ].join("\n"),
      },
      {
        name: "📚 Reading Tracker",
        value: [
          "`/track add <book>` — Add a book to your reading list",
          "`/track done <book>` — Mark a book as finished",
          "`/track list` — View your reading progress",
        ].join("\n"),
      },
      {
        name: "⏰ Reminders",
        value: [
          "`/reminder <mins> <msg>` — Set a one-time reminder",
          "Example: `/reminder 25 Time for a Pomodoro break!`",
        ].join("\n"),
      },
      {
        name: "📖 Word / 🔭 NASA / 😄 Joke / 💭 Quote",
        value: [
          "`/word` — Word of the day with definition",
          "`/nasa` — NASA Astronomy Picture of the Day",
          "`/joke` — Random programming joke",
          "`/quote` — Inspirational quote",
        ].join("\n"),
      },
      {
        name: "ℹ️ About",
        value: "DailyBot uses OpenWeatherMap, NewsAPI, NASA APOD, Free Dictionary, JokeAPI, and ZenQuotes — all free-tier APIs.",
      }
    )
    .setFooter({ text: "DailyBot v1.0 · Type /help anytime" });

  await message.reply({ embeds: [embed] });
}

// ─── ROUTER ──────────────────────────────────────────────────────────────────

const COMMANDS = {
  weather:  (msg, args) => handleWeather(msg, args),
  news:     (msg, args) => handleNews(msg, args),
  word:     (msg)       => handleWord(msg),
  nasa:     (msg)       => handleNasa(msg),
  joke:     (msg)       => handleJoke(msg),
  quote:    (msg)       => handleQuote(msg),
  track:    (msg, args) => handleTrack(msg, args),
  reminder: (msg, args) => handleReminder(msg, args),
  help:     (msg)       => handleHelp(msg),
};

const ALIASES = {
  w: "weather", forecast: "weather",
  n: "news", headlines: "news",
  wotd: "word", dictionary: "word",
  apod: "nasa", space: "nasa",
  read: "track", books: "track",
  remind: "reminder",
  j: "joke",
  q: "quote", inspire: "quote",
  h: "help", commands: "help",
};

client.on("messageCreate", async (message) => {
  if (message.author.bot) return;
  if (!message.content.startsWith("/")) return;

  const [rawCmd, ...args] = message.content.slice(1).trim().split(/\s+/);
  const cmd = (ALIASES[rawCmd.toLowerCase()] || rawCmd.toLowerCase());

  if (!COMMANDS[cmd]) {
    // Unknown command
    const embed = errorEmbed(
      "Unknown command",
      `\`/${rawCmd}\` is not a recognised command.`,
      "Type `/help` to see all available commands."
    );
    return message.reply({ embeds: [embed] });
  }

  await safe(message, () => COMMANDS[cmd](message, args));
});

// ─── READY ───────────────────────────────────────────────────────────────────

client.once("ready", () => {
  console.log(`✅ Logged in as ${client.user.tag}`);
  console.log(`   Serving ${client.guilds.cache.size} guild(s)`);
  client.user.setActivity("/help for commands", { type: 3 /* Watching */ });
});

// ─── HELPERS ─────────────────────────────────────────────────────────────────

function timeAgo(date) {
  const secs = Math.floor((Date.now() - date) / 1000);
  if (secs < 60)   return `${secs}s ago`;
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  return `${Math.floor(secs / 86400)}d ago`;
}

// ─── LOGIN ───────────────────────────────────────────────────────────────────

if (!TOKENS.DISCORD) {
  console.error("❌  DISCORD_TOKEN is not set in .env — cannot start.");
  process.exit(1);
}

client.login(TOKENS.DISCORD).catch((err) => {
  console.error("❌  Failed to log in:", err.message);
  process.exit(1);
});
