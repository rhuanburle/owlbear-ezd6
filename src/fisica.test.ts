import { expect, it } from "vitest";
import { faceDeCima, jogarDados } from "./dados3d";

it("os dados param deitados, separados e dentro da área visível, sem travar a tela", () => {
  const zona = { x0: -4, x1: 9, z0: -5, z1: 5 };
  const inicio = performance.now();
  for (const n of [1, 2, 3, 6]) {
    for (let v = 0; v < 5; v++) {
      const fins = jogarDados(n, zona, []).map((q) => q[q.length - 1]);
      for (const { p, q } of fins) {
        expect(faceDeCima(q).reto).toBeGreaterThan(0.99);
        expect(p.y).toBeLessThan(0.6);
        expect(p.x > zona.x0 && p.x < zona.x1 && p.z > zona.z0 && p.z < zona.z1).toBe(true);
      }
    }
  }
  expect((performance.now() - inicio) / 20).toBeLessThan(600); // média por jogada, em ms
});

it("em tela estreita, muitos dados ganham mais espaço em vez de se empilhar", () => {
  const zona = { x0: -3.2, x1: 3.2, z0: 2, z1: 5.2, topo: -5 };
  let empilhados = 0;
  for (let v = 0; v < 10; v++) empilhados += jogarDados(6, zona, []).filter((q) => q[q.length - 1].p.y > 0.6).length;
  expect(empilhados).toBeLessThan(3);
});
