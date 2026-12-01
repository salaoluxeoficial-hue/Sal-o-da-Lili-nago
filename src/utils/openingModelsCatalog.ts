export type OpeningModelCategory =
  | 'Partículas & Fitas'
  | 'Brasão & Luz'
  | 'Flores & Pétalas'
  | 'Cristais'
  | 'Luxo Minimalista'
  | 'Beleza & Estética'
  | 'Marca Cinematográfica'
  | 'Modernos';

export interface OpeningModelMeta {
  id: number;
  code: string;
  name: string;
  category: OpeningModelCategory;
  tagline: string;
  description: string;
  accentHex: string;
  secondaryHex: string;
  silhouette:
    | 'ribbons'
    | 'cascade'
    | 'helix'
    | 'vortex'
    | 'crest'
    | 'seal'
    | 'artdeco'
    | 'lunisolar'
    | 'lotus'
    | 'petals'
    | 'rose'
    | 'orchid'
    | 'prism'
    | 'constellation'
    | 'kaleidoscope'
    | 'aurora'
    | 'solitaire'
    | 'monolith'
    | 'eclipse'
    | 'pendulum'
    | 'mirror'
    | 'elixir'
    | 'silk'
    | 'pearls'
    | 'runway'
    | 'archway'
    | 'flare'
    | 'liquid'
    | 'waves'
    | 'galaxy';
}

export const OPENING_MODEL_CATEGORIES: Array<'Todos' | OpeningModelCategory> = [
  'Todos',
  'Partículas & Fitas',
  'Brasão & Luz',
  'Flores & Pétalas',
  'Cristais',
  'Luxo Minimalista',
  'Beleza & Estética',
  'Marca Cinematográfica',
  'Modernos',
];

