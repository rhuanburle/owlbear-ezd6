import { useEffect, useState } from "react";
import {
  ACOES, INCLINACOES, NOME_LISTA, inclinacaoPorId, inclinacaoRepetida, lista, mutacoesPendentes, opcoesDe, trilhaPorId,
} from "./catalogo";
import type { Opcao } from "./catalogo";
import type { Rodada } from "./ezd6";
import { aoMudarFichas, chaveFicha, dentroDoOwlbear, obterTodasFichas } from "./obr";
import type { FichaSalva } from "./obr";
import { NIVEIS_RIQUEZA, PADROES_VIDA, textoArmadura } from "./ficha";
import type { Ficha } from "./ficha";
import { disponivel, marcarUso } from "./sessao";
import "./FichaView.css";

interface Props {
  ficha: Ficha;
  atualizar: (patch: Partial<Ficha> | ((f: Ficha) => Partial<Ficha>)) => void;
  /** Cenário "Mundo Devastado" ligado: mostra os trackers extras (miasma, poder, contaminação…). */
  cenario?: boolean;
  emCombate: boolean;
  rodada: Rodada;
  /** Assume outra ficha desta sala (null = nova em branco). */
  trocarFicha: (chave: string | null) => void;
  /** Abre a criação guiada. */
  recriar: () => void;
}

const CONTAGIOS: { id: Ficha["contagio"]; nome: string }[] = [
  { id: "nenhum", nome: "Sadio" },
  { id: "debilitado", nome: "Debilitado" },
  { id: "doente", nome: "Doente" },
];

