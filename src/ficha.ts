// Modelo da Ficha de Personagem do EZD6.
// A ficha é a FONTE DA VERDADE das mecânicas automatizadas: o pool de Karma, o
// Dado Heroico e a Vida vivem aqui, e o rolador lê/atualiza esses valores.

export interface Ficha {
  // Identidade / descrição (campos de texto do livro)
  nome: string;
  especie: string;
  trilha: string; // Trilha Heroica
  trunfosHabilidades: string; // Trunfos e Habilidades de Trilha Heroica (campo único, como na ficha)
  inclinacoes: string;
  aspectos: string;
  circuloFeiticaria: string;
  equipamento: string;
  armas: string;
  pocoes: string;
  pergaminhos: string;
  padraoVida: string;

  // Mecânica (automatizada)
  vidaAtual: number;
  vidaMax: number;
  /** Limiar da salvaguarda de armadura: rolar >= este valor ignora 1 Golpe. 0 = sem armadura. */
  armadura: number;
  /** Pool de Karma (começa em 3 por sessão). */
  karma: number;
  /**
   * Quantidade de Dados Heroicos disponíveis. Começa em 1, mas Trilhas e
   * habilidades podem conceder mais de um. Cada uso gasta 1; recupera-se
   * gastando 5 Karma.
   */
  dadosHeroicos: number;

  // Cenário "Mundo Devastado" (suplemento). Só usados quando o cenário está
  // ligado; defaults neutros para não afetar mesas do livro básico.
  /** Resistência ao Miasma: quantidade de d6 rolados (salva com qualquer 6). Pág. 103. */
  resistenciaMiasma: number;
  /** Dados de Poder disponíveis (adicionam dados à jogada; resetam por sessão). Pág. 110. */
  dadosPoder: number;
  /** Máximo de Dados de Poder (para onde o "resetar sessão" volta). */
  dadosPoderMax: number;
  /** Possui escudo? Permite uma 2ª salvaguarda de armadura por rodada. Pág. 7. */
  escudo: boolean;
  /** Nível de contaminação (0–3). Ao chegar a 3, perde 1 Golpe permanente e zera. Pág. 104. */
  contaminacao: number;
  /** Estado de contágio: sadio, debilitado (Estorvo até curar) ou doente. Pág. 104. */
  contagio: "nenhum" | "debilitado" | "doente";
  /** Atordoado: Estorvo em tudo e não corre no próximo turno. Pág. 101. */
  atordoado: boolean;
  /** Suprimentos atuais (comida/água/munição). Pág. 45. */
  suprimentos: number;
  /** Máximo de suprimentos que carrega (5 base, +5 mochila, +3 Acumulador). */
  suprimentosMax: number;

  /** Id da rodada de combate em que já ganhou Karma por falha (1 por turno, pág. 8). */
  karmaRodada: number;
  /** Id da rodada de combate em que já usou o escudo (1 por rodada, MD pág. 7). */
  escudoRodada: number;

  // Escolhas reconhecidas pelo app (ids de catalogo.ts; listas separadas por vírgula,
  // para cada campo continuar comparável com ===). Vazias numa ficha feita à mão.
  trilhaId: string;
  especieId: string;
  inclIds: string;
  traquejo: string;
  /** Ações com Trunfo por treinamento, além das opções acima. */
  trunfosExtras: string;
  /** Como está lutando: "", "escudo", "duas-armas" ou "duas-maos". */
  estilo: string;

  /** Limiar da salvaguarda milagrosa (evasiva, no Mundo Devastado). */
  milagrosa: number;
  /** Com quanto Karma e quantos Dados Heroicos começa cada sessão. */
  karmaSessao: number;
  heroicosSessao: number;
  /** Habilidades já usadas neste dia, cena, sessão ou rodada (ver sessao.ts). */
  usos: string;

  // Condições
  /** Em chamas, envenenado ou com ácido: Estorvo e 1 Golpe por turno até salvar (pág. 50). */
  queimando: boolean;
  /** Agarrado: Estorvo em tudo que não seja escapar (pág. 13). */
  agarrado: boolean;
  /** Barreira Mística / Escudo Mental: absorve o próximo Golpe. */
  barreira: boolean;
  /** Mantendo um feitiço; quebra ao sofrer um Golpe (pág. 16). */
  ancorado: boolean;

