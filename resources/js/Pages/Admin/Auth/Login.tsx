import React from 'react';
import { Head, useForm } from '@inertiajs/react';
import { KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { BrutalCard } from '@/components/BrutalUi';

export default function AdminLogin({ loginAction }: { loginAction: string }) {
    const { data, setData, post, processing, errors } = useForm({
        email: '',
        password: '',
        remember: false,
    });

    return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-canvas text-ink">
            <Head title="Access Verification" />
            <BrutalCard className="w-full max-w-md overflow-hidden">
                <div className="px-6 py-5 bg-brand-blue text-white border-b-2 border-border-hard flex items-center gap-3">
                    <div className="p-2 bg-white text-brand-blue border-2 border-slate-950">
                        <Lock className="w-5 h-5" />
                    </div>
                    <div>
                        <h1 className="font-display font-bold text-xl leading-none">Console Access</h1>
                        <p className="font-mono text-[11px] text-blue-100 mt-1">
                            Authorized Administrator Sign-In
                        </p>
                    </div>
                </div>

                <form
                    method="post"
                    action={loginAction}
                    onSubmit={(e) => {
                        e.preventDefault();
                        post(loginAction);
                    }}
                    className="p-6 space-y-4"
                >
                    <div>
                        <label htmlFor="email" className="block font-mono text-xs font-bold uppercase mb-1.5">Email Address</label>
                        <input
                            id="email"
                            name="email"
                            type="email"
                            autoComplete="username"
                            required
                            autoFocus
                            value={data.email}
                            onChange={(e) => setData('email', e.target.value)}
                            className="brutal-input"
                            placeholder="admin@domain.com"
                        />
                        {errors.email && <p className="text-xs font-bold text-red-600 mt-1">{errors.email}</p>}
                    </div>

                    <div>
                        <label htmlFor="password" className="block font-mono text-xs font-bold uppercase mb-1.5">Password</label>
                        <input
                            id="password"
                            name="password"
                            type="password"
                            autoComplete="current-password"
                            required
                            value={data.password}
                            onChange={(e) => setData('password', e.target.value)}
                            className="brutal-input"
                            placeholder="Enter your password"
                        />
                        {errors.password && <p className="text-xs font-bold text-red-600 mt-1">{errors.password}</p>}
                    </div>

                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                        <input
                            type="checkbox"
                            checked={data.remember}
                            onChange={(e) => setData('remember', e.target.checked)}
                            className="w-4 h-4 accent-brand-blue"
                        />
                        <span>Keep authenticated session active</span>
                    </label>

                    <button
                        type="submit"
                        disabled={processing}
                        className="brutal-btn w-full bg-brand-blue hover:bg-brand-blue-dark text-white py-3 text-sm"
                    >
                        <KeyRound className="w-4 h-4" />
                        <span>{processing ? 'Verifying...' : 'Sign In Securely'}</span>
                    </button>

                    <p className="text-[11px] font-mono text-ink-muted flex items-center gap-1.5 pt-2 border-t border-border-hard/30">
                        <ShieldCheck className="w-3.5 h-3.5 text-brand-blue shrink-0" />
                        <span>All authentication attempts are recorded to admin audit logs.</span>
                    </p>
                </form>
            </BrutalCard>
        </div>
    );
}

