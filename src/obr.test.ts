import { beforeEach, expect, it, vi } from "vitest";
import { FICHA_PADRAO } from "./ficha";

// Sala falsa: getMetadata/setMetadata assíncronos, com merge no topo, como no Owlbear.
// `atrasada` simula outro computador, cuja cópia da sala ainda não recebeu a última mudança.
const sala = vi.hoisted(() => ({ md: {} as Record<string, unknown>, atrasada: null as Record<string, unknown> | null }));
vi.mock("@owlbear-rodeo/sdk", () => ({
  default: {
    isAvailable: true,
    room: {
      id: "sala1",
      getMetadata: async () => structuredClone(sala.atrasada ?? sala.md),
      setMetadata: async (u: Record<string, unknown>) => {
        sala.md = JSON.parse(JSON.stringify({ ...sala.md, ...u }));
      },
    },
  },
}));
const local = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => local.get(k) ?? null,
  setItem: (k: string, v: string) => void local.set(k, v),
  removeItem: (k: string) => void local.delete(k),
});
const obr = await import("./obr");

beforeEach(() => {
  sala.md = {};
  sala.atrasada = null;
  local.clear();
});

it("mestre e jogador mudando campos diferentes não se sobrescrevem", async () => {
  const eve = { ...FICHA_PADRAO, nome: "Eve" };
  await obr.salvarFicha({ nome: "Eve" }, eve);
  await Promise.all([
    obr.salvarFichaDe(obr.chaveFicha(), { vidaAtual: 1 }),
    obr.salvarFicha({ karma: 5 }, { ...eve, karma: 5 }),
  ]);
  expect(await obr.obterFicha()).toMatchObject({ nome: "Eve", vidaAtual: 1, karma: 5 });
});

it("recupera ao reabrir a edição que não chegou à sala", async () => {
  await obr.salvarFicha({ nome: "Eve" }, { ...FICHA_PADRAO, nome: "Eve" });
  obr.guardarPendente({ ...FICHA_PADRAO, nome: "Eva" }, { patch: { nome: "Eva" }, base: { nome: "Eve" } });
  expect((await obr.obterFicha()).nome).toBe("Eva");
  expect(sala.md[obr.chaveFicha()]).toEqual({ nome: "Eva" });
});

it("avisa quando a sala está sem espaço, sem apagar nada", async () => {
  sala.md = { outraExtensao: "x".repeat(16_300) };
  const armas = "espada ".repeat(20);
  await expect(obr.salvarFicha({ armas }, { ...FICHA_PADRAO, armas })).rejects.toThrow("sem espaço");
  expect(Object.keys(sala.md)).toEqual(["outraExtensao"]);
});

it("em outro aparelho, o jogador reassume a própria ficha", async () => {
  await obr.salvarFicha({ nome: "Eve" }, { ...FICHA_PADRAO, nome: "Eve" });
  const antiga = obr.chaveFicha();
  local.clear(); // navegador novo
  expect(obr.chaveFicha()).not.toBe(antiga);
  await obr.assumirFicha(antiga);
  expect((await obr.obterFicha()).nome).toBe("Eve");
  await obr.assumirFicha(null);
  expect((await obr.obterFicha()).nome).toBe("");
  expect(sala.md[antiga]).toEqual({ nome: "Eve" });
});

it("remover ficha libera o espaço", async () => {
  await obr.salvarFicha({ nome: "Eve" }, { ...FICHA_PADRAO, nome: "Eve" });
  await obr.salvarFichaDe(obr.chaveFicha(), { karma: 9 });
  await obr.removerFicha(obr.chaveFicha());
  expect(await obr.obterTodasFichas()).toEqual([]);
  expect(sala.md).toEqual({});
});

it("golpe do mestre chega à ficha sem desfazer o que o jogador mudou", async () => {
  const eve = { ...FICHA_PADRAO, nome: "Eve" };
  await obr.salvarFicha({ nome: "Eve" }, eve);
  await Promise.all([
    obr.salvarFichaDe(obr.chaveFicha(), { golpesRecebidos: 2 }),
    obr.salvarFicha({ karma: 1 }, { ...eve, karma: 1 }),
  ]);
  expect(await obr.obterFicha()).toMatchObject({ golpesRecebidos: 2, karma: 1 });
});

it("passar o tempo muda todas as fichas e preserva o resto", async () => {
  sala.md = { outraExtensao: 1 };
  await obr.salvarFicha({ nome: "Eve" }, { ...FICHA_PADRAO, nome: "Eve" });
  await obr.assumirFicha(null);
  await obr.salvarFicha({ nome: "Bia" }, { ...FICHA_PADRAO, nome: "Bia" });
  await obr.alterarTodasFichas((f) => ({ karma: f.karma + 1 }));
  const fichas = (await obr.obterTodasFichas()).map((x) => [x.ficha.nome, x.ficha.karma]);
  expect(fichas.sort()).toEqual([["Bia", FICHA_PADRAO.karma + 1], ["Eve", FICHA_PADRAO.karma + 1]]);
  expect(sala.md.outraExtensao).toBe(1);
});

it("em computadores diferentes, a cópia atrasada de um não apaga a mudança do outro", async () => {
  const eve = { ...FICHA_PADRAO, nome: "Eve" };
  await obr.salvarFicha({ nome: "Eve" }, eve);
  const antes = structuredClone(sala.md);
  await obr.salvarFichaDe(obr.chaveFicha(), { karma: 5 }); // mestre
  sala.atrasada = antes; // o jogador ainda não viu o Karma novo
  await obr.salvarFicha({ vidaAtual: 1 }, { ...eve, vidaAtual: 1 });
  await obr.salvarFicha({ armas: "arco" }, { ...eve, armas: "arco" });
  sala.atrasada = null;
  expect(await obr.obterFicha()).toMatchObject({ nome: "Eve", karma: 5, vidaAtual: 1, armas: "arco" });
});
