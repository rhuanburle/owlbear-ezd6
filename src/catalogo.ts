// Catálogo de opções de personagem (livro básico e Mundo Devastado) com o que o
// app automatiza de cada uma. As descrições são resumos próprios, curtos: o texto
// completo está nos livros.

import type { Ficha } from "./ficha";

export type AcaoId =
  | "corpo" | "disparo" | "forca" | "agil" | "furtivo" | "social" | "saber"
  | "perceber" | "armadilha" | "natureza" | "oficio" | "dirigir" | "resistir" | "outro";

export const ACOES: { id: AcaoId; icone: string; nome: string; ataque?: boolean; md?: boolean }[] = [
  { id: "corpo", icone: "⚔️", nome: "Corpo a corpo", ataque: true },
  { id: "disparo", icone: "🏹", nome: "Disparo", ataque: true },
  { id: "forca", icone: "💪", nome: "Força" },
  { id: "agil", icone: "🤸", nome: "Agilidade" },
  { id: "furtivo", icone: "🥷", nome: "Furtividade" },
  { id: "social", icone: "💬", nome: "Conversa" },
  { id: "saber", icone: "📚", nome: "Conhecimento" },
  { id: "perceber", icone: "👁️", nome: "Percepção" },
  { id: "armadilha", icone: "🪤", nome: "Armadilhas" },
  { id: "natureza", icone: "🌿", nome: "Natureza" },
  { id: "oficio", icone: "🔧", nome: "Ofício" },
  { id: "dirigir", icone: "🚗", nome: "Dirigir", md: true },
  { id: "resistir", icone: "🧠", nome: "Resistir" },
  { id: "outro", icone: "🎲", nome: "Outra" },
];

export const acaoPorId = (id?: string) => ACOES.find((a) => a.id === id);

/** Trunfo de uma ação. Com `se`, só vale naquela situação: o jogador liga na hora. */
export interface TrunfoDe {
  acao: AcaoId;
  se?: string;
}

/** Quando a habilidade volta: por sessão, dia, cena, rodada, ou sem limite. */
export type Escopo = "sessao" | "dia" | "cena" | "rodada" | "livre";

export interface Habilidade {
  id: string;
  nome: string;
  desc: string;
  escopo: Escopo;
  /** O que o botão faz além de marcar o uso. */
  efeito?: "sofrer" | "barreira" | "karma2" | "rolar" | "karmaContra" | "escudo";
  /** Alvo do d6 quando `efeito` é "rolar"; sem ele, vale a dificuldade da mesa. */
  alvo?: number;
}

/** O que muda nas regras automatizadas. */
interface Fx {
  karmaPorFalha?: number;
  karmaSessao?: number;
  heroicosSessao?: number;
  /** Joga 2 dados e usa o maior na salvaguarda. */
  armadura2?: boolean;
  milagrosa2?: boolean;
  escudo2?: boolean;
  duroNaQueda?: boolean;
  truques?: boolean;
  compartilhaKarma?: boolean;
  vida?: number;
  /** Melhora a salvaguarda de armadura em N passos. */
  armadura?: number;
  suprimentosMax?: number;
  /** No lugar da armadura, evita o Golpe com N+. */
  precognicao?: number;
}

export interface Opcao {
  id: string;
  nome: string;
  desc: string;
  trunfos?: TrunfoDe[];
  habilidades?: Habilidade[];
  fx?: Fx;
  /** O Trunfo não soma com o que a Trilha já dá para a mesma ação. */
  naoAcumula?: boolean;
  /** Trilhas que não podem escolher esta inclinação. */
  proibidaPara?: string[];
  /** Como muda a chance de o inimigo acertar (o mestre vê ao escolher o alvo). */
  defesa?: string;
  /** Dá direito a uma mutação desta lista. */
  mutacao?: "fisica" | "mental";
}

export type ListaIncl = "basico" | "talento" | "fisica" | "mental" | "dna" | "bio";

export interface Trilha extends Opcao {
  vida: number;
  armadura: number;
  milagrosa: number;
  miasma?: number;
  escudo?: boolean;
  /** Listas de onde escolhe inclinações, com o mínimo de cada. */
  listas: { lista: ListaIncl; min: number }[];
  /** Quantas inclinações escolhe (no básico, a espécie define; aqui é o bônus). */
  qtd: number;
  traquejos?: Opcao[];
  circulo?: boolean;
  /** Escolhe uma ação qualquer para ter Trunfo. */
  escolheAcao?: boolean;
}

const t = (acao: AcaoId, se?: string): TrunfoDe => ({ acao, se });
const LUTA = [t("corpo"), t("disparo")];
const BASICO = [{ lista: "basico" as const, min: 0 }];

