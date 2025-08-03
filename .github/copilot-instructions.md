# Copilot Instructions

<!-- Use this file to provide workspace-specific custom instructions to Copilot. For more details, visit https://code.visualstudio.com/docs/copilot/copilot-customization#_use-a-githubcopilotinstructionsmd-file -->

This is a Next.js application with TypeScript that implements an offline-capable speech-to-text to LLM to text-to-speech pipeline. The application includes:

- Offline functionality with Service Worker and Web App Manifest
- Local speech-to-text using Whisper WASM in Web Workers
- OpenAI Chat Completion API integration (only online component)
- Local text-to-speech using Coqui TTS models in Web Workers
- Performance monitoring with sub-1.2 second total response time goals
- Audio streaming and real-time processing capabilities

Key technologies:
- Next.js with TypeScript and App Router
- Service Workers for offline caching
- Web Workers for audio processing
- WebAssembly for Whisper STT
- Web Audio API for audio capture and playback
- Tailwind CSS for styling

Focus on performance optimization, error handling, and maintaining offline functionality for all components except the OpenAI API call.
