import { useRef, useState } from "react";
import { efeitos, temOpcao } from "./catalogo";
import { livreNaRodada, rolarUmDado } from "./ezd6";
import type { Rodada } from "./ezd6";
import type { Ficha } from "./ficha";
import type { EntradaInfo } from "./obr";
import { golpesSofridos, karmaParaSalvar, rerolarLinha, salvou, valorDe } from "./salvaguarda";
import type { Linha } from "./salvaguarda";
import { disponivel, marcarUso } from "./sessao";
import { useRolando } from "./useRolando";

type Tipo = "ataque" | "queda" | "morteCerta" | "queimando" | "duro" | "morte";
type Ajuste = "trunfo" | "estorvo" | "";

interface Fluxo {
  /** Id no histórico: os dados aparecem na mesa ao rolar, e o texto final entra na mesma linha. */
  id: string;
  tipo: Tipo;
  linhas: Linha[];
  /** Golpes que passaram e aguardam o Duro na Queda. */
  pendentes: number;
  /** Fogo ou veneno no último Golpe: se resistir, ainda tenta se livrar. */
  depoisQueima?: boolean;
}

interface Props {
  ficha: Ficha;
  atualizar: (patch: Partial<Ficha> | ((f: Ficha) => Partial<Ficha>)) => void;
  cenario: boolean;
  emCombate: boolean;
  rodada: Rodada;
  logar: (e: Pick<EntradaInfo, "icone" | "texto" | "dados" | "desfecho">, id?: string) => void;
}

const TRUQUES = { id: "truques", escopo: "rodada" as const };
const SACRIFICIO = { id: "sacrificio-escudo", escopo: "cena" as const };
const ICONE: Record<Tipo, string> = { ataque: "🛡️", queda: "✨", morteCerta: "☠️", queimando: "🔥", duro: "💪", morte: "☠️" };
const golpes = (n: number) => `${n} Golpe${n === 1 ? "" : "s"}`;

