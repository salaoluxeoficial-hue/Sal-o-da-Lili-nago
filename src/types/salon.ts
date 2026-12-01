export type AreaRole = 'public' | 'client' | 'professional' | 'admin';
export type AdminRole = 'admin' | 'master_admin';
export type UserRole = AreaRole | 'master_admin' | 'pending_professional';

export type PublicRoute =
  | 'inicio'
  | 'galeria'
  | 'vitrine'
  | 'bella-ia'
  | 'redes-sociais'
  | 'informacoes'
  | 'instalar-pwa'
  | 'entrar-cliente'
  | 'entrar-profissional'
  | 'entrar-admin'
  | 'redefinir-senha';

export type ClientRoute =
  | 'perfil'
  | 'agendamentos'
  | 'historico'
  | 'servicos'
  | 'atendimento';

export type ProfessionalRoute =
  | 'perfil'
  | 'agenda'
  | 'atendimentos'
  | 'chat'
  | 'disponibilidade'
  | 'historico'
  | 'comissoes';

export type AdminRoute =
  | 'dashboard'
  | 'clientes'
  | 'profissionais'
  | 'galeria'
  | 'vitrine'
  | 'bella-ia'
  | 'agenda'
  | 'servicos'
  | 'estoque'
  | 'financeiro'
  | 'redes-sociais'
  | 'relatorios'
  | 'configuracoes'
  | 'experiencia-3d'
  | 'pagamentos'
  | 'meu-perfil'
  | 'aparencia-adm';

// Preserved alias for compatibility with existing Dashboard references
export type AppTab = AdminRoute;

export interface ImageAdjustment {
  position: 'center' | 'top' | 'bottom';
  fit: 'cover' | 'contain';
}

export interface PortfolioMediaItem {
  id: string;
  title: string;
  category: string;
  src: string;
  adjustment?: ImageAdjustment;
  createdAt: string;
}

export interface PromoBannerConfig {
  id: string;
  title: string;
  description: string;
  buttonLabel: string;
  buttonUrl?: string;
  image: string;
  imageAdjustment?: ImageAdjustment;
  enabled: boolean;
}

export interface VerticalVideoItem {
  id: string;
  title: string;
  videoSrc: string;
  thumbnailSrc: string;
  thumbnailAdjustment?: ImageAdjustment;
  enabled: boolean;
  category: string;
}

export type StorefrontBannerActionType = 'category' | 'product' | 'section';

export interface StorefrontBannerConfig {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  buttonLabel: string;
  actionType: StorefrontBannerActionType;
  actionTarget: string;
  image: string;
  imageAdjustment?: ImageAdjustment;
  enabled: boolean;
  sortOrder: number;
}

export type StorefrontCommercialTag = 'Novidade' | 'Oferta' | 'Benefício' | 'Destaque';

export interface StorefrontCommercialInfo {
  id: string;
  tag: StorefrontCommercialTag;
  title: string;
  subtitle: string;
  enabled: boolean;
  sortOrder: number;
}

export interface HeroBannerItem {
  id: string;
  title: string;
  description: string;
  buttonLabel: string;
  image: string;
  imageAdjustment?: ImageAdjustment;
  enabled: boolean;
}

export interface AdminVisualSettings {
  adminName: string;
  adminRole: string;
  adminAvatar: string;
  adminAvatarAdjustment?: ImageAdjustment;
  adminBanner: string;
  adminBannerAdjustment?: ImageAdjustment;
  adminMainPhoto?: string;
  adminPresentationPhoto?: string;
  adminMenuPhoto?: string;
  adminPhone?: string;
  adminBio?: string;
  bellaAvatar?: string;
  bellaAvatarAdjustment?: ImageAdjustment;
  publicHeroBanner: string;
  publicHeroAdjustment?: ImageAdjustment;
  heroBanners: HeroBannerItem[];
  promoBanners: PromoBannerConfig[];
  verticalVideos: VerticalVideoItem[];
  storefrontBanners?: StorefrontBannerConfig[];
  storefrontHighlights?: StorefrontCommercialInfo[];
}

export interface AuthSession {
  role: UserRole;
  userId?: string;
  email?: string;
  username?: string;
  displayName?: string;
  avatarUrl?: string;
  phone?: string;
  bio?: string;
  isDemoAuth: boolean;
  authMode?: 'demo' | 'supabase';
  aal?: 'aal1' | 'aal2' | string;
  hasVerifiedMfa?: boolean;
}

export interface RouteState {
  area: AreaRole;
  route: string;
}

export type ClientTier = 'VIP' | 'Recorrente' | 'Novo' | 'Inativo';

