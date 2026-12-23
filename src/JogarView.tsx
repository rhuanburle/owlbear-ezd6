import { useEffect, useRef, useState } from "react";
import Atingido from "./Atingido";
import { ACOES, acaoPorId, criticoDe, efeitos, estilosDe, temOpcao } from "./catalogo";
import type { AcaoId, Habilidade } from "./catalogo";
import { Duelo, Granada } from "./Extras";
import {
  COBERTURA, DIFICULDADES, adicionarDadoPoder, avaliar, critAberto, golpesDeCritico, karmaQueFalta,
  livreNaRodada, rerolarHeroico, rolar, rolarPoolMiasma, rolarUmDado, sucessoMiasma, textoDesfecho, valorCritico,
} from "./ezd6";
import type { Difficulty, Rodada } from "./ezd6";
import { dadosNaMesaLigados, ligarDadosNaMesa } from "./dadosMesa";
import type { Ficha } from "./ficha";
import Historico from "./Historico";
import { chaveFicha, darKarma, definirAlvo, enviarRolagem, obterTodasFichas } from "./obr";
import type { EntradaInfo, EntradaRolagem, FichaSalva, Jogador, LogEntry, Pedido } from "./obr";
import { Dado, Stepper } from "./Pecas";
import { disponivel, marcarUso } from "./sessao";
import { useRolando } from "./useRolando";
import "./JogarView.css";

interface Props {
  ficha: Ficha;
  atualizar: (patch: Partial<Ficha> | ((f: Ficha) => Partial<Ficha>)) => void;
  jogador: Jogador;
  alvo: Difficulty;
  emCombate: boolean;
  rodada: Rodada;
  cenario: boolean;
  pedido: Pedido | null;
  log: LogEntry[];
  logar: (e: Pick<EntradaInfo, "icone" | "texto" | "dados" | "contra" | "desfecho">, id?: string) => void;
  mostrarErro: (e: unknown) => void;
}

/** Um motivo de Trunfo ou Estorvo que o jogador pode ligar e desligar. */
interface Motivo {
  chave: string;
  rotulo: string;
  estorvo?: boolean;
  ligado: boolean;
}

const TALISMA: Habilidade = { id: "talisma", nome: "Talismã", desc: "Conte uma memória inédita ligada ao seu talismã.", escopo: "sessao" };
const VOLTA = { sessao: "1×/sessão", dia: "1×/dia", cena: "1×/cena", rodada: "1×/rodada", livre: "" };

/** Divide um texto livre em itens (linhas, vírgulas ou ponto e vírgula). */
const itens = (s: string) => s.split(/[\n;,]/).map((x) => x.trim()).filter(Boolean);

function DarKarma({ ficha, atualizar, logar, mostrarErro }: Pick<Props, "ficha" | "atualizar" | "logar" | "mostrarErro">) {
  const [aliados, setAliados] = useState<FichaSalva[] | null>(null);
  if (!aliados) {
    return (
      <button
        className="ficha-btn"
        disabled={ficha.karma <= 0}
        onClick={() => obterTodasFichas().then((l) => setAliados(l.filter((x) => x.chave !== chaveFicha() && x.ficha.nome && !x.ficha.pronta)))}
      >
        🤝 Dar 1 Karma a um aliado
      </button>
    );
  }
  return (
    <div className="extra-linha">
      {aliados.length === 0 && <small>Nenhum aliado com ficha nesta sala.</small>}
      {aliados.map((a) => (
        <button
          key={a.chave}
          disabled={ficha.karma <= 0}
          onClick={() => {
            setAliados(null);
            darKarma(a.chave, 1).then(() => {
              atualizar((f) => ({ karma: Math.max(0, f.karma - 1) }));
              logar({ icone: "🤝", dados: [], desfecho: "neutro", texto: `Deu 1 Karma para ${a.ficha.nome}` });
            }, mostrarErro);
          }}
        >
          {a.ficha.nome}
        </button>
      ))}
      <button onClick={() => setAliados(null)}>✕</button>
    </div>
  );
}

