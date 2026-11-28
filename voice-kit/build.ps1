param(
    [string]$Assets = (Join-Path $PSScriptRoot '..\.local\directed-tts'),
    [string]$Output = (Join-Path $PSScriptRoot '..\dist\Serena-Voice-Windows-x64.zip')
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

$distribution = 'Serena-Voice-Windows-x64'
$runtime = Join-Path $Assets 'crispasr-windows-x86_64-cpu.zip'
$talker = Join-Path $Assets 'checked-customvoice.gguf'
$decoder = Join-Path $Assets 'qwen3-tts-tokenizer-12hz-q8_0.gguf'
foreach ($source in @(
    @{Path=$runtime; Hash='F3B9643B7874E66CD366CDA81D37D101677F18AB6E3A3255FF65DAE19A439740'},
    @{Path=$talker; Hash='3985813E21A3F27407110BA3AFCD8F12EBC19734A5160EC31992637CD62AA67E'},
    @{Path=$decoder; Hash='F6D22C592C456092682796435A34E26AF4A0932E162402D0A17780137358D55B'}
)) {
    if ((Get-FileHash -LiteralPath $source.Path -Algorithm SHA256).Hash -ne $source.Hash) {
        throw "SHA-256 校验失败 $($source.Path)"
    }
}

$absoluteOutput = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Output)
[IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($absoluteOutput)) | Out-Null
$temporaryOutput = $absoluteOutput + '.' + [Guid]::NewGuid().ToString('N') + '.tmp'
$compression = [IO.Compression.CompressionLevel]::NoCompression
try {
    $zip = [IO.Compression.ZipFile]::Open($temporaryOutput,[IO.Compression.ZipArchiveMode]::Create)
    try {
        $files = [ordered]@{
            'Start-Serena.cmd' = (Join-Path $PSScriptRoot 'Start-Serena.cmd')
            'README.md' = (Join-Path $PSScriptRoot 'README.md')
            'models/LICENSE-APACHE-2.0.txt' = (Join-Path $PSScriptRoot 'LICENSE-APACHE-2.0.txt')
            'models/qwen3-tts-customvoice.gguf' = $talker
            'models/qwen3-tts-tokenizer.gguf' = $decoder
        }
        foreach ($entry in $files.GetEnumerator()) {
            [IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
                $zip,$entry.Value,"$distribution/$($entry.Key)",$compression
            ) | Out-Null
        }
        $runtimeZip = [IO.Compression.ZipFile]::OpenRead($runtime)
        try {
            foreach ($name in @('crispasr.exe','openblas.dll','LICENSE','THIRD_PARTY_NOTICES.txt')) {
                $original = $runtimeZip.GetEntry("crispasr-windows-x86_64-cpu/$name")
                if (!$original) { throw "Missing runtime file $name" }
                $targetEntry = $zip.CreateEntry("$distribution/runtime/$name",$compression)
                $inputStream = $original.Open()
                try {
                    $outputStream = $targetEntry.Open()
                    try { $inputStream.CopyTo($outputStream) }
                    finally { $outputStream.Dispose() }
                } finally { $inputStream.Dispose() }
            }
        } finally { $runtimeZip.Dispose() }
    } finally { $zip.Dispose() }
    Move-Item -LiteralPath $temporaryOutput -Destination $absoluteOutput -Force
} finally {
    if (Test-Path -LiteralPath $temporaryOutput) { Remove-Item -LiteralPath $temporaryOutput }
}
Get-Item -LiteralPath $absoluteOutput
