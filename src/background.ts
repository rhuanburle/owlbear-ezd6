// Página invisível que o Owlbear mantém aberta: guarda o histórico e avisa das
// rolagens e pedidos do mestre mesmo com o painel fechado.

import OBR from "@owlbear-rodeo/sdk";
import { acaoPorId } from "./catalogo";
import { textoNotificacao } from "./log";
import { aoMudarMinhaFicha, aoMudarPedido, aoReceberRolagem, obterFicha, obterPedido, registrarNoHistorico } from "./obr";
import type { LogEntry } from "./obr";

const ESPERA_MS = 1500; // a mesma jogada muda com Karma e Dado Heroico: avisar só do resultado

OBR.onReady(async () => {
  const esperando = new Map<string, number>();
  async function avisar(texto: string, tipo: "INFO" | "WARNING" = "INFO") {
    if (!(await OBR.action.isOpen())) await OBR.notification.show(texto, tipo);
  }

  aoReceberRolagem((entry: LogEntry) => {
    registrarNoHistorico(entry);
    clearTimeout(esperando.get(entry.id));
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
});
