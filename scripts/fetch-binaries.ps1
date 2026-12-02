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

# BtbN replaces old FFmpeg release branches over time, so look up the newest
# "nX.Y ... lgpl-shared" build instead of hard-coding one.
function Get-FfmpegUrl {
    $headers = @{ 'User-Agent' = 'keepsy-build' }
    if ($env:GITHUB_TOKEN) { $headers.Authorization = "Bearer $env:GITHUB_TOKEN" }
    $rel = Invoke-RestMethod -Uri 'https://api.github.com/repos/BtbN/FFmpeg-Builds/releases/tags/latest' -Headers $headers
    $asset = $rel.assets |
        Where-Object { $_.name -match '^ffmpeg-n(\d+)\.(\d+)-latest-win64-lgpl-shared-[\d.]+\.zip$' } |
        Sort-Object { [int]($_.name -replace '^ffmpeg-n(\d+)\.(\d+).*$', '$1') }, { [int]($_.name -replace '^ffmpeg-n(\d+)\.(\d+).*$', '$2') } |
        Select-Object -Last 1
    if (-not $asset) { throw 'No LGPL shared FFmpeg build found in BtbN/FFmpeg-Builds.' }
    Write-Host "Using $($asset.name)"
    return $asset.browser_download_url
}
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
        Get-File (Get-FfmpegUrl) "$tmp\ffmpeg.zip"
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
