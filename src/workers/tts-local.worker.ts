// LOCAL Coqui TTS Web Worker for Text-to-Speech
// Fully offline text-to-speech synthesis using WASM models

// Declare Web Worker globals for TypeScript
declare const importScripts: (...urls: string[]) => void;

console.log('🔄 LOCAL Coqui TTS worker script loaded');

let ttsModel: any = null;
let modelLoaded = false;
let pipeline: any = null;

// Performance tracking
let synthesisStartTime = 0;

// Audio synthesis parameters for LOCAL TTS
const SAMPLE_RATE = 22050;
const AUDIO_CHANNELS = 1;

// Initialize LOCAL TTS - DEPRECATED
async function initLocalTTS() {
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

// Synthesize speech using LOCAL model only
async function synthesizeWithLocalModel(text: string): Promise<Float32Array> {
  if (!ttsModel) {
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

// Main synthesize function
async function synthesizeText(text: string, options: any = {}) {
  if (!modelLoaded) {
    postMessage({ type: 'tts-error', error: 'TTS model not loaded' });
    return;
  }

  synthesisStartTime = performance.now();

  try {
    console.log('Synthesizing text:', text);
    
    let audioData: Float32Array;
    
    // Use LOCAL model only - no fallbacks
    audioData = await synthesizeWithLocalModel(text);
    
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
      isLocal: true
    });
    
  } catch (error) {
    console.error('Text synthesis error:', error);
    postMessage({ type: 'tts-error', error: error instanceof Error ? error.message : 'Unknown error' });
  }
}

// Message handler
self.addEventListener('message', async (event) => {
  const { type, data } = event.data;

  switch (type) {
    case 'init':
      await initLocalTTS();
      break;
    
    case 'synthesize':
      await synthesizeText(data.text, data.options);
      break;
    
    case 'reset':
      // Reset any ongoing synthesis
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
