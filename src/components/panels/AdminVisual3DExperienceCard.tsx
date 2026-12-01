import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  Crown,
  Diamond,
  Eye,
  Flower2,
  Layers,
  Loader2,
  Orbit,
  Play,
  Power,
  RefreshCw,
  Repeat,
  Save,
  ShieldAlert,
  Sparkles,
  Sun,
  Wand2,
} from 'lucide-react';
import { AuthSession } from '../../types/salon';
import { isAdminRole } from '../../utils/routeGuard';
import {
  Opening3DGalleryConfig,
  Opening3DSettingState,
  OpeningRotationInterval,
  OpeningSelectionMode,
  resolveEffectiveOpeningState,
} from '../../utils/opening3dSettings';
import {
  getOpeningModelById,
  OPENING_MODEL_CATEGORIES,
  OPENING_MODELS_CATALOG,
  OpeningModelCategory,
  OpeningModelMeta,
} from '../../utils/openingModelsCatalog';
import { CinematicOpening3D } from '../public/CinematicOpening3D';

interface AdminVisual3DExperienceCardProps {
  setting: Opening3DSettingState;
  authSession: AuthSession;
  isLoadingSetting: boolean;
  isSaving: boolean;
  isSavingConfig: boolean;
  onToggleEnabled: (nextEnabled: boolean) => Promise<void>;
  onSaveConfig: (nextConfig: Opening3DGalleryConfig) => Promise<void>;
  onTestOpening: (modelId?: number) => void;
  onRefreshSetting: () => Promise<void>;
}

function renderModelMotifIcon(model: OpeningModelMeta) {
  switch (model.category) {
    case 'Brasão & Luz':
      return <Crown className="w-5 h-5" style={{ color: model.accentHex }} />;
    case 'Flores & Pétalas':
      return <Flower2 className="w-5 h-5" style={{ color: model.accentHex }} />;
    case 'Cristais':
      return <Diamond className="w-5 h-5" style={{ color: model.accentHex }} />;
    case 'Luxo Minimalista':
      return <Sun className="w-5 h-5" style={{ color: model.accentHex }} />;
    case 'Beleza & Estética':
      return <Wand2 className="w-5 h-5" style={{ color: model.accentHex }} />;
    case 'Marca Cinematográfica':
      return <Layers className="w-5 h-5" style={{ color: model.accentHex }} />;
    case 'Modernos':
      return <Orbit className="w-5 h-5" style={{ color: model.accentHex }} />;
    case 'Partículas & Fitas':
    default:
      return <Sparkles className="w-5 h-5" style={{ color: model.accentHex }} />;
  }
}

export const AdminVisual3DExperienceCard: React.FC<
  AdminVisual3DExperienceCardProps
