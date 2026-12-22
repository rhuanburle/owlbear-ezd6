# EZD6 Toolkit — extensão para Owlbear Rodeo

Extensão **não-oficial** para o [Owlbear Rodeo](https://www.owlbear.rodeo/) que
automatiza o sistema de RPG **EZD6** (em português), pensada para facilitar a
jogatina — inclusive com crianças.

**🔗 Extensão publicada:** https://owlbear-ezd6.web.app

## 📥 Como instalar no Owlbear Rodeo

1. No Owlbear, abra o menu de **perfil** → **Add Extension**.
2. Cole a URL do manifest:
   ```
   https://owlbear-ezd6.web.app/manifest.json
   ```
3. Confirme. A extensão (ícone de dado verde 🟢) aparece na barra de ferramentas.

### Para a sua mesa (jogadores)

O **mestre** (dono da sala) habilita a extensão nas configurações da sala. Os
**jogadores que entram pelo link da sala já recebem a extensão automaticamente** —
não precisam instalar nem colar a URL.

> Em breve também no catálogo oficial ([extensions.owlbear.rodeo](https://extensions.owlbear.rodeo/)),
> para instalar com 1 clique (submissão em revisão).

## ✨ Recursos

- ✨ **Criação guiada**: trilha, espécie e inclinações em 4 passos, com sorteio. A ficha
  sai pronta, com armadura, Karma e Trunfos calculados.
- 🎲 **Tela Jogar**: toque na ação e os Trunfos da personagem e os Estorvos das condições
  entram sozinhos. Depois do dado, um toque gasta o Karma exato para ter sucesso ou
  crítico, ou usa o Dado Heroico.
- 🎲 **Dados 3D na mesa**: toda jogada rola sobre o mapa, na cor de quem jogou, e **todos na sala
  veem**, mesmo com o painel fechado (menos as secretas do mestre). Cada um pode desligar.
- 💥 **Fui atingido!**: rola as salvaguardas, oferece Karma, Dado Heroico, escudo e
  habilidades, e já desconta a Vida.
- ⭐ **Habilidades** com controle de uso por rodada, cena, dia e sessão.
- 🔮 **Magia**: Feitiço (com Refluxo e âncora), Pergaminho e Milagre (com Oferenda).
- 👑 **Mesa do mestre**: pedir um teste a todos, inimigos com ataque automático (aberto ou
  secreto) que manda os Golpes para o jogador, rodadas, nova cena, fim do dia, nova sessão
  e ajuste das fichas.
- 🔔 **Avisos com o painel fechado**: rolagens, pedidos do mestre e Golpes recebidos.
- 🌍 **Mundo Devastado** (opcional): miasma, Dados de Poder, granadas, XP, veículos e
  colisões.

## 🛠️ Desenvolvimento

```bash
npm install
npm run dev      # sobe em http://localhost:5173
npm run build    # gera dist/ para produção
npm test         # testes das regras e da gravação
```

Para testar dentro do Owlbear em desenvolvimento: **Add Extension** →
`http://localhost:5173/manifest.json`.

## 🚀 Deploy

Hospedado no **Firebase Hosting** (domínio-raiz, grátis). Deploy manual:

```bash
npm run build && firebase deploy --only hosting
```

O deploy também é **automático**: todo push na branch `main` publica via GitHub Actions
(veja `.github/workflows/deploy.yml`).

## Stack

Vite + React + TypeScript + [`@owlbear-rodeo/sdk`](https://www.npmjs.com/package/@owlbear-rodeo/sdk).
Sem servidor próprio: os dados vivem no metadata da sala do Owlbear.

## Créditos e licença

- Código sob licença **MIT** (veja `LICENSE`).
- **EZD6** é de autoria de Scotty McFarland / Rune Hammer Games; versão em português
  por RPG Planet Books & Games. Esta é uma ferramenta **de fã, não-oficial**, e não
  redistribui o conteúdo do livro.
