'use client';

import SharedModalCloseButton from '@/app/page/root_modals_design_menu/ModalCloseButton';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import { Inbox, X, Trash2, Clock, CheckCircle2, AlertTriangle, ShieldAlert, ChevronRight, User } from 'lucide-react';
import NotebookModalWrapper from '@/app/page/navigasi_menu/2_navigasi_bawah/NotebookModalWrapper';
import RootInfoModalHeader from '@/app/page/root_modals_design_menu/RootInfoModalHeader';
import { useViewportMode } from '@/app/hooks/useViewportMode';
import { getIsoForCountryName } from '@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/pbbCountryIso';
import { COUNTRIES_DATA } from '@/app/page/map_system/map-data';

function resolveNotificationForeignCountryIso(notif: any): string | null {
  if (!notif) return null;

  // 1. Cek langsung properti entitas negara asing / rekanan bilateral
  const directCandidates = [
    notif.partnerCountry,
    notif.partnerName,
    notif.partner,
    notif.mitra,
    notif.attackerCountry,
    notif.alliedCountry,
    notif.proposerCountry,
    notif.targetCountry,
    notif.countryName,
    notif.testerCountry,
    notif.senderParams?.partner,
    notif.senderParams?.attacker,
    notif.senderParams?.target,
    notif.senderParams?.proposer,
    notif.titleParams?.partner,
    notif.titleParams?.attacker,
    notif.titleParams?.target,
    notif.titleParams?.proposer,
  ];

  for (const candidate of directCandidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      const clean = candidate.trim();
      const lower = clean.toLowerCase();
      if (!['mitra', 'target', 'pemerintah', 'un', 'pbb'].includes(lower)) {
        const iso = getIsoForCountryName(clean);
        if (iso && iso !== 'un') return iso;
      }
    }
  }

  // 2. Jika pengirim (sender) atau judul mengandung nama negara (cth: "Delegasi Ekonomi Pakistan")
  const textToScan = `${notif.sender || ''} ${notif.title || ''}`;
  if (textToScan && Array.isArray(COUNTRIES_DATA)) {
    const cleanScan = textToScan.toLowerCase();
    for (const c of COUNTRIES_DATA) {
      const cName = c.country?.trim();
      if (cName && cName.length >= 4) {
        const lowerName = cName.toLowerCase();
        // Cek kecocokan kata utuh atau substring jelas
        if (cleanScan.includes(lowerName)) {
          const iso = getIsoForCountryName(cName);
          if (iso && iso !== 'un') return iso;
        }
      }
    }
  }

  return null;
}
import { NotificationMessage } from './logic/1_notifikasi_kepuasan_dan_peringkat/1_kepuasan/kepuasanLogic';
import KepuasanNotification from './logic/1_notifikasi_kepuasan_dan_peringkat/1_kepuasan/kepuasanNotification';
import PeringkatNotification from './logic/1_notifikasi_kepuasan_dan_peringkat/2_peringkat/peringkatNotification';
import KesejahteraanNotification from './logic/1_notifikasi_kepuasan_dan_peringkat/3_kesejahteraan/kesejahteraanNotification';
import TradeBeliNotification from './logic/3_notifikasi_perdagangan/2_beli/tradeBeliNotification';
import TradeJualNotification from './logic/3_notifikasi_perdagangan/1_jual/tradeJualNotification';
import EmbassyNotification from './logic/4_notifikasi_kedubes/embassyNotification';
import BencanaNotification from './logic/6_notifikasi_bencana/1_bencana_alam/bencanaNotification';
import WabahNotification from './logic/6_notifikasi_bencana/2_wabah_penyakit/wabahNotification';
import KeamananNotificationCard from './logic/14_notifikasi_keamanan/keamananNotification';
import BantuanSekutuNotificationCard from './logic/17_notifikasi_ai_meminta_bantuan_pertahanan_ke_user/bantuanPertahananNotification';
import OrganizationMembershipNotificationCard from './logic/16_notifikasi_organisasi_internasional/OrganizationMembershipNotificationCard';
import type { OrganizationMembershipNotification } from './logic/16_notifikasi_organisasi_internasional/organizationMembershipNotificationLogic';
import TradeRelationNotification from './logic/3_notifikasi_perdagangan/3_hubungan_dagang/tradeRelationNotification';
import SpionaseNotificationCard from './logic/2_notifikasi_pertahanan/1_spionase/spionaseNotification';
import SabotaseNotificationCard from './logic/2_notifikasi_pertahanan/2_sabotase/sabotaseNotification';
import DiserangNotificationCard from './logic/2_notifikasi_pertahanan/3_diserang/diserangNotification';
import { getEligibleDefenseAllies } from './logic/18_notifikasi_serangan_dan_minta_bantuan/allyDefenseRequestLogic';
import PemberontakanNotificationCard from './logic/2_notifikasi_pertahanan/4_pemberontakan/pemberontakanNotification';
import ICBMNotificationCard from './logic/2_notifikasi_pertahanan/5_icbm/icbmNotification';
import PajakChangeNotificationCard from './logic/7_notifikasi_ekonomi/1_perubahan_pajak/pajakChangeNotification';
import HargaChangeNotificationCard from './logic/7_notifikasi_ekonomi/2_harga_barang_pokok/hargaChangeNotification';
import SubsidiChangeNotificationCard from './logic/7_notifikasi_ekonomi/3_kebijakan_subsidi/subsidiChangeNotification';
import DemonstrasiEkonomiNotificationCard from './logic/7_notifikasi_ekonomi/demo_logic/demonstrasiEkonomiNotificationCard';
import ListrikDefisitNotificationCard from './logic/8_kebutuhan_pokok_warga/1_kelistrikan/listrikDefisitNotificationCard';
import HunianDefisitNotificationCard from './logic/8_kebutuhan_pokok_warga/2_hunian/hunianDefisitNotificationCard';
import PanganDefisitNotificationCard from './logic/8_kebutuhan_pokok_warga/3_pangan/panganDefisitNotificationCard';
import TempatUmumDefisitNotificationCard from './logic/8_kebutuhan_pokok_warga/4_tempat_umum/tempatUmumDefisitNotificationCard';
import PopulasiDefisitNotificationCard from './logic/8_kebutuhan_pokok_warga/5_populasi/populasiDefisitNotificationCard';
import IdeologyChangeNotificationCard from './logic/10_sosial_budaya/2_notifikasi_ideologi/ideologyChangeNotification';
import ReligionChangeNotificationCard from './logic/10_sosial_budaya/1_notifikasi_agama/religionChangeNotification';
import DoctrineChangeNotificationCard from './logic/10_sosial_budaya/3_keterbukaan/doctrineChangeNotification';
import ResearchChangeNotificationCard from './logic/11_notifikasi_penelitian/researchChangeNotification';
import SistemEkonomiChangeNotificationCard from './logic/7_notifikasi_ekonomi/4_sistem_ekonomi/sistemEkonomiChangeNotification';
import KabinetChangeNotificationCard from './logic/13_notifikasi_kabinet/kabinetChangeNotification';
import NonAggressionNotificationCard from './logic/5_notifikasi_geopolitik/1_pakta_non_agresi/nonAggressionNotificationCard';
import DefenseAllianceNotificationCard from './logic/5_notifikasi_geopolitik/2_aliansi_pertahanan/defenseAllianceNotificationCard';
import ResearchContractNotificationCard from './logic/5_notifikasi_geopolitik/3_kontrak_penelitian/researchContractNotificationCard';
import HubunganPanasNotificationCard from './logic/5_notifikasi_geopolitik/4_hubungan_panas/hubunganPanasNotificationCard';
import ResolusiPBBNotificationCard from './logic/5_notifikasi_geopolitik/5_pbb/1_resolusi/resolusiPBBNotificationCard';
import KeamananPBBNotificationCard from './logic/5_notifikasi_geopolitik/5_pbb/2_keamanan/keamananPBBNotificationCard';
import { getActiveUserCountryName } from '@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/1_resolusi_PBB/logic/resolusiPBBUILogic';
import { isNonActionableUpdateNotification } from './logic/automaticChangeNotification';
import { getInboxNotificationImage } from './inboxAssetMapping';
import { useLanguage } from '@/app/page/paused_menu/terjemahan_paused_menu/languageLogic';
import { getInboxNotificationEffectText, getInboxNotificationMessage, getInboxNotificationSender, getInboxNotificationTitle } from './logic/notificationMessage';
import { getLocalizedCountryName, isGlobalCountryTarget, localizeCountryNamesInText } from '@/app/logic/countryNameLogic';

