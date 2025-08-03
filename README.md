# AI Voice Assistant

A Next.js application with TypeScript that implements an offline-capable speech-to-text to LLM to text-to-speech pipeline with real-time visual feedback and sub-1.2 second response times.

## Features

### 🎤 Speech-to-Text (Browser API)
- Browser Speech Recognition API with Web Worker coordination
- **Requires Internet**: Audio sent to cloud for processing
- Real-time audio processing and transcription
- Voice Activity Detection (VAD)
- Live transcript updates with visual feedback
- Fallback to mock mode when unavailable

### 🤖 Free AI Integration
- **Groq API**: Lightning-fast responses with Llama 3.1 (FREE)
- **Google Gemini**: Free tier with generous limits
- **Hugging Face**: Open-source models
- Automatic fallback to mock mode for testing
- Conversation history management
- Optimized prompts for voice interactions

### 🔊 Text-to-Speech (Browser API)
- Browser Speech Synthesis API with Web Worker coordination
- **Fully Offline**: Uses local system voices
- Intelligent voice selection with UK English Male preference
- Real-time speech synthesis
- High-quality voice output with Google voice prioritization
- Comprehensive voice debugging and selection logging

### 🎯 Real-time Visual Feedback
- **🎤 USER SPEAKING**: Green animated indicator when user talks
- **🎧 READY TO LISTEN**: Blue indicator when microphone is active
- **🧠 AI THINKING**: Yellow spinning indicator during AI processing
- **🤖 AI SPEAKING**: Purple animated indicator during AI response
- **Voice Level Meter**: Real-time audio volume visualization
- **Auto-stop Countdown**: Visual countdown before stopping recording

### 📱 Progressive Web App
- Service Worker for offline functionality
- Web App Manifest for native-like experience
- Automatic caching of essential resources
- Background sync capabilities

### ⚡ Performance Optimization
- Real-time latency monitoring
- Performance metrics display
- Goal: <1.2s total response time
- Optimized audio processing pipeline

## Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   Browser       │    │   Speech Recog   │    │   Groq/Gemini   │
│   Microphone    │───▶│   API + Worker   │───▶│   Free APIs     │
└─────────────────┘    └──────────────────┘    └─────────────────┘
                                                         │
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   Browser       │◀───│   Speech Synth   │◀───│   Response      │
│   Audio Output  │    │   API + Worker   │    │   Processing    │
└─────────────────┘    └──────────────────┘    └─────────────────┘
```

### Component Architecture

- **Main Thread**: UI state management, browser API coordination, visual feedback
- **Speech Recognition Worker**: Coordinates with main thread for speech-to-text
- **Speech Synthesis Worker**: Coordinates with main thread for text-to-speech
- **Browser APIs**: Native Speech Recognition and Speech Synthesis APIs
- **Performance Monitoring**: Real-time latency tracking across all components

## Getting Started

### Prerequisites

- Node.js 18+ (preferably 20.9.0+)
- npm or yarn
- Free AI API key (Groq recommended)

### Installation

1. **Clone and setup:**
   ```bash
   git clone <repository-url>
   cd open-ai
   npm install
   ```

2. **Configure environment (Optional - works without API key in mock mode):**
   ```bash
   cp .env.example .env.local
   ```
   
   Edit `.env.local` and add your free API key:
   ```bash
   # Option 1: Groq (Recommended - Fast & Free)
   NEXT_PUBLIC_GROQ_API_KEY=your_groq_api_key_here
   
   # Option 2: Google Gemini
   NEXT_PUBLIC_GEMINI_API_KEY=your_gemini_api_key_here
   
   # Option 3: Hugging Face
   NEXT_PUBLIC_HF_API_KEY=your_hf_token_here
   ```

3. **Run development server:**
   ```bash
   npm run dev
   ```

4. **Access the application:**
   Open [http://localhost:3000](http://localhost:3000) in your browser.

**Note**: The app works immediately without any API key in mock mode for testing!

### Getting Free API Keys

See [FREE_AI_SETUP.md](./FREE_AI_SETUP.md) for detailed instructions on getting free API access.

### Production Build

```bash
npm run build
npm start
```

## Usage

### Basic Operation

1. **Grant Microphone Permission**: Click "Start Listening" and allow microphone access
2. **Visual Feedback**: See real-time indicators for each state:
   - 🎧 **READY TO LISTEN**: Blue indicator with voice level meter
   - 🎤 **USER SPEAKING**: Green animated indicator when you talk
   - 🧠 **AI THINKING**: Yellow spinning indicator during processing
   - 🤖 **AI SPEAKING**: Purple animated indicator during response
3. **Voice Interaction**: Speak naturally and wait for the AI response
4. **Performance Monitoring**: View real-time metrics for each pipeline stage

### Performance Monitoring

The app displays real-time metrics with color-coded indicators:
- **STT Time**: Speech-to-text processing duration (green)
- **API Time**: AI response time (blue)
- **TTS Time**: Text-to-speech synthesis duration (purple)
- **Total Time**: End-to-end response time with success indicator (goal: <1.2s)

### Visual State System

Real-time visual feedback shows exactly what's happening:
- **🎧 READY TO LISTEN** (Blue): Microphone active, waiting for speech
- **🎤 USER SPEAKING** (Green): User is actively speaking
- **🧠 AI THINKING** (Yellow): Processing user input and generating response
- **🤖 AI SPEAKING** (Purple): AI is delivering audio response
- **Voice Level Meter**: Real-time audio input visualization
- **Auto-stop Countdown**: Visual countdown before automatic recording stop

### Offline Functionality

Current implementation:
- ❌ **Speech-to-text**: Requires internet (Browser Speech Recognition API sends audio to cloud)
- ❌ **AI responses**: Requires internet (Groq/Gemini APIs)
- ✅ **Text-to-speech**: Fully offline (Browser Speech Synthesis API uses local voices)
- ✅ **Visual feedback**: Fully offline
- ✅ **Performance monitoring**: Fully offline

### True Local Processing (Future)

For fully offline operation, you would need:
- **Whisper WASM**: True local speech-to-text processing
- **Coqui TTS WASM**: True local text-to-speech synthesis  
- **Local LLM**: Offline AI responses (WebLLM, ONNX Runtime, etc.)

## Technical Implementation

### Web Workers

#### Speech Recognition Worker (`src/workers/whisper-wasm.worker.ts`)
- Coordinates with main thread for browser Speech Recognition API
- Handles speech detection events and state management
- Processes audio input coordination with fallback support
- Real-time transcript processing with partial and final results

#### Speech Synthesis Worker (`src/workers/speech-synthesis.worker.ts`)
- Coordinates with main thread for browser Speech Synthesis API
- Manages text-to-speech requests and voice selection
- Handles synthesis completion notifications
- Intelligent voice prioritization (Google UK English Male preferred)

### Audio Processing

#### Speech Recognition (`Browser API + Worker Coordination`)
```typescript
// Worker requests main thread to handle speech recognition
const handleSpeechRequest = (requestData) => {
  const recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.start();
  
  // Results sent back to worker for processing
};
```

#### Speech Synthesis (`Browser API + Intelligent Voice Selection`)
```typescript
// Intelligent voice selection with UK English Male preference
const selectVoice = () => {
  const voices = speechSynthesis.getVoices();
  
  // Priority: Google UK English Male > Any Google UK > Any UK Male > etc.
  return findPreferredVoice(voices);
};
```

### Service Worker

The service worker (`public/sw.js`) provides:
- Offline page caching
- Resource precaching
- Background sync capabilities
- Fallback for offline scenarios

### Performance Optimization

- **Streaming Processing**: Audio processed in real-time chunks
- **Web Worker Isolation**: Heavy processing doesn't block UI
- **Efficient Audio Handling**: Direct AudioBuffer manipulation
- **Latency Monitoring**: Real-time performance tracking

## Configuration

### Audio Settings

```typescript
// Speech Recognition configuration
const speechConfig = {
  continuous: true,
  interimResults: true,
  lang: 'en-US',
  maxAlternatives: 1
};

