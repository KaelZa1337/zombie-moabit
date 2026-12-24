// Nur Wartezeiten: auf dem langsamen CI-Rechner (Software-Grafik) braucht ein Spielschritt länger als die voreingestellten 5 s. Bedingungen bleiben gleich.
module.exports={expect:{timeout:process.env.CI?60000:20000}};
