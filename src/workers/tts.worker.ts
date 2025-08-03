// LOCAL TTS Web Worker using Coqui WASM Models
// Fully offline text-to-speech synthesis

// Declare Web Worker globals for TypeScript
declare const importScripts: (...urls: string[]) => void;

console.log('🔄 LOCAL TTS worker script loaded');

let ttsModel: any = null;
let modelLoaded = false;
let pipeline: any = null;

// Performance tracking
let synthesisStartTime = 0;

// Audio synthesis parameters for LOCAL TTS
const SAMPLE_RATE = 22050;
const AUDIO_CHANNELS = 1;

// Initialize TTS - DEPRECATED
async function initTTS() {
  try {
    console.log('⚠️ This TTS worker is deprecated. @xenova/transformers has been removed.');
    console.log('✅ Use speech-synthesis.worker.ts for local text-to-speech instead.');
    
    // Simulate initialization for compatibility
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    postMessage({
      type: 'ready',
      data: { 
        status: 'Deprecated TTS worker - use speech-synthesis.worker.ts instead',
        note: '@xenova/transformers removed from project'
      }
    });
    
  } catch (error) {
    console.error('Deprecated TTS worker error:', error);
    
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    postMessage({ type: 'tts-error', error: `Deprecated TTS worker: ${errorMessage}` });
    throw error;
  }
}

// Fallback to Web Speech API if local models fail
async function initWebSpeechFallback() {
  const speechSynthesis = self.speechSynthesis || (self as any).webkitSpeechSynthesis;
  
  if (!speechSynthesis) {
    throw new Error('No TTS options available');
  }
  
  ttsModel = {
    isWebSpeech: true,
    synthesize: async (text: string) => {
      console.log('🔄 Using Web Speech API fallback:', text);
      
      return new Promise<Float32Array>((resolve, reject) => {
        const utterance = new SpeechSynthesisUtterance(text);
        
        // Configure voice settings
        utterance.rate = 0.9;
        utterance.pitch = 1.0;
        utterance.volume = 0.8;
        
        // Find best voice
        const voices = speechSynthesis.getVoices();
        const preferredVoice = voices.find(voice => 
          voice.lang.startsWith('en') && voice.name.includes('Female')
        ) || voices.find(voice => voice.lang.startsWith('en')) || voices[0];
        
        if (preferredVoice) {
          utterance.voice = preferredVoice;
        }
        
        // Capture audio data (this is complex with Web Speech API)
        // For now, we'll generate a placeholder audio buffer
        // and rely on the browser to speak the text
        
        utterance.onend = () => {
          // Generate a simple audio representation for the audio player
          const duration = Math.max(2, text.length * 0.1);
          const sampleCount = Math.floor(SAMPLE_RATE * duration);
          const audioData = new Float32Array(sampleCount);
          
          // Generate a soft background tone to indicate speech is happening
          for (let i = 0; i < sampleCount; i++) {
            const t = i / SAMPLE_RATE;
            audioData[i] = Math.sin(2 * Math.PI * 200 * t) * 0.05 * Math.sin(Math.PI * t / duration);
          }
          
          resolve(audioData);
        };
        
        utterance.onerror = (error) => {
          console.error('Speech synthesis error:', error);
          reject(error);
        };
        
        // Speak the text
        speechSynthesis.speak(utterance);
      });
    }
  };
  
  modelLoaded = true;
  console.log('✅ Web Speech API TTS initialized');
  postMessage({ type: 'tts-ready', isRealTTS: true });
}

// Fallback mock TTS implementation
async function initMockTTS() {
  console.log('Initializing mock TTS...');
  
  // Simulate model loading time
  await new Promise(resolve => setTimeout(resolve, 1500));
  
  // Mock TTS model interface
  ttsModel = {
    synthesize: async (text: string) => {
      // Simulate synthesis time based on text length
      const synthesisTime = Math.max(300, text.length * 50);
      await new Promise(resolve => setTimeout(resolve, synthesisTime));
      
      // Generate mock audio data (beep sequence for demonstration)
      const duration = Math.max(2, text.length * 0.15); // Longer duration for better audibility
      const sampleCount = Math.floor(SAMPLE_RATE * duration);
      const audioData = new Float32Array(sampleCount);
      
      // Generate a sequence of beeps to indicate speech synthesis
      const beepFreq = 800; // Higher frequency for better audibility
      const beepDuration = 0.2; // Duration of each beep
      const beepInterval = 0.3; // Interval between beeps
      const numBeeps = Math.min(5, Math.max(1, Math.floor(text.length / 10)));
      
      for (let i = 0; i < sampleCount; i++) {
        const t = i / SAMPLE_RATE;
        let amplitude = 0;
        
        // Generate beeps
        for (let beep = 0; beep < numBeeps; beep++) {
          const beepStart = beep * beepInterval;
          const beepEnd = beepStart + beepDuration;
          
          if (t >= beepStart && t <= beepEnd) {
            const beepT = (t - beepStart) / beepDuration;
            const envelope = Math.sin(Math.PI * beepT); // Smooth envelope
            amplitude = Math.sin(2 * Math.PI * beepFreq * t) * envelope * 0.3; // Louder volume
            break;
          }
        }
        
        audioData[i] = amplitude;
      }
      
      console.log(`Generated ${audioData.length} audio samples for "${text.substring(0, 50)}..."`);
      return audioData;
    }
  };
  
  modelLoaded = true;
  console.log('⚠️ Mock TTS initialized');
  postMessage({ type: 'tts-ready', isRealTTS: false });
}

