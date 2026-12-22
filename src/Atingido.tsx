import { useRef, useState } from "react";
import { efeitos } from "./catalogo";
import { livreNaRodada, rolarUmDado } from "./ezd6";
import type { Rodada } from "./ezd6";
import type { Ficha } from "./ficha";
import type { EntradaInfo } from "./obr";
import { golpesSofridos, karmaParaSalvar, rerolarLinha, salvou, valorDe } from "./salvaguarda";
import type { Linha } from "./salvaguarda";
import { disponivel, marcarUso } from "./sessao";

type Tipo = "ataque" | "perigo" | "morteCerta" | "queimando" | "duro" | "morte";

interface Fluxo {
  tipo: Tipo;
  linhas: Linha[];
  /** Golpes que passaram e aguardam o Duro na Queda. */
  pendentes: number;
}

interface Props {
  ficha: Ficha;
  atualizar: (patch: Partial<Ficha> | ((f: Ficha) => Partial<Ficha>)) => void;
  cenario: boolean;
  emCombate: boolean;
  rodada: Rodada;
  logar: (e: Pick<EntradaInfo, "icone" | "texto" | "dados" | "desfecho">) => void;
}

const TRUQUES = { id: "truques", escopo: "rodada" as const };
const golpes = (n: number) => `${n} Golpe${n === 1 ? "" : "s"}`;

