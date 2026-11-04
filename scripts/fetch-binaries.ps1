# Downloads the helper tools Keepsy bundles into the installer:
#   yt-dlp   - the download engine            (Unlicense)
#   FFmpeg   - merges video+audio, makes MP3  (LGPL build, shared DLLs)
#   QuickJS  - small JavaScript runtime yt-dlp needs for YouTube (MIT)
# Output: src-tauri/resources/bin  (not committed to git)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$root = Split-Path -Parent $PSScriptRoot
$bin = Join-Path $root 'src-tauri\resources\bin'
New-Item -ItemType Directory -Force $bin | Out-Null

$FfmpegZip = 'ffmpeg-n9.0-latest-win64-lgpl-shared-9.0.zip'
$FfmpegUrl = "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/$FfmpegZip"
$YtDlpUrl = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe'
$QjsUrl = 'https://github.com/quickjs-ng/quickjs/releases/latest/download/qjs-windows-x86_64.exe'

function Get-File($url, $out) {
    Write-Host "Downloading $url"
    Invoke-WebRequest -Uri $url -OutFile $out -UseBasicParsing
}

if (-not (Test-Path "$bin\yt-dlp.exe") -or $args -contains '-Force') {
    Get-File $YtDlpUrl "$bin\yt-dlp.exe"
}

if (-not (Test-Path "$bin\qjs.exe") -or $args -contains '-Force') {
    Get-File $QjsUrl "$bin\qjs.exe"
}

if (-not (Test-Path "$bin\ffmpeg.exe") -or $args -contains '-Force') {
    $tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("keepsy-ffmpeg-" + [guid]::NewGuid())
    New-Item -ItemType Directory $tmp | Out-Null
    try {
        Get-File $FfmpegUrl "$tmp\ffmpeg.zip"
        Expand-Archive "$tmp\ffmpeg.zip" -DestinationPath $tmp
        $ffbin = Get-ChildItem $tmp -Recurse -Directory -Filter bin | Select-Object -First 1
        Copy-Item "$($ffbin.FullName)\ffmpeg.exe", "$($ffbin.FullName)\ffprobe.exe" $bin
        Copy-Item "$($ffbin.FullName)\*.dll" $bin
        $lic = Get-ChildItem $tmp -Recurse -File -Filter LICENSE* | Select-Object -First 1
        if ($lic) { Copy-Item $lic.FullName "$bin\FFMPEG-LICENSE.txt" }
    } finally {
        Remove-Item -Recurse -Force $tmp
    }
}

Get-ChildItem $bin | ForEach-Object { "{0,-28} {1,8:N1} MB" -f $_.Name, ($_.Length / 1MB) }
