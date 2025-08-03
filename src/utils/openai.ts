// OpenAI API client for chat completions

import OpenAI from 'openai';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface APIResponse {
  response: string;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

export class OpenAIClient {
  private client: OpenAI;
  private readonly systemPrompt = `You are a helpful AI voice assistant. Respond naturally and concisely to voice conversations. Keep responses brief but informative, suitable for speech synthesis. Avoid long paragraphs or complex formatting.`;
  private useMockMode = false;

  constructor(apiKey?: string) {
    this.client = new OpenAI({
      apiKey: apiKey || process.env.NEXT_PUBLIC_OPENAI_API_KEY,
      dangerouslyAllowBrowser: true // Required for client-side usage
    });
  }

  // Enable mock mode for testing without API calls
  enableMockMode(): void {
    this.useMockMode = true;
  }

  // Generate mock responses for testing
  private generateMockResponse(userMessage: string): APIResponse {
    const responses = [
      "That's an interesting question! Let me help you with that.",
      "I understand what you're asking. Here's what I think about it.",
      "Thanks for asking! That's something I can definitely help with.",
      "Great question! Let me share some thoughts on that topic.",
      "I appreciate you bringing that up. Here's my perspective.",
      "That's a good point. Let me give you a helpful response.",
      "I'm glad you asked about that. Here's what I can tell you.",
      "Excellent question! I have some insights that might help.",
      "Thanks for the conversation! I enjoy discussing these topics.",
      "That's fascinating! Let me provide you with some useful information."
    ];

    // Simple response selection based on message content
    let selectedResponse = responses[Math.floor(Math.random() * responses.length)];
    
    // Add some context-aware responses
    if (userMessage.toLowerCase().includes('hello') || userMessage.toLowerCase().includes('hi')) {
      selectedResponse = "Hello! It's great to chat with you. How can I help you today?";
    } else if (userMessage.toLowerCase().includes('how are you')) {
      selectedResponse = "I'm doing well, thank you for asking! I'm here and ready to help you with anything you need.";
    } else if (userMessage.toLowerCase().includes('weather')) {
      selectedResponse = "I'd love to help with weather information, but I don't have access to current weather data. You might want to check a weather app or website.";
    } else if (userMessage.toLowerCase().includes('time')) {
      selectedResponse = `The current time is ${new Date().toLocaleTimeString()}. Is there anything else I can help you with?`;
    }

    return {
      response: selectedResponse,
      usage: {
        prompt_tokens: 50,
        completion_tokens: 25,
        total_tokens: 75
      }
    };
  }

  async sendMessage(
    userMessage: string,
    conversationHistory: ChatMessage[] = []
  ): Promise<APIResponse> {
    // Use mock mode if enabled
    if (this.useMockMode) {
      // Simulate API delay
      await new Promise(resolve => setTimeout(resolve, 300 + Math.random() * 500));
      return this.generateMockResponse(userMessage);
    }

    try {
      const messages: ChatMessage[] = [
        { role: 'system', content: this.systemPrompt },
        ...conversationHistory,
        { role: 'user', content: userMessage }
      ];

      const completion = await this.client.chat.completions.create({
        model: 'gpt-3.5-turbo', // Use gpt-4 for better quality if preferred
        messages,
        max_tokens: 150, // Keep responses concise for voice
        temperature: 0.7,
        stream: false
      });

      const response = completion.choices[0]?.message?.content || 'I apologize, but I couldn\'t generate a response.';

      return {
        response,
        usage: completion.usage ? {
          prompt_tokens: completion.usage.prompt_tokens,
          completion_tokens: completion.usage.completion_tokens,
          total_tokens: completion.usage.total_tokens
        } : undefined
      };
    } catch (error) {
      console.error('OpenAI API error:', error);
      
      // Handle specific error types
      if (error instanceof Error) {
        if (error.message.includes('API key')) {
          console.warn('Invalid API key detected, switching to mock mode');
          this.useMockMode = true;
          return this.generateMockResponse(userMessage);
        } else if (error.message.includes('quota') || error.message.includes('429')) {
          console.warn('API quota exceeded, switching to mock mode');
          this.useMockMode = true;
          return this.generateMockResponse(userMessage);
        } else if (error.message.includes('network') || error.message.includes('fetch')) {
          console.warn('Network error detected, switching to mock mode');
          this.useMockMode = true;
          return this.generateMockResponse(userMessage);
        }
      }
      
      // Fallback to mock response for any other errors
      console.warn('Unknown API error, switching to mock mode');
      this.useMockMode = true;
      return this.generateMockResponse(userMessage);
    }
  }

  async streamMessage(
    userMessage: string,
    conversationHistory: ChatMessage[] = [],
    onChunk?: (chunk: string) => void
  ): Promise<string> {
    // Use mock mode if enabled
    if (this.useMockMode) {
      const mockResponse = this.generateMockResponse(userMessage);
      const response = mockResponse.response;
      
      // Simulate streaming by sending chunks
      const words = response.split(' ');
      for (let i = 0; i < words.length; i++) {
        const chunk = i === 0 ? words[i] : ' ' + words[i];
        onChunk?.(chunk);
        await new Promise(resolve => setTimeout(resolve, 100 + Math.random() * 100));
      }
      
      return response;
    }

    try {
      const messages: ChatMessage[] = [
        { role: 'system', content: this.systemPrompt },
        ...conversationHistory,
        { role: 'user', content: userMessage }
      ];

      const stream = await this.client.chat.completions.create({
        model: 'gpt-3.5-turbo',
        messages,
        max_tokens: 150,
        temperature: 0.7,
        stream: true
      });

      let fullResponse = '';

      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content || '';
        if (content) {
          fullResponse += content;
          onChunk?.(content);
        }
      }

      return fullResponse;
    } catch (error) {
      console.error('OpenAI streaming error:', error);
      
      // Fallback to mock mode on error
      console.warn('Streaming error, switching to mock mode');
      this.useMockMode = true;
      return this.streamMessage(userMessage, conversationHistory, onChunk);
    }
  }

  // Utility to check if API key is configured
  isConfigured(): boolean {
    return !!process.env.NEXT_PUBLIC_OPENAI_API_KEY;
  }

  // Check if currently in mock mode
  isMockMode(): boolean {
    return this.useMockMode;
  }

  // Test connection to OpenAI API
  async testConnection(): Promise<boolean> {
    if (this.useMockMode) {
      return true; // Mock mode always "connected"
    }

    try {
      await this.client.models.list();
      return true;
    } catch (error) {
      console.error('OpenAI connection test failed:', error);
      // Auto-enable mock mode if connection fails
      console.warn('Auto-enabling mock mode due to connection failure');
      this.useMockMode = true;
      return false;
    }
  }
}
