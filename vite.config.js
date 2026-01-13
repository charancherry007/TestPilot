import { defineConfig } from 'vite';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest.json';

export default defineConfig({
    plugins: [crx({ manifest })],
    build: {
        rollupOptions: {
            input: {
                sidepanel: 'src/public/sidepanel.html',
                popup: 'src/public/popup.html'
            },
            output: {
                manualChunks(id) {
                    if (id.includes('node_modules')) {
                        if (id.includes('chart.js')) {
                            return 'vendor-charts';
                        }
                        if (id.includes('jspdf')) {
                            return 'vendor-pdf';
                        }
                        return 'vendor';
                    }
                }
            }
        },
    },
});
