import { useEffect, useRef } from 'react'
import './ModalConfirmacao.css'

interface ModalProps{
  aberto: boolean
  aoConfirmar: () => void
  aoCancelar: () => void
  titulo?: string
  mensagem?: string
  textoConfirmar?: string
}

export function ModalConfirmacao({
  aberto,
  aoConfirmar,
  aoCancelar,
  titulo = 'Excluir Conta',
  mensagem = 'Quer apagar esta conta? Depois não dá para recuperar.',
  textoConfirmar = 'Sim, Excluir',
}: ModalProps){
  const cancelarRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!aberto) return

    cancelarRef.current?.focus()

    function aoTeclar(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        aoCancelar()
      }
    }

    document.addEventListener('keydown', aoTeclar)
    return () => document.removeEventListener('keydown', aoTeclar)
  }, [aberto, aoCancelar])

  if(!aberto) return null

  return (
    <div className='modal-overlay' onClick={aoCancelar}>
      <div
        className='modal-box'
        role='dialog'
        aria-modal='true'
        aria-labelledby='modal-confirmacao-titulo'
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id='modal-confirmacao-titulo'>{titulo}</h2>
        <p>{mensagem}</p>
        <div className='modal-botoes'>
          <button ref={cancelarRef} className='btn-cancelar' type='button' onClick={aoCancelar}>
            Cancelar
          </button>
          
          <button className='btn-excluir' type='button' onClick={aoConfirmar}>
            {textoConfirmar}
          </button>
        </div>
      </div>
    </div>
  )
}
