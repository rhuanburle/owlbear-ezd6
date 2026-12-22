import { useEffect, useRef, useState } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { CANAL_DADOS, dadosNaMesaLigados } from "./dadosMesa";
import type { MensagemDados } from "./dadosMesa";
import { dentroDoOwlbear, quandoPronto } from "./obr";

const SO_NO_PAINEL = 700;
const ESPERA_MAX = 4000; // se a camada 3D não responder, o painel mostra o resultado assim mesmo

const ouvintes = new Set<(id: string) => void>();
/** Fora do Owlbear não há mensagens: a camada 3D avisa direto. */
export const avisarQueAssentou = (id: string) => ouvintes.forEach((f) => f(id));

/** Segura o resultado no painel até os dados pararem na mesa. */
export function useRolando(): [boolean, (id: string) => void] {
  const [rolando, setRolando] = useState(false);
  const idRef = useRef("");
  const timer = useRef(0);

  useEffect(() => {
    const parou = (id: string) => {
      if (id !== idRef.current) return;
      clearTimeout(timer.current);
      setRolando(false);
    };
    ouvintes.add(parou);
    // Só dá para escutar o Owlbear depois de pronto; o componente pode já ter saído da tela.
    let cancelar = () => {};
    let saiu = false;
    if (dentroDoOwlbear) {
      quandoPronto(() => {
        if (saiu) return;
        cancelar = OBR.broadcast.onMessage(CANAL_DADOS, (ev) => {
          const m = ev.data as MensagemDados;
          if (m.tipo === "assentou") parou(m.id);
        });
      });
    }
    return () => {
      saiu = true;
      ouvintes.delete(parou);
      cancelar();
      clearTimeout(timer.current);
    };
  }, []);

  return [
    rolando,
    (id) => {
      idRef.current = id;
      setRolando(true);
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setRolando(false), dadosNaMesaLigados() ? ESPERA_MAX : SO_NO_PAINEL);
    },
  ];
}
