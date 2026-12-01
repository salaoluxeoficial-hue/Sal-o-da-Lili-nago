import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Maximize2,
  MessageSquare,
  ShieldAlert,
  X,
} from 'lucide-react';
import { PixSettings, WhatsAppSettings } from '../../types/salon';
import { buildWhatsAppUrl } from '../../utils/contactLinks';
import { PixBrandIcon, WhatsAppBrandIcon } from '../icons/BrandIcons';

interface PixPaymentCardProps {
  pixSettings: PixSettings;
  whatsappSettings?: WhatsAppSettings;
  suggestedAmount?: number;
  compact?: boolean;
  onOpenSupport?: () => void;
}

export const PixPaymentCard: React.FC<PixPaymentCardProps> = ({
  pixSettings,
  whatsappSettings,
  suggestedAmount,
  compact = false,
  onOpenSupport,
}) => {
  const [copiedKey, setCopiedKey] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    if (!zoomOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomOpen]);

  const pixReady = pixSettings.enabled && Boolean(pixSettings.qrCodeImage);
  const trimmedKey = pixSettings.pixKey?.trim() ?? '';
  const whatsappUrl =
    whatsappSettings?.enabled && whatsappSettings.phoneNumber
      ? buildWhatsAppUrl(
          whatsappSettings.phoneNumber,
          'Olá! Gostaria de enviar o comprovante de pagamento Pix para o Salão da Lili.'
        )
      : null;

  const handleCopyKey = async () => {
    if (!trimmedKey) return;
    try {
      await navigator.clipboard.writeText(trimmedKey);
    } catch {
      // Clipboard may be restricted in sandboxed frames; UI still confirms and displays key
    }
    setCopiedKey(true);
    window.setTimeout(() => setCopiedKey(false), 2000);
  };

  if (!pixReady) {
    return (
      <div
        className={`rounded-2xl bg-zinc-950 border border-zinc-800 ${
          compact ? 'p-3.5 space-y-2.5' : 'p-5 space-y-3'
        }`}
      >
        <div className="flex items-center gap-2.5 text-[#e5c484]">
          <div className="w-8 h-8 rounded-xl bg-[#e5c484]/10 border border-[#e5c484]/25 flex items-center justify-center shrink-0">
            <PixBrandIcon className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-serif text-sm text-white">Pagamento via Pix</h4>
            <p className="text-[11px] text-zinc-400">
              {!pixSettings.enabled
                ? 'Pagamento via Pix indisponível no momento.'
                : 'QR Code oficial ainda não enviado pela administração.'}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2 text-[11px] text-[#b8a394] bg-zinc-900/70 border border-zinc-800/90 rounded-xl p-3">
          <ShieldAlert className="w-4 h-4 text-[#e5c484] shrink-0 mt-0.5" />
          <span>
            Por segurança, nunca geramos QR Codes simulados. Solicite confirmação ou utilize o atendimento do salão.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenSupport && (
            <button
              type="button"
              onClick={onOpenSupport}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/35 text-[#e5c484] text-xs font-medium cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Solicitar atendimento</span>
            </button>
          )}
          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-[#25D366]/15 hover:bg-[#25D366]/25 border border-[#25D366]/45 text-[#4ade80] text-xs font-semibold"
            >
              <WhatsAppBrandIcon className="w-3.5 h-3.5" />
              <span>Falar no WhatsApp</span>
            </a>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        className={`rounded-2xl bg-gradient-to-b from-zinc-950 to-black border border-[#e5c484]/35 shadow-lg shadow-black/50 ${
          compact ? 'p-3.5 space-y-3' : 'p-5 sm:p-6 space-y-4'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-zinc-800/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#e5c484]/15 border border-[#e5c484]/40 text-[#e5c484] flex items-center justify-center shrink-0">
              <PixBrandIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h4 className="font-serif text-sm sm:text-base text-white truncate">
                Pix · {pixSettings.holderName || 'Salão da Lili'}
              </h4>
              <p className="text-[11px] text-[#b8a394] truncate">
                {pixSettings.bankName
                  ? `${pixSettings.bankName} · QR Code Estático`
                  : 'QR Code Estático Oficial do Salão'}
              </p>
            </div>
          </div>

          {typeof suggestedAmount === 'number' && suggestedAmount > 0 && (
            <div className="text-right shrink-0">
              <span className="block text-[10px] uppercase tracking-wider text-[#b8a394]">
                Valor sugerido
              </span>
              <span className="font-mono text-sm font-bold text-[#e5c484] tabular-nums">
                R$ {suggestedAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </span>
            </div>
          )}
        </div>

        {/* ORIGINAL QR CODE IMAGE (NO DISTORTION OR CROPPING) */}
        <div
          className={`flex ${
            compact ? 'flex-col items-center' : 'flex-col sm:flex-row sm:items-center'
          } gap-4`}
        >
          <div className="bg-white p-2.5 sm:p-3 rounded-2xl border border-[#e5c484]/40 shadow-md shrink-0 mx-auto sm:mx-0">
            <img
              src={pixSettings.qrCodeImage}
              alt={`QR Code Pix de ${pixSettings.holderName || 'Salão da Lili'}`}
              className={`${
                compact ? 'w-36 h-36 sm:w-40 sm:h-40' : 'w-44 h-44 sm:w-48 sm:h-48'
              } object-contain`}
            />
          </div>

          <div className="flex-1 min-w-0 space-y-3 w-full">
            <div className="space-y-1 text-xs">
              <p className="text-zinc-300">
                <span className="text-[#b8a394]">Titular:</span>{' '}
                <strong className="text-white">{pixSettings.holderName || 'Salão da Lili'}</strong>
              </p>
              {pixSettings.bankName && (
                <p className="text-zinc-300">
                  <span className="text-[#b8a394]">Instituição:</span> {pixSettings.bankName}
                </p>
              )}
              {trimmedKey && (
                <div className="pt-1">
                  <span className="block text-[10px] uppercase tracking-wider text-[#b8a394]">
                    Chave Pix
                  </span>
                  <p className="mt-0.5 px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 font-mono text-[11px] text-[#e5c484] break-all select-all">
                    {trimmedKey}
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setZoomOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/35 text-[#e5c484] text-xs font-medium transition-all active:scale-[0.98] cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Ampliar QR Code</span>
              </button>

              <a
                href={pixSettings.qrCodeImage}
                download={pixSettings.qrCodeFileName || 'qrcode-pix-salao-da-lili.png'}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 hover:border-[#e5c484]/40 text-zinc-200 text-xs font-medium transition-all active:scale-[0.98]"
              >
                <Download className="w-3.5 h-3.5 text-[#e5c484]" />
                <span>Salvar imagem</span>
              </a>

              {trimmedKey && (
                <button
                  type="button"
                  onClick={handleCopyKey}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] hover:brightness-110 text-black text-xs font-semibold transition-all active:scale-[0.98] cursor-pointer"
                >
                  {copiedKey ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Chave copiada</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar chave Pix</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-zinc-900/75 border border-zinc-800/90 space-y-2 text-[11px] text-[#dfd0c3] leading-relaxed">
          <p>
            {pixSettings.instructions ||
              'Abra o aplicativo do seu banco, leia o QR Code ou copie a chave Pix, realize a transferência manual e envie o comprovante para a recepção.'}
          </p>
          <p className="text-zinc-400">
            Pagamentos via Pix estático não têm baixa automática bancária; envie o comprovante para validação da equipe.
          </p>

          {(whatsappUrl || onOpenSupport) && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl bg-[#25D366]/15 hover:bg-[#25D366]/25 border border-[#25D366]/45 text-[#4ade80] text-xs font-semibold transition-colors"
                >
                  <WhatsAppBrandIcon className="w-3.5 h-3.5" />
                  <span>Enviar comprovante no WhatsApp</span>
                </a>
              )}
              {onOpenSupport && (
                <button
                  type="button"
                  onClick={onOpenSupport}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-medium cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-[#e5c484]" />
                  <span>Falar com atendente</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* QR ZOOM MODAL */}
      {zoomOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setZoomOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-zinc-950 border border-[#e5c484]/40 rounded-3xl max-w-sm w-full p-5 sm:p-6 space-y-4 relative shadow-2xl">
            <button
              type="button"
              onClick={() => setZoomOpen(false)}
              aria-label="Fechar QR Code ampliado"
              className="absolute top-4 right-4 p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2.5 pr-8">
              <PixBrandIcon className="w-5 h-5 text-[#e5c484]" />
              <div>
                <h4 className="font-serif text-base text-white">QR Code Pix</h4>
                <p className="text-[11px] text-[#b8a394]">
                  {pixSettings.holderName || 'Salão da Lili'}
                </p>
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-[#e5c484]/30 flex items-center justify-center">
              <img
                src={pixSettings.qrCodeImage}
                alt={`QR Code Pix ampliado de ${pixSettings.holderName || 'Salão da Lili'}`}
                className="w-full max-w-[280px] max-h-[280px] object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <a
                href={pixSettings.qrCodeImage}
                download={pixSettings.qrCodeFileName || 'qrcode-pix-salao-da-lili.png'}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[42px] rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-medium"
              >
                <Download className="w-4 h-4 text-[#e5c484]" />
                <span>Salvar imagem</span>
              </a>
              {trimmedKey && (
                <button
                  type="button"
                  onClick={handleCopyKey}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[42px] rounded-xl bg-[#e5c484] hover:brightness-110 text-black text-xs font-semibold cursor-pointer"
                >
                  {copiedKey ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedKey ? 'Copiada!' : 'Copiar chave'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