export interface ClientHistoryItem {
  id: string;
  date: string;
  service: string;
  professional: string;
  value: number;
  notes?: string;
}

export interface ClientPurchaseItem {
  id: string;
  date: string;
  product: string;
  quantity: number;
  unitPrice: number;
  status: 'Entregue' | 'Retirada no Salão';
}

export interface ClientPaymentItem {
  id: string;
  date: string;
  description: string;
  method: 'Cartão de Crédito' | 'Pix' | 'Débito' | 'Dinheiro';
  amount: number;
  status: 'Pago' | 'Parcial';
}

export interface ClientAdvancePaymentItem {
  id: string;
  clientId?: string;
  professionalId?: string;
  date: string;
  dateISO?: string;
  purpose: string;
  professional: string;
  amount: number;
  status: 'Pendente' | 'Disponível como crédito' | 'Aplicado em reserva' | 'Cancelado';
  confirmedBy?: string;
  confirmedAt?: string;
}

export interface ClientProfile {
  id: string;
  profileId?: string;
  userId?: string;
  name: string;
  avatar: string;
  avatarAdjustment?: ImageAdjustment;
  bannerImage?: string;
  bannerAdjustment?: ImageAdjustment;
  phone: string;
  email: string;
  birthday: string;
  tier: ClientTier;
  preferredChannel: 'WhatsApp' | 'Telefone' | 'E-mail';
  preferredProfessional: string;
  preferredProfessionalId?: string;
  favoriteServices: string[];
  lastVisit: string;
  totalVisits: number;
  totalSpent: number;
  technicalNotes: string;
  allergies?: string;
  importantNotes?: string;
  history: ClientHistoryItem[];
  purchases?: ClientPurchaseItem[];
  payments?: ClientPaymentItem[];
  advancePayments?: ClientAdvancePaymentItem[];
}

export type ProfessionalStatus = 'Disponível' | 'Em Atendimento' | 'Pausa' | 'Folga';

export interface ProfessionalServiceItem {
  id?: string;
  name: string;
  duration: string;
  durationMinutes?: number;
  price: number;
}

export interface WorkScheduleDay {
  day: string;
  hours: string;
  active: boolean;
}

export interface ProfessionalProfile {
  id: string;
  profileId?: string;
  userId?: string;
  name: string;
  role: string;
  avatar: string;
  avatarAdjustment?: ImageAdjustment;
  bannerImage?: string;
  bannerAdjustment?: ImageAdjustment;
  portfolio?: PortfolioMediaItem[];
  phone: string;
  email: string;
  status: ProfessionalStatus;
  specialties: string[];
  services: ProfessionalServiceItem[];
  workHoursSummary: string;
  schedule: WorkScheduleDay[];
  commissionRate: number;
  monthlyRevenueDemo: number;
  monthlyGoalDemo: number;
  appointmentsCount: number;
  rating: number;
  bio: string;
  isActive?: boolean;
}