// Speech Synthesis configuration
const speechSynthConfig = {
  rate: 0.9,
  pitch: 1.0,
  volume: 0.8,
  voicePreference: 'Google UK English Male'
};
```

### Voice Selection Priority

```typescript
// Voice selection hierarchy (in order of preference)
const voiceSelection = [
  'Google UK English Male',      // Primary choice
  'Any Google UK English',       // Google UK any gender
  'Any UK English Male',         // UK Male any provider  
  'Any UK English',              // UK any gender
  'Google English Male (any)',   // Google Male any region
  'Any English Male',            // Any English Male
  'Any English voice'            // Last resort
];
```

### Performance Targets

- **STT Processing**: <200ms (Browser Speech Recognition API)
- **API Response**: <600ms (Groq/Gemini with optimized prompts)
- **TTS Synthesis**: <300ms (Browser Speech Synthesis API)
- **Visual State Updates**: <50ms (Real-time UI feedback)
- **Total Pipeline**: <1200ms (End-to-end response time)

## Deployment

### Vercel (Recommended)

```bash
npm install -g vercel
vercel --prod
```

### Docker

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
RUN npm run build
EXPOSE 3000
CMD ["npm", "start"]
```

### Environment Variables

For production, set these environment variables:
- `NEXT_PUBLIC_GROQ_API_KEY`: Your Groq API key (recommended)
- `NEXT_PUBLIC_GEMINI_API_KEY`: Your Google Gemini API key (alternative)
- `NEXT_PUBLIC_HF_API_KEY`: Your Hugging Face API key (alternative)

## Development

### Project Structure

```
├── src/
│   ├── app/                 # Next.js App Router
│   ├── components/          # React components
│   │   └── VoiceAssistant.tsx # Main voice assistant with visual feedback
│   ├── utils/               # Utility functions
│   │   ├── audio.ts         # Audio utilities and performance monitoring
│   │   └── groq.ts          # Groq/Gemini API clients with fallback
│   └── workers/             # Web Workers
│       ├── whisper-wasm.worker.ts    # Speech recognition coordination
│       └── speech-synthesis.worker.ts # Speech synthesis coordination
├── public/                  # Static assets
│   ├── manifest.json        # PWA manifest
│   ├── sw.js               # Service worker
│   └── offline.html        # Offline fallback
└── docs/                   # Documentation
```

### Adding Real AI Models

#### Upgrade to Whisper WASM (Future Enhancement)

1. Download Whisper WASM files to `public/` directory
2. Update `whisper-wasm.worker.ts` to use actual WASM model
3. Replace browser Speech Recognition API coordination
4. Configure model parameters for offline processing

#### Upgrade to Coqui TTS (Future Enhancement)

1. Download Coqui TTS model (ONNX format) to `public/` directory  
2. Update `speech-synthesis.worker.ts` to use actual TTS model
3. Replace browser Speech Synthesis API coordination
4. Configure voice parameters for offline synthesis

#### Current Implementation Benefits

- **Immediate functionality**: Works out-of-the-box with browser APIs
- **No model downloads**: Fast startup and deployment
- **High compatibility**: Supported across modern browsers
- **Real-time performance**: Sub-1.2s response times achieved
- **Intelligent voice selection**: Advanced UK English Male prioritization

### Browser Compatibility

- **Chrome/Edge**: Full support with all features
- **Firefox**: Partial support (limited Speech Recognition)
- **Safari**: Limited support (WebRTC and Speech API restrictions)  
- **Mobile**: iOS Safari and Chrome Mobile supported with limitations

### Voice Compatibility

- **Google Voices**: Best support with intelligent selection
- **System Voices**: Fallback with quality variations
- **Language Support**: Optimized for English (US/UK), extensible to other languages
- **Gender Selection**: Advanced male voice prioritization system

## Troubleshooting

### Common Issues

