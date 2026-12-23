import { beforeEach, expect, it, vi } from "vitest";
import { FICHA_PADRAO } from "./ficha";
import { FICHAS_PRONTAS } from "./prontas";

// Sala falsa: getMetadata/setMetadata assíncronos, com merge no topo, como no Owlbear.
const sala = vi.hoisted(() => ({ md: {} as Record<string, unknown> }));
vi.mock("@owlbear-rodeo/sdk", () => ({
  default: {
    isAvailable: true,
    room: {
      id: "sala1",
      getMetadata: async () => structuredClone(sala.md),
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
let obr: typeof import("./obr");

beforeEach(async () => {
  sala.md = {};
  local.clear();
  vi.resetModules(); // cada teste é um painel recém-aberto
  obr = await import("./obr");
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
  expect(sala.md[obr.chaveFicha()]).toMatchObject({ nome: "Eva" });
});

it("avisa quando a sala está sem espaço, sem apagar nada", async () => {
  sala.md = { outraExtensao: "x".repeat(15_900) };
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

it("com a sala cheia, a ficha abre e a edição continua pendente", async () => {
  await obr.salvarFicha({ nome: "Eve" }, { ...FICHA_PADRAO, nome: "Eve" });
  const armas = "espada ".repeat(40);
  obr.guardarPendente({ ...FICHA_PADRAO, nome: "Eve", armas }, { patch: { armas }, base: { armas: "" } });
  sala.md.outraExtensao = "x".repeat(15_850);
  expect(await obr.obterFicha()).toMatchObject({ nome: "Eve", armas });
  expect(obr.lerPendente()?.patch).toEqual({ armas });
});

it("restos de uma ficha removida não valem para a nova", async () => {
  const dono = obr.chaveFicha().split("ficha:")[1];
  sala.md[`com.ezd6.toolkit/v:${dono}:vidaAtual`] = [1, "abcde"];
  await obr.salvarFicha({ nome: "Nova", vidaAtual: 5 }, { ...FICHA_PADRAO, nome: "Nova", vidaAtual: 5 });
  expect((await obr.obterFicha()).vidaAtual).toBe(5);
});

it("o mestre cria fichas prontas sem mexer na própria, e elas cabem na sala", async () => {
  await obr.salvarFicha({ nome: "Mestre" }, { ...FICHA_PADRAO, nome: "Mestre" });
  for (const p of FICHAS_PRONTAS) await obr.criarFichaPronta({ ...p.ficha, entregueA: "j1" });
  const fichas = await obr.obterTodasFichas();
  expect(fichas).toHaveLength(FICHAS_PRONTAS.length + 1);
  expect((await obr.obterFicha()).nome).toBe("Mestre");

  const entregue = fichas.find((f) => f.ficha.nome === "Escaldo")!;
  await obr.assumirFicha(entregue.chave);
  await obr.salvarFichaDe(entregue.chave, { entregueA: "" });
  expect(await obr.obterFicha()).toMatchObject({ nome: "Escaldo", entregueA: "" });
  expect(JSON.stringify(sala.md).length).toBeLessThan(8000);
});

it("ficha sem dono fica fora da passagem de tempo, e tirar a ficha deixa o jogador sem personagem", async () => {
  await obr.salvarFicha({ nome: "Eve", karma: 0 }, { ...FICHA_PADRAO, nome: "Eve", karma: 0 });
  await obr.criarFichaPronta({ nome: "Necro", karma: 1 });
  await obr.alterarTodasFichas(() => ({ karma: 3 }));
  const fichas = await obr.obterTodasFichas();
  expect(fichas.map((f) => [f.ficha.nome, f.ficha.karma])).toEqual([["Eve", 3], ["Necro", 1]]);

  obr.soltarFicha();
  expect((await obr.obterFicha()).nome).toBe("");
});
