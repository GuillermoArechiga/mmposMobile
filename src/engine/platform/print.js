/** Nothing prints from a main POS on a phone yet: the sale goes through as on a desktop without a printer. */
export class PrintService {
  async printOrderItem() {}
  async printPreTicket() {}
  async printKitchenOrder() {}
  async printReceipt() {}
  async printShiftClose() {
    throw new Error('NO_PRINTER')
  }
}