export const TRILHAS: Trilha[] = [
  { id: "brutamonte", nome: "Brutamonte", desc: "Muito resistente e forte. Pode se ferir para bater mais.", vida: 5, armadura: 6, milagrosa: 6, listas: BASICO, qtd: 0,
    trunfos: [t("corpo"), t("forca"), t("resistir", "magia")],
    habilidades: [{ id: "enfurecer", nome: "Enfurecer", desc: "Perca 1 Golpe para causar +1 Golpe em quem você acertou.", escopo: "livre", efeito: "sofrer" }] },
  { id: "conjurador", nome: "Conjurador(a)", desc: "Lança feitiços do Círculo que escolher.", vida: 3, armadura: 6, milagrosa: 6, listas: BASICO, qtd: 0, circulo: true,
    trunfos: [t("saber", "magia")],
    habilidades: [{ id: "barreira", nome: "Barreira Mística", desc: "Ação: absorve o próximo Golpe.", escopo: "livre", efeito: "barreira" },
      { id: "cajado", nome: "Cajado ou varinha", desc: "Projétil místico à distância: 1 dado contra a dificuldade, 1 Golpe, sem crítico.", escopo: "livre", efeito: "rolar" }] },
  { id: "desbravador", nome: "Desbravador(a)", desc: "Especialista em masmorras. Ganha 1 inclinação a mais.", vida: 3, armadura: 5, milagrosa: 6, listas: BASICO, qtd: 1,
    trunfos: [...LUTA, t("natureza", "subterrâneo")] },
  { id: "escaldo", nome: "Escaldo", desc: "Contador de histórias que usa pergaminhos e mexe com a sorte.", vida: 3, armadura: 5, milagrosa: 5, listas: BASICO, qtd: 0, escolheAcao: true,
    trunfos: [t("saber"), t("oficio", "arte")],
    habilidades: [{ id: "fios", nome: "Fios do Destino", desc: "Com você por perto, o grupo pode gastar Karma contra o mestre: cada ponto baixa 1 em um dado dele.", escopo: "livre", efeito: "karmaContra" }] },
  { id: "frade", nome: "Frade / Freira", desc: "Devoto que cura aliados.", vida: 3, armadura: 5, milagrosa: 5, listas: BASICO, qtd: 0,
    trunfos: [t("saber", "religião"), t("resistir", "magia profana")],
    habilidades: [
      { id: "cura-empatica", nome: "Cura Empática", desc: "Ação livre: você perde 1 Golpe e um aliado perto recupera 1.", escopo: "livre", efeito: "sofrer" },
      { id: "luz-sagrada", nome: "Luz Sagrada", desc: "Ação: 1 dado por aliado perto, cada 4+ cura 1 Golpe; ou 1 Golpe em cada inimigo perto (2 em mortos-vivos e demônios). Aceita Karma.", escopo: "dia" },
    ] },
  { id: "gatuno", nome: "Gatuno(a)", desc: "Ágil: 2 dados nas salvaguardas e esquiva de golpes.", vida: 3, armadura: 6, milagrosa: 6, listas: BASICO, qtd: 0,
    trunfos: [t("agil")], fx: { armadura2: true, milagrosa2: true, truques: true },
    habilidades: [{ id: "emboscada", nome: "Emboscada", desc: "Alvo surpreso ou lutando com um aliado: role o ataque 2 vezes; cada acerto é 1 Golpe e pode ser crítico.", escopo: "livre" }] },
  { id: "guardiao", nome: "Guardião(ã)", desc: "Arqueiro e rastreador das terras selvagens.", vida: 3, armadura: 5, milagrosa: 6, listas: BASICO, qtd: 0,
    trunfos: [t("disparo"), t("natureza")] },
  { id: "guerreiro", nome: "Guerreiro(a)", desc: "Linha de frente: escudo, duas armas ou arma de duas mãos.", vida: 3, armadura: 4, milagrosa: 6, listas: BASICO, qtd: 0,
    trunfos: [t("corpo"), t("forca")],
    habilidades: [{ id: "sacrificio-escudo", nome: "Sacrificar o escudo por um aliado", desc: "Bloqueia todo o dano do ataque a um aliado perto; o escudo quebra. Para você, use o botão que aparece ao ser atingido.", escopo: "cena", efeito: "escudo" }] },
  { id: "feras", nome: "Mestre(a) de Feras", desc: "Fala com animais e tem um companheiro.", vida: 3, armadura: 5, milagrosa: 6, listas: BASICO, qtd: 0,
    trunfos: [...LUTA, t("natureza", "animais"), t("social", "animais")] },
];

const TALENTO = [{ lista: "talento" as const, min: 0 }];
const md = { vida: 3, armadura: 5, milagrosa: 6, miasma: 1 };

