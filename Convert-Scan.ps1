param([string]$InputFile)
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
if (!$InputFile) {
    $picker = New-Object System.Windows.Forms.OpenFileDialog
    $picker.Filter = 'TIFF scans|*.tif;*.tiff'
    if ($picker.ShowDialog() -ne 'OK') { exit }
    $InputFile = $picker.FileName
}
$destination = New-Object System.Windows.Forms.SaveFileDialog
$destination.Filter = 'PNG image|*.png'
$destination.FileName = [IO.Path]::GetFileNameWithoutExtension($InputFile) + '-underlay.png'
if ($destination.ShowDialog() -ne 'OK') { exit }
$image = [Drawing.Image]::FromFile($InputFile)
try { $image.Save($destination.FileName, [Drawing.Imaging.ImageFormat]::Png) }
finally { $image.Dispose() }
