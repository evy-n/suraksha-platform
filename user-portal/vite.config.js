import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Yeh file Vite (our build tool) ko batati hai ki React plugin use karna
// hai aur dev server kis port pe chalana hai.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
  },
});