export const TRILHAS_MD: Trilha[] = [
  { id: "androide", nome: "Androide", desc: "Imune a contaminação, veneno e doença.", ...md, qtd: 5, listas: [{ lista: "talento", min: 1 }, { lista: "bio", min: 2 }],
    traquejos: [
      { id: "choque", nome: "Choque Defensivo", desc: "1×/cena: atordoa quem acertar você de perto.", habilidades: [{ id: "choque", nome: "Choque Defensivo", desc: "Quem acertar você de perto faz uma evasiva ou fica atordoado.", escopo: "cena" }] },
      { id: "mimico", nome: "Mímico", desc: "Imita qualquer voz que já ouviu." },
    ] },
  { id: "anomalo", nome: "Anômalo(a)", desc: "Tem poderes psíquicos vindos do miasma.", ...md, armadura: 6, miasma: 2, qtd: 6, listas: [{ lista: "talento", min: 2 }, { lista: "mental", min: 2 }],
    traquejos: [
      { id: "escudo-mental", nome: "Escudo Mental", desc: "Ação: absorve o próximo Golpe.", habilidades: [{ id: "barreira", nome: "Escudo Mental", desc: "Ação: absorve o próximo Golpe.", escopo: "livre", efeito: "barreira" }] },
      { id: "neurofluxo", nome: "Neurofluxo", desc: "Improvisa efeitos psíquicos." },
    ] },
  { id: "graxa", nome: "Cabeça de Graxa", desc: "Conserta e constrói qualquer coisa.", ...md, qtd: 4, listas: TALENTO, trunfos: [t("oficio", "mecânica")],
    traquejos: [
      { id: "reparo-rapido", nome: "Reparo Rápido", desc: "Conserta em um turno, a menos que tire 1.", habilidades: [{ id: "reparo-rapido", nome: "Reparo Rápido", desc: "Conserta em um turno (2+).", escopo: "livre", efeito: "rolar", alvo: 2 }] },
      { id: "migobot", nome: "MigoBot", desc: "Um robozinho companheiro." },
    ] },
  { id: "cacador", nome: "Caçador(a)", desc: "Rastreia e atira de longe.", ...md, qtd: 4, listas: TALENTO, trunfos: [t("natureza"), t("disparo", "arco, besta ou rifle")],
    traquejos: [
      { id: "furtivo", nome: "Ataque Furtivo", desc: "2 ataques ao surpreender o alvo." },
      { id: "forrageador", nome: "Forrageador", desc: "Consegue 1D3 suprimentos por dia nos Ermos." },
    ] },
  { id: "clone", nome: "Clone", desc: "Regenera 1 Golpe por hora se estiver alimentado.", ...md, qtd: 5, listas: [{ lista: "talento", min: 1 }, { lista: "dna", min: 2 }],
    traquejos: [
      { id: "pernas", nome: "Pernas Aprimoradas", desc: "Move-se em dobro sem gastar a ação." },
      { id: "coordenacao", nome: "Coordenação Aprimorada", desc: "2 dados na salvaguarda evasiva.", fx: { milagrosa2: true } },
    ] },
  { id: "ermos", nome: "Guerreiro(a) dos Ermos", desc: "Especialista em toda forma de combate.", ...md, escudo: true, qtd: 4, listas: TALENTO, trunfos: LUTA,
    traquejos: [
      { id: "maquina", nome: "Máquina de Combate", desc: "+1 Golpe de Vida e Trunfo contra atordoamento.", fx: { vida: 1 }, trunfos: [t("resistir", "atordoamento")] },
      { id: "gatilho", nome: "Eficiência no Gatilho", desc: "Pode recuperar munição no fim do dia (4+)." },
    ] },
  { id: "mutante", nome: "Mutante", desc: "Corpo transformado e difícil de matar.", ...md, qtd: 6, listas: [{ lista: "talento", min: 2 }, { lista: "fisica", min: 2 }],
    traquejos: [
      { id: "estomago", nome: "Estômago Adaptável", desc: "Não gasta suprimento para comer." },
      { id: "torpor", nome: "Torpor", desc: "Hiberna ao cair; volta se for curado na mesma cena." },
    ] },
  { id: "sucateiro", nome: "Sucateiro(a)", desc: "Acha tudo no meio do entulho.", ...md, qtd: 4, listas: TALENTO, trunfos: [t("furtivo", "em ruínas"), t("perceber", "caminho seguro em ruínas")],
    traquejos: [
      { id: "muquiado", nome: "Objeto Muquiado", desc: "1×/aventura: tira da mochila o item de que precisa." },
      { id: "sem-segredos", nome: "Sem Segredos", desc: "Acha esconderijos e passagens por perto." },
    ] },
  { id: "trapaceiro", nome: "Trapaceiro(a)", desc: "Vence na conversa e protege os amigos distraindo.", ...md, qtd: 4, listas: TALENTO, trunfos: [t("social", "apresentação ou jogo de azar"), t("agil", "truque de mãos")],
    habilidades: [{ id: "distracao", nome: "Distração", desc: "Um aliado à vista sofreu 1 Golpe? Num 6, ele escapa.", escopo: "livre", efeito: "rolar", alvo: 6 }],
    traquejos: [
      { id: "aliados", nome: "Aliados", desc: "Tem um contato em cada Refúgio." },
      { id: "lendas", nome: "Lendas das Ruínas", desc: "Sempre lembra algo útil sobre um lugar ou grupo." },
    ] },
  { id: "faztudo", nome: "Faz-Tudo", desc: "Monte do seu jeito: 7 inclinações à escolha.", ...md, qtd: 7, listas: TALENTO },
];

export const ESPECIES: (Opcao & { inclinacoes: number })[] = [
  { id: "humano", nome: "Humano", desc: "Versátil: 3 inclinações em vez de 2.", inclinacoes: 3 },
  { id: "anao", nome: "Anão", desc: "Enxerga longe na penumbra e resiste a venenos.", inclinacoes: 2, trunfos: [t("resistir", "veneno")] },
  { id: "elfo", nome: "Elfo", desc: "Enxerga longe na penumbra e resiste a magias na mente.", inclinacoes: 2, trunfos: [t("resistir", "magia mental")] },
  { id: "halfling", nome: "Halfling", desc: "Difícil de acertar por inimigos maiores e começa com uma poção de cura.", inclinacoes: 2, defesa: "inimigos maiores precisam de +1 para acertar" },
  { id: "goblin", nome: "Goblin", desc: "Esconde-se fácil e enxerga longe na penumbra.", inclinacoes: 2 },
];

export const CIRCULOS: { id: string; nome: string; desc: string }[] = [
  { id: "botanicalista", nome: "Botanicalista", desc: "Controla plantas." },
  { id: "destruidor", nome: "Destruidor(a)", desc: "Raios que causam 2 Golpes, com refluxo pior. Quem tirar 1 ao atacá-lo de perto sofre 1 Golpe." },
  { id: "elementalista", nome: "Elementalista", desc: "Domina fogo, água, ar ou terra." },
  { id: "faixas", nome: "Faixas Arcanas", desc: "Tentáculos de energia que agarram e movem." },
  { id: "ilusionista", nome: "Ilusionista", desc: "Cria imagens que enganam." },
  { id: "metamorfo", nome: "Metamorfo(a)", desc: "Vira animais que já viu; só volta com um crítico confirmado." },
  { id: "necromante", nome: "Necromante", desc: "Fala com os mortos e os reanima." },
  { id: "sombras", nome: "Tecelão(ã) de Sombras", desc: "Escuridão que esconde e cega." },
  { id: "vidente", nome: "Vidente", desc: "Lê objetos pelo toque e evita Golpes com 3+; o atacante de perto sofre 1." },
];

