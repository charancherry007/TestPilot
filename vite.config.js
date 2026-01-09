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
        },
    },
});