function getLocalizedInboxTitle(notif: any, t: (key: any, params?: any) => string): string {
  if (!notif) return '';
  if (notif.titleKey) return getInboxNotificationTitle(notif, t);
  const rawTitle = String(notif.title || '');
  if (
    String(notif.id || '').startsWith('notif-war-no-mandate-') ||
    String(notif.id || '').startsWith('notif-npc-war-no-mandate-') ||
    String(notif.id || '').startsWith('notif-war-ban-ai-block-')
  ) {
    return getInboxNotificationTitle(notif, t);
  }
  const fallbacks = {
    partner: t('side_inbox.fallbacks.partner'),
    target: t('side_inbox.fallbacks.target'),
    region: t('side_inbox.fallbacks.region'),
    disaster: t('side_inbox.fallbacks.disaster'),
    epidemic: t('side_inbox.fallbacks.epidemic'),
  };
  const tradeType = notif.tradeType || notif.type;

  // 1. Trade Jual
  if (tradeType === 'jual' || rawTitle.toLowerCase().includes('ingin membeli')) {
    const rawKey = notif.productKey || '';
    const localizedProduct = t(`side_inbox.items.${rawKey}`) || rawKey.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
    const partner = getLocalizedCountryName(notif.partnerName || notif.partnerCountry || fallbacks.partner);
    const res = t('side_inbox.listTitles.tradeJual', { partner, product: localizedProduct });
    if (res && res !== 'side_inbox.listTitles.tradeJual') return res;
  }

  // 2. Trade Beli
  if (tradeType === 'beli' || rawTitle.toLowerCase().includes('penawaran dagang: beli')) {
    const rawKey = notif.productKey || '';
    const localizedProduct = t(`side_inbox.items.${rawKey}`) || rawKey.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
    const partner = getLocalizedCountryName(notif.partnerName || notif.partnerCountry || fallbacks.partner);
    const res = t('side_inbox.listTitles.tradeBeli', { partner, product: localizedProduct });
    if (res && res !== 'side_inbox.listTitles.tradeBeli') return res;
  }

  // 3. Trade Relation
  if (tradeType === 'hubungan_dagang' || rawTitle.toLowerCase().includes('hubungan dagang bilateral')) {
    const partner = getLocalizedCountryName(notif.partnerCountry || fallbacks.partner);
    const res = t('side_inbox.listTitles.tradeRelation', { partner });
    if (res && res !== 'side_inbox.listTitles.tradeRelation') return res;
  }

  // 4. Non-Agresi
  if (tradeType === 'pakta_non_agresi' || rawTitle.toLowerCase().includes('pakta non-agresi')) {
    const partner = getLocalizedCountryName(notif.partnerCountry || fallbacks.partner);
    const res = t('side_inbox.nonAggressionOfferTitle', { partner });
    if (res && res !== 'side_inbox.nonAggressionOfferTitle') return res;
  }

  // 5. Aliansi Pertahanan
  if (tradeType === 'aliansi_pertahanan' || rawTitle.toLowerCase().includes('aliansi pertahanan')) {
    const partner = getLocalizedCountryName(notif.partnerCountry || fallbacks.partner);
    const res = t('side_inbox.listTitles.defenseAlliance', { partner });
    if (res && res !== 'side_inbox.listTitles.defenseAlliance') return res;
  }

  // 6. Kontrak Penelitian
  if (tradeType === 'kontrak_penelitian' || rawTitle.toLowerCase().includes('kontrak penelitian')) {
    const partner = getLocalizedCountryName(notif.partnerCountry || fallbacks.partner);
    const res = t('side_inbox.listTitles.researchContract', { partner });
    if (res && res !== 'side_inbox.listTitles.researchContract') return res;
  }

  // 7. Hubungan Panas
  if (tradeType === 'hubungan_panas' || rawTitle.toLowerCase().includes('ketegangan diplomatik')) {
    const partner = getLocalizedCountryName(notif.partnerCountry || fallbacks.partner);
    const res = t('side_inbox.listTitles.hubunganPanas', { partner });
    if (res && res !== 'side_inbox.listTitles.hubunganPanas') return res;
  }

  // 8. Resolusi PBB
  if (tradeType === 'usulan_resolusi_pbb' || rawTitle.toLowerCase().includes('resolusi pbb') || rawTitle.toLowerCase().includes('serangan tanpa')) {
    const res = t('side_inbox.listTitles.resolusiPBB', { title: localizeCountryNamesInText(rawTitle) });
    if (res && res !== 'side_inbox.listTitles.resolusiPBB') return res;
  }

  // 9. Keamanan PBB
  if (tradeType === 'usulan_keamanan_pbb' || rawTitle.toLowerCase().includes('dewan keamanan pbb')) {
    const proposer = getLocalizedCountryName(notif.proposerCountry || 'PBB');
    const rawTarget = notif.targetCountry || fallbacks.target;
    const target = isGlobalCountryTarget(rawTarget)
      ? t('side_inbox.geopolitics.globalTarget')
      : getLocalizedCountryName(rawTarget);
    const res = t('side_inbox.listTitles.keamananPBB', { proposer, target });
    if (res && res !== 'side_inbox.listTitles.keamananPBB') return res;
  }

  // 10. Sabotase
  if (tradeType === 'sabotase' || rawTitle.toLowerCase().includes('sabotase')) {
    const partner = getLocalizedCountryName(notif.partnerCountry || fallbacks.target);
    const res = t('side_inbox.listTitles.sabotase', { partner });
    if (res && res !== 'side_inbox.listTitles.sabotase') return res;
  }

  // 11. Spionase
  if (tradeType === 'spionase' || rawTitle.toLowerCase().includes('spionase')) {
    const partner = getLocalizedCountryName(notif.partnerCountry || fallbacks.target);
    const res = t('side_inbox.listTitles.spionase', { partner });
    if (res && res !== 'side_inbox.listTitles.spionase') return res;
  }

  // 12. Pemberontakan
  if (tradeType === 'pemberontakan' || rawTitle.toLowerCase().includes('pemberontakan')) {
    const country = getLocalizedCountryName(notif.provinceName || fallbacks.region);
    const res = t('side_inbox.listTitles.pemberontakan', { country });
    if (res && res !== 'side_inbox.listTitles.pemberontakan') return res;
  }

  // 13. Diserang
  if (tradeType === 'diserang' || rawTitle.toLowerCase().includes('diserang') || rawTitle.toLowerCase().includes('serangan militer')) {
    const res = t('side_inbox.listTitles.diserang');
    if (res && res !== 'side_inbox.listTitles.diserang') return res;
  }

  // 14. ICBM
  if (tradeType === 'icbm' || rawTitle.toLowerCase().includes('icbm') || rawTitle.toLowerCase().includes('rudal balistik')) {
    const res = t('side_inbox.listTitles.icbm');
    if (res && res !== 'side_inbox.listTitles.icbm') return res;
  }

  // 15. Bencana Alam
  if (tradeType === 'bencana' || rawTitle.toLowerCase().includes('bencana alam')) {
    const name = notif.bencanaType || fallbacks.disaster;
    const province = notif.provinceName || fallbacks.region;
    const res = t('side_inbox.listTitles.bencana', { name, province });
    if (res && res !== 'side_inbox.listTitles.bencana') return res;
  }

  // 16. Wabah Penyakit
  if (tradeType === 'wabah' || rawTitle.toLowerCase().includes('wabah')) {
    const name = notif.wabahName || fallbacks.epidemic;
    const province = notif.provinceName || fallbacks.region;
    const res = t('side_inbox.listTitles.wabah', { name, province });
    if (res && res !== 'side_inbox.listTitles.wabah') return res;
  }

  // 17. Basic needs
  if (tradeType === 'kelistrikan' || rawTitle.toLowerCase().includes('listrik')) {
    const res = t('side_inbox.listTitles.listrik');
    if (res && res !== 'side_inbox.listTitles.listrik') return res;
  }
  if (tradeType === 'hunian' || rawTitle.toLowerCase().includes('hunian')) {
    const res = t('side_inbox.listTitles.hunian');
    if (res && res !== 'side_inbox.listTitles.hunian') return res;
  }
  if (tradeType === 'pangan' || rawTitle.toLowerCase().includes('pangan')) {
    const res = t('side_inbox.listTitles.pangan');
    if (res && res !== 'side_inbox.listTitles.pangan') return res;
  }
  if (tradeType === 'tempat_umum' || rawTitle.toLowerCase().includes('tempat umum')) {
    const res = t('side_inbox.listTitles.tempatUmum');
    if (res && res !== 'side_inbox.listTitles.tempatUmum') return res;
  }
  if (tradeType === 'populasi' || rawTitle.toLowerCase().includes('populasi')) {
    const res = t('side_inbox.listTitles.populasi');
    if (res && res !== 'side_inbox.listTitles.populasi') return res;
  }

  return getInboxNotificationTitle(notif, t) || localizeCountryNamesInText(rawTitle);
}

