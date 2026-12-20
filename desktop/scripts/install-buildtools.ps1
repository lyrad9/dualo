# Installe (ou termine d'installer) les outils de compilation C++ de Microsoft,
# nécessaires pour compiler l'app Windows de Dualo (Rust / Tauri).
# Windows demande l'autorisation administrateur : réponds « Oui ».
$setup = "C:\Program Files (x86)\Microsoft Visual Studio\Installer\setup.exe"
$path = "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools"
$args = "modify --installPath `"$path`" --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended --passive --norestart"
Write-Host "Ouverture de l'installateur Microsoft (une demande d'autorisation va s'afficher)..."
$p = Start-Process -FilePath $setup -ArgumentList $args -Verb RunAs -Wait -PassThru
Write-Host "Installateur terminé (code $($p.ExitCode))."
