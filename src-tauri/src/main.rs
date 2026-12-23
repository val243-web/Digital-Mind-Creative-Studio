// Empêche l'ouverture d'une console supplémentaire sous Windows en mode Release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    digital_mind_creative_studio_lib::run()
}
