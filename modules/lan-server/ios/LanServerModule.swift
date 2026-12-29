import CoreImage.CIFilterBuiltins
import ExpoModulesCore
import Network

/**
 * Accepts TCP connections, which React Native cannot: other phones and tablets use this one as their main POS. Only
 * bytes go through here; what they mean is JavaScript's business (src/engine/platform/http.js).
 */
public final class LanServerModule: Module {
  // Everything below is only touched on this queue.
  private let queue = DispatchQueue(label: "cc.mmpos.lan-server")
  private var listener: NWListener?
  private var connections: [Int: NWConnection] = [:]
  private var lastId = 0

  public func definition() -> ModuleDefinition {
    Name("LanServer")

    Events("connected", "received", "closed", "failed")

    Function("start") { (port: Int) in
      self.queue.async { self.start(port: port) }
    }

    Function("stop") {
      self.queue.async { self.stop() }
    }

    Function("write") { (id: Int, bytes: Data) in
      self.queue.async {
        self.connections[id]?.send(content: bytes, completion: .contentProcessed { error in
          if error != nil { self.close(id) }
        })
      }
    }

    // After what was already written, so the last answer arrives.
    Function("close") { (id: Int) in
      self.queue.async {
        self.connections[id]?.send(content: nil, contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { _ in
          self.close(id)
        })
      }
    }

    /// A QR code as a PNG in base64: linking another device by camera.
    Function("qrCode") { (text: String) -> String? in
      let filter = CIFilter.qrCodeGenerator()
      filter.message = Data(text.utf8)
      filter.correctionLevel = "M"
      guard let image = filter.outputImage?.transformed(by: CGAffineTransform(scaleX: 10, y: 10)),
        let space = CGColorSpace(name: CGColorSpace.sRGB)
      else { return nil }
      return CIContext().pngRepresentation(of: image, format: .RGBA8, colorSpace: space)?.base64EncodedString()
    }

    OnDestroy {
      self.queue.async { self.stop() }
    }
  }

  private func start(port: Int) {
    stop()
    let parameters = NWParameters.tcp
    parameters.allowLocalEndpointReuse = true
    (parameters.defaultProtocolStack.internetProtocol as? NWProtocolIP.Options)?.version = .v4
    guard let number = UInt16(exactly: port), let port = NWEndpoint.Port(rawValue: number),
      let created = try? NWListener(using: parameters, on: port)
    else {
      sendEvent("failed", ["reason": "Cannot listen"])
      return
    }
    created.newConnectionHandler = { [weak self] in self?.accept($0) }
    created.stateUpdateHandler = { [weak self] state in
      guard case .failed(let error) = state, let self, self.listener === created else { return }
      self.stop()
      self.sendEvent("failed", ["reason": "\(error)"])
    }
    listener = created
    created.start(queue: queue)
  }

  private func stop() {
    listener?.cancel()
    listener = nil
    connections.values.forEach { $0.cancel() }
    connections = [:]
  }

  private func accept(_ connection: NWConnection) {
    lastId += 1
    let id = lastId
    connections[id] = connection
    connection.stateUpdateHandler = { [weak self] state in
      guard let self else { return }
      switch state {
      case .ready:
        self.sendEvent("connected", ["id": id, "localAddress": Self.address(of: connection.currentPath?.localEndpoint)])
        self.receive(id, connection)
      case .failed, .cancelled:
        self.close(id)
      default:
        break
      }
    }
    connection.start(queue: queue)
  }

  private func receive(_ id: Int, _ connection: NWConnection) {
    connection.receive(minimumIncompleteLength: 1, maximumLength: 65_536) { [weak self] data, _, isComplete, error in
      guard let self, self.connections[id] != nil else { return }
      if let data, !data.isEmpty {
        self.sendEvent("received", ["id": id, "base64": data.base64EncodedString()])
      }
      if isComplete || error != nil {
        self.close(id)
      } else {
        self.receive(id, connection)
      }
    }
  }

  private func close(_ id: Int) {
    guard let connection = connections.removeValue(forKey: id) else { return }
    connection.cancel()
    sendEvent("closed", ["id": id])
  }

  /// "192.168.0.10", without the interface name the system may add ("%en0").
  private static func address(of endpoint: NWEndpoint?) -> String {
    guard case .hostPort(let host, _) = endpoint else { return "" }
    return String("\(host)".prefix { $0 != "%" })
  }
}
