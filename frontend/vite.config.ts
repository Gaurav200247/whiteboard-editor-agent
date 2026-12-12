import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5174, strictPort: true },
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/@excalidraw')) return 'excalidraw';
          if (id.includes('node_modules/elkjs')) return 'elk';
          if (id.includes('node_modules/@heroui') || id.includes('node_modules/@react-aria') || id.includes('node_modules/@react-stately'))
            return 'heroui';
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/') || id.includes('node_modules/scheduler/'))
            return 'react';
          if (id.includes('node_modules/@reduxjs') || id.includes('node_modules/redux') || id.includes('node_modules/react-redux'))
            return 'redux';
          if (id.includes('node_modules/socket.io-client') || id.includes('node_modules/engine.io-client'))
            return 'socket';
        },
      },
    },
  },
});
