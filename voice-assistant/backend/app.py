from flask import Flask, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv, find_dotenv
import os
import subprocess
import datetime
import requests
import psutil
import platform
import socket
import time
import json
import pytz
import random

# GROQ client
try:
    from groq import Groq
except ImportError:
    Groq = None
    print("⚠ Groq library missing. Install: pip install groq")

# ---------------------------------------------------------------------
# Load environment variables
# ---------------------------------------------------------------------
dotenv_path = find_dotenv()
print(f"🔍 dotenv_path: {repr(dotenv_path)}")
if dotenv_path:
    load_dotenv(dotenv_path)
else:
    print("⚠ No .env file found – create one with GROQ_API_KEY=your_key")

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
OPENWEATHER_API_KEY = os.getenv("OPENWEATHER_API_KEY", "")
NEWS_API_KEY = os.getenv("NEWS_API_KEY", "")

# List of possible models (priority order)
PREFERRED_MODELS = [
    "llama-3.1-8b-instant",
    "llama-3.1-70b-versatile",
    "mixtral-8x7b-32768",
    "gemma2-9b-it",
]

# If GROQ_MODEL set in .env, use that; otherwise fallback to first from list
env_model = os.getenv("GROQ_MODEL")
if env_model:
    GROQ_MODEL = env_model
else:
    GROQ_MODEL = PREFERRED_MODELS[0]

print("🔑 GROQ_API_KEY:", "None" if not GROQ_API_KEY else GROQ_API_KEY[:10] + "...")
print("🧠 Using model:", GROQ_MODEL)
print("🌤️ OpenWeather API:", "Available" if OPENWEATHER_API_KEY else "Not configured")
print("📰 News API:", "Available" if NEWS_API_KEY else "Not configured")

app = Flask(__name__)
CORS(app)

client = None
if GROQ_API_KEY and Groq is not None:
    try:
        client = Groq(api_key=GROQ_API_KEY)
    except Exception as e:
        print("❌ Error initializing Groq client:", e)
        client = None
else:
    if not Groq:
        print("⚠ Groq library missing – install with: pip install groq")
    if not GROQ_API_KEY:
        print("⚠ GROQ_API_KEY missing – add to your .env")

# ---------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------
DEFAULT_CITY = os.getenv("DEFAULT_CITY", "Delhi")
DEFAULT_COUNTRY = os.getenv("DEFAULT_COUNTRY", "IN")

# ---------------------------------------------------------------------
# Local app open commands (WHITELISTED ONLY)
# ---------------------------------------------------------------------
APPLICATIONS = {
    "word": {
        "label": "Microsoft Word",
        "commands": [
            {"args": ["start", "winword"], "shell": True},
        ],
    },
    "notepad": {
        "label": "Notepad",
        "commands": [
            {"args": ["notepad"], "shell": False},
        ],
    },
    "chrome": {
        "label": "Google Chrome",
        "commands": [
            {"args": ["start", "chrome"], "shell": True},
        ],
    },
    "excel": {
        "label": "Microsoft Excel",
        "commands": [
            {"args": ["start", "excel"], "shell": True},
        ],
    },
    "powerpoint": {
        "label": "Microsoft PowerPoint",
        "commands": [
            {"args": ["start", "powerpnt"], "shell": True},
        ],
    },
    "vscode": {
        "label": "Visual Studio Code",
        "commands": [
            {"args": ["code"], "shell": True},
        ],
    },
    "explorer": {
        "label": "File Explorer",
        "commands": [
            {"args": ["explorer"], "shell": False},
        ],
    },
    "calculator": {
        "label": "Calculator",
        "commands": [
            {"args": ["calc.exe"], "shell": False},
        ],
    },
    "youtube": {
        "label": "YouTube",
        "commands": [
            {"args": ["start", "chrome", "https://youtube.com"], "shell": True},
        ],
    },
}

