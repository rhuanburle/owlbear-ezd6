import { useState } from "react";
import {
  ACOES, CIRCULOS, ESPECIES, INCLINACOES, NOME_LISTA, TRILHAS, TRILHAS_MD, faltamPorLista,
  inclinacaoRepetida, listasDe, montarFicha, quantasInclinacoes, semSobras, trilhaPorId,
} from "./catalogo";
import type { Escolhas } from "./catalogo";
import type { Ficha } from "./ficha";
import "./CriarPersonagem.css";

interface Props {
  cenario: boolean;
  concluir: (f: Partial<Ficha>) => void;
  cancelar: () => void;
}

const VAZIO: Escolhas = {
  nome: "", trilhaId: "", especieId: "", inclinacoes: [], traquejo: "", circulo: "",
  acaoExtra: "", aspectos: ["", ""], armas: "",
};

const sortear = <T,>(l: T[]): T => l[Math.floor(Math.random() * l.length)];

function Cartao({ nome, desc, ativo, desligado, onClick }: {
  nome: string; desc: string; ativo: boolean; desligado?: boolean; onClick: () => void;
}) {
  return (
    <button className={`cartao ${ativo ? "ativo" : ""}`} disabled={desligado} onClick={onClick} aria-pressed={ativo}>
      <b>{ativo ? "✅ " : ""}{nome}</b>
      <small>{desc}</small>
    </button>
  );
}

