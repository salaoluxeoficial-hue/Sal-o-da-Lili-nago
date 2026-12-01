/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { ClientsView } from './components/ClientsView';
import { ProfessionalsView } from './components/ProfessionalsView';
import { VitrineView } from './components/VitrineView';
import { BellaIAView } from './components/BellaIAView';
import { PublicGalleryView, AdminGalleryView } from './components/gallery/GalleryViews';
import {
  PublicHomeView,
  PublicSocialView,
  PublicInfoView,
  PublicPWAView,
} from './components/public/PublicViews';
import { CinematicOpening3D } from './components/public/CinematicOpening3D';
import { PortalAuthView } from './components/auth/PortalAuthView';
import { PasswordRecoveryView } from './components/auth/PasswordRecoveryView';
import {
  ClientHistoryTab,
  ClientPortalView,
} from './components/panels/ClientPortalView';
import { ProfessionalPortalView } from './components/panels/ProfessionalPortalView';
import { AdminDashboardView } from './components/panels/AdminDashboardView';
import { AdminMediaSettingsView } from './components/panels/AdminMediaSettingsView';
import { AdminVisual3DView } from './components/panels/AdminVisual3DView';
import { AdminFinancialView } from './components/panels/AdminFinancialView';
import { AdminAgendaView } from './components/panels/AdminAgendaView';
import { AdminServicesView } from './components/panels/AdminServicesView';
import { AdminStockView } from './components/panels/AdminStockView';
import { AdminProfileView } from './components/panels/AdminProfileView';
import { AdminSystemSettingsView } from './components/panels/AdminSystemSettingsView';
import { AdminSocialSettingsView } from './components/panels/AdminSocialSettingsView';
import { AdminReportsView } from './components/panels/AdminReportsView';
import { PublicLayout } from './components/layouts/PublicLayout';
import { ClientLayout } from './components/layouts/ClientLayout';
import { ProfessionalLayout } from './components/layouts/ProfessionalLayout';
import { AdminLayout } from './components/layouts/AdminLayout';
import { SessionLockOverlay } from './components/security/SessionLockOverlay';
import { StepUpAuthModal } from './components/security/StepUpAuthModal';
import {
  INITIAL_ADMIN_VISUAL_SETTINGS,
  INITIAL_BELLA_MESSAGES,
  INITIAL_GALLERY_ITEMS,
  INITIAL_PIX_SETTINGS,
  INITIAL_SOCIAL_NETWORKS,
  INITIAL_WHATSAPP_SETTINGS,
  PORTRAIT_PRESETS,
  VITRINE_ITEMS,
} from './data/mockSalonData';
import {
  AdminRoute,
  AdminVisualSettings,
  AlternativePaymentConfig,
  AppNotification,
  Appointment,
  AreaRole,
  AuthSession,
  BellaMessage,
  BookingWaitlistItem,
  ClientAdvancePaymentItem,
  ClientProfile,
  ClientRoute,
  ClientTier,
  CreditCardPaymentConfig,
  DirectChatMessage,
  DirectChatThread,
  ExpenseRecord,
  GalleryMediaItem,
  MfaPendingChallenge,
  PaymentRecord,
  PendingProfessionalRequest,
  PixSettings,
  ProfessionalProfile,
  ProfessionalRoute,
  ProfessionalStatus,
  PublicRoute,
  RouteState,
  ServiceCatalogItem,
  SocialNetworkConfig,
  StockItem,
  StockMovement,
  SystemSettings,
  VitrineBagItem,
  VitrineItem,
  WhatsAppSettings,
} from './types/salon';
import {
  buildHashFromRoute,
  guardRouteAccess,
  isAdminRole,
  isRealSupabaseSession,
  parseRouteFromHash,
} from './utils/routeGuard';
import {
  formatISODateBR,
  getTodayISODate,
  hasAppointmentTimeConflict,
} from './utils/bookingUtils';
import { computeProfessionalCommissionsFromPayments } from './utils/financialAnalytics';
import { isSupabaseConfigured, supabase } from './utils/supabaseClient';
import {
  inspectCurrentSessionMfaState,
  restoreSupabaseSession,
  signOutSupabaseSession,
  verifyProfileFromUser,
} from './utils/supabaseAuth';
import {
  DEFAULT_OPENING_3D_CONFIG,
  fetchGlobalOpening3dSetting,
  Opening3DGalleryConfig,
  Opening3DSettingState,
  resolveEffectiveOpeningState,
  saveGlobalOpening3dConfig,
  saveGlobalOpening3dSetting,
} from './utils/opening3dSettings';
import {
  approveProfessionalRequest,
  cancelPaymentRecord,
  confirmClientAdvanceRecord,
  confirmPaymentRecord,
  createAppointmentRecord,
  createClientAdvanceRecord,
  createClientRecord,
  createExpenseRecord,
  createNotificationRecord,
  createOrGetChatThread,
  createPaymentRecord,
  createProfessionalViaEdgeFunction,
  createWaitlistRecord,
  deleteExpenseRecord,
  deleteGalleryItemRecord,
  deleteProfessionalRecord,
  deleteServiceRecord,
  deleteSocialLinkRecord,
  deleteStockItem,
  deleteVitrineProduct,
  ensureClientProfileLink,
  fetchAppointments,
  fetchChatThreads,
  fetchClientAdvances,
  fetchClients,
  fetchExpenses,
  fetchGalleryItems,
  fetchNotifications,
  fetchPaymentRecords,
  fetchPaymentSettingsBundle,
  fetchPendingProfessionalRequests,
  fetchProfessionals,
  fetchPublicContentSettings,
  fetchPublicProfessionals,
  fetchServicesCatalog,
  fetchSocialLinks,
  fetchStockItems,
  fetchStockMovements,
  fetchSystemSettings,
  fetchVitrineProducts,
  fetchWaitlist,
  isValidUUID,
  linkProfessionalAccount,
  markChatThreadReadRecord,
  markExpensePaidRecord,
  markNotificationAsRead,
  refundPaymentRecord,
  registerStockMovement,
  rejectProfessionalRequest,
  savePaymentSettingsBundle,
  savePublicContentBundle,
  saveSocialLinks,
  saveSystemSettings,
  sendChatMessageRecord,
  subscribeToChatMessages,
  updateAppointmentRecord,
  updateAuthenticatedProfile,
  updateClientRecord,
  updateProfessionalRecord,
  updateWaitlistRecordStatus,
  upsertGalleryItemRecord,
  upsertServiceRecord,
  upsertStockItem,
  upsertVitrineProduct,
} from './services';

const INITIAL_SESSION: AuthSession = {
  role: 'public',
  isDemoAuth: false,
};

const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  salonName: 'Salão da Lili',
  address: 'Alameda Champanhe, 420 · Jardins, São Paulo - SP',
  openingHoursWeekdays: '09:00 – 20:00',
  openingHoursSaturday: '09:00 – 18:00',
  openingHoursSunday: 'Fechado',
  cancellationPolicy:
    'Cancelamentos e remarcações podem ser solicitados com antecedência pelo Portal do Cliente.',
  defaultDepositPercentage: 50,
  sessionTimeoutMinutes: 120,
};

const INITIAL_CREDIT_CARD_CONFIG: CreditCardPaymentConfig = {
  enabled: false,
  externalUrl: '',
  instructions: 'Pagamento processado em link externo seguro.',
};

const INITIAL_ALTERNATIVE_PAYMENT_CONFIG: AlternativePaymentConfig = {
  cashEnabled: true,
  debitEnabled: true,
  instructions: 'Recebimento presencial na recepção do Salão da Lili.',
};

const INITIAL_SERVICES_FROM_VITRINE: ServiceCatalogItem[] = VITRINE_ITEMS.filter(
  (item) => item.kind === 'Serviço'
).map((item) => ({
  id: item.id,
  name: item.title,
  category:
    item.category === 'Produtos Home Care'
      ? 'Cabelo'
      : (item.category as ServiceCatalogItem['category']),
  description: item.description,
  price: item.price,
  durationMinutes: item.durationMinutes ?? 60,
  commissionRate: 45,
  requiresDeposit: true,
  depositPercentage: 50,
  active: item.active !== false,
  professionalIds: [],
  image: item.image,
  imageAdjustment: item.imageAdjustment,
}));

