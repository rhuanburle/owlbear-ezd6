import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { dadosNaMesaLigados } from './dadosMesa.ts'
import { aoReceberRolagem, dentroDoOwlbear } from './obr.ts'
import { avisarQueAssentou } from './useRolando.ts'

// No modo de teste não há página de fundo: os dados 3D rolam sobre o próprio painel.
if (!dentroDoOwlbear) {
  void import('./dados3d.ts').then(({ criarMesa }) => {
    const mesa = criarMesa(document.body, avisarQueAssentou, () => {})
    aoReceberRolagem((e) => {
      if (dadosNaMesaLigados()) mesa.jogar(e)
    })
  }).catch(() => {})
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