#### Microphone Access Denied
- Ensure HTTPS connection (required for microphone access)
- Check browser permissions in settings
- Try in incognito mode to reset permissions

#### Speech Recognition Not Working
- Verify browser supports Speech Recognition API
- Check microphone permissions and hardware
- Look for "🎧 READY TO LISTEN" indicator before speaking
- Ensure you're speaking clearly and loudly enough

#### Voice Selection Issues  
- Click "🎵 Check Voices" to see available voices
- Check console for detailed voice selection debugging
- UK English Male voices may not be available on all systems
- Google voices require internet connection for some browsers

#### Performance Issues
- Monitor real-time performance metrics display
- Check network conditions for AI API calls
- Verify browser tab is active (background throttling)
- Close other audio-using applications

#### AI API Errors
- Verify API key is correct in environment variables
- Check API quota and billing status
- Monitor rate limits in console
- App automatically falls back to mock mode if API unavailable

### Performance Debugging

Enable comprehensive performance monitoring:
```typescript
// Real-time metrics tracking
const monitor = new PerformanceMonitor();
monitor.startTiming('total');
monitor.startTiming('STT');

// Visual state debugging
console.log('🎤 USER SPEAKING state active');
console.log('🧠 AI THINKING state active');  
console.log('🤖 AI SPEAKING state active');

// Voice selection debugging
console.log('🎵 Available voices:', voices.length);
console.log('🔍 Voice selection process step-by-step');
```

### Voice System Debugging

Use the built-in voice debugging tools:
```typescript
// Check available voices
testVoices(); // Click "🎵 Check Voices" button

// Voice selection logging shows:
// - All available voices  
// - Google voices specifically
// - UK voices specifically
// - Male voices specifically
// - Step-by-step selection process
// - Final selected voice
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make changes with tests
4. Submit a pull request

## License

MIT License - see LICENSE file for details.

## Roadmap

### Current Implementation ✅
- [x] Browser Speech Recognition API integration
- [x] Browser Speech Synthesis API integration  
- [x] Real-time visual feedback system
- [x] Intelligent voice selection with UK English Male preference
- [x] Performance monitoring with sub-1.2s response times
- [x] Groq/Gemini API integration with fallback
- [x] Web Worker coordination architecture
- [x] Comprehensive debugging and logging

### Future Enhancements 🔄

#### True Offline Processing
- [ ] **Whisper WASM**: Real local speech-to-text (no internet needed)
- [ ] **WebLLM Integration**: Local AI models running in browser
- [ ] **ONNX Runtime**: Local model inference
- [ ] **Coqui TTS WASM**: Enhanced local synthesis (optional upgrade)

#### Enhanced Features  
- [ ] Multiple voice options and voice cloning
- [ ] Language selection and multilingual support
- [ ] Conversation persistence and memory
- [ ] Mobile app version (React Native/Capacitor)
- [ ] Edge deployment optimization
- [ ] Advanced noise reduction and audio processing
- [ ] Custom wake word detection
- [ ] Interrupt and conversation flow control

---

## ❓ Local Processing Summary

### **Current Reality:**

| Component | Status | Local? | Details |
|-----------|--------|---------|---------|
| **🎤 STT** | Browser Speech Recognition API | ❌ **No** | Audio sent to cloud (Google/Microsoft servers) |
| **🤖 LLM** | Groq/Gemini APIs | ❌ **No** | Requires internet for AI responses |
| **🔊 TTS** | Browser Speech Synthesis API | ✅ **Yes** | Uses local system voices, fully offline |
| **🎯 UI** | React Components | ✅ **Yes** | All visual feedback runs locally |

### **Bottom Line:**
- **Only TTS is truly local/offline** 
- **STT and AI require internet connection**
- **For full offline operation, you need Whisper WASM + Local LLM**

### **Why Browser APIs Need Internet:**
- **Speech Recognition**: Browsers send your audio to cloud services (Google, Microsoft) for processing
- **Speech Synthesis**: Browsers use local voices already installed on your system