export default function App() {
  const initialParsedRouteRef = useRef<RouteState>(
    parseRouteFromHash(window.location.hash)
  );
  const [authSession, setAuthSession] = useState<AuthSession>(INITIAL_SESSION);
  const authSessionRef = useRef<AuthSession>(INITIAL_SESSION);
  const [isRestoringAuth, setIsRestoringAuth] = useState<boolean>(isSupabaseConfigured);
  const [denialReason, setDenialReason] = useState<string | null>(null);
  const [pendingMfaChallenge, setPendingMfaChallenge] =
    useState<MfaPendingChallenge | null>(null);
  const [isSessionLocked, setIsSessionLocked] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('lili_session_locked') === 'true';
  });
  const [sessionLockReason, setSessionLockReason] = useState<'inactivity' | 'manual'>(
    'inactivity'
  );
  const lastActivityAtRef = useRef<number>(
    typeof window !== 'undefined'
      ? Number(localStorage.getItem('lili_last_activity_at')) || Date.now()
      : Date.now()
  );
  const lastStepUpVerifiedAtRef = useRef<number>(0);
  const [stepUpPrompt, setStepUpPrompt] = useState<{
    isOpen: boolean;
    actionTitle: string;
    actionDescription: string;
  } | null>(null);
  const stepUpResolverRef = useRef<((verified: boolean) => void) | null>(null);
  const hasHandledStartupOpeningRef = useRef(false);
  const [isCheckingOpening3d, setIsCheckingOpening3d] =
    useState<boolean>(isSupabaseConfigured);
  const [isSavingOpening3d, setIsSavingOpening3d] = useState<boolean>(false);
  const [isSavingOpening3dConfig, setIsSavingOpening3dConfig] =
    useState<boolean>(false);
  const [showStartupOpening3D, setShowStartupOpening3D] = useState<boolean>(false);
  const [startupOpeningModelId, setStartupOpeningModelId] = useState<number>(1);
  const [testingOpeningModelId, setTestingOpeningModelId] = useState<number | null>(
    null
  );
  const [opening3dSetting, setOpening3dSetting] = useState<Opening3DSettingState>({
    enabled: false,
    recordId: null,
    updatedAt: null,
    schemaReady: true,
    persistedInSupabase: false,
    config: { ...DEFAULT_OPENING_3D_CONFIG },
    configSchemaReady: true,
    configPersistedInSupabase: false,
  });
  const [routeState, setRouteState] = useState<RouteState>(() => {
    const parsed = initialParsedRouteRef.current;
    if (isSupabaseConfigured && parsed.area !== 'public') {
      return parsed;
    }
    const guard = guardRouteAccess(parsed, INITIAL_SESSION);
    return guard.resolved;
  });

  // Core operational & catalog states (hydrated from Supabase when configured; empty operational defaults)
  const [clients, setClients] = useState<ClientProfile[]>([]);
  const [professionalsList, setProfessionalsList] = useState<ProfessionalProfile[]>([]);
  const [pendingProfessionals, setPendingProfessionals] = useState<PendingProfessionalRequest[]>(
    []
  );
  const [serviceCatalog, setServiceCatalog] = useState<ServiceCatalogItem[]>(
    isSupabaseConfigured ? [] : INITIAL_SERVICES_FROM_VITRINE
  );
  const [galleryItems, setGalleryItems] = useState<GalleryMediaItem[]>(
    isSupabaseConfigured ? [] : INITIAL_GALLERY_ITEMS
  );
  const [vitrineItems, setVitrineItems] = useState<VitrineItem[]>(
    isSupabaseConfigured ? [] : VITRINE_ITEMS
  );
  const [isLoadingVitrine, setIsLoadingVitrine] = useState<boolean>(isSupabaseConfigured);
  const [vitrineLoadError, setVitrineLoadError] = useState<string | null>(null);
  const [adminVisual, setAdminVisual] = useState<AdminVisualSettings>(
    INITIAL_ADMIN_VISUAL_SETTINGS
  );
  const adminVisualRef = useRef<AdminVisualSettings>(INITIAL_ADMIN_VISUAL_SETTINGS);
  const [systemSettings, setSystemSettings] = useState<SystemSettings>(
    DEFAULT_SYSTEM_SETTINGS
  );
  const [pixSettings, setPixSettings] = useState<PixSettings>(INITIAL_PIX_SETTINGS);
  const [creditCardConfig, setCreditCardConfig] = useState<CreditCardPaymentConfig>(
    INITIAL_CREDIT_CARD_CONFIG
  );
  const [alternativePaymentConfig, setAlternativePaymentConfig] =
    useState<AlternativePaymentConfig>(INITIAL_ALTERNATIVE_PAYMENT_CONFIG);
  const [whatsappSettings, setWhatsappSettings] = useState<WhatsAppSettings>(
    INITIAL_WHATSAPP_SETTINGS
  );
  const [socialNetworks, setSocialNetworks] = useState<SocialNetworkConfig[]>(
    INITIAL_SOCIAL_NETWORKS
  );
  const [chatThreads, setChatThreads] = useState<DirectChatThread[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [waitlistItems, setWaitlistItems] = useState<BookingWaitlistItem[]>([]);
  const [paymentRecords, setPaymentRecords] = useState<PaymentRecord[]>([]);
  const [clientAdvances, setClientAdvances] = useState<ClientAdvancePaymentItem[]>([]);
  const [expenseRecords, setExpenseRecords] = useState<ExpenseRecord[]>([]);
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [globalSyncError, setGlobalSyncError] = useState<string | null>(null);
  const [linkedClientId, setLinkedClientId] = useState<string | null>(null);
  const [clientLinkError, setClientLinkError] = useState<string | null>(null);
  const [linkedProfessionalId, setLinkedProfessionalId] = useState<string | null>(null);
  const [hasAttemptedProLink, setHasAttemptedProLink] = useState<boolean>(false);

  const reportSyncError = useCallback((message: string) => {
    setGlobalSyncError(message);
  }, []);

  // Client portal cross-route states
  const [clientHistoryTab, setClientHistoryTab] = useState<ClientHistoryTab>('servicos');
  const [preselectedServiceId, setPreselectedServiceId] = useState<string | null>(null);

  // Admin UI states (strictly confined to AdminLayout)
  const [isNewAppointmentOpen, setIsNewAppointmentOpen] = useState(false);
  const [appointmentFilter, setAppointmentFilter] = useState<string>('todos');
  const [headerSearch, setHeaderSearch] = useState<string>('');
  const [bellaAdminPrefill, setBellaAdminPrefill] = useState<string | null>(null);
  const [bellaPublicPrefill, setBellaPublicPrefill] = useState<string | null>(null);

  // Lifted Vitrine bag & Bella IA session states
  const [vitrineBag, setVitrineBag] = useState<VitrineBagItem[]>([]);
  const [bellaPublicMessages, setBellaPublicMessages] =
    useState<BellaMessage[]>(INITIAL_BELLA_MESSAGES);
  const [bellaPublicDraft, setBellaPublicDraft] = useState('');
  const [bellaAdminMessages, setBellaAdminMessages] =
    useState<BellaMessage[]>(INITIAL_BELLA_MESSAGES);
  const [bellaAdminDraft, setBellaAdminDraft] = useState('');

  // Admin new appointment modal state
  const [newClient, setNewClient] = useState('');
  const [newService, setNewService] = useState('');
  const [newProfessional, setNewProfessional] = useState('');
  const [newDateISO, setNewDateISO] = useState<string>(getTodayISODate);
  const [newTime, setNewTime] = useState('14:00');
  const [newAppointmentError, setNewAppointmentError] = useState<string | null>(null);
  const [fittingWaitlistId, setFittingWaitlistId] = useState<string | null>(null);

  const availableAdminServices = useMemo(() => {
    if (serviceCatalog.length > 0) {
      return serviceCatalog.filter((s) => s.active);
    }
    return vitrineItems
      .filter((item) => item.kind === 'Serviço' && item.active !== false)
      .map((item) => ({
        id: item.id,
        name: item.title,
        category: 'Cabelo' as const,
        description: item.description,
        price: item.price,
        durationMinutes: item.durationMinutes ?? 60,
        commissionRate: 45,
        requiresDeposit: true,
        depositPercentage: systemSettings.defaultDepositPercentage,
        active: true,
        professionalIds: [],
      }));
  }, [serviceCatalog, vitrineItems, systemSettings.defaultDepositPercentage]);

  useEffect(() => {
    if (!newService && availableAdminServices.length > 0) {
      const first = availableAdminServices[0];
      setNewService(`${first.name} (R$ ${first.price})`);
    }
  }, [availableAdminServices, newService]);

  useEffect(() => {
    if (!newProfessional && professionalsList.length > 0) {
      setNewProfessional(professionalsList[0].name);
    }
  }, [professionalsList, newProfessional]);

  const revalidateProtectedAccess = useCallback(
    async (targetArea: Exclude<AreaRole, 'public'>) => {
      if (!isSupabaseConfigured || !supabase) return;
      const result = await restoreSupabaseSession(targetArea);
      if (result && result.ok) {
        setPendingMfaChallenge(null);
        setAuthSession(result.session);
        return;
      }

      if (result && !result.ok && result.code === 'CONNECTION_ERROR') {
        return;
      }

      if (result && !result.ok && result.code === 'MFA_REQUIRED' && result.mfaContext) {
        setPendingMfaChallenge(result.mfaContext);
        setAuthSession(INITIAL_SESSION);
        const mfaRoute: PublicRoute =
          targetArea === 'admin'
            ? 'entrar-admin'
            : targetArea === 'professional'
            ? 'entrar-profissional'
            : 'entrar-cliente';
        const resolved: RouteState = { area: 'public', route: mfaRoute };
        setRouteState(resolved);
        setDenialReason(result.message);
        const nextHash = buildHashFromRoute(resolved);
        if (window.location.hash !== nextHash) {
          window.location.hash = nextHash;
        }
        return;
      }

      setAuthSession(INITIAL_SESSION);
      const denied = guardRouteAccess(
        { area: targetArea, route: 'perfil' },
        INITIAL_SESSION
      );
      setRouteState(denied.resolved);
      setDenialReason(
        result && !result.ok ? result.message : denied.denialReason ?? null
      );
      const nextHash = buildHashFromRoute(denied.resolved);
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
    },
    []
  );

  const navigateWithGuard = useCallback(
    (area: AreaRole, route: string, sessionOverride?: AuthSession) => {
      const effectiveSession = sessionOverride ?? authSession;
      const guard = guardRouteAccess({ area, route }, effectiveSession);
      setRouteState(guard.resolved);
      if (!guard.allowed && guard.denialReason) {
        setDenialReason(guard.denialReason);
      } else {
        setDenialReason(null);
      }
      const nextHash = buildHashFromRoute(guard.resolved);
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
      setIsNewAppointmentOpen(false);
      setFittingWaitlistId(null);
      setNewAppointmentError(null);

      if (
        !sessionOverride &&
        guard.allowed &&
        guard.resolved.area !== 'public' &&
        effectiveSession.authMode === 'supabase'
      ) {
        void revalidateProtectedAccess(guard.resolved.area);
      }
    },
    [authSession, revalidateProtectedAccess]
  );

  useEffect(() => {
    authSessionRef.current = authSession;
  }, [authSession]);

  useEffect(() => {
    adminVisualRef.current = adminVisual;
  }, [adminVisual]);

  // Restore real Supabase Auth session on boot / F5 and listen for auth state changes
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setIsRestoringAuth(false);
      return;
    }

    let isMounted = true;

    const syncInitialSession = async () => {
      const requested = initialParsedRouteRef.current;
      const restored = await restoreSupabaseSession();
      if (!isMounted) return;

      if (restored?.ok) {
        setPendingMfaChallenge(null);
        setAuthSession(restored.session);
        if (requested.area !== 'public') {
          const guard = guardRouteAccess(requested, restored.session);
          setRouteState(guard.resolved);
          if (!guard.allowed && guard.denialReason) {
            setDenialReason(guard.denialReason);
            const nextHash = buildHashFromRoute(guard.resolved);
            if (window.location.hash !== nextHash) {
              window.location.hash = nextHash;
            }
          } else {
            setDenialReason(null);
          }
        }
      } else if (
        restored &&
        !restored.ok &&
        restored.code === 'MFA_REQUIRED' &&
        restored.mfaContext
      ) {
        setPendingMfaChallenge(restored.mfaContext);
        setAuthSession(INITIAL_SESSION);
        const mfaRoute: PublicRoute =
          restored.mfaContext.targetArea === 'admin'
            ? 'entrar-admin'
            : restored.mfaContext.targetArea === 'professional'
            ? 'entrar-profissional'
            : 'entrar-cliente';
        const resolved: RouteState = { area: 'public', route: mfaRoute };
        setRouteState(resolved);
        setDenialReason(restored.message);
        const nextHash = buildHashFromRoute(resolved);
        if (window.location.hash !== nextHash) {
          window.location.hash = nextHash;
        }
      } else if (requested.area !== 'public') {
        const guard = guardRouteAccess(requested, INITIAL_SESSION);
        setRouteState(guard.resolved);
        setDenialReason(
          restored && !restored.ok
            ? restored.message
            : guard.denialReason ?? null
        );
        const nextHash = buildHashFromRoute(guard.resolved);
        if (window.location.hash !== nextHash) {
          window.location.hash = nextHash;
        }
      }

      setIsRestoringAuth(false);
    };

    void syncInitialSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, supaSession) => {
      if (!isMounted) return;

      if (event === 'PASSWORD_RECOVERY') {
        setRouteState({ area: 'public', route: 'redefinir-senha' });
        const recoveryHash = buildHashFromRoute({ area: 'public', route: 'redefinir-senha' });
        if (window.location.hash !== recoveryHash) {
          window.location.hash = recoveryHash;
        }
        return;
      }

      if (event === 'SIGNED_OUT') {
        setPendingMfaChallenge(null);
        setIsSessionLocked(false);
        lastStepUpVerifiedAtRef.current = 0;
        stepUpResolverRef.current?.(false);
        stepUpResolverRef.current = null;
        setStepUpPrompt(null);
        setAuthSession(INITIAL_SESSION);
        setClients([]);
        setAppointments([]);
        setChatThreads([]);
        setPaymentRecords([]);
        setClientAdvances([]);
        setExpenseRecords([]);
        setStockItems([]);
        setStockMovements([]);
        setWaitlistItems([]);
        setNotifications([]);
        setPendingProfessionals([]);
        setLinkedClientId(null);
        setClientLinkError(null);
        setLinkedProfessionalId(null);
        setHasAttemptedProLink(false);
        setGlobalSyncError(null);
        const current = parseRouteFromHash(window.location.hash);
        const guard = guardRouteAccess(current, INITIAL_SESSION);
        setRouteState(guard.resolved);
        if (!guard.allowed && guard.denialReason) {
          setDenialReason(guard.denialReason);
        }
        const nextHash = buildHashFromRoute(guard.resolved);
        if (window.location.hash !== nextHash) {
          window.location.hash = nextHash;
        }
        return;
      }

      if (
        (event === 'SIGNED_IN' ||
          event === 'TOKEN_REFRESHED' ||
          event === 'USER_UPDATED') &&
        supaSession?.user
      ) {
        const verified = await verifyProfileFromUser(supaSession.user);
        if (!isMounted) return;

        if (!verified.ok) {
          await signOutSupabaseSession();
          if (!isMounted) return;
          setAuthSession(INITIAL_SESSION);
          const current = parseRouteFromHash(window.location.hash);
          if (current.area !== 'public') {
            const guard = guardRouteAccess(current, INITIAL_SESSION);
            setRouteState(guard.resolved);
            setDenialReason(verified.message);
            const nextHash = buildHashFromRoute(guard.resolved);
            if (window.location.hash !== nextHash) {
              window.location.hash = nextHash;
            }
          }
          return;
        }

        const mfaState = await inspectCurrentSessionMfaState();
        if (!isMounted) return;

        if (mfaState.requiresMfaChallenge) {
          const derivedArea =
            verified.session.role === 'professional'
              ? 'professional'
              : isAdminRole(verified.session.role)
              ? 'admin'
              : 'client';
          setPendingMfaChallenge({
            targetArea: derivedArea,
            userRole: verified.session.role,
            displayName: verified.session.displayName || 'Usuário',
            email: verified.session.email,
            username: verified.session.username,
            factors: mfaState.verifiedTotpFactors,
          });
          setAuthSession(INITIAL_SESSION);
          const mfaRoute: PublicRoute =
            derivedArea === 'admin'
              ? 'entrar-admin'
              : derivedArea === 'professional'
              ? 'entrar-profissional'
              : 'entrar-cliente';
          const current = parseRouteFromHash(window.location.hash);
          if (current.area !== 'public' || current.route !== mfaRoute) {
            const resolved: RouteState = { area: 'public', route: mfaRoute };
            setRouteState(resolved);
            const nextHash = buildHashFromRoute(resolved);
            if (window.location.hash !== nextHash) {
              window.location.hash = nextHash;
            }
          }
          return;
        }

        setPendingMfaChallenge(null);
        setAuthSession({
          ...verified.session,
          aal: mfaState.currentLevel ?? 'aal1',
          hasVerifiedMfa: mfaState.verifiedTotpFactors.length > 0,
        });
        const current = parseRouteFromHash(window.location.hash);
        if (current.area !== 'public') {
          const guard = guardRouteAccess(current, verified.session);
          setRouteState(guard.resolved);
          if (!guard.allowed && guard.denialReason) {
            setDenialReason(guard.denialReason);
            const nextHash = buildHashFromRoute(guard.resolved);
            if (window.location.hash !== nextHash) {
              window.location.hash = nextHash;
            }
          }
        }
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Automatic inactivity lock + timer reset on user activity + cross-tab sync & F5 persistence
  useEffect(() => {
    if (!isSupabaseConfigured || !isRealSupabaseSession(authSession)) {
      setIsSessionLocked(false);
      localStorage.removeItem('lili_session_locked');
      return;
    }

    const effectiveMinutes = Math.min(
      480,
      Math.max(5, Number(systemSettings.sessionTimeoutMinutes) || 120)
    );
    const timeoutMs = effectiveMinutes * 60_000;

    const savedLast = Number(localStorage.getItem('lili_last_activity_at'));
    if (savedLast && Date.now() - savedLast >= timeoutMs) {
      setIsSessionLocked(true);
      setSessionLockReason('inactivity');
      localStorage.setItem('lili_session_locked', 'true');
    }

    let lastTouchWrite = Date.now();

    const recordUserActivity = () => {
      if (isSessionLocked) return;
      const now = Date.now();
      if (now - lastTouchWrite >= 1000) {
        lastTouchWrite = now;
        lastActivityAtRef.current = now;
        localStorage.setItem('lili_last_activity_at', String(now));
      }
    };

    const checkInactivity = () => {
      if (isSessionLocked) return;
      const currentLast =
        Number(localStorage.getItem('lili_last_activity_at')) || lastActivityAtRef.current;
      if (Date.now() - currentLast >= timeoutMs) {
        lastStepUpVerifiedAtRef.current = 0;
        stepUpResolverRef.current?.(false);
        stepUpResolverRef.current = null;
        setStepUpPrompt(null);
        setSessionLockReason('inactivity');
        setIsSessionLocked(true);
        localStorage.setItem('lili_session_locked', 'true');
      }
    };

    const handleStorageEvent = (e: StorageEvent) => {
      if (e.key === 'lili_session_locked') {
        if (e.newValue === 'true') {
          setIsSessionLocked(true);
        } else if (e.newValue === null || e.newValue === 'false') {
          setIsSessionLocked(false);
        }
      } else if (e.key === 'lili_last_activity_at') {
        const val = Number(e.newValue);
        if (Number.isFinite(val) && val > 0) {
          lastActivityAtRef.current = val;
        }
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkInactivity();
      }
    };

    const passiveEvents: Array<keyof WindowEventMap> = [
      'mousedown',
      'keydown',
      'pointerdown',
      'scroll',
      'touchstart',
    ];
    passiveEvents.forEach((evt) =>
      window.addEventListener(evt, recordUserActivity, { passive: true })
    );
    window.addEventListener('storage', handleStorageEvent);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    const intervalId = window.setInterval(checkInactivity, 15_000);

    return () => {
      passiveEvents.forEach((evt) =>
        window.removeEventListener(evt, recordUserActivity)
      );
      window.removeEventListener('storage', handleStorageEvent);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearInterval(intervalId);
    };
  }, [authSession, isSessionLocked, systemSettings.sessionTimeoutMinutes]);

  const reloadVitrineProducts = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setIsLoadingVitrine(true);
    setVitrineLoadError(null);
    const productsRes = await fetchVitrineProducts();
    if (productsRes.ok) {
      setVitrineItems(productsRes.data);
    } else {
      setVitrineLoadError(
        productsRes.message || 'Não foi possível carregar os itens da vitrine no Supabase.'
      );
    }
    setIsLoadingVitrine(false);
  }, []);

  // Hydrate public catalog, gallery, content, social links, payment settings & system settings
  useEffect(() => {
    if (!isSupabaseConfigured) return;

    let cancelled = false;
    setIsLoadingVitrine(true);
    setVitrineLoadError(null);

    const loadPublicCatalog = async () => {
      const [
        sysRes,
        contentRes,
        socialRes,
        galleryRes,
        servicesRes,
        productsRes,
        paymentSettingsRes,
        profRes,
      ] = await Promise.all([
        fetchSystemSettings(),
        fetchPublicContentSettings(),
        fetchSocialLinks(),
        fetchGalleryItems(),
        fetchServicesCatalog(),
        fetchVitrineProducts(),
        fetchPaymentSettingsBundle(),
        fetchPublicProfessionals(),
      ]);

      if (cancelled) return;

      if (sysRes.ok) setSystemSettings(sysRes.data);
      if (contentRes.ok) {
        if (contentRes.data.visualSettings) {
          setAdminVisual((prev) => ({ ...prev, ...contentRes.data.visualSettings }));
        }
        if (contentRes.data.whatsappSettings) {
          setWhatsappSettings(contentRes.data.whatsappSettings);
        }
      }
      if (socialRes.ok && socialRes.data.length > 0) {
        setSocialNetworks(socialRes.data);
      }
      if (galleryRes.ok) {
        setGalleryItems(galleryRes.data);
      }
      if (servicesRes.ok) {
        setServiceCatalog(servicesRes.data);
      }
      if (productsRes.ok) {
        setVitrineItems(productsRes.data);
        setVitrineLoadError(null);
      } else {
        setVitrineLoadError(
          productsRes.message || 'Erro ao carregar produtos da vitrine no Supabase.'
        );
      }
      setIsLoadingVitrine(false);
      if (paymentSettingsRes.ok) {
        setPixSettings(paymentSettingsRes.data.pixSettings);
        setCreditCardConfig(paymentSettingsRes.data.cardConfig);
        setAlternativePaymentConfig(paymentSettingsRes.data.alternativeConfig);
      }
      if (profRes.ok) {
        setProfessionalsList(profRes.data);
      }
    };

    void loadPublicCatalog();
    return () => {
      cancelled = true;
    };
  }, []);

  // Hydrate role-scoped operational data from Supabase when authenticated
  const refreshAuthenticatedData = useCallback(async (session: AuthSession) => {
    if (!isSupabaseConfigured || !isRealSupabaseSession(session)) return;

    if (session.role === 'client') {
      const linkRes = await ensureClientProfileLink({
        name: session.displayName,
        email: session.email,
        phone: session.phone,
      });

      if (linkRes.ok) {
        setLinkedClientId(linkRes.data.id);
        setClientLinkError(null);
      } else {
        setLinkedClientId(null);
        setClientLinkError(linkRes.message);
      }

      const [clientsRes, profsRes, apptsRes, waitlistRes, threadsRes, notifRes, payRes, advRes] =
        await Promise.all([
          fetchClients(),
          fetchPublicProfessionals(),
          fetchAppointments(),
          fetchWaitlist(),
          fetchChatThreads({
            viewerProfileId: session.userId,
            viewerRole: 'client',
          }),
          fetchNotifications(),
          fetchPaymentRecords(),
          fetchClientAdvances(linkRes.ok ? linkRes.data.id : undefined),
        ]);

      if (clientsRes.ok) {
        setClients(
          linkRes.ok && !clientsRes.data.some((c) => c.id === linkRes.data.id)
            ? [linkRes.data, ...clientsRes.data]
            : clientsRes.data
        );
      } else if (linkRes.ok) {
        setClients([linkRes.data]);
      }
      if (profsRes.ok) setProfessionalsList(profsRes.data);
      if (apptsRes.ok) setAppointments(apptsRes.data);
      if (waitlistRes.ok) setWaitlistItems(waitlistRes.data);
      if (threadsRes.ok) setChatThreads(threadsRes.data);
      if (notifRes.ok) setNotifications(notifRes.data);
      if (payRes.ok) setPaymentRecords(payRes.data);
      if (advRes.ok) setClientAdvances(advRes.data);
      return;
    }

    if (session.role === 'professional') {
      const linkRes = await linkProfessionalAccount();
      setHasAttemptedProLink(true);
      setLinkedProfessionalId(linkRes.ok ? (linkRes.data?.professionalId ?? null) : null);

      const [clientsRes, profsRes, apptsRes, waitlistRes, threadsRes, notifRes, payRes] =
        await Promise.all([
          fetchClients(),
          fetchProfessionals(),
          fetchAppointments(),
          fetchWaitlist(),
          fetchChatThreads({
            viewerProfileId: session.userId,
            viewerRole: 'professional',
          }),
          fetchNotifications(),
          fetchPaymentRecords(),
        ]);

      if (clientsRes.ok) setClients(clientsRes.data);
      if (profsRes.ok) setProfessionalsList(profsRes.data);
      if (apptsRes.ok) setAppointments(apptsRes.data);
      if (waitlistRes.ok) setWaitlistItems(waitlistRes.data);
      if (threadsRes.ok) setChatThreads(threadsRes.data);
      if (notifRes.ok) setNotifications(notifRes.data);
      if (payRes.ok) setPaymentRecords(payRes.data);
      return;
    }

    if (isAdminRole(session.role)) {
      const [
        clientsRes,
        profsRes,
        apptsRes,
        waitlistRes,
        threadsRes,
        notifRes,
        payRes,
        expRes,
        stockRes,
        movRes,
        pendingRes,
        advRes,
      ] = await Promise.all([
        fetchClients(),
        fetchProfessionals(),
        fetchAppointments(),
        fetchWaitlist(),
        fetchChatThreads({
          viewerProfileId: session.userId,
          viewerRole: 'admin',
        }),
        fetchNotifications(),
        fetchPaymentRecords(),
        fetchExpenses(),
        fetchStockItems(),
        fetchStockMovements(),
        fetchPendingProfessionalRequests(),
        fetchClientAdvances(),
      ]);

      if (clientsRes.ok) setClients(clientsRes.data);
      if (profsRes.ok) setProfessionalsList(profsRes.data);
      if (apptsRes.ok) setAppointments(apptsRes.data);
      if (waitlistRes.ok) setWaitlistItems(waitlistRes.data);
      if (threadsRes.ok) setChatThreads(threadsRes.data);
      if (notifRes.ok) setNotifications(notifRes.data);
      if (payRes.ok) setPaymentRecords(payRes.data);
      if (expRes.ok) setExpenseRecords(expRes.data);
      if (stockRes.ok) setStockItems(stockRes.data);
      if (movRes.ok) setStockMovements(movRes.data);
      if (pendingRes.ok) setPendingProfessionals(pendingRes.data);
      if (advRes.ok) setClientAdvances(advRes.data);
    }
  }, []);

  useEffect(() => {
    if (isSupabaseConfigured && isRealSupabaseSession(authSession)) {
      void refreshAuthenticatedData(authSession);
    }
  }, [authSession, refreshAuthenticatedData]);

  // Realtime chat messages + scoped operational changes subscription
  useEffect(() => {
    if (!isSupabaseConfigured || !isRealSupabaseSession(authSession)) return;

    const viewerProfileId = authSession.userId;
    const viewerRoleHint: 'client' | 'professional' | 'admin' =
      authSession.role === 'client'
        ? 'client'
        : authSession.role === 'professional'
        ? 'professional'
        : 'admin';

    const unsubscribeChat = subscribeToChatMessages(
      ({ type, message: incomingMsg }) => {
        const convId = incomingMsg.conversationId || incomingMsg.threadId;
        if (!convId) return;

        if (type === 'UPDATE') {
          setChatThreads((prev) =>
            prev.map((thread) => {
              if (thread.id !== convId) return thread;
              if (incomingMsg.deletedAtISO) {
                return {
                  ...thread,
                  messages: thread.messages.filter((m) => m.id !== incomingMsg.id),
                };
              }
              return {
                ...thread,
                messages: thread.messages.map((m) =>
                  m.id === incomingMsg.id
                    ? {
                        ...m,
                        text: incomingMsg.text,
                        messageType: incomingMsg.messageType ?? m.messageType,
                        mediaUrl: incomingMsg.mediaUrl ?? m.mediaUrl,
                        imagePreview: incomingMsg.imagePreview ?? m.imagePreview,
                        editedAtISO: incomingMsg.editedAtISO ?? m.editedAtISO,
                      }
                    : m
                ),
              };
            })
          );
          return;
        }

        if (incomingMsg.deletedAtISO) return;

        let threadFound = false;
        setChatThreads((prev) =>
          prev.map((thread) => {
            if (thread.id !== convId) return thread;
            threadFound = true;
            if (thread.messages.some((m) => m.id === incomingMsg.id)) return thread;

            const participant = incomingMsg.senderId
              ? thread.participants?.find((p) => p.profileId === incomingMsg.senderId)
              : undefined;
            const enrichedMsg: DirectChatMessage = {
              ...incomingMsg,
              senderRole: participant?.role ?? incomingMsg.senderRole,
              senderName: incomingMsg.senderName || participant?.fullName || '',
              senderAvatar: incomingMsg.senderAvatar || participant?.avatarUrl || '',
            };
            const isFromSelf = Boolean(
              viewerProfileId && incomingMsg.senderId === viewerProfileId
            );

            return {
              ...thread,
              updatedAtISO: incomingMsg.createdAtISO ?? thread.updatedAtISO,
              messages: [...thread.messages, enrichedMsg],
              unreadForProfessional:
                !isFromSelf && enrichedMsg.senderRole === 'client'
                  ? (thread.unreadForProfessional ?? 0) + 1
                  : thread.unreadForProfessional,
              unreadForClient:
                !isFromSelf && enrichedMsg.senderRole !== 'client'
                  ? (thread.unreadForClient ?? 0) + 1
                  : thread.unreadForClient,
            };
          })
        );

        if (!threadFound) {
          void fetchChatThreads({
            viewerProfileId,
            viewerRole: viewerRoleHint,
          }).then((res) => {
            if (res.ok) setChatThreads(res.data);
          });
        }
      },
      {
        viewerProfileId,
        viewerRole: viewerRoleHint,
      }
    );

    if (!supabase) {
      return () => {
        unsubscribeChat?.();
      };
    }

    const opChannel = supabase
      .channel(`salao_lili_ops_${authSession.role}_${authSession.userId ?? 'anon'}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'appointments' },
        () => {
          void fetchAppointments().then((res) => {
            if (res.ok) setAppointments(res.data);
          });
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'payment_records' },
        () => {
          void fetchPaymentRecords().then((res) => {
            if (res.ok) setPaymentRecords(res.data);
          });
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'client_advances' },
        () => {
          void fetchClientAdvances(
            authSession.role === 'client' ? linkedClientId ?? undefined : undefined
          ).then((res) => {
            if (res.ok) setClientAdvances(res.data);
          });
        }
      );

    if (isAdminRole(authSession.role)) {
      opChannel
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'stock_items' },
          () => {
            void fetchStockItems().then((res) => {
              if (res.ok) setStockItems(res.data);
            });
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'profiles' },
          () => {
            void fetchPendingProfessionalRequests().then((res) => {
              if (res.ok) setPendingProfessionals(res.data);
            });
          }
        );
    }

    opChannel.subscribe();

    return () => {
      unsubscribeChat?.();
      void supabase?.removeChannel(opChannel);
    };
  }, [authSession, linkedClientId]);

  // Load global 3D cinematic opening preference from Supabase once at app startup
  const refreshOpening3dSetting = useCallback(async () => {
    setIsCheckingOpening3d(true);
    const result = await fetchGlobalOpening3dSetting();
    setOpening3dSetting(result);
    setIsCheckingOpening3d(false);
    return result;
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setIsCheckingOpening3d(false);
      hasHandledStartupOpeningRef.current = true;
      return;
    }

    let cancelled = false;
    const bootCurtainTimeout = window.setTimeout(() => {
      if (!cancelled) {
        setIsCheckingOpening3d(false);
      }
    }, 1200);

    void fetchGlobalOpening3dSetting().then((result) => {
      if (cancelled) return;
      window.clearTimeout(bootCurtainTimeout);
      setOpening3dSetting(result);
      setIsCheckingOpening3d(false);
      if (!hasHandledStartupOpeningRef.current) {
        hasHandledStartupOpeningRef.current = true;
        const resolved = resolveEffectiveOpeningState(result);
        if (resolved.shouldPlayOnStartup) {
          setStartupOpeningModelId(resolved.activeModelId);
          setShowStartupOpening3D(true);
        }
      }
    });

    return () => {
      cancelled = true;
      window.clearTimeout(bootCurtainTimeout);
    };
  }, []);

  const handleStartupOpeningComplete = useCallback(() => {
    hasHandledStartupOpeningRef.current = true;
    setShowStartupOpening3D(false);
  }, []);

  const handleToggleOpening3d = useCallback(
    async (nextEnabled: boolean) => {
      setIsSavingOpening3d(true);
      const updated = await saveGlobalOpening3dSetting(
        nextEnabled,
        authSession,
        opening3dSetting
      );
      setOpening3dSetting(updated);
      setIsSavingOpening3d(false);
    },
    [authSession, opening3dSetting]
  );

  const handleSaveOpening3dConfig = useCallback(
    async (nextConfig: Opening3DGalleryConfig) => {
      setIsSavingOpening3dConfig(true);
      const updated = await saveGlobalOpening3dConfig(
        nextConfig,
        authSession,
        opening3dSetting
      );
      setOpening3dSetting(updated);
      setIsSavingOpening3dConfig(false);
    },
    [authSession, opening3dSetting]
  );

  // Initial URL guard sync & direct hash URL manipulation guard
  useEffect(() => {
    if (isRestoringAuth && initialParsedRouteRef.current.area !== 'public') {
      return;
    }

    const initialParsed = parseRouteFromHash(window.location.hash);
    const initialGuard = guardRouteAccess(initialParsed, authSession);
    if (!initialGuard.allowed && initialGuard.denialReason) {
      setDenialReason(initialGuard.denialReason);
    }
    const resolvedHash = buildHashFromRoute(initialGuard.resolved);
    if (window.location.hash !== resolvedHash) {
      window.location.hash = resolvedHash;
    }

    const handleHashChange = () => {
      const parsed = parseRouteFromHash(window.location.hash);
      const guard = guardRouteAccess(parsed, authSession);
      setRouteState(guard.resolved);
      if (!guard.allowed && guard.denialReason) {
        setDenialReason(guard.denialReason);
      }
      const enforcedHash = buildHashFromRoute(guard.resolved);
      if (window.location.hash !== enforcedHash) {
        window.location.hash = enforcedHash;
      }
      if (
        guard.allowed &&
        guard.resolved.area !== 'public' &&
        authSession.authMode === 'supabase'
      ) {
        void revalidateProtectedAccess(guard.resolved.area);
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [authSession, isRestoringAuth, revalidateProtectedAccess]);

  // Global ESC support for Admin appointment modal
  useEffect(() => {
    if (!isNewAppointmentOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsNewAppointmentOpen(false);
        setFittingWaitlistId(null);
        setNewAppointmentError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isNewAppointmentOpen]);

  // Reset transient UI state between profile switches so permissions/filters never leak
  const resetCrossProfileUiState = useCallback(() => {
    setHeaderSearch('');
    setIsNewAppointmentOpen(false);
    setFittingWaitlistId(null);
    setNewAppointmentError(null);
    setNewClient('');
    setAppointmentFilter('todos');
    setClientHistoryTab('servicos');
    setPreselectedServiceId(null);
    setBellaAdminPrefill(null);
    setBellaPublicPrefill(null);
    setDenialReason(null);
  }, []);

  // Notifications helpers
  const emitAppNotification = useCallback(
    async (params: {
      userId?: string;
      targetRole: AreaRole | 'all';
      title: string;
      message: string;
      category: AppNotification['category'];
      relatedRoute?: string;
    }) => {
      if (isSupabaseConfigured && isRealSupabaseSession(authSessionRef.current)) {
        const res = await createNotificationRecord(params);
        if (res.ok) {
          setNotifications((prev) => [res.data, ...prev]);
          return;
        }
      }
      const localNotif: AppNotification = {
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: params.userId,
        targetRole: params.targetRole,
        title: params.title,
        message: params.message,
        category: params.category,
        relatedRoute: params.relatedRoute,
        read: false,
        createdAt: new Date().toISOString(),
      };
      setNotifications((prev) => [localNotif, ...prev]);
    },
    []
  );

  const handleMarkNotificationRead = useCallback(async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    if (isSupabaseConfigured && isValidUUID(id)) {
      await markNotificationAsRead(id);
    }
  }, []);

  // Authentication, session lock & sensitive-operation step-up handlers
  const handleLockSessionNow = useCallback(() => {
    lastStepUpVerifiedAtRef.current = 0;
    stepUpResolverRef.current?.(false);
    stepUpResolverRef.current = null;
    setStepUpPrompt(null);
    setSessionLockReason('manual');
    setIsSessionLocked(true);
    localStorage.setItem('lili_session_locked', 'true');
  }, []);

  const handleUnlockSession = useCallback(async () => {
    const now = Date.now();
    lastActivityAtRef.current = now;
    lastStepUpVerifiedAtRef.current = now;
    setIsSessionLocked(false);
    localStorage.removeItem('lili_session_locked');
    localStorage.setItem('lili_last_activity_at', String(now));
    if (isSupabaseConfigured && isRealSupabaseSession(authSessionRef.current)) {
      const mfaState = await inspectCurrentSessionMfaState();
      setAuthSession((prev) => ({
        ...prev,
        aal: mfaState.currentLevel ?? prev.aal,
        hasVerifiedMfa: mfaState.verifiedTotpFactors.length > 0,
      }));
    }
  }, []);

  const requestAdminStepUp = useCallback(
    async (actionTitle: string, actionDescription: string): Promise<boolean> => {
      if (
        !isSupabaseConfigured ||
        !isRealSupabaseSession(authSessionRef.current) ||
        !isAdminRole(authSessionRef.current.role)
      ) {
        return true;
      }
      const STEP_UP_GRACE_MS = 3 * 60 * 1000;
      if (Date.now() - lastStepUpVerifiedAtRef.current < STEP_UP_GRACE_MS) {
        return true;
      }
      if (stepUpResolverRef.current) {
        stepUpResolverRef.current(false);
        stepUpResolverRef.current = null;
      }
      return new Promise<boolean>((resolve) => {
        stepUpResolverRef.current = resolve;
        setStepUpPrompt({
          isOpen: true,
          actionTitle,
          actionDescription,
        });
      });
    },
    []
  );

  const handleStepUpVerified = useCallback(async () => {
    const now = Date.now();
    lastActivityAtRef.current = now;
    lastStepUpVerifiedAtRef.current = now;
    localStorage.setItem('lili_last_activity_at', String(now));
    setStepUpPrompt(null);
    if (isSupabaseConfigured && isRealSupabaseSession(authSessionRef.current)) {
      const mfaState = await inspectCurrentSessionMfaState();
      setAuthSession((prev) => ({
        ...prev,
        aal: mfaState.currentLevel ?? prev.aal,
        hasVerifiedMfa: mfaState.verifiedTotpFactors.length > 0,
      }));
    }
    const resolve = stepUpResolverRef.current;
    stepUpResolverRef.current = null;
    resolve?.(true);
  }, []);

  const handleStepUpCancel = useCallback(() => {
    setStepUpPrompt(null);
    const resolve = stepUpResolverRef.current;
    stepUpResolverRef.current = null;
    resolve?.(false);
  }, []);

  const handleAuthenticate = (newSession: AuthSession) => {
    resetCrossProfileUiState();
    setPendingMfaChallenge(null);
    setIsSessionLocked(false);
    localStorage.removeItem('lili_session_locked');
    const now = Date.now();
    lastActivityAtRef.current = now;
    localStorage.setItem('lili_last_activity_at', String(now));
    lastStepUpVerifiedAtRef.current = 0;
    setAuthSession(newSession);
    if (newSession.role === 'client') {
      navigateWithGuard('client', 'perfil', newSession);
    } else if (newSession.role === 'professional') {
      navigateWithGuard('professional', 'perfil', newSession);
    } else if (isAdminRole(newSession.role)) {
      navigateWithGuard('admin', 'dashboard', newSession);
    }
  };

  const handleLogoutToPublic = async () => {
    await signOutSupabaseSession();
    const resetSession: AuthSession = { role: 'public', isDemoAuth: false };
    resetCrossProfileUiState();
    setPendingMfaChallenge(null);
    setIsSessionLocked(false);
    localStorage.removeItem('lili_session_locked');
    localStorage.removeItem('lili_last_activity_at');
    lastStepUpVerifiedAtRef.current = 0;
    stepUpResolverRef.current?.(false);
    stepUpResolverRef.current = null;
    setStepUpPrompt(null);
    setAuthSession(resetSession);
    setLinkedClientId(null);
    setClientLinkError(null);
    setLinkedProfessionalId(null);
    setHasAttemptedProLink(false);
    setGlobalSyncError(null);
    navigateWithGuard('public', 'inicio', resetSession);
  };

  // Gallery Admin CRUD handlers
  const handleAddGalleryItem = async (item: GalleryMediaItem) => {
    if (isSupabaseConfigured && isRealSupabaseSession(authSession)) {
      const res = await upsertGalleryItemRecord({
        title: item.title,
        description: item.description,
        category: item.category,
        mediaType: item.mediaType,
        src: item.src,
        imageAdjustment: item.imageAdjustment,
        published: item.published,
        storageTarget: 'supabase-storage',
      });
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao salvar item da galeria no Supabase.');
        return;
      }
      setGalleryItems((prev) => [res.data, ...prev]);
      return;
    }
    setGalleryItems((prev) => [item, ...prev]);
  };

  const handleUpdateGalleryItem = async (updated: GalleryMediaItem) => {
    if (isSupabaseConfigured && isRealSupabaseSession(authSession) && isValidUUID(updated.id)) {
      const res = await upsertGalleryItemRecord(updated);
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao atualizar item da galeria no Supabase.');
        return;
      }
      setGalleryItems((prev) => prev.map((i) => (i.id === updated.id ? res.data : i)));
      return;
    }
    setGalleryItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
  };

  const handleToggleGalleryPublish = async (itemId: string) => {
    const target = galleryItems.find((i) => i.id === itemId);
    if (!target) return;
    const toggled = { ...target, published: !target.published };
    if (isSupabaseConfigured && isRealSupabaseSession(authSession) && isValidUUID(itemId)) {
      const res = await upsertGalleryItemRecord(toggled);
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao alterar publicação na galeria.');
        return;
      }
      setGalleryItems((prev) => prev.map((i) => (i.id === itemId ? res.data : i)));
      return;
    }
    setGalleryItems((prev) => prev.map((i) => (i.id === itemId ? toggled : i)));
  };

  const handleDeleteGalleryItem = async (itemId: string) => {
    if (isSupabaseConfigured && isRealSupabaseSession(authSession) && isValidUUID(itemId)) {
      const res = await deleteGalleryItemRecord(itemId);
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao remover item da galeria no Supabase.');
        return;
      }
    }
    setGalleryItems((prev) => prev.filter((i) => i.id !== itemId));
  };

  // Client & Professional mutations
  const handleAddClient = async (client: ClientProfile) => {
    if (isSupabaseConfigured && isRealSupabaseSession(authSession)) {
      const res = await createClientRecord(client);
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao cadastrar cliente no Supabase.');
        return;
      }
      setClients((prev) => [res.data, ...prev]);
      return;
    }
    setClients((prev) => [client, ...prev]);
  };

  const handleUpdateClientTier = async (clientId: string, tier: ClientTier) => {
    if (isSupabaseConfigured && isRealSupabaseSession(authSession) && isValidUUID(clientId)) {
      const res = await updateClientRecord(clientId, { tier });
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao atualizar classificação do cliente.');
        return;
      }
      setClients((prev) => prev.map((c) => (c.id === clientId ? { ...c, ...res.data } : c)));
      return;
    }
    setClients((prev) => prev.map((c) => (c.id === clientId ? { ...c, tier } : c)));
  };

  const handleUpdateClient = async (
    clientId: string,
    patch: Partial<ClientProfile>
  ): Promise<{ ok: boolean; message?: string }> => {
    if (isSupabaseConfigured && isRealSupabaseSession(authSession)) {
      if (!isValidUUID(clientId)) {
        const msg = 'Ficha do cliente não vinculada ao Supabase.';
        reportSyncError(msg);
        return { ok: false, message: msg };
      }
      const res = await updateClientRecord(clientId, patch);
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao atualizar dados do cliente no Supabase.');
        return { ok: false, message: res.message };
      }
      setClients((prev) => prev.map((c) => (c.id === clientId ? { ...c, ...res.data } : c)));
      return { ok: true, message: res.message || 'Dados atualizados com sucesso.' };
    }
    setClients((prev) => prev.map((c) => (c.id === clientId ? { ...c, ...patch } : c)));
    return { ok: true, message: 'Dados atualizados nesta sessão.' };
  };

  const handleAddProfessional = async (
    prof: ProfessionalProfile & { password?: string }
  ): Promise<{ ok: boolean; message?: string }> => {
    const confirmed = await requestAdminStepUp(
      'Cadastrar Novo Profissional',
      `Confirme sua identidade para criar o acesso administrativo/profissional de ${prof.name}.`
    );
    if (!confirmed) {
      return {
        ok: false,
        message: 'Operação cancelada: confirmação de segurança não realizada.',
      };
    }

    if (isSupabaseConfigured && isRealSupabaseSession(authSession)) {
      const res = await createProfessionalViaEdgeFunction(prof);
      if (!res.ok) {
        reportSyncError(
          res.message || 'Erro ao cadastrar profissional via Edge Function admin-create-professional.'
        );
        return { ok: false, message: res.message };
      }
      const refreshed = await fetchProfessionals();
      if (refreshed.ok && refreshed.data) {
        setProfessionalsList(refreshed.data);
      } else {
        setProfessionalsList((prev) => [res.data, ...prev]);
      }
      return { ok: true, message: 'Profissional cadastrado com sucesso!' };
    }
    setProfessionalsList((prev) => [prof, ...prev]);
    return { ok: true, message: 'Profissional adicionado na sessão.' };
  };

  const handleUpdateProfessionalStatus = async (profId: string, status: ProfessionalStatus) => {
    if (isSupabaseConfigured && isRealSupabaseSession(authSession) && isValidUUID(profId)) {
      const res = await updateProfessionalRecord(profId, { status });
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao atualizar disponibilidade do profissional.');
        return;
      }
      setProfessionalsList((prev) =>
        prev.map((p) => (p.id === profId ? { ...p, status: res.data.status } : p))
      );
      return;
    }
    setProfessionalsList((prev) =>
      prev.map((p) => (p.id === profId ? { ...p, status } : p))
    );
  };

  const handleUpdateProfessional = async (
    profId: string,
    patch: Partial<ProfessionalProfile>
  ): Promise<{ ok: boolean; message?: string }> => {
    if (
      isAdminRole(authSession.role) &&
      ('commissionRate' in patch || 'isActive' in patch || 'role' in patch || 'profileId' in patch)
    ) {
      const confirmed = await requestAdminStepUp(
        'Alterar Permissões ou Comissão de Profissional',
        'Operação administrativa sensível: revalide sua autenticação para aplicar esta alteração.'
      );
      if (!confirmed) {
        return {
          ok: false,
          message: 'Alteração cancelada: confirmação de segurança não realizada.',
        };
      }
    }

    if (isSupabaseConfigured && isRealSupabaseSession(authSession)) {
      if (!isValidUUID(profId)) {
        const msg = 'Profissional sem vínculo válido no Supabase.';
        reportSyncError(msg);
        return { ok: false, message: msg };
      }
      const res = await updateProfessionalRecord(profId, patch, {
        allowAdminFields: isAdminRole(authSession.role),
        allowCommissionChange: isAdminRole(authSession.role),
      });
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao atualizar perfil do profissional.');
        return { ok: false, message: res.message };
      }
      setProfessionalsList((prev) =>
        prev.map((p) => (p.id === profId ? { ...p, ...res.data } : p))
      );
      return { ok: true, message: 'Perfil profissional atualizado.' };
    }
    setProfessionalsList((prev) =>
      prev.map((p) => (p.id === profId ? { ...p, ...patch } : p))
    );
    return { ok: true, message: 'Perfil profissional atualizado.' };
  };

  const handleDeleteProfessional = async (profId: string) => {
    const confirmed = await requestAdminStepUp(
      'Desativar Profissional da Equipe',
      'Desativação segura da conta profissional (profiles.is_active = false), preservando histórico, agendamentos e conversas.'
    );
    if (!confirmed) return;

    if (isSupabaseConfigured && isRealSupabaseSession(authSession) && isValidUUID(profId)) {
      const res = await deleteProfessionalRecord(profId);
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao desativar profissional no Supabase.');
        return;
      }
    }
    setProfessionalsList((prev) => prev.filter((p) => p.id !== profId));
  };

  const handleApprovePendingProfessional = async (
    userId: string,
    commissionRate: number
  ): Promise<{ ok: boolean; message: string }> => {
    if (!isSupabaseConfigured || !isRealSupabaseSession(authSession)) {
      return { ok: false, message: 'Conecte ao banco para aprovar cadastros.' };
    }
    const confirmed = await requestAdminStepUp(
      'Aprovar Profissional Pendente',
      'Liberar acesso ao Painel Profissional exige confirmação adicional de segurança.'
    );
    if (!confirmed) {
      return {
        ok: false,
        message: 'Aprovação cancelada: confirmação de segurança não realizada.',
      };
    }

    const res = await approveProfessionalRequest(userId, commissionRate);
    if (res.ok) {
      const [pendingRes, profsRes] = await Promise.all([
        fetchPendingProfessionalRequests(),
        fetchProfessionals(),
      ]);
      if (pendingRes.ok) setPendingProfessionals(pendingRes.data);
      if (profsRes.ok) setProfessionalsList(profsRes.data);
      void emitAppNotification({
        targetRole: 'admin',
        title: 'Profissional aprovado',
        message: 'Novo profissional ativado na equipe do Salão da Lili.',
        category: 'sistema',
        relatedRoute: 'profissionais',
      });
    }
    return { ok: res.ok, message: res.message || '' };
  };

  const handleRejectPendingProfessional = async (
    userId: string
  ): Promise<{ ok: boolean; message: string }> => {
    if (!isSupabaseConfigured || !isRealSupabaseSession(authSession)) {
      return { ok: false, message: 'Conecte ao banco para recusar cadastros.' };
    }
    const confirmed = await requestAdminStepUp(
      'Recusar Solicitação Profissional',
      'Confirme sua identidade antes de recusar esta solicitação de cadastro.'
    );
    if (!confirmed) {
      return {
        ok: false,
        message: 'Recusa cancelada: confirmação de segurança não realizada.',
      };
    }

    const res = await rejectProfessionalRequest(userId);
    if (res.ok) {
      const pendingRes = await fetchPendingProfessionalRequests();
      if (pendingRes.ok) setPendingProfessionals(pendingRes.data);
    }
    return { ok: res.ok, message: res.message || '' };
  };

  // Services catalog & Vitrine sync
  const handleSaveService = async (
    serviceInput: Omit<ServiceCatalogItem, 'id'> & { id?: string }
  ): Promise<{ ok: boolean; message: string }> => {
    if (isSupabaseConfigured && isRealSupabaseSession(authSession)) {
      const res = await upsertServiceRecord(serviceInput);
      if (!res.ok) return { ok: false, message: res.message };
      setServiceCatalog((prev) => {
        const exists = prev.some((s) => s.id === res.data.id);
        return exists
          ? prev.map((s) => (s.id === res.data.id ? res.data : s))
          : [res.data, ...prev];
      });
      return { ok: true, message: res.message || 'Serviço salvo no catálogo.' };
    }

    const savedId = serviceInput.id || `svc-${Date.now()}`;
    const saved: ServiceCatalogItem = { ...serviceInput, id: savedId };
    setServiceCatalog((prev) => {
      const exists = prev.some((s) => s.id === savedId);
      return exists ? prev.map((s) => (s.id === savedId ? saved : s)) : [saved, ...prev];
    });
    return { ok: true, message: 'Serviço atualizado no catálogo.' };
  };

  const handleDeleteService = async (
    serviceId: string
  ): Promise<{ ok: boolean; message: string }> => {
    const confirmed = await requestAdminStepUp(
      'Excluir Serviço do Catálogo',
      'Confirme sua identidade para remover este serviço permanentemente.'
    );
    if (!confirmed) {
      return { ok: false, message: 'Exclusão cancelada por falta de reautenticação.' };
    }
    if (isSupabaseConfigured && isRealSupabaseSession(authSession) && isValidUUID(serviceId)) {
      const res = await deleteServiceRecord(serviceId);
      if (!res.ok) return { ok: false, message: res.message };
    }
    setServiceCatalog((prev) => prev.filter((s) => s.id !== serviceId));
    return { ok: true, message: 'Serviço removido.' };
  };

  const handleCreateVitrineItem = async (
    itemInput: Omit<VitrineItem, 'id'>
  ): Promise<{ ok: boolean; message?: string }> => {
    if (isSupabaseConfigured) {
      if (!isRealSupabaseSession(authSession)) {
        return {
          ok: false,
          message: 'Faça login administrativo autenticado para salvar na vitrine.',
        };
      }
      const res = await upsertVitrineProduct(itemInput);
      if (!res.ok) {
        return {
          ok: false,
          message: res.message || 'Erro ao cadastrar item da vitrine no Supabase.',
        };
      }
      setVitrineItems((prev) => [...prev, res.data]);
      return { ok: true, message: res.message || 'Item cadastrado na vitrine.' };
    }

    const created: VitrineItem = { ...itemInput, id: `vit-${Date.now()}` };
    setVitrineItems((prev) => [...prev, created]);
    return { ok: true, message: 'Item adicionado à vitrine.' };
  };

  const handleUpdateVitrineItem = async (
    itemId: string,
    patch: Partial<VitrineItem>
  ): Promise<{ ok: boolean; message?: string }> => {
    const existing = vitrineItems.find((i) => i.id === itemId);
    if (!existing) {
      return { ok: false, message: 'Item não encontrado na vitrine.' };
    }
    const updated: VitrineItem = { ...existing, ...patch };

    if (isSupabaseConfigured) {
      if (!isRealSupabaseSession(authSession)) {
        return {
          ok: false,
          message: 'Sessão administrativa expirada ou não autenticada.',
        };
      }
      if (isValidUUID(itemId)) {
        const res = await upsertVitrineProduct(updated);
        if (!res.ok) {
          return {
            ok: false,
            message: res.message || 'Erro ao atualizar item da vitrine no Supabase.',
          };
        }
        setVitrineItems((prev) =>
          prev.map((item) => (item.id === itemId ? res.data : item))
        );
        return { ok: true, message: res.message || 'Item atualizado na vitrine.' };
      }
    }

    setVitrineItems((prev) =>
      prev.map((item) => (item.id === itemId ? updated : item))
    );
    return { ok: true, message: 'Item atualizado na vitrine.' };
  };

  const handleDeleteVitrineItem = async (
    itemId: string
  ): Promise<{ ok: boolean; message?: string }> => {
    const confirmed = await requestAdminStepUp(
      'Excluir Item da Vitrine',
      'Confirme sua identidade para remover este item da vitrine.'
    );
    if (!confirmed) {
      return { ok: false, message: 'Exclusão cancelada: confirmação não realizada.' };
    }
    if (isSupabaseConfigured && isRealSupabaseSession(authSession) && isValidUUID(itemId)) {
      const res = await deleteVitrineProduct(itemId);
      if (!res.ok) {
        return {
          ok: false,
          message: res.message || 'Erro ao excluir item da vitrine no Supabase.',
        };
      }
    }
    setVitrineItems((prev) => prev.filter((item) => item.id !== itemId));
    return { ok: true, message: 'Item removido da vitrine.' };
  };

  // Stock CRUD & movement handlers
  const handleSaveStockItem = async (
    itemInput: Omit<StockItem, 'id' | 'status'> & { id?: string }
  ): Promise<{ ok: boolean; message: string }> => {
    if (isSupabaseConfigured && isRealSupabaseSession(authSession)) {
      const res = await upsertStockItem(itemInput);
      if (!res.ok) return { ok: false, message: res.message };
      setStockItems((prev) => {
        const exists = prev.some((i) => i.id === res.data.id);
        return exists
          ? prev.map((i) => (i.id === res.data.id ? res.data : i))
          : [res.data, ...prev];
      });
      return { ok: true, message: res.message || 'Item salvo no estoque.' };
    }

    const status: StockItem['status'] =
      itemInput.quantity <= Math.max(1, itemInput.minAlert * 0.5)
        ? 'Crítico'
        : itemInput.quantity <= itemInput.minAlert
        ? 'Atenção'
        : 'Adequado';
    const savedId = itemInput.id || `stk-${Date.now()}`;
    const saved: StockItem = {
      ...itemInput,
      id: savedId,
      status,
      updatedAt: new Date().toISOString(),
    };
    setStockItems((prev) => {
      const exists = prev.some((i) => i.id === savedId);
      return exists ? prev.map((i) => (i.id === savedId ? saved : i)) : [saved, ...prev];
    });
    return { ok: true, message: 'Item de estoque atualizado.' };
  };

  const handleDeleteStockItem = async (
    itemId: string
  ): Promise<{ ok: boolean; message: string }> => {
    const confirmed = await requestAdminStepUp(
      'Excluir Item de Estoque',
      'Confirme sua identidade para remover este item do controle de estoque.'
    );
    if (!confirmed) {
      return { ok: false, message: 'Exclusão cancelada: confirmação não realizada.' };
    }
    if (isSupabaseConfigured && isRealSupabaseSession(authSession) && isValidUUID(itemId)) {
      const res = await deleteStockItem(itemId);
      if (!res.ok) return { ok: false, message: res.message };
    }
    setStockItems((prev) => prev.filter((i) => i.id !== itemId));
    return { ok: true, message: 'Item removido do estoque.' };
  };

  const handleRegisterStockMovement = async (params: {
    item: StockItem;
    type: StockMovement['type'];
    amount: number;
    reason: string;
  }): Promise<{ ok: boolean; message: string }> => {
    const actorName = authSession.displayName || adminVisual.adminName || 'Administração';
    if (
      isSupabaseConfigured &&
      isRealSupabaseSession(authSession) &&
      isValidUUID(params.item.id)
    ) {
      const res = await registerStockMovement({ ...params, actorName });
      if (!res.ok) return { ok: false, message: res.message };
      setStockItems((prev) =>
        prev.map((i) => (i.id === res.data.updatedItem.id ? res.data.updatedItem : i))
      );
      setStockMovements((prev) => [res.data.movement, ...prev]);
      if (res.data.updatedItem.status === 'Crítico') {
        void emitAppNotification({
          targetRole: 'admin',
          title: 'Estoque crítico',
          message: `${res.data.updatedItem.name} atingiu ${res.data.updatedItem.quantity} ${res.data.updatedItem.unit}.`,
          category: 'estoque',
          relatedRoute: 'estoque',
        });
      }
      return { ok: true, message: 'Movimentação registrada no estoque.' };
    }

    const val = Number(params.amount);
    if (!Number.isFinite(val) || val < 0) {
      return { ok: false, message: 'Quantidade inválida.' };
    }
    if (params.type === 'OUT' && val > params.item.quantity) {
      return { ok: false, message: 'Saída maior que o saldo disponível.' };
    }
    const prevQty = params.item.quantity;
    const nextQty =
      params.type === 'IN' ? prevQty + val : params.type === 'OUT' ? prevQty - val : val;
    const delta = nextQty - prevQty;
    const nextStatus: StockItem['status'] =
      nextQty <= Math.max(1, params.item.minAlert * 0.5)
        ? 'Crítico'
        : nextQty <= params.item.minAlert
        ? 'Atenção'
        : 'Adequado';

    setStockItems((prev) =>
      prev.map((i) =>
        i.id === params.item.id
          ? { ...i, quantity: nextQty, status: nextStatus, updatedAt: new Date().toISOString() }
          : i
      )
    );
    setStockMovements((prev) => [
      {
        id: `mov-${Date.now()}`,
        stockItemId: params.item.id,
        stockItemName: params.item.name,
        type: params.type,
        quantityDelta: delta,
        previousQuantity: prevQty,
        newQuantity: nextQty,
        reason: params.reason,
        createdByName: actorName,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    return { ok: true, message: 'Movimentação registrada.' };
  };

  // Vitrine Bag session handlers
  const handleAddToVitrineBag = useCallback((item: VitrineItem) => {
    setVitrineBag((prev) => {
      const existing = prev.find((entry) => entry.item.id === item.id);
      if (existing) {
        return prev.map((entry) =>
          entry.item.id === item.id ? { ...entry, quantity: entry.quantity + 1 } : entry
        );
      }
      return [...prev, { item, quantity: 1 }];
    });
  }, []);

  const handleUpdateVitrineBagQty = useCallback((itemId: string, delta: number) => {
    setVitrineBag((prev) =>
      prev
        .map((entry) =>
          entry.item.id === itemId
            ? { ...entry, quantity: entry.quantity + delta }
            : entry
        )
        .filter((entry) => entry.quantity > 0)
    );
  }, []);

  const handleRemoveFromVitrineBag = useCallback((itemId: string) => {
    setVitrineBag((prev) => prev.filter((entry) => entry.item.id !== itemId));
  }, []);

  const handleClearVitrineBag = useCallback(() => {
    setVitrineBag([]);
  }, []);

  // Appointments & Waitlist handlers
  const persistNewAppointment = useCallback(
    async (
      draft: Omit<Appointment, 'id'>
    ): Promise<{ ok: boolean; appointment?: Appointment; message?: string }> => {
      let created: Appointment;

      if (isSupabaseConfigured && isRealSupabaseSession(authSessionRef.current)) {
        const res = await createAppointmentRecord(draft);
        if (!res.ok) {
          reportSyncError(res.message || 'Erro ao gravar agendamento no Supabase.');
          return { ok: false, message: res.message };
        }
        created = res.data;
      } else {
        created = { ...draft, id: `apt-${Date.now()}` };
      }

      setAppointments((prev) => [created, ...prev]);

      if ((created.depositAmount ?? 0) > 0) {
        const payDraft: Omit<PaymentRecord, 'id'> = {
          appointmentId: created.id,
          clientId: created.clientId,
          professionalId: created.professionalId,
          client: created.client,
          service: `Sinal · ${created.service}`,
          amount: created.depositAmount ?? 0,
          method: 'PIX',
          status:
            created.depositConfirmed && isAdminRole(authSessionRef.current.role)
              ? 'Confirmado'
              : 'Pendente',
          date: created.date,
          dateISO: created.dateISO || getTodayISODate(),
          time: created.time,
        };
        if (isSupabaseConfigured && isRealSupabaseSession(authSessionRef.current)) {
          const payRes = await createPaymentRecord(payDraft);
          if (payRes.ok) {
            setPaymentRecords((prev) => [payRes.data, ...prev]);
          } else {
            reportSyncError(
              payRes.message || 'Agendamento salvo, mas houve falha ao registrar a comanda de sinal.'
            );
          }
        } else {
          setPaymentRecords((prev) => [{ ...payDraft, id: `pay-${Date.now()}` }, ...prev]);
        }
      }

      void emitAppNotification({
        targetRole: 'admin',
        title: 'Novo agendamento registrado',
        message: `${created.client} · ${created.service} com ${created.professional} (${created.date} às ${created.time}).`,
        category: 'agenda',
        relatedRoute: 'agenda',
      });

      return { ok: true, appointment: created };
    },
    [emitAppNotification, reportSyncError]
  );

  const handleUpdateAppointmentStatus = useCallback(
    async (appointmentId: string, newStatus: Appointment['status']) => {
      if (
        isSupabaseConfigured &&
        isRealSupabaseSession(authSessionRef.current) &&
        isValidUUID(appointmentId)
      ) {
        const res = await updateAppointmentRecord(appointmentId, { status: newStatus });
        if (!res.ok) {
          reportSyncError(res.message || 'Erro ao atualizar status do agendamento.');
          return;
        }
        setAppointments((prev) =>
          prev.map((a) => (a.id === appointmentId ? { ...a, ...res.data } : a))
        );
        return;
      }
      setAppointments((prev) =>
        prev.map((a) => (a.id === appointmentId ? { ...a, status: newStatus } : a))
      );
    },
    [reportSyncError]
  );

  const handleRescheduleAppointment = useCallback(
    async (
      appointmentId: string,
      payload: {
        date: string;
        dateISO: string;
        time: string;
        professional: string;
      }
    ) => {
      const target = appointments.find((a) => a.id === appointmentId);
      const matchedProf = professionalsList.find(
        (p) => p.name.toLowerCase() === payload.professional.toLowerCase()
      );
      if (
        hasAppointmentTimeConflict({
          appointments,
          professionalId: matchedProf?.id,
          professionalName: payload.professional,
          dateISO: payload.dateISO,
          time: payload.time,
          durationMinutes: target?.durationMinutes ?? 60,
          ignoreAppointmentId: appointmentId,
        })
      ) {
        reportSyncError('Conflito de horário detectado para este profissional.');
        return;
      }

      if (
        isSupabaseConfigured &&
        isRealSupabaseSession(authSessionRef.current) &&
        isValidUUID(appointmentId)
      ) {
        const res = await updateAppointmentRecord(appointmentId, {
          dateISO: payload.dateISO,
          time: payload.time,
          professional: payload.professional,
          professionalId: matchedProf?.id,
          status: (target?.status as any) ?? 'Pendente',
        });
        if (!res.ok) {
          reportSyncError(res.message || 'Erro ao remarcar agendamento no Supabase.');
          return;
        }
        setAppointments((prev) =>
          prev.map((a) => (a.id === appointmentId ? { ...a, ...res.data } : a))
        );
        return;
      }

      setAppointments((prev) =>
        prev.map((a) =>
          a.id === appointmentId
            ? {
                ...a,
                date: payload.date,
                dateISO: payload.dateISO,
                time: payload.time,
                professional: payload.professional,
                professionalId: matchedProf?.id ?? a.professionalId,
                status: 'Confirmado',
              }
            : a
        )
      );
    },
    [appointments, professionalsList, reportSyncError]
  );

  const handleReassignAppointmentProfessional = useCallback(
    async (appointmentId: string, profName: string) => {
      const matchedProf = professionalsList.find(
        (p) => p.name.toLowerCase() === profName.toLowerCase()
      );
      if (
        isSupabaseConfigured &&
        isRealSupabaseSession(authSessionRef.current) &&
        isValidUUID(appointmentId)
      ) {
        const res = await updateAppointmentRecord(appointmentId, {
          professional: profName,
          professionalId: matchedProf?.id,
        });
        if (!res.ok) {
          reportSyncError(res.message || 'Erro ao alterar profissional no Supabase.');
          return;
        }
        setAppointments((prev) =>
          prev.map((a) => (a.id === appointmentId ? { ...a, ...res.data } : a))
        );
        return;
      }
      setAppointments((prev) =>
        prev.map((a) =>
          a.id === appointmentId
            ? { ...a, professional: profName, professionalId: matchedProf?.id ?? a.professionalId }
            : a
        )
      );
    },
    [professionalsList, reportSyncError]
  );

  const handleCancelAppointment = useCallback(
    (appointmentId: string) => {
      void handleUpdateAppointmentStatus(appointmentId, 'Cancelado');
    },
    [handleUpdateAppointmentStatus]
  );

  const handleAddWaitlistItem = useCallback(
    async (
      entry: Omit<BookingWaitlistItem, 'id' | 'createdAt' | 'status'>
    ): Promise<{ ok: boolean; message: string }> => {
      if (isSupabaseConfigured && isRealSupabaseSession(authSessionRef.current)) {
        const res = await createWaitlistRecord(entry);
        if (!res.ok) return { ok: false, message: res.message };
        setWaitlistItems((prev) => [res.data, ...prev]);
        void emitAppNotification({
          targetRole: 'admin',
          title: 'Nova entrada na lista de espera',
          message: `${entry.clientName} aguarda encaixe para ${entry.serviceName}.`,
          category: 'agenda',
          relatedRoute: 'agenda',
        });
        return { ok: true, message: 'Adicionado à fila de espera.' };
      }
      const created: BookingWaitlistItem = {
        ...entry,
        id: `wl-${Date.now()}`,
        status: 'Aguardando',
        createdAt: new Date().toISOString(),
      };
      setWaitlistItems((prev) => [created, ...prev]);
      return { ok: true, message: 'Adicionado à fila de espera.' };
    },
    [emitAppNotification]
  );

  const handleRemoveWaitlistItem = useCallback(async (id: string) => {
    if (isSupabaseConfigured && isRealSupabaseSession(authSessionRef.current) && isValidUUID(id)) {
      const res = await updateWaitlistRecordStatus(id, 'Cancelado');
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao atualizar lista de espera.');
        return;
      }
    }
    setWaitlistItems((prev) =>
      prev.map((w) => (w.id === id ? { ...w, status: 'Cancelado' } : w))
    );
  }, [reportSyncError]);

  const handleFitWaitlistItem = useCallback(
    (item: BookingWaitlistItem) => {
      setNewClient(item.clientName);
      const matchedSvc = availableAdminServices.find(
        (s) => s.name.toLowerCase() === item.serviceName.toLowerCase()
      );
      if (matchedSvc) {
        setNewService(`${matchedSvc.name} (R$ ${matchedSvc.price})`);
      }
      if (item.professionalName && item.professionalName !== 'Qualquer especialista') {
        setNewProfessional(item.professionalName);
      }
      setNewDateISO(item.desiredDateISO || getTodayISODate());
      setFittingWaitlistId(item.id);
      setNewAppointmentError(null);
      setIsNewAppointmentOpen(true);
    },
    [availableAdminServices]
  );

  const handleBookForClient = (clientName: string, preferredProfessional?: string) => {
    setNewClient(clientName);
    if (preferredProfessional) setNewProfessional(preferredProfessional);
    setNewDateISO(getTodayISODate());
    setNewAppointmentError(null);
    setFittingWaitlistId(null);
    setIsNewAppointmentOpen(true);
  };

  const handleBookServiceFromVitrineAdmin = (
    serviceLabel: string,
    preferredProfessional?: string
  ) => {
    setNewService(serviceLabel);
    if (preferredProfessional) setNewProfessional(preferredProfessional);
    setNewDateISO(getTodayISODate());
    setNewAppointmentError(null);
    setFittingWaitlistId(null);
    setIsNewAppointmentOpen(true);
  };

  const handleAddAdminAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewAppointmentError(null);
    if (!newClient.trim()) {
      setNewAppointmentError('Informe o nome do cliente.');
      return;
    }

    const cleanServiceName = newService.split(' (')[0].trim();
    const matchedCatalogSvc = availableAdminServices.find(
      (s) => s.name.toLowerCase() === cleanServiceName.toLowerCase()
    );
    const priceMatch = newService.match(/R\$\s*([\d.]+)/);
    const price =
      matchedCatalogSvc?.price ??
      (priceMatch ? parseFloat(priceMatch[1].replace('.', '')) : 150);
    const durationMinutes = matchedCatalogSvc?.durationMinutes ?? 60;
    const depositPct = matchedCatalogSvc?.requiresDeposit
      ? matchedCatalogSvc.depositPercentage
      : systemSettings.defaultDepositPercentage;
    const depositAmount = Math.round((price * depositPct) / 100);

    const matchedClient = clients.find(
      (c) => c.name.toLowerCase() === newClient.trim().toLowerCase()
    );
    const matchedProf = professionalsList.find(
      (p) => p.name.toLowerCase() === newProfessional.trim().toLowerCase()
    );
    const targetDateISO = newDateISO || getTodayISODate();

    if (
      hasAppointmentTimeConflict({
        appointments,
        professionalId: matchedProf?.id,
        professionalName: newProfessional,
        dateISO: targetDateISO,
        time: newTime,
        durationMinutes,
      })
    ) {
      setNewAppointmentError(
        `Conflito de horário: ${newProfessional} já possui um atendimento neste intervalo.`
      );
      return;
    }

    const createOutcome = await persistNewAppointment({
      clientId: matchedClient?.id,
      professionalId: matchedProf?.id,
      serviceId: isValidUUID(matchedCatalogSvc?.id) ? matchedCatalogSvc?.id : undefined,
      client: newClient.trim(),
      service: cleanServiceName || 'Atendimento Personalizado',
      professional: newProfessional || matchedProf?.name || 'Especialista',
      time: newTime,
      durationMinutes,
      date: targetDateISO === getTodayISODate() ? 'Hoje' : formatISODateBR(targetDateISO),
      dateISO: targetDateISO,
      status: 'Confirmado',
      price,
      depositAmount,
      remainingAmount: Math.max(0, price - depositAmount),
      depositConfirmed: true,
      avatar: matchedClient?.avatar ?? PORTRAIT_PRESETS[0].url,
    });

    if (!createOutcome.ok) {
      setNewAppointmentError(
        createOutcome.message || 'Erro ao gravar agendamento no banco de dados.'
      );
      return;
    }

    if (fittingWaitlistId) {
      setWaitlistItems((prev) =>
        prev.map((w) => (w.id === fittingWaitlistId ? { ...w, status: 'Encaixado' } : w))
      );
      if (isSupabaseConfigured && isValidUUID(fittingWaitlistId)) {
        await updateWaitlistRecordStatus(fittingWaitlistId, 'Encaixado');
      }
      setFittingWaitlistId(null);
    }

    setNewClient('');
    setIsNewAppointmentOpen(false);
  };

  // Financial & payment handlers
  const handleSavePaymentSettingsBundle = async (bundle: {
    pixSettings?: PixSettings;
    cardConfig?: CreditCardPaymentConfig;
    alternativeConfig?: AlternativePaymentConfig;
  }): Promise<{ ok: boolean; message?: string }> => {
    const confirmed = await requestAdminStepUp(
      'Alterar Configurações de Recebimento & PIX',
      'A alteração de chave PIX ou regras de cobrança requer confirmação adicional de segurança.'
    );
    if (!confirmed) {
      return {
        ok: false,
        message: 'Alteração cancelada: confirmação de segurança não realizada.',
      };
    }

    const nextPix = bundle.pixSettings ?? pixSettings;
    const nextCard = bundle.cardConfig ?? creditCardConfig;
    const nextAlt = bundle.alternativeConfig ?? alternativePaymentConfig;

    if (isSupabaseConfigured && isRealSupabaseSession(authSession)) {
      const res = await savePaymentSettingsBundle({
        pixSettings: nextPix,
        cardConfig: nextCard,
        alternativeConfig: nextAlt,
      });
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao salvar configurações financeiras no Supabase.');
        return { ok: false, message: res.message };
      }
    }

    setPixSettings(nextPix);
    setCreditCardConfig(nextCard);
    setAlternativePaymentConfig(nextAlt);
    return { ok: true, message: 'Configurações salvas com sucesso.' };
  };

  const handleAddManualPayment = async (
    record: Omit<PaymentRecord, 'id'>
  ): Promise<{ ok: boolean; message?: string }> => {
    if (isSupabaseConfigured && isRealSupabaseSession(authSession)) {
      const res = await createPaymentRecord(record);
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao registrar pagamento no Supabase.');
        return { ok: false, message: res.message };
      }
      setPaymentRecords((prev) => [res.data, ...prev]);
      return { ok: true, message: res.message };
    }
    setPaymentRecords((prev) => [{ ...record, id: `pay-${Date.now()}` }, ...prev]);
    return { ok: true };
  };

  const handleConfirmPayment = async (
    paymentId: string
  ): Promise<{ ok: boolean; message?: string }> => {
    const actorName = authSession.displayName || adminVisual.adminName || 'Administração';
    const target = paymentRecords.find((p) => p.id === paymentId);

    if (isSupabaseConfigured && isRealSupabaseSession(authSession) && isValidUUID(paymentId)) {
      const res = await confirmPaymentRecord(paymentId, actorName);
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao confirmar pagamento no Supabase.');
        return { ok: false, message: res.message };
      }
      setPaymentRecords((prev) =>
        prev.map((p) => (p.id === paymentId ? { ...p, ...res.data } : p))
      );
      if (target?.appointmentId && isValidUUID(target.appointmentId)) {
        const apptRes = await updateAppointmentRecord(target.appointmentId, {
          depositConfirmed: true,
        });
        if (apptRes.ok) {
          setAppointments((prev) =>
            prev.map((a) => (a.id === target.appointmentId ? { ...a, ...apptRes.data } : a))
          );
        }
      }
      return { ok: true, message: res.message };
    }

    setPaymentRecords((prev) =>
      prev.map((p) =>
        p.id === paymentId
          ? { ...p, status: 'Confirmado', confirmedBy: actorName, confirmedAt: new Date().toISOString() }
          : p
      )
    );
    if (target?.appointmentId) {
      setAppointments((prev) =>
        prev.map((a) => (a.id === target.appointmentId ? { ...a, depositConfirmed: true } : a))
      );
    }
    return { ok: true };
  };

  const handleCancelPayment = async (
    paymentId: string
  ): Promise<{ ok: boolean; message?: string }> => {
    const confirmed = await requestAdminStepUp(
      'Cancelar Comanda Financeira',
      'Confirme sua identidade para cancelar esta comanda.'
    );
    if (!confirmed) {
      return { ok: false, message: 'Cancelamento abortado: reautenticação não concluída.' };
    }
    if (isSupabaseConfigured && isRealSupabaseSession(authSession) && isValidUUID(paymentId)) {
      const res = await cancelPaymentRecord(paymentId);
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao cancelar comanda no Supabase.');
        return { ok: false, message: res.message };
      }
      setPaymentRecords((prev) =>
        prev.map((p) => (p.id === paymentId ? { ...p, ...res.data } : p))
      );
      return { ok: true, message: res.message };
    }
    setPaymentRecords((prev) =>
      prev.map((p) => (p.id === paymentId ? { ...p, status: 'Cancelado' } : p))
    );
    return { ok: true };
  };

  const handleRefundPayment = async (
    paymentId: string,
    reason: string
  ): Promise<{ ok: boolean; message?: string }> => {
    const confirmed = await requestAdminStepUp(
      'Registrar Estorno Financeiro',
      'Operação financeira irreversível: confirme sua identidade para registrar o estorno.'
    );
    if (!confirmed) {
      return { ok: false, message: 'Estorno cancelado: reautenticação não concluída.' };
    }
    const actorName = authSession.displayName || adminVisual.adminName || 'Administração';
    if (isSupabaseConfigured && isRealSupabaseSession(authSession) && isValidUUID(paymentId)) {
      const res = await refundPaymentRecord({ paymentId, actorName, reason });
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao registrar estorno no Supabase.');
        return { ok: false, message: res.message };
      }
      setPaymentRecords((prev) =>
        prev.map((p) => (p.id === paymentId ? { ...p, ...res.data } : p))
      );
      return { ok: true, message: res.message };
    }
    setPaymentRecords((prev) =>
      prev.map((p) =>
        p.id === paymentId
          ? {
              ...p,
              status: 'Estornado',
              refundReason: reason,
              refundedBy: actorName,
              refundedAt: new Date().toISOString(),
            }
          : p
      )
    );
    return { ok: true };
  };

  const handleCreateExpense = async (
    expense: Omit<ExpenseRecord, 'id'>
  ): Promise<{ ok: boolean; message?: string }> => {
    if (isSupabaseConfigured && isRealSupabaseSession(authSession)) {
      const res = await createExpenseRecord(expense);
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao cadastrar despesa no Supabase.');
        return { ok: false, message: res.message };
      }
      setExpenseRecords((prev) => [res.data, ...prev]);
      return { ok: true, message: res.message };
    }
    setExpenseRecords((prev) => [{ ...expense, id: `exp-${Date.now()}` }, ...prev]);
    return { ok: true };
  };

  const handleMarkExpensePaid = async (
    expenseId: string
  ): Promise<{ ok: boolean; message?: string }> => {
    if (isSupabaseConfigured && isRealSupabaseSession(authSession) && isValidUUID(expenseId)) {
      const res = await markExpensePaidRecord(expenseId);
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao baixar despesa no Supabase.');
        return { ok: false, message: res.message };
      }
      setExpenseRecords((prev) =>
        prev.map((e) => (e.id === expenseId ? { ...e, ...res.data } : e))
      );
      return { ok: true };
    }
    setExpenseRecords((prev) =>
      prev.map((e) =>
        e.id === expenseId
          ? { ...e, status: 'Paga', paidDate: formatISODateBR(getTodayISODate()) }
          : e
      )
    );
    return { ok: true };
  };

  const handleDeleteExpense = async (
    expenseId: string
  ): Promise<{ ok: boolean; message?: string }> => {
    const confirmed = await requestAdminStepUp(
      'Remover Despesa Financeira',
      'Confirme sua identidade para excluir este lançamento de despesa.'
    );
    if (!confirmed) {
      return { ok: false, message: 'Exclusão cancelada: reautenticação não concluída.' };
    }
    if (isSupabaseConfigured && isRealSupabaseSession(authSession) && isValidUUID(expenseId)) {
      const res = await deleteExpenseRecord(expenseId);
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao remover despesa no Supabase.');
        return { ok: false, message: res.message };
      }
    }
    setExpenseRecords((prev) => prev.filter((e) => e.id !== expenseId));
    return { ok: true };
  };

  const handleAddClientAdvance = async (
    advance: ClientAdvancePaymentItem,
    clientId: string
  ): Promise<{ ok: boolean; message?: string }> => {
    if (isSupabaseConfigured && isRealSupabaseSession(authSessionRef.current)) {
      const res = await createClientAdvanceRecord({
        clientId,
        professionalId: advance.professionalId,
        professionalName: advance.professional,
        purpose: advance.purpose,
        amount: advance.amount,
      });
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao registrar adiantamento no Supabase.');
        return { ok: false, message: res.message };
      }
      setClientAdvances((prev) => [res.data, ...prev]);
      return { ok: true, message: res.message };
    }

    setClientAdvances((prev) => [
      { ...advance, clientId, status: 'Pendente' },
      ...prev,
    ]);
    return { ok: true, message: 'Adiantamento registrado como Pendente.' };
  };

  const handleUpdateClientAdvance = async (
    advanceId: string,
    status: 'Disponível como crédito' | 'Aplicado em reserva' | 'Cancelado'
  ): Promise<{ ok: boolean; message?: string }> => {
    const actorName = authSession.displayName || adminVisual.adminName || 'Administração';
    if (isSupabaseConfigured && isRealSupabaseSession(authSession) && isValidUUID(advanceId)) {
      const res = await confirmClientAdvanceRecord({
        advanceId,
        status,
        actorName,
      });
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao atualizar adiantamento no Supabase.');
        return { ok: false, message: res.message };
      }
      setClientAdvances((prev) =>
        prev.map((a) => (a.id === advanceId ? res.data : a))
      );
      return { ok: true };
    }
    setClientAdvances((prev) =>
      prev.map((a) =>
        a.id === advanceId
          ? { ...a, status, confirmedBy: actorName, confirmedAt: new Date().toISOString() }
          : a
      )
    );
    return { ok: true };
  };

  // Direct Chat handlers (DB persisted via conversations, conversation_participants, messages)
  const handleEnsureChatThread = async (target: {
    clientId: string;
    clientProfileId?: string;
    professionalId: string;
    professionalProfileId?: string;
    subject?: string;
  }): Promise<string | null> => {
    const matchedClient = clients.find(
      (c) =>
        c.id === target.clientId ||
        (target.clientProfileId &&
          (c.userId === target.clientProfileId || c.profileId === target.clientProfileId)) ||
        c.userId === target.clientId
    );
    const matchedProf = professionalsList.find(
      (p) =>
        p.id === target.professionalId ||
        (target.professionalProfileId &&
          (p.profileId === target.professionalProfileId ||
            p.userId === target.professionalProfileId)) ||
        p.profileId === target.professionalId ||
        p.userId === target.professionalId
    );

    const resolvedClientProfileId =
      target.clientProfileId ??
      matchedClient?.userId ??
      matchedClient?.profileId ??
      (authSessionRef.current.role === 'client'
        ? authSessionRef.current.userId
        : undefined);
    const resolvedProfProfileId =
      target.professionalProfileId ??
      matchedProf?.profileId ??
      matchedProf?.userId ??
      (authSessionRef.current.role === 'professional'
        ? authSessionRef.current.userId
        : undefined);

    const existing = chatThreads.find((t) => {
      const matchesClient =
        t.clientId === target.clientId ||
        (resolvedClientProfileId &&
          (t.clientId === resolvedClientProfileId ||
            t.clientProfileId === resolvedClientProfileId ||
            t.participants?.some((p) => p.profileId === resolvedClientProfileId)));
      const matchesProf =
        t.professionalId === target.professionalId ||
        (resolvedProfProfileId &&
          (t.professionalId === resolvedProfProfileId ||
            t.professionalProfileId === resolvedProfProfileId ||
            t.participants?.some((p) => p.profileId === resolvedProfProfileId)));
      return Boolean(matchesClient && matchesProf);
    });

    if (existing && (!isSupabaseConfigured || isValidUUID(existing.id))) {
      return existing.id;
    }

    if (isSupabaseConfigured && isRealSupabaseSession(authSessionRef.current)) {
      const thrRes = await createOrGetChatThread({
        clientId: target.clientId,
        clientProfileId: resolvedClientProfileId,
        professionalId: target.professionalId,
        professionalProfileId: resolvedProfProfileId,
        subject: target.subject ?? 'Atendimento Personalizado',
      });
      if (!thrRes.ok) {
        reportSyncError(thrRes.message || 'Erro ao iniciar conversa persistente no banco.');
        return null;
      }
      setChatThreads((prev) => {
        if (prev.some((t) => t.id === thrRes.data.id)) return prev;
        return [thrRes.data, ...prev];
      });
      return thrRes.data.id;
    }

    return existing?.id ?? null;
  };

  const handleSendDirectChatMessage = async (
    target: {
      threadId?: string;
      clientId: string;
      clientProfileId?: string;
      professionalId: string;
      professionalProfileId?: string;
      subject?: string;
    },
    message: DirectChatMessage
  ): Promise<{ ok: boolean; message?: string }> => {
    let resolvedThreadId = target.threadId;

    if (isSupabaseConfigured && isRealSupabaseSession(authSessionRef.current)) {
      if (!resolvedThreadId || !isValidUUID(resolvedThreadId)) {
        const ensured = await handleEnsureChatThread(target);
        if (!ensured) {
          return {
            ok: false,
            message:
              'Não foi possível criar ou localizar a conversa no banco de dados.',
          };
        }
        resolvedThreadId = ensured;
      }

      const msgRes = await sendChatMessageRecord({
        conversationId: resolvedThreadId,
        text: message.text,
        messageType: message.messageType,
        mediaUrl: message.mediaUrl ?? message.imagePreview,
      });

      if (!msgRes.ok) {
        const errMsg = msgRes.message || 'Erro ao enviar mensagem no Supabase.';
        reportSyncError(errMsg);
        return { ok: false, message: errMsg };
      }

      const savedMsg: DirectChatMessage = {
        ...msgRes.data,
        senderName: msgRes.data.senderName || message.senderName,
        senderAvatar: msgRes.data.senderAvatar || message.senderAvatar,
        imageName: message.imageName ?? msgRes.data.imageName,
      };

      setChatThreads((prev) => {
        const exists = prev.find((t) => t.id === resolvedThreadId);
        if (exists) {
          if (exists.messages.some((m) => m.id === savedMsg.id)) return prev;
          return prev.map((t) =>
            t.id === resolvedThreadId
              ? {
                  ...t,
                  updatedAtISO: savedMsg.createdAtISO ?? t.updatedAtISO,
                  messages: [...t.messages, savedMsg],
                }
              : t
          );
        }
        return [
          {
            id: resolvedThreadId!,
            clientId: target.clientId,
            clientProfileId: target.clientProfileId,
            professionalId: target.professionalId,
            professionalProfileId: target.professionalProfileId,
            subject: target.subject ?? 'Atendimento Personalizado',
            unreadForProfessional: savedMsg.senderRole === 'client' ? 1 : 0,
            unreadForClient: savedMsg.senderRole !== 'client' ? 1 : 0,
            updatedAtISO: savedMsg.createdAtISO,
            messages: [savedMsg],
          },
          ...prev,
        ];
      });
      return { ok: true };
    }

    setChatThreads((prev) => {
      const existing = prev.find(
        (t) =>
          (target.threadId && t.id === target.threadId) ||
          (t.clientId === target.clientId && t.professionalId === target.professionalId)
      );

      if (existing) {
        return prev.map((t) =>
          t.id === existing.id
            ? {
                ...t,
                messages: [...t.messages, message],
                unreadForProfessional:
                  message.senderRole === 'client'
                    ? (t.unreadForProfessional ?? 0) + 1
                    : 0,
                unreadForClient:
                  message.senderRole === 'professional'
                    ? (t.unreadForClient ?? 0) + 1
                    : 0,
              }
            : t
        );
      }

      const newThread: DirectChatThread = {
        id: `thr-${target.clientId}-${target.professionalId}-${Date.now()}`,
        clientId: target.clientId,
        professionalId: target.professionalId,
        subject: target.subject ?? 'Atendimento Personalizado',
        unreadForProfessional: message.senderRole === 'client' ? 1 : 0,
        unreadForClient: message.senderRole === 'professional' ? 1 : 0,
        messages: [message],
      };
      return [newThread, ...prev];
    });
    return { ok: true };
  };

  const handleMarkThreadRead = async (
    threadId: string,
    readerRole: 'client' | 'professional'
  ): Promise<void> => {
    if (
      isSupabaseConfigured &&
      isRealSupabaseSession(authSessionRef.current) &&
      isValidUUID(threadId)
    ) {
      const res = await markChatThreadReadRecord(threadId);
      if (!res.ok) {
        reportSyncError(res.message || 'Erro ao atualizar leitura da conversa.');
        return;
      }
    }

    setChatThreads((prev) =>
      prev.map((t) =>
        t.id === threadId
          ? {
              ...t,
              unreadForClient: readerRole === 'client' ? 0 : t.unreadForClient,
              unreadForProfessional:
                readerRole === 'professional' ? 0 : t.unreadForProfessional,
            }
          : t
      )
    );
  };

  const publishedGallery = galleryItems.filter((item) => item.published);

  const syncErrorBanner = globalSyncError ? (
    <div
      role="alert"
      className="fixed bottom-4 right-4 z-[90] max-w-md bg-rose-950/95 border border-rose-500/50 text-rose-100 px-4 py-3 rounded-2xl shadow-2xl flex items-start gap-3 text-xs backdrop-blur-md"
    >
      <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
      <div className="flex-1 space-y-0.5">
        <p className="font-semibold text-white">Atenção na sincronização</p>
        <p className="text-rose-200">{globalSyncError}</p>
      </div>
      <button
        type="button"
        onClick={() => setGlobalSyncError(null)}
        className="text-rose-300 hover:text-white p-1 rounded-lg cursor-pointer"
        aria-label="Fechar aviso"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  ) : null;

  const openingOverlay = (
    <>
      {syncErrorBanner}
      <SessionLockOverlay
        isLocked={isSessionLocked && isRealSupabaseSession(authSession)}
        lockReason={sessionLockReason}
        inactivityMinutes={Math.min(
          480,
          Math.max(5, Number(systemSettings.sessionTimeoutMinutes) || 120)
        )}
        authSession={authSession}
        onUnlock={() => void handleUnlockSession()}
        onSignOut={() => void handleLogoutToPublic()}
      />
      <StepUpAuthModal
        isOpen={Boolean(stepUpPrompt?.isOpen)}
        actionTitle={stepUpPrompt?.actionTitle ?? 'Confirmação de Segurança'}
        actionDescription={stepUpPrompt?.actionDescription}
        onVerified={handleStepUpVerified}
        onCancel={handleStepUpCancel}
      />
      {isCheckingOpening3d && !hasHandledStartupOpeningRef.current && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[79] bg-[#030204]"
        />
      )}
      {showStartupOpening3D && (
        <CinematicOpening3D
          mode="intro"
          modelId={startupOpeningModelId}
          onComplete={handleStartupOpeningComplete}
        />
      )}
      {testingOpeningModelId !== null && (
        <CinematicOpening3D
          mode="intro"
          modelId={testingOpeningModelId}
          onComplete={() => setTestingOpeningModelId(null)}
        />
      )}
    </>
  );

  if (isRestoringAuth && routeState.area !== 'public') {
    return (
      <>
        {openingOverlay}
        <div className="min-h-dvh bg-black text-zinc-100 flex flex-col items-center justify-center p-6">
          <div className="bg-zinc-950 border border-[#e5c484]/25 rounded-3xl p-8 max-w-xs w-full flex flex-col items-center text-center space-y-4 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#e5c484] via-amber-400 to-[#b6914e] flex items-center justify-center text-black shadow-lg shadow-amber-500/10">
              <Sparkles className="w-6 h-6 fill-black" />
            </div>
            <Loader2 className="w-6 h-6 text-[#e5c484] animate-spin" />
            <div className="space-y-1">
              <p className="font-serif text-lg text-[#e5c484]">Salão da Lili</p>
              <p className="text-xs text-[#b8a394]">
                Verificando acesso autenticado...
              </p>
            </div>
          </div>
        </div>
      </>
    );
  }

  // ============================================================================
  // 1. CLIENT PORTAL ENVIRONMENT (ISOLATED BY AUTHENTICATED CLIENT)
  // ============================================================================
  if (
    routeState.area === 'client' &&
    isRealSupabaseSession(authSession) &&
    authSession.role === 'client'
  ) {
    const matchedClient =
      clients.find(
        (c) =>
          (linkedClientId && c.id === linkedClientId) ||
          c.profileId === authSession.userId ||
          c.userId === authSession.userId
      ) ??
      (authSession.email
        ? clients.find(
            (c) => c.email.toLowerCase() === authSession.email!.toLowerCase()
          )
        : undefined);

    if (isSupabaseConfigured && !matchedClient) {
      return (
        <>
          {openingOverlay}
          <div className="min-h-dvh bg-black text-zinc-100 flex flex-col items-center justify-center p-6">
            <div className="bg-zinc-950 border border-[#e5c484]/25 rounded-3xl p-8 max-w-sm w-full flex flex-col items-center text-center space-y-4 shadow-2xl">
              {clientLinkError ? (
                <>
                  <AlertCircle className="w-8 h-8 text-rose-400" />
                  <p className="font-serif text-lg text-white">Vínculo de Ficha Pendente</p>
                  <p className="text-xs text-zinc-400 leading-relaxed">{clientLinkError}</p>
                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => void refreshAuthenticatedData(authSession)}
                      className="px-4 py-2 rounded-xl bg-[#e5c484] text-black text-xs font-semibold cursor-pointer"
                    >
                      Tentar Novamente
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateWithGuard('public', 'inicio')}
                      className="px-4 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-200 text-xs cursor-pointer"
                    >
                      Voltar ao Início
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <Loader2 className="w-7 h-7 text-[#e5c484] animate-spin" />
                  <p className="font-serif text-lg text-[#e5c484]">Portal do Cliente</p>
                  <p className="text-xs text-zinc-400">
                    Vinculando sua ficha real de cliente no banco de dados...
                  </p>
                </>
              )}
            </div>
          </div>
        </>
      );
    }

    const baseClient: ClientProfile = matchedClient!;
    const clientRoute = routeState.route as ClientRoute;

    const clientAppointments = appointments.filter(
      (a) =>
        a.clientId === baseClient.id ||
        (baseClient.userId && a.clientId === baseClient.userId) ||
        a.client.toLowerCase() === baseClient.name.toLowerCase()
    );

    const derivedHistory =
      baseClient.history && baseClient.history.length > 0
        ? baseClient.history
        : clientAppointments
            .filter((a) => a.status === 'Concluído')
            .map((a) => ({
              id: a.id,
              date: a.date,
              service: a.service,
              professional: a.professional,
              price: a.price,
            }));

    const derivedPayments = paymentRecords.filter(
      (p) =>
        p.clientId === baseClient.id ||
        p.client.toLowerCase() === baseClient.name.toLowerCase()
    );

    const derivedAdvances = clientAdvances.filter(
      (adv) => !adv.clientId || adv.clientId === baseClient.id
    );

    const activeClient: ClientProfile = {
      ...baseClient,
      history: derivedHistory as any,
      payments: (derivedPayments.length > 0 ? derivedPayments : baseClient.payments) as any,
      advancePayments:
        derivedAdvances.length > 0 ? derivedAdvances : baseClient.advancePayments,
    };

    const clientThreads = chatThreads.filter(
      (t) =>
        t.clientId === activeClient.id ||
        (activeClient.userId &&
          (t.clientId === activeClient.userId ||
            t.clientProfileId === activeClient.userId ||
            t.participants?.some((p) => p.profileId === activeClient.userId)))
    );

    const clientNotifications = notifications.filter(
      (n) =>
        (n.targetRole === 'client' || n.targetRole === 'all') &&
        (!n.userId || n.userId === authSession.userId)
    );

    const unreadForClient = clientThreads.reduce(
      (sum, t) => sum + (t.unreadForClient ?? 0),
      0
    );

    return (
      <>
        {openingOverlay}
        <ClientLayout
          activeRoute={clientRoute}
          client={activeClient}
          unreadChatCount={unreadForClient}
          notifications={clientNotifications}
          onMarkNotificationRead={handleMarkNotificationRead}
          onSelectNotification={(n) => {
            void handleMarkNotificationRead(n.id);
            if (n.relatedRoute) navigateWithGuard('client', n.relatedRoute);
          }}
          authMode={authSession.authMode}
          onNavigateHome={() => navigateWithGuard('public', 'inicio')}
          onNavigateClient={(r) => navigateWithGuard('client', r)}
          onLogoutToPublic={handleLogoutToPublic}
        >
          <ClientPortalView
            route={clientRoute}
            client={activeClient}
            appointments={clientAppointments}
            serviceCatalog={serviceCatalog}
            professionals={professionalsList}
            chatThreads={clientThreads}
            pixSettings={pixSettings}
            creditCardConfig={creditCardConfig}
            alternativePaymentConfig={alternativePaymentConfig}
            whatsappSettings={whatsappSettings}
            historyTab={clientHistoryTab}
            onChangeHistoryTab={setClientHistoryTab}
            preselectedServiceId={preselectedServiceId}
            onClearPreselectedService={() => setPreselectedServiceId(null)}
            onSelectServiceToBook={(serviceId) => {
              setPreselectedServiceId(serviceId);
              navigateWithGuard('client', 'agendamentos');
            }}
            onCreateOwnAppointment={async (app) => {
              const res = await persistNewAppointment({
                ...app,
                clientId: activeClient.id,
                client: activeClient.name,
                depositConfirmed: false,
              });
              return { ok: res.ok, message: res.message };
            }}
            onRescheduleAppointment={handleRescheduleAppointment}
            onReassignAppointmentProfessional={handleReassignAppointmentProfessional}
            onCancelAppointment={handleCancelAppointment}
            onJoinWaitlist={handleAddWaitlistItem}
            onUpdateOwnProfile={async (patch) => {
              const clientRes = await handleUpdateClient(activeClient.id, patch);
              if (!clientRes.ok) return clientRes;

              if (
                authSession.userId &&
                (patch.name !== undefined || patch.phone !== undefined || patch.avatar !== undefined)
              ) {
                const nextName = patch.name ?? activeClient.name;
                const nextPhone = patch.phone ?? activeClient.phone;
                const nextAvatar = patch.avatar ?? activeClient.avatar;
                const profRes = await updateAuthenticatedProfile({
                  userId: authSession.userId,
                  fullName: nextName,
                  phone: nextPhone,
                  avatarUrl: nextAvatar,
                });
                if (!profRes.ok) {
                  return { ok: false, message: profRes.message };
                }
                setAuthSession((prev) => ({
                  ...prev,
                  displayName: nextName,
                  phone: nextPhone,
                  avatarUrl: nextAvatar || undefined,
                }));
              }
              return {
                ok: true,
                message: clientRes.message || 'Cadastro atualizado com sucesso.',
              };
            }}
            onAddAdvancePayment={(advance: ClientAdvancePaymentItem) =>
              handleAddClientAdvance(advance, activeClient.id)
            }
            onEnsureChatThread={handleEnsureChatThread}
            onSendChatMessage={handleSendDirectChatMessage}
            onMarkThreadRead={handleMarkThreadRead}
            onNavigateClient={(r) => navigateWithGuard('client', r)}
            onLogoutToPublic={handleLogoutToPublic}
            sessionTimeoutMinutes={systemSettings.sessionTimeoutMinutes}
            onLockSessionNow={handleLockSessionNow}
          />
        </ClientLayout>
      </>
    );
  }

  // ============================================================================
  // 2. PROFESSIONAL PORTAL ENVIRONMENT (ISOLATED BY AUTHENTICATED PROFESSIONAL)
  // ============================================================================
  if (
    routeState.area === 'professional' &&
    isRealSupabaseSession(authSession) &&
    authSession.role === 'professional'
  ) {
    const matchedProfessional =
      professionalsList.find(
        (p) =>
          (linkedProfessionalId && p.id === linkedProfessionalId) ||
          p.profileId === authSession.userId ||
          p.userId === authSession.userId
      ) ??
      (authSession.email
        ? professionalsList.find(
            (p) => p.email && p.email.toLowerCase() === authSession.email!.toLowerCase()
          )
        : undefined);

    if (isSupabaseConfigured && !matchedProfessional) {
      return (
        <>
          {openingOverlay}
          <div className="min-h-dvh bg-black text-zinc-100 flex flex-col items-center justify-center p-6">
            <div className="bg-zinc-950 border border-[#e5c484]/25 rounded-3xl p-8 max-w-md w-full flex flex-col items-center text-center space-y-4 shadow-2xl">
              {!hasAttemptedProLink ? (
                <>
                  <Loader2 className="w-7 h-7 text-[#e5c484] animate-spin" />
                  <p className="font-serif text-lg text-[#e5c484]">Portal do Profissional</p>
                  <p className="text-xs text-zinc-400">
                    Validando vínculo da sua conta na tabela oficial de profissionais...
                  </p>
                </>
              ) : (
                <>
                  <AlertCircle className="w-8 h-8 text-amber-300" />
                  <p className="font-serif text-lg text-white">
                    Conta profissional sem vínculo na tabela professionals
                  </p>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Não localizamos um cadastro ativo vinculado ao seu usuário autenticado. Solicite à administração do Salão da Lili que aprove ou associe seu e-mail na equipe.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => void refreshAuthenticatedData(authSession)}
                      className="px-4 py-2 rounded-xl bg-[#e5c484] text-black text-xs font-semibold cursor-pointer"
                    >
                      Verificar Novamente
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLogoutToPublic()}
                      className="px-4 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-200 text-xs cursor-pointer"
                    >
                      Sair
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </>
      );
    }

    const activeProfessional: ProfessionalProfile = matchedProfessional!;
    const profRoute = routeState.route as ProfessionalRoute;

    const profAppointments = appointments.filter(
      (a) =>
        a.professionalId === activeProfessional.id ||
        (activeProfessional.userId && a.professionalId === activeProfessional.userId) ||
        a.professional.toLowerCase() === activeProfessional.name.toLowerCase()
    );

    const activeProfProfileId = activeProfessional.profileId ?? activeProfessional.userId;
    const profThreads = chatThreads.filter(
      (t) =>
        t.professionalId === activeProfessional.id ||
        (activeProfProfileId &&
          (t.professionalId === activeProfProfileId ||
            t.professionalProfileId === activeProfProfileId ||
            t.participants?.some((p) => p.profileId === activeProfProfileId)))
    );

    const profClientIds = new Set<string>([
      ...profAppointments.map((a) => a.clientId).filter((v): v is string => Boolean(v)),
      ...profThreads.map((t) => t.clientId).filter(Boolean),
      ...profThreads.map((t) => t.clientProfileId).filter((v): v is string => Boolean(v)),
    ]);
    const profClientNames = new Set(
      profAppointments.map((a) => a.client.trim().toLowerCase())
    );
    const authorizedClients = clients.filter(
      (c) =>
        profClientIds.has(c.id) ||
        (c.userId ? profClientIds.has(c.userId) : false) ||
        (c.profileId ? profClientIds.has(c.profileId) : false) ||
        profClientNames.has(c.name.trim().toLowerCase())
    );

    const profNotifications = notifications.filter(
      (n) =>
        (n.targetRole === 'professional' || n.targetRole === 'all') &&
        (!n.userId || n.userId === authSession.userId)
    );

    const unreadForProf = profThreads.reduce(
      (sum, t) => sum + (t.unreadForProfessional ?? 0),
      0
    );

    return (
      <>
        {openingOverlay}
        <ProfessionalLayout
          activeRoute={profRoute}
          professional={activeProfessional}
          authorizedAppointments={profAppointments}
          unreadChatCount={unreadForProf}
          notifications={profNotifications}
          onMarkNotificationRead={handleMarkNotificationRead}
          onSelectNotification={(n) => {
            void handleMarkNotificationRead(n.id);
            if (n.relatedRoute) navigateWithGuard('professional', n.relatedRoute);
          }}
          authMode={authSession.authMode}
          onNavigateHome={() => navigateWithGuard('public', 'inicio')}
          onNavigateProfessional={(r) => navigateWithGuard('professional', r)}
          onLogoutToPublic={handleLogoutToPublic}
        >
          <ProfessionalPortalView
            route={profRoute}
            professional={activeProfessional}
            clients={authorizedClients}
            appointments={profAppointments}
            paymentRecords={paymentRecords}
            chatThreads={profThreads}
            onUpdateOwnStatus={(status) =>
              handleUpdateProfessionalStatus(activeProfessional.id, status)
            }
            onUpdateOwnProfile={async (patch) => {
              await handleUpdateProfessional(activeProfessional.id, patch);
            }}
            onUpdateAppointmentStatus={handleUpdateAppointmentStatus}
            onEnsureChatThread={handleEnsureChatThread}
            onSendChatMessage={handleSendDirectChatMessage}
            onMarkThreadRead={handleMarkThreadRead}
            onNavigateProfessional={(r) => navigateWithGuard('professional', r)}
            sessionTimeoutMinutes={systemSettings.sessionTimeoutMinutes}
            onLockSessionNow={handleLockSessionNow}
          />
        </ProfessionalLayout>
      </>
    );
  }

  // ============================================================================
  // 3. ADMIN PANEL ENVIRONMENT (ISOLATED BY AUTHENTICATED ADMIN)
  // ============================================================================
  if (
    routeState.area === 'admin' &&
    isRealSupabaseSession(authSession) &&
    isAdminRole(authSession.role)
  ) {
    const adminRoute = routeState.route as AdminRoute;

    const commissionSummaries = computeProfessionalCommissionsFromPayments(
      professionalsList,
      paymentRecords,
      appointments
    );
    const summaryByProfId = new Map(
      commissionSummaries.map((s) => [s.professionalId, s])
    );

    const adminProfessionals = professionalsList.map((p) => {
      const summary = summaryByProfId.get(p.id);
      return {
        id: p.id,
        name: p.name,
        role: p.role,
        revenue: summary?.confirmedRevenue ?? 0,
        appointmentsCount: summary?.scheduledAppointmentsCount ?? 0,
        rating: p.rating,
        goal: p.monthlyGoalDemo,
        avatar: p.avatar,
        commissionRate: p.commissionRate,
      };
    });

    const adminNotifications = notifications.filter(
      (n) =>
        (n.targetRole === 'admin' || n.targetRole === 'all') &&
        (!n.userId || n.userId === authSession.userId)
    );

    const handlePersistVisualPatch = async (
      patch: Partial<AdminVisualSettings>
    ): Promise<{ ok: boolean; message?: string }> => {
      const next = { ...adminVisualRef.current, ...patch };
      adminVisualRef.current = next;
      setAdminVisual(next);
      if (isSupabaseConfigured && isRealSupabaseSession(authSession)) {
        const res = await savePublicContentBundle({ visualSettings: next });
        if (!res.ok) {
          return {
            ok: false,
            message: res.message || 'Não foi possível salvar configurações visuais no Supabase.',
          };
        }
        return { ok: true, message: res.message || 'Configurações visuais salvas.' };
      }
      return { ok: true, message: 'Configurações visuais atualizadas.' };
    };

    return (
      <>
        {openingOverlay}
        <AdminLayout
          activeRoute={adminRoute}
          clientsCount={clients.length}
          professionalsCount={professionalsList.length}
          galleryCount={galleryItems.length}
          appointmentsCount={appointments.length}
          stockCount={stockItems.length}
          headerSearch={headerSearch}
          adminVisual={adminVisual}
          notifications={adminNotifications}
          onMarkNotificationRead={handleMarkNotificationRead}
          onSelectNotification={(n) => {
            void handleMarkNotificationRead(n.id);
            if (n.relatedRoute) navigateWithGuard('admin', n.relatedRoute);
          }}
          authMode={authSession.authMode}
          authSession={authSession}
          onChangeHeaderSearch={setHeaderSearch}
          onNavigateAdmin={(r) => navigateWithGuard('admin', r)}
          onNavigateHome={() => navigateWithGuard('public', 'inicio')}
          onExitAdminToPublic={handleLogoutToPublic}
        >
          {/* ADMIN MODULE HEADER */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h2 className="font-serif text-2xl lg:text-3xl text-white font-normal">
                {adminRoute === 'dashboard' && 'Visão Geral do Salão'}
                {adminRoute === 'clientes' && 'Base de Clientes & CRM'}
                {adminRoute === 'profissionais' && 'Equipe & Controle de Profissionais'}
                {adminRoute === 'galeria' && 'Gestão da Galeria Pública'}
                {adminRoute === 'vitrine' && 'Vitrine de Serviços & Produtos'}
                {adminRoute === 'bella-ia' && 'Central Bella IA (Administração)'}
                {adminRoute === 'agenda' && 'Gestão de Agenda & Horários'}
                {adminRoute === 'servicos' && 'Catálogo de Serviços & Preços'}
                {adminRoute === 'estoque' && 'Controle de Estoque'}
                {adminRoute === 'financeiro' && 'Financeiro & Pagamentos'}
                {adminRoute === 'pagamentos' && 'Formas de Pagamento & Comandas'}
                {adminRoute === 'experiencia-3d' && 'Experiência Visual 3D'}
                {adminRoute === 'meu-perfil' && 'Meu Perfil'}
                {adminRoute === 'aparencia-adm' && 'Aparência & Mídia ADM'}
                {adminRoute === 'configuracoes' && 'Configurações do Sistema'}
                {adminRoute === 'redes-sociais' && 'Gerenciamento de Redes Sociais'}
                {adminRoute === 'relatorios' && 'Relatórios Gerenciais'}
              </h2>
              <p className="text-xs text-zinc-400 mt-1">
                {adminRoute === 'dashboard' &&
                  'Acompanhe os indicadores operacionais e financeiros do Salão da Lili.'}
                {adminRoute === 'clientes' &&
                  'Cadastro visual, pesquisa, filtros, foto de perfil, ficha técnica e histórico.'}
                {adminRoute === 'profissionais' &&
                  'Especialidades, aprovações de cadastro, foto, capa, disponibilidade, escala e comissões.'}
                {adminRoute === 'galeria' &&
                  'Adicione, edite, remova e publique fotos e vídeos para a área pública.'}
                {adminRoute === 'vitrine' &&
                  'Gerencie imagens, preços e detalhes de rituais exclusivos e linhas home care.'}
                {adminRoute === 'bella-ia' &&
                  'Assistente administrativa com acesso a clientes, estoque e agenda.'}
                {adminRoute === 'agenda' &&
                  'Gerencie compromissos, fila de espera, encaixes e horários dos profissionais.'}
                {adminRoute === 'servicos' &&
                  'Gerencie serviços, duração, sinal antecipado, comissões e profissionais habilitados.'}
                {adminRoute === 'estoque' &&
                  'Controle real de insumos, produtos home care e histórico de movimentações.'}
                {adminRoute === 'financeiro' &&
                  'Faturamento real, despesas, comandas, comissões e formas de recebimento integradas.'}
                {adminRoute === 'pagamentos' &&
                  'Configuração de PIX, dinheiro, maquininha e link externo de cartão de crédito.'}
                {adminRoute === 'experiencia-3d' &&
                  'Catálogo de 30 modelos, abertura cinematográfica e efeitos visuais.'}
                {adminRoute === 'meu-perfil' &&
                  'Identidade profissional, contatos e fotos independentes de perfil.'}
                {adminRoute === 'aparencia-adm' &&
                  'Banner institucional, carrossel e mídia visual do salão.'}
                {adminRoute === 'configuracoes' &&
                  'Segurança da conta, biometria, políticas de atendimento e dados do salão.'}
                {adminRoute === 'redes-sociais' &&
                  'Ative, desative e edite links oficiais de YouTube, TikTok, Facebook, Instagram e X.'}
                {adminRoute === 'relatorios' &&
                  'Indicadores consolidados e exportação CSV de atendimentos, faturamento e comissões.'}
              </p>
            </div>
          </div>

          {adminRoute === 'dashboard' && (
            <AdminDashboardView
              appointments={appointments}
              transactions={paymentRecords}
              expenses={expenseRecords}
              stockItems={stockItems}
              waitlistCount={waitlistItems.filter((w) => w.status === 'Aguardando').length}
              pendingProfessionalsCount={pendingProfessionals.length}
              appointmentFilter={appointmentFilter}
              onChangeAppointmentFilter={setAppointmentFilter}
              professionals={adminProfessionals}
              clientsCount={clients.length}
              clients={clients}
              adminVisual={adminVisual}
              onNavigateAdmin={(r) => navigateWithGuard('admin', r)}
              authSession={authSession}
            />
          )}

          {adminRoute === 'clientes' && (
            <ClientsView
              clients={clients}
              professionals={professionalsList}
              onAddClient={handleAddClient}
              onUpdateClientTier={handleUpdateClientTier}
              onUpdateClient={handleUpdateClient}
              onBookForClient={handleBookForClient}
              globalSearch={headerSearch}
            />
          )}

          {adminRoute === 'profissionais' && (
            <ProfessionalsView
              professionals={professionalsList}
              appointments={appointments}
              pendingRequests={pendingProfessionals}
              onApprovePendingProfessional={handleApprovePendingProfessional}
              onRejectPendingProfessional={handleRejectPendingProfessional}
              onAddProfessional={handleAddProfessional}
              onUpdateStatus={handleUpdateProfessionalStatus}
              onUpdateProfessional={handleUpdateProfessional}
              onDeleteProfessional={handleDeleteProfessional}
              globalSearch={headerSearch}
            />
          )}

          {adminRoute === 'galeria' && (
            <AdminGalleryView
              items={galleryItems}
              onAddItem={handleAddGalleryItem}
              onUpdateItem={handleUpdateGalleryItem}
              onTogglePublish={handleToggleGalleryPublish}
              onDeleteItem={handleDeleteGalleryItem}
            />
          )}

          {adminRoute === 'vitrine' && (
            <VitrineView
              mode="admin"
              items={vitrineItems}
              isLoading={isLoadingVitrine}
              loadError={vitrineLoadError}
              onRetryLoad={() => void reloadVitrineProducts()}
              adminVisual={adminVisual}
              onUpdateVisualSettings={handlePersistVisualPatch}
              onAskBellaAboutItem={(item: VitrineItem) => {
                setBellaAdminPrefill(`Consultar preço e detalhes de "${item.title}"`);
                navigateWithGuard('admin', 'bella-ia');
              }}
              onBookService={handleBookServiceFromVitrineAdmin}
              onCreateItem={handleCreateVitrineItem}
              onUpdateItem={handleUpdateVitrineItem}
              onDeleteItem={handleDeleteVitrineItem}
              globalSearch={headerSearch}
              bagItems={vitrineBag}
              onAddToBag={handleAddToVitrineBag}
              onUpdateBagQty={handleUpdateVitrineBagQty}
              onRemoveFromBag={handleRemoveFromVitrineBag}
              onClearBag={handleClearVitrineBag}
            />
          )}

          {adminRoute === 'servicos' && (
            <AdminServicesView
              services={serviceCatalog}
              professionals={professionalsList}
              onSaveService={handleSaveService}
              onDeleteService={handleDeleteService}
            />
          )}

          {adminRoute === 'estoque' && (
            <AdminStockView
              stockItems={stockItems}
              movements={stockMovements}
              onSaveItem={handleSaveStockItem}
              onDeleteItem={handleDeleteStockItem}
              onRegisterMovement={handleRegisterStockMovement}
            />
          )}

          {adminRoute === 'experiencia-3d' && (
            <AdminVisual3DView
              setting={opening3dSetting}
              authSession={authSession}
              isLoadingSetting={isCheckingOpening3d}
              isSaving={isSavingOpening3d}
              isSavingConfig={isSavingOpening3dConfig}
              onToggleEnabled={handleToggleOpening3d}
              onSaveConfig={handleSaveOpening3dConfig}
              onTestOpening={(modelId) =>
                setTestingOpeningModelId(
                  modelId ?? resolveEffectiveOpeningState(opening3dSetting).activeModelId
                )
              }
              onRefreshSetting={async () => {
                await refreshOpening3dSetting();
              }}
            />
          )}

          {(adminRoute === 'financeiro' || adminRoute === 'pagamentos') && (
            <AdminFinancialView
              pixSettings={pixSettings}
              whatsappSettings={whatsappSettings}
              creditCardConfig={creditCardConfig}
              alternativePaymentConfig={alternativePaymentConfig}
              appointments={appointments}
              professionals={professionalsList}
              paymentRecords={paymentRecords}
              expenses={expenseRecords}
              clientAdvances={clientAdvances}
              initialTab={adminRoute === 'pagamentos' ? 'pagamentos' : 'visao-geral'}
              onSavePixSettings={(nextPix) =>
                handleSavePaymentSettingsBundle({ pixSettings: nextPix })
              }
              onSaveCreditCardConfig={(nextCard) =>
                handleSavePaymentSettingsBundle({ cardConfig: nextCard })
              }
              onSaveAlternativePaymentConfig={(nextAlt) =>
                handleSavePaymentSettingsBundle({ alternativeConfig: nextAlt })
              }
              onAddManualPayment={(record) => handleAddManualPayment(record)}
              onConfirmPayment={(id) => handleConfirmPayment(id)}
              onCancelPayment={(id) => handleCancelPayment(id)}
              onRefundPayment={(id, reason) => handleRefundPayment(id, reason)}
              onCreateExpense={(exp) => handleCreateExpense(exp)}
              onMarkExpensePaid={(id) => handleMarkExpensePaid(id)}
              onDeleteExpense={(id) => handleDeleteExpense(id)}
              onUpdateClientAdvance={(advanceId, status) =>
                handleUpdateClientAdvance(advanceId, status)
              }
            />
          )}

          {adminRoute === 'agenda' && (
            <AdminAgendaView
              appointments={appointments}
              waitlistItems={waitlistItems}
              onOpenNewAppointment={() => {
                setNewDateISO(getTodayISODate());
                setNewAppointmentError(null);
                setFittingWaitlistId(null);
                setIsNewAppointmentOpen(true);
              }}
              onUpdateAppointmentStatus={handleUpdateAppointmentStatus}
              onRescheduleAppointment={handleRescheduleAppointment}
              onAddWaitlistItem={handleAddWaitlistItem}
              onRemoveWaitlistItem={(id) => void handleRemoveWaitlistItem(id)}
              onFitWaitlistItem={handleFitWaitlistItem}
              professionals={professionalsList.map((p) => p.name)}
              serviceNames={availableAdminServices.map((s) => s.name)}
              onNavigateAdmin={(r) => navigateWithGuard('admin', r)}
            />
          )}

          {adminRoute === 'meu-perfil' && (
            <AdminProfileView
              settings={adminVisual}
              onUpdateSettings={handlePersistVisualPatch}
              phoneInitial={authSession.phone}
              bioInitial={authSession.bio}
              onSaveProfileDetails={async ({ fullName, role, phone, bio }) => {
                handlePersistVisualPatch({
                  adminName: fullName,
                  adminRole: role,
                  adminPhone: phone,
                  adminBio: bio,
                });
                setAuthSession((prev) => ({
                  ...prev,
                  displayName: fullName,
                  phone,
                  bio,
                }));
                if (isSupabaseConfigured && authSession.userId) {
                  const res = await updateAuthenticatedProfile({
                    userId: authSession.userId,
                    fullName,
                    phone,
                    bio,
                    avatarUrl: adminVisual.adminAvatar,
                  });
                  return {
                    ok: res.ok,
                    message:
                      res.message ||
                      (res.ok ? 'Perfil atualizado com sucesso.' : 'Falha ao salvar perfil.'),
                  };
                }
                return { ok: true, message: 'Perfil atualizado nesta sessão.' };
              }}
              authSession={authSession}
            />
          )}

          {adminRoute === 'aparencia-adm' && (
            <AdminMediaSettingsView
              settings={adminVisual}
              onUpdateSettings={handlePersistVisualPatch}
              authSession={authSession}
            />
          )}

          {adminRoute === 'configuracoes' && (
            <AdminSystemSettingsView
              authSession={authSession}
              systemSettings={systemSettings}
              onLockSessionNow={handleLockSessionNow}
              onSaveSystemSettings={async (nextSettings) => {
                const confirmed = await requestAdminStepUp(
                  'Alterar Configurações & Tempo de Bloqueio',
                  'Confirme sua identidade para atualizar as políticas operacionais e de sessão do sistema.'
                );
                if (!confirmed) {
                  return {
                    ok: false,
                    message: 'Alteração cancelada: reautenticação não concluída.',
                  };
                }
                setSystemSettings(nextSettings);
                if (isSupabaseConfigured && isRealSupabaseSession(authSession)) {
                  const res = await saveSystemSettings(nextSettings);
                  return {
                    ok: res.ok,
                    message: res.message || 'Configurações do salão salvas.',
                  };
                }
                return { ok: true, message: 'Configurações atualizadas.' };
              }}
            />
          )}

          {adminRoute === 'redes-sociais' && (
            <AdminSocialSettingsView
              socialNetworks={socialNetworks}
              onSaveSocialNetworks={async (nextSocials) => {
                setSocialNetworks(nextSocials);
                if (isSupabaseConfigured && isRealSupabaseSession(authSession)) {
                  const res = await saveSocialLinks(nextSocials);
                  if (!res.ok) {
                    return {
                      ok: false,
                      message:
                        res.message || 'Erro ao salvar redes sociais no Supabase.',
                    };
                  }
                  setSocialNetworks(res.data);
                  return { ok: true, message: res.message || 'Redes sociais salvas.' };
                }
                return { ok: true, message: 'Redes sociais atualizadas.' };
              }}
              onDeleteSocialNetwork={async (id) => {
                if (isSupabaseConfigured && isRealSupabaseSession(authSession) && isValidUUID(id)) {
                  const res = await deleteSocialLinkRecord(id);
                  if (!res.ok) {
                    return {
                      ok: false,
                      message: res.message || 'Erro ao remover rede social no Supabase.',
                    };
                  }
                }
                setSocialNetworks((prev) => prev.filter((item) => item.id !== id));
                return { ok: true, message: 'Rede social removida.' };
              }}
            />
          )}

          {adminRoute === 'bella-ia' && (
            <BellaIAView
              mode="admin"
              bellaAvatarUrl={adminVisual.bellaAvatar}
              bellaAvatarAdjustment={adminVisual.bellaAvatarAdjustment}
              clients={clients}
              professionals={professionalsList}
              appointments={appointments}
              vitrineItems={vitrineItems}
              stockItems={stockItems}
              pixSettings={pixSettings}
              whatsappSettings={whatsappSettings}
              prefilledPrompt={bellaAdminPrefill}
              onClearPrefilledPrompt={() => setBellaAdminPrefill(null)}
              onOpenVitrine={() => navigateWithGuard('admin', 'vitrine')}
              onOpenAdminAvatarSettings={() => navigateWithGuard('admin', 'aparencia-adm')}
              messages={bellaAdminMessages}
              onMessagesChange={setBellaAdminMessages}
              draftText={bellaAdminDraft}
              onDraftChange={setBellaAdminDraft}
              onClose={() => navigateWithGuard('admin', 'dashboard')}
            />
          )}

          {adminRoute === 'relatorios' && (
            <AdminReportsView
              appointments={appointments}
              paymentRecords={paymentRecords}
              expenses={expenseRecords}
              clients={clients}
              professionals={adminProfessionals}
              clientsCount={clients.length}
              onNavigateAdmin={(r) => navigateWithGuard('admin', r as AdminRoute)}
            />
          )}
        </AdminLayout>

        {/* ADMIN NEW APPOINTMENT MODAL */}
        {isNewAppointmentOpen && (
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setIsNewAppointmentOpen(false);
                setFittingWaitlistId(null);
                setNewAppointmentError(null);
              }
            }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="bg-zinc-900 border border-zinc-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl relative">
              <button
                type="button"
                onClick={() => {
                  setIsNewAppointmentOpen(false);
                  setFittingWaitlistId(null);
                  setNewAppointmentError(null);
                }}
                className="absolute top-5 right-5 text-zinc-400 hover:text-white p-1.5 rounded-lg bg-zinc-800/50 cursor-pointer"
                aria-label="Fechar modal de agendamento"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-300">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-serif text-lg text-white">
                    {fittingWaitlistId ? 'Encaixe na Agenda' : 'Novo Agendamento'}
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Cadastre um novo atendimento na agenda do salão
                  </p>
                </div>
              </div>

              <form onSubmit={(e) => void handleAddAdminAppointment(e)} className="space-y-4">
                {newAppointmentError && (
                  <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl px-3.5 py-2.5 text-xs text-rose-200">
                    {newAppointmentError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Nome do Cliente
                  </label>
                  <input
                    type="text"
                    required
                    list="admin-clients-datalist"
                    placeholder="Selecione ou digite o nome do cliente"
                    value={newClient}
                    onChange={(e) => setNewClient(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-amber-500 outline-none"
                  />
                  <datalist id="admin-clients-datalist">
                    {clients.map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Serviço
                    </label>
                    <select
                      value={newService}
                      onChange={(e) => setNewService(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-zinc-200 focus:border-amber-500 outline-none"
                    >
                      {availableAdminServices.map((svc) => {
                        const label = `${svc.name} (R$ ${svc.price})`;
                        return (
                          <option key={svc.id} value={label}>
                            {label}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Profissional Responsável
                    </label>
                    <select
                      value={newProfessional}
                      onChange={(e) => setNewProfessional(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-zinc-200 focus:border-amber-500 outline-none"
                    >
                      {professionalsList.map((prof) => (
                        <option key={prof.id} value={prof.name}>
                          {prof.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Horário
                    </label>
                    <input
                      type="time"
                      required
                      value={newTime}
                      onChange={(e) => setNewTime(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 focus:border-amber-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Data do Atendimento
                    </label>
                    <input
                      type="date"
                      required
                      min={getTodayISODate()}
                      value={newDateISO}
                      onChange={(e) => setNewDateISO(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-200 focus:border-amber-500 outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-zinc-800 mt-6">
                  <button
                    type="button"
                    onClick={() => {
                      setIsNewAppointmentOpen(false);
                      setFittingWaitlistId(null);
                      setNewAppointmentError(null);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-medium hover:bg-zinc-700 transition-all cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-semibold transition-all shadow-lg shadow-amber-500/20 cursor-pointer"
                  >
                    Confirmar Agendamento
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </>
    );
  }

  // ============================================================================
  // 4. PUBLIC AREA ENVIRONMENT (DEFAULT & INDEPENDENT)
  // ============================================================================
  const publicRoute = (
    routeState.area === 'public' ? routeState.route : 'inicio'
  ) as PublicRoute;

  const publicNotifications = notifications.filter((n) => n.targetRole === 'all');

  return (
    <>
      {openingOverlay}
      <PublicLayout
        activeRoute={publicRoute}
        session={authSession}
        bagCount={vitrineBag.reduce((sum, item) => sum + item.quantity, 0)}
        notifications={publicNotifications}
        onMarkNotificationRead={handleMarkNotificationRead}
        onNavigatePublic={(r) => navigateWithGuard('public', r)}
        onOpenRoleShortcut={(role) => {
          if (role === 'client') navigateWithGuard('client', 'perfil');
          else if (role === 'professional') navigateWithGuard('professional', 'perfil');
          else navigateWithGuard('admin', 'dashboard');
        }}
      >
        {publicRoute === 'inicio' && (
          <PublicHomeView
            publishedGallery={publishedGallery}
            vitrineItems={vitrineItems}
            socialNetworks={socialNetworks}
            whatsappSettings={whatsappSettings}
            heroBanners={adminVisual.heroBanners}
            promoBanners={adminVisual.promoBanners}
            verticalVideos={adminVisual.verticalVideos}
            onNavigatePublic={(r) => navigateWithGuard('public', r)}
          />
        )}

        {publicRoute === 'galeria' && <PublicGalleryView items={galleryItems} />}

        {publicRoute === 'vitrine' && (
          <VitrineView
            mode="public"
            items={vitrineItems}
            isLoading={isLoadingVitrine}
            loadError={vitrineLoadError}
            onRetryLoad={() => void reloadVitrineProducts()}
            adminVisual={adminVisual}
            onAskBellaAboutItem={(item) => {
              setBellaPublicPrefill(`Consultar preço e detalhes de "${item.title}"`);
              navigateWithGuard('public', 'bella-ia');
            }}
            onRequestClientAccess={() => {
              if (isRealSupabaseSession(authSession) && authSession.role === 'client') {
                navigateWithGuard('client', 'servicos');
              } else {
                navigateWithGuard('public', 'entrar-cliente');
              }
            }}
            bagItems={vitrineBag}
            onAddToBag={handleAddToVitrineBag}
            onUpdateBagQty={handleUpdateVitrineBagQty}
            onRemoveFromBag={handleRemoveFromVitrineBag}
            onClearBag={handleClearVitrineBag}
          />
        )}

        {publicRoute === 'bella-ia' && (
          <BellaIAView
            mode={isRealSupabaseSession(authSession) && authSession.role === 'client' ? 'client' : 'public'}
            clientName={authSession.displayName}
            bellaAvatarUrl={adminVisual.bellaAvatar}
            bellaAvatarAdjustment={adminVisual.bellaAvatarAdjustment}
            clients={[]}
            professionals={[]}
            appointments={[]}
            vitrineItems={vitrineItems}
            stockItems={[]}
            pixSettings={pixSettings}
            whatsappSettings={whatsappSettings}
            prefilledPrompt={bellaPublicPrefill}
            onClearPrefilledPrompt={() => setBellaPublicPrefill(null)}
            onOpenClientPortal={() =>
              isRealSupabaseSession(authSession) && authSession.role === 'client'
                ? navigateWithGuard('client', 'perfil')
                : navigateWithGuard('public', 'entrar-cliente')
            }
            onOpenVitrine={() => navigateWithGuard('public', 'vitrine')}
            onOpenInfo={() => navigateWithGuard('public', 'informacoes')}
            onHandoffToDirectChat={async ({ professionalId, professionalName, note }) => {
              if (isRealSupabaseSession(authSession) && authSession.role === 'client') {
                const targetProf =
                  professionalsList.find((p) => p.id === professionalId) ??
                  professionalsList[0];
                const resolvedClientRecordId =
                  linkedClientId ??
                  clients.find((c) => c.userId === authSession.userId)?.id ??
                  authSession.userId;
                if (targetProf && resolvedClientRecordId) {
                  await handleSendDirectChatMessage(
                    {
                      clientId: resolvedClientRecordId,
                      clientProfileId: authSession.userId,
                      professionalId: targetProf.id,
                      professionalProfileId: targetProf.profileId ?? targetProf.userId,
                      subject: 'Encaminhamento Bella IA',
                    },
                    {
                      id: `msg-${Date.now()}`,
                      senderId: authSession.userId,
                      senderRole: 'client',
                      senderName: authSession.displayName || '',
                      senderAvatar: authSession.avatarUrl || '',
                      text: note || `Olá ${professionalName}, gostaria de continuar meu atendimento.`,
                      messageType: 'text',
                      timestamp: new Date().toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      }),
                    }
                  );
                }
                navigateWithGuard('client', 'atendimento');
              } else {
                navigateWithGuard('public', 'entrar-cliente');
              }
            }}
            messages={bellaPublicMessages}
            onMessagesChange={setBellaPublicMessages}
            draftText={bellaPublicDraft}
            onDraftChange={setBellaPublicDraft}
            onClose={() => navigateWithGuard('public', 'inicio')}
          />
        )}

        {publicRoute === 'redes-sociais' && (
          <PublicSocialView
            socialNetworks={socialNetworks}
            whatsappSettings={whatsappSettings}
          />
        )}

        {publicRoute === 'informacoes' && (
          <PublicInfoView systemSettings={systemSettings} />
        )}

        {publicRoute === 'instalar-pwa' && <PublicPWAView />}

        {publicRoute === 'redefinir-senha' && (
          <PasswordRecoveryView
            onSuccess={() => navigateWithGuard('public', 'entrar-cliente')}
            onBackPublic={() => navigateWithGuard('public', 'inicio')}
          />
        )}

        {(publicRoute === 'entrar-cliente' ||
          publicRoute === 'entrar-profissional' ||
          publicRoute === 'entrar-admin') && (
          <PortalAuthView
            mode={publicRoute}
            denialReason={denialReason}
            pendingMfaChallenge={pendingMfaChallenge}
            onClearPendingMfa={() => setPendingMfaChallenge(null)}
            onClearDenial={() => setDenialReason(null)}
            onAuthenticate={handleAuthenticate}
            onBackPublic={(r = 'inicio') => navigateWithGuard('public', r)}
          />
        )}
      </PublicLayout>
    </>
  );
}