/** Conduz tudo que acontece quando a personagem é atingida: rolar, gastar recursos e perder Vida. */
export default function Atingido({ ficha, atualizar, cenario, emCombate, rodada, logar }: Props) {
  const [qtd, setQtd] = useState(1);
  const [aberto, setAberto] = useState(false);
  const [ajuste, setAjuste] = useState<Ajuste>("");
  const [rolando, animar] = useRolando();
  const [fluxo, setFluxoEstado] = useState<Fluxo | null>(null);
  const fluxoRef = useRef<Fluxo | null>(null); // leitura síncrona, à prova de duplo-toque
  const fx = efeitos(ficha);
  const felino = temOpcao(ficha, "felino") || temOpcao(ficha, "md-felino");
  // A forma do Metamorfo só se desfaz com um crítico confirmado (pág. 37): fica a cargo de quem joga.
  const quebraAncora = ficha.circuloFeiticaria.startsWith("Metamorfo") ? {} : { ancorado: false };
  const nomeMilagrosa = cenario ? "evasiva" : "milagrosa";

  const doMestre = ficha.golpesRecebidos;
  const n = doMestre > 0 ? doMestre : qtd;

  /** Mostra o passo atual; se há dados novos, eles rolam na mesa. */
  function setFluxo(f: Fluxo | null, rolou = true) {
    fluxoRef.current = f;
    setFluxoEstado(f);
    const dados = f?.linhas.flatMap((l) => l.dados) ?? [];
    if (!f || !rolou || dados.length === 0) return;
    animar(f.id);
    logar({ icone: ICONE[f.tipo], dados, desfecho: "neutro", texto: "Defendendo-se…" }, f.id);
  }
  const novo = (tipo: Tipo, linhas: Linha[], resto: Partial<Fluxo> = {}): Fluxo =>
    ({ id: crypto.randomUUID(), tipo, linhas, pendentes: 0, ...resto });
  const rolarLinha = (limiar: number, dois: boolean, aj: Ajuste = ""): Linha => {
    const saldo = (dois ? 1 : 0) + (aj === "trunfo" ? 1 : aj === "estorvo" ? -1 : 0);
    return {
      dados: limiar < 2 ? [] : Array.from({ length: 1 + Math.abs(saldo) }, () => rolarUmDado()),
      karma: 0,
      limiar,
      ...(saldo < 0 ? { estorvo: true } : {}),
    };
  };
  const evasiva = () => rolarLinha(ficha.milagrosa, fx.milagrosa2, ajuste);
  /** No Mundo Devastado o Duro na Queda é uma salvaguarda evasiva de 4+ (pág. 29). */
  const linhaDuro = () => rolarLinha(4, cenario && fx.milagrosa2);

  function comecar(tipo: "ataque" | "queda" | "morteCerta", precognicao = false) {
    if (fluxoRef.current) return;
    const linhas = Array.from({ length: tipo === "morteCerta" ? 1 : n }, (_, i) =>
      tipo === "ataque"
        ? // A Precognição do Mundo Devastado troca a armadura em um único Golpe.
          precognicao && (i === 0 || !cenario)
          ? rolarLinha(fx.precognicao, false, ajuste)
          : rolarLinha(ficha.armadura, fx.armadura2, ajuste)
        : tipo === "queda" && felino
          ? rolarLinha(Math.min(4, ficha.milagrosa), fx.milagrosa2, ajuste)
          : evasiva(),
    );
    if (ficha.barreira && tipo !== "morteCerta") {
      linhas[0] = { dados: [], karma: 0, limiar: 0, evitado: "Barreira absorveu" };
    }
    atualizar({ golpesRecebidos: 0, ...(linhas[0].evitado ? { barreira: false } : {}) });
    fecharOpcoes();
    setFluxo(novo(tipo, linhas));
  }

  /** Fogo, veneno ou ácido, uma vez por turno enquanto durar. */
  function queimar() {
    if (fluxoRef.current) return;
    fecharOpcoes();
    // Básico (pág. 50): sofre o Golpe e só depois tenta se livrar. MD (pág. 48): só sofre se falhar.
    if (cenario) return setFluxo(novo("queimando", [evasiva()]));
    if (ficha.barreira) atualizar({ barreira: false });
    else if (fx.duroNaQueda && ficha.vidaAtual === 1) {
      return setFluxo(novo("duro", [linhaDuro()], { pendentes: 1, depoisQueima: true }));
    } else atualizar((f) => ({ vidaAtual: Math.max(0, f.vidaAtual - 1), ...quebraAncora }));
    setFluxo(novo("queimando", [evasiva()]));
  }
  function fecharOpcoes() {
    setAberto(false);
    setQtd(1);
    setAjuste("");
  }

  function mudarLinha(i: number, mudar: (l: Linha) => Linha, rolou = true) {
    const f = fluxoRef.current;
    if (f) setFluxo({ ...f, linhas: f.linhas.map((l, j) => (j === i ? mudar(l) : l)) }, rolou);
  }
  function gastarKarma(i: number) {
    const custo = fluxoRef.current && karmaParaSalvar(fluxoRef.current.linhas[i]);
    if (!custo || custo > ficha.karma) return;
    atualizar((f) => ({ karma: f.karma - custo }));
    mudarLinha(i, (l) => ({ ...l, karma: l.karma + custo }), false);
  }
  function heroico(i: number) {
    if (ficha.dadosHeroicos <= 0) return;
    atualizar((f) => ({ dadosHeroicos: f.dadosHeroicos - 1 }));
    mudarLinha(i, (l) => rerolarLinha(l, rolarUmDado()));
  }
  function poder(i: number) {
    if (ficha.dadosPoder <= 0) return;
    atualizar((f) => ({ dadosPoder: f.dadosPoder - 1 }));
    mudarLinha(i, (l) => ({ ...l, dados: [...l.dados, rolarUmDado()], poder: (l.poder ?? 0) + 1 }));
  }
  function escudo(i: number) {
    atualizar({ escudoRodada: rodada.id });
    setEscudoUsado(true);
    mudarLinha(i, () => rolarLinha(6, fx.escudo2)); // 2ª salvaguarda, precisa de 6 (MD pág. 7)
  }
  function truque(i: number) {
    atualizar((f) => ({ usos: marcarUso(f, TRUQUES, emCombate, rodada) }));
    setTruqueUsado(true);
    mudarLinha(i, (l) => ({ ...l, evitado: "Esquivou com um truque" }), false);
  }
  /** Sacrifício do Escudo (pág. 28): bloqueia todo o dano, mesmo depois de rolar. */
  function sacrificarEscudo(pagar: boolean) {
    const f = fluxoRef.current;
    if (!f || (pagar && ficha.karma < 5)) return;
    atualizar((x) => ({
      usos: marcarUso(x, SACRIFICIO, emCombate, rodada),
      ...(pagar ? { karma: x.karma - 5 } : { estilo: "", armadura: 4 }),
    }));
    setFluxo({ ...f, linhas: f.linhas.map((l) => (salvou(l) ? l : { ...l, evitado: "O escudo bloqueou" })) }, false);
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
    const atual = fluxoRef.current;
    const caiu = !resistiu && sofridos > 0 && sofridos >= ficha.vidaAtual;
    atualizar((f) => ({
      vidaAtual: resistiu ? 1 : Math.max(0, f.vidaAtual - sofridos),
      ...(sofridos > 0 ? quebraAncora : {}),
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
    }, atual?.id);
    if (caiu && cenario) setFluxo(novo("morte", [rolarLinha(6, false)]));
    else if (resistiu && atual?.depoisQueima) setFluxo(novo("queimando", [evasiva()]));
    else terminar();
  }
  function aplicarGolpes(sofridos: number, dados: number[]) {
    if (fx.duroNaQueda && ficha.vidaAtual > 0 && sofridos >= ficha.vidaAtual) {
      logar({ icone: "🛡️", dados, desfecho: "falha", texto: `${golpes(sofridos)}: seria o último…` }, fluxoRef.current?.id);
      setFluxo(novo("duro", [linhaDuro()], { pendentes: sofridos }));
    } else perderVida(sofridos, dados);
  }

  function confirmar() {
    const f = fluxoRef.current;
    if (!f) return;
    const dados = f.linhas.flatMap((l) => l.dados);
    const ok = salvou(f.linhas[0]);
    switch (f.tipo) {
      case "ataque":
      case "queda":
        aplicarGolpes(golpesSofridos(f.linhas), dados);
        return;
      case "duro":
        perderVida(f.pendentes, dados, ok);
        return;
      case "queimando":
        if (ok) atualizar({ queimando: false });
        else if (cenario && ficha.barreira) {
          atualizar({ barreira: false });
          logar({ icone: "🔥", dados, desfecho: "neutro", texto: "A barreira absorveu o Golpe, mas o efeito continua" }, f.id);
          break;
        } else if (cenario) return aplicarGolpes(1, dados);
        logar({ icone: "🔥", dados, desfecho: ok ? "sucesso" : "falha", texto: ok ? "Livrou-se do fogo ou veneno" : "Continua sofrendo no próximo turno" }, f.id);
        break;
      case "morteCerta":
        atualizar({ vidaAtual: ok ? 1 : 0, ...quebraAncora });
        logar({ icone: "☠️", dados, desfecho: ok ? "sucesso" : "falha", texto: ok ? "Escapou da morte por um triz (1 Golpe)" : "Não sobreviveu" }, f.id);
        break;
      case "morte":
        logar({ icone: "☠️", dados, desfecho: ok ? "sucesso" : "falha", texto: ok ? "Vivo por um triz: caído até o fim da cena" : "Tombou" }, f.id);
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
        {(aberto || doMestre > 0 || ficha.queimando) && (
          <div className="chips">
            {(["trunfo", "estorvo"] as const).map((a) => (
              <button key={a} className={ajuste === a ? (a === "estorvo" ? "ativo ruim" : "ativo") : ""} aria-pressed={ajuste === a}
                onClick={() => setAjuste(ajuste === a ? "" : a)}>
                {a === "trunfo" ? "+ Tenho Trunfo para me defender" : "− Tenho Estorvo"}
              </button>
            ))}
          </div>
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
            {fx.precognicao > 0 && (
              <button onClick={() => comecar("ataque", true)}>
                🔮 Precognição <small>{fx.precognicao}+: quem atacou de perto sofre 1 Golpe</small>
              </button>
            )}
            <button onClick={() => comecar("queda")}>
              🪂 Queda ou outro perigo{" "}
              <small>{nomeMilagrosa} {felino ? Math.min(4, ficha.milagrosa) : ficha.milagrosa}+{!cenario && " · queda: até 3 m, 1 Golpe; até 6 m, 2"}</small>
            </button>
            {!ficha.queimando && (
              <button onClick={() => { atualizar({ queimando: true }); fecharOpcoes(); }}>
                🔥 Fogo, veneno ou ácido <small>dá Estorvo e fere a cada turno até se livrar</small>
              </button>
            )}
            <button onClick={() => comecar("morteCerta")}>
              ☠️ Morte certa <small>explosão, desabamento: salva ou morre</small>
            </button>
          </div>
        )}
        {ficha.queimando && ficha.vidaAtual > 0 && (
          <button className="atingido-btn" onClick={queimar}>
            🔥 Fim do meu turno: {cenario ? "" : "sofrer 1 Golpe e "}tentar me livrar ({ficha.milagrosa}+)
          </button>
        )}
      </section>
    );
  }

  const passaram = golpesSofridos(fluxo.linhas);
  const titulo = {
    ataque: "🛡️ Salvaguarda de armadura",
    queda: `✨ Salvaguarda ${nomeMilagrosa}`,
    morteCerta: "☠️ Salva ou morre",
    queimando: cenario ? "🔥 Livre-se ou sofra 1 Golpe" : "🔥 Tentando se livrar (já sofreu 1 Golpe)",
    duro: "💪 Duro na Queda: último Golpe!",
    morte: "☠️ Vivo por um triz?",
  }[fluxo.tipo];
  const usaEscudo =
    cenario && ficha.escudo && fluxo.tipo === "ataque" && !escudoUsado &&
    livreNaRodada(ficha.escudoRodada, emCombate, rodada);
  const usaTruque =
    fx.truques && fluxo.tipo === "ataque" && !truqueUsado && disponivel(ficha, TRUQUES, emCombate, rodada);

  const podeSacrificar =
    fluxo.tipo === "ataque" && passaram > 0 && ficha.trilhaId === "guerreiro" && ficha.estilo === "escudo" &&
    disponivel(ficha, SACRIFICIO, emCombate, rodada);

  if (rolando) {
    return (
      <section className="atingido fluxo">
        <h3>{titulo}</h3>
        <p>🎲 Rolando…</p>
      </section>
    );
  }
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
                  <button onClick={() => truque(i)}>🤸 Truque: esquivar (só de perto, e não de um 6)</button>
                )}
              </div>
            )}
          </div>
        );
      })}
      {podeSacrificar && (
        <div className="linha-save-acoes">
          <button onClick={() => sacrificarEscudo(false)}>🛡️ Sacrificar o escudo: bloqueia tudo</button>
          {ficha.karma >= 5 && <button onClick={() => sacrificarEscudo(true)}>💠 Pagar 5 e não quebrar</button>}
        </div>
      )}
      <button className={passaram > 0 ? "atingido-btn" : "atingido-btn ok"} onClick={confirmar}>
        {fluxo.tipo === "ataque" || fluxo.tipo === "queda"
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
