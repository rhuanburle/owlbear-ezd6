// Personagens prontas que o mestre entrega quando quiser. São as escolhas das
// 6 fichas prontas de EZD6 e das fichas da mesa; o resto da ficha sai de `montarFicha`.

import { montarFicha } from "./catalogo";
import type { Escolhas } from "./catalogo";
import type { Ficha } from "./ficha";

type Pronta = Pick<Escolhas, "trilhaId" | "especieId" | "inclinacoes" | "aspectos"> &
  Partial<Escolhas> & { nome: string; equipamento: string; pocoes?: string; pergaminhos?: string };

const PRONTAS: Pronta[] = [
  { nome: "Brutamonte", trilhaId: "brutamonte", especieId: "humano", inclinacoes: ["giratorio", "duro", "perigo"],
    aspectos: ["Gladiador campeão", "Nunca demonstra emoções"],
    equipamento: "Corda fina resistente (15 m), vara, faca, bolsa impermeável, mochila, provisões" },
  { nome: "Conjurador(a)", trilhaId: "conjurador", especieId: "humano", inclinacoes: ["bencao", "inspirador", "vontade"],
    circulo: "elementalista", aspectos: ["Sombrio(a) e misterioso(a)", "Sommelier de poções"],
    equipamento: "Arpéu, giz, apito, chifre, cadeado com chave, pote de graxa" },
  { nome: "Desbravador(a)", trilhaId: "desbravador", especieId: "anao", inclinacoes: ["caca-armadilhas", "percepcao", "predestinado"],
    aspectos: ["Sabe tudo sobre pedras preciosas", "Eterno(a) otimista"],
    equipamento: "Kit de escalada (24 pitons), corda (15 m), 5 tochas, martelo, giz, isqueiro, cantil, óleo, pé de cabra, cinzel" },
  { nome: "Escaldo", trilhaId: "escaldo", especieId: "halfling", inclinacoes: ["liso", "inspirador"],
    acaoExtra: "agil", aspectos: ["Grande oratória", "Músico notável"],
    equipamento: "Pedra-ímã, espelho, especiarias, fole, joias falsas, baralho" },
  { nome: "Gatuno(a)", trilhaId: "gatuno", especieId: "humano", inclinacoes: ["felino", "furtividade", "perigo"],
    aspectos: ["Adora desafiar o perigo", "Gosta de provar que faz o impossível"],
    equipamento: "Antídoto, bebida forte, dados de osso, estrepes, ferramentas, bolso escondido" },
  { nome: "Mestre(a) das Feras", trilhaId: "feras", especieId: "humano", inclinacoes: ["bencao", "felino", "perigo"],
    aspectos: ["Conhece herbalismo", "Olfato muito refinado"],
    equipamento: "Sais aromáticos, água benta, perfume, luneta, símbolo sagrado, algemas" },
  { nome: "Necro", trilhaId: "conjurador", especieId: "humano", inclinacoes: ["familiar", "bencao", "alquimista"],
    circulo: "necromante", aspectos: ["A morte não é o fim", "Nunca deixa uma alma presa"], armas: "Cajado de Osso",
    equipamento: "Moeda de chumbo em branco, chave do ossuário, caderno de nomes dos mortos",
    pocoes: "2 de cura", pergaminhos: "2 pergaminhos aleatórios (sorteie com o mestre)" },
];

export const FICHAS_PRONTAS: { nome: string; ficha: Partial<Ficha> }[] = PRONTAS.map(({ equipamento, pocoes, pergaminhos = "", ...p }) => ({
  nome: p.nome,
  ficha: {
    ...montarFicha({ traquejo: "", circulo: "", acaoExtra: "", armas: "", ...p }, false),
    equipamento,
    ...(pocoes ? { pocoes } : {}),
    pergaminhos, // as 6 fichas impressas não trazem pergaminhos
  },
}));
