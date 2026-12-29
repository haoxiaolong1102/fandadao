Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
Name "饭搭岛"
OutFile "${PACKAGE}"
InstallDir "$LOCALAPPDATA\Programs\Fandadao"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 32
BrandingText "合流  HELIU"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\HELIU.Fandadao"
!define MUI_ICON "${OUT}/dine.ico"
!define MUI_UNICON "${OUT}/dine.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${OUT}/welcome.bmp"
!define MUI_WELCOMEFINISHPAGE_BITMAP_STRETCH FitControl
!define MUI_BGCOLOR "101722"
!define MUI_TEXTCOLOR "F0F4F9"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "安装饭搭岛"
!define MUI_WELCOMEPAGE_TEXT "各自出发，一起开饭。$\r$\n$\r$\n饭搭岛会安装到当前用户的应用目录，使用 Microsoft Edge、Chrome 或默认浏览器显示本机饭局。账号和饭局数据保留在本机。$\r$\n$\r$\n如已运行饭搭岛，请先关闭饭搭岛窗口，等本机服务退出后再继续。"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "饭搭岛已安装"
!define MUI_FINISHPAGE_TEXT "从桌面或开始菜单打开饭搭岛。$\r$\n$\r$\n想邀请同一 Wi-Fi 下的朋友，可以在饭搭岛里开启局域网共享，再把饭局二维码发给他们。"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Fandadao.exe"
!define MUI_FINISHPAGE_RUN_TEXT "立即打开饭搭岛"
!insertmacro MUI_PAGE_FINISH
!define MUI_UNCONFIRMPAGE_TEXT_TOP "将移除程序和快捷方式。账号和饭局记录会保留在 %LOCALAPPDATA%\Fandadao，重装后可继续使用。"
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"
VIProductVersion 1.1.1.0
VIAddVersionKey "ProductName" "饭搭岛"
VIAddVersionKey "FileDescription" "饭搭岛 · 安装程序"
VIAddVersionKey "FileVersion" "1.1.1"
VIAddVersionKey "ProductVersion" "1.1.1"
VIAddVersionKey "LegalCopyright" "HELIU"
!macro WaitForApplication
  check:
    System::Call 'kernel32::OpenMutexW(i 0x100000, i 0, w "Local\HELIU.Fandadao.Desktop") p.r4'
    StrCmp $4 0 okay
    System::Call 'kernel32::CloseHandle(p r4)'
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "请先关闭所有饭搭岛窗口，并等待约 3 分钟让本机服务退出，再重试。" IDRETRY check
    Abort
  okay:
!macroend
Function .onInit
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "请使用 Windows 10 或更新的 64 位系统。"
    Abort
  ${EndIf}
  SetRegView 64
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Fandadao"
  !insertmacro WaitForApplication
FunctionEnd
Function un.onInit
  SetRegView 64
  StrCmp "$INSTDIR" "$LOCALAPPDATA\Programs\Fandadao" +2
    Abort
  !insertmacro WaitForApplication
FunctionEnd
Section "安装"
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File "${OUT}/Fandadao.exe"
  File "${OUT}/node.exe"
  File "${OUT}/LICENSE-node.txt"
  File "${OUT}/NOTICES.txt"
  File "${OUT}/DATA.md"
  File "${OUT}/start.cjs"
  File "${OUT}/desktop.cjs"
  SetOutPath "$INSTDIR\data"
  File /r "${OUT}/data/*"
  SetOutPath "$INSTDIR\www"
  File /r "${OUT}/www/*"
  !include "${OUT}/retired.nsh"
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\饭搭岛.lnk" "$INSTDIR\Fandadao.exe"
  CreateShortcut "$SMPROGRAMS\饭搭岛.lnk" "$INSTDIR\Fandadao.exe"
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "饭搭岛"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "1.1.1"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "HELIU"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\Fandadao.exe"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
SectionEnd
Section "Uninstall"
  SetShellVarContext current
  Delete "$DESKTOP\饭搭岛.lnk"
  Delete "$SMPROGRAMS\饭搭岛.lnk"
  DeleteRegKey HKCU "${UNKEY}"
  Delete "$INSTDIR\Fandadao.exe"
  Delete "$INSTDIR\node.exe"
  Delete "$INSTDIR\LICENSE-node.txt"
  Delete "$INSTDIR\NOTICES.txt"
  Delete "$INSTDIR\DATA.md"
  Delete "$INSTDIR\start.cjs"
  Delete "$INSTDIR\desktop.cjs"
  !include "${OUT}/cleanup.nsh"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