export default function CriarPersonagem({ cenario, concluir, cancelar }: Props) {
  const [e, setE] = useState<Escolhas>(VAZIO);
  const [passo, setPasso] = useState(0);
  const mudar = (p: Partial<Escolhas>) => setE((x) => ({ ...x, ...p }));

  const trilhas = cenario ? TRILHAS_MD : TRILHAS;
  const trilha = trilhaPorId(e.trilhaId);
  const total = quantasInclinacoes(e, cenario);
  const faltam = faltamPorLista(e);
  const restam = total - e.inclinacoes.length;

  // Só os passos que esta personagem precisa.
  const passos = [
    { id: "trilha", titulo: "Quem é você?", ok: !!e.nome.trim() && !!trilha },
    ...(cenario ? [] : [{ id: "especie", titulo: "Sua espécie", ok: !!e.especieId }]),
    { id: "inclinacoes", titulo: `Escolha ${total} inclinações`, ok: restam === 0 && faltam.length === 0 },
    ...(trilha?.traquejos ? [{ id: "traquejo", titulo: "Escolha 1 traquejo", ok: !!e.traquejo }] : []),
    ...(trilha?.circulo ? [{ id: "circulo", titulo: "Seu Círculo de Feitiçaria", ok: !!e.circulo }] : []),
    ...(trilha?.escolheAcao ? [{ id: "acao", titulo: "Em que mais você é bom?", ok: !!e.acaoExtra }] : []),
    { id: "final", titulo: "Toques finais", ok: true },
  ];
  const atual = passos[Math.min(passo, passos.length - 1)];
  const ultimo = passo >= passos.length - 1;

  const listas = listasDe(e.trilhaId, e.inclinacoes);
  const cheia = (l: (typeof listas)[number], ids: string[]) =>
    !!l.max && INCLINACOES[l.lista].filter((i) => ids.includes(i.id)).length >= l.max;

  function alternarIncl(id: string) {
    if (e.inclinacoes.includes(id)) mudar({ inclinacoes: semSobras(e.trilhaId, e.inclinacoes.filter((x) => x !== id)) });
    else if (restam > 0) mudar({ inclinacoes: [...e.inclinacoes, id] });
  }

  /** Escolhe tudo ao acaso, primeiro o mínimo de cada lista. */
  function sortearIncl() {
    let ids: string[] = [];
    while (ids.length < quantasInclinacoes({ ...e, inclinacoes: ids }, cenario)) {
      const todas = listasDe(e.trilhaId, ids);
      const devendo = todas.filter((l) => INCLINACOES[l.lista].filter((i) => ids.includes(i.id)).length < l.min);
      const de = devendo.length > 0 ? devendo : todas.filter((l) => !cheia(l, ids));
      ids = [...ids, sortear(de.flatMap((l) => INCLINACOES[l.lista])
        .filter((i) => !ids.includes(i.id) && !inclinacaoRepetida(e.trilhaId, i))).id];
    }
    mudar({ inclinacoes: ids });
  }

  return (
    <div className="criar">
      <div className="criar-topo">
        <button onClick={passo === 0 ? cancelar : () => setPasso(passo - 1)}>← {passo === 0 ? "Sair" : "Voltar"}</button>
        <span>Passo {passo + 1} de {passos.length}</span>
      </div>
      <h2>{atual.titulo}</h2>

      {atual.id === "trilha" && (
        <>
          <input
            className="criar-nome"
            value={e.nome}
            placeholder="Nome da personagem"
            maxLength={40}
            onChange={(ev) => mudar({ nome: ev.target.value })}
          />
          <div className="cartoes">
            {trilhas.map((x) => (
              <Cartao
                key={x.id}
                nome={x.nome}
                desc={x.desc}
                ativo={e.trilhaId === x.id}
                onClick={() => mudar({ trilhaId: x.id, inclinacoes: [], traquejo: "", circulo: "", acaoExtra: "" })}
              />
            ))}
          </div>
        </>
      )}

      {atual.id === "especie" && (
        <div className="cartoes">
          {ESPECIES.map((x) => (
            <Cartao key={x.id} nome={x.nome} desc={x.desc} ativo={e.especieId === x.id}
              onClick={() => mudar({ especieId: x.id, inclinacoes: [] })} />
          ))}
        </div>
      )}

      {atual.id === "inclinacoes" && (
        <>
          <div className="criar-contagem">
            {restam > 0 ? `Faltam ${restam}` : faltam.length === 0 ? "Pronto!" : "Troque alguma"}
            {faltam.length > 0 && ` · mínimo: ${faltam.join(" e ")}`}
            <button onClick={sortearIncl}>🎲 Sortear</button>
          </div>
          {listas.map((l) => (
            <div key={l.lista}>
              {listas.length > 1 && <h3>{NOME_LISTA[l.lista]}{l.max && " (escolha 1)"}</h3>}
              <div className="cartoes">
                {INCLINACOES[l.lista].map((i) => {
                  const repetida = inclinacaoRepetida(e.trilhaId, i);
                  const ativo = e.inclinacoes.includes(i.id);
                  return (
                    <Cartao key={i.id} nome={i.nome} desc={repetida ? "Sua Trilha já tem isso." : i.desc}
                      ativo={ativo} desligado={repetida || (!ativo && (restam === 0 || cheia(l, e.inclinacoes)))} onClick={() => alternarIncl(i.id)} />
                  );
                })}
              </div>
            </div>
          ))}
        </>
      )}

      {atual.id === "traquejo" && (
        <div className="cartoes">
          {trilha?.traquejos?.map((x) => (
            <Cartao key={x.id} nome={x.nome} desc={x.desc} ativo={e.traquejo === x.id} onClick={() => mudar({ traquejo: x.id })} />
          ))}
        </div>
      )}

      {atual.id === "circulo" && (
        <div className="cartoes">
          {CIRCULOS.map((x) => (
            <Cartao key={x.id} nome={x.nome} desc={x.desc} ativo={e.circulo === x.id} onClick={() => mudar({ circulo: x.id })} />
          ))}
        </div>
      )}

      {atual.id === "acao" && (
        <div className="cartoes">
          {ACOES.filter((a) => a.id !== "outro" && !a.md).map((a) => (
            <Cartao key={a.id} nome={`${a.icone} ${a.nome}`} desc="Você ganha Trunfo nesta ação."
              ativo={e.acaoExtra === a.id} onClick={() => mudar({ acaoExtra: a.id })} />
          ))}
        </div>
      )}

      {atual.id === "final" && (
        <div className="criar-final">
          <p>Tudo aqui é opcional: dá para completar depois, na Ficha.</p>
          {[0, 1].map((i) => (
            <label key={i}>
              Aspecto {i + 1}: algo marcante sobre você
              <input
                value={e.aspectos[i]}
                maxLength={60}
                placeholder={i === 0 ? "Ex.: cresci num circo" : "Ex.: nunca esqueço um rosto"}
                onChange={(ev) => mudar({ aspectos: e.aspectos.map((a, j) => (j === i ? ev.target.value : a)) })}
              />
            </label>
          ))}
          <label>
            Armas
            <input value={e.armas} maxLength={120} placeholder="Ex.: espada e arco" onChange={(ev) => mudar({ armas: ev.target.value })} />
          </label>
          <p>Combine o restante do equipamento com o mestre.</p>
        </div>
      )}

      <button
        className="rolar criar-avancar"
        disabled={!atual.ok}
        onClick={() => (ultimo ? concluir(montarFicha(e, cenario)) : setPasso(passo + 1))}
      >
        {ultimo ? "✨ Criar personagem" : "Continuar →"}
      </button>
    </div>
  );
}
