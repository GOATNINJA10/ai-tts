import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  
  // Enable experimental features for Web Workers and WASM
  experimental: {
    webpackBuildWorker: true,
  },
  
  // Webpack configuration for LOCAL WASM models and Web Workers
  webpack: (config, { isServer }) => {
    // Support for Web Workers and WASM
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
        crypto: false,
        stream: false,
        http: false,
        https: false,
        zlib: false,
        path: false,
        os: false,
        buffer: false,
        util: false,
      };
      
      // Add rule for WASM files (for general WASM support)
      config.module.rules.push({
        test: /\.wasm$/,
        type: 'webassembly/async',
      });
      
      // Add externals for transformers.js and ONNX Runtime
      config.externals = config.externals || [];
      config.externals.push({
        'sharp': 'commonjs sharp',
        'onnxruntime-node': 'commonjs onnxruntime-node',
        'fs': 'commonjs fs',
        'path': 'commonjs path',
      });
      
      // Enable WASM support
      config.experiments = {
        ...config.experiments,
        asyncWebAssembly: true,
        layers: true,
      };
    }

    return config;
  },
  
  // Headers for CORS and security
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Cross-Origin-Embedder-Policy',
            value: 'credentialless',
          },
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin',
          },
          {
            key: 'Cross-Origin-Resource-Policy',
            value: 'cross-origin',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
