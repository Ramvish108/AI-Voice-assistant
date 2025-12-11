from flask import Flask, request, jsonify
from flask_cors import CORS
import os
from dotenv import load_dotenv
from datetime import datetime
import json

load_dotenv()
app = Flask(__name__)
CORS(app)

# Simple responses database
RESPONSES = {
    'hello': 'Hello! How can I assist you today?',
    'hi': 'Hi there! Nice to meet you!',
    'how are you': 'I\'m doing great, thank you! How about you?',
    'what is your name': 'I\'m your personal voice assistant!',
    'what can you do': 'I can chat with you, tell you the time, and answer questions!',
    'tell me a joke': 'Why did the computer go to therapy? It had too many bytes of emotional baggage!',
    'what time is it': None,  # Will be generated dynamically
    'thank you': 'You\'re very welcome!',
    'goodbye': 'Goodbye! Have a wonderful day!',
    'who created you': 'I was created by a developer learning to build voice assistants!'
}

@app.route('/')
def home():
    return jsonify({"message": "Voice Assistant API", "status": "running"})

@app.route('/process', methods=['POST'])
def process():
    try:
        data = request.json
        text = data.get('text', '').lower().strip()
        
        if not text:
            return jsonify({"error": "No text provided"}), 400
        
        # Check for time query
        if 'time' in text:
            current_time = datetime.now().strftime("%I:%M %p")
            response = f"The current time is {current_time}"
        else:
            # Find matching response
            response = None
            for key in RESPONSES:
                if key in text:
                    if key == 'what time is it':
                        current_time = datetime.now().strftime("%I:%M %p")
                        response = f"The current time is {current_time}"
                    else:
                        response = RESPONSES[key]
                    break
            
            if not response:
                response = f"I heard you say: '{text}'. That's interesting!"
        
        return jsonify({
            "text": response,
            "user_input": text,
            "status": "success"
        })
        
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/health', methods=['GET'])
def health():
    return jsonify({"status": "healthy"})

if __name__ == '__main__':
    print("🚀 Voice Assistant Backend Started")
    print("📍 http://localhost:5000")
    print("📝 POST to /process with JSON: {\"text\": \"your message\"}")
    app.run(debug=True, port=5000)