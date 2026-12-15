$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$projectRoot = Split-Path -Parent $PSScriptRoot
$resDir = Join-Path $projectRoot "resources"
$assetDir = Join-Path $projectRoot "src\renderer\src\assets"
New-Item -ItemType Directory -Force -Path $resDir | Out-Null
New-Item -ItemType Directory -Force -Path $assetDir | Out-Null

$icoOut = Join-Path $resDir "icon.ico"
$pngOut = Join-Path $resDir "icon.png"
$assetPngOut = Join-Path $assetDir "launcher-icon.png"

$extractorCode = @"
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;

public static class PeIconExtractor
{
    private const uint LOAD_LIBRARY_AS_DATAFILE = 0x00000002;
    private const uint LOAD_LIBRARY_AS_IMAGE_RESOURCE = 0x00000020;
    private static readonly IntPtr RT_ICON = new IntPtr(3);
    private static readonly IntPtr RT_GROUP_ICON = new IntPtr(14);

    private delegate bool EnumResNameProc(IntPtr hModule, IntPtr lpszType, IntPtr lpszName, IntPtr lParam);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern IntPtr LoadLibraryEx(string lpFileName, IntPtr hFile, uint dwFlags);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool FreeLibrary(IntPtr hModule);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern bool EnumResourceNames(IntPtr hModule, IntPtr lpszType, EnumResNameProc lpEnumFunc, IntPtr lParam);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern IntPtr FindResource(IntPtr hModule, IntPtr lpName, IntPtr lpType);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr LoadResource(IntPtr hModule, IntPtr hResInfo);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr LockResource(IntPtr hResData);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern uint SizeofResource(IntPtr hModule, IntPtr hResInfo);

    private static byte[] GetResourceBytes(IntPtr hModule, IntPtr name, IntPtr type)
    {
        IntPtr hResInfo = FindResource(hModule, name, type);
        if (hResInfo == IntPtr.Zero) return null;
        uint size = SizeofResource(hModule, hResInfo);
        if (size == 0) return null;
        IntPtr hResData = LoadResource(hModule, hResInfo);
        if (hResData == IntPtr.Zero) return null;
        IntPtr ptr = LockResource(hResData);
        if (ptr == IntPtr.Zero) return null;
        byte[] data = new byte[size];
        Marshal.Copy(ptr, data, 0, (int)size);
        return data;
    }

