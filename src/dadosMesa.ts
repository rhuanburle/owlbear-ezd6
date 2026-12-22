// O que mostrar quando os dados rolam na mesa, sem nada de 3D (leve e testável).

import { resumir } from "./log";
import type { LogEntry } from "./obr";

/** Conversa entre a página de fundo, a camada dos dados e o painel (só neste navegador). */
export const CANAL_DADOS = "com.ezd6.toolkit/dados";
export type MensagemDados =
  | { tipo: "pronto" } // a camada carregou e pode receber jogadas
  | { tipo: "jogar"; n: number; entrada: LogEntry; antes?: DadoNaMesa[] } // `antes`: o que esta jogada já mostrou
  | { tipo: "assentou"; id: string } // os dados pararam: o painel já pode mostrar o resultado
  | { tipo: "vazia"; n: number }; // não há mais dados na mesa; `n` = última jogada recebida

export const MAX_DADOS = 20;

export interface DadoNaMesa {
  valor: number;
  cor: string;
  /** Falso para o dado descartado pelo Trunfo ou Estorvo. */
  vale: boolean;
}

const COR_OPOSICAO = "#3f3f46";
const COR_INIMIGO = "#991b1b";
const COR_MIASMA = "#15803d";

export function dadosDaEntrada(e: LogEntry): DadoNaMesa[] {
  const cor = e.tipo === "miasma" ? COR_MIASMA : e.tipo === "info" && e.icone === "👹" ? COR_INIMIGO : e.cor;
  const meus = resumir(e).dados.map((d) => ({ ...d, cor, vale: e.tipo === "miasma" || d.vale }));
  const criticos = e.tipo === "rolagem" ? e.criticos.map((c) => ({ valor: c.natural, cor, vale: true })) : [];
  const contra = e.tipo === "magia" ? e.oposicao : e.tipo === "info" ? (e.contra ?? []) : [];
  return [...meus, ...criticos, ...contra.map((valor) => ({ valor, cor: COR_OPOSICAO, vale: true }))].slice(0, MAX_DADOS);
}

/**
 * Compara o que já está na mesa com a jogada atualizada: `fica[i]` é o dado novo que
 * corresponde ao antigo `i` (ou -1, se ele sai); `entram` são os que precisam rolar.
 */
export function compararDados(
  antes: DadoNaMesa[],
  depois: DadoNaMesa[],
  rerolado?: number,
): { fica: number[]; entram: number[] } {
  const livres = new Set(depois.keys());
  // Dado jogado de novo: rola na mesa mesmo se o valor sair igual ao anterior.
  if (rerolado !== undefined && livres.has(rerolado)) livres.delete(rerolado);
  const fica = antes.map((a) => {
    const j = [...livres].find((i) => depois[i].valor === a.valor && depois[i].cor === a.cor);
    if (j === undefined) return -1;
    livres.delete(j);
    return j;
  });
  if (rerolado !== undefined && rerolado < depois.length) livres.add(rerolado);
  return { fica, entram: [...livres].sort((a, b) => a - b) };
}

const LOCAL_LIGADO = "ezd6-toolkit-dados-3d";

/** Preferência de cada pessoa, guardada no navegador. */
export function dadosNaMesaLigados(): boolean {
  try {
    return localStorage.getItem(LOCAL_LIGADO) !== "nao";
  } catch {
    return true;
  }
}

export function ligarDadosNaMesa(sim: boolean): void {
  try {
    localStorage.setItem(LOCAL_LIGADO, sim ? "sim" : "nao");
  } catch {
    /* sem armazenamento: fica ligado */
  }
}
