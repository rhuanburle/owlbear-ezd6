import { useEffect, useRef, useState } from "react";
import { efeitos, temOpcao } from "./catalogo";
import { livreNaRodada, rolarUmDado } from "./ezd6";
import type { Rodada } from "./ezd6";
import {
  avaliarConjuracao,
  avaliarMilagre,
  rolarDadosMagia,
  rolarNao1,
  rolarPergaminho,
  textoConjuracao,
  textoMilagre,
} from "./magia";
import type { NivelPoder } from "./magia";
import type { Ficha } from "./ficha";
import { disponivel, marcarUso } from "./sessao";
import { useRolando } from "./useRolando";
import "./MagiaView.css";

interface Props {
  ficha: Ficha;
  atualizar: (patch: Partial<Ficha> | ((f: Ficha) => Partial<Ficha>)) => void;
  logar: (m: {
    id: string;
    modo: "feitico" | "pergaminho" | "milagre";
    dados: number[];
    oposicao: number[];
    rerolado?: number;
    texto: string;
    desfecho: "sucesso" | "falha" | "critico" | "pendente";
  }) => void;
  /** Cenário "Mundo Devastado" ligado: re-tematiza a magia como Poderes Psíquicos (mesma mecânica). */
  cenario?: boolean;
  emCombate: boolean;
  rodada: Rodada;
}

const OFERENDA = { id: "oferenda", escopo: "dia" as const };
const MILAGRE = { id: "milagre", escopo: "cena" as const };
const SEM_RODADA = { id: 0, numero: 1 }; // a oferenda é por dia: a rodada não importa

type Modo = "feitico" | "pergaminho" | "milagre";
interface Resultado {
  dados: number[]; // dados do conjurador/devoto (vazio: só a oposição foi revelada)
  oposicao: number[]; // resistência (feitiço/pergaminho) ou indiferença (milagre)
  refluxo: boolean;
  /** Dado que acabou de ser jogado de novo (para rolar na mesa). */
  rerolado?: number;
  /** Já recebeu o Karma da falha: a jogada acabou. */
  karmaGanho?: boolean;
  /** O que o Refluxo do Destruidor causou. */
  efeito?: string;
}

// Refluxo do Destruidor (pág. 35), resumido.
const REFLUXO_DESTRUIDOR = [
  "uma cicatriz horrenda", "olhos incomuns (você escolhe)", "cabelo de cor sobrenatural (você escolhe)",
  "perdeu 1 Karma", "perdeu todo o Karma", "a energia escapa: destrói um inimigo perto ou causa um efeito estranho",
];

// Rótulos por cenário. A MECÂNICA é idêntica; só mudam os textos: no Mundo
// Devastado a "mágika" é substituída por poderes psíquicos que operam sob o
// miasma (pág. 2 e 103 do suplemento).
// O suplemento não tem milagres; o cristal de miasma faz o papel do pergaminho (pág. 116).
const MODOS_BASE: { id: Modo; nome: string }[] = [
  { id: "feitico", nome: "🔮 Feitiço" },
  { id: "pergaminho", nome: "📜 Pergaminho" },
  { id: "milagre", nome: "🙏 Milagre" },
];
const MODOS_MD: { id: Modo; nome: string }[] = [
  { id: "feitico", nome: "🧠 Poder Psíquico" },
  { id: "pergaminho", nome: "💎 Cristal de Miasma" },
];

/**
 * A oposição é revelada ANTES de escolher quantos dados rolar (pág. 14). Falta
 * rolar, exceto se a resistência for 1: aí o feitiço é instantâneo.
 */
function aguardandoNp(r: Resultado, modo: Modo): boolean {
  return r.dados.length === 0 && (modo === "milagre" || Math.max(...r.oposicao) > 1);
}

