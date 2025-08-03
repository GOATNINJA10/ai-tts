// Simple test worker - @xenova/transformers removed
console.log('🧪 Test worker loaded');

async function testWorker() {
  try {
    console.log('🔍 Testing worker functionality...');
    console.log('Environment check:');
    console.log('- Worker context:', typeof self);
    console.log('- WebAssembly support:', typeof WebAssembly);
    console.log('- Dynamic import available:', 'import' in self);
    
    console.log('✅ Worker environment is functional');
    
    postMessage({ type: 'test-success', message: 'Worker is functional' });
    
  } catch (error) {
    console.error('❌ Worker test failed:', error);
    console.error('Error details:', {
      name: error instanceof Error ? error.name : 'Unknown',
      message: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : 'No stack'
    });
    
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    postMessage({ type: 'test-error', message: `Test failed: ${errorMessage}` });
  }
}

self.addEventListener('message', async (event) => {
  if (event.data.type === 'test') {
    await testWorker();
  }
});

export {};
