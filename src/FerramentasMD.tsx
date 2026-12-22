import { useState } from "react";
import { rolarUmDado } from "./ezd6";
import type { EntradaInfo } from "./obr";

interface Props {
  /** Mostra para todos, na mesa e no histórico. */
  logar: (e: Pick<EntradaInfo, "icone" | "texto" | "dados" | "desfecho">, id?: string) => void;
}

/**
 * Desafio com Conjunto de Dados (Mundo Devastado, pág. 102): o mestre monta um
 * pool de 3–6 dados de dificuldade. Qualquer 1 é removido na hora (se saírem só
 * 1s, o desafio degrada). Os jogadores rolam e, a cada dado que iguale/supere um
 * dado de dificuldade, o mestre clica para removê-lo. Sem dados = desafio vencido.
 */
export function DesafioDados({ logar }: Props) {
  const [id, setId] = useState("");
  const [qtd, setQtd] = useState(4);
  const [pool, setPool] = useState<{ valor: number; fora: boolean }[] | null>(null);
  const [degradado, setDegradado] = useState(false);

  function montar() {
    const dados = Array.from({ length: qtd }, () => rolarUmDado());
    setDegradado(dados.every((d) => d === 1));
    const novo = crypto.randomUUID();
    setId(novo);
    mostrar(novo, dados.map((v) => ({ valor: v, fora: v === 1 }))); // 1s já saem
  }
  function alternar(i: number) {
    if (pool) mostrar(id, pool.map((d, j) => (j === i ? { ...d, fora: !d.fora } : d)));
  }
  function mostrar(qual: string, p: { valor: number; fora: boolean }[]) {
    setPool(p);
    const faltam = p.filter((d) => !d.fora).map((d) => d.valor);
    logar({
      icone: "🧩", dados: p.map((d) => d.valor), desfecho: faltam.length > 0 ? "neutro" : "sucesso",
      texto: faltam.length > 0 ? `Desafio: falta superar ${faltam.join(", ")}` : "Desafio superado!",
    }, qual);
  }

  const restantes = pool ? pool.filter((d) => !d.fora).length : 0;
  const vencido = pool !== null && restantes === 0;

  return (
    <section className="desafio-dados">
      <label>🧩 Desafio com Conjunto de Dados (mestre)</label>
      <div className="desafio-montar">
        <div className="mini-stepper">
          <button onClick={() => setQtd(Math.max(3, qtd - 1))}>−</button>
          <b>{qtd}</b>
          <button onClick={() => setQtd(Math.min(6, qtd + 1))}>+</button>
        </div>
        <button className="ficha-btn" onClick={montar}>
          🎲 Montar desafio
        </button>
      </div>
      {pool && (
        <>
          <div className="desafio-pool">
            {pool.map((d, i) => (
              <button
                key={i}
                className={`desafio-dado ${d.fora ? "fora" : ""}`}
                onClick={() => alternar(i)}
                title={d.fora ? "Superado (clique para voltar)" : "Clique quando os jogadores superarem"}
              >
                {d.valor}
              </button>
            ))}
          </div>
          {degradado ? (
            <small className="combate-dica">Só saíram 1s — o desafio degrada e não exige esforço.</small>
          ) : vencido ? (
            <div className="desafio-vencido">✅ Desafio superado!</div>
          ) : (
            <small className="combate-dica">
              Faltam {restantes} dado{restantes > 1 ? "s" : ""}. Karma não vale aqui; Dado Heroico/Poder sim.
            </small>
          )}
        </>
      )}
    </section>
  );
}

/**
 * Dados de Vilania (Mundo Devastado, pág. 107): recurso do mestre para PNJs/vilões
 * especiais (1–3). Apenas 1 por teste, substituindo um dado rolado — exatamente
 * como o Dado Heroico. Estado local/efêmero do mestre.
 */
export function DadosVilania({ logar }: Props) {
  const [dados, setDados] = useState(0);
  const [ultimo, setUltimo] = useState<number | null>(null);
  return (
    <section className="desafio-dados vilania">
      <label>😈 Dados de Vilania (mestre)</label>
      <div className="desafio-montar">
        <div className="mini-stepper">
          <button onClick={() => setDados(Math.max(0, dados - 1))}>−</button>
          <b>{dados}</b>
          <button onClick={() => setDados(Math.min(3, dados + 1))}>+</button>
        </div>
        <button
          className="ficha-btn"
          disabled={dados <= 0}
          onClick={() => {
            const d = rolarUmDado();
            setUltimo(d);
            logar({ icone: "👹", dados: [d], desfecho: "neutro", texto: "Dado de Vilania: troca um dado do vilão" });
            setDados(dados - 1);
          }}
        >
          🎲 Usar (substitui 1 dado)
        </button>
      </div>
      {ultimo !== null && (
        <div className="vilania-res">
          Saiu <b>{ultimo}</b> — substitua um dado da jogada do PNJ por este.
        </div>
      )}
      <small className="combate-dica">Só para vilões especiais (1 a 3). 1 por teste, como o Dado Heroico do vilão.</small>
    </section>
  );
}

