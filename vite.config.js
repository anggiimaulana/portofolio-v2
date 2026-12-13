import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';

// Normalize Windows drive-letter casing (d:\ vs D:\) so Vite/Rolldown never bundles duplicate React/Inertia singletons
const canonicalRoot = fs.realpathSync.native(import.meta.dirname);
if (process.cwd().toLowerCase() === canonicalRoot.toLowerCase() && process.cwd() !== canonicalRoot) {
    process.chdir(canonicalRoot);
}

export default defineConfig({
    plugins: [
        laravel({
            input: ['resources/css/app.css', 'resources/js/app.tsx'],
            refresh: true,
        }),
        react(),
        tailwindcss(),
    ],
    resolve: {
        alias: {
            '@': path.resolve(canonicalRoot, 'resources/js'),
        },
        dedupe: ['react', 'react-dom', '@inertiajs/react', 'lucide-react', '@tiptap/react'],
    },
    build: {
        rollupOptions: {
            output: {
                manualChunks(id) {
                    const p = id.replace(/\\/g, '/').toLowerCase();
                    if (
                        p.includes('/node_modules/react/') ||
                        p.includes('/node_modules/react-dom/') ||
                        p.includes('/node_modules/scheduler/') ||
                        p.includes('/node_modules/use-sync-external-store/') ||
                        p.includes('/node_modules/@inertiajs/')
                    ) {
                        return 'vendor-react';
                    }
                },
            },
        },
    },
    server: {
        watch: {
            ignored: ['**/storage/framework/views/**'],
        },
    },
});
