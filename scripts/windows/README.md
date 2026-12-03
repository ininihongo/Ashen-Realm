# Build the Windows launcher and portable release

The player does not need Node.js, Python, or a compiler. These steps are for release builders only.

1. Compile `scripts/windows/StartHost.cs` on Windows using the Windows .NET Framework C# compiler (or a compatible compiler targeting .NET Framework 4.x). Example PowerShell from the source root:

   ```powershell
   & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /optimize+ /target:exe /platform:anycpu /out:StartHost.exe scripts/windows/StartHost.cs
   ```

2. With Python 3.11+ and Node 24 on the build machine, run:

   ```text
   python scripts/package-windows.py --host-launcher StartHost.exe
   ```

   The packager checks the bundled runtime against pinned SHA-256 hashes. The build-machine Node executable is used only to generate the self-contained offline HTML.

3. Extract the archive somewhere new. Double-click **New Age Nights.html**. To test hosting separately, open **Host Tools → Start Multiplayer Host.exe**.
