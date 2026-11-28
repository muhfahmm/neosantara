/**
 * Helper terpusat untuk memuat URL bendera negara.
 * Mengutamakan aset lokal internal offline (/images/flags/{iso}.png)
 * dengan fallback otomatis ke FlagCDN online jika sewaktu-waktu file lokal belum tersedia.
 */

export function getCountryFlagUrl(iso: string | null | undefined): string {
    const cleanIso = (iso || 'un').toLowerCase().trim();
    if (!cleanIso || cleanIso === 'unknown') {
        return '/images/flags/un.png';
    }
    return `/images/flags/${cleanIso}.png`;
}

export function handleFlagImgError(event: React.SyntheticEvent<HTMLImageElement, Event>, fallbackIso: string = 'un') {
    const target = event.currentTarget;
    const currentSrc = target.src || '';

    // Jika gagal memuat aset lokal, coba fallback ke online FlagCDN
    if (currentSrc.includes('/images/flags/')) {
        const parts = currentSrc.split('/images/flags/');
        const iso = parts[1]?.replace(/\.png.*$/, '') || fallbackIso;
        target.src = `/images/flags/.png`;
        return;
    }

    // Jika online juga gagal, fallback ke bendera PBB lokal
    if (!currentSrc.includes('un.png')) {
        target.src = '/images/flags/un.png';
    }
}
