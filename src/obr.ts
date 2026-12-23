// Camada fina sobre o SDK do Owlbear Rodeo.
// Objetivo: o app funcionar tanto DENTRO do Owlbear (com broadcast entre
// jogadores e dificuldade sincronizada pelo mestre) quanto FORA dele (aberto
// direto no navegador, para desenvolver e testar sem precisar do Owlbear).

import OBR from "@owlbear-rodeo/sdk";
import type { DadoCritico, Difficulty, Rodada, Rolagem } from "./ezd6";
import { lista } from "./catalogo";
import { FICHA_PADRAO, compactarFicha, normalizarFicha, recuperarPendente } from "./ficha";
import type { Ficha, Pendente } from "./ficha";
import { normalizarVeiculo } from "./veiculo";
import type { Veiculo } from "./veiculo";

export const CANAL_ROLAGEM = "com.ezd6.toolkit/roll";
const CHAVE_ALVO = "com.ezd6.toolkit/alvo";
const CHAVE_COMBATE = "com.ezd6.toolkit/combate";
const CHAVE_RODADA = "com.ezd6.toolkit/rodada";
const CHAVE_CENARIO = "com.ezd6.toolkit/cenario";
const CHAVE_VEICULOS = "com.ezd6.toolkit/veiculos";

export type Papel = "GM" | "PLAYER";

/** Entrada de rolagem comum (dados de ação). */
export interface EntradaRolagem {
  tipo: "rolagem";
  id: string;
  autor: string;
  cor: string;
  /** Rolagem crua (dados + qual valeu). */
  rolagem: Rolagem;
  /** Karma gasto no dado principal (pós-rolagem). */
  karma: number;
  /** Dados da confirmação de crítico (vazio se não houve crítico). */
  criticos: DadoCritico[];
  /** Estado de combate no momento da rolagem (define crítico x sucesso garantido). */
  combate: boolean;
  /** Ação escolhida (id de catalogo.ts). */
  acao?: string;
  /** Nome da jogada quando ela vem de uma habilidade. */
  titulo?: string;
  /** Resistir a mágica não aceita Karma (pág. 15), só Dado Heroico. */
  semKarma?: boolean;
  /** Já foi reivindicado o +1 de Karma pela falha desta rolagem? */
  karmaGanho?: boolean;
  /** Já foi usado o Dado Heroico nesta rolagem? (bloqueia reivindicar Karma da falha) */
  heroicoUsado?: boolean;
  /** Índice do dado que acabou de ser jogado de novo (para rolar na mesa mesmo se o valor repetir). */
  rerolado?: number;
  timestamp: number;
}

/** Entrada de mágica / pergaminho / milagre (para o histórico compartilhado). */
export interface EntradaMagia {
  tipo: "magia";
  id: string;
  autor: string;
  cor: string;
  modo: "feitico" | "pergaminho" | "milagre";
  dados: number[];
  oposicao: number[];
  rerolado?: number;
  texto: string;
  desfecho: "sucesso" | "falha" | "critico" | "pendente";
  timestamp: number;
}

/** Entrada de resistência ao miasma (cenário Mundo Devastado): rola X d6, salva com qualquer 6. */
export interface EntradaMiasma {
  tipo: "miasma";
  id: string;
  autor: string;
  cor: string;
  dados: number[];
  sucesso: boolean;
  timestamp: number;
}

/** Entrada genérica: salvaguarda, habilidade, duelo, ataque inimigo, passagem de tempo… */
export interface EntradaInfo {
  tipo: "info";
  id: string;
  autor: string;
  cor: string;
  icone: string;
  texto: string;
  dados: number[];
  /** Dados do outro lado (duelo, colisão). */
  contra?: number[];
  desfecho: "sucesso" | "falha" | "neutro";
  timestamp: number;
}

export type LogEntry = EntradaRolagem | EntradaMagia | EntradaMiasma | EntradaInfo;

export interface Jogador {
  nome: string;
  cor: string;
  papel: Papel;
}

/** True quando o app está embarcado dentro de uma sala do Owlbear Rodeo. */
export const dentroDoOwlbear = OBR.isAvailable;

/** Executa o callback quando o Owlbear estiver pronto (ou já, se estivermos fora dele). */
export function quandoPronto(cb: () => void): void {
  if (dentroDoOwlbear) {
    OBR.onReady(cb);
  } else {
    cb();
  }
}

