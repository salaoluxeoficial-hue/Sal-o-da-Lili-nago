import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Mic,
  MicOff,
  X,
  AlertCircle,
  ChevronDown,
  Users,
  Smile,
  Paperclip,
  MoreVertical,
  Palette,
  Bell,
  Lock,
  History,
  Trash2,
  Settings,
  ArrowUpRight,
  Check,
  CheckCheck,
  FileText,
  Play,
  Square,
} from 'lucide-react';
import {
  Appointment,
  ChatCalendarAttachment,
  ChatContactAttachment,
  ChatLocationAttachment,
  ClientProfile,
  DirectChatMessage,
  DirectChatThread,
  PixSettings,
  ProfessionalProfile,
  WhatsAppSettings,
} from '../../types/salon';
import { AvatarWithFallback } from '../AvatarWithFallback';
import { isSupabaseConfigured } from '../../utils/supabaseClient';
import { buildWhatsAppUrl } from '../../utils/contactLinks';
import { PixBrandIcon, WhatsAppBrandIcon } from '../icons/BrandIcons';
import { PixPaymentCard } from '../payment/PixPaymentCard';
import { EmojiStickerPicker } from './EmojiStickerPicker';
import { ClipAttachmentMenu } from './ClipAttachmentMenu';
import { ActiveShareModalType, ChatShareModals } from './ChatShareModals';
import {
  ActiveChatSettingsModal,
  ChatHistoryEntry,
  ChatPreferencesState,
  ChatSettingsModals,
  DEFAULT_CHAT_PREFERENCES,
} from './ChatSettingsModals';

interface HumanChatPanelProps {
  viewerRole: 'client' | 'professional';
  viewerClient?: ClientProfile;
  viewerProfessional?: ProfessionalProfile;
  clients: ClientProfile[];
  professionals: ProfessionalProfile[];
  threads: DirectChatThread[];
  appointments?: Appointment[];
  pixSettings?: PixSettings;
  whatsappSettings?: WhatsAppSettings;
  onEnsureThread?: (target: {
    clientId: string;
    clientProfileId?: string;
    professionalId: string;
    professionalProfileId?: string;
    subject?: string;
  }) => Promise<string | null>;
  onSendMessage: (
    threadIdOrNew: {
      threadId?: string;
      clientId: string;
      clientProfileId?: string;
      professionalId: string;
      professionalProfileId?: string;
      subject?: string;
    },
    message: DirectChatMessage
  ) => Promise<{ ok: boolean; message?: string }> | { ok: boolean; message?: string } | void;
  onMarkThreadRead?: (
    threadId: string,
    readerRole: 'client' | 'professional'
  ) => Promise<void> | void;
  draftText?: string;
  onDraftChange?: (value: string) => void;
  onClose?: () => void;
}

type HumanChatThemeId = 'classic-gold' | 'champagne-night' | 'velvet-nude';

interface HumanChatThemePreset {
  id: HumanChatThemeId;
  label: string;
  description: string;
  swatch: string;
  shellClass: string;
  headerClass: string;
  streamClass: string;
  ownBubbleClass: string;
  otherBubbleClass: string;
}

const HUMAN_CHAT_THEMES: HumanChatThemePreset[] = [
  {
    id: 'classic-gold',
    label: 'Preto & Ouro',
    description: 'Assinatura clássica do Salão da Lili',
    swatch: 'from-[#e5c484] to-[#9f7a38]',
    shellClass: 'bg-zinc-950/95 border-zinc-800/90',
    headerClass: 'bg-zinc-950/95 border-zinc-800/80',
    streamClass: 'bg-zinc-950/40',
    ownBubbleClass: 'bg-[#e5c484]/14 border-[#e5c484]/35 text-zinc-100',
    otherBubbleClass: 'bg-zinc-900/90 border-zinc-800 text-zinc-200',
  },
  {
    id: 'champagne-night',
    label: 'Champagne Noturno',
    description: 'Contraste suave com realce champagne',
    swatch: 'from-[#f3dfb6] to-[#c7a56a]',
    shellClass: 'bg-[#110f0d]/98 border-[#f0d8a3]/35',
    headerClass: 'bg-[#14110e]/98 border-[#e5c484]/25',
    streamClass: 'bg-gradient-to-b from-[#12100d] via-[#0d0b09] to-black',
    ownBubbleClass: 'bg-[#f0d8a3]/18 border-[#f0d8a3]/45 text-zinc-100',
    otherBubbleClass: 'bg-[#1b1713]/90 border-[#e5c484]/25 text-zinc-100',
  },
  {
    id: 'velvet-nude',
    label: 'Nude Veludo',
    description: 'Tons quentes nude e dourado acetinado',
    swatch: 'from-[#dfb8a2] to-[#b98d73]',
    shellClass: 'bg-[#14100f]/98 border-[#d8b89b]/35',
    headerClass: 'bg-[#171210]/98 border-[#d8b89b]/25',
    streamClass: 'bg-gradient-to-b from-[#151110] via-[#0f0c0b] to-black',
    ownBubbleClass: 'bg-[#d8b89b]/20 border-[#d8b89b]/45 text-zinc-100',
    otherBubbleClass: 'bg-[#1e1816]/90 border-[#d8b89b]/25 text-zinc-100',
  },
];

const HUMAN_THEME_STORAGE_KEY = 'salao_lili_human_chat_theme';
const HUMAN_PREFS_STORAGE_KEY = 'salao_lili_human_chat_prefs';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_DOCUMENT_TYPES = [
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];
const ALLOWED_DOCUMENT_EXTS = ['.pdf', '.txt', '.csv', '.doc', '.docx'];
const CHAT_MEDIA_STORAGE_LIMITATION =
  'Anexos de imagem, áudio gravado e documentos estão temporariamente desativados: o bucket "chat-attachments" não existe no Supabase e não há integração validada com "salon-private". O envio de mensagens de texto permanece ativo.';