function Campo({
  rotulo,
  valor,
  onChange,
  area,
  linhas = 2,
  placeholder,
}: {
  rotulo: string;
  valor: string;
  onChange: (v: string) => void;
  area?: boolean;
  linhas?: number;
  placeholder?: string;
}) {
  return (
    <label className="campo">
      <span className="campo-rotulo">{rotulo}</span>
      {area ? (
        <textarea
          value={valor}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          rows={linhas}
        />
      ) : (
        <input value={valor} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}

/** Reencontrar a própria ficha depois de trocar de navegador ou aparelho. */
function TrocarFicha({ semNome, trocar }: { semNome: boolean; trocar: Props["trocarFicha"] }) {
  const [fichas, setFichas] = useState<FichaSalva[]>([]);
  useEffect(() => {
    obterTodasFichas().then(setFichas);
    return aoMudarFichas(setFichas);
  }, []);
  const outras = fichas.filter((f) => f.chave !== chaveFicha() && f.ficha.nome.trim() && !f.ficha.pronta);
  if (semNome && outras.length === 0) return null;
  return (
    <details className="trocar-ficha">
      <summary>{semNome ? "🔎 Já tem uma ficha nesta sala?" : "🔄 Trocar de ficha"}</summary>
      <p>Trocou de aparelho? Toque na sua personagem para continuar de onde parou.</p>
      {outras.map((f) => (
        <button key={f.chave} className="ficha-btn" onClick={() => trocar(f.chave)}>
          {f.ficha.nome}
          {f.ficha.trilha && ` · ${f.ficha.trilha}`}
        </button>
      ))}
      {!semNome && (
        <button className="ficha-btn" onClick={() => trocar(null)}>
          ➕ Nova ficha em branco (a atual continua na sala)
        </button>
      )}
    </details>
  );
}

/** Vantagens compradas com XP (Mundo Devastado, pág. 109). */
function LojaXP({ ficha, atualizar, emCombate, rodada }: Pick<Props, "ficha" | "atualizar" | "emCombate" | "rodada">) {
  const trilha = trilhaPorId(ficha.trilhaId);
  const tem = lista(ficha.inclIds);
  const comprar = (custo: number, ganho: (f: Ficha) => Partial<Ficha>) =>
    atualizar((f) => (f.xp < custo ? {} : { xp: f.xp - custo, ...ganho(f) }));
  // Vida de Trilha; a Máquina de Combate soma por fora dos 2 Golpes que o XP compra.
  const vidaBase = trilha
    ? trilha.vida + opcoesDe(ficha).reduce((s, o) => s + (o.fx?.vida ?? 0), 0)
    : Infinity;
  const TROCA = { id: "troca-poder", escopo: "rodada" as const };
  const podeTrocar = disponivel(ficha, TROCA, emCombate, rodada);
  const talentos = INCLINACOES.talento.filter((i) => tem.includes(i.id)).length;
  /** Acrescenta a inclinação e o que ela muda na ficha. */
  const somar = (f: Ficha, nova: Opcao): Partial<Ficha> => ({
    inclIds: [...lista(f.inclIds), nova.id].join(","),
    inclinacoes: `${f.inclinacoes}\n${nova.nome}`.trim(),
    suprimentosMax: f.suprimentosMax + (nova.fx?.suprimentosMax ?? 0),
    armadura: f.armadura === 0 ? 0 : Math.max(2, f.armadura - (nova.fx?.armadura ?? 0)),
    karmaSessao: Math.max(f.karmaSessao, nova.fx?.karmaSessao ?? 0),
  });
  const outroTraquejo = trilha?.traquejos?.find((x) => !lista(ficha.traquejo).includes(x.id));
  return (
    <details className="bloco">
      <summary>📈 Experiência: {ficha.xp} XP</summary>
      <div className="mestre-linha">
        <button className="ficha-btn" onClick={() => atualizar((f) => ({ xp: Math.max(0, f.xp - 1) }))}>− XP</button>
        <button className="ficha-btn" onClick={() => atualizar((f) => ({ xp: f.xp + 1 }))}>+ XP</button>
      </div>
      <button className="ficha-btn" disabled={ficha.xp < 2 || ficha.dadosPoderMax >= 6}
        onClick={() => comprar(2, (f) => ({ dadosPoderMax: f.dadosPoderMax + 1, dadosPoder: f.dadosPoder + 1 }))}>
        🔋 +1 Dado de Poder (2 XP, até 6)
      </button>
      <button className="ficha-btn" disabled={ficha.xp < 4 || ficha.vidaMax >= vidaBase + 2}
        onClick={() => comprar(4, (f) => ({ vidaMax: f.vidaMax + 1, vidaAtual: f.vidaAtual + 1 }))}>
        ❤️ +1 Golpe de Vida (4 XP, até 2 vezes)
      </button>
      {outroTraquejo && (
        <button className="ficha-btn" disabled={ficha.xp < 4}
          onClick={() => comprar(4, (f) => ({
            traquejo: [...lista(f.traquejo), outroTraquejo.id].join(","),
            vidaMax: f.vidaMax + (outroTraquejo.fx?.vida ?? 0),
            vidaAtual: f.vidaAtual + (outroTraquejo.fx?.vida ?? 0),
            trunfosHabilidades: `${f.trunfosHabilidades}\n${outroTraquejo.nome}`.trim(),
          }))}>
          ⭐ {outroTraquejo.nome} (4 XP)
        </button>
      )}
      {trilha && (
        <select value="" disabled={ficha.xp < 3} aria-label="Comprar inclinação"
          onChange={(e) => {
            const nova = inclinacaoPorId(e.target.value);
            if (!nova) return;
            comprar(3, (f) => somar(f, nova));
          }}>
          <option value="">Comprar inclinação (3 XP)…</option>
          {trilha.listas.flatMap((l) => INCLINACOES[l.lista]).filter((i) => !tem.includes(i.id) && !inclinacaoRepetida(ficha.trilhaId, i)).map((i) => (
            <option key={i.id} value={i.id}>{i.nome}: {i.desc}</option>
          ))}
        </select>
      )}
      {mutacoesPendentes(ficha).map((l) => (
        <select key={l} value="" aria-label={`Escolher de ${NOME_LISTA[l]}`}
          onChange={(e) => {
            const nova = inclinacaoPorId(e.target.value);
            if (nova) atualizar((f) => somar(f, nova));
          }}>
          <option value="">Escolher 1 de {NOME_LISTA[l]} (já incluída)…</option>
          {INCLINACOES[l].map((i) => <option key={i.id} value={i.id}>{i.nome}: {i.desc}</option>)}
        </select>
      ))}
      <small>Pelo menos metade das inclinações deve ser de Talentos (você tem {talentos} de {tem.length}).</small>
      <div className="mestre-linha">
        <button className="ficha-btn" disabled={ficha.dadosPoder < 1 || !podeTrocar}
          onClick={() => atualizar((f) => ({ dadosPoder: f.dadosPoder - 1, karma: f.karma + 2, usos: marcarUso(f, TROCA, emCombate, rodada) }))}>
          🔋 → +2 Karma
        </button>
        <button className="ficha-btn" disabled={ficha.dadosPoder < 2 || !podeTrocar || ficha.dadosHeroicos >= Math.max(1, ficha.heroicosSessao)}
          onClick={() => atualizar((f) => ({ dadosPoder: f.dadosPoder - 2, dadosHeroicos: f.dadosHeroicos + 1, usos: marcarUso(f, TROCA, emCombate, rodada) }))}>
          🔋🔋 → +1 Dado Heroico
        </button>
      </div>
    </details>
  );
}

export default function FichaView({ ficha, atualizar, cenario = false, emCombate, rodada, trocarFicha, recriar }: Props) {
  const treinadas = lista(ficha.trunfosExtras);
  const conhecidas = opcoesDe(ficha);

  return (
    <div className="ficha">
      {/* Cabeçalho estilo EZ D6 */}
      <div className="ficha-topo">
        <div className="ficha-logo">
          EZ<span>D6</span>
        </div>
        <label className="campo campo-nome">
          <span className="campo-rotulo">Nome</span>
          <input
            value={ficha.nome}
            placeholder="Nome do herói"
            onChange={(e) => atualizar({ nome: e.target.value })}
          />
        </label>
      </div>

      {dentroDoOwlbear && <TrocarFicha semNome={!ficha.nome.trim()} trocar={trocarFicha} />}

      <div className="ficha-linha">
        <Campo rotulo="Espécie" valor={ficha.especie} onChange={(v) => atualizar({ especie: v })} />
        <Campo rotulo="Trilha Heroica" valor={ficha.trilha} onChange={(v) => atualizar({ trilha: v })} />
      </div>

      {/* Vida + Armadura (topo, como na ficha original) */}
      <section className="mec">
        <div className="mec-bloco vida">
          <h3>❤️ Vida</h3>
          <div className="mec-controle">
            <button onClick={() => atualizar((f) => ({ vidaAtual: Math.max(0, f.vidaAtual - 1) }))}>−</button>
            <span className="mec-valor">
              {ficha.vidaAtual}
              <small>/{ficha.vidaMax}</small>
            </span>
            <button
              onClick={() => atualizar((f) => ({ vidaAtual: Math.min(f.vidaMax, f.vidaAtual + 1) }))}
            >
              +
            </button>
          </div>
          <label className="mec-mini">
            Máx
            <input
              type="number"
              min={1}
              value={ficha.vidaMax}
              onChange={(e) => {
                const max = Math.max(1, Number(e.target.value) || 1);
                atualizar((f) => ({ vidaMax: max, vidaAtual: Math.min(f.vidaAtual, max) }));
              }}
            />
          </label>
        </div>

        <div className="mec-bloco armadura">
          <h3>🛡️ Armadura</h3>
          <select value={ficha.armadura} onChange={(e) => atualizar({ armadura: Number(e.target.value) })}>
            <option value={0}>Sem armadura</option>
            <option value={5}>5-6 (comum)</option>
            <option value={4}>4-6 (forte)</option>
            <option value={6}>6 (fraca)</option>
            <option value={3}>3-6</option>
            <option value={2}>2-6</option>
          </select>
          <div className="mec-mini">Ignora golpe: {textoArmadura(ficha.armadura)}</div>
          <label className="mec-mini">
            {cenario ? "Evasiva" : "Milagrosa"}{" "}
            <select value={ficha.milagrosa} onChange={(e) => atualizar({ milagrosa: Number(e.target.value) })}>
              {[2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {textoArmadura(n)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {/* Cenário "Mundo Devastado": trackers extras (só quando o cenário está ligado) */}
      {cenario && (
        <section className="md-secao">
          <h3 className="md-titulo">🌫️ Mundo Devastado</h3>

          <div className="md-grade">
            <div className="mec-bloco">
              <h3>🟢 Resistência ao Miasma</h3>
              <div className="mec-controle">
                <button
                  onClick={() => atualizar((f) => ({ resistenciaMiasma: Math.max(1, f.resistenciaMiasma - 1) }))}
                >
                  −
                </button>
                <span className="mec-valor">{ficha.resistenciaMiasma}D6</span>
                <button
                  onClick={() => atualizar((f) => ({ resistenciaMiasma: Math.min(6, f.resistenciaMiasma + 1) }))}
                >
                  +
                </button>
              </div>
              <div className="mec-mini nota">Salva com um 6.</div>
            </div>

            <div className="mec-bloco">
              <h3>🔋 Dados de Poder</h3>
              <div className="mec-controle">
                <button onClick={() => atualizar((f) => ({ dadosPoder: Math.max(0, f.dadosPoder - 1) }))}>−</button>
                <span className="mec-valor">
                  {ficha.dadosPoder}
                  <small>/{ficha.dadosPoderMax}</small>
                </span>
                <button
                  onClick={() =>
                    atualizar((f) => ({ dadosPoder: Math.min(f.dadosPoderMax, f.dadosPoder + 1) }))
                  }
                >
                  +
                </button>
              </div>
              <label className="mec-mini">
                Máx
                <input
                  type="number"
                  min={0}
                  value={ficha.dadosPoderMax}
                  onChange={(e) => {
                    const max = Math.max(0, Number(e.target.value) || 0);
                    atualizar((f) => ({ dadosPoderMax: max, dadosPoder: Math.min(f.dadosPoder, max) }));
                  }}
                />
              </label>
              <button
                className="ficha-btn"
                disabled={ficha.dadosPoderMax === 0}
                onClick={() => atualizar((f) => ({ dadosPoder: f.dadosPoderMax }))}
              >
                Recuperar todos
              </button>
            </div>
          </div>

          <label className="md-escudo">
            <input
              type="checkbox"
              checked={ficha.escudo}
              onChange={(e) => atualizar({ escudo: e.target.checked })}
            />
            🛡️ Tenho escudo <small>(2ª salvaguarda de armadura por rodada)</small>
          </label>

          <div className="mec-bloco md-contaminacao">
            <h3>☣️ Contaminação</h3>
            <div className="mec-controle">
              <button onClick={() => atualizar((f) => ({ contaminacao: Math.max(0, f.contaminacao - 1) }))}>
                −
              </button>
              <span className={`mec-valor ${ficha.contaminacao >= 3 ? "perigo-txt" : ""}`}>
                {ficha.contaminacao}
                <small>/3</small>
              </span>
              <button onClick={() => atualizar((f) => ({ contaminacao: Math.min(3, f.contaminacao + 1) }))}>
                +
              </button>
            </div>
            {ficha.contaminacao >= 3 ? (
              <button
                className="ficha-btn perigo"
                onClick={() =>
                  atualizar((f) => {
                    const vidaMax = Math.max(1, f.vidaMax - 1);
                    return { vidaMax, vidaAtual: Math.min(f.vidaAtual, vidaMax), contaminacao: 0 };
                  })
                }
              >
                💥 Purgar (−1 Golpe permanente)
              </button>
            ) : (
              <div className="mec-mini nota">Em 3, perde 1 Golpe permanente.</div>
            )}
          </div>

          <div className="padrao-vida">
            <span className="campo-rotulo">Contágio</span>
            <div className="padrao-opcoes">
              {CONTAGIOS.map((c) => (
                <button
                  key={c.id}
                  className={`padrao-opcao ${ficha.contagio === c.id ? "ativo" : ""}`}
                  onClick={() => atualizar({ contagio: c.id })}
                >
                  <span className="radio" />
                  {c.nome}
                </button>
              ))}
            </div>
            {ficha.contagio !== "nenhum" && (
              <div className="mec-mini nota">
                {ficha.contagio === "debilitado"
                  ? "Debilitado: Estorvo em tudo. Depois de comer e dormir, passe numa salvaguarda evasiva para se curar."
                  : "Doente: Estorvo em tudo e perde 1 Golpe/dia; só cura com fármacos."}
              </div>
            )}
          </div>

          {/* Suprimentos (pág. 45) */}
          <div className="mec-bloco">
            <h3>🥫 Suprimentos</h3>
            <div className="mec-controle">
              <button onClick={() => atualizar((f) => ({ suprimentos: Math.max(0, f.suprimentos - 1) }))}>−</button>
              <span className="mec-valor">
                {ficha.suprimentos}
                <small>/{ficha.suprimentosMax}</small>
              </span>
              <button
                onClick={() => atualizar((f) => ({ suprimentos: Math.min(f.suprimentosMax, f.suprimentos + 1) }))}
              >
                +
              </button>
            </div>
            <label className="mec-mini">
              Máx
              <input
                type="number"
                min={0}
                value={ficha.suprimentosMax}
                onChange={(e) => {
                  const max = Math.max(0, Number(e.target.value) || 0);
                  atualizar((f) => ({ suprimentosMax: max, suprimentos: Math.min(f.suprimentos, max) }));
                }}
              />
            </label>
            <div className="mec-mini nota">−1/dia · tiroteio −1 (rifle de assalto ou SMG −2)</div>
          </div>

          <LojaXP ficha={ficha} atualizar={atualizar} emCombate={emCombate} rodada={rodada} />
        </section>
      )}

      {conhecidas.length > 0 && (
        <details className="bloco">
          <summary>📖 O que eu sei fazer</summary>
          {conhecidas.map((o) => (
            <p key={o.id} className="resumo-opcao">
              <b>{o.nome}:</b> {o.desc}
            </p>
          ))}
        </details>
      )}

      <details className="bloco" open={conhecidas.length === 0 && !!ficha.nome.trim()}>
        <summary>★ Ações em que sou treinado</summary>
        <p className="resumo-opcao">
          Toque para ganhar Trunfo automático nessas ações
          {conhecidas.length > 0 && ", além do que sua personagem já tem"}.
        </p>
        <div className="chips">
          {ACOES.filter((a) => a.id !== "outro" && (!a.md || cenario)).map((a) => (
            <button
              key={a.id}
              className={treinadas.includes(a.id) ? "ativo" : ""}
              onClick={() =>
                atualizar({
                  trunfosExtras: (treinadas.includes(a.id)
                    ? treinadas.filter((x) => x !== a.id)
                    : [...treinadas, a.id]
                  ).join(","),
                })
              }
            >
              {a.icone} {a.nome}
            </button>
          ))}
        </div>
      </details>

      {/* Campos descritivos, na ordem da ficha */}
      <Campo
        rotulo="Trunfos e Habilidades de Trilha Heroica"
        valor={ficha.trunfosHabilidades}
        onChange={(v) => atualizar({ trunfosHabilidades: v })}
        area
        linhas={3}
      />
      <Campo rotulo="Inclinações" valor={ficha.inclinacoes} onChange={(v) => atualizar({ inclinacoes: v })} area />
      <Campo rotulo="Aspectos" valor={ficha.aspectos} onChange={(v) => atualizar({ aspectos: v })} area />
      <Campo
        rotulo="Círculo de Feitiçaria"
        valor={ficha.circuloFeiticaria}
        onChange={(v) => atualizar({ circuloFeiticaria: v })}
        area
      />
      <Campo
        rotulo="Equipamentos"
        valor={ficha.equipamento}
        onChange={(v) => atualizar({ equipamento: v })}
        area
        linhas={3}
      />
      <Campo rotulo="Armas" valor={ficha.armas} onChange={(v) => atualizar({ armas: v })} area />
      <Campo rotulo="Poções" valor={ficha.pocoes} onChange={(v) => atualizar({ pocoes: v })} area />
      <Campo rotulo="Pergaminhos" valor={ficha.pergaminhos} onChange={(v) => atualizar({ pergaminhos: v })} area />

      {/* Karma + Dado Heroico (rodapé, como na ficha original) */}
      <section className="mec">
        <div className="mec-bloco karma">
          <h3>💠 Karma</h3>
          <div className="mec-controle">
            <button onClick={() => atualizar((f) => ({ karma: Math.max(0, f.karma - 1) }))}>−</button>
            <span className="mec-valor">{ficha.karma}</span>
            <button onClick={() => atualizar((f) => ({ karma: f.karma + 1 }))}>+</button>
          </div>
          <label className="mec-mini">
            Por sessão
            <input type="number" min={0} value={ficha.karmaSessao}
              onChange={(e) => atualizar({ karmaSessao: Math.max(0, Number(e.target.value) || 0) })} />
          </label>
        </div>

        <div className="mec-bloco heroico">
          <h3>✨ Dado Heroico</h3>
          <label className="mec-mini">
            Por sessão
            <input type="number" min={0} value={ficha.heroicosSessao}
              onChange={(e) => atualizar({ heroicosSessao: Math.max(0, Number(e.target.value) || 0) })} />
          </label>
          <div className="mec-controle">
            <button onClick={() => atualizar((f) => ({ dadosHeroicos: Math.max(0, f.dadosHeroicos - 1) }))}>
              −
            </button>
            <span className="mec-valor">{ficha.dadosHeroicos}</span>
            <button onClick={() => atualizar((f) => ({ dadosHeroicos: f.dadosHeroicos + 1 }))}>+</button>
          </div>
          <button
            className="ficha-btn"
            disabled={ficha.karma < 5}
            onClick={() => atualizar((f) => ({ dadosHeroicos: f.dadosHeroicos + 1, karma: f.karma - 5 }))}
          >
            Recuperar (−5 Karma)
          </button>
        </div>
      </section>

      {/* Padrão de Vida (fantasia) ou Nível de Riqueza (Mundo Devastado) */}
      <div className="padrao-vida">
        <span className="campo-rotulo">{cenario ? "Nível de Riqueza" : "Padrão de Vida"}</span>
        <div className="padrao-opcoes">
          {(cenario ? NIVEIS_RIQUEZA : PADROES_VIDA).map((p) => (
            <button
              key={p}
              className={`padrao-opcao ${ficha.padraoVida === p ? "ativo" : ""}`}
              onClick={() => atualizar({ padraoVida: p })}
            >
              <span className="radio" />
              {p}
            </button>
          ))}
        </div>
      </div>

      {ficha.nome.trim() && (
        <button className="ficha-btn" onClick={recriar}>
          ✨ Refazer com a criação guiada (substitui os dados desta ficha)
        </button>
      )}
    </div>
  );
}