export async function obterJogador(): Promise<Jogador> {
  if (!dentroDoOwlbear) {
    return { nome: "Mestre (modo teste)", cor: "#7c3aed", papel: "GM" };
  }
  const [nome, cor, papel] = await Promise.all([
    OBR.player.getName(),
    OBR.player.getColor(),
    OBR.player.getRole(),
  ]);
  return { nome, cor, papel };
}

/** Avisa quando o jogador muda (ex.: o mestre promove alguém a GM). */
export function aoMudarJogador(cb: (j: Jogador) => void): () => void {
  if (!dentroDoOwlbear) return () => {};
  return OBR.player.onChange((p) => {
    cb({ nome: p.name, cor: p.color, papel: p.role });
  });
}

/** Id da sala atual (só chamar depois de `quandoPronto`). */
const salaId = (): string => (dentroDoOwlbear ? OBR.room.id : "teste");

// O Owlbear limita o metadata da sala a menos de 16 kB, somando TODAS as extensões.
const LIMITE_SALA = 16_000;

// O `setMetadata` do Owlbear junta a mudança com a cópia LOCAL da sala e regrava o
// metadata INTEIRO, respondendo antes de terminar. Se duas pessoas gravam quase
// juntas, a segunda apaga a mudança da primeira, mesmo em chaves diferentes. Por
// isso cada gravação é vigiada por alguns segundos e refeita se voltar ao valor antigo.
interface Gravacao {
  valor: unknown;
  novo: string | undefined;
  /** Valores anteriores: ver um deles de novo significa que a gravação foi apagada. */
  antigos: Set<string | undefined>;
  vigiarAte: number;
  desistirEm: number;
  /** Só nas fichas: os campos que mudei, para juntar com a gravação simultânea de outra pessoa. */
  campos?: Campos;
}
interface Campos {
  patch: Partial<Ficha>;
  /** Os mesmos campos como estavam antes. */
  base: Partial<Ficha>;
  selo: string;
}
const VIGIAR_MS = 5000;
const DESISTIR_MS = 20_000;
const vigiadas = new Map<string, Gravacao>();
let vigia: ReturnType<typeof setTimeout> | undefined;

const texto = (v: unknown) => JSON.stringify(v) as string | undefined;
const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const apagada = (g: Gravacao, atual: unknown) => texto(atual) !== g.novo && g.antigos.has(texto(atual));

// Cada gravação da ficha leva os selos das anteriores que ela já continha: se o meu
// não está lá, a outra pessoa partiu de uma cópia sem a minha mudança.
const selosDe = (v: unknown): string[] => ((v as { selo?: string } | undefined)?.selo ?? "").split(" ").filter(Boolean);
const comSelo = (v: unknown, meu: string) => [...selosDe(v).filter((s) => s !== meu), meu].slice(-8).join(" ");

/** Junta os meus campos à ficha que outra pessoa gravou por cima da minha. */
function juntar(atual: object, c: Campos): Record<string, unknown> {
  const ficha = normalizarFicha(atual);
  const meus: Partial<Ficha> = Object.fromEntries(
    Object.entries(c.patch).filter(([k]) => ficha[k as keyof Ficha] === c.base[k as keyof Ficha]),
  );
  if (c.patch.usos !== undefined) {
    // Lista de usos: vale o que cada um acrescentou e tirou.
    const [antes, depois] = [lista(c.base.usos ?? ""), lista(c.patch.usos)];
    const dela = lista(ficha.usos).filter((u) => !antes.includes(u) || depois.includes(u));
    meus.usos = [...new Set([...dela, ...depois.filter((u) => !antes.includes(u))])].join(",");
  }
  return { ...compactarFicha({ ...ficha, ...meus }), selo: comSelo(atual, c.selo) };
}

/** O valor que a chave deveria ter, se a minha gravação foi apagada; senão, null. */
function corrigir(g: Gravacao, atual: unknown): { valor: unknown } | null {
  if (texto(atual) === g.novo) return null;
  if (apagada(g, atual)) return { valor: g.valor };
  if (g.campos && atual && !selosDe(atual).includes(g.campos.selo)) return { valor: juntar(atual, g.campos) };
  return null;
}

/** A sala como deve ficar: com as minhas gravações que ainda não chegaram ou foram apagadas. */
function comVigiadas(md: Record<string, unknown>): Record<string, unknown> {
  const r = { ...md };
  for (const [k, g] of vigiadas) {
    const c = corrigir(g, md[k]);
    if (c) r[k] = c.valor;
  }
  return r;
}
const lerSala = async () => comVigiadas(await OBR.room.getMetadata());
const aoMudarSala = (cb: (md: Record<string, unknown>) => void) =>
  OBR.room.onMetadataChange((md) => cb(comVigiadas(md)));

