# 🤖 DailyBot — Everyday Automation Discord Bot

A lightweight Discord bot that connects to **6 free public APIs** to bring weather forecasts, news headlines, word definitions, NASA space photos, reading tracking, programmable reminders, jokes, and motivational quotes — all without leaving Discord.

---

## ✨ Features

| Command | API Used | Key Required? |
|---|---|---|
| `/weather <city>` | OpenWeatherMap | ✅ Free (1000 req/day) |
| `/news [topic]` | NewsAPI | ✅ Free (100 req/day) |
| `/word` | Free Dictionary API | ❌ None |
| `/nasa` | NASA APOD | ⚠️ Optional (DEMO_KEY works) |
| `/joke` | JokeAPI | ❌ None |
| `/quote` | ZenQuotes | ❌ None |
| `/track add\|done\|list` | Local JSON file | ❌ None |
| `/reminder <mins> <msg>` | Built-in | ❌ None |
| `/help` | — | ❌ None |

---

## 🚀 Setup in 5 Minutes

### 1. Prerequisites
- [Node.js 18+](https://nodejs.org) installed
- A free Discord account

### 2. Clone / Download
```bash
git clone <repo-url>
cd dailybot
```

### 3. Install dependencies
```bash
npm install
```

### 4. Create your Discord Bot

1. Go to [discord.com/developers/applications](https://discord.com/developers/applications)
2. Click **New Application** → give it a name
3. Go to **Bot** → click **Add Bot**
4. Under **Token**, click **Reset Token** and copy it
5. Under **Privileged Gateway Intents**, enable:
   - ✅ **Message Content Intent**
6. Go to **OAuth2 → URL Generator**:
   - Scopes: `bot`
   - Bot Permissions: `Send Messages`, `Read Messages/View Channels`, `Embed Links`
7. Copy the generated URL and open it to invite the bot to your server

### 5. Get Free API Keys

**OpenWeatherMap** (weather command):
1. Sign up at [openweathermap.org/api](https://openweathermap.org/api)
2. Go to API keys → copy the default key
3. Wait ~10 min for activation

**NewsAPI** (news command):
1. Sign up at [newsapi.org/register](https://newsapi.org/register)
2. Copy your API key from the dashboard

**NASA APOD** (optional — `DEMO_KEY` works out of the box):
1. Visit [api.nasa.gov](https://api.nasa.gov) → click **Generate API Key**
2. Key arrives in your email instantly

### 6. Configure .env
```bash
cp .env.example .env
```
Open `.env` and fill in your keys:
```env
DISCORD_TOKEN=MTI...your_token...
OPENWEATHER_API_KEY=abc123...
NEWS_API_KEY=def456...
NASA_API_KEY=DEMO_KEY   # or your real key
```

### 7. Run the bot
```bash
npm start
```
You should see:
```
✅ Logged in as DailyBot#1234
   Serving 1 guild(s)
```

---

## 📖 Command Reference

### `/weather <city>`
Real-time weather with temperature, humidity, wind speed, visibility, sunrise/sunset, and a 24-hour forecast.
```
/weather London
/weather New York
/weather Dubai
```

### `/news [topic]`
Top 5 latest news articles. Defaults to **technology** if no topic given.
```
/news
/news artificial intelligence
/news space
/news sports
```

### `/track add|done|list`
Personal per-user reading tracker (data saved in `data/reading.json`).
```
/track add The Pragmatic Programmer
/track add Clean Code
/track done The Pragmatic Programmer
/track list
```

### `/reminder <minutes> <message>`
Set a timed reminder (1 – 1440 minutes). Bot pings you in the same channel.
```
/reminder 25 Pomodoro break time!
/reminder 60 Submit the PR
/reminder 10 Check the oven
```

### `/word`
Word of the day — definition, part of speech, phonetic, example sentence, and synonyms. Rotates daily.

### `/nasa`
NASA Astronomy Picture of the Day with full-resolution image and description.

### `/joke`
Random programming joke with a spoiler-tagged punchline.

### `/quote`
Inspirational quote from ZenQuotes.

### `/help`
Full command reference embed.

---

## 📁 Project Structure
```
dailybot/
├── index.js          ← Main bot (all commands in one file)
├── package.json
├── .env.example      ← Copy to .env and fill in keys
├── .env              ← Your secrets (never commit this!)
├── .gitignore
└── data/
    └── reading.json  ← Auto-created — stores reading tracker data
```

---

## 🛡️ Error Handling

DailyBot handles errors gracefully:

| Situation | Response |
|---|---|
| Unknown command | Red embed with hint to use `/help` |
| Missing API key | Red embed with setup instructions |
| API timeout (>8s) | Red embed with retry suggestion |
| API HTTP error | Red embed with status code |
| City not found | Red embed with spelling hint |
| No news results | Red embed with topic suggestion |
| Invalid reminder time | Red embed with valid range |
| Book not in tracker | Red embed with `/track list` tip |

---

## 🔧 Customisation

### Add your own commands
In `index.js`, add to the `COMMANDS` object:
```js
COMMANDS.mycommand = async (message, args) => {
  // fetch from any free API
  const data = await apiFetch("https://api.example.com/data", "MyAPI");
  const embed = new EmbedBuilder().setTitle("My Command").setDescription(data.result);
  await message.reply({ embeds: [embed] });
};
```

### Persistent dev mode (auto-restart on changes)
```bash
npm run dev
```

---

## 🌐 Free API Docs

| API | Docs | Free Limit |
|---|---|---|
| OpenWeatherMap | [docs.openweathermap.org](https://openweathermap.org/api) | 1,000 req/day |
| NewsAPI | [newsapi.org/docs](https://newsapi.org/docs) | 100 req/day |
| Free Dictionary | [dictionaryapi.dev](https://dictionaryapi.dev) | Unlimited |
| NASA APOD | [api.nasa.gov](https://api.nasa.gov) | 1,000 req/day |
| JokeAPI | [jokeapi.dev](https://v2.jokeapi.dev) | Unlimited |
| ZenQuotes | [zenquotes.io](https://zenquotes.io) | 5 req/30s |

---

## 📄 License
MIT — free to use and modify.
