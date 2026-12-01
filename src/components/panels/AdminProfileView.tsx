import React, { useState } from 'react';
import { User, Sparkles, CheckCircle2, Edit3, Trash2, Save, X, Phone, FileText } from 'lucide-react';
import { AdminVisualSettings, AuthSession } from '../../types/salon';
import { MediaUploadControl } from '../media/MediaUploadControl';
import { ConfirmModal } from '../modals/ConfirmModal';
import { BELLA_DEFAULT_AVATAR, PORTRAIT_PRESETS, SALON_HERO_IMAGE } from '../../data/mockSalonData';

interface AdminProfileViewProps {
  settings: AdminVisualSettings;
  onUpdateSettings: (patch: Partial<AdminVisualSettings>) => void;
  onSaveProfileDetails?: (payload: {
    fullName: string;
    role: string;
    phone: string;
    bio: string;
  }) => Promise<{ ok: boolean; message: string }> | void;
  phoneInitial?: string;
  bioInitial?: string;
  authSession: AuthSession;
}

export const AdminProfileView: React.FC<AdminProfileViewProps> = ({
  settings,
  onUpdateSettings,
  onSaveProfileDetails,
  phoneInitial,
  bioInitial,
  authSession,
}) => {
  const [isEditingInfo, setIsEditingInfo] = useState(false);
  const [nameInput, setNameInput] = useState(
    settings.adminName || authSession.displayName || 'Lili Andrade'
  );
  const [roleInput, setRoleInput] = useState(settings.adminRole || 'Diretoria & Gestão');
  const [phoneInput, setPhoneInput] = useState(
    phoneInitial || settings.adminPhone || authSession.phone || '(11) 99000-2026'
  );
  const [bioInput, setBioInput] = useState(
    bioInitial ||
      settings.adminBio ||
      authSession.bio ||
      'Diretora Executiva e Especialista Master em Visagismo e Estética no Salão da Lili.'
  );

  const [mainPhoto, setMainPhoto] = useState(settings.adminMainPhoto || settings.adminAvatar || '');
  const [avatarPhoto, setAvatarPhoto] = useState(settings.adminAvatar || '');
  const [presentationPhoto, setPresentationPhoto] = useState(
    settings.adminPresentationPhoto || settings.adminBanner || ''
  );
  const [menuPhoto, setMenuPhoto] = useState(settings.adminMenuPhoto || settings.adminAvatar || '');
  const [chatPhoto, setChatPhoto] = useState(settings.bellaAvatar || '');

  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    cancelLabel?: string;
    isDestructive: boolean;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    confirmLabel: 'CONFIRMAR',
    isDestructive: false,
    onConfirm: () => {},
  });

  const showFeedbackMsg = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 3500);
  };

  const handleRequestSaveInfo = () => {
    setConfirmState({
      isOpen: true,
      title: 'Confirmação de Salvamento',
      message: 'Confirma o salvamento destas alterações de perfil?',
      confirmLabel: 'CONFIRMAR',
      isDestructive: false,
      onConfirm: async () => {
        onUpdateSettings({
          adminName: nameInput.trim(),
          adminRole: roleInput.trim(),
          adminPhone: phoneInput.trim(),
          adminBio: bioInput.trim(),
        });
        const res = await onSaveProfileDetails?.({
          fullName: nameInput.trim(),
          role: roleInput.trim(),
          phone: phoneInput.trim(),
          bio: bioInput.trim(),
        });
        setIsEditingInfo(false);
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        showFeedbackMsg(res?.message || 'Informações de perfil salvas com sucesso.');
      },
    });
  };

  const handleRequestSaveImage = (imageType: 'main' | 'avatar' | 'presentation' | 'menu' | 'chat', url: string) => {
    setConfirmState({
      isOpen: true,
      title: 'Confirmação de Salvamento de Imagem',
      message: 'Confirma o salvamento desta nova imagem no perfil?',
      confirmLabel: 'CONFIRMAR',
      isDestructive: false,
      onConfirm: () => {
        if (imageType === 'main') {
          setMainPhoto(url);
          onUpdateSettings({ adminMainPhoto: url });
        } else if (imageType === 'avatar') {
          setAvatarPhoto(url);
          onUpdateSettings({ adminAvatar: url });
        } else if (imageType === 'presentation') {
          setPresentationPhoto(url);
          onUpdateSettings({ adminPresentationPhoto: url });
        } else if (imageType === 'menu') {
          setMenuPhoto(url);
          onUpdateSettings({ adminMenuPhoto: url });
        } else if (imageType === 'chat') {
          setChatPhoto(url);
          onUpdateSettings({ bellaAvatar: url });
        }
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        showFeedbackMsg('Imagem atualizada com sucesso no armazenamento persistente.');
      },
    });
  };

  const handleRequestDeleteImage = (imageType: 'main' | 'avatar' | 'presentation' | 'menu' | 'chat') => {
    setConfirmState({
      isOpen: true,
      title: 'Confirmação de Exclusão',
      message: 'Deseja realmente excluir esta imagem? Esta ação não poderá ser desfeita.',
      confirmLabel: 'EXCLUIR',
      isDestructive: true,
      onConfirm: () => {
        if (imageType === 'main') {
          setMainPhoto('');
          onUpdateSettings({ adminMainPhoto: '' });
        } else if (imageType === 'avatar') {
          setAvatarPhoto('');
          onUpdateSettings({ adminAvatar: '' });
        } else if (imageType === 'presentation') {
          setPresentationPhoto('');
          onUpdateSettings({ adminPresentationPhoto: '' });
        } else if (imageType === 'menu') {
          setMenuPhoto('');
          onUpdateSettings({ adminMenuPhoto: '' });
        } else if (imageType === 'chat') {
          setChatPhoto('');
          onUpdateSettings({ bellaAvatar: '' });
        }
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        showFeedbackMsg('Imagem excluída com sucesso.');
      },
    });
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Header */}
      <div className="bg-gradient-to-r from-zinc-900/90 via-zinc-900/50 to-zinc-950 p-6 rounded-2xl border border-[#e5c484]/30 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#e5c484]/10 border border-[#e5c484]/30 text-[#e5c484] text-xs font-semibold uppercase tracking-wider mb-2">
            <User className="w-3.5 h-3.5" />
            <span>Área Exclusiva de Gestão</span>
          </div>
          <h2 className="font-serif text-2xl text-white tracking-wide">
            Meu Perfil & Identidade Profissional
          </h2>
          <p className="text-sm text-zinc-400 mt-1 max-w-2xl">
            Gerencie suas informações pessoais, contatos e arquivos visuais de forma independente e segura.
          </p>
        </div>
        {feedback && (
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
      </div>

      {/* Basic Info Section */}
      <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
          <div>
            <h3 className="font-serif text-lg text-white flex items-center gap-2">
              <User className="w-4 h-4 text-[#e5c484]" />
              <span>Informações Pessoais & Contato</span>
            </h3>
            <p className="text-xs text-zinc-400">Nome, cargo, telefone e apresentação pessoal</p>
          </div>
          {!isEditingInfo ? (
            <button
              type="button"
              onClick={() => {
                setConfirmState({
                  isOpen: true,
                  title: 'Iniciar Edição',
                  message: 'Deseja iniciar a edição deste item?',
                  confirmLabel: 'CONTINUAR',
                  isDestructive: false,
                  onConfirm: () => {
                    setIsEditingInfo(true);
                    setConfirmState((prev) => ({ ...prev, isOpen: false }));
                  },
                });
              }}
              className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#e5c484]/30 text-xs font-semibold text-[#e5c484] flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>EDITAR</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmState({
                    isOpen: true,
                    title: 'Descartar Alterações',
                    message: 'Você possui alterações não salvas. Deseja sair sem salvar?',
                    confirmLabel: 'DESCARTAR ALTERAÇÕES',
                    cancelLabel: 'CONTINUAR EDITANDO',
                    isDestructive: true,
                    onConfirm: () => {
                      setIsEditingInfo(false);
                      setConfirmState((prev) => ({ ...prev, isOpen: false }));
                    },
                  });
                }}
                className="px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleRequestSaveInfo}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#e5c484] to-amber-500 text-black text-xs font-semibold flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>SALVAR</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Nome Completo</label>
            <input
              type="text"
              disabled={!isEditingInfo}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white disabled:opacity-70 focus:border-[#e5c484] outline-none transition-colors"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Cargo / Função</label>
            <input
              type="text"
              disabled={!isEditingInfo}
              value={roleInput}
              onChange={(e) => setRoleInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white disabled:opacity-70 focus:border-[#e5c484] outline-none transition-colors"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Telefone de Contato</label>
            <div className="relative">
              <Phone className="absolute left-3 top-3 w-4 h-4 text-zinc-500" />
              <input
                type="text"
                disabled={!isEditingInfo}
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white disabled:opacity-70 focus:border-[#e5c484] outline-none transition-colors"
              />
            </div>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Apresentação Pessoal</label>
            <div className="relative">
              <FileText className="absolute left-3 top-3 w-4 h-4 text-zinc-500" />
              <textarea
                disabled={!isEditingInfo}
                rows={3}
                value={bioInput}
                onChange={(e) => setBioInput(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white disabled:opacity-70 focus:border-[#e5c484] outline-none transition-colors resize-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Independent Images Grid */}
      <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-6 space-y-6">
        <div>
          <h3 className="font-serif text-lg text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#e5c484]" />
            <span>Gerenciamento de Imagens Independentes</span>
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            Cada foto possui seu próprio armazenamento, referência e salvamento individual. Alterar ou excluir uma imagem nunca afeta as demais.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* 1. Main Profile Photo */}
          <div className="bg-zinc-950/80 border border-zinc-800/90 rounded-2xl p-5 flex flex-col justify-between space-y-4 shadow-lg">
            <div>
              <span className="text-[11px] font-semibold text-[#e5c484] uppercase tracking-wider">1. Foto Principal do Perfil</span>
              <p className="text-xs text-zinc-400 mt-0.5">Exibida no cabeçalho e perfil principal.</p>
            </div>
            <div className="flex items-center justify-center py-2">
              <img
                src={mainPhoto || PORTRAIT_PRESETS[0].url}
                alt="Foto Principal"
                className="w-24 h-24 rounded-2xl object-cover border-2 border-[#e5c484]/40 shadow-md"
              />
            </div>
            <div className="space-y-2">
              <MediaUploadControl
                label="Enviar Foto Principal"
                fallbackAlt="Foto Principal"
                currentSrc={mainPhoto}
                storageBucket="avatars"
                storageFolder="admin-main"
                onChangeMedia={(payload) => handleRequestSaveImage('main', payload.src)}
              />
              {mainPhoto && (
                <button
                  type="button"
                  onClick={() => handleRequestDeleteImage('main')}
                  className="w-full py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-semibold text-rose-300 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>EXCLUIR IMAGEM</span>
                </button>
              )}
            </div>
          </div>

          {/* 2. Avatar */}
          <div className="bg-zinc-950/80 border border-zinc-800/90 rounded-2xl p-5 flex flex-col justify-between space-y-4 shadow-lg">
            <div>
              <span className="text-[11px] font-semibold text-[#e5c484] uppercase tracking-wider">2. Avatar Circular</span>
              <p className="text-xs text-zinc-400 mt-0.5">Miniatura redonda para badges e comentários.</p>
            </div>
            <div className="flex items-center justify-center py-2">
              <img
                src={avatarPhoto || PORTRAIT_PRESETS[0].url}
                alt="Avatar"
                className="w-24 h-24 rounded-full object-cover border-2 border-[#e5c484]/40 shadow-md"
              />
            </div>
            <div className="space-y-2">
              <MediaUploadControl
                label="Enviar Avatar"
                fallbackAlt="Avatar"
                currentSrc={avatarPhoto}
                storageBucket="avatars"
                storageFolder="admin-avatar"
                onChangeMedia={(payload) => handleRequestSaveImage('avatar', payload.src)}
              />
              {avatarPhoto && (
                <button
                  type="button"
                  onClick={() => handleRequestDeleteImage('avatar')}
                  className="w-full py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-semibold text-rose-300 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>EXCLUIR IMAGEM</span>
                </button>
              )}
            </div>
          </div>

          {/* 3. Presentation Photo */}
          <div className="bg-zinc-950/80 border border-zinc-800/90 rounded-2xl p-5 flex flex-col justify-between space-y-4 shadow-lg">
            <div>
              <span className="text-[11px] font-semibold text-[#e5c484] uppercase tracking-wider">3. Foto de Apresentação</span>
              <p className="text-xs text-zinc-400 mt-0.5">Banner ou destaque na página de boas-vindas.</p>
            </div>
            <div className="flex items-center justify-center py-2">
              <img
                src={presentationPhoto || SALON_HERO_IMAGE}
                alt="Apresentação"
                className="w-full h-24 rounded-xl object-cover border border-zinc-800 shadow-md"
              />
            </div>
            <div className="space-y-2">
              <MediaUploadControl
                label="Enviar Foto Apresentação"
                fallbackAlt="Apresentação"
                currentSrc={presentationPhoto}
                storageBucket="avatars"
                storageFolder="admin-presentation"
                onChangeMedia={(payload) => handleRequestSaveImage('presentation', payload.src)}
              />
              {presentationPhoto && (
                <button
                  type="button"
                  onClick={() => handleRequestDeleteImage('presentation')}
                  className="w-full py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-semibold text-rose-300 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>EXCLUIR IMAGEM</span>
                </button>
              )}
            </div>
          </div>

          {/* 4. Menu Photo */}
          <div className="bg-zinc-950/80 border border-zinc-800/90 rounded-2xl p-5 flex flex-col justify-between space-y-4 shadow-lg">
            <div>
              <span className="text-[11px] font-semibold text-[#e5c484] uppercase tracking-wider">4. Foto Específica do Menu</span>
              <p className="text-xs text-zinc-400 mt-0.5">Miniatura dedicada ao menu de navegação.</p>
            </div>
            <div className="flex items-center justify-center py-2">
              <img
                src={menuPhoto || PORTRAIT_PRESETS[3].url}
                alt="Foto do Menu"
                className="w-20 h-20 rounded-xl object-cover border border-zinc-800 shadow-md"
              />
            </div>
            <div className="space-y-2">
              <MediaUploadControl
                label="Enviar Foto Menu"
                fallbackAlt="Foto Menu"
                currentSrc={menuPhoto}
                storageBucket="avatars"
                storageFolder="admin-menu"
                onChangeMedia={(payload) => handleRequestSaveImage('menu', payload.src)}
              />
              {menuPhoto && (
                <button
                  type="button"
                  onClick={() => handleRequestDeleteImage('menu')}
                  className="w-full py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-semibold text-rose-300 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>EXCLUIR IMAGEM</span>
                </button>
              )}
            </div>
          </div>

          {/* 5. Chat Photo */}
          <div className="bg-zinc-950/80 border border-zinc-800/90 rounded-2xl p-5 flex flex-col justify-between space-y-4 shadow-lg">
            <div>
              <span className="text-[11px] font-semibold text-[#e5c484] uppercase tracking-wider">5. Foto Específica do Chat (Bella)</span>
              <p className="text-xs text-zinc-400 mt-0.5">Avatar exclusivo para conversas da assistente.</p>
            </div>
            <div className="flex items-center justify-center py-2">
              <img
                src={chatPhoto || BELLA_DEFAULT_AVATAR}
                alt="Foto do Chat"
                className="w-20 h-20 rounded-full object-cover border-2 border-[#e5c484]/40 shadow-md"
              />
            </div>
            <div className="space-y-2">
              <MediaUploadControl
                label="Enviar Foto Chat"
                fallbackAlt="Foto Chat"
                currentSrc={chatPhoto}
                storageBucket="public-media"
                storageFolder="bella-avatar"
                onChangeMedia={(payload) => handleRequestSaveImage('chat', payload.src)}
              />
              {chatPhoto && (
                <button
                  type="button"
                  onClick={() => handleRequestDeleteImage('chat')}
                  className="w-full py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-semibold text-rose-300 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>EXCLUIR IMAGEM</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        cancelLabel={confirmState.cancelLabel}
        isDestructive={confirmState.isDestructive}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