    public static bool ExtractPrimaryIcon(string exePath, string icoOutPath, string pngOutPath)
    {
        IntPtr hModule = LoadLibraryEx(exePath, IntPtr.Zero, LOAD_LIBRARY_AS_DATAFILE | LOAD_LIBRARY_AS_IMAGE_RESOURCE);
        if (hModule == IntPtr.Zero)
        {
            throw new InvalidOperationException("Failed to load PE file: " + exePath + " (Win32 error " + Marshal.GetLastWin32Error() + ")");
        }

        try
        {
            IntPtr firstGroupName = IntPtr.Zero;
            EnumResourceNames(hModule, RT_GROUP_ICON, (hm, type, name, lp) =>
            {
                firstGroupName = name;
                return false;
            }, IntPtr.Zero);

            if (firstGroupName == IntPtr.Zero)
            {
                throw new InvalidOperationException("No RT_GROUP_ICON found in " + exePath);
            }

            byte[] groupData = GetResourceBytes(hModule, firstGroupName, RT_GROUP_ICON);
            if (groupData == null || groupData.Length < 6)
            {
                throw new InvalidOperationException("Invalid RT_GROUP_ICON data in " + exePath);
            }

            ushort idReserved = BitConverter.ToUInt16(groupData, 0);
            ushort idType = BitConverter.ToUInt16(groupData, 2);
            ushort idCount = BitConverter.ToUInt16(groupData, 4);

            var entries = new List<Tuple<byte[], byte[], int>>();
            for (int i = 0; i < idCount; i++)
            {
                int offset = 6 + i * 14;
                if (offset + 14 > groupData.Length) break;

                byte[] header12 = new byte[12];
                Array.Copy(groupData, offset, header12, 0, 12);
                ushort iconId = BitConverter.ToUInt16(groupData, offset + 12);

                byte[] iconBytes = GetResourceBytes(hModule, new IntPtr(iconId), RT_ICON);
                if (iconBytes == null || iconBytes.Length == 0) continue;

                // Ensure dwBytesInRes reflects actual size
                byte[] sizeBytes = BitConverter.GetBytes((uint)iconBytes.Length);
                Array.Copy(sizeBytes, 0, header12, 8, 4);

                int width = header12[0] == 0 ? 256 : header12[0];
                entries.Add(Tuple.Create(header12, iconBytes, width));
            }

            if (entries.Count == 0)
            {
                throw new InvalidOperationException("No RT_ICON entries extracted from " + exePath);
            }

            using (var ms = new MemoryStream())
            using (var bw = new BinaryWriter(ms))
            {
                bw.Write(idReserved);
                bw.Write(idType);
                bw.Write((ushort)entries.Count);

                uint dataOffset = (uint)(6 + 16 * entries.Count);
                foreach (var entry in entries)
                {
                    bw.Write(entry.Item1);
                    bw.Write(dataOffset);
                    dataOffset += (uint)entry.Item2.Length;
                }
                foreach (var entry in entries)
                {
                    bw.Write(entry.Item2);
                }

                File.WriteAllBytes(icoOutPath, ms.ToArray());
            }

            // Pick the highest-resolution entry for PNG output
            Tuple<byte[], byte[], int> best = entries[0];
            foreach (var entry in entries)
            {
                if (entry.Item3 > best.Item3 || (entry.Item3 == best.Item3 && entry.Item2.Length > best.Item2.Length))
                {
                    best = entry;
                }
            }

            byte[] bestBytes = best.Item2;
            bool isPng = bestBytes.Length >= 8 &&
                         bestBytes[0] == 0x89 && bestBytes[1] == 0x50 &&
                         bestBytes[2] == 0x4E && bestBytes[3] == 0x47;
            if (isPng)
            {
                File.WriteAllBytes(pngOutPath, bestBytes);
                return true;
            }
            return false;
        }
        finally
        {
            FreeLibrary(hModule);
        }
    }
}
"@

Add-Type -TypeDefinition $extractorCode

function Save-IconFromExe($exePath) {
  Write-Output "Extracting full multi-resolution official icon from: $exePath"
  $wrotePng = [PeIconExtractor]::ExtractPrimaryIcon($exePath, $icoOut, $pngOut)
  if (-not $wrotePng) {
    $icon = New-Object System.Drawing.Icon($icoOut, 256, 256)
    $bmp = $icon.ToBitmap()
    $bmp.Save($pngOut, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    $icon.Dispose()
  }
  Copy-Item $pngOut $assetPngOut -Force
  Write-Output "Saved icon to $icoOut, $pngOut, and $assetPngOut"
}

$foundExe = $null

# 1. Check Uninstall registry keys specifically for HoYoPlay / 米哈游启动器 launcher.exe
#    (Avoid matching individual game entries that share the same InstallLocation)
$uninstallKeys = @(
  "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*",
  "HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*",
  "HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*"
)

$candidates = @()
foreach ($regPath in $uninstallKeys) {
  $items = Get-ItemProperty $regPath -ErrorAction SilentlyContinue | Where-Object {
    $_.DisplayName -match "^(HoYoPlay|米哈游启动器|miHoYo Launcher)$"
  }
  foreach ($item in $items) {
    if ($item.DisplayIcon) {
      $clean = ($item.DisplayIcon -split ',')[0].Trim('"')
      if ($clean -match "launcher\.exe$" -and (Test-Path $clean)) {
        $candidates += $clean
      }
    }
    if ($item.InstallLocation) {
      $cand = Join-Path $item.InstallLocation "launcher.exe"
      if (Test-Path $cand) {
        $candidates += $cand
      }
    }
  }
}

# Prefer HoYoPlay first, then miHoYo Launcher
$foundExe = $candidates | Where-Object { $_ -match "HoYoPlay" } | Select-Object -First 1
if (-not $foundExe) {
  $foundExe = $candidates | Select-Object -First 1
}

if ($foundExe) {
  Save-IconFromExe $foundExe
  exit 0
}

throw "Could not find local HoYoPlay / 米哈游启动器 launcher.exe in Windows Uninstall registry"
