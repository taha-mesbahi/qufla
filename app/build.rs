use std::env;
use std::path::Path;
use std::process::Command;

fn main() {
    if env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        enclave();
    }
    tauri_build::build()
}

/// Compiles swift/enclave.swift. Apple only offers the Secure Enclave without a paid account through CryptoKit, and CryptoKit only through Swift.
fn enclave() {
    println!("cargo:rerun-if-changed=swift/enclave.swift");
    let out = env::var("OUT_DIR").unwrap();
    let arch = match env::var("CARGO_CFG_TARGET_ARCH").as_deref() {
        Ok("aarch64") => "arm64",
        _ => "x86_64",
    };
    let sdk = Command::new("xcrun").args(["--sdk", "macosx", "--show-sdk-path"]).output().expect("xcrun: install the Xcode command line tools");
    let sdk = String::from_utf8(sdk.stdout).unwrap().trim().to_string();
    let done = Command::new("xcrun")
        .args(["swiftc", "-O", "-parse-as-library", "-emit-library", "-static", "-module-name", "QuflaEnclave", "-target"])
        .arg(format!("{arch}-apple-macos14.0"))
        .args(env::var_os("CARGO_FEATURE_ENCLAVE_TEST").map(|_| "-DSELFTEST"))
        .args(["-sdk", &sdk, "-o"])
        .arg(Path::new(&out).join("libqufla_enclave.a"))
        .arg("swift/enclave.swift")
        .status()
        .expect("swiftc: install the Xcode command line tools");
    assert!(done.success(), "swift/enclave.swift did not compile");
    println!("cargo:rustc-link-search=native={out}");
    println!("cargo:rustc-link-lib=static=qufla_enclave");
    // The Swift runtime is part of macOS. These folders only hold its stubs, for the linker.
    println!("cargo:rustc-link-search=native={sdk}/usr/lib/swift");
    let compiler = Command::new("xcrun").args(["--find", "swiftc"]).output().expect("xcrun");
    if let Some(usr) = Path::new(String::from_utf8_lossy(&compiler.stdout).trim()).ancestors().nth(2) {
        println!("cargo:rustc-link-search=native={}", usr.join("lib/swift/macosx").display());
    }
    println!("cargo:rustc-link-arg-bins=-Wl,-rpath,/usr/lib/swift");
    for framework in ["CryptoKit", "Foundation", "LocalAuthentication", "Security"] {
        println!("cargo:rustc-link-lib=framework={framework}");
    }
}
