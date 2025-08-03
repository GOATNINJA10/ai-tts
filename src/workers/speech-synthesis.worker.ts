// Local TTS Worker - Coordinates with main thread for Speech Synthesis
// Speech Synthesis API is not available in workers, so we coordinate with main thread

console.log('🔄 TTS coordination worker loaded');

let isReady = false;

// Initialize TTS coordination (main thread will handle actual synthesis)
async function initTTSCoordination() {
  try {
    console.log('🚀 Initializing TTS coordination...');
    
    // Since speechSynthesis is not available in workers,
    // we'll coordinate with the main thread for actual synthesis
    console.log('ℹ️ Speech Synthesis requires main thread coordination');
    
    isReady = true;
    console.log('✅ TTS coordination initialized');
    postMessage({ 
      type: 'tts-ready', 
      data: {
        isLocal: true,
        modelType: 'browser-speech-synthesis-coordinated',
        isRealTTS: true,
        note: 'Uses main thread for speech synthesis'
      }
    });
    
  } catch (error) {
    console.error('Failed to initialize TTS coordination:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    postMessage({ 
      type: 'tts-error', 
      data: { error: `TTS coordination init failed: ${errorMessage}` }
    });
  }
}

// Synthesize text by coordinating with main thread
async function synthesizeText(text: string) {
  if (!isReady) {
    postMessage({ 
      type: 'tts-error', 
      data: { error: 'TTS coordination not ready' }
    });
    return;
  }

  try {
    console.log('🎵 Coordinating text synthesis:', text);
    
    // Send synthesis request to main thread
    postMessage({
      type: 'synthesis-request',
      data: { 
        text: text,
        timestamp: Date.now()
      }
    });
    
    console.log('✅ Synthesis request sent to main thread');
    
  } catch (error) {
    console.error('❌ Text synthesis coordination failed:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    postMessage({ 
      type: 'tts-error', 
      data: { error: `Synthesis failed: ${errorMessage}` }
    });
  }
}

// Handle synthesis completion from main thread
function handleSynthesisComplete(data: any) {
  console.log('✅ Synthesis completed by main thread');
  
  // Since we're using real Speech Synthesis API on main thread,
  // we don't need to generate synthetic audio - just notify completion
  console.log('🎵 Real speech synthesis completed, no synthetic audio needed');
  
  // No need to generate synthetic audio buffer since real speech was used
  // Just pass through the completion notification
  postMessage({
    type: 'synthesis-complete-notification',
    data: {
      synthesisTime: data.synthesisTime || 0,
      text: data.text,
      isLocal: true,
      isRealSpeech: true
    }
  });
}

// Message handler
self.addEventListener('message', async (event) => {
  const { type, data } = event.data;

  switch (type) {
    case 'init':
      await initTTSCoordination();
      break;
    
    case 'synthesize':
      await synthesizeText(data.text);
      break;
    
    case 'synthesis-complete':
      handleSynthesisComplete(data);
      break;
    
    case 'synthesis-error':
      console.error('Synthesis error from main thread:', data.error);
      postMessage({ 
        type: 'tts-error', 
        data: { error: data.error }
      });
      break;
    
    case 'reset':
      console.log('TTS worker reset requested');
      // No speechSynthesis to cancel here - main thread handles it
      break;
    
    default:
      console.warn('Unknown message type:', type);
  }
});

export {};
