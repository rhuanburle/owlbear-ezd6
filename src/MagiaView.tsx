import { useEffect, useRef, useState } from "react";
import { rolarUmDado } from "./ezd6";
import {
  avaliarConjuracao,
  avaliarMilagre,
  rolarDadosMagia,
  rolarPergaminho,
  textoConjuracao,
  textoMilagre,
} from "./magia";
import type { NivelPoder } from "./magia";
import type { Ficha } from "./ficha";
import { disponivel, marcarUso } from "./sessao";
import "./MagiaView.css";

interface Props {
  ficha: Ficha;
  atualizar: (patch: Partial<Ficha> | ((f: Ficha) => Partial<Ficha>)) => void;
  logar: (m: {
    id: string;
    modo: "feitico" | "pergaminho" | "milagre";
    dados: number[];
    oposicao: number[];
    texto: string;
    desfecho: "sucesso" | "falha" | "critico" | "pendente";
  }) => void;
  /** Cenário "Mundo Devastado" ligado: re-tematiza a magia como Poderes Psíquicos (mesma mecânica). */
  cenario?: boolean;
}

const OFERENDA = { id: "oferenda", escopo: "dia" as const };
const SEM_RODADA = { id: 0, numero: 1 }; // a oferenda é por dia: a rodada não importa

type Modo = "feitico" | "pergaminho" | "milagre";
interface Resultado {
  dados: number[]; // dados do conjurador/devoto (vazio: só a oposição foi revelada)
  oposicao: number[]; // resistência (feitiço/pergaminho) ou indiferença (milagre)
  refluxo: boolean;
}

// Rótulos por cenário. A MECÂNICA é idêntica; só mudam os textos: no Mundo
// Devastado a "mágika" é substituída por poderes psíquicos que operam sob o
// miasma (pág. 2 e 103 do suplemento).
const MODOS_BASE: { id: Modo; nome: string }[] = [
  { id: "feitico", nome: "🔮 Feitiço" },
  { id: "pergaminho", nome: "📜 Pergaminho" },
  { id: "milagre", nome: "🙏 Milagre" },
];
const MODOS_MD: { id: Modo; nome: string }[] = [
  { id: "feitico", nome: "🧠 Poder Psíquico" },
  { id: "pergaminho", nome: "🔋 Item Miasmático" },
  { id: "milagre", nome: "🙏 Surto Psíquico" },
];

/**
 * A oposição é revelada ANTES de escolher quantos dados rolar (pág. 14). Falta
 * rolar, exceto se a resistência for 1: aí o feitiço é instantâneo.
 */
function aguardandoNp(r: Resultado, modo: Modo): boolean {
  return r.dados.length === 0 && (modo === "milagre" || Math.max(...r.oposicao) > 1);
}

