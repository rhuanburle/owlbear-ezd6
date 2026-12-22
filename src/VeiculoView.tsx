import { useState } from "react";
import { jogarDados } from "./ezd6";
import type { EntradaInfo } from "./obr";
import {
  ORDEM_PORTE,
  PORTES,
  avaliarTM,
  colidir,
  resultadoSUE,
  rolarColisao,
  salvouEstrutural,
  textoColisao,
  textoSUE,
  veiculoPadrao,
} from "./veiculo";
import type { Colisao, Porte, ResultadoTM, Veiculo } from "./veiculo";
import "./VeiculoView.css";

interface Props {
  veiculos: Veiculo[];
  setVeiculos: (lista: Veiculo[]) => void;
  logar: (e: Pick<EntradaInfo, "icone" | "texto" | "dados" | "contra" | "desfecho">) => void;
}

function Saldo({ valor, mudar }: { valor: number; mudar: (n: number) => void }) {
  return (
    <select aria-label="Trunfo ou Estorvo" value={valor} onChange={(e) => mudar(Number(e.target.value))}>
      <option value={0}>1 dado</option>
      <option value={1}>Trunfo</option>
      <option value={-1}>Estorvo</option>
    </select>
  );
}

/** Colisão entre dois veículos da lista: rola tudo e já aplica os Golpes. */
function Batida({ veiculos, setVeiculos, logar }: Props) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [ta, setTa] = useState(0);
  const [tb, setTb] = useState(0);
  const [res, setRes] = useState<{ c: Colisao; de: string; em: string } | null>(null);
  const va = veiculos.find((v) => v.id === a);
  const vb = veiculos.find((v) => v.id === b && v.id !== a);
  const nome = (v: Veiculo) => v.nome || "Veículo sem nome";

  function bater() {
    if (!va || !vb) return;
    const c = colidir(va.porte, vb.porte, ta, tb);
    setVeiculos(
      veiculos.map((v) => {
        const n = v.id === va.id ? c.golpesAtacante : v.id === vb.id ? c.golpesAlvo : 0;
        return n > 0 ? { ...v, golpesAtual: Math.max(0, v.golpesAtual - n) } : v;
      }),
    );
    setRes({ c, de: nome(va), em: nome(vb) });
    logar({
      icone: "🚗",
      dados: [c.duelo.atacante],
      contra: [c.duelo.alvo],
      desfecho: c.resultado === "venceu" ? "sucesso" : c.resultado === "perdeu" ? "falha" : "neutro",
      texto: `Colisão! ${nome(va)} sofre ${c.golpesAtacante}, ${nome(vb)} sofre ${c.golpesAlvo}`,
    });
  }
  const escolha = (valor: string, mudar: (x: string) => void, rotulo: string) => (
    <select aria-label={rotulo} value={valor} onChange={(e) => mudar(e.target.value)}>
      <option value="">{rotulo}…</option>
      {veiculos.map((v) => <option key={v.id} value={v.id}>{nome(v)}</option>)}
    </select>
  );
  const tm = (x: ResultadoTM | null, quem: string) =>
    x && <li>{quem} faz manobra 4+: {x.natural} ({x.sucesso ? "controlou" : `falhou, ${x.golpes} Golpe${x.golpes > 1 ? "s" : ""}`})</li>;

  return (
    <details className="bloco">
      <summary>💥 Colisão entre veículos</summary>
      <div className="mestre-linha">
        {escolha(a, setA, "Quem bate")}
        <Saldo valor={ta} mudar={setTa} />
      </div>
      <div className="mestre-linha">
        {escolha(b, setB, "Em quem")}
        <Saldo valor={tb} mudar={setTb} />
      </div>
      <button className="ficha-btn perigo" disabled={!va || !vb} onClick={bater}>💥 Bater! (aplica os Golpes)</button>
      {res && (
        <ul className="batida-res">
          <li>
            Duelo {res.c.duelo.atacante} × {res.c.duelo.alvo}:{" "}
            {{ venceu: `${res.de} acerta em cheio`, empate: "empate, os dois perdem o controle", perdeu: `${res.em} escapa` }[res.c.resultado]}
          </li>
          {res.c.dano > 0 && <li>Dano de Colisão: {res.c.dano}</li>}
          {tm(res.c.tmAtacante, res.de)}
          {tm(res.c.tmAlvo, res.em)}
          <li>
            <b>Depois das salvaguardas estruturais: {res.de} −{res.c.golpesAtacante}, {res.em} −{res.c.golpesAlvo}</b>
          </li>
        </ul>
      )}
    </details>
  );
}

