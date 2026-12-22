import { useState } from "react";
import { duelo, rolarUmDado } from "./ezd6";
import type { Ficha } from "./ficha";
import type { EntradaInfo } from "./obr";
import { useRolando } from "./useRolando";

interface Props {
  ficha: Ficha;
  atualizar: (patch: Partial<Ficha> | ((f: Ficha) => Partial<Ficha>)) => void;
  logar: (e: Pick<EntradaInfo, "icone" | "texto" | "dados" | "contra" | "desfecho">, id?: string) => void;
}

const rolar = (n: number) => Array.from({ length: n }, () => rolarUmDado());

/** Duelo (pág. 13): agarrões, perseguições e disputas. Vence o maior; Karma ajuda. */
export function Duelo({ ficha, atualizar, logar }: Props) {
  const [meus, setMeus] = useState(1);
  const [deles, setDeles] = useState(1);
  const [r, setR] = useState<{ id: string; a: number[]; b: number[]; karma: number } | null>(null);

  const [rolando, animar] = useRolando();
  const total = (x: { a: number[]; karma: number }) => Math.min(6, Math.max(...x.a) + x.karma);
  function mostrar(novo: { id: string; a: number[]; b: number[]; karma: number }) {
    const fim = duelo(total(novo), Math.max(...novo.b));
    setR(novo);
    logar(
      {
        icone: "🤼",
        dados: novo.a,
        contra: novo.b,
        desfecho: fim === "venceu" ? "sucesso" : fim === "perdeu" ? "falha" : "neutro",
        texto: `Duelo ${total(novo)} × ${Math.max(...novo.b)}: ${fim === "venceu" ? "venceu!" : fim === "perdeu" ? "perdeu" : "empate, a disputa continua"}`,
      },
      novo.id,
    );
  }
  const falta = r ? Math.max(...r.b) + 1 - total(r) : 0;
  const custo = r && Math.max(...r.a) !== 1 && falta > 0 && total(r) + falta <= 6 ? falta : null;

  return (
    <div className="extra">
      <h4>🤼 Duelo</h4>
      <small>Agarrões e disputas diretas: o maior dado vence.</small>
      <div className="extra-linha">
        Meus dados
        {[1, 2, 3].map((n) => (
          <button key={n} className={meus === n ? "ativo" : ""} onClick={() => setMeus(n)}>{n}</button>
        ))}
        Oponente
        {[1, 2, 3].map((n) => (
          <button key={n} className={deles === n ? "ativo" : ""} onClick={() => setDeles(n)}>{n}</button>
        ))}
      </div>
      <button className="ficha-btn" onClick={() => {
          const id = crypto.randomUUID();
          animar(id);
          mostrar({ id, a: rolar(meus), b: rolar(deles), karma: 0 });
        }}>
        🎲 Duelar
      </button>
      {r && rolando && <p>Rolando…</p>}
      {r && !rolando && (
        <p>
          Você <b>{total(r)}</b> × <b>{Math.max(...r.b)}</b> oponente —{" "}
          {{ venceu: "✅ você venceu!", perdeu: "❌ você perdeu", empate: "🤝 empate" }[duelo(total(r), Math.max(...r.b))]}
        </p>
      )}
      {r && !rolando && total(r) <= Math.max(...r.b) && r.karma === 0 && ficha.dadosHeroicos > 0 && (
        <button
          className="ficha-btn"
          onClick={() => {
            const a = r.a.slice();
            a[a.indexOf(Math.min(...a))] = rolarUmDado();
            atualizar((f) => ({ dadosHeroicos: f.dadosHeroicos - 1 }));
            animar(r.id);
            mostrar({ ...r, a });
          }}
        >
          ✨ Dado Heroico: rolar de novo
        </button>
      )}
      {r && !rolando && custo !== null && custo <= ficha.karma && (
        <button
          className="ficha-btn"
          onClick={() => {
            atualizar((f) => ({ karma: f.karma - custo }));
            mostrar({ ...r, karma: r.karma + custo });
          }}
        >
          💠 Gastar {custo} e vencer
        </button>
      )}
    </div>
  );
}

/** Granada (MD, pág. 52): quantos alvos, quem é atingido (4+, 2 Golpes) e o estilhaço. */
export function Granada({ ficha, atualizar, logar }: Props) {
  const [r, setR] = useState<{ id: string; max: number; alvos: { d: number; k: number }[]; estilhaco: number } | null>(null);
  const [rolando, animar] = useRolando();
  const acerta = (x: { d: number; k: number }) => x.d !== 1 && x.d + x.k >= 4;

  function mostrar(novo: NonNullable<typeof r>) {
    const n = novo.alvos.filter(acerta).length;
    setR(novo);
    logar(
      {
        icone: "💣",
        dados: novo.alvos.map((x) => x.d),
        contra: [novo.estilhaco],
        desfecho: n > 0 ? "sucesso" : "falha",
        texto: `Granada: ${n} de ${novo.alvos.length} atingidos (2 Golpes cada)${novo.estilhaco === 1 ? ". Estilhaço!" : ""}`,
      },
      novo.id,
    );
  }
  function lancar(dados: number) {
    const n = rolar(dados).reduce((a, b) => a + b, 0);
    const id = crypto.randomUUID();
    animar(id);
    mostrar({ id, max: dados * 6, alvos: rolar(n).map((d) => ({ d, k: 0 })), estilhaco: rolarUmDado() });
  }
  function gastar(custo: number, novo: NonNullable<typeof r>) {
    if (custo > ficha.karma) return;
    atualizar((f) => ({ karma: f.karma - custo }));
    mostrar(novo);
  }

  return (
    <div className="extra">
      <h4>💣 Granada</h4>
      <small>4+ atinge cada alvo com 2 Golpes. Sem crítico.</small>
      <div className="extra-linha">
        <button className="ficha-btn" onClick={() => lancar(1)}>Lançar (1D6 alvos)</button>
        <button className="ficha-btn" onClick={() => lancar(2)}>Em aglomeração (2D6)</button>
      </div>
      {r && rolando && <p>Rolando…</p>}
      {r && !rolando && (
        <>
          <div className="extra-linha">
            {r.alvos.map((x, i) => {
              const custo = 4 - x.d - x.k;
              const pode = !acerta(x) && x.d !== 1 && custo <= ficha.karma;
              return (
                <button
                  key={i}
                  className={acerta(x) ? "ativo" : ""}
                  disabled={!pode}
                  title={pode ? `Gastar ${custo} de Karma para acertar` : ""}
                  onClick={() => gastar(custo, { ...r, alvos: r.alvos.map((y, j) => (j === i ? { ...y, k: y.k + custo } : y)) })}
                >
                  {x.d + x.k}
                  {pode && <small> 💠{custo}</small>}
                </button>
              );
            })}
            {r.alvos.length < r.max && ficha.karma > 0 && (
              <button onClick={() => gastar(1, { ...r, alvos: [...r.alvos, { d: rolarUmDado(), k: 0 }] })}>+1 alvo 💠1</button>
            )}
          </div>
          {r.estilhaco === 1 && (
            <div className="aviso-caido">
              Estilhaço! Você ou o aliado mais próximo pode sofrer 1 Golpe (salvaguarda evasiva).
              {ficha.dadosHeroicos > 0 && (
                <button
                  onClick={() => {
                    atualizar((f) => ({ dadosHeroicos: f.dadosHeroicos - 1 }));
                    mostrar({ ...r, estilhaco: rolarUmDado() });
                  }}
                >
                  ✨ Re-rolar com Dado Heroico
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