const basico: Opcao[] = [
  { id: "alquimista", nome: "Alquimista", desc: "Faz poções e começa com duas.", trunfos: [t("oficio", "identificar substância")] },
  { id: "fechaduras", nome: "Arrombamento de Fechaduras", desc: "Abre fechaduras comuns com gazuas." },
  { id: "giratorio", nome: "Ataque Giratório", desc: "Ataca todos os inimigos ao redor; role para cada um." },
  { id: "bencao", nome: "Bênção de Berço", desc: "Começa cada sessão com 6 de Karma.", fx: { karmaSessao: 6 } },
  { id: "pontaria", nome: "Boa Pontaria", desc: "Trunfo com armas de disparo.", trunfos: [t("disparo")], naoAcumula: true },
  { id: "caca-armadilhas", nome: "Caça-Armadilhas", desc: "Trunfo para achar e desarmar armadilhas.", trunfos: [t("armadilha")] },
  { id: "cirurgiao", nome: "Cirurgião(ã)", desc: "Cura 1 Golpe de aliados entre as cenas (6 usos)." },
  { id: "combatente", nome: "Combatente", desc: "Trunfo com armas corpo a corpo.", trunfos: [t("corpo")], naoAcumula: true },
  { id: "dandi", nome: "Dândi", desc: "Trunfo em testes sociais.", trunfos: [t("social")] },
  { id: "dedos", nome: "Dedos Ligeiros", desc: "Furta objetos pequenos, a menos que tire 1.", habilidades: [{ id: "dedos", nome: "Furtar", desc: "Pega um objeto pequeno sem ser notado (2+).", escopo: "livre", efeito: "rolar", alvo: 2 }] },
  { id: "devocao", nome: "Devoção", desc: "Pode pedir milagres." },
  { id: "duro", nome: "Duro na Queda", desc: "No último Golpe, resiste com 4+.", fx: { duroNaQueda: true } },
  { id: "liso", nome: "Liso(a)", desc: "Escapa de agarrões com 4+.", habilidades: [{ id: "liso", nome: "Escapar", desc: "Livra-se de agarrão ou soterramento (4+).", escopo: "livre", efeito: "rolar", alvo: 4 }] },
  { id: "familiar", nome: "Familiar", desc: "Tem um pequeno servo obediente." },
  { id: "faro", nome: "Faro por Tesouro", desc: "Percebe tesouros escondidos por perto." },
  { id: "quintal", nome: "Feitiçaria de Fundo de Quintal", desc: "Usa pergaminhos e começa com dois." },
  { id: "felino", nome: "Felino(a)", desc: "Difícil de derrubar; evita quedas com 4+.", habilidades: [{ id: "felino", nome: "Evitar queda", desc: "Salvaguarda contra queda (4+).", escopo: "livre", efeito: "rolar", alvo: 4 }] },
  { id: "fiel", nome: "Fiel", desc: "Mortos-vivos e demônios só o acertam com 5+.", defesa: "mortos-vivos e demônios só acertam com 5+" },
  { id: "furtividade", nome: "Furtividade", desc: "Trunfo para se esconder.", trunfos: [t("furtivo")] },
  { id: "inspirador", nome: "Inspirador(a)", desc: "Pode dar seu Karma a quem estiver à vista.", fx: { compartilhaKarma: true } },
  { id: "nimbo", nome: "Nimbo de Luz", desc: "Invoca um orbe de luz.", habilidades: [{ id: "nimbo", nome: "Nimbo de Luz", desc: "Um orbe de luz segue você.", escopo: "dia" }] },
  { id: "odio", nome: "Ódio pelo Profano", desc: "Um 6 de perto causa +1 Golpe em mortos-vivos e demônios." },
  { id: "percepcao", nome: "Percepção Aguçada", desc: "Luta e anda bem sem enxergar." },
  { id: "predestinado", nome: "Predestinado(a)", desc: "Começa com 2 Dados Heroicos.", fx: { heroicosSessao: 2 } },
  { id: "perigo", nome: "Sentido de Perigo", desc: "Não é surpreendido; Trunfo contra armadilhas.", trunfos: [t("armadilha", "evitar")] },
  { id: "taumaturgia", nome: "Taumaturgia", desc: "Pequenos truques de magia." },
  { id: "fracasso", nome: "Vitória no Fracasso", desc: "Ganha 2 de Karma ao falhar.", fx: { karmaPorFalha: 2 } },
  { id: "vontade", nome: "Vontade de Ferro", desc: "Trunfo contra medo e ataques mentais.", trunfos: [t("resistir", "medo ou ataque mental")] },
  { id: "xeque", nome: "Xeque-Mate", desc: "Intercepta quem tenta passar por você." },
];