  /** Golpes que o mestre mandou e ainda não foram resolvidos. */
  golpesRecebidos: number;
  /** Jogador a quem o mestre ofereceu esta ficha; volta a vazio quando ele aceita ou recusa. */
  entregueA: string;
  /** Jogador que está usando a ficha. */
  jogadorId: string;
  /** Jogador de quem o mestre tirou a ficha; o painel dele a solta. */
  tirarDe: string;
  /** Ficha criada pelo mestre e ainda sem dono: fica fora das listas e da passagem de tempo. */
  pronta: boolean;
  /** Id do último pedido de teste do mestre que já respondeu. */
  pedidoFeito: string;
  /** Experiência disponível e dias sem comer (Mundo Devastado). */
  xp: number;
  diasSemComida: number;
}

export const PADROES_VIDA = ["Miserável", "Pobre", "Estável", "Rico", "Nobre", "Realeza"];
/** Níveis de Riqueza do cenário "Mundo Devastado" (pág. 43) — substituem os Padrões de Vida. */
export const NIVEIS_RIQUEZA = ["Liso", "Modesto", "Estável", "Brilhoso", "Cromado", "Endinheirado"];

export const FICHA_PADRAO: Ficha = {
  nome: "",
  especie: "",
  trilha: "",
  trunfosHabilidades: "",
  inclinacoes: "",
  aspectos: "",
  circuloFeiticaria: "",
  equipamento: "",
  armas: "",
  pocoes: "",
  pergaminhos: "",
  padraoVida: "Estável",
  vidaAtual: 3,
  vidaMax: 3,
  armadura: 0,
  karma: 3,
  dadosHeroicos: 1,
  resistenciaMiasma: 1,
  dadosPoder: 0,
  dadosPoderMax: 0,
  escudo: false,
  contaminacao: 0,
  contagio: "nenhum",
  atordoado: false,
  suprimentos: 5,
  suprimentosMax: 5,
  karmaRodada: -1,
  escudoRodada: -1,
  trilhaId: "",
  especieId: "",
  inclIds: "",
  traquejo: "",
  trunfosExtras: "",
  estilo: "",
  milagrosa: 6,
  karmaSessao: 3,
  heroicosSessao: 1,
  usos: "",
  queimando: false,
  agarrado: false,
  barreira: false,
  ancorado: false,
  golpesRecebidos: 0,
  entregueA: "",
  jogadorId: "",
  tirarDe: "",
  pronta: false,
  pedidoFeito: "",
  xp: 0,
  diasSemComida: 0,
};

/** Garante que um objeto vindo do storage tenha todos os campos (retrocompat). */
export function normalizarFicha(bruto: unknown): Ficha {
  if (!bruto || typeof bruto !== "object") return { ...FICHA_PADRAO };
  return { ...FICHA_PADRAO, ...(bruto as Partial<Ficha>) };
}

/**
 * Só os campos diferentes do padrão. A sala do Owlbear tem menos de 16 kB no
 * total, então não gastamos espaço com o que `normalizarFicha` repõe sozinha.
 */
export function compactarFicha(f: Ficha): Partial<Ficha> {
  return Object.fromEntries(
    Object.entries(f).filter(([k, v]) => v !== FICHA_PADRAO[k as keyof Ficha]),
  ) as Partial<Ficha>;
}

/** Edição ainda não confirmada na sala: valores novos e os que havia antes. */
export interface Pendente {
  patch: Partial<Ficha>;
  base: Partial<Ficha>;
}

/**
 * Recupera uma edição que não chegou à sala (painel fechado no meio). Só vale
 * para campos que continuam como estavam: se mudaram, ou a gravação chegou ou o
 * mestre mexeu depois, e o valor da sala prevalece.
 */
export function recuperarPendente(naSala: Ficha, p: Pendente): Partial<Ficha> {
  return Object.fromEntries(
    Object.entries(p.patch).filter(([k]) => naSala[k as keyof Ficha] === p.base[k as keyof Ficha]),
  ) as Partial<Ficha>;
}

/** Descanso (pág. 12): refeição e uma noite de sono recuperam 1 Golpe. */
export function descansar(f: Ficha): Partial<Ficha> {
  return { vidaAtual: Math.min(f.vidaMax, f.vidaAtual + 1) };
}

/** Texto do limiar de armadura: 5 => "5-6", 6 => "6", 0 => "—". */
export function textoArmadura(limiar: number): string {
  if (limiar < 2 || limiar > 6) return "—";
  return limiar >= 6 ? "6" : `${limiar}-6`;
}
