import { describe, expect, it } from "vitest";
import {
  INCLINACOES, TRILHAS, TRILHAS_MD, criticoDe, efeitos, faltamPorLista, inclinacaoRepetida,
  defesasDe, inclinacaoPorId, listasDe, montarFicha, mutacoesPendentes, quantasInclinacoes, semSobras,
} from "./catalogo";
import type { Escolhas } from "./catalogo";
import { avaliar, golpesDeCritico, karmaQueFalta, rolar } from "./ezd6";
import { FICHA_PADRAO } from "./ficha";
import type { Ficha } from "./ficha";
import { golpesSofridos, karmaParaSalvar, rerolarLinha, salvou } from "./salvaguarda";
import { disponivel, fimDoDia, marcarUso, novaCena, novaSessao } from "./sessao";
import { colidir } from "./veiculo";
import { FICHAS_PRONTAS } from "./prontas";

const faces = (...f: number[]) => () => (f.shift()! - 1) / 6 + 0.01;
const base: Escolhas = {
  nome: "Eve", trilhaId: "guerreiro", especieId: "humano", inclinacoes: [], traquejo: "",
  circulo: "", acaoExtra: "", aspectos: [], armas: "",
};
const criar = (e: Partial<Escolhas>, md = false): Ficha => ({ ...FICHA_PADRAO, ...montarFicha({ ...base, ...e }, md) });
const daAcao = (f: Ficha, acao: string) => efeitos(f).trunfos.filter((t) => t.acao === acao && !t.se).length;

describe("catálogo", () => {
  it("não tem ids repetidos", () => {
    const ids = Object.values(INCLINACOES).flat().map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    const tr = [...TRILHAS, ...TRILHAS_MD].map((i) => i.id);
    expect(new Set(tr).size).toBe(tr.length);
  });
});

describe("criação", () => {
  it("preenche a ficha pela Trilha e inclinações", () => {
    const f = criar({ trilhaId: "brutamonte", inclinacoes: ["bencao", "predestinado"] });
    expect(f).toMatchObject({ vidaMax: 5, vidaAtual: 5, armadura: 6, karma: 6, dadosHeroicos: 2, heroicosSessao: 2 });
  });
  it("conta as inclinações", () => {
    expect(quantasInclinacoes({ trilhaId: "desbravador", especieId: "humano" }, false)).toBe(4);
    expect(quantasInclinacoes({ trilhaId: "gatuno", especieId: "elfo" }, false)).toBe(2);
    expect(quantasInclinacoes({ trilhaId: "faztudo", especieId: "" }, true)).toBe(7);
  });
  it("Mundo Devastado: bônus e mínimos por lista", () => {
    expect(criar({ trilhaId: "ermos", traquejo: "maquina" }, true).vidaMax).toBe(4);
    expect(criar({ trilhaId: "mutante", inclinacoes: ["escamas"] }, true).armadura).toBe(4);
    expect(faltamPorLista({ ...base, trilhaId: "mutante", inclinacoes: ["escamas"] })).toHaveLength(2);
  });
  it("Trunfo de luta não acumula com a Trilha", () => {
    expect(inclinacaoRepetida("guerreiro", inclinacaoPorId("combatente")!)).toBe(true);
    expect(inclinacaoRepetida("guerreiro", inclinacaoPorId("pontaria")!)).toBe(false);
    expect(daAcao(criar({ inclinacoes: ["combatente"] }), "corpo")).toBe(1);
  });
});

describe("Guerreiro", () => {
  it("duas armas somam um Trunfo", () => {
    expect(daAcao({ ...criar({}), estilo: "duas-armas" }, "corpo")).toBe(2);
  });
  it("duas mãos: crítico em 5, se 5 bastar para acertar", () => {
    const f = { ...criar({}), estilo: "duas-maos" };
    const criticoEm = criticoDe(f, "corpo");
    const cinco = (alvo: 3 | 6) => ({ ...rolar({ alvo, trunfos: 0, estorvos: 0 }, faces(5)), criticoEm });
    expect(avaliar(cinco(3), 0).desfecho).toBe("critico");
    expect(avaliar(cinco(6), 0).desfecho).toBe("falha");
    expect(criticoDe(f, "disparo")).toBe(6);
    expect(golpesDeCritico([{ natural: 5, karma: 0 }, { natural: 4, karma: 0 }], 5)).toBe(2);
  });
});

