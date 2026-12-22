// Página invisível que o Owlbear mantém aberta: guarda o histórico, avisa das rolagens
// e pedidos do mestre com o painel fechado, e abre a camada dos dados 3D na mesa.

import OBR from "@owlbear-rodeo/sdk";
import { acaoPorId } from "./catalogo";
import { CANAL_DADOS, compararDados, dadosDaEntrada, dadosNaMesaLigados } from "./dadosMesa";
import type { DadoNaMesa, MensagemDados } from "./dadosMesa";
import { textoNotificacao } from "./log";
import { aoMudarMinhaFicha, aoMudarPedido, aoReceberRolagem, obterFicha, obterPedido, registrarNoHistorico } from "./obr";
import type { LogEntry } from "./obr";

const ESPERA_MS = 1500; // a mesma jogada muda com Karma e Dado Heroico: avisar só do resultado
const CAMADA = "com.ezd6.toolkit/dados";
const DEMORA_MAX = 8000; // sem resposta da camada nesse tempo, ela é aberta de novo na próxima jogada

/** Mostra as jogadas em 3D sobre o mapa. Devolve false se a jogada não vai aparecer lá. */
function prepararDados(): (entrada: LogEntry) => boolean {
  let estado: "fechada" | "abrindo" | "aberta" = "fechada";
  let fila: { entrada: LogEntry; antes?: DadoNaMesa[] }[] = [];
  let n = 0;
  let prazo = 0;
  const vistos = new Map<string, DadoNaMesa[]>();

  const mandar = (j: { entrada: LogEntry; antes?: DadoNaMesa[] }) =>
    void OBR.broadcast.sendMessage(CANAL_DADOS, { tipo: "jogar", n: ++n, ...j } satisfies MensagemDados, { destination: "LOCAL" });
  const vigiar = () => {
    clearTimeout(prazo);
    prazo = window.setTimeout(fechar, DEMORA_MAX);
  };
  function fechar() {
    clearTimeout(prazo);
    estado = "fechada";
    fila = [];
    void OBR.modal.close(CAMADA);
  }

  OBR.broadcast.onMessage(CANAL_DADOS, (ev) => {
    const m = ev.data as MensagemDados;
    if (m.tipo === "pronto") {
      estado = "aberta";
      fila.forEach(mandar);
      fila = [];
      vigiar();
    } else if (m.tipo === "assentou") vigiar();
    else if (m.tipo === "vazia" && m.n === n) fechar();
  });

  return (entrada) => {
    if (document.hidden || !dadosNaMesaLigados()) return false;
    const dados = dadosDaEntrada(entrada);
    const antes = vistos.get(entrada.id);
    if (dados.length === 0 && !antes) return false;
    const rerolado = "rerolado" in entrada ? entrada.rerolado : undefined;
    // Os dados já rolaram e saíram da mesa, e só o texto mudou (Karma, por exemplo).
    if (estado === "fechada" && antes && compararDados(antes, dados, rerolado).entram.length === 0) {
      void OBR.broadcast.sendMessage(CANAL_DADOS, { tipo: "assentou", id: entrada.id } satisfies MensagemDados, { destination: "LOCAL" });
      return false;
    }
    vistos.delete(entrada.id);
    vistos.set(entrada.id, dados);
    if (vistos.size > 30) vistos.delete(vistos.keys().next().value!);
    if (estado === "aberta") {
      mandar({ entrada, antes });
      vigiar();
    } else {
      fila.push({ entrada, antes });
      if (estado === "fechada") {
        estado = "abrindo";
        vigiar();
        // Transparente e sem capturar cliques: dá para continuar mexendo no mapa.
        void OBR.modal.open({
          id: CAMADA, url: "/dados.html", fullScreen: true, hideBackdrop: true, hidePaper: true, disablePointerEvents: true,
        });
      }
    }
    return true;
  };
}

OBR.onReady(async () => {
  const mostrarDados = prepararDados();
  const esperando = new Map<string, number>();
  async function avisar(texto: string, tipo: "INFO" | "WARNING" = "INFO") {
    if (!(await OBR.action.isOpen())) await OBR.notification.show(texto, tipo);
  }

  aoReceberRolagem((entry: LogEntry) => {
    registrarNoHistorico(entry);
    clearTimeout(esperando.get(entry.id));
    esperando.delete(entry.id);
    if (mostrarDados(entry)) return; // os dados na mesa já mostram o resultado
    esperando.set(
      entry.id,
      window.setTimeout(() => {
        esperando.delete(entry.id);
        void avisar(textoNotificacao(entry));
      }, ESPERA_MS),
    );
  });

  const ehJogador = async () => (await OBR.player.getRole()) === "PLAYER";
  let ultimoPedido = (await obterPedido())?.id;
  aoMudarPedido(async (p) => {
    if (p?.id === ultimoPedido) return;
    ultimoPedido = p?.id;
    if (p && (await ehJogador())) {
      await avisar(`📣 O mestre pede: ${acaoPorId(p.acao)?.nome ?? "teste"} ${p.alvo}+. Abra o EZD6 para rolar.`, "WARNING");
    }
  });

  let golpes = (await obterFicha()).golpesRecebidos;
  aoMudarMinhaFicha(async (f) => {
    const aumentou = f.golpesRecebidos > golpes;
    golpes = f.golpesRecebidos;
    await OBR.action.setBadgeText(golpes > 0 ? "!" : undefined);
    if (aumentou) await avisar("💥 Você foi atingido! Abra o EZD6 para se defender.", "WARNING");
  });

  // Deixa o 3D no cache, para a primeira jogada não esperar o download.
  setTimeout(() => void import("./dados3d").catch(() => {}), 3000);
});
