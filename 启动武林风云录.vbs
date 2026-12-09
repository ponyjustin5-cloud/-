Option Explicit
Dim shell, fso, scriptDir, serverPath, indexPath, bundledNode, nodeExe, nodeCmd, http, isRunning, i

Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
serverPath = fso.BuildPath(scriptDir, "server.js")
indexPath = fso.BuildPath(scriptDir, "index.html")
bundledNode = "D:\Projects\AntigravityEnvironment\runtime\node-v24.22.3-win-x64\node.exe"

Function CheckServer()
  On Error Resume Next
  Set http = CreateObject("MSXML2.XMLHTTP")
  http.Open "GET", "http://127.0.0.1:4173/", False
  http.Send
  If Err.Number = 0 And http.Status = 200 Then
    CheckServer = True
  Else
    CheckServer = False
  End If
  Err.Clear
  On Error GoTo 0
End Function

isRunning = CheckServer()

If Not isRunning Then
  If fso.FileExists(bundledNode) Then
    nodeExe = """" & bundledNode & """"
  Else
    nodeExe = "node"
  End If

  On Error Resume Next
  nodeCmd = nodeExe & " """ & serverPath & """"
  shell.Run nodeCmd, 0, False
  Err.Clear
  On Error GoTo 0

  For i = 1 To 25
    WScript.Sleep 120
    If CheckServer() Then
      isRunning = True
      Exit For
    End If
  Next
End If

If isRunning Then
  shell.Run "http://127.0.0.1:4173", 1, False
Else
  shell.Run """" & indexPath & """", 1, False
End If
