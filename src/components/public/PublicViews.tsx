import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Images,
  ShoppingBag,
  MapPin,
  Clock,
  ShieldCheck,
  Download,
  Smartphone,
  CheckCircle2,
  ArrowRight,
  Info,
  ExternalLink,
  Play,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  GalleryMediaItem,
  ImageAdjustment,
  PublicRoute,
  HeroBannerItem,
  PromoBannerConfig,
  SocialNetworkConfig,
  SystemSettings,
  VerticalVideoItem,
  VitrineItem,
  WhatsAppSettings,
} from '../../types/salon';
import { SALON_HERO_IMAGE } from '../../data/mockSalonData';
import {
  buildWhatsAppUrl,
  formatWhatsAppDisplay,
  normalizeExternalUrl,
} from '../../utils/contactLinks';
import { ImageWithFallback } from '../ImageWithFallback';
import { SocialPlatformIcon, WhatsAppBrandIcon } from '../icons/BrandIcons';

interface PublicHomeViewProps {
  publishedGallery: GalleryMediaItem[];
  vitrineItems: VitrineItem[];
  socialNetworks?: SocialNetworkConfig[];
  whatsappSettings?: WhatsAppSettings;
  heroBanners?: HeroBannerItem[];
  promoBanners?: PromoBannerConfig[];
  verticalVideos?: VerticalVideoItem[];
  onNavigatePublic: (route: PublicRoute) => void;
}