// Ação de veículo em andamento (mostrada sob o veículo correspondente).
type Acao =
  | { vid: string; tipo: "estrutural"; natural: number; dados: number[] }
  | { vid: string; tipo: "sue"; natural: number; dados: number[] }
  | { vid: string; tipo: "tm"; res: ResultadoTM; dif: number; dados: number[] }
  | { vid: string; tipo: "colisao"; dados: number[]; total: number };

function novoId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `veh-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  }
}

export default function VeiculoView({ veiculos, setVeiculos, logar }: Props) {
  const [acao, setAcao] = useState<Acao | null>(null);
  const [tmDif, setTmDif] = useState(3);
  const [saldo, setSaldo] = useState(0);

  function editar(vid: string, patch: Partial<Veiculo>) {
    setVeiculos(veiculos.map((v) => (v.id === vid ? { ...v, ...patch } : v)));
  }
  function trocarPorte(vid: string, porte: Porte) {
    const p = PORTES[porte];
    editar(vid, { porte, golpesMax: p.golpes, golpesAtual: p.golpes });
  }
  /** Rola pelo veículo: mostra aqui e, para todos, na mesa e no histórico. */
  function rolarAcao(a: Acao, v: Veiculo) {
    setAcao(a);
    const quem = v.nome || "Veículo";
    if (a.tipo === "estrutural") {
      const ok = salvouEstrutural(a.natural, v.porte);
      logar({ icone: "🚗", dados: a.dados, desfecho: ok ? "sucesso" : "falha", texto: `${quem}: Salvaguarda Estrutural ${ok ? "evitou o Golpe" : "falhou"}` });
    } else if (a.tipo === "sue") {
      const r = resultadoSUE(a.natural);
      logar({ icone: "🚗", dados: a.dados, desfecho: r === "derrapa" ? "sucesso" : "falha", texto: `${quem}: ${{ explode: "explode!", colide: "capota e pega fogo", derrapa: "derrapa e para" }[r]}` });
    } else if (a.tipo === "tm") {
      logar({
        icone: "🚗", dados: a.dados, desfecho: a.res.sucesso ? "sucesso" : "falha",
        texto: `${quem}: manobra ${a.dif}+ ${a.res.sucesso ? "deu certo" : `falhou, ${a.res.golpes} Golpe${a.res.golpes > 1 ? "s" : ""}`}`,
      });
    } else logar({ icone: "🚗", dados: a.dados, desfecho: "neutro", texto: `${quem}: ${a.total} Golpe${a.total > 1 ? "s" : ""} de colisão` });
  }
  function sofrer(vid: string, n: number) {
    const v = veiculos.find((x) => x.id === vid);
    if (!v) return;
    editar(vid, { golpesAtual: Math.max(0, v.golpesAtual - n) });
  }

  return (
    <div className="veiculos">
      <div className="veiculos-topo">
        <h2>🚗 Veículos</h2>
        <button className="veh-add" onClick={() => setVeiculos([...veiculos, veiculoPadrao(novoId())])}>
          ➕ Adicionar
        </button>
      </div>

      {veiculos.length === 0 && (
        <p className="veh-vazio">Nenhum veículo. Adicione para rastrear Golpes, colisões e manobras.</p>
      )}

      {veiculos.map((v) => {
        const preset = PORTES[v.porte];
        const destruido = v.golpesAtual <= 0;
        const a = acao && acao.vid === v.id ? acao : null;
        return (
          <section key={v.id} className={`veh-card ${destruido ? "destruido" : ""}`}>
            <div className="veh-cab">
              <input
                className="veh-nome"
                value={v.nome}
                placeholder="Nome do veículo"
                onChange={(e) => editar(v.id, { nome: e.target.value })}
              />
              <button className="veh-remover" onClick={() => setVeiculos(veiculos.filter((x) => x.id !== v.id))}>
                🗑️
              </button>
            </div>

            <div className="veh-linha">
              <label className="veh-campo">
                <span>Porte</span>
                <select value={v.porte} onChange={(e) => trocarPorte(v.id, e.target.value as Porte)}>
                  {ORDEM_PORTE.map((p) => (
                    <option key={p} value={p}>
                      {PORTES[p].nome}
                    </option>
                  ))}
                </select>
              </label>
              <div className="veh-stats">
                <span>🛡️ Estrutural {preset.salvaguarda}+</span>
                <span>💥 Colisão {textoColisao(v.porte)}</span>
              </div>
            </div>

            <div className="veh-golpes">
              <span className="veh-golpes-rot">Golpes</span>
              <div className="veh-controle">
                <button onClick={() => sofrer(v.id, 1)}>−</button>
                <span className={`veh-valor ${destruido ? "zero" : ""}`}>
                  {v.golpesAtual}
                  <small>/{v.golpesMax}</small>
                </span>
                <button
                  onClick={() => editar(v.id, { golpesAtual: Math.min(v.golpesMax, v.golpesAtual + 1) })}
                >
                  +
                </button>
              </div>
              {destruido && <span className="veh-destruido-tag">🔥 Destruído</span>}
            </div>

            <div className="veh-acoes">
              <button onClick={() => rolarAcao({ vid: v.id, tipo: "estrutural", ...jogarDados(saldo) }, v)}>
                🛡️ Salvaguarda Estrutural
              </button>
              <button onClick={() => rolarAcao({ vid: v.id, tipo: "sue", ...jogarDados(saldo) }, v)}>
                🎲 SUE (último esforço)
              </button>
              <button
                onClick={() => {
                  const { dados, natural } = jogarDados(saldo);
                  rolarAcao({ vid: v.id, tipo: "tm", res: avaliarTM(natural, tmDif), dif: tmDif, dados }, v);
                }}
              >
                🔧 Teste de Manobra
              </button>
              <button onClick={() => rolarAcao({ vid: v.id, tipo: "colisao", ...rolarColisao(v.porte) }, v)}>
                💥 Dano de Colisão
              </button>
            </div>

            <div className="veh-tm-dif">
              <Saldo valor={saldo} mudar={setSaldo} />
              <span>Dificuldade da manobra:</span>
              <div className="veh-mini-stepper">
                <button onClick={() => setTmDif(Math.max(2, tmDif - 1))}>−</button>
                <b>{tmDif}+</b>
                <button onClick={() => setTmDif(Math.min(6, tmDif + 1))}>+</button>
              </div>
            </div>

            {a && (
              <div className="veh-resultado">
                {a.tipo === "estrutural" &&
                  (salvouEstrutural(a.natural, v.porte) ? (
                    <div className="veh-ok">🛡️ Rolou {a.natural} — Golpe evitado!</div>
                  ) : (
                    <div className="veh-falha">
                      🎲 Rolou {a.natural} — não salvou.
                      <button className="veh-aplicar" onClick={() => sofrer(v.id, 1)}>
                        💥 Sofrer 1 Golpe
                      </button>
                    </div>
                  ))}

                {a.tipo === "sue" && (
                  <div className={resultadoSUE(a.natural) === "derrapa" ? "veh-ok" : "veh-falha"}>
                    🎲 Rolou {a.natural} — {textoSUE(resultadoSUE(a.natural))}
                  </div>
                )}

                {a.tipo === "tm" &&
                  (a.res.sucesso ? (
                    <div className="veh-ok">🔧 Rolou {a.res.natural} (alvo {a.dif}+) — manobra bem-sucedida!</div>
                  ) : (
                    <div className="veh-falha">
                      🔧 Rolou {a.res.natural} (alvo {a.dif}+) — falha{a.res.critico ? " CRÍTICA" : ""}: veículo
                      sofre {a.res.golpes} Golpe{a.res.golpes > 1 ? "s" : ""}.
                      <button className="veh-aplicar" onClick={() => sofrer(v.id, a.res.golpes)}>
                        Aplicar (tente Salvaguarda Estrutural antes)
                      </button>
                    </div>
                  ))}

                {a.tipo === "colisao" && (
                  <div className="veh-ok">
                    💥 Dano de Colisão: {a.dados.join(" + ")} = <b>{a.total} Golpes</b> no alvo.
                  </div>
                )}
              </div>
            )}

            <textarea
              className="veh-notas"
              value={v.notas}
              placeholder="Modificações e notas (blindagem, estrepes, metralhadora, tunado…)"
              rows={2}
              onChange={(e) => editar(v.id, { notas: e.target.value })}
            />
          </section>
        );
      })}

      {veiculos.length > 1 && <Batida veiculos={veiculos} setVeiculos={setVeiculos} logar={logar} />}

      <p className="veh-ref">
        <b>Atacar veículo:</b> 3+ devagar · 4+ rápido · 5+ corpo a corpo. Karma não vale no Dano de Colisão, mas
        Dado Heroico e Dado de Poder valem (aplique manualmente re-rolando).
      </p>
    </div>
  );
}
