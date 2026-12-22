fn main() {
    // What the heavy files next to the app are (Node, packages…): see update.rs.
    println!("cargo:rerun-if-changed=base-id.txt");
    let base = std::fs::read_to_string("base-id.txt").unwrap_or_default();
    println!("cargo:rustc-env=DUALO_BASE={}", base.trim());
    let commands = tauri_build::AppManifest::new().commands(&["update_state", "update_check", "update_install"]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(commands)).expect("tauri-build");
}