const SEM_CARNE = ["androide", "clone"];
const talento: Opcao[] = [
  { id: "acrobata", nome: "Acrobata", desc: "Trunfo em acrobacias arriscadas.", trunfos: [t("agil", "acrobacia")] },
  { id: "acumulador", nome: "Acumulador(a)", desc: "Carrega +3 suprimentos.", fx: { suprimentosMax: 3 } },
  { id: "artilharia", nome: "Artilharia Móvel", desc: "Atira bem de veículos em movimento." },
  { id: "silencioso", nome: "Assassino(a) Silencioso(a)", desc: "Mata de surpresa sem fazer barulho." },
  { id: "md-giratorio", nome: "Ataque Giratório", desc: "Ataca todos ao redor, sem crítico." },
  { id: "atirador", nome: "Atirador(a)", desc: "Trunfo em ataques à distância.", trunfos: [t("disparo")], naoAcumula: true },
  { id: "atletico", nome: "Atlético(a)", desc: "Trunfo para correr, saltar e escalar.", trunfos: [t("agil", "correr, saltar ou escalar")] },
  { id: "cavaleiro", nome: "Cavaleiro(a) dos Ermos", desc: "Trunfo com montarias.", trunfos: [t("dirigir", "montaria")] },
  { id: "cleptomania", nome: "Cleptomania", desc: "Furta objetos pequenos, a menos que tire 1.", habilidades: [{ id: "dedos", nome: "Furtar", desc: "Pega um objeto pequeno sem ser notado (2+).", escopo: "livre", efeito: "rolar", alvo: 2 }] },
  { id: "cliente", nome: "Cliente Preferencial", desc: "Mais opções de compra nos Refúgios." },
  { id: "md-combatente", nome: "Combatente", desc: "Trunfo em corpo a corpo.", trunfos: [t("corpo")], naoAcumula: true },
  { id: "md-duro", nome: "Duro(a) na Queda", desc: "No último Golpe, resiste com 4+.", fx: { duroNaQueda: true } },
  { id: "colateral", nome: "Efeito Colateral", desc: "Ganha uma mutação física à sua escolha.", mutacao: "fisica", proibidaPara: SEM_CARNE },
  { id: "empatia", nome: "Empatia Animal", desc: "Trunfo com animais.", trunfos: [t("social", "animais"), t("natureza", "animais")] },
  { id: "escorregadio", nome: "Escorregadio(a)", desc: "Evita perigos inesperados com 4+.", habilidades: [{ id: "escorregadio", nome: "Escorregar do perigo", desc: "Evita um perigo inesperado, que não seja ataque (4+).", escopo: "livre", efeito: "rolar", alvo: 4 }] },
  { id: "md-felino", nome: "Felino(a)", desc: "Evita dano de queda com 4+.", habilidades: [{ id: "felino", nome: "Evitar queda", desc: "Evita o dano de queda (4+).", escopo: "livre", efeito: "rolar", alvo: 4 }] },
  { id: "filhote", nome: "Filhote da Sorte", desc: "2 dados na salvaguarda evasiva.", fx: { milagrosa2: true } },
  { id: "fisico", nome: "Físico Resistente", desc: "Trunfo contra ambiente, veneno e doença.", trunfos: [t("resistir", "ambiente, veneno ou doença")] },
  { id: "implante", nome: "Implante Cibernético", desc: "Escolha um implante com o mestre." },
  { id: "hacker", nome: "Hacker", desc: "Trunfo com sistemas.", trunfos: [t("oficio", "invadir sistemas"), t("armadilha", "tecnológica")] },
  { id: "lideranca", nome: "Liderança", desc: "Pode dar seu Karma a quem estiver à vista.", fx: { compartilhaKarma: true } },
  { id: "maromba", nome: "Maromba", desc: "Trunfo em força e agarrões.", trunfos: [t("forca")] },
  { id: "medicina", nome: "Medicina", desc: "Trunfo em primeiros socorros.", trunfos: [t("oficio", "medicina")] },
  { id: "mente-fechada", nome: "Mente Fechada", desc: "Trunfo contra miasma e ataques psíquicos.", trunfos: [t("resistir", "miasma ou psíquico")] },
  { id: "mercurio", nome: "Mercúrio Vivo", desc: "Recua do combate sem duelo; Trunfo contra explosões.", trunfos: [t("agil", "escapar de explosão")] },
  { id: "mestre-escudo", nome: "Mestre(a) do Escudo", desc: "2 dados no escudo; pode proteger aliados.", fx: { escudo2: true } },
  { id: "misterios", nome: "Mistérios da Queda", desc: "Trunfo sobre o mundo antigo.", trunfos: [t("saber", "mundo antigo")] },
  { id: "paranoia", nome: "Paranoia", desc: "Trunfo para notar perigos ocultos.", trunfos: [t("perceber", "perigo oculto")] },
  { id: "distante", nome: "Pensamento Distante", desc: "Trunfo contra controle mental e medo.", trunfos: [t("resistir", "controle mental, loucura ou medo")] },
  { id: "chumbo", nome: "Pé de Chumbo", desc: "Trunfo para pilotar e nas evasivas em colisões.", trunfos: [t("dirigir")] },
  { id: "quebra-armadilhas", nome: "Quebra-Armadilhas", desc: "Trunfo para desativar armadilhas e nas evasivas contra elas.", trunfos: [t("armadilha")] },
  { id: "md-perigo", nome: "Sentido de Perigo", desc: "Quase nunca é surpreendido.", trunfos: [t("armadilha", "evitar a que disparou")] },
  { id: "sifao", nome: "Sifão de Miasma", desc: "Usa cristais de miasma." },
  { id: "sorrateiro", nome: "Sorrateiro(a)", desc: "Trunfo em furtividade e cobertura melhor.", trunfos: [t("furtivo")] },
  { id: "sortudo", nome: "Sortudo(a) de uma Figa", desc: "Começa cada sessão com 6 de Karma.", fx: { karmaSessao: 6 } },
  { id: "tagarela", nome: "Tagarela", desc: "Trunfo para convencer.", trunfos: [t("social")] },
  { id: "talento-psi", nome: "Talento Psíquico", desc: "Ganha um poder mental à sua escolha, que falha com 1 ou 2.", mutacao: "mental", proibidaPara: SEM_CARNE },
  { id: "verme", nome: "Verme-Gástrico", desc: "Recupera todos os Golpes à noite, se alimentado.", proibidaPara: SEM_CARNE },
];

