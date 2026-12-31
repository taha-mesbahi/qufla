// The second factor: keys made inside the Secure Enclave of this Mac. The chip uses them only after Touch ID,
// or the password of the Mac, and never gives them out. What they protect is a random secret of ours.
//
// There are two envelopes, one inside the other, and both must be opened:
//  - inside, HPKE (RFC 9180) with P-256, the only classic curve that the enclave knows;
//  - outside, since macOS 26, ML-KEM-1024 (FIPS 203), which a quantum computer is not expected to break.
// If one of the two is broken one day, the other still holds. Before macOS 26, only the inside one exists.
import CryptoKit
import Foundation
import LocalAuthentication
import Security

private let suite = HPKE.Ciphersuite.P256_SHA256_AES_GCM_256
private let info = Data("qufla second factor v1".utf8)
private let quantum = "ML-KEM-1024"

/// Only this Mac's enclave can use it. It is useless anywhere else.
private struct Sealed: Codable {
  let key: Data
  let encapsulated: Data
  var text: Data
  var outside: Envelope?
}

/// The algorithm is written next to what it protects, so that it can change without losing what is already there.
private struct Envelope: Codable {
  let name: String
  let key: Data
  let encapsulated: Data
}

private enum Trouble: Error { case refused, newer }

/// Every use of a key needs the person: Touch ID, or the password of the Mac.
private func rule(_ flags: SecAccessControlCreateFlags = [.privateKeyUsage, .userPresence]) throws -> SecAccessControl {
  guard let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenUnlockedThisDeviceOnly, flags, nil) else { throw Trouble.refused }
  return access
}

/// Ties the outside envelope to the inside one, so that nobody can mix the parts of two secrets.
private func tie(_ inside: Sealed) -> Data { inside.key + inside.encapsulated }

private func stretch(_ shared: SymmetricKey, _ encapsulated: Data) -> SymmetricKey {
  HKDF<SHA384>.deriveKey(inputKeyMaterial: shared, salt: encapsulated, info: Data("qufla second factor v2 \(quantum)".utf8), outputByteCount: 32)
}

private func inside(_ secret: Data, _ access: SecAccessControl) throws -> Sealed {
  let key = try SecureEnclave.P256.KeyAgreement.PrivateKey(accessControl: access)
  var sender = try HPKE.Sender(recipientKey: key.publicKey, ciphersuite: suite, info: info)
  let text = try sender.seal(secret)
  return Sealed(key: key.dataRepresentation, encapsulated: sender.encapsulatedKey, text: text, outside: nil)
}

// Swift 6.2 comes with Xcode 26. With older tools, Qufla still builds, with the inside envelope only.
#if compiler(>=6.2)
@available(macOS 26.0, *)
private func outside(_ sealed: Sealed, _ access: SecAccessControl) throws -> Sealed {
  let key = try SecureEnclave.MLKEM1024.PrivateKey(accessControl: access)
  let made = try key.publicKey.encapsulate()
  let box = try AES.GCM.seal(sealed.text, using: stretch(made.sharedSecret, made.encapsulated), authenticating: tie(sealed))
  guard let text = box.combined else { throw Trouble.refused }
  var both = sealed
  both.text = text
  both.outside = Envelope(name: quantum, key: key.dataRepresentation, encapsulated: made.encapsulated)
  return both
}

@available(macOS 26.0, *)
private func openOutside(_ sealed: Sealed, _ envelope: Envelope, _ context: LAContext) throws -> Data {
  let key = try SecureEnclave.MLKEM1024.PrivateKey(dataRepresentation: envelope.key, authenticationContext: context)
  // Here macOS asks for Touch ID.
  guard let shared = try? key.decapsulate(envelope.encapsulated) else { throw Trouble.refused }
  return try AES.GCM.open(AES.GCM.SealedBox(combined: sealed.text), using: stretch(shared, envelope.encapsulated), authenticating: tie(sealed))
}
#endif

/// Uses both envelopes if this Mac can, and the inside one alone if it cannot.
private func seal(_ secret: Data, _ access: SecAccessControl) throws -> Sealed {
  let sealed = try inside(secret, access)
  #if compiler(>=6.2)
  if #available(macOS 26.0, *), let both = try? outside(sealed, access) { return both }
  #endif
  return sealed
}

