// Browser-based Text-to-Speech using Web Speech API
// This runs in the main thread to access the speechSynthesis API

export class BrowserTTS {
  private synthesis: SpeechSynthesis;
  private voices: SpeechSynthesisVoice[] = [];
  private isInitialized = false;

  constructor() {
    this.synthesis = window.speechSynthesis || (window as any).webkitSpeechSynthesis;
  }

  async initialize(): Promise<void> {
    if (!this.synthesis) {
      throw new Error('Speech synthesis not supported in this browser');
    }

    // Wait for voices to load
    return new Promise((resolve) => {
      const loadVoices = () => {
        this.voices = this.synthesis.getVoices();
        if (this.voices.length > 0) {
          this.isInitialized = true;
          console.log('🗣️ Browser TTS initialized with', this.voices.length, 'voices');
          resolve();
        } else {
          // Some browsers load voices asynchronously
          setTimeout(loadVoices, 100);
        }
      };

      // Handle voice loading events
      this.synthesis.onvoiceschanged = loadVoices;
      loadVoices();
    });
  }

  async synthesizeText(text: string, onStart?: () => void, onEnd?: () => void): Promise<Float32Array> {
    if (!this.isInitialized) {
      throw new Error('TTS not initialized');
    }

    console.log('🗣️ Synthesizing text:', text);

    return new Promise((resolve, reject) => {
      // Cancel any ongoing speech
      this.synthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      
      // Configure voice settings for realistic male voice
      utterance.rate = 0.85;  // Slightly slower for more natural speech
      utterance.pitch = 0.8;  // Lower pitch for male voice
      utterance.volume = 0.9;
      
      // Select best available voice
      const preferredVoice = this.selectBestVoice();
      if (preferredVoice) {
        utterance.voice = preferredVoice;
        console.log('🗣️ Using voice:', preferredVoice.name);
      }

      // Generate a minimal placeholder audio buffer (won't be played)
      const audioData = new Float32Array(1024);

      utterance.onstart = () => {
        console.log('🗣️ Speech started');
        onStart?.();
      };

      utterance.onend = () => {
        console.log('🗣️ Speech ended');
        onEnd?.();
        resolve(audioData);
      };

      utterance.onerror = (event) => {
        console.error('🗣️ Speech error:', event.error);
        onEnd?.();
        reject(new Error(`Speech synthesis failed: ${event.error}`));
      };

      // Start speaking
      this.synthesis.speak(utterance);
    });
  }

  private selectBestVoice(): SpeechSynthesisVoice | null {
    if (this.voices.length === 0) return null;

    // Prefer English voices
    const englishVoices = this.voices.filter(voice => 
      voice.lang.startsWith('en')
    );

    if (englishVoices.length === 0) {
      return this.voices[0]; // Fallback to first available voice
    }

    // Prefer male voices for more realistic sound
    const maleVoice = englishVoices.find(voice => 
      voice.name.toLowerCase().includes('male') ||
      voice.name.toLowerCase().includes('man') ||
      voice.name.toLowerCase().includes('david') ||
      voice.name.toLowerCase().includes('mark') ||
      voice.name.toLowerCase().includes('george') ||
      voice.name.toLowerCase().includes('guy') ||
      voice.name.toLowerCase().includes('james') ||
      voice.name.toLowerCase().includes('richard')
    );

    if (maleVoice) return maleVoice;

    // Fallback to Microsoft voices (often high quality on Windows)
    const microsoftVoice = englishVoices.find(voice => 
      voice.name.toLowerCase().includes('microsoft') &&
      !voice.name.toLowerCase().includes('zira') // Skip Zira as it's female
    );

    if (microsoftVoice) return microsoftVoice;

    // Prefer high-quality voices
    const qualityVoice = englishVoices.find(voice => 
      voice.name.toLowerCase().includes('enhanced') ||
      voice.name.toLowerCase().includes('premium') ||
      voice.name.toLowerCase().includes('neural')
    );

    if (qualityVoice) return qualityVoice;

    // Return first English voice
    return englishVoices[0];
  }

  stop(): void {
    this.synthesis.cancel();
  }

  getAvailableVoices(): SpeechSynthesisVoice[] {
    return this.voices;
  }

  // Helper method to log available voices for debugging
  logAvailableVoices(): void {
    console.log('🗣️ Available voices:');
    this.voices.forEach((voice, index) => {
      console.log(`${index + 1}. ${voice.name} (${voice.lang}) - Local: ${voice.localService}`);
    });
  }
}
