// Salvaguardas: uma linha por Golpe recebido. Puro e testável.
import { indiceQueVale } from "./ezd6";

export interface Linha {
  dados: number[];
  karma: number;
  /** Rolar >= este valor evita o Golpe; 0 = sem chance (sem armadura). */
  limiar: number;
  /** Com Estorvo vale o menor dado. */
  estorvo?: boolean;
  /** Dados de Poder somados; cada um anula um Estorvo. */
  poder?: number;
  /** Evitado sem depender do dado (barreira, truque…). */
  evitado?: string;
}

export const naturalDe = (l: Linha): number =>
  l.dados.length === 0 ? 0 : l.dados[indiceQueVale(l.dados, !!l.estorvo, l.poder)];
export const valorDe = (l: Linha): number => Math.min(6, naturalDe(l) + l.karma);

export function salvou(l: Linha): boolean {
  if (l.evitado) return true;
  return l.limiar >= 2 && naturalDe(l) !== 1 && valorDe(l) >= l.limiar;
}

/** Karma que falta para salvar, ou null quando o Karma não resolve (1 natural, sem armadura). */
export function karmaParaSalvar(l: Linha): number | null {
  if (salvou(l) || l.limiar < 2 || naturalDe(l) <= 1) return null;
  return l.limiar - valorDe(l);
}

/** Dado Heroico: joga de novo o menor dado; o Karma já gasto continua valendo. */
export function rerolarLinha(l: Linha, novo: number): Linha {
  const dados = l.dados.slice();
  dados[dados.indexOf(Math.min(...dados))] = novo;
  return { ...l, dados };
}

export const golpesSofridos = (ls: Linha[]): number => ls.filter((l) => !salvou(l)).length;
