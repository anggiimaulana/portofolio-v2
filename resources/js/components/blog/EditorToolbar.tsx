import React, { useState } from 'react';
import type { Editor } from '@tiptap/react';
import {
    Bold,
    Code,
    Columns3,
    FileCode2,
    FileDown,
    Heading2,
    Heading3,
    Heading4,
    Image as ImageIcon,
    Italic,
    Link2,
    List,
    ListOrdered,
    Minus,
    Plus,
    Quote,
    Rows3,
    Table as TableIcon,
    Trash2,
    Underline as UnderlineIcon,
} from 'lucide-react';
import { BrutalModal } from '@/components/BrutalUi';

interface EditorToolbarProps {
    editor: Editor | null;
    onOpenImage: () => void;
    onOpenDownload: () => void;
    onConvertMarkdown?: () => void;
}

export function EditorToolbar({ editor, onOpenImage, onOpenDownload, onConvertMarkdown }: EditorToolbarProps) {
    const [linkOpen, setLinkOpen] = useState(false);
    const [linkUrl, setLinkUrl] = useState('');

    if (!editor) return null;

    const btnClass = (active: boolean) =>
        `p-1.5 border border-border-hard transition-colors ${active ? 'bg-brand-blue text-white' : 'bg-surface text-ink hover:bg-brand-tint'}`;

    const applyLink = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = linkUrl.trim();
        if (!trimmed) {
            editor.chain().focus().unsetLink().run();
            setLinkOpen(false);
            return;
        }
        if (trimmed.startsWith('//')) {
            return;
        }
        const isRelative = trimmed.startsWith('/') || trimmed.startsWith('#');
        let isSafeScheme = isRelative;
        if (!isRelative) {
            try {
                const parsed = new URL(trimmed);
                isSafeScheme = ['http:', 'https:', 'mailto:', 'tel:'].includes(parsed.protocol);
            } catch {
                isSafeScheme = false;
            }
        }
        if (!isSafeScheme) {
            return;
        }
        editor.chain().focus().extendMarkRange('link').setLink({ href: trimmed }).run();
        setLinkOpen(false);
    };

    const inTable = editor.isActive('table');

    return (
        <div className="sticky top-0 z-10 border-2 border-border-hard bg-surface-alt">
            <div className="flex flex-wrap items-center gap-1 p-2">
                <button type="button" onClick={() => editor.chain().focus().toggleBold().run()} className={btnClass(editor.isActive('bold'))} title="Bold"><Bold className="w-4 h-4" /></button>
                <button type="button" onClick={() => editor.chain().focus().toggleItalic().run()} className={btnClass(editor.isActive('italic'))} title="Italic"><Italic className="w-4 h-4" /></button>
                <button type="button" onClick={() => editor.chain().focus().toggleUnderline().run()} className={btnClass(editor.isActive('underline'))} title="Underline"><UnderlineIcon className="w-4 h-4" /></button>

                <span className="w-px h-5 bg-border-hard/30 mx-0.5" />

                <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} className={btnClass(editor.isActive('heading', { level: 2 }))} title="Heading 2"><Heading2 className="w-4 h-4" /></button>
                <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} className={btnClass(editor.isActive('heading', { level: 3 }))} title="Heading 3"><Heading3 className="w-4 h-4" /></button>
                <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()} className={btnClass(editor.isActive('heading', { level: 4 }))} title="Heading 4"><Heading4 className="w-4 h-4" /></button>

                <span className="w-px h-5 bg-border-hard/30 mx-0.5" />

                <button type="button" onClick={() => editor.chain().focus().toggleBulletList().run()} className={btnClass(editor.isActive('bulletList'))} title="Bullet List"><List className="w-4 h-4" /></button>
                <button type="button" onClick={() => editor.chain().focus().toggleOrderedList().run()} className={btnClass(editor.isActive('orderedList'))} title="Ordered List"><ListOrdered className="w-4 h-4" /></button>
                <button type="button" onClick={() => editor.chain().focus().toggleCodeBlock().run()} className={btnClass(editor.isActive('codeBlock'))} title="Code Block"><Code className="w-4 h-4" /></button>
                <button type="button" onClick={() => editor.chain().focus().toggleBlockquote().run()} className={btnClass(editor.isActive('blockquote'))} title="Blockquote"><Quote className="w-4 h-4" /></button>

                <span className="w-px h-5 bg-border-hard/30 mx-0.5" />

                <button
                    type="button"
                    onClick={() => {
                        setLinkUrl((editor.getAttributes('link').href as string) || '');
                        setLinkOpen(true);
                    }}
                    className={btnClass(editor.isActive('link'))}
                    title="Insert / Edit Link"
                >
                    <Link2 className="w-4 h-4" />
                </button>
                <button type="button" onClick={onOpenImage} className={btnClass(false)} title="Insert / Upload Image (WebP)">
                    <ImageIcon className="w-4 h-4 text-brand-blue" />
                </button>
                <button type="button" onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} className={btnClass(inTable)} title="Insert 3x3 Resizable Table">
                    <TableIcon className="w-4 h-4" />
                </button>
                <button type="button" onClick={onOpenDownload} className="px-2 py-1 text-[11px] font-mono font-bold border border-border-hard bg-surface hover:bg-brand-tint inline-flex items-center gap-1" title="Insert Download Card / File Link">
                    <FileDown className="w-3.5 h-3.5 text-brand-blue" /> Download Card
                </button>
                <button
                    type="button"
                    onClick={() => editor.chain().focus().insertContent('<blockquote><p><strong>Rumus:</strong> <code>F1 = (2 * Precision * Recall) ÷ (Precision + Recall)</code></p></blockquote>').run()}
                    className="px-2 py-1 text-[11px] font-mono font-bold border border-border-hard bg-brand-tint text-brand-blue"
                >
                    + Formula Card
                </button>
                {onConvertMarkdown && (
                    <button
                        type="button"
                        onClick={onConvertMarkdown}
                        title="Konversi sintaks Markdown mentah (##, **, tabel) di editor menjadi Rich Text"
                        className="px-2 py-1 text-[11px] font-mono font-bold border border-border-hard bg-surface hover:bg-brand-tint text-ink inline-flex items-center gap-1"
                    >
                        <FileCode2 className="w-3.5 h-3.5 text-brand-blue" /> MD → Rich
                    </button>
                )}
            </div>

            {inTable && (
                <div className="flex flex-wrap items-center gap-1.5 px-2 py-1.5 border-t border-border-hard bg-brand-tint/60 text-[11px] font-mono font-bold">
                    <span className="text-brand-blue uppercase mr-1">Tabel:</span>
                    <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()} className="px-2 py-0.5 border border-border-hard bg-surface inline-flex items-center gap-1">
                        <Plus className="w-3 h-3" /><Rows3 className="w-3 h-3" /> +Baris
                    </button>
                    <button type="button" onClick={() => editor.chain().focus().addColumnAfter().run()} className="px-2 py-0.5 border border-border-hard bg-surface inline-flex items-center gap-1">
                        <Plus className="w-3 h-3" /><Columns3 className="w-3 h-3" /> +Kolom
                    </button>
                    <button type="button" onClick={() => editor.chain().focus().deleteRow().run()} className="px-2 py-0.5 border border-border-hard bg-surface inline-flex items-center gap-1">
                        <Minus className="w-3 h-3" /> -Baris
                    </button>
                    <button type="button" onClick={() => editor.chain().focus().deleteColumn().run()} className="px-2 py-0.5 border border-border-hard bg-surface inline-flex items-center gap-1">
                        <Minus className="w-3 h-3" /> -Kolom
                    </button>
                    <button type="button" onClick={() => editor.chain().focus().deleteTable().run()} className="px-2 py-0.5 border border-border-hard bg-red-700 text-white inline-flex items-center gap-1">
                        <Trash2 className="w-3 h-3" /> Hapus Tabel
                    </button>
                </div>
            )}

            <BrutalModal open={linkOpen} onClose={() => setLinkOpen(false)} title="Sisipkan / Edit Tautan">
                <form onSubmit={applyLink} className="space-y-3 text-xs">
                    <input
                        className="brutal-input font-mono text-xs"
                        placeholder="https://... atau /blog/slug-artikel (kosongkan untuk hapus link)"
                        value={linkUrl}
                        onChange={(e) => setLinkUrl(e.target.value)}
                    />
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setLinkOpen(false)} className="brutal-btn bg-surface text-ink px-3 py-1.5 text-xs">Batal</button>
                        <button type="submit" className="brutal-btn bg-brand-blue text-white px-4 py-1.5 text-xs">Terapkan Link</button>
                    </div>
                </form>
            </BrutalModal>
        </div>
    );
}
