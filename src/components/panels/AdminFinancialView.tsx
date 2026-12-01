import React, { useState, useEffect, useMemo } from 'react';
import {
  DollarSign,
  CreditCard,
  CheckCircle2,
  AlertCircle,
  Save,
  Plus,
  Scissors,
  X,
  BarChart3,
  PieChart,
  Eye,
  Trash2,
  RotateCcw,
  Receipt,
} from 'lucide-react';
import {
  PixSettings,
  WhatsAppSettings,
  Appointment,
  PaymentRecord,
  ExpenseRecord,
  ProfessionalProfile,
  CreditCardPaymentConfig,
  AlternativePaymentConfig,
  ClientAdvancePaymentItem,
} from '../../types/salon';
import { PixBrandIcon } from '../icons/BrandIcons';
import { MediaUploadControl } from '../media/MediaUploadControl';
import { PixPaymentCard } from '../payment/PixPaymentCard';
import { ConfirmModal } from '../modals/ConfirmModal';
import { AvatarWithFallback } from '../AvatarWithFallback';
import { getTodayISODate } from '../../utils/bookingUtils';
import { computeProfessionalCommissionsFromPayments } from '../../utils/financialAnalytics';
import { isValidHttpsUrl } from '../../services/supabaseHelpers';

export type FinancialTabId =
  | 'visao-geral'
  | 'pagamentos'
  | 'despesas'
  | 'comissoes'
  | 'relatorios';

type ActionOutcome = Promise<{ ok: boolean; message?: string } | void> | void;

interface AdminFinancialViewProps {
  pixSettings: PixSettings;
  whatsappSettings: WhatsAppSettings;
  creditCardConfig?: CreditCardPaymentConfig;
  alternativePaymentConfig?: AlternativePaymentConfig;
  appointments: Appointment[];
  professionals?: ProfessionalProfile[];
  paymentRecords: PaymentRecord[];
  expenses?: ExpenseRecord[];
  clientAdvances?: ClientAdvancePaymentItem[];
  initialTab?: FinancialTabId;
  onSavePixSettings: (next: PixSettings) => ActionOutcome;
  onSaveCreditCardConfig?: (next: CreditCardPaymentConfig) => ActionOutcome;
  onSaveAlternativePaymentConfig?: (next: AlternativePaymentConfig) => ActionOutcome;
  onAddManualPayment?: (record: Omit<PaymentRecord, 'id'>) => ActionOutcome;
  onConfirmPayment?: (paymentId: string) => ActionOutcome;
  onCancelPayment?: (paymentId: string) => ActionOutcome;
  onRefundPayment?: (paymentId: string, reason: string) => ActionOutcome;
  onCreateExpense?: (expense: Omit<ExpenseRecord, 'id'>) => ActionOutcome;
  onMarkExpensePaid?: (expenseId: string) => ActionOutcome;
  onDeleteExpense?: (expenseId: string) => ActionOutcome;
  onUpdateClientAdvance?: (
    advanceId: string,
    status: 'Disponível como crédito' | 'Aplicado em reserva' | 'Cancelado'
  ) => ActionOutcome;
}

