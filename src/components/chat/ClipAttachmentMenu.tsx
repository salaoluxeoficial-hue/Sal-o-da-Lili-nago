import React from 'react';
import {
  AlertCircle,
  BookUser,
  Calendar,
  Camera,
  FileText,
  Image as ImageIcon,
  MapPin,
  Mic,
  X,
} from 'lucide-react';

export interface ClipAttachmentMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectCamera: () => void;
  onSelectGallery: () => void;
  onSelectDocument: () => void;
  onSelectAudio: () => void;
  onSelectLocation: () => void;
  onSelectContact: () => void;
  onSelectCalendar: () => void;
  disabled?: boolean;
  audioSupported?: boolean;
  geolocationSupported?: boolean;
  mediaUnavailableReason?: string;
}

export const ClipAttachmentMenu: React.FC<ClipAttachmentMenuProps> = ({
  isOpen,
  onClose,
  onSelectCamera,
  onSelectGallery,
  onSelectDocument,
  onSelectAudio,
  onSelectLocation,
  onSelectContact,
  onSelectCalendar,
  disabled = false,
  audioSupported = true,
  geolocationSupported = true,
  mediaUnavailableReason,
}) => {
  if (!isOpen) return null;

  const mediaDisabled = Boolean(mediaUnavailableReason);

  const items = [
    {
      id: 'camera',
      label: 'Câmera',
      description: mediaDisabled ? 'Storage de anexos indisponível' : 'Capturar fotografia',
      icon: Camera,
      onClick: onSelectCamera,
      itemDisabled: disabled || mediaDisabled,
    },
    {
      id: 'gallery',
      label: 'Galeria',
      description: mediaDisabled ? 'Storage de anexos indisponível' : 'Selecionar imagens',
      icon: ImageIcon,
      onClick: onSelectGallery,
      itemDisabled: disabled || mediaDisabled,
    },
    {
      id: 'document',
      label: 'Documento',
      description: mediaDisabled ? 'Storage de anexos indisponível' : 'PDF e arquivos permitidos',
      icon: FileText,
      onClick: onSelectDocument,
      itemDisabled: disabled || mediaDisabled,
    },
    {
      id: 'audio',
      label: 'Áudio',
      description: mediaDisabled
        ? 'Storage de anexos indisponível'
        : audioSupported
        ? 'Gravar e enviar áudio'
        : 'Indisponível neste navegador',
      icon: Mic,
      onClick: onSelectAudio,
      itemDisabled: disabled || mediaDisabled || !audioSupported,
    },
    {
      id: 'location',
      label: 'Localização',
      description: geolocationSupported
        ? 'Compartilhar com autorização'
        : 'Indisponível neste navegador',
      icon: MapPin,
      onClick: onSelectLocation,
      itemDisabled: disabled,
    },
    {
      id: 'contact',
      label: 'Contato',
      description: 'Enviar com autorização',
      icon: BookUser,
      onClick: onSelectContact,
      itemDisabled: disabled,
    },
    {
      id: 'calendar',
      label: 'Calendário',
      description: 'Compartilhar eventos',
      icon: Calendar,
      onClick: onSelectCalendar,
      itemDisabled: disabled,
    },
  ];

  return (
    <div
      role="dialog"
      aria-label="Opções de anexo e compartilhamento"
      className="w-[min(21.5rem,calc(100vw-1.5rem))] sm:w-[25rem] max-h-[min(420px,62dvh)] overflow-y-auto bg-zinc-950/98 backdrop-blur-xl border border-[#e5c484]/40 rounded-2xl shadow-2xl shadow-black/90 p-3 z-40"
    >
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-zinc-800/80">
        <div>
          <p className="text-xs font-semibold text-[#e5c484] tracking-wide">
            Anexar e compartilhar
          </p>
          <p className="text-[10px] text-[#b8a394]">
            Escolha mídias, arquivos ou recursos autorizados
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar menu de anexos"
          className="p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white cursor-pointer transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {mediaUnavailableReason && (
        <div className="mb-2.5 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2 text-[11px] text-amber-200/95 leading-relaxed">
          <AlertCircle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
          <span>{mediaUnavailableReason}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              disabled={item.itemDisabled}
              onClick={() => {
                onClose();
                item.onClick();
              }}
              className={`w-full text-left px-2.5 py-2 min-h-[50px] rounded-xl border border-zinc-800/70 bg-zinc-900/65 hover:bg-[#e5c484]/12 hover:border-[#e5c484]/45 flex items-center gap-2.5 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                item.id === 'calendar' ? 'sm:col-span-2' : ''
              }`}
            >
              <span className="w-9 h-9 rounded-xl bg-[#e5c484]/12 border border-[#e5c484]/30 text-[#e5c484] flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold text-zinc-100 truncate">
                  {item.label}
                </span>
                <span className="block text-[10px] text-[#b8a394] truncate">
                  {item.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