export const PublicHomeView: React.FC<PublicHomeViewProps> = ({
  publishedGallery,
  vitrineItems,
  heroBanners = [],
  promoBanners = [],
  verticalVideos = [],
  onNavigatePublic,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [playingVideoId, setPlayingVideoId] = useState<string | null>(null);
  const touchStartX = useRef<number>(0);
  const touchEndX = useRef<number>(0);

  const activeHeroes = heroBanners.filter((b) => b.enabled);
  const bannersToDisplay =
    activeHeroes.length > 0
      ? activeHeroes
      : [
          {
            id: 'default-hero',
            title: 'Experiência personalizada em cabelo, estética e rituais.',
            description:
              'Um espaço reservado em preto, dourado champanhe e tons nude, pensado para acolher cada visitante com visagismo sob medida, cosmética botânica e atendimento exclusivo.',
            buttonLabel: 'Explorar Vitrine',
            image: SALON_HERO_IMAGE,
            enabled: true,
          },
        ];

  useEffect(() => {
    if (isPaused || bannersToDisplay.length <= 1) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % bannersToDisplay.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [isPaused, bannersToDisplay.length]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = () => {
    const diff = touchStartX.current - touchEndX.current;
    if (Math.abs(diff) > 50) {
      if (diff > 0) {
        setCurrentIndex((prev) => (prev + 1) % bannersToDisplay.length);
      } else {
        setCurrentIndex((prev) => (prev - 1 + bannersToDisplay.length) % bannersToDisplay.length);
      }
    }
  };

  const currentBanner = bannersToDisplay[currentIndex] || bannersToDisplay[0];

  return (
    <div className="space-y-8">
      {/* 1 & 2. Animated Hero Carousel (Banner principal) */}
      <section
        className="relative overflow-hidden rounded-3xl border border-[#e5c484]/25 bg-zinc-950 group"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onTouchStart={(e) => {
          setIsPaused(true);
          handleTouchStart(e);
        }}
        onTouchMove={handleTouchMove}
        onTouchEnd={(e) => {
          handleTouchEnd();
          setIsPaused(false);
        }}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[380px]">
          <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between space-y-6 transition-all duration-500">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs text-[#e5c484] uppercase tracking-[0.2em] font-semibold">
                <Sparkles className="w-4 h-4" />
                <span>Salão da Lili · Alta Beleza & Bem-Estar</span>
              </div>

              <h1 className="font-serif text-3xl sm:text-4xl lg:text-[42px] leading-[1.12] text-white font-normal animate-fadeIn">
                {currentBanner.title}
              </h1>

              <p className="text-sm text-[#dfd0c3]/90 max-w-xl leading-relaxed">
                {currentBanner.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigatePublic('vitrine')}
                className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] hover:brightness-110 text-black text-xs font-semibold transition-all shadow-lg shadow-amber-500/15 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{currentBanner.buttonLabel || 'Explorar Vitrine'}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigatePublic('bella-ia')}
                className="inline-flex items-center gap-2 px-4 py-3 min-h-[44px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/35 text-[#e5c484] text-xs font-semibold transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Conversar com Bella</span>
              </button>
            </div>

            {/* Carousel Navigation & Indicators */}
            <div className="flex items-center justify-between pt-4 border-t border-zinc-800/80">
              <div className="flex items-center gap-2">
                {bannersToDisplay.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    aria-label={`Ir para banner ${idx + 1}`}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      currentIndex === idx ? 'w-8 bg-[#e5c484]' : 'w-2 bg-zinc-700 hover:bg-zinc-500'
                    }`}
                  />
                ))}
              </div>

              {bannersToDisplay.length > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentIndex(
                        (prev) => (prev - 1 + bannersToDisplay.length) % bannersToDisplay.length
                      )
                    }
                    aria-label="Banner anterior"
                    className="w-9 h-9 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-[#e5c484] flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentIndex((prev) => (prev + 1) % bannersToDisplay.length)}
                    aria-label="Próximo banner"
                    className="w-9 h-9 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-[#e5c484] flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[280px] lg:min-h-full bg-zinc-900 overflow-hidden">
            <ImageWithFallback
              key={currentBanner.image}
              src={currentBanner.image}
              alt={currentBanner.title}
              adjustment={currentBanner.imageAdjustment}
              className="w-full h-full object-cover transition-opacity duration-700 animate-fadeIn"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent lg:bg-gradient-to-r lg:from-zinc-950 lg:via-transparent lg:to-transparent" />
            <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-6 p-4 rounded-2xl bg-black/75 backdrop-blur-md border border-[#e5c484]/25">
              <p className="text-[11px] text-[#e5c484] font-semibold uppercase tracking-wider">
                Carrossel Salão da Lili ({currentIndex + 1} / {bannersToDisplay.length})
              </p>
              <p className="text-xs text-zinc-200 mt-1">
                Cabines privativas · Colorimetria personalizada · Spa dos pés & mãos
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Exactly Two Promotional Banners Side by Side (Duas propagandas lado a lado) */}
      {promoBanners && promoBanners.filter((b) => b.enabled).length > 0 && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {promoBanners
            .filter((b) => b.enabled)
            .map((banner) => (
              <div
                key={banner.id}
                className="relative overflow-hidden rounded-3xl border border-[#e5c484]/30 bg-zinc-950 p-6 sm:p-8 flex flex-col justify-between min-h-[240px] group shadow-2xl"
              >
                <div className="absolute inset-0 z-0">
                  <ImageWithFallback
                    src={banner.image}
                    alt={banner.title}
                    adjustment={banner.imageAdjustment}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-black/20" />
                </div>
                <div className="relative z-10 space-y-2">
                  <span className="text-[10px] font-semibold text-[#e5c484] uppercase tracking-widest bg-black/60 px-2.5 py-1 rounded-lg border border-[#e5c484]/30">
                    Destaque Salão da Lili
                  </span>
                  <h3 className="font-serif text-xl sm:text-2xl text-white">{banner.title}</h3>
                  <p className="text-xs text-zinc-300 max-w-sm leading-relaxed">{banner.description}</p>
                </div>
                <div className="relative z-10 pt-6">
                  <button
                    type="button"
                    onClick={() => onNavigatePublic('vitrine')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] hover:brightness-110 text-black text-xs font-semibold transition-all shadow-md cursor-pointer"
                  >
                    <span>{banner.buttonLabel || 'Explorar'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
        </section>
      )}

      {/* 4. Exactly Two Vertical 9:16 Videos Side by Side (Dois vídeos verticais 9:16 lado a lado) */}
      {verticalVideos && verticalVideos.filter((v) => v.enabled).length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl sm:text-2xl text-white">Vídeos em Destaque (9:16)</h2>
              <p className="text-xs text-[#b8a394]">
                Registros exclusivos de rituais e transformações em formato vertical
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 max-w-3xl mx-auto">
            {verticalVideos
              .filter((v) => v.enabled)
              .map((video) => {
                const isPlaying = playingVideoId === video.id;
                return (
                  <div
                    key={video.id}
                    className="bg-zinc-900/60 border border-zinc-800/80 rounded-3xl overflow-hidden flex flex-col shadow-2xl"
                  >
                    <div className="aspect-[9/16] bg-zinc-950 relative overflow-hidden group">
                      {isPlaying ? (
                        <video
                          src={video.videoSrc}
                          controls
                          autoPlay
                          playsInline
                          className="w-full h-full object-cover"
                          onEnded={() => setPlayingVideoId(null)}
                        />
                      ) : (
                        <>
                          <ImageWithFallback
                            src={video.thumbnailSrc}
                            alt={video.title}
                            adjustment={video.thumbnailAdjustment}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                            <button
                              type="button"
                              onClick={() => setPlayingVideoId(video.id)}
                              aria-label={`Reproduzir ${video.title}`}
                              className="w-14 h-14 rounded-full bg-[#e5c484] text-black flex items-center justify-center shadow-xl hover:scale-110 transition-transform cursor-pointer"
                            >
                              <Play className="w-6 h-6 fill-black ml-0.5" />
                            </button>
                          </div>
                        </>
                      )}
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/75 backdrop-blur-md text-[10px] font-semibold text-[#e5c484] border border-[#e5c484]/30">
                        {video.category}
                      </span>
                    </div>
                    <div className="p-4 flex items-center justify-between bg-zinc-950/80">
                      <h3 className="font-serif text-sm text-white truncate">{video.title}</h3>
                      {!isPlaying && (
                        <button
                          type="button"
                          onClick={() => setPlayingVideoId(video.id)}
                          className="text-xs text-[#e5c484] hover:underline shrink-0 cursor-pointer"
                        >
                          Assistir
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </section>
      )}
    </div>
  );
};

interface PublicSocialViewProps {
  socialNetworks?: SocialNetworkConfig[];
  whatsappSettings?: WhatsAppSettings;
}

export const PublicSocialView: React.FC<PublicSocialViewProps> = ({
  socialNetworks = [],
  whatsappSettings,
}) => {
  const activeNetworks = socialNetworks.filter(
    (n) => n.enabled && Boolean(normalizeExternalUrl(n.url))
  );
  const waHref =
    whatsappSettings?.enabled && whatsappSettings.phoneNumber
      ? buildWhatsAppUrl(
          whatsappSettings.phoneNumber,
          whatsappSettings.defaultMessage
        )
      : null;

  const formatDisplayHandle = (net: SocialNetworkConfig): string => {
    const raw = (net.handleOrSubtitle || '').trim();
    if (!raw || /^https?:\/\//i.test(raw)) {
      return `Perfil oficial · ${net.label}`;
    }
    return raw;
  };

  return (
    <div className="space-y-6">
      <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6">
        <p className="text-xs uppercase tracking-[0.2em] text-[#e5c484] font-semibold">
          Redes Sociais · Salão da Lili
        </p>
        <h2 className="font-serif text-2xl sm:text-3xl text-white mt-1">
          Conecte-se ao nosso universo de beleza
        </h2>
        <p className="text-xs text-zinc-400 mt-2 max-w-2xl leading-relaxed">
          Canais oficiais gerenciados pela administração do salão. Selecione a rede desejada para acessar diretamente.
        </p>
      </div>

      {activeNetworks.length === 0 && !waHref ? (
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-10 text-center space-y-2">
          <p className="font-serif text-lg text-white">
            Nenhuma rede social ativa no momento
          </p>
          <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
            Os canais oficiais do Salão da Lili estão sendo atualizados pela administração. Em breve estarão disponíveis aqui.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {activeNetworks.map((net) => {
            const safeUrl = normalizeExternalUrl(net.url);
            if (!safeUrl) return null;
            const platformKey = net.platform ?? net.id;

            return (
              <a
                key={net.id}
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="group bg-zinc-900/60 border border-zinc-800/85 hover:border-[#e5c484]/55 rounded-2xl p-5 flex items-center justify-between gap-4 transition-all hover:bg-zinc-900/90"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-[#e5c484]/10 border border-[#e5c484]/30 text-[#e5c484] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <SocialPlatformIcon platform={platformKey} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-serif text-base text-white truncate">
                      {net.label}
                    </h3>
                    <p className="text-xs text-[#e5c484]/90 mt-0.5 truncate">
                      {formatDisplayHandle(net)}
                    </p>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-xl bg-zinc-950 border border-[#e5c484]/30 text-[11px] font-semibold text-[#e5c484] group-hover:bg-[#e5c484] group-hover:text-black transition-colors shrink-0">
                  <span>Abrir</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </span>
              </a>
            );
          })}

          {waHref && whatsappSettings && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="group bg-zinc-900/60 border border-[#25D366]/35 hover:border-[#25D366]/65 rounded-2xl p-5 flex items-center justify-between gap-4 transition-all hover:bg-zinc-900/90"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-[#25D366]/15 border border-[#25D366]/45 text-[#4ade80] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <WhatsAppBrandIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-serif text-base text-white truncate">
                    Recepção WhatsApp
                  </h3>
                  <p className="text-xs text-[#4ade80] mt-0.5 truncate">
                    {formatWhatsAppDisplay(whatsappSettings.phoneNumber)}
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-xl bg-[#25D366]/15 border border-[#25D366]/45 text-[11px] font-semibold text-[#4ade80] group-hover:bg-[#25D366] group-hover:text-black transition-colors shrink-0">
                <span>Abrir</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </span>
            </a>
          )}
        </div>
      )}
    </div>
  );
};

interface PublicInfoViewProps {
  systemSettings?: SystemSettings;
}

export const PublicInfoView: React.FC<PublicInfoViewProps> = ({ systemSettings }) => {
  const salonName = systemSettings?.salonName || 'Salão da Lili';
  const address = systemSettings?.address || 'Alameda Champanhe, 420 · Jardins, São Paulo - SP';
  const weekdaysHours = systemSettings?.openingHoursWeekdays || '09:00 – 20:00';
  const saturdayHours = systemSettings?.openingHoursSaturday || '09:00 – 18:00';
  const sundayHours = systemSettings?.openingHoursSunday || 'Fechado';

  return (
    <div className="space-y-6">
      <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6">
        <p className="text-xs uppercase tracking-[0.2em] text-[#e5c484] font-semibold">
          Informações Institucionais
        </p>
        <h2 className="font-serif text-2xl sm:text-3xl text-white mt-1">
          Sobre o {salonName}
        </h2>
        <p className="text-xs text-zinc-400 mt-2 max-w-2xl leading-relaxed">
          Informações oficiais de atendimento, endereço, horários de funcionamento e padrão de biossegurança e hospitalidade.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2.5 text-[#e5c484]">
            <MapPin className="w-5 h-5" />
            <h3 className="font-serif text-lg text-white">Localização & Estacionamento</h3>
          </div>
          <p className="text-xs text-zinc-300 leading-relaxed">{address}</p>
          <p className="text-xs text-[#b8a394]">
            Serviço de valet na porta e recepção com acesso facilitado.
          </p>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2.5 text-[#e5c484]">
            <Clock className="w-5 h-5" />
            <h3 className="font-serif text-lg text-white">Horário de Funcionamento</h3>
          </div>
          <div className="space-y-1.5 text-xs text-zinc-300">
            <div className="flex justify-between">
              <span>Segunda a Sexta</span>
              <span className="font-mono text-[#e5c484]">{weekdaysHours}</span>
            </div>
            <div className="flex justify-between">
              <span>Sábado</span>
              <span className="font-mono text-[#e5c484]">{saturdayHours}</span>
            </div>
            <div className="flex justify-between text-zinc-500">
              <span>Domingo e Feriados</span>
              <span>{sundayHours}</span>
            </div>
          </div>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2.5 text-[#e5c484]">
            <ShieldCheck className="w-5 h-5" />
            <h3 className="font-serif text-lg text-white">Biossegurança & Curadoria</h3>
          </div>
          <p className="text-xs text-zinc-300 leading-relaxed">
            Esterilização em autoclave para todos os instrumentais de manicure e estética, além de toalhas higienizadas individualmente e cosméticos selecionados.
          </p>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2.5 text-[#e5c484]">
            <Info className="w-5 h-5" />
            <h3 className="font-serif text-lg text-white">Política de Atendimento</h3>
          </div>
          <p className="text-xs text-zinc-300 leading-relaxed">
            Recomendamos chegada com 10 minutos de antecedência para avaliação personalizada e degustação de chá ou espresso na recepção.
          </p>
        </div>
      </div>
    </div>
  );
};

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const PublicPWAView: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [installFeedback, setInstallFeedback] = useState<string | null>(null);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setInstallFeedback('Aplicativo instalado com sucesso na tela inicial.');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) {
      setInstallFeedback(
        'O prompt automático do navegador não está ativo neste contexto (por exemplo, visualização em iframe ou iOS Safari). Siga as instruções manuais abaixo para adicionar à tela inicial.'
      );
      return;
    }
    await deferredPrompt.prompt();
    const result = await deferredPrompt.userChoice;
    if (result.outcome === 'accepted') {
      setInstallFeedback('Instalação confirmada no dispositivo.');
    } else {
      setInstallFeedback('Instalação adiada. Você pode instalar novamente quando preferir.');
    }
    setDeferredPrompt(null);
  };

  return (
    <div className="space-y-6">
      <div className="bg-zinc-900/60 border border-[#e5c484]/30 rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-2 max-w-xl">
          <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-[#e5c484] font-semibold">
            <Smartphone className="w-4 h-4" />
            <span>Aplicativo Web Progressivo (PWA)</span>
          </div>
          <h2 className="font-serif text-2xl sm:text-3xl text-white">
            Instalar Salão da Lili no seu dispositivo
          </h2>
          <p className="text-xs text-zinc-300 leading-relaxed">
            Tenha acesso direto à vitrine, galeria pública, Central Bella IA e ao seu portal exclusivo direto pela tela inicial do celular ou computador.
          </p>
        </div>

        <div className="shrink-0">
          {isInstalled ? (
            <div className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4" />
              <span>Aplicativo já instalado</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleInstallClick}
              className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] hover:brightness-110 text-black text-xs font-semibold transition-all cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{deferredPrompt ? 'Instalar Aplicativo Agora' : 'Verificar Instalação PWA'}</span>
            </button>
          )}
        </div>
      </div>

      {installFeedback && (
        <div className="p-4 rounded-2xl bg-zinc-900 border border-[#e5c484]/30 text-xs text-[#dfd0c3]">
          {installFeedback}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-3">
          <h3 className="font-serif text-lg text-white">Android & Computador (Chrome / Edge)</h3>
          <ol className="list-decimal list-inside space-y-2 text-xs text-zinc-300 leading-relaxed">
            <li>Toque no botão <strong className="text-[#e5c484]">Instalar Aplicativo</strong> acima ou no ícone de instalação na barra de endereço.</li>
            <li>Confirme em <strong className="text-white">Instalar</strong> na caixa do navegador.</li>
            <li>O ícone do Salão da Lili aparecerá junto aos seus aplicativos.</li>
          </ol>
        </div>

        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-3">
          <h3 className="font-serif text-lg text-white">iPhone & iPad (Safari)</h3>
          <ol className="list-decimal list-inside space-y-2 text-xs text-zinc-300 leading-relaxed">
            <li>Abra o Salão da Lili diretamente no navegador <strong className="text-[#e5c484]">Safari</strong>.</li>
            <li>Toque no ícone <strong className="text-white">Compartilhar</strong> (quadrado com seta para cima).</li>
            <li>Selecione <strong className="text-[#e5c484]">Adicionar à Tela de Início</strong> e confirme.</li>
          </ol>
        </div>
      </div>
    </div>
  );
};