/// One touch is enough for both envelopes: they share the context.
private func open(_ sealed: Sealed, _ context: LAContext) throws -> Data {
  var text = sealed.text
  if let envelope = sealed.outside {
    guard envelope.name == quantum else { throw Trouble.newer }
    #if compiler(>=6.2)
    guard #available(macOS 26.0, *) else { throw Trouble.newer }
    text = try openOutside(sealed, envelope, context)
    #else
    throw Trouble.newer
    #endif
  }
  let key = try SecureEnclave.P256.KeyAgreement.PrivateKey(dataRepresentation: sealed.key, authenticationContext: context)
  // Here too, if there is no outside envelope.
  guard var recipient = try? HPKE.Recipient(privateKey: key, ciphersuite: suite, info: info, encapsulatedKey: sealed.encapsulated) else { throw Trouble.refused }
  return try recipient.open(text)
}

/// Adds the outside envelope to a secret that an earlier version of Qufla, or of macOS, sealed without it.
/// The new form is opened once, for real, before anyone may replace the old one: a secret is never lost on the way.
private func renew(_ sealed: Sealed, _ secret: Data, _ access: SecAccessControl, _ context: LAContext) -> Data? {
  guard sealed.outside == nil, let better = try? seal(secret, access), better.outside != nil,
    let written = try? JSONEncoder().encode(better), let read = try? JSONDecoder().decode(Sealed.self, from: written),
    (try? open(read, context)) == secret
  else { return nil }
  return written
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
  guard let access = try? rule(), let sealed = try? seal(Data(bytes: secret, count: count), access), let written = try? JSONEncoder().encode(sealed) else { return -1 }
  return copy(written, out, room)
}

/// Asks for Touch ID, then opens the secret. Returns -2 if the person refused or the wrong finger was used, and -3 if it was sealed in a way this version does not know.
/// If the secret had only the inside envelope and this Mac can do better, `fresh` receives the new form, and `freshCount` its size.
@_cdecl("qufla_enclave_open")
public func enclaveOpen(_ sealed: UnsafePointer<UInt8>, _ count: Int, _ reason: UnsafePointer<CChar>, _ out: UnsafeMutablePointer<UInt8>, _ fresh: UnsafeMutablePointer<UInt8>, _ freshCount: UnsafeMutablePointer<Int>, _ room: Int) -> Int {
  freshCount.pointee = 0
  let context = LAContext()
  context.localizedReason = String(cString: reason)
  do {
    let parts = try JSONDecoder().decode(Sealed.self, from: Data(bytes: sealed, count: count)), secret = try open(parts, context)
    if let access = try? rule(), let better = renew(parts, secret, access, context) { freshCount.pointee = max(0, copy(better, fresh, room)) }
    return copy(secret, out, room)
  } catch Trouble.refused {
    return -2
  } catch Trouble.newer {
    return -3
  } catch {
    return -1
  }
}

#if SELFTEST
/// For the tests only, with keys that do not ask for a finger. Returns 0 if all is well, 1 if this machine has no enclave,
/// 2 if it cannot make the outside envelope, or the number of the check that failed, from 10.
@_cdecl("qufla_enclave_selftest")
public func enclaveSelftest() -> Int {
  guard SecureEnclave.isAvailable, let access = try? rule([.privateKeyUsage]) else { return 1 }
  let secret = Data("ten words".utf8), context = LAContext()
  func written(_ sealed: Sealed) -> Sealed { try! JSONDecoder().decode(Sealed.self, from: JSONEncoder().encode(sealed)) }
  guard let old = try? inside(secret, access) else { return 10 }
  guard (try? open(written(old), context)) == secret else { return 11 }
  guard let both = try? seal(secret, access), (try? open(written(both), context)) == secret else { return 12 }
  guard let outside = both.outside else { return 2 }
  // An old secret gets its second envelope, and one that already has it is left alone.
  guard let better = renew(old, secret, access, context), let read = try? JSONDecoder().decode(Sealed.self, from: better), read.outside != nil, (try? open(read, context)) == secret else { return 13 }
  guard renew(both, secret, access, context) == nil else { return 14 }
  // One changed bit anywhere, or the parts of two secrets together, and nothing opens.
  var bad = both
  bad.text[bad.text.count - 1] ^= 1
  guard (try? open(bad, context)) == nil else { return 15 }
  let mixed = Sealed(key: old.key, encapsulated: old.encapsulated, text: both.text, outside: outside)
  guard (try? open(mixed, context)) == nil else { return 16 }
  var cut = both
  cut.outside = nil
  guard (try? open(cut, context)) == nil else { return 17 }
  // An algorithm of the future is named as such, not taken for a damaged secret.
  let later = Sealed(key: both.key, encapsulated: both.encapsulated, text: both.text, outside: Envelope(name: "ML-KEM-9999", key: outside.key, encapsulated: outside.encapsulated))
  do { _ = try open(later, context); return 18 } catch Trouble.newer {} catch { return 19 }
  return 0
}
#endif
