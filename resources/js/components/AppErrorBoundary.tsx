import React, { type ErrorInfo, type ReactNode } from 'react';

export class AppErrorBoundary extends React.Component<{ children: ReactNode }, { hasError: boolean }> {
    constructor(props: { children: ReactNode }) {
        super(props);
        this.state = { hasError: false };
    }

    static getDerivedStateFromError(): { hasError: boolean } {
        return { hasError: true };
    }

    componentDidCatch(error: Error, info: ErrorInfo): void {
        console.error('UI Render Error:', error, info);
    }

    render() {
        if (this.state.hasError) {
            return (
                <div className="min-h-screen flex items-center justify-center p-6 bg-canvas text-ink">
                    <div className="brutal-card max-w-md w-full p-6 space-y-4">
                        <h1 className="font-display font-bold text-xl">Display Recovery</h1>
                        <p className="text-sm text-ink-muted">
                            A temporary rendering interruption occurred. Please reload or return to the homepage.
                        </p>
                        <div className="flex gap-3">
                            <button
                                type="button"
                                onClick={() => window.location.reload()}
                                className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs"
                            >
                                Reload Page
                            </button>
                            <a href="/" className="brutal-btn bg-surface text-ink px-4 py-2 text-xs">
                                Homepage
                            </a>
                        </div>
                    </div>
                </div>
            );
        }
        return this.props.children;
    }
}
