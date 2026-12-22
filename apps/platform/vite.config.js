import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // changeOrigin: false mantém o Host da página: é comparando Host e Origin que o servidor reconhece a plataforma
  // (na forma curta, só com a URL, o Vite trocaria o Host pelo do servidor).
  server: { proxy: Object.fromEntries(['/api', '/ws'].map((p) => [p, { target: 'http://localhost:4300', changeOrigin: false }])) },
});
