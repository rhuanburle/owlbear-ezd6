import { describe, expect, it } from "vitest";
import { adicionarDadoPoder, avaliar, golpesDeCritico, livreNaRodada, rerolarHeroico, rolar } from "./ezd6";
import { FICHA_PADRAO, compactarFicha, descansar, normalizarFicha, recuperarPendente } from "./ficha";
import { avaliarConjuracao } from "./magia";

/** RNG que devolve as faces pedidas, em ordem. */
const faces = (...f: number[]) => () => (f.shift()! - 1) / 6 + 0.01;
const estorvo = (...f: number[]) => rolar({ alvo: 3, trunfos: 0, estorvos: f.length - 1 }, faces(...f));
const trunfo = (...f: number[]) => rolar({ alvo: 3, trunfos: f.length - 1, estorvos: 0 }, faces(...f));

describe("Dado Heroico", () => {
  it("com Estorvo continua valendo o menor", () => {
    const r = rerolarHeroico(estorvo(1, 2), 6);
    expect(r.dados).toEqual([6, 2]);
    expect(r.natural).toBe(2);
    expect(avaliar(r, 0).desfecho).toBe("falha");
  });
  it("com Trunfo nunca piora", () => {
    expect(rerolarHeroico(trunfo(3, 2), 1).natural).toBe(3);
    expect(rerolarHeroico(trunfo(3, 2), 5).natural).toBe(5);
  });
  it("com um dado só, vale o novo", () => {
    const r = rerolarHeroico(trunfo(4), 1);
    expect(r).toMatchObject({ natural: 1, umNatural: true, indiceEscolhido: 0 });
  });
  it("depois do Dado de Poder, vale o maior", () => {
    expect(rerolarHeroico(adicionarDadoPoder(estorvo(1, 2), 4), 3).natural).toBe(4);
  });
});

describe("rolagem", () => {
  it("Karma não salva um 1 natural", () => {
    expect(avaliar(trunfo(1), 5).desfecho).toBe("falha");
    expect(avaliar(trunfo(2), 1).desfecho).toBe("sucesso");
  });
  it("crítico acumula Golpes até sair menos que 6", () => {
    expect(golpesDeCritico([{ natural: 6, karma: 0 }, { natural: 4, karma: 2 }, { natural: 3, karma: 0 }])).toBe(3);
  });
  it("uso único por rodada só vale em combate", () => {
    expect(livreNaRodada(4, true, { id: 4, numero: 1 })).toBe(false);
    expect(livreNaRodada(4, true, { id: 5, numero: 2 })).toBe(true);
    expect(livreNaRodada(4, false, { id: 4, numero: 1 })).toBe(true);
  });
});

describe("magia", () => {
  it("resistência 1 é instantânea, sem rolar NP", () => {
    expect(avaliarConjuracao([], [1], false).desfecho).toBe("instantanea");
  });
  it("1 no NP falha, salvo Refluxo", () => {
    expect(avaliarConjuracao([1, 6], [3], false).desfecho).toBe("falha-1");
    expect(avaliarConjuracao([1, 6], [3], true)).toMatchObject({ desfecho: "sucesso-refluxo", golpesRefluxo: 1 });
  });
});

describe("ficha", () => {
  it("compactar e normalizar devolvem a mesma ficha", () => {
    const f = { ...FICHA_PADRAO, nome: "Eve", vidaAtual: 0, armadura: 5 };
    expect(compactarFicha(f)).toEqual({ nome: "Eve", vidaAtual: 0, armadura: 5 });
    expect(normalizarFicha(compactarFicha(f))).toEqual(f);
  });
  it("descanso cura 1 Golpe, até o máximo", () => {
    expect(descansar({ ...FICHA_PADRAO, vidaAtual: 1 }).vidaAtual).toBe(2);
    expect(descansar(FICHA_PADRAO).vidaAtual).toBe(3);
  });
  it("recupera só a edição que não chegou à sala", () => {
    const naSala = { ...FICHA_PADRAO, nome: "", karma: 7 }; // o mestre mudou o Karma
    const p = { patch: { nome: "Eve", karma: 2 }, base: { nome: "", karma: 3 } };
    expect(recuperarPendente(naSala, p)).toEqual({ nome: "Eve" });
  });
});

it("Talento Psíquico falha também com 2", () => {
  expect(avaliarConjuracao([2, 6], [3], false).desfecho).toBe("sucesso");
  expect(avaliarConjuracao([2, 6], [3], false, 2)).toMatchObject({ desfecho: "falha-1", golpesRefluxo: 1 });
});
