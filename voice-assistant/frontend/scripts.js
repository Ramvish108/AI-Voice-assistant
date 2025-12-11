// Simple debug logging
console.log("Script loading...");

class AidenAssistant {
    constructor() {
        console.log("AidenAssistant constructor called");
        
        // Initialize state
        this.isListening = false;
        this.isSpeaking = false;
        this.pendingConfirmation = null;
        this.backendConnected = false;
        this.commandHistory = [];
        this.startTime = Date.now();
        this.commandCount = 0;
        this.realtimeData = {
            system: null,
            time: null,
            weather: null,
            lastUpdated: null
        };
        
        // Backend URL
        this.backendUrl = "http://127.0.0.1:5000";
        
        // Initialize components
        this.initializeComponents();
        this.setupEventListeners();
        this.initializeSpeechRecognition();
        this.checkBackendConnection();
        this.updateUptime();
        
        // Show welcome message
        this.showWelcomeMessage();
        
        // Start real-time data updates
        this.startRealtimeUpdates();
        
        // Update stats every second
        setInterval(() => this.updateUptime(), 1000);
        
        // Update time display every second
        setInterval(() => this.updateRealtimeDisplays(), 1000);
        
        // Update initial progress bar
        setTimeout(() => {
            const progress = document.getElementById('ai-progress');
            if (progress) {
                progress.style.width = '70%';
            }
        }, 500);
        
        // Initialize speech synthesis voices
        this.loadVoices();
    }

    initializeComponents() {
        console.log("Initializing components...");
        
        // Get DOM elements
        this.micButton = document.getElementById('mic-button');
        this.stopButton = document.getElementById('stop-button');
        this.stopVoiceButton = document.getElementById('stop-voice-button');
        this.repeatButton = document.getElementById('repeat-button');
        this.themeToggle = document.getElementById('theme-toggle-btn');
        this.clearChatButton = document.getElementById('clear-chat');
        this.toggleAppsButton = document.getElementById('toggle-apps');
        this.confirmYes = document.getElementById('confirm-yes');
        this.confirmNo = document.getElementById('confirm-no');
        
        // Status elements
        this.statusDot = document.getElementById('status-dot');
        this.statusText = document.getElementById('status-text');
        this.backendStatus = document.getElementById('backend-status');
        this.backendModel = document.getElementById('backend-model');
        this.modelIndicator = document.getElementById('model-indicator');
        
        // Stats elements
        this.commandCountElement = document.getElementById('command-count');
        this.uptimeElement = document.getElementById('uptime');
        this.latencyElement = document.getElementById('latency');
        
        // Chat elements
        this.chatMessages = document.getElementById('chat-messages');
        this.typingIndicator = document.getElementById('typing-indicator');
        this.voiceVisualizer = document.getElementById('voice-visualizer');
        this.confirmDialog = document.getElementById('confirm-dialog');
        this.confirmMessage = document.getElementById('confirm-message');
        
        // Initialize speech synthesis
        this.synth = window.speechSynthesis;
        this.currentUtterance = null;
        this.voices = [];
        
        // Log element status
        console.log("Mic button:", this.micButton);
        console.log("Theme toggle:", this.themeToggle);
        console.log("Chat messages:", this.chatMessages);
        
        // Check speech recognition support
        this.supportsSpeechRecognition = ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window);
        
