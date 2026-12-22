#!/bin/sh
# בניית התוסף ל־Word (ב־Linux עם Mono: apt-get install mono-devel nsis). פלט: Ktavya.WordAddin.dll ו־Ktavya-Word-Addin-Setup-<גרסה>.exe
set -e
cd "$(dirname "$0")"
V=${1:-0.3.75}
mcs -target:library -sdk:4.5 -optimize+ -out:Ktavya.WordAddin.dll -r:System.Windows.Forms.dll -r:System.Drawing.dll -r:System.Xml.dll -r:System.IO.Compression.dll -r:System.Web.Extensions.dll -r:Microsoft.CSharp.dll -r:System.Core.dll KtavyaWord.cs
makensis -V2 -DVERSION=$V -DDLL="$PWD/Ktavya.WordAddin.dll" -DOUTFILE="$PWD/Ktavya-Word-Addin-Setup-$V.exe" ../installer/word-addin.nsi
