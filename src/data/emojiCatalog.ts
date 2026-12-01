export type EmojiCategoryId =
  | 'recentes'
  | 'favoritos'
  | 'carinhas'
  | 'pessoas'
  | 'coracoes'
  | 'beleza'
  | 'cabelos'
  | 'natureza'
  | 'comidas'
  | 'viagens'
  | 'atividades'
  | 'objetos'
  | 'simbolos';

export interface EmojiEntry {
  char: string;
  name: string;
  keywords: string;
  category: Exclude<EmojiCategoryId, 'recentes' | 'favoritos'>;
  supportsSkinTone?: boolean;
}

export interface EmojiCategoryMeta {
  id: EmojiCategoryId;
  label: string;
  shortLabel: string;
}

export interface SkinToneOption {
  id: string;
  label: string;
  modifier: string;
  swatchColor: string;
}

export type StickerCategoryId =
  | 'beleza'
  | 'cabelos-tratamentos'
  | 'unhas-maquiagem'
  | 'coracoes-carinho'
  | 'exclusivas-bella';

export interface StickerCategoryMeta {
  id: StickerCategoryId;
  label: string;
  description: string;
}

export interface StickerItem {
  id: string;
  title: string;
  category: StickerCategoryId;
  imageUrl: string;
  active: boolean;
}

export const SKIN_TONE_OPTIONS: SkinToneOption[] = [
  { id: 'default', label: 'Tom padrão', modifier: '', swatchColor: '#fbbf24' },
  { id: 'light', label: 'Tom claro', modifier: '\u{1F3FB}', swatchColor: '#f7d7c4' },
  { id: 'medium-light', label: 'Tom médio-claro', modifier: '\u{1F3FC}', swatchColor: '#e0b695' },
  { id: 'medium', label: 'Tom médio', modifier: '\u{1F3FD}', swatchColor: '#c68b59' },
  { id: 'medium-dark', label: 'Tom médio-escuro', modifier: '\u{1F3FE}', swatchColor: '#9c6137' },
  { id: 'dark', label: 'Tom escuro', modifier: '\u{1F3FF}', swatchColor: '#5c3824' },
];

export const EMOJI_CATEGORIES: EmojiCategoryMeta[] = [
  { id: 'recentes', label: 'Recentes', shortLabel: 'Recentes' },
  { id: 'favoritos', label: 'Favoritos', shortLabel: 'Favoritos' },
  { id: 'carinhas', label: 'Carinhas e emoções', shortLabel: 'Carinhas' },
  { id: 'pessoas', label: 'Pessoas e gestos', shortLabel: 'Gestos' },
  { id: 'coracoes', label: 'Corações e amor', shortLabel: 'Amor' },
  { id: 'beleza', label: 'Beleza e autocuidado', shortLabel: 'Beleza' },
  { id: 'cabelos', label: 'Cabelos e maquiagem', shortLabel: 'Cabelos' },
  { id: 'natureza', label: 'Animais e natureza', shortLabel: 'Natureza' },
  { id: 'comidas', label: 'Comidas e bebidas', shortLabel: 'Comidas' },
  { id: 'viagens', label: 'Viagens e lugares', shortLabel: 'Viagens' },
  { id: 'atividades', label: 'Atividades e esportes', shortLabel: 'Atividades' },
  { id: 'objetos', label: 'Objetos', shortLabel: 'Objetos' },
  { id: 'simbolos', label: 'Símbolos e bandeiras', shortLabel: 'Símbolos' },
];

export const STICKER_CATEGORIES: StickerCategoryMeta[] = [
  {
    id: 'beleza',
    label: 'Beleza',
    description: 'Figurinhas de estética, spa e momentos de autocuidado.',
  },
  {
    id: 'cabelos-tratamentos',
    label: 'Cabelos e tratamentos',
    description: 'Hidratação, mechas, escova e rituais capilares.',
  },
  {
    id: 'unhas-maquiagem',
    label: 'Unhas e maquiagem',
    description: 'Manicure, esmaltação, batom e produção social.',
  },
  {
    id: 'coracoes-carinho',
    label: 'Corações e mensagens carinhosas',
    description: 'Agradecimento, boas-vindas e carinho com a cliente.',
  },
  {
    id: 'exclusivas-bella',
    label: 'Exclusivas da Bella',
    description: 'Coleção exclusiva Salão da Lili assinada pela Bella.',
  },
];