        if (!this.supportsSpeechRecognition) {
            this.showToast('Speech Recognition', 'Not supported in this browser. Please use Chrome.', 'warning');
            this.updateStatus('error', 'Speech not supported');
            if (this.micButton) this.micButton.disabled = true;
        }
    }

    async startRealtimeUpdates() {
        // Fetch real-time data immediately
        await this.fetchRealtimeData();
        
        // Update real-time data every 30 seconds
        setInterval(() => this.fetchRealtimeData(), 30000);
    }

    async fetchRealtimeData() {
        try {
            console.log("Fetching real-time data...");
            const startTime = Date.now();
            const response = await fetch(`${this.backendUrl}/api/realtime`);
            const latency = Date.now() - startTime;
            
            if (this.latencyElement) {
                this.latencyElement.textContent = `${latency}ms`;
            }
            
            if (response.ok) {
                const data = await response.json();
                this.realtimeData = {
                    ...data,
                    lastUpdated: new Date().toISOString()
                };
                
                // Update all displays
                this.updateRealtimeDisplays();
                
                // Update backend status
                if (this.backendStatus) {
                    this.backendStatus.textContent = 'Connected';
                    this.backendStatus.className = 'status-badge connected';
                }
                
                // Update model name in footer
                if (document.getElementById('model-name')) {
                    const modelName = data.model ? data.model.split('-')[0] : 'Offline';
                    document.getElementById('model-name').textContent = modelName;
                    if (this.modelIndicator) {
                        this.modelIndicator.textContent = modelName;
                    }
                }
            } else {
                throw new Error(`HTTP ${response.status}`);
            }
        } catch (error) {
            console.error('Error fetching real-time data:', error);
            this.realtimeData = {
                system: null,
                time: null,
                weather: null,
                lastUpdated: null
            };
            
            if (this.backendStatus) {
                this.backendStatus.textContent = 'Disconnected';
                this.backendStatus.className = 'status-badge disconnected';
            }
            
            // Update displays with error state
            this.updateRealtimeDisplays();
        }
    }

    updateRealtimeDisplays() {
        // Update time display
        const now = new Date();
        const timeString = now.toLocaleTimeString([], { 
            hour: '2-digit', 
            minute: '2-digit',
            second: '2-digit'
        });
        const dateString = now.toLocaleDateString([], {
            weekday: 'short',
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
        
        if (document.getElementById('current-time')) {
            document.getElementById('current-time').textContent = timeString;
        }
        if (document.getElementById('current-date')) {
            document.getElementById('current-date').textContent = dateString;
        }
        
        // Update weather display if data is available
        if (this.realtimeData.weather && !this.realtimeData.weather.error) {
            const weather = this.realtimeData.weather;
            if (document.getElementById('weather-temp')) {
                document.getElementById('weather-temp').textContent = 
                    weather.temperature ? `${Math.round(weather.temperature)}°C` : '--°C';
            }
            if (document.getElementById('weather-desc')) {
                document.getElementById('weather-desc').textContent = 
                    weather.description || '--';
            }
            if (document.getElementById('weather-location')) {
                document.getElementById('weather-location').textContent = 
                    weather.location || '--';
            }
        } else {
            // Show placeholder for weather
            if (document.getElementById('weather-temp')) {
                document.getElementById('weather-temp').textContent = '--°C';
            }
            if (document.getElementById('weather-desc')) {
                document.getElementById('weather-desc').textContent = 'Loading...';
            }
            if (document.getElementById('weather-location')) {
                document.getElementById('weather-location').textContent = '--';
            }
        }
        
        // Update system stats display
        if (this.realtimeData.system) {
            const system = this.realtimeData.system;
            if (document.getElementById('cpu-usage')) {
                document.getElementById('cpu-usage').textContent = 
                    system.cpu?.cpu_usage_percent ? 
                    `${Math.round(system.cpu.cpu_usage_percent)}%` : '--%';
            }
            if (document.getElementById('memory-usage')) {
                document.getElementById('memory-usage').textContent = 
                    system.memory?.usage_percent ? 
                    `${Math.round(system.memory.usage_percent)}%` : '--%';
            }
            if (document.getElementById('disk-usage')) {
                document.getElementById('disk-usage').textContent = 
                    system.disk?.usage_percent ? 
                    `${Math.round(system.disk.usage_percent)}%` : '--%';
            }
        } else {
            // Show placeholder for system info
            if (document.getElementById('cpu-usage')) {
                document.getElementById('cpu-usage').textContent = '--%';
            }
            if (document.getElementById('memory-usage')) {
                document.getElementById('memory-usage').textContent = '--%';
            }
            if (document.getElementById('disk-usage')) {
                document.getElementById('disk-usage').textContent = '--%';
            }
        }
    }

    loadVoices() {
        // Load available voices
        this.voices = this.synth.getVoices();
        if (this.voices.length === 0) {
            this.synth.onvoiceschanged = () => {
                this.voices = this.synth.getVoices();
            };
        }
    }

    setupEventListeners() {
        console.log("Setting up event listeners...");
        
        // Theme toggle
        if (this.themeToggle) {
            this.themeToggle.addEventListener('click', (e) => {
                e.preventDefault();
                console.log("Theme toggle clicked");
                const currentTheme = document.body.getAttribute('data-theme');
                const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
                document.body.setAttribute('data-theme', newTheme);
                localStorage.setItem('theme', newTheme);
                this.showToast('Theme Changed', `Switched to ${newTheme} mode`, 'info');
            });
        } else {
            console.error("Theme toggle button not found!");
        }

        // Mic button
        if (this.micButton) {
            this.micButton.addEventListener('click', (e) => {
                e.preventDefault();
                console.log("Mic button clicked");
                if (this.isListening) return;
                this.startListening();
            });
        } else {
            console.error("Mic button not found!");
        }

        // Stop button
        if (this.stopButton) {
            this.stopButton.addEventListener('click', (e) => {
                e.preventDefault();
                console.log("Stop button clicked");
                if (this.recognition && this.isListening) {
                    this.recognition.stop();
                }
            });
        }

        // Stop voice button
        if (this.stopVoiceButton) {
            this.stopVoiceButton.addEventListener('click', (e) => {
                e.preventDefault();
                console.log("Stop voice button clicked");
                if (this.synth) {
                    this.synth.cancel();
                    this.isSpeaking = false;
                    this.stopVoiceButton.disabled = true;
                    this.updateStatus('ready', 'Speech stopped');
                    this.showToast('Voice', 'Speech stopped', 'info');
                }
            });
        }

        // Repeat button
        if (this.repeatButton) {
            this.repeatButton.addEventListener('click', (e) => {
                e.preventDefault();
                console.log("Repeat button clicked");
                const lastAssistantMessage = this.commandHistory
                    .filter(msg => msg.role === 'assistant')
                    .pop();
                if (lastAssistantMessage) {
                    this.speak(lastAssistantMessage.content);
                }
            });
        }

        // Clear chat button
        if (this.clearChatButton) {
            this.clearChatButton.addEventListener('click', (e) => {
                e.preventDefault();
                console.log("Clear chat button clicked");
                this.clearChat();
            });
        }

        // Toggle apps button
        if (this.toggleAppsButton) {
            this.toggleAppsButton.addEventListener('click', (e) => {
                e.preventDefault();
                console.log("Toggle apps button clicked");
                const appsCard = document.getElementById('apps-card');
                if (appsCard) {
                    appsCard.style.display = appsCard.style.display === 'none' ? 'block' : 'none';
                }
            });
        }

        // App buttons
        document.querySelectorAll('.app-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                const app = e.currentTarget.dataset.app;
                console.log(`App button clicked: ${app}`);
                this.handleAppCommand(app);
            });
        });

        // Hint chips
        document.querySelectorAll('.hint-chip').forEach(chip => {
            chip.addEventListener('click', (e) => {
                e.preventDefault();
                const text = e.currentTarget.textContent.replace(/"/g, '');
                console.log(`Hint chip clicked: ${text}`);
                if (text) {
                    this.processUserInput(text);
                }
            });
        });

        // Real-time box action buttons
        document.querySelectorAll('.box-action').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                const button = e.currentTarget;
                if (button.onclick) {
                    button.onclick();
                }
            });
        });

        // Quick action buttons
        document.querySelectorAll('.quick-action-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                const button = e.currentTarget;
                if (button.onclick) {
                    button.onclick();
                }
            });
        });

        // Confirmation dialog
        if (this.confirmYes) {
            this.confirmYes.addEventListener('click', (e) => {
                e.preventDefault();
                console.log("Confirm Yes clicked");
                this.handleConfirmation(true);
            });
        }

        if (this.confirmNo) {
            this.confirmNo.addEventListener('click', (e) => {
                e.preventDefault();
                console.log("Confirm No clicked");
                this.handleConfirmation(false);
            });
        }
        
        console.log("Event listeners setup complete");
    }

    initializeSpeechRecognition() {
        if (!this.supportsSpeechRecognition) {
            console.log("Speech recognition not supported");
            return;
        }

        try {
            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            this.recognition = new SpeechRecognition();
            
            // Configure recognition
            this.recognition.lang = 'en-US';
            this.recognition.continuous = false;
            this.recognition.interimResults = false;
            this.recognition.maxAlternatives = 1;

            // Event handlers
            this.recognition.onstart = () => {
                console.log("Speech recognition started");
                this.isListening = true;
                this.updateStatus('listening', 'Listening...');
                this.animateVoiceVisualizer(true);
                if (this.micButton) this.micButton.disabled = true;
                if (this.stopButton) this.stopButton.disabled = false;
                this.showToast('Listening', 'Speak now...', 'info');
            };

            this.recognition.onend = () => {
                console.log("Speech recognition ended");
                this.isListening = false;
                this.animateVoiceVisualizer(false);
                if (this.micButton) this.micButton.disabled = false;
                if (this.stopButton) this.stopButton.disabled = true;
                this.updateStatus('ready', 'Ready');
            };

            this.recognition.onerror = (event) => {
                console.error('Speech recognition error:', event.error);
                this.updateStatus('error', 'Error listening');
                this.showToast('Listening Error', 'Could not recognize speech', 'error');
                if (this.micButton) this.micButton.disabled = false;
                if (this.stopButton) this.stopButton.disabled = true;
            };

            this.recognition.onresult = (event) => {
                const transcript = event.results[0][0].transcript.trim();
                console.log("Speech recognized:", transcript);
                this.processUserInput(transcript);
            };
            
            console.log("Speech recognition initialized successfully");
        } catch (error) {
            console.error("Failed to initialize speech recognition:", error);
            this.showToast('Error', 'Failed to initialize speech recognition', 'error');
        }
    }

    async checkBackendConnection() {
        try {
            console.log("Checking backend connection...");
            const startTime = Date.now();
            const response = await fetch(`${this.backendUrl}/health`);
            const data = await response.json();
            const latency = Date.now() - startTime;

            this.backendConnected = data.groq_configured || false;
            
            if (response.ok) {
                if (this.backendStatus) {
                    this.backendStatus.textContent = 'Connected';
                    this.backendStatus.className = 'status-badge connected';
                }
                if (this.backendModel) {
                    this.backendModel.textContent = data.model || 'Offline';
                }
                if (this.modelIndicator) {
                    this.modelIndicator.textContent = data.model ? data.model.split('-')[0] : 'Groq';
                }
                if (this.latencyElement) {
                    this.latencyElement.textContent = `${latency}ms`;
                }
                
                // Update progress bar
                const progressBar = document.getElementById('ai-progress');
                if (progressBar) {
                    progressBar.style.width = '100%';
                }
                
                // Update model name in footer
                if (document.getElementById('model-name')) {
                    document.getElementById('model-name').textContent = data.model ? data.model.split('-')[0] : 'Offline';
                }
                
                this.showToast('Backend Connected', `Model: ${data.model}`, 'success');
                console.log("Backend connected successfully");
            }
        } catch (error) {
            console.error('Backend connection error:', error);
            this.backendConnected = false;
            if (this.backendStatus) {
                this.backendStatus.textContent = 'Disconnected';
                this.backendStatus.className = 'status-badge disconnected';
            }
            if (this.backendModel) {
                this.backendModel.textContent = 'Offline';
            }
            if (this.modelIndicator) {
                this.modelIndicator.textContent = 'Offline';
            }
            if (document.getElementById('model-name')) {
                document.getElementById('model-name').textContent = 'Offline';
            }
            
            // Update progress bar
            const progressBar = document.getElementById('ai-progress');
            if (progressBar) {
                progressBar.style.width = '30%';
            }
            
            this.showToast('Backend Error', 'Could not connect to server', 'error');
        }
    }

    updateStatus(state, message) {
        if (!this.statusDot || !this.statusText) return;
        
        this.statusDot.className = 'status-dot';
        this.statusDot.classList.add(state);
        this.statusText.textContent = message;
    }

    animateVoiceVisualizer(animate) {
        if (!this.voiceVisualizer) return;
        
        const bars = this.voiceVisualizer.querySelectorAll('.visualizer-bar');
        bars.forEach(bar => {
            if (animate) {
                bar.style.animationPlayState = 'running';
                bar.style.opacity = '1';
            } else {
                bar.style.animationPlayState = 'paused';
                bar.style.opacity = '0.5';
            }
        });
    }

    showWelcomeMessage() {
        if (!this.chatMessages) return;
        
        const welcomeMessage = `
            <div class="message-row assistant">
                <div class="message-avatar">
                    <i class="fas fa-robot"></i>
                </div>
                <div class="message-content">
                    <div class="message-bubble">
                        <h3>Hello! I'm Aiden</h3>
                        <p>Your intelligent voice assistant with real-time information features!</p>
                        <p style="margin-top: 12px;">I can help you with:</p>
                        <ul style="margin-top: 8px; padding-left: 20px; color: var(--text-secondary);">
                            <li>📅 Date and time information</li>
                            <li>🌤️ Weather updates and forecasts</li>
                            <li>💻 System monitoring (CPU, Memory, Disk)</li>
                            <li>😂 Jokes and interesting facts</li>
                            <li>💡 Inspirational quotes</li>
                            <li>📰 News headlines (if configured)</li>
                            <li>🖥️ Opening applications</li>
                            <li>❓ Answering questions using AI</li>
                        </ul>
                        <p style="margin-top: 12px;">Click the microphone button and speak, or use the quick app buttons below.</p>
                        <div class="quick-commands" style="margin-top: 15px; display: flex; flex-wrap: wrap; gap: 8px;">
                            <span class="quick-command" onclick="window.aiden.processUserInput('What time is it?')">What time is it?</span>
                            <span class="quick-command" onclick="window.aiden.processUserInput('What is the weather?')">Weather</span>
                            <span class="quick-command" onclick="window.aiden.processUserInput('System status')">System Info</span>
                            <span class="quick-command" onclick="window.aiden.processUserInput('Tell me a joke')">Joke</span>
                            <span class="quick-command" onclick="window.aiden.processUserInput('Tell me a fact')">Fact</span>
                            <span class="quick-command" onclick="window.aiden.processUserInput('Inspirational quote')">Quote</span>
                        </div>
                    </div>
                    <div class="message-time">${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                </div>
            </div>
        `;
        
        this.chatMessages.innerHTML = welcomeMessage;
        
        // Add CSS for quick commands
        if (!document.querySelector('#quick-command-styles')) {
            const style = document.createElement('style');
            style.id = 'quick-command-styles';
            style.textContent = `
                .quick-command {
                    background: var(--bg-tertiary);
                    color: var(--text-secondary);
                    padding: 6px 12px;
                    border-radius: 20px;
                    font-size: 12px;
                    cursor: pointer;
                    transition: all 0.2s ease;
                    border: 1px solid var(--glass-border);
                }
                .quick-command:hover {
                    background: var(--primary);
                    color: white;
                    transform: translateY(-1px);
                }
            `;
            document.head.appendChild(style);
        }
    }

    async processUserInput(text) {
        if (!text.trim()) return;
        
        console.log("Processing user input:", text);
        
        // Add user message to chat
        this.addMessage('user', text);
        
        // Update command count
        this.commandCount++;
        if (this.commandCountElement) {
            this.commandCountElement.textContent = this.commandCount;
        }
        
        // Save to history
        this.commandHistory.push({ role: 'user', content: text });
        
        // Show typing indicator
        this.showTypingIndicator(true);
        
        try {
            console.log("Sending request to backend...");
            const startTime = Date.now();
            const response = await fetch(`${this.backendUrl}/process`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify({
                    text: text,
                    history: this.commandHistory.slice(-10)
                })
            });
            
            const latency = Date.now() - startTime;
            if (this.latencyElement) {
                this.latencyElement.textContent = `${latency}ms`;
            }
            
            console.log("Response status:", response.status);
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const data = await response.json();
            console.log("Backend response:", data);
            
            // Hide typing indicator
            this.showTypingIndicator(false);
            
            // Handle different response types
            if (data.source === 'local_action_pending') {
                // Show confirmation dialog
                const app = this.detectAppFromText(text);
                this.pendingConfirmation = {
                    type: 'app',
                    app: app,
                    message: data.text
                };
                this.showConfirmationDialog(data.text);
            } else if (data.source === 'realtime_info') {
                // Handle real-time information response
                this.addMessage('assistant', data.text);
                this.commandHistory.push({ role: 'assistant', content: data.text });
                
                // Format and display additional data if available
                if (data.data) {
                    this.displayRealtimeData(data.data, data.type);
                }
                
                this.speak(data.text);
            } else {
                // Normal AI response
                this.addMessage('assistant', data.text);
                this.commandHistory.push({ role: 'assistant', content: data.text });
                this.speak(data.text);
            }
            
        } catch (error) {
            console.error('Backend error:', error);
            this.showTypingIndicator(false);
            const errorMessage = 'Sorry, I encountered an error. Please make sure the backend server is running on http://127.0.0.1:5000';
            this.addMessage('assistant', errorMessage);
            this.showToast('Connection Error', 'Could not reach backend server', 'error');
        }
    }

    displayRealtimeData(data, type) {
        // Create a formatted display for real-time data
        let formattedData = '';
        
        switch(type) {
            case 'time':
                formattedData = `
                    <div class="realtime-data-card" style="margin-top: 10px; padding: 10px; background: var(--bg-tertiary); border-radius: 8px; border-left: 4px solid #3b82f6;">
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <div>
                                <strong>📍 ${data.location}</strong><br>
                                <span style="font-size: 24px; font-weight: bold;">${data.time_12h}</span><br>
                                <span>${data.date_full}</span>
                            </div>
                            <i class="fas fa-clock" style="font-size: 32px; color: #3b82f6;"></i>
                        </div>
                    </div>
                `;
                break;
                
            case 'weather':
                if (!data.error) {
                    const tempColor = data.temperature > 30 ? '#ef4444' : data.temperature < 10 ? '#3b82f6' : '#10b981';
                    formattedData = `
                        <div class="realtime-data-card" style="margin-top: 10px; padding: 10px; background: var(--bg-tertiary); border-radius: 8px; border-left: 4px solid ${tempColor};">
                            <div style="display: flex; justify-content: space-between; align-items: center;">
                                <div>
                                    <strong>🌤️ ${data.location}</strong><br>
                                    <span style="font-size: 24px; font-weight: bold; color: ${tempColor};">${data.temperature}°C</span><br>
                                    <span>Feels like ${data.feels_like}°C • ${data.description}</span><br>
                                    <small>💧 ${data.humidity}% • 💨 ${data.wind_speed} m/s</small>
                                </div>
                                <i class="fas fa-cloud-sun" style="font-size: 32px; color: ${tempColor};"></i>
                            </div>
                        </div>
                    `;
                }
                break;
                
            case 'system':
                const cpuColor = data.cpu?.cpu_usage_percent > 80 ? '#ef4444' : data.cpu?.cpu_usage_percent > 60 ? '#f59e0b' : '#10b981';
                const memoryColor = data.memory?.usage_percent > 80 ? '#ef4444' : data.memory?.usage_percent > 60 ? '#f59e0b' : '#10b981';
                const diskColor = data.disk?.usage_percent > 80 ? '#ef4444' : data.disk?.usage_percent > 60 ? '#f59e0b' : '#10b981';
                
                formattedData = `
                    <div class="realtime-data-card" style="margin-top: 10px; padding: 10px; background: var(--bg-tertiary); border-radius: 8px; border-left: 4px solid #8b5cf6;">
                        <strong>🖥️ System Status</strong>
                        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 8px;">
                            <div style="text-align: center;">
                                <div style="font-size: 18px; font-weight: bold; color: ${cpuColor};">${data.cpu?.cpu_usage_percent || 0}%</div>
                                <small>CPU</small>
                            </div>
                            <div style="text-align: center;">
                                <div style="font-size: 18px; font-weight: bold; color: ${memoryColor};">${data.memory?.usage_percent || 0}%</div>
                                <small>Memory</small>
                            </div>
                            <div style="text-align: center;">
                                <div style="font-size: 18px; font-weight: bold; color: ${diskColor};">${data.disk?.usage_percent || 0}%</div>
                                <small>Disk</small>
                            </div>
                        </div>
                    </div>
                `;
                break;
                
            case 'joke':
                formattedData = `
                    <div class="realtime-data-card" style="margin-top: 10px; padding: 10px; background: var(--bg-tertiary); border-radius: 8px; border-left: 4px solid #f59e0b;">
                        <div style="display: flex; align-items: center; gap: 10px;">
                            <i class="fas fa-face-laugh" style="font-size: 24px; color: #f59e0b;"></i>
                            <span style="font-style: italic;">"${data}"</span>
                        </div>
                    </div>
                `;
                break;
        }
        
        if (formattedData) {
            // Add formatted data to the last assistant message
            const lastMessage = this.chatMessages.querySelector('.message-row.assistant:last-child .message-bubble');
            if (lastMessage) {
                lastMessage.innerHTML += formattedData;
            }
        }
    }

    async getNews() {
        try {
            const response = await fetch(`${this.backendUrl}/api/news`);
            if (response.ok) {
                const data = await response.json();
                if (data.articles && data.articles.length > 0) {
                    const newsText = `Here are the latest news headlines: ${data.articles.slice(0, 3).map(article => article.title).join('. ')}`;
                    this.addMessage('assistant', newsText);
                    this.commandHistory.push({ role: 'assistant', content: newsText });
                    this.speak(newsText);
                } else {
                    this.addMessage('assistant', "Sorry, I couldn't fetch the latest news right now.");
                }
            }
        } catch (error) {
            console.error('Error fetching news:', error);
            this.addMessage('assistant', "I couldn't fetch the latest news. Please check your News API configuration.");
        }
    }

    handleAppCommand(appName) {
        const appNames = {
            'chrome': 'Google Chrome',
            'calculator': 'Calculator',
            'explorer': 'File Explorer',
            'word': 'Microsoft Word',
            'excel': 'Microsoft Excel',
            'youtube': 'YouTube',
            'vscode': 'VS Code',
            'notepad': 'Notepad',
            'powerpoint': 'PowerPoint'
        };
        
        const appDisplayName = appNames[appName] || appName;
        this.addMessage('user', `Open ${appDisplayName}`);
        this.processUserInput(`open ${appName}`);
    }

    detectAppFromText(text) {
        const lowerText = text.toLowerCase();
        if (lowerText.includes('chrome')) return 'chrome';
        if (lowerText.includes('calculator')) return 'calculator';
        if (lowerText.includes('explorer') || lowerText.includes('files')) return 'explorer';
        if (lowerText.includes('word')) return 'word';
        if (lowerText.includes('excel')) return 'excel';
        if (lowerText.includes('youtube')) return 'youtube';
        if (lowerText.includes('vscode') || lowerText.includes('visual studio')) return 'vscode';
        if (lowerText.includes('notepad')) return 'notepad';
        if (lowerText.includes('powerpoint') || lowerText.includes('ppt')) return 'powerpoint';
        return null;
    }

    showConfirmationDialog(message) {
        if (!this.confirmDialog || !this.confirmMessage) return;
        
        this.confirmMessage.textContent = message;
        this.confirmDialog.style.display = 'flex';
    }

    hideConfirmationDialog() {
        if (!this.confirmDialog) return;
        
        this.confirmDialog.style.display = 'none';
    }

    async handleConfirmation(confirmed) {
        this.hideConfirmationDialog();
        
        if (confirmed && this.pendingConfirmation) {
            // Send confirmation to backend
            try {
                const response = await fetch(`${this.backendUrl}/process`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        text: 'yes',
                        history: this.commandHistory.slice(-10)
                    })
                });
                
                const data = await response.json();
                this.addMessage('assistant', data.text);
                this.commandHistory.push({ role: 'assistant', content: data.text });
                
                if (data.action === 'open_app' || data.source === 'local_action') {
                    this.showToast('Success', 'Application opened successfully!', 'success');
                }
            } catch (error) {
                console.error('Confirmation error:', error);
                this.showToast('Error', 'Failed to open application', 'error');
            }
        } else {
            // Send cancellation
            try {
                const response = await fetch(`${this.backendUrl}/process`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        text: 'no',
                        history: this.commandHistory.slice(-10)
                    })
                });
                
                const data = await response.json();
                this.addMessage('assistant', data.text);
                this.commandHistory.push({ role: 'assistant', content: data.text });
                this.showToast('Cancelled', 'Action cancelled', 'info');
            } catch (error) {
                console.error('Cancellation error:', error);
            }
        }
        
        this.pendingConfirmation = null;
    }

    addMessage(role, text) {
        if (!this.chatMessages) return;
        
        const messageRow = document.createElement('div');
        messageRow.className = `message-row ${role}`;
        
        const avatar = document.createElement('div');
        avatar.className = 'message-avatar';
        
        const avatarIcon = document.createElement('i');
        avatarIcon.className = role === 'user' ? 'fas fa-user' : 'fas fa-robot';
        avatar.appendChild(avatarIcon);
        
        const messageContent = document.createElement('div');
        messageContent.className = 'message-content';
        
        const messageBubble = document.createElement('div');
        messageBubble.className = 'message-bubble';
        
        const messageText = document.createElement('p');
        messageText.textContent = text;
        messageBubble.appendChild(messageText);
        
        const messageTime = document.createElement('div');
        messageTime.className = 'message-time';
        messageTime.textContent = new Date().toLocaleTimeString([], { 
            hour: '2-digit', 
            minute: '2-digit' 
        });
        
        messageContent.appendChild(messageBubble);
        messageContent.appendChild(messageTime);
        
        if (role === 'user') {
            messageRow.appendChild(messageContent);
            messageRow.appendChild(avatar);
        } else {
            messageRow.appendChild(avatar);
            messageRow.appendChild(messageContent);
        }
        
        this.chatMessages.appendChild(messageRow);
        this.scrollToBottom();
        
        // Add animation
        messageRow.style.opacity = '0';
        messageRow.style.transform = 'translateY(10px)';
        setTimeout(() => {
            messageRow.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
            messageRow.style.opacity = '1';
            messageRow.style.transform = 'translateY(0)';
        }, 10);
    }

    showTypingIndicator(show) {
        if (!this.typingIndicator) return;
        
        if (show) {
            this.typingIndicator.style.display = 'flex';
            this.updateStatus('processing', 'Thinking...');
        } else {
            this.typingIndicator.style.display = 'none';
            this.updateStatus('ready', 'Ready');
        }
    }

    speak(text) {
        if (!this.synth) return;

        try {
            // Cancel any ongoing speech
            this.synth.cancel();
            
            const utterance = new SpeechSynthesisUtterance(text);
            
            // Try to find a male voice
            if (this.voices.length > 0) {
                const maleVoice = this.voices.find(v => 
                    v.name.toLowerCase().includes('male') || 
                    v.name.toLowerCase().includes('google') ||
                    v.name.toLowerCase().includes('english')
                );
                if (maleVoice) {
                    utterance.voice = maleVoice;
                }
            }
            
            // Configure voice
            utterance.pitch = 0.9;
            utterance.rate = 0.95;
            utterance.volume = 1;
            utterance.lang = 'en-US';

            utterance.onstart = () => {
                this.isSpeaking = true;
                this.updateStatus('speaking', 'Speaking...');
                if (this.stopVoiceButton) {
                    this.stopVoiceButton.disabled = false;
                }
            };

            utterance.onend = () => {
                this.isSpeaking = false;
                this.updateStatus('ready', 'Ready');
                if (this.stopVoiceButton) {
                    this.stopVoiceButton.disabled = true;
                }
            };

            utterance.onerror = (event) => {
                console.error('Speech synthesis error:', event);
                this.isSpeaking = false;
                if (this.stopVoiceButton) {
                    this.stopVoiceButton.disabled = true;
                }
                this.updateStatus('ready', 'Ready');
            };

            this.synth.speak(utterance);
            this.currentUtterance = utterance;
            
        } catch (error) {
            console.error('Speech error:', error);
        }
    }

    startListening() {
        if (this.recognition && !this.isListening) {
            try {
                console.log("Starting speech recognition...");
                this.recognition.start();
            } catch (error) {
                console.error('Failed to start recognition:', error);
                this.showToast('Error', 'Failed to start speech recognition', 'error');
            }
        }
    }

    clearChat() {
        if (!this.chatMessages) return;
        
        // Remove all messages except the welcome message
        const messages = this.chatMessages.querySelectorAll('.message-row');
        if (messages.length > 1) {
            Array.from(messages).slice(1).forEach(msg => msg.remove());
            this.commandHistory = [];
            this.showToast('Chat Cleared', 'All messages have been removed', 'info');
        }
    }

    updateUptime() {
        if (!this.uptimeElement) return;
        
        const uptimeMs = Date.now() - this.startTime;
        const hours = Math.floor(uptimeMs / (1000 * 60 * 60));
        const minutes = Math.floor((uptimeMs % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((uptimeMs % (1000 * 60)) / 1000);
        this.uptimeElement.textContent = 
            `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }

    scrollToBottom() {
        if (!this.chatMessages) return;
        
        this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
    }

    showToast(title, message, type = 'info') {
        const toastContainer = document.getElementById('toast-container');
        if (!toastContainer) return;
        
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        
        const iconMap = {
            success: 'fa-circle-check',
            error: 'fa-circle-xmark',
            warning: 'fa-triangle-exclamation',
            info: 'fa-circle-info'
        };
        
        toast.innerHTML = `
            <i class="fas ${iconMap[type] || 'fa-circle-info'}"></i>
            <div class="toast-content">
                <div class="toast-title">${title}</div>
                <div class="toast-message">${message}</div>
            </div>
        `;
        
        toastContainer.appendChild(toast);
        
        // Remove toast after 3 seconds
        setTimeout(() => {
            if (toast.parentNode === toastContainer) {
                toast.remove();
            }
        }, 3000);
    }
}

// Initialize the assistant when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    console.log("DOM loaded, initializing Aiden Assistant...");
    
    // Load saved theme
    const savedTheme = localStorage.getItem('theme') || 'dark';
    document.body.setAttribute('data-theme', savedTheme);
    
    // Initialize assistant
    try {
        window.aiden = new AidenAssistant();
        console.log("Aiden Assistant initialized successfully");
    } catch (error) {
        console.error("Failed to initialize Aiden Assistant:", error);
        // Show error message in chat
        const chatMessages = document.getElementById('chat-messages');
        if (chatMessages) {
            chatMessages.innerHTML = `
                <div class="message-row assistant">
                    <div class="message-avatar">
                        <i class="fas fa-robot"></i>
                    </div>
                    <div class="message-content">
                        <div class="message-bubble">
                            <h3>Error Initializing</h3>
                            <p>Failed to initialize Aiden Assistant. Please check the console for errors and make sure all files are in the correct location.</p>
                            <p>Error: ${error.message}</p>
                        </div>
                        <div class="message-time">${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                    </div>
                </div>
            `;
        }
    }
});