export default function MagiaView({ ficha, atualizar, logar, cenario = false, emCombate, rodada }: Props) {
  const MODOS = cenario ? MODOS_MD : MODOS_BASE;
  const [modoEscolhido, setModo] = useState<Modo>("feitico");
  const modo = cenario && modoEscolhido === "milagre" ? "feitico" : modoEscolhido;
  const [rolando, animar] = useRolando();
  // Talento Psíquico falha com 1 ou 2 (MD pág. 31).
  const anulaAte = cenario && temOpcao(ficha, "talento-psi") && ficha.trilhaId !== "anomalo" ? 2 : 1;
  const destruidor = !cenario && ficha.circuloFeiticaria.startsWith("Destruidor");
  const [oposicaoDados, setOposicaoDados] = useState(1); // resistência ou indiferença
  const [alvos, setAlvos] = useState(1);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const resultadoRef = useRef(resultado);
  resultadoRef.current = resultado;
  const idRef = useRef(""); // id do lançamento atual (mantido nas atualizações)

  function definirResultado(novo: Resultado | null, rerolado?: number) {
    const r = novo && { ...novo, rerolado };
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
      const a = avaliarConjuracao(resultado.dados, resultado.oposicao, resultado.refluxo, modo === "pergaminho" ? 1 : anulaAte);
      texto = textoConjuracao(a) + (resultado.efeito ? ` Refluxo: ${resultado.efeito}.` : "");
      desfecho = a.desfecho === "falha" ? "falha" : a.desfecho === "falha-1" ? "critico" : "sucesso";
    }
    logar({ id: idRef.current, modo, dados: resultado.dados, oposicao: resultado.oposicao, rerolado: resultado.rerolado, texto, desfecho });
  }, [resultado, modo, anulaAte]); // eslint-disable-line react-hooks/exhaustive-deps -- `logar` muda a cada render

  const ehMilagre = modo === "milagre";
  const ehPergaminho = modo === "pergaminho";
  const rotuloOposicao = ehMilagre ? "Indiferença" : "Resistência";
  const usaAlvos = !ehMilagre;
  const oposicaoTotal = oposicaoDados + (usaAlvos ? alvos - 1 : 0);

  /** Passo 1: revela a oposição (o pergaminho tem NP fixo, então já rola tudo). */
  function revelar() {
    idRef.current = crypto.randomUUID();
    animar(idRef.current);
    if (ehMilagre) atualizar((f) => ({ usos: marcarUso(f, MILAGRE, false, SEM_RODADA) }));
    if (ficha.ancorado && !ehMilagre) atualizar({ ancorado: false }); // outro feitiço quebra a âncora
    const dados = ehPergaminho ? rolarPergaminho() : [];
    definirResultado({ dados, oposicao: rolarDadosMagia(oposicaoTotal), refluxo: false });
  }

  /** Passo 2: escolhe 1, 2 ou 3 dados sabendo o que precisa superar. */
  function lancar(np: NivelPoder) {
    const r = resultadoRef.current;
    if (!r || !aguardandoNp(r, modo)) return;
    animar(idRef.current);
    definirResultado({ ...r, dados: rolarDadosMagia(np) });
  }

  function aceitarRefluxo() {
    const r = resultadoRef.current;
    if (!r || r.refluxo) return;
    const av = avaliarConjuracao(r.dados, r.oposicao, false, anulaAte);
    if (av.desfecho !== "falha-1") return;
    const n = destruidor ? rolarUmDado() : 0;
    atualizar((f) => ({
      vidaAtual: Math.max(0, f.vidaAtual - av.golpesRefluxo),
      ...(n === 4 ? { karma: Math.max(0, f.karma - 1) } : n === 5 ? { karma: 0 } : {}),
    }));
    definirResultado({ ...r, refluxo: true, efeito: n ? REFLUXO_DESTRUIDOR[n - 1] : undefined });
  }

  /** Dado de Poder: mais um dado no NP; se sair 1, ainda conta (MD págs. 33 e 110). */
  function dadoDePoder() {
    const r = resultadoRef.current;
    if (!r || ficha.dadosPoder <= 0) return;
    animar(idRef.current);
    atualizar((f) => ({ dadosPoder: f.dadosPoder - 1 }));
    definirResultado({ ...r, dados: [...r.dados, ehPergaminho ? rolarNao1() : rolarUmDado()], refluxo: false });
  }

  /** Falhar também rende Karma aqui, 1 vez por turno, e encerra a jogada (pág. 8). */
  function ganharKarma() {
    const r = resultadoRef.current;
    if (!r || r.karmaGanho || !livreNaRodada(ficha.karmaRodada, emCombate, rodada)) return;
    atualizar((f) => ({ karma: f.karma + karmaPorFalha, ...(emCombate ? { karmaRodada: rodada.id } : {}) }));
    definirResultado({ ...r, karmaGanho: true });
  }

  function oferenda() {
    // Devoção: re-rola todos os dados do milagre, 1×/dia, com aval do IC.
    const r = resultadoRef.current;
    if (!r || !disponivel(ficha, OFERENDA, false, SEM_RODADA)) return;
    atualizar((f) => ({ usos: marcarUso(f, OFERENDA, false, SEM_RODADA) }));
    animar(idRef.current);
    definirResultado({ ...r, dados: rolarDadosMagia(r.dados.length), refluxo: false });
  }

  function heroicoReroll(indice: number) {
    const r = resultadoRef.current;
    if (!r || r.karmaGanho || ficha.dadosHeroicos <= 0) return;
    animar(idRef.current);
    atualizar((f) => ({ dadosHeroicos: Math.max(0, f.dadosHeroicos - 1) }));
    const dados = r.dados.slice();
    dados[indice] = ehPergaminho ? rolarNao1() : rolarUmDado();
    definirResultado({ ...r, dados, refluxo: false }, indice);
  }

  const escolhendo = !!resultado && aguardandoNp(resultado, modo);
  const av = resultado && !escolhendo && !ehMilagre ? avaliarConjuracao(resultado.dados, resultado.oposicao, resultado.refluxo, ehPergaminho ? 1 : anulaAte) : null;
  const avM = resultado && !escolhendo && ehMilagre ? avaliarMilagre(resultado.dados, resultado.oposicao) : null;
  const maiorOposicao = resultado ? Math.max(...resultado.oposicao) : 0;
  const maiorMeu = av?.maiorNp ?? avM?.maiorDado ?? 0;
  const desfecho = av?.desfecho ?? avM?.desfecho ?? "";
  const classe = escolhendo ? "" : desfecho === "falha" ? "mag-falha" : desfecho.startsWith("falha") || desfecho === "dissipado" ? "mag-aviso" : "mag-sucesso";
  const texto = av ? textoConjuracao(av) : avM ? textoMilagre(avM) : "";
  const encerrada = !!resultado?.karmaGanho;
  // Depois de pagar o Refluxo a mágica já deu certo: rolar de novo só desfaria.
  const tapavel = ficha.dadosHeroicos > 0 && !encerrada && !resultado?.refluxo;
  const falhou = ["falha", "falha-1", "dissipado"].includes(desfecho);
  const karmaPorFalha = efeitos(ficha).karmaPorFalha;

  return (
    <div className="magia">
      <div className="modo-botoes">
        {MODOS.map((m) => (
          <button
            key={m.id}
            className={modo === m.id ? "ativo" : ""}
            onClick={() => {
              setModo(m.id);
              setOposicaoDados(m.id === "milagre" ? 3 : 1);
              definirResultado(null);
            }}
          >
            {m.nome}
          </button>
        ))}
      </div>

      <p className="magia-dica">
        {ehMilagre
          ? "Milagre: o maior dado precisa alcançar a maior Indiferença. Qualquer 1 dissipa. Karma não; Dado Heroico sim."
          : ehPergaminho
            ? cenario
              ? "Cristal de Miasma: NP fixo 2D6 (re-rola 1s), consumido no uso. Sem Sobrecarga."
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

      {ehMilagre && (
        <div className="chips">
          <button className={oposicaoDados === 3 ? "ativo" : ""} onClick={() => setOposicaoDados(3)}>Pedido comum (3)</button>
          <button className={oposicaoDados === 6 ? "ativo" : ""} onClick={() => setOposicaoDados(6)}>Pedido enorme (6)</button>
        </div>
      )}
      {ehMilagre && !resultado && !disponivel(ficha, MILAGRE, false, SEM_RODADA) && (
        <small className="magia-nota">⚠️ Já pediu um milagre nesta cena: outro falha automaticamente.</small>
      )}

      <button className={`conjurar ${ehMilagre ? "milagre" : ""}`} disabled={escolhendo || rolando} onClick={revelar}>
        {ehMilagre
          ? "🙏 CLAMAR MILAGRE"
          : ehPergaminho
            ? cenario
              ? "💎 USAR CRISTAL"
              : "📜 USAR PERGAMINHO"
            : cenario
              ? "🧠 MANIFESTAR"
              : "🔮 CONJURAR"}
      </button>

      {resultado && rolando && <section className="magia-res"><div className="mag-desfecho">🎲 Rolando…</div></section>}
      {resultado && !rolando && (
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
            <span className="mag-rot">{ehMilagre ? "Sua prece" : "Seu NP"}</span>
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
          {resultado.efeito && <div className="mag-hint">⚡ Refluxo: {resultado.efeito}</div>}
          {encerrada && <div className="mag-hint">😅 Falha aceita: +{karmaPorFalha} Karma</div>}

          {/* O Dado de Poder não tira o 1 que anulou a jogada (MD pág. 110): aí ele não adianta. */}
          {cenario && desfecho === "falha" && !encerrada && ficha.dadosPoder > 0 && (
            <button className="oferenda-btn" onClick={dadoDePoder}>🔋 Dado de Poder: +1 dado</button>
          )}
          {falhou && !encerrada && livreNaRodada(ficha.karmaRodada, emCombate, rodada) && (
            <button className="oferenda-btn" onClick={ganharKarma}>😅 Aceitar a falha: +{karmaPorFalha} Karma</button>
          )}

          {av?.desfecho === "falha-1" && !encerrada && !ehPergaminho && (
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
          {avM?.desfecho === "dissipado" && !encerrada && disponivel(ficha, OFERENDA, false, SEM_RODADA) && (
            <button className="oferenda-btn" onClick={oferenda}>
              🎁 Oferenda — re-rolar tudo (1×/dia, com aval do IC)
            </button>
          )}
        </section>
      )}
    </div>
  );
}
