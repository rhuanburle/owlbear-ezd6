import { useEffect, useState } from "react";

// Posições dos pips para cada face do dado (grade 3x3).
const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export function Dado({
  valor,
  escolhido,
  grande,
  rolando,
}: {
  valor: number;
  escolhido: boolean;
  grande?: boolean;
  rolando?: boolean;
}) {
  // Durante a rolagem, cicla faces aleatórias antes de revelar o valor final.
  const [face, setFace] = useState(valor);
  useEffect(() => {
    if (!rolando) return;
    const id = setInterval(() => setFace(Math.floor(Math.random() * 6) + 1), 80);
    return () => clearInterval(id);
  }, [rolando]);
  const mostrado = rolando ? face : valor;
  return (
    <div
      className={`dado ${rolando ? "" : escolhido ? "escolhido" : "descartado"} ${grande ? "grande" : ""} ${
        rolando ? "rolando" : ""
      }`}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={`pip ${PIPS[mostrado]?.includes(i) ? "on" : ""}`} />
      ))}
    </div>
  );
}

export function Stepper({
  rotulo,
  valor,
  setValor,
  cor,
  min = 0,
  max = 9,
}: {
  rotulo: string;
  valor: number;
  setValor: (n: number) => void;
  cor: string;
  min?: number;
  max?: number;
}) {
  return (
    <div className="stepper">
      <span className="stepper-rotulo" style={{ color: cor }}>
        {rotulo}
      </span>
      <div className="stepper-controles">
        <button onClick={() => setValor(Math.max(min, valor - 1))} aria-label={`menos ${rotulo}`}>
          −
        </button>
        <span className="stepper-valor">{valor}</span>
        <button onClick={() => setValor(Math.min(max, valor + 1))} aria-label={`mais ${rotulo}`}>
          +
        </button>
      </div>
    </div>
  );
}

