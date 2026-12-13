import React from 'react';
import { Head, router, useForm } from '@inertiajs/react';
import { ShieldCheck } from 'lucide-react';
import { BrutalCard } from '@/components/BrutalUi';

export default function TwoFactorChallenge({
    verifyAction,
    logoutAction,
}: {
    verifyAction: string;
    logoutAction: string;
}) {
    const { data, setData, post, processing, errors } = useForm({ code: '' });

    return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-canvas text-ink">
            <Head title="Two-Factor Verification" />
            <BrutalCard className="w-full max-w-md overflow-hidden">
                <div className="px-6 py-4 bg-brand-blue text-white border-b-2 border-border-hard flex items-center gap-3">
                    <ShieldCheck className="w-6 h-6" />
                    <h1 className="font-display font-bold text-lg">Two-Factor Verification</h1>
                </div>
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        post(verifyAction);
                    }}
                    className="p-6 space-y-4"
                >
                    <p className="text-sm text-ink-muted">
                        Enter the 6-digit code from Google Authenticator or one of your saved recovery codes.
                    </p>
                    <div>
                        <input
                            type="text"
                            required
                            autoFocus
                            value={data.code}
                            onChange={(e) => setData('code', e.target.value)}
                            className="brutal-input font-mono text-center text-lg tracking-widest"
                            placeholder="000000"
                        />
                        {errors.code && <p className="text-xs font-bold text-red-600 mt-1">{errors.code}</p>}
                    </div>
                    <button type="submit" disabled={processing} className="brutal-btn w-full bg-brand-blue text-white py-2.5 text-sm">
                        {processing ? 'Verifying...' : 'Verify Code'}
                    </button>
                    <button
                        type="button"
                        onClick={() => router.post(logoutAction)}
                        className="w-full text-xs font-mono font-bold text-red-600 hover:underline cursor-pointer"
                    >
                        Cancel &amp; Logout
                    </button>
                </form>
            </BrutalCard>
        </div>
    );
}