export interface PendingProfessionalRequest {
  userId: string;
  fullName: string;
  email?: string;
  specialty: string;
  phone?: string;
  createdAt: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface ServiceCatalogItem {
  id: string;
  name: string;
  category: Exclude<VitrineCategory, 'Todos' | 'Produtos Home Care'>;
  description: string;
  price: number;
  durationMinutes: number;
  commissionRate: number;
  requiresDeposit: boolean;
  depositPercentage: number;
  active: boolean;
  professionalIds: string[];
  image?: string;
  imageAdjustment?: ImageAdjustment;
}

export interface Appointment {
  id: string;
  clientId?: string;
  professionalId?: string;
  serviceId?: string;
  client: string;
  service: string;
  professional: string;
  time: string;
  durationMinutes?: number;
  date: string;
  dateISO?: string;
  status: 'Confirmado' | 'Em Andamento' | 'Concluído' | 'Cancelado';
  price: number;
  depositAmount?: number;
  remainingAmount?: number;
  depositConfirmed?: boolean;
  avatar: string;
  notes?: string;
}

export interface BookingWaitlistItem {
  id: string;
  clientId?: string;
  clientName: string;
  clientPhone: string;
  serviceId?: string;
  serviceName: string;
  professionalId?: string;
  professionalName: string;
  desiredDateISO: string;
  desiredTimeRange: string;
  status: 'Aguardando' | 'Encaixado' | 'Cancelado';
  createdAt: string;
  notes?: string;
}

export type VitrineCategory =
  | 'Todos'
  | 'Cabelo'
  | 'Estética'
  | 'Unhas'
  | 'Produtos Home Care';

export type VitrineBadgeType = 'Novidade' | 'Oferta' | 'Destaque';

export interface VitrineItem {
  id: string;
  title: string;
  brand?: string;
  category: Exclude<VitrineCategory, 'Todos'>;
  kind: 'Serviço' | 'Produto';
  price: number;
  durationOrVolume: string;
  durationMinutes?: number;
  description: string;
  image: string;
  imageAdjustment?: ImageAdjustment;
  highlight?: string;
  badgeType?: VitrineBadgeType;
  isFeatured?: boolean;
  sortOrder?: number;
  professionalHint?: string;
  active?: boolean;
}

export interface StockItem {
  id: string;
  name: string;
  category: string;
  brand?: string;
  unit: string;
  quantity: number;
  minAlert: number;
  unitCost?: number;
  status: 'Adequado' | 'Atenção' | 'Crítico';
  updatedAt?: string;
}

export type StockItemDemo = StockItem;

export interface StockMovement {
  id: string;
  stockItemId: string;
  stockItemName: string;
  type: 'IN' | 'OUT' | 'ADJUST';
  quantityDelta: number;
  previousQuantity: number;
  newQuantity: number;
  reason: string;
  createdByName?: string;
  createdAt: string;
}

export type BellaAreaId =
  | 'clientes'
  | 'estoque'
  | 'precos'
  | 'fotos-produtos'
  | 'dicas-beleza'
  | 'agenda'
  | 'pix'
  | 'duvidas'
  | 'encaminhar';

export type BellaIntentType =
  | 'pix'
  | 'whatsapp'
  | 'products'
  | 'services'
  | 'schedule'
  | 'clients'
  | 'stock'
  | 'beauty-tips'
  | 'general';

export interface BellaContextualAction {
  id:
    | 'pix'
    | 'whatsapp'
    | 'catalog-products'
    | 'catalog-services'
    | 'schedule-portal'
    | 'handoff'
    | 'vitrine';
  label: string;
}

export interface BellaStructuredCard {
  id?: string;
  kind?: 'Produto' | 'Serviço' | 'Info';
  label: string;
  value: string;
  brand?: string;
  category?: string;
  durationOrVolume?: string;
  detail?: string;
  description?: string;
  price?: number;
  professionalHint?: string;
  image?: string;
  imageAdjustment?: ImageAdjustment;
}

export interface ChatLocationAttachment {
  lat: number;
  lng: number;
  accuracy?: number;
  label?: string;
  mapUrl?: string;
}

export interface ChatContactAttachment {
  name: string;
  phone?: string;
  email?: string;
  role?: string;
}

export interface ChatCalendarAttachment {
  title: string;
  date: string;
  time: string;
  professional?: string;
  notes?: string;
}

export interface BellaMessage {
  id: string;
  sender: 'user' | 'bella';
  text: string;
  blocks?: string[];
  timestamp: string;
  area?: BellaAreaId;
  intent?: BellaIntentType;
  imagePreview?: string;
  imageName?: string;
  audioUrl?: string;
  audioDuration?: string;
  isAudio?: boolean;
  documentName?: string;
  documentSizeLabel?: string;
  documentMime?: string;
  documentUrl?: string;
  locationData?: ChatLocationAttachment;
  contactData?: ChatContactAttachment;
  calendarEventData?: ChatCalendarAttachment;
  cards?: BellaStructuredCard[];
  contextualActions?: BellaContextualAction[];
  showMoreKind?: 'Produto' | 'Serviço';
  totalMatchingCount?: number;
  includePixCard?: boolean;
  demoNotice?: string;
}

export type GalleryMediaType = 'image' | 'video';

export type GalleryCategory = 'Cabelo & Cor' | 'Estética' | 'Unhas' | 'Ambiente & Rituais';

export interface GalleryMediaItem {
  id: string;
  title: string;
  description: string;
  category: GalleryCategory;
  mediaType: GalleryMediaType;
  src: string;
  imageAdjustment?: ImageAdjustment;
  published: boolean;
  createdAt: string;
  updatedAt: string;
  storageTarget: 'supabase-storage' | 'local-demo';
}

export interface DirectChatMessage {
  id: string;
  threadId?: string;
  conversationId?: string;
  senderId?: string;
  senderRole: 'client' | 'professional' | 'admin';
  senderName: string;
  senderAvatar: string;
  text: string;
  messageType?: string;
  mediaUrl?: string;
  timestamp: string;
  createdAtISO?: string;
  editedAtISO?: string;
  deletedAtISO?: string;
  imagePreview?: string;
  imageName?: string;
  readAt?: string;
}

export interface DirectChatParticipant {
  conversationId: string;
  profileId: string;
  fullName?: string;
  avatarUrl?: string;
  role?: 'client' | 'professional' | 'admin';
  joinedAtISO?: string;
  lastReadAtISO?: string | null;
}

export interface DirectChatThread {
  id: string;
  title?: string;
  createdBy?: string;
  createdAtISO?: string;
  clientId: string;
  clientProfileId?: string;
  clientName?: string;
  clientAvatar?: string;
  professionalId: string;
  professionalProfileId?: string;
  professionalName?: string;
  professionalAvatar?: string;
  subject: string;
  unreadForProfessional?: number;
  unreadForClient?: number;
  updatedAtISO?: string;
  participants?: DirectChatParticipant[];
  messages: DirectChatMessage[];
}

export interface VitrineBagItem {
  item: VitrineItem;
  quantity: number;
}

export interface PixSettings {
  enabled: boolean;
  qrCodeImage: string;
  qrCodeFileName?: string;
  pixKey?: string;
  holderName: string;
  bankName?: string;
  instructions?: string;
}

export interface CreditCardPaymentConfig {
  enabled: boolean;
  externalUrl: string;
  instructions: string;
}

export interface AlternativePaymentConfig {
  cashEnabled: boolean;
  debitEnabled: boolean;
  instructions: string;
}

export interface WhatsAppSettings {
  enabled: boolean;
  phoneNumber: string;
  defaultMessage: string;
}

export type SocialPlatformId =
  | 'youtube'
  | 'tiktok'
  | 'facebook'
  | 'instagram'
  | 'x'
  | 'whatsapp'
  | 'outro';

export interface SocialNetworkConfig {
  id: string;
  platform?: SocialPlatformId;
  label: string;
  handleOrSubtitle: string;
  url: string;
  enabled: boolean;
  sortOrder?: number;
}

export interface PaymentRecord {
  id: string;
  appointmentId?: string;
  clientId?: string;
  professionalId?: string;
  client: string;
  service: string;
  amount: number;
  method: 'PIX' | 'Dinheiro' | 'Cartão de Débito' | 'Cartão de Crédito (Link)';
  status: 'Confirmado' | 'Pendente' | 'Cancelado' | 'Estornado';
  date: string;
  dateISO: string;
  time: string;
  confirmedBy?: string;
  confirmedAt?: string;
  refundReason?: string;
  refundedBy?: string;
  refundedAt?: string;
  notes?: string;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  category: 'Insumos & Produtos' | 'Comissões' | 'Infraestrutura' | 'Marketing' | 'Outros';
  amount: number;
  status: 'Paga' | 'Pendente';
  dueDate: string;
  dateISO: string;
  paidDate?: string;
  recipient: string;
}

export interface AppNotification {
  id: string;
  userId?: string;
  targetRole: AreaRole | 'all';
  title: string;
  message: string;
  category: 'agenda' | 'pagamento' | 'chat' | 'estoque' | 'sistema';
  relatedRoute?: string;
  read: boolean;
  createdAt: string;
}

export interface SystemSettings {
  salonName: string;
  address: string;
  openingHoursWeekdays: string;
  openingHoursSaturday: string;
  openingHoursSunday: string;
  cancellationPolicy: string;
  defaultDepositPercentage: number;
  sessionTimeoutMinutes: number;
}

export interface BiometricCredentialInfo {
  id: string;
  deviceLabel: string;
  credentialType?: string;
  publicKey?: string;
  createdAt: string;
  lastUsedAt?: string;
}

export interface AuditLogEntry {
  id: string;
  actorUserId?: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId?: string;
  details?: Record<string, unknown>;
  createdAt: string;
}

export interface MfaFactorInfo {
  id: string;
  factorType: 'totp' | 'phone' | 'webauthn' | string;
  status: 'verified' | 'unverified';
  friendlyName: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PasskeyInfo {
  id: string;
  friendlyName: string;
  createdAt: string;
  lastUsedAt?: string;
}

export interface WebAuthnEnvironmentInfo {
  hasWebAuthnApi: boolean;
  isSecureContext: boolean;
  isHttpsOrLocalhost: boolean;
  isEmbeddedIframe: boolean;
  isStandalonePwa: boolean;
  hostname: string;
  origin: string;
  platformAuthAvailable: boolean;
  canAttemptWebAuthnCeremony: boolean;
  diagnosticsMessage: string;
}

export interface MfaPendingChallenge {
  targetArea: 'client' | 'professional' | 'admin';
  userRole: UserRole;
  displayName: string;
  email?: string;
  username?: string;
  factors: MfaFactorInfo[];
}