/** Conduz tudo que acontece quando a personagem é atingida: rolar, gastar recursos e perder Vida. */
export default function Atingido({ ficha, atualizar, cenario, emCombate, rodada, logar }: Props) {
  const [qtd, setQtd] = useState(1);
  const [aberto, setAberto] = useState(false);
  const [fluxo, setFluxoEstado] = useState<Fluxo | null>(null);
  const fluxoRef = useRef<Fluxo | null>(null); // leitura síncrona, à prova de duplo-toque
  const fx = efeitos(ficha);
  const nomeMilagrosa = cenario ? "evasiva" : "milagrosa";

  const doMestre = ficha.golpesRecebidos;
  const n = doMestre > 0 ? doMestre : qtd;

  function setFluxo(f: Fluxo | null) {
    fluxoRef.current = f;
    setFluxoEstado(f);
  }
  const rolarLinha = (limiar: number, dois: boolean): Linha => ({
    dados: limiar < 2 ? [] : Array.from({ length: dois ? 2 : 1 }, () => rolarUmDado()),
    karma: 0,
    limiar,
  });

  function comecar(tipo: "ataque" | "perigo" | "morteCerta" | "queimando") {
    if (fluxoRef.current) return;
    const quantas = tipo === "ataque" || tipo === "perigo" ? n : 1;
    const linhas = Array.from({ length: quantas }, () =>
      tipo === "ataque" ? rolarLinha(ficha.armadura, fx.armadura2) : rolarLinha(ficha.milagrosa, fx.milagrosa2),
    );
    if (ficha.barreira && (tipo === "ataque" || tipo === "perigo")) {
      linhas[0] = { dados: [], karma: 0, limiar: 0, evitado: "Barreira absorveu" };
    }
    atualizar((f) => ({
      golpesRecebidos: 0,
      ...(linhas[0].evitado ? { barreira: false } : {}),
      // Fogo, veneno e ácido: sofre o Golpe e só depois tenta se livrar (pág. 50).
      ...(tipo === "queimando" ? { vidaAtual: Math.max(0, f.vidaAtual - 1), ancorado: false } : {}),
    }));
    setAberto(false);
    setQtd(1);
    setFluxo({ tipo, linhas, pendentes: 0 });
  }

  function mudarLinha(i: number, mudar: (l: Linha) => Linha) {
    const f = fluxoRef.current;
    if (f) setFluxo({ ...f, linhas: f.linhas.map((l, j) => (j === i ? mudar(l) : l)) });
  }
  function gastarKarma(i: number) {
    const custo = fluxoRef.current && karmaParaSalvar(fluxoRef.current.linhas[i]);
    if (!custo || custo > ficha.karma) return;
    atualizar((f) => ({ karma: f.karma - custo }));
    mudarLinha(i, (l) => ({ ...l, karma: l.karma + custo }));
  }
  function heroico(i: number) {
    if (ficha.dadosHeroicos <= 0) return;
    atualizar((f) => ({ dadosHeroicos: f.dadosHeroicos - 1 }));
    mudarLinha(i, (l) => rerolarLinha(l, rolarUmDado()));
  }
  function poder(i: number) {
    if (ficha.dadosPoder <= 0) return;
    atualizar((f) => ({ dadosPoder: f.dadosPoder - 1 }));
    mudarLinha(i, (l) => ({ ...l, dados: [...l.dados, rolarUmDado()] }));
  }
  function escudo(i: number) {
    atualizar({ escudoRodada: rodada.id });
    setEscudoUsado(true);
    mudarLinha(i, () => rolarLinha(6, fx.escudo2)); // 2ª salvaguarda, precisa de 6 (MD pág. 7)
  }
  function truque(i: number) {
    atualizar((f) => ({ usos: marcarUso(f, TRUQUES, emCombate, rodada) }));
    setTruqueUsado(true);
    mudarLinha(i, (l) => ({ ...l, evitado: "Esquivou com um truque" }));
  }
  // Um uso por ataque, mesmo fora de combate (onde não há rodada para marcar).
  const [escudoUsado, setEscudoUsado] = useState(false);
  const [truqueUsado, setTruqueUsado] = useState(false);

  function terminar() {
    setFluxo(null);
    setEscudoUsado(false);
    setTruqueUsado(false);
  }

  /** Aplica os Golpes e, se cair, oferece a última chance que a personagem tiver. */
  function perderVida(sofridos: number, dados: number[], resistiu = false) {
    const caiu = !resistiu && sofridos >= ficha.vidaAtual;
    atualizar((f) => ({
      vidaAtual: resistiu ? 1 : Math.max(0, f.vidaAtual - sofridos),
      ...(sofridos > 0 ? { ancorado: false } : {}),
    }));
    logar({
      icone: "🛡️",
      dados,
      desfecho: sofridos > 0 && !resistiu ? "falha" : "sucesso",
      texto: resistiu
        ? "Duro na Queda: continua de pé com 1 Golpe!"
        : sofridos === 0
          ? "Evitou todos os Golpes"
          : `Sofreu ${golpes(sofridos)}${caiu ? " e caiu!" : ""}`,
    });
    if (caiu && cenario) setFluxo({ tipo: "morte", linhas: [rolarLinha(6, false)], pendentes: 0 });
    else terminar();
  }

  function confirmar() {
    const f = fluxoRef.current;
    if (!f) return;
    const dados = f.linhas.flatMap((l) => l.dados);
    const ok = salvou(f.linhas[0]);
    switch (f.tipo) {
      case "ataque":
      case "perigo": {
        const sofridos = golpesSofridos(f.linhas);
        if (fx.duroNaQueda && ficha.vidaAtual > 0 && sofridos >= ficha.vidaAtual) {
          setFluxo({ tipo: "duro", linhas: [rolarLinha(4, false)], pendentes: sofridos });
        } else perderVida(sofridos, dados);
        return;
      }
      case "duro":
        perderVida(f.pendentes, dados, ok);
        return;
      case "queimando":
        if (ok) atualizar({ queimando: false });
        logar({ icone: "🔥", dados, desfecho: ok ? "sucesso" : "falha", texto: ok ? "Sofreu 1 Golpe e se livrou" : "Sofreu 1 Golpe e continua sofrendo" });
        if (ficha.vidaAtual <= 0 && cenario) {
          setFluxo({ tipo: "morte", linhas: [rolarLinha(6, false)], pendentes: 0 });
          return;
        }
        break;
      case "morteCerta":
        atualizar({ vidaAtual: ok ? 1 : 0, ancorado: false });
        logar({ icone: "☠️", dados, desfecho: ok ? "sucesso" : "falha", texto: ok ? "Escapou da morte por um triz (1 Golpe)" : "Não sobreviveu" });
        break;
      case "morte":
        logar({ icone: "☠️", dados, desfecho: ok ? "sucesso" : "falha", texto: ok ? "Vivo por um triz: caído até o fim da cena" : "Tombou" });
        break;
    }
    terminar();
  }

  if (!fluxo) {
    return (
      <section className="atingido">
        {doMestre > 0 ? (
          <div className="aviso-caido">💥 Você foi atingido: {golpes(doMestre)}! Defenda-se:</div>
        ) : (
          <button className="atingido-btn" onClick={() => setAberto(!aberto)}>
            💥 Fui atingido!
          </button>
        )}
        {(aberto || doMestre > 0) && (
          <div className="atingido-opcoes">
            {doMestre === 0 && (
              <div className="atingido-qtd">
                Quantos Golpes?
                {[1, 2, 3, 4, 5, 6].map((x) => (
                  <button key={x} className={qtd === x ? "ativo" : ""} onClick={() => setQtd(x)}>
                    {x}
                  </button>
                ))}
              </div>
            )}
            <button onClick={() => comecar("ataque")}>
              🛡️ Ataque <small>armadura {ficha.armadura >= 2 ? `${ficha.armadura}+` : "nenhuma"}</small>
            </button>
            <button onClick={() => comecar("perigo")}>
              🔥 Queda, fogo, veneno… <small>{nomeMilagrosa} {ficha.milagrosa}+</small>
            </button>
            <button onClick={() => comecar("morteCerta")}>
              ☠️ Morte certa <small>explosão, desabamento: salva ou morre</small>
            </button>
          </div>
        )}
        {ficha.queimando && (
          <button className="atingido-btn" onClick={() => comecar("queimando")}>
            🔥 Fim do meu turno: sofrer 1 Golpe e tentar me livrar ({ficha.milagrosa}+)
          </button>
        )}
      </section>
    );
  }

  const passaram = golpesSofridos(fluxo.linhas);
  const titulo = {
    ataque: "🛡️ Salvaguarda de armadura",
    perigo: `✨ Salvaguarda ${nomeMilagrosa}`,
    morteCerta: "☠️ Salva ou morre",
    queimando: "🔥 Tentando se livrar (já sofreu 1 Golpe)",
    duro: "💪 Duro na Queda: último Golpe!",
    morte: "☠️ Vivo por um triz?",
  }[fluxo.tipo];
  const usaEscudo =
    cenario && ficha.escudo && fluxo.tipo === "ataque" && !escudoUsado &&
    livreNaRodada(ficha.escudoRodada, emCombate, rodada);
  const usaTruque =
    fx.truques && fluxo.tipo === "ataque" && !truqueUsado && disponivel(ficha, TRUQUES, emCombate, rodada);

  return (
    <section className="atingido fluxo">
      <h3>{titulo}</h3>
      {fluxo.linhas.map((l, i) => {
        const ok = salvou(l);
        const custo = karmaParaSalvar(l);
        return (
          <div key={i} className={`linha-save ${ok ? "ok" : "falha"}`}>
            <div className="linha-save-topo">
              <b>{l.evitado ?? (l.dados.length ? `🎲 ${l.dados.join(", ")}` : "Sem armadura")}</b>
              {l.karma > 0 && <span>+{l.karma} Karma = {valorDe(l)}</span>}
              {l.limiar >= 2 && <span>precisa de {l.limiar}+</span>}
              <strong>{ok ? "✅ Salvou" : "❌ Falhou"}</strong>
            </div>
            {!ok && (
              <div className="linha-save-acoes">
                {custo !== null && custo <= ficha.karma && (
                  <button onClick={() => gastarKarma(i)}>💠 Gastar {custo} e salvar</button>
                )}
                {l.limiar >= 2 && ficha.dadosHeroicos > 0 && (
                  <button onClick={() => heroico(i)}>✨ Dado Heroico</button>
                )}
                {cenario && l.limiar >= 2 && ficha.dadosPoder > 0 && (
                  <button onClick={() => poder(i)}>🔋 Dado de Poder</button>
                )}
                {usaEscudo && <button onClick={() => escudo(i)}>🛡️ Escudo (6)</button>}
                {usaTruque && (
                  <button onClick={() => truque(i)} title="Só corpo a corpo, e não funciona contra um 6">
                    🤸 Truque: esquivar
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
      <button className={passaram > 0 ? "atingido-btn" : "atingido-btn ok"} onClick={confirmar}>
        {fluxo.tipo === "ataque" || fluxo.tipo === "perigo"
          ? passaram > 0
            ? `💥 Sofrer ${golpes(passaram)}`
            : "✅ Nenhum Golpe passou"
          : passaram > 0
            ? "Aceitar o resultado"
            : "✅ Continuar"}
      </button>
    </section>
  );
}