// Uma gravação por vez: cada uma lê a sala antes de escrever.
let fila: Promise<unknown> = Promise.resolve();
function enfileirar<T>(tarefa: () => Promise<T>): Promise<T> {
  const p = fila.then(tarefa);
  fila = p.catch(() => {});
  return p;
}

async function vigiar(): Promise<void> {
  vigia = undefined;
  try {
    await conferir();
  } finally {
    agendarVigia(); // mesmo se o Owlbear não respondeu desta vez
  }
}
async function conferir(): Promise<void> {
  const md = await OBR.room.getMetadata();
  const agora = Date.now();
  const refazer: Record<string, unknown> = {};
  let perdeu = false;
  for (const [k, g] of vigiadas) {
    const c = corrigir(g, md[k]);
    if (c) {
      if (agora < g.desistirEm) {
        g.antigos.add(texto(md[k]));
        g.valor = c.valor;
        g.novo = texto(c.valor);
        refazer[k] = c.valor;
      } else {
        vigiadas.delete(k);
        perdeu = true;
      }
    } else if (agora >= g.vigiarAte || texto(md[k]) !== g.novo) vigiadas.delete(k); // firme, ou outra pessoa mudou depois
  }
  if (perdeu) void OBR.notification.show("EZD6: a última mudança não foi salva na sala.", "ERROR");
  if (Object.keys(refazer).length > 0) await OBR.room.setMetadata(refazer);
}
function agendarVigia(): void {
  // O sorteio evita que dois computadores regravem no mesmo instante.
  if (!vigia && vigiadas.size > 0) vigia = setTimeout(() => void enfileirar(vigiar).catch(() => {}), 400 + Math.random() * 400);
}

/** Grava e espera a cópia local refletir. Só dentro de uma tarefa da fila. */
async function escrever(update: Record<string, unknown>, campos: Record<string, Campos> = {}): Promise<void> {
  const md = await lerSala();
  const total = JSON.stringify({ ...md, ...update });
  if (new TextEncoder().encode(total).length > LIMITE_SALA) {
    throw new Error(
      "A sala está sem espaço. Encurte os textos da ficha ou peça ao mestre para remover fichas antigas na aba Mesa.",
    );
  }
  const agora = Date.now();
  for (const [k, valor] of Object.entries(update)) {
    const novo = texto(valor);
    const antigos = vigiadas.get(k)?.antigos ?? new Set();
    antigos.add(texto(md[k]));
    const antes = vigiadas.get(k)?.campos;
    const c = campos[k];
    vigiadas.set(k, {
      valor, novo, antigos, vigiarAte: agora + VIGIAR_MS, desistirEm: agora + DESISTIR_MS,
      campos: c && { selo: c.selo, patch: { ...antes?.patch, ...c.patch }, base: { ...c.base, ...antes?.base } },
    });
  }
  try {
    await OBR.room.setMetadata(update);
  } finally {
    agendarVigia();
  }
  for (let i = 0; i < 40; i++) {
    const atual = await OBR.room.getMetadata();
    if (Object.entries(update).every(([k, v]) => texto(atual[k]) === texto(v))) break;
    await espera(25);
  }
}

/** Marca cada gravação, para diferenciar "apagaram a minha" de "alguém mudou de volta". */
const selo = () => Math.random().toString(36).slice(2, 7);
const marcar = (v: unknown) => [v, selo()];
/** Lê um valor marcado; aceita também o formato da versão 1, sem marca. */
const semMarca = (v: unknown): unknown => (Array.isArray(v) && v.length === 2 && typeof v[1] === "string" ? v[0] : v);

/** Grava no metadata da sala, avisando com clareza quando não há mais espaço. */
const gravarNaSala = (update: Record<string, unknown>) => enfileirar(() => escrever(update));

// ---------- Dificuldade (alvo) controlada pelo mestre ----------
// Dentro do Owlbear: guardada no metadata da SALA, então todos veem o mesmo
// valor e só o mestre pode alterá-lo (a UI esconde o controle dos jogadores).

let alvoLocal: Difficulty = 3;
const alvoListeners = new Set<(a: Difficulty) => void>();

function normalizarAlvo(v: unknown): Difficulty {
  return v === 2 || v === 3 || v === 4 || v === 5 || v === 6 ? v : 3;
}

