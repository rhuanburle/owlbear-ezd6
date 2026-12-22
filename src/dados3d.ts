// Dados 3D sobre a mesa. O resultado já vem sorteado: a física é calculada antes,
// vemos qual face parou para cima e giramos o desenho do dado para ela mostrar o valor.

import { Body, Box, ContactMaterial, Material, Plane, Quaternion as QuatFisica, Vec3, World } from "cannon-es";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { compararDados, dadosDaEntrada } from "./dadosMesa";
import type { DadoNaMesa } from "./dadosMesa";
import { resumir } from "./log";
import type { LogEntry } from "./obr";
import "./dados3d.css";

const PASSO = 1 / 60;
const DURACAO_MAX = 1700; // ms: quanto uma jogada pode demorar para parar
const FICA_MS = 5000;
const SOME_MS = 500;

const EIXOS = [
  new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0),
  new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0),
  new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1),
];
const FACES = [1, 6, 2, 5, 3, 4]; // valor desenhado em cada eixo (opostos somam 7)
const PIPS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]],
};

interface Quadro { p: THREE.Vector3; q: THREE.Quaternion }
interface Peca {
  dado: DadoNaMesa;
  /** Posição na lista de dados da jogada. */
  i: number;
  grupo: THREE.Group;
  materiais: THREE.MeshStandardMaterial[];
  quadros: Quadro[];
}
interface Jogada {
  entrada: LogEntry;
  pecas: Peca[];
  etiqueta: HTMLDivElement;
  inicio: number;
  duracao: number;
  assentada: boolean;
  saiEm: number;
}

function clara(cor: string): boolean {
  const c = new THREE.Color(cor).getHSL({ h: 0, s: 0, l: 0 });
  return c.l > 0.45;
}

const texturas = new Map<string, THREE.CanvasTexture>();
function textura(valor: number, cor: string): THREE.CanvasTexture {
  const chave = `${valor}${cor}`;
  let t = texturas.get(chave);
  if (t) return t;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = cor;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = clara(cor) ? "#18181b" : "#fafafa";
  for (const [x, y] of PIPS[valor]) {
    g.beginPath();
    g.arc(32 + x * 32, 32 + y * 32, 12, 0, Math.PI * 2);
    g.fill();
  }
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texturas.set(chave, t);
  return t;
}

/** Qual eixo do dado ficou para cima, e quão reto ele parou (1 = perfeitamente deitado). */
export function faceDeCima(q: THREE.Quaternion): { eixo: number; reto: number } {
  let eixo = 0;
  let reto = -1;
  EIXOS.forEach((e, i) => {
    const y = e.clone().applyQuaternion(q).y;
    if (y > reto) [eixo, reto] = [i, y];
  });
  return { eixo, reto };
}

interface Zona {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Até onde a zona pode crescer para cima se os dados não couberem. */
  topo?: number;
}