# Synonyms: phrases user might say → application key above
APP_SYNONYMS = {
    "microsoft word": "word",
    "ms word": "word",
    "word": "word",
    "open word": "word",
    "excel": "excel",
    "microsoft excel": "excel",
    "powerpoint": "powerpoint",
    "microsoft powerpoint": "powerpoint",
    "ppt": "powerpoint",
    "notepad": "notepad",
    "chrome": "chrome",
    "google chrome": "chrome",
    "vs code": "vscode",
    "visual studio code": "vscode",
    "file explorer": "explorer",
    "open files": "explorer",
    "open explorer": "explorer",
    "calculator": "calculator",
    "open calculator": "calculator",
    "youtube": "youtube",
    "open youtube": "youtube",
    "watch youtube": "youtube",
}

# Simple in-memory pending action (single user)
PENDING_ACTION = None  # e.g. {"type": "open_app", "app_key": "word"}

# ---------------------------------------------------------------------
# Helper Functions for Real-time Information
# ---------------------------------------------------------------------
def get_system_info():
    """Get detailed system information"""
    try:
        system_info = {
            "platform": platform.system(),
            "platform_release": platform.release(),
            "platform_version": platform.version(),
            "architecture": platform.machine(),
            "processor": platform.processor(),
            "hostname": socket.gethostname(),
            "python_version": platform.python_version()
        }
        
        try:
            system_info["ip_address"] = socket.gethostbyname(socket.gethostname())
        except:
            system_info["ip_address"] = "127.0.0.1"
        
        # CPU Information
        cpu_info = {
            "physical_cores": psutil.cpu_count(logical=False) or 0,
            "total_cores": psutil.cpu_count(logical=True) or 0,
            "cpu_usage_percent": psutil.cpu_percent(interval=0.5),
            "cpu_freq": psutil.cpu_freq().current if psutil.cpu_freq() else None
        }
        
        # Memory Information
        memory = psutil.virtual_memory()
        memory_info = {
            "total_gb": round(memory.total / (1024**3), 2),
            "available_gb": round(memory.available / (1024**3), 2),
            "used_gb": round(memory.used / (1024**3), 2),
            "usage_percent": memory.percent
        }
        
        # Disk Information
        try:
            disk = psutil.disk_usage('/')
            disk_info = {
                "total_gb": round(disk.total / (1024**3), 2),
                "used_gb": round(disk.used / (1024**3), 2),
                "free_gb": round(disk.free / (1024**3), 2),
                "usage_percent": disk.percent
            }
        except:
            disk_info = {
                "total_gb": 0,
                "used_gb": 0,
                "free_gb": 0,
                "usage_percent": 0
            }
        
        # Network Information
        try:
            net_io = psutil.net_io_counters()
            network_info = {
                "bytes_sent_mb": round(net_io.bytes_sent / (1024**2), 2),
                "bytes_recv_mb": round(net_io.bytes_recv / (1024**2), 2),
                "packets_sent": net_io.packets_sent,
                "packets_recv": net_io.packets_recv
            }
        except:
            network_info = {
                "bytes_sent_mb": 0,
                "bytes_recv_mb": 0,
                "packets_sent": 0,
                "packets_recv": 0
            }
        
        # Battery Information (if available)
        battery_info = {}
        try:
            battery = psutil.sensors_battery()
            if battery:
                battery_info = {
                    "percent": battery.percent,
                    "power_plugged": battery.power_plugged,
                    "secsleft": battery.secsleft if battery.secsleft != -1 else "Unknown"
                }
        except:
            pass
        
        return {
            "system": system_info,
            "cpu": cpu_info,
            "memory": memory_info,
            "disk": disk_info,
            "network": network_info,
            "battery": battery_info if battery_info else None,
            "timestamp": datetime.datetime.now().isoformat()
        }
        
    except Exception as e:
        print(f"Error getting system info: {e}")
        return {"error": str(e)}