const fisica: Opcao[] = [
  { id: "borracha", nome: "Borracha Viva", desc: "Inimigos precisam de 4+ para acertar. Sofre 1 Golpe a menos de explosões e quedas.", defesa: "só é atingido com 4+" },
  { id: "cauda", nome: "Cauda Preênsil", desc: "+1 ação livre; Trunfo em agarrões e para evitar quedas.", trunfos: [t("forca", "agarrão")] },
  { id: "cuspe", nome: "Cuspe Pegajoso", desc: "Cega um inimigo com 4+.", habilidades: [{ id: "cuspe", nome: "Cuspe Pegajoso", desc: "Cega um inimigo até o próximo turno (4+).", escopo: "cena", efeito: "rolar", alvo: 4 }] },
  { id: "eco", nome: "Ecolocalização", desc: "Age no escuro sem Estorvo." },
  { id: "escamas", nome: "Escamas Endurecidas", desc: "Armadura 1 passo melhor.", fx: { armadura: 1 } },
  { id: "espinhos", nome: "Espinhos", desc: "Fere quem o atinge de perto (4+).", habilidades: [{ id: "espinhos", nome: "Espinhos", desc: "Quem acertou você de perto sofre 1 Golpe (4+).", escopo: "livre", efeito: "rolar", alvo: 4 }] },
  { id: "garras", nome: "Garras Retráteis", desc: "Trunfo para escalar e agarrar.", trunfos: [t("agil", "escalar"), t("forca", "agarrão")] },
  { id: "papo", nome: "Papo", desc: "Prende a respiração por 1 hora." },
  { id: "presas", nome: "Presas ou Chifres", desc: "Um segundo ataque que acerta com 6." },
  { id: "salto", nome: "Salto Potente", desc: "Salta muito alto e longe." },
];
const mental: Opcao[] = [
  { id: "cintilar", nome: "Cintilar", desc: "Só é atingido com 5+ enquanto ancorado.", defesa: "cintilando (ancorado), só é atingido com 5+" },
  { id: "desorientar", nome: "Desorientar", desc: "O alvo perde a próxima ação." },
  { id: "dreno", nome: "Dreno Vital", desc: "Tira vida de uns para curar outros (2 por 1)." },
  { id: "forca-mental", nome: "Força Mental", desc: "Arremessa inimigos e objetos." },
  { id: "pes", nome: "Percepção Extrassensorial", desc: "Sente psíquicos e protege o grupo do miasma.", trunfos: [t("resistir", "miasma")] },
  { id: "perturbacao", nome: "Perturbação Psíquica", desc: "Força um psíquico inimigo a rolar de novo." },
  { id: "precognicao", nome: "Precognição", desc: "Evita 1 Golpe com 4+, no lugar da armadura, e o devolve.", fx: { precognicao: 4 } },
  { id: "salto-dim", nome: "Salto Dimensional", desc: "Teleporta para onde enxerga." },
  { id: "sondagem", nome: "Sondagem Mental", desc: "Lê pensamentos superficiais." },
  { id: "telepatia", nome: "Telepatia", desc: "Conversa pela mente." },
];
const dna: Opcao[] = [
  { id: "esqueleto", nome: "Esqueleto Flexível", desc: "Trunfo para escapar de amarras. Sofre 1 Golpe a menos de explosões, quedas e colisões.", trunfos: [t("agil", "escapar de amarras")] },
  { id: "oleosa", nome: "Excreção Oleosa", desc: "Trunfo para escapar de agarrões.", trunfos: [t("agil", "escapar de agarrão")] },
  { id: "insone", nome: "Insone", desc: "Não precisa dormir." },
  { id: "membrana", nome: "Membrana Nictitante", desc: "Olhos protegidos de clarões e poeira." },
  { id: "idilicas", nome: "Memórias Idílicas", desc: "Ganha 2 de Karma ao contar uma memória.", habilidades: [{ id: "idilicas", nome: "Memórias Idílicas", desc: "Conte uma memória do mundo antigo: +2 Karma.", escopo: "sessao", efeito: "karma2" }] },
  { id: "metabolismo", nome: "Metabolismo Lento", desc: "Come só a cada dois dias." },
  { id: "paladar", nome: "Paladar Aprimorado", desc: "Percebe comida contaminada." },
  { id: "rins", nome: "Rins Modificados", desc: "Perde 1 de contaminação por dia." },
  { id: "gelatinosa", nome: "Secreção Gelatinosa", desc: "Trunfo contra calor e fogo.", trunfos: [t("resistir", "calor ou fogo")] },
  { id: "sentidos", nome: "Sentidos Aguçados", desc: "Percebe ilusões e disfarces." },
];
const bio: Opcao[] = [
  { id: "recarga", nome: "Central de Recarga", desc: "Recarrega aparelhos com luz do sol." },
  { id: "neural", nome: "Conexão Neural", desc: "Trunfo com computadores antigos.", trunfos: [t("oficio", "computador antigo")] },
  { id: "compartimento", nome: "Compartimento Oculto", desc: "Esconde um item pequeno no corpo." },
  { id: "aterrados", nome: "Componentes Aterrados", desc: "Trunfo contra eletricidade.", trunfos: [t("resistir", "eletricidade")] },
  { id: "idiomas", nome: "Módulo de Idiomas", desc: "Entende qualquer idioma." },
  { id: "olhos", nome: "Olhos Luminosos", desc: "Seus olhos são lanternas." },
  { id: "pele", nome: "Pele Sintética Avançada", desc: "Cura 2 Golpes por noite, se alimentado." },
  { id: "leitoso", nome: "Sangue Leitoso", desc: "Alimenta até 5 companheiros." },
  { id: "sobrecarga", nome: "Sobrecarga", desc: "Age duas vezes no turno.", habilidades: [{ id: "sobrecarga", nome: "Sobrecarga", desc: "Perca 1 Golpe para agir duas vezes neste turno.", escopo: "dia", efeito: "sofrer" }] },
  { id: "eletromagnetica", nome: "Visão Eletromagnética", desc: "Enxerga tecnologia ligada." },
];

export const INCLINACOES: Record<ListaIncl, Opcao[]> = { basico, talento, fisica, mental, dna, bio };
export const NOME_LISTA: Record<ListaIncl, string> = {
  basico: "Inclinações",
  talento: "Talentos de Sobrevivente",
  fisica: "Mutações Físicas",
  mental: "Mutações Mentais",
  dna: "Modificações de DNA",
  bio: "Aprimoramentos Biossintéticos",
};
const TODAS_INCL = Object.values(INCLINACOES).flat();