/** Joga `n` dados de fora da tela para dentro da zona e grava o caminho até pararem. */
function simular(n: number, zona: Zona, parados: Quadro[]): Quadro[][] {
  const mundo = new World({ gravity: new Vec3(0, -55, 0), allowSleep: true });
  const feltro = new Material();
  const dado = new Material();
  mundo.addContactMaterial(new ContactMaterial(feltro, dado, { friction: 0.35, restitution: 0.35 }));
  mundo.addContactMaterial(new ContactMaterial(dado, dado, { friction: 0.05, restitution: 0.4 }));
  const parede = (x: number, y: number, z: number, rx: number, ry: number) => {
    const b = new Body({ mass: 0, material: feltro, shape: new Plane(), position: new Vec3(x, y, z) });
    b.quaternion.setFromEuler(rx, ry, 0);
    mundo.addBody(b);
  };
  parede(0, 0, 0, -Math.PI / 2, 0);
  parede(zona.x0, 0, 0, 0, Math.PI / 2);
  parede(zona.x1, 0, 0, 0, -Math.PI / 2);
  parede(0, 0, zona.z0, 0, 0);
  const forma = new Box(new Vec3(0.5, 0.5, 0.5));
  for (const o of parados) {
    mundo.addBody(new Body({
      mass: 0, material: dado, shape: forma, position: new Vec3(o.p.x, o.p.y, o.p.z),
      quaternion: new QuatFisica(o.q.x, o.q.y, o.q.z, o.q.w),
    }));
  }

  const meioX = (zona.x0 + zona.x1) / 2;
  const altura = zona.z1 - zona.z0;
  const porLinha = Math.max(1, Math.min(5, Math.floor((zona.x1 - zona.x0) / 1.6)));
  const deX = meioX + (Math.random() - 0.5) * (zona.x1 - zona.x0) * 0.3;
  const corpos = Array.from({ length: n }, (_, i) => {
    const naLinha = Math.min(porLinha, n - Math.floor(i / porLinha) * porLinha);
    const b = new Body({
      mass: 1, material: dado, shape: forma, allowSleep: true, sleepSpeedLimit: 0.25, sleepTimeLimit: 0.15,
      angularDamping: 0.15, linearDamping: 0.12,
      position: new Vec3(
        Math.min(zona.x1 - 0.9, Math.max(zona.x0 + 0.9, deX + ((i % porLinha) - (naLinha - 1) / 2) * 1.6)),
        2.5 + Math.random(),
        zona.z1 + 1.5 + Math.floor(i / porLinha) * 1.7,
      ),
      velocity: new Vec3((Math.random() - 0.5) * 6, 2, -(4 + altura * (1.2 + Math.random() * 0.5))),
      angularVelocity: new Vec3(-10 - Math.random() * 10, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 16),
    });
    b.quaternion.setFromEuler(Math.random() * 6.3, Math.random() * 6.3, Math.random() * 6.3);
    mundo.addBody(b);
    return b;
  });
  const quadros: Quadro[][] = corpos.map(() => []);
  for (let f = 0; f < 360; f++) {
    mundo.step(PASSO);
    corpos.forEach((b, i) =>
      quadros[i].push({
        p: new THREE.Vector3(b.position.x, b.position.y, b.position.z),
        q: new THREE.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w),
      }),
    );
    if (corpos.every((b) => b.sleepState === Body.SLEEPING)) break;
  }
  return quadros;
}

/** Repete a jogada até nenhum dado parar torto, empilhado ou fora da tela. */
export function jogarDados(n: number, inicial: Zona, parados: Quadro[]): Quadro[][] {
  let melhor: Quadro[][] = [];
  let menos = Infinity;
  for (let t = 0; t < 12 && menos > 0; t++) {
    const zona = { ...inicial, z0: Math.max(inicial.topo ?? inicial.z0, inicial.z0 - t * 1.2) };
    const q = simular(n, zona, parados);
    const ruins = q.filter((l) => {
      const { p, q: giro } = l[l.length - 1];
      return p.y > 0.6 || faceDeCima(giro).reto < 0.995 || p.z > zona.z1 || p.z < zona.z0 || p.x < zona.x0 || p.x > zona.x1;
    }).length;
    if (ruins < menos) [melhor, menos] = [q, ruins];
  }
  return melhor;
}

export interface MesaDeDados {
  /** `antes`: dados desta jogada que já rolaram e podem ter saído da mesa. */
  jogar(entrada: LogEntry, antes?: DadoNaMesa[]): void;
}