export const OPENING_MODELS_CATALOG: OpeningModelMeta[] = [
  {
    id: 1,
    code: '01',
    name: 'Fitas Champagne & Estrela Imperial',
    category: 'Partículas & Fitas',
    tagline: 'Original Salão da Lili',
    description:
      'Três fitas luminosas champagne e ouro em espiral convergindo para a formação progressiva da estrela de quatro pontas e coroa.',
    accentHex: '#e5c484',
    secondaryHex: '#f8e5be',
    silhouette: 'ribbons',
  },
  {
    id: 2,
    code: '02',
    name: 'Cascata de Pó de Ouro',
    category: 'Partículas & Fitas',
    tagline: 'Chuva áurea em anéis solares',
    description:
      'Partículas douradas em queda gravitacional condensam em três anéis concêntricos horizontais com câmera em mergulho vertical.',
    accentHex: '#f3d08a',
    secondaryHex: '#b68635',
    silhouette: 'cascade',
  },
  {
    id: 3,
    code: '03',
    name: 'Hélice Dupla Couture',
    category: 'Partículas & Fitas',
    tagline: 'Espiral entrelaçada de alta costura',
    description:
      'Duas fitas helicoidais em ouro quente e champagne que se desenrolam em torno de micro-diamantes orbitais.',
    accentHex: '#e5c484',
    secondaryHex: '#ffecc7',
    silhouette: 'helix',
  },
  {
    id: 4,
    code: '04',
    name: 'Vórtice Solar Champagne',
    category: 'Partículas & Fitas',
    tagline: 'Turbilhão estelar irradiante',
    description:
      'Vórtice cônico de centelhas luminosas que colapsa no centro liberando oito feixes prismáticos em leque.',
    accentHex: '#f7dfa8',
    secondaryHex: '#c99c4a',
    silhouette: 'vortex',
  },
  {
    id: 5,
    code: '05',
    name: 'Brasão Imperial da Coroa',
    category: 'Brasão & Luz',
    tagline: 'Escudo heráldico sob holofotes',
    description:
      'Brasão biselado em ouro escovado com coroa trifoliada no topo e dois fachos volumétricos cruzados em movimento.',
    accentHex: '#e5c484',
    secondaryHex: '#9d7229',
    silhouette: 'crest',
  },
  {
    id: 6,
    code: '06',
    name: 'Selo Real em Ouro Escovado',
    category: 'Brasão & Luz',
    tagline: 'Medalhão cinzelado com monograma',
    description:
      'Medalhão clássico de aro dentado em rotação majestosa com monograma tridimensional sob iluminação rasante.',
    accentHex: '#edd093',
    secondaryHex: '#8d6624',
    silhouette: 'seal',
  },
  {
    id: 7,
    code: '07',
    name: 'Escudo Art Déco Diamantado',
    category: 'Brasão & Luz',
    tagline: 'Arquitetura geométrica dourada',
    description:
      'Pórticos escalonados em simetria Art Déco que se abrem lateralmente revelando um losango central facetado.',
    accentHex: '#e5c484',
    secondaryHex: '#f5e1b8',
    silhouette: 'artdeco',
  },
  {
    id: 8,
    code: '08',
    name: 'Medalhão Lunisolar',
    category: 'Brasão & Luz',
    tagline: 'Arcos crescentes em eclipse real',
    description:
      'Dois arcos crescentes contrarrotativos em ouro quente e champagne pálido que se alinham em halo radiante.',
    accentHex: '#f4d9a0',
    secondaryHex: '#d4af37',
    silhouette: 'lunisolar',
  },
  {
    id: 9,
    code: '09',
    name: 'Lótus Champagne Desabrochando',
    category: 'Flores & Pétalas',
    tagline: 'Flor 3D multicamadas em abertura',
    description:
      'Dezesseis pétalas esculpidas em duas coroas que desabrocham lentamente liberando pólen luminoso dourado.',
    accentHex: '#f2d3b3',
    secondaryHex: '#e5c484',
    silhouette: 'lotus',
  },
  {
    id: 10,
    code: '10',
    name: 'Chuva de Pétalas de Seda',
    category: 'Flores & Pétalas',
    tagline: 'Pétalas suspensas sob feixe quente',
    description:
      'Dezenas de pétalas tridimensionais flutuando em cadência aerodinâmica através de uma auréola dourada.',
    accentHex: '#efd0be',
    secondaryHex: '#e5c484',
    silhouette: 'petals',
  },
  {
    id: 11,
    code: '11',
    name: 'Rosa Dourada em Espiral',
    category: 'Flores & Pétalas',
    tagline: 'Filotaxia áurea em rosê champagne',
    description:
      'Pétalas em espiral matemática girando suavemente com reflexos metálicos rosê e champagne acetinado.',
    accentHex: '#e8b89a',
    secondaryHex: '#e5c484',
    silhouette: 'rose',
  },
  {
    id: 12,
    code: '12',
    name: 'Jardim Etéreo de Orquídeas',
    category: 'Flores & Pétalas',
    tagline: 'Orquídea escultórica & gotas de orvalho',
    description:
      'Orquídea 3D assimétrica em ouro acetinado flutuando com brisa suave e micropartículas de orvalho brilhante.',
    accentHex: '#f5dfc7',
    secondaryHex: '#d9b16d',
    silhouette: 'orchid',
  },
  {
    id: 13,
    code: '13',
    name: 'Prisma de Cristal Facetado',
    category: 'Cristais',
    tagline: 'Refração prismática em catedral de luz',
    description:
      'Cristal hexagonal alongado com engaste dourado girando enquanto emite raios prismáticos rotativos.',
    accentHex: '#fff0d1',
    secondaryHex: '#e5c484',
    silhouette: 'prism',
  },
  {
    id: 14,
    code: '14',
    name: 'Constelação de Diamantes',
    category: 'Cristais',
    tagline: 'Lapidações conectadas por fios de ouro',
    description:
      'Dezoito diamantes lapidados emergem em profundidade e se conectam por linhas áureas desenhando uma constelação.',
    accentHex: '#fff5df',
    secondaryHex: '#d8b46e',
    silhouette: 'constellation',
  },
  {
    id: 15,
    code: '15',
    name: 'Caleidoscópio Áureo',
    category: 'Cristais',
    tagline: 'Mandala de espelhos prismáticos',
    description:
      'Doze prismas radiais em simetria de mandala abrindo como pétalas de cristal sob reflexos alternados.',
    accentHex: '#f7e1b5',
    secondaryHex: '#b88b3d',
    silhouette: 'kaleidoscope',
  },
  {
    id: 16,
    code: '16',
    name: 'Aurora de Quartzo & Ouro',
    category: 'Cristais',
    tagline: 'Véu luminoso sobre cristais suspensos',
    description:
      'Ondas translúcidas em degradê champagne e quartzo percorrendo pilares cristalinos em gravidade zero.',
    accentHex: '#f2d3c4',
    secondaryHex: '#e5c484',
    silhouette: 'aurora',
  },
  {
    id: 17,
    code: '17',
    name: 'Anel Solitário de Alta Joalheria',
    category: 'Luxo Minimalista',
    tagline: 'Pureza escultórica em ouro 18k',
    description:
      'Aro solitário espesso com gema central lapidada emergindo do preto absoluto com brilho especular contínuo.',
    accentHex: '#e5c484',
    secondaryHex: '#fff4dc',
    silhouette: 'solitaire',
  },
  {
    id: 18,
    code: '18',
    name: 'Monólito Ônix & Fio de Ouro',
    category: 'Luxo Minimalista',
    tagline: 'Minimalismo arquitetônico negro',
    description:
      'Placa vertical em ônix escuro fosco contornada por moldura fina dourada e feixe rasante minimalista.',
    accentHex: '#e5c484',
    secondaryHex: '#4f4024',
    silhouette: 'monolith',
  },
  {
    id: 19,
    code: '19',
    name: 'Eclipse Dourado Minimalista',
    category: 'Luxo Minimalista',
    tagline: 'Anel solar em alinhamento perfeito',
    description:
      'Esfera negra desliza diante de um disco champagne incandescente formando um eclipse dourado preciso.',
    accentHex: '#f6d896',
    secondaryHex: '#b88934',
    silhouette: 'eclipse',
  },
  {
    id: 20,
    code: '20',
    name: 'Pêndulo Cinético de Precisão',
    category: 'Luxo Minimalista',
    tagline: 'Cadência harmônica em arcos de ouro',
    description:
      'Anéis dourados suspensos em oscilação senoidal defasada que convergem para o eixo central da marca.',
    accentHex: '#e5c484',
    secondaryHex: '#d3af6b',
    silhouette: 'pendulum',
  },
  {
    id: 21,
    code: '21',
    name: 'Espelho Veneziano Luminoso',
    category: 'Beleza & Estética',
    tagline: 'Camarim haute couture em vidro escuro',
    description:
      'Moldura oval dourada com pontos de luz perolados acendendo em sequência ao redor de um espelho escuro.',
    accentHex: '#f8e6c2',
    secondaryHex: '#cfa45a',
    silhouette: 'mirror',
  },
  {
    id: 22,
    code: '22',
    name: 'Frasco de Elixir & Névoa Dourada',
    category: 'Beleza & Estética',
    tagline: 'Alta perfumaria e essência áurea',
    description:
      'Frasco escultórico facetado com colarinho dourado liberando uma nuvem ascendente de névoa luminosa.',
    accentHex: '#efd196',
    secondaryHex: '#b7893b',
    silhouette: 'elixir',
  },
  {
    id: 23,
    code: '23',
    name: 'Fios de Seda Capilar',
    category: 'Beleza & Estética',
    tagline: 'Ondas acetinadas em brilho líquido',
    description:
      'Nove mechas tridimensionais ondulantes em shader acetinado simulando movimento sedoso sob luz de estúdio.',
    accentHex: '#f3d8a3',
    secondaryHex: '#c89b49',
    silhouette: 'silk',
  },
  {
    id: 24,
    code: '24',
    name: 'Pérolas & Gota de Sérum',
    category: 'Beleza & Estética',
    tagline: 'Nacarado orbital & elixir central',
    description:
      'Anel orbital de pérolas nacaradas circulando uma gota dourada perfeita em levitação central.',
    accentHex: '#f9efe2',
    secondaryHex: '#e5c484',
    silhouette: 'pearls',
  },
  {
    id: 25,
    code: '25',
    name: 'Cortina de Luz de Passarela',
    category: 'Marca Cinematográfica',
    tagline: 'Estreia haute couture com refletores',
    description:
      'Feixes verticais estriados abrem do centro para as laterais sobre piso espelhado antes da entrada da marca.',
    accentHex: '#ffe8b8',
    secondaryHex: '#c89844',
    silhouette: 'runway',
  },
  {
    id: 26,
    code: '26',
    name: 'Portal Arquitetônico em Arcos',
    category: 'Marca Cinematográfica',
    tagline: 'Travelling por galeria de arcos dourados',
    description:
      'Sete arcos ogivais em perspectiva iluminam-se em sequência enquanto a câmera avança até o núcleo.',
    accentHex: '#e5c484',
    secondaryHex: '#9d742c',
    silhouette: 'archway',
  },
  {
    id: 27,
    code: '27',
    name: 'Clarão de Cinema & Íris Áurea',
    category: 'Marca Cinematográfica',
    tagline: 'Lente anamórfica e diafragma dourado',
    description:
      'Anéis mecânicos em íris abrem sincronizados com um clarão horizontal anamórfico champagne e ouro.',
    accentHex: '#fff0cc',
    secondaryHex: '#d4a34a',
    silhouette: 'flare',
  },
  {
    id: 28,
    code: '28',
    name: 'Escultura Líquida de Ouro',
    category: 'Modernos',
    tagline: 'Fluidez metálica em gravidade zero',
    description:
      'Nó escultórico contínuo em ouro líquido espelhado girando em torno de micro-satélites luminosos.',
    accentHex: '#f0ce8b',
    secondaryHex: '#b38230',
    silhouette: 'liquid',
  },
  {
    id: 29,
    code: '29',
    name: 'Ondas Paramétricas Champagne',
    category: 'Modernos',
    tagline: 'Galeria cinética de arcos elípticos',
    description:
      'Quatorze elipses metálicas inclinadas em rotação defasada criando uma onda tridimensional fluida.',
    accentHex: '#e5c484',
    secondaryHex: '#f7e5c0',
    silhouette: 'waves',
  },
  {
    id: 30,
    code: '30',
    name: 'Órbita Galáctica Salão da Lili',
    category: 'Modernos',
    tagline: 'Constelação orbital em anéis cruzados',
    description:
      'Núcleo solar dourado cercado por três anéis inclinados de poeira estelar e luas de cristal.',
    accentHex: '#ffe6b0',
    secondaryHex: '#c99b44',
    silhouette: 'galaxy',
  },
];

export function getOpeningModelById(modelId?: number | null): OpeningModelMeta {
  const numeric = Number(modelId);
  if (Number.isFinite(numeric) && numeric >= 1 && numeric <= 30) {
    return (
      OPENING_MODELS_CATALOG.find((m) => m.id === Math.trunc(numeric)) ??
      OPENING_MODELS_CATALOG[0]
    );
  }
  return OPENING_MODELS_CATALOG[0];
}
