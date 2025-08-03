// Audio utilities for microphone capture and playback

export class AudioCapture {
  private mediaStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private isRecording = false;
  private onAudioData: ((data: Float32Array) => void) | null = null;
  private onVolumeChange: ((volume: number) => void) | null = null;
  
  // Voice Activity Detection parameters
  private readonly SILENCE_THRESHOLD = 0.01;
  private readonly SPEECH_THRESHOLD = 0.02;
  private readonly SILENCE_DURATION_MS = 1000; // 1 second pause to auto-stop
  private lastSpeechTime = 0;
  private isSpeaking = false;

  // Callbacks for speech events
  public onSpeechStart: (() => void) | null = null;
  public onSpeechEnd: (() => void) | null = null;

  async initialize(): Promise<void> {
    try {
      // Request microphone access
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 16000,
          channelCount: 1
        }
      });

      // Create audio context
      this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: 16000
      });

      // Create analyser for volume detection
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.minDecibels = -90;
      this.analyser.maxDecibels = -10;

      // Create audio source
      const source = this.audioContext.createMediaStreamSource(this.mediaStream);
      source.connect(this.analyser);

      // Create processor for audio data
      this.processor = this.audioContext.createScriptProcessor(4096, 1, 1);
      this.analyser.connect(this.processor);
      this.processor.connect(this.audioContext.destination);

      this.processor.onaudioprocess = (event) => {
        if (!this.isRecording) return;

        const inputBuffer = event.inputBuffer;
        const inputData = inputBuffer.getChannelData(0);
        
        // Calculate volume level
        const volume = this.calculateVolume(inputData);
        this.onVolumeChange?.(volume);

        // Voice Activity Detection
        const speechDetected = this.detectSpeech(volume);
        
        if (speechDetected && this.onAudioData) {
          this.onAudioData(new Float32Array(inputData));
        }
      };

      console.log('Audio capture initialized');
    } catch (error) {
      console.error('Failed to initialize audio capture:', error);
      throw error;
    }
  }

  private calculateVolume(audioData: Float32Array): number {
    let sum = 0;
    for (let i = 0; i < audioData.length; i++) {
      sum += audioData[i] * audioData[i];
    }
    return Math.sqrt(sum / audioData.length);
  }

  private detectSpeech(volume: number): boolean {
    const now = Date.now();
    
    if (volume > this.SPEECH_THRESHOLD) {
      this.lastSpeechTime = now;
      if (!this.isSpeaking) {
        this.isSpeaking = true;
        this.onSpeechStart?.();
      }
      return true;
    } else if (volume < this.SILENCE_THRESHOLD && this.isSpeaking) {
      if (now - this.lastSpeechTime > this.SILENCE_DURATION_MS) {
        this.isSpeaking = false;
        this.onSpeechEnd?.();
      }
    }
    
    return this.isSpeaking;
  }

  startRecording(
    onAudioData: (data: Float32Array) => void,
    onVolumeChange?: (volume: number) => void
  ): void {
    this.onAudioData = onAudioData;
    this.onVolumeChange = onVolumeChange || null;
    this.isRecording = true;
    console.log('Started recording');
  }

  stopRecording(): void {
    this.isRecording = false;
    this.onAudioData = null;
    this.onVolumeChange = null;
    console.log('Stopped recording');
  }

  dispose(): void {
    this.stopRecording();
    
    if (this.processor) {
      this.processor.disconnect();
      this.processor = null;
    }
    
    if (this.analyser) {
      this.analyser.disconnect();
      this.analyser = null;
    }
    
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
    
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => track.stop());
      this.mediaStream = null;
    }
  }
}

export class AudioPlayer {
  private audioContext: AudioContext | null = null;
  private currentSource: AudioBufferSourceNode | null = null;

  async initialize(): Promise<void> {
    this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    console.log('Audio player initialized');
  }

  async ensureAudioContextResumed(): Promise<void> {
    if (this.audioContext?.state === 'suspended') {
      console.log('Resuming suspended audio context...');
      await this.audioContext.resume();
    }
  }

  async playAudioBuffer(audioData: Float32Array, sampleRate: number = 22050): Promise<void> {
    if (!this.audioContext) {
      throw new Error('Audio player not initialized');
    }

    try {
      // Ensure audio context is running
      await this.ensureAudioContextResumed();
      
      // Stop any currently playing audio
      this.stop();

      console.log(`🔊 Playing audio buffer: ${audioData.length} samples at ${sampleRate}Hz`);

      // Create audio buffer
      const audioBuffer = this.audioContext.createBuffer(1, audioData.length, sampleRate);
      const channelData = audioBuffer.getChannelData(0);
      channelData.set(audioData);

      // Create and configure source
      this.currentSource = this.audioContext.createBufferSource();
      this.currentSource.buffer = audioBuffer;
      this.currentSource.connect(this.audioContext.destination);

      // Play audio
      this.currentSource.start();
      
      return new Promise((resolve) => {
        this.currentSource!.onended = () => {
          console.log('🔊 Audio playback finished');
          this.currentSource = null;
          resolve();
        };
      });
    } catch (error) {
      console.error('Failed to play audio:', error);
      throw error;
    }
  }

  async playAudioBlob(blob: Blob): Promise<void> {
    if (!this.audioContext) {
      throw new Error('Audio player not initialized');
    }

    try {
      // Convert blob to ArrayBuffer
      const arrayBuffer = await blob.arrayBuffer();
      
      // Decode audio data
      const audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
      
      // Stop any currently playing audio
      this.stop();

      // Create and configure source
      this.currentSource = this.audioContext.createBufferSource();
      this.currentSource.buffer = audioBuffer;
      this.currentSource.connect(this.audioContext.destination);

      // Play audio
      this.currentSource.start();
      
      return new Promise((resolve) => {
        this.currentSource!.onended = () => {
          this.currentSource = null;
          resolve();
        };
      });
    } catch (error) {
      console.error('Failed to play audio blob:', error);
      throw error;
    }
  }

  stop(): void {
    if (this.currentSource) {
      this.currentSource.stop();
      this.currentSource.disconnect();
      this.currentSource = null;
    }
  }

  dispose(): void {
    this.stop();
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
  }
}

// Performance monitoring utilities
export class PerformanceMonitor {
  private timings: Map<string, number> = new Map();

  startTiming(label: string): void {
    this.timings.set(label, performance.now());
  }

  endTiming(label: string): number {
    const startTime = this.timings.get(label);
    if (startTime === undefined) {
      console.warn(`No start time found for ${label}`);
      return 0;
    }
    
    const duration = performance.now() - startTime;
    this.timings.delete(label);
    return duration;
  }

  logTiming(label: string, duration: number): void {
    console.log(`⏱️ ${label}: ${duration.toFixed(2)}ms`);
  }
}
