import Groq from 'groq-sdk';

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface ChatResponse {
  response: string;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

export class GroqClient {
  private groq: Groq;
  private mockMode = false;

  constructor() {
    const apiKey = process.env.NEXT_PUBLIC_GROQ_API_KEY;
    
    if (!apiKey) {
      console.warn('No Groq API key found. Using mock mode.');
      this.mockMode = true;
      // Create a dummy instance to prevent errors
      this.groq = {} as Groq;
    } else {
      this.groq = new Groq({
        apiKey,
        dangerouslyAllowBrowser: true // Required for client-side usage
      });
    }
  }

  async testConnection(): Promise<boolean> {
    if (this.mockMode) {
      console.log('Groq client in mock mode');
      return true;
    }

    try {
      // Test with a simple request
      const response = await this.groq.chat.completions.create({
        messages: [{ role: 'user', content: 'Hi' }],
        model: 'llama-3.1-8b-instant',
        max_tokens: 10
      });

      console.log('Groq connection successful');
      return true;
    } catch (error) {
      console.warn('Groq connection failed, enabling mock mode:', error);
      this.mockMode = true;
      return false;
    }
  }

  async sendMessage(
    message: string, 
    conversationHistory: ChatMessage[] = []
  ): Promise<ChatResponse> {
    if (this.mockMode) {
      return this.generateMockResponse(message);
    }

    try {
      // Prepare messages for the API
      const messages = [
        {
          role: 'system' as const,
          content: 'You are a helpful voice assistant. Keep responses concise and natural for speech synthesis.'
        },
        ...conversationHistory.slice(-10), // Keep last 10 messages for context
        {
          role: 'user' as const,
          content: message
        }
      ];

      const completion = await this.groq.chat.completions.create({
        messages,
        model: 'llama-3.1-8b-instant', // Fast and free model
        max_tokens: 150,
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

    } catch (error: any) {
      console.error('Groq API error:', error);
      
      // Auto-fallback to mock mode on any error
      this.mockMode = true;
      return this.generateMockResponse(message);
    }
  }

  async *streamMessage(
    message: string, 
    conversationHistory: ChatMessage[] = []
  ): AsyncGenerator<string, void, unknown> {
    if (this.mockMode) {
      // Mock streaming
      const response = await this.generateMockResponse(message);
      const words = response.response.split(' ');
      
      for (const word of words) {
        yield word + ' ';
        await new Promise(resolve => setTimeout(resolve, 50)); // Simulate typing
      }
      return;
    }

    try {
      const messages = [
        {
          role: 'system' as const,
          content: 'You are a helpful voice assistant. Keep responses concise and natural for speech synthesis.'
        },
        ...conversationHistory.slice(-10),
        {
          role: 'user' as const,
          content: message
        }
      ];

      const stream = await this.groq.chat.completions.create({
        messages,
        model: 'llama-3.1-8b-instant',
        max_tokens: 150,
        temperature: 0.7,
        stream: true
      });

      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content;
        if (content) {
          yield content;
        }
      }

    } catch (error) {
      console.error('Groq streaming error:', error);
      this.mockMode = true;
      
      // Fallback to mock streaming
      const response = await this.generateMockResponse(message);
      yield response.response;
    }
  }

  private async generateMockResponse(message: string): Promise<ChatResponse> {
    // Simulate API delay
    await new Promise(resolve => setTimeout(resolve, 200 + Math.random() * 300));

    const responses = [
      "I understand you're asking about " + message.toLowerCase() + ". That's an interesting topic to explore.",
      "Thanks for sharing that with me. I'd be happy to help you with " + message.toLowerCase() + ".",
      "That's a great question about " + message.toLowerCase() + ". Let me think about that for you.",
      "I hear you asking about " + message.toLowerCase() + ". Here's what I think about that.",
      "Regarding " + message.toLowerCase() + ", I can definitely help you understand that better."
    ];

    const response = responses[Math.floor(Math.random() * responses.length)];

    return {
      response,
      usage: {
        prompt_tokens: message.length,
        completion_tokens: response.length,
        total_tokens: message.length + response.length
      }
    };
  }

  isMockMode(): boolean {
    return this.mockMode;
  }

  enableMockMode(): void {
    this.mockMode = true;
  }
}