export const trilhaPorId = (id: string) => [...TRILHAS, ...TRILHAS_MD].find((x) => x.id === id);
export const inclinacaoPorId = (id: string) => TODAS_INCL.find((x) => x.id === id);

export const lista = (csv: string): string[] => csv.split(",").filter(Boolean);

/** Tudo que a personagem tem e o app conhece. */
export function opcoesDe(f: Ficha): Opcao[] {
  const trilha = trilhaPorId(f.trilhaId);
  return [
    trilha,
    ESPECIES.find((e) => e.id === f.especieId),
    ...lista(f.traquejo).map((id) => trilha?.traquejos?.find((x) => x.id === id)),
    ...lista(f.inclIds).map(inclinacaoPorId),
  ].filter((x): x is Trilha => !!x);
}

export const temOpcao = (f: Ficha, id: string) => opcoesDe(f).some((o) => o.id === id);

export const defesasDe = (f: Ficha): string[] => opcoesDe(f).flatMap((o) => o.defesa ?? []);

export interface Efeitos {
  /** Trunfos por ação, com a origem; `se` são os que dependem da situação. */
  trunfos: { acao: AcaoId; origem: string; se?: string }[];
  habilidades: Habilidade[];
  karmaPorFalha: number;
  armadura2: boolean;
  milagrosa2: boolean;
  escudo2: boolean;
  duroNaQueda: boolean;
  truques: boolean;
  compartilhaKarma: boolean;
  /** Evita o Golpe com N+ (0: não tem). */
  precognicao: number;
}

export function efeitos(f: Ficha): Efeitos {
  const ops = opcoesDe(f);
  const trunfos: Efeitos["trunfos"] = [];
  for (const o of ops) {
    for (const x of o.trunfos ?? []) {
      if (o.naoAcumula) {
        if (trunfos.some((y) => y.acao === x.acao && !y.se)) continue;
        // Vale sempre, então substitui o da Trilha que dependia da arma (Atirador + Caçador).
        const i = trunfos.findIndex((y) => y.acao === x.acao);
        if (i >= 0) trunfos.splice(i, 1);
      }
      trunfos.push({ ...x, origem: o.nome });
    }
  }
  // Treinamento na mesma ação não soma com o que a personagem já tem (págs. 31–32).
  for (const acao of lista(f.trunfosExtras)) {
    if (!trunfos.some((y) => y.acao === acao && !y.se)) trunfos.push({ acao: acao as AcaoId, origem: "Treinamento" });
  }
  if (f.estilo === "duas-armas") {
    trunfos.push({ acao: "corpo", origem: "Duas armas" });
    if (f.trilhaId === "ermos") trunfos.push({ acao: "disparo", origem: "Duas armas" });
  }
  const algum = (k: keyof Fx) => ops.some((o) => o.fx?.[k]);
  const maior = (k: "karmaPorFalha") => Math.max(1, ...ops.map((o) => o.fx?.[k] ?? 0));
  return {
    trunfos,
    habilidades: ops.flatMap((o) => o.habilidades ?? []),
    karmaPorFalha: maior("karmaPorFalha"),
    armadura2: algum("armadura2"),
    milagrosa2: algum("milagrosa2"),
    escudo2: algum("escudo2"),
    duroNaQueda: algum("duroNaQueda"),
    truques: algum("truques"),
    compartilhaKarma: algum("compartilhaKarma"),
    precognicao: f.circuloFeiticaria.startsWith("Vidente") ? 3 : Math.max(0, ...ops.map((o) => o.fx?.precognicao ?? 0)),
  };
}

/** Estilos de luta que mudam as rolagens (Guerreiro e Guerreiro dos Ermos). */
export function estilosDe(f: Ficha): { id: string; nome: string; armadura?: number }[] {
  if (f.trilhaId === "guerreiro") {
    return [
      { id: "", nome: "Uma arma", armadura: 4 },
      { id: "escudo", nome: "🛡️ Com escudo (3+)", armadura: 3 },
      { id: "duas-armas", nome: "⚔️ Duas armas (+1 Trunfo)", armadura: 4 },
      { id: "duas-maos", nome: "🪓 Duas mãos (crítico em 5–6)", armadura: 4 },
    ];
  }
  if (f.trilhaId === "ermos") {
    return [
      { id: "", nome: "Uma arma" },
      { id: "duas-armas", nome: "Duas armas (+1 Trunfo)" },
    ];
  }
  return [];
}

/** Menor valor que é crítico num ataque (Golpes Brutais do Guerreiro: 5). */
export const criticoDe = (f: Ficha, acao?: string): number =>
  f.trilhaId === "guerreiro" && f.estilo === "duas-maos" && acao === "corpo" ? 5 : 6;

// ---------- Criação de personagem ----------

export interface Escolhas {
  nome: string;
  trilhaId: string;
  especieId: string;
  inclinacoes: string[];
  traquejo: string;
  circulo: string;
  acaoExtra: string;
  aspectos: string[];
  armas: string;
}

/** Mutações que Efeito Colateral e Talento Psíquico dão, além das inclinações (MD págs. 29 e 31). */
const mutacoesGanhas = (ids: string[]): ListaIncl[] => ids.flatMap((id) => inclinacaoPorId(id)?.mutacao ?? []);

const quantasDa = (l: ListaIncl, ids: string[]) => INCLINACOES[l].filter((i) => ids.includes(i.id)).length;

/** Listas da Trilha mais as liberadas por inclinação; `max` limita as que só vêm da inclinação. */
export function listasDe(trilhaId: string, ids: string[]): { lista: ListaIncl; min: number; max?: number }[] {
  const daTrilha = trilhaPorId(trilhaId)?.listas ?? [];
  const ganhas = mutacoesGanhas(ids);
  return [
    ...daTrilha.map((l) => ({ ...l, min: l.min + ganhas.filter((g) => g === l.lista).length })),
    ...ganhas.filter((g) => !daTrilha.some((l) => l.lista === g)).map((g) => ({ lista: g, min: 1, max: 1 })),
  ];
}