> = ({
  setting,
  authSession,
  isLoadingSetting,
  isSaving,
  isSavingConfig,
  onToggleEnabled,
  onSaveConfig,
  onTestOpening,
  onRefreshSetting,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<
    'Todos' | OpeningModelCategory
  >('Todos');
  const [previewModelId, setPreviewModelId] = useState<number>(
    setting.config.modelId || 1
  );
  const [draftConfig, setDraftConfig] = useState<Opening3DGalleryConfig>(
    setting.config
  );
  const [saveSuccessNotice, setSaveSuccessNotice] = useState(false);

  useEffect(() => {
    setDraftConfig(setting.config);
    setPreviewModelId(setting.config.modelId || 1);
  }, [setting.config]);

  const isRealAdmin =
    !authSession.isDemoAuth &&
    authSession.authMode === 'supabase' &&
    isAdminRole(authSession.role);

  const canModifyToggle = isRealAdmin && !isSaving && !isLoadingSetting;
  const canModifyConfig =
    isRealAdmin && !isSavingConfig && !isSaving && !isLoadingSetting;

  const effectivePlayback = useMemo(
    () => resolveEffectiveOpeningState(setting),
    [setting]
  );

  const activeModelMeta = getOpeningModelById(effectivePlayback.activeModelId);
  const previewModelMeta = getOpeningModelById(previewModelId);

  const filteredModels = useMemo(() => {
    if (selectedCategory === 'Todos') return OPENING_MODELS_CATALOG;
    return OPENING_MODELS_CATALOG.filter((m) => m.category === selectedCategory);
  }, [selectedCategory]);

  const handleSelectModel = async (modelId: number) => {
    setPreviewModelId(modelId);
    const nextCfg: Opening3DGalleryConfig = {
      ...draftConfig,
      modelId,
      rotationAnchorAt:
        draftConfig.selectionMode === 'auto'
          ? new Date().toISOString()
          : draftConfig.rotationAnchorAt,
    };
    setDraftConfig(nextCfg);
    if (!canModifyConfig) return;
    await onSaveConfig(nextCfg);
    setSaveSuccessNotice(true);
    window.setTimeout(() => setSaveSuccessNotice(false), 2200);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canModifyConfig) return;
    const nextCfg: Opening3DGalleryConfig = {
      ...draftConfig,
      rotationAnchorAt:
        draftConfig.selectionMode === 'auto'
          ? draftConfig.rotationAnchorAt || new Date().toISOString()
          : draftConfig.rotationAnchorAt,
    };
    await onSaveConfig(nextCfg);
    setSaveSuccessNotice(true);
    window.setTimeout(() => setSaveSuccessNotice(false), 2200);
  };

  return (
    <section
      aria-labelledby="heading-experiencia-visual-3d"
      className="bg-zinc-900/60 border border-[#e5c484]/25 rounded-2xl p-5 sm:p-6 space-y-7"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-zinc-800/80">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-[#e5c484] font-semibold">
            <Sparkles className="w-4 h-4" />
            <h3 id="heading-experiencia-visual-3d">EXPERIÊNCIA VISUAL 3D</h3>
          </div>
          <p className="text-xs text-zinc-400 max-w-2xl">
            Controle global da abertura cinematográfica 3D e galeria com 30
            animações exclusivas para todos os visitantes, clientes,
            profissionais e administradores.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onRefreshSetting()}
          disabled={isLoadingSetting || isSaving || isSavingConfig}
          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
          title="Recarregar preferência global"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isLoadingSetting ? 'animate-spin' : ''}`}
          />
          <span>Atualizar Estado</span>
        </button>
      </div>

      {/* Main grid: Controls + Live 3D Stage */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Left column: State indicator + ON/OFF + TESTAR ABERTURA */}
        <div className="xl:col-span-5 flex flex-col justify-between gap-5 bg-zinc-950/75 border border-zinc-800/80 rounded-2xl p-5">
          <div className="space-y-4">
            <div className="space-y-2">
              <span className="block text-[11px] uppercase tracking-wider text-zinc-400 font-medium">
                Estado Atual da Configuração Global
              </span>

              <div
                className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 border ${
                  setting.enabled
                    ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      setting.enabled ? 'bg-emerald-400' : 'bg-zinc-500'
                    }`}
                  />
                  <div>
                    <p className="text-xs font-semibold tracking-wide">
                      {isLoadingSetting
                        ? 'Verificando preferência...'
                        : setting.enabled
                        ? 'LIGADO · Abertura Ativa'
                        : 'DESLIGADO · Entrada Direta'}
                    </p>
                    <p className="text-[11px] opacity-85 mt-0.5">
                      Modelo ativo: <strong>Modelo {activeModelMeta.code}</strong>{' '}
                      — {activeModelMeta.name}
                    </p>
                    <p className="text-[11px] opacity-75 mt-0.5">
                      {effectivePlayback.scheduleNotice}
                      {effectivePlayback.nextRotationDate
                        ? ` · Próxima troca em ${effectivePlayback.nextRotationDate}`
                        : ''}
                    </p>
                  </div>
                </div>
              </div>

              {/* Sync confirmation badges (clean executive copy) */}
              <div className="space-y-1.5 pt-1 text-[11px]">
                {setting.persistedInSupabase ? (
                  <div className="inline-flex items-center gap-1.5 text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Preferência sincronizada globalmente
                      {setting.updatedAt
                        ? ` (${new Date(setting.updatedAt).toLocaleString('pt-BR')})`
                        : ''}
                    </span>
                  </div>
                ) : !setting.errorCode && setting.schemaReady ? (
                  <div className="inline-flex items-center gap-1.5 text-zinc-300">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#e5c484]" />
                    <span>Pronto para sincronização global</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {setting.errorCode === 'MISSING_COLUMN'
                        ? 'Atualização de estrutura necessária para sincronização global'
                        : 'Alterações globais aguardando sessão administrativa ativa'}
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  {setting.configPersistedInSupabase ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Galeria e programação sincronizadas</span>
                    </span>
                  ) : setting.configSchemaReady ? (
                    <span className="inline-flex items-center gap-1.5 text-zinc-400">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#e5c484]" />
                      <span>Galeria de 30 modelos pronta para salvar programação</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-amber-300">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Modelo 01 ativo como padrão</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {!isRealAdmin && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3.5 flex items-start gap-2.5 text-xs text-amber-200">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
                <div className="space-y-1">
                  <p className="font-semibold">Alteração Global Restrita à Administração</p>
                  <p className="text-[11px] text-amber-200/85 leading-relaxed">
                    Entre com uma conta administrativa autenticada para ativar ou programar a abertura global. A pré-visualização dos 30 modelos segue disponível abaixo.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Primary Action Buttons */}
          <div className="space-y-3 pt-2 border-t border-zinc-800/80">
            <button
              type="button"
              disabled={!canModifyToggle}
              onClick={() => void onToggleEnabled(!setting.enabled)}
              className={`w-full min-h-[46px] px-4 py-3 rounded-xl font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-2.5 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                setting.enabled
                  ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700'
                  : 'bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] hover:brightness-110 text-black shadow-lg shadow-amber-500/15'
              }`}
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Salvando...</span>
                </>
              ) : (
                <>
                  <Power className="w-4 h-4" />
                  <span>{setting.enabled ? '3D DESLIGAR' : '3D LIGAR'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onTestOpening(previewModelId)}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/40 hover:border-[#e5c484] text-[#e5c484] text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>TESTAR ABERTURA (MODELO {previewModelMeta.code})</span>
            </button>
          </div>
        </div>

        {/* Right column: Single Live 3D Animation Preview Stage */}
        <div className="xl:col-span-7 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] uppercase tracking-wider text-zinc-400 font-medium">
              Pré-visualização 3D · Modelo {previewModelMeta.code} —{' '}
              <span className="text-[#e5c484]">{previewModelMeta.name}</span>
            </span>
            <span className="text-[11px] text-zinc-500">
              {previewModelMeta.tagline}
            </span>
          </div>

          <div className="relative h-60 sm:h-72 w-full rounded-2xl border border-[#e5c484]/25 overflow-hidden shadow-2xl bg-[#030204]">
            <CinematicOpening3D mode="preview" modelId={previewModelId} />
          </div>
        </div>
      </div>

      {/* Scheduling & Automatic Rotation Controls */}
      <form
        onSubmit={(e) => void handleSaveSchedule(e)}
        className="bg-zinc-950/75 border border-zinc-800/80 rounded-2xl p-5 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-800/80">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[#e5c484]" />
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-white">
                Programação &amp; Rotação Automática (Global)
              </h4>
              <p className="text-[11px] text-zinc-400">
                Defina seleção manual fixa ou rotação automática semanal / 30 dias
                com janela de datas opcional.
              </p>
            </div>
          </div>

          {saveSuccessNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-medium">
              <CheckCircle2 className="w-4 h-4" />
              <span>Configuração salva</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Selection Mode */}
          <div>
            <label className="block text-[11px] font-medium text-zinc-300 mb-1.5">
              Modo de Exibição
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['manual', 'auto'] as OpeningSelectionMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      selectionMode: m,
                    }))
                  }
                  className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                    draftConfig.selectionMode === m
                      ? 'bg-[#e5c484]/15 border-[#e5c484] text-[#e5c484]'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {m === 'manual' ? 'Manual' : 'Automática'}
                </button>
              ))}
            </div>
          </div>

          {/* Rotation Interval */}
          <div>
            <label className="block text-[11px] font-medium text-zinc-300 mb-1.5">
              Frequência da Rotação
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'weekly', label: 'Semanal (7d)' },
                  { id: 'monthly30', label: 'A cada 30 dias' },
                ] as Array<{ id: OpeningRotationInterval; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={draftConfig.selectionMode !== 'auto'}
                  onClick={() =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      rotationInterval: opt.id,
                    }))
                  }
                  className={`min-h-[40px] px-2.5 py-2 rounded-xl border text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    draftConfig.rotationInterval === opt.id &&
                    draftConfig.selectionMode === 'auto'
                      ? 'bg-[#e5c484]/15 border-[#e5c484] text-[#e5c484]'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Start Date */}
          <div>
            <label
              htmlFor="opening-start-date"
              className="block text-[11px] font-medium text-zinc-300 mb-1.5"
            >
              Data de Início (Opcional)
            </label>
            <input
              id="opening-start-date"
              type="date"
              value={draftConfig.startDate ?? ''}
              onChange={(e) =>
                setDraftConfig((prev) => ({
                  ...prev,
                  startDate: e.target.value || null,
                }))
              }
              className="w-full min-h-[40px] bg-zinc-900 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 focus:border-[#e5c484] outline-none"
            />
          </div>

          {/* End Date */}
          <div>
            <label
              htmlFor="opening-end-date"
              className="block text-[11px] font-medium text-zinc-300 mb-1.5"
            >
              Data de Término (Opcional)
            </label>
            <input
              id="opening-end-date"
              type="date"
              value={draftConfig.endDate ?? ''}
              onChange={(e) =>
                setDraftConfig((prev) => ({
                  ...prev,
                  endDate: e.target.value || null,
                }))
              }
              className="w-full min-h-[40px] bg-zinc-900 border border-zinc-800 rounded-xl px-3 text-xs text-zinc-100 focus:border-[#e5c484] outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2 text-[11px] text-zinc-400">
            <Repeat className="w-3.5 h-3.5 text-[#e5c484]" />
            <span>
              {draftConfig.selectionMode === 'auto'
                ? `Inicia no Modelo ${String(draftConfig.modelId).padStart(
                    2,
                    '0'
                  )} e avança automaticamente ${
                    draftConfig.rotationInterval === 'monthly30'
                      ? 'a cada 30 dias'
                      : 'toda semana (7 dias)'
                  }.`
                : `Exibe fixamente o Modelo ${String(draftConfig.modelId).padStart(
                    2,
                    '0'
                  )} selecionado na galeria abaixo.`}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {(draftConfig.startDate || draftConfig.endDate) && (
              <button
                type="button"
                onClick={() =>
                  setDraftConfig((prev) => ({
                    ...prev,
                    startDate: null,
                    endDate: null,
                  }))
                }
                className="px-3 py-2 min-h-[40px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] text-zinc-300 cursor-pointer"
              >
                Limpar Datas
              </button>
            )}
            <button
              type="submit"
              disabled={!canModifyConfig}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-[#e5c484] hover:brightness-110 text-black text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSavingConfig ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Salvando Programação...</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Salvar Programação</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Honest Non-Technical Alert Guidance */}
      {(setting.errorMessage || setting.configErrorMessage) && (
        <div className="rounded-2xl bg-red-500/10 border border-red-500/30 p-4 sm:p-5 space-y-2">
          <div className="flex items-start gap-2.5 text-xs text-red-200">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-red-300">
                Sincronização Global Requer Atenção
              </p>
              {setting.errorMessage && (
                <p className="leading-relaxed text-red-200/90">
                  {setting.errorMessage}
                </p>
              )}
              {setting.configErrorMessage && (
                <p className="leading-relaxed text-red-200/90">
                  {setting.configErrorMessage}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 30-Model 3D Gallery */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="font-serif text-lg text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#e5c484]" />
              <span>Galeria de 30 Modelos de Abertura 3D</span>
            </h4>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Clique em <strong>Pré-visualizar</strong> para ver no palco 3D
              acima, <strong>Testar</strong> em tela cheia ou{' '}
              <strong>Selecionar</strong> para definir globalmente.
            </p>
          </div>
          <span className="text-xs font-medium text-[#e5c484] bg-[#e5c484]/10 border border-[#e5c484]/30 px-3 py-1 rounded-xl self-start sm:self-auto tabular-nums">
            {filteredModels.length} de 30 modelos
          </span>
        </div>

        {/* Category filter bar */}
        <div className="flex flex-wrap gap-2">
          {OPENING_MODEL_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#e5c484] text-black border-[#e5c484] font-semibold'
                    : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-[#e5c484]/40 hover:text-[#e5c484]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* 30 Models Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredModels.map((model) => {
            const isSelectedGlobal = draftConfig.modelId === model.id;
            const isCurrentlyPreviewed = previewModelId === model.id;

            return (
              <div
                key={model.id}
                className={`rounded-2xl p-4 border flex flex-col justify-between gap-4 transition-all ${
                  isSelectedGlobal
                    ? 'bg-gradient-to-b from-[#e5c484]/12 to-zinc-950 border-[#e5c484]/60 shadow-lg shadow-amber-500/10'
                    : isCurrentlyPreviewed
                    ? 'bg-zinc-950 border-[#e5c484]/35'
                    : 'bg-zinc-950/75 border-zinc-800/80 hover:border-zinc-700'
                }`}
              >
                <div className="space-y-3">
                  {/* Top row: Motif emblem + Code + Badges */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center border border-[#e5c484]/30 shrink-0"
                        style={{
                          background: `radial-gradient(circle at 30% 30%, ${model.accentHex}24, #09090b 80%)`,
                        }}
                      >
                        {renderModelMotifIcon(model)}
                      </div>
                      <div>
                        <span className="text-[10px] font-mono uppercase tracking-widest text-[#e5c484] font-semibold">
                          Modelo {model.code}
                        </span>
                        <p className="text-[11px] text-zinc-400 leading-tight">
                          {model.category}
                        </p>
                      </div>
                    </div>

                    {isSelectedGlobal && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-semibold text-emerald-300">
                        <CheckCircle2 className="w-3 h-3" />
                        Ativo
                      </span>
                    )}
                  </div>

                  {/* Title & description */}
                  <div>
                    <h5 className="font-serif text-sm font-normal text-white">
                      {model.name}
                    </h5>
                    <p className="text-[11px] text-[#d8b878]/85 mt-0.5">
                      {model.tagline}
                    </p>
                    <p className="text-[11px] text-zinc-400 mt-1.5 leading-relaxed">
                      {model.description}
                    </p>
                  </div>
                </div>

                {/* Card actions */}
                <div className="grid grid-cols-3 gap-1.5 pt-3 border-t border-zinc-800/70">
                  <button
                    type="button"
                    onClick={() => setPreviewModelId(model.id)}
                    className={`min-h-[34px] px-2 py-1.5 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                      isCurrentlyPreviewed
                        ? 'bg-[#e5c484]/15 border-[#e5c484]/60 text-[#e5c484]'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                    }`}
                    title="Carregar na pré-visualização 3D"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Ver</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onTestOpening(model.id)}
                    className="min-h-[34px] px-2 py-1.5 rounded-lg text-[11px] font-medium bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-[#e5c484]/50 text-[#e5c484] flex items-center justify-center gap-1 transition-colors cursor-pointer"
                    title="Testar em tela cheia"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Testar</span>
                  </button>

                  <button
                    type="button"
                    disabled={!canModifyConfig}
                    onClick={() => void handleSelectModel(model.id)}
                    className={`min-h-[34px] px-2 py-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      isSelectedGlobal
                        ? 'bg-emerald-500/20 border border-emerald-500/45 text-emerald-300'
                        : 'bg-[#e5c484] hover:brightness-110 text-black'
                    }`}
                  >
                    {isSelectedGlobal ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>Ativo</span>
                      </>
                    ) : (
                      <span>Usar</span>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