// Synthesize speech using LOCAL model
async function synthesizeWithLocalModel(text: string): Promise<Float32Array> {
  if (!ttsModel || ttsModel.isWebSpeech) {
    throw new Error('Local TTS model not available');
  }
  
  console.log('🔄 Synthesizing with LOCAL TTS model...');
  
  // Use local WASM model for synthesis
  const result = await ttsModel(text, {
    speaker_embeddings: null, // Use default speaker
    do_sample: false,
    return_tensors: 'pt'
  });
  
  // Extract audio data from result
  let audioData: Float32Array;
  
  if (result.audio) {
    audioData = new Float32Array(result.audio);
  } else if (result.waveform) {
    audioData = new Float32Array(result.waveform);
  } else {
    throw new Error('No audio data in TTS result');
  }
  
  console.log('✅ LOCAL TTS synthesis complete');
  return audioData;
}

// Synthesize speech from text
async function synthesizeText(text: string, options: any = {}) {
  if (!modelLoaded) {
    postMessage({ type: 'tts-error', error: 'TTS model not loaded' });
    return;
  }

  synthesisStartTime = performance.now();

  try {
    console.log('Synthesizing text:', text);
    
    let audioData: Float32Array;
    
    // Try local model first, fallback to Web Speech API
    if (ttsModel && !ttsModel.isWebSpeech) {
      try {
        audioData = await synthesizeWithLocalModel(text);
      } catch (localError) {
        console.warn('Local TTS failed, using Web Speech API:', localError);
        audioData = await ttsModel.synthesize(text);
      }
    } else {
      audioData = await ttsModel.synthesize(text);
    }
    
    const synthesisTime = performance.now() - synthesisStartTime;
    
    // Convert to AudioBuffer format
    const audioBuffer = {
      sampleRate: SAMPLE_RATE,
      numberOfChannels: AUDIO_CHANNELS,
      length: audioData.length,
      audioData: audioData,
      duration: audioData.length / SAMPLE_RATE
    };
    
    postMessage({
      type: 'audio-synthesized',
      audioBuffer,
      synthesisTime,
      text,
      isLocal: !ttsModel.isWebSpeech
    });
    
  } catch (error) {
    console.error('Text synthesis error:', error);
    postMessage({ type: 'tts-error', error: error instanceof Error ? error.message : 'Unknown error' });
  }
}

// Create audio blob from synthesized data
function createAudioBlob(audioData: Float32Array, sampleRate: number) {
  // Convert Float32Array to 16-bit PCM
  const arrayBuffer = new ArrayBuffer(audioData.length * 2);
  const view = new DataView(arrayBuffer);
  
  for (let i = 0; i < audioData.length; i++) {
    const sample = Math.max(-1, Math.min(1, audioData[i]));
    view.setInt16(i * 2, sample * 0x7FFF, true);
  }
  
  // Create WAV header
  const wavHeader = new ArrayBuffer(44);
  const wavView = new DataView(wavHeader);
  
  // RIFF header
  wavView.setUint32(0, 0x52494646, false); // "RIFF"
  wavView.setUint32(4, arrayBuffer.byteLength + 36, true);
  wavView.setUint32(8, 0x57415645, false); // "WAVE"
  
  // fmt chunk
  wavView.setUint32(12, 0x666d7420, false); // "fmt "
  wavView.setUint32(16, 16, true); // chunk size
  wavView.setUint16(20, 1, true); // PCM
  wavView.setUint16(22, 1, true); // mono
  wavView.setUint32(24, sampleRate, true);
  wavView.setUint32(28, sampleRate * 2, true);
  wavView.setUint16(32, 2, true);
  wavView.setUint16(34, 16, true);
  
  // data chunk
  wavView.setUint32(36, 0x64617461, false); // "data"
  wavView.setUint32(40, arrayBuffer.byteLength, true);
  
  // Combine header and data
  const wavData = new Uint8Array(44 + arrayBuffer.byteLength);
  wavData.set(new Uint8Array(wavHeader), 0);
  wavData.set(new Uint8Array(arrayBuffer), 44);
  
  return new Blob([wavData], { type: 'audio/wav' });
}

// Message handler
self.addEventListener('message', async (event) => {
  const { type, data, options } = event.data;

  switch (type) {
    case 'init':
      await initTTS();
      break;
    
    case 'synthesize':
      await synthesizeText(data, options);
      break;
    
    case 'create-blob':
      const blob = createAudioBlob(data.audioData, data.sampleRate);
      postMessage({
        type: 'audio-blob',
        blob,
        text: data.text
      });
      break;
    
    default:
      console.warn('Unknown message type:', type);
  }
});

// Error handling
self.addEventListener('error', (error) => {
  console.error('TTS Worker error:', error);
  postMessage({ type: 'worker-error', error: error.message || 'Unknown worker error' });
});

export {};
