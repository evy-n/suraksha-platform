import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Note: port 5174 hai — user-portal 5173 pe chalta hai. Dono ek saath
// alag "domains" ki tarah chal sakte hain (dev mein alag ports,
// production mein tum inhe alag subdomains pe deploy karoge, jaise
// app.suraksha.in aur admin.suraksha.in)
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
  },
});
