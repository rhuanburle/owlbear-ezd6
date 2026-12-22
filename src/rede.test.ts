import { expect, it, vi } from "vitest";
import { FICHA_PADRAO } from "./ficha";

// Imita o Owlbear de verdade: `setMetadata` responde na hora, junta a mudança com a
// cópia local e regrava a sala INTEIRA; os outros só veem depois do atraso da rede.
type Sala = Record<string, unknown>;
const ATRASO = 60;

const guardado = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => guardado.get(k) ?? null,
  setItem: (k: string, v: string) => void guardado.set(k, v),
  removeItem: (k: string) => void guardado.delete(k),
});

function criarRede() {
  let servidor: Sala = {};
  const clientes: { local: Sala; avisar: ((md: Sala) => void)[] }[] = [];
  const copia = (md: Sala): Sala => JSON.parse(JSON.stringify(md));

  async function entrar() {
    const eu = { local: copia(servidor), avisar: [] as ((md: Sala) => void)[] };
    clientes.push(eu);
    vi.resetModules();
    vi.doMock("@owlbear-rodeo/sdk", () => ({
      default: {
        isAvailable: true,
        notification: { show: vi.fn() },
        room: {
          id: "sala1",
          getMetadata: async () => copia(eu.local),
          onMetadataChange: (cb: (md: Sala) => void) => {
            eu.avisar.push(cb);
            return () => {};
          },
          setMetadata: async (u: Sala) => {
            const tudo = copia({ ...eu.local, ...u });
            eu.local = tudo;
            setTimeout(() => {
              servidor = tudo;
              setTimeout(() => {
                for (const c of clientes) {
                  c.local = copia(servidor);
                  c.avisar.forEach((fn) => fn(copia(c.local)));
                }
              }, ATRASO);
            }, ATRASO);
          },
        },
      },
    }));
    return import("./obr");
  }
  return { entrar, servidor: () => servidor };
}
const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

it("mestre e jogador gravando ao mesmo tempo em computadores diferentes não se apagam", async () => {
  const rede = criarRede();
  const jogador = await rede.entrar();
  const eve = { ...FICHA_PADRAO, nome: "Eve" };
  await jogador.salvarFicha({ nome: "Eve" }, eve);
  const chave = jogador.chaveFicha();
  await espera(300);
  const mestre = await rede.entrar();

  await Promise.all([
    jogador.salvarFicha({ vidaAtual: 1 }, { ...eve, vidaAtual: 1 }),
    mestre.salvarFichaDe(chave, { karma: 7 }),
    mestre.definirCombate(true),
    jogador.salvarFicha({ armas: "arco" }, { ...eve, armas: "arco" }),
    mestre.definirRodada({ id: 1, numero: 1 }),
  ]);
  await espera(3000);
  for (const quem of [jogador, mestre]) {
    const [f] = await quem.obterTodasFichas();
    expect(f.ficha).toMatchObject({ nome: "Eve", vidaAtual: 1, karma: 7, armas: "arco" });
    expect(await quem.obterCombate()).toBe(true);
    expect((await quem.obterRodada()).id).toBe(1);
  }
}, 15_000);

it("mudar de volta o que o outro acabou de mudar é respeitado", async () => {
  const rede = criarRede();
  const jogador = await rede.entrar();
  await jogador.salvarFicha({ nome: "Eve", karma: 3 }, { ...FICHA_PADRAO, nome: "Eve", karma: 3 });
  const chave = jogador.chaveFicha();
  await jogador.salvarFicha({ karma: 3 }, { ...FICHA_PADRAO, nome: "Eve", karma: 3 });
  await jogador.salvarFicha({ karma: 4 }, { ...FICHA_PADRAO, nome: "Eve", karma: 4 });
  await espera(300);
  const mestre = await rede.entrar();
  await mestre.salvarFichaDe(chave, { karma: 3 }); // volta para 3 de propósito
  await espera(2500);
  expect((await jogador.obterTodasFichas())[0].ficha.karma).toBe(3);
  expect((await mestre.obterTodasFichas())[0].ficha.karma).toBe(3);
}, 15_000);

it("habilidade do jogador e 'nova cena' do mestre ao mesmo tempo: as duas valem", async () => {
  const rede = criarRede();
  const jogador = await rede.entrar();
  const eve = { ...FICHA_PADRAO, nome: "Eve", usos: "c:cuspe", atordoado: true };
  await jogador.salvarFicha(eve, eve);
  await espera(300);
  const mestre = await rede.entrar();
  await Promise.all([
    jogador.salvarFicha({ usos: "c:cuspe,s:talisma", armas: "arco" }, eve),
    mestre.alterarTodasFichas((f) => ({ usos: f.usos.replace("c:cuspe", ""), atordoado: false })),
  ]);
  await espera(4000);
  for (const quem of [jogador, mestre]) {
    expect((await quem.obterTodasFichas())[0].ficha).toMatchObject({ usos: "s:talisma", armas: "arco", atordoado: false });
  }
}, 15_000);

it("dois aparelhos não brigam por um valor desfeito de propósito", async () => {
  const rede = criarRede();
  const a = await rede.entrar();
  await a.definirCombate(false);
  await espera(300);
  const b = await rede.entrar();
  await a.definirCombate(true);
  await espera(1000);
  await b.definirCombate(false);
  await espera(2500);
  expect(await a.obterCombate()).toBe(false);
  expect(await b.obterCombate()).toBe(false);
}, 15_000);
