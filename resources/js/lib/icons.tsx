import React from 'react';
import {
    siCloudflare,
    siDart,
    siDocker,
    siFigma,
    siFirebase,
    siFlutter,
    siGithub,
    siGmail,
    siGo,
    siGooglegemini,
    siHuggingface,
    siInstagram,
    siJavascript,
    siKaggle,
    siKeras,
    siLaravel,
    siLinux,
    siMariadb,
    siMlflow,
    siMongodb,
    siNextdotjs,
    siNodedotjs,
    siPandas,
    siPhp,
    siPostman,
    siPython,
    siReact,
    siScikitlearn,
    siSqlite,
    siTailwindcss,
    siTensorflow,
    siThreads,
    siTypescript,
    siWhatsapp,
} from 'simple-icons';
import {
    Activity,
    Award,
    Bot,
    BrainCircuit,
    Cloud,
    Code2,
    Cpu,
    Database,
    Globe,
    Layers,
    Mail,
    Shield,
    Smartphone,
    Terminal,
    Workflow,
} from 'lucide-react';

interface SimpleIconData {
    title: string;
    path: string;
    hex: string;
}

const SIMPLE_ICON_MAP: Record<string, SimpleIconData> = {
    github: siGithub,
    instagram: siInstagram,
    whatsapp: siWhatsapp,
    gmail: siGmail,
    email: siGmail,
    huggingface: siHuggingface,
    kaggle: siKaggle,
    threads: siThreads,
    python: siPython,
    dart: siDart,
    php: siPhp,
    typescript: siTypescript,
    javascript: siJavascript,
    go: siGo,
    tensorflow: siTensorflow,
    keras: siKeras,
    scikitlearn: siScikitlearn,
    mlflow: siMlflow,
    pandas: siPandas,
    googlegemini: siGooglegemini,
    flutter: siFlutter,
    laravel: siLaravel,
    react: siReact,
    nextdotjs: siNextdotjs,
    tailwindcss: siTailwindcss,
    nodedotjs: siNodedotjs,
    mariadb: siMariadb,
    firebase: siFirebase,
    sqlite: siSqlite,
    mongodb: siMongodb,
    cloudflare: siCloudflare,
    linux: siLinux,
    docker: siDocker,
    postman: siPostman,
    figma: siFigma,
};

// Official LinkedIn, X, and Telegram SVG paths (stable across simple-icons versions)
const LINKEDIN_PATH =
    'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z';

const X_PATH =
    'M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z';

const TELEGRAM_PATH =
    'M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z';

export function BrandIcon({
    slug,
    className = 'w-4 h-4',
}: {
    slug?: string | null;
    className?: string;
}) {
    const key = (slug || '').toLowerCase().trim();

    if (key === 'linkedin') {
        return (
            <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
                <path d={LINKEDIN_PATH} />
            </svg>
        );
    }

    if (key === 'x' || key === 'twitter') {
        return (
            <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
                <path d={X_PATH} />
            </svg>
        );
    }

    if (key === 'telegram') {
        return (
            <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
                <path d={TELEGRAM_PATH} />
            </svg>
        );
    }

    const icon = SIMPLE_ICON_MAP[key];
    if (icon) {
        return (
            <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
                <path d={icon.path} />
            </svg>
        );
    }

    if (key === 'mail') return <Mail className={className} />;
    return <Terminal className={className} />;
}

export const SERVICE_ICON_OPTIONS: { name: string; label: string }[] = [
    { name: 'BrainCircuit', label: 'AI / ML' },
    { name: 'Bot', label: 'RAG / Agent' },
    { name: 'Smartphone', label: 'Mobile' },
    { name: 'Code2', label: 'Fullstack' },
    { name: 'Layers', label: 'Architecture' },
    { name: 'Database', label: 'Data / DB' },
    { name: 'Cloud', label: 'Cloud / DevOps' },
    { name: 'Workflow', label: 'Automation' },
    { name: 'Cpu', label: 'Systems' },
    { name: 'Shield', label: 'Security' },
    { name: 'Globe', label: 'Web / API' },
    { name: 'Terminal', label: 'CLI / Infra' },
];

export function ServiceIcon({
    name,
    className = 'w-6 h-6',
}: {
    name?: string | null;
    className?: string;
}) {
    switch (name) {
        case 'BrainCircuit':
            return <BrainCircuit className={className} />;
        case 'Bot':
            return <Bot className={className} />;
        case 'Smartphone':
            return <Smartphone className={className} />;
        case 'Layers':
            return <Layers className={className} />;
        case 'Database':
            return <Database className={className} />;
        case 'Cloud':
            return <Cloud className={className} />;
        case 'Workflow':
            return <Workflow className={className} />;
        case 'Cpu':
            return <Cpu className={className} />;
        case 'Shield':
            return <Shield className={className} />;
        case 'Terminal':
            return <Terminal className={className} />;
        case 'Award':
            return <Award className={className} />;
        case 'Activity':
            return <Activity className={className} />;
        case 'Globe':
            return <Globe className={className} />;
        default:
            return <Code2 className={className} />;
    }
}