interface TopLeftIconProps {
  onClick?: () => void;
  isOpen?: boolean;
  onClose?: () => void;
  notifications?: NotificationMessage[];
  onClearAll?: () => void;
  onActionClick?: (notification: NotificationMessage, actionType?: string) => void;
  onCrackdownClick?: (notification: NotificationMessage) => void;
  onRedirectClick?: (notification: NotificationMessage) => void;
  onRequestAllyHelpClick?: (notification: NotificationMessage) => void;
  userCountryName?: string;
  defenseAlliances?: string[];
  isWarAnalysisActive?: boolean;
  isMenuButtonHidden?: boolean;
}

export default function TopLeftIcon({
  onClick,
  isOpen,
  onClose,
  notifications = [],
  onClearAll,
  onActionClick,
  onCrackdownClick,
  onRedirectClick,
  onRequestAllyHelpClick,
  userCountryName,
  defenseAlliances = [],
  isWarAnalysisActive = false,
  isMenuButtonHidden = false,
}: TopLeftIconProps) {
  const { t } = useLanguage();
  const [mounted, setMounted] = useState(false);
  const [toastNotification, setToastNotification] = useState<NotificationMessage | null>(null);
  const [showToast, setShowToast] = useState(false);
  const [selectedNotificationId, setSelectedNotificationId] = useState<string | null>(null);
  const dismissedToastIdRef = useRef<string | null>(null);
  const visibleNotifications = useMemo(() => {
    const seen = new Set<string>();
    return notifications.filter(notification => {
      if (!notification || isNonActionableUpdateNotification(notification)) return false;
      if (seen.has(notification.id)) return false;
      seen.add(notification.id);
      return true;
    });
  }, [notifications]);
  const unreadCount = visibleNotifications.filter(n => !n.isRead).length;
  const viewportMode = useViewportMode();
  const isLandscapePhone = viewportMode === 'landscapePhone';
  const isPortraitPhone = viewportMode === 'portraitPhone';
  const isMobile = isLandscapePhone || isPortraitPhone;
  const isToastBlocked = isWarAnalysisActive;
  const orderedNotifications = useMemo(() => {
    return [...visibleNotifications].sort((first, second) => {
      const firstArrivalDate = first.diplomacyArrivalDate;
      const secondArrivalDate = second.diplomacyArrivalDate;
      if (firstArrivalDate && secondArrivalDate) {
        const arrivalDateOrder = firstArrivalDate.localeCompare(secondArrivalDate);
        if (arrivalDateOrder !== 0) return arrivalDateOrder;
        return (first.diplomacyArrivalDays ?? 0) - (second.diplomacyArrivalDays ?? 0);
      }
      if (firstArrivalDate) return -1;
      if (secondArrivalDate) return 1;
      return 0;
    });
  }, [visibleNotifications]);

  useEffect(() => {
    if (orderedNotifications.length > 0) {
      if (!selectedNotificationId || !orderedNotifications.some(n => n.id === selectedNotificationId)) {
        setSelectedNotificationId(orderedNotifications[0].id);
      }
    } else {
      setSelectedNotificationId(null);
    }
  }, [orderedNotifications, selectedNotificationId]);

  const selectedNotification = useMemo(() => {
    if (!selectedNotificationId) return orderedNotifications[0] || null;
    return orderedNotifications.find(n => n.id === selectedNotificationId) || orderedNotifications[0] || null;
  }, [orderedNotifications, selectedNotificationId]);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Popup Toast Otomatis Muncul & Sinkron secara Realtime Saat Ada Notifikasi Belum Dibaca
  useEffect(() => {
    const latestUnread = visibleNotifications.find(n => !n.isRead);

    if (latestUnread) {
      setToastNotification(latestUnread);
      if (dismissedToastIdRef.current !== latestUnread.id) {
        setShowToast(true);
      }
    } else {
      setToastNotification(null);
      setShowToast(false);
    }
  }, [visibleNotifications]);

  useEffect(() => {
    if (!showToast || !toastNotification || isToastBlocked) return;

    const timer = window.setTimeout(() => {
      dismissedToastIdRef.current = toastNotification.id;
      setShowToast(false);
    }, 3000);

    return () => window.clearTimeout(timer);
  }, [showToast, toastNotification?.id, isToastBlocked]);



  const renderActiveNotificationDetail = (notification: NotificationMessage) => {
    const handleAction = onActionClick ? () => onActionClick(notification) : undefined;
    const handleCrackdown = onCrackdownClick ? () => onCrackdownClick(notification) : undefined;
    const handleRedirect = onRedirectClick ? () => onRedirectClick(notification) : undefined;
    const handleRequestAllyHelp = onRequestAllyHelpClick
      ? () => onRequestAllyHelpClick(notification)
      : undefined;
    const notif = {
      ...notification,
      title: getInboxNotificationTitle(notification, t),
      sender: getInboxNotificationSender(notification, t),
      message: getInboxNotificationMessage(notification, t),
      effectText: getInboxNotificationEffectText(notification, t),
    };

    const tradeType = (notif as any).tradeType;
    if (tradeType === 'keanggotaan_organisasi_pbb' || tradeType === 'keanggotaan_organisasi_regional') {
      return (
        <OrganizationMembershipNotificationCard
          key={notif.id}
          notification={notif as OrganizationMembershipNotification}
        />
      );
    }
    if (tradeType === 'jual') {
      return (
        <TradeJualNotification
          key={notif.id}
          notification={notif}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'beli') {
      return (
        <TradeBeliNotification
          key={notif.id}
          notification={notif}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'penawaran_kedutaan_besar') {
      return (
        <EmbassyNotification
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'penawaran_hubungan_dagang') {
      return (
        <TradeRelationNotification
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'bencana_alam' && (notif as any).eventType !== 'police') {
      return (
        <BencanaNotification
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'keamanan' || (tradeType === 'bencana_alam' && (notif as any).eventType === 'police')) {
      return (
        <KeamananNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'bantuan_sekutu') {
      return (
        <BantuanSekutuNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'wabah_penyakit') {
      return (
        <WabahNotification
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'spionase') {
      return (
        <SpionaseNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'sabotase') {
      return (
        <SabotaseNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'diserang') {
      return (
        <DiserangNotificationCard
          key={notif.id}
          notification={notif as any}
          availableAllyCount={getEligibleDefenseAllies(
            defenseAlliances,
            userCountryName || '',
            String((notif as any).enemyCountry || ''),
          ).length}
          onRequestAllyHelp={handleRequestAllyHelp}
        />
      );
    }
    if (tradeType === 'pemberontakan') {
      return (
        <PemberontakanNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'icbm' || tradeType === 'program_nuklir_dimulai' || tradeType === 'program_nuklir_selesai' || tradeType === 'ujicoba_nuklir') {
      return (
        <ICBMNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'perubahan_pajak') {
      return (
        <PajakChangeNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'harga_barang_pokok') {
      return (
        <HargaChangeNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'kebijakan_subsidi') {
      return (
        <SubsidiChangeNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'demonstrasi_rakyat') {
      return (
        <DemonstrasiEkonomiNotificationCard
          key={notif.id}
          notification={notif as any}
          onAction={(actionType) => {
            if (onActionClick) onActionClick(notif, actionType);
          }}
        />
      );
    }
    if (tradeType === 'defisit_listrik') {
      return (
        <ListrikDefisitNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'defisit_hunian') {
      return (
        <HunianDefisitNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'defisit_pangan') {
      return (
        <PanganDefisitNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'defisit_populasi') {
      return (
        <PopulasiDefisitNotificationCard
          key={notif.id}
          notification={notif as any}
        />
      );
    }
    if (tradeType === 'defisit_tempat_umum') {
      return (
        <TempatUmumDefisitNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'perubahan_ideologi') {
      return (
        <IdeologyChangeNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'perubahan_agama') {
      return (
        <ReligionChangeNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'perubahan_doktrin') {
      return (
        <DoctrineChangeNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'perubahan_fokus_riset') {
      return (
        <ResearchChangeNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'perubahan_sistem_ekonomi') {
      return (
        <SistemEkonomiChangeNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'perubahan_kabinet') {
      return (
        <KabinetChangeNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'penawaran_pakta_non_agresi') {
      return (
        <NonAggressionNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'penawaran_aliansi_pertahanan') {
      return (
        <DefenseAllianceNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'penawaran_kontrak_penelitian') {
      return (
        <ResearchContractNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onReject={handleRedirect}
        />
      );
    }
    if (tradeType === 'hubungan_panas') {
      return (
        <HubunganPanasNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onRedirect={handleRedirect}
        />
      );
    }
    if (tradeType === 'usulan_resolusi_pbb') {
      const activeUser = getActiveUserCountryName();
      const proposer = (notif as any).proposerCountry;
      const isUserCreated = (notif as any).id?.includes('user');
      if (proposer && proposer.toLowerCase() === activeUser.toLowerCase() && !isUserCreated) {
        return null;
      }
      return (
        <ResolusiPBBNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onRedirect={handleRedirect}
        />
      );
    }
    if (tradeType === 'usulan_keamanan_pbb') {
      const activeUser = getActiveUserCountryName();
      const proposer = (notif as any).proposerCountry;
      const isUserCreated = (notif as any).id?.includes('user');
      if (proposer && proposer.toLowerCase() === activeUser.toLowerCase() && !isUserCreated) {
        return null;
      }
      return (
        <KeamananPBBNotificationCard
          key={notif.id}
          notification={notif as any}
          onAccept={handleAction}
          onRedirect={handleRedirect}
        />
      );
    }

    switch (notif.type) {
      case 'kepuasan':
        return <KepuasanNotification key={notif.id} notification={notif} onActionClick={handleAction} onRedirectClick={handleRedirect} />;
      case 'peringkat':
        return <PeringkatNotification key={notif.id} notification={notif} onCrackdownClick={handleCrackdown} />;
      case 'kesejahteraan':
        return <KesejahteraanNotification key={notif.id} notification={notif} />;
      default:
        return (
          <div key={notif.id} className="bg-root-surface border border-root-accent/30 p-5 rounded-xl shadow-sm">
            <h4 className="font-bold text-root-accent text-sm uppercase">{getLocalizedInboxTitle(notif, t) || notif.title}</h4>
            <div className="text-xs text-root-subtle mt-1">
              {t('side_inbox.senderPrefix', {
                sender: getInboxNotificationSender(notif, t) || notif.sender || t('side_inbox.defaultSender'),
                date: notif.timestamp,
              })}
            </div>
            <div className="text-xs text-root-text mt-3 leading-relaxed">{getInboxNotificationMessage(notif, t)}</div>
          </div>
        );
    }
  };

  return (
    <>
      {mounted && !isWarAnalysisActive && createPortal(
        <div className="side-btn-inbox fixed z-[10000000002] flex flex-col items-start gap-2 pointer-events-none">
          {!isMenuButtonHidden && (
            <button
              onClick={() => {
                if (toastNotification) {
                  dismissedToastIdRef.current = toastNotification.id;
                }
                setShowToast(false);
                if (onClick) onClick();
              }}
              aria-label={t('side_inbox.menuButtonLabel')}
              className="side-floating-btn pointer-events-auto !static"
            >
              <div className="relative flex h-full w-full items-center justify-center">
                <Image loading="eager" decoding="sync" unoptimized
                  src="/images/game/interface/menu/inbox.svg"
                  alt=""
                  width={72}
                  height={72}
                  priority
                  onError={(event) => { event.currentTarget.style.display = 'none'; }}
                />
                {unreadCount > 0 && (
                  <div className="side-floating-badge animate-pulse">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </div>
                )}
              </div>
            </button>
          )}

          {/* Toast Notification Box */}
          <div
            className={`transition-[opacity,transform] duration-300 ease-out origin-top-left will-change-[opacity,transform] ${showToast && toastNotification && !isToastBlocked
                ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
                : 'opacity-0 scale-95 -translate-y-2 pointer-events-none'
              } flex ${isLandscapePhone ? 'h-24 w-52' : 'h-[116px] w-[260px]'} flex-col rounded-xl border-2 border-root-accent bg-root-surface p-2.5 shadow-lg cursor-pointer group`}
            onClick={() => {
              if (toastNotification) {
                dismissedToastIdRef.current = toastNotification.id;
              }
              setShowToast(false);
              if (onClick) onClick();
            }}
          >
            <div className="flex items-center justify-between border-b border-root-accent/30 pb-1.5">
              <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-root-accent">
                <span className={`h-2 w-2 rounded-full bg-root-accent ${showToast ? 'animate-ping' : ''}`} />
                {t('side_inbox.toastTitle')}
              </span>
              <SharedModalCloseButton
                onClick={(e) => {
                  e.stopPropagation();
                  dismissedToastIdRef.current = toastNotification?.id || null;
                  setShowToast(false);
                }}
                className="rounded p-0.5 text-root-subtle hover:text-root-text"
               appearance="custom">
                <X className="h-3.5 w-3.5 text-root-accent" />
              </SharedModalCloseButton>
            </div>
            <h5 className="mt-1.5 line-clamp-2 whitespace-normal break-words text-[11px] font-bold leading-snug text-root-text group-hover:text-root-accent">
              {getLocalizedInboxTitle(toastNotification, t) || toastNotification?.title}
            </h5>
            <div className="mt-auto flex items-center justify-between border-t border-root-accent/10 pt-1">
              <span className="text-[8px] font-semibold text-root-subtle">{toastNotification?.timestamp}</span>
              <span className="text-[9px] font-black text-root-accent underline transition-transform group-hover:translate-x-1">
                {t('side_inbox.openInbox', { count: unreadCount })} →
              </span>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* 🔥 Inbox Modal Prototype (2 Kolom: Master List di Kiri & Detail Konten di Kanan) */}
      {isOpen && mounted && !isWarAnalysisActive && createPortal(
        <NotebookModalWrapper
          onClose={onClose}
          zIndexClass="z-[200]"
          hideWhenInfoModalOpen={false}
          hideWhenApplicationModalOpen={false}
        >
          <div className="root-modal-util-52b6b298fe inbox-modal-typography font-sans">

            <RootInfoModalHeader
              title={t('side_inbox.title')}
              onClose={onClose}
              icon={<Inbox />}
              size="standard"
              actions={
                <span className="text-[9px] font-bold text-root-subtle uppercase tracking-wider">
                  {t('side_inbox.messageStatus', {
                    total: orderedNotifications.length,
                    unread: unreadCount,
                  })}
                </span>
              }
            />

            {/* 🔥 BODY MODAL: 2-COLUMN SPLIT PROTOTYPE */}
            <div className="flex-1 flex overflow-hidden bg-root-canvas">
              {visibleNotifications.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4 max-w-md mx-auto my-auto p-6">
                  <Inbox className="h-16 w-16 text-root-accent/30" />
                  <h4 className="text-lg font-bold text-root-accent uppercase">
                    {t('side_inbox.empty')}
                  </h4>
                </div>
              ) : (
                <>
                  {/* === KOLOM KIRI: DAFTAR PESAN / MASTER LIST === */}
                  <div className="w-[42%] sm:w-[40%] lg:w-[36%] min-w-[280px] max-w-[340px] flex flex-col border-r border-root-accent/20 bg-root-surface overflow-hidden shrink-0">
                    <div className="flex-1 overflow-y-auto custom-scrollbar p-2 sm:p-2.5 space-y-1.5">
                      {orderedNotifications.map((notif) => {
                        const isSelected = selectedNotification?.id === notif.id;
                        const notifSender = getInboxNotificationSender(notif, t) || notif.sender || t('side_inbox.defaultSender');
                        const countryIso = resolveNotificationForeignCountryIso(notif);
                        const isUrgent = notif.title?.toLowerCase().includes('peringatan') || notif.title?.toLowerCase().includes('krisis') || notif.title?.toLowerCase().includes('diserang');

                        return (
                          <div
                            key={notif.id}
                            onClick={() => {
                              setSelectedNotificationId(notif.id);
                              if (!notif.isRead) {
                                notif.isRead = true;
                              }
                            }}
                            className={`group relative rounded-xl p-2.5 sm:p-3 transition-all cursor-pointer border flex items-center gap-2.5 sm:gap-3 ${isSelected
                                ? 'bg-root-accent/15 border-root-accent shadow-[0_0_12px_rgba(0,255,170,0.2)]'
                                : 'bg-root-surface/60 border-root-accent/15 hover:bg-root-surface hover:border-root-accent/40'
                              }`}
                          >
                            {/* Avatar / Country Flag / Persona */}
                            <div className="relative shrink-0 w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-root-canvas border border-root-accent/30 overflow-hidden flex items-center justify-center shadow">
                              {countryIso && countryIso !== 'un' ? (
                                <img
                                  src={`/images/flags/${countryIso.toLowerCase()}.png`}
                                  alt={notifSender}
                                  className="w-full h-full object-cover"
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).src = '/images/flags/un.png';
                                  }}
                                />
                              ) : (
                                <User className="w-4 h-4 text-root-accent" />
                              )}
                              {!notif.isRead && (
                                <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-rose-500" />
                              )}
                            </div>

                            {/* Info Singkat */}
                            <div className="flex-1 min-w-0">
                              <h4 className={`text-[11px] sm:text-xs font-black leading-tight line-clamp-1 truncate ${isUrgent ? 'text-rose-400' : isSelected ? 'text-root-accent' : 'text-root-text'
                                }`}>
                                {getLocalizedInboxTitle(notif, t) || notif.title}
                              </h4>
                              <div className="flex items-center gap-1.5 mt-1 text-[9px] text-root-subtle font-semibold min-w-0">
                                {countryIso && countryIso !== 'un' && (
                                  <img
                                    src={`/images/flags/${countryIso.toLowerCase()}.png`}
                                    alt=""
                                    className="w-3.5 h-2.5 object-cover rounded-xs shrink-0"
                                  />
                                )}
                                <span className="truncate flex-1">{notifSender}</span>
                                <span className="shrink-0 flex items-center gap-0.5 text-[8.5px] text-root-subtle">
                                  <Clock className="w-2.5 h-2.5" />
                                  {notif.timestamp}
                                </span>
                              </div>
                            </div>

                            <ChevronRight className={`w-3.5 h-3.5 shrink-0 transition-transform ${isSelected ? 'text-root-accent translate-x-0.5' : 'text-root-subtle/50 group-hover:text-root-accent'
                              }`} />
                          </div>
                        );
                      })}
                    </div>

                    {/* Tombol Bersihkan Semua di Footer Kolom Kiri */}
                    {visibleNotifications.length > 0 && onClearAll && (
                      <div className="p-2 sm:p-2.5 border-t border-root-accent/20 bg-root-canvas">
                        <button
                          onClick={onClearAll}
                          className="w-full py-2 px-3 rounded-lg border border-red-500/40 bg-red-950/30 text-red-400 hover:bg-red-900/50 hover:text-red-300 transition-all cursor-pointer font-bold text-[10px] sm:text-xs uppercase flex items-center justify-center gap-1.5 shadow-sm"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{t('side_inbox.clearAll')}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* === KOLOM KANAN: DETAIL KONTEN & AKSI === */}
                  <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-6 bg-root-canvas">
                    {selectedNotification ? (
                      <div className="inbox-notification-detail max-w-2xl mx-auto space-y-4">
                        {renderActiveNotificationDetail(selectedNotification)}

                        {/* 🔥 Ilustrasi Gambar Notifikasi */}
                        {(() => {
                          const imageUrl = getInboxNotificationImage(selectedNotification);
                          if (!imageUrl) return null;
                          return (
                            <div className="mt-4 rounded-2xl border border-root-accent/25 bg-root-surface p-3 shadow-lg flex items-center justify-center overflow-hidden">
                              <img
                                src={imageUrl}
                                alt={selectedNotification.title || 'Ilustrasi Notifikasi'}
                                decoding="async"
                                className="w-full max-h-56 sm:max-h-64 object-contain rounded-xl"
                                onError={(e) => {
                                  // Fallback sembunyikan jika ada error load gambar
                                  (e.target as HTMLElement).style.display = 'none';
                                }}
                              />
                            </div>
                          );
                        })()}
                      </div>
                    ) : (
                      <div className="h-full flex items-center justify-center text-center text-slate-500 text-xs">
                        {t('side_inbox.selectToView')}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </NotebookModalWrapper>,
        document.body
      )}
    </>
  );
}
