import { describe, expect, it } from "vitest";
import { adicionarDadoPoder, atacarComInimigo, avaliar, golpesDeCritico, jogarDados, livreNaRodada, rerolarHeroico, rolar } from "./ezd6";
import { FICHA_PADRAO, compactarFicha, descansar, normalizarFicha, recuperarPendente } from "./ficha";
import { avaliarConjuracao } from "./magia";
import { naturalDe } from "./salvaguarda";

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
});

describe("Dado de Poder", () => {
  it("sem Estorvo soma um Trunfo: vale o maior e nunca piora", () => {
    expect(adicionarDadoPoder(trunfo(2), 5).natural).toBe(5);
    expect(adicionarDadoPoder(trunfo(4, 2), 1).natural).toBe(4);
  });
  it("com um Estorvo os dois se anulam: vale o dado do meio", () => {
    expect(adicionarDadoPoder(estorvo(1, 5), 6)).toMatchObject({ natural: 5, umNatural: false, indiceEscolhido: 1 });
    expect(adicionarDadoPoder(estorvo(2, 5), 1).natural).toBe(2);
    expect(adicionarDadoPoder(estorvo(1, 5), 1).umNatural).toBe(true); // os 1s ainda contam
  });
  it("com dois Estorvos sobra um, e o segundo Dado de Poder anula o outro", () => {
    const um = adicionarDadoPoder(estorvo(1, 3, 5), 6);
    expect(um.natural).toBe(3);
    expect(adicionarDadoPoder(um, 6).natural).toBe(5);
  });
  it("o Dado Heroico depois do Dado de Poder mantém a conta", () => {
    expect(rerolarHeroico(adicionarDadoPoder(estorvo(1, 2), 4), 6).natural).toBe(4);
  });
  it("a salvaguarda segue a mesma regra", () => {
    expect(naturalDe({ dados: [1, 5, 6], karma: 0, limiar: 5, estorvo: true, poder: 1 })).toBe(5);
    expect(naturalDe({ dados: [2, 6], karma: 0, limiar: 5, poder: 1 })).toBe(6);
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

describe("ataque do inimigo", () => {
  const i = { acerta: 3, ataques: 1 };
  it("o 6 é crítico e continua somando", () => {
    expect(atacarComInimigo(i, faces(6, 6, 2))).toEqual({ dados: [6, 6, 2], golpes: 2 });
  });
  it("sem crítico, o 6 causa só o Golpe do acerto", () => {
    expect(atacarComInimigo({ ...i, critico: 0 }, faces(6))).toEqual({ dados: [6], golpes: 1 });
  });
  it("crítico em 5+, menos quando só o 6 acerta", () => {
    expect(atacarComInimigo({ ...i, critico: 5 }, faces(5, 5, 4)).golpes).toBe(2);
    expect(atacarComInimigo({ ...i, critico: 5, acerta: 6 }, faces(6, 5)).golpes).toBe(1);
  });
  it("arma grande, Trunfo e Estorvo", () => {
    expect(atacarComInimigo({ ...i, dano: 2 }, faces(4)).golpes).toBe(2);
    expect(atacarComInimigo({ ...i, saldo: 1 }, faces(1, 4)).golpes).toBe(1);
    expect(atacarComInimigo({ ...i, saldo: -1 }, faces(1, 4)).golpes).toBe(0);
  });
});

it("jogarDados: Trunfo vale o maior e Estorvo o menor", () => {
  expect(jogarDados(1, faces(2, 5))).toEqual({ dados: [2, 5], natural: 5 });
  expect(jogarDados(-1, faces(2, 5)).natural).toBe(2);
});
