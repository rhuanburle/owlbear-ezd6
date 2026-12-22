// Núcleo de regras do EZD6 — puro, sem dependência de UI ou do Owlbear.
// Assim conseguimos testar a mecânica isoladamente no terminal.
//
// Ponto importante do sistema: o KARMA é gasto DEPOIS de ver o dado. Por isso
// a rolagem é "crua" (função `rolar`) e a aplicação de Karma é uma avaliação
// posterior (`avaliar`), que pode transformar uma falha em sucesso ou, ao
// alcançar 6, em crítico.

export type Difficulty = 2 | 3 | 4 | 5 | 6;

export const DIFICULDADES: { valor: Difficulty; nome: string }[] = [
  { valor: 2, nome: "Fácil" },
  { valor: 3, nome: "Normal" },
  { valor: 4, nome: "Difícil" },
  { valor: 5, nome: "Muito Difícil" },
  { valor: 6, nome: "Super Difícil" },
];

export type Modo = "normal" | "trunfo" | "estorvo";
export type Desfecho = "falha" | "sucesso" | "critico";

export interface RollInput {
  /** Número alvo da ação (2 a 6). */
  alvo: Difficulty;
  /** Quantidade de Trunfos (dados extras, pega o MAIOR). */
  trunfos: number;
  /** Quantidade de Estorvos (dados extras, pega o MENOR). */
  estorvos: number;
}

/** Resultado "cru" de uma rolagem, antes de qualquer Karma. */
export interface Rolagem {
  /** Todos os dados que foram rolados. */
  dados: number[];
  /** Índice do dado que ficou valendo (o maior ou o menor). */
  indiceEscolhido: number;
  /** Valor natural do dado escolhido. */
  natural: number;
  modo: Modo;
  alvo: Difficulty;
  /** True quando o dado natural é 1 (falha garantida; Karma não altera, só o Dado Heroico). */
  umNatural: boolean;
  /** Menor valor que é crítico (padrão 6; Golpes Brutais do Guerreiro, 5). */
  criticoEm?: number;
  /** Dados de Poder somados depois da jogada; cada um anula um Estorvo. */
  poder?: number;
}

export type RNG = () => number; // retorna [0, 1)

const rolarD6 = (rng: RNG): number => Math.floor(rng() * 6) + 1;

/** Rola um único d6 (usado na confirmação de crítico). */
export function rolarUmDado(rng: RNG = Math.random): number {
  return rolarD6(rng);
}

/**
 * Executa uma rolagem crua de EZD6 (sem Karma).
 *
 * Trunfo e Estorvo se cancelam. O saldo líquido define quantos dados extras
 * entram: saldo positivo => pega o MAIOR; saldo negativo => pega o MENOR.
 */
export function rolar(input: RollInput, rng: RNG = Math.random): Rolagem {
  const saldo = (input.trunfos | 0) - (input.estorvos | 0);
  const qtdDados = 1 + Math.abs(saldo);
  const dados = Array.from({ length: qtdDados }, () => rolarD6(rng));

  let modo: Modo = "normal";
  let indiceEscolhido = 0;
  if (saldo > 0) {
    modo = "trunfo";
    indiceEscolhido = dados.reduce((maior, v, i) => (v > dados[maior] ? i : maior), 0);
  } else if (saldo < 0) {
    modo = "estorvo";
    indiceEscolhido = dados.reduce((menor, v, i) => (v < dados[menor] ? i : menor), 0);
  }

  const natural = dados[indiceEscolhido];
  return { dados, indiceEscolhido, natural, modo, alvo: input.alvo, umNatural: natural === 1 };
}

export interface Avaliacao {
  /** Karma efetivamente aplicado (0 se for um 1 natural). */
  karmaAplicado: number;
  /** Valor final = natural + karma, limitado a 6. */
  valorFinal: number;
  desfecho: Desfecho;
}

/**
 * Aplica o Karma gasto (pós-rolagem) sobre a rolagem e decide o desfecho.
 * - 1 natural continua falha (Karma não ajuda).
 * - Valor final 6 (natural ou alcançado via Karma) = crítico.
 * - Caso contrário, sucesso se valor final >= alvo.
 */
