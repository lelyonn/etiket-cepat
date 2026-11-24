<#
.SYNOPSIS
    PowerShell launcher to start or stop the 5 worker agents in Herdr under the WEB ETIKET space and parent t7.
#>

param (
    [switch]$Stop,
    [string]$Parent = "t7"
)

$hcBin = "$env:LOCALAPPDATA\Programs\herdr-core\hc.exe"
if (-not (Test-Path $hcBin)) { $hcBin = "hc" }

$spaceId = "sp13ed0499ad520e72c144577524e8f6f2"
$workDir = "D:\WebKiara"

$workers = @(
    @{ name = "webetiket-ux-architect";    title = "UX Architect";     rule = "02-ux-architect.md";    prompt = "ROLE: UX Architect. Baca SOP di .agents/rules/02-ux-architect.md." },
    @{ name = "webetiket-backend";         title = "Backend";          rule = "03-backend.md";         prompt = "ROLE: Backend. Baca SOP di .agents/rules/03-backend.md." },
    @{ name = "webetiket-frontend";        title = "Frontend";         rule = "04-frontend.md";        prompt = "ROLE: Frontend. Baca SOP di .agents/rules/04-frontend.md." },
    @{ name = "webetiket-appsec";          title = "AppSec";           rule = "05-appsec.md";          prompt = "ROLE: AppSec. Baca SOP di .agents/rules/05-appsec.md." },
    @{ name = "webetiket-reality-checker"; title = "Reality Checker";  rule = "06-reality-checker.md"; prompt = "ROLE: Reality Checker. Baca SOP di .agents/rules/06-reality-checker.md." }
)

if ($Stop) {
    Write-Host "Menghentikan 5 worker di Herdr..." -ForegroundColor Yellow
    foreach ($w in $workers) {
        & $hcBin kill $w.name 2>$null
        Write-Host "  ✔ Dihentikan: $($w.name)" -ForegroundColor Gray
    }
    exit 0
}

Write-Host "Meluncurkan 5 worker Antigravity ke Herdr Space WEB ETIKET (Parent: $Parent)..." -ForegroundColor Cyan
foreach ($w in $workers) {
    $lblWhere = "where=WEB ETIKET / $($w.title)"
    $lblSpace = "herdr.space=$spaceId"
    
    try {
        & $hcBin kill $w.name 2>$null
        & $hcBin rm $w.name 2>$null
        & $hcBin run --bg --keep --parent $Parent --name $w.name --cwd $workDir --label $lblWhere --label $lblSpace agy --prompt-interactive $w.prompt 2>$null
        Write-Host "  ✔ Aktif di bawah $Parent: $($w.name) [$($w.title)]" -ForegroundColor Green
    } catch {
        Write-Warning "Gagal meluncurkan $($w.name): $_"
    }
}

Write-Host "`n[OK] Seluruh worker telah terhubung di bawah WEB ETIKET!" -ForegroundColor Green
