// COPY of mmPosApp/src/main/db/ipc/paymentMethod.ipc.js (npm run engine). Do not edit here.
import { answer } from './answer.js'
import { PaymentMethodService } from '../services/paymentMethod.service.js'

const service = new PaymentMethodService()

export function registerPaymentMethodIPC() {
  answer('paymentMethod:getAll', () => service.getAll())

  answer('paymentMethod:update', (_, methods) => service.update(methods))
}