/** Tira mutações que perderam a inclinação que as dava. */
export const semSobras = (trilhaId: string, ids: string[]): string[] => {
  const permitidas = listasDe(trilhaId, ids).flatMap((l) => INCLINACOES[l.lista].map((i) => i.id));
  return ids.filter((id) => permitidas.includes(id));
};

/** Listas de onde a personagem ainda tem uma mutação a escolher. */
export const mutacoesPendentes = (f: Ficha): ListaIncl[] =>
  listasDe(f.trilhaId, lista(f.inclIds)).filter((l) => l.max && quantasDa(l.lista, lista(f.inclIds)) < l.max).map((l) => l.lista);

export function quantasInclinacoes(
  e: Pick<Escolhas, "trilhaId" | "especieId"> & Partial<Pick<Escolhas, "inclinacoes">>, cenario: boolean,
): number {
  const tr = trilhaPorId(e.trilhaId);
  if (cenario) return (tr?.qtd ?? 0) + mutacoesGanhas(e.inclinacoes ?? []).length;
  return (ESPECIES.find((x) => x.id === e.especieId)?.inclinacoes ?? 0) + (tr?.qtd ?? 0);
}

/** Mínimos por lista que ainda faltam (ex.: Mutante precisa de 2 Mutações Físicas). */
export function faltamPorLista(e: Escolhas): string[] {
  return listasDe(e.trilhaId, e.inclinacoes).flatMap(({ lista: l, min }) => {
    const falta = min - quantasDa(l, e.inclinacoes);
    return falta > 0 ? [`${falta} de ${NOME_LISTA[l]}`] : [];
  });
}

/** Não serve para esta Trilha: ou ela já dá esse Trunfo, ou o livro proíbe. */
export function inclinacaoRepetida(trilhaId: string, i: Opcao): boolean {
  if (i.proibidaPara?.includes(trilhaId)) return true;
  const tr = trilhaPorId(trilhaId);
  return !!i.naoAcumula && !!i.trunfos?.every((x) => tr?.trunfos?.some((y) => y.acao === x.acao && !y.se));
}

/** Preenche a ficha a partir das escolhas da criação guiada. */
export function montarFicha(e: Escolhas, cenario: boolean): Partial<Ficha> {
  const tr = trilhaPorId(e.trilhaId)!;
  const traq = tr.traquejos?.find((x) => x.id === e.traquejo);
  const incl = e.inclinacoes.map(inclinacaoPorId).filter((x): x is Opcao => !!x);
  const especie = cenario ? undefined : ESPECIES.find((x) => x.id === e.especieId);
  const fontes = [tr, traq, ...incl];
  const soma = (k: "vida" | "armadura" | "suprimentosMax") => fontes.reduce((s, o) => s + (o?.fx?.[k] ?? 0), 0);
  const maior = (k: "karmaSessao" | "heroicosSessao", padrao: number) =>
    Math.max(padrao, ...fontes.map((o) => o?.fx?.[k] ?? 0));
  const vida = tr.vida + soma("vida");
  const karma = maior("karmaSessao", 3);
  const heroicos = maior("heroicosSessao", 1);
  const circulo = CIRCULOS.find((c) => c.id === e.circulo);
  const pocoes = (especie?.id === "halfling" ? 1 : 0) + (e.inclinacoes.includes("alquimista") ? 2 : 0);
  const pergaminhos = ["conjurador", "escaldo"].includes(tr.id) ? 2 : 0;
  const pergaminhosTotal = pergaminhos + (e.inclinacoes.includes("quintal") ? 2 : 0);
  return {
    // Nada da personagem anterior passa para a nova.
    queimando: false, agarrado: false, atordoado: false, barreira: false, ancorado: false,
    contagio: "nenhum", contaminacao: 0, golpesRecebidos: 0, diasSemComida: 0,
    xp: 0, dadosPoder: 0, dadosPoderMax: 0,
    nome: e.nome.trim(),
    trilhaId: tr.id,
    trilha: tr.nome,
    especieId: especie?.id ?? "",
    especie: especie?.nome ?? "",
    inclIds: e.inclinacoes.join(","),
    inclinacoes: incl.map((i) => i.nome).join("\n"),
    traquejo: traq?.id ?? "",
    trunfosHabilidades: [traq?.nome, ...(tr.habilidades ?? []).map((h) => h.nome)].filter(Boolean).join("\n"),
    trunfosExtras: tr.escolheAcao ? e.acaoExtra : "",
    circuloFeiticaria: circulo?.nome ?? "",
    aspectos: e.aspectos.map((a) => a.trim()).filter(Boolean).join("\n"),
    armas: e.armas.trim(),
    pocoes: pocoes > 0 ? `${pocoes} poç${pocoes > 1 ? "ões" : "ão"}${especie?.id === "halfling" ? " (uma de cura)" : ""}` : "",
    pergaminhos: pergaminhosTotal > 0 ? `${pergaminhosTotal} pergaminhos aleatórios (sorteie com o mestre)` : "",
    estilo: "",
    vidaMax: vida,
    vidaAtual: vida,
    armadura: Math.max(2, tr.armadura - soma("armadura")),
    milagrosa: tr.milagrosa,
    karma,
    karmaSessao: karma,
    dadosHeroicos: heroicos,
    heroicosSessao: heroicos,
    usos: "",
    ...(cenario
      ? {
          resistenciaMiasma: tr.miasma ?? 1,
          escudo: !!tr.escudo,
          padraoVida: "Modesto",
          suprimentos: 3,
          suprimentosMax: 10 + soma("suprimentosMax"), // com mochila
        }
      : {}),
  };
}
