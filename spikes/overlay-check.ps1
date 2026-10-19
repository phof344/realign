# Phase 2 / Spike E — confirm the glow overlay window is topmost + click-through,
# and capture a screenshot of the primary screen to confirm the glow is drawn.
param([string]$Out = (Join-Path $env:TEMP 'realign-spike\overlay-shot.png'))

Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class W {
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string cls, string title);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int idx);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint flags);
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
}
"@
Add-Type -AssemblyName System.Drawing, System.Windows.Forms

$h = [W]::FindWindow([NullString]::Value, 'Re:Align overlay')
if ($h -eq [IntPtr]::Zero) { Write-Output 'overlay_window=not_found'; exit 1 }
$ex = [W]::GetWindowLong($h, -20)  # GWL_EXSTYLE
Write-Output ("overlay_window=found exstyle=0x{0:X}" -f $ex)
Write-Output ("  WS_EX_TOPMOST={0} WS_EX_TRANSPARENT(click-through)={1} WS_EX_LAYERED={2} WS_EX_NOACTIVATE={3}" -f `
  [bool]($ex -band 0x8), [bool]($ex -band 0x20), [bool]($ex -band 0x80000), [bool]($ex -band 0x8000000))

# Which top-level window would receive a click in the middle of the screen? Must NOT be the overlay.
$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$pt = New-Object W+POINT; $pt.X = [int]($b.Width / 2); $pt.Y = [int]($b.Height / 2)
$hit = [W]::GetAncestor([W]::WindowFromPoint($pt), 2)  # GA_ROOT
Write-Output ("  click at screen centre goes to overlay? {0}" -f ($hit -eq $h))

$bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
Write-Output "screenshot=$Out"