export async function obterAlvo(): Promise<Difficulty> {
  if (!dentroDoOwlbear) return alvoLocal;
  const md = await lerSala();
  return normalizarAlvo(semMarca(md[CHAVE_ALVO]));
}

export async function definirAlvo(alvo: Difficulty): Promise<void> {
  if (!dentroDoOwlbear) {
    alvoLocal = alvo;
    alvoListeners.forEach((fn) => fn(alvo));
    return;
  }
  await gravarNaSala({ [CHAVE_ALVO]: marcar(alvo) });
}

export function aoMudarAlvo(cb: (alvo: Difficulty) => void): () => void {
  if (!dentroDoOwlbear) {
    alvoListeners.add(cb);
    return () => alvoListeners.delete(cb);
  }
  return aoMudarSala((md) => cb(normalizarAlvo(semMarca(md[CHAVE_ALVO]))));
}

// ---------- Modo combate controlado pelo mestre ----------
// Fora de combate, um 6 é apenas "sucesso garantido"; em combate, é crítico com
// confirmação de Golpes (livro, pág. 7 e 12).

let combateLocal = false;
const combateListeners = new Set<(c: boolean) => void>();

export async function obterCombate(): Promise<boolean> {
  if (!dentroDoOwlbear) return combateLocal;
  const md = await lerSala();
  return semMarca(md[CHAVE_COMBATE]) === true;
}

export async function definirCombate(combate: boolean): Promise<void> {
  if (!dentroDoOwlbear) {
    combateLocal = combate;
    combateListeners.forEach((fn) => fn(combate));
    return;
  }
  await gravarNaSala({ [CHAVE_COMBATE]: marcar(combate) });
}

export function aoMudarCombate(cb: (combate: boolean) => void): () => void {
  if (!dentroDoOwlbear) {
    combateListeners.add(cb);
    return () => combateListeners.delete(cb);
  }
  return aoMudarSala((md) => cb(semMarca(md[CHAVE_COMBATE]) === true));
}

// ---------- Pedido de teste do mestre ----------

export interface Pedido {
  id: string;
  acao: string;
  alvo: Difficulty;
}

const CHAVE_PEDIDO = "com.ezd6.toolkit/pedido";
let pedidoLocal: Pedido | null = null;
const pedidoListeners = new Set<(p: Pedido | null) => void>();
const normalizarPedido = (v: unknown): Pedido | null =>
  v && typeof v === "object" && "id" in v ? (v as Pedido) : null;

export async function obterPedido(): Promise<Pedido | null> {
  if (!dentroDoOwlbear) return pedidoLocal;
  return normalizarPedido((await lerSala())[CHAVE_PEDIDO]);
}

export async function definirPedido(p: Pedido | null): Promise<void> {
  if (!dentroDoOwlbear) {
    pedidoLocal = p;
    pedidoListeners.forEach((fn) => fn(p));
    return;
  }
  await gravarNaSala({ [CHAVE_PEDIDO]: p ?? undefined });
}

export function aoMudarPedido(cb: (p: Pedido | null) => void): () => void {
  if (!dentroDoOwlbear) {
    pedidoListeners.add(cb);
    return () => pedidoListeners.delete(cb);
  }
  return aoMudarSala((md) => cb(normalizarPedido(md[CHAVE_PEDIDO])));
}

// ---------- Rodada de combate (avançada pelo mestre) ----------
// Controla o que só pode acontecer 1 vez por rodada: Karma por falha e escudo.

const RODADA_INICIAL: Rodada = { id: 0, numero: 1 };
let rodadaLocal = RODADA_INICIAL;
const rodadaListeners = new Set<(r: Rodada) => void>();

function normalizarRodada(v: unknown): Rodada {
  const r = v as Partial<Rodada> | undefined;
  return typeof r?.id === "number" && typeof r.numero === "number"
    ? { id: r.id, numero: r.numero }
    : RODADA_INICIAL;
}

export async function obterRodada(): Promise<Rodada> {
  if (!dentroDoOwlbear) return rodadaLocal;
  return normalizarRodada((await lerSala())[CHAVE_RODADA]);
}

export async function definirRodada(rodada: Rodada): Promise<void> {
  if (!dentroDoOwlbear) {
    rodadaLocal = rodada;
    rodadaListeners.forEach((fn) => fn(rodada));
    return;
  }
  await gravarNaSala({ [CHAVE_RODADA]: rodada });
}

export function aoMudarRodada(cb: (rodada: Rodada) => void): () => void {
  if (!dentroDoOwlbear) {
    rodadaListeners.add(cb);
    return () => rodadaListeners.delete(cb);
  }
  return aoMudarSala((md) => cb(normalizarRodada(md[CHAVE_RODADA])));
}

