fn main() {
    // Tauri embeds the Dock and window images in the executable.
    for icon in ["icon.icns", "icon.ico", "icon.png", "32x32.png", "128x128.png", "128x128@2x.png"] {
        println!("cargo:rerun-if-changed=icons/{icon}");
    }
    tauri_build::build()
}
