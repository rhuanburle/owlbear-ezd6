// Texto e aparência de cada entrada do histórico — usado na tela e nas notificações.

import { acaoPorId } from "./catalogo";
import { avaliar, golpesDeCritico, textoDesfecho } from "./ezd6";
import type { LogEntry } from "./obr";

export interface Resumo {
  icone: string;
  /** Dados e se cada um "valeu". */
  dados: { valor: number; vale: boolean }[];
  extra: string;
  texto: string;
  desfecho: string;
}

const soltos = (dados: number[]) => dados.map((valor) => ({ valor, vale: true }));

export function resumir(e: LogEntry): Resumo {
  switch (e.tipo) {
    case "info":
      return { icone: e.icone, dados: soltos(e.dados), extra: "", texto: e.texto, desfecho: e.desfecho };
    case "miasma":
      return {
        icone: "🟢",
        dados: e.dados.map((valor) => ({ valor, vale: valor === 6 })),
        extra: "miasma",
        texto: e.sucesso ? "Resistiu ao miasma" : "Sucumbiu (sem 6)",
        desfecho: e.sucesso ? "sucesso" : "falha",
      };
    case "magia":
      return {
        icone: e.modo === "milagre" ? "🙏" : e.modo === "pergaminho" ? "📜" : "🔮",
        dados: soltos(e.dados),
        extra: `vs ${e.oposicao.join(", ")}`,
        texto: e.texto,
        desfecho: e.desfecho,
      };
    case "rolagem": {
      const a = avaliar(e.rolagem, e.karma);
      const acao = acaoPorId(e.acao);
      const golpes =
        a.desfecho === "critico" && e.combate
          ? ` · ${golpesDeCritico(e.criticos, e.rolagem.criticoEm)} Golpes`
          : "";
      return {
        icone: e.titulo ? "⭐" : (acao?.icone ?? "🎲"),
        dados: e.rolagem.dados.map((valor, i) => ({ valor, vale: i === e.rolagem.indiceEscolhido })),
        extra: `${e.karma > 0 ? `+${e.karma} Karma · ` : ""}${e.titulo ? `${e.titulo} ` : acao && acao.id !== "outro" ? `${acao.nome} ` : "alvo "}${e.rolagem.alvo}+`,
        texto: textoDesfecho(a.desfecho, e.rolagem.umNatural, e.combate) + golpes,
        desfecho: a.desfecho,
      };
    }
  }
}

/** Uma linha para a notificação do Owlbear. */
export function textoNotificacao(e: LogEntry): string {
  const r = resumir(e);
  const dados = r.dados.length ? ` [${r.dados.map((d) => d.valor).join(", ")}]` : "";
  return `${r.icone} ${e.autor}${dados}: ${r.texto}`;
}