def get_current_time(location="Delhi"):
    """Get current time for a specific location"""
    try:
        # Map common locations to timezones
        location_tz_map = {
            "delhi": "Asia/Kolkata",
            "india": "Asia/Kolkata",
            "mumbai": "Asia/Kolkata",
            "bangalore": "Asia/Kolkata",
            "chennai": "Asia/Kolkata",
            "kolkata": "Asia/Kolkata",
            "new york": "America/New_York",
            "nyc": "America/New_York",
            "usa": "America/New_York",
            "london": "Europe/London",
            "uk": "Europe/London",
            "britain": "Europe/London",
            "tokyo": "Asia/Tokyo",
            "japan": "Asia/Tokyo",
            "sydney": "Australia/Sydney",
            "australia": "Australia/Sydney"
        }
        
        location_lower = location.lower()
        tz_str = location_tz_map.get(location_lower, "Asia/Kolkata")
        
        tz = pytz.timezone(tz_str)
        local_time = datetime.datetime.now(tz)
        
        return {
            "location": location,
            "time_24h": local_time.strftime("%H:%M:%S"),
            "time_12h": local_time.strftime("%I:%M:%S %p"),
            "date_full": local_time.strftime("%A, %B %d, %Y"),
            "date_short": local_time.strftime("%Y-%m-%d"),
            "day_of_week": local_time.strftime("%A"),
            "timezone": str(tz),
            "timestamp": local_time.isoformat(),
            "day_of_year": local_time.timetuple().tm_yday,
            "week_number": local_time.isocalendar()[1]
        }
        
    except Exception as e:
        print(f"Error getting time for {location}: {e}")
        local_time = datetime.datetime.now()
        return {
            "location": "Local",
            "time_24h": local_time.strftime("%H:%M:%S"),
            "time_12h": local_time.strftime("%I:%M:%S %p"),
            "date_full": local_time.strftime("%A, %B %d, %Y"),
            "timezone": "Local",
            "error": str(e)
        }

