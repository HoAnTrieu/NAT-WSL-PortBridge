# Sinh icon PNG (192/512) cho PWA từ hình khối đơn giản, không cần thư viện ngoài.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$ui = Join-Path $root 'src\ui'

function New-PortBridgeIcon {
  param([int]$Size, [string]$OutFile)
  $bmp = New-Object System.Drawing.Bitmap($Size, $Size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::FromArgb(6, 9, 16))

  $pad = [int]($Size * 0.045)
  $rect = New-Object System.Drawing.Rectangle($pad, $pad, ($Size - 2 * $pad), ($Size - 2 * $pad))
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $r = [int]($Size * 0.24)
  $d = 2 * $r
  $path.AddArc($rect.X, $rect.Y, $d, $d, 180, 90)
  $path.AddArc(($rect.Right - $d), $rect.Y, $d, $d, 270, 90)
  $path.AddArc(($rect.Right - $d), ($rect.Bottom - $d), $d, $d, 0, 90)
  $path.AddArc($rect.X, ($rect.Bottom - $d), $d, $d, 90, 90)
  $path.CloseFigure()

  $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    $rect,
    [System.Drawing.Color]::FromArgb(124, 140, 255),
    [System.Drawing.Color]::FromArgb(45, 212, 191),
    35.0
  )
  $g.FillPath($brush, $path)

  $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(7, 16, 24), [float]($Size * 0.058))
  $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round

  $y1 = $Size * 0.37
  $y2 = $Size * 0.63
  $x1 = $Size * 0.26
  $x2 = $Size * 0.74
  $g.DrawLine($pen, $x1, $y1, $x2, $y1)
  $g.DrawLine($pen, ($x2 - $Size * 0.09), ($y1 - $Size * 0.085), $x2, $y1)
  $g.DrawLine($pen, $x2, $y1, ($x2 - $Size * 0.09), ($y1 + $Size * 0.085))

  $g.DrawLine($pen, $x2, $y2, $x1, $y2)
  $g.DrawLine($pen, ($x1 + $Size * 0.09), ($y2 - $Size * 0.085), $x1, $y2)
  $g.DrawLine($pen, $x1, $y2, ($x1 + $Size * 0.09), ($y2 + $Size * 0.085))

  $bmp.Save($OutFile, [System.Drawing.Imaging.ImageFormat]::Png)
  $pen.Dispose()
  $brush.Dispose()
  $path.Dispose()
  $g.Dispose()
  $bmp.Dispose()
}

New-PortBridgeIcon -Size 192 -OutFile (Join-Path $ui 'icon-192.png')
New-PortBridgeIcon -Size 512 -OutFile (Join-Path $ui 'icon-512.png')

# ICO cho shortcut Windows
$png = Join-Path $ui 'icon-512.png'
$icoPath = Join-Path $ui 'icon.ico'
$bmp = New-Object System.Drawing.Bitmap($png)
$hIcon = $bmp.GetHicon()
$icon = [System.Drawing.Icon]::FromHandle($hIcon)
$stream = [System.IO.File]::Create($icoPath)
$icon.Save($stream)
$stream.Close()
$icon.Dispose()
$bmp.Dispose()

Write-Output "Đã tạo icon-192.png, icon-512.png và icon.ico trong $ui"