export const AdminFinancialView: React.FC<AdminFinancialViewProps> = ({
  pixSettings,
  whatsappSettings,
  creditCardConfig,
  alternativePaymentConfig,
  appointments,
  professionals = [],
  paymentRecords,
  expenses = [],
  clientAdvances = [],
  initialTab = 'visao-geral',
  onSavePixSettings,
  onSaveCreditCardConfig,
  onSaveAlternativePaymentConfig,
  onAddManualPayment,
  onConfirmPayment,
  onCancelPayment,
  onRefundPayment,
  onCreateExpense,
  onMarkExpensePaid,
  onDeleteExpense,
  onUpdateClientAdvance,
}) => {
  const [activeTab, setActiveTab] = useState<FinancialTabId>(initialTab);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  // PIX State
  const [pixDraft, setPixDraft] = useState<PixSettings>(pixSettings);
  const [showPixPreview, setShowPixPreview] = useState(false);

  useEffect(() => {
    setPixDraft(pixSettings);
  }, [pixSettings]);

  // Credit Card External Link State
  const [cardDraft, setCardDraft] = useState<CreditCardPaymentConfig>(
    creditCardConfig ?? {
      enabled: false,
      externalUrl: '',
      instructions:
        'Após concluir o pagamento no link seguro, apresente o comprovante na recepção para baixa da comanda.',
    }
  );

  useEffect(() => {
    if (creditCardConfig) setCardDraft(creditCardConfig);
  }, [creditCardConfig]);

  // Alternative Presential Methods
  const [altDraft, setAltDraft] = useState<AlternativePaymentConfig>(
    alternativePaymentConfig ?? {
      cashEnabled: true,
      debitEnabled: true,
      instructions: 'Recebimento presencial efetuado na recepção do Salão da Lili.',
    }
  );

  useEffect(() => {
    if (alternativePaymentConfig) setAltDraft(alternativePaymentConfig);
  }, [alternativePaymentConfig]);

  // Manual Cash/POS Modal
  const [isCashModalOpen, setIsCashModalOpen] = useState(false);
  const [cashClient, setCashClient] = useState('');
  const [cashService, setCashService] = useState('Atendimento no Salão');
  const [cashMethod, setCashMethod] = useState<'Dinheiro' | 'Cartão de Débito' | 'PIX'>('Dinheiro');
  const [cashAmount, setCashAmount] = useState('150');
  const [cashNotes, setCashNotes] = useState('Recebimento confirmado na recepção.');

  // Expense Modal
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseRecord['category']>('Insumos & Produtos');
  const [expAmount, setExpAmount] = useState('');
  const [expRecipient, setExpRecipient] = useState('');
  const [expDueDate, setExpDueDate] = useState(getTodayISODate());
  const [expStatus, setExpStatus] = useState<ExpenseRecord['status']>('Pendente');

  // Refund Modal
  const [refundTarget, setRefundTarget] = useState<PaymentRecord | null>(null);
  const [refundReason, setRefundReason] = useState('');

  // Inline Validation / Feedback (zero window.alert)
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel: string;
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

  const showFeedback = (msg: string) => {
    setErrorMsg(null);
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const showError = (msg: string) => {
    setFeedback(null);
    setErrorMsg(msg);
    window.setTimeout(() => setErrorMsg(null), 5000);
  };

  const handleConfirmManualPayment = (record: PaymentRecord) => {
    setConfirmState({
      isOpen: true,
      title: 'Confirmar Recebimento',
      message: `Confirma o recebimento de R$ ${record.amount.toLocaleString('pt-BR')} referente a "${record.service}" de ${record.client}?`,
      confirmLabel: 'CONFIRMAR RECEBIMENTO',
      isDestructive: false,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        const res = await onConfirmPayment?.(record.id);
        if (res && !res.ok) {
          showError(res.message || 'Erro ao confirmar pagamento no banco.');
          return;
        }
        showFeedback(`Pagamento de ${record.client} confirmado.`);
      },
    });
  };

  const handleCancelRecord = (record: PaymentRecord) => {
    setConfirmState({
      isOpen: true,
      title: 'Cancelar Comanda',
      message: `Deseja cancelar esta comanda de R$ ${record.amount.toLocaleString('pt-BR')} para ${record.client}?`,
      confirmLabel: 'CANCELAR COMANDA',
      isDestructive: true,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        const res = await onCancelPayment?.(record.id);
        if (res && !res.ok) {
          showError(res.message || 'Erro ao cancelar comanda no banco.');
          return;
        }
        showFeedback(`Comanda de ${record.client} marcada como cancelada.`);
      },
    });
  };

  const handleConfirmRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    if (!refundReason.trim()) {
      showError('Informe o motivo do estorno para registro de auditoria.');
      return;
    }
    const res = await onRefundPayment?.(refundTarget.id, refundReason.trim());
    if (res && !res.ok) {
      showError(res.message || 'Erro ao registrar estorno no banco.');
      return;
    }
    showFeedback(`Estorno de ${refundTarget.client} registrado.`);
    setRefundTarget(null);
    setRefundReason('');
  };

  const handleAddCashPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cashClient.trim()) {
      showError('Informe o nome do cliente.');
      return;
    }
    const amountNum = parseFloat(cashAmount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      showError('Informe um valor válido maior que zero.');
      return;
    }

    const todayISO = getTodayISODate();
    const res = await onAddManualPayment?.({
      client: cashClient.trim(),
      service: cashService.trim() || 'Atendimento no Salão',
      amount: amountNum,
      method: cashMethod,
      status: 'Confirmado',
      date: 'Hoje',
      dateISO: todayISO,
      time: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      confirmedBy: 'Diretoria Administrativa',
      confirmedAt: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      notes: cashNotes.trim() || 'Recebido presencialmente no salão.',
    });

    if (res && !res.ok) {
      showError(res.message || 'Não foi possível registrar o recebimento.');
      return;
    }

    setIsCashModalOpen(false);
    setCashClient('');
    setCashAmount('150');
    showFeedback('Recebimento registrado com sucesso.');
  };

  const handleSaveExpenseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(expAmount);
    if (!expTitle.trim() || !Number.isFinite(val) || val <= 0) {
      showError('Informe descrição e valor válido para a despesa.');
      return;
    }

    const parts = expDueDate.split('-');
    const dueBR = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : expDueDate;

    const res = await onCreateExpense?.({
      title: expTitle.trim(),
      category: expCategory,
      amount: val,
      status: expStatus,
      dueDate: dueBR,
      dateISO: expDueDate,
      paidDate: expStatus === 'Paga' ? dueBR : undefined,
      recipient: expRecipient.trim() || 'Fornecedor do salão',
    });

    if (res && !res.ok) {
      showError(res.message || 'Erro ao gravar despesa no banco.');
      return;
    }

    setIsExpenseModalOpen(false);
    setExpTitle('');
    setExpAmount('');
    setExpRecipient('');
    showFeedback('Despesa registrada com sucesso.');
  };

  const handleSavePix = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pixDraft.holderName.trim()) {
      showError('Informe o nome do titular da conta Pix.');
      return;
    }
    if (pixDraft.enabled && !(pixDraft.pixKey ?? '').trim() && !pixDraft.qrCodeImage.trim()) {
      showError('Informe uma Chave Pix ou envie a imagem do QR Code antes de ativar o Pix.');
      return;
    }

    setConfirmState({
      isOpen: true,
      title: 'Salvar Configuração Pix',
      message: 'Confirma a atualização das configurações Pix do Salão da Lili?',
      confirmLabel: 'CONFIRMAR SALVAMENTO',
      isDestructive: false,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        const res = await onSavePixSettings(pixDraft);
        if (res && !res.ok) {
          showError(res.message || 'Erro ao salvar configuração Pix no banco.');
          return;
        }
        showFeedback('Configurações Pix salvas com sucesso.');
      },
    });
  };

  const handleSaveCreditCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (cardDraft.enabled && !isValidHttpsUrl(cardDraft.externalUrl)) {
      showError('O link de checkout para cartão deve iniciar obrigatoriamente com https://.');
      return;
    }

    setConfirmState({
      isOpen: true,
      title: 'Salvar Configuração de Cartão',
      message: 'Confirma a atualização do link externo para cartão de crédito?',
      confirmLabel: 'CONFIRMAR SALVAMENTO',
      isDestructive: false,
      onConfirm: async () => {
        setConfirmState((prev) => ({ ...prev, isOpen: false }));
        const res = await onSaveCreditCardConfig?.(cardDraft);
        if (res && !res.ok) {
          showError(res.message || 'Erro ao atualizar configuração de cartão.');
          return;
        }
        showFeedback('Configurações de Cartão de Crédito atualizadas.');
      },
    });
  };

  const toggleAlternativeMethod = async (field: 'cashEnabled' | 'debitEnabled') => {
    const previous = altDraft;
    const updated: AlternativePaymentConfig = {
      ...altDraft,
      [field]: !altDraft[field],
    };
    setAltDraft(updated);
    const res = await onSaveAlternativePaymentConfig?.(updated);
    if (res && !res.ok) {
      setAltDraft(previous);
      showError(res.message || 'Erro ao atualizar preferência presencial.');
      return;
    }
    showFeedback('Preferência de recebimento presencial atualizada.');
  };

  // Real financial summaries
  const confirmedPayments = paymentRecords.filter((r) => r.status === 'Confirmado');
  const pendingPayments = paymentRecords.filter((r) => r.status === 'Pendente');

  const totalFaturamento = confirmedPayments.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const totalPendente = pendingPayments.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const totalPix = confirmedPayments
    .filter((r) => r.method === 'PIX')
    .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const totalDinheiro = confirmedPayments
    .filter((r) => r.method === 'Dinheiro')
    .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const totalCartao = confirmedPayments
    .filter((r) => r.method.includes('Cartão'))
    .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);

  const totalDespesasPagas = expenses
    .filter((e) => e.status === 'Paga')
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const totalDespesasPendentes = expenses
    .filter((e) => e.status === 'Pendente')
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  // Real commissions computed strictly from confirmed payment_records
  const commissionRows = useMemo(() => {
    const profMap = new Map<string, ProfessionalProfile>();
    professionals.forEach((p) => profMap.set(p.id, p));
    return computeProfessionalCommissionsFromPayments(professionals, paymentRecords, appointments).map(
      (summary) => ({
        ...summary,
        avatar: profMap.get(summary.professionalId)?.avatar || '',
      })
    );
  }, [professionals, paymentRecords, appointments]);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* HEADER BANNER */}
      <div className="bg-gradient-to-r from-zinc-900/90 via-zinc-900/50 to-zinc-950 p-6 rounded-2xl border border-[#e5c484]/30 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#e5c484]/10 border border-[#e5c484]/30 text-[#e5c484] text-xs font-semibold uppercase tracking-wider mb-2">
            <DollarSign className="w-3.5 h-3.5" />
            <span>Financeiro & Pagamentos</span>
          </div>
          <h2 className="font-serif text-2xl text-white tracking-wide">
            Gestão Financeira, Comandas & Recebimentos
          </h2>
          <p className="text-xs text-zinc-400 mt-1 max-w-2xl">
            Controle comandas, recebimentos presenciais, despesas operacionais, repasse de comissões e configurações de PIX e Cartão.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsExpenseModalOpen(true)}
            className="flex items-center justify-center gap-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-semibold text-xs px-4 py-2.5 rounded-xl transition-all cursor-pointer whitespace-nowrap"
          >
            <Receipt className="w-4 h-4 text-[#e5c484]" />
            <span>Nova Despesa</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCashModalOpen(true)}
            className="flex items-center justify-center gap-2 bg-gradient-to-r from-[#e5c484] via-amber-400 to-[#c9a461] hover:brightness-110 text-black font-semibold text-xs px-4 py-2.5 rounded-xl transition-all shadow-md active:scale-95 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Registrar Recebimento</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* INTERNAL NAVIGATION TABS */}
      <div className="flex items-center gap-1.5 p-1 bg-zinc-950 border border-zinc-800 rounded-2xl overflow-x-auto">
        {(
          [
            { id: 'visao-geral', label: 'Visão Geral & Comandas', icon: BarChart3 },
            { id: 'pagamentos', label: 'PIX, Cartão & Recebimento', icon: CreditCard },
            { id: 'despesas', label: 'Despesas do Salão', icon: Receipt },
            { id: 'comissoes', label: 'Comissões da Equipe', icon: Scissors },
            { id: 'relatorios', label: 'Balanço Financeiro', icon: PieChart },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#e5c484] text-black font-semibold shadow-sm'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-900/60'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: VISÃO GERAL & COMANDAS */}
      {activeTab === 'visao-geral' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-zinc-900/60 border border-zinc-800 p-5 rounded-2xl">
              <span className="text-xs text-zinc-400 uppercase tracking-wider font-medium">
                Faturamento Confirmado
              </span>
              <p className="font-serif text-2xl text-white mt-1 tabular-nums font-semibold">
                R$ {totalFaturamento.toLocaleString('pt-BR')}
              </p>
              <span className="text-[11px] text-emerald-400 mt-1 block">
                {confirmedPayments.length} recebimento(s) liquidado(s)
              </span>
            </div>

            <div className="bg-zinc-900/60 border border-amber-500/20 p-5 rounded-2xl">
              <span className="text-xs text-amber-300 uppercase tracking-wider font-medium">
                Comandas Pendentes
              </span>
              <p className="font-serif text-2xl text-amber-400 mt-1 tabular-nums font-semibold">
                R$ {totalPendente.toLocaleString('pt-BR')}
              </p>
              <span className="text-[11px] text-zinc-400 mt-1 block">
                {pendingPayments.length} comanda(s) em aberto
              </span>
            </div>

            <div className="bg-zinc-900/60 border border-zinc-800 p-5 rounded-2xl">
              <span className="text-xs text-zinc-400 uppercase tracking-wider font-medium">
                Total em Pix
              </span>
              <p className="font-serif text-2xl text-white mt-1 tabular-nums font-semibold">
                R$ {totalPix.toLocaleString('pt-BR')}
              </p>
              <span className="text-[11px] text-[#e5c484] mt-1 block">Recebido via chave do salão</span>
            </div>

            <div className="bg-zinc-900/60 border border-zinc-800 p-5 rounded-2xl">
              <span className="text-xs text-zinc-400 uppercase tracking-wider font-medium">
                Dinheiro &amp; Cartão
              </span>
              <p className="font-serif text-2xl text-white mt-1 tabular-nums font-semibold">
                R$ {(totalDinheiro + totalCartao).toLocaleString('pt-BR')}
              </p>
              <span className="text-[11px] text-zinc-400 mt-1 block">
                R$ {totalDinheiro.toLocaleString('pt-BR')} din · R$ {totalCartao.toLocaleString('pt-BR')} cartão
              </span>
            </div>
          </div>

          <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-800">
              <div>
                <h3 className="font-serif text-lg text-white">Comandas e Histórico de Recebimentos</h3>
                <p className="text-xs text-zinc-400">Baixas e estornos auditados com confirmação administrativa</p>
              </div>
              <span className="text-xs text-zinc-400 tabular-nums">
                Total: {paymentRecords.length} registro(s)
              </span>
            </div>

            {paymentRecords.length === 0 ? (
              <div className="py-10 text-center text-xs text-zinc-500">
                Nenhuma comanda ou pagamento registrado ainda.
              </div>
            ) : (
              <div className="divide-y divide-zinc-800/70">
                {paymentRecords.map((record) => (
                  <div
                    key={record.id}
                    className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-zinc-950/40 px-3 rounded-xl transition-all"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-center text-[#e5c484] shrink-0">
                        {record.method === 'PIX' ? (
                          <PixBrandIcon className="w-5 h-5" />
                        ) : record.method === 'Dinheiro' ? (
                          <DollarSign className="w-5 h-5" />
                        ) : (
                          <CreditCard className="w-5 h-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-semibold text-white truncate">{record.client}</h4>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                              record.status === 'Confirmado'
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : record.status === 'Pendente'
                                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                  : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                            }`}
                          >
                            {record.status}
                          </span>
                        </div>
                        <p className="text-xs text-[#e5c484] mt-0.5 truncate">{record.service}</p>
                        <p className="text-[11px] text-zinc-400 mt-1">
                          Forma: <strong>{record.method}</strong> · {record.date} às {record.time}
                          {record.confirmedBy && ` · Baixa: ${record.confirmedBy}`}
                          {record.refundReason && ` · Estorno: ${record.refundReason}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 justify-between md:justify-end">
                      <span className="font-serif font-bold text-base text-white tabular-nums">
                        R$ {record.amount.toLocaleString('pt-BR')}
                      </span>

                      <div className="flex items-center gap-2">
                        {record.status === 'Pendente' && onConfirmPayment && (
                          <button
                            type="button"
                            onClick={() => handleConfirmManualPayment(record)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold cursor-pointer"
                          >
                            Confirmar
                          </button>
                        )}
                        {record.status === 'Confirmado' && onRefundPayment && (
                          <button
                            type="button"
                            onClick={() => {
                              setRefundTarget(record);
                              setRefundReason('');
                            }}
                            title="Registrar estorno auditado"
                            className="p-1.5 rounded-lg bg-zinc-900 hover:bg-amber-500/20 text-zinc-400 hover:text-amber-300 transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}
                        {record.status === 'Pendente' && onCancelPayment && (
                          <button
                            type="button"
                            onClick={() => handleCancelRecord(record)}
                            className="p-1.5 rounded-lg bg-zinc-900 hover:bg-rose-500/20 text-zinc-500 hover:text-rose-300 transition-colors cursor-pointer"
                            title="Cancelar comanda"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {clientAdvances.length > 0 && (
            <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-zinc-800">
                <div>
                  <h3 className="font-serif text-lg text-white">Créditos &amp; Adiantamentos de Clientes</h3>
                  <p className="text-xs text-zinc-400">
                    Solicitações registradas pelos clientes só viram crédito ativo após aprovação administrativa
                  </p>
                </div>
                <span className="text-xs text-zinc-400 tabular-nums">
                  {clientAdvances.length} registro(s)
                </span>
              </div>

              <div className="divide-y divide-zinc-800/70">
                {clientAdvances.map((adv) => (
                  <div
                    key={adv.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-white">{adv.purpose}</span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                            adv.status === 'Disponível como crédito'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : adv.status === 'Pendente'
                                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                : adv.status === 'Aplicado em reserva'
                                  ? 'bg-[#e5c484]/15 text-[#e5c484] border-[#e5c484]/30'
                                  : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                          }`}
                        >
                          {adv.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        Profissional: {adv.professional} · Em {adv.date}
                        {adv.confirmedBy ? ` · Conferido por ${adv.confirmedBy}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-semibold text-sm text-[#e5c484] mr-2">
                        R$ {adv.amount.toLocaleString('pt-BR')}
                      </span>
                      {adv.status === 'Pendente' && onUpdateClientAdvance && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await onUpdateClientAdvance(adv.id, 'Disponível como crédito');
                              if (res && !res.ok) {
                                showError(res.message || 'Erro ao aprovar crédito.');
                                return;
                              }
                              showFeedback('Crédito liberado para uso do cliente.');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold cursor-pointer"
                          >
                            Aprovar Crédito
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await onUpdateClientAdvance(adv.id, 'Cancelado');
                              if (res && !res.ok) {
                                showError(res.message || 'Erro ao cancelar adiantamento.');
                                return;
                              }
                              showFeedback('Adiantamento cancelado.');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-semibold cursor-pointer"
                          >
                            Recusar
                          </button>
                        </>
                      )}
                      {adv.status === 'Disponível como crédito' && onUpdateClientAdvance && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await onUpdateClientAdvance(adv.id, 'Aplicado em reserva');
                            if (res && !res.ok) {
                              showError(res.message || 'Erro ao aplicar crédito.');
                              return;
                            }
                            showFeedback('Crédito marcado como aplicado em reserva.');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#e5c484]/15 border border-[#e5c484]/35 text-[#e5c484] text-xs font-semibold cursor-pointer"
                        >
                          Aplicar em Reserva
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FORMAS DE PAGAMENTO */}
      {activeTab === 'pagamentos' && (
        <div className="space-y-6">
          <form onSubmit={handleSavePix} className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#e5c484]/15 border border-[#e5c484]/35 text-[#e5c484] flex items-center justify-center shrink-0">
                  <PixBrandIcon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-serif text-lg text-white">Configuração Pix do Salão</h3>
                  <p className="text-xs text-zinc-400">Chave oficial e imagem do QR Code para reservas e compras</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPixPreview(!showPixPreview)}
                  className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs text-zinc-300 flex items-center gap-1.5 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-[#e5c484]" />
                  <span>{showPixPreview ? 'Ocultar Prévia' : 'Ver Cartão Pix'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPixDraft({ ...pixDraft, enabled: !pixDraft.enabled })}
                  className={`px-3.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                    pixDraft.enabled
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-zinc-950 border-zinc-700 text-zinc-400'
                  }`}
                >
                  {pixDraft.enabled ? 'PIX ATIVO' : 'PIX INATIVO'}
                </button>
              </div>
            </div>

            {showPixPreview && (
              <div className="p-4 bg-zinc-950 rounded-xl border border-zinc-800">
                <PixPaymentCard pixSettings={pixDraft} whatsappSettings={whatsappSettings} />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Titular da Conta Pix</label>
                <input
                  type="text"
                  value={pixDraft.holderName}
                  onChange={(e) => setPixDraft({ ...pixDraft, holderName: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Chave Pix</label>
                <input
                  type="text"
                  value={pixDraft.pixKey}
                  onChange={(e) => setPixDraft({ ...pixDraft, pixKey: e.target.value })}
                  placeholder="CNPJ, telefone ou chave aleatória"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Instituição Financeira</label>
                <input
                  type="text"
                  value={pixDraft.bankName}
                  onChange={(e) => setPixDraft({ ...pixDraft, bankName: e.target.value })}
                  placeholder="Nome do banco"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
                />
              </div>

              <div>
                <MediaUploadControl
                  label="QR Code Pix"
                  helperText="Envie a imagem oficial do QR Code (armazenada em pix-qrcodes)."
                  fallbackAlt="QR Code Pix"
                  storageBucket="pix-qrcodes"
                  storageFolder="pix"
                  currentSrc={pixDraft.qrCodeImage}
                  onChangeMedia={(payload) =>
                    setPixDraft({
                      ...pixDraft,
                      qrCodeImage: payload.src,
                      qrCodeFileName: payload.fileName ?? pixDraft.qrCodeFileName,
                    })
                  }
                  onRemoveMedia={() =>
                    setPixDraft({ ...pixDraft, qrCodeImage: '', qrCodeFileName: '' })
                  }
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Instruções para o Cliente</label>
                <textarea
                  rows={2}
                  value={pixDraft.instructions}
                  onChange={(e) => setPixDraft({ ...pixDraft, instructions: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none resize-none"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#e5c484] to-amber-500 text-black text-xs font-semibold flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>SALVAR CONFIGURAÇÃO PIX</span>
              </button>
            </div>
          </form>

          {/* CREDIT CARD EXTERNAL LINK */}
          <form onSubmit={handleSaveCreditCard} className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 flex items-center justify-center shrink-0">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-serif text-lg text-white">Cartão de Crédito · Link Externo HTTPS</h3>
                  <p className="text-xs text-zinc-400">
                    Direciona o cliente para seu provedor externo de checkout seguro
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCardDraft({ ...cardDraft, enabled: !cardDraft.enabled })}
                className={`px-3.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                  cardDraft.enabled
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                    : 'bg-zinc-950 border-zinc-700 text-zinc-400'
                }`}
              >
                {cardDraft.enabled ? 'CARTÃO ATIVO' : 'CARTÃO DESATIVADO'}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Link Externo HTTPS de Checkout
                </label>
                <input
                  type="url"
                  placeholder="https://checkout.operadora.com.br/salao-da-lili"
                  value={cardDraft.externalUrl}
                  onChange={(e) => setCardDraft({ ...cardDraft, externalUrl: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Instruções ao Cliente
                </label>
                <textarea
                  rows={2}
                  value={cardDraft.instructions}
                  onChange={(e) => setCardDraft({ ...cardDraft, instructions: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none resize-none"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#e5c484] to-amber-500 text-black text-xs font-semibold flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>SALVAR LINK DE CARTÃO</span>
              </button>
            </div>
          </form>

          {/* PRESENTIAL METHODS */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-serif text-base text-white">Recebimento em Dinheiro</h4>
                <button
                  type="button"
                  onClick={() => toggleAlternativeMethod('cashEnabled')}
                  className={`px-3 py-1 rounded-full text-xs font-medium border cursor-pointer ${
                    altDraft.cashEnabled
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      : 'bg-zinc-800 border-zinc-700 text-zinc-400'
                  }`}
                >
                  {altDraft.cashEnabled ? 'Ativo' : 'Inativo'}
                </button>
              </div>
              <p className="text-xs text-zinc-400">
                Pagamentos em espécie efetuados na recepção do Salão da Lili com baixa manual.
              </p>
            </div>

            <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-serif text-base text-white">Cartão de Débito (Maquininha)</h4>
                <button
                  type="button"
                  onClick={() => toggleAlternativeMethod('debitEnabled')}
                  className={`px-3 py-1 rounded-full text-xs font-medium border cursor-pointer ${
                    altDraft.debitEnabled
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      : 'bg-zinc-800 border-zinc-700 text-zinc-400'
                  }`}
                >
                  {altDraft.debitEnabled ? 'Ativo' : 'Inativo'}
                </button>
              </div>
              <p className="text-xs text-zinc-400">
                Recebimento presencial via terminal POS com conferência de comprovante.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DESPESAS */}
      {activeTab === 'despesas' && (
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-800">
            <div>
              <h3 className="font-serif text-lg text-white">Despesas Operacionais do Salão</h3>
              <p className="text-xs text-zinc-400">
                Pagas: R$ {totalDespesasPagas.toLocaleString('pt-BR')} · A vencer: R${' '}
                {totalDespesasPendentes.toLocaleString('pt-BR')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsExpenseModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#e5c484] text-black text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Cadastrar Despesa</span>
            </button>
          </div>

          {expenses.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500">
              Nenhuma despesa cadastrada ainda.
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/70">
              {expenses.map((exp) => (
                <div
                  key={exp.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-white">{exp.title}</p>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                          exp.status === 'Paga'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        }`}
                      >
                        {exp.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      {exp.category} · {exp.recipient} · Vencimento: {exp.dueDate}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm font-semibold text-rose-300">
                      R$ {exp.amount.toLocaleString('pt-BR')}
                    </span>
                    {exp.status === 'Pendente' && onMarkExpensePaid && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await onMarkExpensePaid(exp.id);
                          if (res && !res.ok) {
                            showError(res.message || 'Erro ao baixar despesa no banco.');
                            return;
                          }
                          showFeedback(`Despesa "${exp.title}" marcada como paga.`);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold cursor-pointer"
                      >
                        Dar Baixa
                      </button>
                    )}
                    {onDeleteExpense && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            isOpen: true,
                            title: 'Excluir Despesa',
                            message: `Remover o lançamento "${exp.title}"?`,
                            confirmLabel: 'EXCLUIR',
                            isDestructive: true,
                            onConfirm: async () => {
                              setConfirmState((prev) => ({ ...prev, isOpen: false }));
                              const res = await onDeleteExpense(exp.id);
                              if (res && !res.ok) {
                                showError(res.message || 'Erro ao excluir despesa no banco.');
                                return;
                              }
                              showFeedback('Despesa removida.');
                            },
                          })
                        }
                        className="p-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-rose-300 cursor-pointer"
                        title="Excluir despesa"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: COMISSÕES DINÂMICAS */}
      {activeTab === 'comissoes' && (
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="pb-4 border-b border-zinc-800">
            <h3 className="font-serif text-lg text-white">Comissões Confirmadas por Profissional</h3>
            <p className="text-xs text-zinc-400">
              Repasse calculado exclusivamente sobre pagamentos confirmados vinculados a cada especialista
            </p>
          </div>

          {commissionRows.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500">
              Nenhum profissional ativo cadastrado para cálculo de repasse.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {commissionRows.map((prof) => (
                <div key={prof.professionalId} className="bg-zinc-950 p-4 rounded-xl border border-zinc-800 space-y-3">
                  <div className="flex items-center gap-3">
                    <AvatarWithFallback src={prof.avatar} alt={prof.professionalName} sizeClass="w-10 h-10" />
                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold text-white truncate">{prof.professionalName}</h4>
                      <p className="text-[10px] text-zinc-400 truncate">{prof.role}</p>
                    </div>
                  </div>
                  <div className="text-[11px] text-zinc-400 space-y-1">
                    <div className="flex justify-between">
                      <span>Pagamentos confirmados: {prof.confirmedTransactionsCount}</span>
                      <span>Receita Liquidada: R$ {prof.confirmedRevenue.toLocaleString('pt-BR')}</span>
                    </div>
                    <div className="flex justify-between text-zinc-500">
                      <span>Agenda prevista ({prof.scheduledAppointmentsCount})</span>
                      <span>R$ {prof.scheduledForecastRevenue.toLocaleString('pt-BR')}</span>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-zinc-800/70 flex items-center justify-between text-xs">
                    <span className="text-zinc-400">Taxa: {prof.commissionRate}%</span>
                    <span className="font-mono text-emerald-400 font-semibold">
                      Repasse Confirmado: R$ {prof.commissionPayable.toLocaleString('pt-BR')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: BALANÇO CONSOLIDADO */}
      {activeTab === 'relatorios' && (
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="pb-4 border-b border-zinc-800">
            <h3 className="font-serif text-lg text-white">Balanço Consolidado de Receitas &amp; Despesas</h3>
            <p className="text-xs text-zinc-400">
              Calculado exclusivamente a partir dos recebimentos confirmados e despesas cadastradas
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-800">
              <span className="text-xs text-zinc-400">Receita Confirmada</span>
              <p className="font-serif text-xl text-emerald-400 mt-1 font-semibold tabular-nums">
                R$ {totalFaturamento.toLocaleString('pt-BR')}
              </p>
            </div>
            <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-800">
              <span className="text-xs text-zinc-400">Despesas Liquidadas</span>
              <p className="font-serif text-xl text-rose-400 mt-1 font-semibold tabular-nums">
                R$ {totalDespesasPagas.toLocaleString('pt-BR')}
              </p>
            </div>
            <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-800">
              <span className="text-xs text-zinc-400">Resultado Líquido</span>
              <p className="font-serif text-xl text-[#e5c484] mt-1 font-semibold tabular-nums">
                R$ {(totalFaturamento - totalDespesasPagas).toLocaleString('pt-BR')}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: MANUAL PAYMENT REGISTRATION */}
      {isCashModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsCashModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-zinc-950 border border-[#e5c484]/40 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5 text-zinc-100">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-[#e5c484]" />
                <h3 className="font-serif text-lg font-semibold text-white">Registrar Recebimento</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCashModalOpen(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddCashPayment} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">Nome do Cliente *</label>
                <input
                  type="text"
                  required
                  placeholder="Nome completo"
                  value={cashClient}
                  onChange={(e) => setCashClient(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Serviço / Item</label>
                  <input
                    type="text"
                    value={cashService}
                    onChange={(e) => setCashService(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Valor (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={cashAmount}
                    onChange={(e) => setCashAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">Meio de Recebimento</label>
                <select
                  value={cashMethod}
                  onChange={(e) => setCashMethod(e.target.value as 'Dinheiro' | 'Cartão de Débito' | 'PIX')}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
                >
                  <option value="Dinheiro">Dinheiro (Presencial)</option>
                  <option value="Cartão de Débito">Cartão de Débito (Maquininha)</option>
                  <option value="PIX">PIX Confirmado</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">Observações</label>
                <textarea
                  rows={2}
                  value={cashNotes}
                  onChange={(e) => setCashNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsCashModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-xs text-zinc-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#e5c484] to-amber-500 text-black text-xs font-semibold shadow-md cursor-pointer"
                >
                  Registrar e Dar Baixa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: NEW EXPENSE */}
      {isExpenseModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsExpenseModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-zinc-950 border border-[#e5c484]/40 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5 text-zinc-100">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <h3 className="font-serif text-lg text-white">Cadastrar Despesa</h3>
              <button
                type="button"
                onClick={() => setIsExpenseModalOpen(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveExpenseSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">Descrição *</label>
                <input
                  type="text"
                  required
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="Ex: Reposição de coloração profissional"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Categoria</label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as ExpenseRecord['category'])}
                    className="w-full px-3 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white outline-none"
                  >
                    <option value="Insumos & Produtos">Insumos &amp; Produtos</option>
                    <option value="Comissões">Comissões</option>
                    <option value="Infraestrutura">Infraestrutura</option>
                    <option value="Marketing">Marketing</option>
                    <option value="Outros">Outros</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Valor (R$) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Vencimento</label>
                  <input
                    type="date"
                    value={expDueDate}
                    onChange={(e) => setExpDueDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Situação</label>
                  <select
                    value={expStatus}
                    onChange={(e) => setExpStatus(e.target.value as ExpenseRecord['status'])}
                    className="w-full px-3 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white outline-none"
                  >
                    <option value="Pendente">Pendente</option>
                    <option value="Paga">Paga</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">Favorecido / Fornecedor</label>
                <input
                  type="text"
                  value={expRecipient}
                  onChange={(e) => setExpRecipient(e.target.value)}
                  placeholder="Nome do fornecedor ou destinatário"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white focus:border-[#e5c484] outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsExpenseModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-zinc-900 text-xs text-zinc-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#e5c484] text-black text-xs font-semibold cursor-pointer"
                >
                  Salvar Despesa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REFUND WITH AUDIT REASON */}
      {refundTarget && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setRefundTarget(null);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-zinc-950 border border-amber-500/40 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="font-serif text-lg text-white">Registrar Estorno Auditado</h3>
            <p className="text-xs text-zinc-400">
              Comanda de <strong className="text-white">{refundTarget.client}</strong> no valor de{' '}
              <strong className="text-[#e5c484]">R$ {refundTarget.amount.toLocaleString('pt-BR')}</strong>.
            </p>
            <form onSubmit={handleConfirmRefund} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Motivo obrigatório do estorno *
                </label>
                <textarea
                  rows={3}
                  required
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Descreva o motivo para registro na auditoria..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:border-[#e5c484] outline-none resize-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRefundTarget(null)}
                  className="px-4 py-2 rounded-xl bg-zinc-900 text-xs text-zinc-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 text-black text-xs font-semibold cursor-pointer"
                >
                  Confirmar Estorno
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL */}
      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        isDestructive={confirmState.isDestructive}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
