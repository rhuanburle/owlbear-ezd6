import { useEffect, useRef, useState } from "react";
import type { Difficulty, Rodada } from "./ezd6";
import {
  alterarTodasFichas, aoMudarAlvo, aoMudarCenario, aoMudarCombate, aoMudarJogador, aoMudarMinhaFicha,
  aoMudarFichas, aoMudarPedido, aoMudarRodada, criarFichaPronta, meuId, salvarFichaDe, obterTodasFichas, chaveFicha, soltarFicha, aoMudarVeiculos, aoReceberRolagem, assumirFicha, dentroDoOwlbear, enviarRolagem,
  guardarPendente, lerHistorico, lerPendente, limparPendente, obterAlvo, obterCenario, obterCombate, obterFicha, obterJogador,
  obterPedido, obterRodada, obterVeiculos, quandoPronto, registrarNoHistorico, salvarFicha, salvarFichaAoFechar,
  salvarVeiculos,
} from "./obr";
import type { EntradaInfo, EntradaMagia, FichaSalva, Jogador, LogEntry, Pedido } from "./obr";
import { FICHA_PADRAO } from "./ficha";
import type { Ficha, Pendente } from "./ficha";
import type { Veiculo } from "./veiculo";
import CriarPersonagem from "./CriarPersonagem";
import FichaView from "./FichaView";
import JogarView from "./JogarView";
import MagiaView from "./MagiaView";
import MestreView from "./MestreView";
import VeiculoView from "./VeiculoView";
import "./App.css";

