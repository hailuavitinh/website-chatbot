class WebChatbot {
    constructor() {
        this.chatMessages = document.getElementById('chatMessages');
        this.messageInput = document.getElementById('messageInput');
        this.sendButton = document.getElementById('sendButton');
        this.micButton = document.getElementById('micButton');
        this.chatInputContainer = document.getElementById('chatInputContainer');
        this.recordingOverlay = document.getElementById('recordingOverlay');
        this.recordingTimer = document.getElementById('recordingTimer');
        this.slideToCancelZone = document.getElementById('slideToCancelZone');
        
        // Voice recording properties
        this.mediaRecorder = null;
        this.audioChunks = [];
        this.isRecording = false;
        this.stream = null;
        this.recordingStartTime = null;
        this.recordingInterval = null;
        
        // Touch/slide tracking
        this.initialTouchX = 0;
        this.currentTouchX = 0;
        this.isSlideToCancel = false;
        this.cancelThreshold = 100; // pixels to slide left for cancel
        
        this.initializeEventListeners();
        this.setupFixedResponses();
        this.checkMicrophoneSupport();
    }

    initializeEventListeners() {
        // Send button click
        this.sendButton.addEventListener('click', () => this.sendMessage());
        
        // Enter key press
        this.messageInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.sendMessage();
            }
        });
        
        // Microphone button events (mouse)
        this.micButton.addEventListener('mousedown', (e) => {
            e.preventDefault();
            this.handleRecordingStart(e.clientX);
        });
        
        this.micButton.addEventListener('mouseup', (e) => {
            e.preventDefault();
            this.handleRecordingEnd();
        });
        
        this.micButton.addEventListener('mouseleave', () => {
            if (this.isRecording) {
                this.handleRecordingEnd();
            }
        });
        
        // Mouse move for slide detection
        document.addEventListener('mousemove', (e) => {
            if (this.isRecording) {
                this.handleSlideDetection(e.clientX);
            }
        });
        
        // Microphone button events (touch)
        this.micButton.addEventListener('touchstart', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            this.handleRecordingStart(touch.clientX);
        });
        
        this.micButton.addEventListener('touchend', (e) => {
            e.preventDefault();
            this.handleRecordingEnd();
        });
        
        // Touch move for slide detection
        document.addEventListener('touchmove', (e) => {
            if (this.isRecording) {
                const touch = e.touches[0];
                this.handleSlideDetection(touch.clientX);
            }
        }, { passive: true });
        
        // Auto-focus on input
        this.messageInput.focus();
    }

    setupFixedResponses() {
        this.botResponses = [
            "That's interesting! Tell me more about that.",
            "I understand what you're saying. How can I help you further?",
            "Thanks for sharing! Is there anything specific you'd like to know?",
            "I see! What would you like to explore next?",
            "That's a great question! Let me think about that for you.",
            "I appreciate you reaching out. What else can I assist you with?",
            "Interesting perspective! Would you like to discuss this further?",
            "I'm here to help! What other questions do you have?",
            "That makes sense. Is there anything else I can clarify for you?",
            "Good point! How else can I support you today?"
        ];

        this.specialResponses = {
            'hello': "Hello there! It's great to meet you. How are you doing today?",
            'hi': "Hi! Welcome to our chat. What brings you here today?",
            'how are you': "I'm doing great, thank you for asking! I'm here and ready to help. How are you?",
            'what is your name': "I'm your friendly web chatbot! You can just call me Bot. What's your name?",
            'help': "I'm here to help! You can ask me anything and I'll do my best to assist you. What do you need help with?",
            'bye': "Goodbye! It was wonderful chatting with you. Have a fantastic day!",
            'thanks': "You're very welcome! I'm always happy to help. Is there anything else you'd like to know?",
            'thank you': "You're so welcome! It's my pleasure to assist you. Feel free to ask me anything else!"
        };
    }

    async checkMicrophoneSupport() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            this.micButton.style.display = 'none';
            console.warn('MediaRecorder API is not supported in this browser');
            return;
        }
        
        try {
            // Test if we can access the microphone
            const testStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            testStream.getTracks().forEach(track => track.stop());
        } catch (error) {
            console.warn('Microphone access denied or not available:', error);
            this.micButton.style.opacity = '0.5';
            this.micButton.title = 'Microphone access denied';
        }
    }

    handleRecordingStart(clientX) {
        this.initialTouchX = clientX;
        this.currentTouchX = clientX;
        this.isSlideToCancel = false;
        this.startRecording();
    }

    handleRecordingEnd() {
        if (!this.isRecording) return;
        
        if (this.isSlideToCancel) {
            this.cancelRecording();
        } else {
            this.stopRecording();
        }
    }

    handleSlideDetection(clientX) {
        if (!this.isRecording) return;
        
        this.currentTouchX = clientX;
        const deltaX = this.initialTouchX - this.currentTouchX;
        
        // Check if user slid left enough to trigger cancel
        if (deltaX > this.cancelThreshold) {
            if (!this.isSlideToCancel) {
                this.isSlideToCancel = true;
                this.slideToCancelZone.classList.add('activated');
                this.addHapticFeedback(); // Optional: vibration on mobile
            }
        } else {
            if (this.isSlideToCancel) {
                this.isSlideToCancel = false;
                this.slideToCancelZone.classList.remove('activated');
            }
        }
    }

    addHapticFeedback() {
        // Add vibration for mobile devices
        if (navigator.vibrate) {
            navigator.vibrate(50);
        }
    }

    async startRecording() {
        if (this.isRecording) return;
        
        try {
            this.stream = await navigator.mediaDevices.getUserMedia({ 
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true
                } 
            });
            
            this.mediaRecorder = new MediaRecorder(this.stream, {
                mimeType: 'audio/webm; codecs=opus'
            });
            
            this.audioChunks = [];
            this.isRecording = true;
            this.recordingStartTime = Date.now();
            
            // Update UI - Telegram style
            this.chatInputContainer.classList.add('recording');
            this.micButton.classList.add('recording');
            this.recordingOverlay.classList.add('active');
            this.slideToCancelZone.classList.add('show');
            
            // Start timer
            this.startRecordingTimer();
            
            this.mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    this.audioChunks.push(event.data);
                }
            };
            
            this.mediaRecorder.onstop = () => {
                if (!this.isSlideToCancel) {
                    this.processRecording();
                }
            };
            
            this.mediaRecorder.start(100); // Collect data every 100ms
            
        } catch (error) {
            console.error('Error starting recording:', error);
            this.showError('Could not access microphone. Please check permissions.');
            this.resetRecording();
        }
    }

    startRecordingTimer() {
        this.updateTimer();
        this.recordingInterval = setInterval(() => {
            this.updateTimer();
        }, 100);
    }

    updateTimer() {
        if (!this.recordingStartTime) return;
        
        const elapsed = Date.now() - this.recordingStartTime;
        const seconds = Math.floor(elapsed / 1000);
        const minutes = Math.floor(seconds / 60);
        const remainingSeconds = seconds % 60;
        
        this.recordingTimer.textContent = `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
    }

    stopRecording() {
        if (!this.isRecording || !this.mediaRecorder) return;
        
        this.isRecording = false;
        this.mediaRecorder.stop();
        
        // Stop timer
        if (this.recordingInterval) {
            clearInterval(this.recordingInterval);
            this.recordingInterval = null;
        }
        
        // Stop all tracks
        if (this.stream) {
            this.stream.getTracks().forEach(track => track.stop());
        }
        
        this.resetRecordingUI();
    }

    cancelRecording() {
        if (!this.isRecording) return;
        
        this.isRecording = false;
        
        if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
            this.mediaRecorder.stop();
        }
        
        // Stop timer
        if (this.recordingInterval) {
            clearInterval(this.recordingInterval);
            this.recordingInterval = null;
        }
        
        // Stop all tracks
        if (this.stream) {
            this.stream.getTracks().forEach(track => track.stop());
        }
        
        // Clear audio chunks
        this.audioChunks = [];
        
        this.resetRecordingUI();
        
        // Show cancel feedback
        this.addMessage("🚫 Voice message cancelled", 'bot');
    }

    processRecording() {
        if (this.audioChunks.length === 0) {
            this.resetRecording();
            return;
        }
        
        const audioBlob = new Blob(this.audioChunks, { type: 'audio/webm; codecs=opus' });
        const audioUrl = URL.createObjectURL(audioBlob);
        
        // Calculate actual duration
        const elapsed = Date.now() - this.recordingStartTime;
        const duration = elapsed / 1000;
        
        // Add voice message to chat
        this.addVoiceMessage(audioUrl, duration, 'user');
        
        // Generate bot response
        this.generateBotVoiceResponse();
        
        this.resetRecording();
    }

    resetRecordingUI() {
        this.chatInputContainer.classList.remove('recording');
        this.micButton.classList.remove('recording');
        this.recordingOverlay.classList.remove('active');
        this.slideToCancelZone.classList.remove('show', 'activated');
        this.recordingTimer.textContent = '0:00';
    }

    resetRecording() {
        this.resetRecordingUI();
        this.audioChunks = [];
        this.mediaRecorder = null;
        this.stream = null;
        this.isRecording = false;
        this.recordingStartTime = null;
        this.isSlideToCancel = false;
        this.initialTouchX = 0;
        this.currentTouchX = 0;
        
        if (this.recordingInterval) {
            clearInterval(this.recordingInterval);
            this.recordingInterval = null;
        }
    }

    showError(message) {
        // Add error message to chat
        this.addMessage(`❌ ${message}`, 'bot');
    }

    sendMessage() {
        const message = this.messageInput.value.trim();
        
        if (message === '') return;
        
        // Add user message
        this.addMessage(message, 'user');
        
        // Clear input
        this.messageInput.value = '';
        
        // Show typing indicator
        this.showTypingIndicator();
        
        // Generate bot response after a delay
        setTimeout(() => {
            this.hideTypingIndicator();
            const botResponse = this.generateBotResponse(message);
            this.addMessage(botResponse, 'bot');
        }, 1000 + Math.random() * 1000); // Random delay between 1-2 seconds
    }

    addMessage(text, sender) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${sender}-message`;
        
        const avatarDiv = document.createElement('div');
        avatarDiv.className = 'message-avatar';
        avatarDiv.textContent = sender === 'user' ? '👤' : '🤖';
        
        const contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';
        
        const textP = document.createElement('p');
        textP.textContent = text;
        
        const timeSpan = document.createElement('span');
        timeSpan.className = 'message-time';
        timeSpan.textContent = this.getCurrentTime();
        
        contentDiv.appendChild(textP);
        contentDiv.appendChild(timeSpan);
        
        messageDiv.appendChild(avatarDiv);
        messageDiv.appendChild(contentDiv);
        
        this.chatMessages.appendChild(messageDiv);
        this.scrollToBottom();
    }

    addVoiceMessage(audioUrl, duration, sender) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${sender}-message`;
        
        const avatarDiv = document.createElement('div');
        avatarDiv.className = 'message-avatar';
        avatarDiv.textContent = sender === 'user' ? '👤' : '🤖';
        
        const contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';
        
        const voiceDiv = document.createElement('div');
        voiceDiv.className = 'voice-message';
        
        const waveIcon = document.createElement('span');
        waveIcon.className = 'voice-wave-icon';
        waveIcon.textContent = '🎵';
        
        const audioElement = document.createElement('audio');
        audioElement.controls = true;
        audioElement.src = audioUrl;
        audioElement.preload = 'metadata';
        
        const durationSpan = document.createElement('span');
        durationSpan.className = 'voice-duration';
        durationSpan.textContent = this.formatDuration(duration);
        
        voiceDiv.appendChild(waveIcon);
        voiceDiv.appendChild(audioElement);
        voiceDiv.appendChild(durationSpan);
        
        const timeSpan = document.createElement('span');
        timeSpan.className = 'message-time';
        timeSpan.textContent = this.getCurrentTime();
        
        contentDiv.appendChild(voiceDiv);
        contentDiv.appendChild(timeSpan);
        
        messageDiv.appendChild(avatarDiv);
        messageDiv.appendChild(contentDiv);
        
        this.chatMessages.appendChild(messageDiv);
        this.scrollToBottom();
    }

    formatDuration(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    }

    generateBotVoiceResponse() {
        // Show typing indicator
        this.showTypingIndicator();
        
        // Generate response after a delay
        setTimeout(() => {
            this.hideTypingIndicator();
            const responses = [
                "I heard your voice message! That's really cool. I wish I could respond with voice too, but for now I can only type back. 🎤",
                "Thanks for the voice note! I love hearing from you, even though I can only respond in text. What would you like to talk about?",
                "Your voice message came through clearly! I'm impressed by this voice feature. How can I help you today?",
                "I received your audio message! Voice notes are such a great way to communicate. What's on your mind?",
                "That was a nice voice message! I wish I could record a voice response back to you. What can I assist you with?"
            ];
            
            const randomResponse = responses[Math.floor(Math.random() * responses.length)];
            this.addMessage(randomResponse, 'bot');
        }, 1500 + Math.random() * 1000);
    }

    generateBotResponse(userMessage) {
        const lowerMessage = userMessage.toLowerCase();
        
        // Check for special responses
        for (const [key, response] of Object.entries(this.specialResponses)) {
            if (lowerMessage.includes(key)) {
                return response;
            }
        }
        
        // Return a random general response
        const randomIndex = Math.floor(Math.random() * this.botResponses.length);
        return this.botResponses[randomIndex];
    }

    showTypingIndicator() {
        const typingDiv = document.createElement('div');
        typingDiv.className = 'message bot-message';
        typingDiv.id = 'typing-indicator';
        
        const avatarDiv = document.createElement('div');
        avatarDiv.className = 'message-avatar';
        avatarDiv.textContent = '🤖';
        
        const contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';
        
        const typingIndicator = document.createElement('div');
        typingIndicator.className = 'typing-indicator';
        
        for (let i = 0; i < 3; i++) {
            const dot = document.createElement('div');
            dot.className = 'typing-dot';
            typingIndicator.appendChild(dot);
        }
        
        contentDiv.appendChild(typingIndicator);
        typingDiv.appendChild(avatarDiv);
        typingDiv.appendChild(contentDiv);
        
        this.chatMessages.appendChild(typingDiv);
        this.scrollToBottom();
    }

    hideTypingIndicator() {
        const typingIndicator = document.getElementById('typing-indicator');
        if (typingIndicator) {
            typingIndicator.remove();
        }
    }

    getCurrentTime() {
        const now = new Date();
        return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    scrollToBottom() {
        this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
    }
}

// Initialize the chatbot when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new WebChatbot();
});
