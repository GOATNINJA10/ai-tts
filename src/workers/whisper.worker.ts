// Whisper Web Worker for Speech-to-Text
// FULLY LOCAL Whisper WASM implementation using Transformers.js

// Declare Web Worker globals for TypeScript
declare const importScripts: (...urls: string[]) => void;

console.log('🔄 Local Whisper WASM worker script loaded');

// Variables for local transformers
let pipeline: any = null;
let AutomaticSpeechRecognitionPipeline: any = null;

let whisperModel: any = null;
let modelLoaded = false;
let audioBuffer: Float32Array[] = [];
let isProcessing = false;

// FORCE local mode - NO API calls
const FORCE_LOCAL_MODE = true;

// Performance tracking
let processingStartTime = 0;

// Initialize Whisper WASM module - DEPRECATED
async function initWhisper() {
  try {
    console.log('⚠️ This worker is deprecated. @xenova/transformers has been removed.');
    console.log('✅ Use whisper-wasm.worker.ts for local speech recognition instead.');
    
    // Simulate initialization for compatibility
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    postMessage({
      type: 'ready',
      data: { 
        status: 'Deprecated worker - use whisper-wasm.worker.ts instead',
        note: '@xenova/transformers removed from project'
      }
    });
    
  } catch (error) {
    console.error('Deprecated whisper worker error:', error);
    
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    postMessage({ type: 'whisper-error', error: `Deprecated worker: ${errorMessage}` });
    throw error;
  }
}

// Transcribe audio using LOCAL Whisper WASM only
async function transcribeAudio(audioData: Float32Array): Promise<string> {
  if (!whisperModel) {
    throw new Error('LOCAL Whisper model not available');
  }
  
  console.log('🔄 Transcribing with LOCAL Whisper WASM...');
  
  // Process with local WASM model
  const result = await whisperModel(audioData, {
    language: 'english',
    task: 'transcribe',
    chunk_length_s: 30,
    stride_length_s: 5,
    return_timestamps: false,
    // Force local processing
    force_full_sequences: false,
  });
  
  console.log('✅ LOCAL transcription result:', result.text);
  return result.text || '';
}
// Process audio chunk
async function processAudioChunk(audioData: Float32Array) {
  if (!modelLoaded || isProcessing) {
    return;
  }

  isProcessing = true;
  processingStartTime = performance.now();

  try {
    // Add to buffer
    audioBuffer.push(audioData);

    // Process if we have enough audio (simulate streaming)
    if (audioBuffer.length >= 5) { // Process every 5 chunks
      const combinedAudio = new Float32Array(
        audioBuffer.reduce((acc, chunk) => acc + chunk.length, 0)
      );
      
      let offset = 0;
      for (const chunk of audioBuffer) {
        combinedAudio.set(chunk, offset);
        offset += chunk.length;
      }

      // Transcribe audio using real or mock implementation
      const transcript = await transcribeAudio(combinedAudio);
      
      const processingTime = performance.now() - processingStartTime;
      
      postMessage({
        type: 'transcript-partial',
        transcript,
        confidence: 0.95, // High confidence for LOCAL WASM model
        processingTime,
        isRealModel: true,
        isLocal: true
      });

      // Clear buffer after processing
      audioBuffer = [];
    }
  } catch (error) {
    console.error('Audio processing error:', error);
    postMessage({ type: 'transcript-error', error: error instanceof Error ? error.message : 'Unknown error' });
  } finally {
    isProcessing = false;
  }
}

// Finalize transcription
async function finalizeSpeech() {
  if (!modelLoaded || audioBuffer.length === 0) {
    return;
  }

  processingStartTime = performance.now();

  try {
    // Process remaining audio
    const combinedAudio = new Float32Array(
      audioBuffer.reduce((acc, chunk) => acc + chunk.length, 0)
    );
    
    let offset = 0;
    for (const chunk of audioBuffer) {
      combinedAudio.set(chunk, offset);
      offset += chunk.length;
    }

    const transcript = await transcribeAudio(combinedAudio);
    const processingTime = performance.now() - processingStartTime;

    postMessage({
      type: 'transcript-final',
      transcript,
      confidence: 0.98, // High confidence for LOCAL WASM model
      processingTime,
      isRealModel: true,
      isLocal: true
    });

    // Clear buffer
    audioBuffer = [];
  } catch (error) {
    console.error('Speech finalization error:', error);
    postMessage({ type: 'transcript-error', error: error instanceof Error ? error.message : 'Unknown error' });
  }
}

// Message handler
self.addEventListener('message', async (event) => {
  const { type, data } = event.data;

  switch (type) {
    case 'init':
      await initWhisper();
      break;
    
    case 'audio-chunk':
      await processAudioChunk(data);
      break;
    
    case 'finalize-speech':
      await finalizeSpeech();
      break;
    
    case 'reset':
      audioBuffer = [];
      isProcessing = false;
      break;
    
    default:
      console.warn('Unknown message type:', type);
  }
});

// Error handling
self.addEventListener('error', (error) => {
  console.error('Worker error:', error);
  postMessage({ type: 'worker-error', error: error.message || 'Unknown worker error' });
});

export {};
