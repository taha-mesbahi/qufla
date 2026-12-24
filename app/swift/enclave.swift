// The second factor: a key made inside the Secure Enclave of this Mac. The chip uses it only after Touch ID,
// or the password of the Mac, and never gives it out. What it protects is a random secret of ours, sealed with HPKE (RFC 9180).
import CryptoKit
import Foundation
import LocalAuthentication
import Security

private let suite = HPKE.Ciphersuite.P256_SHA256_AES_GCM_256
private let info = Data("qufla second factor v1".utf8)

private struct Sealed: Codable {
  /// Only this Mac's enclave can use it. It is useless anywhere else.
  let key: Data
  let encapsulated: Data
  let text: Data
}

private func copy(_ data: Data, _ out: UnsafeMutablePointer<UInt8>, _ room: Int) -> Int {
  guard data.count <= room else { return -1 }
  data.copyBytes(to: out, count: data.count)
  return data.count
}

@_cdecl("qufla_enclave_available")
public func enclaveAvailable() -> Bool {
  guard SecureEnclave.isAvailable else { return false }
  return LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
}

/// Seals a secret for this Mac. Returns the number of bytes written, or a negative number.
@_cdecl("qufla_enclave_seal")
public func enclaveSeal(_ secret: UnsafePointer<UInt8>, _ count: Int, _ out: UnsafeMutablePointer<UInt8>, _ room: Int) -> Int {
  guard let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenUnlockedThisDeviceOnly, [.privateKeyUsage, .userPresence], nil),
    let key = try? SecureEnclave.P256.KeyAgreement.PrivateKey(accessControl: access),
    var sender = try? HPKE.Sender(recipientKey: key.publicKey, ciphersuite: suite, info: info),
    let text = try? sender.seal(Data(bytes: secret, count: count)),
    let sealed = try? JSONEncoder().encode(Sealed(key: key.dataRepresentation, encapsulated: sender.encapsulatedKey, text: text))
  else { return -1 }
  return copy(sealed, out, room)
}

/// Asks for Touch ID, then opens the secret. Returns -2 if the person refused or the wrong finger was used.
@_cdecl("qufla_enclave_open")
public func enclaveOpen(_ sealed: UnsafePointer<UInt8>, _ count: Int, _ reason: UnsafePointer<CChar>, _ out: UnsafeMutablePointer<UInt8>, _ room: Int) -> Int {
  let context = LAContext()
  context.localizedReason = String(cString: reason)
  guard let parts = try? JSONDecoder().decode(Sealed.self, from: Data(bytes: sealed, count: count)),
    let key = try? SecureEnclave.P256.KeyAgreement.PrivateKey(dataRepresentation: parts.key, authenticationContext: context)
  else { return -1 }
  guard var recipient = try? HPKE.Recipient(privateKey: key, ciphersuite: suite, info: info, encapsulatedKey: parts.encapsulated) else { return -2 }
  guard let secret = try? recipient.open(parts.text) else { return -1 }
  return copy(secret, out, room)
}
