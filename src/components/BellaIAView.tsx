import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Mic,
  MicOff,
  Camera,
  X,
  Users,
  Package,
  DollarSign,
  Sparkles,
  Calendar,
  HelpCircle,
  UserCheck,
  AlertCircle,
  Loader2,
  Trash2,
  MoreVertical,
  Palette,
  Settings,
  ChevronRight,
  ChevronDown,
  ShoppingBag,
  ArrowUpRight,
  Check,
  Eye,
  Clock,
  Play,
  Square,
  Image as ImageIcon,
  Paperclip,
  Smile,
  Bell,
  Lock,
  History,
  FileText,
  MapPin,
  BookUser,
  Download,
} from 'lucide-react';
import {
  Appointment,
  BellaContextualAction,
  BellaIntentType,
  BellaMessage,
  BellaStructuredCard,
  ChatCalendarAttachment,
  ChatContactAttachment,
  ChatLocationAttachment,
  ClientProfile,
  ImageAdjustment,
  PixSettings,
  ProfessionalProfile,
  StockItemDemo,
  VitrineItem,
  WhatsAppSettings,
} from '../types/salon';
import { BELLA_DEFAULT_AVATAR, INITIAL_BELLA_MESSAGES } from '../data/mockSalonData';
import { buildWhatsAppUrl } from '../utils/contactLinks';
import { buildBellaResponse, intentToArea } from '../utils/bellaIntent';
import { fetchSafeSupabaseCatalogImages } from '../utils/bellaCatalogSync';
import { AvatarWithFallback } from './AvatarWithFallback';
import { ImageWithFallback } from './ImageWithFallback';
import { PixBrandIcon, WhatsAppBrandIcon } from './icons/BrandIcons';
import { PixPaymentCard } from './payment/PixPaymentCard';
import { EmojiStickerPicker } from './chat/EmojiStickerPicker';
import { ClipAttachmentMenu } from './chat/ClipAttachmentMenu';
import { ActiveShareModalType, ChatShareModals } from './chat/ChatShareModals';
import {
  ActiveChatSettingsModal,
  ChatHistoryEntry,
  ChatPreferencesState,
  ChatSettingsModals,
  DEFAULT_CHAT_PREFERENCES,
} from './chat/ChatSettingsModals';

type BellaThemeId = 'classic-gold' | 'champagne-night' | 'velvet-nude';

interface BellaThemePreset {
  id: BellaThemeId;
  label: string;
  description: string;
  swatch: string;
  shellClass: string;
  headerClass: string;
  streamClass: string;
  bellaBubbleClass: string;
  userBubbleClass: string;
}

const BELLA_THEMES: BellaThemePreset[] = [
  {
    id: 'classic-gold',
    label: 'Preto & Ouro',
    description: 'Assinatura clássica do Salão da Lili',
    swatch: 'from-[#e5c484] to-[#9f7a38]',
    shellClass: 'bg-zinc-950/98 border-[#e5c484]/35',
    headerClass: 'bg-zinc-950/98 border-zinc-800/80',
    streamClass: 'bg-gradient-to-b from-zinc-950 via-zinc-950/95 to-black',
    bellaBubbleClass: 'bg-zinc-900/90 border-zinc-800/90 text-zinc-100',
    userBubbleClass: 'bg-[#e5c484]/16 border-[#e5c484]/40 text-zinc-100',
  },
  {
    id: 'champagne-night',
    label: 'Champagne Noturno',
    description: 'Contraste suave com realce champagne',
    swatch: 'from-[#f3dfb6] to-[#c7a56a]',
    shellClass: 'bg-[#110f0d]/98 border-[#f0d8a3]/40',
    headerClass: 'bg-[#14110e]/98 border-[#e5c484]/25',
    streamClass: 'bg-gradient-to-b from-[#12100d] via-[#0d0b09] to-black',
    bellaBubbleClass: 'bg-[#1b1713]/90 border-[#e5c484]/25 text-zinc-100',
    userBubbleClass: 'bg-[#f0d8a3]/18 border-[#f0d8a3]/45 text-zinc-100',
  },
  {
    id: 'velvet-nude',
    label: 'Nude Veludo',
    description: 'Tons quentes nude e dourado acetinado',
    swatch: 'from-[#dfb8a2] to-[#b98d73]',
    shellClass: 'bg-[#14100f]/98 border-[#d8b89b]/40',
    headerClass: 'bg-[#171210]/98 border-[#d8b89b]/25',
    streamClass: 'bg-gradient-to-b from-[#151110] via-[#0f0c0b] to-black',
    bellaBubbleClass: 'bg-[#1e1816]/90 border-[#d8b89b]/25 text-zinc-100',
    userBubbleClass: 'bg-[#d8b89b]/20 border-[#d8b89b]/45 text-zinc-100',
  },
];

const BELLA_THEME_STORAGE_KEY = 'salao_lili_bella_theme';
const BELLA_PREFS_STORAGE_KEY = 'salao_lili_bella_prefs';

const INITIAL_STARTERS: Record<'public' | 'client' | 'admin', string[]> = {
  public: ['Produtos Home Care', 'Serviços e valores', 'Horários de atendimento'],
  client: ['Produtos Home Care', 'Serviços e valores', 'Meus agendamentos'],
  admin: ['Produtos da vitrine', 'Agenda de hoje', 'Itens em estoque'],
};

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

