# Shrinks scans to a readable size and drops blank pages, which saves tokens.
param([string]$Dir)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$enc=[Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
$q=New-Object Drawing.Imaging.EncoderParameters 1; $q.Param[0]=New-Object Drawing.Imaging.EncoderParameter ([Drawing.Imaging.Encoder]::Quality),([long]72)
Get-ChildItem -LiteralPath $Dir -Filter 'raw_*' | ForEach-Object {
  $im=[Drawing.Image]::FromFile($_.FullName); $k=[Math]::Min(1.0,1500.0/[Math]::Max($im.Width,$im.Height))
  $w=[int]($im.Width*$k); $h=[int]($im.Height*$k); $b=New-Object Drawing.Bitmap $w,$h
  $g=[Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.Color]::White); $g.InterpolationMode='HighQualityBicubic'; $g.DrawImage($im,0,0,$w,$h); $g.Dispose(); $im.Dispose()
  $dark=0; for($y=8;$y -lt $h-8;$y+=4){ for($x=8;$x -lt $w-8;$x+=4){ if($b.GetPixel($x,$y).GetBrightness() -lt 0.55){$dark++} } }
  if($dark -gt 25){ $b.Save((Join-Path $Dir ($_.BaseName -replace '^raw_','page_')) + '.jpg',$enc,$q) }
  $b.Dispose()
}