function formatNowTime(): string {
  return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function getInitialHumanTheme(): HumanChatThemeId {
  if (typeof window === 'undefined') return 'classic-gold';
  try {
    const saved = window.localStorage.getItem(HUMAN_THEME_STORAGE_KEY);
    if (saved === 'classic-gold' || saved === 'champagne-night' || saved === 'velvet-nude') {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'classic-gold';
}

function getInitialHumanPreferences(): ChatPreferencesState {
  if (typeof window === 'undefined') return DEFAULT_CHAT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(HUMAN_PREFS_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_CHAT_PREFERENCES, ...(JSON.parse(raw) as Partial<ChatPreferencesState>) };
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_CHAT_PREFERENCES;
}

export const HumanChatPanel: React.FC<HumanChatPanelProps> = ({
  viewerRole,
  viewerClient,
  viewerProfessional,
  clients,
  professionals,
  threads,
  appointments = [],
  pixSettings,
  whatsappSettings,
  onSendMessage,
  onMarkThreadRead,
  draftText,
  onDraftChange,
  onClose,
}) => {
  const viewerProfileId =
    viewerRole === 'client'
      ? viewerClient?.userId ?? viewerClient?.profileId
      : viewerProfessional?.profileId ?? viewerProfessional?.userId;

  const authorizedThreads = useMemo(() => {
    if (viewerRole === 'client' && viewerClient) {
      return threads.filter(
        (t) =>
          t.clientId === viewerClient.id ||
          (viewerProfileId &&
            (t.clientId === viewerProfileId ||
              t.clientProfileId === viewerProfileId ||
              t.participants?.some((p) => p.profileId === viewerProfileId)))
      );
    }
    if (viewerRole === 'professional' && viewerProfessional) {
      return threads.filter(
        (t) =>
          t.professionalId === viewerProfessional.id ||
          (viewerProfileId &&
            (t.professionalId === viewerProfileId ||
              t.professionalProfileId === viewerProfileId ||
              t.participants?.some((p) => p.profileId === viewerProfileId)))
      );
    }
    return [];
  }, [threads, viewerRole, viewerClient, viewerProfessional, viewerProfileId]);

  const [selectedProfIdForClient, setSelectedProfIdForClient] = useState<string>(() => {
    if (viewerClient) {
      const pref = professionals.find(
        (p) => p.name.toLowerCase() === viewerClient.preferredProfessional.toLowerCase()
      );
      if (pref) return pref.id;
    }
    return professionals[0]?.id ?? '';
  });

  const [selectedThreadId, setSelectedThreadId] = useState<string>(
    authorizedThreads[0]?.id ?? ''
  );

  const [mobileContactsOpen, setMobileContactsOpen] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [otherSettingsOpen, setOtherSettingsOpen] = useState(false);
  const [themePanelOpen, setThemePanelOpen] = useState(false);
  const [activeThemeId, setActiveThemeId] = useState<HumanChatThemeId>(getInitialHumanTheme);
  const [chatPreferences, setChatPreferences] = useState<ChatPreferencesState>(
    getInitialHumanPreferences
  );

  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [shareModal, setShareModal] = useState<ActiveShareModalType>(null);
  const [settingsModal, setSettingsModal] = useState<ActiveChatSettingsModal>(null);
  const [pixModalOpen, setPixModalOpen] = useState(false);

  // Per-thread local clear cutoff (preserves server/Supabase records & RLS)
  const [hiddenBeforeIndexByThread, setHiddenBeforeIndexByThread] = useState<
    Record<string, number>
  >({});

  // Audio recording & playback (MediaRecorder API)
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingStartedAtRef = useRef<number>(0);
  const [sessionAudioByMsgKey, setSessionAudioByMsgKey] = useState<
    Record<string, { url: string; duration: string }>
  >({});
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const activeAudioElementRef = useRef<HTMLAudioElement | null>(null);

  const headerControlsRef = useRef<HTMLDivElement | null>(null);
  const attachmentMenuRef = useRef<HTMLDivElement | null>(null);
  const emojiPickerRef = useRef<HTMLDivElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const cursorRangeRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });
  const chatContainerRef = useRef<HTMLDivElement | null>(null);

  const activeTheme = useMemo(
    () => HUMAN_CHAT_THEMES.find((t) => t.id === activeThemeId) ?? HUMAN_CHAT_THEMES[0],
    [activeThemeId]
  );

  const whatsappUrl =
    whatsappSettings?.enabled && whatsappSettings.phoneNumber
      ? buildWhatsAppUrl(whatsappSettings.phoneNumber, whatsappSettings.defaultMessage)
      : null;

  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) {
        window.clearInterval(recordingTimerRef.current);
      }
      if (activeAudioElementRef.current) {
        activeAudioElementRef.current.pause();
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (pixModalOpen) {
        setPixModalOpen(false);
      } else if (shareModal) {
        setShareModal(null);
      } else if (settingsModal) {
        setSettingsModal(null);
      } else if (themePanelOpen) {
        setThemePanelOpen(false);
      } else if (headerMenuOpen) {
        setHeaderMenuOpen(false);
      } else if (attachmentMenuOpen) {
        setAttachmentMenuOpen(false);
      } else if (emojiPickerOpen) {
        setEmojiPickerOpen(false);
      } else if (mobileContactsOpen) {
        setMobileContactsOpen(false);
      } else {
        onClose?.();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      if (
        emojiPickerOpen &&
        emojiPickerRef.current &&
        !emojiPickerRef.current.contains(target)
      ) {
        setEmojiPickerOpen(false);
        return;
      }
      if (
        attachmentMenuOpen &&
        attachmentMenuRef.current &&
        !attachmentMenuRef.current.contains(target)
      ) {
        setAttachmentMenuOpen(false);
        return;
      }
      if (
        (mobileContactsOpen || headerMenuOpen) &&
        headerControlsRef.current &&
        !headerControlsRef.current.contains(target)
      ) {
        setMobileContactsOpen(false);
        setHeaderMenuOpen(false);
        return;
      }
      if (
        onClose &&
        !mobileContactsOpen &&
        !headerMenuOpen &&
        !attachmentMenuOpen &&
        !emojiPickerOpen &&
        !shareModal &&
        !settingsModal &&
        !pixModalOpen &&
        chatContainerRef.current &&
        !chatContainerRef.current.contains(target) &&
        !target.closest('[data-nav-chrome="true"]')
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [
    mobileContactsOpen,
    headerMenuOpen,
    attachmentMenuOpen,
    emojiPickerOpen,
    themePanelOpen,
    shareModal,
    settingsModal,
    pixModalOpen,
    onClose,
  ]);

  useEffect(() => {
    if (viewerRole === 'professional') {
      const stillExists = authorizedThreads.some((t) => t.id === selectedThreadId);
      if (!stillExists) {
        setSelectedThreadId(authorizedThreads[0]?.id ?? '');
      }
    }
  }, [viewerRole, authorizedThreads, selectedThreadId]);

  useEffect(() => {
    if (viewerRole === 'client' && viewerClient) {
      const pref = professionals.find(
        (p) => p.name.toLowerCase() === viewerClient.preferredProfessional.toLowerCase()
      );
      if (pref) setSelectedProfIdForClient(pref.id);
    }
  }, [viewerRole, viewerClient, professionals]);

  const matchesThreadForProfessional = (
    thread: DirectChatThread,
    prof?: ProfessionalProfile
  ): boolean => {
    if (!prof) return false;
    if (thread.professionalId === prof.id) return true;
    const profOwnerId = prof.profileId ?? prof.userId;
    if (
      profOwnerId &&
      (thread.professionalId === profOwnerId ||
        thread.professionalProfileId === profOwnerId ||
        thread.participants?.some((p) => p.profileId === profOwnerId))
    ) {
      return true;
    }
    if (
      thread.professionalName &&
      thread.professionalName.trim().toLowerCase() === prof.name.trim().toLowerCase()
    ) {
      return true;
    }
    return false;
  };

  const activeThread = useMemo(() => {
    if (viewerRole === 'client' && viewerClient) {
      const selectedProf = professionals.find((p) => p.id === selectedProfIdForClient);
      return (
        authorizedThreads.find(
          (t) =>
            t.id === selectedProfIdForClient ||
            matchesThreadForProfessional(t, selectedProf) ||
            t.professionalId === selectedProfIdForClient
        ) ?? null
      );
    }
    return authorizedThreads.find((t) => t.id === selectedThreadId) ?? authorizedThreads[0] ?? null;
  }, [
    viewerRole,
    viewerClient,
    professionals,
    authorizedThreads,
    selectedProfIdForClient,
    selectedThreadId,
  ]);

  const activeThreadKey =
    activeThread?.id ??
    (viewerRole === 'client'
      ? `client-${viewerClient?.id ?? 'none'}-prof-${selectedProfIdForClient}`
      : `prof-${viewerProfessional?.id ?? 'none'}`);

  const counterpartInfo = useMemo(() => {
    if (viewerRole === 'client') {
      const prof =
        professionals.find((p) => p.id === selectedProfIdForClient) ??
        (activeThread
          ? professionals.find((p) => matchesThreadForProfessional(activeThread, p))
          : undefined) ??
        professionals[0];
      if (prof) {
        return {
          name: prof.name,
          subtitle: `${prof.role} · ${prof.status}`,
          avatar: prof.avatar,
          adjustment: prof.avatarAdjustment,
        };
      }
      return {
        name:
          activeThread?.professionalName ||
          activeThread?.title ||
          activeThread?.subject ||
          'Atendimento',
        subtitle: activeThread?.subject || 'Conversa direta',
        avatar: activeThread?.professionalAvatar || '',
        adjustment: undefined,
      };
    }
    const client = activeThread
      ? clients.find(
          (c) =>
            c.id === activeThread.clientId ||
            (activeThread.clientProfileId &&
              (c.userId === activeThread.clientProfileId ||
                c.profileId === activeThread.clientProfileId)) ||
            c.userId === activeThread.clientId
        )
      : undefined;
    if (client) {
      return {
        name: client.name,
        subtitle: `${client.tier} · ${activeThread?.subject ?? activeThread?.title ?? 'Atendimento direto'}`,
        avatar: client.avatar,
        adjustment: client.avatarAdjustment,
      };
    }
    if (activeThread) {
      return {
        name:
          activeThread.clientName ||
          activeThread.title ||
          activeThread.subject ||
          'Conversa ativa',
        subtitle: activeThread.subject || 'Atendimento direto',
        avatar: activeThread.clientAvatar || '',
        adjustment: undefined,
      };
    }
    return {
      name: 'Nenhuma conversa selecionada',
      subtitle: 'Conversas autorizadas',
      avatar: '',
      adjustment: undefined,
    };
  }, [viewerRole, professionals, selectedProfIdForClient, activeThread, clients]);

  const [localInputText, setLocalInputText] = useState('');
  const inputText = draftText !== undefined ? draftText : localInputText;
  const setInputText = (value: string) => {
    if (onDraftChange) onDraftChange(value);
    else setLocalInputText(value);
  };
  const [isListening, setIsListening] = useState(false);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [selectedImagePreview, setSelectedImagePreview] = useState<string | null>(null);
  const [selectedImageName, setSelectedImageName] = useState('');
  const [selectedImageSizeLabel, setSelectedImageSizeLabel] = useState('');
  const [selectedDocument, setSelectedDocument] = useState<{
    name: string;
    sizeLabel: string;
  } | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const documentInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const allMessages = activeThread?.messages ?? [];
  const hiddenCutoff = hiddenBeforeIndexByThread[activeThreadKey] ?? 0;
  const messages = useMemo(
    () => (hiddenCutoff > 0 ? allMessages.slice(hiddenCutoff) : allMessages),
    [allMessages, hiddenCutoff]
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  useEffect(() => {
    if (activeThread && onMarkThreadRead) {
      const hasUnread =
        viewerRole === 'client'
          ? (activeThread.unreadForClient ?? 0) > 0
          : (activeThread.unreadForProfessional ?? 0) > 0;
      if (hasUnread) {
        onMarkThreadRead(activeThread.id, viewerRole);
      }
    }
  }, [activeThread, viewerRole, onMarkThreadRead]);

  const handleSelectTheme = (themeId: HumanChatThemeId) => {
    setActiveThemeId(themeId);
    try {
      window.localStorage.setItem(HUMAN_THEME_STORAGE_KEY, themeId);
    } catch {
      // Ignore storage errors
    }
  };

  const handleUpdatePreferences = (patch: Partial<ChatPreferencesState>) => {
    setChatPreferences((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(HUMAN_PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleResetLocalPreferences = () => {
    setChatPreferences(DEFAULT_CHAT_PREFERENCES);
    handleSelectTheme('classic-gold');
    try {
      window.localStorage.removeItem(HUMAN_PREFS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const quickReplies =
    viewerRole === 'client'
      ? [
          'Confirmar meu próximo horário',
          'Enviar foto de referência',
          'Ajustar serviço da visita',
        ]
      : [
          'Horário confirmado e cabine pronta',
          'Fórmula e preferências separadas',
          'Chegar com 10 min de antecedência',
        ];

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    setAttachmentMenuOpen(false);
    const file = e.target.files?.[0];
    if (!file) return;

    if (isSupabaseConfigured) {
      e.target.value = '';
      setUploadError(CHAT_MEDIA_STORAGE_LIMITATION);
      return;
    }

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setUploadError('Formato inválido. Use PNG, JPG, WEBP ou GIF.');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      setUploadError('A imagem excede o limite de 5 MB.');
      e.target.value = '';
      return;
    }

    const kb = Math.max(1, Math.round(file.size / 1024));
    const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSelectedImagePreview(reader.result);
        setSelectedImageName(file.name);
        setSelectedImageSizeLabel(sizeLabel);
      } else {
        setUploadError('Não foi possível carregar a imagem.');
      }
      e.target.value = '';
    };
    reader.onerror = () => {
      setUploadError('Erro ao ler a imagem do dispositivo.');
      e.target.value = '';
    };
    reader.readAsDataURL(file);
  };

  const handleDocumentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    setAttachmentMenuOpen(false);
    const file = e.target.files?.[0];
    if (!file) return;

    if (isSupabaseConfigured) {
      e.target.value = '';
      setUploadError(CHAT_MEDIA_STORAGE_LIMITATION);
      return;
    }

    const lowerName = file.name.toLowerCase();
    const hasAllowedExt = ALLOWED_DOCUMENT_EXTS.some((ext) => lowerName.endsWith(ext));
    const hasAllowedMime = file.type ? ALLOWED_DOCUMENT_TYPES.includes(file.type) : hasAllowedExt;

    if (!hasAllowedExt && !hasAllowedMime) {
      setUploadError('Documento não permitido. Use PDF, TXT, CSV, DOC ou DOCX.');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_DOCUMENT_BYTES) {
      setUploadError('O documento excede o limite de 10 MB.');
      e.target.value = '';
      return;
    }

    const kb = Math.max(1, Math.round(file.size / 1024));
    const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
    setSelectedDocument({ name: file.name, sizeLabel });
    e.target.value = '';
  };

  const handleRemoveImage = () => {
    setSelectedImagePreview(null);
    setSelectedImageName('');
    setSelectedImageSizeLabel('');
    setUploadError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const handleRemoveDocument = () => {
    setSelectedDocument(null);
    setUploadError(null);
    if (documentInputRef.current) documentInputRef.current.value = '';
  };

  const handleToggleMic = () => {
    setMicNotice(null);
    if (isListening) {
      setIsListening(false);
      return;
    }

    const SpeechRecognitionCtor =
      (window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstance;
        webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
      }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance })
        .webkitSpeechRecognition;

    if (SpeechRecognitionCtor) {
      try {
        const recognition = new SpeechRecognitionCtor();
        recognition.lang = 'pt-BR';
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;
        setIsListening(true);
        setMicNotice('Ouvindo voz pelo navegador...');
        recognition.onresult = (event) => {
          const transcript = event.results?.[0]?.[0]?.transcript;
          if (transcript) {
            setInputText(transcript);
            setMicNotice('Áudio transcrito no campo de mensagem.');
          }
          setIsListening(false);
        };
        recognition.onerror = () => {
          setIsListening(false);
          setMicNotice('Microfone indisponível neste dispositivo. Digite sua mensagem abaixo.');
        };
        recognition.onend = () => setIsListening(false);
        recognition.start();
        return;
      } catch {
        setIsListening(false);
      }
    }

    setMicNotice('Reconhecimento de voz não suportado neste navegador. Digite sua mensagem abaixo.');
  };

  const dispatchMessage = async (
    text: string,
    includeImage = false,
    messageType?: string
  ): Promise<{ ok: boolean; message?: DirectChatMessage; error?: string }> => {
    const clientId =
      viewerRole === 'client' ? viewerClient?.id ?? '' : activeThread?.clientId ?? '';
    const professionalId =
      viewerRole === 'client'
        ? activeThread?.professionalId || selectedProfIdForClient
        : viewerProfessional?.id ?? '';

    const selectedProf = professionals.find((p) => p.id === professionalId);
    const matchedClient = clients.find(
      (c) =>
        c.id === clientId ||
        (activeThread?.clientProfileId && c.userId === activeThread.clientProfileId)
    );

    const clientProfileId =
      viewerRole === 'client'
        ? viewerClient?.userId ?? viewerClient?.profileId
        : activeThread?.clientProfileId ?? matchedClient?.userId ?? matchedClient?.profileId;
    const professionalProfileId =
      viewerRole === 'client'
        ? activeThread?.professionalProfileId ??
          selectedProf?.profileId ??
          selectedProf?.userId
        : viewerProfessional?.profileId ?? viewerProfessional?.userId;

    if (!clientId || !professionalId) {
      return {
        ok: false,
        error: 'Selecione uma conversa ou contato válido antes de enviar.',
      };
    }

    const senderName =
      viewerRole === 'client'
        ? viewerClient?.name ?? ''
        : viewerProfessional?.name ?? '';
    const senderAvatar =
      viewerRole === 'client'
        ? viewerClient?.avatar ?? ''
        : viewerProfessional?.avatar ?? '';

    const mediaUrl = includeImage ? selectedImagePreview ?? undefined : undefined;
    const resolvedType = messageType || (mediaUrl ? 'image' : 'text');

    const message: DirectChatMessage = {
      id: `dcm-${Date.now()}`,
      threadId: activeThread?.id,
      conversationId: activeThread?.id,
      senderId: viewerProfileId,
      senderRole: viewerRole,
      senderName,
      senderAvatar,
      text,
      messageType: resolvedType,
      mediaUrl,
      timestamp: formatNowTime(),
      imagePreview: mediaUrl,
      imageName: includeImage ? selectedImageName || undefined : undefined,
    };

    try {
      const result = await onSendMessage(
        {
          threadId: activeThread?.id,
          clientId,
          clientProfileId,
          professionalId,
          professionalProfileId,
          subject: activeThread?.subject ?? 'Atendimento Personalizado',
        },
        message
      );

      if (result && typeof result === 'object' && 'ok' in result) {
        if (!result.ok) {
          return {
            ok: false,
            error: result.message || 'Não foi possível persistir a mensagem.',
          };
        }
      }
      return { ok: true, message };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Falha inesperada ao enviar a mensagem.',
      };
    }
  };

  const audioSupported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';
  const geolocationSupported =
    typeof navigator !== 'undefined' &&
    typeof navigator.geolocation?.getCurrentPosition === 'function';

  const startAudioRecording = async () => {
    setUploadError(null);
    setAttachmentMenuOpen(false);
    setHeaderMenuOpen(false);
    setEmojiPickerOpen(false);
    setThemePanelOpen(false);
    setMobileContactsOpen(false);
    if (isSupabaseConfigured) {
      setUploadError(CHAT_MEDIA_STORAGE_LIMITATION);
      return;
    }
    try {
      if (!audioSupported) {
        setUploadError('Gravação de áudio não suportada neste navegador.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const candidateMimes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const supportedMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? candidateMimes.find((m) => MediaRecorder.isTypeSupported(m))
          : undefined;
      const mediaRecorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];
      recordingStartedAtRef.current = Date.now();

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        if (audioChunksRef.current.length === 0) {
          setUploadError('Nenhum áudio capturado. Verifique seu microfone e tente novamente.');
          return;
        }
        const resolvedMime =
          mediaRecorder.mimeType || audioChunksRef.current[0]?.type || supportedMime || 'audio/webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: resolvedMime });
        const audioUrl = URL.createObjectURL(audioBlob);
        const elapsedSec = Math.max(
          1,
          Math.round((Date.now() - recordingStartedAtRef.current) / 1000)
        );
        const mins = Math.floor(elapsedSec / 60);
        const secs = elapsedSec % 60;
        const durationFormatted = `${mins}:${secs < 10 ? '0' : ''}${secs}`;

        const audioSummary = `🎤 Mensagem de voz gravada (${durationFormatted})`;
        setIsSendingMessage(true);
        const res = await dispatchMessage(audioSummary, false, 'audio');
        setIsSendingMessage(false);
        if (res.ok && res.message) {
          setSessionAudioByMsgKey((prev) => ({
            ...prev,
            [audioSummary]: { url: audioUrl, duration: durationFormatted },
            [res.message!.id]: { url: audioUrl, duration: durationFormatted },
          }));
        } else {
          URL.revokeObjectURL(audioUrl);
          setUploadError(res.error || 'Não foi possível enviar a mensagem de áudio.');
        }
      };

      mediaRecorder.start();
      setIsRecordingAudio(true);
      setRecordingSeconds(0);

      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      setUploadError('Permissão de microfone negada ou indisponível.');
      setIsRecordingAudio(false);
    }
  };

  const stopAudioRecording = () => {
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaRecorderRef.current && isRecordingAudio) {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore stop errors
      }
    }
    setIsRecordingAudio(false);
  };

  const cancelAudioRecording = () => {
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaRecorderRef.current && isRecordingAudio) {
      try {
        mediaRecorderRef.current.onstop = null;
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
        mediaRecorderRef.current.stream.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore
      }
      mediaRecorderRef.current = null;
    }
    setIsRecordingAudio(false);
    setRecordingSeconds(0);
    audioChunksRef.current = [];
  };

  const playAudioMessage = (msgId: string, url?: string) => {
    if (!url) return;
    if (playingAudioId === msgId && activeAudioElementRef.current) {
      activeAudioElementRef.current.pause();
      setPlayingAudioId(null);
      return;
    }
    if (activeAudioElementRef.current) {
      activeAudioElementRef.current.pause();
    }
    const audio = new Audio(url);
    activeAudioElementRef.current = audio;
    setPlayingAudioId(msgId);
    audio.onended = () => setPlayingAudioId(null);
    audio.onerror = () => setPlayingAudioId(null);
    void audio.play().catch(() => setPlayingAudioId(null));
  };

  const handleSubmitMessage = async (textOverride?: string) => {
    if (isSendingMessage) return;
    setUploadError(null);
    const trimmed = (textOverride ?? inputText).trim();
    const hasImg = Boolean(selectedImagePreview);
    const hasDoc = Boolean(selectedDocument);
    if (!trimmed && !hasImg && !hasDoc) return;

    const docPrefix =
      hasDoc && selectedDocument
        ? `📄 Documento anexado: ${selectedDocument.name} (${selectedDocument.sizeLabel})`
        : '';
    const finalText = [docPrefix, trimmed].filter(Boolean).join('\n');
    const msgType = hasImg ? 'image' : hasDoc ? 'file' : 'text';

    setIsSendingMessage(true);
    const res = await dispatchMessage(finalText, hasImg, msgType);
    setIsSendingMessage(false);

    if (!res.ok) {
      setUploadError(res.error || 'Não foi possível enviar a mensagem.');
      return;
    }

    if (!textOverride) {
      setInputText('');
      cursorRangeRef.current = { start: 0, end: 0 };
    }
    setEmojiPickerOpen(false);
    handleRemoveImage();
    handleRemoveDocument();
  };

  const handleShareLocation = async (location: ChatLocationAttachment) => {
    setUploadError(null);
    const parts = [
      `📍 Localização compartilhada: ${location.label || 'Posição atual'}`,
      `Coordenadas: ${location.lat}, ${location.lng}`,
      location.mapUrl ? `Mapa: ${location.mapUrl}` : '',
    ].filter(Boolean);
    setIsSendingMessage(true);
    const res = await dispatchMessage(parts.join(' · '), false, 'text');
    setIsSendingMessage(false);
    if (!res.ok) {
      setUploadError(res.error || 'Não foi possível compartilhar a localização.');
    }
  };

  const handleShareContact = async (contact: ChatContactAttachment) => {
    setUploadError(null);
    const parts = [
      `👤 Contato compartilhado: ${contact.name}`,
      contact.role ? `Função: ${contact.role}` : '',
      contact.phone ? `Tel: ${contact.phone}` : '',
      contact.email ? `E-mail: ${contact.email}` : '',
    ].filter(Boolean);
    setIsSendingMessage(true);
    const res = await dispatchMessage(parts.join(' · '), false, 'text');
    setIsSendingMessage(false);
    if (!res.ok) {
      setUploadError(res.error || 'Não foi possível compartilhar o contato.');
    }
  };

  const handleShareCalendarEvent = async (event: ChatCalendarAttachment) => {
    setUploadError(null);
    const parts = [
      `📅 Evento do calendário: ${event.title}`,
      `${event.date} às ${event.time}`,
      event.professional ? `Especialista: ${event.professional}` : '',
      event.notes ? event.notes : '',
    ].filter(Boolean);
    setIsSendingMessage(true);
    const res = await dispatchMessage(parts.join(' · '), false, 'text');
    setIsSendingMessage(false);
    if (!res.ok) {
      setUploadError(res.error || 'Não foi possível compartilhar o evento.');
    }
  };

  const historyEntries = useMemo<ChatHistoryEntry[]>(() => {
    return allMessages.map((msg) => {
      const isOwn = Boolean(
        viewerProfileId && msg.senderId
          ? msg.senderId === viewerProfileId
          : msg.senderRole === viewerRole
      );
      return {
        id: msg.id,
        senderLabel: isOwn ? 'Você' : msg.senderName || counterpartInfo.name || 'Remetente',
        text: msg.text || (msg.imagePreview ? '[Mídia]' : ''),
        timestamp: msg.timestamp,
        attachmentLabel: msg.imageName ? `Imagem: ${msg.imageName}` : undefined,
      };
    });
  }, [allMessages, viewerRole, viewerProfileId, counterpartInfo.name]);

  const renderContactList = (onPickClose?: () => void) => {
    if (viewerRole === 'client') {
      const matchedThreadIds = new Set<string>();
      const profButtons = professionals.map((prof) => {
        const thread = authorizedThreads.find((t) =>
          matchesThreadForProfessional(t, prof)
        );
        if (thread) matchedThreadIds.add(thread.id);
        const selected =
          selectedProfIdForClient === prof.id ||
          (thread && activeThread?.id === thread.id);
        const unread = thread?.unreadForClient ?? 0;
        return (
          <button
            key={prof.id}
            type="button"
            onClick={() => {
              setSelectedProfIdForClient(prof.id);
              onPickClose?.();
            }}
            className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
              selected
                ? 'bg-[#e5c484]/15 text-white border border-[#e5c484]/45'
                : 'text-zinc-300 hover:bg-zinc-900 border border-transparent'
            }`}
          >
            <AvatarWithFallback
              src={prof.avatar}
              alt={prof.name}
              adjustment={prof.avatarAdjustment}
              sizeClass="w-8 h-8"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-xs font-medium truncate">{prof.name}</p>
                {unread > 0 && (
                  <span className="w-2 h-2 rounded-full bg-[#e5c484] shrink-0" />
                )}
              </div>
              <p className="text-[10px] text-[#b8a394] truncate">{prof.role}</p>
            </div>
          </button>
        );
      });

      const unmatchedThreads = authorizedThreads.filter((t) => !matchedThreadIds.has(t.id));

      return (
        <div className="space-y-1">
          {profButtons}
          {unmatchedThreads.map((thr) => {
            const label = thr.professionalName || thr.title || thr.subject;
            const selected = activeThread?.id === thr.id;
            const unread = thr.unreadForClient ?? 0;
            return (
              <button
                key={thr.id}
                type="button"
                onClick={() => {
                  setSelectedProfIdForClient(thr.id);
                  onPickClose?.();
                }}
                className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[#e5c484]/15 text-white border border-[#e5c484]/45'
                    : 'text-zinc-300 hover:bg-zinc-900 border border-transparent'
                }`}
              >
                <AvatarWithFallback
                  src={thr.professionalAvatar || ''}
                  alt={label}
                  sizeClass="w-8 h-8"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <p className="text-xs font-medium truncate">{label}</p>
                    {unread > 0 && (
                      <span className="w-2 h-2 rounded-full bg-[#e5c484] shrink-0" />
                    )}
                  </div>
                  <p className="text-[10px] text-[#b8a394] truncate">{thr.subject}</p>
                </div>
              </button>
            );
          })}
        </div>
      );
    }

    if (authorizedThreads.length === 0) {
      return (
        <p className="py-6 px-3 text-center text-xs text-zinc-400">
          Sem conversas autorizadas para {viewerProfessional?.name}.
        </p>
      );
    }

    return (
      <div className="space-y-1">
        {authorizedThreads.map((thr) => {
          const cli = clients.find(
            (c) =>
              c.id === thr.clientId ||
              (thr.clientProfileId &&
                (c.userId === thr.clientProfileId || c.profileId === thr.clientProfileId)) ||
              c.userId === thr.clientId
          );
          const displayName = cli?.name || thr.clientName || thr.title || thr.subject;
          const displayAvatar = cli?.avatar || thr.clientAvatar || '';
          const selected = activeThread?.id === thr.id;
          const unread = thr.unreadForProfessional ?? 0;
          return (
            <button
              key={thr.id}
              type="button"
              onClick={() => {
                setSelectedThreadId(thr.id);
                onPickClose?.();
              }}
              className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                selected
                  ? 'bg-[#e5c484]/15 text-white border border-[#e5c484]/45'
                  : 'text-zinc-300 hover:bg-zinc-900 border border-transparent'
              }`}
            >
              <AvatarWithFallback
                src={displayAvatar}
                alt={displayName}
                adjustment={cli?.avatarAdjustment}
                sizeClass="w-8 h-8"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <p className="text-xs font-medium truncate">{displayName}</p>
                  {unread > 0 && (
                    <span className="w-2 h-2 rounded-full bg-[#e5c484] shrink-0" />
                  )}
                </div>
                <p className="text-[10px] text-[#b8a394] truncate">{thr.subject}</p>
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div
      ref={chatContainerRef}
      className={`max-w-3xl mx-auto w-full ${activeTheme.shellClass} border rounded-2xl overflow-hidden flex h-[min(560px,calc(100dvh-9rem))] sm:h-[min(600px,calc(100dvh-10.5rem))] min-h-[280px] sm:min-h-[360px] shadow-2xl relative transition-colors`}
    >
      {/* DESKTOP COMPACT CONTACT RAIL */}
      <aside className="hidden lg:flex w-60 shrink-0 border-r border-zinc-800/80 bg-zinc-950/70 flex-col">
        <div className="px-3.5 py-2.5 border-b border-zinc-800/80 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#e5c484]">
            {viewerRole === 'client' ? 'Profissionais' : 'Conversas'}
          </span>
          <span className="text-[10px] text-zinc-500 tabular-nums">
            {viewerRole === 'client' ? professionals.length : authorizedThreads.length}
          </span>
        </div>
        <div className="flex-1 overflow-y-auto p-2">{renderContactList()}</div>
      </aside>

      {/* MAIN CONVERSATION COLUMN */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* COMPACT SINGLE-ROW HEADER WITH 3-DOT SETTINGS MENU */}
        <div
          ref={headerControlsRef}
          className={`relative shrink-0 px-3 sm:px-4 py-2 border-b ${activeTheme.headerClass} flex items-center justify-between gap-2 z-30`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative shrink-0">
              <AvatarWithFallback
                src={counterpartInfo.avatar}
                alt={counterpartInfo.name}
                adjustment={counterpartInfo.adjustment}
                sizeClass="w-8 h-8"
              />
              {chatPreferences.showReadStatus && (
                <span
                  aria-hidden="true"
                  className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-zinc-950"
                />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-medium text-white truncate">
                {counterpartInfo.name}
              </p>
              <p className="text-[10px] sm:text-[11px] text-[#b8a394] truncate">
                {counterpartInfo.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMobileContactsOpen((prev) => !prev);
                setHeaderMenuOpen(false);
                setAttachmentMenuOpen(false);
                setEmojiPickerOpen(false);
                setThemePanelOpen(false);
              }}
              className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-xl bg-zinc-900 border border-zinc-800 text-[11px] text-[#e5c484] font-medium cursor-pointer"
              aria-expanded={mobileContactsOpen}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Trocar</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setHeaderMenuOpen((prev) => !prev);
                setOtherSettingsOpen(false);
                setThemePanelOpen(false);
                setMobileContactsOpen(false);
                setAttachmentMenuOpen(false);
                setEmojiPickerOpen(false);
              }}
              aria-expanded={headerMenuOpen}
              aria-haspopup="menu"
              aria-label="Configurações da conversa"
              className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/35 text-[#e5c484] cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar conversa"
                className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {mobileContactsOpen && (
            <div className="lg:hidden absolute right-3 top-full mt-1.5 w-64 bg-zinc-950 border border-[#e5c484]/35 rounded-2xl shadow-2xl p-2 z-40 max-h-64 overflow-y-auto">
              {renderContactList(() => setMobileContactsOpen(false))}
            </div>
          )}

          {/* 3-DOT MENU — EXCLUSIVELY SETTINGS & MANAGEMENT */}
          {headerMenuOpen && (
            <div
              role="menu"
              aria-label="Configurações e gerenciamento da conversa"
              className="absolute right-3 top-full mt-2 w-72 max-w-[calc(100vw-2rem)] max-h-[min(420px,62dvh)] overflow-y-auto bg-zinc-950/98 backdrop-blur-md border border-[#e5c484]/40 rounded-2xl shadow-2xl p-2 z-40 space-y-1"
            >
              {pixSettings && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    setPixModalOpen(true);
                  }}
                  className="w-full text-left px-3 py-2.5 min-h-[40px] rounded-xl flex items-center gap-3 text-xs text-zinc-100 hover:bg-[#e5c484]/15 hover:text-[#e5c484] transition-colors cursor-pointer"
                >
                  <PixBrandIcon className="w-4 h-4 text-[#e5c484] shrink-0" />
                  <span className="font-medium">Pagamento via Pix</span>
                </button>
              )}

              {whatsappUrl && (
                <a
                  role="menuitem"
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setHeaderMenuOpen(false)}
                  className="w-full text-left px-3 py-2.5 min-h-[40px] rounded-xl flex items-center justify-between gap-3 text-xs text-zinc-100 hover:bg-[#25D366]/15 hover:text-[#4ade80] transition-colors"
                >
                  <span className="flex items-center gap-3">
                    <WhatsAppBrandIcon className="w-4 h-4 text-[#4ade80] shrink-0" />
                    <span className="font-medium">Falar pelo WhatsApp</span>
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-70" />
                </a>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setHeaderMenuOpen(false);
                  setThemePanelOpen(true);
                }}
                className="w-full text-left px-3 py-2.5 min-h-[40px] rounded-xl flex items-center justify-between gap-3 text-xs text-zinc-100 hover:bg-zinc-900 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <Palette className="w-4 h-4 text-[#e5c484] shrink-0" />
                  <span className="font-medium">Personalizar tema</span>
                </span>
                <span className="text-[11px] text-[#b8a394]">{activeTheme.label}</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setHeaderMenuOpen(false);
                  setSettingsModal('notifications');
                }}
                className="w-full text-left px-3 py-2.5 min-h-[40px] rounded-xl flex items-center gap-3 text-xs text-zinc-100 hover:bg-zinc-900 transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4 text-[#e5c484] shrink-0" />
                <span className="font-medium">Notificações</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setHeaderMenuOpen(false);
                  setSettingsModal('privacy');
                }}
                className="w-full text-left px-3 py-2.5 min-h-[40px] rounded-xl flex items-center gap-3 text-xs text-zinc-100 hover:bg-zinc-900 transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4 text-[#e5c484] shrink-0" />
                <span className="font-medium">Privacidade</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setHeaderMenuOpen(false);
                  setSettingsModal('history');
                }}
                className="w-full text-left px-3 py-2.5 min-h-[40px] rounded-xl flex items-center justify-between gap-3 text-xs text-zinc-100 hover:bg-zinc-900 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <History className="w-4 h-4 text-[#e5c484] shrink-0" />
                  <span className="font-medium">Histórico de conversas</span>
                </span>
                <span className="text-[10px] text-[#b8a394] tabular-nums">
                  {allMessages.length}
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setHeaderMenuOpen(false);
                  setSettingsModal('clear-confirm');
                }}
                className="w-full text-left px-3 py-2.5 min-h-[40px] rounded-xl flex items-center gap-3 text-xs text-zinc-100 hover:bg-rose-500/10 hover:text-rose-200 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4 text-[#e5c484] shrink-0" />
                <span className="font-medium">Limpar conversa</span>
              </button>

              <div className="pt-1 mt-1 border-t border-zinc-800/80">
                <button
                  type="button"
                  onClick={() => setOtherSettingsOpen((prev) => !prev)}
                  aria-expanded={otherSettingsOpen}
                  className="w-full text-left px-3 py-2.5 min-h-[40px] rounded-xl flex items-center justify-between gap-2 text-xs text-[#dfd0c3] hover:bg-zinc-900 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <Settings className="w-4 h-4 text-[#e5c484] shrink-0" />
                    <span className="font-medium">Outras configurações</span>
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#b8a394] transition-transform ${
                      otherSettingsOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {otherSettingsOpen && (
                  <div className="mt-1 pl-2 pr-1 pb-1 space-y-1">
                    {activeThread && onMarkThreadRead && (
                      <button
                        type="button"
                        onClick={() => {
                          onMarkThreadRead(activeThread.id, viewerRole);
                          setHeaderMenuOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg flex items-center gap-2.5 text-[11px] text-zinc-300 hover:bg-zinc-900 hover:text-[#e5c484] cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5 text-[#e5c484]" />
                        <span>Marcar conversa como lida</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        setMobileContactsOpen(true);
                      }}
                      className="lg:hidden w-full text-left px-3 py-2 rounded-lg flex items-center gap-2.5 text-[11px] text-zinc-300 hover:bg-zinc-900 hover:text-[#e5c484] cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5 text-[#e5c484]" />
                      <span>Selecionar outro contato</span>
                    </button>

                    {onClose && (
                      <button
                        type="button"
                        onClick={() => {
                          setHeaderMenuOpen(false);
                          onClose();
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg flex items-center gap-2.5 text-[11px] text-zinc-400 hover:bg-zinc-900 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Sair do atendimento</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* INLINE THEME CUSTOMIZATION DRAWER */}
        {themePanelOpen && (
          <div className="shrink-0 px-4 py-3 border-b border-[#e5c484]/30 bg-zinc-950/98 space-y-2.5 z-20">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette className="w-3.5 h-3.5 text-[#e5c484]" />
                <span className="text-xs font-semibold text-white">Tema da Conversa</span>
              </div>
              <button
                type="button"
                onClick={() => setThemePanelOpen(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
                aria-label="Fechar seleção de tema"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {HUMAN_CHAT_THEMES.map((theme) => {
                const selected = theme.id === activeThemeId;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => handleSelectTheme(theme.id)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      selected
                        ? 'bg-[#e5c484]/16 border-[#e5c484]/65 text-white'
                        : 'bg-zinc-900/70 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`w-5 h-5 rounded-full bg-gradient-to-br ${theme.swatch} border border-white/25 shrink-0 flex items-center justify-center`}
                    >
                      {selected && <Check className="w-3 h-3 text-black font-bold" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[11px] font-semibold truncate">{theme.label}</span>
                      <span className="block text-[10px] text-zinc-400 truncate">
                        {theme.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* INDEPENDENT SCROLLABLE MESSAGES STREAM */}
        <div className={`flex-1 overflow-y-auto px-3 sm:px-6 py-4 space-y-3.5 ${activeTheme.streamClass}`}>
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-8 space-y-3 max-w-md mx-auto">
              <AvatarWithFallback
                src={counterpartInfo.avatar}
                alt={counterpartInfo.name}
                adjustment={counterpartInfo.adjustment}
                sizeClass="w-12 h-12"
              />
              <div>
                <p className="text-sm font-medium text-white">
                  Conversa direta com {counterpartInfo.name}
                </p>
                <p className="text-xs text-zinc-400 mt-1">
                  {hiddenCutoff > 0
                    ? 'Visualização limpa. Você pode consultar ou restaurar mensagens anteriores em Histórico de conversas.'
                    : 'Envie uma mensagem, áudio, arquivo ou compartilhamento pelo campo abaixo.'}
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                {quickReplies.map((reply) => (
                  <button
                    key={reply}
                    type="button"
                    onClick={() => {
                      void handleSubmitMessage(reply);
                    }}
                    disabled={isSendingMessage || (viewerRole === 'professional' && !activeThread)}
                    className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] text-[#dfd0c3] hover:text-[#e5c484] transition-colors cursor-pointer disabled:opacity-40"
                  >
                    {reply}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg) => {
                const isOwn = Boolean(
                  viewerProfileId && msg.senderId
                    ? msg.senderId === viewerProfileId
                    : msg.senderRole === viewerRole
                );
                const senderShortName = isOwn
                  ? 'Você'
                  : msg.senderName
                  ? msg.senderName.split(' ')[0]
                  : '';
                const avatarSrc = isOwn
                  ? msg.senderAvatar ||
                    (viewerRole === 'client' ? viewerClient?.avatar : viewerProfessional?.avatar) ||
                    ''
                  : msg.senderAvatar || counterpartInfo.avatar || '';
                const avatarAlt = isOwn
                  ? msg.senderName ||
                    (viewerRole === 'client' ? viewerClient?.name : viewerProfessional?.name) ||
                    'Você'
                  : msg.senderName || counterpartInfo.name || '';
                const sessionAudio =
                  sessionAudioByMsgKey[msg.id] ?? sessionAudioByMsgKey[msg.text];

                return (
                  <div
                    key={msg.id}
                    className={`flex items-end gap-2 ${isOwn ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isOwn && (
                      <AvatarWithFallback
                        src={avatarSrc}
                        alt={avatarAlt}
                        sizeClass="w-7 h-7"
                      />
                    )}

                    <div
                      className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-3.5 py-2.5 space-y-1.5 border ${
                        isOwn
                          ? `${activeTheme.ownBubbleClass} rounded-br-sm`
                          : `${activeTheme.otherBubbleClass} rounded-bl-sm`
                      }`}
                    >
                      {(msg.imagePreview || (msg.mediaUrl && msg.messageType === 'image')) && (
                        <div className="rounded-xl overflow-hidden border border-zinc-800 bg-black/50 max-w-[240px]">
                          <img
                            src={msg.imagePreview || msg.mediaUrl}
                            alt={msg.imageName || 'Imagem enviada'}
                            className="w-full max-h-40 object-cover"
                          />
                        </div>
                      )}

                      {sessionAudio && (
                        <div className="flex items-center gap-3 py-1 px-2 rounded-xl bg-black/40 border border-[#e5c484]/30 min-w-[180px]">
                          <button
                            type="button"
                            onClick={() => playAudioMessage(msg.id, sessionAudio.url)}
                            aria-label={
                              playingAudioId === msg.id ? 'Pausar áudio' : 'Reproduzir áudio'
                            }
                            className="w-8 h-8 rounded-full bg-[#e5c484] text-black flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            {playingAudioId === msg.id ? (
                              <Square className="w-3.5 h-3.5 fill-current" />
                            ) : (
                              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                            )}
                          </button>
                          <div className="flex-1 min-w-0">
                            <p className="text-[11px] font-medium text-[#e5c484]">
                              {playingAudioId === msg.id ? 'Reproduzindo...' : 'Áudio'}
                            </p>
                            <p className="text-[10px] font-mono text-zinc-400">
                              {sessionAudio.duration}
                            </p>
                          </div>
                        </div>
                      )}

                      {msg.text.trim().length > 0 && (
                        <p className="text-xs sm:text-[13px] leading-relaxed break-words whitespace-pre-line">
                          {msg.text}
                        </p>
                      )}

                      <div className="flex items-center justify-end gap-2 text-[10px] text-zinc-500 tabular-nums">
                        {senderShortName && (
                          <>
                            <span>{senderShortName}</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>{msg.timestamp}</span>
                        {msg.editedAtISO && <span className="opacity-75">(editada)</span>}
                      </div>
                    </div>

                    {isOwn && (
                      <AvatarWithFallback
                        src={avatarSrc}
                        alt={avatarAlt}
                        sizeClass="w-7 h-7"
                      />
                    )}
                  </div>
                );
              })}

              <div className="flex flex-wrap gap-1.5 pt-2">
                {quickReplies.map((reply) => (
                  <button
                    key={reply}
                    type="button"
                    onClick={() => {
                      void handleSubmitMessage(reply);
                    }}
                    disabled={isSendingMessage || (viewerRole === 'professional' && !activeThread)}
                    className="px-2.5 py-1 rounded-lg bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800/80 text-[11px] text-zinc-400 hover:text-[#e5c484] transition-colors cursor-pointer disabled:opacity-40"
                  >
                    {reply}
                  </button>
                ))}
              </div>
            </>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* INLINE NOTICES ABOVE COMPOSER */}
        {uploadError && (
          <div className="mx-3 mb-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-2 text-xs text-rose-300 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{uploadError}</span>
            </div>
            <button
              type="button"
              onClick={() => setUploadError(null)}
              className="p-0.5 text-zinc-400 hover:text-white cursor-pointer"
              aria-label="Fechar erro"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {micNotice && (
          <div className="mx-3 mb-2 px-3 py-1.5 rounded-xl bg-zinc-900 border border-[#e5c484]/25 text-[11px] text-[#dfd0c3] flex items-center justify-between gap-2 shrink-0">
            <span className="truncate">{micNotice}</span>
            <button
              type="button"
              onClick={() => setMicNotice(null)}
              className="text-zinc-400 hover:text-white cursor-pointer"
              aria-label="Fechar aviso"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* AUDIO RECORDING ACTIVE BAR */}
        {isRecordingAudio && (
          <div className="mx-3 mb-2 px-3 py-2 rounded-2xl bg-zinc-900 border border-rose-500/50 flex items-center justify-between gap-3 shrink-0 animate-pulse">
            <div className="flex items-center gap-2.5 min-w-0 text-xs text-rose-300">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
              <span className="font-semibold">Gravando áudio...</span>
              <span className="font-mono font-bold">
                {Math.floor(recordingSeconds / 60)}:
                {recordingSeconds % 60 < 10 ? '0' : ''}
                {recordingSeconds % 60}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={cancelAudioRecording}
                className="px-2.5 py-1 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-300 hover:text-white text-xs font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={stopAudioRecording}
                className="px-3 py-1 rounded-xl bg-rose-500 text-black text-xs font-bold cursor-pointer hover:bg-rose-400"
              >
                Enviar Áudio
              </button>
            </div>
          </div>
        )}

        {selectedDocument && !isRecordingAudio && (
          <div className="mx-3 mb-2 p-2 rounded-xl bg-zinc-900 border border-[#e5c484]/35 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-lg bg-[#e5c484]/15 border border-[#e5c484]/35 text-[#e5c484] flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-white truncate">
                  {selectedDocument.name}
                </p>
                <p className="text-[10px] text-[#b8a394]">{selectedDocument.sizeLabel}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRemoveDocument}
              className="p-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 hover:text-white cursor-pointer shrink-0"
              aria-label="Remover documento"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {selectedImagePreview && !isRecordingAudio && (
          <div className="mx-3 mb-2 p-2 rounded-xl bg-zinc-900 border border-[#e5c484]/35 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={selectedImagePreview}
                alt="Prévia"
                className="w-10 h-10 rounded-lg object-cover border border-zinc-800 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-white truncate">{selectedImageName}</p>
                <p className="text-[10px] text-[#b8a394]">{selectedImageSizeLabel}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRemoveImage}
              className="p-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 hover:text-white cursor-pointer shrink-0"
              aria-label="Remover anexo"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* COMPACT FIXED BOTTOM COMPOSER */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmitMessage();
          }}
          className="shrink-0 p-2.5 sm:p-3 border-t border-zinc-800/80 bg-zinc-950/90 flex items-center gap-1.5 sm:gap-2 relative"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleFileChange}
            className="hidden"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />
          <input
            ref={documentInputRef}
            type="file"
            accept=".pdf,.txt,.csv,.doc,.docx,application/pdf,text/plain,text/csv,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={handleDocumentChange}
            className="hidden"
          />

          {/* Clip Menu Button — ALL attachments & sharing functions */}
          <div className="relative shrink-0" ref={attachmentMenuRef}>
            <button
              type="button"
              onClick={() => {
                setAttachmentMenuOpen((prev) => !prev);
                setEmojiPickerOpen(false);
                setHeaderMenuOpen(false);
                setMobileContactsOpen(false);
                setThemePanelOpen(false);
              }}
              disabled={isUploadingImage || (viewerRole === 'professional' && !activeThread)}
              aria-expanded={attachmentMenuOpen}
              aria-label="Abrir opções de anexo e compartilhamento"
              title={isUploadingImage ? 'Enviando...' : 'Anexar e compartilhar'}
              className={`inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-xl border cursor-pointer disabled:opacity-40 shrink-0 transition-colors ${
                attachmentMenuOpen
                  ? 'bg-[#e5c484]/18 border-[#e5c484]/60 text-[#e5c484]'
                  : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-[#e5c484]'
              }`}
            >
              <Paperclip className="w-4 h-4" />
            </button>

            {attachmentMenuOpen && (
              <div className="absolute left-0 bottom-full mb-2 z-40">
                <ClipAttachmentMenu
                  isOpen={attachmentMenuOpen}
                  onClose={() => setAttachmentMenuOpen(false)}
                  disabled={viewerRole === 'professional' && !activeThread}
                  audioSupported={audioSupported}
                  geolocationSupported={geolocationSupported}
                  mediaUnavailableReason={
                    isSupabaseConfigured ? CHAT_MEDIA_STORAGE_LIMITATION : undefined
                  }
                  onSelectCamera={() => cameraInputRef.current?.click()}
                  onSelectGallery={() => fileInputRef.current?.click()}
                  onSelectDocument={() => documentInputRef.current?.click()}
                  onSelectAudio={() => {
                    void startAudioRecording();
                  }}
                  onSelectLocation={() => setShareModal('location')}
                  onSelectContact={() => setShareModal('contact')}
                  onSelectCalendar={() => setShareModal('calendar')}
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleToggleMic}
            disabled={viewerRole === 'professional' && !activeThread}
            className={`inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-xl border cursor-pointer disabled:opacity-40 shrink-0 ${
              isListening
                ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-[#e5c484]'
            }`}
            aria-label={isListening ? 'Parar captura de voz' : 'Ditar mensagem por voz'}
            title={isListening ? 'Parar captura de voz' : 'Ditar por voz'}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <div ref={emojiPickerRef} className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setEmojiPickerOpen((prev) => !prev);
                setAttachmentMenuOpen(false);
                setHeaderMenuOpen(false);
                setMobileContactsOpen(false);
                setThemePanelOpen(false);
              }}
              disabled={viewerRole === 'professional' && !activeThread}
              aria-expanded={emojiPickerOpen}
              aria-label="Abrir seletor de emojis e figurinhas"
              title="Emojis e figurinhas"
              className={`inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-xl border cursor-pointer disabled:opacity-40 shrink-0 transition-colors ${
                emojiPickerOpen
                  ? 'bg-[#e5c484]/18 border-[#e5c484]/60 text-[#e5c484]'
                  : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-[#e5c484]'
              }`}
            >
              <Smile className="w-4 h-4" />
            </button>

            {emojiPickerOpen && (
              <div className="absolute left-2 right-2 sm:left-auto sm:right-3 bottom-full mb-2 z-40 flex justify-end">
                <EmojiStickerPicker
                  isOpen={emojiPickerOpen}
                  onClose={() => setEmojiPickerOpen(false)}
                  onSelectEmoji={(emoji) => {
                    const current = inputText;
                    const rawStart = cursorRangeRef.current.start ?? current.length;
                    const rawEnd = cursorRangeRef.current.end ?? current.length;
                    const start = Math.max(0, Math.min(rawStart, current.length));
                    const end = Math.max(start, Math.min(rawEnd, current.length));
                    const nextValue = `${current.slice(0, start)}${emoji}${current.slice(end)}`;
                    const nextPos = start + emoji.length;
                    setInputText(nextValue);
                    cursorRangeRef.current = { start: nextPos, end: nextPos };
                  }}
                />
              </div>
            )}
          </div>

          <input
            ref={textInputRef}
            type="text"
            value={inputText}
            onChange={(e) => {
              setInputText(e.target.value);
              cursorRangeRef.current = {
                start: e.target.selectionStart ?? e.target.value.length,
                end: e.target.selectionEnd ?? e.target.value.length,
              };
            }}
            onSelect={(e) => {
              const el = e.currentTarget;
              cursorRangeRef.current = {
                start: el.selectionStart ?? el.value.length,
                end: el.selectionEnd ?? el.value.length,
              };
            }}
            onClick={(e) => {
              const el = e.currentTarget;
              cursorRangeRef.current = {
                start: el.selectionStart ?? el.value.length,
                end: el.selectionEnd ?? el.value.length,
              };
            }}
            onKeyUp={(e) => {
              const el = e.currentTarget;
              cursorRangeRef.current = {
                start: el.selectionStart ?? el.value.length,
                end: el.selectionEnd ?? el.value.length,
              };
            }}
            onFocus={(e) => {
              const el = e.currentTarget;
              const start = Math.min(cursorRangeRef.current.start, el.value.length);
              const end = Math.min(cursorRangeRef.current.end, el.value.length);
              if (el.value.length > 0 && cursorRangeRef.current.start !== el.selectionStart) {
                try {
                  el.setSelectionRange(start, end);
                } catch {
                  // Ignore selection range errors
                }
              }
            }}
            disabled={viewerRole === 'professional' && !activeThread}
            placeholder={`Mensagem para ${counterpartInfo.name.split(' ')[0]}...`}
            className="flex-1 min-w-0 h-9 sm:h-10 bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 text-xs sm:text-[13px] text-zinc-100 placeholder-zinc-500 focus:border-[#e5c484] outline-none disabled:opacity-40"
          />

          <button
            type="submit"
            disabled={
              isUploadingImage ||
              isSendingMessage ||
              (viewerRole === 'professional' && !activeThread) ||
              (!inputText.trim() && !selectedImagePreview && !selectedDocument)
            }
            aria-label="Enviar mensagem"
            className="inline-flex items-center justify-center w-9 h-9 sm:w-auto sm:h-10 sm:px-4 gap-1.5 rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] hover:brightness-110 disabled:opacity-40 text-black text-xs font-semibold cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Enviar</span>
          </button>
        </form>
      </div>

      {/* PIX PAYMENT MODAL */}
      {pixModalOpen && pixSettings && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setPixModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-zinc-950 border border-[#e5c484]/40 rounded-3xl w-full max-w-md p-5 relative max-h-[90dvh] overflow-y-auto space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-serif text-base text-[#e5c484] flex items-center gap-2">
                <PixBrandIcon className="w-4 h-4" />
                <span>Pagamento via Pix</span>
              </h3>
              <button
                type="button"
                onClick={() => setPixModalOpen(false)}
                aria-label="Fechar pagamento Pix"
                className="p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <PixPaymentCard
              pixSettings={pixSettings}
              whatsappSettings={whatsappSettings}
              compact
            />
          </div>
        </div>
      )}

      {/* PERMISSIONED SHARE MODALS (LOCATION / CONTACT / CALENDAR) */}
      <ChatShareModals
        activeModal={shareModal}
        onClose={() => setShareModal(null)}
        professionals={professionals}
        appointments={appointments}
        onShareLocation={handleShareLocation}
        onShareContact={handleShareContact}
        onShareCalendarEvent={handleShareCalendarEvent}
      />

      {/* 3-DOT SETTINGS & MANAGEMENT MODALS */}
      <ChatSettingsModals
        activeModal={settingsModal}
        onClose={() => setSettingsModal(null)}
        chatTitle={counterpartInfo.name}
        preferences={chatPreferences}
        onUpdatePreferences={handleUpdatePreferences}
        onResetLocalPreferences={handleResetLocalPreferences}
        historyEntries={historyEntries}
        hasHiddenHistory={hiddenCutoff > 0}
        onRestoreClearedHistory={() => {
          setHiddenBeforeIndexByThread((prev) => ({
            ...prev,
            [activeThreadKey]: 0,
          }));
        }}
        clearConfirmDescription="Ao confirmar, as mensagens exibidas nesta janela serão ocultadas da tela atual sem apagar os registros salvos com segurança no servidor."
        onConfirmClearChat={() => {
          setHiddenBeforeIndexByThread((prev) => ({
            ...prev,
            [activeThreadKey]: allMessages.length,
          }));
        }}
      />
    </div>
  );
};

interface SpeechRecognitionResultAlternativeLike {
  transcript?: string;
}
interface SpeechRecognitionResultLike {
  [index: number]: SpeechRecognitionResultAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results?: { [index: number]: SpeechRecognitionResultLike };
}
interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
}
