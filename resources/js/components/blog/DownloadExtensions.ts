import { Node, mergeAttributes } from '@tiptap/core';
import LinkExt from '@tiptap/extension-link';
import { isSafeDownloadUrlAttr } from '@/lib/seo';

export interface DownloadCardAttrs {
    url: string;
    title: string;
    filename: string;
    size: string;
    ext: string;
    desc: string;
}

export const DownloadCard = Node.create({
    name: 'downloadCard',
    group: 'block',
    atom: true,
    draggable: true,
    selectable: true,

    addAttributes() {
        return {
            url: { default: '' },
            title: { default: 'Unduh Lampiran' },
            filename: { default: 'lampiran.pdf' },
            size: { default: '' },
            ext: { default: 'FILE' },
            desc: { default: '' },
        };
    },

    parseHTML() {
        return [
            {
                tag: 'div[data-download="card"]',
                getAttrs: (el) => {
                    if (typeof el === 'string') return false;
                    return {
                        url: el.getAttribute('data-download-url') || '',
                        title: el.getAttribute('data-download-title') || 'Unduh Lampiran',
                        filename: el.getAttribute('data-download-filename') || '',
                        size: el.getAttribute('data-download-size') || '',
                        ext: el.getAttribute('data-download-ext') || 'FILE',
                        desc: el.getAttribute('data-download-desc') || '',
                    };
                },
            },
        ];
    },

    renderHTML({ HTMLAttributes }) {
        const url = isSafeDownloadUrlAttr(String(HTMLAttributes.url || '')) ? String(HTMLAttributes.url) : '#';
        const title = String(HTMLAttributes.title || 'Unduh Lampiran');
        const filename = String(HTMLAttributes.filename || '');
        const size = String(HTMLAttributes.size || '');
        const ext = String(HTMLAttributes.ext || 'FILE').toUpperCase();
        const desc = String(HTMLAttributes.desc || '');
        const metaParts = [desc, filename, size].filter(Boolean).join(' · ');

        return [
            'div',
            mergeAttributes({
                class: 'dgb-download-card',
                'data-download': 'card',
                'data-download-url': url,
                'data-download-title': title,
                'data-download-filename': filename,
                'data-download-size': size,
                'data-download-ext': ext,
                'data-download-desc': desc,
            }),
            ['div', { class: 'dgb-download-card__badge', 'data-download-ext': ext }, ext],
            [
                'div',
                { class: 'dgb-download-card__body' },
                ['div', { class: 'dgb-download-card__title' }, title],
                ['div', { class: 'dgb-download-card__meta' }, metaParts || filename || ext],
            ],
            [
                'a',
                {
                    class: 'dgb-download-card__btn',
                    href: url,
                    download: filename || '',
                    target: '_blank',
                    rel: 'noopener noreferrer',
                },
                'Unduh',
            ],
        ];
    },
});

export const DownloadableLink = LinkExt.extend({
    addAttributes() {
        return {
            ...this.parent?.(),
            download: {
                default: null,
                parseHTML: (el) => el.getAttribute('download'),
                renderHTML: (attrs) => (attrs.download !== null && attrs.download !== undefined ? { download: attrs.download } : {}),
            },
            dataDownload: {
                default: null,
                parseHTML: (el) => el.getAttribute('data-download'),
                renderHTML: (attrs) => (attrs.dataDownload ? { 'data-download': attrs.dataDownload } : {}),
            },
            dataDownloadStyle: {
                default: null,
                parseHTML: (el) => el.getAttribute('data-download-style'),
                renderHTML: (attrs) => (attrs.dataDownloadStyle ? { 'data-download-style': attrs.dataDownloadStyle } : {}),
            },
        };
    },
});
