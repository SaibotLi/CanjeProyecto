import {useState} from 'react'
import {Icon} from '../../components/Icon'
import {DeliveryStageGlyph} from './DeliveryStageGlyph'
import {deliverySteps, type DeliveryOrder} from './deliveryModel'

const titles = {
  pending: 'Recibimos tu pedido',
  preparing: 'Estamos preparando tu pedido',
  on_the_way: 'Tu pedido ya salió',
  delivered: 'Pedido entregado',
} as const

const deliveryStageCopy: Partial<Record<DeliveryOrder['status'], string>> = {
  pending_confirmation: 'El comercio está confirmando la dirección. Te puede contactar por teléfono.',
  awaiting_payment: 'Informá el pago para que el comercio pueda revisar tu pedido.',
  pending: 'El comercio está revisando tu pedido.',
  preparing: 'Te avisamos acá cuando salga para tu dirección.',
  on_the_way: 'Tené a mano el teléfono por si necesitan contactarte.',
  delivered: '¡Que lo disfrutes!',
  declined: 'El comercio no pudo tomar tu pedido.',
}

export function DeliveryTracking({order}: {order: Pick<DeliveryOrder, 'status' | 'payment_method'>}) {
  const waiting = order.status === 'pending_confirmation' || order.status === 'awaiting_payment'
  const step = waiting ? 0 : deliverySteps.findIndex(([status]) => status === order.status)
  const currentStage = deliverySteps[step]?.[0]
  const extraStatus: Partial<Record<DeliveryOrder['status'], string>> = {
    pending_confirmation: 'Estamos confirmando tu entrega', awaiting_payment: 'Esperando tu pago', declined: 'Pedido rechazado', cancelled: 'Pedido cancelado',
  }
  const reviewingPayment = order.status === 'pending' && order.payment_method === 'prepaid'
  const detail = reviewingPayment ? 'El comercio va a verificar el pago antes de preparar tu pedido.' : deliveryStageCopy[order.status]
  const status = reviewingPayment ? 'Estamos revisando tu pago'
    : extraStatus[order.status] ?? (currentStage ? titles[currentStage] : undefined)
  const [transition, setTransition] = useState({step, animate: false, hasConnector: false})
  if (transition.step !== step) {
    setTransition({step, animate: step > transition.step, hasConnector: step > 0 && transition.step >= 0})
  }
  return <section className="delivery-quest" data-stage={order.status} aria-label="Tu pedido con envío">
      <div className="delivery-quest-heading" aria-live="polite" aria-atomic="true">
        <span className="delivery-quest-icon">{currentStage ? <DeliveryStageGlyph stage={currentStage}/> : <Icon name={order.status === 'awaiting_payment' || order.status === 'pending_confirmation' ? 'history' : 'more'}/>}</span>
        <div className="delivery-quest-copy">
          <p className="eyebrow">{step < 0 ? 'Tu pedido con envío' : `Tu pedido con envío · Paso ${step + 1} de ${deliverySteps.length}`}</p>
          <h2>{status}</h2>
          {detail && <p>{detail}</p>}
        </div>
      </div>
      {step >= 0 && <ol className="delivery-steps" data-connected={transition.hasConnector} aria-label="Seguimiento del pedido">
        {deliverySteps.map(([key, label], index) => (
          <li key={key} data-completed={index < step}
            data-entering={transition.animate && index === step}
            data-pulse={transition.animate && transition.hasConnector && index === step - 1}
            aria-current={index === step ? 'step' : undefined}>
            <span className="delivery-step-marker" aria-hidden="true">
              <DeliveryStageGlyph stage={key}/>
            </span>
            <span>{label}</span>
          </li>
        ))}
      </ol>}
    </section>
}
