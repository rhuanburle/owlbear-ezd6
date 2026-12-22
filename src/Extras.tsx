import { useState } from "react";
import { efeitos } from "./catalogo";
import { duelo, indiceQueVale, jogarDados, livreNaRodada, rolarUmDado } from "./ezd6";
import type { Rodada } from "./ezd6";
import type { Ficha } from "./ficha";
import type { EntradaInfo } from "./obr";
import { useRolando } from "./useRolando";

interface Props {
  ficha: Ficha;
  atualizar: (patch: Partial<Ficha> | ((f: Ficha) => Partial<Ficha>)) => void;
  logar: (e: Pick<EntradaInfo, "icone" | "texto" | "dados" | "contra" | "desfecho">, id?: string) => void;
}

const rolar = (n: number) => Array.from({ length: n }, () => rolarUmDado());

interface Disputa {
  id: string;
  a: number[];
  b: number[];
  /** Com Estorvo vale o menor dado. */
  estorvoA: boolean;
  estorvoB: boolean;
  karma: number;
  poder: number;
  karmaGanho?: boolean;
}

/** Quantos dados de cada lado; o negativo é Estorvo. */
const LADOS = [
  { saldo: -1, nome: "Estorvo" },
  { saldo: 0, nome: "1" },
  { saldo: 1, nome: "2" },
  { saldo: 2, nome: "3" },
];

/** Duelo (págs. 13 e 55): agarrões, perseguições e disputas, com Trunfos e Estorvos. Vence o maior; Karma ajuda. */
export function Duelo({ ficha, atualizar, logar, cenario, emCombate, rodada }: Props & { cenario: boolean; emCombate: boolean; rodada: Rodada }) {
  const [meus, setMeus] = useState(0);
  const [deles, setDeles] = useState(0);
  const [r, setR] = useState<Disputa | null>(null);
  const [rolando, animar] = useRolando();
  const porFalha = efeitos(ficha).karmaPorFalha;

  const natural = (x: Disputa) => x.a[indiceQueVale(x.a, x.estorvoA, x.poder)];
  const total = (x: Disputa) => Math.min(6, natural(x) + x.karma);
  const dele = (x: Disputa) => x.b[indiceQueVale(x.b, x.estorvoB)];
  function mostrar(novo: Disputa) {
    const fim = duelo(total(novo), dele(novo));
    setR(novo);
    logar(
      {
        icone: "🤼",
        dados: novo.a,
        contra: novo.b,
        desfecho: fim === "venceu" ? "sucesso" : fim === "perdeu" ? "falha" : "neutro",
        texto: `Duelo ${total(novo)} × ${dele(novo)}: ${fim === "venceu" ? "venceu!" : fim === "perdeu" ? "perdeu" : "empate, a disputa continua"}`,
      },
      novo.id,
    );
  }
  const aberto = r && !rolando && !r.karmaGanho && total(r) <= dele(r) ? r : null;
  const falta = aberto ? dele(aberto) + 1 - total(aberto) : 0;
  const custo = aberto && natural(aberto) !== 1 && total(aberto) + falta <= 6 ? falta : null;
  const escolha = (valor: number, mudar: (n: number) => void) => LADOS.map((l) => (
    <button key={l.saldo} className={valor === l.saldo ? "ativo" : ""} onClick={() => mudar(l.saldo)}>{l.nome}</button>
  ));

  return (
    <div className="extra">
      <h4>🤼 Duelo</h4>
      <small>Agarrões e disputas diretas: vence o maior. Mais dados é Trunfo; com Estorvo, vale o menor de 2.</small>
      <div className="extra-linha">Meus dados {escolha(meus, setMeus)}</div>
      <div className="extra-linha">Oponente {escolha(deles, setDeles)}</div>
      <button className="ficha-btn" onClick={() => {
          const id = crypto.randomUUID();
          animar(id);
          mostrar({ id, a: jogarDados(meus).dados, b: jogarDados(deles).dados, estorvoA: meus < 0, estorvoB: deles < 0, karma: 0, poder: 0 });
        }}>
        🎲 Duelar
      </button>
      {r && rolando && <p>Rolando…</p>}
      {r && !rolando && (
        <p>
          Você <b>{total(r)}</b> × <b>{dele(r)}</b> oponente —{" "}
          {{ venceu: "✅ você venceu!", perdeu: "❌ você perdeu", empate: "🤝 empate" }[duelo(total(r), dele(r))]}
          {r.karmaGanho && ` · +${porFalha} Karma`}
        </p>
      )}
      {aberto && aberto.karma === 0 && ficha.dadosHeroicos > 0 && (
        <button
          className="ficha-btn"
          onClick={() => {
            const a = aberto.a.slice();
            a[a.indexOf(Math.min(...a))] = rolarUmDado();
            atualizar((f) => ({ dadosHeroicos: f.dadosHeroicos - 1 }));
            animar(aberto.id);
            mostrar({ ...aberto, a });
          }}
        >
          ✨ Dado Heroico: rolar de novo
        </button>
      )}
      {aberto && cenario && ficha.dadosPoder > 0 && (
        <button
          className="ficha-btn"
          onClick={() => {
            atualizar((f) => ({ dadosPoder: f.dadosPoder - 1 }));
            animar(aberto.id);
            mostrar({ ...aberto, a: [...aberto.a, rolarUmDado()], poder: aberto.poder + 1 });
          }}
        >
          🔋 Dado de Poder: +1 dado
        </button>
      )}
      {aberto && custo !== null && custo <= ficha.karma && (
        <button
          className="ficha-btn"
          onClick={() => {
            atualizar((f) => ({ karma: f.karma - custo }));
            mostrar({ ...aberto, karma: aberto.karma + custo });
          }}
        >
          💠 Gastar {custo} e vencer
        </button>
      )}
      {aberto && total(aberto) < dele(aberto) && livreNaRodada(ficha.karmaRodada, emCombate, rodada) && (
        <button
          className="ficha-btn"
          onClick={() => {
            atualizar((f) => ({ karma: f.karma + porFalha, ...(emCombate ? { karmaRodada: rodada.id } : {}) }));
            setR({ ...aberto, karmaGanho: true });
          }}
        >
          😅 Aceitar a derrota: +{porFalha} Karma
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
