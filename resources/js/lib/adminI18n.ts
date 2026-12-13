export function adminText(locale: string) {
    const isId = locale === 'id';
    return {
        isId,
        consoleTitle: isId ? 'KONSOL PORTOFOLIO' : 'PORTFOLIO CONSOLE',
        publicSite: isId ? 'Lihat Web' : 'Public',
        logoutBtn: isId ? 'Keluar' : 'Exit',
        logoutTitle: isId ? 'Konfirmasi Keluar Sesi' : 'Confirm Sign Out',
        logoutDesc: isId
            ? 'Anda yakin ingin keluar dari Super Admin Console? Sesi aktif saat ini akan diakhiri.'
            : 'Are you sure you want to sign out of the Super Admin Console? Your active session will end.',
        logoutConfirm: isId ? 'Ya, Keluar Sekarang' : 'Yes, Sign Out',
        deleteTitle: isId ? 'Konfirmasi Penghapusan' : 'Confirm Deletion',
        deleteDesc: (name?: string) =>
            isId
                ? `Data ${name ? `"${name}" ` : ''}akan dihapus secara permanen dan cache publik akan langsung diperbarui. Lanjutkan?`
                : `${name ? `"${name}" ` : 'This record '}will be permanently deleted and the public cache will refresh immediately. Continue?`,
        deleteConfirm: isId ? 'Ya, Hapus Permanen' : 'Yes, Delete Permanently',
        dirtyTitle: isId ? 'Perubahan Belum Disimpan' : 'Unsaved Changes',
        dirtyDesc: isId
            ? 'Anda sudah mengetik perubahan pada formulir ini. Jika ditutup sekarang, perubahan akan hilang. Yakin ingin menutup?'
            : 'You have unsaved edits in this form. Closing now will discard your changes. Are you sure you want to close?',
        dirtyConfirm: isId ? 'Buang Perubahan & Tutup' : 'Discard & Close',
        cancel: isId ? 'Batal' : 'Cancel',
        save: isId ? 'Simpan' : 'Save',
        saving: isId ? 'Menyimpan...' : 'Saving...',
        edit: isId ? 'Edit' : 'Edit',
        delete: isId ? 'Hapus' : 'Delete',
        addNew: isId ? 'Tambah Baru' : 'Add New',
        searchPlaceholder: isId ? 'Cari data...' : 'Search records...',
        filterAndSort: isId ? 'Filter & Urutkan' : 'Filter & Sort',
        resetFilters: isId ? 'Reset' : 'Reset',
        noData: isId ? 'Belum ada data yang sesuai filter saat ini.' : 'No records matched the current filters.',
        required: isId ? 'Wajib' : 'Required',
        optional: isId ? 'Opsional' : 'Optional',
        groups: {
            overview: isId ? 'Ringkasan' : 'Overview',
            cms: isId ? 'CMS Portofolio' : 'Portfolio CMS',
            rag: isId ? 'RAG AI & Knowledge Base' : 'RAG AI & Knowledge Base',
            system: isId ? 'Sistem & Keamanan' : 'System & Security',
        },
        nav: {
            dashboard: isId ? 'Dashboard' : 'Dashboard',
            inbox: isId ? 'Pesan Masuk' : 'Contact Inbox',
            logs: isId ? 'Log Audit & Aktivitas' : 'Audit & Activity Logs',
            projects: isId ? 'Proyek & Kategori' : 'Projects & Categories',
            blog: isId ? 'Blog & Artikel' : 'Blog & Articles',
            journey: isId ? 'Karier, Sertif & Skill' : 'Career Journey & Skills',
            resumes: isId ? 'CV / Resume' : 'CV / Resumes',
            content: isId ? 'Sosmed, FAQ & Layanan' : 'Socials, FAQ & Services',
            media: isId ? 'Pustaka Media' : 'Media Library',
            kb: isId ? 'Knowledge Base' : 'Knowledge Base',
            keys: isId ? 'API Key AI' : 'AI API Keys',
            prompts: isId ? 'Prompt Studio' : 'Prompt Studio',
            playground: isId ? 'Chatbot Sandbox' : 'Chatbot Sandbox',
            settings: isId ? 'Pengaturan Sistem' : 'System Settings',
            security: isId ? 'Keamanan & Sesi' : 'Security & Sessions',
        },
    };
}