export function avaliar(r: Rolagem, karma: number): Avaliacao {
  const karmaAplicado = r.umNatural ? 0 : Math.max(0, Math.floor(karma));
  const valorFinal = Math.min(6, r.natural + karmaAplicado);

  let desfecho: Desfecho;
  if (r.umNatural) desfecho = "falha";
  else if (valorFinal >= 6 || (valorFinal >= (r.criticoEm ?? 6) && valorFinal >= r.alvo)) desfecho = "critico";
  else if (valorFinal >= r.alvo) desfecho = "sucesso";
  else desfecho = "falha";

  return { karmaAplicado, valorFinal, desfecho };
}

// ---------- Confirmação de crítico (Regra de Crítico, pág. 12) ----------
// Ao tirar 6 você tem 1 Golpe. Rola-se um novo dado; a cada 6 (natural ou
// alcançado com Karma) acumula-se +1 Golpe e rola-se de novo. Para no primeiro
// dado que ficar abaixo de 6. Nas confirmações o Karma PODE empurrar qualquer
// dado até 6 ("...até o Karma acabar").

export interface DadoCritico {
  natural: number;
  karma: number;
}

export const valorCritico = (d: DadoCritico): number =>
  Math.min(6, d.natural + Math.max(0, Math.floor(d.karma)));

/** Golpes = 1 (do 6 original) + 1 por cada dado de confirmação que chegou a 6. */
export function golpesDeCritico(criticos: DadoCritico[], criticoEm = 6): number {
  let seises = 0;
  for (const d of criticos) {
    if (valorCritico(d) >= criticoEm) seises++;
    else break;
  }
  return 1 + seises;
}

/** A confirmação ainda pode continuar? (vazia, ou o último dado chegou a 6.) */
export function critAberto(criticos: DadoCritico[], criticoEm = 6): boolean {
  if (criticos.length === 0) return true;
  return valorCritico(criticos[criticos.length - 1]) >= criticoEm;
}

/** Karma que falta para acertar e para chegar ao crítico (null: não precisa ou não adianta). */
export function karmaQueFalta(r: Rolagem, karma: number): { sucesso: number | null; critico: number | null } {
  const { desfecho, valorFinal } = avaliar(r, karma);
  if (r.umNatural || desfecho === "critico") return { sucesso: null, critico: null };
  return {
    sucesso: desfecho === "falha" ? r.alvo - valorFinal : null,
    critico: Math.max(r.criticoEm ?? 6, r.alvo) - valorFinal,
  };
}

/** Duelo (pág. 13): vence o maior; empate continua a disputa. */
export function duelo(meu: number, deles: number): "venceu" | "empate" | "perdeu" {
  return meu > deles ? "venceu" : meu === deles ? "empate" : "perdeu";
}

export function textoDesfecho(desfecho: Desfecho, umNatural: boolean, emCombate = false): string {
  switch (desfecho) {
    case "critico":
      // Um 6 é sempre sucesso garantido (pág. 7). O acerto CRÍTICO com Golpes
      // adicionais só existe em combate (pág. 12).
      return emCombate ? "CRÍTICO!" : "Sucesso garantido!";
    case "sucesso":
      return "Sucesso";
    case "falha":
      return umNatural ? "Falha (1 natural)" : "Falha";
  }
}

// ---------- Regras do cenário "Mundo Devastado" (suplemento) ----------

/**
 * Resistência ao Miasma (pág. 103): rola um conjunto de d6 (a quantidade é o
 * valor de resistência da personagem) e você se salva se sair PELO MENOS UM 6.
 * Também é como PNJs com resistência ao miasma fazem suas salvaguardas.
 */
export function rolarPoolMiasma(qtd: number, rng: RNG = Math.random): number[] {
  const n = Math.max(1, Math.floor(qtd));
  return Array.from({ length: n }, () => rolarD6(rng));
}

/** Sucesso na resistência ao miasma: qualquer 6 no conjunto salva. */
export function sucessoMiasma(dados: number[]): boolean {
  return dados.includes(6);
}

/**
 * Índice do dado que vale. Com Trunfo é o maior e com Estorvo o menor; cada Dado de
 * Poder anula um Estorvo, isto é, sobe uma posição a partir do menor.
 */