it("Karma que falta para acertar e para o crítico", () => {
  const r = (n: number) => rolar({ alvo: 4, trunfos: 0, estorvos: 0 }, faces(n));
  expect(karmaQueFalta(r(2), 0)).toEqual({ sucesso: 2, critico: 4 });
  expect(karmaQueFalta(r(4), 0)).toEqual({ sucesso: null, critico: 2 });
  expect(karmaQueFalta(r(1), 0)).toEqual({ sucesso: null, critico: null });
});

describe("salvaguarda", () => {
  const l = (limiar: number, ...dados: number[]) => ({ dados, karma: 0, limiar });
  it("conta os Golpes que passaram", () => {
    expect(golpesSofridos([l(5, 5), l(5, 4), { ...l(5, 1), evitado: "Barreira" }, l(0)])).toBe(2);
  });
  it("Karma e Dado Heroico", () => {
    expect(karmaParaSalvar(l(5, 3))).toBe(2);
    expect(karmaParaSalvar(l(5, 1))).toBeNull();
    expect(karmaParaSalvar(l(0))).toBeNull();
    expect(salvou(rerolarLinha(l(6, 1, 3), 6))).toBe(true);
  });
});

describe("tempo", () => {
  const rodada = { id: 7, numero: 2 };
  it("usos voltam no momento certo", () => {
    let f: Ficha = { ...FICHA_PADRAO };
    const luz = { id: "luz", escopo: "dia" as const };
    const truque = { id: "truques", escopo: "rodada" as const };
    f = { ...f, usos: marcarUso(f, luz, true, rodada) };
    f = { ...f, usos: marcarUso(f, truque, true, rodada) };
    expect(disponivel(f, luz, true, rodada)).toBe(false);
    expect(disponivel(f, truque, true, rodada)).toBe(false);
    expect(disponivel(f, truque, true, { id: 8, numero: 3 })).toBe(true);
    expect(disponivel({ ...f, ...novaCena(f) }, luz, true, rodada)).toBe(false);
    expect(disponivel({ ...f, ...fimDoDia(f, false) }, luz, true, rodada)).toBe(true);
  });
  it("nova sessão volta Karma e Dados Heroicos ao inicial", () => {
    const f = { ...FICHA_PADRAO, karma: 0, dadosHeroicos: 0, karmaSessao: 6 };
    expect(novaSessao(f, false)).toMatchObject({ karma: 6, dadosHeroicos: 1 });
    expect(novaSessao(f, false).xp).toBeUndefined();
    expect(novaSessao(f, true).xp).toBe(1);
  });
  it("fim do dia no Mundo Devastado", () => {
    const f = { ...FICHA_PADRAO, vidaAtual: 1, suprimentos: 2 };
    expect(fimDoDia(f, true, 1)).toMatchObject({ vidaAtual: 2, suprimentos: 0, diasSemComida: 0 });
    expect(fimDoDia({ ...f, suprimentos: 0, diasSemComida: 2 }, true)).toMatchObject({ vidaAtual: 1, diasSemComida: 3 });
    expect(fimDoDia({ ...f, suprimentos: 0, diasSemComida: 3 }, true)).toMatchObject({ vidaAtual: 0 });
    expect(fimDoDia({ ...f, contagio: "doente" }, true).vidaAtual).toBe(0);
    expect(fimDoDia({ ...f, vidaAtual: 0 }, false).vidaAtual).toBe(0);
  });
});

describe("colisão", () => {
  it("vencendo: dano e TM do alvo, com salvaguardas", () => {
    // duelo 5×2, dano médio (1D6) 2, TM 3 (falha: 1 Golpe), estruturais do leve (6): 6, 1, 1
    const c = colidir("medio", "leve", 0, 0, faces(5, 2, 2, 3, 6, 1, 1));
    expect(c).toMatchObject({ resultado: "venceu", dano: 2, golpesAlvo: 2, golpesAtacante: 0, tmAtacante: null });
  });
  it("perdendo: só o atacante testa", () => {
    const c = colidir("medio", "leve", 0, 0, faces(2, 5, 4));
    expect(c).toMatchObject({ resultado: "perdeu", dano: 0, golpesAlvo: 0, golpesAtacante: 0, tmAlvo: null });
  });
});

