import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      chunkSizeWarningLimit: 4000,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('xlsx') || id.includes('jspdf') || id.includes('pdfjs-dist')) {
                return 'heavy-vendor';
              }
              if (id.includes('recharts') || id.includes('d3-') || id.includes('victory-vendor')) {
                return 'charts-vendor';
              }
              return 'vendor';
            }
          },
        },
      },
    },
    optimizeDeps: {
      entries: ['index.html'],
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'lucide-react',
        'motion/react',
        'sonner',
        'react-hot-toast',
        'recharts',
        'jspdf',
        'jspdf-autotable',
        'xlsx',
        'docx',
        'file-saver',
        'papaparse',
        'react-zoom-pan-pinch',
        '@dnd-kit/core',
        '@dnd-kit/sortable',
        '@dnd-kit/utilities',
      ],
    },
    server: {
      hmr: false,
      ws: false,
      host: '0.0.0.0',
      port: 3000,
      watch: {
        ignored: ['**/dist/**', '**/objectivos_export/**', '**/firestore_export.json', '**/.aistudio/**'],
      },
    },
    preview: {
      host: '0.0.0.0',
      port: 3000,
    },
  };
});
