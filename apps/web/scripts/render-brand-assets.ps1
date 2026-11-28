# Reproduce the committed PNGs from the two SVG masters on Windows.
# Not part of pnpm build: Linux/CI consumes the committed assets.
# Run: pwsh -File apps/web/scripts/render-brand-assets.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase
$web = Split-Path -Parent $PSScriptRoot
$icon = Join-Path $web 'public/icons/app.svg'
$social = Join-Path $web 'src/marketing/social-card.svg'
$invariant = [Globalization.CultureInfo]::InvariantCulture

function Number($element, [string]$attr) {
  $value = $element.GetAttribute($attr)
  if ($value -eq '') { return 0.0 }
  return [double]::Parse($value, $invariant)
}
function Brush([string]$color) {
  return [Windows.Media.SolidColorBrush]::new([Windows.Media.ColorConverter]::ConvertFromString($color))
}
function Draw-Element($element, $dc, [bool]$squareIcon) {
  if ($element.NodeType -ne [Xml.XmlNodeType]::Element) { return }
  $fill = $element.GetAttribute('fill')
  switch ($element.LocalName) {
    'rect' {
      $rx = Number $element 'rx'
      if ($squareIcon -and (Number $element 'width') -eq 64 -and (Number $element 'height') -eq 64) { $rx = 0 }
      $r = [Windows.Rect]::new((Number $element 'x'), (Number $element 'y'), (Number $element 'width'), (Number $element 'height'))
      $dc.DrawRoundedRectangle((Brush $fill), $null, $r, $rx, $rx)
    }
    'path' { $dc.DrawGeometry((Brush $fill), $null, [Windows.Media.Geometry]::Parse($element.GetAttribute('d'))) }
    'circle' {
      $r = Number $element 'r'
      $dc.DrawEllipse((Brush $fill), $null, [Windows.Point]::new((Number $element 'cx'), (Number $element 'cy')), $r, $r)
    }
    'text' {
      $weight = [Windows.FontWeights]::Normal
      if ($element.GetAttribute('font-weight') -eq '700') { $weight = [Windows.FontWeights]::Bold }
      $typeface = [Windows.Media.Typeface]::new(
        [Windows.Media.FontFamily]::new($element.GetAttribute('font-family')),
        [Windows.FontStyles]::Normal, $weight, [Windows.FontStretches]::Normal)
      $text = [Windows.Media.FormattedText]::new(
        $element.InnerText, $invariant, [Windows.FlowDirection]::LeftToRight,
        $typeface, (Number $element 'font-size'), (Brush $fill), 1.0)
      $dc.DrawText($text, [Windows.Point]::new((Number $element 'x'), ((Number $element 'y') - $text.Baseline)))
    }
    'svg' {
      $view = $element.GetAttribute('viewBox').Split(' ', [StringSplitOptions]::RemoveEmptyEntries)
      $dc.PushTransform([Windows.Media.TranslateTransform]::new((Number $element 'x'), (Number $element 'y')))
      $dc.PushTransform([Windows.Media.ScaleTransform]::new((Number $element 'width') / [double]$view[2], (Number $element 'height') / [double]$view[3]))
      foreach ($child in $element.ChildNodes) { Draw-Element $child $dc $false }
      $dc.Pop(); $dc.Pop()
    }
    default { if ($element.LocalName -ne 'title') { throw "Unimplemented SVG element: $($element.LocalName)" } }
  }
}
function Export-BrandPng([string]$source, [string]$target, [int]$width, [int]$height, [bool]$squareIcon = $false) {
  [xml]$svg = [IO.File]::ReadAllText($source)
  $view = $svg.DocumentElement.GetAttribute('viewBox').Split(' ', [StringSplitOptions]::RemoveEmptyEntries)
  $visual = [Windows.Media.DrawingVisual]::new()
  $dc = $visual.RenderOpen()
  $dc.PushTransform([Windows.Media.ScaleTransform]::new($width / [double]$view[2], $height / [double]$view[3]))
  foreach ($child in $svg.DocumentElement.ChildNodes) { Draw-Element $child $dc $squareIcon }
  $dc.Pop(); $dc.Close()
  $bitmap = [Windows.Media.Imaging.RenderTargetBitmap]::new($width, $height, 96, 96, [Windows.Media.PixelFormats]::Pbgra32)
  $bitmap.Render($visual)
  $encoder = [Windows.Media.Imaging.PngBitmapEncoder]::new()
  $encoder.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($bitmap))
  $stream = [IO.File]::Open($target, [IO.FileMode]::Create)
  try { $encoder.Save($stream) } finally { $stream.Dispose() }
}
Export-BrandPng $icon (Join-Path $web 'public/icons/app-192.png') 192 192
Export-BrandPng $icon (Join-Path $web 'public/icons/app-512.png') 512 512
Export-BrandPng $icon (Join-Path $web 'public/icons/app-maskable-512.png') 512 512 $true
Export-BrandPng $icon (Join-Path $web 'public/icons/apple-touch.png') 180 180 $true
Export-BrandPng $social (Join-Path $web 'public/marketing/social.png') 1200 630