// ---------- Cenário "Mundo Devastado" (opcional, controlado pelo mestre) ----------
// Liga/desliga as regras extras do suplemento (resistência ao miasma, dados de
// poder, contaminação, contágio, cobertura, poderes psíquicos). Mesmo padrão do
// modo combate: metadata da sala, só o mestre altera, todos veem.

let cenarioLocal = false;
const cenarioListeners = new Set<(c: boolean) => void>();

export async function obterCenario(): Promise<boolean> {
  if (!dentroDoOwlbear) return cenarioLocal;
  const md = await lerSala();
  return semMarca(md[CHAVE_CENARIO]) === true;
}

export async function definirCenario(cenario: boolean): Promise<void> {
  if (!dentroDoOwlbear) {
    cenarioLocal = cenario;
    cenarioListeners.forEach((fn) => fn(cenario));
    return;
  }
  await gravarNaSala({ [CHAVE_CENARIO]: marcar(cenario) });
}

export function aoMudarCenario(cb: (cenario: boolean) => void): () => void {
  if (!dentroDoOwlbear) {
    cenarioListeners.add(cb);
    return () => cenarioListeners.delete(cb);
  }
  return aoMudarSala((md) => cb(semMarca(md[CHAVE_CENARIO]) === true));
}

// ---------- Veículos (cenário Mundo Devastado, lista compartilhada) ----------
// Guardados como uma lista única no metadata da sala (não têm "dono", então o
// último a gravar vence — uso típico é o mestre gerenciar). Espelhado no
// localStorage para funcionar no modo de teste fora do Owlbear.

const LOCAL_VEICULOS = "ezd6-toolkit-veiculos";
let veiculosLocal: Veiculo[] = [];
const veiculosListeners = new Set<(v: Veiculo[]) => void>();

function normalizarLista(bruto: unknown): Veiculo[] {
  return Array.isArray(bruto) ? bruto.map(normalizarVeiculo) : [];
}

export async function obterVeiculos(): Promise<Veiculo[]> {
  if (!dentroDoOwlbear) {
    if (veiculosLocal.length === 0) {
      try {
        const cru = localStorage.getItem(LOCAL_VEICULOS);
        if (cru) veiculosLocal = normalizarLista(JSON.parse(cru));
      } catch {
        /* ignora */
      }
    }
    return veiculosLocal;
  }
  return normalizarLista(semMarca((await lerSala())[CHAVE_VEICULOS]));
}

export async function salvarVeiculos(lista: Veiculo[]): Promise<void> {
  if (!dentroDoOwlbear) {
    veiculosLocal = lista;
    try {
      localStorage.setItem(LOCAL_VEICULOS, JSON.stringify(lista));
    } catch {
      /* ignora */
    }
    veiculosListeners.forEach((fn) => fn(lista));
    return;
  }
  await gravarNaSala({ [CHAVE_VEICULOS]: marcar(lista) });
}

export function aoMudarVeiculos(cb: (lista: Veiculo[]) => void): () => void {
  if (!dentroDoOwlbear) {
    veiculosListeners.add(cb);
    return () => veiculosListeners.delete(cb);
  }
  return aoMudarSala((md) => cb(normalizarLista(semMarca(md[CHAVE_VEICULOS]))));
}

// ---------- Ficha de personagem ----------
// Guardada no metadata da SALA, sob uma chave por dono. O dono é um id salvo no
// navegador; quem trocar de aparelho pode reassumir a própria ficha (`assumirFicha`).
// O que mestre e jogador mexem ao mesmo tempo (CAMPOS_VIVOS) tem chave própria: a
// cópia da sala em cada computador pode estar atrasada, e regravar a ficha inteira
// apagaria a mudança do outro. Os demais campos são gravados por cima da ficha.
const CHAVE_FICHA_PREFIXO = "com.ezd6.toolkit/ficha:";
const CHAVE_VIVO_PREFIXO = "com.ezd6.toolkit/v:";
const CAMPOS_VIVOS = ["vidaAtual", "karma", "dadosHeroicos", "dadosPoder", "golpesRecebidos", "pedidoFeito"] as const;
const LOCAL_FICHA = "ezd6-toolkit-ficha";
const LOCAL_OWNER = "ezd6-toolkit-owner";
const LOCAL_PENDENTE = "ezd6-toolkit-pendente";
const LOCAL_LOG = "ezd6-toolkit-log";

