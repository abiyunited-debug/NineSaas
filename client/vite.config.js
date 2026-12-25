import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const isHttps = mode === 'https' || process.env.VITE_HTTPS === 'true' || process.env.HTTPS === 'true';

  return {
    base: '/',
    server: {
      https: isHttps ? true : false,
      proxy: {
        '/api': {
          target: 'http://localhost:5009',
          changeOrigin: true,
          secure: false,
        }
      }
    },
    plugins: [
      ...(isHttps ? [basicSsl()] : []),
      react()
    ]
  };
});
