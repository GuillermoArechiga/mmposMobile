type Native = { send: (address: string, port: number, bytes: Uint8Array, timeoutMs: number) => Promise<void> }

const SEND_TIMEOUT_MS = 5000

async function native(): Promise<Native> {
  // Loaded on demand: a build without the native module must not crash on import.
  const { requireOptionalNativeModule } = await import('expo')
  const found = requireOptionalNativeModule<Native>('PrinterSocket')
  if (!found) throw new Error('PRINTER_UNSUPPORTED')
  return found
}

export async function sendToPrinter({ address, port, bytes }: { address: string; port: number; bytes: Uint8Array }): Promise<void> {
  const socket = await native()
  try {
    await socket.send(address, port, bytes, SEND_TIMEOUT_MS)
  } catch {
    throw new Error('PRINTER_UNREACHABLE')
  }
}

/** A way to ask whether something listens at an address; nothing is printed. */
export async function printerProbe(timeoutMs: number): Promise<(address: string, port: number) => Promise<boolean>> {
  const socket = await native()
  return (address, port) =>
    socket.send(address, port, new Uint8Array(0), timeoutMs).then(
      () => true,
      () => false
    )
}
