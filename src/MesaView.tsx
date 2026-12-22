import { useEffect, useRef, useState } from "react";
import { aoMudarFichas, obterTodasFichas, quandoPronto, removerFicha, salvarFichaDe } from "./obr";
import type { FichaSalva } from "./obr";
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

export default function MesaView() {
  const [fichas, setFichas] = useState<FichaSalva[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [removendo, setRemovendo] = useState<string | null>(null); // 2º toque confirma
  const fichasRef = useRef(fichas);
  fichasRef.current = fichas;

  useEffect(() => {
    quandoPronto(() => {
      obterTodasFichas().then(setFichas);
    });
    return aoMudarFichas(setFichas);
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

  const comNome = fichas.filter((f) => f.ficha.nome.trim() || f.ficha.especie.trim());

  return (
    <div className="mesa">
      <p className="mesa-dica">Fichas dos jogadores nesta sala. Você pode ajustar como mestre.</p>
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
