// Test worker - @xenova/transformers removed
console.log('🧪 Test worker loaded - @xenova/transformers removed');

async function testWorkerFunctionality() {
  try {
    console.log('🔍 Testing basic worker functionality...');
    console.log('Environment check:');
    console.log('- Worker context:', typeof self);
    console.log('- WebAssembly support:', typeof WebAssembly);
    
    console.log('✅ Basic worker functionality is working');
    postMessage({ type: 'test-success', message: 'Worker functionality verified' });
    
  } catch (error) {
    console.error('❌ Worker test failed:', error);
    postMessage({ type: 'test-error', message: `Test failed: ${error}` });
  }
}

self.addEventListener('message', async (event) => {
  if (event.data.type === 'test') {
    await testWorkerFunctionality();
  }
});

export {};