export function indiceQueVale(dados: number[], comEstorvo: boolean, poder = 0): number {
  const ordem = dados.map((_, i) => i).sort((a, b) => dados[a] - dados[b]);
  return ordem[comEstorvo ? Math.min(poder, ordem.length - 1) : ordem.length - 1];
}

/** Joga 1 dado, mais um por ponto de saldo: positivo é Trunfo (vale o maior), negativo é Estorvo (o menor). */
export function jogarDados(saldo: number, rng: RNG = Math.random): { dados: number[]; natural: number } {
  const dados = Array.from({ length: 1 + Math.abs(saldo) }, () => rolarD6(rng));
  return { dados, natural: dados[indiceQueVale(dados, saldo < 0)] };
}

export interface AtaqueInimigo {
  acerta: number;
  ataques: number;
  /** Trunfo (1) ou Estorvo (-1) no ataque. */
  saldo?: number;
  /** Golpes de cada acerto: armas grandes causam 2 (básico, pág. 12). */
  dano?: number;
  /** Crítico com 6 (padrão), com 5+ (criaturas grandes) ou nunca (0: zumbi, enxame…). */
  critico?: number;
}

/** Rola todos os ataques do inimigo; cada crítico soma 1 Golpe e rola de novo (págs. 12 e 54). */
export function atacarComInimigo(i: AtaqueInimigo, rng: RNG = Math.random): { dados: number[]; golpes: number } {
  const dados: number[] = [];
  let golpes = 0;
  // O 5 só é crítico se bastar para acertar (pág. 59).
  const criticoEm = i.critico === 0 ? 7 : Math.max(i.critico ?? 6, i.acerta === 6 ? 6 : 0);
  for (let k = 0; k < i.ataques; k++) {
    const jogada = jogarDados(i.saldo ?? 0, rng);
    dados.push(...jogada.dados);
    let d = jogada.natural;
    if (d === 1 || d < i.acerta) continue;
    golpes += i.dano ?? 1;
    while (d >= criticoEm) {
      d = rolarD6(rng);
      dados.push(d);
      if (d >= criticoEm) golpes++;
    }
  }
  return { dados, golpes };
}

function reavaliar(r: Rolagem, dados: number[], poder = r.poder): Rolagem {
  const indiceEscolhido = indiceQueVale(dados, r.modo === "estorvo", poder);
  const natural = dados[indiceEscolhido];
  return { ...r, dados, indiceEscolhido, natural, umNatural: natural === 1, ...(poder ? { poder } : {}) };
}

/**
 * Dado de Poder (MD pág. 110): não substitui dados, só acrescenta um, "como um Trunfo,
 * mas que é rolado depois". Trunfo e Estorvo se anulam (básico, pág. 6): sem Estorvo vale
 * o maior; com um Estorvo, nem o menor nem o maior, vale o dado do meio.
 */
export function adicionarDadoPoder(r: Rolagem, novo: number): Rolagem {
  return reavaliar(r, [...r.dados, novo], (r.poder ?? 0) + 1);
}

/**
 * Dado Heroico (pág. 7): joga novamente UM dado e reavalia o conjunto inteiro.
 * Re-rola sempre o menor dado, que é a melhor escolha possível: nunca piora com
 * Trunfo e, com Estorvo, é o que pode melhorar o resultado.
 */
export function rerolarHeroico(r: Rolagem, novo: number): Rolagem {
  const dados = r.dados.slice();
  dados[dados.indexOf(Math.min(...dados))] = novo;
  return reavaliar(r, dados);
}

/** Rodada de combate: `id` só cresce (marca o que já foi usado); `numero` é o exibido. */
export interface Rodada {
  id: number;
  numero: number;
}

/** Recurso de 1 uso por rodada (Karma por falha, escudo). Fora de combate não há rodada. */
export function livreNaRodada(usadoEm: number, emCombate: boolean, rodada: Rodada): boolean {
  return !emCombate || usadoEm !== rodada.id;
}

/** Níveis de cobertura em tiroteios (pág. 101): dificuldade para ACERTAR quem se protege. */
export const COBERTURA: { valor: Difficulty; nome: string }[] = [
  { valor: 4, nome: "Leve / esparsa" },
  { valor: 5, nome: "Ruínas / média" },
  { valor: 6, nome: "Fortificação / densa" },
];
