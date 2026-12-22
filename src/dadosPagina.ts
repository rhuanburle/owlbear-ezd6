// Camada transparente por cima do mapa, aberta pela página de fundo quando alguém rola.

import OBR from "@owlbear-rodeo/sdk";
import { criarMesa } from "./dados3d";
import type { MesaDeDados } from "./dados3d";
import { CANAL_DADOS } from "./dadosMesa";
import type { MensagemDados } from "./dadosMesa";

const enviar = (m: MensagemDados) => void OBR.broadcast.sendMessage(CANAL_DADOS, m, { destination: "LOCAL" });

OBR.onReady(() => {
  let ultima = 0;
  let mesa: MesaDeDados | null = null;
  try {
    mesa = criarMesa(document.body, (id) => enviar({ tipo: "assentou", id }), () => enviar({ tipo: "vazia", n: ultima }));
  } catch {
    /* navegador sem 3D: o painel e as notificações continuam mostrando o resultado */
  }
  OBR.broadcast.onMessage(CANAL_DADOS, (ev) => {
    const m = ev.data as MensagemDados;
    if (m.tipo !== "jogar") return;
    ultima = m.n;
    if (mesa) mesa.jogar(m.entrada, m.antes);
    else {
      enviar({ tipo: "assentou", id: m.entrada.id });
      enviar({ tipo: "vazia", n: ultima });
    }
  });
  enviar({ tipo: "pronto" });
});
