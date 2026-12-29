import ExpoModulesCore
import Network

/**
 * Sends bytes to a network thermal printer: a plain TCP connection, port 9100 on practically all of them, which React
 * Native cannot open by itself. With no bytes it only checks that something answers at that address.
 */
public final class PrinterSocketModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PrinterSocket")

    AsyncFunction("send") { (address: String, port: Int, bytes: Data, timeoutMs: Int, promise: Promise) in
      guard let number = UInt16(exactly: port), let port = NWEndpoint.Port(rawValue: number) else {
        promise.reject("INVALID_ADDRESS", "Invalid port")
        return
      }
      // Its own queue: every callback below runs on it, one at a time.
      let queue = DispatchQueue(label: "cc.mmpos.printer-socket")
      let connection = NWConnection(host: NWEndpoint.Host(address), port: port, using: .tcp)
      var settled = false

      func finish(_ failure: String?) {
        guard !settled else { return }
        settled = true
        if let failure {
          promise.reject("PRINTER_UNREACHABLE", failure)
          connection.cancel()
          return
        }
        promise.resolve()
        // The bytes are with the system, not yet all with the printer: leave it time to take them.
        queue.asyncAfter(deadline: .now() + (bytes.isEmpty ? 0 : 3)) { connection.cancel() }
      }

      connection.stateUpdateHandler = { state in
        switch state {
        case .ready:
          guard !settled else { return }
          if bytes.isEmpty {
            finish(nil)
            return
          }
          connection.send(content: bytes, contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { error in
            finish(error.map { "\($0)" })
          })
        case .failed(let error):
          finish("\(error)")
        default:
          // .waiting: refused for now (busy with another ticket) or the local network permission is still being asked.
          break
        }
      }
      connection.start(queue: queue)
      queue.asyncAfter(deadline: .now() + .milliseconds(timeoutMs)) { finish("timed out") }
    }
  }
}
