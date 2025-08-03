'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { AudioPlayer, PerformanceMonitor } from '@/utils/audio';
import { GroqClient, type ChatMessage } from '@/utils/groq';

interface VoiceAssistantState {
  isInitialized: boolean;
  isListening: boolean;
  isUserSpeaking: boolean;
  isProcessing: boolean;
  isSpeaking: boolean;
  currentTranscript: string;
  volume: number;
  status: string;
  error: string | null;
  isRealWhisper: boolean;
  isTTSReady: boolean;
}

interface PerformanceMetrics {
  sttTime: number;
  apiTime: number;
  ttsTime: number;
  totalTime: number;
}

export default function VoiceAssistant() {
  // State management
  const [state, setState] = useState<VoiceAssistantState>({
    isInitialized: false,
    isListening: false,
    isUserSpeaking: false,
    isProcessing: false,
    isSpeaking: false,
    currentTranscript: '',
    volume: 0,
    status: 'Initializing...',
    error: null,
    isRealWhisper: false,
    isTTSReady: false
  });

  const [conversationHistory, setConversationHistory] = useState<ChatMessage[]>([]);
  const [performanceMetrics, setPerformanceMetrics] = useState<PerformanceMetrics | null>(null);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [silenceCountdown, setSilenceCountdown] = useState<number | null>(null);

  // Refs for audio and workers
  const audioPlayer = useRef<AudioPlayer | null>(null);
  const whisperWorker = useRef<Worker | null>(null);
  const ttsWorker = useRef<Worker | null>(null);
  const testWorker = useRef<Worker | null>(null);
  const groqClient = useRef<GroqClient | null>(null);
  const performanceMonitor = useRef(new PerformanceMonitor());

  // Initialize the voice assistant
  const initialize = useCallback(async () => {
    try {
      setState(prev => ({ ...prev, status: 'Initializing audio systems...' }));

      // Initialize audio playback (still needed for TTS output)
      audioPlayer.current = new AudioPlayer();
      await audioPlayer.current.initialize();

      // Initialize Groq client
      groqClient.current = new GroqClient();
      
      // Test connection and enable mock mode if needed
      setState(prev => ({ ...prev, status: 'Testing AI connection...' }));
      await groqClient.current.testConnection();

      setState(prev => ({ ...prev, status: 'Loading AI models...' }));

      // Initialize workers for LOCAL processing using browser APIs
      console.log('🔧 Creating Whisper WASM worker...');
      whisperWorker.current = new Worker(
        new URL('@/workers/whisper-wasm.worker.ts', import.meta.url)
      );
      console.log('✅ Whisper WASM worker created');
      
      console.log('🔧 Creating Browser Speech Synthesis worker...');
      ttsWorker.current = new Worker(
        new URL('@/workers/speech-synthesis.worker.ts', import.meta.url)
      );
      console.log('✅ Browser Speech Synthesis worker created');

      // Set up worker message handlers
      setupWorkerHandlers();

      // Initialize LOCAL workers
      console.log('📡 Sending init message to Whisper WASM worker...');
      whisperWorker.current.postMessage({ 
        type: 'init', 
        data: { 
          forceLocal: true // Force local WASM mode
        } 
      });
      console.log('📡 Sending init message to Browser Speech Synthesis worker...');
      ttsWorker.current.postMessage({ type: 'init' });

      // Whisper WASM will handle speech detection internally
      // No need for manual audio capture callbacks

      setState(prev => ({ 
        ...prev, 
        isInitialized: true, 
        status: 'Ready - Click to start listening',
        error: null 
      }));

    } catch (error) {
      console.error('Initialization error:', error);
      setState(prev => ({ 
        ...prev, 
        error: error instanceof Error ? error.message : 'Failed to initialize',
        status: 'Initialization failed'
      }));
    }
  }, []);

  // Set up worker message handlers
  const setupWorkerHandlers = useCallback(() => {
    if (whisperWorker.current) {
      whisperWorker.current.onmessage = (event) => {
        console.log('🔄 Worker message received:', event.data);
        const { type, data } = event.data;
        
        // Extract common properties from data object
        const transcript = data?.transcript;
        const processingTime = data?.processingTime || 0;
        const error = data?.error;
        const isRealModel = data?.isRealModel;
        
        // Clear processing timeout when we get a response
        if ((window as any).processingTimeout && (type === 'transcript-final' || type === 'transcript-error' || type === 'whisper-error')) {
          clearTimeout((window as any).processingTimeout);
          (window as any).processingTimeout = null;
        }
        
        switch (type) {
          case 'whisper-ready':
            console.log('Browser Speech Recognition worker ready', isRealModel ? '(Browser Speech API)' : '(Fallback Mode)');
            setState(prev => ({ ...prev, isRealWhisper: isRealModel || false }));
            break;
            
          case 'speech-request':
            // Handle speech recognition request from worker
            handleSpeechRequest(data);
            break;
            
          case 'transcript-partial':
            setState(prev => ({ ...prev, currentTranscript: transcript }));
            break;
            
          case 'transcript-final':
            console.log(`STT completed in ${processingTime.toFixed(2)}ms`);
            performanceMonitor.current.logTiming('STT', processingTime);
            
            // Update performance metrics
            setPerformanceMetrics(prev => ({ 
              ...prev, 
              sttTime: processingTime,
              apiTime: prev?.apiTime || 0,
              ttsTime: prev?.ttsTime || 0,
              totalTime: prev?.totalTime || 0
            }));
            
            handleTranscriptComplete(transcript);
            break;
            
          case 'transcript-error':
          case 'whisper-error':
            console.error('Whisper error:', error);
            console.error('Detailed error info:', event.data);
            setState(prev => ({ 
              ...prev, 
              error: `Whisper: ${error}`, 
              status: 'Speech recognition error',
              isProcessing: false,
              isListening: false 
            }));
            break;
        }
      };
    }

    if (ttsWorker.current) {
      ttsWorker.current.onmessage = (event) => {
        const { type, data } = event.data;
        
        // Extract properties from data object
        const audioBuffer = data?.audioBuffer;
        const synthesisTime = data?.synthesisTime || 0;
        const error = data?.error;
        const text = data?.text;
        
        switch (type) {
          case 'tts-ready':
            console.log('TTS worker ready');
            setState(prev => ({ ...prev, isTTSReady: true }));
            break;
            
          case 'audio-synthesized':
            // This is now only for mock/fallback audio generation
            // Real speech synthesis is handled directly in handleSynthesisRequest
            console.log(`TTS completed in ${synthesisTime.toFixed(2)}ms`);
            if (audioBuffer) {
              console.log('⚠️ Unexpected synthetic audio received - ignoring in favor of real speech');
              // Don't play synthetic audio when real speech synthesis is used
            }
            break;
            
          case 'synthesis-complete-notification':
            // This is just a notification that real speech synthesis completed
            console.log('✅ Real speech synthesis completion notification received');
            // State is already handled in handleSynthesisRequest utterance.onend
            break;
            
          case 'synthesis-request':
            // Handle speech synthesis request from worker
            handleSynthesisRequest(data?.text);
            break;
            
          case 'tts-error':
            console.error('TTS error:', error);
            console.error('Detailed TTS error info:', event.data);
            setState(prev => ({ 
              ...prev, 
              error: `TTS: ${error}`, 
              status: 'Speech synthesis error',
              isSpeaking: false,
              isProcessing: false
            }));
            break;
        }
      };
    }
  }, []);

  // Handle speech start
  const handleSpeechStart = useCallback(() => {
    console.log('🎤 User started speaking');
    performanceMonitor.current.startTiming('total');
    performanceMonitor.current.startTiming('STT');
    
    // Reset the worker state for a fresh start
    whisperWorker.current?.postMessage({ type: 'reset' });
    
    setState(prev => ({ 
      ...prev, 
      isUserSpeaking: true,
      isProcessing: true, 
      currentTranscript: '',
      status: 'User speaking - Processing audio...'
    }));
  }, []);

  // Handle speech end
  const handleSpeechEnd = useCallback(() => {
    console.log('🎤 User stopped speaking - processing speech...');
    
    // Clear silence countdown
    setSilenceCountdown(null);
    
    // Stop Whisper WASM when speech ends
    whisperWorker.current?.postMessage({ type: 'stop-listening' });
    
    setState(prev => ({ 
      ...prev, 
      isUserSpeaking: false,
      isListening: false,
      isProcessing: true,
      status: 'Processing speech...' 
    }));
    
    // Add timeout to prevent getting stuck in processing state
    const processingTimeout = setTimeout(() => {
      console.warn('⚠️ Processing timeout, resetting state');
      setState(prev => ({ 
        ...prev, 
        isProcessing: false,
        error: 'Processing timeout - please try again',
        status: 'Ready - Click to start listening' 
      }));
    }, 45000); // 45 second timeout
    
    // Store timeout reference for cleanup
    (window as any).processingTimeout = processingTimeout;
    
    // Finalize transcription
    whisperWorker.current?.postMessage({ type: 'finalize-speech' });
  }, []);

  // Handle completed transcript
  const handleTranscriptComplete = useCallback(async (transcript: string) => {
    console.log('🎯 Processing transcript:', transcript);
    
    // Reset processing state if no valid transcript
    if (!transcript.trim()) {
      console.warn('⚠️ Empty transcript received, resetting state');
      setState(prev => ({ 
        ...prev, 
        isProcessing: false,
        status: 'Ready - Click to start listening' 
      }));
      return;
    }

    if (!groqClient.current) {
      console.error('❌ Groq client not initialized');
      setState(prev => ({ 
        ...prev, 
        error: 'AI client not ready',
        isProcessing: false,
        status: 'Ready - Click to start listening' 
      }));
      return;
    }

    // Ensure total timing is started for this processing cycle
    try {
      performanceMonitor.current.endTiming('total'); // Clear any existing total timing
    } catch (e) {
      // No existing timing to clear
    }
    performanceMonitor.current.startTiming('total');

    // Ensure Whisper WASM is stopped during processing
    whisperWorker.current?.postMessage({ type: 'stop-listening' });

    setState(prev => ({ 
      ...prev, 
      currentTranscript: transcript, 
      status: 'Getting AI response...',
      isListening: false 
    }));
    
    try {
      // Start API timing
      performanceMonitor.current.startTiming('API');
      
      // Send to Groq with timeout
      console.log('📡 Sending to Groq API...');
      const response = await Promise.race([
        groqClient.current.sendMessage(transcript, conversationHistory),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('API timeout after 30 seconds')), 30000)
        )
      ]) as { response: string };
      
      console.log('✅ Got AI response:', response.response);
      
      const apiTime = performanceMonitor.current.endTiming('API');
      performanceMonitor.current.logTiming('API', apiTime);

      // Update performance metrics
      setPerformanceMetrics(prev => ({ 
        ...prev, 
        apiTime: apiTime,
        sttTime: prev?.sttTime || 0,
        ttsTime: prev?.ttsTime || 0,
        totalTime: prev?.totalTime || 0
      }));

      // Update conversation history
      setConversationHistory(prev => [
        ...prev,
        { role: 'user', content: transcript },
        { role: 'assistant', content: response.response }
      ]);

      setState(prev => ({ ...prev, status: 'Synthesizing speech...' }));

      // Start TTS timing
      performanceMonitor.current.startTiming('TTS');
      
      // Synthesize response using LOCAL TTS Worker
      if (ttsWorker.current) {
        // Ensure Whisper WASM stays off during speech synthesis
        whisperWorker.current?.postMessage({ type: 'stop-listening' });
        
        setState(prev => ({ 
          ...prev, 
          isSpeaking: true, 
          status: 'Synthesizing with LOCAL TTS...',
          isListening: false 
        }));
        
        // Send to TTS worker for synthesis
        console.log('📡 Sending to LOCAL TTS worker:', response.response);
        ttsWorker.current.postMessage({
          type: 'synthesize',
          data: {
            text: response.response,
            options: {}
          }
        });
        
        // The TTS worker will respond with 'audio-synthesized' event
        // and the completion will be handled in the TTS worker message handler
        
      } else {
        console.error('❌ TTS worker not available - LOCAL TTS only, no fallback');
        setState(prev => ({ 
          ...prev, 
          error: 'LOCAL TTS worker not available',
          isProcessing: false,
          status: 'Ready - Click to start listening' 
        }));
      }

    } catch (error) {
      console.error('❌ API error:', error);
      
      // Clear processing timeout
      if ((window as any).processingTimeout) {
        clearTimeout((window as any).processingTimeout);
        (window as any).processingTimeout = null;
      }
      
      setState(prev => ({ 
        ...prev, 
        error: error instanceof Error ? error.message : 'API request failed',
        status: 'Ready - Click to start listening',
        isProcessing: false,
        isSpeaking: false,
        isListening: false
      }));
    }
  }, [conversationHistory]);

  // Handle speech recognition request from worker - coordinate with main thread
  const handleSpeechRequest = useCallback((requestData: any) => {
    console.log('🎤 Handling speech recognition request on main thread:', requestData);
    
    const { action, options } = requestData;
    
    if (action === 'start') {
      try {
        // Check if SpeechRecognition is available
        const SpeechRecognition = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;
        
        if (!SpeechRecognition) {
          console.error('❌ Speech Recognition not available in this browser');
          whisperWorker.current?.postMessage({
            type: 'speech-error',
            data: { error: 'Speech Recognition not available in this browser' }
          });
          return;
        }
        
        const recognition = new SpeechRecognition();
        
        // Configure recognition
        recognition.continuous = options?.continuous || true;
        recognition.interimResults = options?.interimResults || true;
        recognition.lang = options?.lang || 'en-US';
        recognition.maxAlternatives = options?.maxAlternatives || 1;
        
        let speechStartTime = performance.now();
        
        recognition.onstart = () => {
          console.log('🎤 Speech recognition started on main thread');
          speechStartTime = performance.now();
        };
        
        recognition.onresult = (event: any) => {
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];
            const transcript = result[0].transcript;
            const confidence = result[0].confidence || 0.8;
            const isFinal = result.isFinal;
            const processingTime = performance.now() - speechStartTime;
            
            console.log(`🎯 Speech result: "${transcript}" (${isFinal ? 'final' : 'partial'})`);
            
            // Send result back to worker
            whisperWorker.current?.postMessage({
              type: 'speech-result',
              data: {
                transcript,
                isFinal,
                confidence,
                processingTime
              }
            });
          }
        };
        
        recognition.onerror = (event: any) => {
          console.error('Speech recognition error on main thread:', event.error);
          whisperWorker.current?.postMessage({
            type: 'speech-error',
            data: { error: event.error || 'Unknown speech recognition error' }
          });
        };
        
        recognition.onend = () => {
          console.log('🛑 Speech recognition ended on main thread');
        };
        
        // Start recognition
        recognition.start();
        
        // Store reference for cleanup
        (window as any).currentSpeechRecognition = recognition;
        
      } catch (error) {
        console.error('❌ Main thread speech recognition error:', error);
        whisperWorker.current?.postMessage({
          type: 'speech-error',
          data: { error: error instanceof Error ? error.message : 'Unknown speech error' }
        });
      }
      
    } else if (action === 'stop') {
      // Stop speech recognition
      if ((window as any).currentSpeechRecognition) {
        (window as any).currentSpeechRecognition.stop();
        (window as any).currentSpeechRecognition = null;
      }
    }
  }, []);

  // Handle speech synthesis request from worker - coordinate with main thread
  const handleSynthesisRequest = useCallback((text: string) => {
    console.log('🎵 Handling synthesis request on main thread:', text);
    
    try {
      if (!window.speechSynthesis) {
        console.error('❌ Speech Synthesis not available in this browser');
        ttsWorker.current?.postMessage({
          type: 'synthesis-error',
          data: { error: 'Speech Synthesis not available in this browser' }
        });
        return;
      }
      
      const startTime = performance.now();
      const utterance = new SpeechSynthesisUtterance(text);
      
      // Configure voice settings
      utterance.rate = 0.9;
      utterance.pitch = 1.0;
      utterance.volume = 0.8;
      
      // Ensure voices are loaded before selection
      let voices = window.speechSynthesis.getVoices();
      
      // If no voices loaded yet, wait for them
      if (voices.length === 0) {
        console.log('⏳ Waiting for voices to load...');
        window.speechSynthesis.addEventListener('voiceschanged', () => {
          voices = window.speechSynthesis.getVoices();
          console.log('✅ Voices loaded:', voices.length);
        });
        // Use default voice list for now
        voices = window.speechSynthesis.getVoices();
      }
      
      // Debug: Log all Google voices
      console.log('🔍 All Google voices available:');
      voices.filter(voice => voice.name.toLowerCase().includes('google')).forEach(voice => {
        console.log(`  - ${voice.name} (${voice.lang}) - Contains 'male': ${voice.name.toLowerCase().includes('male')}`);
      });
      
      // Debug: Log all UK voices
      console.log('🇬🇧 All UK voices available:');
      voices.filter(voice => voice.lang === 'en-GB').forEach(voice => {
        console.log(`  - ${voice.name} (${voice.lang}) - Contains 'male': ${voice.name.toLowerCase().includes('male')}`);
      });
      
      // Step-by-step voice selection with detailed logging
      console.log('🔍 Voice selection process:');
      
      let preferredVoice = null;
      
      // Step 1: Google UK English Male
      preferredVoice = voices.find((voice: any) => 
        voice.name.toLowerCase().includes('google') && 
        voice.lang === 'en-GB' &&
        voice.name.toLowerCase().includes('male')
      );
      if (preferredVoice) {
        console.log('✅ Step 1 SUCCESS - Google UK Male:', preferredVoice.name);
      } else {
        console.log('❌ Step 1 FAILED - No Google UK Male voice found');
      }
      
      // Step 2: Any Google UK English voice
      if (!preferredVoice) {
        preferredVoice = voices.find((voice: any) => 
          voice.name.toLowerCase().includes('google') && 
          voice.lang === 'en-GB'
        );
        if (preferredVoice) {
          console.log('✅ Step 2 SUCCESS - Google UK (any gender):', preferredVoice.name);
        } else {
          console.log('❌ Step 2 FAILED - No Google UK voice found');
        }
      }
      
      // Step 3: Any UK English Male voice
      if (!preferredVoice) {
        preferredVoice = voices.find((voice: any) => 
          voice.lang === 'en-GB' &&
          voice.name.toLowerCase().includes('male')
        );
        if (preferredVoice) {
          console.log('✅ Step 3 SUCCESS - UK Male (any provider):', preferredVoice.name);
        } else {
          console.log('❌ Step 3 FAILED - No UK Male voice found');
        }
      }
      
      // Step 4: Any UK English voice
      if (!preferredVoice) {
        preferredVoice = voices.find((voice: any) => voice.lang === 'en-GB');
        if (preferredVoice) {
          console.log('⚠️ Step 4 FALLBACK - UK (any gender):', preferredVoice.name);
        } else {
          console.log('❌ Step 4 FAILED - No UK voice found');
        }
      }
      
      // Step 5: Any Google English Male voice (any region)
      if (!preferredVoice) {
        preferredVoice = voices.find((voice: any) => 
          voice.name.toLowerCase().includes('google') && 
          voice.lang.startsWith('en') && 
          voice.name.toLowerCase().includes('male')
        );
        if (preferredVoice) {
          console.log('⚠️ Step 5 FALLBACK - Google Male (any region):', preferredVoice.name);
        } else {
          console.log('❌ Step 5 FAILED - No Google Male voice found');
        }
      }
      
      // Step 6: Any English Male voice
      if (!preferredVoice) {
        preferredVoice = voices.find((voice: any) => 
          voice.lang.startsWith('en') && 
          voice.name.toLowerCase().includes('male')
        );
        if (preferredVoice) {
          console.log('⚠️ Step 6 FALLBACK - Any English Male:', preferredVoice.name);
        } else {
          console.log('❌ Step 6 FAILED - No English Male voice found');
        }
      }
      
      // Step 7: Any English voice (last resort)
      if (!preferredVoice) {
        preferredVoice = voices.find((voice: any) => voice.lang.startsWith('en')) || voices[0];
        console.log('🆘 Step 7 LAST RESORT - Any English voice:', preferredVoice?.name || 'NONE');
      }
      
      if (preferredVoice) {
        utterance.voice = preferredVoice;
        console.log('🎵 Using voice:', preferredVoice.name, '- Language:', preferredVoice.lang);
      }
      
      utterance.onstart = () => {
        console.log('🎵 Speech synthesis started on main thread');
        setState(prev => ({ ...prev, isSpeaking: true, status: 'AI Speaking...' }));
      };
      
      utterance.onend = () => {
        const synthesisTime = performance.now() - startTime;
        console.log('✅ Speech synthesis completed on main thread');
        
        // Update performance metrics
        performanceMonitor.current.logTiming('TTS', synthesisTime);
        
        // Safely end total timing if it exists
        let totalTime = 0;
        try {
          totalTime = performanceMonitor.current.endTiming('total') || 0;
        } catch (error) {
          console.warn('⚠️ Total timing not found, calculating from available metrics');
          // Calculate total time from available metrics
          totalTime = (performanceMetrics?.sttTime || 0) + (performanceMetrics?.apiTime || 0) + synthesisTime;
        }
        
        setPerformanceMetrics(prev => ({ 
          ...prev, 
          ttsTime: synthesisTime,
          sttTime: prev?.sttTime || 0,
          apiTime: prev?.apiTime || 0,
          totalTime: totalTime
        }));
        
        // Reset state directly - no need for audio buffer playback
        setState(prev => ({ 
          ...prev, 
          isSpeaking: false, 
          isProcessing: false,
          status: 'Ready - Click to start listening' 
        }));
        
        // Notify worker of completion (optional, for consistency)
        ttsWorker.current?.postMessage({
          type: 'synthesis-complete',
          data: { text, synthesisTime }
        });
      };
      
      utterance.onerror = (error) => {
        console.error('Speech synthesis error on main thread:', error);
        setState(prev => ({ 
          ...prev, 
          isSpeaking: false, 
          isProcessing: false,
          error: 'Speech synthesis failed',
          status: 'Ready - Click to start listening' 
        }));
        
        ttsWorker.current?.postMessage({
          type: 'synthesis-error',
          data: { error: 'Speech synthesis failed on main thread' }
        });
      };
      
      // Speak the text
      window.speechSynthesis.speak(utterance);
      
    } catch (error) {
      console.error('❌ Main thread synthesis error:', error);
      setState(prev => ({ 
        ...prev, 
        isSpeaking: false, 
        isProcessing: false,
        error: 'Speech synthesis error',
        status: 'Ready - Click to start listening' 
      }));
      
      ttsWorker.current?.postMessage({
        type: 'synthesis-error',
        data: { error: error instanceof Error ? error.message : 'Unknown synthesis error' }
      });
    }
  }, []);

  // Handle synthesized audio
  const handleAudioSynthesized = useCallback(async (audioBuffer: any) => {
    if (!audioPlayer.current) return;

    try {
      console.log('🔊 Received audio buffer:', audioBuffer);
      console.log('Audio buffer type:', typeof audioBuffer);
      console.log('Audio buffer keys:', Object.keys(audioBuffer));
      
      setState(prev => ({ ...prev, isSpeaking: true, status: 'Speaking...' }));
      
      // Start playback timing
      performanceMonitor.current.startTiming('playback');
      
      // Ensure audio context is resumed (browser autoplay policy)
      await audioPlayer.current.ensureAudioContextResumed();
      
      // Play audio
      await audioPlayer.current.playAudioBuffer(
        audioBuffer.audioData, 
        audioBuffer.sampleRate
      );
      
      const playbackTime = performanceMonitor.current.endTiming('playback');
      const totalTime = performanceMonitor.current.endTiming('total');
      
      // Log performance metrics
      performanceMonitor.current.logTiming('Playback', playbackTime);
      performanceMonitor.current.logTiming('Total Response Time', totalTime);
      
      // Update final performance metrics with total time
      setPerformanceMetrics(prev => ({
        sttTime: prev?.sttTime || 0,
        apiTime: prev?.apiTime || 0, 
        ttsTime: prev?.ttsTime || 0,
        totalTime: totalTime
      }));

      setState(prev => ({ 
        ...prev, 
        isSpeaking: false, 
        isProcessing: false,
        status: 'Ready - Click to start listening' 
      }));

    } catch (error) {
      console.error('Playback error:', error);
      setState(prev => ({ 
        ...prev, 
        error: 'Audio playback failed',
        isSpeaking: false,
        isProcessing: false,
        status: 'Ready'
      }));
    }
  }, []);

  // Enable audio (required for browser autoplay policy)
  const enableAudio = useCallback(async () => {
    if (!audioPlayer.current) return;
    
    try {
      await audioPlayer.current.ensureAudioContextResumed();
      setAudioEnabled(true);
      console.log('Audio enabled successfully');
    } catch (error) {
      console.error('Failed to enable audio:', error);
    }
  }, []);

  // Test transformers loading
  const testTransformers = useCallback(async () => {
    try {
      console.log('🧪 Starting Transformers.js test...');
      
      testWorker.current = new Worker(
        new URL('@/workers/test.worker.ts', import.meta.url)
      );
      
      testWorker.current.onmessage = (event) => {
        const { type, message } = event.data;
        if (type === 'test-success') {
          console.log('✅ Test result:', message);
          setState(prev => ({ ...prev, status: `Test SUCCESS: ${message}` }));
        } else if (type === 'test-error') {
          console.error('❌ Test result:', message);
          setState(prev => ({ ...prev, error: `Test FAILED: ${message}`, status: 'Test failed' }));
        }
        testWorker.current?.terminate();
        testWorker.current = null;
      };
      
      testWorker.current.postMessage({ type: 'test' });
      setState(prev => ({ ...prev, status: 'Testing Transformers.js...' }));
      
    } catch (error) {
      console.error('Test setup failed:', error);
      setState(prev => ({ ...prev, error: 'Test setup failed', status: 'Test failed' }));
    }
  }, []);

  // Test available voices
  const testVoices = useCallback(() => {
    const voices = window.speechSynthesis.getVoices();
    console.log('🎵 Available voices:');
    voices.forEach((voice, index) => {
      console.log(`${index + 1}. ${voice.name} (${voice.lang}) - Default: ${voice.default}`);
    });
    
    // Debug: Show Google voices specifically
    console.log('\n🔍 Google voices only:');
    voices.filter(voice => voice.name.toLowerCase().includes('google')).forEach(voice => {
      console.log(`  - ${voice.name} (${voice.lang}) - Contains 'male': ${voice.name.toLowerCase().includes('male')}`);
    });
    
    // Debug: Show UK voices specifically
    console.log('\n🇬🇧 UK voices only:');
    voices.filter(voice => voice.lang === 'en-GB').forEach(voice => {
      console.log(`  - ${voice.name} (${voice.lang}) - Contains 'male': ${voice.name.toLowerCase().includes('male')}`);
    });
    
    // Debug: Show all Male voices
    console.log('\n👨 All Male voices:');
    voices.filter(voice => voice.name.toLowerCase().includes('male')).forEach(voice => {
      console.log(`  - ${voice.name} (${voice.lang})`);
    });
    
    // Show step by step selection process
    console.log('\n🔍 Step-by-step voice selection:');
    
    const step1 = voices.find((voice: any) => 
      voice.name.toLowerCase().includes('google') && 
      voice.lang === 'en-GB' &&
      voice.name.toLowerCase().includes('male')
    );
    console.log('Step 1 - Google UK Male:', step1?.name || 'NOT FOUND');
    
    const step2 = voices.find((voice: any) => 
      voice.name.toLowerCase().includes('google') && 
      voice.lang === 'en-GB'
    );
    console.log('Step 2 - Any Google UK:', step2?.name || 'NOT FOUND');
    
    const step3 = voices.find((voice: any) => 
      voice.lang === 'en-GB' &&
      voice.name.toLowerCase().includes('male')
    );
    console.log('Step 3 - Any UK Male:', step3?.name || 'NOT FOUND');
    
    const step4 = voices.find((voice: any) => voice.lang === 'en-GB');
    console.log('Step 4 - Any UK voice:', step4?.name || 'NOT FOUND');
    
    const step5 = voices.find((voice: any) => 
      voice.name.toLowerCase().includes('google') && 
      voice.lang.startsWith('en') && 
      voice.name.toLowerCase().includes('male')
    );
    console.log('Step 5 - Any Google English Male:', step5?.name || 'NOT FOUND');
    
    // Show which voice would be selected using the same logic as synthesis
    const preferredVoice = step1 || step2 || step3 || step4 || step5 ||
      voices.find((voice: any) => 
        voice.lang.startsWith('en') && 
        voice.name.toLowerCase().includes('male')
      ) ||
      voices.find((voice: any) => voice.lang.startsWith('en')) || 
      voices[0];
    
    if (preferredVoice) {
      console.log('\n🎯 Selected voice would be:', preferredVoice.name, '- Language:', preferredVoice.lang);
      setState(prev => ({ ...prev, status: `Selected voice: ${preferredVoice.name} (${preferredVoice.lang})` }));
    }
  }, []);

  // Test audio playbook
  const testAudio = useCallback(async () => {
    if (!audioPlayer.current) return;
    
    try {
      console.log('🧪 Testing audio playback...');
      
      // Generate a simple test tone
      const sampleRate = 22050;
      const duration = 2; // 2 seconds
      const frequency = 440; // A4 note
      const sampleCount = sampleRate * duration;
      const testAudio = new Float32Array(sampleCount);
      
      for (let i = 0; i < sampleCount; i++) {
        const t = i / sampleRate;
        testAudio[i] = Math.sin(2 * Math.PI * frequency * t) * 0.5;
      }
      
      await audioPlayer.current.playAudioBuffer(testAudio, sampleRate);
      console.log('🧪 Test audio completed');
    } catch (error) {
      console.error('Test audio failed:', error);
    }
  }, []);

  // Start/stop listening
  const toggleListening = useCallback(() => {
    if (!state.isInitialized) return;

    if (state.isListening) {
      // Stop Whisper WASM speech recognition
      whisperWorker.current?.postMessage({ type: 'stop-listening' });
      setState(prev => ({ ...prev, isListening: false, isUserSpeaking: false, status: 'Ready' }));
    } else {
      // Don't start listening if we're processing or speaking
      if (state.isProcessing || state.isSpeaking) {
        console.log('Cannot start listening: AI is processing or speaking');
        return;
      }
      
      // Start listening using Whisper WASM
      // The WASM module will handle audio capture internally
      whisperWorker.current?.postMessage({ type: 'start-listening' });
      setState(prev => ({ ...prev, isListening: true, isUserSpeaking: false, status: 'Listening for speech...' }));
    }
  }, [state.isInitialized, state.isListening, state.isProcessing, state.isSpeaking]);

  // Clear conversation
  const clearConversation = useCallback(() => {
    setConversationHistory([]);
    setState(prev => ({ ...prev, currentTranscript: '', error: null }));
  }, []);

  // Initialize on mount
  useEffect(() => {
    initialize();

    // Cleanup on unmount
    return () => {
      audioPlayer.current?.dispose();
      whisperWorker.current?.terminate();
      ttsWorker.current?.terminate();
    };
  }, [initialize]);

  // Volume visualization
  const getVolumeBarHeight = () => {
    return `${Math.min(100, state.volume * 1000)}%`;
  };

  // Status color
  const getStatusColor = () => {
    if (state.error) return 'text-red-500';
    if (state.isProcessing) return 'text-yellow-500';
    if (state.isListening) return 'text-green-500';
    return 'text-blue-500';
  };

  return (
    <div className="min-h-screen bg-black text-white p-8">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold mb-4 bg-gradient-to-r from-blue-400 to-purple-600 bg-clip-text text-transparent">
            AI Voice Assistant
          </h1>
          <p className="text-gray-400">
            Fully LOCAL speech processing with AI responses
          </p>
          {groqClient.current?.isMockMode() && (
            <div className="mt-2 inline-flex items-center px-3 py-1 rounded-full text-sm bg-yellow-900 text-yellow-300 border border-yellow-700">
              <span className="w-2 h-2 bg-yellow-400 rounded-full mr-2 animate-pulse"></span>
              AI Mock Mode (No API key or quota exceeded)
            </div>
          )}
          {!state.isRealWhisper && state.isInitialized && (
            <div className="mt-2 inline-flex items-center px-3 py-1 rounded-full text-sm bg-orange-900 text-orange-300 border border-orange-700">
              <span className="w-2 h-2 bg-orange-400 rounded-full mr-2 animate-pulse"></span>
              Speech Recognition Fallback Mode
            </div>
          )}
          {state.isRealWhisper && (
            <div className="mt-2 inline-flex items-center px-3 py-1 rounded-full text-sm bg-green-900 text-green-300 border border-green-700">
              <span className="w-2 h-2 bg-green-400 rounded-full mr-2"></span>
              🔒 LOCAL Whisper WASM Active
            </div>
          )}
          <div className="mt-2 inline-flex items-center px-3 py-1 rounded-full text-sm bg-blue-900 text-blue-300 border border-blue-700">
            <span className="w-2 h-2 bg-blue-400 rounded-full mr-2"></span>
            🔒 LOCAL Browser Speech Synthesis Ready
          </div>
        </div>

        {/* Status */}
        <div className="text-center mb-8">
          <div className={`text-xl font-semibold mb-2 ${getStatusColor()}`}>
            {state.status}
          </div>
          {state.error && (
            <div className="text-red-500 text-sm">
              {state.error}
            </div>
          )}
        </div>

        {/* Speaking States Visual Indicators */}
        {state.isUserSpeaking && (
          <div className="flex justify-center mb-8">
            <div className="flex items-center px-6 py-3 bg-green-900 text-green-300 rounded-full border border-green-700 animate-pulse">
              <div className="w-3 h-3 bg-green-400 rounded-full mr-3 animate-ping"></div>
              <span className="text-lg font-semibold">🎤 USER SPEAKING</span>
              <div className="w-3 h-3 bg-green-400 rounded-full ml-3 animate-ping"></div>
            </div>
          </div>
        )}

        {state.isListening && !state.isUserSpeaking && (
          <div className="flex justify-center mb-8">
            <div className="flex items-center px-6 py-3 bg-blue-900 text-blue-300 rounded-full border border-blue-700">
              <div className="w-3 h-3 bg-blue-400 rounded-full mr-3 animate-pulse"></div>
              <span className="text-lg font-semibold">🎧 READY TO LISTEN</span>
              <div className="w-3 h-3 bg-blue-400 rounded-full ml-3 animate-pulse"></div>
            </div>
          </div>
        )}

        {state.isSpeaking && (
          <div className="flex justify-center mb-8">
            <div className="flex items-center px-6 py-3 bg-purple-900 text-purple-300 rounded-full border border-purple-700 animate-pulse">
              <div className="w-3 h-3 bg-purple-400 rounded-full mr-3 animate-ping"></div>
              <span className="text-lg font-semibold">🤖 AI SPEAKING</span>
              <div className="w-3 h-3 bg-purple-400 rounded-full ml-3 animate-ping"></div>
            </div>
          </div>
        )}

        {state.isProcessing && !state.isUserSpeaking && !state.isSpeaking && (
          <div className="flex justify-center mb-8">
            <div className="flex items-center px-6 py-3 bg-yellow-900 text-yellow-300 rounded-full border border-yellow-700 animate-pulse">
              <div className="w-3 h-3 bg-yellow-400 rounded-full mr-3 animate-spin"></div>
              <span className="text-lg font-semibold">🧠 AI THINKING</span>
              <div className="w-3 h-3 bg-yellow-400 rounded-full ml-3 animate-spin"></div>
            </div>
          </div>
        )}

        {/* Volume Visualization - Only show when listening and not user speaking or AI speaking */}
        {state.isListening && !state.isUserSpeaking && !state.isSpeaking && (
          <div className="flex flex-col items-center mb-8">
            <div className="text-center mb-4">
              <div className="text-sm text-blue-400 font-semibold mb-2">VOICE LEVEL</div>
              <div className="w-4 h-32 bg-gray-800 rounded-full relative overflow-hidden border-2 border-blue-500">
                <div 
                  className="absolute bottom-0 w-full bg-gradient-to-t from-green-500 via-yellow-500 to-red-500 transition-all duration-100"
                  style={{ height: getVolumeBarHeight() }}
                />
              </div>
            </div>
            
            {/* Silence Countdown */}
            {silenceCountdown && (
              <div className="px-4 py-2 bg-yellow-900 text-yellow-300 rounded-full border border-yellow-700 text-sm animate-pulse">
                <span className="font-semibold">Auto-stop in {silenceCountdown}s</span>
              </div>
            )}
          </div>
        )}

        {/* Current Transcript */}
        {state.currentTranscript && (
          <div className="bg-gray-900 rounded-lg p-6 mb-8">
            <h3 className="text-lg font-semibold mb-2">Current Transcript:</h3>
            <p className="text-gray-300">{state.currentTranscript}</p>
          </div>
        )}

        {/* Controls */}
        <div className="flex justify-center gap-4 mb-8">
          {!audioEnabled && (
            <button
              onClick={enableAudio}
              className="px-6 py-4 rounded-full bg-green-600 hover:bg-green-700 font-semibold transition-all duration-200"
            >
              🔊 Enable Audio
            </button>
          )}
          
          {audioEnabled && (
            <>
              <button
                onClick={testAudio}
                className="px-6 py-4 rounded-full bg-purple-600 hover:bg-purple-700 font-semibold transition-all duration-200"
              >
                🧪 Test Audio
              </button>
              
              <button
                onClick={testVoices}
                className="px-6 py-4 rounded-full bg-green-600 hover:bg-green-700 font-semibold transition-all duration-200"
              >
                🎵 Check Voices
              </button>
            </>
          )}
          
          <button
            onClick={toggleListening}
            disabled={!state.isInitialized || state.isProcessing || state.isSpeaking || !audioEnabled}
            className={`px-8 py-4 rounded-full font-semibold text-lg transition-all duration-200 ${
              state.isListening
                ? 'bg-red-600 hover:bg-red-700'
                : state.isProcessing || state.isSpeaking
                ? 'bg-gray-600 cursor-not-allowed'
                : 'bg-blue-600 hover:bg-blue-700'
            } disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            {state.isListening 
              ? 'Stop Listening' 
              : state.isProcessing 
              ? 'Processing...' 
              : state.isSpeaking 
              ? 'AI Speaking...' 
              : 'Start Listening'
            }
          </button>
          
          <button
            onClick={clearConversation}
            className="px-6 py-4 rounded-full bg-gray-700 hover:bg-gray-600 font-semibold transition-all duration-200"
          >
            Clear Chat
          </button>
        </div>

        {/* Performance Metrics */}
        {performanceMetrics && (
          <div className="bg-gray-900 rounded-lg p-6 mb-8">
            <h3 className="text-lg font-semibold mb-4">Performance Metrics</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-green-400">
                  {performanceMetrics.sttTime.toFixed(0)}ms
                </div>
                <div className="text-sm text-gray-400">Speech-to-Text</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-400">
                  {performanceMetrics.apiTime.toFixed(0)}ms
                </div>
                <div className="text-sm text-gray-400">AI Response</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-purple-400">
                  {performanceMetrics.ttsTime.toFixed(0)}ms
                </div>
                <div className="text-sm text-gray-400">Text-to-Speech</div>
              </div>
              <div className="text-center">
                <div className={`text-2xl font-bold ${
                  performanceMetrics.totalTime < 1200 ? 'text-green-400' : 'text-yellow-400'
                }`}>
                  {performanceMetrics.totalTime.toFixed(0)}ms
                </div>
                <div className="text-sm text-gray-400">Total Time</div>
              </div>
            </div>
          </div>
        )}

        {/* Conversation History */}
        {conversationHistory.length > 0 && (
          <div className="bg-gray-900 rounded-lg p-6">
            <h3 className="text-lg font-semibold mb-4">Conversation History</h3>
            <div className="space-y-4 max-h-96 overflow-y-auto">
              {conversationHistory.map((message, index) => (
                <div
                  key={index}
                  className={`p-4 rounded-lg ${
                    message.role === 'user'
                      ? 'bg-blue-900 ml-8'
                      : 'bg-gray-800 mr-8'
                  }`}
                >
                  <div className="text-sm text-gray-400 mb-1">
                    {message.role === 'user' ? 'You' : 'Assistant'}
                  </div>
                  <div>{message.content}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