export default function MagiaView({ ficha, atualizar, logar, cenario = false }: Props) {
  const MODOS = cenario ? MODOS_MD : MODOS_BASE;
  const [modo, setModo] = useState<Modo>("feitico");
  const [oposicaoDados, setOposicaoDados] = useState(1); // resistência ou indiferença
  const [alvos, setAlvos] = useState(1);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const resultadoRef = useRef(resultado);
  resultadoRef.current = resultado;
  const idRef = useRef(""); // id do lançamento atual (mantido nas atualizações)

  function definirResultado(r: Resultado | null) {
    resultadoRef.current = r;
    setResultado(r);
  }

  // Registra no histórico compartilhado sempre que o resultado muda (mesma id => atualiza).
  useEffect(() => {
    if (!resultado) return;
    let texto = "";
    let desfecho: "sucesso" | "falha" | "critico" | "pendente";
    if (aguardandoNp(resultado, modo)) {
      texto = "Escolhendo quantos dados rolar…";
      desfecho = "pendente";
    } else if (modo === "milagre") {
      const a = avaliarMilagre(resultado.dados, resultado.oposicao);
      texto = textoMilagre(a);
      desfecho = a.desfecho === "falha" ? "falha" : a.desfecho === "dissipado" ? "critico" : "sucesso";
    } else {
      const a = avaliarConjuracao(resultado.dados, resultado.oposicao, resultado.refluxo);
      texto = textoConjuracao(a);
      desfecho = a.desfecho === "falha" ? "falha" : a.desfecho === "falha-1" ? "critico" : "sucesso";
    }
    logar({ id: idRef.current, modo, dados: resultado.dados, oposicao: resultado.oposicao, texto, desfecho });
  }, [resultado, modo]);

  const ehMilagre = modo === "milagre";
  const ehPergaminho = modo === "pergaminho";
  const rotuloOposicao = ehMilagre ? "Indiferença" : "Resistência";
  const usaAlvos = !ehMilagre;
  const oposicaoTotal = oposicaoDados + (usaAlvos ? alvos - 1 : 0);

  /** Passo 1: revela a oposição (o pergaminho tem NP fixo, então já rola tudo). */
  function revelar() {
    idRef.current = crypto.randomUUID();
    if (ficha.ancorado && !ehMilagre) atualizar({ ancorado: false }); // outro feitiço quebra a âncora
    const dados = ehPergaminho ? rolarPergaminho() : [];
    definirResultado({ dados, oposicao: rolarDadosMagia(oposicaoTotal), refluxo: false });
  }

  /** Passo 2: escolhe 1, 2 ou 3 dados sabendo o que precisa superar. */
  function lancar(np: NivelPoder) {
    const r = resultadoRef.current;
    if (!r || !aguardandoNp(r, modo)) return;
    definirResultado({ ...r, dados: rolarDadosMagia(np) });
  }

  function aceitarRefluxo() {
    const r = resultadoRef.current;
    if (!r || r.refluxo) return;
    const av = avaliarConjuracao(r.dados, r.oposicao, false);
    if (av.desfecho !== "falha-1") return;
    atualizar((f) => ({ vidaAtual: Math.max(0, f.vidaAtual - av.golpesRefluxo) }));
    definirResultado({ ...r, refluxo: true });
  }

  function oferenda() {
    // Devoção: re-rola todos os dados do milagre, 1×/dia, com aval do IC.
    const r = resultadoRef.current;
    if (!r || !disponivel(ficha, OFERENDA, false, SEM_RODADA)) return;
    atualizar((f) => ({ usos: marcarUso(f, OFERENDA, false, SEM_RODADA) }));
    definirResultado({ ...r, dados: rolarDadosMagia(r.dados.length), refluxo: false });
  }

  function heroicoReroll(indice: number) {
    const r = resultadoRef.current;
    if (!r || ficha.dadosHeroicos <= 0 || ehPergaminho) return;
    atualizar((f) => ({ dadosHeroicos: Math.max(0, f.dadosHeroicos - 1) }));
    const dados = r.dados.slice();
    dados[indice] = rolarUmDado();
    definirResultado({ ...r, dados, refluxo: false });
  }

  const escolhendo = !!resultado && aguardandoNp(resultado, modo);
  const av = resultado && !escolhendo && !ehMilagre ? avaliarConjuracao(resultado.dados, resultado.oposicao, resultado.refluxo) : null;
  const avM = resultado && !escolhendo && ehMilagre ? avaliarMilagre(resultado.dados, resultado.oposicao) : null;
  const maiorOposicao = resultado ? Math.max(...resultado.oposicao) : 0;
  const maiorMeu = av?.maiorNp ?? avM?.maiorDado ?? 0;
  const desfecho = av?.desfecho ?? avM?.desfecho ?? "";
  const classe = escolhendo ? "" : desfecho === "falha" ? "mag-falha" : desfecho.startsWith("falha") || desfecho === "dissipado" ? "mag-aviso" : "mag-sucesso";
  const texto = av ? textoConjuracao(av) : avM ? textoMilagre(avM) : "";
  const tapavel = ficha.dadosHeroicos > 0 && !ehPergaminho;

  return (
    <div className="magia">
      <div className="modo-botoes">
        {MODOS.map((m) => (
          <button
            key={m.id}
            className={modo === m.id ? "ativo" : ""}
            onClick={() => {
              setModo(m.id);
              definirResultado(null);
            }}
          >
            {m.nome}
          </button>
        ))}
      </div>

      <p className="magia-dica">
        {ehMilagre
          ? cenario
            ? "Surto Psíquico: o maior dado precisa alcançar a maior Indiferença. Qualquer 1 dissipa. Karma não; Dado Heroico sim."
            : "Milagre: o maior dado precisa alcançar a maior Indiferença. Qualquer 1 dissipa. Karma não; Dado Heroico sim."
          : ehPergaminho
            ? cenario
              ? "Item Miasmático: NP fixo 2D6 (re-rola 1s), consumido no uso. Sem Sobrecarga."
              : "Pergaminho: NP fixo 2D6 (re-rola 1s), consumido no uso. Sem Refluxo."
            : cenario
              ? "Poder Psíquico: o maior do NP precisa alcançar a maior Resistência ao Miasma. Karma não; Dado Heroico sim."
              : "Feitiço: o maior do NP precisa alcançar a maior Resistência. Karma não; Dado Heroico sim."}
      </p>

      <div className="magia-controles">
        <div className="magia-steppers">
          <div className="magia-campo">
            <span>{rotuloOposicao} (dados)</span>
            <div className="mini-stepper">
              <button onClick={() => setOposicaoDados(Math.max(1, oposicaoDados - 1))}>−</button>
              <b>{oposicaoDados}</b>
              <button onClick={() => setOposicaoDados(Math.min(6, oposicaoDados + 1))}>+</button>
            </div>
          </div>
          {usaAlvos && (
            <div className="magia-campo">
              <span>Alvos</span>
              <div className="mini-stepper">
                <button onClick={() => setAlvos(Math.max(1, alvos - 1))}>−</button>
                <b>{alvos}</b>
                <button onClick={() => setAlvos(Math.min(6, alvos + 1))}>+</button>
              </div>
            </div>
          )}
        </div>
        {usaAlvos && alvos > 1 && (
          <small className="magia-nota">
            {alvos} alvos → {oposicaoTotal} dados de resistência (coletivo: todos ou nenhum).
          </small>
        )}
      </div>

      <button className={`conjurar ${ehMilagre ? "milagre" : ""}`} disabled={escolhendo} onClick={revelar}>
        {ehMilagre
          ? cenario
            ? "🙏 FORÇAR SURTO"
            : "🙏 CLAMAR MILAGRE"
          : ehPergaminho
            ? cenario
              ? "🔋 USAR ITEM"
              : "📜 USAR PERGAMINHO"
            : cenario
              ? "🧠 MANIFESTAR"
              : "🔮 CONJURAR"}
      </button>

      {resultado && (
        <section className={`magia-res ${classe}`}>
          <div className="mag-linha">
            <span className="mag-rot">{rotuloOposicao}</span>
            <div className="mag-dados">
              {resultado.oposicao.map((d, i) => (
                <b key={i} className={d === maiorOposicao ? "alto" : ""}>
                  {d}
                </b>
              ))}
            </div>
          </div>

          {escolhendo && (
            <div className="magia-campo">
              <span>
                Você precisa de {maiorOposicao}+. {ehMilagre ? "Urgência" : "Nível de Poder"}: quantos dados?
              </span>
              <div className="np-botoes">
                {([1, 2, 3] as NivelPoder[]).map((n) => (
                  <button key={n} onClick={() => lancar(n)}>
                    {n}D6
                  </button>
                ))}
              </div>
              <small className="magia-nota">Mais dados: mais chance de superar, mas também de sair 1.</small>
            </div>
          )}

          {resultado.dados.length > 0 && <div className="mag-linha">
            <span className="mag-rot">{ehMilagre ? (cenario ? "Seu surto" : "Sua prece") : "Seu NP"}</span>
            <div className="mag-dados">
              {resultado.dados.map((d, i) => (
                <button
                  key={i}
                  className={`np-dado ${d === maiorMeu ? "alto" : ""} ${d === 1 ? "um" : ""}`}
                  disabled={!tapavel}
                  onClick={() => heroicoReroll(i)}
                  title={tapavel ? "Re-rolar com Dado Heroico" : ""}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>}

          {tapavel && resultado.dados.length > 0 && (
            <div className="mag-hint">✨ Toque um dado seu para re-rolar (Dado Heroico: {ficha.dadosHeroicos})</div>
          )}

          <div className="mag-desfecho">{texto}</div>

          {av?.desfecho === "falha-1" && (
            <button className="refluxo-btn" onClick={aceitarRefluxo}>
              🩸 {cenario ? "Sobrecarga de Miasma" : "Refluxo Arcano"} — sacrificar {av.golpesRefluxo}{" "}
              Golpe{av.golpesRefluxo > 1 ? "s" : ""}
            </button>
          )}
          {av && (desfecho === "sucesso" || desfecho === "sucesso-refluxo" || desfecho === "instantanea") && !ficha.ancorado && (
            <button className="oferenda-btn" onClick={() => atualizar({ ancorado: true })}>
              ⚓ Ancorar (manter ativo até sofrer um Golpe)
            </button>
          )}
          {avM?.desfecho === "dissipado" && disponivel(ficha, OFERENDA, false, SEM_RODADA) && (
            <button className="oferenda-btn" onClick={oferenda}>
              🎁 Oferenda — re-rolar tudo (1×/dia, com aval do IC)
            </button>
          )}
        </section>
      )}
    </div>
  );
}
