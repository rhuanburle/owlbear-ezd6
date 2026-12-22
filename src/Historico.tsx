import { resumir } from "./log";
import type { LogEntry } from "./obr";

export default function Historico({ log }: { log: LogEntry[] }) {
  return (
    <section className="historico">
      <h2>Histórico</h2>
      {log.length === 0 && <p className="vazio">Nenhuma rolagem ainda.</p>}
      <ul>
        {log.map((entry) => {
          const r = resumir(entry);
          return (
            <li key={entry.id} className={`desfecho-${r.desfecho}`}>
              <span className="autor" style={{ color: entry.cor }}>
                {entry.autor}
              </span>
              <span className="mini-dados">
                {r.icone}{" "}
                {r.dados.map((d, i) => (
                  <b key={i} className={d.vale ? "vale" : ""}>
                    {d.valor}
                  </b>
                ))}
              </span>
              <span className="alvo-mini">{r.extra}</span>
              <span className="desfecho-mini">{r.texto}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