export default function JogarView({
  ficha, atualizar, jogador, alvo: alvoSala, emCombate, rodada, cenario, pedido, log, logar, mostrarErro,
}: Props) {
  const ehMestre = jogador.papel === "GM";
  const temFicha = !!ficha.nome.trim();
  const fx = efeitos(ficha);

  const [acao, setAcao] = useState<AcaoId | null>(null);
  const [trocados, setTrocados] = useState<string[]>([]); // motivos fora do padrão
  const [trunfos, setTrunfos] = useState(0);
  const [estorvos, setEstorvos] = useState(0);
  // A MINHA rolagem atual (editável): fonte síncrona local, independente do log
  // (que só atualiza após o eco do broadcast). Evita duplo-débito em toques rápidos.
  const [minha, setMinha] = useState<EntradaRolagem | null>(null);
  const minhaRef = useRef(minha);
  const [rolando, animar] = useRolando();
  const [magico, setMagico] = useState(false); // resistindo a mágica: não aceita Karma
  const [dados3d, setDados3d] = useState(dadosNaMesaLigados);
  const [trunfoMiasma, setTrunfoMiasma] = useState(false);

  const pedidoAberto = pedido && !ehMestre && ficha.pedidoFeito !== pedido.id ? pedido : null;
  const alvo = pedidoAberto?.alvo ?? alvoSala;

  function escolherAcao(id: AcaoId | null) {
    setAcao(id);
    setTrocados([]);
    setMagico(false);
  }
  // O pedido do mestre já deixa a ação certa escolhida.
  const pedidoId = pedidoAberto?.id;
  const pedidoAcao = pedidoAberto?.acao;
  useEffect(() => {
    if (pedidoId) escolherAcao((pedidoAcao as AcaoId) ?? null);
  }, [pedidoId, pedidoAcao]);

  // O painel do Owlbear é baixo: leva a tela até o resultado da jogada nova.
  const resultadoRef = useRef<HTMLElement>(null);
  const minhaId = minha?.id;
  useEffect(() => {
    if (minhaId) resultadoRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [minhaId]);

  const padrao: Motivo[] = [
    ...fx.trunfos
      .filter((x) => x.acao === acao)
      .map((x, i) => ({ chave: `t${i}`, rotulo: x.se ? `${x.origem}: ${x.se}?` : x.origem, ligado: !x.se })),
    ...(acao
      ? itens(ficha.aspectos).map((a, i) => ({ chave: `a${i}`, rotulo: `Aspecto: ${a}?`, ligado: false }))
      : []),
    { chave: "ajuda", rotulo: "🤝 Aliado ajudando?", ligado: false },
    ...(ficha.agarrado ? [{ chave: "agarrado", rotulo: "Agarrado (desligue se for escapar)", estorvo: true, ligado: true }] : []),
    ...(ficha.queimando ? [{ chave: "queimando", rotulo: "Fogo / veneno", estorvo: true, ligado: true }] : []),
    ...(cenario && ficha.atordoado ? [{ chave: "atordoado", rotulo: "Atordoado", estorvo: true, ligado: true }] : []),
    ...(cenario && ficha.contagio !== "nenhum"
      ? [{ chave: "contagio", rotulo: ficha.contagio === "doente" ? "Doente" : "Debilitado", estorvo: true, ligado: true }]
      : []),
  ];
  const motivos = padrao.map((m) => (trocados.includes(m.chave) ? { ...m, ligado: !m.ligado } : m));
  const ligados = motivos.filter((m) => m.ligado);
  const totalTrunfos = trunfos + ligados.filter((m) => !m.estorvo).length;
  const totalEstorvos = estorvos + ligados.filter((m) => m.estorvo).length;
  const saldo = totalTrunfos - totalEstorvos;
  const semKarma = acao === "resistir" && (magico || ligados.some((m) => /mag|psíqu/i.test(m.rotulo)));

  // ---------- Rolagem ----------

  function aplicarMinha(mut: (e: EntradaRolagem) => EntradaRolagem) {
    const atual = minhaRef.current;
    if (!atual) return;
    const nova = mut({ ...atual, rerolado: undefined });
    minhaRef.current = nova;
    setMinha(nova);
    enviarRolagem(nova);
  }
  function lancar(p: Pick<EntradaRolagem, "rolagem" | "combate"> & Partial<EntradaRolagem>) {
    const entry: EntradaRolagem = {
      tipo: "rolagem", id: crypto.randomUUID(), autor: jogador.nome, cor: jogador.cor,
      karma: 0, criticos: [], timestamp: Date.now(), ...p,
    };
    animar(entry.id);
    minhaRef.current = entry;
    setMinha(entry);
    enviarRolagem(entry);
  }

  function handleRolar() {
    const rolagem = rolar({ alvo, trunfos: totalTrunfos, estorvos: totalEstorvos });
    lancar({
      rolagem: { ...rolagem, criticoEm: criticoDe(ficha, acao ?? undefined) },
      // Golpes de crítico só existem em ataques; sem ação escolhida, vale o modo combate.
      combate: emCombate && (!acao || !!acaoPorId(acao)?.ataque),
      acao: acao ?? undefined,
      semKarma: semKarma || undefined,
    });
    if (pedidoAberto) atualizar({ pedidoFeito: pedidoAberto.id });
    setTrocados([]);
    setTrunfos(0);
    setEstorvos(0);
    setMagico(false);
  }

  function gastarKarma(n: number) {
    if (!minhaRef.current || minhaRef.current.semKarma || n > ficha.karma) return;
    atualizar((f) => ({ karma: f.karma - n }));
    aplicarMinha((e) => ({ ...e, karma: e.karma + n }));
  }
  function desfazerKarma() {
    const e = minhaRef.current;
    if (!e || e.karma === 0 || e.criticos.length > 0 || e.karmaGanho) return;
    atualizar((f) => ({ karma: f.karma + e.karma }));
    aplicarMinha((x) => ({ ...x, karma: 0 }));
  }

  /** +Karma pela falha: 1 vez por turno, e encerra a jogada (o ponto não vale nela). */
  function ganharKarmaFalha() {
    const e = minhaRef.current;
    if (!e || e.karmaGanho || avaliar(e.rolagem, e.karma).desfecho !== "falha") return;
    if (!livreNaRodada(ficha.karmaRodada, emCombate, rodada)) return;
    atualizar((f) => ({ karma: f.karma + fx.karmaPorFalha, ...(emCombate ? { karmaRodada: rodada.id } : {}) }));
    aplicarMinha((x) => ({ ...x, karmaGanho: true }));
  }

  function usarHeroico() {
    const e = minhaRef.current;
    if (!e || e.karmaGanho || e.karma > 0 || ficha.dadosHeroicos <= 0) return;
    animar(e.id);
    atualizar((f) => ({ dadosHeroicos: f.dadosHeroicos - 1 }));
    aplicarMinha((x) => ({
      ...x, criticos: [], heroicoUsado: true,
      rerolado: x.rolagem.dados.indexOf(Math.min(...x.rolagem.dados)),
      rolagem: rerolarHeroico(x.rolagem, rolarUmDado()),
    }));
  }
  function usarPoder() {
    const e = minhaRef.current;
    if (!e || e.karmaGanho || ficha.dadosPoder <= 0) return;
    animar(e.id);
    atualizar((f) => ({ dadosPoder: f.dadosPoder - 1 }));
    aplicarMinha((x) => ({ ...x, rolagem: adicionarDadoPoder(x.rolagem, rolarUmDado()) }));
  }

  function confirmarCritico() {
    const m = minhaRef.current;
    if (!m || !critAberto(m.criticos, m.rolagem.criticoEm)) return;
    animar(m.id);
    aplicarMinha((e) =>
      critAberto(e.criticos, e.rolagem.criticoEm)
        ? { ...e, criticos: [...e.criticos, { natural: rolarUmDado(), karma: 0 }] }
        : e,
    );
  }
  function karmaNoCritico(n: number) {
    if (n > ficha.karma) return;
    atualizar((f) => ({ karma: f.karma - n }));
    aplicarMinha((e) => ({ ...e, criticos: e.criticos.map((c, i) => (i === e.criticos.length - 1 ? { ...c, karma: c.karma + n } : c)) }));
  }
  function heroicoNoCritico() {
    const m = minhaRef.current;
    if (!m || ficha.dadosHeroicos <= 0) return;
    animar(m.id);
    atualizar((f) => ({ dadosHeroicos: f.dadosHeroicos - 1 }));
    aplicarMinha((e) => ({
      ...e,
      rerolado: e.rolagem.dados.length + e.criticos.length - 1,
      criticos: [...e.criticos.slice(0, -1), { natural: rolarUmDado(), karma: 0 }],
    }));
  }

  // Trunfo contra o miasma (MD pág. 103) é mais um dado no conjunto.
  const dadosMiasma = ficha.resistenciaMiasma + (temOpcao(ficha, "mente-fechada") ? 1 : 0) + (trunfoMiasma ? 1 : 0);
  function rolarMiasma() {
    const dados = rolarPoolMiasma(dadosMiasma);
    enviarRolagem({
      tipo: "miasma", id: crypto.randomUUID(), autor: jogador.nome, cor: jogador.cor,
      dados, sucesso: sucessoMiasma(dados), timestamp: Date.now(),
    });
  }

  // ---------- Habilidades ----------

  function usarHabilidade(h: Habilidade, custoKarma = 0) {
    if (!disponivel(ficha, h, emCombate, rodada) || custoKarma > ficha.karma) return;
    atualizar((f) => ({
      usos: marcarUso(f, h, emCombate, rodada),
      ...(h.efeito === "sofrer" ? { vidaAtual: Math.max(0, f.vidaAtual - 1), ancorado: false } : {}),
      ...(h.efeito === "barreira" ? { barreira: true } : {}),
      ...(h.efeito === "karma2" ? { karma: f.karma + 2 } : {}),
      ...(h.efeito === "karmaContra" ? { karma: Math.max(0, f.karma - 1) } : {}),
      ...(h.efeito === "escudo" ? (custoKarma ? { karma: f.karma - custoKarma } : { estilo: "", armadura: 4 }) : {}),
    }));
    // As habilidades de dado são uma jogada comum: aceitam Karma e Dado Heroico (págs. 7–8).
    if (h.efeito === "rolar") {
      // Escapar não sofre o Estorvo do próprio agarrão (pág. 55).
      const estorvosDela = ligados.filter((m) => m.estorvo && !(h.id === "liso" && m.chave === "agarrado")).length;
      const comTrunfo = (h.id === "felino" && fx.milagrosa2) ||
        (h.id === "dedos" && temOpcao(ficha, "cleptomania") && temOpcao(ficha, "sorrateiro")); // MD pág. 28
      const r = rolar({ alvo: (h.alvo ?? alvo) as Difficulty, trunfos: comTrunfo ? 1 : 0, estorvos: estorvosDela });
      lancar({ rolagem: r, combate: false, titulo: h.nome });
    } else logar({ icone: "⭐", dados: [], desfecho: "neutro", texto: h.efeito === "karmaContra" ? `${h.nome}: −1 em um dado do mestre` : h.nome });
  }
  function usarTalisma(ganho: number) {
    if (!disponivel(ficha, TALISMA, emCombate, rodada)) return;
    atualizar((f) => ({ usos: marcarUso(f, TALISMA, emCombate, rodada), karma: f.karma + ganho }));
    logar({ icone: "📿", dados: [], desfecho: "neutro", texto: `Contou uma memória do talismã: +${ganho} Karma` });
  }

  const av = minha ? avaliar(minha.rolagem, minha.karma) : null;
  const falta = minha ? karmaQueFalta(minha.rolagem, minha.karma) : null;
  const criticoEm = minha?.rolagem.criticoEm ?? 6;
  const heroicoAdianta = !!minha && !rerolarHeroico(minha.rolagem, 6).umNatural;
  const ultimoCrit = minha?.criticos.at(-1);
  const faltaCrit = ultimoCrit && ultimoCrit.natural !== 1 ? criticoEm - valorCritico(ultimoCrit) : 0;
  const karmaLivre = livreNaRodada(ficha.karmaRodada, emCombate, rodada);
  const estilos = estilosDe(ficha);
  const nomeAcao = acaoPorId(acao ?? undefined);

  const condicao = (campo: "agarrado" | "queimando" | "atordoado", rotulo: string) => (
    <button
      className={ficha[campo] ? "ativo ruim" : ""}
      aria-pressed={ficha[campo]}
      onClick={() => atualizar((f) => ({ [campo]: !f[campo] }))}
    >
      {rotulo}
    </button>
  );

  return (
    <div className="jogar">
      {temFicha && (
        <section className="status">
          <div className="status-vida">
            <button aria-label="Perder 1 de Vida" onClick={() => atualizar((f) => ({ vidaAtual: Math.max(0, f.vidaAtual - 1) }))}>−</button>
            <span title={`Vida ${ficha.vidaAtual} de ${ficha.vidaMax}`}>
              {"❤️".repeat(ficha.vidaAtual)}
              {"🖤".repeat(Math.max(0, ficha.vidaMax - ficha.vidaAtual))}
            </span>
            <button aria-label="Recuperar 1 de Vida" onClick={() => atualizar((f) => ({ vidaAtual: Math.min(f.vidaMax, f.vidaAtual + 1) }))}>+</button>
          </div>
          <div className="status-linha">
            <span>💠 Karma <b>{ficha.karma}</b></span>
            <span>✨ Heroico <b>{ficha.dadosHeroicos}</b></span>
            <span>🛡️ <b>{ficha.armadura >= 2 ? `${ficha.armadura}+` : "—"}</b></span>
            {cenario && <span>🔋 Poder <b>{ficha.dadosPoder}</b></span>}
            {ficha.barreira && <span className="bom">🔮 Barreira pronta</span>}
            {ficha.ancorado && (
              <button className="bom" onClick={() => atualizar({ ancorado: false })}>⚓ Feitiço ancorado ✕</button>
            )}
          </div>
          {ficha.dadosHeroicos < Math.max(1, ficha.heroicosSessao) && ficha.karma >= 5 && (
            <button className="ficha-btn" onClick={() => atualizar((f) => ({ karma: f.karma - 5, dadosHeroicos: f.dadosHeroicos + 1 }))}>
              ✨ Recuperar o Dado Heroico (5 Karma)
            </button>
          )}
        </section>
      )}

      {temFicha && (
        <Atingido ficha={ficha} atualizar={atualizar} cenario={cenario} emCombate={emCombate} rodada={rodada} logar={logar} />
      )}

      {pedidoAberto && (
        <div className="pedido">
          📣 O mestre pede: <b>{acaoPorId(pedidoAberto.acao)?.nome ?? "um teste"} {pedidoAberto.alvo}+</b>
          <button onClick={() => atualizar({ pedidoFeito: pedidoAberto.id })}>Não é comigo</button>
        </div>
      )}

      <section className="alvo-secao">
        <label>Dificuldade{!ehMestre && !pedidoAberto && " (o mestre define)"}</label>
        {ehMestre ? (
          <div className="alvo-botoes">
            {DIFICULDADES.map((d) => (
              <button key={d.valor} className={alvo === d.valor ? "ativo" : ""} onClick={() => definirAlvo(d.valor).catch(mostrarErro)}>
                <strong>{d.valor}+</strong>
                <small>{d.nome}</small>
              </button>
            ))}
          </div>
        ) : (
          <div className="alvo-fixo">
            <strong>{alvo}+</strong>
            <span>{DIFICULDADES.find((d) => d.valor === alvo)?.nome}</span>
            {emCombate && <span>⚔️ Rodada {rodada.numero}</span>}
          </div>
        )}
        {cenario && ehMestre && (
          <small className="combate-dica">Cobertura: {COBERTURA.map((c) => `${c.valor}+ ${c.nome.toLowerCase()}`).join(" · ")}</small>
        )}
      </section>

      <section>
        <label className="rotulo">O que você vai fazer?</label>
        <div className="acoes">
          {ACOES.filter((a) => !a.md || cenario).map((a) => {
            const bom = fx.trunfos.some((x) => x.acao === a.id);
            return (
              <button key={a.id} className={acao === a.id ? "ativo" : ""} aria-pressed={acao === a.id}
                onClick={() => escolherAcao(acao === a.id ? null : a.id)}>
                <span>{a.icone}</span>
                {a.nome}
                {bom && <i title="Você tem Trunfo">★</i>}
              </button>
            );
          })}
        </div>
      </section>

      {nomeAcao?.ataque && estilos.length > 0 && (
        <div className="chips">
          {estilos.map((s) => (
            <button key={s.id} className={ficha.estilo === s.id ? "ativo" : ""}
              onClick={() => atualizar({ estilo: s.id, ...(s.armadura ? { armadura: s.armadura } : {}) })}>
              {s.nome}
            </button>
          ))}
        </div>
      )}

      <div className="chips">
        {motivos.map((m) => (
          <button key={m.chave} className={m.ligado ? (m.estorvo ? "ativo ruim" : "ativo") : ""} aria-pressed={m.ligado}
            onClick={() => setTrocados((t) => (t.includes(m.chave) ? t.filter((x) => x !== m.chave) : [...t, m.chave]))}>
            {m.ligado ? (m.estorvo ? "− " : "+ ") : ""}{m.rotulo}
          </button>
        ))}
        {acao === "resistir" && (
          <button className={semKarma ? "ativo" : ""} aria-pressed={semKarma} onClick={() => setMagico(!magico)}>
            🔮 Contra mágica (sem Karma)
          </button>
        )}
      </div>

      <section className="modificadores modificadores-2">
        <Stepper rotulo="Outro Trunfo" valor={trunfos} setValor={setTrunfos} cor="#22c55e" />
        <Stepper rotulo="Outro Estorvo" valor={estorvos} setValor={setEstorvos} cor="#ef4444" />
      </section>

      <button className="rolar" onClick={handleRolar}>
        🎲 ROLAR
        <small>
          {saldo === 0 ? "1 dado" : saldo > 0 ? `${1 + saldo} dados, vale o maior` : `${1 - saldo} dados, vale o menor`} · precisa de {alvo}+
        </small>
      </button>

      {minha && av && falta && (
        <section ref={resultadoRef} className={`resultado ${rolando ? "" : `desfecho-${av.desfecho}`}`}>
          <div className="dados-linha">
            {minha.rolagem.dados.map((v, i) => (
              <Dado key={i} valor={v} escolhido={i === minha.rolagem.indiceEscolhido} grande rolando={rolando} />
            ))}
          </div>
          {minha.titulo && <div className="detalhe">⭐ {minha.titulo} ({minha.rolagem.alvo}+)</div>}
          <div className="desfecho-texto">
            {rolando ? "Rolando…" : textoDesfecho(av.desfecho, minha.rolagem.umNatural, minha.combate)}
          </div>
          {!rolando && cenario && acaoPorId(minha.acao)?.ataque && minha.rolagem.dados.every((d) => d === 1) && (
            <div className="detalhe">🔧 Arma Remendada? Ela emperra (de fogo) ou quebra (as outras).</div>
          )}
          {!rolando && minha.karma > 0 && (
            <div className="detalhe">
              {minha.rolagem.natural} + {minha.karma} Karma = {av.valorFinal}
              {minha.criticos.length === 0 && !minha.karmaGanho && (
                <button className="desfazer" onClick={desfazerKarma}>↩️ Desfazer</button>
              )}
            </div>
          )}

          {!rolando && !minha.karmaGanho && (
            <div className="opcoes-resultado">
              {minha.semKarma && av.desfecho === "falha" && <small>Contra mágica não dá para usar Karma.</small>}
              {!minha.semKarma && falta.sucesso !== null && falta.sucesso <= ficha.karma && (
                <button className="destaque" onClick={() => gastarKarma(falta.sucesso!)}>
                  💠 Gastar {falta.sucesso} e ter sucesso
                </button>
              )}
              {minha.combate && falta.critico !== null && falta.critico !== falta.sucesso && falta.critico <= ficha.karma && (
                <button onClick={() => gastarKarma(falta.critico!)}>💠 Gastar {falta.critico} e fazer CRÍTICO</button>
              )}
              {av.desfecho !== "critico" && minha.karma === 0 && ficha.dadosHeroicos > 0 && !heroicoAdianta && (
                <small>Há mais de um 1: nem o Dado Heroico salva esta jogada.</small>
              )}
              {av.desfecho !== "critico" && minha.karma === 0 && ficha.dadosHeroicos > 0 && heroicoAdianta && (
                <button className={minha.rolagem.umNatural ? "destaque" : ""} onClick={usarHeroico}>
                  ✨ Dado Heroico: rolar de novo
                </button>
              )}
              {cenario && av.desfecho !== "critico" && ficha.dadosPoder > 0 && (
                <button onClick={usarPoder}>🔋 Dado de Poder: +1 dado</button>
              )}
              {av.desfecho === "falha" &&
                (karmaLivre ? (
                  <button onClick={ganharKarmaFalha}>😅 Aceitar a falha: +{fx.karmaPorFalha} Karma</button>
                ) : (
                  <small>Você já ganhou Karma por falha nesta rodada.</small>
                ))}
            </div>
          )}
          {minha.karmaGanho && <div className="detalhe">😅 Falha aceita: +{fx.karmaPorFalha} Karma</div>}

          {!rolando && av.desfecho === "critico" && minha.combate && (
            <div className="critico-area">
              {minha.criticos.length > 0 && (
                <div className="dados-linha criticos">
                  {minha.criticos.map((d, i) => (
                    <div key={i} className="crit-dado">
                      <Dado valor={d.natural} escolhido={valorCritico(d) >= criticoEm} />
                      {d.karma > 0 && <span className="crit-karma">+{d.karma}</span>}
                    </div>
                  ))}
                </div>
              )}
              <div className="golpes">
                ⚔️ {golpesDeCritico(minha.criticos, criticoEm)} Golpe{golpesDeCritico(minha.criticos, criticoEm) > 1 && "s"}
              </div>
              {critAberto(minha.criticos, criticoEm) ? (
                <button className="confirmar-critico" onClick={confirmarCritico}>🎲 Tentar mais um Golpe!</button>
              ) : (
                <div className="opcoes-resultado">
                  {faltaCrit > 0 && faltaCrit <= ficha.karma && (
                    <button className="destaque" onClick={() => karmaNoCritico(faltaCrit)}>💠 Gastar {faltaCrit}: +1 Golpe e continuar</button>
                  )}
                  {ficha.dadosHeroicos > 0 && ultimoCrit?.karma === 0 && (
                    <button onClick={heroicoNoCritico}>✨ Dado Heroico: rolar de novo</button>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {temFicha && (
        <details className="bloco">
          <summary>⭐ Habilidades</summary>
          {fx.habilidades.map((h) => {
            const livre = disponivel(ficha, h, emCombate, rodada);
            const semEscudo = h.efeito === "escudo" && ficha.estilo !== "escudo";
            const morreria = h.efeito === "sofrer" && ficha.vidaAtual <= 1;
            return (
              <div key={h.id} className="habilidade">
                <div>
                  <b>{h.nome}</b> <small>{VOLTA[h.escopo]}</small>
                  <p>{h.desc}</p>
                </div>
                {livre ? (
                  <button disabled={semEscudo || morreria || (h.efeito === "karmaContra" && ficha.karma < 1) || (h.efeito === "barreira" && ficha.barreira)} onClick={() => usarHabilidade(h)}>
                    {semEscudo ? "Sem escudo" : morreria ? "Vida baixa" : h.efeito === "rolar" ? `🎲 ${h.alvo ?? alvo}+` : h.efeito === "karmaContra" ? "💠 1" : "Usar"}
                  </button>
                ) : h.id === "luz-sagrada" ? (
                  <button disabled={ficha.karma < 5}
                    onClick={() => atualizar((f) => ({ karma: f.karma - 5, usos: f.usos.split(",").filter((u) => u !== "d:luz-sagrada").join(",") }))}>
                    Recuperar (5 Karma)
                  </button>
                ) : (
                  <span className="usada">Usada</span>
                )}
                {livre && h.efeito === "escudo" && !semEscudo && ficha.karma >= 5 && (
                  <button onClick={() => usarHabilidade(h, 5)}>Sem quebrar (5 Karma)</button>
                )}
              </div>
            );
          })}
          <div className="habilidade">
            <div>
              <b>📿 Talismã</b> <small>1×/sessão</small>
              <p>Conte uma memória inédita sobre seu objeto da sorte.</p>
            </div>
            {disponivel(ficha, TALISMA, emCombate, rodada) ? (
              <>
                {cenario && <button onClick={() => usarTalisma(1)}>+1 Karma</button>}
                <button onClick={() => usarTalisma(2)}>+2 {cenario ? "(ligada à aventura)" : "Karma"}</button>
              </>
            ) : (
              <span className="usada">Usada</span>
            )}
          </div>
          {fx.compartilhaKarma && <DarKarma ficha={ficha} atualizar={atualizar} logar={logar} mostrarErro={mostrarErro} />}
        </details>
      )}

      {temFicha && (
        <details className="bloco">
          <summary>🎯 Condições, duelo{cenario ? ", miasma e granada" : ""}</summary>
          <div className="chips">
            {condicao("agarrado", "🤼 Agarrado")}
            {condicao("queimando", "🔥 Fogo / veneno")}
            {cenario && condicao("atordoado", "💫 Atordoado")}
          </div>
          {cenario && (
            <>
              <label className="mestre-linha">
                <input type="checkbox" checked={trunfoMiasma} onChange={(e) => setTrunfoMiasma(e.target.checked)} /> Tenho Trunfo
                (alguém com Percepção Extrassensorial por perto, por exemplo)
              </label>
              <button className="rolar-miasma" onClick={rolarMiasma}>
                🟢 Resistir ao Miasma ({dadosMiasma}D6, salva com um 6)
              </button>
            </>
          )}
          <Duelo ficha={ficha} atualizar={atualizar} logar={logar} cenario={cenario} emCombate={emCombate} rodada={rodada} />
          {cenario && <Granada ficha={ficha} atualizar={atualizar} logar={logar} />}
        </details>
      )}

      <Historico log={log} />
      <label className="mestre-linha">
        <input type="checkbox" checked={dados3d} onChange={(e) => { ligarDadosNaMesa(e.target.checked); setDados3d(e.target.checked); }} />
        🎲 Mostrar os dados rolando na mesa (só para mim)
      </label>
    </div>
  );
}
