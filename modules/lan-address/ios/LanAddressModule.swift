import ExpoModulesCore

/**
 * Every IPv4 address of the phone's "en" interfaces, en0 (Wi-Fi on an iPhone) first. expo-network returns only the
 * last one, which with a USB cable to a computer is that cable's self-assigned address, so the phone looked like it
 * had no Wi-Fi. Choosing the address is left to JavaScript (shared/lan/lanAddress.ts).
 */
public final class LanAddressModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LanAddress")

    Function("addresses") { () -> [String] in
      var first: UnsafeMutablePointer<ifaddrs>?
      guard getifaddrs(&first) == 0, let start = first else { return [] }
      defer { freeifaddrs(first) }

      var found: [(name: String, address: String)] = []
      for pointer in sequence(first: start, next: { $0.pointee.ifa_next }) {
        let entry = pointer.pointee
        guard let socket = entry.ifa_addr, socket.pointee.sa_family == UInt8(AF_INET) else { continue }
        let name = String(cString: entry.ifa_name)
        guard name.hasPrefix("en") else { continue }
        var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
        guard getnameinfo(socket, socklen_t(socket.pointee.sa_len), &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST) == 0
        else { continue }
        found.append((name, String(cString: host)))
      }
      return found.sorted { ($0.name == "en0" ? 0 : 1) < ($1.name == "en0" ? 0 : 1) }.map(\.address)
    }
  }
}
