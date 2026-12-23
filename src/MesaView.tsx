import { useEffect, useRef, useState } from "react";
import { aoMudarFichas, aoMudarOutrosJogadores, criarFichaPronta, dentroDoOwlbear, meuId, obterOutrosJogadores, obterTodasFichas, quandoPronto, removerFicha, salvarFichaDe } from "./obr";
import type { FichaSalva } from "./obr";
import { FICHAS_PRONTAS } from "./prontas";
import { descansar, textoArmadura } from "./ficha";
import type { Ficha } from "./ficha";
import "./MesaView.css";

function BarraVida({ atual, max }: { atual: number; max: number }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (atual / max) * 100)) : 0;
  return (
    <div className="barra-vida" title={`Vida ${atual}/${max}`}>
      <div className="barra-preench" style={{ width: `${pct}%` }} />
      <span>
        {atual}/{max}
      </span>
    </div>
  );
}

export default function MesaView({ prontas }: { prontas: boolean }) {
  const [fichas, setFichas] = useState<FichaSalva[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [removendo, setRemovendo] = useState<string | null>(null); // 2º toque confirma
  const [jogadores, setJogadores] = useState<{ id: string; nome: string }[]>([]);
  const fichasRef = useRef(fichas);
  fichasRef.current = fichas;

  useEffect(() => {
    quandoPronto(() => {
      obterTodasFichas().then(setFichas);
      obterOutrosJogadores().then(setJogadores);
    });
    const cancelamentos = [aoMudarFichas(setFichas), aoMudarOutrosJogadores(setJogadores)];
    return () => cancelamentos.forEach((c) => c());
  }, []);

  /** Ajusta a ficha de um jogador (síncrono no ref, à prova de duplo-clique) e grava. */
  function ajustar(chave: string, mut: (f: Ficha) => Partial<Ficha>) {
    const item = fichasRef.current.find((x) => x.chave === chave);
    if (!item) return;
    const patch = mut(item.ficha);
    const nova = { ...item.ficha, ...patch };
    const novas = fichasRef.current.map((x) => (x.chave === chave ? { chave, ficha: nova } : x));
    fichasRef.current = novas;
    setFichas(novas);
    salvarFichaDe(chave, patch).then(
      () => setErro(null),
      (e: unknown) => {
        setErro(e instanceof Error ? e.message : "Não foi possível salvar na sala.");
        obterTodasFichas().then(setFichas); // volta a mostrar o que está valendo
      },
    );
  }

  /** Só uma ficha é oferecida por jogador: a última vale. */
  function retirarOfertas(id: string, menos?: string) {
    if (id) fichasRef.current.filter((f) => f.chave !== menos && f.ficha.entregueA === id)
      .forEach((f) => ajustar(f.chave, () => ({ entregueA: "" })));
  }
  function entregar(chave: string, id: string) {
    retirarOfertas(id, chave);
    // Se já tirei esta ficha desse jogador, a retirada deixa de valer.
    ajustar(chave, (f) => ({ entregueA: id, ...(f.tirarDe === id ? { tirarDe: "" } : {}) }));
  }
  const nomeDe = (id: string) =>
    id === meuId() ? "você" : jogadores.find((j) => j.id === id)?.nome ?? "jogador desconectado";

  /** Passa a ficha pronta a um jogador, reaproveitando a cópia que ainda não tem dono. */
  function usarPronta(nome: string, ficha: Partial<Ficha>, destino: string) {
    const id = destino === "sala" ? "" : destino;
    const copia = fichasRef.current.find((f) => f.ficha.pronta && f.ficha.nome === nome);
    if (copia) return entregar(copia.chave, id);
    criarFichaPronta({ ...ficha, entregueA: id }).then(
      () => {
        setErro(null);
        // A recém-criada também está oferecida a ele: só as outras saem.
        fichasRef.current.filter((f) => id && f.ficha.entregueA === id && f.ficha.nome !== nome)
          .forEach((f) => ajustar(f.chave, () => ({ entregueA: "" })));
      },
      (e: unknown) => setErro(e instanceof Error ? e.message : "Não foi possível salvar na sala."),
    );
  }

  const comNome = fichas.filter((f) => f.ficha.nome.trim() || f.ficha.especie.trim());

  return (
    <div className="mesa">
      {prontas && dentroDoOwlbear && (
        <>
          <p className="mesa-dica">Fichas prontas</p>
          {FICHAS_PRONTAS.map((pronta) => (
            <select key={pronta.nome} value="" aria-label={`Ficha pronta ${pronta.nome}`}
              onChange={(e) => usarPronta(pronta.nome, pronta.ficha, e.target.value)}>
              <option value="">{pronta.nome}: passar para…</option>
              <option value="sala">Só guardar na sala</option>
              {jogadores.map((j) => <option key={j.id} value={j.id}>{j.nome}</option>)}
            </select>
          ))}
        </>
      )}
      <p className="mesa-dica">Personagens nesta sala</p>
      {erro && <div className="aviso-erro">⚠️ {erro}</div>}
      {comNome.length === 0 && (
        <p className="vazio">Nenhuma ficha preenchida ainda. Peça aos jogadores para abrir a aba Ficha.</p>
      )}
      {comNome.map((f) => {
        const p = f.ficha;
        const c = f.chave;
        return (
          <div key={c} className="jogador-card">
            <div className="jogador-cab">
              <strong>
                {p.vidaAtual <= 0 && "☠️ "}
                {p.nome || "Sem nome"}
              </strong>
              <span className="jogador-sub">{[p.especie, p.trilha].filter(Boolean).join(" · ")}</span>
            </div>

            <div className="jogador-mec">
              <div className="jm-item vida">
                <span className="jm-rot">❤️ Vida</span>
                <BarraVida atual={p.vidaAtual} max={p.vidaMax} />
                <div className="jm-botoes">
                  <button
                    onClick={() => ajustar(c, (f) => ({ vidaAtual: Math.max(0, f.vidaAtual - 1) }))}
                  >
                    − Golpe
                  </button>
                  <button
                    onClick={() =>
                      ajustar(c, (f) => ({ vidaAtual: Math.min(f.vidaMax, f.vidaAtual + 1) }))
                    }
                  >
                    + Cura
                  </button>
                </div>
              </div>

              <div className="jm-item">
                <span className="jm-rot">💠 Karma</span>
                <b>{p.karma}</b>
                <div className="jm-botoes">
                  <button onClick={() => ajustar(c, (f) => ({ karma: Math.max(0, f.karma - 1) }))}>
                    −
                  </button>
                  <button onClick={() => ajustar(c, (f) => ({ karma: f.karma + 1 }))}>+</button>
                </div>
              </div>

              <div className="jm-item">
                <span className="jm-rot">✨ Dados Heroicos</span>
                <b>{p.dadosHeroicos}</b>
                <div className="jm-botoes">
                  <button
                    onClick={() =>
                      ajustar(c, (f) => ({ dadosHeroicos: Math.max(0, f.dadosHeroicos - 1) }))
                    }
                  >
                    −
                  </button>
                  <button onClick={() => ajustar(c, (f) => ({ dadosHeroicos: f.dadosHeroicos + 1 }))}>
                    +
                  </button>
                </div>
              </div>

              <div className="jm-item">
                <span className="jm-rot">🛡️ Armadura</span>
                <b>{textoArmadura(p.armadura)}</b>
              </div>
            </div>

            <button
              className="descanso-btn"
              onClick={() => ajustar(c, descansar)}
              disabled={p.vidaAtual >= p.vidaMax}
            >
              🌙 Descanso de uma noite (+1 Golpe)
            </button>

            {(p.armas || p.inclinacoes || p.aspectos) && (
              <div className="jogador-notas">
                {p.armas && (
                  <div>
                    <span className="jn-rot">Armas:</span> {p.armas}
                  </div>
                )}
                {p.inclinacoes && (
                  <div>
                    <span className="jn-rot">Inclinações:</span> {p.inclinacoes}
                  </div>
                )}
                {p.aspectos && (
                  <div>
                    <span className="jn-rot">Aspectos:</span> {p.aspectos}
                  </div>
                )}
              </div>
            )}

            {p.jogadorId ? (
              <div className="jogador-notas">
                🎮 Com {nomeDe(p.jogadorId)}{" "}
                <button onClick={() => ajustar(c, (f) => ({ tirarDe: f.jogadorId, jogadorId: "", pronta: true }))}>
                  Tirar a ficha
                </button>
              </div>
            ) : (jogadores.length > 0 || p.entregueA) && (
              <select
                aria-label={`Entregar ${p.nome} a um jogador`}
                value={p.entregueA}
                onChange={(e) => entregar(c, e.target.value)}
              >
                <option value="">{p.entregueA ? "Cancelar entrega" : "🎁 Entregar a um jogador…"}</option>
                {p.entregueA && !jogadores.some((j) => j.id === p.entregueA) && (
                  <option value={p.entregueA}>⏳ aguardando jogador desconectado</option>
                )}
                {jogadores.map((j) => <option key={j.id} value={j.id}>{j.nome}</option>)}
              </select>
            )}

            <button
              className="remover-ficha"
              onClick={() => {
                if (removendo !== c) return setRemovendo(c);
                setRemovendo(null);
                removerFicha(c).catch(() => setErro("Não foi possível remover a ficha."));
              }}
              onBlur={() => setRemovendo(null)}
            >
              {removendo === c
                ? "Toque de novo para apagar esta ficha da sala"
                : "🗑️ Remover ficha da sala"}
            </button>
          </div>
        );
      })}
    </div>
  );
}
