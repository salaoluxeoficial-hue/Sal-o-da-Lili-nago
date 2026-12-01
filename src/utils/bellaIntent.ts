import { DEMO_BEAUTY_TIPS } from '../data/mockSalonData';
import {
  Appointment,
  BellaAreaId,
  BellaContextualAction,
  BellaIntentType,
  BellaMessage,
  BellaStructuredCard,
  ClientProfile,
  PixSettings,
  ProfessionalProfile,
  StockItemDemo,
  VitrineItem,
  WhatsAppSettings,
} from '../types/salon';
import { buildWhatsAppUrl } from './contactLinks';

export function normalizePortugueseText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function intentToArea(intent: BellaIntentType): BellaAreaId {
  switch (intent) {
    case 'pix':
      return 'pix';
    case 'whatsapp':
      return 'encaminhar';
    case 'products':
      return 'fotos-produtos';
    case 'services':
      return 'precos';
    case 'schedule':
      return 'agenda';
    case 'clients':
      return 'clientes';
    case 'stock':
      return 'estoque';
    case 'beauty-tips':
      return 'dicas-beleza';
    default:
      return 'duvidas';
  }
}

export function areaToDefaultIntent(area: BellaAreaId): BellaIntentType {
  switch (area) {
    case 'pix':
      return 'pix';
    case 'encaminhar':
      return 'whatsapp';
    case 'fotos-produtos':
      return 'products';
    case 'precos':
      return 'services';
    case 'agenda':
      return 'schedule';
    case 'clientes':
      return 'clients';
    case 'estoque':
      return 'stock';
    case 'dicas-beleza':
      return 'beauty-tips';
    default:
      return 'general';
  }
}

export function detectBellaIntent(
  promptText: string,
  mode: 'public' | 'client' | 'admin',
  vitrineItems: VitrineItem[] = []
): BellaIntentType {
  const norm = normalizePortugueseText(promptText);

  if (!norm) return 'general';

  // 1. Pix / pagamento / cobrança
  if (
    /\b(pix|qr|qrcode|pagamento|pagar|cobranca|cobrar|chave|comprovante|transferencia|sinal|boleto)\b/.test(
      norm
    )
  ) {
    return 'pix';
  }

  // 2. Falar com salão / atendente / profissional / WhatsApp
  if (
    /\b(whatsapp|zap|atendente|humano|recepcao|encaminhar|transferir|ligar|telefone|contato)\b/.test(
      norm
    ) ||
    /(falar|conversar|chamar|atendimento)\s+(com|no|pelo)?\s*(o\s+)?(salao|atendente|profissional|especialista|equipe|recepcao|humano)/.test(
      norm
    )
  ) {
    return 'whatsapp';
  }

  // 3. Consultas administrativas explícitas
  if (mode === 'admin' && /\b(estoque|reposicao|insumo|insumos|minimo)\b/.test(norm)) {
    return 'stock';
  }
  if (mode === 'admin' && /\b(cliente|clientes|vip|crm|ficha)\b/.test(norm)) {
    return 'clients';
  }

  // 4. Dicas de beleza
  if (/\b(dica|dicas|cuidado|cuidados|pos-coloracao|hidrata|nutricao|protecao termica)\b/.test(norm)) {
    return 'beauty-tips';
  }

  // 5. Produtos / fotos / home care
  if (
    /\b(produto|produtos|home care|homecare|elixir|mascara|serum|shampoo|condicionador|oleo|finalizador|creme|comprar|foto|fotos|imagem|imagens|linha)\b/.test(
      norm
    )
  ) {
    return 'products';
  }

  // 6. Serviços / preços / tratamentos
  if (
    /\b(servico|servicos|ritual|rituais|corte|coloracao|mecha|mechas|balayage|hidratacao|manicure|pedicure|unha|unhas|sobrancelha|sobrancelhas|lash|facial|estetica|escova|preco|precos|valor|valores|tabela|catalogo|vitrine|custa|custam)\b/.test(
      norm
    )
  ) {
    return 'services';
  }

  // 7. Correspondência direta a item específico do catálogo
  const matchedSpecific = vitrineItems.find((item) => {
    const titleNorm = normalizePortugueseText(item.title);
    return titleNorm.length > 4 && norm.includes(titleNorm);
  });
  if (matchedSpecific) {
    return matchedSpecific.kind === 'Produto' ? 'products' : 'services';
  }

  // 8. Dúvidas sobre horários / agenda / disponibilidade
  if (
    /\b(horario|horarios|agenda|agendar|agendamento|agendamentos|vaga|vagas|disponivel|disponiveis|disponibilidade|aberto|abertura|fecha|fechamento|funciona|funcionamento|sabado|domingo|segunda|terca|quarta|quinta|sexta)\b/.test(
      norm
    ) ||
    /que horas/.test(norm)
  ) {
    return 'schedule';
  }

  // 8. Dicas de beleza
  if (/\b(dica|dicas|cuidado|cuidados|pos-coloracao|hidrata|nutricao|protecao termica)\b/.test(norm)) {
    return 'beauty-tips';
  }

  return 'general';
}

