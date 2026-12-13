import '../css/app.css';
import React, { type ComponentType, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createInertiaApp } from '@inertiajs/react';
import { resolvePageComponent } from 'laravel-vite-plugin/inertia-helpers';
import { AdminLayout } from './Layouts/AdminLayout';
import { AppErrorBoundary } from './components/AppErrorBoundary';

const appName = import.meta.env.VITE_APP_NAME || 'Anggi Maulana';

type RootContainer = HTMLElement & { __amReactRoot?: Root };

createInertiaApp({
    title: (title) => (title ? `${title}` : `${appName} | Software Engineer`),
    resolve: async (name) => {
        const mod = (await resolvePageComponent(
            `./Pages/${name}.tsx`,
            import.meta.glob('./Pages/**/*.tsx'),
        )) as { default: ComponentType<Record<string, unknown>> & { layout?: (page: ReactNode) => ReactNode } };
        const page = mod.default;
        // Attach Persistent AdminLayout automatically so Admin sidebar stays 100% stationary on route/content refresh!
        if (name.startsWith('Admin/') && !name.startsWith('Admin/Auth/') && !page.layout) {
            page.layout = (content: ReactNode) => <AdminLayout>{content}</AdminLayout>;
        }
        return page;
    },
    setup({ el, App, props }) {
        if (el) {
            const container = el as RootContainer;
            if (!container.__amReactRoot) {
                container.__amReactRoot = createRoot(container);
            }
            container.__amReactRoot.render(
                <AppErrorBoundary>
                    <App {...props} />
                </AppErrorBoundary>,
            );
        }
    },
    progress: {
        color: '#1D4ED8',
        showSpinner: false,
    },
});