function formatNowTime(): string {
  const now = new Date();
  return now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function getInitialTheme(): BellaThemeId {
  if (typeof window === 'undefined') return 'classic-gold';
  try {
    const saved = window.localStorage.getItem(BELLA_THEME_STORAGE_KEY);
    if (saved === 'classic-gold' || saved === 'champagne-night' || saved === 'velvet-nude') {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'classic-gold';
}

function getInitialPreferences(): ChatPreferencesState {
  if (typeof window === 'undefined') return DEFAULT_CHAT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(BELLA_PREFS_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_CHAT_PREFERENCES, ...(JSON.parse(raw) as Partial<ChatPreferencesState>) };
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_CHAT_PREFERENCES;
}

export interface BellaIAViewProps {
  mode?: 'public' | 'client' | 'admin';
  clientName?: string;
  bellaAvatarUrl?: string;
  bellaAvatarAdjustment?: ImageAdjustment;
  clients: ClientProfile[];
  professionals: ProfessionalProfile[];
  appointments: Appointment[];
  vitrineItems: VitrineItem[];
  stockItems: StockItemDemo[];
  pixSettings?: PixSettings;
  whatsappSettings?: WhatsAppSettings;
  prefilledPrompt?: string | null;
  onClearPrefilledPrompt?: () => void;
  onOpenClientPortal?: () => void;
  onOpenVitrine?: () => void;
  onOpenInfo?: () => void;
  onOpenAdminAvatarSettings?: () => void;
  messages?: BellaMessage[];
  onMessagesChange?: React.Dispatch<React.SetStateAction<BellaMessage[]>>;
  draftText?: string;
  onDraftChange?: (value: string) => void;
  onHandoffToDirectChat?: (params: {
    professionalId: string;
    professionalName: string;
    note: string;
  }) => void;
  onClose?: () => void;
}

export const BellaIAView: React.FC<BellaIAViewProps> = ({
  mode = 'admin',
  clientName,
  bellaAvatarUrl,
  bellaAvatarAdjustment,
  clients,
  professionals,
  appointments,
  vitrineItems,
  stockItems,
  pixSettings,
  whatsappSettings,
  prefilledPrompt,
  onClearPrefilledPrompt,
  onOpenClientPortal,
  onOpenVitrine,
  onOpenInfo,
  onOpenAdminAvatarSettings,
  messages: controlledMessages,
  onMessagesChange,
  draftText,
  onDraftChange,
  onHandoffToDirectChat,
  onClose,
}) => {
  const [resolvedCatalog, setResolvedCatalog] = useState<VitrineItem[]>(vitrineItems);
  const [localMessages, setLocalMessages] = useState<BellaMessage[]>(INITIAL_BELLA_MESSAGES);
  const messages = controlledMessages ?? localMessages;
  const setMessages: React.Dispatch<React.SetStateAction<BellaMessage[]>> =
    onMessagesChange ?? setLocalMessages;

  const [localInputText, setLocalInputText] = useState('');
  const inputText = draftText !== undefined ? draftText : localInputText;
  const setInputText = (value: string) => {
    if (onDraftChange) onDraftChange(value);
    else setLocalInputText(value);
  };

  const [isProcessing, setIsProcessing] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [otherSettingsOpen, setOtherSettingsOpen] = useState(false);
  const [themePanelOpen, setThemePanelOpen] = useState(false);
  const [activeThemeId, setActiveThemeId] = useState<BellaThemeId>(getInitialTheme);

  const [handoffModalOpen, setHandoffModalOpen] = useState(false);
  const [detailCard, setDetailCard] = useState<BellaStructuredCard | null>(null);
  const [catalogModalKind, setCatalogModalKind] = useState<'Produto' | 'Serviço' | null>(null);
  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [shareModal, setShareModal] = useState<ActiveShareModalType>(null);
  const [settingsModal, setSettingsModal] = useState<ActiveChatSettingsModal>(null);
  const [chatPreferences, setChatPreferences] = useState<ChatPreferencesState>(getInitialPreferences);

  // Audio recording state (MediaRecorder API)
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [stickerInfoNotice, setStickerInfoNotice] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingStartedAtRef = useRef<number>(0);

  // Audio playback state
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const activeAudioElementRef = useRef<HTMLAudioElement | null>(null);

  const [selectedImagePreview, setSelectedImagePreview] = useState<string | null>(null);
  const [selectedImageName, setSelectedImageName] = useState<string>('');
  const [selectedImageSizeLabel, setSelectedImageSizeLabel] = useState<string>('');
  const [selectedDocument, setSelectedDocument] = useState<{
    name: string;
    sizeLabel: string;
    mime: string;
    url: string;
  } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [handoffProfId, setHandoffProfId] = useState<string>(professionals[0]?.id ?? '');
  const [handoffNote, setHandoffNote] = useState('');

  const headerMenuRef = useRef<HTMLDivElement | null>(null);
  const attachmentMenuRef = useRef<HTMLDivElement | null>(null);
  const emojiPickerRef = useRef<HTMLDivElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const cursorRangeRef = useRef<{ start: number; end: number }>({
    start: (draftText ?? '').length,
    end: (draftText ?? '').length,
  });
  const chatContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const documentInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const processingTimeoutRef = useRef<number | null>(null);

  const activeTheme = useMemo(
    () => BELLA_THEMES.find((t) => t.id === activeThemeId) ?? BELLA_THEMES[0],
    [activeThemeId]
  );

  const effectiveBellaAvatar = bellaAvatarUrl?.trim() || BELLA_DEFAULT_AVATAR;
  const effectiveBellaAdjustment = bellaAvatarAdjustment ?? { position: 'top', fit: 'cover' };

  const whatsappUrl =
    whatsappSettings?.enabled && whatsappSettings.phoneNumber
      ? buildWhatsAppUrl(whatsappSettings.phoneNumber, whatsappSettings.defaultMessage)
      : null;

  useEffect(() => {
    let active = true;
    setResolvedCatalog(vitrineItems);
    void fetchSafeSupabaseCatalogImages(vitrineItems).then((merged) => {
      if (active) setResolvedCatalog(merged);
    });
    return () => {
      active = false;
    };
  }, [vitrineItems]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, isProcessing]);

  useEffect(() => {
    return () => {
      if (processingTimeoutRef.current) {
        window.clearTimeout(processingTimeoutRef.current);
      }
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
      if (shareModal) {
        setShareModal(null);
      } else if (settingsModal) {
        setSettingsModal(null);
      } else if (detailCard) {
        setDetailCard(null);
      } else if (catalogModalKind) {
        setCatalogModalKind(null);
      } else if (handoffModalOpen) {
        setHandoffModalOpen(false);
      } else if (themePanelOpen) {
        setThemePanelOpen(false);
      } else if (headerMenuOpen) {
        setHeaderMenuOpen(false);
      } else if (attachmentMenuOpen) {
        setAttachmentMenuOpen(false);
      } else if (emojiPickerOpen) {
        setEmojiPickerOpen(false);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      if (headerMenuOpen && headerMenuRef.current && !headerMenuRef.current.contains(target)) {
        setHeaderMenuOpen(false);
      }
      if (attachmentMenuOpen && attachmentMenuRef.current && !attachmentMenuRef.current.contains(target)) {
        setAttachmentMenuOpen(false);
      }
      if (emojiPickerOpen && emojiPickerRef.current && !emojiPickerRef.current.contains(target)) {
        setEmojiPickerOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [
    headerMenuOpen,
    attachmentMenuOpen,
    emojiPickerOpen,
    handoffModalOpen,
    themePanelOpen,
    detailCard,
    catalogModalKind,
    shareModal,
    settingsModal,
  ]);

  useEffect(() => {
    if (prefilledPrompt) {
      setInputText(prefilledPrompt);
      cursorRangeRef.current = {
        start: prefilledPrompt.length,
        end: prefilledPrompt.length,
      };
      onClearPrefilledPrompt?.();
    }
  }, [prefilledPrompt, onClearPrefilledPrompt]);

  const handleSelectTheme = (themeId: BellaThemeId) => {
    setActiveThemeId(themeId);
    try {
      window.localStorage.setItem(BELLA_THEME_STORAGE_KEY, themeId);
    } catch {
      // Ignore storage errors
    }
  };

  const handleUpdatePreferences = (patch: Partial<ChatPreferencesState>) => {
    setChatPreferences((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(BELLA_PREFS_STORAGE_KEY, JSON.stringify(next));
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
      window.localStorage.removeItem(BELLA_PREFS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const submitMessage = (customPrompt?: string, explicitIntent?: BellaIntentType) => {
    const trimmed = (customPrompt ?? inputText).trim();
    const hasImage = Boolean(selectedImagePreview);
    const hasDocument = Boolean(selectedDocument);

    if (!trimmed && !hasImage && !hasDocument) return;
    if (isProcessing) return;

    const fallbackText = hasImage
      ? 'Imagem enviada para atendimento.'
      : hasDocument
      ? `Documento enviado: ${selectedDocument?.name ?? 'arquivo'}`
      : '';

    const userMessage: BellaMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: trimmed || fallbackText,
      timestamp: formatNowTime(),
      area: explicitIntent ? intentToArea(explicitIntent) : undefined,
      imagePreview: selectedImagePreview ?? undefined,
      imageName: selectedImageName || undefined,
      documentName: selectedDocument?.name,
      documentSizeLabel: selectedDocument?.sizeLabel,
      documentMime: selectedDocument?.mime,
      documentUrl: selectedDocument?.url,
    };

    setMessages((prev) => [...prev, userMessage]);
    if (!customPrompt) {
      setInputText('');
      cursorRangeRef.current = { start: 0, end: 0 };
    }
    setEmojiPickerOpen(false);

    setSelectedImagePreview(null);
    setSelectedImageName('');
    setSelectedImageSizeLabel('');
    setSelectedDocument(null);
    setUploadError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (documentInputRef.current) documentInputRef.current.value = '';

    setIsProcessing(true);
    processingTimeoutRef.current = window.setTimeout(() => {
      if (hasDocument && !trimmed && !hasImage) {
        const bellaDocReply: BellaMessage = {
          id: `b-doc-${Date.now()}`,
          sender: 'bella',
          text: `Recebi o documento "${userMessage.documentName}". Se quiser, me diga qual dúvida ou serviço você gostaria de verificar com este arquivo.`,
          timestamp: formatNowTime(),
        };
        setMessages((prev) => [...prev, bellaDocReply]);
        setIsProcessing(false);
        return;
      }

      const responsePayload = buildBellaResponse({
        promptText: userMessage.text,
        explicitIntent,
        mode,
        clientName,
        clients,
        professionals,
        appointments,
        vitrineItems: resolvedCatalog,
        stockItems,
        pixSettings,
        whatsappSettings,
        hasAttachedImage: hasImage,
      });

      const bellaReply: BellaMessage = {
        id: `b-${Date.now()}`,
        sender: 'bella',
        timestamp: formatNowTime(),
        ...responsePayload,
      };
      setMessages((prev) => [...prev, bellaReply]);
      setIsProcessing(false);
    }, 260);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    setAttachmentMenuOpen(false);
    const file = e.target.files?.[0];
    if (!file) return;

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

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSelectedImagePreview(reader.result);
        setSelectedImageName(file.name);
        const kb = Math.max(1, Math.round(file.size / 1024));
        setSelectedImageSizeLabel(kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`);
      } else {
        setUploadError('Não foi possível ler a imagem.');
      }
      e.target.value = '';
    };
    reader.onerror = () => {
      setUploadError('Erro ao carregar a imagem.');
      e.target.value = '';
    };
    reader.readAsDataURL(file);
  };

  const handleDocumentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    setAttachmentMenuOpen(false);
    const file = e.target.files?.[0];
    if (!file) return;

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
    const objectUrl = URL.createObjectURL(file);
    setSelectedDocument({
      name: file.name,
      sizeLabel,
      mime: file.type || 'application/octet-stream',
      url: objectUrl,
    });
    e.target.value = '';
  };

  const handleRemoveSelectedImage = () => {
    setSelectedImagePreview(null);
    setSelectedImageName('');
    setSelectedImageSizeLabel('');
    setUploadError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const handleRemoveSelectedDocument = (revokeUrl = true) => {
    if (revokeUrl && selectedDocument?.url) {
      try {
        URL.revokeObjectURL(selectedDocument.url);
      } catch {
        // Ignore revoke errors
      }
    }
    setSelectedDocument(null);
    setUploadError(null);
    if (documentInputRef.current) documentInputRef.current.value = '';
  };

  const handleSendLocationAttachment = (location: ChatLocationAttachment) => {
    const userMsg: BellaMessage = {
      id: `u-loc-${Date.now()}`,
      sender: 'user',
      text: location.label
        ? `Localização compartilhada: ${location.label}`
        : 'Localização atual compartilhada.',
      timestamp: formatNowTime(),
      locationData: location,
    };
    const bellaMsg: BellaMessage = {
      id: `b-loc-${Date.now() + 1}`,
      sender: 'bella',
      text: 'Recebi sua localização autorizada! Se precisar de orientações para chegar ao Salão da Lili ou confirmar seu horário, estou por aqui.',
      timestamp: formatNowTime(),
    };
    setMessages((prev) => [...prev, userMsg, bellaMsg]);
  };

  const handleSendContactAttachment = (contact: ChatContactAttachment) => {
    const userMsg: BellaMessage = {
      id: `u-cnt-${Date.now()}`,
      sender: 'user',
      text: `Contato compartilhado: ${contact.name}${contact.phone ? ` (${contact.phone})` : ''}`,
      timestamp: formatNowTime(),
      contactData: contact,
    };
    const bellaMsg: BellaMessage = {
      id: `b-cnt-${Date.now() + 1}`,
      sender: 'bella',
      text: `Contato de ${contact.name} recebido com sua autorização.`,
      timestamp: formatNowTime(),
    };
    setMessages((prev) => [...prev, userMsg, bellaMsg]);
  };

  const handleSendCalendarAttachment = (event: ChatCalendarAttachment) => {
    const userMsg: BellaMessage = {
      id: `u-cal-${Date.now()}`,
      sender: 'user',
      text: `Evento compartilhado: ${event.title} (${event.date} às ${event.time})`,
      timestamp: formatNowTime(),
      calendarEventData: event,
    };
    const bellaMsg: BellaMessage = {
      id: `b-cal-${Date.now() + 1}`,
      sender: 'bella',
      text: `Evento "${event.title}" registrado na conversa. Posso ajudar com valores, preparo pré-atendimento ou pagamento via Pix se desejar.`,
      timestamp: formatNowTime(),
    };
    setMessages((prev) => [...prev, userMsg, bellaMsg]);
  };

  // Real browser MediaRecorder audio recording implementation (cross-browser MIME & accurate timer)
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

      mediaRecorder.onstop = () => {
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

        const userAudioMessage: BellaMessage = {
          id: `u-audio-${Date.now()}`,
          sender: 'user',
          text: 'Mensagem de voz gravada.',
          timestamp: formatNowTime(),
          isAudio: true,
          audioUrl,
          audioDuration: durationFormatted,
        };

        setMessages((prev) => [...prev, userAudioMessage]);
        setIsProcessing(true);

        processingTimeoutRef.current = window.setTimeout(() => {
          const bellaAudioReply: BellaMessage = {
            id: `b-audio-reply-${Date.now()}`,
            sender: 'bella',
            text: 'Recebi seu áudio com carinho! Como posso ajudar você no Salão da Lili?',
            timestamp: formatNowTime(),
          };
          setMessages((prev) => [...prev, bellaAudioReply]);
          setIsProcessing(false);
        }, 800);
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
    audio.onended = () => {
      setPlayingAudioId(null);
    };
    audio.onerror = () => {
      setPlayingAudioId(null);
    };
    void audio.play().catch(() => setPlayingAudioId(null));
  };

  const handleHandoffToProfessional = (e: React.FormEvent) => {
    e.preventDefault();
    const prof = professionals.find((p) => p.id === handoffProfId) ?? professionals[0];
    if (!prof) return;

    const noteText = handoffNote.trim()
      ? `Observação: "${handoffNote.trim()}".`
      : 'Solicitação de atendimento direto pela recepção.';

    const userMsg: BellaMessage = {
      id: `u-ho-${Date.now()}`,
      sender: 'user',
      text: `Encaminhar atendimento para ${prof.name}. ${noteText}`,
      timestamp: formatNowTime(),
      area: 'encaminhar',
      intent: 'whatsapp',
    };

    const bellaMsg: BellaMessage = {
      id: `b-ho-${Date.now() + 1}`,
      sender: 'bella',
      text: `Solicitação direcionada para ${prof.name}.`,
      blocks: [
        `Direcionei seu atendimento para ${prof.name} (${prof.role}).`,
        `Disponibilidade informada: ${prof.workHoursSummary}.`,
      ],
      timestamp: formatNowTime(),
      area: 'encaminhar',
      intent: 'whatsapp',
      cards: [
        {
          kind: 'Info',
          label: prof.name,
          value: prof.status,
          detail: `${prof.role} · ${prof.workHoursSummary}`,
          image: prof.avatar,
        },
      ],
    };

    onHandoffToDirectChat?.({
      professionalId: prof.id,
      professionalName: prof.name,
      note: handoffNote.trim() || 'Solicitação de atendimento direto pela recepção.',
    });

    setMessages((prev) => [...prev, userMsg, bellaMsg]);
    setHandoffNote('');
    setHandoffModalOpen(false);
  };

  const handleResetChat = () => {
    setMessages(INITIAL_BELLA_MESSAGES);
    setUploadError(null);
    setStickerInfoNotice(null);
    setHeaderMenuOpen(false);
    setOtherSettingsOpen(false);
    handleRemoveSelectedImage();
    handleRemoveSelectedDocument(false);
  };

  const historyEntries = useMemo<ChatHistoryEntry[]>(() => {
    return messages.map((msg) => {
      const attachmentParts: string[] = [];
      if (msg.imageName) attachmentParts.push(`Imagem: ${msg.imageName}`);
      if (msg.documentName) attachmentParts.push(`Documento: ${msg.documentName}`);
      if (msg.isAudio) attachmentParts.push(`Áudio (${msg.audioDuration || '0:05'})`);
      if (msg.locationData) attachmentParts.push('Localização compartilhada');
      if (msg.contactData) attachmentParts.push(`Contato: ${msg.contactData.name}`);
      if (msg.calendarEventData) attachmentParts.push(`Evento: ${msg.calendarEventData.title}`);
      return {
        id: msg.id,
        senderLabel: msg.sender === 'user' ? 'Você' : 'Bella',
        text: msg.blocks && msg.blocks.length > 0 ? msg.blocks.join(' ') : msg.text,
        timestamp: msg.timestamp,
        attachmentLabel: attachmentParts.length > 0 ? attachmentParts.join(' · ') : undefined,
      };
    });
  }, [messages]);

  const handleContextualAction = (action: BellaContextualAction) => {
    switch (action.id) {
      case 'pix':
        submitMessage('Quero pagar via Pix', 'pix');
        break;
      case 'catalog-products':
        submitMessage('Mostrar produtos disponíveis', 'products');
        break;
      case 'catalog-services':
        submitMessage('Mostrar serviços do salão', 'services');
        break;
      case 'schedule-portal':
        onOpenClientPortal?.();
        break;
      case 'vitrine':
        if (onOpenVitrine) onOpenVitrine();
        else setCatalogModalKind('Produto');
        break;
      case 'handoff':
        setHandoffModalOpen(true);
        break;
      default:
        break;
    }
  };

  const modalCatalogItems = useMemo(() => {
    if (!catalogModalKind) return [];
    return resolvedCatalog.filter((item) => item.kind === catalogModalKind);
  }, [catalogModalKind, resolvedCatalog]);

  const isFreshConversation = messages.length <= 1;
  const starterPrompts = INITIAL_STARTERS[mode];

  return (
    <div className="w-full px-1 sm:px-3 flex justify-center">
      <div
        ref={chatContainerRef}
        className={`w-full max-w-[540px] md:max-w-[660px] ${activeTheme.shellClass} border rounded-3xl overflow-hidden flex flex-col h-[min(600px,calc(100dvh-8.5rem))] sm:h-[min(630px,calc(100dvh-9.5rem))] min-h-[280px] sm:min-h-[360px] shadow-2xl shadow-black/80 relative transition-colors`}
      >
        {/* CHAT HEADER: AVATAR, ONLINE, NAME, TITLE & 3-DOT MENU */}
        <header
          ref={headerMenuRef}
          className={`relative shrink-0 px-4 py-3 border-b ${activeTheme.headerClass} flex items-center justify-between gap-3 z-30`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <AvatarWithFallback
                src={effectiveBellaAvatar}
                alt="Bella"
                adjustment={effectiveBellaAdjustment}
                sizeClass="w-11 h-11"
                className="!rounded-full border-[#e5c484]/60 shadow-md"
              />
              {chatPreferences.showReadStatus && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-zinc-950 animate-pulse"
                />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-serif text-base text-[#e5c484] tracking-wide font-semibold truncate">
                  Bella
                </h2>
                {chatPreferences.showReadStatus && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400 shrink-0">
                    <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span>Online</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-[#b8a394] truncate">Assistente Virtual · Salão da Lili</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setHeaderMenuOpen((prev) => !prev);
                setOtherSettingsOpen(false);
                setThemePanelOpen(false);
                setAttachmentMenuOpen(false);
                setEmojiPickerOpen(false);
              }}
              aria-expanded={headerMenuOpen}
              aria-haspopup="menu"
              aria-label="Opções do chat Bella"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-zinc-900/90 hover:bg-zinc-800 border border-[#e5c484]/35 text-[#e5c484] transition-colors cursor-pointer shrink-0 shadow-sm"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>

          {/* CUSTOM 3-DOT MENU — EXCLUSIVELY SETTINGS & MANAGEMENT */}
          {headerMenuOpen && (
            <div
              role="menu"
              aria-label="Configurações e gerenciamento da Bella"
              className="absolute right-3 top-full mt-2 w-72 max-w-[calc(100vw-2rem)] max-h-[min(420px,62dvh)] overflow-y-auto bg-zinc-950/98 backdrop-blur-md border border-[#e5c484]/40 rounded-2xl shadow-2xl p-2 z-40 space-y-1"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setHeaderMenuOpen(false);
                  submitMessage('Quero pagar via Pix', 'pix');
                }}
                className="w-full text-left px-3 py-2.5 min-h-[42px] rounded-xl flex items-center gap-3 text-xs text-zinc-100 hover:bg-[#e5c484]/15 hover:text-[#e5c484] transition-colors cursor-pointer"
              >
                <PixBrandIcon className="w-4 h-4 text-[#e5c484] shrink-0" />
                <span className="font-medium">Pagamento via Pix</span>
              </button>

              {whatsappUrl ? (
                <a
                  role="menuitem"
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setHeaderMenuOpen(false)}
                  className="w-full text-left px-3 py-2.5 min-h-[42px] rounded-xl flex items-center justify-between gap-3 text-xs text-zinc-100 hover:bg-[#25D366]/15 hover:text-[#4ade80] transition-colors"
                >
                  <span className="flex items-center gap-3">
                    <WhatsAppBrandIcon className="w-4 h-4 text-[#4ade80] shrink-0" />
                    <span className="font-medium">Falar pelo WhatsApp</span>
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-70" />
                </a>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    submitMessage('Quero falar com o atendimento do salão', 'whatsapp');
                  }}
                  className="w-full text-left px-3 py-2.5 min-h-[42px] rounded-xl flex items-center gap-3 text-xs text-zinc-100 hover:bg-zinc-900 transition-colors cursor-pointer"
                >
                  <WhatsAppBrandIcon className="w-4 h-4 text-[#4ade80] shrink-0" />
                  <span className="font-medium">Falar pelo WhatsApp</span>
                </button>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setHeaderMenuOpen(false);
                  setThemePanelOpen(true);
                }}
                className="w-full text-left px-3 py-2.5 min-h-[42px] rounded-xl flex items-center justify-between gap-3 text-xs text-zinc-100 hover:bg-zinc-900 transition-colors cursor-pointer"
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
                className="w-full text-left px-3 py-2.5 min-h-[42px] rounded-xl flex items-center gap-3 text-xs text-zinc-100 hover:bg-zinc-900 transition-colors cursor-pointer"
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
                className="w-full text-left px-3 py-2.5 min-h-[42px] rounded-xl flex items-center gap-3 text-xs text-zinc-100 hover:bg-zinc-900 transition-colors cursor-pointer"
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
                className="w-full text-left px-3 py-2.5 min-h-[42px] rounded-xl flex items-center justify-between gap-3 text-xs text-zinc-100 hover:bg-zinc-900 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <History className="w-4 h-4 text-[#e5c484] shrink-0" />
                  <span className="font-medium">Histórico de conversas</span>
                </span>
                <span className="text-[10px] text-[#b8a394] tabular-nums">{messages.length}</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setHeaderMenuOpen(false);
                  setSettingsModal('clear-confirm');
                }}
                className="w-full text-left px-3 py-2.5 min-h-[42px] rounded-xl flex items-center gap-3 text-xs text-zinc-100 hover:bg-rose-500/10 hover:text-rose-200 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4 text-[#e5c484] shrink-0" />
                <span className="font-medium">Limpar conversa</span>
              </button>

              <div className="pt-1 mt-1 border-t border-zinc-800/80">
                <button
                  type="button"
                  onClick={() => setOtherSettingsOpen((prev) => !prev)}
                  aria-expanded={otherSettingsOpen}
                  className="w-full text-left px-3 py-2.5 min-h-[42px] rounded-xl flex items-center justify-between gap-2 text-xs text-[#dfd0c3] hover:bg-zinc-900 transition-colors cursor-pointer"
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
                    <button
                      type="button"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        setCatalogModalKind('Produto');
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg flex items-center gap-2.5 text-[11px] text-zinc-300 hover:bg-zinc-900 hover:text-[#e5c484] cursor-pointer"
                    >
                      <Package className="w-3.5 h-3.5 text-[#e5c484]" />
                      <span>Ver catálogo completo de produtos</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        setCatalogModalKind('Serviço');
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg flex items-center gap-2.5 text-[11px] text-zinc-300 hover:bg-zinc-900 hover:text-[#e5c484] cursor-pointer"
                    >
                      <DollarSign className="w-3.5 h-3.5 text-[#e5c484]" />
                      <span>Ver todos os serviços e preços</span>
                    </button>

                    {mode !== 'public' && professionals.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setHeaderMenuOpen(false);
                          setHandoffModalOpen(true);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg flex items-center gap-2.5 text-[11px] text-zinc-300 hover:bg-zinc-900 hover:text-[#e5c484] cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5 text-[#e5c484]" />
                        <span>Encaminhar para profissional</span>
                      </button>
                    )}

                    {mode === 'admin' && onOpenAdminAvatarSettings && (
                      <button
                        type="button"
                        onClick={() => {
                          setHeaderMenuOpen(false);
                          onOpenAdminAvatarSettings();
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg flex items-center gap-2.5 text-[11px] text-zinc-300 hover:bg-zinc-900 hover:text-[#e5c484] cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#e5c484]" />
                        <span>Configurar avatar da Bella (ADM)</span>
                      </button>
                    )}

                    {onOpenClientPortal && (
                      <button
                        type="button"
                        onClick={() => {
                          setHeaderMenuOpen(false);
                          onOpenClientPortal();
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg flex items-center gap-2.5 text-[11px] text-zinc-300 hover:bg-zinc-900 hover:text-[#e5c484] cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5 text-[#e5c484]" />
                        <span>Portal do Cliente</span>
                      </button>
                    )}

                    {onOpenInfo && (
                      <button
                        type="button"
                        onClick={() => {
                          setHeaderMenuOpen(false);
                          onOpenInfo();
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg flex items-center gap-2.5 text-[11px] text-zinc-300 hover:bg-zinc-900 hover:text-[#e5c484] cursor-pointer"
                      >
                        <HelpCircle className="w-3.5 h-3.5 text-[#e5c484]" />
                        <span>Informações do salão</span>
                      </button>
                    )}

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
                        <span>Sair da conversa</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </header>

        {/* INLINE THEME CUSTOMIZATION DRAWER */}
        {themePanelOpen && (
          <div className="shrink-0 px-4 py-3 border-b border-[#e5c484]/30 bg-zinc-950/98 space-y-2.5 z-20">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette className="w-3.5 h-3.5 text-[#e5c484]" />
                <span className="text-xs font-semibold text-white">Tema do Chat Bella</span>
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
              {BELLA_THEMES.map((theme) => {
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

        {/* SCROLLABLE MESSAGES STREAM */}
        <div className={`flex-1 overflow-y-auto px-3.5 sm:px-5 py-4 space-y-4 ${activeTheme.streamClass}`}>
          {messages.map((msg) => {
            const isUser = msg.sender === 'user';
            const paragraphs =
              msg.blocks && msg.blocks.length > 0 ? msg.blocks : [msg.text];

            return (
              <div
                key={msg.id}
                className={`flex items-end gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <AvatarWithFallback
                    src={effectiveBellaAvatar}
                    alt="Bella"
                    adjustment={effectiveBellaAdjustment}
                    sizeClass="w-8 h-8"
                    className="!rounded-full border-[#e5c484]/50 mb-0.5 shrink-0"
                  />
                )}

                <div
                  className={`max-w-[86%] sm:max-w-[82%] rounded-2xl px-3.5 py-3 space-y-2.5 border ${
                    isUser
                      ? `${activeTheme.userBubbleClass} rounded-br-sm`
                      : `${activeTheme.bellaBubbleClass} rounded-bl-sm`
                  }`}
                >
                  {/* Image attachment inside message */}
                  {msg.imagePreview && (
                    <div className="rounded-xl overflow-hidden border border-[#e5c484]/35 bg-black/60 max-w-[220px]">
                      <img
                        src={msg.imagePreview}
                        alt={msg.imageName || 'Imagem enviada'}
                        className="w-full max-h-40 object-cover"
                      />
                    </div>
                  )}

                  {/* Audio message playback inside message */}
                  {msg.isAudio && msg.audioUrl && (
                    <div className="flex items-center gap-3 py-1 px-2 rounded-xl bg-black/40 border border-[#e5c484]/30 min-w-[190px]">
                      <button
                        type="button"
                        onClick={() => playAudioMessage(msg.id, msg.audioUrl)}
                        aria-label={playingAudioId === msg.id ? 'Pausar áudio' : 'Reproduzir áudio'}
                        className="w-9 h-9 rounded-full bg-[#e5c484] text-black flex items-center justify-center shrink-0 hover:scale-105 transition-transform cursor-pointer shadow-md"
                      >
                        {playingAudioId === msg.id ? (
                          <Square className="w-4 h-4 fill-current" />
                        ) : (
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        )}
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between text-[11px] text-[#e5c484] font-medium">
                          <span>{playingAudioId === msg.id ? 'Reproduzindo...' : 'Mensagem de voz'}</span>
                          <span className="font-mono">{msg.audioDuration || '0:05'}</span>
                        </div>
                        <div className="w-full h-1.5 bg-zinc-800 rounded-full mt-1.5 overflow-hidden">
                          <div
                            className={`h-full bg-gradient-to-r from-[#e5c484] to-amber-300 transition-all ${
                              playingAudioId === msg.id ? 'w-full animate-pulse' : 'w-1/3'
                            }`}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Document attachment inside message */}
                  {msg.documentName && (
                    <div className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-black/45 border border-[#e5c484]/35">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-[#e5c484]/15 border border-[#e5c484]/35 text-[#e5c484] flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-white truncate">
                            {msg.documentName}
                          </p>
                          <p className="text-[10px] text-[#b8a394]">
                            {msg.documentSizeLabel || 'Documento anexado'}
                          </p>
                        </div>
                      </div>
                      {msg.documentUrl && (
                        <a
                          href={msg.documentUrl}
                          download={msg.documentName}
                          aria-label={`Baixar ${msg.documentName}`}
                          className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/30 text-[#e5c484] shrink-0"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  )}

                  {/* Location attachment inside message */}
                  {msg.locationData && (
                    <div className="p-2.5 rounded-xl bg-black/45 border border-[#e5c484]/35 space-y-1.5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#e5c484]">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {msg.locationData.label || 'Localização compartilhada'}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-300 font-mono">
                        Lat {msg.locationData.lat} · Lng {msg.locationData.lng}
                      </p>
                      {msg.locationData.mapUrl && (
                        <a
                          href={msg.locationData.mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#e5c484] hover:underline"
                        >
                          <span>Abrir no mapa</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}

                  {/* Contact attachment inside message */}
                  {msg.contactData && (
                    <div className="p-2.5 rounded-xl bg-black/45 border border-[#e5c484]/35 space-y-1">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#e5c484]">
                        <BookUser className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{msg.contactData.name}</span>
                      </div>
                      {msg.contactData.role && (
                        <p className="text-[10px] text-[#b8a394]">{msg.contactData.role}</p>
                      )}
                      {msg.contactData.phone && (
                        <p className="text-[11px] text-zinc-200">{msg.contactData.phone}</p>
                      )}
                      {msg.contactData.email && (
                        <p className="text-[11px] text-zinc-400 truncate">
                          {msg.contactData.email}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Calendar event attachment inside message */}
                  {msg.calendarEventData && (
                    <div className="p-2.5 rounded-xl bg-black/45 border border-[#e5c484]/35 space-y-1">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#e5c484]">
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{msg.calendarEventData.title}</span>
                      </div>
                      <p className="text-[11px] text-zinc-200">
                        {msg.calendarEventData.date} às {msg.calendarEventData.time}
                      </p>
                      {msg.calendarEventData.professional && (
                        <p className="text-[10px] text-[#b8a394]">
                          Especialista: {msg.calendarEventData.professional}
                        </p>
                      )}
                      {msg.calendarEventData.notes && (
                        <p className="text-[10px] text-zinc-400">
                          {msg.calendarEventData.notes}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Text paragraphs */}
                  {!msg.isAudio && (
                    <div className="space-y-1.5">
                      {paragraphs.map((paragraph, pIdx) => (
                        <p
                          key={pIdx}
                          className="text-[13px] leading-relaxed break-words text-zinc-100"
                        >
                          {paragraph}
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Product / Service Cards */}
                  {msg.cards && msg.cards.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
                      {msg.cards.map((card, idx) => {
                        const isCatalogItem =
                          card.kind === 'Produto' || card.kind === 'Serviço';
                        return (
                          <article
                            key={card.id ?? `${card.label}-${idx}`}
                            className="rounded-xl bg-zinc-950/90 border border-[#e5c484]/25 overflow-hidden flex flex-col justify-between shadow-sm"
                          >
                            {isCatalogItem && (
                              <div className="aspect-[4/3] w-full bg-black overflow-hidden relative">
                                <ImageWithFallback
                                  src={card.image}
                                  alt={card.label}
                                  fallbackTitle={card.label}
                                  adjustment={card.imageAdjustment}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            )}

                            <div className="p-3 space-y-1.5 flex-1 flex flex-col justify-between">
                              <div className="space-y-1">
                                {(card.brand || card.category) && (
                                  <p className="text-[10px] uppercase tracking-wider text-[#b8a394] truncate">
                                    {[card.brand, card.category].filter(Boolean).join(' · ')}
                                  </p>
                                )}
                                <div className="flex items-start justify-between gap-2">
                                  <h4 className="font-serif text-xs sm:text-[13px] text-white leading-snug line-clamp-2">
                                    {card.label}
                                  </h4>
                                  <span className="text-xs font-mono font-semibold text-[#e5c484] tabular-nums shrink-0">
                                    {card.value}
                                  </span>
                                </div>
                                {card.detail && (
                                  <p className="text-[11px] text-zinc-400 leading-snug line-clamp-2">
                                    {card.detail}
                                  </p>
                                )}
                              </div>

                              {isCatalogItem && (
                                <button
                                  type="button"
                                  onClick={() => setDetailCard(card)}
                                  className="mt-2 w-full min-h-[34px] px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/30 text-[11px] font-medium text-[#e5c484] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Ver detalhes</span>
                                </button>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}

                  {/* "Ver mais" paginated button */}
                  {msg.showMoreKind && (
                    <button
                      type="button"
                      onClick={() => setCatalogModalKind(msg.showMoreKind!)}
                      className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-900 border border-[#e5c484]/35 text-xs font-medium text-[#e5c484] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <span>
                        {msg.showMoreKind === 'Produto'
                          ? `Ver mais produtos (${msg.totalMatchingCount ?? resolvedCatalog.length})`
                          : `Ver mais serviços (${msg.totalMatchingCount ?? resolvedCatalog.length})`}
                      </span>
                      <ChevronRight className="w-4 h-4 shrink-0" />
                    </button>
                  )}

                  {/* Contextual Pix Card */}
                  {msg.includePixCard && pixSettings && (
                    <div className="pt-0.5">
                      <PixPaymentCard
                        pixSettings={pixSettings}
                        whatsappSettings={whatsappSettings}
                        compact
                        onOpenSupport={
                          mode === 'public'
                            ? onOpenClientPortal
                            : () => setHandoffModalOpen(true)
                        }
                      />
                    </div>
                  )}

                  {/* Contextual Actions */}
                  {msg.contextualActions && msg.contextualActions.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-0.5">
                      {msg.contextualActions.map((action) => {
                        if (action.id === 'whatsapp' && whatsappUrl) {
                          return (
                            <a
                              key={action.id}
                              href={whatsappUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#25D366]/15 hover:bg-[#25D366]/25 border border-[#25D366]/50 text-xs font-semibold text-[#4ade80] inline-flex items-center gap-2 transition-colors"
                            >
                              <WhatsAppBrandIcon className="w-4 h-4 shrink-0" />
                              <span>{action.label}</span>
                            </a>
                          );
                        }
                        if (action.id === 'whatsapp' && !whatsappUrl) {
                          return null;
                        }
                        return (
                          <button
                            key={action.id}
                            type="button"
                            onClick={() => handleContextualAction(action)}
                            className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#e5c484]/14 hover:bg-[#e5c484]/22 border border-[#e5c484]/40 text-xs font-medium text-[#e5c484] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            {action.id === 'pix' && <PixBrandIcon className="w-3.5 h-3.5" />}
                            {action.id === 'vitrine' && <ShoppingBag className="w-3.5 h-3.5" />}
                            {action.id === 'schedule-portal' && <Calendar className="w-3.5 h-3.5" />}
                            {action.id === 'handoff' && <UserCheck className="w-3.5 h-3.5" />}
                            <span>{action.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3 text-[10px] text-zinc-400 pt-0.5">
                    <span className="truncate">{isUser ? 'Você' : 'Bella · Salão da Lili'}</span>
                    <span className="tabular-nums shrink-0">{msg.timestamp}</span>
                  </div>
                </div>
              </div>
            );
          })}

          {isProcessing && (
            <div className="flex items-center gap-2.5 text-xs text-[#e5c484]">
              <AvatarWithFallback
                src={effectiveBellaAvatar}
                alt="Bella"
                adjustment={effectiveBellaAdjustment}
                sizeClass="w-7 h-7"
                className="!rounded-full border-[#e5c484]/40"
              />
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Bella está respondendo...</span>
            </div>
          )}

          {/* Subtle topic starters ONLY on initial empty greeting */}
          {isFreshConversation && !isProcessing && (
            <div className="pt-1 flex flex-wrap gap-2">
              {starterPrompts.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => submitMessage(starter)}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-zinc-900/80 hover:bg-zinc-800 border border-[#e5c484]/25 hover:border-[#e5c484]/55 text-[11px] font-medium text-[#dfd0c3] hover:text-[#e5c484] transition-colors cursor-pointer"
                >
                  {starter}
                </button>
              ))}
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* NOTICES & PREVIEWS ABOVE COMPOSER */}
        {stickerInfoNotice && (
          <div className="mx-3.5 mb-2 px-3 py-2 rounded-xl bg-[#e5c484]/12 border border-[#e5c484]/35 flex items-center justify-between gap-2 text-xs text-[#f3dfb6] shrink-0">
            <span className="truncate">{stickerInfoNotice}</span>
            <button
              type="button"
              onClick={() => setStickerInfoNotice(null)}
              className="p-0.5 text-zinc-300 hover:text-white cursor-pointer"
              aria-label="Fechar aviso"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {uploadError && (
          <div className="mx-3.5 mb-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-2 text-xs text-rose-300 shrink-0">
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

        {/* AUDIO RECORDING ACTIVE BAR */}
        {isRecordingAudio && (
          <div className="mx-3.5 mb-2 px-3 py-2.5 rounded-2xl bg-zinc-900 border border-rose-500/50 flex items-center justify-between gap-3 shrink-0 animate-pulse">
            <div className="flex items-center gap-2.5 min-w-0 text-xs text-rose-300">
              <span className="w-3 h-3 rounded-full bg-rose-500 animate-ping" />
              <span className="font-semibold">Gravando áudio...</span>
              <span className="font-mono font-bold">
                {Math.floor(recordingSeconds / 60)}:
                {(recordingSeconds % 60) < 10 ? '0' : ''}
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

        {/* DOCUMENT PREVIEW BAR */}
        {selectedDocument && !isRecordingAudio && (
          <div className="mx-3.5 mb-2 p-2 rounded-xl bg-zinc-900 border border-[#e5c484]/40 flex items-center justify-between gap-2 shrink-0">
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
              onClick={() => handleRemoveSelectedDocument(true)}
              className="p-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 hover:text-white cursor-pointer shrink-0"
              aria-label="Remover documento"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* IMAGE PREVIEW BAR */}
        {selectedImagePreview && !isRecordingAudio && (
          <div className="mx-3.5 mb-2 p-2 rounded-xl bg-zinc-900 border border-[#e5c484]/40 flex items-center justify-between gap-2 shrink-0">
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
              onClick={handleRemoveSelectedImage}
              className="p-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 hover:text-white cursor-pointer shrink-0"
              aria-label="Remover foto"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* MODERN CHATGPT & WHATSAPP INSPIRED COMPOSER */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitMessage();
          }}
          className="shrink-0 p-3 border-t border-zinc-800/80 bg-zinc-950/98 flex items-center gap-2 relative"
        >
          {/* Hidden file, camera & document inputs */}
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

          {/* Clip Attachment & Share Menu Button */}
          <div className="relative" ref={attachmentMenuRef}>
            <button
              type="button"
              onClick={() => {
                setAttachmentMenuOpen((prev) => !prev);
                setHeaderMenuOpen(false);
                setEmojiPickerOpen(false);
                setThemePanelOpen(false);
              }}
              aria-expanded={attachmentMenuOpen}
              aria-label="Abrir opções de anexo e compartilhamento"
              className={`inline-flex items-center justify-center w-10 h-10 rounded-xl border cursor-pointer shrink-0 transition-colors shadow-sm ${
                attachmentMenuOpen
                  ? 'bg-[#e5c484]/18 border-[#e5c484]/60 text-[#e5c484]'
                  : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-[#e5c484]'
              }`}
              title="Anexar e compartilhar"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            {attachmentMenuOpen && (
              <div className="absolute left-0 bottom-full mb-2 z-40">
                <ClipAttachmentMenu
                  isOpen={attachmentMenuOpen}
                  onClose={() => setAttachmentMenuOpen(false)}
                  audioSupported={audioSupported}
                  geolocationSupported={geolocationSupported}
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

          {/* Emoji & Sticker Picker Anchor */}
          <div ref={emojiPickerRef} className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setEmojiPickerOpen((prev) => !prev);
                setAttachmentMenuOpen(false);
                setHeaderMenuOpen(false);
                setThemePanelOpen(false);
              }}
              aria-expanded={emojiPickerOpen}
              aria-label="Abrir seletor de emojis e figurinhas"
              title="Emojis e figurinhas"
              className={`inline-flex items-center justify-center w-10 h-10 rounded-xl border cursor-pointer shrink-0 transition-colors shadow-sm ${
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
                  isAdmin={mode === 'admin'}
                  onOpenAdminStickersInfo={() => {
                    setEmojiPickerOpen(false);
                    setStickerInfoNotice(
                      'Coleção de figurinhas preparada para cadastro administrativo sem figurinhas fictícias.'
                    );
                  }}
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

          {/* Text Input */}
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
                  // Ignore selection range errors on unsupported inputs
                }
              }
            }}
            placeholder="Digite sua mensagem para a Bella..."
            className="flex-1 min-w-0 h-10 bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 text-xs sm:text-[13px] text-zinc-100 placeholder-zinc-500 focus:border-[#e5c484] outline-none shadow-inner"
          />

          {/* Dynamic Mic / Send Button */}
          {inputText.trim() || selectedImagePreview || selectedDocument ? (
            <button
              type="submit"
              disabled={isProcessing}
              aria-label="Enviar mensagem"
              className="inline-flex items-center justify-center w-10 h-10 sm:px-4 gap-1.5 rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] hover:brightness-110 disabled:opacity-40 text-black text-xs font-semibold cursor-pointer shrink-0 transition-all shadow-md"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Enviar</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={startAudioRecording}
              aria-label="Gravar áudio"
              title="Gravar mensagem de voz"
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[#e5c484] cursor-pointer shrink-0 transition-colors shadow-sm hover:border-[#e5c484]/50"
            >
              <Mic className="w-4 h-4" />
            </button>
          )}
        </form>
      </div>

      {/* PRODUCT / SERVICE DETAIL MODAL */}
      {detailCard && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setDetailCard(null);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div className="bg-zinc-950 border border-[#e5c484]/35 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl max-h-[90dvh] flex flex-col">
            <div className="relative aspect-[4/3] bg-black shrink-0">
              <ImageWithFallback
                src={detailCard.image}
                alt={detailCard.label}
                fallbackTitle={detailCard.label}
                adjustment={detailCard.imageAdjustment}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setDetailCard(null)}
                aria-label="Fechar detalhes"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/75 border border-zinc-700 text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 overflow-y-auto">
              {(detailCard.brand || detailCard.category) && (
                <p className="text-[11px] uppercase tracking-widest text-[#e5c484] font-semibold">
                  {[detailCard.brand, detailCard.category].filter(Boolean).join(' · ')}
                </p>
              )}

              <div className="flex items-start justify-between gap-3">
                <h3 className="font-serif text-lg text-white leading-snug">
                  {detailCard.label}
                </h3>
                <span className="font-mono text-base font-bold text-[#e5c484] tabular-nums shrink-0">
                  {detailCard.value}
                </span>
              </div>

              {detailCard.durationOrVolume && (
                <p className="text-xs text-[#b8a394] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#e5c484]" />
                  <span>{detailCard.durationOrVolume}</span>
                </p>
              )}

              {detailCard.description && (
                <p className="text-xs text-zinc-300 leading-relaxed">
                  {detailCard.description}
                </p>
              )}

              {detailCard.professionalHint && (
                <p className="text-xs text-[#dfd0c3] pt-1">
                  Especialista indicado: <strong className="text-white">{detailCard.professionalHint}</strong>
                </p>
              )}

              <div className="pt-2 flex flex-wrap gap-2">
                {detailCard.kind === 'Serviço' && onOpenClientPortal && (
                  <button
                    type="button"
                    onClick={() => {
                      setDetailCard(null);
                      onOpenClientPortal();
                    }}
                    className="flex-1 min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] text-black text-xs font-semibold cursor-pointer"
                  >
                    Agendar serviço
                  </button>
                )}

                {onOpenVitrine && (
                  <button
                    type="button"
                    onClick={() => {
                      setDetailCard(null);
                      onOpenVitrine();
                    }}
                    className="flex-1 min-h-[40px] px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/35 text-[#e5c484] text-xs font-medium cursor-pointer"
                  >
                    Ver na Vitrine
                  </button>
                )}

                {whatsappUrl && (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#25D366]/15 hover:bg-[#25D366]/25 border border-[#25D366]/45 text-[#4ade80] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <WhatsAppBrandIcon className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CATALOG DRAWER MODAL */}
      {catalogModalKind && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setCatalogModalKind(null);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div className="bg-zinc-950 border border-[#e5c484]/35 rounded-3xl w-full max-w-2xl p-5 sm:p-6 shadow-2xl max-h-[88dvh] flex flex-col space-y-4">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-800">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-[#e5c484] font-semibold">
                  Catálogo Real · Salão da Lili
                </p>
                <h3 className="font-serif text-lg text-white">
                  {catalogModalKind === 'Produto'
                    ? `Produtos Home Care (${modalCatalogItems.length})`
                    : `Serviços & Rituais (${modalCatalogItems.length})`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCatalogModalKind(null)}
                aria-label="Fechar catálogo"
                className="w-9 h-9 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalCatalogItems.length === 0 ? (
              <p className="text-xs text-zinc-400 py-8 text-center">
                Nenhum item cadastrado nesta categoria no momento.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 overflow-y-auto pr-1">
                {modalCatalogItems.map((item) => {
                  const card: BellaStructuredCard = {
                    id: item.id,
                    kind: item.kind,
                    label: item.title,
                    value: `R$ ${item.price.toLocaleString('pt-BR')}`,
                    brand: item.brand,
                    category: item.category,
                    durationOrVolume: item.durationOrVolume,
                    detail: item.description,
                    description: item.description,
                    price: item.price,
                    professionalHint: item.professionalHint,
                    image: item.image,
                    imageAdjustment: item.imageAdjustment,
                  };
                  return (
                    <article
                      key={item.id}
                      className="rounded-2xl bg-zinc-900/75 border border-zinc-800 overflow-hidden flex flex-col justify-between"
                    >
                      <div className="aspect-[4/3] bg-black overflow-hidden">
                        <ImageWithFallback
                          src={item.image}
                          alt={item.title}
                          fallbackTitle={item.title}
                          adjustment={item.imageAdjustment}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-3.5 space-y-1.5 flex-1 flex flex-col justify-between">
                        <div className="space-y-1">
                          <p className="text-[10px] uppercase tracking-wider text-[#b8a394]">
                            {[item.brand, item.category].filter(Boolean).join(' · ')}
                          </p>
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="font-serif text-sm text-white leading-snug">
                              {item.title}
                            </h4>
                            <span className="font-mono text-xs font-bold text-[#e5c484] tabular-nums shrink-0">
                              R$ {item.price.toLocaleString('pt-BR')}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-400 line-clamp-2">
                            {item.description}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setCatalogModalKind(null);
                            setDetailCard(card);
                          }}
                          className="mt-2 w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-[#e5c484]/35 text-xs font-medium text-[#e5c484] cursor-pointer"
                        >
                          Ver detalhes
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* HANDOFF MODAL */}
      {handoffModalOpen && mode !== 'public' && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setHandoffModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
        >
          <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-md p-6 relative space-y-4 max-h-[90dvh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setHandoffModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
              aria-label="Fechar encaminhamento"
            >
              <X className="w-4 h-4" />
            </button>
            <div>
              <h3 className="font-serif text-lg text-white flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#e5c484]" />
                <span>Encaminhar para Profissional</span>
              </h3>
              <p className="text-xs text-zinc-400 mt-1">
                Escolha o especialista do Salão da Lili para direcionar sua solicitação.
              </p>
            </div>

            <form onSubmit={handleHandoffToProfessional} className="space-y-4">
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {professionals.map((prof) => (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => setHandoffProfId(prof.id)}
                    className={`w-full text-left p-2.5 rounded-xl border flex items-center gap-3 cursor-pointer ${
                      handoffProfId === prof.id
                        ? 'bg-[#e5c484]/16 border-[#e5c484]/60'
                        : 'bg-zinc-950/60 border-zinc-800'
                    }`}
                  >
                    <AvatarWithFallback src={prof.avatar} alt={prof.name} sizeClass="w-9 h-9" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{prof.name}</p>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {prof.status} · {prof.role}
                      </p>
                    </div>
                  </button>
                ))}
              </div>

              <textarea
                rows={3}
                value={handoffNote}
                onChange={(e) => setHandoffNote(e.target.value)}
                placeholder="Resumo da solicitação..."
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-[#e5c484] outline-none resize-none"
              />

              <button
                type="submit"
                disabled={professionals.length === 0}
                className="w-full min-h-[42px] rounded-xl bg-[#e5c484] text-black text-xs font-semibold cursor-pointer hover:bg-amber-300 transition-colors"
              >
                Confirmar Encaminhamento
              </button>
            </form>
          </div>
        </div>
      )}

      {/* PERMISSIONED SHARE MODALS (LOCATION / CONTACT / CALENDAR) */}
      <ChatShareModals
        activeModal={shareModal}
        onClose={() => setShareModal(null)}
        professionals={professionals}
        appointments={appointments}
        onShareLocation={handleSendLocationAttachment}
        onShareContact={handleSendContactAttachment}
        onShareCalendarEvent={handleSendCalendarAttachment}
      />

      {/* 3-DOT SETTINGS & MANAGEMENT MODALS */}
      <ChatSettingsModals
        activeModal={settingsModal}
        onClose={() => setSettingsModal(null)}
        chatTitle="Bella · Assistente Virtual"
        preferences={chatPreferences}
        onUpdatePreferences={handleUpdatePreferences}
        onResetLocalPreferences={handleResetLocalPreferences}
        historyEntries={historyEntries}
        clearConfirmDescription="Ao confirmar, a conversa atual com a Bella será reiniciada para a mensagem inicial. Seus agendamentos e conta permanecem intactos."
        onConfirmClearChat={handleResetChat}
      />
    </div>
  );
};