export const GIF_FUTURE_CATEGORIES = [
  { id: 'reacoes', label: 'Reações', hint: 'Aplausos, sorrisos e expressões' },
  { id: 'beleza', label: 'Beleza & Glamour', hint: 'Brilho, espelho e cuidados' },
  { id: 'agradecimento', label: 'Agradecimento', hint: 'Mensagens de carinho e gratidão' },
  { id: 'celebracao', label: 'Celebração', hint: 'Datas especiais e conquistas' },
];

export function applySkinTone(emoji: string, modifier: string): string {
  if (!modifier) return emoji;
  const codePoints = Array.from(emoji);
  const zwjIndex = codePoints.indexOf('\u200D');
  if (zwjIndex > 0) {
    const base = codePoints.slice(0, zwjIndex);
    if (base[base.length - 1] === '\uFE0F') {
      base.pop();
    }
    return `${base.join('')}${modifier}${codePoints.slice(zwjIndex).join('')}`;
  }
  const clean =
    codePoints[codePoints.length - 1] === '\uFE0F'
      ? codePoints.slice(0, -1).join('')
      : emoji;
  return `${clean}${modifier}`;
}

export const EMOJI_CATALOG: EmojiEntry[] = [
  // Carinhas e emoções
  { char: '😊', name: 'Sorriso gentil', keywords: 'feliz sorriso carinha alegre simpatica smile', category: 'carinhas' },
  { char: '🥰', name: 'Sorriso com corações', keywords: 'amor carinho apaixonada fofa coracoes love', category: 'carinhas' },
  { char: '😍', name: 'Olhos de coração', keywords: 'apaixonado encantada amei lindo perfeito heart eyes', category: 'carinhas' },
  { char: '🤩', name: 'Olhos brilhantes', keywords: 'incrivel estrela maravilha brilho uau star', category: 'carinhas' },
  { char: '😘', name: 'Beijinho', keywords: 'beijo carinho amor tchau kiss', category: 'carinhas' },
  { char: '😁', name: 'Sorriso radiante', keywords: 'alegre dentes feliz animada grin', category: 'carinhas' },
  { char: '😂', name: 'Rindo muito', keywords: 'riso gargalhada engracado kkk haha laugh', category: 'carinhas' },
  { char: '🤣', name: 'Rolando de rir', keywords: 'gargalhada humor riso rofl', category: 'carinhas' },
  { char: '😉', name: 'Piscadinha', keywords: 'piscada cumplicidade charme wink', category: 'carinhas' },
  { char: '😌', name: 'Aliviada e serena', keywords: 'calma paz relaxada spa alivio calm', category: 'carinhas' },
  { char: '🥳', name: 'Comemorando', keywords: 'festa aniversario parabens celebracao party', category: 'carinhas' },
  { char: '🤗', name: 'Abraço carinhoso', keywords: 'abraco acolhimento carinho hug', category: 'carinhas' },
  { char: '🥹', name: 'Emocionada', keywords: 'emocao gratidao lagrima fofa touched', category: 'carinhas' },
  { char: '😇', name: 'Anjinho', keywords: 'doce anjo inocente angel', category: 'carinhas' },
  { char: '😎', name: 'Estilosa de óculos', keywords: 'estilo oculos sol poderosa cool', category: 'carinhas' },
  { char: '🤔', name: 'Pensativa', keywords: 'duvida pensando escolha hmm thinking', category: 'carinhas' },
  { char: '😮', name: 'Surpresa', keywords: 'uau surpresa admirada wow', category: 'carinhas' },
  { char: '🥺', name: 'Olhar doce', keywords: 'por favor fofa pedido cute', category: 'carinhas' },
  { char: '😢', name: 'Triste', keywords: 'triste choro chateada sad', category: 'carinhas' },
  { char: '😅', name: 'Sorriso nervoso', keywords: 'ufa alivio riso suor', category: 'carinhas' },

  // Pessoas e gestos
  { char: '👋', name: 'Acenando', keywords: 'oi ola tchau aceno bem vinda wave', category: 'pessoas', supportsSkinTone: true },
  { char: '🙏', name: 'Gratidão', keywords: 'obrigada por favor gratidao amem namaste', category: 'pessoas', supportsSkinTone: true },
  { char: '👏', name: 'Palmas', keywords: 'parabens aplausos bravo otimo clap', category: 'pessoas', supportsSkinTone: true },
  { char: '🙌', name: 'Mãos para cima', keywords: 'comemoracao oba viva celebracao', category: 'pessoas', supportsSkinTone: true },
  { char: '👍', name: 'Joinha', keywords: 'ok concordo combinado sim positivo like', category: 'pessoas', supportsSkinTone: true },
  { char: '👌', name: 'Perfeito', keywords: 'perfeito ok certinho show', category: 'pessoas', supportsSkinTone: true },
  { char: '✌️', name: 'Paz e amor', keywords: 'paz vitoria dois dedos peace', category: 'pessoas', supportsSkinTone: true },
  { char: '🫶', name: 'Mãos de coração', keywords: 'coracao maos amor carinho gratidao', category: 'pessoas', supportsSkinTone: true },
  { char: '🤝', name: 'Aperto de mãos', keywords: 'acordo parceria combinado fechado', category: 'pessoas', supportsSkinTone: true },
  { char: '🤞', name: 'Dedos cruzados', keywords: 'sorte torcendo tomara', category: 'pessoas', supportsSkinTone: true },
  { char: '💁‍♀️', name: 'Atendente simpática', keywords: 'recepcao atendimento ajuda dica diva', category: 'pessoas', supportsSkinTone: true },
  { char: '🙋‍♀️', name: 'Levantando a mão', keywords: 'eu quero duvida pergunta oi', category: 'pessoas', supportsSkinTone: true },
  { char: '💃', name: 'Dançando', keywords: 'festa alegria elegante noite', category: 'pessoas', supportsSkinTone: true },
  { char: '👩‍💼', name: 'Profissional', keywords: 'especialista gestora trabalho equipe', category: 'pessoas', supportsSkinTone: true },
  { char: '💪', name: 'Força', keywords: 'forca energia foco vamos', category: 'pessoas', supportsSkinTone: true },
  { char: '☝️', name: 'Atenção', keywords: 'dica importante lembrete um', category: 'pessoas', supportsSkinTone: true },

  // Corações e amor
  { char: '❤️', name: 'Coração vermelho', keywords: 'amor coracao paixao carinho heart', category: 'coracoes' },
  { char: '💛', name: 'Coração dourado', keywords: 'dourado ouro brilho carinho amizade', category: 'coracoes' },
  { char: '🤍', name: 'Coração branco', keywords: 'paz leveza pureza branco', category: 'coracoes' },
  { char: '🩷', name: 'Coração rosa', keywords: 'rosa delicado amor feminino pink', category: 'coracoes' },
  { char: '🖤', name: 'Coração preto', keywords: 'preto luxo elegante salao lili', category: 'coracoes' },
  { char: '💖', name: 'Coração brilhante', keywords: 'brilho glamour amor especial', category: 'coracoes' },
  { char: '💝', name: 'Coração com laço', keywords: 'presente mimo especial carinho', category: 'coracoes' },
  { char: '💕', name: 'Dois corações', keywords: 'carinho afeto amor duplo', category: 'coracoes' },
  { char: '💓', name: 'Coração batendo', keywords: 'emocao amor vibrando', category: 'coracoes' },
  { char: '💗', name: 'Coração crescente', keywords: 'amor carinho crescendo', category: 'coracoes' },
  { char: '💘', name: 'Coração flechado', keywords: 'apaixonada cupido amor', category: 'coracoes' },
  { char: '💞', name: 'Corações girando', keywords: 'encanto sintonia amor', category: 'coracoes' },
  { char: '💋', name: 'Marca de beijo', keywords: 'batom beijo charme labios', category: 'coracoes' },
  { char: '💌', name: 'Carta de carinho', keywords: 'convite recado mimo mensagem', category: 'coracoes' },
  { char: '🫂', name: 'Abraço', keywords: 'abraco acolhimento apoio', category: 'coracoes' },

  // Beleza e autocuidado
  { char: '✨', name: 'Brilhos', keywords: 'brilho glamour iluminado magia luxo sparkles', category: 'beleza' },
  { char: '💆‍♀️', name: 'Massagem relaxante', keywords: 'spa relaxamento massagem facial autocuidado', category: 'beleza', supportsSkinTone: true },
  { char: '🧖‍♀️', name: 'Spa e vapor', keywords: 'spa toalha skincare banho ritual', category: 'beleza', supportsSkinTone: true },
  { char: '🫧', name: 'Bolhas suaves', keywords: 'limpeza espuma banho hidratacao pele', category: 'beleza' },
  { char: '🧴', name: 'Frasco de creme', keywords: 'hidratante protetor creme home care shampoo', category: 'beleza' },
  { char: '🧼', name: 'Sabonete', keywords: 'limpeza facial pele cuidado', category: 'beleza' },
  { char: '🕯️', name: 'Vela aromática', keywords: 'aroma relaxamento spa ambiente aconchego', category: 'beleza' },
  { char: '🪷', name: 'Flor de lótus', keywords: 'bem estar equilibrio serenidade spa', category: 'beleza' },
  { char: '💎', name: 'Diamante', keywords: 'luxo joia vip premium exclusividade', category: 'beleza' },
  { char: '👑', name: 'Coroa', keywords: 'rainha vip especial destaque', category: 'beleza' },
  { char: '🪞', name: 'Espelho', keywords: 'espelho visual resultado beleza', category: 'beleza' },
  { char: '🛁', name: 'Banho relaxante', keywords: 'spa descanso autocuidado', category: 'beleza' },
  { char: '🧘‍♀️', name: 'Bem-estar', keywords: 'equilibrio calma paz autocuidado', category: 'beleza', supportsSkinTone: true },
  { char: '🌟', name: 'Estrela brilhante', keywords: 'destaque favorito qualidade vip', category: 'beleza' },

  // Cabelos e maquiagem
  { char: '💇‍♀️', name: 'Corte de cabelo', keywords: 'cabelo corte salao cabeleireira escova', category: 'cabelos', supportsSkinTone: true },
  { char: '💅', name: 'Esmalte nas unhas', keywords: 'unha unhas manicure pedicure esmalte gel nail', category: 'cabelos', supportsSkinTone: true },
  { char: '💄', name: 'Batom', keywords: 'maquiagem batom make boca labios makeup', category: 'cabelos' },
  { char: '✂️', name: 'Tesoura', keywords: 'corte cabelo franja aparo', category: 'cabelos' },
  { char: '🪮', name: 'Pente', keywords: 'cabelo pentear desembaracar finalizacao', category: 'cabelos' },
  { char: '👱‍♀️', name: 'Cabelo loiro', keywords: 'loiro mechas luzes platinado', category: 'cabelos', supportsSkinTone: true },
  { char: '👩‍🦰', name: 'Cabelo ruivo', keywords: 'ruivo coloracao acobreado tintura', category: 'cabelos', supportsSkinTone: true },
  { char: '👩‍🦱', name: 'Cabelo cacheado', keywords: 'cachos cacheado ondulado definicao', category: 'cabelos', supportsSkinTone: true },
  { char: '👸', name: 'Produção de festa', keywords: 'noiva penteado festa princesa', category: 'cabelos', supportsSkinTone: true },
  { char: '👁️', name: 'Cílios e olhar', keywords: 'cilios sobrancelha delineado olhar', category: 'cabelos' },
  { char: '🖌️', name: 'Pincel', keywords: 'pincel maquiagem coloracao aplicacao', category: 'cabelos' },
  { char: '🎀', name: 'Laço delicado', keywords: 'penteado laco presente delicado', category: 'cabelos' },
  { char: '👠', name: 'Salto elegante', keywords: 'festa evento look producao', category: 'cabelos' },
  { char: '👗', name: 'Vestido de festa', keywords: 'evento madrinha formatura noiva', category: 'cabelos' },

  // Animais e natureza
  { char: '🌸', name: 'Flor de cerejeira', keywords: 'flor primavera delicada rosa sakura', category: 'natureza' },
  { char: '🌹', name: 'Rosa vermelha', keywords: 'rosa flor romance perfume', category: 'natureza' },
  { char: '🌺', name: 'Hibisco', keywords: 'flor tropical beleza oleo', category: 'natureza' },
  { char: '🌻', name: 'Girassol', keywords: 'sol alegria flor energia', category: 'natureza' },
  { char: '🌷', name: 'Tulipa', keywords: 'flor elegante presente', category: 'natureza' },
  { char: '💐', name: 'Buquê', keywords: 'flores presente noiva parabens', category: 'natureza' },
  { char: '🌿', name: 'Ervas botânicas', keywords: 'natural botanico organico vegano folha', category: 'natureza' },
  { char: '🦋', name: 'Borboleta', keywords: 'transformacao leveza renovacao', category: 'natureza' },
  { char: '🐝', name: 'Abelha', keywords: 'mel nutricao propolis', category: 'natureza' },
  { char: '☀️', name: 'Sol', keywords: 'dia bom dia verao luz', category: 'natureza' },
  { char: '🌙', name: 'Lua crescente', keywords: 'noite boa noite calma', category: 'natureza' },
  { char: '🌈', name: 'Arco-íris', keywords: 'cores alegria diversidade', category: 'natureza' },
  { char: '🐱', name: 'Gatinho', keywords: 'gato pet fofo animal', category: 'natureza' },
  { char: '🐶', name: 'Cachorrinho', keywords: 'cachorro pet fofo amigo', category: 'natureza' },

  // Comidas e bebidas
  { char: '☕', name: 'Café quentinho', keywords: 'cafe espresso recepcao pausa manha', category: 'comidas' },
  { char: '🍵', name: 'Chá relaxante', keywords: 'cha verde ervas spa calma', category: 'comidas' },
  { char: '🥂', name: 'Taças brindando', keywords: 'champanhe brinde festa celebracao vip', category: 'comidas' },
  { char: '🍾', name: 'Espumante', keywords: 'champanhe celebracao novidade', category: 'comidas' },
  { char: '🍓', name: 'Morango', keywords: 'fruta doce vermelho vitamina', category: 'comidas' },
  { char: '🥑', name: 'Abacate', keywords: 'nutricao mascara natural oleo', category: 'comidas' },
  { char: '🥥', name: 'Coco', keywords: 'oleo de coco hidratacao nutricao', category: 'comidas' },
  { char: '🍯', name: 'Mel', keywords: 'mel hidratacao brilho doce', category: 'comidas' },
  { char: '🍫', name: 'Chocolate', keywords: 'mimo doce chocolate bombon', category: 'comidas' },
  { char: '🧁', name: 'Cupcake', keywords: 'doce aniversario mimo festa', category: 'comidas' },
  { char: '🍰', name: 'Fatia de bolo', keywords: 'aniversario festa parabens bolo', category: 'comidas' },
  { char: '🥐', name: 'Croissant', keywords: 'cafe da manha lanche recepcao', category: 'comidas' },

  // Viagens e lugares
  { char: '📍', name: 'Localização', keywords: 'endereco mapa local salao onde fica', category: 'viagens' },
  { char: '🗺️', name: 'Mapa', keywords: 'caminho rota endereco', category: 'viagens' },
  { char: '🚗', name: 'Carro', keywords: 'chegando estacionamento transito caminho', category: 'viagens' },
  { char: '✈️', name: 'Avião', keywords: 'viagem ferias embarque', category: 'viagens' },
  { char: '🏖️', name: 'Praia', keywords: 'sol mar ferias protecao solar', category: 'viagens' },
  { char: '🏙️', name: 'Cidade', keywords: 'jardins sao paulo centro urbano', category: 'viagens' },
  { char: '🏡', name: 'Casa', keywords: 'home care em casa conforto', category: 'viagens' },
  { char: '🏨', name: 'Salão e recepção', keywords: 'edificio espaco recepcao', category: 'viagens' },
  { char: '🚕', name: 'Táxi / App', keywords: 'transporte uber chegando', category: 'viagens' },
  { char: '🌅', name: 'Nascer do sol', keywords: 'manha viagem paisagem', category: 'viagens' },

  // Atividades e esportes
  { char: '🎉', name: 'Confete de festa', keywords: 'parabens festa comemoracao promocao', category: 'atividades' },
  { char: '🎊', name: 'Bola de confete', keywords: 'celebracao evento inauguracao', category: 'atividades' },
  { char: '🎁', name: 'Presente', keywords: 'mimo vale presente brinde kit', category: 'atividades' },
  { char: '🏆', name: 'Troféu', keywords: 'premio melhor destaque top', category: 'atividades' },
  { char: '🥇', name: 'Medalha ouro', keywords: 'ouro primeiro lugar excelencia', category: 'atividades' },
  { char: '🎵', name: 'Música', keywords: 'som ambiente playlist audio', category: 'atividades' },
  { char: '🎨', name: 'Paleta de cores', keywords: 'colorimetria cor mechas arte', category: 'atividades' },
  { char: '📸', name: 'Foto com flash', keywords: 'antes e depois foto resultado selfie', category: 'atividades' },
  { char: '🩰', name: 'Sapatilha', keywords: 'leveza danca movimento', category: 'atividades' },
  { char: '🎈', name: 'Balão', keywords: 'aniversario evento festa', category: 'atividades' },

  // Objetos
  { char: '📅', name: 'Calendário', keywords: 'agenda agendamento data horario marcar', category: 'objetos' },
  { char: '⏰', name: 'Despertador / Horário', keywords: 'hora pontualidade horario lembrete', category: 'objetos' },
  { char: '📱', name: 'Celular', keywords: 'whatsapp mensagem telefone contato', category: 'objetos' },
  { char: '💬', name: 'Balão de conversa', keywords: 'chat mensagem atendimento duvida', category: 'objetos' },
  { char: '🛍️', name: 'Sacola de compras', keywords: 'vitrine loja produto compra sacola', category: 'objetos' },
  { char: '💳', name: 'Cartão', keywords: 'pagamento credito debito pix', category: 'objetos' },
  { char: '💸', name: 'Pagamento', keywords: 'pix valor preco desconto', category: 'objetos' },
  { char: '📷', name: 'Câmera', keywords: 'foto referencia imagem anexo', category: 'objetos' },
  { char: '🎙️', name: 'Microfone', keywords: 'audio voz gravacao recado', category: 'objetos' },
  { char: '🔔', name: 'Sino', keywords: 'notificacao alerta aviso lembrete', category: 'objetos' },
  { char: '🔑', name: 'Chave', keywords: 'chave pix acesso seguranca', category: 'objetos' },
  { char: '📝', name: 'Bloco de notas', keywords: 'anotacao observacao ficha pedido', category: 'objetos' },

  // Símbolos e bandeiras
  { char: '✅', name: 'Confirmado', keywords: 'ok confirmado sim certo check aprovado', category: 'simbolos' },
  { char: '⭐', name: 'Estrela', keywords: 'favorito avaliacao nota 5 estrelas', category: 'simbolos' },
  { char: '💫', name: 'Estrela cadente', keywords: 'brilho encanto especial magia', category: 'simbolos' },
  { char: '🔥', name: 'Fogo / Tendência', keywords: 'tendencia incrivel sucesso novidade', category: 'simbolos' },
  { char: '💯', name: '100 pontos', keywords: 'perfeito cem por cento maximo', category: 'simbolos' },
  { char: '❗', name: 'Exclamação', keywords: 'atencao aviso importante', category: 'simbolos' },
  { char: '❓', name: 'Interrogação', keywords: 'duvida pergunta ajuda', category: 'simbolos' },
  { char: '➡️', name: 'Seta direita', keywords: 'proximo continuar seguir', category: 'simbolos' },
  { char: '♾️', name: 'Infinito', keywords: 'sempre continuo eterno', category: 'simbolos' },
  { char: '🇧🇷', name: 'Bandeira do Brasil', keywords: 'brasil brasileiro portugues br', category: 'simbolos' },
  { char: '🇵🇹', name: 'Bandeira de Portugal', keywords: 'portugal portugues pt', category: 'simbolos' },
  { char: '🇫🇷', name: 'Bandeira da França', keywords: 'franca paris beleza', category: 'simbolos' },
  { char: '🇮🇹', name: 'Bandeira da Itália', keywords: 'italia milao', category: 'simbolos' },
  { char: '🇺🇸', name: 'Bandeira dos EUA', keywords: 'eua estados unidos usa', category: 'simbolos' },
];
