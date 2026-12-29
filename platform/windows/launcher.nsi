Unicode true
Name "饭搭岛"
OutFile "${OUT}/Fandadao.exe"
Icon "${OUT}/dine.ico"
RequestExecutionLevel user
SilentInstall silent
AutoCloseWindow true
SetCompressor zlib
VIProductVersion 1.1.1.0
VIAddVersionKey "ProductName" "饭搭岛"
VIAddVersionKey "FileDescription" "饭搭岛 · 约饭助手"
VIAddVersionKey "FileVersion" "1.1.1"
VIAddVersionKey "LegalCopyright" "HELIU"
Section
  System::Call 'kernel32::CreateMutexW(p 0, i 0, w "Local\HELIU.Fandadao.Desktop") p.r4'
  SetOutPath "$EXEDIR"
  IfFileExists "$EXEDIR\node.exe" 0 fail
  IfFileExists "$EXEDIR\start.cjs" 0 fail
  nsExec::Exec '"$EXEDIR\node.exe" "$EXEDIR\start.cjs" windows'
  Pop $0
  StrCmp $0 "0" done
  StrCmp $0 "4" 0 fail
    MessageBox MB_OK|MB_ICONSTOP "本机端口 47832 已被其他程序使用。关闭占用端口的程序后再打开饭搭岛。"
    SetErrorLevel 4
    Goto done
  fail:
    MessageBox MB_OK|MB_ICONSTOP "饭搭岛暂时无法启动。请检查浏览器和安装目录，或重新安装。你的饭局和账号保留在本机。"
    SetErrorLevel 1
  done:
SectionEnd