def get_weather_info(city=DEFAULT_CITY, country=DEFAULT_COUNTRY):
    """Get weather information using OpenWeatherMap API"""
    if not OPENWEATHER_API_KEY:
        return {"error": "OpenWeatherMap API key not configured"}
    
    try:
        url = f"http://api.openweathermap.org/data/2.5/weather?q={city},{country}&appid={OPENWEATHER_API_KEY}&units=metric"
        response = requests.get(url, timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            
            # Extract relevant information
            weather_info = {
                "location": f"{data['name']}, {data['sys']['country']}",
                "temperature": data['main']['temp'],
                "feels_like": data['main']['feels_like'],
                "temp_min": data['main']['temp_min'],
                "temp_max": data['main']['temp_max'],
                "humidity": data['main']['humidity'],
                "pressure": data['main']['pressure'],
                "weather": data['weather'][0]['main'],
                "description": data['weather'][0]['description'],
                "icon": data['weather'][0]['icon'],
                "wind_speed": data['wind']['speed'],
                "wind_deg": data['wind'].get('deg', 0),
                "cloudiness": data['clouds']['all'],
                "visibility": data.get('visibility', 'N/A'),
                "sunrise": datetime.datetime.fromtimestamp(data['sys']['sunrise']).strftime('%H:%M:%S'),
                "sunset": datetime.datetime.fromtimestamp(data['sys']['sunset']).strftime('%H:%M:%S'),
                "timestamp": datetime.datetime.now().isoformat()
            }
            
            # Add weather icon URL
            weather_info['icon_url'] = f"https://openweathermap.org/img/wn/{weather_info['icon']}@2x.png"
            
            # Calculate wind direction
            if 'wind_deg' in weather_info:
                directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
                idx = round(weather_info['wind_deg'] / 45) % 8
                weather_info['wind_direction'] = directions[idx]
            
            return weather_info
        else:
            return {"error": f"Failed to get weather data: {response.status_code}"}
            
    except requests.exceptions.RequestException as e:
        return {"error": f"Network error: {str(e)}"}
    except Exception as e:
        return {"error": f"Error getting weather: {str(e)}"}

def get_news_headlines(country="in", category="general", count=5):
    """Get news headlines using NewsAPI"""
    if not NEWS_API_KEY:
        return {"error": "NewsAPI key not configured"}
    
    try:
        url = f"https://newsapi.org/v2/top-headlines?country={country}&category={category}&apiKey={NEWS_API_KEY}&pageSize={count}"
        response = requests.get(url, timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            if data['status'] == 'ok' and data['totalResults'] > 0:
                articles = []
                for article in data['articles'][:count]:
                    articles.append({
                        "title": article['title'],
                        "description": article.get('description', ''),
                        "url": article['url'],
                        "source": article['source']['name'],
                        "published_at": article['publishedAt'],
                        "image_url": article.get('urlToImage')
                    })
                return {
                    "total_results": data['totalResults'],
                    "articles": articles,
                    "category": category,
                    "country": country
                }
            else:
                return {"error": "No articles found"}
        else:
            return {"error": f"Failed to get news: {response.status_code}"}
            
    except Exception as e:
        return {"error": f"Error getting news: {str(e)}"}

def get_crypto_prices(coins=["bitcoin", "ethereum", "cardano"]):
    """Get cryptocurrency prices (simplified version)"""
    try:
        # Using CoinGecko API
        url = f"https://api.coingecko.com/api/v3/simple/price?ids={','.join(coins)}&vs_currencies=usd&include_24hr_change=true"
        response = requests.get(url, timeout=10)
        
        if response.status_code == 200:
            data = response.json()
            crypto_data = []
            
            for coin in coins:
                if coin in data:
                    crypto_data.append({
                        "name": coin.title(),
                        "symbol": coin.upper()[:3],
                        "price_usd": data[coin]['usd'],
                        "change_24h": data[coin].get('usd_24h_change', 0)
                    })
            
            return crypto_data
        else:
            return {"error": "Failed to fetch crypto data"}
            
    except Exception as e:
        return {"error": f"Error getting crypto prices: {str(e)}"}

def get_stock_prices(symbols=["AAPL", "GOOGL", "MSFT"]):
    """Get stock prices (simplified using Alpha Vantage or similar)"""
    # This is a placeholder - you'd need to implement actual API call
    # For now, return mock data
    mock_stocks = {
        "AAPL": {"price": 175.25, "change": 1.25, "change_percent": 0.72},
        "GOOGL": {"price": 138.45, "change": -0.85, "change_percent": -0.61},
        "MSFT": {"price": 330.12, "change": 2.34, "change_percent": 0.71},
        "TSLA": {"price": 245.67, "change": 5.23, "change_percent": 2.18},
        "AMZN": {"price": 145.89, "change": -1.23, "change_percent": -0.84}
    }
    
    stock_data = []
    for symbol in symbols:
        if symbol.upper() in mock_stocks:
            stock = mock_stocks[symbol.upper()]
            stock_data.append({
                "symbol": symbol.upper(),
                "price": stock["price"],
                "change": stock["change"],
                "change_percent": stock["change_percent"],
                "trend": "up" if stock["change"] > 0 else "down"
            })
    
    return stock_data

def get_joke():
    """Get a random joke"""
    jokes = [
        "Why don't scientists trust atoms? Because they make up everything!",
        "Why did the scarecrow win an award? He was outstanding in his field!",
        "What do you call a fake noodle? An impasta!",
        "Why did the math book look sad? Because it had too many problems.",
        "What do you call a bear with no teeth? A gummy bear!",
        "Why don't eggs tell jokes? They'd crack each other up!",
        "What do you call a sleeping bull? A bulldozer!",
        "Why did the tomato turn red? Because it saw the salad dressing!",
        "What do you call a fish wearing a bowtie? Sofishticated!",
        "Why don't skeletons fight each other? They don't have the guts!"
    ]
    
    return random.choice(jokes)

def get_fact():
    """Get a random fact"""
    facts = [
        "Honey never spoils. Archaeologists have found pots of honey in ancient Egyptian tombs that are over 3,000 years old and still perfectly good to eat.",
        "Octopuses have three hearts. Two pump blood to the gills, while the third pumps it to the rest of the body.",
        "A day on Venus is longer than a year on Venus. It takes Venus 243 Earth days to rotate once, but only 225 Earth days to orbit the sun.",
        "Bananas are berries, but strawberries aren't.",
        "The Eiffel Tower can be 15 cm taller during the summer due to thermal expansion.",
        "A group of flamingos is called a 'flamboyance'.",
        "The shortest war in history was between Britain and Zanzibar on August 27, 1896. Zanzibar surrendered after 38 minutes.",
        "There are more possible iterations of a game of chess than there are atoms in the known universe.",
        "A snail can sleep for three years.",
        "The inventor of the Frisbee was cremated and made into a Frisbee after he died."
    ]
    
    return random.choice(facts)

def get_quote():
    """Get a random inspirational quote"""
    quotes = [
        {"quote": "The only way to do great work is to love what you do.", "author": "Steve Jobs"},
        {"quote": "Life is what happens to you while you're busy making other plans.", "author": "John Lennon"},
        {"quote": "The future belongs to those who believe in the beauty of their dreams.", "author": "Eleanor Roosevelt"},
        {"quote": "It is during our darkest moments that we must focus to see the light.", "author": "Aristotle"},
        {"quote": "Whoever is happy will make others happy too.", "author": "Anne Frank"},
        {"quote": "The journey of a thousand miles begins with one step.", "author": "Lao Tzu"},
        {"quote": "You must be the change you wish to see in the world.", "author": "Mahatma Gandhi"},
        {"quote": "Spread love everywhere you go. Let no one ever come to you without leaving happier.", "author": "Mother Teresa"},
        {"quote": "The only thing we have to fear is fear itself.", "author": "Franklin D. Roosevelt"},
        {"quote": "Do what you can, with what you have, where you are.", "author": "Theodore Roosevelt"}
    ]
    
    return random.choice(quotes)

# ---------------------------------------------------------------------
# Application Functions
# ---------------------------------------------------------------------
def run_application(app_key: str) -> bool:
    """Try to run a whitelisted application by key (e.g., 'word')."""
    app_info = APPLICATIONS.get(app_key)
    if not app_info:
        return False

    for cmd in app_info["commands"]:
        try:
            subprocess.Popen(cmd["args"], shell=cmd["shell"])
            return True
        except Exception as e:
            print(f"❌ Error running {app_info['label']} with {cmd}: {e}")

    return False

def detect_app_to_open(text: str):
    """
    Return (app_key, label) if text contains a known app open request,
    else (None, None).
    """
    if not text:
        return None, None

    t = text.lower()
    if "open" not in t:
        return None, None

    for phrase, app_key in APP_SYNONYMS.items():
        if phrase in t:
            app_info = APPLICATIONS.get(app_key)
            if app_info:
                return app_key, app_info["label"]

    return None, None

# ---------------------------------------------------------------------
# Fallback replies (offline mode)
# ---------------------------------------------------------------------
FALLBACK_INTENTS = {
    "hello": "Hello! I'm Aiden, your AI assistant. How can I help you?",
    "hi": "Hi there! What can I do for you today?",
    "who are you": "I'm Aiden, your personal AI voice assistant running on your PC.",
    "what is your name": "You can call me Aiden.",
    "bye": "Goodbye! Talk to you soon.",
    "thank you": "You're welcome! 😊",
}

def fallback_reply(user_text: str) -> str:
    t = (user_text or "").lower()
    for k, v in FALLBACK_INTENTS.items():
        if k in t:
            return v
    return (
        f'I heard you say: "{user_text}". '
        "Right now I am in offline mode, so I can only give simple replies."
    )

# ---------------------------------------------------------------------
# API Endpoints
# ---------------------------------------------------------------------
@app.route("/health", methods=["GET"])
def health():
    return jsonify(
        {
            "status": "ok",
            "groq_configured": client is not None,
            "model": GROQ_MODEL if client else None,
            "weather_api": "available" if OPENWEATHER_API_KEY else "unavailable",
            "news_api": "available" if NEWS_API_KEY else "unavailable",
            "available_models": PREFERRED_MODELS,
        }
    )

@app.route("/api/system", methods=["GET"])
def api_system():
    """Get system information"""
    return jsonify(get_system_info())

@app.route("/api/time", methods=["GET"])
def api_time():
    """Get current time information"""
    location = request.args.get("location", DEFAULT_CITY)
    return jsonify(get_current_time(location))

@app.route("/api/weather", methods=["GET"])
def api_weather():
    """Get weather information"""
    city = request.args.get("city", DEFAULT_CITY)
    country = request.args.get("country", DEFAULT_COUNTRY)
    return jsonify(get_weather_info(city, country))

@app.route("/api/news", methods=["GET"])
def api_news():
    """Get news headlines"""
    country = request.args.get("country", "in")
    category = request.args.get("category", "general")
    count = request.args.get("count", 5, type=int)
    return jsonify(get_news_headlines(country, category, count))

@app.route("/api/crypto", methods=["GET"])
def api_crypto():
    """Get cryptocurrency prices"""
    coins = request.args.get("coins", "bitcoin,ethereum,cardano")
    return jsonify(get_crypto_prices(coins.split(",")))

@app.route("/api/stocks", methods=["GET"])
def api_stocks():
    """Get stock prices"""
    symbols = request.args.get("symbols", "AAPL,GOOGL,MSFT")
    return jsonify(get_stock_prices(symbols.split(",")))

@app.route("/api/joke", methods=["GET"])
def api_joke():
    """Get a random joke"""
    return jsonify({"joke": get_joke()})

@app.route("/api/fact", methods=["GET"])
def api_fact():
    """Get a random fact"""
    return jsonify({"fact": get_fact()})

@app.route("/api/quote", methods=["GET"])
def api_quote():
    """Get a random inspirational quote"""
    return jsonify(get_quote())

@app.route("/api/realtime", methods=["GET"])
def api_realtime():
    """Get all real-time information at once"""
    try:
        data = {
            "system": get_system_info(),
            "time": get_current_time(),
            "timestamp": datetime.datetime.now().isoformat()
        }
        
        # Only add weather if API key is configured
        if OPENWEATHER_API_KEY:
            data["weather"] = get_weather_info()
        else:
            data["weather"] = {"error": "Weather API not configured"}
        
        return jsonify(data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ---------------------------------------------------------------------
# Main chat endpoint (with memory + local actions)
# ---------------------------------------------------------------------
@app.route("/process", methods=["POST"])
def process_text():
    global PENDING_ACTION

    data = request.get_json(silent=True) or {}
    user_text = (data.get("text") or "").strip()
    history = data.get("history") or []

    if not user_text:
        return jsonify({"error": "No text provided"}), 400

    lower_text = user_text.lower()

    # ------------------ 1. Handle confirmation for pending actions ------------------
    if PENDING_ACTION is not None:
        yes_words = ["yes", "haan", "hanji", "ha", "yeah", "yep", "ok", "okay", "sure", "confirm"]
        no_words = ["no", "nahi", "na", "cancel", "stop", "don't", "dont", "mat", "abort"]

        # YES branch
        if any(y in lower_text for y in yes_words) and not any(
            n in lower_text for n in no_words
        ):
            action = PENDING_ACTION
            PENDING_ACTION = None

            if action.get("type") == "open_app":
                app_key = action.get("app_key")
                app_label = APPLICATIONS.get(app_key, {}).get("label", "the app")
                success = run_application(app_key)
                if success:
                    reply = f"Opening {app_label} on your system. 🚀"
                else:
                    reply = (
                        f"I tried to open {app_label}, but something went wrong. "
                        "Maybe it's not installed or the path is different."
                    )
                return jsonify(
                    {
                        "text": reply,
                        "source": "local_action",
                        "action": "open_app",
                        "app_key": app_key,
                    }
                )

        # NO branch
        if any(n in lower_text for n in no_words):
            action = PENDING_ACTION
            PENDING_ACTION = None
            if action.get("type") == "open_app":
                app_key = action.get("app_key")
                app_label = APPLICATIONS.get(app_key, {}).get("label", "the app")
                reply = f"Alright, I won't open {app_label}. Cancelled. 🙂"
                return jsonify(
                    {
                        "text": reply,
                        "source": "local_action_cancelled",
                        "action": "open_app_cancelled",
                        "app_key": app_key,
                    }
                )
        # If pending action exists but user didn't clearly say yes/no,
        # just fall through to normal AI processing below.

    # ------------------ 2. Detect new "open app" request ------------------
    app_key, app_label = detect_app_to_open(user_text)
    if app_key:
        PENDING_ACTION = {"type": "open_app", "app_key": app_key}
        reply = (
            f"You asked to open {app_label}. "
            "Should I open it now? Please say 'yes' or 'no'."
        )
        return jsonify(
            {
                "text": reply,
                "source": "local_action_pending",
                "action": "open_app_confirm",
                "app_key": app_key,
            }
        )

    # ------------------ 3. Handle real-time information queries ------------------
    # Check for time-related queries
    if any(word in lower_text for word in ["time", "clock", "what time", "current time", "time now"]):
        time_info = get_current_time()
        reply = f"The current time is {time_info['time_12h']} on {time_info['date_full']} in {time_info['location']}."
        return jsonify({
            "text": reply,
            "source": "realtime_info",
            "data": time_info,
            "type": "time"
        })
    
    # Check for date-related queries
    elif any(word in lower_text for word in ["date", "today", "day", "what day", "today's date"]):
        time_info = get_current_time()
        reply = f"Today is {time_info['date_full']}."
        return jsonify({
            "text": reply,
            "source": "realtime_info",
            "data": time_info,
            "type": "time"
        })
    
    # Check for weather queries
    elif any(word in lower_text for word in ["weather", "temperature", "forecast", "rain", "sunny", "hot", "cold"]):
        if OPENWEATHER_API_KEY:
            weather_info = get_weather_info()
            if "error" not in weather_info:
                reply = f"The current weather in {weather_info['location']} is {weather_info['description']} with a temperature of {weather_info['temperature']}°C. It feels like {weather_info['feels_like']}°C. Humidity is {weather_info['humidity']}% with {weather_info['wind_speed']} m/s wind speed."
                return jsonify({
                    "text": reply,
                    "source": "realtime_info",
                    "data": weather_info,
                    "type": "weather"
                })
            else:
                reply = f"I couldn't fetch weather data: {weather_info['error']}"
        else:
            reply = "I need an OpenWeatherMap API key to check the weather. You can add it to your .env file as OPENWEATHER_API_KEY."
        return jsonify({"text": reply})
    
    # Check for system info queries
    elif any(word in lower_text for word in ["system", "cpu", "memory", "ram", "disk", "storage", "computer status"]):
        system_info = get_system_info()
        reply = f"Your system has {system_info['memory']['usage_percent']}% memory usage, {system_info['cpu']['cpu_usage_percent']}% CPU usage, and {system_info['disk']['usage_percent']}% disk usage."
        return jsonify({
            "text": reply,
            "source": "realtime_info",
            "data": system_info,
            "type": "system"
        })
    
    # Check for joke requests
    elif any(word in lower_text for word in ["joke", "funny", "make me laugh", "tell me a joke"]):
        joke = get_joke()
        return jsonify({
            "text": f"Here's a joke for you: {joke}",
            "source": "realtime_info",
            "type": "joke"
        })
    
    # Check for fact requests
    elif any(word in lower_text for word in ["fact", "interesting", "did you know", "tell me a fact"]):
        fact = get_fact()
        return jsonify({
            "text": f"Here's an interesting fact: {fact}",
            "source": "realtime_info",
            "type": "fact"
        })
    
    # Check for quote requests
    elif any(word in lower_text for word in ["quote", "inspiration", "motivation", "inspirational quote"]):
        quote_data = get_quote()
        reply = f'"{quote_data["quote"]}" - {quote_data["author"]}'
        return jsonify({
            "text": reply,
            "source": "realtime_info",
            "type": "quote"
        })

    # ------------------ 4. Normal AI behaviour (Groq with memory) ------------------
    messages = [
        {
            "role": "system",
            "content": (
                "You are Aiden – a calm, confident male AI assistant. "
                "You speak mainly in clear English, but you can understand Hinglish. "
                "You are friendly, helpful, and explain things step by step, "
                "without over-complicating. Assume the user is from India. "
                "You have access to real-time information like time, weather, system status, jokes, facts, and quotes. "
                "When asked about these things, provide accurate and helpful information."
            ),
        }
    ]

    # history is expected as list of {role: "user"/"assistant", content: "..."}
    for msg in history[-12:]:
        role = msg.get("role")
        content = msg.get("content")
        if role in ("user", "assistant") and isinstance(content, str):
            messages.append({"role": role, "content": content})

    messages.append({"role": "user", "content": user_text})

    if client:
        try:
            chat = client.chat.completions.create(
                model=GROQ_MODEL,
                messages=messages,
                max_tokens=600,
                temperature=0.7,
            )

            answer = chat.choices[0].message.content.strip()
            return jsonify(
                {
                    "text": answer,
                    "source": "groq",
                    "model": GROQ_MODEL,
                }
            )

        except Exception as e:
            print("❌ Groq API error:", repr(e))
            return jsonify(
                {
                    "text": fallback_reply(user_text),
                    "source": "fallback",
                    "model": GROQ_MODEL,
                    "warning": f"Groq error: {type(e).__name__}",
                }
            )

    # No Groq client → offline mode
    return jsonify(
        {
            "text": fallback_reply(user_text),
            "source": "fallback",
            "model": None,
            "warning": "Groq client not configured",
        }
    )

# ---------------------------------------------------------------------
# Run server
# ---------------------------------------------------------------------
if __name__ == "__main__":
    print("=" * 60)
    print("🚀 Aiden Voice Assistant Backend Started")
    print("📍 Base URL: http://127.0.0.1:5000")
    print("✅ Endpoints:")
    print('   GET  /health')
    print('   GET  /api/system    - System information')
    print('   GET  /api/time      - Current time')
    print('   GET  /api/weather   - Weather information')
    print('   GET  /api/news      - News headlines')
    print('   GET  /api/crypto    - Cryptocurrency prices')
    print('   GET  /api/stocks    - Stock prices')
    print('   GET  /api/joke      - Random joke')
    print('   GET  /api/fact      - Random fact')
    print('   GET  /api/quote     - Inspirational quote')
    print('   GET  /api/realtime  - All real-time data')
    print('   POST /process       - Chat endpoint')
    print("------------------------------------------------------------")
    if client:
        print(f"✓ Groq client configured – using model: {GROQ_MODEL}")
    else:
        print("⚠ No Groq API key or Groq library – using only offline replies")
        print("   To enable AI, create .env with GROQ_API_KEY=your_key_here")
    
    if OPENWEATHER_API_KEY:
        print("✓ OpenWeatherMap API configured")
    else:
        print("⚠ OpenWeatherMap API not configured – weather features limited")
        print("   Add OPENWEATHER_API_KEY to .env for weather features")
    
    if NEWS_API_KEY:
        print("✓ News API configured")
    else:
        print("⚠ News API not configured – news features limited")
        print("   Add NEWS_API_KEY to .env for news features")
    
    print("=" * 60)
    app.run(host="0.0.0.0", port=5000, debug=True)