import React from 'react';
import { Sparkles } from 'lucide-react';
import { AdminVisual3DExperienceCard } from './AdminVisual3DExperienceCard';
import { AuthSession } from '../../types/salon';
import {
  Opening3DGalleryConfig,
  Opening3DSettingState,
} from '../../utils/opening3dSettings';

interface AdminVisual3DViewProps {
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

export const AdminVisual3DView: React.FC<AdminVisual3DViewProps> = ({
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
  return (
    <div className="space-y-8 animate-fadeIn">
      <div className="bg-gradient-to-r from-zinc-900/90 via-zinc-900/50 to-zinc-950 p-6 rounded-2xl border border-[#e5c484]/30 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#e5c484]/10 border border-[#e5c484]/30 text-[#e5c484] text-xs font-semibold uppercase tracking-wider mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Módulo Exclusivo 3D</span>
          </div>
          <h2 className="font-serif text-2xl text-white tracking-wide">
            Experiência Visual 3D & Abertura Cinematográfica
          </h2>
          <p className="text-sm text-zinc-400 mt-1 max-w-2xl">
            Gerencie os 30 modelos de abertura 3D, efeitos de iluminação, pré-visualizações em tempo real e a programação global para os visitantes.
          </p>
        </div>
      </div>

      <AdminVisual3DExperienceCard
        setting={setting}
        authSession={authSession}
        isLoadingSetting={isLoadingSetting}
        isSaving={isSaving}
        isSavingConfig={isSavingConfig}
        onToggleEnabled={onToggleEnabled}
        onSaveConfig={onSaveConfig}
        onTestOpening={onTestOpening}
        onRefreshSetting={onRefreshSetting}
      />
    </div>
  );
};
