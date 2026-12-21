' Lance Dualo sans fenetre noire (double-clic).
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
Set sh = CreateObject("WScript.Shell")
sh.Run "node """ & dir & "\apps\agent\src\main.ts""", 0, False