describe("regras revistas", () => {
  it("treinamento e inclinação não dão dois Trunfos na mesma ação", () => {
    const f = criar({ trilhaId: "escaldo", inclinacoes: ["combatente"], acaoExtra: "corpo" });
    expect(daAcao(f, "corpo")).toBe(1);
  });
  it("Atirador não soma com o Trunfo do Caçador", () => {
    const f = criar({ trilhaId: "cacador", inclinacoes: ["atirador"] }, true);
    expect(efeitos(f).trunfos.filter((t) => t.acao === "disparo")).toEqual([{ acao: "disparo", origem: "Atirador(a)" }]);
  });
  it("Androide e Clone não podem ter mutação, poder psíquico nem verme", () => {
    for (const id of ["colateral", "talento-psi", "verme"]) {
      expect(inclinacaoRepetida("androide", inclinacaoPorId(id)!)).toBe(true);
      expect(inclinacaoRepetida("mutante", inclinacaoPorId(id)!)).toBe(false);
    }
  });
  it("refazer a personagem não herda condições da anterior", () => {
    const f = { ...FICHA_PADRAO, queimando: true, xp: 9, ...montarFicha(base, false) };
    expect(f).toMatchObject({ queimando: false, xp: 0 });
  });
  it("Metabolismo Lento come um dia sim, outro não, e cura nos dois", () => {
    let f = { ...criar({ trilhaId: "clone", inclinacoes: ["metabolismo"] }, true), vidaAtual: 1, suprimentos: 3 };
    f = { ...f, ...fimDoDia(f, true) };
    expect(f).toMatchObject({ suprimentos: 2, vidaAtual: f.vidaMax });
    f = { ...f, vidaAtual: 1, ...fimDoDia({ ...f, vidaAtual: 1 }, true) };
    expect(f).toMatchObject({ suprimentos: 2, vidaAtual: f.vidaMax });
    f = { ...f, ...fimDoDia(f, true) };
    expect(f.suprimentos).toBe(1);
  });
  it("com Estorvo a salvaguarda usa o menor dado", () => {
    expect(salvou({ dados: [2, 6], karma: 0, limiar: 5 })).toBe(true);
    expect(salvou({ dados: [2, 6], karma: 0, limiar: 5, estorvo: true })).toBe(false);
  });
});

describe("mutação ganha por inclinação", () => {
  it("Efeito Colateral abre uma Mutação Física a mais", () => {
    const e = { ...base, trilhaId: "cacador", inclinacoes: ["colateral"] };
    expect(quantasInclinacoes(e, true)).toBe(5);
    expect(listasDe("cacador", e.inclinacoes)).toContainEqual({ lista: "fisica", min: 1, max: 1 });
    expect(faltamPorLista(e)).toEqual(["1 de Mutações Físicas"]);
    expect(mutacoesPendentes(criar(e, true))).toEqual(["fisica"]);
    expect(mutacoesPendentes(criar({ ...e, inclinacoes: ["colateral", "papo"] }, true))).toEqual([]);
    expect(semSobras("cacador", ["papo", "acrobata"])).toEqual(["acrobata"]);
  });
  it("no Mutante soma ao mínimo da Trilha", () => {
    expect(listasDe("mutante", ["colateral"])).toContainEqual({ lista: "fisica", min: 3 });
  });
});

it("o mestre vê o que dificulta acertar a personagem", () => {
  expect(defesasDe(criar({ especieId: "halfling", inclinacoes: ["fiel"] }))).toHaveLength(2);
});

it("as fichas prontas batem com os números impressos", () => {
  const numeros = FICHAS_PRONTAS.map(({ ficha: f }) => [f.vidaMax, f.armadura, f.milagrosa, f.karma, f.dadosHeroicos]);
  expect(numeros).toEqual([
    [5, 6, 6, 3, 1], [3, 6, 6, 6, 1], [3, 5, 6, 3, 2], [3, 5, 5, 3, 1], [3, 6, 6, 3, 1], [3, 5, 6, 6, 1],
    [3, 6, 6, 6, 1],
  ]);
});