/** Monta a camada transparente em `raiz` e devolve como jogar dados nela. */
export function criarMesa(raiz: HTMLElement, aoAssentar: (id: string) => void, aoEsvaziar: () => void): MesaDeDados {
  const camada = document.createElement("div");
  camada.className = "mesa-dados";
  raiz.append(camada);
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  camada.append(renderer.domElement);

  const cena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(16, 1, 0.1, 400);
  camera.up.set(0, 0, -1);
  cena.add(new THREE.HemisphereLight(0xffffff, 0x8888aa, 2));
  const luz = new THREE.DirectionalLight(0xffffff, 2.4);
  luz.castShadow = true;
  luz.shadow.mapSize.set(2048, 2048);
  luz.shadow.radius = 5;
  cena.add(luz);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.4 }));
  chao.rotation.x = -Math.PI / 2;
  chao.receiveShadow = true;
  cena.add(chao);
  const geometria = new RoundedBoxGeometry(1, 1, 1, 4, 0.13);

  let zona: Zona = { x0: -5, x1: 5, z0: -5, z1: 5 };
  let px = 64; // pixels por dado
  function medir() {
    const w = Math.max(1, innerWidth);
    const h = Math.max(1, innerHeight);
    px = Math.max(44, Math.min(72, Math.min(w, h) / 11));
    renderer.setSize(w, h);
    camera.aspect = w / h;
    const alturaMundo = h / px;
    camera.position.set(0, alturaMundo / 2 / Math.tan((camera.fov * Math.PI) / 360), 0);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    const lado = Math.max(w, h) / px / 2 + 2;
    luz.position.set(-lado * 0.4, lado * 1.6, -lado * 0.5);
    Object.assign(luz.shadow.camera, { left: -lado, right: lado, top: lado, bottom: -lado, near: 0.1, far: lado * 5 });
    luz.shadow.camera.updateProjectionMatrix();
    const mx = w / px / 2;
    const mz = h / px / 2;
    // O painel do EZD6 abre à esquerda e fica por cima: os dados caem ao lado dele ou,
    // em tela estreita, embaixo. À direita fica a barra de ferramentas do Owlbear.
    const estreita = w < 640;
    const esquerda = estreita ? 0.8 : Math.min(460, w - 330) / px;
    const z1 = mz - 2.2;
    zona = { x0: -mx + esquerda, x1: mx - (estreita ? 0.8 : Math.max(1.2, 150 / px)), z0: estreita ? Math.max(-mz + 1.5, z1 - 3.2) : -mz + 1.5, z1, topo: -mz + 1.5 };
  }
  medir();
  addEventListener("resize", medir);

  const jogadas = new Map<string, Jogada>();
  const mostrados = new Map<string, DadoNaMesa[]>();
  let quadro = 0;

  function criarPeca(dado: DadoNaMesa, i: number, quadros: Quadro[]): Peca {
    const materiais = FACES.map((v) =>
      new THREE.MeshStandardMaterial({ map: textura(v, dado.cor), roughness: 0.35, metalness: 0.05, transparent: true }));
    const malha = new THREE.Mesh(geometria, materiais);
    malha.castShadow = true;
    const { eixo } = faceDeCima(quadros[quadros.length - 1].q);
    malha.quaternion.setFromUnitVectors(EIXOS[FACES.indexOf(dado.valor)], EIXOS[eixo]);
    const grupo = new THREE.Group();
    grupo.add(malha);
    cena.add(grupo);
    return { dado, i, grupo, materiais, quadros };
  }
  function tirarPeca(p: Peca) {
    cena.remove(p.grupo);
    p.materiais.forEach((m) => m.dispose());
  }

  function escrever(j: Jogada) {
    const r = resumir(j.entrada);
    j.etiqueta.className = `etiqueta desfecho-${r.desfecho}`;
    const nome = document.createElement("small");
    nome.textContent = `${r.icone} ${j.entrada.autor}${r.extra ? ` · ${r.extra}` : ""}`;
    const texto = document.createElement("b");
    texto.textContent = r.texto;
    j.etiqueta.replaceChildren(nome, texto);
  }
  function posicionar(j: Jogada) {
    const v = new THREE.Vector3();
    let [x0, x1, baixo] = [Infinity, -Infinity, -Infinity];
    for (const p of j.pecas) {
      v.copy(p.grupo.position).project(camera);
      const x = ((v.x + 1) / 2) * innerWidth;
      [x0, x1] = [Math.min(x0, x), Math.max(x1, x)];
      baixo = Math.max(baixo, ((1 - v.y) / 2) * innerHeight);
    }
    const meia = j.etiqueta.offsetWidth / 2 + 8;
    const x = Math.max(meia, Math.min(innerWidth - meia, (x0 + x1) / 2));
    const y = Math.min(innerHeight - j.etiqueta.offsetHeight - 8, baixo + px * 0.85);
    j.etiqueta.style.transform = `translate(${x}px, ${y}px) translateX(-50%)`;
  }

  function animar() {
    const agora = performance.now();
    for (const [id, j] of jogadas) {
      const t = Math.min(1, (agora - j.inicio) / j.duracao);
      for (const p of j.pecas) {
        const pos = t * (p.quadros.length - 1);
        const a = p.quadros[Math.floor(pos)];
        const b = p.quadros[Math.ceil(pos)];
        p.grupo.position.lerpVectors(a.p, b.p, pos % 1);
        p.grupo.quaternion.slerpQuaternions(a.q, b.q, pos % 1);
      }
      if (t >= 1 && !j.assentada) {
        j.assentada = true;
        j.saiEm = agora + FICA_MS;
        escrever(j);
        posicionar(j);
        aoAssentar(id);
      }
      const resta = j.assentada ? Math.max(0, Math.min(1, (j.saiEm - agora) / SOME_MS)) : 1;
      for (const p of j.pecas) {
        const alfa = resta * (j.assentada && !p.dado.vale ? 0.35 : 1);
        p.materiais.forEach((m) => (m.opacity = alfa));
        p.grupo.children[0].castShadow = alfa > 0.5;
      }
      j.etiqueta.style.opacity = j.assentada ? String(resta) : "0";
      if (resta === 0) {
        j.pecas.forEach(tirarPeca);
        j.etiqueta.remove();
        jogadas.delete(id);
      }
    }
    renderer.render(cena, camera);
    quadro = jogadas.size > 0 ? requestAnimationFrame(animar) : 0;
    if (!quadro) aoEsvaziar();
  }

  return {
    jogar(entrada, antes) {
      const dados = dadosDaEntrada(entrada);
      const antiga = jogadas.get(entrada.id);
      if (dados.length === 0 && !antiga) return;
      const rerolado = "rerolado" in entrada ? entrada.rerolado : undefined;
      const vistos = mostrados.get(entrada.id) ?? antes ?? [];
      const { fica, entram } = compararDados(vistos, dados, vistos.length > 0 ? rerolado : undefined);
      mostrados.set(entrada.id, dados);
      if (!antiga && entram.length === 0) {
        aoAssentar(entrada.id); // os dados já saíram da mesa e só o texto mudou
        if (jogadas.size === 0) aoEsvaziar();
        return;
      }
      if (!antiga) {
        // Jogada nova: a anterior da mesma pessoa sai para não misturar os dados.
        const agora = performance.now();
        for (const x of jogadas.values()) {
          if (x.assentada && x.entrada.autor === entrada.autor) x.saiEm = Math.min(x.saiEm, agora + SOME_MS);
        }
      }

      const pecas: Peca[] = [];
      antiga?.pecas.forEach((p) => {
        const novo = fica[p.i];
        if (novo === undefined || novo < 0) return tirarPeca(p);
        p.i = novo;
        p.dado = dados[novo];
        // Já na mesa: fica parado onde caiu.
        if (entram.length > 0) p.quadros = p.quadros.slice(-1);
        pecas.push(p);
      });
      const j: Jogada = antiga ?? {
        entrada, pecas, etiqueta: document.createElement("div"), inicio: 0, duracao: 1, assentada: false, saiEm: 0,
      };
      j.entrada = entrada;
      j.pecas = pecas;
      if (!antiga) camada.append(j.etiqueta);

      if (entram.length > 0) {
        const parados = [...jogadas.values()].flatMap((x) => x.pecas.map((p) => p.quadros[p.quadros.length - 1]));
        const caminhos = jogarDados(entram.length, zona, parados);
        entram.forEach((k, i) => pecas.push(criarPeca(dados[k], k, caminhos[i])));
        // Todos com o mesmo número de quadros, para o tempo valer igual para cada um.
        const semMovimento = matchMedia("(prefers-reduced-motion: reduce)").matches;
        j.inicio = performance.now();
        j.duracao = semMovimento ? 1 : Math.min(DURACAO_MAX, caminhos[0].length * PASSO * 1000);
        j.assentada = false;
      } else if (j.assentada) {
        j.saiEm = performance.now() + FICA_MS; // só mudou o texto (Karma, por exemplo)
        escrever(j);
        posicionar(j);
        aoAssentar(entrada.id);
      }
      jogadas.set(entrada.id, j);
      if (!quadro) quadro = requestAnimationFrame(animar);
    },
  };
}
