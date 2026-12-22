import { expect, it } from "vitest";
import { compararDados, dadosDaEntrada } from "./dadosMesa";
import type { LogEntry } from "./obr";
import { rolar } from "./ezd6";

const base = { id: "1", autor: "Eve", cor: "#ff0000", timestamp: 0 };
const d = (...valores: number[]) => valores.map((valor) => ({ valor, cor: "#fff", vale: true }));

it("a jogada mostra os dados, os críticos e marca o descartado", () => {
  const rolagem = { ...rolar({ alvo: 3, trunfos: 1, estorvos: 0 }), dados: [2, 6], indiceEscolhido: 1, natural: 6 };
  const e: LogEntry = { ...base, tipo: "rolagem", rolagem, karma: 0, criticos: [{ natural: 4, karma: 0 }], combate: true };
  expect(dadosDaEntrada(e).map((x) => [x.valor, x.vale])).toEqual([[2, false], [6, true], [4, true]]);
});

it("gastar Karma não rola nada; um dado a mais rola só ele", () => {
  expect(compararDados(d(2, 5), d(2, 5))).toEqual({ fica: [0, 1], entram: [] });
  expect(compararDados(d(2, 5), d(2, 5, 5))).toEqual({ fica: [0, 1], entram: [2] });
});

it("Dado Heroico rola de novo mesmo quando sai o mesmo valor", () => {
  expect(compararDados(d(2, 5), d(2, 5), 0)).toEqual({ fica: [-1, 1], entram: [0] });
  expect(compararDados(d(2, 5), d(6, 5), 0)).toEqual({ fica: [-1, 1], entram: [0] });
});
