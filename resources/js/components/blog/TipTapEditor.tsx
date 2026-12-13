import React, { useEffect, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import ImageExt from '@tiptap/extension-image';
import UnderlineExt from '@tiptap/extension-underline';
import PlaceholderExt from '@tiptap/extension-placeholder';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableCell } from '@tiptap/extension-table-cell';
import type { MediaAsset } from '@/types';
import { extractMarkdownLinesFromParagraphHtml, looksLikeMarkdown, markdownToHtml } from '@/lib/markdown';
import { DownloadCard, DownloadableLink } from './DownloadExtensions';
import { DownloadDialog } from './DownloadDialog';
import { EditorToolbar } from './EditorToolbar';
import { ImageDialog } from './ImageDialog';
import { WordCountBar } from './WordCountBar';

interface TipTapEditorProps {
    content: string;
    placeholder?: string;
    adminPrefix: string;
    mediaImages?: MediaAsset[];
    mediaFiles?: MediaAsset[];
    targetMinWords?: number;
    onChange: (html: string) => void;
    onUploadedImage?: (asset: MediaAsset) => void;
}

export function TipTapEditor({
    content,
    placeholder = 'Write your article...',
    adminPrefix,
    mediaImages = [],
    mediaFiles = [],
    targetMinWords = 350,
    onChange,
    onUploadedImage,
}: TipTapEditorProps) {
    const [imageDialogOpen, setImageDialogOpen] = useState(false);
    const [downloadDialogOpen, setDownloadDialogOpen] = useState(false);
    const [uploadStatus, setUploadStatus] = useState<string | null>(null);

    const uploadBlob = async (file: File): Promise<string | null> => {
        setUploadStatus('Mengunggah gambar...');
        try {
            const fd = new FormData();
            fd.append('file', file);
            fd.append('folder', 'blog');
            fd.append('visibility', 'public');
            const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || '';
            const resp = await fetch(`/${adminPrefix}/media/upload`, {
                method: 'POST',
                headers: { 'X-CSRF-TOKEN': csrf, Accept: 'application/json' },
                body: fd,
            });
            if (!resp.ok) return null;
            const d = await resp.json();
            if (d.asset) {
                onUploadedImage?.(d.asset as MediaAsset);
                return (d.asset as MediaAsset).url;
            }
            return null;
        } finally {
            setUploadStatus(null);
        }
    };

    const editor = useEditor({
        immediatelyRender: false,
        extensions: [
            StarterKit.configure({ heading: { levels: [2, 3, 4] } }),
            UnderlineExt,
            ImageExt,
            DownloadableLink.configure({ openOnClick: false }),
            Table.configure({ resizable: true }),
            TableRow,
            TableHeader,
            TableCell,
            DownloadCard,
            PlaceholderExt.configure({ placeholder }),
        ],
        content,
        editorProps: {
            handlePaste: (view, event) => {
                const files = Array.from(event.clipboardData?.files || []).filter((f) => f.type.startsWith('image/'));
                if (files.length > 0) {
                    event.preventDefault();
                    files.forEach(async (file) => {
                        const url = await uploadBlob(file);
                        if (url && !view.isDestroyed) {
                            const node = view.state.schema.nodes.image?.create({ src: url, alt: file.name || 'Pasted image' });
                            if (node) {
                                view.dispatch(view.state.tr.replaceSelectionWith(node));
                            }
                        }
                    });
                    return true;
                }

                const htmlData = event.clipboardData?.getData('text/html') || '';
                const plainText = event.clipboardData?.getData('text/plain') || '';
                const hasRichSemanticHtml = /<(?:h[1-6]|strong|b|em|i|table|ul|ol|pre|blockquote)\b/i.test(htmlData);
                if (!hasRichSemanticHtml && looksLikeMarkdown(plainText)) {
                    event.preventDefault();
                    const parsedHtml = markdownToHtml(plainText);
                    if (parsedHtml) {
                        editor?.chain().focus().insertContent(parsedHtml).run();
                        return true;
                    }
                }

                return false;
            },
            handleDrop: (view, event, _slice, moved) => {
                if (moved) return false;
                const files = Array.from(event.dataTransfer?.files || []).filter((f) => f.type.startsWith('image/'));
                if (files.length === 0) return false;
                event.preventDefault();
                const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
                files.forEach(async (file) => {
                    const url = await uploadBlob(file);
                    if (url && !view.isDestroyed) {
                        const node = view.state.schema.nodes.image?.create({ src: url, alt: file.name || 'Dropped image' });
                        if (node) {
                            const rawPos = coords?.pos ?? view.state.selection.from;
                            const safePos = Math.max(0, Math.min(rawPos, view.state.doc.content.size));
                            view.dispatch(view.state.tr.insert(safePos, node));
                        }
                    }
                });
                return true;
            },
        },
        onUpdate: ({ editor: ed }) => onChange(ed.getHTML()),
    });

    // External content synchronization (e.g. discard / AI auto-fill) without breaking typing cursor
    useEffect(() => {
        if (!editor) return;
        if (content !== editor.getHTML()) {
            editor.commands.setContent(content || '<p></p>', { emitUpdate: false });
        }
    }, [content, editor]);

    return (
        <div>
            <EditorToolbar
                editor={editor}
                onOpenImage={() => setImageDialogOpen(true)}
                onOpenDownload={() => setDownloadDialogOpen(true)}
                onConvertMarkdown={() => {
                    if (!editor) return;
                    const mdSource = extractMarkdownLinesFromParagraphHtml(editor.getHTML());
                    if (!looksLikeMarkdown(mdSource)) return;
                    const parsedHtml = markdownToHtml(mdSource);
                    if (parsedHtml) {
                        editor.commands.setContent(parsedHtml, { emitUpdate: true });
                    }
                }}
            />

            {uploadStatus && (
                <div className="px-3 py-1.5 border-x-2 border-border-hard bg-brand-tint font-mono text-[11px] font-bold text-brand-blue">
                    {uploadStatus}
                </div>
            )}

            <div className="blog-article-content min-h-[420px] max-h-[68vh] overflow-y-auto overflow-x-auto p-4 border-x-2 border-border-hard bg-surface">
                <EditorContent editor={editor} />
            </div>

            <WordCountBar html={content} targetMinWords={targetMinWords} />

            <ImageDialog
                open={imageDialogOpen}
                onClose={() => setImageDialogOpen(false)}
                adminPrefix={adminPrefix}
                mediaImages={mediaImages}
                onUploadFile={uploadBlob}
                onInsertImage={(src, alt) => editor?.chain().focus().setImage({ src, alt }).run()}
            />

            <DownloadDialog
                open={downloadDialogOpen}
                onClose={() => setDownloadDialogOpen(false)}
                adminPrefix={adminPrefix}
                mediaFiles={mediaFiles}
                onInsertCard={(attrs) => editor?.chain().focus().insertContent({ type: 'downloadCard', attrs }).run()}
                onInsertInline={(url, label, dlName, style) =>
                    editor
                        ?.chain()
                        .focus()
                        .insertContent({
                            type: 'text',
                            text: label,
                            marks: [
                                {
                                    type: 'link',
                                    attrs: {
                                        href: url,
                                        target: '_blank',
                                        rel: 'noopener noreferrer',
                                        download: dlName || '',
                                        dataDownload: 'inline',
                                        dataDownloadStyle: style,
                                    },
                                },
                            ],
                        })
                        .run()
                }
            />
        </div>
    );
}