export default function App() {
  const [jogador, setJogador] = useState<Jogador>({ nome: "…", cor: "#7c3aed", papel: "PLAYER" });
  const [alvo, setAlvo] = useState<Difficulty>(3);
  const [emCombate, setEmCombate] = useState(false);
  const [rodada, setRodada] = useState<Rodada>({ id: 0, numero: 1 });
  const [erro, setErro] = useState<string | null>(null); // falha ao gravar na sala
  const [cenario, setCenario] = useState(false); // "Mundo Devastado" ligado/desligado (mestre)
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [carregada, setCarregada] = useState(false);
  const [criando, setCriando] = useState<false | "minha" | "pronta">(false); // criação guiada aberta
  const [log, setLog] = useState<LogEntry[]>([]);
  const [ficha, setFicha] = useState<Ficha>(FICHA_PADRAO);
  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [aba, setAba] = useState<"jogar" | "magia" | "ficha" | "veiculos" | "mesa">("jogar");
  const jogadorRef = useRef(jogador);
  jogadorRef.current = jogador;
  const fichaRef = useRef(ficha);
  fichaRef.current = ficha;
  const veiculosRef = useRef(veiculos);
  veiculosRef.current = veiculos;
  const ultimoVeiculosRef = useRef(""); // eco da própria gravação (igual à ficha)
  const salvarVeiculosTimer = useRef<number | null>(null);
  const salvarTimer = useRef<number | null>(null);
  // Gravação da ficha: `pendente` ainda não foi enviado, `emVoo` está sendo gravado.
  // Ambos ficam por cima do que chega da sala, para nada se perder no cruzamento.
  const carregadaRef = useRef(false);
  const pendenteRef = useRef<Pendente>({ patch: {}, base: {} });
  const emVooRef = useRef<Partial<Ficha>>({});
  const gravacaoRef = useRef<Promise<void>>(Promise.resolve());

  const ehMestre = jogador.papel === "GM";

  useEffect(() => {
    // IMPORTANTE: as assinaturas do OBR (onChange/onMetadataChange/broadcast) só
    // podem ser registradas DEPOIS do OBR estar pronto, senão o SDK lança
    // "Unable to send message: not ready". Por isso tudo vai dentro de quandoPronto.
    const cancelamentos: Array<() => void> = [];
    quandoPronto(() => {
      obterJogador().then((j) => {
        setJogador(j);
        if (j.papel === "GM" && dentroDoOwlbear) setAba("mesa"); // o mestre começa pelas ferramentas dele
      });
      obterAlvo().then(setAlvo);
      obterCombate().then(setEmCombate);
      obterCenario().then(setCenario);
      obterFicha().then((f) => {
        carregadaRef.current = true;
        setCarregada(true);
        fichaRef.current = f;
        setFicha(f);
        const p = lerPendente();
        if (p) {
          pendenteRef.current = p;
          void gravarPendente(); // tenta de novo e, se não der, mostra o motivo
        }
        marcarComoMinha();
      }).catch(mostrarErro);
      obterRodada().then(setRodada);
      obterPedido().then(setPedido);
      setLog(lerHistorico());
      obterVeiculos().then((l) => {
        veiculosRef.current = l;
        ultimoVeiculosRef.current = JSON.stringify(l);
        setVeiculos(l);
      });
      cancelamentos.push(aoMudarJogador(setJogador));
      cancelamentos.push(aoMudarAlvo(setAlvo));
      cancelamentos.push(aoMudarCombate(setEmCombate));
      cancelamentos.push(aoMudarCenario(setCenario));
      cancelamentos.push(aoMudarRodada(setRodada));
      cancelamentos.push(aoMudarPedido(setPedido));
      cancelamentos.push(
        aoMudarVeiculos((l) => {
          const j = JSON.stringify(l);
          if (j === ultimoVeiculosRef.current) return; // eco da minha própria gravação
          ultimoVeiculosRef.current = j;
          veiculosRef.current = l;
          setVeiculos(l);
        }),
      );
      cancelamentos.push(
        aoMudarMinhaFicha((daSala) => {
          if (!carregadaRef.current) return;
          const f = { ...daSala, ...emVooRef.current, ...pendenteRef.current.patch };
          if (JSON.stringify(f) === JSON.stringify(fichaRef.current)) return; // eco
          fichaRef.current = f;
          setFicha(f);
        }),
      );
      cancelamentos.push(
        aoReceberRolagem((entry) => {
          setLog(registrarNoHistorico(entry));
        }),
      );
    });
    // Fechar o painel não pode perder a última edição.
    const aoFechar = () => {
      if (temPendencia()) salvarFichaAoFechar({ ...emVooRef.current, ...pendenteRef.current.patch }, fichaRef.current);
    };
    window.addEventListener("pagehide", aoFechar);
    cancelamentos.push(() => window.removeEventListener("pagehide", aoFechar));
    return () => cancelamentos.forEach((c) => c());
  }, []);

  // Se o cenário for desligado, a aba Veículos deixa de existir: volta ao Jogar.
  useEffect(() => {
    if (!cenario && aba === "veiculos") setAba("jogar");
  }, [cenario, aba]);

  /** Registra um acontecimento no histórico compartilhado (mesmo id => atualiza). */
  function logar(e: Pick<EntradaInfo, "icone" | "texto" | "dados" | "contra" | "desfecho">, id: string = crypto.randomUUID()) {
    enviarRolagem({ ...e, tipo: "info", id, autor: jogadorRef.current.nome, cor: jogadorRef.current.cor, timestamp: Date.now() });
  }

  /** Registra uma mágica/pergaminho/milagre no histórico compartilhado (mesma id => atualiza). */
  function registrarMagia(m: {
    id: string;
    modo: EntradaMagia["modo"];
    dados: number[];
    oposicao: number[];
    rerolado?: number;
    texto: string;
    desfecho: EntradaMagia["desfecho"];
  }) {
    const entry: EntradaMagia = {
      tipo: "magia",
      id: m.id,
      autor: jogadorRef.current.nome,
      cor: jogadorRef.current.cor,
      modo: m.modo,
      dados: m.dados,
      oposicao: m.oposicao,
      rerolado: m.rerolado,
      texto: m.texto,
      desfecho: m.desfecho,
      timestamp: Date.now(),
    };
    enviarRolagem(entry);
  }

  function mostrarErro(e: unknown) {
    const detalhe = e instanceof Error ? e.message : "Verifique a conexão.";
    setErro(`Não foi possível salvar na sala. ${detalhe}`);
  }

  function temPendencia(): boolean {
    return Object.keys({ ...emVooRef.current, ...pendenteRef.current.patch }).length > 0;
  }

  /** Atualiza a ficha (fonte da verdade das mecânicas) e persiste com debounce.
   *  Aceita um patch objeto ou uma função do estado atual (leitura síncrona via ref,
   *  evitando valores defasados em cliques rápidos). */
  function atualizarFicha(patch: Partial<Ficha> | ((f: Ficha) => Partial<Ficha>)) {
    if (!carregadaRef.current) return; // ainda lendo da sala: não sobrescrever com o padrão
    const antes = fichaRef.current;
    const p = typeof patch === "function" ? patch(antes) : patch;
    const nova = { ...antes, ...p };
    const base = Object.fromEntries(Object.keys(p).map((k) => [k, antes[k as keyof Ficha]]));
    pendenteRef.current = {
      patch: { ...pendenteRef.current.patch, ...p },
      base: { ...base, ...pendenteRef.current.base }, // mantém o valor mais antigo
    };
    fichaRef.current = nova;
    setFicha(nova);
    guardarPendente(nova, {
      patch: { ...emVooRef.current, ...pendenteRef.current.patch },
      base: pendenteRef.current.base,
    });
    if (salvarTimer.current) clearTimeout(salvarTimer.current);
    salvarTimer.current = window.setTimeout(gravarPendente, 400);
  }

  /** Envia para a sala o que estiver pendente, uma gravação por vez. */
  function gravarPendente(): Promise<void> {
    if (salvarTimer.current) clearTimeout(salvarTimer.current);
    gravacaoRef.current = gravacaoRef.current.then(async () => {
      const { patch, base } = pendenteRef.current;
      if (Object.keys(patch).length === 0) return;
      emVooRef.current = patch;
      pendenteRef.current = { patch: {}, base };
      try {
        await salvarFicha(patch, fichaRef.current);
        emVooRef.current = {};
        // O que foi editado nesse meio-tempo passa a ter como base o que acabou de ser salvo.
        const resto = pendenteRef.current;
        const baseResto = Object.fromEntries(
          Object.keys(resto.patch).map((k) => [k, { ...resto.base, ...patch }[k as keyof Ficha]]),
        );
        pendenteRef.current = { patch: resto.patch, base: baseResto };
        if (temPendencia()) guardarPendente(fichaRef.current, pendenteRef.current);
        else limparPendente();
        setErro(null);
      } catch (e) {
        emVooRef.current = {};
        pendenteRef.current = {
          patch: { ...patch, ...pendenteRef.current.patch },
          base: pendenteRef.current.base,
        };
        mostrarErro(e);
      }
    });
    return gravacaoRef.current;
  }

  /** Assume outra ficha da sala (ex.: troquei de aparelho) ou começa uma em branco. */
  async function trocarFicha(chave: string | null): Promise<boolean> {
    try {
      await gravarPendente();
      if (temPendencia()) return false; // a atual não foi salva; o erro já está na tela
      await assumirFicha(chave);
      const f = await obterFicha();
      fichaRef.current = f;
      setFicha(f);
      marcarComoMinha();
      return true;
    } catch (e) {
      mostrarErro(e);
      return false;
    }
  }

  /** Registra na sala que sou eu quem está usando a ficha aberta. */
  function marcarComoMinha() {
    const f = fichaRef.current;
    if (!dentroDoOwlbear || !f.nome.trim() || f.tirarDe === meuId()) return;
    if (f.jogadorId !== meuId() || f.pronta) atualizarFicha({ jogadorId: meuId(), pronta: false });
  }

  // O que o mestre faz com as fichas: me oferecer uma ou tirar a minha.
  const [oferta, setOferta] = useState<FichaSalva | null>(null);
  useEffect(() => {
    if (!carregada || !dentroDoOwlbear) return;
    function olhar(fichas: FichaSalva[]) {
      setOferta(fichas.find((f) => f.ficha.entregueA === meuId()) ?? null);
      if (fichas.find((f) => f.chave === chaveFicha())?.ficha.tirarDe === meuId()) {
        if (salvarTimer.current) clearTimeout(salvarTimer.current);
        pendenteRef.current = { patch: {}, base: {} };
        limparPendente();
        soltarFicha();
        fichaRef.current = FICHA_PADRAO;
        setFicha(FICHA_PADRAO);
      }
    }
    obterTodasFichas().then(olhar);
    return aoMudarFichas(olhar);
  }, [carregada]);

  async function aceitarOferta(chave: string) {
    setOferta(null);
    if (!(await trocarFicha(chave))) return;
    // Aceitar vale mesmo para uma ficha que já tinha sido tirada de mim.
    atualizarFicha((f) => ({
      entregueA: "", jogadorId: meuId(), pronta: false, tirarDe: f.tirarDe === meuId() ? "" : f.tirarDe,
    }));
    await gravarPendente();
  }

  /** Atualiza a lista de veículos (estado imediato) e persiste com debounce (igual à ficha). */
  function atualizarVeiculos(lista: Veiculo[]) {
    veiculosRef.current = lista;
    setVeiculos(lista);
    if (salvarVeiculosTimer.current) clearTimeout(salvarVeiculosTimer.current);
    salvarVeiculosTimer.current = window.setTimeout(() => {
      ultimoVeiculosRef.current = JSON.stringify(lista);
      salvarVeiculos(lista).then(() => setErro(null), mostrarErro);
    }, 300);
  }

  /** O mestre muda todas as fichas; fora do Owlbear só existe a local. */
  async function aplicarATodos(mudar: (f: Ficha) => Partial<Ficha>) {
    if (dentroDoOwlbear) await alterarTodasFichas(mudar);
    else atualizarFicha(mudar);
  }

  const semPersonagem = carregada && !ficha.nome.trim();
  const abas = [
    { id: "jogar", nome: "🎲 Jogar" },
    { id: "magia", nome: cenario ? "🧠 Psíquico" : "🔮 Magia" },
    { id: "ficha", nome: "📋 Ficha" },
    ...(cenario ? [{ id: "veiculos", nome: "🚗 Veículos" }] : []),
    ...(ehMestre ? [{ id: "mesa", nome: "👑 Mesa" }] : []),
  ] as { id: typeof aba; nome: string }[];

  if (criando) {
    return (
      <div className={`app ${cenario ? "cenario-md" : ""}`}>
        <CriarPersonagem
          cenario={cenario}
          cancelar={() => setCriando(false)}
          concluir={(f) => {
            if (criando === "pronta") criarFichaPronta(f).catch(mostrarErro);
            else {
              atualizarFicha(f);
              marcarComoMinha();
              setAba("jogar");
            }
            setCriando(false);
          }}
        />
      </div>
    );
  }

  return (
    <div className={`app ${cenario ? "cenario-md" : ""}`}>
      <header className="topo">
        <div className="logo">
          EZ<span>D6</span>
        </div>
        <div className="jogador" style={{ borderColor: jogador.cor }}>
          {ficha.nome.trim() || jogador.nome}
          {ehMestre && <span className="tag-mestre">MESTRE</span>}
        </div>
      </header>

      <nav className="abas">
        {abas.map((a) => (
          <button key={a.id} className={aba === a.id ? "ativo" : ""} onClick={() => setAba(a.id)}>
            {a.nome}
          </button>
        ))}
      </nav>

      {erro && <div className="aviso-erro">⚠️ {erro}</div>}
      {oferta && (
        <section className="convite">
          <p>🎁 O mestre quer te passar <b>{oferta.ficha.nome}</b>.</p>
          <button className="rolar" onClick={() => aceitarOferta(oferta.chave)}>Usar agora</button>
          <button onClick={() => {
            setOferta(null);
            salvarFichaDe(oferta.chave, { entregueA: "" }).catch(mostrarErro);
          }}>Recusar</button>
        </section>
      )}
      {!semPersonagem && ficha.vidaAtual <= 0 && (
        <div className="aviso-caido">☠️ Você sofreu seu último Golpe! Fale com o mestre.</div>
      )}

      {semPersonagem && (aba === "ficha" || (aba === "jogar" && !ehMestre)) && (
        <section className="convite">
          <p>Você ainda não tem personagem nesta sala.</p>
          <button className="rolar" onClick={() => setCriando("minha")}>
            ✨ Criar personagem
          </button>
          {aba === "jogar" && <button onClick={() => setAba("ficha")}>Já tenho uma, ou quero preencher à mão</button>}
        </section>
      )}

      {/* Fica montada ao trocar de aba, para não perder a rolagem ou a defesa em andamento. */}
      <div hidden={aba !== "jogar"}>
        <JogarView
          key={dentroDoOwlbear && carregada ? chaveFicha() : "local"}
          ficha={ficha}
          atualizar={atualizarFicha}
          jogador={jogador}
          alvo={alvo}
          emCombate={emCombate}
          rodada={rodada}
          cenario={cenario}
          pedido={pedido}
          log={log}
          logar={logar}
          mostrarErro={mostrarErro}
        />
      </div>
      {aba === "magia" && <MagiaView ficha={ficha} atualizar={atualizarFicha} logar={registrarMagia} cenario={cenario} emCombate={emCombate} rodada={rodada} />}
      {aba === "ficha" && (
        <FichaView
          ficha={ficha}
          atualizar={atualizarFicha}
          cenario={cenario}
          emCombate={emCombate}
          rodada={rodada}
          trocarFicha={trocarFicha}
          recriar={() => setCriando("minha")}
        />
      )}
      {aba === "veiculos" && cenario && (
        <VeiculoView veiculos={veiculos} setVeiculos={atualizarVeiculos} logar={logar} />
      )}
      {aba === "mesa" && ehMestre && (
        <MestreView
          jogador={jogador}
          emCombate={emCombate}
          rodada={rodada}
          cenario={cenario}
          pedido={pedido}
          aplicarATodos={aplicarATodos}
          criarPronta={() => setCriando("pronta")}
          logar={logar}
          mostrarErro={mostrarErro}
        />
      )}

      {!dentroDoOwlbear && (
        <footer className="aviso-teste">Modo de teste, fora do Owlbear: você é o mestre e só existe a sua ficha.</footer>
      )}
    </div>
  );
}
