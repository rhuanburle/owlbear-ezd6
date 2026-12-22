import { Fragment, useEffect, useState } from "react";
import { ACOES, acaoPorId } from "./catalogo";
import type { AcaoId } from "./catalogo";
import { DIFICULDADES, rolarUmDado } from "./ezd6";
import type { Difficulty, Rodada } from "./ezd6";
import { DadosVilania, DesafioDados } from "./FerramentasMD";
import type { Ficha } from "./ficha";
import MesaView from "./MesaView";
import {
  aoMudarFichas, definirCenario, definirCombate, definirPedido, definirRodada, enviarRolagem, gravarInimigos,
  lerInimigos, obterTodasFichas, salvarFichaDe,
} from "./obr";
import type { EntradaInfo, FichaSalva, Inimigo, Jogador, Pedido } from "./obr";
import { fimDoDia, novaCena, novaSessao } from "./sessao";

interface Props {
  jogador: Jogador;
  emCombate: boolean;
  rodada: Rodada;
  cenario: boolean;
  pedido: Pedido | null;
  aplicarATodos: (mudar: (f: Ficha) => Partial<Ficha>) => Promise<void>;
  mostrarErro: (e: unknown) => void;
  logar: (e: Pick<EntradaInfo, "icone" | "texto" | "dados" | "desfecho">, id?: string) => void;
}

const MODELOS: { nome: string; golpes: number; acerta: number; ataques: number }[] = [
  { nome: "Lacaio", golpes: 1, acerta: 4, ataques: 1 },
  { nome: "Inimigo", golpes: 2, acerta: 3, ataques: 1 },
  { nome: "Elite", golpes: 3, acerta: 3, ataques: 2 },
  { nome: "Chefe", golpes: 6, acerta: 2, ataques: 2 },
];

// Gangues do Mundo Devastado (pág. 80).
const MODELOS_MD: typeof MODELOS = [
  { nome: "Pivete", golpes: 1, acerta: 3, ataques: 1 },
  { nome: "Meliante", golpes: 2, acerta: 3, ataques: 1 },
  { nome: "Matador", golpes: 3, acerta: 3, ataques: 1 },
  { nome: "Chefão", golpes: 5, acerta: 3, ataques: 1 },
];

function PedirTeste({ pedido, jogadores, mostrarErro }: { pedido: Pedido | null; jogadores: FichaSalva[]; mostrarErro: Props["mostrarErro"] }) {
  const [acao, setAcao] = useState<AcaoId>("perceber");
  const [alvo, setAlvo] = useState<Difficulty>(3);
  if (pedido) {
    const quem = (feito: boolean) =>
      jogadores.filter((j) => (j.ficha.pedidoFeito === pedido.id) === feito).map((j) => j.ficha.nome).join(", ") || "ninguém";
    return (
      <section className="mestre-bloco">
        <h3>📣 Teste pedido: {acaoPorId(pedido.acao)?.nome} {pedido.alvo}+</h3>
        <small>Responderam: {quem(true)} · Faltam: {quem(false)}</small>
        <button className="ficha-btn" onClick={() => definirPedido(null).catch(mostrarErro)}>Encerrar pedido</button>
      </section>
    );
  }
  return (
    <section className="mestre-bloco">
      <h3>📣 Pedir um teste a todos</h3>
      <div className="mestre-linha">
        <select aria-label="Ação" value={acao} onChange={(e) => setAcao(e.target.value as AcaoId)}>
          {ACOES.map((a) => <option key={a.id} value={a.id}>{a.icone} {a.nome}</option>)}
        </select>
        <select aria-label="Dificuldade" value={alvo} onChange={(e) => setAlvo(Number(e.target.value) as Difficulty)}>
          {DIFICULDADES.map((d) => <option key={d.valor} value={d.valor}>{d.valor}+ {d.nome}</option>)}
        </select>
        <button className="ficha-btn ativo" onClick={() => definirPedido({ id: crypto.randomUUID(), acao, alvo }).catch(mostrarErro)}>Pedir</button>
      </div>
    </section>
  );
}