function mapVitrineItemToCard(item: VitrineItem): BellaStructuredCard {
  return {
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
    image: item.image?.trim() || undefined,
    imageAdjustment: item.imageAdjustment,
  };
}

function filterCatalogByPrompt(
  items: VitrineItem[],
  promptText: string
): VitrineItem[] {
  const norm = normalizePortugueseText(promptText);
  const tokens = norm
    .split(/[^a-z0-9]+/)
    .filter(
      (t) =>
        t.length >= 3 &&
        ![
          'tem',
          'com',
          'para',
          'quais',
          'qual',
          'quero',
          'ver',
          'mostrar',
          'fotos',
          'foto',
          'produtos',
          'produto',
          'servicos',
          'servico',
          'precos',
          'preco',
          'valor',
          'valores',
          'detalhes',
          'consultar',
          'sobre',
          'sao',
          'dos',
          'das',
          'uma',
          'voces',
        ].includes(t)
    );

  if (tokens.length === 0) return items;

  const scored = items
    .map((item) => {
      const haystack = normalizePortugueseText(
        `${item.title} ${item.brand ?? ''} ${item.category} ${item.description} ${item.durationOrVolume}`
      );
      const score = tokens.reduce(
        (acc, token) => (haystack.includes(token) ? acc + 1 : acc),
        0
      );
      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.length > 0 ? scored.map((s) => s.item) : items;
}

function dedupeActions(actions: BellaContextualAction[]): BellaContextualAction[] {
  const seen = new Set<string>();
  return actions.filter((action) => {
    if (seen.has(action.id)) return false;
    seen.add(action.id);
    return true;
  });
}

export interface BuildBellaResponseInput {
  promptText: string;
  explicitIntent?: BellaIntentType;
  mode: 'public' | 'client' | 'admin';
  clientName?: string;
  clients: ClientProfile[];
  professionals: ProfessionalProfile[];
  appointments: Appointment[];
  vitrineItems: VitrineItem[];
  stockItems: StockItemDemo[];
  pixSettings?: PixSettings;
  whatsappSettings?: WhatsAppSettings;
  hasAttachedImage?: boolean;
}

export function buildBellaResponse({
  promptText,
  explicitIntent,
  mode,
  clientName,
  clients,
  professionals,
  appointments,
  vitrineItems,
  stockItems,
  pixSettings,
  whatsappSettings,
  hasAttachedImage = false,
}: BuildBellaResponseInput): Omit<BellaMessage, 'id' | 'sender' | 'timestamp'> {
  if (hasAttachedImage) {
    const whatsappAvailable = Boolean(
      whatsappSettings?.enabled && whatsappSettings?.phoneNumber
    );
    return {
      intent: 'general',
      area: 'duvidas',
      text: 'Recebi sua imagem nesta conversa.',
      blocks: [
        'Recebi sua imagem para referência visual.',
        'Para avaliação capilar ou estética personalizada, nossa equipe pode orientar você presencialmente ou pelo atendimento oficial.',
      ],
      contextualActions: whatsappAvailable
        ? [{ id: 'whatsapp', label: 'Enviar para equipe no WhatsApp' }]
        : undefined,
    };
  }

  const intent = explicitIntent ?? detectBellaIntent(promptText, mode, vitrineItems);
  const area = intentToArea(intent);
  const hasWhatsapp = Boolean(
    whatsappSettings?.enabled &&
      whatsappSettings?.phoneNumber &&
      buildWhatsAppUrl(whatsappSettings.phoneNumber, whatsappSettings.defaultMessage)
  );

  switch (intent) {
    case 'pix': {
      const hasRealQr = Boolean(pixSettings?.enabled && pixSettings?.qrCodeImage);
      return {
        intent,
        area,
        includePixCard: true,
        text: hasRealQr
          ? 'Aqui estão os dados oficiais para pagamento via Pix no Salão da Lili.'
          : 'O pagamento via Pix não está configurado no momento.',
        blocks: hasRealQr
          ? [
              'Aqui está o QR Code Pix oficial do Salão da Lili.',
              'Após concluir a transferência, envie o comprovante para confirmação pela nossa recepção.',
            ]
          : [
              'No momento, o QR Code Pix ainda não foi ativado pela administração.',
              hasWhatsapp
                ? 'Você pode solicitar a confirmação de pagamento diretamente pelo WhatsApp do salão.'
                : 'Consulte a recepção do salão para confirmar a melhor forma de pagamento.',
            ],
        contextualActions: !hasRealQr && hasWhatsapp
          ? dedupeActions([{ id: 'whatsapp', label: 'Falar no WhatsApp' }])
          : undefined,
      };
    }

    case 'whatsapp': {
      const actions: BellaContextualAction[] = [];
      if (hasWhatsapp) {
        actions.push({ id: 'whatsapp', label: 'Conversar no WhatsApp' });
      }
      if (mode !== 'public' && professionals.length > 0) {
        actions.push({ id: 'handoff', label: 'Encaminhar para profissional' });
      }
      if (mode === 'public' && !hasWhatsapp) {
        actions.push({ id: 'schedule-portal', label: 'Acessar Portal do Cliente' });
      }

      return {
        intent,
        area,
        text: 'Posso conectar você diretamente com nossa equipe de atendimento.',
        blocks: hasWhatsapp
          ? [
              'Nossa equipe está pronta para atender você diretamente pelo WhatsApp oficial do Salão da Lili.',
              'Se preferir, toque no botão abaixo para iniciar a conversa.',
            ]
          : [
              'Você pode falar com um profissional diretamente pelo atendimento do salão.',
              mode === 'public'
                ? 'Acesse o Portal do Cliente para enviar mensagens diretas ou agendar com a equipe.'
                : 'Use o encaminhamento abaixo para escolher o especialista desejado.',
            ],
        contextualActions: dedupeActions(actions),
      };
    }

    case 'products': {
      const allProducts = vitrineItems.filter((item) => item.kind === 'Produto');
      const matched = filterCatalogByPrompt(allProducts, promptText);
      const visible = matched.slice(0, 2);

      if (allProducts.length === 0) {
        return {
          intent,
          area,
          text: 'Não há produtos cadastrados na vitrine no momento.',
          blocks: [
            'Não localizei produtos cadastrados na vitrine agora.',
            'Você pode conferir os serviços disponíveis ou falar com o salão.',
          ],
          contextualActions: dedupeActions([
            { id: 'catalog-services', label: 'Ver serviços' },
            ...(hasWhatsapp
              ? [{ id: 'whatsapp' as const, label: 'Falar no WhatsApp' }]
              : []),
          ]),
        };
      }

      return {
        intent,
        area,
        text: `Encontrei ${matched.length} ${matched.length === 1 ? 'produto disponível' : 'produtos disponíveis'} na linha Home Care do Salão da Lili.`,
        blocks: [
          matched.length === 1
            ? 'Este é o produto encontrado na vitrine:'
            : `Separei ${visible.length} de ${matched.length} produtos cadastrados na vitrine:`,
          'Toque em "Ver detalhes" para conferir composição, volume e valores completos.',
        ],
        cards: visible.map(mapVitrineItemToCard),
        showMoreKind: allProducts.length > visible.length ? 'Produto' : undefined,
        totalMatchingCount: allProducts.length,
        contextualActions: dedupeActions([
          { id: 'vitrine', label: 'Abrir Vitrine Completa' },
        ]),
      };
    }

    case 'services': {
      const allServices = vitrineItems.filter((item) => item.kind === 'Serviço');
      const matched = filterCatalogByPrompt(allServices, promptText);
      const visible = matched.slice(0, 3);

      if (allServices.length === 0) {
        return {
          intent,
          area,
          text: 'Não há serviços cadastrados no catálogo no momento.',
          blocks: ['Nenhum serviço foi localizado no catálogo atual.'],
        };
      }

      return {
        intent,
        area,
        text: `Confira os principais serviços cadastrados no Salão da Lili (${matched.length} disponíveis).`,
        blocks: [
          `Separei ${visible.length} ${visible.length === 1 ? 'serviço' : 'serviços'} do nosso catálogo:`,
          'Toque em um cartão para ver duração, especialista indicado e descrição.',
        ],
        cards: visible.map(mapVitrineItemToCard),
        showMoreKind: allServices.length > visible.length ? 'Serviço' : undefined,
        totalMatchingCount: allServices.length,
        contextualActions: dedupeActions([
          { id: 'schedule-portal', label: 'Agendar horário' },
        ]),
      };
    }

    case 'schedule': {
      if (mode === 'public') {
        const actions: BellaContextualAction[] = [
          { id: 'schedule-portal', label: 'Agendar no Portal do Cliente' },
        ];
        if (hasWhatsapp) {
          actions.push({ id: 'whatsapp', label: 'Consultar vagas no WhatsApp' });
        }

        return {
          intent,
          area,
          text: 'Horários de funcionamento do Salão da Lili:',
          blocks: [
            'Atendemos de segunda a sexta-feira das 09:00 às 20:00, e aos sábados das 09:00 às 18:00.',
            'Para reservar um horário específico com nossa equipe, acesse o Portal do Cliente ou fale pelo WhatsApp.',
          ],
          cards: [
            {
              kind: 'Info',
              label: 'Segunda a Sexta',
              value: '09:00 – 20:00',
              detail: 'Atendimento em cabelo, estética e manicure',
            },
            {
              kind: 'Info',
              label: 'Sábado',
              value: '09:00 – 18:00',
              detail: 'Agendamento prévio recomendado',
            },
          ],
          contextualActions: dedupeActions(actions),
        };
      }

      if (mode === 'client') {
        const ownAppointments = appointments.filter(
          (a) => !clientName || a.client.toLowerCase() === clientName.toLowerCase()
        );
        return {
          intent,
          area,
          text: ownAppointments.length
            ? `Você possui ${ownAppointments.length} agendamento(s) registrado(s):`
            : 'Você não possui agendamentos ativos nesta sessão.',
          blocks: [
            ownAppointments.length
              ? 'Estes são os horários vinculados ao seu perfil:'
              : 'Atendemos de segunda a sexta (09:00–20:00) e sábado (09:00–18:00).',
          ],
          cards: ownAppointments.slice(0, 3).map((a) => ({
            kind: 'Info',
            label: `${a.date} às ${a.time}`,
            value: a.status,
            detail: `${a.service} · ${a.professional}`,
          })),
          contextualActions: dedupeActions([
            { id: 'schedule-portal', label: 'Gerenciar na Agenda' },
          ]),
        };
      }

      const available = professionals.filter((p) => p.status === 'Disponível');
      return {
        intent,
        area,
        text: `Agenda atual com ${appointments.length} atendimento(s) e ${available.length} profissional(is) disponível(is).`,
        blocks: [
          `Hoje há ${appointments.length} agendamentos registrados e ${available.length} especialistas livres agora.`,
        ],
        cards: [
          ...appointments.slice(0, 2).map((a) => ({
            kind: 'Info' as const,
            label: `${a.time} · ${a.client}`,
            value: a.status,
            detail: `${a.service} (${a.professional})`,
          })),
          ...available.slice(0, 2).map((p) => ({
            kind: 'Info' as const,
            label: `Livre: ${p.name}`,
            value: p.status,
            detail: p.workHoursSummary,
          })),
        ],
      };
    }

    case 'clients': {
      if (mode !== 'admin') {
        return {
          intent: 'general',
          area: 'duvidas',
          text: 'Consultas à base de clientes são exclusivas do painel administrativo.',
          blocks: [
            'Por privacidade, dados de clientes não ficam disponíveis nesta área.',
            'Para consultar seus próprios agendamentos, acesse o Portal do Cliente.',
          ],
        };
      }

      const query = normalizePortugueseText(promptText);
      const matches = clients.filter((c) => {
        const nameNorm = normalizePortugueseText(c.name);
        const tierNorm = normalizePortugueseText(c.tier);
        return (
          nameNorm.includes(query) ||
          tierNorm.includes(query) ||
          query.includes('cliente') ||
          query.includes('vip')
        );
      });
      const list = (matches.length > 0 ? matches : clients).slice(0, 3);
      return {
        intent,
        area,
        text: `Base de clientes (${clients.length} registros):`,
        blocks: [`Exibindo ${list.length} cliente(s) correspondente(s) à consulta:`],
        cards: list.map((c) => ({
          kind: 'Info',
          label: `${c.name} · ${c.tier}`,
          value: `R$ ${c.totalSpent.toLocaleString('pt-BR')}`,
          detail: `Pref: ${c.preferredProfessional} · ${c.phone}`,
          image: c.avatar,
        })),
      };
    }

    case 'stock': {
      if (mode !== 'admin') {
        const homeCareProducts = vitrineItems.filter((v) => v.kind === 'Produto').slice(0, 2);
        return {
          intent: 'products',
          area: 'fotos-produtos',
          text: 'Confira nossa seleção de produtos Home Care disponíveis na vitrine.',
          blocks: ['Separamos os produtos disponíveis para consulta pública:'],
          cards: homeCareProducts.map(mapVitrineItemToCard),
          showMoreKind: 'Produto',
          totalMatchingCount: vitrineItems.filter((v) => v.kind === 'Produto').length,
        };
      }

      const norm = normalizePortugueseText(promptText);
      const attentionItems = stockItems.filter((s) => s.status !== 'Adequado');
      const list = (norm.includes('baixo') || norm.includes('atencao')
        ? attentionItems
        : stockItems
      ).slice(0, 4);

      return {
        intent,
        area,
        text: 'Resumo do estoque atual do salão:',
        blocks: [`Listando ${list.length} item(ns) do controle de estoque:`],
        cards: list.map((s) => ({
          kind: 'Info',
          label: s.name,
          value: `${s.quantity} ${s.unit}`,
          detail: `${s.category} · ${s.status} (mín. ${s.minAlert})`,
        })),
      };
    }

    case 'beauty-tips': {
      return {
        intent,
        area,
        text: 'Cuidados recomendados pela equipe do Salão da Lili:',
        blocks: ['Aqui estão 3 cuidados práticos para manter brilho e saúde dos fios:'],
        cards: DEMO_BEAUTY_TIPS.map((tip) => ({
          kind: 'Info',
          label: tip.title,
          value: 'Dica',
          detail: tip.detail,
        })),
      };
    }

    default: {
      const norm = normalizePortugueseText(promptText);
      const isGreeting = /\b(oi|ola|bom dia|boa tarde|boa noite|tudo bem|obrigada|obrigado|valeu)\b/.test(
        norm
      );

      return {
        intent: 'general',
        area: 'duvidas',
        text: isGreeting
          ? 'Olá! Tudo ótimo por aqui no Salão da Lili.'
          : 'Posso ajudar com informações sobre o Salão da Lili.',
        blocks: isGreeting
          ? [
              'Olá! Que prazer atender você no Salão da Lili.',
              'Me diga se você procura algum produto Home Care, valores de serviços ou horários disponíveis.',
            ]
          : [
              'Atendemos de segunda a sábado com serviços de cabelo, estética facial e manicure spa.',
              'Se quiser, pergunte sobre produtos da vitrine, serviços ou horários disponíveis.',
            ],
      };
    }
  }
}