function novoId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `own-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  }
}

function lerLocal(chave: string): unknown {
  try {
    const cru = localStorage.getItem(chave);
    return cru ? JSON.parse(cru) : null;
  } catch {
    return null;
  }
}

function gravarLocal(chave: string, valor: unknown): void {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    /* ignora cota/erro de storage */
  }
}

function donoId(): string {
  // Dono assumido só nesta sala (ver `assumirFicha`); senão, o id geral do navegador.
  const daSala = localStorage.getItem(`${LOCAL_OWNER}:${salaId()}`);
  if (daSala) return daSala;
  let id = localStorage.getItem(LOCAL_OWNER);
  if (!id) {
    id = novoId();
    localStorage.setItem(LOCAL_OWNER, id);
  }
  return id;
}

/** Chave da ficha deste dono dentro do metadata da sala. */
export function chaveFicha(): string {
  return CHAVE_FICHA_PREFIXO + donoId();
}

const chavePendente = () => `${LOCAL_PENDENTE}:${salaId()}:${donoId()}`;

/** Guarda na hora, no navegador, a ficha e o que ainda falta confirmar na sala. */
export function guardarPendente(f: Ficha, p: Pendente): void {
  gravarLocal(LOCAL_FICHA, f);
  if (dentroDoOwlbear) gravarLocal(chavePendente(), p);
}

/** Edição que ainda não chegou à sala, se houver. */
export const lerPendente = () => (dentroDoOwlbear ? (lerLocal(chavePendente()) as Pendente | null) : null);

export function limparPendente(): void {
  localStorage.removeItem(chavePendente());
}

const chaveViva = (chave: string, campo: string) =>
  `${CHAVE_VIVO_PREFIXO}${chave.slice(CHAVE_FICHA_PREFIXO.length)}:${campo}`;

/** A ficha guardada sob esta chave, com os campos vivos por cima; null se não existir. */
function fichaDe(md: Record<string, unknown>, chave: string): Ficha | null {
  if (!md[chave]) return null;
  const vivos = CAMPOS_VIVOS.flatMap((c) => {
    const v = md[chaveViva(chave, c)];
    return Array.isArray(v) ? [[c, v[0]]] : [];
  });
  const { selo: _, ...ficha } = md[chave] as Partial<Ficha> & { selo?: string };
  return { ...normalizarFicha(ficha), ...Object.fromEntries(vivos) };
}

/** O que gravar na sala para mudar estes campos: os vivos em separado, o resto na ficha. */
function mudancas(
  chave: string, patch: Partial<Ficha>, base: unknown,
): { update: Record<string, unknown>; campos: Record<string, Campos> } {
  const update: Record<string, unknown> = {};
  const resto: Record<string, unknown> = { ...patch };
  for (const c of CAMPOS_VIVOS) {
    if (patch[c] !== undefined) update[chaveViva(chave, c)] = marcar(patch[c]);
    delete resto[c];
  }
  const campos: Record<string, Campos> = {};
  if (Object.keys(resto).length > 0) {
    const { selo: _, ...antes } = normalizarFicha(base) as Ficha & { selo?: string };
    const meu = selo();
    update[chave] = { ...compactarFicha({ ...antes, ...resto }), selo: comSelo(base, meu) };
    campos[chave] = {
      selo: meu, patch: resto, base: Object.fromEntries(Object.keys(resto).map((k) => [k, antes[k as keyof Ficha]])),
    };
  }
  return { update, campos };
}

function gravarCampos(chave: string, patch: Partial<Ficha>, seAusente: Ficha | null): Promise<void> {
  return enfileirar(async () => {
    const md = await lerSala();
    if (md[chave]) {
      const m = mudancas(chave, patch, md[chave]);
      await escrever(m.update, m.campos);
    } else if (seAusente) {
      // Restos de uma ficha removida não podem valer para a nova.
      const restos = CAMPOS_VIVOS.map((c) => chaveViva(chave, c)).filter((k) => k in md);
      await escrever({
        ...Object.fromEntries(restos.map((k) => [k, undefined])),
        [chave]: compactarFicha({ ...seAusente, ...patch }),
      });
    } // sem nenhum dos dois, a ficha foi removida da sala
  });
}

export async function obterFicha(): Promise<Ficha> {
  if (dentroDoOwlbear) {
    const f = fichaDe(await lerSala(), chaveFicha());
    if (f) {
      const p = lerLocal(chavePendente()) as Pendente | null;
      if (!p) return f;
      const patch = recuperarPendente(f, p);
      try {
        if (Object.keys(patch).length > 0) await gravarCampos(chaveFicha(), patch, null);
        limparPendente();
      } catch {
        // Sala cheia: a ficha abre assim mesmo e a edição continua pendente (ver `lerPendente`).
      }
      return { ...f, ...patch };
    }
  }
  return normalizarFicha(lerLocal(LOCAL_FICHA));
}

/** Grava os campos alterados da minha ficha (`completa` é usada se ela não existir na sala). */
export async function salvarFicha(patch: Partial<Ficha>, completa: Ficha): Promise<void> {
  gravarLocal(LOCAL_FICHA, completa);
  if (dentroDoOwlbear) await gravarCampos(chaveFicha(), patch, completa);
}

/** Última chance ao fechar o painel: não há tempo para ler a sala antes de gravar. */
export function salvarFichaAoFechar(patch: Partial<Ficha>, completa: Ficha): void {
  if (!dentroDoOwlbear) return;
  OBR.room.setMetadata(mudancas(chaveFicha(), patch, completa).update).catch(() => {});
}

/** Passa a usar outra ficha desta sala; sem chave, começa uma em branco. */
export async function assumirFicha(chave: string | null): Promise<void> {
  const dono = chave ? chave.slice(CHAVE_FICHA_PREFIXO.length) : novoId();
  if (!chave) await gravarNaSala({ [CHAVE_FICHA_PREFIXO + dono]: {} });
  localStorage.setItem(`${LOCAL_OWNER}:${salaId()}`, dono);
}

/** O mestre deixa uma ficha pronta na sala, sem mexer na própria. */
export async function criarFichaPronta(patch: Partial<Ficha>): Promise<void> {
  if (dentroDoOwlbear) await gravarNaSala({ [CHAVE_FICHA_PREFIXO + novoId()]: compactarFicha({ ...FICHA_PADRAO, ...patch, pronta: true }) });
}

export const meuId = (): string => (dentroDoOwlbear ? OBR.player.id : "");

/** Quem está conectado na sala, fora eu. */
export async function obterOutrosJogadores(): Promise<{ id: string; nome: string }[]> {
  if (!dentroDoOwlbear) return [];
  return (await OBR.party.getPlayers()).map((p) => ({ id: p.id, nome: p.name }));
}

export function aoMudarOutrosJogadores(cb: (l: { id: string; nome: string }[]) => void): () => void {
  if (!dentroDoOwlbear) return () => {};
  return OBR.party.onChange((l) => cb(l.map((p) => ({ id: p.id, nome: p.name }))));
}

/** O mestre tirou a minha ficha: este navegador volta a ficar sem personagem. */
export function soltarFicha(): void {
  localStorage.setItem(`${LOCAL_OWNER}:${salaId()}`, novoId());
  localStorage.removeItem(LOCAL_FICHA);
}

export interface FichaSalva {
  chave: string;
  ficha: Ficha;
}

function fichasDeMetadata(md: Record<string, unknown>): FichaSalva[] {
  return Object.keys(md)
    .filter((k) => k.startsWith(CHAVE_FICHA_PREFIXO) && md[k])
    .map((k) => ({ chave: k, ficha: fichaDe(md, k)! }));
}

/** Todas as fichas salvas na sala (para o mestre ver os jogadores). */
export async function obterTodasFichas(): Promise<FichaSalva[]> {
  if (!dentroDoOwlbear) {
    const f = lerLocal(LOCAL_FICHA);
    return f ? [{ chave: chaveFicha(), ficha: normalizarFicha(f) }] : [];
  }
  return fichasDeMetadata(await lerSala());
}

/** Observa mudanças nas fichas da sala (para a tela do mestre atualizar ao vivo). */
export function aoMudarFichas(cb: (fichas: FichaSalva[]) => void): () => void {
  if (!dentroDoOwlbear) return () => {};
  return aoMudarSala((md) => cb(fichasDeMetadata(md)));
}

/** O mestre altera campos da ficha de um jogador (pela chave dele). */
export async function salvarFichaDe(chave: string, patch: Partial<Ficha>): Promise<void> {
  if (dentroDoOwlbear) await gravarCampos(chave, patch, null);
}

/** Passa Karma para outra ficha, a partir do valor que ela tem agora. */
export function darKarma(chave: string, n: number): Promise<void> {
  return enfileirar(async () => {
    const alvo = fichaDe(await lerSala(), chave);
    if (!alvo) throw new Error("Essa ficha não está mais na sala.");
    await escrever(mudancas(chave, { karma: alvo.karma + n }, null).update);
  });
}

/** O mestre aplica a mesma mudança a todas as fichas (nova sessão, fim do dia…). */
export async function alterarTodasFichas(mudar: (f: Ficha) => Partial<Ficha>): Promise<void> {
  if (!dentroDoOwlbear) return;
  await enfileirar(async () => {
    const md = await lerSala();
    const partes = fichasDeMetadata(md).filter((f) => !f.ficha.pronta).map(({ chave, ficha }) => {
      const patch = Object.entries(mudar(ficha)).filter(([k, v]) => v !== ficha[k as keyof Ficha]);
      return mudancas(chave, Object.fromEntries(patch), md[chave]);
    });
    const update = Object.assign({}, ...partes.map((p) => p.update)) as Record<string, unknown>;
    const campos = Object.assign({}, ...partes.map((p) => p.campos)) as Record<string, Campos>;
    if (Object.keys(update).length > 0) await escrever(update, campos);
  });
}

/** Remove uma ficha da sala (fichas antigas ocupam o espaço limitado). */
export async function removerFicha(chave: string): Promise<void> {
  if (!dentroDoOwlbear) return;
  const chaves = [chave, ...CAMPOS_VIVOS.map((c) => chaveViva(chave, c))];
  await gravarNaSala(Object.fromEntries(chaves.map((k) => [k, undefined])));
}

/** Observa mudanças na MINHA própria ficha na sala (ex.: o mestre me deu Karma). */
export function aoMudarMinhaFicha(cb: (f: Ficha) => void): () => void {
  if (!dentroDoOwlbear) return () => {};
  return aoMudarSala((md) => {
    const f = fichaDe(md, chaveFicha());
    if (f) cb(f);
  });
}

// ---------- Histórico (cópia no navegador, por sala) ----------

export function lerHistorico(): LogEntry[] {
  const l = lerLocal(`${LOCAL_LOG}:${salaId()}`);
  return Array.isArray(l) ? (l as LogEntry[]) : [];
}

/** Junta a entrada ao histórico salvo (mesmo id => atualiza) e devolve a lista. */
export function registrarNoHistorico(entry: LogEntry): LogEntry[] {
  const atual = lerHistorico();
  const novo = atual.some((e) => e.id === entry.id)
    ? atual.map((e) => (e.id === entry.id ? entry : e))
    : [entry, ...atual].slice(0, 30);
  gravarLocal(`${LOCAL_LOG}:${salaId()}`, novo);
  return novo;
}

// ---------- Inimigos (só no navegador do mestre, para não vazar nem ocupar a sala) ----------

export interface Inimigo {
  id: string;
  nome: string;
  golpes: number;
  golpesMax: number;
  /** Número que precisa tirar para acertar. */
  acerta: number;
  ataques: number;
  saldo?: number;
  dano?: number;
  critico?: number;
}

const LOCAL_INIMIGOS = "ezd6-toolkit-inimigos";
export function lerInimigos(): Inimigo[] {
  const l = lerLocal(`${LOCAL_INIMIGOS}:${salaId()}`);
  return Array.isArray(l) ? (l as Inimigo[]) : [];
}
export function gravarInimigos(l: Inimigo[]): void {
  gravarLocal(`${LOCAL_INIMIGOS}:${salaId()}`, l);
}

// ---------- Rolagens (broadcast) ----------

const receptores = new Set<(entry: LogEntry) => void>();

/**
 * Envia uma rolagem para todos na sala (inclusive para si, via "ALL"), de modo
 * que o log fique idêntico em todos os clientes. Reenviar com o mesmo `id`
 * atualiza a entrada existente (usado na confirmação de crítico).
 * Fora do Owlbear, entrega direto aos ouvintes locais.
 */
export async function enviarRolagem(entry: LogEntry, secreta = false): Promise<void> {
  if (dentroDoOwlbear) {
    await OBR.broadcast.sendMessage(CANAL_ROLAGEM, entry, { destination: secreta ? "LOCAL" : "ALL" });
  } else {
    receptores.forEach((fn) => fn(entry));
  }
}

/** Registra um ouvinte para rolagens (retorna função de cancelamento). */
export function aoReceberRolagem(cb: (entry: LogEntry) => void): () => void {
  if (dentroDoOwlbear) {
    return OBR.broadcast.onMessage(CANAL_ROLAGEM, (event) => {
      cb(event.data as LogEntry);
    });
  }
  receptores.add(cb);
  return () => receptores.delete(cb);
}
