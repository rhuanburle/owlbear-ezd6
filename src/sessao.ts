// Passagem de tempo: rodada, cena, dia e sessão. Puro e testável.

import { lista, temOpcao } from "./catalogo";
import type { Habilidade } from "./catalogo";
import type { Rodada } from "./ezd6";
import type { Ficha } from "./ficha";

const PREFIXO = { sessao: "s", dia: "d", cena: "c" } as const;

/** Marca que identifica um uso da habilidade; null quando não há limite. */
function marca(h: Pick<Habilidade, "id" | "escopo">, emCombate: boolean, rodada: Rodada): string | null {
  if (h.escopo === "livre") return null;
  if (h.escopo === "rodada") return emCombate ? `r${rodada.id}:${h.id}` : null;
  return `${PREFIXO[h.escopo]}:${h.id}`;
}

type Uso = Pick<Habilidade, "id" | "escopo">;

export function disponivel(f: Ficha, h: Uso, emCombate: boolean, rodada: Rodada): boolean {
  const m = marca(h, emCombate, rodada);
  return !m || !lista(f.usos).includes(m);
}

export function marcarUso(f: Ficha, h: Uso, emCombate: boolean, rodada: Rodada): string {
  const m = marca(h, emCombate, rodada);
  if (!m) return f.usos;
  // Marcas de rodadas antigas não servem mais: não deixar acumular na sala.
  const atuais = lista(f.usos).filter((u) => !/^r\d/.test(u) || u.startsWith(`r${rodada.id}:`));
  return [...new Set([...atuais, m])].join(",");
}

const semUsos = (f: Ficha, ...prefixos: string[]) =>
  lista(f.usos).filter((u) => !prefixos.some((p) => u.startsWith(p))).join(",");

export const novaCena = (f: Ficha): Partial<Ficha> => ({ usos: semUsos(f, "c:", "r"), atordoado: false });

/** Começo de sessão: Karma, Dados Heroicos e de Poder voltam ao inicial (págs. 7–8; MD 109–110). */
export function novaSessao(f: Ficha, cenario: boolean): Partial<Ficha> {
  return {
    karma: f.karmaSessao,
    dadosHeroicos: f.heroicosSessao,
    dadosPoder: f.dadosPoderMax,
    usos: semUsos(f, "s:", "c:", "r"),
    ...(cenario ? { xp: f.xp + 1 } : {}),
  };
}

/** Marca em `usos`: já comeu ontem e hoje não precisa. */
const SACIADO = "m:saciado";

/**
 * Fim do dia. Básico: refeição e descanso curam 1 Golpe (pág. 12). No Mundo
 * Devastado também come (e gasta munição), sofre fome após 3 dias, a doença
 * impede a cura e tira 1 Golpe, e volta 1 Dado de Poder (págs. 45, 104 e 110).
 * O Clone cura 1 Golpe por hora (pág. 16), então acorda inteiro.
 */
export function fimDoDia(f: Ficha, cenario: boolean, municao = 0): Partial<Ficha> {
  const usos = semUsos(f, "d:", "c:", "r");
  const curar = (n: number) => (f.vidaAtual <= 0 ? 0 : Math.min(f.vidaMax, f.vidaAtual + n));
  if (!cenario) return { usos, vidaAtual: curar(1) };

  const deGraca = lista(f.traquejo).includes("estomago");
  // Metabolismo Lento: uma refeição vale por dois dias (MD pág. 34).
  const saciado = lista(f.usos).includes(SACIADO);
  const comeu = deGraca || saciado || f.suprimentos > 0;
  const suprimentos = Math.max(0, f.suprimentos - (deGraca || saciado ? 0 : 1) - municao);
  const diasSemComida = comeu ? 0 : f.diasSemComida + 1;
  let vidaAtual = f.vidaAtual;
  if (f.contagio === "doente" || diasSemComida > 3) vidaAtual = Math.max(0, f.vidaAtual - 1);
  else if (comeu) vidaAtual = curar(temOpcao(f, "verme") || f.trilhaId === "clone" ? f.vidaMax : temOpcao(f, "pele") ? 2 : 1);
  const usosHoje = lista(usos).filter((u) => u !== SACIADO);
  if (temOpcao(f, "metabolismo") && comeu && !deGraca && !saciado) usosHoje.push(SACIADO);
  return {
    usos: usosHoje.join(","),
    vidaAtual,
    suprimentos,
    diasSemComida,
    dadosPoder: Math.min(f.dadosPoderMax, f.dadosPoder + 1),
    contaminacao: temOpcao(f, "rins") ? Math.max(0, f.contaminacao - 1) : f.contaminacao,
  };
}
