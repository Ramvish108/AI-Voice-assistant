VOICE ASSISTANT – SETUP & USAGE
================================

This project is a simple browser-based voice assistant:

- The FRONTEND runs in your browser (index.html).
- The BACKEND is a Python Flask API that replies to your messages.
- Voice input and output are handled completely in the browser using Web APIs.

--------------------------------
1. FOLDER STRUCTURE
--------------------------------

AI/
  voice-assistant/
    backend/
      app.py
      requirements.txt
    frontend/
      index.html
      style.css
      scripts.js

--------------------------------
2. INSTALL DEPENDENCIES (BACKEND)
--------------------------------

1) Open a terminal / command prompt.
2) Go to the backend folder:

   cd AI/voice-assistant/backend

3) (Optional but recommended) Create a virtual environment:

   python -m venv venv
   # Windows:
   venv\Scripts\activate
   # Linux / macOS:
   source venv/bin/activate

4) Install required packages:

   pip install -r requirements.txt


--------------------------------
3. (OPTIONAL) ENABLE OPENAI AI REPLIES
--------------------------------

If you want real AI-powered answers:

1) Create a file named .env INSIDE the "voice-assistant" folder
   or inside the "backend" folder.

   Example content of .env:

   OPENAI_API_KEY=your_api_key_here

2) The backend will automatically detect this and use OpenAI
   for smarter responses (fallback responses still work without it).


--------------------------------
4. RUN THE BACKEND SERVER
--------------------------------

From the backend folder:

   python app.py

You should see:

   Voice Assistant Backend Started
   Base URL: http://127.0.0.1:5000

Leave this terminal window OPEN while you use the assistant.


--------------------------------
5. OPEN THE FRONTEND (VOICE INTERFACE)
--------------------------------

1) Open AI/voice-assistant/frontend/index.html in your browser
   (Chrome is recommended because it supports the Web Speech API).

   - You can double-click the file, or
   - Drag and drop it into Chrome.

2) Make sure to allow microphone access when the browser asks.

3) Click the microphone button and start talking.

   - The browser will send your text to:
     http://127.0.0.1:5000/process
   - The Flask backend will answer, and your browser will speak the answer.

Enjoy your voice-only assistant! :)