function Inimigos({ jogador, jogadores, cenario, mostrarErro }: Pick<Props, "jogador" | "cenario" | "mostrarErro"> & { jogadores: FichaSalva[] }) {
  const [lista, setLista] = useState<Inimigo[]>(lerInimigos);
  const [secreta, setSecreta] = useState(false);
  const [ataque, setAtaque] = useState<{ id: string; dados: number[]; golpes: number } | null>(null);

  function salvar(l: Inimigo[]) {
    setLista(l);
    gravarInimigos(l);
  }
  const editar = (id: string, p: Partial<Inimigo>) => salvar(lista.map((i) => (i.id === id ? { ...i, ...p } : i)));

  /** Rola todos os ataques; cada 6 é crítico e continua somando Golpes. */
  function atacar(i: Inimigo) {
    const dados: number[] = [];
    let golpes = 0;
    for (let k = 0; k < i.ataques; k++) {
      let d = rolarUmDado();
      dados.push(d);
      if (d === 1 || d < i.acerta) continue;
      golpes++;
      while (d === 6) {
        d = rolarUmDado();
        dados.push(d);
        if (d === 6) golpes++;
      }
    }
    setAtaque({ id: i.id, dados, golpes });
    enviarRolagem(
      {
        tipo: "info", id: crypto.randomUUID(), autor: i.nome, cor: jogador.cor, icone: "👹", dados,
        texto: golpes > 0 ? `Acertou: ${golpes} Golpe${golpes > 1 ? "s" : ""}` : "Errou o ataque",
        desfecho: golpes > 0 ? "falha" : "neutro", timestamp: Date.now(),
      },
      secreta,
    );
  }
  /** Entrega os Golpes a um herói; com vários ataques dá para repartir um a um. */
  function acertar(alvo: FichaSalva, golpes: number) {
    if (!ataque) return;
    setAtaque(ataque.golpes > golpes ? { ...ataque, golpes: ataque.golpes - golpes } : null);
    salvarFichaDe(alvo.chave, { golpesRecebidos: alvo.ficha.golpesRecebidos + golpes }).catch(mostrarErro);
  }

  return (
    <section className="mestre-bloco">
      <h3>👹 Inimigos <small>(só você vê esta lista)</small></h3>
      <div className="mestre-linha">
        {(cenario ? MODELOS_MD : MODELOS).map((m) => (
          <button key={m.nome} className="ficha-btn"
            onClick={() => {
              const n = lista.filter((i) => i.nome.startsWith(m.nome)).length + 1;
              salvar([...lista, { id: crypto.randomUUID(), nome: `${m.nome} ${n}`, golpes: m.golpes, golpesMax: m.golpes, acerta: m.acerta, ataques: m.ataques }]);
            }}>
            + {m.nome}
          </button>
        ))}
      </div>
      <label className="mestre-linha">
        <input type="checkbox" checked={secreta} onChange={(e) => setSecreta(e.target.checked)} /> Rolar em segredo
      </label>
      {lista.map((i) => (
        <div key={i.id} className={`inimigo ${i.golpes <= 0 ? "fora" : ""}`}>
          <div className="mestre-linha">
            <input value={i.nome} aria-label="Nome do inimigo" onChange={(e) => editar(i.id, { nome: e.target.value })} />
            <span>{i.golpes <= 0 ? "💀" : `❤️ ${i.golpes}/${i.golpesMax}`}</span>
            <button className="ficha-btn" aria-label={`Tirar 1 Golpe de ${i.nome}`} onClick={() => editar(i.id, { golpes: Math.max(0, i.golpes - 1) })}>−</button>
            <button className="ficha-btn" aria-label={`Dar 1 Golpe a ${i.nome}`}
              onClick={() => editar(i.id, { golpes: i.golpes + 1, golpesMax: Math.max(i.golpesMax, i.golpes + 1) })}>+</button>
            <button className="ficha-btn" aria-label={`Remover ${i.nome}`} onClick={() => salvar(lista.filter((x) => x.id !== i.id))}>🗑️</button>
          </div>
          <div className="mestre-linha">
            <select aria-label="Acerta com" value={i.acerta} onChange={(e) => editar(i.id, { acerta: Number(e.target.value) })}>
              {[2, 3, 4, 5, 6].map((x) => <option key={x} value={x}>acerta {x}+</option>)}
            </select>
            <select aria-label="Ataques" value={i.ataques} onChange={(e) => editar(i.id, { ataques: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5].map((x) => <option key={x} value={x}>{x} ataque{x > 1 ? "s" : ""}</option>)}
            </select>
            <button className="ficha-btn ativo" disabled={i.golpes <= 0} onClick={() => atacar(i)}>⚔️ Atacar</button>
          </div>
          {ataque?.id === i.id && (
            <div className="mestre-linha">
              🎲 {ataque.dados.join(", ")} — {ataque.golpes > 0 ? <b>{ataque.golpes} Golpe{ataque.golpes > 1 ? "s" : ""}! Em quem?</b> : "errou"}
              {ataque.golpes > 0 && jogadores.map((j) => (
                <Fragment key={j.chave}>
                  <button className="ficha-btn perigo" onClick={() => acertar(j, ataque.golpes)}>{j.ficha.nome}</button>
                  {ataque.golpes > 1 && (
                    <button className="ficha-btn" aria-label={`Só 1 Golpe em ${j.ficha.nome}`} onClick={() => acertar(j, 1)}>só 1</button>
                  )}
                </Fragment>
              ))}
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

export default function MestreView({ jogador, emCombate, rodada, cenario, pedido, aplicarATodos, mostrarErro, logar }: Props) {
  const [fichas, setFichas] = useState<FichaSalva[]>([]);
  const [municao, setMunicao] = useState(0);
  const [confirmar, setConfirmar] = useState(false);
  const [feito, setFeito] = useState("");
  useEffect(() => {
    obterTodasFichas().then(setFichas);
    return aoMudarFichas(setFichas);
  }, []);
  const jogadores = fichas.filter((f) => f.ficha.nome.trim());

  function tempo(nome: string, mudar: (f: Ficha) => Partial<Ficha>) {
    aplicarATodos(mudar).then(() => setFeito(`${nome}: aplicado a todas as fichas ✓`), mostrarErro);
  }
  /** Ligar o combate começa a rodada 1 e uma cena nova. */
  function alternarCombate() {
    if (!emCombate) {
      definirRodada({ id: rodada.id + 1, numero: 1 }).catch(mostrarErro);
      aplicarATodos(novaCena).catch(mostrarErro);
    }
    definirCombate(!emCombate).catch(mostrarErro);
  }

  return (
    <div className="jogar">
      <section className="mestre-bloco">
        <button className={`combate-toggle ${emCombate ? "ativo" : ""}`} onClick={alternarCombate}>
          <span>⚔️ Modo combate</span>
          <span className="combate-estado">{emCombate ? "LIGADO" : "desligado"}</span>
        </button>
        {emCombate && (
          <button className="nova-rodada" onClick={() => definirRodada({ id: rodada.id + 1, numero: rodada.numero + 1 }).catch(mostrarErro)}>
            ⏭️ Rodada {rodada.numero} — iniciar a próxima
          </button>
        )}
        <small className="combate-dica">
          {emCombate ? "Cada rodada nova libera Karma por falha, escudo e truques." : "Ligue para ter crítico com Golpes e controle de rodadas."}
        </small>
      </section>

      <PedirTeste pedido={pedido} jogadores={jogadores} mostrarErro={mostrarErro} />
      <Inimigos jogador={jogador} jogadores={jogadores} cenario={cenario} mostrarErro={mostrarErro} />

      <section className="mestre-bloco">
        <h3>⏳ Passar o tempo (para todos)</h3>
        <div className="mestre-linha">
          <button className="ficha-btn" onClick={() => tempo("Nova cena", novaCena)}>🎬 Nova cena</button>
          <button className="ficha-btn" onClick={() => tempo("Fim do dia", (f) => fimDoDia(f, cenario, municao))}>🌙 Fim do dia</button>
          <button className="ficha-btn" onBlur={() => setConfirmar(false)}
            onClick={() => {
              if (!confirmar) return setConfirmar(true);
              setConfirmar(false);
              tempo("Nova sessão", (f) => novaSessao(f, cenario));
            }}>
            {confirmar ? "Toque de novo: Karma volta ao inicial" : "🎉 Nova sessão"}
          </button>
        </div>
        {cenario && (
          <label className="mestre-linha">
            Munição gasta no dia
            <select value={municao} onChange={(e) => setMunicao(Number(e.target.value))}>
              <option value={0}>nenhuma</option>
              <option value={1}>1 (tiroteio)</option>
              <option value={2}>2 (rifle de assalto / SMG)</option>
            </select>
          </label>
        )}
        <small className="combate-dica">
          {feito || (cenario ? "Fim do dia: come, cura, fome, doença e habilidades diárias." : "Fim do dia: +1 Golpe e habilidades diárias de volta.")}
        </small>
      </section>

      {cenario && <DesafioDados logar={logar} />}
      {cenario && <DadosVilania logar={logar} />}

      <MesaView />

      <button className={`combate-toggle cenario-toggle ${cenario ? "ativo" : ""}`} onClick={() => definirCenario(!cenario).catch(mostrarErro)}>
        <span>🌍 Cenário: Mundo Devastado</span>
        <span className="combate-estado">{cenario ? "LIGADO" : "desligado"}</span>
      </button>
    </div>
  );
}
